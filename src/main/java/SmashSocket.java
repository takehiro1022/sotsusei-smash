import java.io.IOException;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

import jakarta.servlet.http.HttpSession;
import jakarta.websocket.EndpointConfig;
import jakarta.websocket.HandshakeResponse;
import jakarta.websocket.OnClose;
import jakarta.websocket.OnError;
import jakarta.websocket.OnMessage;
import jakarta.websocket.OnOpen;
import jakarta.websocket.Session;
import jakarta.websocket.server.HandshakeRequest;
import jakarta.websocket.server.ServerEndpoint;
import jakarta.websocket.server.ServerEndpointConfig;

@ServerEndpoint(value = "/smash-ws", configurator = SmashSocket.SessionConfigurator.class)
public class SmashSocket {

    public static class SessionConfigurator extends ServerEndpointConfig.Configurator {
        public static final String PROP_USERNAME = "loggedInUsername";

        @Override
        public void modifyHandshake(ServerEndpointConfig sec, HandshakeRequest request, HandshakeResponse response) {
            Object httpSessionObj = request.getHttpSession();
            if (httpSessionObj instanceof HttpSession session) {
                Object userObj = session.getAttribute(PROP_USERNAME);
                if (userObj != null && !userObj.toString().isBlank()) {
                    sec.getUserProperties().put(PROP_USERNAME, userObj.toString().trim());
                }
            }
        }
    }

    private static final String RANKED_ROOM_ID = "__ranked_room__";
    private static final List<String> RANKED_STAGES = List.of("battlefield", "final_dest");
    private static final int DEFAULT_RATING = 1500;
    private static final int K_FACTOR = 32;
    private static final int MAX_COMBAT_SLOTS = 4;

    private static final String DB_URL = resolveEnvOrDefault("PG_URL", "jdbc:postgresql://localhost:5432/smash_db");
    private static final String DB_USER = resolveEnvOrDefault("PG_USER", "postgres");
    private static final String DB_PASSWORD = resolveEnvOrDefault("PG_PASSWORD", "2580");

    // sessionId -> WebSocket Session
    private static final Map<String, Session> SESSIONS = new ConcurrentHashMap<>();
    // sessionId -> roomId
    private static final Map<String, String> SESSION_ROOMS = new ConcurrentHashMap<>();
    // sessionId -> role (1..30)
    private static final Map<String, Integer> SESSION_ROLES = new ConcurrentHashMap<>();
    // sessionId -> loggedInUsername (null if guest)
    private static final Map<String, String> SESSION_USERS = new ConcurrentHashMap<>();
    // roomId -> RoomState
    private static final Map<String, RoomState> ROOM_STATES = new ConcurrentHashMap<>();
    // レート戦待機キュー: role -> QueueEntry
    private static final Map<Integer, RankedQueueEntry> RANKED_QUEUE = new ConcurrentHashMap<>();
    // 現在進行中のレート戦マッチ: role -> ActiveRankedMatch
    private static final Map<Integer, ActiveRankedMatch> ACTIVE_RANKED_MATCHES = new ConcurrentHashMap<>();
    // 同一マッチの二重保存防止キー
    private static final Set<String> PROCESSED_MATCHES = ConcurrentHashMap.newKeySet();
    // ルームごとの採番カウンタ
    private static final Map<String, AtomicInteger> ROOM_ROLE_SEQ = new ConcurrentHashMap<>();
    // マッチ確定用ステージ連番
    private static final AtomicInteger MATCH_SEQ = new AtomicInteger(0);

    static {
        try {
            Class.forName("org.postgresql.Driver");
        } catch (ClassNotFoundException e) {
            e.printStackTrace();
        }
    }

    private static String resolveEnvOrDefault(String key, String defaultValue) {
        String value = System.getenv(key);
        return (value != null && !value.isBlank()) ? value.trim() : defaultValue;
    }

    private static RoomState getOrCreateRoomState(String roomId) {
        return ROOM_STATES.computeIfAbsent(roomId, id -> new RoomState());
    }

    @OnOpen
    public void onOpen(Session session, EndpointConfig config) {
        session.setMaxIdleTimeout(0);
        SESSIONS.put(session.getId(), session);
        Object userObj = config.getUserProperties().get(SessionConfigurator.PROP_USERNAME);
        if (userObj != null && !userObj.toString().isBlank()) {
            SESSION_USERS.put(session.getId(), userObj.toString().trim());
        }

        String roomId = "lobby";
        Map<String, List<String>> params = session.getRequestParameterMap();
        if (params != null && params.get("room") != null && !params.get("room").isEmpty()) {
            String qRoom = params.get("room").get(0);
            if (qRoom != null && !qRoom.isBlank()) {
                roomId = qRoom.trim();
            }
        }
        assignSessionToRoom(session, roomId, 0, null);
    }

    @OnMessage
    public void onMessage(String message, Session session) {
        if (message == null || message.isBlank()) {
            return;
        }

        String type = extractJsonString(message, "type");
        if (type == null) {
            return;
        }

        String roomId = SESSION_ROOMS.get(session.getId());
        Integer roleObj = SESSION_ROLES.get(session.getId());
        int senderRole = roleObj != null ? roleObj : 0;

        switch (type) {
            case "ping" -> {
                // Keep-alive用（ブロードキャスト不要）
            }
            case "join" -> {
                String targetRoom = extractJsonString(message, "roomId");
                if (targetRoom == null || targetRoom.isBlank()) {
                    targetRoom = extractJsonString(message, "room");
                }
                int reqRole = extractJsonInt(message, "role", 0);
                String name = extractJsonString(message, "name");
                assignSessionToRoom(session, targetRoom, reqRole, name);
            }
            case "hello" -> {
                if (roomId == null || roomId.isBlank()) {
                    roomId = extractJsonString(message, "room");
                    if (roomId == null || roomId.isBlank()) {
                        roomId = extractJsonString(message, "roomId");
                    }
                    int reqRole = extractJsonInt(message, "role", 0);
                    String name = extractJsonString(message, "name");
                    assignSessionToRoom(session, roomId, reqRole, name);
                    roomId = SESSION_ROOMS.get(session.getId());
                }
                broadcastToRoom(roomId, message, session);
                if (roomId != null && !"lobby".equals(roomId) && !RANKED_ROOM_ID.equals(roomId)) {
                    sendRoomState(session, roomId);
                }
            }
            case "stage" -> {
                String stageKey = extractJsonString(message, "stageKey");
                if (roomId != null && stageKey != null && !stageKey.isBlank()) {
                    RoomState rs = getOrCreateRoomState(roomId);
                    synchronized (rs) {
                        rs.stageKey = stageKey.trim();
                    }
                    broadcastRoomState(roomId);
                }
            }
            case "mode" -> {
                String mode = extractJsonString(message, "mode");
                if (roomId != null && mode != null && !mode.isBlank()) {
                    RoomState rs = getOrCreateRoomState(roomId);
                    synchronized (rs) {
                        rs.mode = mode.trim();
                    }
                    broadcastRoomState(roomId);
                }
            }
            case "ready_state" -> {
                int r = extractJsonInt(message, "role", senderRole);
                boolean ready = extractJsonBoolean(message, "ready", false);
                if (roomId != null && r > 0) {
                    RoomState rs = getOrCreateRoomState(roomId);
                    synchronized (rs) {
                        if (ready) rs.readyRoles.add(r);
                        else rs.readyRoles.remove(r);
                        checkAndAdvanceRoomPhase(roomId, rs);
                    }
                    broadcastRoomState(roomId);
                }
            }
            case "loop_state" -> {
                if (roomId != null) {
                    RoomState rs = getOrCreateRoomState(roomId);
                    String nextPhase = extractJsonString(message, "phase");
                    String nextStage = extractJsonString(message, "stageKey");
                    String nextMode = extractJsonString(message, "mode");
                    synchronized (rs) {
                        if (nextStage != null && !nextStage.isBlank()) rs.stageKey = nextStage.trim();
                        if (nextMode != null && !nextMode.isBlank()) rs.mode = nextMode.trim();
                        if (nextPhase != null && !nextPhase.isBlank()) {
                            rs.phase = nextPhase.trim();
                            if ("playing".equals(rs.phase)) {
                                rs.matchFinished = false;
                                rs.readyRoles.clear();
                            } else if ("map_select".equals(rs.phase) || "char_select".equals(rs.phase)) {
                                rs.matchFinished = false;
                            }
                        }
                    }
                    broadcastRoomState(roomId);
                }
            }
            case "ranked_queue" -> handleRankedQueueMessage(session, message);
            case "gameover" -> handleGameOverMessage(session, roomId, senderRole, message);
            case "ranked_result", "match_result" -> handleRankedResult(session, message);
            default -> broadcastToRoom(roomId, message, session);
        }
    }

    private void checkAndAdvanceRoomPhase(String roomId, RoomState rs) {
        if (RANKED_ROOM_ID.equals(roomId) || "lobby".equals(roomId)) {
            return;
        }
        List<Integer> combatParticipants = getActiveCombatRolesInRoom(roomId);
        rs.readyRoles.retainAll(combatParticipants);
        if (combatParticipants.size() >= 2 && rs.readyRoles.containsAll(combatParticipants)) {
            if ("map_select".equals(rs.phase) || "char_select".equals(rs.phase)) {
                rs.phase = "countdown";
                rs.matchFinished = false;
                rs.readyRoles.clear();
            }
        }
    }

    private void handleGameOverMessage(Session session, String roomId, int senderRole, String message) {
        if (roomId == null) return;

        if (RANKED_ROOM_ID.equals(roomId)) {
            ActiveRankedMatch match = ACTIVE_RANKED_MATCHES.get(senderRole);
            if (match != null && match.roleA != senderRole && match.roleB != senderRole) {
                return;
            }
            if (senderRole > 0) {
                clearActiveMatchForRole(senderRole);
            }
            broadcastToRoom(roomId, message, null);
            return;
        }

        RoomState rs = getOrCreateRoomState(roomId);
        synchronized (rs) {
            if (rs.matchFinished) {
                return;
            }
            int winnerRole = extractJsonInt(message, "winnerRole", 0);
            String winnerTeam = extractJsonString(message, "winnerTeam");
            List<Integer> liveRoles = getActiveCombatRolesInRoom(roomId);
            if (winnerRole <= 0 && (winnerTeam == null || winnerTeam.isBlank()) && liveRoles.size() > 1) {
                return;
            }
            rs.matchFinished = true;
            rs.phase = "gameover";
            rs.readyRoles.clear();
        }
        broadcastToRoom(roomId, message, null);
    }

    @OnClose
    public void onClose(Session session) {
        cleanupSession(session.getId());
    }

    @OnError
    public void onError(Session session, Throwable throwable) {
        if (throwable != null) {
            throwable.printStackTrace();
        }
        if (session != null) {
            cleanupSession(session.getId());
        }
    }

    private void handleRankedQueueMessage(Session session, String message) {
        String roomId = SESSION_ROOMS.get(session.getId());
        if (!RANKED_ROOM_ID.equals(roomId)) {
            return;
        }

        Integer sessionRole = SESSION_ROLES.get(session.getId());
        int role = extractJsonInt(message, "role", sessionRole != null ? sessionRole : 0);
        if (role <= 0) {
            return;
        }

        boolean active = extractJsonBoolean(message, "active", true);
        if (!active) {
            RANKED_QUEUE.remove(role);
            broadcastToRoom(RANKED_ROOM_ID,
                    "{\"type\":\"ranked_queue\",\"active\":false,\"entry\":{\"role\":" + role + "}}",
                    session);
            return;
        }

        String loggedInUser = SESSION_USERS.get(session.getId());
        String rawName = extractJsonString(message, "name");
        String name = (loggedInUser != null && !loggedInUser.isBlank())
                ? loggedInUser
                : ((rawName != null && !rawName.isBlank()) ? rawName.trim() : ("Player" + role));
        int rating = extractJsonInt(message, "rating", DEFAULT_RATING);
        String title = extractJsonString(message, "title");
        if (title == null || title.isBlank()) title = "rookie";

        RankedQueueEntry entry = new RankedQueueEntry(
                session.getId(), role, name, rating, title, System.currentTimeMillis()
        );
        RANKED_QUEUE.put(role, entry);

        String queueMsg = "{\"type\":\"ranked_queue\",\"active\":true,\"entry\":{"
                + "\"role\":" + role + ","
                + "\"name\":\"" + escapeJson(name) + "\","
                + "\"rating\":" + rating + ","
                + "\"title\":\"" + escapeJson(title) + "\""
                + "}}";
        broadcastToRoom(RANKED_ROOM_ID, queueMsg, session);

        tryMatchRankedQueue();
    }

    private synchronized void tryMatchRankedQueue() {
        List<RankedQueueEntry> waiting = new ArrayList<>();
        for (RankedQueueEntry entry : RANKED_QUEUE.values()) {
            Session s = SESSIONS.get(entry.sessionId);
            String r = SESSION_ROOMS.get(entry.sessionId);
            if (s != null && s.isOpen() && RANKED_ROOM_ID.equals(r) && !ACTIVE_RANKED_MATCHES.containsKey(entry.role)) {
                waiting.add(entry);
            } else {
                RANKED_QUEUE.remove(entry.role);
            }
        }

        if (waiting.size() < 2) {
            return;
        }

        waiting.sort(Comparator
                .comparingLong((RankedQueueEntry e) -> e.queuedAtMs)
                .thenComparingInt(e -> e.role));

        RankedQueueEntry first = waiting.get(0);
        RankedQueueEntry bestSecond = null;
        int bestDiff = Integer.MAX_VALUE;
        for (int i = 1; i < waiting.size(); i++) {
            RankedQueueEntry cand = waiting.get(i);
            if (cand.role == first.role) continue;
            int diff = Math.abs(cand.rating - first.rating);
            if (diff < bestDiff) {
                bestDiff = diff;
                bestSecond = cand;
            }
        }

        if (bestSecond == null) {
            return;
        }

        RANKED_QUEUE.remove(first.role);
        RANKED_QUEUE.remove(bestSecond.role);

        int idx = MATCH_SEQ.getAndIncrement();
        String matchId = "ranked-" + idx + "-" + System.currentTimeMillis();
        String stageKey = RANKED_STAGES.get(Math.floorMod(idx, RANKED_STAGES.size()));

        ActiveRankedMatch activeMatch = new ActiveRankedMatch(
                matchId, first.role, bestSecond.role, stageKey, System.currentTimeMillis()
        );
        ACTIVE_RANKED_MATCHES.put(first.role, activeMatch);
        ACTIVE_RANKED_MATCHES.put(bestSecond.role, activeMatch);

        String matchedMsg = "{\"type\":\"ranked_matched\","
                + "\"matchId\":\"" + escapeJson(matchId) + "\","
                + "\"pair\":{"
                + "\"a\":" + first.role + ","
                + "\"b\":" + bestSecond.role + ","
                + "\"stageKey\":\"" + escapeJson(stageKey) + "\""
                + "}}";
        broadcastToRoom(RANKED_ROOM_ID, matchedMsg, null);
    }

    private void clearActiveMatchForRole(int role) {
        ActiveRankedMatch match = ACTIVE_RANKED_MATCHES.remove(role);
        if (match != null) {
            ACTIVE_RANKED_MATCHES.remove(match.roleA);
            ACTIVE_RANKED_MATCHES.remove(match.roleB);
        }
    }

    private void assignSessionToRoom(Session session, String rawRoomId, int requestedRole, String requestedName) {
        String roomId = (rawRoomId != null && !rawRoomId.isBlank())
                ? rawRoomId.trim()
                : SESSION_ROOMS.getOrDefault(session.getId(), "lobby");

        String prevRoom = SESSION_ROOMS.get(session.getId());
        Integer existingRole = SESSION_ROLES.get(session.getId());

        if (prevRoom != null && !prevRoom.equals(roomId)) {
            if (existingRole != null && existingRole > 0 && RANKED_QUEUE.remove(existingRole) != null) {
                broadcastToRoom(prevRoom,
                        "{\"type\":\"ranked_queue\",\"active\":false,\"entry\":{\"role\":" + existingRole + "}}",
                        null);
            }
            if (existingRole != null && existingRole > 0) {
                clearActiveMatchForRole(existingRole);
                RoomState prevRs = ROOM_STATES.get(prevRoom);
                if (prevRs != null) {
                    synchronized (prevRs) {
                        prevRs.readyRoles.remove(existingRole);
                    }
                }
            }
            SESSION_ROOMS.put(session.getId(), roomId);
            broadcastRoomRoster(prevRoom);
        } else {
            SESSION_ROOMS.put(session.getId(), roomId);
        }

        int maxCap = RANKED_ROOM_ID.equals(roomId) ? 20 : ("lobby".equals(roomId) ? 30 : MAX_COMBAT_SLOTS);
        int role = (existingRole != null && existingRole > 0 && existingRole <= maxCap
                && !isRoleInUse(roomId, existingRole, session.getId()))
                ? existingRole
                : 0;

        if (role <= 0) {
            if (requestedRole >= 1 && requestedRole <= maxCap && !isRoleInUse(roomId, requestedRole, session.getId())) {
                role = requestedRole;
            } else {
                role = findNextAvailableRole(roomId, maxCap);
            }
        }

        if (role <= 0) {
            sendText(session, "{\"type\":\"full\"}");
            return;
        }

        SESSION_ROLES.put(session.getId(), role);

        String loggedInUser = SESSION_USERS.get(session.getId());
        String effectiveName = (loggedInUser != null && !loggedInUser.isBlank())
                ? loggedInUser
                : ((requestedName != null && !requestedName.isBlank()) ? requestedName.trim() : ("Player" + role));

        sendText(session, "{\"type\":\"role\",\"role\":" + role + "}");
        sendText(session, "{\"type\":\"joined\",\"roomId\":\"" + escapeJson(roomId) + "\","
                + "\"role\":" + role + ","
                + "\"playerName\":\"" + escapeJson(effectiveName) + "\","
                + "\"authenticated\":" + (loggedInUser != null) + "}");

        broadcastRoomRoster(roomId);
        if (!"lobby".equals(roomId) && !RANKED_ROOM_ID.equals(roomId)) {
            sendRoomState(session, roomId);
        }
    }

    private List<Integer> getActiveCombatRolesInRoom(String roomId) {
        List<Integer> list = new ArrayList<>();
        for (Map.Entry<String, String> entry : SESSION_ROOMS.entrySet()) {
            if (!roomId.equals(entry.getValue())) continue;
            Session s = SESSIONS.get(entry.getKey());
            if (s == null || !s.isOpen()) continue;
            Integer r = SESSION_ROLES.get(entry.getKey());
            if (r != null && r >= 1 && r <= MAX_COMBAT_SLOTS && !list.contains(r)) {
                list.add(r);
            }
        }
        list.sort(Integer::compareTo);
        return list;
    }

    private void sendRoomState(Session target, String roomId) {
        RoomState rs = getOrCreateRoomState(roomId);
        String json;
        synchronized (rs) {
            json = buildRoomStateJson(roomId, rs);
        }
        sendText(target, json);
    }

    private void broadcastRoomState(String roomId) {
        RoomState rs = getOrCreateRoomState(roomId);
        String json;
        synchronized (rs) {
            json = buildRoomStateJson(roomId, rs);
        }
        broadcastToRoom(roomId, json, null);
    }

    private String buildRoomStateJson(String roomId, RoomState rs) {
        StringBuilder sb = new StringBuilder();
        sb.append("{\"type\":\"room_state\",")
          .append("\"roomId\":\"").append(escapeJson(roomId)).append("\",")
          .append("\"phase\":\"").append(escapeJson(rs.phase)).append("\",")
          .append("\"stageKey\":\"").append(escapeJson(rs.stageKey)).append("\",")
          .append("\"mode\":\"").append(escapeJson(rs.mode)).append("\",")
          .append("\"matchFinished\":").append(rs.matchFinished).append(",")
          .append("\"readyRoles\":[");
        boolean first = true;
        for (Integer r : rs.readyRoles) {
            if (!first) sb.append(',');
            first = false;
            sb.append(r);
        }
        sb.append("]}");
        return sb.toString();
    }

    private boolean isRoleInUse(String roomId, int role, String ignoreSessionId) {
        for (Map.Entry<String, String> entry : SESSION_ROOMS.entrySet()) {
            String sid = entry.getKey();
            if (sid.equals(ignoreSessionId)) continue;
            if (roomId.equals(entry.getValue())) {
                Integer r = SESSION_ROLES.get(sid);
                if (r != null && r == role) return true;
            }
        }
        return false;
    }

    private int findNextAvailableRole(String roomId, int maxCap) {
        for (int r = 1; r <= maxCap; r++) {
            if (!isRoleInUse(roomId, r, null)) {
                return r;
            }
        }
        AtomicInteger seq = ROOM_ROLE_SEQ.computeIfAbsent(roomId, k -> new AtomicInteger(0));
        int next = seq.incrementAndGet();
        return (next >= 1 && next <= maxCap) ? next : 0;
    }

    private void broadcastRoomRoster(String roomId) {
        if (roomId == null) return;
        StringBuilder sb = new StringBuilder();
        sb.append("{\"type\":\"room\",\"roles\":[");
        boolean first = true;
        for (Map.Entry<String, String> entry : SESSION_ROOMS.entrySet()) {
            String sid = entry.getKey();
            if (!roomId.equals(entry.getValue())) continue;
            Session s = SESSIONS.get(sid);
            if (s == null || !s.isOpen()) continue;
            Integer r = SESSION_ROLES.get(sid);
            if (r == null || r <= 0) continue;
            if (!first) sb.append(',');
            first = false;
            sb.append(r);
        }
        sb.append("]}");
        broadcastToRoom(roomId, sb.toString(), null);
    }

    private void cleanupSession(String sessionId) {
        String roomId = SESSION_ROOMS.remove(sessionId);
        Integer leftRole = SESSION_ROLES.remove(sessionId);
        SESSIONS.remove(sessionId);
        SESSION_USERS.remove(sessionId);

        if (leftRole != null && leftRole > 0 && RANKED_QUEUE.remove(leftRole) != null && roomId != null) {
            broadcastToRoom(roomId,
                    "{\"type\":\"ranked_queue\",\"active\":false,\"entry\":{\"role\":" + leftRole + "}}",
                    null);
        }

        if (leftRole != null && leftRole > 0 && RANKED_ROOM_ID.equals(roomId)) {
            ActiveRankedMatch match = ACTIVE_RANKED_MATCHES.get(leftRole);
            if (match != null) {
                int opponentRole = (match.roleA == leftRole) ? match.roleB : match.roleA;
                clearActiveMatchForRole(leftRole);
                if (opponentRole > 0) {
                    String forfeitMsg = "{\"type\":\"gameover\",\"info\":{"
                            + "\"type\":\"player\","
                            + "\"winnerRole\":" + opponentRole + ","
                            + "\"loserRole\":" + leftRole + ","
                            + "\"reason\":\"opponent_disconnected\""
                            + "}}";
                    broadcastToRoom(RANKED_ROOM_ID, forfeitMsg, null);
                }
            }
        }

        if (roomId != null && leftRole != null && leftRole > 0 && !RANKED_ROOM_ID.equals(roomId) && !"lobby".equals(roomId)) {
            RoomState rs = ROOM_STATES.get(roomId);
            if (rs != null) {
                synchronized (rs) {
                    rs.readyRoles.remove(leftRole);
                    List<Integer> remaining = getActiveCombatRolesInRoom(roomId);
                    if (remaining.isEmpty()) {
                        rs.phase = "map_select";
                        rs.matchFinished = false;
                        rs.readyRoles.clear();
                    }
                }
            }
        }

        if (roomId != null) {
            if (leftRole != null && leftRole > 0) {
                broadcastToRoom(roomId, "{\"type\":\"leave\",\"role\":" + leftRole + "}", null);
            }
            broadcastRoomRoster(roomId);
            if (!RANKED_ROOM_ID.equals(roomId) && !"lobby".equals(roomId)) {
                broadcastRoomState(roomId);
            }
        }
    }

    private void handleRankedResult(Session senderSession, String rawPayload) {
        String roomId = SESSION_ROOMS.get(senderSession.getId());
        if (roomId == null || roomId.isBlank()) {
            roomId = extractJsonString(rawPayload, "roomId");
        }
        if (!RANKED_ROOM_ID.equals(roomId)) {
            return;
        }

        int winnerRole = extractJsonInt(rawPayload, "winnerRole", 0);
        if (winnerRole <= 0) {
            winnerRole = extractJsonInt(rawPayload, "winner", 0);
        }
        int loserRole = extractJsonInt(rawPayload, "loserRole", 0);
        ActiveRankedMatch activeMatch = ACTIVE_RANKED_MATCHES.get(winnerRole);
        if (activeMatch == null && loserRole > 0) {
            activeMatch = ACTIVE_RANKED_MATCHES.get(loserRole);
        }
        if (loserRole <= 0 && winnerRole > 0) {
            if (activeMatch != null) {
                loserRole = (activeMatch.roleA == winnerRole) ? activeMatch.roleB : activeMatch.roleA;
            }
            if (loserRole <= 0) {
                loserRole = findOtherRoleInRoom(roomId, winnerRole);
            }
            if (loserRole <= 0) {
                loserRole = (winnerRole == 1) ? 2 : 1;
            }
        }
        if (winnerRole <= 0 || loserRole <= 0 || winnerRole == loserRole) {
            return;
        }

        String matchIdToken = extractJsonString(rawPayload, "matchId");
        if ((matchIdToken == null || matchIdToken.isBlank()) && activeMatch != null) {
            matchIdToken = activeMatch.matchId;
        }
        clearActiveMatchForRole(winnerRole);
        clearActiveMatchForRole(loserRole);

        String dedupKey = (matchIdToken != null && !matchIdToken.isBlank())
                ? roomId + ":" + matchIdToken
                : roomId + ":" + senderSession.getId() + ":" + winnerRole + ":" + loserRole;
        if (!PROCESSED_MATCHES.add(dedupKey)) {
            return;
        }

        PlayerIdentity winnerId = resolveIdentityForRole(roomId, winnerRole, rawPayload, true);
        PlayerIdentity loserId = resolveIdentityForRole(roomId, loserRole, rawPayload, false);

        try (Connection conn = DriverManager.getConnection(DB_URL, DB_USER, DB_PASSWORD)) {
            conn.setAutoCommit(false);
            try {
                PlayerRatingRow winnerRow = fetchOrCreatePlayer(conn, winnerId);
                PlayerRatingRow loserRow = fetchOrCreatePlayer(conn, loserId);

                double expectedWin = 1.0 / (1.0 + Math.pow(10.0, (loserRow.rating - winnerRow.rating) / 400.0));
                int winnerDelta = Math.max(6, (int) Math.round(K_FACTOR * (1.0 - expectedWin)));
                int loserDelta = -Math.max(6, (int) Math.round(K_FACTOR * expectedWin));

                int newWinnerRating = winnerRow.rating + winnerDelta;
                int newWinnerPeak = Math.max(winnerRow.peakRating, newWinnerRating);
                int newWinnerWins = winnerRow.wins + 1;

                int newLoserRating = Math.max(100, loserRow.rating + loserDelta);
                int newLoserLosses = loserRow.losses + 1;

                updateWinnerStats(conn, winnerId, newWinnerRating, newWinnerPeak, newWinnerWins);
                updateLoserStats(conn, loserId, newLoserRating, newLoserLosses);
                insertMatchHistory(conn, roomId, winnerRole, winnerId, winnerDelta, rawPayload);

                conn.commit();

                String resultMsg = "{\"type\":\"ranked_updated\","
                        + "\"roomId\":\"" + escapeJson(roomId) + "\","
                        + "\"winnerRole\":" + winnerRole + ","
                        + "\"loserRole\":" + loserRole + ","
                        + "\"winnerName\":\"" + escapeJson(winnerId.playerName) + "\","
                        + "\"winnerRating\":" + newWinnerRating + ","
                        + "\"winnerPeakRating\":" + newWinnerPeak + ","
                        + "\"winnerWins\":" + newWinnerWins + ","
                        + "\"winnerLosses\":" + winnerRow.losses + ","
                        + "\"winnerDelta\":" + winnerDelta + ","
                        + "\"loserName\":\"" + escapeJson(loserId.playerName) + "\","
                        + "\"loserRating\":" + newLoserRating + ","
                        + "\"loserPeakRating\":" + loserRow.peakRating + ","
                        + "\"loserWins\":" + loserRow.wins + ","
                        + "\"loserLosses\":" + newLoserLosses + ","
                        + "\"loserDelta\":" + loserDelta + "}";
                broadcastToRoom(roomId, resultMsg, null);
            } catch (SQLException e) {
                conn.rollback();
                throw e;
            } finally {
                conn.setAutoCommit(true);
            }
        } catch (SQLException e) {
            PROCESSED_MATCHES.remove(dedupKey);
            e.printStackTrace();
        }
    }

    private int findOtherRoleInRoom(String roomId, int excludeRole) {
        for (Map.Entry<String, String> entry : SESSION_ROOMS.entrySet()) {
            if (roomId.equals(entry.getValue())) {
                Integer r = SESSION_ROLES.get(entry.getKey());
                if (r != null && r > 0 && r != excludeRole) {
                    return r;
                }
            }
        }
        return 0;
    }

    private PlayerIdentity resolveIdentityForRole(String roomId, int targetRole, String payload, boolean isWinner) {
        for (Map.Entry<String, String> entry : SESSION_ROOMS.entrySet()) {
            String sid = entry.getKey();
            if (roomId.equals(entry.getValue())) {
                Integer role = SESSION_ROLES.get(sid);
                if (role != null && role == targetRole) {
                    String loggedInUser = SESSION_USERS.get(sid);
                    if (loggedInUser != null && !loggedInUser.isBlank()) {
                        String cleanUser = loggedInUser.trim();
                        return new PlayerIdentity("user:" + cleanUser, cleanUser);
                    }
                }
            }
        }

        String fromPayload = isWinner
                ? extractJsonString(payload, "winnerName")
                : extractJsonString(payload, "loserName");
        if (fromPayload != null && !fromPayload.isBlank()
                && !fromPayload.trim().matches("Player\\d+")) {
            String cleanName = fromPayload.trim();
            return new PlayerIdentity("user:" + cleanName, cleanName);
        }

        return new PlayerIdentity("guest:" + targetRole, "Guest_" + targetRole);
    }

    private PlayerRatingRow fetchOrCreatePlayer(Connection conn, PlayerIdentity identity) throws SQLException {
        String selectSql = "SELECT rating, peak_rating, wins, losses FROM ranked_players WHERE player_key = ?";
        try (PreparedStatement ps = conn.prepareStatement(selectSql)) {
            ps.setString(1, identity.playerKey);
            try (ResultSet rs = ps.executeQuery()) {
                if (rs.next()) {
                    return new PlayerRatingRow(
                            rs.getInt("rating"),
                            rs.getInt("peak_rating"),
                            rs.getInt("wins"),
                            rs.getInt("losses")
                    );
                }
            }
        }

        String insertSql = "INSERT INTO ranked_players (player_key, player_name, rating, peak_rating, wins, losses, updated_at) "
                + "VALUES (?, ?, ?, ?, 0, 0, CURRENT_TIMESTAMP)";
        try (PreparedStatement ps = conn.prepareStatement(insertSql)) {
            ps.setString(1, identity.playerKey);
            ps.setString(2, identity.playerName);
            ps.setInt(3, DEFAULT_RATING);
            ps.setInt(4, DEFAULT_RATING);
            ps.executeUpdate();
        }
        return new PlayerRatingRow(DEFAULT_RATING, DEFAULT_RATING, 0, 0);
    }

    private void updateWinnerStats(Connection conn, PlayerIdentity winner, int newRating, int newPeak, int newWins) throws SQLException {
        String sql = "UPDATE ranked_players "
                + "SET player_name = ?, rating = ?, peak_rating = ?, wins = ?, updated_at = CURRENT_TIMESTAMP "
                + "WHERE player_key = ?";
        try (PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setString(1, winner.playerName);
            ps.setInt(2, newRating);
            ps.setInt(3, newPeak);
            ps.setInt(4, newWins);
            ps.setString(5, winner.playerKey);
            ps.executeUpdate();
        }
    }

    private void updateLoserStats(Connection conn, PlayerIdentity loser, int newRating, int newLosses) throws SQLException {
        String sql = "UPDATE ranked_players "
                + "SET player_name = ?, rating = ?, losses = ?, updated_at = CURRENT_TIMESTAMP "
                + "WHERE player_key = ?";
        try (PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setString(1, loser.playerName);
            ps.setInt(2, newRating);
            ps.setInt(3, newLosses);
            ps.setString(4, loser.playerKey);
            ps.executeUpdate();
        }
    }

    private void insertMatchHistory(Connection conn, String roomId, int winnerRole,
                                    PlayerIdentity winner, int winnerDelta, String rawPayload) throws SQLException {
        String sql = "INSERT INTO ranked_matches (room_id, winner_role, winner_key, winner_name, winner_delta, raw_payload, played_at) "
                + "VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)";
        try (PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setString(1, roomId);
            ps.setInt(2, winnerRole);
            ps.setString(3, winner.playerKey);
            ps.setString(4, winner.playerName);
            ps.setInt(5, winnerDelta);
            ps.setString(6, rawPayload);
            ps.executeUpdate();
        }
    }

    private void broadcastToRoom(String roomId, String message, Session excludeSession) {
        if (roomId == null) {
            return;
        }
        for (Map.Entry<String, String> entry : SESSION_ROOMS.entrySet()) {
            String sid = entry.getKey();
            if (!roomId.equals(entry.getValue())) {
                continue;
            }
            if (excludeSession != null && sid.equals(excludeSession.getId())) {
                continue;
            }
            Session target = SESSIONS.get(sid);
            if (target != null && target.isOpen()) {
                sendText(target, message);
            }
        }
    }

    private void sendText(Session session, String text) {
        if (session == null || !session.isOpen()) {
            return;
        }
        synchronized (session) {
            if (!session.isOpen()) {
                return;
            }
            try {
                session.getBasicRemote().sendText(text);
            } catch (IOException | IllegalStateException e) {
                cleanupSession(session.getId());
            }
        }
    }

    private static boolean extractJsonBoolean(String json, String key, boolean defaultValue) {
        String target = "\"" + key + "\"";
        int idx = json.indexOf(target);
        if (idx < 0) return defaultValue;
        int colon = json.indexOf(':', idx + target.length());
        if (colon < 0) return defaultValue;
        String rest = json.substring(colon + 1).trim();
        if (rest.startsWith("true")) return true;
        if (rest.startsWith("false")) return false;
        return defaultValue;
    }

    private static String extractJsonString(String json, String key) {
        if (json == null || key == null) return null;
        String target = "\"" + key + "\"";
        int searchFrom = 0;
        while (searchFrom < json.length()) {
            int idx = json.indexOf(target, searchFrom);
            if (idx < 0) return null;
            int i = idx + target.length();
            while (i < json.length() && Character.isWhitespace(json.charAt(i))) i++;
            if (i < json.length() && json.charAt(i) == ':') {
                i++;
                while (i < json.length() && Character.isWhitespace(json.charAt(i))) i++;
                if (i >= json.length() || json.charAt(i) != '"') {
                    return null;
                }
                i++;
                StringBuilder sb = new StringBuilder();
                while (i < json.length()) {
                    char c = json.charAt(i);
                    if (c == '\\' && i + 1 < json.length()) {
                        char next = json.charAt(i + 1);
                        switch (next) {
                            case '"' -> sb.append('"');
                            case '\\' -> sb.append('\\');
                            case 'n' -> sb.append('\n');
                            case 'r' -> sb.append('\r');
                            case 't' -> sb.append('\t');
                            default -> sb.append(next);
                        }
                        i += 2;
                    } else if (c == '"') {
                        return sb.toString();
                    } else {
                        sb.append(c);
                        i++;
                    }
                }
                return null;
            }
            searchFrom = idx + target.length();
        }
        return null;
    }

    private static int extractJsonInt(String json, String key, int defaultValue) {
        String target = "\"" + key + "\"";
        int idx = json.indexOf(target);
        if (idx < 0) return defaultValue;
        int colon = json.indexOf(':', idx + target.length());
        if (colon < 0) return defaultValue;
        int i = colon + 1;
        while (i < json.length() && Character.isWhitespace(json.charAt(i))) i++;
        int start = i;
        if (i < json.length() && (json.charAt(i) == '-' || json.charAt(i) == '+')) i++;
        while (i < json.length() && Character.isDigit(json.charAt(i))) i++;
        if (start == i) return defaultValue;
        try {
            return Integer.parseInt(json.substring(start, i));
        } catch (NumberFormatException e) {
            return defaultValue;
        }
    }

    private static String escapeJson(String value) {
        if (value == null) return "";
        StringBuilder sb = new StringBuilder(value.length());
        for (int i = 0; i < value.length(); i++) {
            char c = value.charAt(i);
            switch (c) {
                case '\\' -> sb.append("\\\\");
                case '"' -> sb.append("\\\"");
                case '\n' -> sb.append("\\n");
                case '\r' -> sb.append("\\r");
                case '\t' -> sb.append("\\t");
                default -> {
                    if (c < 0x20) {
                        sb.append(String.format("\\u%04x", (int) c));
                    } else {
                        sb.append(c);
                    }
                }
            }
        }
        return sb.toString();
    }

    private static final class RoomState {
        String phase = "map_select";
        String stageKey = "battlefield";
        String mode = "ffa";
        boolean matchFinished = false;
        final Set<Integer> readyRoles = new HashSet<>();
    }

    private record RankedQueueEntry(
            String sessionId,
            int role,
            String name,
            int rating,
            String title,
            long queuedAtMs
    ) {}

    private record ActiveRankedMatch(
            String matchId,
            int roleA,
            int roleB,
            String stageKey,
            long startedAtMs
    ) {}

    private record PlayerIdentity(String playerKey, String playerName) {}
    private record PlayerRatingRow(int rating, int peakRating, int wins, int losses) {}
}
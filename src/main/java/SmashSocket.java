import java.io.IOException;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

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

@ServerEndpoint(value = "/smash", configurator = SmashSocket.SessionConfigurator.class)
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
    private static final int DEFAULT_RATING = 1500;
    private static final int K_FACTOR = 32;

    private static final String DB_URL = resolveEnvOrDefault("PG_URL", "jdbc:postgresql://localhost:5432/smash_db");
    private static final String DB_USER = resolveEnvOrDefault("PG_USER", "postgres");
    private static final String DB_PASSWORD = resolveEnvOrDefault("PG_PASSWORD", "2580");

    // sessionId -> WebSocket Session
    private static final Map<String, Session> SESSIONS = new ConcurrentHashMap<>();
    // sessionId -> roomId
    private static final Map<String, String> SESSION_ROOMS = new ConcurrentHashMap<>();
    // sessionId -> role (1 or 2)
    private static final Map<String, Integer> SESSION_ROLES = new ConcurrentHashMap<>();
    // sessionId -> loggedInUsername (null if guest)
    private static final Map<String, String> SESSION_USERS = new ConcurrentHashMap<>();
    // 同一マッチの二重保存防止キー
    private static final Set<String> PROCESSED_MATCHES = ConcurrentHashMap.newKeySet();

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

    @OnOpen
    public void onOpen(Session session, EndpointConfig config) {
        SESSIONS.put(session.getId(), session);
        Object userObj = config.getUserProperties().get(SessionConfigurator.PROP_USERNAME);
        if (userObj != null && !userObj.toString().isBlank()) {
            SESSION_USERS.put(session.getId(), userObj.toString().trim());
        }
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

        switch (type) {
            case "join" -> handleJoin(session, message);
            case "ranked_result", "match_result" -> handleRankedResult(session, message);
            default -> broadcastToRoom(SESSION_ROOMS.get(session.getId()), message, session);
        }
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

    private void cleanupSession(String sessionId) {
        SESSIONS.remove(sessionId);
        SESSION_ROOMS.remove(sessionId);
        SESSION_ROLES.remove(sessionId);
        SESSION_USERS.remove(sessionId);
    }

    private void handleJoin(Session session, String message) {
        String roomId = extractJsonString(message, "roomId");
        if (roomId == null || roomId.isBlank()) {
            roomId = RANKED_ROOM_ID;
        }

        int role = extractJsonInt(message, "role", 1);
        if (role != 1 && role != 2) {
            role = 1;
        }

        String requestedName = extractJsonString(message, "name");
        String loggedInUser = SESSION_USERS.get(session.getId());
        String effectiveName = (loggedInUser != null && !loggedInUser.isBlank())
                ? loggedInUser
                : ((requestedName != null && !requestedName.isBlank()) ? requestedName.trim() : ("Guest_" + role));

        SESSION_ROOMS.put(session.getId(), roomId);
        SESSION_ROLES.put(session.getId(), role);

        String joinedPayload = "{\"type\":\"joined\",\"roomId\":\"" + escapeJson(roomId) + "\","
                + "\"role\":" + role + ","
                + "\"playerName\":\"" + escapeJson(effectiveName) + "\","
                + "\"authenticated\":" + (loggedInUser != null) + "}";
        sendText(session, joinedPayload);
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
        if (winnerRole != 1 && winnerRole != 2) {
            winnerRole = extractJsonInt(rawPayload, "winner", 0);
        }
        if (winnerRole != 1 && winnerRole != 2) {
            return;
        }
        int loserRole = (winnerRole == 1) ? 2 : 1;

        String matchIdToken = extractJsonString(rawPayload, "matchId");
        String dedupKey = (matchIdToken != null && !matchIdToken.isBlank())
                ? roomId + ":" + matchIdToken
                : roomId + ":" + senderSession.getId() + ":" + winnerRole;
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
                int winnerDelta = Math.max(1, (int) Math.round(K_FACTOR * (1.0 - expectedWin)));
                int loserDelta = -winnerDelta;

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
                        + "\"winnerName\":\"" + escapeJson(winnerId.playerName) + "\","
                        + "\"winnerRating\":" + newWinnerRating + ","
                        + "\"winnerDelta\":" + winnerDelta + ","
                        + "\"loserName\":\"" + escapeJson(loserId.playerName) + "\","
                        + "\"loserRating\":" + newLoserRating + ","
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
                && !"Player1".equalsIgnoreCase(fromPayload.trim())
                && !"Player2".equalsIgnoreCase(fromPayload.trim())) {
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
        try {
            session.getBasicRemote().sendText(text);
        } catch (IOException e) {
            e.printStackTrace();
        }
    }

    private static String extractJsonString(String json, String key) {
        String target = "\"" + key + "\"";
        int idx = json.indexOf(target);
        if (idx < 0) return null;
        int colon = json.indexOf(':', idx + target.length());
        if (colon < 0) return null;
        int startQuote = json.indexOf('"', colon + 1);
        if (startQuote < 0) return null;
        int endQuote = json.indexOf('"', startQuote + 1);
        if (endQuote < 0) return null;
        return json.substring(startQuote + 1, endQuote);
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

    private record PlayerIdentity(String playerKey, String playerName) {}
    private record PlayerRatingRow(int rating, int peakRating, int wins, int losses) {}
}
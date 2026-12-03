import java.io.IOException;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.SQLException;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import jakarta.servlet.http.HttpSession;
import jakarta.websocket.HandshakeResponse;
import jakarta.websocket.OnClose;
import jakarta.websocket.OnError;
import jakarta.websocket.OnMessage;
import jakarta.websocket.OnOpen;
import jakarta.websocket.Session;
import jakarta.websocket.server.HandshakeRequest;
import jakarta.websocket.server.ServerEndpoint;
import jakarta.websocket.server.ServerEndpointConfig;

@ServerEndpoint(value = "/smash-ws", configurator = SmashSocket.AuthConfigurator.class)
public class SmashSocket {
    private static final int MAX_BATTLE_PLAYERS = 4;
    private static final int MAX_RANKED_ROOM_PLAYERS = 20;
    private static final int MAX_LOBBY_PLAYERS = 30;
    private static final String DEFAULT_ROOM = "default";
    private static final String RANKED_ROOM_ID = "__ranked_room__";
    private static final int MAX_ROOM_ID_LENGTH = 32;
    private static final int MAX_MESSAGE_LENGTH = 65536;

    // PostgreSQL 接続設定（環境変数優先、未設定時はローカルDBを使用）
    private static final String DB_URL = resolveEnvOrDefault("PG_URL", "jdbc:postgresql://localhost:5432/smash_db");
    private static final String DB_USER = resolveEnvOrDefault("PG_USER", "postgres");
    private static final String DB_PASSWORD = resolveEnvOrDefault("PG_PASSWORD", "2580");

    // 合言葉(roomId) -> 部屋状態
    private static final Map<String, Room> rooms = new ConcurrentHashMap<>();

    static {
        try {
            Class.forName("org.postgresql.Driver");
        } catch (ClassNotFoundException e) {
            e.printStackTrace();
        }
    }

    public static class AuthConfigurator extends ServerEndpointConfig.Configurator {
        @Override
        public void modifyHandshake(ServerEndpointConfig sec, HandshakeRequest request, HandshakeResponse response) {
            if (sec == null || request == null) return;
            Object httpSessionObj = request.getHttpSession();
            if (httpSessionObj instanceof HttpSession httpSession) {
                String user = extractLoggedInUser(httpSession);
                if (user != null && !user.isBlank()) {
                    sec.getUserProperties().put("authUser", user.trim());
                }
            }
        }

        private String extractLoggedInUser(HttpSession session) {
            String[] keys = { "authUser", "username", "loginUser", "user" };
            for (String key : keys) {
                Object val = session.getAttribute(key);
                if (val instanceof String str && !str.isBlank()) {
                    return str.trim();
                }
            }
            return null;
        }
    }

    private static String resolveEnvOrDefault(String key, String defaultValue) {
        String value = System.getenv(key);
        return (value != null && !value.isBlank()) ? value.trim() : defaultValue;
    }

    private static class Room {
        final String id;
        final int maxPlayers;
        // Session -> 役割番号(1..maxPlayers)
        final Map<Session, Integer> players = new ConcurrentHashMap<>();
        boolean closed = false;

        Room(String id, int maxPlayers) {
            this.id = id;
            this.maxPlayers = maxPlayers;
        }

        int allocateRole() {
            for (int role = 1; role <= maxPlayers; role++) {
                if (!players.containsValue(role)) {
                    return role;
                }
            }
            return -1;
        }

        String buildRoomJson() {
            StringBuilder sb = new StringBuilder();
            sb.append("{\"type\":\"room\",\"room\":\"")
              .append(escapeJson(id))
              .append("\",\"maxPlayers\":").append(maxPlayers)
              .append(",\"roles\":[");
            boolean first = true;
            for (int role = 1; role <= maxPlayers; role++) {
                if (players.containsValue(role)) {
                    if (!first) sb.append(",");
                    sb.append(role);
                    first = false;
                }
            }
            sb.append("]}");
            return sb.toString();
        }
    }

    @OnOpen
    public void onOpen(Session session) throws IOException {
        if (session == null) return;

        String roomId = extractRoomId(session);
        int capacity = getRoomCapacity(roomId);

        while (true) {
            Room room = rooms.computeIfAbsent(roomId, id -> new Room(id, capacity));
            int role;
            synchronized (room) {
                if (room.closed) {
                    continue;
                }
                role = room.allocateRole();
                if (role == -1) {
                    cleanupRoomIfEmpty(room);
                    safeSend(session, "{\"type\":\"full\",\"room\":\"" + escapeJson(roomId)
                            + "\",\"maxPlayers\":" + room.maxPlayers + "}");
                    try {
                        session.close();
                    } catch (IOException ignored) {}
                    return;
                }
                room.players.put(session, role);
                session.getUserProperties().put("roomId", roomId);
            }

            safeSend(session, "{\"type\":\"role\",\"role\":" + role + ",\"room\":\""
                    + escapeJson(roomId) + "\",\"maxPlayers\":" + room.maxPlayers + "}");
            broadcastRoom(room);
            return;
        }
    }

    private int getRoomCapacity(String roomId) {
        if (DEFAULT_ROOM.equals(roomId)) {
            return MAX_LOBBY_PLAYERS;
        }
        if (RANKED_ROOM_ID.equals(roomId)) {
            return MAX_RANKED_ROOM_PLAYERS;
        }
        return MAX_BATTLE_PLAYERS;
    }

    @OnMessage
    public void onMessage(String message, Session sender) {
        if (message == null || sender == null) {
            return;
        }
        if (message.length() > MAX_MESSAGE_LENGTH) {
            return;
        }
        Room room = getRoom(sender);
        if (room == null || !room.players.containsKey(sender)) {
            return;
        }

        if (RANKED_ROOM_ID.equals(room.id) && message.contains("\"type\":\"gameover\"")) {
            saveRankedMatchAsync(room.id, message, sender);
        }

        for (Session session : room.players.keySet()) {
            if (session != null && session.isOpen() && !session.equals(sender)) {
                safeSend(session, message);
            }
        }
    }

    private String resolveSessionUser(Session session) {
        if (session == null || session.getUserProperties() == null) return null;
        Object u = session.getUserProperties().get("authUser");
        return (u instanceof String s && !s.isBlank()) ? s.trim() : null;
    }

    private void saveRankedMatchAsync(String roomId, String message, Session sender) {
        String sessionUser = resolveSessionUser(sender);
        Thread.ofVirtual().start(() -> saveRankedMatch(roomId, message, sessionUser));
    }

    private void saveRankedMatch(String roomId, String message, String sessionUser) {
        Integer winnerRole = extractIntField(message, "winnerRole");
        Integer delta = extractIntField(message, "delta");
        Integer ratingAfter = extractIntField(message, "rating");
        String winnerName = extractStringField(message, "winnerName");

        if (sessionUser != null && !sessionUser.isBlank()) {
            winnerName = sessionUser.trim();
        } else if (winnerName == null || winnerName.isBlank()) {
            winnerName = winnerRole != null ? ("Player" + winnerRole) : "Unknown";
        }
        String playerKey = roomId + ":" + winnerName;

        String insertMatchSql = """
            INSERT INTO ranked_matches
              (room_id, winner_role, winner_key, winner_name, winner_delta, raw_payload)
            VALUES (?, ?, ?, ?, ?, ?)
            """;

        String upsertPlayerSql = """
            INSERT INTO ranked_players
              (player_key, player_name, rating, peak_rating, wins, losses, updated_at)
            VALUES (?, ?, COALESCE(?, 1500), COALESCE(?, 1500), 1, 0, CURRENT_TIMESTAMP)
            ON CONFLICT (player_key) DO UPDATE SET
              player_name = EXCLUDED.player_name,
              rating      = COALESCE(EXCLUDED.rating, ranked_players.rating),
              peak_rating = GREATEST(
                              ranked_players.peak_rating,
                              COALESCE(EXCLUDED.rating, ranked_players.rating)
                            ),
              wins        = ranked_players.wins + 1,
              updated_at  = CURRENT_TIMESTAMP
            """;

        try (Connection conn = DriverManager.getConnection(DB_URL, DB_USER, DB_PASSWORD)) {
            conn.setAutoCommit(false);

            try (PreparedStatement psMatch = conn.prepareStatement(insertMatchSql)) {
                psMatch.setString(1, roomId);
                if (winnerRole != null) psMatch.setInt(2, winnerRole);
                else psMatch.setNull(2, java.sql.Types.INTEGER);
                psMatch.setString(3, playerKey);
                psMatch.setString(4, winnerName);
                if (delta != null) psMatch.setInt(5, delta);
                else psMatch.setNull(5, java.sql.Types.INTEGER);
                psMatch.setString(6, message);
                psMatch.executeUpdate();
            }

            if (ratingAfter != null) {
                try (PreparedStatement psPlayer = conn.prepareStatement(upsertPlayerSql)) {
                    psPlayer.setString(1, playerKey);
                    psPlayer.setString(2, winnerName);
                    psPlayer.setInt(3, ratingAfter);
                    psPlayer.setInt(4, ratingAfter);
                    psPlayer.executeUpdate();
                }
            }

            conn.commit();
        } catch (SQLException e) {
            e.printStackTrace();
        }
    }

    private static Integer extractIntField(String json, String fieldName) {
        Matcher m = Pattern.compile("\"" + Pattern.quote(fieldName) + "\"\\s*:\\s*(-?\\d+)").matcher(json);
        if (m.find()) {
            try {
                return Integer.parseInt(m.group(1));
            } catch (NumberFormatException ignored) {}
        }
        return null;
    }

    private static String extractStringField(String json, String fieldName) {
        Matcher m = Pattern.compile("\"" + Pattern.quote(fieldName) + "\"\\s*:\\s*\"([^\"]*)\"").matcher(json);
        if (m.find()) {
            return m.group(1);
        }
        return null;
    }

    @OnClose
    public void onClose(Session session) {
        if (session == null) return;

        Room room = getRoom(session);
        if (room == null) return;

        Integer leftRole = room.players.remove(session);
        session.getUserProperties().remove("roomId");

        if (leftRole != null) {
            broadcast(room, "{\"type\":\"leave\",\"role\":" + leftRole + "}");
            broadcastRoom(room);
        }
        cleanupRoomIfEmpty(room);
    }

    @OnError
    public void onError(Session session, Throwable error) {
        if (session != null) {
            onClose(session);
        }
    }

    private Room getRoom(Session session) {
        Object roomIdObj = session.getUserProperties().get("roomId");
        if (roomIdObj instanceof String roomId) {
            return rooms.get(roomId);
        }
        return null;
    }

    private void cleanupRoomIfEmpty(Room room) {
        synchronized (room) {
            if (room.players.isEmpty()) {
                room.closed = true;
                rooms.remove(room.id, room);
            }
        }
    }

    private void broadcastRoom(Room room) {
        broadcast(room, room.buildRoomJson());
    }

    private void broadcast(Room room, String message) {
        for (Session session : room.players.keySet()) {
            if (session != null && session.isOpen()) {
                safeSend(session, message);
            }
        }
    }

    private void safeSend(Session session, String message) {
        if (session == null || !session.isOpen()) return;
        synchronized (session) {
            try {
                session.getBasicRemote().sendText(message);
            } catch (Exception ignored) {}
        }
    }

    private String extractRoomId(Session session) {
        Map<String, List<String>> params = session.getRequestParameterMap();
        if (params == null) return DEFAULT_ROOM;
        List<String> values = params.get("room");
        if (values == null || values.isEmpty()) return DEFAULT_ROOM;

        String raw = values.get(0);
        if (raw == null) return DEFAULT_ROOM;

        String trimmed = raw.trim();
        if (trimmed.isEmpty()) return DEFAULT_ROOM;

        if (trimmed.length() > MAX_ROOM_ID_LENGTH) {
            trimmed = trimmed.substring(0, MAX_ROOM_ID_LENGTH);
        }
        return trimmed;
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
}

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.HexFormat;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import jakarta.servlet.ServletException;
import jakarta.servlet.annotation.WebServlet;
import jakarta.servlet.http.HttpServlet;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;

@WebServlet("/api/auth")
public class AuthServlet extends HttpServlet {
    private static final String SESSION_USER_KEY = "loggedInUsername";

    private static final String DB_URL = resolveEnvOrDefault("PG_URL", "jdbc:postgresql://localhost:5432/smash_db");
    private static final String DB_USER = resolveEnvOrDefault("PG_USER", "postgres");
    private static final String DB_PASSWORD = resolveEnvOrDefault("PG_PASSWORD", "2580");

    private static final SecureRandom RANDOM = new SecureRandom();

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

    @Override
    protected void doGet(HttpServletRequest req, HttpServletResponse resp) throws ServletException, IOException {
        resp.setContentType("application/json; charset=UTF-8");
        HttpSession session = req.getSession(false);
        String username = session != null ? (String) session.getAttribute(SESSION_USER_KEY) : null;
        if (username != null && !username.isBlank()) {
            resp.getWriter().write("{\"ok\":true,\"loggedIn\":true,\"username\":\"" + escapeJson(username) + "\"}");
        } else {
            resp.getWriter().write("{\"ok\":true,\"loggedIn\":false,\"username\":null}");
        }
    }

    @Override
    protected void doPost(HttpServletRequest req, HttpServletResponse resp) throws ServletException, IOException {
        req.setCharacterEncoding("UTF-8");
        resp.setContentType("application/json; charset=UTF-8");

        String body = req.getReader().lines().reduce("", (a, b) -> a + b);
        String action = extractStringField(body, "action");
        if (action == null) {
            action = req.getParameter("action");
        }

        if ("logout".equals(action)) {
            HttpSession session = req.getSession(false);
            if (session != null) {
                session.invalidate();
            }
            resp.getWriter().write("{\"ok\":true,\"loggedIn\":false}");
            return;
        }

        String username = extractStringField(body, "username");
        String password = extractStringField(body, "password");
        if (username == null) username = req.getParameter("username");
        if (password == null) password = req.getParameter("password");

        username = username != null ? username.trim() : "";
        password = password != null ? password : "";

        if (username.isEmpty() || username.length() > 32) {
            resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
            resp.getWriter().write("{\"ok\":false,\"message\":\"ユーザー名は1〜32文字で入力してください。\"}");
            return;
        }
        if (password.length() < 4 || password.length() > 128) {
            resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
            resp.getWriter().write("{\"ok\":false,\"message\":\"パスワードは4文字以上で入力してください。\"}");
            return;
        }

        if ("register".equals(action)) {
            handleRegister(req, resp, username, password);
        } else if ("login".equals(action)) {
            handleLogin(req, resp, username, password);
        } else {
            resp.setStatus(HttpServletResponse.SC_BAD_REQUEST);
            resp.getWriter().write("{\"ok\":false,\"message\":\"不正なアクションです。\"}");
        }
    }

    private void handleRegister(HttpServletRequest req, HttpServletResponse resp, String username, String password)
            throws IOException {
        String checkSql = "SELECT user_id FROM users WHERE username = ?";
        String insertSql = "INSERT INTO users (username, password_hash) VALUES (?, ?)";

        try (Connection conn = DriverManager.getConnection(DB_URL, DB_USER, DB_PASSWORD)) {
            try (PreparedStatement psCheck = conn.prepareStatement(checkSql)) {
                psCheck.setString(1, username);
                try (ResultSet rs = psCheck.executeQuery()) {
                    if (rs.next()) {
                        resp.setStatus(HttpServletResponse.SC_CONFLICT);
                        resp.getWriter().write("{\"ok\":false,\"message\":\"そのユーザー名はすでに使われています。\"}");
                        return;
                    }
                }
            }

            String hash = hashPassword(password);
            try (PreparedStatement psInsert = conn.prepareStatement(insertSql)) {
                psInsert.setString(1, username);
                psInsert.setString(2, hash);
                psInsert.executeUpdate();
            }

            HttpSession session = req.getSession(true);
            session.setAttribute(SESSION_USER_KEY, username);
            resp.getWriter().write("{\"ok\":true,\"loggedIn\":true,\"username\":\"" + escapeJson(username) + "\"}");
        } catch (SQLException e) {
            e.printStackTrace();
            resp.setStatus(HttpServletResponse.SC_INTERNAL_SERVER_ERROR);
            resp.getWriter().write("{\"ok\":false,\"message\":\"データベースエラーが発生しました。\"}");
        }
    }

    private void handleLogin(HttpServletRequest req, HttpServletResponse resp, String username, String password)
            throws IOException {
        String sql = "SELECT password_hash FROM users WHERE username = ?";

        try (Connection conn = DriverManager.getConnection(DB_URL, DB_USER, DB_PASSWORD);
             PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setString(1, username);
            try (ResultSet rs = ps.executeQuery()) {
                if (!rs.next() || !verifyPassword(password, rs.getString("password_hash"))) {
                    resp.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
                    resp.getWriter().write("{\"ok\":false,\"message\":\"ユーザー名またはパスワードが違います。\"}");
                    return;
                }
            }

            HttpSession session = req.getSession(true);
            session.setAttribute(SESSION_USER_KEY, username);
            resp.getWriter().write("{\"ok\":true,\"loggedIn\":true,\"username\":\"" + escapeJson(username) + "\"}");
        } catch (SQLException e) {
            e.printStackTrace();
            resp.setStatus(HttpServletResponse.SC_INTERNAL_SERVER_ERROR);
            resp.getWriter().write("{\"ok\":false,\"message\":\"データベースエラーが発生しました。\"}");
        }
    }

    private static String hashPassword(String password) {
        byte[] salt = new byte[16];
        RANDOM.nextBytes(salt);
        String saltHex = HexFormat.of().formatHex(salt);
        String digestHex = sha256Hex(saltHex + ":" + password);
        return saltHex + ":" + digestHex;
    }

    private static boolean verifyPassword(String password, String stored) {
        if (stored == null || !stored.contains(":")) {
            return false;
        }
        String[] parts = stored.split(":", 2);
        String saltHex = parts[0];
        String expectedHex = parts[1];
        String actualHex = sha256Hex(saltHex + ":" + password);
        return MessageDigest.isEqual(
                expectedHex.getBytes(StandardCharsets.UTF_8),
                actualHex.getBytes(StandardCharsets.UTF_8)
        );
    }

    private static String sha256Hex(String input) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] hashed = md.digest(input.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hashed);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    private static String extractStringField(String json, String fieldName) {
        if (json == null) return null;
        Matcher m = Pattern.compile("\"" + Pattern.quote(fieldName) + "\"\\s*:\\s*\"([^\"]*)\"").matcher(json);
        if (m.find()) {
            return m.group(1);
        }
        return null;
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
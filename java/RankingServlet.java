import java.io.IOException;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;

import jakarta.servlet.ServletException;
import jakarta.servlet.annotation.WebServlet;
import jakarta.servlet.http.HttpServlet;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;

@WebServlet("/api/ranking")
public class RankingServlet extends HttpServlet {
    private static final String SESSION_USER_KEY = "loggedInUsername";

    private static final String DB_URL = resolveEnvOrDefault("PG_URL", "jdbc:postgresql://localhost:5432/smash_db");
    private static final String DB_USER = resolveEnvOrDefault("PG_USER", "postgres");
    private static final String DB_PASSWORD = resolveEnvOrDefault("PG_PASSWORD", "2580");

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
        req.setCharacterEncoding("UTF-8");
        resp.setContentType("application/json; charset=UTF-8");

        int limit = 20;
        String limitParam = req.getParameter("limit");
        if (limitParam != null) {
            try {
                limit = Math.max(1, Math.min(100, Integer.parseInt(limitParam)));
            } catch (NumberFormatException ignored) {
                limit = 20;
            }
        }

        HttpSession session = req.getSession(false);
        String loggedInUser = session != null ? (String) session.getAttribute(SESSION_USER_KEY) : null;

        String rankingSql =
                "SELECT player_name, rating, peak_rating, wins, losses " +
                "FROM ranked_players " +
                "WHERE player_key LIKE 'user:%' " +
                "ORDER BY rating DESC, wins DESC, player_name ASC " +
                "LIMIT ?";

        String meSql =
                "SELECT player_name, rating, peak_rating, wins, losses " +
                "FROM ranked_players " +
                "WHERE player_key = ?";

        StringBuilder sb = new StringBuilder();
        sb.append("{\"ok\":true,\"ranking\":[");

        try (Connection conn = DriverManager.getConnection(DB_URL, DB_USER, DB_PASSWORD)) {
            boolean first = true;
            try (PreparedStatement ps = conn.prepareStatement(rankingSql)) {
                ps.setInt(1, limit);
                try (ResultSet rs = ps.executeQuery()) {
                    int rank = 1;
                    while (rs.next()) {
                        if (!first) sb.append(',');
                        first = false;
                        appendPlayerJson(sb, rank++, rs);
                    }
                }
            }
            sb.append("],\"me\":");

            if (loggedInUser != null && !loggedInUser.isBlank()) {
                String cleanUser = loggedInUser.trim();
                String myKey = "user:" + cleanUser;
                try (PreparedStatement psMe = conn.prepareStatement(meSql)) {
                    psMe.setString(1, myKey);
                    try (ResultSet rsMe = psMe.executeQuery()) {
                        if (rsMe.next()) {
                            appendPlayerJson(sb, 0, rsMe);
                        } else {
                            sb.append("{\"playerName\":\"").append(escapeJson(cleanUser))
                              .append("\",\"rating\":1500,\"peakRating\":1500,\"wins\":0,\"losses\":0,\"winRate\":0.0}");
                        }
                    }
                }
            } else {
                sb.append("null");
            }

            sb.append("}");
            resp.getWriter().write(sb.toString());
        } catch (SQLException e) {
            e.printStackTrace();
            resp.setStatus(HttpServletResponse.SC_INTERNAL_SERVER_ERROR);
            resp.getWriter().write("{\"ok\":false,\"message\":\"ランキングの取得に失敗しました。\"}");
        }
    }

    private static void appendPlayerJson(StringBuilder sb, int rank, ResultSet rs) throws SQLException {
        String playerName = rs.getString("player_name");
        int rating = rs.getInt("rating");
        int peakRating = rs.getInt("peak_rating");
        int wins = rs.getInt("wins");
        int losses = rs.getInt("losses");
        int total = wins + losses;
        double winRate = total > 0 ? Math.round((wins * 1000.0) / total) / 10.0 : 0.0;

        sb.append("{");
        if (rank > 0) {
            sb.append("\"rank\":").append(rank).append(",");
        }
        sb.append("\"playerName\":\"").append(escapeJson(playerName)).append("\",")
          .append("\"rating\":").append(rating).append(",")
          .append("\"peakRating\":").append(peakRating).append(",")
          .append("\"wins\":").append(wins).append(",")
          .append("\"losses\":").append(losses).append(",")
          .append("\"winRate\":").append(winRate)
          .append("}");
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
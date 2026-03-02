// ============================================================================
// AWS Lambda: Get Interview Result
// ============================================================================
// Retrieves interview session results from DynamoDB and optionally
// fetches the full report from S3.
//
// Endpoints:
//   GET /interview-result?sessionId={id}
//   GET /interview-result?userId={id}&limit={n}
// ============================================================================

const { getItem, queryItems, TABLES } = require("../shared/dynamodb-client");
const { getJSON } = require("../shared/s3-client");
const {
  success,
  badRequest,
  notFound,
  error,
  corsPreFlight,
  getQueryParam,
} = require("../shared/response-helper");

/**
 * Lambda Handler
 */
exports.handler = async (event) => {
  // Handle CORS preflight
  if (event.httpMethod === "OPTIONS") {
    return corsPreFlight();
  }

  try {
    const sessionId = getQueryParam(event, "sessionId");
    const userId = getQueryParam(event, "userId");
    const includeFullReport = getQueryParam(event, "fullReport", "false") === "true";
    const limit = parseInt(getQueryParam(event, "limit", "10"), 10);

    // ─── Get Single Session by ID ──────────────────────────────────────

    if (sessionId) {
      const session = await getItem(TABLES.SESSIONS, { sessionId });

      if (!session) {
        return notFound(`Interview session '${sessionId}' not found`);
      }

      let result = { ...session };

      // Optionally fetch full report from S3
      if (includeFullReport && session.userdId) {
        try {
          const s3Key = `sessions/${session.userdId}/${sessionId}/report.json`;
          const fullReport = await getJSON(s3Key);
          result.fullReport = fullReport;
        } catch (s3Error) {
          console.warn("Could not fetch full report from S3:", s3Error.message);
          result.fullReport = null;
        }
      }

      return success(result);
    }

    // ─── Get All Sessions for a User ───────────────────────────────────

    if (userId) {
      const sessions = await queryItems(
        TABLES.SESSIONS,
        "userdId = :userId",
        { ":userId": userId },
        "UserIdIndex" // GSI on userdId
      );

      // Sort by date descending and apply limit
      const sortedSessions = sessions
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
        .slice(0, limit);

      // Calculate aggregate stats
      const stats = {
        totalSessions: sessions.length,
        completedSessions: sessions.filter((s) => s.status === "completed").length,
        averageScore: sessions.length > 0
          ? Math.round(
              (sessions.reduce((sum, s) => sum + (s.averageScore || 0), 0) /
                sessions.length) *
                10
            ) / 10
          : 0,
        highestScore: sessions.length > 0
          ? Math.max(...sessions.map((s) => s.averageScore || 0))
          : 0,
        gradeDistribution: sessions.reduce((dist, s) => {
          const grade = s.grade || "N/A";
          dist[grade] = (dist[grade] || 0) + 1;
          return dist;
        }, {}),
        rolesInterviewed: [...new Set(sessions.map((s) => s.role).filter(Boolean))],
      };

      return success({
        sessions: sortedSessions,
        stats,
        pagination: {
          total: sessions.length,
          returned: sortedSessions.length,
          limit,
        },
      });
    }

    // ─── No valid parameters ───────────────────────────────────────────

    return badRequest(
      "Provide either 'sessionId' or 'userId' as query parameter"
    );
  } catch (err) {
    console.error("Error retrieving interview result:", err);
    return error(`Failed to retrieve interview result: ${err.message}`);
  }
};

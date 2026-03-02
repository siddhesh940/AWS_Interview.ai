// ============================================================================
// AWS Lambda: Save Interview Session
// ============================================================================
// Saves/updates a complete interview session to DynamoDB and stores the
// full session report (analytics, transcript, scores) in S3.
//
// Endpoint: POST /save-session
// ============================================================================

const { putItem, TABLES } = require("../shared/dynamodb-client");
const { uploadJSON } = require("../shared/s3-client");
const {
  created,
  badRequest,
  error,
  corsPreFlight,
  parseBody,
} = require("../shared/response-helper");
const { randomUUID } = require("crypto");

/**
 * Lambda Handler
 */
exports.handler = async (event) => {
  // Handle CORS preflight
  if (event.httpMethod === "OPTIONS") {
    return corsPreFlight();
  }

  try {
    const body = parseBody(event);

    // ─── Validate Input ────────────────────────────────────────────────
    const {
      sessionId = randomUUID(),
      userId,
      role,
      techStack,
      difficulty,
      questions = [],
      responses = [],
      analytics = null,
      transcript = [],
      duration = 0,
      status = "completed",
      interviewerName = "AI Interviewer",
      candidateName = "",
      candidateEmail = "",
      facialAnalysis = null,
      sentimentAnalysis = null,
      tabSwitchCount = 0,
    } = body;

    if (!userId) {
      return badRequest("Missing required field: 'userId'");
    }

    const timestamp = new Date().toISOString();

    // ─── Calculate Overall Analytics ───────────────────────────────────

    let overallScore = 0;
    let totalMaxScore = 0;

    if (responses.length > 0) {
      responses.forEach((r) => {
        if (r.evaluation) {
          overallScore += r.evaluation.overallScore || 0;
          totalMaxScore += r.evaluation.maxScore || 10;
        }
      });
    }

    const averageScore = responses.length > 0
      ? Math.round((overallScore / responses.length) * 10) / 10
      : 0;

    const percentageScore = totalMaxScore > 0
      ? Math.round((overallScore / totalMaxScore) * 100)
      : 0;

    // ─── Determine Performance Grade ───────────────────────────────────

    let grade = "F";
    if (percentageScore >= 90) grade = "A+";
    else if (percentageScore >= 80) grade = "A";
    else if (percentageScore >= 70) grade = "B";
    else if (percentageScore >= 60) grade = "C";
    else if (percentageScore >= 50) grade = "D";

    // ─── Build Session Record ──────────────────────────────────────────

    const sessionRecord = {
      sessionId,
      userdId: userId,
      createdAt: timestamp,
      updatedAt: timestamp,
      status,
      role: role || "General",
      techStack: techStack || "General",
      difficulty: difficulty || "medium",
      interviewerName,
      candidateName,
      candidateEmail,
      questionCount: questions.length,
      responseCount: responses.length,
      duration,
      averageScore,
      percentageScore,
      grade,
      tabSwitchCount,
      // Store question IDs only (full data goes to S3)
      questionIds: questions.map((q) => q.id || q.questionId),
      // Store summary scores only (full evaluations go to S3)
      responseSummaries: responses.map((r) => ({
        questionId: r.questionId,
        score: r.evaluation?.overallScore || 0,
        grade: r.evaluation?.grade || "N/A",
      })),
      // GSI attributes for querying
      userSessionDate: `${userId}#${timestamp.split("T")[0]}`,
    };

    // ─── Save to DynamoDB ──────────────────────────────────────────────

    await putItem(TABLES.SESSIONS, sessionRecord);
    console.log(`Session ${sessionId} saved to DynamoDB`);

    // ─── Save Full Report to S3 ────────────────────────────────────────

    const fullReport = {
      sessionId,
      userId,
      createdAt: timestamp,
      interview: {
        role,
        techStack,
        difficulty,
        interviewerName,
        candidateName,
        candidateEmail,
        duration,
        tabSwitchCount,
      },
      questions,
      responses,
      transcript,
      analytics: {
        ...analytics,
        overallScore,
        averageScore,
        percentageScore,
        grade,
        totalQuestions: questions.length,
        totalAnswered: responses.length,
      },
      facialAnalysis,
      sentimentAnalysis,
    };

    // Store in organized S3 structure
    const s3Key = `sessions/${userId}/${sessionId}/report.json`;
    await uploadJSON(s3Key, fullReport, {
      userId,
      sessionId,
      role: role || "general",
      grade,
    });
    console.log(`Full report stored at s3://${s3Key}`);

    // Also store transcript separately for analytics
    if (transcript.length > 0) {
      await uploadJSON(
        `sessions/${userId}/${sessionId}/transcript.json`,
        { sessionId, transcript, createdAt: timestamp }
      );
    }

    // ─── Return Response ───────────────────────────────────────────────

    return created({
      sessionId,
      status,
      averageScore,
      percentageScore,
      grade,
      questionCount: questions.length,
      responseCount: responses.length,
      reportUrl: `sessions/${userId}/${sessionId}/report.json`,
    });
  } catch (err) {
    console.error("Error saving session:", err);
    return error(`Failed to save interview session: ${err.message}`);
  }
};

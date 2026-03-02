// ============================================================================
// AWS Lambda: Evaluate Interview Answer
// ============================================================================
// Uses Amazon Bedrock (Claude 3 Sonnet) to evaluate a candidate's answer
// against the question's expected key points and evaluation criteria.
// Provides detailed scoring, feedback, and improvement suggestions.
//
// Endpoint: POST /evaluate-answer
// ============================================================================

const { invokeModelJSON } = require("../shared/bedrock-client");
const { updateItem, getItem, TABLES } = require("../shared/dynamodb-client");
const { uploadJSON } = require("../shared/s3-client");
const {
  success,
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
      sessionId,
      questionId,
      question,
      answer,
      expectedKeyPoints = [],
      questionType = "technical",
      role = "Software Developer",
      transcript = null, // Optional: full conversation transcript for context
    } = body;

    if (!question || !answer) {
      return badRequest("Missing required fields: 'question' and 'answer'");
    }

    // ─── Build Bedrock Evaluation Prompt ───────────────────────────────

    const systemPrompt = `You are an expert interview evaluator at a leading tech company. 
You provide fair, constructive, and detailed feedback on interview answers. 
Your evaluations are calibrated to industry standards and help candidates 
understand exactly where they excelled and where they can improve.
Always be encouraging while being honest about areas for improvement.`;

    const keyPointsSection = expectedKeyPoints.length > 0
      ? `\n**Expected Key Points:**\n${expectedKeyPoints.map((kp, i) => `${i + 1}. ${kp}`).join("\n")}`
      : "";

    const transcriptSection = transcript
      ? `\n**Full Conversation Context:**\n${transcript}`
      : "";

    const prompt = `Evaluate the following interview answer:

**Role:** ${role}
**Question Type:** ${questionType}
**Question:** ${question}
**Candidate's Answer:** ${answer}
${keyPointsSection}
${transcriptSection}

Provide a comprehensive evaluation in this EXACT JSON format:
\`\`\`json
{
  "overallScore": 8.5,
  "maxScore": 10,
  "grade": "A|B|C|D|F",
  "scores": {
    "technicalAccuracy": {
      "score": 8,
      "maxScore": 10,
      "feedback": "Specific feedback about technical accuracy"
    },
    "communication": {
      "score": 7,
      "maxScore": 10,
      "feedback": "Feedback about clarity, structure, conciseness"
    },
    "problemSolving": {
      "score": 9,
      "maxScore": 10,
      "feedback": "Feedback about analytical thinking and approach"
    },
    "completeness": {
      "score": 7,
      "maxScore": 10,
      "feedback": "How thoroughly were key points covered"
    },
    "confidence": {
      "score": 8,
      "maxScore": 10,
      "feedback": "Assessment of confidence and conviction in the answer"
    }
  },
  "keyPointsCovered": ["points from expected list that were addressed"],
  "keyPointsMissed": ["points from expected list that were not addressed"],
  "strengths": [
    {
      "area": "Area of strength",
      "description": "What the candidate did well"
    }
  ],
  "weaknesses": [
    {
      "area": "Area for improvement",
      "description": "What could be better",
      "severity": "high|medium|low"
    }
  ],
  "improvements": [
    {
      "title": "Specific improvement suggestion",
      "description": "How to improve this aspect",
      "example": "An example of a better response for this point"
    }
  ],
  "idealAnswer": "A concise version of what an ideal answer would include",
  "sentimentAnalysis": {
    "overall": "positive|neutral|negative",
    "confidence": 0.85,
    "clarity": 0.78,
    "enthusiasm": 0.70
  },
  "followUpSuggestion": "A follow-up question the interviewer might ask based on this answer"
}
\`\`\`

Be specific and actionable in all feedback. Reference exact parts of the candidate's answer.`;

    // ─── Invoke Bedrock ────────────────────────────────────────────────

    console.log(`Evaluating answer for question: "${question.substring(0, 50)}..."`);

    const evaluation = await invokeModelJSON(prompt, systemPrompt, {
      temperature: 0.3, // Low temperature for consistent scoring
      maxTokens: 4096,
    });

    // ─── Enrich with metadata ──────────────────────────────────────────

    const evaluationId = randomUUID();
    const timestamp = new Date().toISOString();

    const enrichedEvaluation = {
      evaluationId,
      evaluatedAt: timestamp,
      questionId: questionId || null,
      ...evaluation,
    };

    // ─── Update DynamoDB Session (if sessionId provided) ───────────────

    if (sessionId) {
      try {
        // Get existing session
        const session = await getItem(TABLES.SESSIONS, { sessionId });

        if (session) {
          const responses = session.responses || [];
          responses.push({
            questionId: questionId || responses.length + 1,
            question,
            answer,
            evaluation: enrichedEvaluation,
            timestamp,
          });

          // Calculate running average score
          const avgScore =
            responses.reduce((sum, r) => sum + (r.evaluation?.overallScore || 0), 0) /
            responses.length;

          await updateItem(
            TABLES.SESSIONS,
            { sessionId },
            "SET responses = :responses, updatedAt = :updatedAt, #s = :status, averageScore = :avgScore",
            {
              ":responses": responses,
              ":updatedAt": timestamp,
              ":status": "in_progress",
              ":avgScore": Math.round(avgScore * 10) / 10,
            },
            { "#s": "status" }
          );

          console.log(`Session ${sessionId} updated with evaluation`);
        }
      } catch (dbError) {
        console.error("Error updating session:", dbError);
        // Don't fail the request — evaluation is still valid
      }
    }

    // ─── Store evaluation in S3 ────────────────────────────────────────

    await uploadJSON(
      `evaluations/${evaluationId}.json`,
      { question, answer, ...enrichedEvaluation },
      { sessionId: sessionId || "standalone" }
    );

    // ─── Return Response ───────────────────────────────────────────────

    return success(enrichedEvaluation);
  } catch (err) {
    console.error("Error evaluating answer:", err);
    return error(`Failed to evaluate answer: ${err.message}`);
  }
};

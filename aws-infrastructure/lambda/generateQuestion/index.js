// ============================================================================
// AWS Lambda: Generate Interview Question
// ============================================================================
// Uses Amazon Bedrock (Claude 3 Sonnet) to generate tailored interview
// questions based on the candidate's role, tech stack, and difficulty level.
//
// Endpoint: POST /generate-question
// ============================================================================

const { invokeModelJSON } = require("../shared/bedrock-client");
const { putItem, TABLES } = require("../shared/dynamodb-client");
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
      role,
      techStack,
      difficulty = "medium",
      questionCount = 5,
      questionType = "mixed",
      sessionId,
      userId,
      includeFollowUps = true,
    } = body;

    if (!role) {
      return badRequest("Missing required field: 'role' (e.g., 'Backend Developer')");
    }

    // ─── Build Bedrock Prompt ──────────────────────────────────────────

    const systemPrompt = `You are an expert technical interviewer at a top-tier tech company. 
You specialize in conducting structured, insightful interviews that accurately assess 
a candidate's skills and potential. Generate questions that are practical, relevant, 
and progressively reveal the candidate's depth of understanding.`;

    const prompt = `Generate ${questionCount} interview questions for a **${role}** position.

**Technical Stack:** ${techStack || "General"}
**Difficulty Level:** ${difficulty} (easy/medium/hard)
**Question Types:** ${questionType} (technical/behavioral/situational/mixed)
**Include Follow-ups:** ${includeFollowUps}

Requirements:
1. Questions should be progressively challenging
2. Include a mix of theoretical and practical questions
3. Each question should have clear evaluation criteria
4. For technical questions, include expected key points in the answer
5. For behavioral questions, describe what a strong answer looks like

Return a JSON object with this EXACT structure:
\`\`\`json
{
  "questions": [
    {
      "id": 1,
      "text": "The interview question text",
      "type": "technical|behavioral|situational",
      "difficulty": "easy|medium|hard",
      "category": "e.g., System Design, Data Structures, Leadership",
      "expectedKeyPoints": ["key point 1", "key point 2", "key point 3"],
      "followUp": "A follow-up question to dig deeper",
      "timeLimit": 120,
      "maxScore": 10,
      "evaluationCriteria": {
        "technicalAccuracy": 4,
        "communication": 3,
        "problemSolving": 3
      }
    }
  ],
  "metadata": {
    "role": "${role}",
    "totalQuestions": ${questionCount},
    "estimatedDuration": "minutes",
    "difficultyDistribution": {
      "easy": 0,
      "medium": 0,
      "hard": 0
    }
  }
}
\`\`\``;

    // ─── Invoke Bedrock ────────────────────────────────────────────────

    console.log(`Generating ${questionCount} questions for role: ${role}`);

    const generatedData = await invokeModelJSON(prompt, systemPrompt, {
      temperature: 0.7,
      maxTokens: 4096,
    });

    // ─── Enrich Response ───────────────────────────────────────────────

    const questionSetId = randomUUID();
    const timestamp = new Date().toISOString();

    const enrichedResponse = {
      questionSetId,
      generatedAt: timestamp,
      ...generatedData,
    };

    // ─── Save to DynamoDB (if sessionId provided) ──────────────────────

    if (sessionId && userId) {
      await putItem(TABLES.SESSIONS, {
        sessionId,
        userdId: userId,
        createdAt: timestamp,
        updatedAt: timestamp,
        status: "questions_generated",
        role,
        techStack: techStack || "General",
        difficulty,
        questionSetId,
        questions: generatedData.questions,
        metadata: generatedData.metadata,
        responses: [],
        analytics: null,
      });

      console.log(`Session ${sessionId} saved to DynamoDB`);
    }

    // ─── Save question set to S3 for audit/analytics ───────────────────

    await uploadJSON(
      `questions/${questionSetId}.json`,
      enrichedResponse,
      { role, difficulty, generatedBy: "bedrock-claude-3" }
    );

    console.log(`Question set ${questionSetId} stored in S3`);

    // ─── Return Response ───────────────────────────────────────────────

    return success(enrichedResponse);
  } catch (err) {
    console.error("Error generating questions:", err);
    return error(`Failed to generate questions: ${err.message}`);
  }
};

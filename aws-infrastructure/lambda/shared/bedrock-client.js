// ============================================================================
// AWS Lambda: Shared Amazon Bedrock Client
// ============================================================================
// Provides a reusable Bedrock Runtime client for invoking foundation models.
// Default model: anthropic.claude-3-sonnet (can be overridden via env vars)
// ============================================================================

const {
  BedrockRuntimeClient,
  InvokeModelCommand,
} = require("@aws-sdk/client-bedrock-runtime");

const bedrockClient = new BedrockRuntimeClient({
  region: process.env.AWS_REGION || "us-east-1",
});

// Default model ID — Claude 3 Sonnet on Bedrock
const DEFAULT_MODEL_ID = process.env.BEDROCK_MODEL_ID || "anthropic.claude-3-sonnet-20240229-v1:0";

/**
 * Invoke a Bedrock foundation model with a prompt
 *
 * @param {string} prompt - The user prompt to send
 * @param {string} systemPrompt - System-level instructions
 * @param {object} options - Additional options (maxTokens, temperature, modelId)
 * @returns {Promise<string>} - The model's text response
 */
const invokeModel = async (prompt, systemPrompt = "", options = {}) => {
  const {
    maxTokens = 4096,
    temperature = 0.7,
    topP = 0.9,
    modelId = DEFAULT_MODEL_ID,
  } = options;

  // Build request body for Claude on Bedrock (Anthropic Messages API format)
  const requestBody = {
    anthropic_version: "bedrock-2023-05-31",
    max_tokens: maxTokens,
    temperature,
    top_p: topP,
    messages: [
      {
        role: "user",
        content: prompt,
      },
    ],
  };

  // Add system prompt if provided
  if (systemPrompt) {
    requestBody.system = systemPrompt;
  }

  const command = new InvokeModelCommand({
    modelId,
    contentType: "application/json",
    accept: "application/json",
    body: JSON.stringify(requestBody),
  });

  const response = await bedrockClient.send(command);
  const responseBody = JSON.parse(new TextDecoder().decode(response.body));

  // Extract text from Claude's response format
  if (responseBody.content && responseBody.content.length > 0) {
    return responseBody.content[0].text;
  }

  throw new Error("No content in Bedrock response");
};

/**
 * Invoke Bedrock and parse the response as JSON
 *
 * @param {string} prompt
 * @param {string} systemPrompt
 * @param {object} options
 * @returns {Promise<object>} - Parsed JSON object from model response
 */
const invokeModelJSON = async (prompt, systemPrompt = "", options = {}) => {
  const response = await invokeModel(prompt, systemPrompt, {
    ...options,
    temperature: options.temperature || 0.3, // Lower temp for structured output
  });

  // Extract JSON from response (handles markdown code blocks)
  const jsonMatch = response.match(/```(?:json)?\s*([\s\S]*?)```/);
  const jsonString = jsonMatch ? jsonMatch[1].trim() : response.trim();

  try {
    return JSON.parse(jsonString);
  } catch (parseError) {
    console.error("Failed to parse Bedrock JSON response:", response);
    throw new Error(`Invalid JSON from Bedrock: ${parseError.message}`);
  }
};

/**
 * Invoke Amazon Titan model (alternative to Claude)
 */
const invokeTitanModel = async (prompt, options = {}) => {
  const {
    maxTokens = 4096,
    temperature = 0.7,
    modelId = "amazon.titan-text-express-v1",
  } = options;

  const requestBody = {
    inputText: prompt,
    textGenerationConfig: {
      maxTokenCount: maxTokens,
      temperature,
      topP: 0.9,
    },
  };

  const command = new InvokeModelCommand({
    modelId,
    contentType: "application/json",
    accept: "application/json",
    body: JSON.stringify(requestBody),
  });

  const response = await bedrockClient.send(command);
  const responseBody = JSON.parse(new TextDecoder().decode(response.body));

  return responseBody.results[0].outputText;
};

module.exports = {
  bedrockClient,
  invokeModel,
  invokeModelJSON,
  invokeTitanModel,
  DEFAULT_MODEL_ID,
};

// ============================================================================
// AWS Lambda: Manage User
// ============================================================================
// CRUD operations for user profiles in DynamoDB.
//
// Endpoints:
//   POST   /user          — Create/update user profile
//   GET    /user?id={id}  — Get user profile
// ============================================================================

const { putItem, getItem, updateItem, TABLES } = require("../shared/dynamodb-client");
const {
  success,
  created,
  badRequest,
  notFound,
  error,
  corsPreFlight,
  parseBody,
  getQueryParam,
} = require("../shared/response-helper");
require("crypto");

/**
 * Lambda Handler
 */
exports.handler = async (event) => {
  // Handle CORS preflight
  if (event.httpMethod === "OPTIONS") {
    return corsPreFlight();
  }

  try {
    switch (event.httpMethod) {
      case "POST":
        return await handleCreateOrUpdate(event);
      case "GET":
        return await handleGet(event);
      default:
        return badRequest(`Unsupported method: ${event.httpMethod}`);
    }
  } catch (err) {
    console.error("Error in manageUser:", err);
    return error(`User operation failed: ${err.message}`);
  }
};

/**
 * Create or update a user profile
 */
async function handleCreateOrUpdate(event) {
  const body = parseBody(event);

  const {
    userId,
    email,
    name,
    organizationId = null,
    plan = "free",
    imageUrl = null,
  } = body;

  if (!userId || !email) {
    return badRequest("Missing required fields: 'userId' and 'email'");
  }

  const timestamp = new Date().toISOString();

  // Check if user already exists
  const existingUser = await getItem(TABLES.USERS, { userId });

  if (existingUser) {
    // Update existing user
    const updated = await updateItem(
      TABLES.USERS,
      { userId },
      "SET #n = :name, email = :email, updatedAt = :updatedAt, imageUrl = :imageUrl",
      {
        ":name": name || existingUser.name,
        ":email": email,
        ":updatedAt": timestamp,
        ":imageUrl": imageUrl || existingUser.imageUrl,
      },
      { "#n": "name" }
    );

    return success({ ...updated, isNew: false });
  }

  // Create new user
  const userRecord = {
    userId,
    email,
    name: name || "",
    organizationId,
    plan,
    imageUrl,
    createdAt: timestamp,
    updatedAt: timestamp,
    totalInterviews: 0,
    averageScore: 0,
    highestScore: 0,
    streakDays: 0,
    lastInterviewDate: null,
  };

  await putItem(TABLES.USERS, userRecord);
  console.log(`User ${userId} created`);

  return created({ ...userRecord, isNew: true });
}

/**
 * Get a user profile by ID
 */
async function handleGet(event) {
  const userId = getQueryParam(event, "id");

  if (!userId) {
    return badRequest("Missing query parameter: 'id'");
  }

  const user = await getItem(TABLES.USERS, { userId });

  if (!user) {
    return notFound(`User '${userId}' not found`);
  }

  return success(user);
}

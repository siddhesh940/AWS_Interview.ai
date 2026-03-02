// ============================================================================
// AWS Lambda: Shared DynamoDB Client
// ============================================================================
// Reusable DynamoDB DocumentClient for all Lambda functions.
// Uses AWS SDK v3 for optimal cold-start performance.
// ============================================================================

const { DynamoDBClient } = require("@aws-sdk/client-dynamodb");
const {
  DynamoDBDocumentClient,
  PutCommand,
  GetCommand,
  QueryCommand,
  UpdateCommand,
  DeleteCommand,
  ScanCommand,
} = require("@aws-sdk/lib-dynamodb");

const client = new DynamoDBClient({
  region: process.env.AWS_REGION || "ap-south-1",
});

const dynamodb = DynamoDBDocumentClient.from(client, {
  marshallOptions: {
    removeUndefinedValues: true,
    convertEmptyValues: true,
  },
});

// ─── Table Names (from environment variables) ────────────────────────────────

const TABLES = {
  USERS: process.env.USERS_TABLE || "InterviewAI_Users",
  SESSIONS: process.env.SESSIONS_TABLE || "InterviewAI_Sessions",
  FEEDBACK: process.env.FEEDBACK_TABLE || "InterviewAI_Feedback",
};

// ─── Helper Functions ────────────────────────────────────────────────────────

/**
 * Put an item into a DynamoDB table
 */
const putItem = async (tableName, item) => {
  const command = new PutCommand({
    TableName: tableName,
    Item: item,
  });
  return dynamodb.send(command);
};

/**
 * Get an item by its primary key
 */
const getItem = async (tableName, key) => {
  const command = new GetCommand({
    TableName: tableName,
    Key: key,
  });
  const result = await dynamodb.send(command);
  return result.Item || null;
};

/**
 * Query items using a key condition expression
 */
const queryItems = async (tableName, keyCondition, expressionValues, indexName = null) => {
  const params = {
    TableName: tableName,
    KeyConditionExpression: keyCondition,
    ExpressionAttributeValues: expressionValues,
  };
  if (indexName) {
    params.IndexName = indexName;
  }
  const command = new QueryCommand(params);
  const result = await dynamodb.send(command);
  return result.Items || [];
};

/**
 * Update an item in DynamoDB
 */
const updateItem = async (tableName, key, updateExpression, expressionValues, expressionNames = null) => {
  const params = {
    TableName: tableName,
    Key: key,
    UpdateExpression: updateExpression,
    ExpressionAttributeValues: expressionValues,
    ReturnValues: "ALL_NEW",
  };
  if (expressionNames) {
    params.ExpressionAttributeNames = expressionNames;
  }
  const command = new UpdateCommand(params);
  const result = await dynamodb.send(command);
  return result.Attributes;
};

/**
 * Delete an item from DynamoDB
 */
const deleteItem = async (tableName, key) => {
  const command = new DeleteCommand({
    TableName: tableName,
    Key: key,
  });
  return dynamodb.send(command);
};

/**
 * Scan a table (use sparingly — prefer queries)
 */
const scanTable = async (tableName, filterExpression = null, expressionValues = null) => {
  const params = { TableName: tableName };
  if (filterExpression) {
    params.FilterExpression = filterExpression;
    params.ExpressionAttributeValues = expressionValues;
  }
  const command = new ScanCommand(params);
  const result = await dynamodb.send(command);
  return result.Items || [];
};

module.exports = {
  dynamodb,
  TABLES,
  putItem,
  getItem,
  queryItems,
  updateItem,
  deleteItem,
  scanTable,
};

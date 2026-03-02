// ============================================================================
// AWS Lambda: Shared Response Helper
// ============================================================================
// Standardized API Gateway response formatting with CORS support.
// ============================================================================

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": process.env.ALLOWED_ORIGIN || "*",
  "Access-Control-Allow-Headers": "Content-Type,Authorization,X-Api-Key",
  "Access-Control-Allow-Methods": "GET,POST,PUT,DELETE,OPTIONS",
  "Content-Type": "application/json",
};

/**
 * Success response (200)
 */
const success = (data, statusCode = 200) => ({
  statusCode,
  headers: CORS_HEADERS,
  body: JSON.stringify({
    success: true,
    data,
    timestamp: new Date().toISOString(),
  }),
});

/**
 * Created response (201)
 */
const created = (data) => success(data, 201);

/**
 * Error response
 */
const error = (message, statusCode = 500, details = null) => ({
  statusCode,
  headers: CORS_HEADERS,
  body: JSON.stringify({
    success: false,
    error: message,
    details,
    timestamp: new Date().toISOString(),
  }),
});

/**
 * Bad request (400)
 */
const badRequest = (message = "Bad request", details = null) =>
  error(message, 400, details);

/**
 * Not found (404)
 */
const notFound = (message = "Resource not found") => error(message, 404);

/**
 * Unauthorized (401)
 */
const unauthorized = (message = "Unauthorized") => error(message, 401);

/**
 * CORS preflight response
 */
const corsPreFlight = () => ({
  statusCode: 200,
  headers: CORS_HEADERS,
  body: "",
});

/**
 * Parse request body safely
 */
const parseBody = (event) => {
  try {
    if (!event.body) return {};
    return typeof event.body === "string" ? JSON.parse(event.body) : event.body;
  } catch {
    return {};
  }
};

/**
 * Extract path parameters
 */
const getPathParam = (event, paramName) => {
  return event.pathParameters?.[paramName] || null;
};

/**
 * Extract query string parameters
 */
const getQueryParam = (event, paramName, defaultValue = null) => {
  return event.queryStringParameters?.[paramName] || defaultValue;
};

module.exports = {
  CORS_HEADERS,
  success,
  created,
  error,
  badRequest,
  notFound,
  unauthorized,
  corsPreFlight,
  parseBody,
  getPathParam,
  getQueryParam,
};

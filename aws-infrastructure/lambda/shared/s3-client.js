// ============================================================================
// AWS Lambda: Shared S3 Client
// ============================================================================
// Reusable S3 client for storing interview logs, reports, and analytics.
// ============================================================================

const {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  ListObjectsV2Command,
} = require("@aws-sdk/client-s3");
const { getSignedUrl } = require("@aws-sdk/s3-request-presigner");

const s3Client = new S3Client({
  region: process.env.AWS_REGION || "ap-south-1",
});

const BUCKET_NAME = process.env.S3_BUCKET_NAME || "interview-ai-storage";

/**
 * Upload a JSON object to S3
 */
const uploadJSON = async (key, data, metadata = {}) => {
  const command = new PutObjectCommand({
    Bucket: BUCKET_NAME,
    Key: key,
    Body: JSON.stringify(data, null, 2),
    ContentType: "application/json",
    Metadata: metadata,
  });
  return s3Client.send(command);
};

/**
 * Upload a raw buffer/file to S3
 */
const uploadFile = async (key, body, contentType, metadata = {}) => {
  const command = new PutObjectCommand({
    Bucket: BUCKET_NAME,
    Key: key,
    Body: body,
    ContentType: contentType,
    Metadata: metadata,
  });
  return s3Client.send(command);
};

/**
 * Get a JSON object from S3
 */
const getJSON = async (key) => {
  const command = new GetObjectCommand({
    Bucket: BUCKET_NAME,
    Key: key,
  });
  const response = await s3Client.send(command);
  const bodyString = await streamToString(response.Body);
  return JSON.parse(bodyString);
};

/**
 * Get a file from S3
 */
const getFile = async (key) => {
  const command = new GetObjectCommand({
    Bucket: BUCKET_NAME,
    Key: key,
  });
  return s3Client.send(command);
};

/**
 * Generate a pre-signed URL for temporary access
 */
const getPresignedUrl = async (key, expiresIn = 3600) => {
  const command = new GetObjectCommand({
    Bucket: BUCKET_NAME,
    Key: key,
  });
  return getSignedUrl(s3Client, command, { expiresIn });
};

/**
 * Delete an object from S3
 */
const deleteObject = async (key) => {
  const command = new DeleteObjectCommand({
    Bucket: BUCKET_NAME,
    Key: key,
  });
  return s3Client.send(command);
};

/**
 * List objects in a prefix/folder
 */
const listObjects = async (prefix, maxKeys = 100) => {
  const command = new ListObjectsV2Command({
    Bucket: BUCKET_NAME,
    Prefix: prefix,
    MaxKeys: maxKeys,
  });
  const result = await s3Client.send(command);
  return result.Contents || [];
};

/**
 * Convert a readable stream to string
 */
const streamToString = (stream) => {
  return new Promise((resolve, reject) => {
    const chunks = [];
    stream.on("data", (chunk) => chunks.push(chunk));
    stream.on("end", () => resolve(Buffer.concat(chunks).toString("utf-8")));
    stream.on("error", reject);
  });
};

module.exports = {
  s3Client,
  BUCKET_NAME,
  uploadJSON,
  uploadFile,
  getJSON,
  getFile,
  getPresignedUrl,
  deleteObject,
  listObjects,
};

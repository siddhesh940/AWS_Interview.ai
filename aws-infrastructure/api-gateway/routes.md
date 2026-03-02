# API Gateway Routes — Interview.AI

## Overview

Amazon API Gateway (REST API) acts as the single entry point for all backend operations.
All routes are proxied to AWS Lambda functions.

**Base URL:** `https://{api-id}.execute-api.ap-south-1.amazonaws.com/prod`

---

## Route Definitions

### 1. Question Generation

| Property | Value |
|----------|-------|
| **Method** | `POST` |
| **Path** | `/generate-question` |
| **Lambda** | `InterviewAI_GenerateQuestion` |
| **Description** | Generate AI-powered interview questions using Amazon Bedrock |

**Request Body:**
```json
{
  "role": "Backend Developer",
  "techStack": "Node.js, AWS, MongoDB",
  "difficulty": "medium",
  "questionCount": 5,
  "questionType": "mixed",
  "sessionId": "optional-uuid",
  "userId": "optional-clerk-user-id",
  "includeFollowUps": true
}
```

**Response (200):**
```json
{
  "success": true,
  "data": {
    "questionSetId": "uuid",
    "generatedAt": "2026-03-02T09:00:00.000Z",
    "questions": [
      {
        "id": 1,
        "text": "Explain event-driven architecture...",
        "type": "technical",
        "difficulty": "medium",
        "category": "System Design",
        "expectedKeyPoints": ["decoupling", "message queues", "scalability"],
        "followUp": "How would you handle failed events?",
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
      "role": "Backend Developer",
      "totalQuestions": 5,
      "estimatedDuration": "25 minutes"
    }
  }
}
```

---

### 2. Answer Evaluation

| Property | Value |
|----------|-------|
| **Method** | `POST` |
| **Path** | `/evaluate-answer` |
| **Lambda** | `InterviewAI_EvaluateAnswer` |
| **Description** | AI evaluation of candidate's answer with detailed scoring |

**Request Body:**
```json
{
  "sessionId": "session-uuid",
  "questionId": 1,
  "question": "Explain event-driven architecture...",
  "answer": "Event-driven architecture is a design pattern where...",
  "expectedKeyPoints": ["decoupling", "message queues", "scalability"],
  "questionType": "technical",
  "role": "Backend Developer"
}
```

**Response (200):**
```json
{
  "success": true,
  "data": {
    "evaluationId": "uuid",
    "overallScore": 8.5,
    "maxScore": 10,
    "grade": "A",
    "scores": {
      "technicalAccuracy": { "score": 8, "maxScore": 10, "feedback": "..." },
      "communication": { "score": 7, "maxScore": 10, "feedback": "..." },
      "problemSolving": { "score": 9, "maxScore": 10, "feedback": "..." },
      "completeness": { "score": 7, "maxScore": 10, "feedback": "..." },
      "confidence": { "score": 8, "maxScore": 10, "feedback": "..." }
    },
    "strengths": [...],
    "weaknesses": [...],
    "improvements": [...],
    "idealAnswer": "..."
  }
}
```

---

### 3. Save Interview Session

| Property | Value |
|----------|-------|
| **Method** | `POST` |
| **Path** | `/save-session` |
| **Lambda** | `InterviewAI_SaveSession` |
| **Description** | Save complete interview session to DynamoDB and S3 |

**Request Body:**
```json
{
  "sessionId": "uuid",
  "userId": "clerk-user-id",
  "role": "Backend Developer",
  "techStack": "Node.js, AWS",
  "difficulty": "medium",
  "questions": [...],
  "responses": [...],
  "transcript": [...],
  "duration": 1800,
  "status": "completed",
  "candidateName": "John Doe",
  "candidateEmail": "john@email.com",
  "tabSwitchCount": 0
}
```

**Response (201):**
```json
{
  "success": true,
  "data": {
    "sessionId": "uuid",
    "status": "completed",
    "averageScore": 7.8,
    "percentageScore": 78,
    "grade": "B",
    "questionCount": 5,
    "responseCount": 5,
    "reportUrl": "sessions/{userId}/{sessionId}/report.json"
  }
}
```

---

### 4. Get Interview Result

| Property | Value |
|----------|-------|
| **Method** | `GET` |
| **Path** | `/interview-result` |
| **Lambda** | `InterviewAI_GetResult` |
| **Description** | Retrieve session results and analytics |

**Query Parameters:**

| Param | Required | Description |
|-------|----------|-------------|
| `sessionId` | One of | Specific session ID |
| `userId` | One of | User ID for all sessions |
| `fullReport` | No | `true` to include S3 report |
| `limit` | No | Max results (default: 10) |

**Response (200) — Single Session:**
```json
{
  "success": true,
  "data": {
    "sessionId": "uuid",
    "role": "Backend Developer",
    "averageScore": 7.8,
    "grade": "B",
    "status": "completed",
    "responseSummaries": [...]
  }
}
```

**Response (200) — User Sessions:**
```json
{
  "success": true,
  "data": {
    "sessions": [...],
    "stats": {
      "totalSessions": 12,
      "completedSessions": 10,
      "averageScore": 7.5,
      "highestScore": 9.2,
      "gradeDistribution": { "A": 3, "B": 5, "C": 2 },
      "rolesInterviewed": ["Backend Developer", "Frontend Developer"]
    },
    "pagination": { "total": 12, "returned": 10, "limit": 10 }
  }
}
```

---

### 5. User Management

| Property | Value |
|----------|-------|
| **Method** | `POST` |
| **Path** | `/user` |
| **Lambda** | `InterviewAI_ManageUser` |
| **Description** | Create or update user profile |

| Property | Value |
|----------|-------|
| **Method** | `GET` |
| **Path** | `/user` |
| **Lambda** | `InterviewAI_ManageUser` |
| **Description** | Get user profile by ID |

---

## CORS Configuration

All routes include CORS headers:
```
Access-Control-Allow-Origin: *   (restrict to Amplify domain in production)
Access-Control-Allow-Headers: Content-Type, Authorization, X-Api-Key
Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS
```

Each route has an `OPTIONS` method configured with a Mock integration for CORS preflight.

---

## API Gateway CLI Setup

```bash
# 1. Create REST API
aws apigateway create-rest-api \
  --name "InterviewAI-API" \
  --description "Interview.AI Serverless Backend" \
  --endpoint-configuration '{"types":["REGIONAL"]}' \
  --region ap-south-1

# 2. Get the API ID (from output of step 1)
API_ID=<your-api-id>

# 3. Get root resource ID
aws apigateway get-resources --rest-api-id $API_ID --region ap-south-1

# 4. Create resources for each path
ROOT_ID=<root-resource-id>

# /generate-question
aws apigateway create-resource \
  --rest-api-id $API_ID \
  --parent-id $ROOT_ID \
  --path-part "generate-question" \
  --region ap-south-1

# /evaluate-answer
aws apigateway create-resource \
  --rest-api-id $API_ID \
  --parent-id $ROOT_ID \
  --path-part "evaluate-answer" \
  --region ap-south-1

# /save-session
aws apigateway create-resource \
  --rest-api-id $API_ID \
  --parent-id $ROOT_ID \
  --path-part "save-session" \
  --region ap-south-1

# /interview-result
aws apigateway create-resource \
  --rest-api-id $API_ID \
  --parent-id $ROOT_ID \
  --path-part "interview-result" \
  --region ap-south-1

# /user
aws apigateway create-resource \
  --rest-api-id $API_ID \
  --parent-id $ROOT_ID \
  --path-part "user" \
  --region ap-south-1

# 5. For each resource, create PUT METHOD + LAMBDA INTEGRATION
# (See DEPLOYMENT_GUIDE.md for full commands)

# 6. Deploy to 'prod' stage
aws apigateway create-deployment \
  --rest-api-id $API_ID \
  --stage-name prod \
  --region ap-south-1
```

---

## Route Summary Table

| Method | Path | Lambda Function | Description |
|--------|------|----------------|-------------|
| `POST` | `/generate-question` | `InterviewAI_GenerateQuestion` | Generate AI questions via Bedrock |
| `POST` | `/evaluate-answer` | `InterviewAI_EvaluateAnswer` | Evaluate answers via Bedrock |
| `POST` | `/save-session` | `InterviewAI_SaveSession` | Save session to DynamoDB + S3 |
| `GET` | `/interview-result` | `InterviewAI_GetResult` | Retrieve results |
| `POST` | `/user` | `InterviewAI_ManageUser` | Create/update user |
| `GET` | `/user` | `InterviewAI_ManageUser` | Get user profile |
| `OPTIONS` | `*` | Mock Integration | CORS preflight |

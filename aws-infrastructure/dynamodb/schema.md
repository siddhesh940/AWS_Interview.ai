# DynamoDB Schema Design — Interview.AI

## Overview

Three DynamoDB tables store users, interview sessions, and feedback results.
All tables are designed for **on-demand capacity** (pay-per-request) — ideal for hackathon prototypes.

---

## Table 1: `InterviewAI_Users`

Stores user profiles and cumulative statistics.

| Attribute | Type | Key | Description |
|-----------|------|-----|-------------|
| `userId` | String | **PK** | Unique user ID (from Clerk auth) |
| `email` | String | — | User email address |
| `name` | String | — | Full name |
| `organizationId` | String | — | Organization/team ID |
| `plan` | String | — | `free` \| `pro` \| `free_trial_over` |
| `imageUrl` | String | — | Profile picture URL |
| `createdAt` | String (ISO) | — | Account creation timestamp |
| `updatedAt` | String (ISO) | — | Last update timestamp |
| `totalInterviews` | Number | — | Total interviews completed |
| `averageScore` | Number | — | Running average score |
| `highestScore` | Number | — | Best interview score |
| `streakDays` | Number | — | Consecutive practice days |
| `lastInterviewDate` | String (ISO) | — | Date of last interview |

### Indexes

| Index | Key Schema | Projection |
|-------|-----------|------------|
| `EmailIndex` (GSI) | PK: `email` | ALL |

### CLI Command

```bash
aws dynamodb create-table \
  --table-name InterviewAI_Users \
  --attribute-definitions \
    AttributeName=userId,AttributeType=S \
    AttributeName=email,AttributeType=S \
  --key-schema \
    AttributeName=userId,KeyType=HASH \
  --global-secondary-indexes \
    '[{"IndexName":"EmailIndex","KeySchema":[{"AttributeName":"email","KeyType":"HASH"}],"Projection":{"ProjectionType":"ALL"}}]' \
  --billing-mode PAY_PER_REQUEST \
  --region ap-south-1
```

---

## Table 2: `InterviewAI_Sessions`

Stores interview session metadata and summary scores. Full details stored in S3.

| Attribute | Type | Key | Description |
|-----------|------|-----|-------------|
| `sessionId` | String (UUID) | **PK** | Unique session identifier |
| `userdId` | String | — | User who took the interview |
| `createdAt` | String (ISO) | — | Session start time |
| `updatedAt` | String (ISO) | — | Last update time |
| `status` | String | — | `questions_generated` \| `in_progress` \| `completed` \| `abandoned` |
| `role` | String | — | Interview role (e.g., "Backend Developer") |
| `techStack` | String | — | Technologies tested |
| `difficulty` | String | — | `easy` \| `medium` \| `hard` |
| `interviewerName` | String | — | AI interviewer persona name |
| `candidateName` | String | — | Candidate's full name |
| `candidateEmail` | String | — | Candidate's email |
| `questionCount` | Number | — | Total questions in the session |
| `responseCount` | Number | — | Questions answered |
| `duration` | Number | — | Session duration in seconds |
| `averageScore` | Number | — | Average score across all answers |
| `percentageScore` | Number | — | Overall percentage (0–100) |
| `grade` | String | — | `A+` \| `A` \| `B` \| `C` \| `D` \| `F` |
| `tabSwitchCount` | Number | — | Tab switches during interview |
| `questionIds` | List | — | Array of question IDs |
| `responseSummaries` | List | — | `[{questionId, score, grade}]` |
| `questions` | List/Map | — | Full questions (for active sessions) |
| `responses` | List/Map | — | Full responses with evaluations |
| `metadata` | Map | — | Generation metadata |
| `userSessionDate` | String | — | `{userId}#{date}` for GSI queries |

### Indexes

| Index | Key Schema | Projection |
|-------|-----------|------------|
| `UserIdIndex` (GSI) | PK: `userdId` | ALL |
| `UserSessionDateIndex` (GSI) | PK: `userSessionDate` | KEYS_ONLY |

### CLI Command

```bash
aws dynamodb create-table \
  --table-name InterviewAI_Sessions \
  --attribute-definitions \
    AttributeName=sessionId,AttributeType=S \
    AttributeName=userdId,AttributeType=S \
    AttributeName=userSessionDate,AttributeType=S \
  --key-schema \
    AttributeName=sessionId,KeyType=HASH \
  --global-secondary-indexes \
    '[{"IndexName":"UserIdIndex","KeySchema":[{"AttributeName":"userdId","KeyType":"HASH"}],"Projection":{"ProjectionType":"ALL"}},{"IndexName":"UserSessionDateIndex","KeySchema":[{"AttributeName":"userSessionDate","KeyType":"HASH"}],"Projection":{"ProjectionType":"KEYS_ONLY"}}]' \
  --billing-mode PAY_PER_REQUEST \
  --region ap-south-1
```

---

## Table 3: `InterviewAI_Feedback`

Stores user feedback and satisfaction ratings.

| Attribute | Type | Key | Description |
|-----------|------|-----|-------------|
| `feedbackId` | String (UUID) | **PK** | Unique feedback identifier |
| `sessionId` | String | — | Related interview session |
| `userId` | String | — | User who submitted feedback |
| `email` | String | — | User's email |
| `createdAt` | String (ISO) | — | Submission timestamp |
| `feedbackText` | String | — | Written feedback |
| `satisfaction` | Number | — | Rating 1–5 |
| `category` | String | — | `general` \| `technical` \| `ui` \| `ai_quality` |
| `wouldRecommend` | Boolean | — | Would recommend the platform |

### Indexes

| Index | Key Schema | Projection |
|-------|-----------|------------|
| `SessionIndex` (GSI) | PK: `sessionId` | ALL |
| `UserFeedbackIndex` (GSI) | PK: `userId` | ALL |

### CLI Command

```bash
aws dynamodb create-table \
  --table-name InterviewAI_Feedback \
  --attribute-definitions \
    AttributeName=feedbackId,AttributeType=S \
    AttributeName=sessionId,AttributeType=S \
    AttributeName=userId,AttributeType=S \
  --key-schema \
    AttributeName=feedbackId,KeyType=HASH \
  --global-secondary-indexes \
    '[{"IndexName":"SessionIndex","KeySchema":[{"AttributeName":"sessionId","KeyType":"HASH"}],"Projection":{"ProjectionType":"ALL"}},{"IndexName":"UserFeedbackIndex","KeySchema":[{"AttributeName":"userId","KeyType":"HASH"}],"Projection":{"ProjectionType":"ALL"}}]' \
  --billing-mode PAY_PER_REQUEST \
  --region ap-south-1
```

---

## S3 Bucket Structure

**Bucket:** `interview-ai-storage`

```
interview-ai-storage/
├── questions/                        # Generated question sets
│   └── {questionSetId}.json
├── evaluations/                      # Individual answer evaluations
│   └── {evaluationId}.json
├── sessions/                         # Full session reports
│   └── {userId}/
│       └── {sessionId}/
│           ├── report.json           # Complete interview report
│           └── transcript.json       # Full conversation transcript
├── analytics/                        # Aggregated analytics
│   └── {date}/
│       └── summary.json
└── logs/                             # System logs
    └── {date}/
        └── {lambdaName}.json
```

### S3 Bucket CLI Command

```bash
aws s3 mb s3://interview-ai-storage --region ap-south-1

# Enable versioning (recommended)
aws s3api put-bucket-versioning \
  --bucket interview-ai-storage \
  --versioning-configuration Status=Enabled

# Set lifecycle rule to archive old data
aws s3api put-bucket-lifecycle-configuration \
  --bucket interview-ai-storage \
  --lifecycle-configuration '{
    "Rules": [
      {
        "ID": "ArchiveOldSessions",
        "Status": "Enabled",
        "Filter": {"Prefix": "sessions/"},
        "Transitions": [
          {"Days": 90, "StorageClass": "STANDARD_IA"},
          {"Days": 365, "StorageClass": "GLACIER"}
        ]
      }
    ]
  }'
```

---

## Data Flow Diagram

```
User Request → API Gateway → Lambda → Bedrock (AI) 
                                   → DynamoDB (metadata/scores)
                                   → S3 (full reports/transcripts)
```

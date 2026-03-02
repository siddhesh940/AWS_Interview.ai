# Deployment Guide — Interview.AI on AWS Serverless

## 🚀 Complete Step-by-Step Deployment

This guide will get the entire Interview.AI platform running on AWS in under 2 hours.

---

## Prerequisites

| Tool | Install Command |
|------|----------------|
| AWS CLI v2 | [Install Guide](https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html) |
| AWS SAM CLI | `pip install aws-sam-cli` |
| Node.js 20+ | [nodejs.org](https://nodejs.org) |
| Git | [git-scm.com](https://git-scm.com) |

### Configure AWS CLI

```bash
aws configure
# AWS Access Key ID: <your-access-key>
# AWS Secret Access Key: <your-secret-key>
# Default region: ap-south-1
# Default output: json
```

---

## Step 1: Enable Amazon Bedrock Model Access

> ⚠️ **Do this first** — model access approval can take a few minutes.

1. Open the [Amazon Bedrock Console](https://console.aws.amazon.com/bedrock/)
2. Navigate to **Model access** in the left sidebar
3. Click **Manage model access**
4. Enable these models:
   - ✅ **Anthropic Claude 3 Sonnet** (primary)
   - ✅ **Anthropic Claude 3 Haiku** (faster/cheaper alternative)
   - ✅ **Amazon Titan Text Express** (backup)
5. Click **Save changes** and wait for "Access granted" status

> **Region Note:** Bedrock models may not be available in all regions. Use `us-east-1` for Bedrock and `ap-south-1` for everything else.

---

## Step 2: Deploy Backend with SAM (Recommended — One Command)

The CloudFormation/SAM template deploys everything automatically.

```bash
# Navigate to the infrastructure directory
cd aws-infrastructure

# Build the SAM application
sam build --template-file cloudformation/template.yaml

# Deploy (guided mode for first time)
sam deploy --guided
```

**When prompted:**

| Prompt | Value |
|--------|-------|
| Stack Name | `interview-ai-backend` |
| AWS Region | `ap-south-1` |
| Parameter Environment | `prod` |
| Parameter AllowedOrigin | `*` (change to Amplify URL later) |
| Parameter BedrockModelId | `anthropic.claude-3-sonnet-20240229-v1:0` |
| Parameter BedrockRegion | `us-east-1` |
| Confirm changes | `y` |
| Allow SAM to create IAM roles | `y` |
| Save arguments to samconfig.toml | `y` |

**This creates:**
- ✅ 5 Lambda functions
- ✅ API Gateway with all routes
- ✅ 3 DynamoDB tables
- ✅ S3 bucket
- ✅ IAM roles and policies

### Get the API URL

```bash
# After deployment completes:
aws cloudformation describe-stacks \
  --stack-name interview-ai-backend \
  --query "Stacks[0].Outputs[?OutputKey=='ApiUrl'].OutputValue" \
  --output text
```

Save this URL — you'll need it for the frontend.

---

## Step 3: Deploy Backend Manually (Alternative)

If you prefer manual setup without SAM:

### 3.1 Create DynamoDB Tables

```bash
# Users Table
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

# Sessions Table
aws dynamodb create-table \
  --table-name InterviewAI_Sessions \
  --attribute-definitions \
    AttributeName=sessionId,AttributeType=S \
    AttributeName=userdId,AttributeType=S \
  --key-schema \
    AttributeName=sessionId,KeyType=HASH \
  --global-secondary-indexes \
    '[{"IndexName":"UserIdIndex","KeySchema":[{"AttributeName":"userdId","KeyType":"HASH"}],"Projection":{"ProjectionType":"ALL"}}]' \
  --billing-mode PAY_PER_REQUEST \
  --region ap-south-1

# Feedback Table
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

### 3.2 Create S3 Bucket

```bash
aws s3 mb s3://interview-ai-storage --region ap-south-1

aws s3api put-bucket-versioning \
  --bucket interview-ai-storage \
  --versioning-configuration Status=Enabled

# CORS for frontend access
aws s3api put-bucket-cors \
  --bucket interview-ai-storage \
  --cors-configuration '{
    "CORSRules": [
      {
        "AllowedHeaders": ["*"],
        "AllowedMethods": ["GET", "PUT", "POST"],
        "AllowedOrigins": ["*"],
        "MaxAgeSeconds": 3600
      }
    ]
  }'
```

### 3.3 Create IAM Role for Lambda

```bash
# Create the execution role
aws iam create-role \
  --role-name InterviewAI-Lambda-Role \
  --assume-role-policy-document '{
    "Version": "2012-10-17",
    "Statement": [
      {
        "Effect": "Allow",
        "Principal": {"Service": "lambda.amazonaws.com"},
        "Action": "sts:AssumeRole"
      }
    ]
  }'

# Attach the custom policy
aws iam put-role-policy \
  --role-name InterviewAI-Lambda-Role \
  --policy-name InterviewAI-Access \
  --policy-document file://iam/policies.json

# Attach basic Lambda execution
aws iam attach-role-policy \
  --role-name InterviewAI-Lambda-Role \
  --policy-arn arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole
```

### 3.4 Package and Create Lambda Functions

```bash
# For each function, install dependencies and zip:

# --- generateQuestion ---
cd lambda/generateQuestion
npm install
cp ../shared/*.js node_modules/  # Copy shared modules
zip -r ../../generateQuestion.zip .
cd ../..

aws lambda create-function \
  --function-name InterviewAI_GenerateQuestion \
  --runtime nodejs20.x \
  --handler index.handler \
  --role arn:aws:iam::<ACCOUNT_ID>:role/InterviewAI-Lambda-Role \
  --zip-file fileb://generateQuestion.zip \
  --timeout 60 \
  --memory-size 512 \
  --environment Variables="{SESSIONS_TABLE=InterviewAI_Sessions,S3_BUCKET_NAME=interview-ai-storage,BEDROCK_MODEL_ID=anthropic.claude-3-sonnet-20240229-v1:0}" \
  --region ap-south-1

# --- evaluateAnswer ---
cd lambda/evaluateAnswer
npm install
cp ../shared/*.js node_modules/
zip -r ../../evaluateAnswer.zip .
cd ../..

aws lambda create-function \
  --function-name InterviewAI_EvaluateAnswer \
  --runtime nodejs20.x \
  --handler index.handler \
  --role arn:aws:iam::<ACCOUNT_ID>:role/InterviewAI-Lambda-Role \
  --zip-file fileb://evaluateAnswer.zip \
  --timeout 60 \
  --memory-size 512 \
  --environment Variables="{SESSIONS_TABLE=InterviewAI_Sessions,S3_BUCKET_NAME=interview-ai-storage,BEDROCK_MODEL_ID=anthropic.claude-3-sonnet-20240229-v1:0}" \
  --region ap-south-1

# --- saveInterviewSession ---
cd lambda/saveInterviewSession
npm install
cp ../shared/*.js node_modules/
zip -r ../../saveSession.zip .
cd ../..

aws lambda create-function \
  --function-name InterviewAI_SaveSession \
  --runtime nodejs20.x \
  --handler index.handler \
  --role arn:aws:iam::<ACCOUNT_ID>:role/InterviewAI-Lambda-Role \
  --zip-file fileb://saveSession.zip \
  --timeout 30 \
  --memory-size 256 \
  --environment Variables="{SESSIONS_TABLE=InterviewAI_Sessions,S3_BUCKET_NAME=interview-ai-storage}" \
  --region ap-south-1

# --- getInterviewResult ---
cd lambda/getInterviewResult
npm install
cp ../shared/*.js node_modules/
zip -r ../../getResult.zip .
cd ../..

aws lambda create-function \
  --function-name InterviewAI_GetResult \
  --runtime nodejs20.x \
  --handler index.handler \
  --role arn:aws:iam::<ACCOUNT_ID>:role/InterviewAI-Lambda-Role \
  --zip-file fileb://getResult.zip \
  --timeout 15 \
  --memory-size 256 \
  --environment Variables="{SESSIONS_TABLE=InterviewAI_Sessions,S3_BUCKET_NAME=interview-ai-storage}" \
  --region ap-south-1

# --- manageUser ---
cd lambda/manageUser
npm install
cp ../shared/*.js node_modules/
zip -r ../../manageUser.zip .
cd ../..

aws lambda create-function \
  --function-name InterviewAI_ManageUser \
  --runtime nodejs20.x \
  --handler index.handler \
  --role arn:aws:iam::<ACCOUNT_ID>:role/InterviewAI-Lambda-Role \
  --zip-file fileb://manageUser.zip \
  --timeout 15 \
  --memory-size 256 \
  --environment Variables="{USERS_TABLE=InterviewAI_Users}" \
  --region ap-south-1
```

### 3.5 Create API Gateway

```bash
# Create REST API
API_ID=$(aws apigateway create-rest-api \
  --name "InterviewAI-API" \
  --description "Interview.AI Serverless Backend" \
  --endpoint-configuration '{"types":["REGIONAL"]}' \
  --region ap-south-1 \
  --query 'id' --output text)

echo "API ID: $API_ID"

# Get root resource
ROOT_ID=$(aws apigateway get-resources \
  --rest-api-id $API_ID \
  --region ap-south-1 \
  --query 'items[?path==`/`].id' --output text)

# Create /generate-question resource
GQ_ID=$(aws apigateway create-resource \
  --rest-api-id $API_ID \
  --parent-id $ROOT_ID \
  --path-part generate-question \
  --region ap-south-1 \
  --query 'id' --output text)

# Create POST method on /generate-question
aws apigateway put-method \
  --rest-api-id $API_ID \
  --resource-id $GQ_ID \
  --http-method POST \
  --authorization-type NONE \
  --region ap-south-1

# Integrate with Lambda
aws apigateway put-integration \
  --rest-api-id $API_ID \
  --resource-id $GQ_ID \
  --http-method POST \
  --type AWS_PROXY \
  --integration-http-method POST \
  --uri "arn:aws:apigateway:ap-south-1:lambda:path/2015-03-31/functions/arn:aws:lambda:ap-south-1:<ACCOUNT_ID>:function:InterviewAI_GenerateQuestion/invocations" \
  --region ap-south-1

# Grant API Gateway permission to invoke Lambda
aws lambda add-permission \
  --function-name InterviewAI_GenerateQuestion \
  --statement-id apigateway-invoke \
  --action lambda:InvokeFunction \
  --principal apigateway.amazonaws.com \
  --source-arn "arn:aws:execute-api:ap-south-1:<ACCOUNT_ID>:$API_ID/*/POST/generate-question" \
  --region ap-south-1

# Repeat for other routes (/evaluate-answer, /save-session, /interview-result, /user)
# ... (same pattern as above with different resource paths and Lambda ARNs)

# Deploy to prod stage
aws apigateway create-deployment \
  --rest-api-id $API_ID \
  --stage-name prod \
  --region ap-south-1

echo "API URL: https://$API_ID.execute-api.ap-south-1.amazonaws.com/prod"
```

---

## Step 4: Deploy Frontend with AWS Amplify

### 4.1 Update Next.js Environment

Add the API URL to your Next.js environment:

```bash
# Create/update .env.local in project root
echo "NEXT_PUBLIC_AWS_API_URL=https://<API_ID>.execute-api.ap-south-1.amazonaws.com/prod" >> .env.local
```

### 4.2 Copy the API Client

```bash
# Copy the AWS API client to your project
cp aws-infrastructure/frontend-integration/aws-api-client.ts src/lib/aws-api-client.ts
```

### 4.3 Deploy to Amplify

**Option A: Via AWS Console (Easiest)**

1. Open [AWS Amplify Console](https://console.aws.amazon.com/amplify/)
2. Click **New app** → **Host web app**
3. Select **GitHub** as source
4. Authorize and select repository: `siddhesh940/AWS_Interview.ai`
5. Branch: `main`
6. Framework: **Next.js**
7. Build settings will auto-detect. Verify:

```yaml
version: 1
frontend:
  phases:
    preBuild:
      commands:
        - npm ci
    build:
      commands:
        - npm run build
  artifacts:
    baseDirectory: .next
    files:
      - '**/*'
  cache:
    paths:
      - node_modules/**/*
      - .next/cache/**/*
```

8. Add environment variables:

| Variable | Value |
|----------|-------|
| `NEXT_PUBLIC_AWS_API_URL` | `https://<API_ID>.execute-api.ap-south-1.amazonaws.com/prod` |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Your Clerk key |
| `CLERK_SECRET_KEY` | Your Clerk secret |
| `NEXT_PUBLIC_SUPABASE_URL` | Your Supabase URL (if still using for some features) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Your Supabase anon key |

9. Click **Save and deploy**

**Option B: Via Amplify CLI**

```bash
# Install Amplify CLI
npm install -g @aws-amplify/cli

# Initialize Amplify in the project root
amplify init

# Add hosting
amplify add hosting
# Select: Hosting with Amplify Console
# Select: Continuous deployment

# Push
amplify push
```

---

## Step 5: Test the Deployment

### Test API Endpoints

```bash
API_URL="https://<API_ID>.execute-api.ap-south-1.amazonaws.com/prod"

# 1. Test question generation
curl -X POST "$API_URL/generate-question" \
  -H "Content-Type: application/json" \
  -d '{
    "role": "Backend Developer",
    "techStack": "Node.js, AWS, DynamoDB",
    "difficulty": "medium",
    "questionCount": 3
  }'

# 2. Test answer evaluation
curl -X POST "$API_URL/evaluate-answer" \
  -H "Content-Type: application/json" \
  -d '{
    "question": "What is the difference between SQL and NoSQL databases?",
    "answer": "SQL databases use structured schemas and tables while NoSQL databases are more flexible and can handle unstructured data...",
    "role": "Backend Developer",
    "questionType": "technical"
  }'

# 3. Test user creation
curl -X POST "$API_URL/user" \
  -H "Content-Type: application/json" \
  -d '{
    "userId": "test-user-001",
    "email": "test@interview.ai",
    "name": "Test User"
  }'

# 4. Test get user
curl "$API_URL/user?id=test-user-001"
```

### Verify DynamoDB

```bash
# Check tables exist
aws dynamodb list-tables --region ap-south-1

# Scan users table
aws dynamodb scan --table-name InterviewAI_Users --region ap-south-1
```

### Verify S3

```bash
# List objects
aws s3 ls s3://interview-ai-storage/ --recursive
```

---

## Step 6: Update Frontend Code to Use AWS APIs

Replace existing Supabase/OpenAI calls with the AWS API client. Here's an example for the question generation page:

```tsx
// src/app/api/generate-interview-questions/route.ts (BEFORE — OpenAI)
// Replace with direct Lambda call from frontend:

// src/components/InterviewSetup.tsx (AFTER — AWS)
import { awsApi } from "@/lib/aws-api-client";

const handleStartInterview = async () => {
  setLoading(true);
  try {
    // Generate questions via AWS Lambda + Bedrock
    const result = await awsApi.generateQuestions({
      role: selectedRole,
      techStack: techStack,
      difficulty: difficulty,
      questionCount: 5,
      userId: user.id,
      sessionId: crypto.randomUUID(),
    });

    setQuestions(result.questions);
    setSessionId(result.questionSetId);
    router.push(`/interview/${result.questionSetId}`);
  } catch (error) {
    toast.error("Failed to generate questions");
  } finally {
    setLoading(false);
  }
};
```

---

## Architecture Summary

```
┌─────────────────────────────────────────────────────────────────┐
│                        AWS Cloud                                 │
│                                                                  │
│  ┌──────────┐    ┌─────────────┐    ┌──────────────────────┐    │
│  │          │    │             │    │   Lambda Functions    │    │
│  │ Amplify  │───▶│API Gateway  │───▶│                      │    │
│  │(Next.js) │    │ (REST API)  │    │ • GenerateQuestion   │    │
│  │          │    │             │    │ • EvaluateAnswer      │    │
│  └──────────┘    └─────────────┘    │ • SaveSession         │    │
│                                     │ • GetResult           │    │
│                                     │ • ManageUser          │    │
│                                     └───────┬──────┬────────┘    │
│                                             │      │             │
│                               ┌─────────────┤      │             │
│                               │             │      │             │
│                         ┌─────▼─────┐  ┌────▼────┐ │             │
│                         │  Bedrock  │  │DynamoDB │ │             │
│                         │(Claude 3) │  │(3 tables│ │             │
│                         └───────────┘  └─────────┘ │             │
│                                                    │             │
│                                              ┌─────▼─────┐      │
│                                              │    S3      │      │
│                                              │ (reports)  │      │
│                                              └───────────┘      │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

---

## Estimated Costs (Hackathon Prototype)

| Service | Free Tier | Estimated Cost |
|---------|-----------|---------------|
| Lambda | 1M requests/month free | $0 |
| API Gateway | 1M calls/month free | $0 |
| DynamoDB | 25 GB free, 25 RCU/WCU | $0 |
| S3 | 5 GB free | $0 |
| Bedrock (Claude 3 Sonnet) | No free tier | ~$5-15 for demo |
| Amplify | 1000 build min/month free | $0 |
| **Total for hackathon** | | **~$5-15** |

---

## Troubleshooting

| Issue | Solution |
|-------|---------|
| Bedrock `AccessDeniedException` | Enable model access in Bedrock console |
| Lambda timeout | Increase timeout to 60s for AI functions |
| CORS errors | Check `AllowedOrigin` matches your Amplify URL |
| DynamoDB `ResourceNotFoundException` | Verify table names in Lambda env vars |
| API Gateway 500 | Check CloudWatch Logs for Lambda errors |

### View Lambda Logs

```bash
aws logs tail /aws/lambda/InterviewAI_GenerateQuestion --follow --region ap-south-1
```

---

## Quick Reference

| Resource | Value |
|----------|-------|
| API URL | `https://<API_ID>.execute-api.ap-south-1.amazonaws.com/prod` |
| DynamoDB Tables | `InterviewAI_Users`, `InterviewAI_Sessions`, `InterviewAI_Feedback` |
| S3 Bucket | `interview-ai-storage` |
| Bedrock Model | `anthropic.claude-3-sonnet-20240229-v1:0` |
| Lambda Region | `ap-south-1` |
| Bedrock Region | `us-east-1` |

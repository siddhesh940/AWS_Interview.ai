# AWS Serverless Architecture for Interview.AI

## 🏗️ Architecture Overview

This document describes the complete AWS serverless architecture for the Interview.AI mock interview platform, redesigned for a hackathon prototype.

```
┌──────────────┐     ┌──────────────────┐     ┌─────────────┐     ┌──────────────────┐     ┌──────────────┐
│              │     │                  │     │             │     │                  │     │              │
│   End User   │────▶│   AWS Amplify    │────▶│ API Gateway │────▶│  AWS Lambda      │────▶│   Amazon     │
│   Browser    │     │  (Next.js Host)  │     │  (REST API) │     │  (Functions)     │     │   Bedrock    │
│              │     │                  │     │             │     │                  │     │  (Gen AI)    │
└──────────────┘     └──────────────────┘     └─────────────┘     └────────┬─────────┘     └──────────────┘
                                                                          │
                                                                   ┌──────┴──────┐
                                                                   │             │
                                                              ┌────▼────┐   ┌────▼────┐
                                                              │ DynamoDB│   │   S3    │
                                                              │ (Data)  │   │ (Files) │
                                                              └─────────┘   └─────────┘
```

## 📁 Directory Structure

```
aws-infrastructure/
├── README.md                          # This file
├── architecture-diagram.md            # Mermaid architecture diagram
├── lambda/                            # Lambda function source code
│   ├── generateQuestion/
│   │   ├── index.js                   # Question generation via Bedrock
│   │   └── package.json
│   ├── evaluateAnswer/
│   │   ├── index.js                   # Answer evaluation via Bedrock
│   │   └── package.json
│   ├── saveInterviewSession/
│   │   ├── index.js                   # Save session to DynamoDB + S3
│   │   └── package.json
│   ├── getInterviewResult/
│   │   ├── index.js                   # Retrieve results from DynamoDB
│   │   └── package.json
│   ├── manageUser/
│   │   ├── index.js                   # User CRUD operations
│   │   └── package.json
│   └── shared/
│       ├── dynamodb-client.js         # Shared DynamoDB client
│       ├── bedrock-client.js          # Shared Bedrock client
│       ├── s3-client.js               # Shared S3 client
│       └── response-helper.js         # API response helpers
├── dynamodb/
│   └── schema.md                      # DynamoDB table definitions
├── api-gateway/
│   └── routes.md                      # API Gateway route definitions
├── frontend-integration/
│   └── aws-api-client.ts              # Frontend API client for Next.js
├── iam/
│   └── policies.json                  # IAM policies for Lambda
├── cloudformation/
│   └── template.yaml                  # CloudFormation IaC template
└── DEPLOYMENT_GUIDE.md                # Step-by-step deployment
```

## 🔄 Current vs. AWS Architecture

| Component | Current Stack | AWS Serverless |
|-----------|--------------|----------------|
| Frontend Hosting | Vercel | **AWS Amplify** |
| API Layer | Next.js API Routes | **Amazon API Gateway** |
| Backend Logic | Next.js API + Node.js server | **AWS Lambda** |
| Database | Supabase (PostgreSQL) | **Amazon DynamoDB** |
| AI/LLM | OpenAI GPT-4o | **Amazon Bedrock** (Claude/Titan) |
| File Storage | — | **Amazon S3** |
| Authentication | Clerk | Clerk (unchanged) |
| Voice AI | Retell SDK | Retell SDK (unchanged) |

## ⚡ Quick Start

See [DEPLOYMENT_GUIDE.md](./DEPLOYMENT_GUIDE.md) for full step-by-step instructions.

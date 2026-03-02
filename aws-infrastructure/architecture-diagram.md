# System Architecture Diagram — Interview.AI on AWS

## Complete System Flow

```mermaid
graph TB
    subgraph "Client Layer"
        U["👤 End User<br/>(Browser)"]
    end

    subgraph "AWS Amplify"
        FE["🌐 Next.js Frontend<br/>AWS Amplify Hosting<br/>(SSR + Static Assets)"]
    end

    subgraph "Authentication"
        CK["🔐 Clerk Auth<br/>(User Authentication<br/>& Session Management)"]
    end

    subgraph "API Layer"
        AG["🔀 Amazon API Gateway<br/>(REST API)<br/>Rate Limiting + CORS"]
    end

    subgraph "Compute Layer — AWS Lambda"
        L1["⚡ GenerateQuestion<br/>Lambda Function<br/>(Node.js 20.x)"]
        L2["⚡ EvaluateAnswer<br/>Lambda Function<br/>(Node.js 20.x)"]
        L3["⚡ SaveSession<br/>Lambda Function<br/>(Node.js 20.x)"]
        L4["⚡ GetResult<br/>Lambda Function<br/>(Node.js 20.x)"]
        L5["⚡ ManageUser<br/>Lambda Function<br/>(Node.js 20.x)"]
    end

    subgraph "AI Layer"
        BR["🤖 Amazon Bedrock<br/>Claude 3 Sonnet<br/>(Generative AI)"]
    end

    subgraph "Data Layer"
        DB1["📊 DynamoDB<br/>InterviewAI_Users"]
        DB2["📊 DynamoDB<br/>InterviewAI_Sessions"]
        DB3["📊 DynamoDB<br/>InterviewAI_Feedback"]
    end

    subgraph "Storage Layer"
        S3["📦 Amazon S3<br/>interview-ai-storage<br/>(Reports, Transcripts,<br/>Analytics)"]
    end

    subgraph "Voice AI (Existing)"
        RT["🎤 Retell AI<br/>(Voice Interview<br/>WebRTC)"]
    end

    %% User Flow
    U --> FE
    FE --> CK
    FE --> AG
    FE --> RT

    %% API Gateway to Lambda
    AG -->|"POST /generate-question"| L1
    AG -->|"POST /evaluate-answer"| L2
    AG -->|"POST /save-session"| L3
    AG -->|"GET /interview-result"| L4
    AG -->|"POST & GET /user"| L5

    %% Lambda to Bedrock
    L1 -->|"Generate Questions"| BR
    L2 -->|"Evaluate Answers"| BR

    %% Lambda to DynamoDB
    L1 -->|"Save Session"| DB2
    L2 -->|"Update Session"| DB2
    L3 -->|"Write Session"| DB2
    L4 -->|"Read Session"| DB2
    L5 -->|"CRUD Users"| DB1

    %% Lambda to S3
    L1 -->|"Store Questions"| S3
    L2 -->|"Store Evaluations"| S3
    L3 -->|"Store Full Report"| S3
    L4 -->|"Read Report"| S3

    %% Styling
    style U fill:#e1f5fe,stroke:#01579b
    style FE fill:#e8f5e9,stroke:#1b5e20
    style CK fill:#fff3e0,stroke:#e65100
    style AG fill:#f3e5f5,stroke:#4a148c
    style BR fill:#fce4ec,stroke:#b71c1c
    style RT fill:#fff3e0,stroke:#e65100
    style S3 fill:#e0f2f1,stroke:#004d40

    style L1 fill:#fff9c4,stroke:#f57f17
    style L2 fill:#fff9c4,stroke:#f57f17
    style L3 fill:#fff9c4,stroke:#f57f17
    style L4 fill:#fff9c4,stroke:#f57f17
    style L5 fill:#fff9c4,stroke:#f57f17

    style DB1 fill:#e3f2fd,stroke:#0d47a1
    style DB2 fill:#e3f2fd,stroke:#0d47a1
    style DB3 fill:#e3f2fd,stroke:#0d47a1
```

---

## Interview Session Flow

```mermaid
sequenceDiagram
    actor User
    participant Amplify as AWS Amplify<br/>(Next.js)
    participant Clerk as Clerk Auth
    participant APIGW as API Gateway
    participant GenQ as Lambda:<br/>GenerateQuestion
    participant Eval as Lambda:<br/>EvaluateAnswer
    participant Save as Lambda:<br/>SaveSession
    participant Bedrock as Amazon Bedrock<br/>(Claude 3)
    participant DDB as DynamoDB
    participant S3 as Amazon S3

    Note over User, S3: Phase 1: Authentication & Setup
    User->>Amplify: Visit platform
    Amplify->>Clerk: Authenticate
    Clerk-->>Amplify: JWT Token
    Amplify->>APIGW: POST /user (create/update profile)
    APIGW->>DDB: Save user data
    DDB-->>Amplify: User profile

    Note over User, S3: Phase 2: Question Generation
    User->>Amplify: Select role, tech stack, difficulty
    Amplify->>APIGW: POST /generate-question
    APIGW->>GenQ: Invoke Lambda
    GenQ->>Bedrock: Generate questions prompt
    Bedrock-->>GenQ: 5 tailored questions
    GenQ->>DDB: Save session (status: questions_generated)
    GenQ->>S3: Store question set
    GenQ-->>Amplify: Questions + sessionId

    Note over User, S3: Phase 3: Interview (per question)
    loop For each question
        Amplify->>User: Display question
        User->>Amplify: Submit answer
        Amplify->>APIGW: POST /evaluate-answer
        APIGW->>Eval: Invoke Lambda
        Eval->>Bedrock: Evaluate answer prompt
        Bedrock-->>Eval: Detailed scoring + feedback
        Eval->>DDB: Update session (add response)
        Eval->>S3: Store evaluation
        Eval-->>Amplify: Score + feedback
        Amplify->>User: Show real-time feedback
    end

    Note over User, S3: Phase 4: Session Completion
    Amplify->>APIGW: POST /save-session (complete data)
    APIGW->>Save: Invoke Lambda
    Save->>DDB: Save final session record
    Save->>S3: Store full report + transcript
    Save-->>Amplify: Final grade + summary

    Note over User, S3: Phase 5: Results Review
    User->>Amplify: View results
    Amplify->>APIGW: GET /interview-result?sessionId=xxx
    APIGW->>DDB: Fetch session
    DDB-->>Amplify: Session data + scores
    Amplify->>User: Display comprehensive results dashboard
```

---

## Data Flow Diagram

```mermaid
graph LR
    subgraph "Input"
        A["Role: Backend Developer<br/>Tech: Node.js, AWS<br/>Difficulty: Medium"]
    end

    subgraph "Processing"
        B["API Gateway"]
        C["Lambda"]
        D["Bedrock AI"]
    end

    subgraph "Storage"
        E["DynamoDB<br/>(Metadata + Scores)"]
        F["S3<br/>(Full Reports)"]
    end

    subgraph "Output"
        G["Questions<br/>Evaluations<br/>Grades<br/>Feedback"]
    end

    A --> B --> C --> D
    D --> C
    C --> E
    C --> F
    C --> G

    style A fill:#e8eaf6,stroke:#283593
    style D fill:#fce4ec,stroke:#c62828
    style E fill:#e3f2fd,stroke:#1565c0
    style F fill:#e0f2f1,stroke:#00695c
    style G fill:#f1f8e9,stroke:#33691e
```

---

## AWS Services Map

```
┌─────────────────────────────────────────────────────────────────────────┐
│                                                                         │
│                         Interview.AI on AWS                             │
│                                                                         │
│  ┌─────────────┐                                                        │
│  │   AMPLIFY   │  Next.js 14 Frontend (SSR)                            │
│  │   Hosting   │  • Dashboard, Games, Aptitude, Resume Builder         │
│  │             │  • 30+ pages, real-time interview UI                  │
│  └──────┬──────┘                                                        │
│         │                                                               │
│         ▼                                                               │
│  ┌─────────────┐                                                        │
│  │     API     │  REST API with CORS                                   │
│  │   GATEWAY   │  • 5 routes: /generate-question, /evaluate-answer,    │
│  │             │    /save-session, /interview-result, /user             │
│  └──────┬──────┘                                                        │
│         │                                                               │
│         ▼                                                               │
│  ┌─────────────┐     ┌─────────────┐                                   │
│  │   LAMBDA    │────▶│   BEDROCK   │  Generative AI                    │
│  │  Functions  │     │  Claude 3   │  • Question generation            │
│  │  (5 total)  │     │  Sonnet     │  • Answer evaluation              │
│  └──────┬──────┘     └─────────────┘  • Feedback & scoring             │
│         │                                                               │
│    ┌────┴────┐                                                          │
│    │         │                                                          │
│    ▼         ▼                                                          │
│  ┌─────────────┐  ┌─────────────┐                                      │
│  │  DYNAMODB   │  │     S3      │                                      │
│  │  (3 tables) │  │   Bucket    │                                      │
│  │             │  │             │                                      │
│  │ • Users     │  │ • Reports   │                                      │
│  │ • Sessions  │  │ • Transcripts│                                     │
│  │ • Feedback  │  │ • Analytics │                                      │
│  └─────────────┘  └─────────────┘                                      │
│                                                                         │
└─────────────────────────────────────────────────────────────────────────┘
```

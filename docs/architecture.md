# ScamShield System Architecture

## 1. High-Level Overview

ScamShield is a full-stack cybersecurity web application designed to detect and explain Indian SMS and WhatsApp scams using structured prompt engineering rather than model fine-tuning.

```
[ React + TypeScript UI ]
         |
         |  HTTPS / REST JSON (no API keys in frontend)
         v
[ FastAPI Backend Router ]
         |
         +---> [ Image Validation & Vision OCR ] (JPG/PNG/WEBP <= 5 MB)
         |
         +---> [ 4-Stage Prompt Engineering Pipeline ]
         |        |-- Stage 0: Sanitise & Wrap (Untrusted Delimiters)
         |        |-- Stage 1: Structured Feature Extraction (JSON)
         |        |-- Stage 2: 3x Few-Shot Cybercrime Classification
         |        |-- Stage 3: Self-Consistency Voting & Risk Scoring
         |        '-- Stage 4: Multilingual Audience Explanation (8 Languages)
         |
         +---> [ Configurable LLM Provider Abstraction ]
         |        |-- GeminiProvider (Primary REST v1beta)
         |        |-- OpenAICompatibleProvider (Drop-in extensible)
         |        '-- DemoProvider (Explicitly labeled DEMO MODE)
         |
         '---> [ SQLite + SQLAlchemy ORM ]
                  |-- analysis_records (privacy-masked previews + JSON)
                  '-- evaluation_runs (synthetic dataset + ablation metrics)
```

## 2. Folder Structure

```
prompt_project/
├── backend/
│   ├── app/
│   │   ├── api/            # FastAPI REST endpoints
│   │   ├── core/           # Settings, constants, secret-redacting logging
│   │   ├── database/       # SQLAlchemy engine, Base, session dependency
│   │   ├── models/         # ORM models (AnalysisRecord, EvaluationRunRecord)
│   │   ├── prompts/        # Stage 1, Stage 2 (11 few-shots), Stage 4 templates
│   │   ├── schemas/        # Strict Pydantic v2 request/response schemas
│   │   └── services/       # Sanitizer, pipeline, voting, OCR, evaluator, LLM providers
│   ├── tests/              # Pytest unit & integration test suite
│   └── requirements.txt
├── frontend/
│   ├── public/             # SVG icon assets
│   └── src/
│       ├── components/     # SidebarLayout, VerdictBadge, RiskGauge, ConfirmDialog
│       ├── data/           # Evaluator samples & Indian scam awareness guides
│       ├── pages/          # Dashboard, Analyze, Results, History, Evaluation, Awareness, About
│       ├── services/       # Typed REST API client
│       ├── test/           # Vitest component & page tests
│       └── types/          # TypeScript domain contracts
├── dataset/
│   └── synthetic_messages.csv  # 120-row labeled synthetic demonstration dataset
├── docs/
│   ├── architecture.md
│   ├── methodology.md
│   ├── prompt_injection_defense.md
│   └── evaluation.md
├── .env.example
├── .gitignore
└── README.md
```

## 3. Security & Privacy Boundaries

- **Backend-Only Secrets**: LLM API keys (`GEMINI_API_KEY`, `OPENAI_API_KEY`) are loaded solely by `backend/app/core/config.py` and never serialized to SQLite or sent to the frontend.
- **Log Redaction**: `SecretRedactingFilter` strips API key patterns and bearer tokens from log output.
- **Untrusted Input Isolation**: Both pasted text and OCR-extracted screenshot text are routed through Stage 0 sanitization and nonce-delimited wrapping before reaching any LLM.
- **Parameterized Persistence**: All SQLite queries use SQLAlchemy ORM parameterized expressions.
- **Privacy-Conscious Previews**: 12–16 digit Aadhaar/card-like numeric sequences are masked in `message_preview` stored for history listings.

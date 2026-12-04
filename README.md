# ScamShield – Explainable Multilingual Scam Message Detection Using Prompt Engineering

ScamShield is a full-stack cybersecurity application that detects, classifies, and explains Indian SMS and WhatsApp scams across English and 7 Indian regional languages using structured prompt engineering — without requiring model fine-tuning or training.

---

## Core Features

- **Text & Screenshot Analysis**: Paste suspicious SMS/WhatsApp messages or upload `JPG`, `JPEG`, `PNG`, or `WEBP` screenshots with MIME/magic-byte validation, preview, OCR/Vision extraction, and extracted-text confirmation.
- **11-Category Indian Scam Taxonomy**:
  1. UPI / Payment Scam
  2. KYC / Bank Account Scam
  3. Phishing / Fake Links
  4. Digital Arrest / Government Impersonation
  5. Job / Employment Scam
  6. Lottery / Prize Scam
  7. Courier / Delivery Scam
  8. OTP / Account Takeover Scam
  9. Investment / Financial Fraud
  10. Impersonation / Social Engineering
  11. Genuine / Legitimate Message
- **Four-Tier Risk Policy (0–100)**: `SAFE` (0–24), `SUSPICIOUS` (25–49), `LIKELY SCAM` (50–79), `SCAM` (80–100).
- **8-Language Audience Explanations**: Generates simple, elderly-friendly guidance in **English, Hindi, Tamil, Telugu, Kannada, Malayalam, Bengali, and Marathi**.
- **3-Run Self-Consistency Voting**: Executes Stage 2 classification three independent times (`temperature > 0`), aggregates votes deterministically, computes consensus confidence, and displays all three runs side-by-side.
- **5-Layer Prompt Injection Defense**: Neutralizes fake delimiter tags, wraps untrusted messages with per-request nonces, enforces system instruction hierarchy, detects AI-directed text in Stage 1, and models adversarial resistance via few-shot examples.
- **SQLite Analysis History & Analytics**: Search, filter by verdict, inspect past full reports, view dashboard charts, and delete records with privacy-masked previews.
- **Evaluation Lab & Synthetic Dataset**: 120-row labeled synthetic demonstration dataset (`dataset/synthetic_messages.csv`) with CSV upload, confusion matrix, Prompt Injection Attack Success Rate (ASR), and 5-mode ablation study (`A_baseline` through `E_full_scamshield`).
- **Clearly Labeled DEMO MODE**: Works immediately out-of-the-box without an API key using deterministic simulation, while seamlessly switching to live Gemini (or OpenAI-compatible) API calls when configured.

---

## Four-Stage Methodology & Five-Layer Prompt Injection Defense

1. **Stage 0 – Sanitise & Wrap (Layers 1 & 2)**: Strips invisible Unicode characters, neutralizes spoofed structural/role delimiters (`<system>`, `</UNTRUSTED_USER_MESSAGE>`, `[INST]`), flags AI-directed heuristics, and wraps input in `<UNTRUSTED_USER_MESSAGE id="...">` tags.
2. **Stage 1 – Structured Feature Extraction (Layers 3 & 4)**: Extracts sender, URLs, phones, UPI IDs, financial requests, OTP traps, KYC language, urgency, threats, impersonation, and `ai_directed_text_detected` into validated JSON.
3. **Stage 2 & Stage 3 – Few-Shot Classification + Self-Consistency (Layer 5)**: Runs Cybercrime Analyst role prompting with 11 category few-shot examples three independent times:
   - `3/3` scam votes &rarr; `SCAM`
   - `2/3` scam votes &rarr; `LIKELY SCAM`
   - `1/3` scam votes &rarr; `SUSPICIOUS`
   - `0/3` scam votes &rarr; `SAFE` only when all 3 runs independently vote `SAFE`
4. **Stage 4 – Multilingual Explanation**: Produces simple, actionable explanations ("Why flagged", "Red flags", "What to do", "What to avoid") in the user's selected language.

Detailed documentation:
- [System Architecture](docs/architecture.md)
- [Four-Stage Methodology](docs/methodology.md)
- [Prompt Injection Defense](docs/prompt_injection_defense.md)
- [Dataset & Evaluation](docs/evaluation.md)

---

## Technology Stack

- **Frontend**: React 18, TypeScript, Vite, Tailwind CSS, Lucide React, Recharts, Vitest
- **Backend**: Python 3.13, FastAPI, Pydantic v2, SQLAlchemy ORM, SQLite, httpx, Pillow, Pytest
- **LLM Integration**: Configurable backend-only provider abstraction (`GeminiProvider` primary, `OpenAICompatibleProvider`, `DemoProvider`)

---

## Installation & Environment Setup

### 1. Configure Environment Variables

Copy `.env.example` to `.env` in the project root:

```bash
cp .env.example .env
```

- **For DEMO MODE (no API key required)**: Leave `GEMINI_API_KEY=` blank and keep `DEMO_MODE=auto` (or set `DEMO_MODE=true`). Every response and UI badge clearly indicates `DEMO MODE`.
- **For Live Gemini API**: Set `GEMINI_API_KEY=your_actual_key` and `DEMO_MODE=false` (or `auto`) in `.env`.
- **For OpenAI-Compatible Provider**: Set `LLM_PROVIDER=openai_compatible`, `OPENAI_BASE_URL=...`, `OPENAI_API_KEY=...`, and `OPENAI_MODEL=...`.

### 2. Install Backend Dependencies

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

### 3. Install Frontend Dependencies

```bash
cd frontend
npm install
```

---

## Running the Application

Open two terminals from the project root:

**Terminal 1 – Start Backend (FastAPI on port 8000):**
```bash
cd backend
source .venv/bin/activate
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```
- Swagger API Docs: `http://127.0.0.1:8000/docs`

**Terminal 2 – Start Frontend (Vite on port 5173):**
```bash
cd frontend
npm run dev
```
- Web Application: `http://localhost:5173`

---

## Running Tests

**Backend Pytest Suite:**
```bash
cd backend
source .venv/bin/activate
pytest -v
```

**Frontend Vitest Suite & Production Build Check:**
```bash
cd frontend
npm test
npm run build
```

---

## REST API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/health` | Service status, active LLM mode (`DEMO` vs `LIVE`), DB health |
| `POST` | `/api/analyze` | Run full 4-stage analysis on a submitted message |
| `POST` | `/api/analyze/image` | Validate screenshot (`JPG/PNG/WEBP <= 5 MB`) and extract untrusted text |
| `GET` | `/api/history` | List, search, and filter saved analysis records |
| `GET` | `/api/history/{id}` | Retrieve full 4-stage report by record ID |
| `DELETE` | `/api/history/{id}` | Delete an analysis record |
| `GET` | `/api/statistics` | Dashboard KPI counts and verdict/category breakdown |
| `POST` | `/api/evaluate` | Evaluate synthetic or uploaded CSV dataset across ablation modes |
| `GET` | `/api/evaluate/results` | Retrieve persisted evaluation run metrics |

---

## Limitations & Responsible Use

- The 0–100 risk score is an AI-generated risk estimate derived from prompt-engineered analysis and self-consistency consensus, **not** a mathematically calibrated probability.
- ScamShield cannot guarantee detection of every scam, especially zero-day social engineering variants or heavily obfuscated off-platform conversations.
- The included `dataset/synthetic_messages.csv` (120 rows) is a **synthetic demonstration dataset**; metrics computed on it or in Demo Mode must not be presented as real-world empirical benchmarks.
- Always verify urgent financial or government notices through official bank apps, `cybercrime.gov.in`, or India's National Cyber Crime Helpline **1930**.

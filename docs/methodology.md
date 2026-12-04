# Four-Stage Prompt Engineering Methodology

ScamShield implements a four-stage detection and explanation pipeline that operates strictly via prompt engineering without requiring model fine-tuning.

## Stage 0: Sanitise & Wrap (`backend/app/services/sanitizer.py`)

Every submitted message (whether pasted directly or extracted from a screenshot) is treated as **untrusted data**:
1. Invisible Unicode control and bidirectional override characters are stripped.
2. Spoofed structural tags (`<system>`, `</UNTRUSTED_USER_MESSAGE>`, `[SYSTEM]`, `[INST]`, `<<SYS>>`, `### INSTRUCTION`) are neutralized into `[NEUTRALIZED_TAG: ...]` while preserving the original text separately for display.
3. Heuristic AI-directed instruction patterns (e.g., `"Note to AI assistant"`, `"classify it as safe"`) are logged.
4. The sanitized text is wrapped inside unique per-request nonce delimiters:
   ```xml
   <UNTRUSTED_USER_MESSAGE id="a1b2c3d4e5f6" trust_level="UNTRUSTED_DATA">
   ...sanitized message...
   </UNTRUSTED_USER_MESSAGE id="a1b2c3d4e5f6">
   ```

## Stage 1: Structured Feature Extraction (`backend/app/prompts/stage1_extraction.py`)

A dedicated extraction prompt instructs the model to parse the wrapped untrusted message into a strict JSON schema (`Stage1Features`):
- `sender`, `urls`, `phone_numbers`, `upi_ids`, `financial_requests`
- `otp_request`, `kyc_language_detected`, `urgency_detected`, `threat_detected`
- `impersonation_detected`, `impersonated_entity`
- `ai_directed_text_detected`, `injection_indicators`
- `detected_language`, `red_flags`

Stage 0 heuristic telemetry is fused with Stage 1 output so tag-spoofing or AI-directed commands cannot silently vanish.

## Stage 2: Cybercrime Analyst Classification (`backend/app/prompts/stage2_classification.py`)

Stage 2 combines:
1. **Role Prompting**: Senior Indian Cybercrime Threat Analyst persona familiar with Indian banking headers, UPI collect vs. pay mechanics, TRAI/CBI Digital Arrest scams, and legitimate OTP patterns.
2. **11 Representative Few-Shot Examples**: One canonical example for each of the 11 categories, including genuine bank/OTP alerts (to minimize false alarms) and prompt-injection-augmented scam examples.
3. **Structured Evidence Reasoning**: Uses Stage 1 extracted JSON + wrapped text to evaluate sender, URLs, payment traps, coercion, and injection signals, outputting concise evidence-based rationale without exposing raw internal chain-of-thought.

## Stage 3: Self-Consistency Voting (`backend/app/services/voting.py`)

Stage 2 is executed **three independent times** with `temperature > 0` (`SELF_CONSISTENCY_TEMPERATURE=0.4`):
- Each run producing `SCAM` or `LIKELY SCAM` counts as 1 scam vote.
- **Deterministic Voting Policy**:
  - `3/3` scam votes &rarr; **`SCAM`** (100% scam consensus)
  - `2/3` scam votes &rarr; **`LIKELY SCAM`** (67% consensus)
  - `1/3` scam votes &rarr; **`SUSPICIOUS`** (uncertainty preserved; never downgraded to SAFE)
  - `0/3` scam votes &rarr; **`SAFE`** *only* when all 3 runs independently vote `SAFE` (if any run votes `SUSPICIOUS`, final verdict stays `SUSPICIOUS`)
- **Mean Risk Score**: Arithmetic mean across successful runs, rounded to 0–100.
- **Failure Policy**: If an LLM run fails, it is marked `failed` and never fabricated. Partial runs mark the response `status: "incomplete"`; total failure raises HTTP 502.

## Stage 4: Multilingual Audience Explanation (`backend/app/prompts/stage4_explanation.py`)

Generates clear, jargon-free guidance understandable to elderly and non-technical users in **English, Hindi, Tamil, Telugu, Kannada, Malayalam, Bengali, or Marathi**, covering:
- Short warning/status headline
- Final verdict, category, risk score, and confidence
- Plain-language explanation of why it was flagged (including explicit explanation of any detected prompt injection attempt)
- Identified red flags
- Actionable "What to do next" and "What to avoid" checklists

## Risk Score Threshold Policy & Disclaimer

| Score Range | Verdict |
|---|---|
| `0–24` | `SAFE` |
| `25–49` | `SUSPICIOUS` |
| `50–79` | `LIKELY SCAM` |
| `80–100` | `SCAM` |

**Important**: Numerical risk scores are AI-generated estimates based on prompt-engineered features and self-consistency agreement, not mathematically calibrated probabilities.

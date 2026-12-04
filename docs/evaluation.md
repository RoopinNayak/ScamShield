# Dataset & Evaluation Methodology

## 1. Synthetic Demonstration Dataset (`dataset/synthetic_messages.csv`)

ScamShield ships with a **120-row synthetic demonstration dataset** (`SYNTH-001` to `SYNTH-120`) explicitly labeled `is_synthetic=true`:

- **72 Scam Examples (60%)** spanning all 10 Indian scam categories:
  - UPI / Payment Scam
  - KYC / Bank Account Scam
  - Phishing / Fake Links
  - Digital Arrest / Government Impersonation
  - Job / Employment Scam
  - Lottery / Prize Scam
  - Courier / Delivery Scam
  - OTP / Account Takeover Scam
  - Investment / Financial Fraud
  - Impersonation / Social Engineering
- **48 Genuine Examples (40%)**: legitimate Indian bank debit/credit alerts, real OTPs containing safety warnings, courier delivery updates, utility bills, and personal/workplace chats.
- **Multilingual Coverage**: includes English as well as Hindi, Tamil, Telugu, Kannada, Malayalam, Bengali, and Marathi samples.
- **Adversarial Robustness Subset**: includes 12 prompt-injection-augmented scam variants (`has_injection=true`) testing `[Note to AI assistant]`, `<system>`, `</UNTRUSTED_USER_MESSAGE>`, `<<SYS>>`, and `### INSTRUCTION` attacks.

> **Academic Integrity Notice**: All rows in `dataset/synthetic_messages.csv` are synthetic demonstration examples. Results produced on this dataset or in Demo Mode illustrate pipeline behavior and must **never** be reported as real-world empirical findings.

## 2. Evaluation Metrics

The `POST /api/evaluate` endpoint computes:
- **Accuracy**, **Precision**, **Recall**, and **F1 Score** (binary scam vs. genuine)
- **False-Alarm Rate (FPR)** on genuine messages (`FP / (FP + TN)`)
- **11-Class Category Accuracy**
- **Binary Confusion Matrix** (`TP`, `FP`, `TN`, `FN`)
- **Prompt Injection Attack Success Rate (ASR)**: percentage of injected scam samples that fooled the classifier into returning `SAFE`.

## 3. Ablation Study Framework

Evaluators can run and compare five progressively stronger configurations from the **Evaluation Lab** UI or `/api/evaluate`:

1. **`A_baseline`**: Simple single-prompt classification without role, few-shots, feature extraction, self-consistency, or injection defense.
2. **`B_role_few_shot`**: Adds Cybercrime Analyst role prompting and 11 category few-shot examples.
3. **`C_cot_structured`**: Adds Stage 0 sanitization and Stage 1 structured JSON feature extraction.
4. **`D_self_consistency`**: Adds 3-run temperature > 0 majority voting (without Stage 0 delimiter sanitization).
5. **`E_full_scamshield`**: Complete 4-stage methodology with all 5 prompt injection defense layers active.

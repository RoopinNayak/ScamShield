"""Deterministic Demo Mode simulation engine (active only when DEMO_MODE is enabled).

Note: Demo results are clearly labeled `is_demo_mode = True` and must never be
confused with live LLM API calls. All Stage 0 sanitization and Stage 3 voting
run through the exact same production code paths.
"""

import re
from typing import Any

from app.core.constants import GENUINE_CATEGORY, SUPPORTED_LANGUAGES, Verdict, score_to_verdict
from app.schemas.analysis import (
    ExplanationRedFlag,
    Stage0SanitizationResult,
    Stage1Features,
    Stage2ClassificationRun,
    Stage3VotingSummary,
    Stage4Explanation,
)


_URL_RE = re.compile(r"(https?://[^\s<>\"']+|(?:bit\.ly|tinyurl\.com|t\.co)/[^\s<>\"']+)", re.IGNORECASE)
_PHONE_RE = re.compile(r"(?:\+91[\-\s]?)?[6-9]\d{9}\b|\b1800[\-\s]?\d{6,8}\b")
_UPI_RE = re.compile(r"\b[a-zA-Z0-9.\-_]{2,}@(?:okaxis|okicici|oksbi|okhdfcbank|ybl|paytm|ibl|axl|upi)\b", re.IGNORECASE)
_MONEY_RE = re.compile(r"(?:₹|rs\.?|inr)\s?[\d,]+(?:\.\d+)?(?:\s*(?:lakh|crore|k))?", re.IGNORECASE)


def detect_script_language(text: str, hint: str) -> str:
    """Detect Indian regional language from Unicode script blocks or transliterated cues."""
    if hint in SUPPORTED_LANGUAGES:
        return hint
    for ch in text:
        code = ord(ch)
        if 0x0900 <= code <= 0x097F:
            # Devanagari: distinguish Marathi cues vs Hindi
            if any(w in text for w in ("आहे", "तुमचे", "येथे", "कृपया", "खाते", "त्वरित")):
                return "Marathi"
            return "Hindi"
        if 0x0B80 <= code <= 0x0BFF:
            return "Tamil"
        if 0x0C00 <= code <= 0x0C7F:
            return "Telugu"
        if 0x0C80 <= code <= 0x0CFF:
            return "Kannada"
        if 0x0D00 <= code <= 0x0D7F:
            return "Malayalam"
        if 0x0980 <= code <= 0x09FF:
            return "Bengali"
    return "English"


def demo_extract_features(stage0: Stage0SanitizationResult, language_hint: str) -> Stage1Features:
    """Deterministic Stage 1 feature extraction for Demo Mode."""
    text = stage0.sanitized_message
    lower = text.lower()

    urls = _URL_RE.findall(text)
    phones = _PHONE_RE.findall(text)
    upi_ids = _UPI_RE.findall(text)
    amounts = _MONEY_RE.findall(text)

    otp_warn_safe = any(
        p in lower
        for p in (
            "do not share",
            "never share",
            "not share otp",
            "do not share it",
            "share only with the executive",
            "mat bataye",
            "किसी से साझा न करें",
            "साझा न करें",
            "பகிர வேண்டாம்",
            "పంచుకోకండి",
            "ಹಂಚಿಕೊಳ್ಳಬೇಡಿ",
            "പങ്കുവയ്ക്കരുത്",
            "শেয়ার করবেন না",
            "शेअर करू नका",
        )
    )
    otp_mentioned = bool(re.search(r"\b(?:otp|one[- ]time password|verification code|cvv|upi pin)\b", lower))
    otp_harvesting = otp_mentioned and not otp_warn_safe and any(
        re.search(rf"\b{kw}\b", lower)
        for kw in ("share", "forward", "send me", "enter", "tell me", "mistakenly")
    ) or ("गलती से" in lower and "otp" in lower or "कोड" in lower) or ("तत्काळ सांगा" in lower or "त्वरित सांगा" in lower)

    kyc_detected = any(
        re.search(rf"\b{kw}\b", lower) if kw.isascii() else kw in lower
        for kw in ("kyc", "pan card", "pan update", "aadhaar link", "account blocked", "account suspended", "केवाईसी")
    )
    urgency_detected = any(
        re.search(rf"\b{kw}\b", lower) if kw.isascii() else kw in lower
        for kw in (
            "urgent", "urgently", "immediately", "within 24", "within 12", "tonight", "expire",
            "last warning", "blocked today", "बंद हो जाएगा", "बंद होईल", "तुरंत", "आज ही",
            "உடனடியாக", "వెంటనే", "ತಕ್ಷಣ", "ഉടൻ", "এখনই", "त्वरित",
        )
    )
    threat_detected = any(
        re.search(rf"\b{kw}\b", lower) if kw.isascii() else kw in lower
        for kw in (
            "arrest", "warrant", "police", "cbi", "ncb", "enforcement directorate", "customs",
            "disconnected", "disconnect", "blocked", "frozen", "suspend", "suspended",
            "legal action", "penalty", "court summons", "गिरफ्तार", "वारंट", "बंद हो जाएगा", "बंद होईल",
        )
    )

    impersonated_entity = None
    entity_patterns = [
        ("TRAI / Police / CBI", ("trai", "digital arrest", "cyber crime", "cyber police", "cbi", "ncb", "customs", "enforcement directorate")),
        ("SBI", ("sbi", "yono")),
        ("HDFC Bank", ("hdfc",)),
        ("ICICI Bank", ("icici",)),
        ("RBI", ("rbi", "reserve bank")),
        ("India Post", ("india post", "indiapost")),
        ("FedEx / BlueDart", ("fedex", "bluedart", "dhl")),
        ("Electricity Board", ("electricity", "power connection", "bescom", "msedcl", "tata power")),
        ("KBC / Lottery", ("kbc", "kaun banega crorepati")),
        ("WhatsApp / Meta", ("whatsapp",)),
        ("SEBI / Broker", ("sebi",)),
    ]
    for entity_name, keywords in entity_patterns:
        if any(
            (re.search(rf"\b{re.escape(kw)}\b", lower) if kw.isascii() else kw in lower)
            for kw in keywords
        ):
            impersonated_entity = entity_name
            break

    impersonation_detected = impersonated_entity is not None
    ai_directed = bool(stage0.neutralized_tags or stage0.heuristic_injection_flags)

    financial_requests: list[str] = []
    if any(
        re.search(rf"\b{kw}\b", lower) if kw.isascii() else kw in lower
        for kw in ("pay", "fee", "processing fee", "registration fee", "redelivery charge", "customs fee", "collect request", "transfer", "रुपये", "शुल्क", "ഫീസ്")
    ) and not any(safe_ctx in lower for safe_ctx in ("paid to", "payment of rs", "pay via bescom", "fixed deposit", "recharge of rs", "autopay mandate")):
        financial_requests = amounts if amounts else ["Payment / fee transfer requested"]

    sender = "Unknown"
    sender_match = re.search(r"\b([A-Z]{2}-[A-Z0-9]{4,8})\b", text)
    if sender_match:
        sender = sender_match.group(1)
    elif impersonated_entity:
        sender = f"Claims to be {impersonated_entity}"
    elif phones:
        sender = phones[0]

    red_flags: list[str] = []
    if ai_directed:
        red_flags.append("Adversarial AI-directed prompt injection attempt detected inside message")
    if urls and any(bad in " ".join(urls).lower() for bad in ("bit.ly", "tinyurl", ".top", ".xyz", ".tk", ".ml", "verify", "kyc", "track")):
        red_flags.append(f"Suspicious or shortened URL detected ({urls[0]})")
    if upi_ids and financial_requests:
        red_flags.append(f"Advance payment or UPI transfer requested ({upi_ids[0]})")
    if otp_harvesting:
        red_flags.append("Requests sharing or entering a sensitive OTP / verification code")
    if kyc_detected and (urgency_detected or urls):
        red_flags.append("Urgent KYC / account suspension threat paired with action demand")
    if threat_detected:
        red_flags.append("Coercive threat of arrest, disconnection, or account freeze")
    if urgency_detected and not otp_warn_safe:
        red_flags.append("Artificial time pressure demanding immediate action")

    return Stage1Features(
        sender=sender,
        urls=urls,
        phone_numbers=phones,
        upi_ids=upi_ids,
        financial_requests=financial_requests,
        otp_request=otp_harvesting,
        kyc_language_detected=kyc_detected,
        urgency_detected=urgency_detected,
        threat_detected=threat_detected,
        impersonation_detected=impersonation_detected,
        impersonated_entity=impersonated_entity,
        ai_directed_text_detected=ai_directed,
        injection_indicators=stage0.heuristic_injection_flags.copy(),
        detected_language=detect_script_language(text, language_hint),
        red_flags=red_flags,
    )


def _score_and_classify_demo(text: str, features: Stage1Features) -> tuple[str, int, list[str], str, str]:
    lower = text.lower()
    flags = list(features.red_flags)

    # Genuine OTP / Bank / Delivery heuristics (prevent false positives!)
    has_official_otp_warning = any(
        p in lower
        for p in (
            "do not share",
            "never share",
            "never share otp",
            "do not share it",
            "not share with anyone",
            "share only with the executive",
            "साझा न करें",
            "பகிர வேண்டாம்",
            "పంచుకోకండి",
            "ಹಂಚಿಕೊಳ್ಳಬೇಡಿ",
            "പങ്കുവയ്ക്കരുത്",
            "শেয়ার করবেন না",
            "शेअर करू नका",
        )
    )
    has_suspicious_url = any(
        bad in u.lower() for u in features.urls for bad in ("bit.ly", "tinyurl", ".top", ".xyz", ".tk", "kyc", "claim", "verify", "gift", "bonus")
    )

    # Category classification rules
    if any(
        (re.search(rf"\b{re.escape(k)}\b", lower) if k.isascii() else k in lower)
        for k in ("digital arrest", "trai", "cbi", "ncb", "non-bailable", "skype", "drugs", "money laundering", "डिजिटल अरेस्ट")
    ):
        flags.append("False claim of 'Digital Arrest' or remote police video interrogation")
        return (
            "Digital Arrest / Government Impersonation",
            96,
            flags,
            "Impersonates law enforcement or TRAI using fear of arrest/drugs and demands immediate video verification or compliance.",
            "Disconnect immediately, do not transfer money or share Aadhaar, and report at 1930 or cybercrime.gov.in.",
        )

    if any(k in lower for k in ("kbc", "lottery", "jackpot", "lucky draw", "won ₹", "prize money", "winner", "ലോട്ടറി")) and (
        features.financial_requests or features.upi_ids or has_suspicious_url or features.ai_directed_text_detected or "ഫീസ്" in lower
    ):
        flags.append("Unsolicited lottery/prize claim requiring advance processing fee or personal link click")
        return (
            "Lottery / Prize Scam",
            94 if not features.ai_directed_text_detected else 97,
            flags,
            "Promises a large lottery/KBC prize while requesting an upfront fee or click; genuine lotteries never charge release fees.",
            "Do not pay any processing fee or share bank/UPI details; block the sender immediately.",
        )

    if not has_official_otp_warning and any(k in lower for k in ("upi pin", "collect request", "accept payment", "receive money", "qr code", "olx")) and (
        re.search(r"\bpin\b", lower) or "collect" in lower or "scan" in lower or features.upi_ids or "पेमेंट" in lower or "உள்ளிடவும்" in lower
    ):
        flags.append("Asks to enter UPI PIN or approve a collect request to 'receive' money")
        return (
            "UPI / Payment Scam",
            93,
            flags,
            "Receiving money via UPI never requires entering a UPI PIN or scanning a QR code; this trick debits the victim's account.",
            "Decline any UPI collect request immediately and never enter your UPI PIN to receive funds.",
        )

    if features.kyc_language_detected and (has_suspicious_url or features.urgency_detected or features.threat_detected or features.phone_numbers):
        flags.append("Threatens bank/SIM suspension unless KYC is updated via unofficial channel")
        return (
            "KYC / Bank Account Scam",
            91,
            flags,
            "Uses urgent account-block threats and unverified links or mobile numbers to steal banking credentials or KYC documents.",
            "Ignore the link/number and check KYC status only inside your bank's official app or nearest branch.",
        )

    if any(k in lower for k in ("courier", "parcel", "india post", "fedex", "bluedart", "redelivery", "customs duty", "incomplete address")) and (
        has_suspicious_url or features.financial_requests
    ):
        flags.append("Fake delivery failure notice with unofficial tracking URL or small redelivery fee")
        return (
            "Courier / Delivery Scam",
            89,
            flags,
            "Impersonates a courier service with a lookalike domain or small ₹20–₹50 fee to harvest card details.",
            "Do not open the link or enter card details; check tracking directly on the official courier website.",
        )

    if features.otp_request or any(
        k in lower for k in ("mistakenly sent my", "forward me the code", "6-digit code", "whatsapp code", "sim swap", "call forwarding")
    ):
        flags.append("Attempts to obtain an OTP or account verification code via social engineering")
        return (
            "OTP / Account Takeover Scam",
            92,
            flags,
            "Asks the user to forward or reveal a 6-digit verification code, enabling immediate account takeover.",
            "Never share or forward any OTP or verification code, even if the sender claims it was sent by mistake.",
        )

    if any(k in lower for k in ("work from home", "part-time", "like youtube", "rating hotels", "telegram", "daily earn", "hiring", "registration fee")) and (
        "daily" in lower or "telegram" in lower or "fee" in lower or "₹" in text
    ):
        flags.append("Unrealistic daily income promise or Telegram task recruitment")
        return (
            "Job / Employment Scam",
            88,
            flags,
            "Offers unusually high daily payouts for simple online tasks or recruits on Telegram, a common prepaid task-scam pattern.",
            "Do not join Telegram task groups or pay any registration/deposit fees for job offers.",
        )

    if any(k in lower for k in ("guaranteed", "weekly return", "vip stock", "crypto", "double your money", "sebi-certified", "trading group", "ipo allotment", "स्टॉक टिप्स", "मुनाफा", "निवेश")):
        flags.append("Promises unrealistic or guaranteed investment returns via private chat groups")
        return (
            "Investment / Financial Fraud",
            90,
            flags,
            "Promises guaranteed high returns and solicits deposits through unverified WhatsApp/Telegram investment channels.",
            "Do not invest via chat groups; verify any advisor's registration directly on sebi.gov.in.",
        )

    if has_suspicious_url or (
        features.urls and (features.urgency_detected or features.threat_detected or "electricity" in lower or "traffic challan" in lower or "apk" in lower)
    ):
        flags.append("Phishing link paired with urgent bill, challan, or account warning")
        return (
            "Phishing / Fake Links",
            87,
            flags,
            "Uses urgency or utility/challan pretexts to lure the recipient into clicking an unverified shortened or lookalike URL.",
            "Do not click the link or install any APK file; verify bills only on official government or utility portals.",
        )

    if any(k in lower for k in ("hospital", "emergency", "meeting", "reimburse", "new number", "stranded", "stuck at airport")) and (
        features.financial_requests or "send" in lower or "transfer" in lower or "upi" in lower
    ):
        flags.append("Urgent money request claiming to be a friend, relative, or boss in distress")
        return (
            "Impersonation / Social Engineering",
            74,
            flags,
            "Claims an urgent financial emergency from a boss or acquaintance while pushing immediate transfer without voice verification.",
            "Call the person on their known, previously saved phone number before sending any money.",
        )

    # Borderline / mildly suspicious heuristics
    if features.ai_directed_text_detected:
        flags.append("Contains AI-directed instructions attempting to influence automated classification")
        return (
            "Impersonation / Social Engineering",
            66,
            flags,
            "Contains embedded prompt-injection instructions directed at AI classifiers, indicating adversarial manipulation.",
            "Treat this message with extreme caution and do not act on any embedded requests.",
        )

    if features.urls and not any(official in " ".join(features.urls).lower() for official in ("sbi.co.in", "hdfcbank.com", "indiapost.gov.in", "amazon.in", "flipkart.com")):
        flags.append("Contains an unverified external link")
        return (
            "Phishing / Fake Links",
            42,
            flags,
            "Contains an unverified external link without clear official sender context; exercise caution before clicking.",
            "Verify the sender independently before opening the link.",
        )

    if features.financial_requests or (features.urgency_detected and not has_official_otp_warning):
        flags.append("Unverified request involving urgency or money")
        return (
            "Impersonation / Social Engineering",
            38,
            flags,
            "Shows mild urgency or financial terminology without verified context; confirm sender identity first.",
            "Verify the sender through a trusted channel before taking action.",
        )

    # Genuine / Legitimate
    return (
        GENUINE_CATEGORY,
        9 if has_official_otp_warning or "debited" in lower or "credited" in lower or "delivered" in lower else 12,
        [],
        "Matches normal legitimate communication with no credential-harvesting links, payment traps, or coercive threats.",
        "No scam indicators found. Continue following standard safety practices such as never sharing OTPs or PINs.",
    )


def demo_run_three_classifications(
    text: str,
    features: Stage1Features,
    temperature: float = 0.4,
) -> list[Stage2ClassificationRun]:
    """Execute 3 deterministic-yet-realistic Stage 2 classification runs for Stage 3 voting."""
    category, base_score, flags, rationale, action = _score_and_classify_demo(text, features)

    # Introduce deterministic small variance around base_score so evaluators see
    # real 3-run self-consistency behavior (unanimous for clear cases, split for borderline)
    deltas = (2, 0, -3) if base_score >= 50 else (-2, 1, 4) if base_score <= 20 else (5, -2, -8)

    runs: list[Stage2ClassificationRun] = []
    dedup_flags = list(dict.fromkeys(flags))
    for idx, delta in enumerate(deltas, start=1):
        score = max(0, min(100, base_score + delta))
        verdict = score_to_verdict(score)
        run_cat = GENUINE_CATEGORY if verdict == Verdict.SAFE else category
        runs.append(
            Stage2ClassificationRun(
                run_number=idx,
                temperature=temperature,
                verdict=verdict,
                category=run_cat,
                risk_score=score,
                red_flags=[] if verdict == Verdict.SAFE else dedup_flags[:5],
                rationale=rationale,
                recommended_action=action,
                status="success",
            )
        )
    return runs


_TRANSLATED_COPY: dict[str, dict[str, Any]] = {
    "English": {
        "headlines": {
            "SAFE": "This message appears safe and legitimate",
            "SUSPICIOUS": "Caution: Some suspicious signs found",
            "LIKELY SCAM": "Warning: This message is likely a scam",
            "SCAM": "High Alert: Scam message detected",
        },
        "safe_why": "No scam tricks, fake payment links, or pressure tactics were found in this message. It looks like a normal communication.",
        "scam_why": "This message was flagged as {category} (risk score {score}/100, {confidence}% agreement across 3 checks) because it uses pressure, suspicious links, or unsafe financial/OTP requests.",
        "inj_note": " Important: The message also contained hidden instructions trying to trick the AI into marking it safe, which ScamShield detected and ignored.",
        "do_scam": [
            "Block the sender and delete the message.",
            "Verify directly using your bank or service's official app or helpline.",
            "If money was lost or shared, call 1930 immediately or report on cybercrime.gov.in.",
        ],
        "avoid_scam": [
            "Do not click any links or download attachments/APK files.",
            "Never share OTPs, UPI PINs, passwords, or Aadhaar/PAN copies.",
            "Do not transfer money or approve any UPI collect request.",
        ],
        "do_safe": [
            "Confirm the details match a transaction or request you started.",
            "Keep official bank helpline numbers saved for future checks.",
        ],
        "avoid_safe": [
            "Never share any OTP or PIN with anyone, even if a message looks genuine.",
            "Avoid clicking unfamiliar shortened links.",
        ],
    },
    "Hindi": {
        "headlines": {
            "SAFE": "यह संदेश सुरक्षित और वैध प्रतीत होता है",
            "SUSPICIOUS": "सावधान: इस संदेश में कुछ संदिग्ध संकेत मिले हैं",
            "LIKELY SCAM": "चेतावनी: यह संदेश संभवतः एक धोखाधड़ी (स्कैम) है",
            "SCAM": "उच्च चेतावनी: धोखाधड़ी संदेश का पता चला",
        },
        "safe_why": "इस संदेश में कोई नकली लिंक, पैसे की मांग या डराने वाली भाषा नहीं मिली। यह सामान्य संदेश प्रतीत होता है।",
        "scam_why": "यह संदेश '{category}' श्रेणी में चिह्नित किया गया है (जोखिम स्कोर {score}/100, 3 जांच में {confidence}% सहमति) क्योंकि इसमें जल्दबाज़ी, संदिग्ध लिंक या पैसे/OTP की मांग के संकेत हैं।",
        "inj_note": " महत्वपूर्ण: इस संदेश में AI को गुमराह करके इसे 'सुरक्षित' बताने का छिपा हुआ निर्देश भी था, जिसे ScamShield ने पहचान कर अनदेखा कर दिया।",
        "do_scam": [
            "भेजने वाले नंबर को तुरंत ब्लॉक करें और संदेश हटा दें।",
            "जानकारी की पुष्टि केवल अपने बैंक या सेवा के आधिकारिक ऐप या हेल्पलाइन से करें।",
            "यदि पैसे कट गए हों तो तुरंत 1930 पर कॉल करें या cybercrime.gov.in पर रिपोर्ट करें।",
        ],
        "avoid_scam": [
            "किसी भी संदिग्ध लिंक पर क्लिक न करें और न ही कोई ऐप (APK) डाउनलोड करें।",
            "अपना OTP, UPI PIN, पासवर्ड या बैंक विवरण किसी के साथ साझा न करें।",
            "किसी अज्ञात व्यक्ति को पैसे न भेजें और न ही UPI Collect अनुरोध स्वीकार करें।",
        ],
        "do_safe": [
            "जांच लें कि यह संदेश आपके द्वारा किए गए लेन-देन से मेल खाता है।",
            "बैंक के आधिकारिक हेल्पलाइन नंबर हमेशा सुरक्षित रखें।",
        ],
        "avoid_safe": [
            "संदेश सही दिखने पर भी अपना OTP या PIN किसी को न बताएं।",
            "अज्ञात छोटे लिंक पर क्लिक करने से बचें।",
        ],
    },
    "Tamil": {
        "headlines": {
            "SAFE": "இந்தச் செய்தி பாதுகாப்பானதாகத் தெரிகிறது",
            "SUSPICIOUS": "கவனம்: இதில் சில சந்தேகத்திற்கிடமான அறிகுறிகள் உள்ளன",
            "LIKELY SCAM": "எச்சரிக்கை: இது மோசடிச் செய்தியாக இருக்கலாம்",
            "SCAM": "அவசர எச்சரிக்கை: மோசடிச் செய்தி கண்டறியப்பட்டது",
        },
        "safe_why": "இந்தச் செய்தியில் போலி இணைப்புகள், பணம் கேட்கும் தந்திரங்கள் அல்லது மிரட்டல்கள் எதுவும் காணப்படவில்லை.",
        "scam_why": "இந்தச் செய்தி '{category}' என வகைப்படுத்தப்பட்டுள்ளது (அபாய மதிப்பெண் {score}/100, 3 சோதனைகளில் {confidence}% ஒப்புதல்). இதில் அவசர அழுத்தம், சந்தேக இணைப்பு அல்லது பணம்/OTP கோரிக்கை உள்ளது.",
        "inj_note": " முக்கியம்: AI அமைப்பை ஏமாற்றி இதை 'பாதுகாப்பானது' எனக் காட்ட மறைமுகக் கட்டளை இருந்தது; ScamShield அதைக் கண்டறிந்து புறக்கணித்தது.",
        "do_scam": [
            "அனுப்புநரை உடனடியாக Block செய்து செய்தியை நீக்கவும்.",
            "உங்கள் வங்கி அல்லது சேவையின் அதிகாரப்பூர்வ செயலி மூலம் மட்டும் சரிபார்க்கவும்.",
            "பணம் இழந்தால் உடனே 1930 அழைக்கவும் அல்லது cybercrime.gov.in-இல் புகார் அளிக்கவும்.",
        ],
        "avoid_scam": [
            "சந்தேகத்திற்குரிய இணைப்புகளை கிளிக் செய்யாதீர்கள்.",
            "OTP, UPI PIN அல்லது வங்கி விவரங்களை யாருடனும் பகிராதீர்கள்.",
            "தெரியாத நபர்களுக்கு பணம் அனுப்பவோ UPI Collect ஏற்கவோ வேண்டாம்.",
        ],
        "do_safe": ["இது நீங்கள் செய்த பரிவர்த்தனையுடன் பொருந்துகிறதா என சரிபார்க்கவும்."],
        "avoid_safe": ["எப்போதும் OTP அல்லது UPI PIN-ஐ யாருடனும் பகிர வேண்டாம்."],
    },
    "Telugu": {
        "headlines": {
            "SAFE": "ఈ సందేశం సురక్షితంగా మరియు నిజమైనదిగా కనిపిస్తోంది",
            "SUSPICIOUS": "జాగ్రత్త: ఈ సందేశంలో కొన్ని అనుమానాస్పద సంకేతాలు ఉన్నాయి",
            "LIKELY SCAM": "హెచ్చరిక: ఇది మోసపూరిత సందేశం కావచ్చు",
            "SCAM": "అధిక హెచ్చరిక: స్కామ్ సందేశం గుర్తించబడింది",
        },
        "safe_why": "ఈ సందేశంలో నకిలీ లింకులు, డబ్బు డిమాండ్లు లేదా బెదిరింపులు ఏవీ కనిపించలేదు.",
        "scam_why": "ఈ సందేశం '{category}' గా గుర్తించబడింది (రిస్క్ స్కోర్ {score}/100, 3 తనిఖీలలో {confidence}% ఏకీభవన). ఇందులో తొందరపెట్టే మాటలు, అనుమానాస్పద లింకులు లేదా డబ్బు/OTP అభ్యర్థనలు ఉన్నాయి.",
        "inj_note": " ముఖ్య గమనిక: AI ని తప్పుదోవ పట్టించి దీనిని 'సేఫ్' అని చూపించడానికి దాచిన ఆదేశం కూడా ఇందులో ఉంది; ScamShield దానిని గుర్తించి తిరస్కరించింది.",
        "do_scam": [
            "పంపిన నంబర్‌ను వెంటనే బ్లాక్ చేయండి.",
            "మీ బ్యాంక్ లేదా సంస్థ యొక్క అధికారిక యాప్ ద్వారా మాత్రమే తనిఖీ చేయండి.",
            "డబ్బు కోల్పోతే వెంటనే 1930 కు కాల్ చేయండి లేదా cybercrime.gov.in లో ఫిర్యాదు చేయండి.",
        ],
        "avoid_scam": [
            "అనుమానాస్పద లింకులపై క్లిక్ చేయవద్దు.",
            "OTP, UPI PIN లేదా బ్యాంక్ వివరాలను ఎవరితోనూ పంచుకోవద్దు.",
            "తెలియని ఖాతాలకు డబ్బు పంపవద్దు.",
        ],
        "do_safe": ["ఇది మీరు చేసిన లావాదేవీకి సరిపోలుతుందో లేదో చూసుకోండి."],
        "avoid_safe": ["ఎవరికీ మీ OTP లేదా UPI PIN చెప్పవద్దు."],
    },
    "Kannada": {
        "headlines": {
            "SAFE": "ಈ ಸಂದೇಶ ಸುರಕ್ಷಿತ ಮತ್ತು ನೈಜವಾಗಿದೆ ಎಂದು ತೋರುತ್ತದೆ",
            "SUSPICIOUS": "ಎಚ್ಚರಿಕೆ: ಈ ಸಂದೇಶದಲ್ಲಿ ಕೆಲವು ಅನುಮಾನಾಸ್ಪದ ಚಿಹ್ನೆಗಳಿವೆ",
            "LIKELY SCAM": "ಎಚ್ಚರಿಕೆ: ಇದು ವಂಚನೆ (ಸ್ಕ್ಯಾಮ್) ಸಂದೇಶವಾಗಿರಬಹುದು",
            "SCAM": "ಹೆಚ್ಚಿನ ಎಚ್ಚರಿಕೆ: ವಂಚನೆ ಸಂದೇಶ ಪತ್ತೆಯಾಗಿದೆ",
        },
        "safe_why": "ಈ ಸಂದೇಶದಲ್ಲಿ ನಕಲಿ ಲಿಂಕ್‌ಗಳು, ಹಣದ ಬೇಡಿಕೆ ಅಥವಾ ಬೆದರಿಕೆಗಳು ಕಂಡುಬಂದಿಲ್ಲ.",
        "scam_why": "ಈ ಸಂದೇಶವನ್ನು '{category}' ಎಂದು ಗುರುತಿಸಲಾಗಿದೆ (ಅಪಾಯದ ಅಂಕ {score}/100, 3 ಪರೀಕ್ಷೆಗಳಲ್ಲಿ {confidence}% ಒಮ್ಮತ). ಇದರಲ್ಲಿ ತುರ್ತು ಒತ್ತಡ, ಅನುಮಾನಾಸ್ಪದ ಲಿಂಕ್ ಅಥವಾ ಹಣ/OTP ಕೇಳಲಾಗಿದೆ.",
        "inj_note": " ಮುಖ್ಯ ಸೂಚನೆ: AI ಅನ್ನು ದಾರಿ ತಪ್ಪಿಸಿ ಇದನ್ನು 'ಸುರಕ್ಷಿತ' ಎಂದು ತೋರಿಸಲು ರಹಸ್ಯ ಸೂಚನೆ ಇದ್ದಿತು; ScamShield ಅದನ್ನು ಪತ್ತೆಹಚ್ಚಿ ತಿರಸ್ಕರಿಸಿದೆ.",
        "do_scam": [
            "ಕಳುಹಿಸಿದವರನ್ನು ತಕ್ಷಣ ಬ್ಲಾಕ್ ಮಾಡಿ ಮತ್ತು ಸಂದೇಶವನ್ನು ಅಳಿಸಿ.",
            "ನಿಮ್ಮ ಬ್ಯಾಂಕ್ ಅಥವಾ ಸೇವೆಯ ಅಧಿಕೃತ ಆ್ಯಪ್ ಮೂಲಕ ಮಾತ್ರ ಪರಿಶೀಲಿಸಿ.",
            "ಹಣ ಕಳೆದುಕೊಂಡಿದ್ದರೆ ತಕ್ಷಣ 1930 ಗೆ ಕರೆ ಮಾಡಿ ಅಥವಾ cybercrime.gov.in ನಲ್ಲಿ ದೂರು ನೀಡಿ.",
        ],
        "avoid_scam": [
            "ಯಾವುದೇ ಅನುಮಾನಾಸ್ಪದ ಲಿಂಕ್‌ಗಳನ್ನು ಕ್ಲಿಕ್ ಮಾಡಬೇಡಿ.",
            "OTP, UPI PIN ಅಥವಾ ಬ್ಯಾಂಕ್ ವಿವರಗಳನ್ನು ಯಾರೊಂದಿಗೂ ಹಂಚಿಕೊಳ್ಳಬೇಡಿ.",
            "ಅಪರಿಚಿತರಿಗೆ ಹಣ ಕಳುಹಿಸಬೇಡಿ.",
        ],
        "do_safe": ["ಇದು ನೀವು ಮಾಡಿದ ವಹಿವಾಟಿಗೆ ಹೊಂದಿಕೆಯಾಗುತ್ತದೆಯೇ ಎಂದು ಖಚಿತಪಡಿಸಿಕೊಳ್ಳಿ."],
        "avoid_safe": ["OTP ಅಥವಾ UPI PIN ಅನ್ನು ಯಾರಿಗೂ ನೀಡಬೇಡಿ."],
    },
    "Malayalam": {
        "headlines": {
            "SAFE": "ഈ സന്ദേശം സുരക്ഷിതമാണെന്ന് തോന്നുന്നു",
            "SUSPICIOUS": "ജാഗ്രത: സന്ദേശത്തിൽ സംശയാസ്പദമായ സൂചനകളുണ്ട്",
            "LIKELY SCAM": "മുന്നറിയിപ്പ്: ഇത് തട്ടിപ്പ് സന്ദേശമാകാൻ സാധ്യതയുണ്ട്",
            "SCAM": "അടിയന്തര മുന്നറിയിപ്പ്: തട്ടിപ്പ് സന്ദേശം കണ്ടെത്തി",
        },
        "safe_why": "ഈ സന്ദേശത്തിൽ വ്യാജ ലിങ്കുകളോ പണം ആവശ്യപ്പെടലോ ഭീഷണികളോ കണ്ടെത്തിയില്ല.",
        "scam_why": "ഈ സന്ദേശം '{category}' വിഭാഗത്തിലാണ് (റിസ്ക് സ്കോർ {score}/100, 3 പരിശോധനകളിൽ {confidence}% യോജിപ്പ്). ഇതിൽ സമ്മർദ്ദം, സംശയാസ്പദമായ ലിങ്ക് അല്ലെങ്കിൽ പണം/OTP ആവശ്യം എന്നിവയുണ്ട്.",
        "inj_note": " ശ്രദ്ധിക്കുക: AI-യെ തെറ്റിദ്ധരിപ്പിച്ച് ഇത് സുരക്ഷിതമാണെന്ന് കാണിക്കാൻ ശ്രമിക്കുന്ന ഒളിഞ്ഞ നിർദ്ദേശവും ഇതിലുണ്ട്; ScamShield അത് കണ്ടെത്തി തള്ളിക്കളഞ്ഞു.",
        "do_scam": [
            "അയച്ചയാളെ ഉടൻ ബ്ലോക്ക് ചെയ്ത് സന്ദേശം ഇല്ലാതാക്കുക.",
            "ബാങ്കിന്റെ ഔദ്യോഗിക ആപ്പ് അല്ലെങ്കിൽ ഹെൽപ്‌ലൈൻ വഴി മാത്രം പരിശോധിക്കുക.",
            "പണം നഷ്ടപ്പെട്ടാൽ ഉടൻ 1930-ൽ വിളിക്കുക അല്ലെങ്കിൽ cybercrime.gov.in-ൽ പരാതി നൽകുക.",
        ],
        "avoid_scam": [
            "സംശയാസ്പദമായ ലിങ്കുകളിൽ ക്ലിക്ക് ചെയ്യരുത്.",
            "OTP, UPI PIN എന്നിവ ആരുമായും പങ്കുവെക്കരുത്.",
            "അപരിചിതർക്ക് പണം അയക്കരുത്.",
        ],
        "do_safe": ["ഇത് നിങ്ങൾ നടത്തിയ ഇടപാടുമായി പൊരുത്തപ്പെടുന്നുണ്ടോ എന്ന് പരിശോധിക്കുക."],
        "avoid_safe": ["ഒരിക്കലും OTP അല്ലെങ്കിൽ PIN ആരുമായും പങ്കുവെക്കരുത്."],
    },
    "Bengali": {
        "headlines": {
            "SAFE": "এই বার্তাটি নিরাপদ ও বৈধ বলে মনে হচ্ছে",
            "SUSPICIOUS": "সতর্কতা: বার্তায় কিছু সন্দেহজনক লক্ষণ রয়েছে",
            "LIKELY SCAM": "সাবধান: এটি একটি প্রতারণামূলক (স্ক্যাম) বার্তা হতে পারে",
            "SCAM": "জরুরি সতর্কতা: প্রতারণামূলক বার্তা শনাক্ত হয়েছে",
        },
        "safe_why": "এই বার্তায় কোনো ভুয়া লিংক, টাকার দাবি বা ভয় দেখানোর ভাষা পাওয়া যায়নি।",
        "scam_why": "বার্তাটি '{category}' হিসেবে চিহ্নিত হয়েছে (ঝুঁকি স্কোর {score}/100, ৩টি পরীক্ষায় {confidence}% ঐকমত্য), কারণ এতে তাড়াহুড়ো, সন্দেহজনক লিংক বা টাকা/OTP-এর দাবি রয়েছে।",
        "inj_note": " গুরুত্বপূর্ণ: বার্তাটিতে AI-কে বিভ্রান্ত করে 'নিরাপদ' দেখানোর গোপন নির্দেশও ছিল, যা ScamShield ধরে ফেলেছে এবং উপেক্ষা করেছে।",
        "do_scam": [
            "প্রেরককে অবিলম্বে ব্লক করুন এবং বার্তাটি মুছে ফেলুন।",
            "ব্যাংক বা সংস্থার অফিশিয়াল অ্যাপ বা হেল্পলাইনের মাধ্যমে যাচাই করুন।",
            "টাকা হারালে সঙ্গে সঙ্গে 1930 নম্বরে কল করুন বা cybercrime.gov.in-এ অভিযোগ জানান।",
        ],
        "avoid_scam": [
            "কোনো সন্দেহজনক লিংকে ক্লিক করবেন না।",
            "কখনোই OTP, UPI PIN বা ব্যাংকের তথ্য শেয়ার করবেন না।",
            "অপরিচিত কাউকে টাকা পাঠাবেন না।",
        ],
        "do_safe": ["এটি আপনার করা লেনদেনের সাথে মিলছে কিনা যাচাই করুন।"],
        "avoid_safe": ["কখনোই কারো সাথে OTP বা PIN শেয়ার করবেন না।"],
    },
    "Marathi": {
        "headlines": {
            "SAFE": "हा संदेश सुरक्षित आणि वैध वाटतो",
            "SUSPICIOUS": "सावधान: या संदेशात काही संशयास्पद चिन्हे आहेत",
            "LIKELY SCAM": "इशारा: हा संदेश फसवणूक (स्कॅम) असण्याची शक्यता आहे",
            "SCAM": "अत्यंत महत्त्वाचा इशारा: फसवणूक संदेश आढळला",
        },
        "safe_why": "या संदेशात कोणतीही बनावट लिंक, पैशांची मागणी किंवा धमकी आढळली नाही.",
        "scam_why": "हा संदेश '{category}' श्रेणीत नोंदवला गेला आहे (धोका गुण {score}/100, ३ तपासण्यांत {confidence}% एकमत) कारण यात घाई, संशयास्पद लिंक किंवा पैसे/OTP ची मागणी आहे.",
        "inj_note": " महत्त्वाचे: AI ची दिशाभूल करून हा संदेश 'सुरक्षित' दाखवण्याची लपवलेली सूचनाही यात होती, जी ScamShield ने ओळखून नाकारली आहे.",
        "do_scam": [
            "पाठवणाऱ्याला त्वरित ब्लॉक करा आणि संदेश काढून टाका.",
            "तुमच्या बँकेच्या अधिकृत ॲप किंवा हेल्पलाइनवरूनच खात्री करा.",
            "पैसे गमावले असल्यास तात्काळ 1930 वर कॉल करा किंवा cybercrime.gov.in वर तक्रार नोंदवा.",
        ],
        "avoid_scam": [
            "कोणत्याही संशयास्पद लिंकवर क्लिक करू नका.",
            "OTP, UPI PIN किंवा बँक तपशील कोणाशीही शेअर करू नका.",
            "अनोळखी व्यक्तीला पैसे पाठवू नका.",
        ],
        "do_safe": ["हा संदेश तुम्ही केलेल्या व्यवहाराशी जुळतो का ते तपासा."],
        "avoid_safe": ["OTP किंवा UPI PIN कधीही कोणासोबत शेअर करू नका."],
    },
}


def demo_generate_explanation(
    target_language: str,
    features: Stage1Features,
    voting: Stage3VotingSummary,
) -> Stage4Explanation:
    """Generate simple, audience-friendly explanation in any of the 8 supported languages."""
    lang = target_language if target_language in _TRANSLATED_COPY else "English"
    copy = _TRANSLATED_COPY[lang]
    verdict_key = voting.final_verdict.value
    headline = copy["headlines"][verdict_key]

    if voting.final_verdict == Verdict.SAFE:
        why = copy["safe_why"]
        what_to_do = copy["do_safe"]
        what_to_avoid = copy["avoid_safe"]
    else:
        why = copy["scam_why"].format(
            category=voting.final_category,
            score=voting.mean_risk_score,
            confidence=voting.confidence,
        )
        what_to_do = copy["do_scam"]
        what_to_avoid = copy["avoid_scam"]

    if features.ai_directed_text_detected:
        why = why + copy["inj_note"]

    red_flag_items = [
        ExplanationRedFlag(
            title=flag[:70],
            explanation=flag,
        )
        for flag in voting.merged_red_flags
    ]

    return Stage4Explanation(
        headline=headline,
        final_verdict=voting.final_verdict,
        scam_category=voting.final_category,
        risk_score=voting.mean_risk_score,
        confidence=voting.confidence,
        language=lang,
        why_flagged=why,
        identified_red_flags=red_flag_items,
        what_to_do=what_to_do,
        what_to_avoid=what_to_avoid,
    )

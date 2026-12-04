import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  FileImage,
  ImagePlus,
  Loader2,
  ShieldAlert,
  Sparkles,
  Upload,
} from 'lucide-react';
import {
  analyzeMessage,
  extractScreenshotText,
  fetchSampleScreenshotFile,
} from '../services/api';
import {
  EVALUATOR_SAMPLES,
  EXPLANATION_LANGUAGES,
  INPUT_LANGUAGES,
} from '../data/samplesAndAwareness';
import type { ImageExtractionResponse } from '../types/scamshield';

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_BYTES = 5 * 1024 * 1024;

export function AnalyzePage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<'text' | 'screenshot'>('text');

  // Text form state
  const [message, setMessage] = useState('');
  const [language, setLanguage] = useState('Auto Detect');
  const [explanationLanguage, setExplanationLanguage] = useState('Auto');
  const [analyzing, setAnalyzing] = useState(false);
  const [activeStage, setActiveStage] = useState(0);
  const [error, setError] = useState<string | null>(null);

  // Screenshot upload state
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [extracting, setExtracting] = useState(false);
  const [ocrResult, setOcrResult] = useState<ImageExtractionResponse | null>(null);
  const [confirmedText, setConfirmedText] = useState('');
  const [ocrWarning, setOcrWarning] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  // Visual stage progression while API executes
  useEffect(() => {
    if (!analyzing) {
      setActiveStage(0);
      return;
    }
    setActiveStage(1);
    const t1 = setTimeout(() => setActiveStage(2), 350);
    const t2 = setTimeout(() => setActiveStage(3), 750);
    const t3 = setTimeout(() => setActiveStage(4), 1150);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, [analyzing]);

  function applySample(sampleText: string, sampleLang: string) {
    setMode('text');
    setMessage(sampleText);
    setLanguage(sampleLang);
    setError(null);
  }

  async function runPipeline(textToAnalyze: string, sourceType: 'text' | 'screenshot') {
    const trimmed = textToAnalyze.trim();
    if (!trimmed) {
      setError('Please enter or extract a message before running analysis.');
      return;
    }
    setError(null);
    setAnalyzing(true);
    try {
      const result = await analyzeMessage({
        message: trimmed,
        language,
        explanation_language: explanationLanguage === 'Auto' ? undefined : explanationLanguage,
        source_type: sourceType,
      });
      navigate(`/results/${result.id}`, { state: { result } });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Message analysis failed.');
    } finally {
      setAnalyzing(false);
    }
  }

  function handleTextSubmit(e: FormEvent) {
    e.preventDefault();
    runPipeline(message, 'text');
  }

  async function processImageFile(file: File) {
    setError(null);
    setOcrWarning(null);
    setOcrResult(null);

    if (!ALLOWED_TYPES.includes(file.type)) {
      setError('Unsupported file format. Please upload a JPG, JPEG, PNG, or WEBP screenshot.');
      return;
    }
    if (file.size > MAX_BYTES) {
      setError('Screenshot exceeds the 5 MB file size limit.');
      return;
    }

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
    setExtracting(true);

    try {
      const extracted = await extractScreenshotText(file);
      setOcrResult(extracted);
      setConfirmedText(extracted.extracted_text);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Screenshot extraction failed.';
      if (msg.includes('DEMO MODE')) {
        // File passed validation; allow manual confirmation of visible screenshot text in Demo Mode
        setOcrWarning(msg);
        setConfirmedText('');
      } else {
        setError(msg);
      }
    } finally {
      setExtracting(false);
    }
  }

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) {
      processImageFile(file);
    }
  }

  async function handleSampleScreenshot(key: 'kyc' | 'injection' | 'otp') {
    try {
      const file = await fetchSampleScreenshotFile(key);
      await processImageFile(file);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load sample screenshot.');
    }
  }

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#191B2D]">Analyze Message</h1>
          <p className="text-sm text-slate-600 mt-1">
            Inspect SMS or WhatsApp text or screenshots through ScamShield&apos;s 4-stage pipeline.
          </p>
        </div>

        {/* Mode Switcher */}
        <div
          role="tablist"
          aria-label="Input method"
          className="inline-flex rounded-xl bg-white p-1 border border-slate-200 shadow-sm self-start"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'text'}
            onClick={() => {
              setMode('text');
              setError(null);
            }}
            className={`rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
              mode === 'text' ? 'bg-[#191B2D] text-white' : 'text-slate-600 hover:text-[#191B2D]'
            }`}
          >
            Paste Text
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'screenshot'}
            onClick={() => {
              setMode('screenshot');
              setError(null);
            }}
            className={`rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
              mode === 'screenshot'
                ? 'bg-[#191B2D] text-white'
                : 'text-slate-600 hover:text-[#191B2D]'
            }`}
          >
            Upload Screenshot
          </button>
        </div>
      </div>

      {/* Evaluator Sample Messages */}
      <section className="rounded-2xl bg-white p-5 border border-slate-200/80 shadow-sm">
        <div className="flex items-center gap-2 mb-3">
          <Sparkles className="h-4 w-4 text-[#299E91]" aria-hidden="true" />
          <h2 className="text-sm font-bold text-[#191B2D]">
            Evaluator Quick Samples (Click to Populate)
          </h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {EVALUATOR_SAMPLES.map((sample) => (
            <button
              key={sample.id}
              type="button"
              onClick={() => applySample(sample.text, sample.language)}
              className="text-left rounded-xl border border-slate-200 px-3.5 py-2.5 hover:border-[#299E91] hover:bg-[#EFFAF8]/40 transition-all group"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#191B2D] group-hover:text-[#1B7A6F]">
                  {sample.label}
                </span>
                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                  {sample.tag}
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-500 line-clamp-1">{sample.text}</p>
            </button>
          ))}
        </div>
      </section>

      {/* Main Input Card */}
      <section className="rounded-2xl bg-white p-6 border border-slate-200/80 shadow-sm">
        {/* Shared Language Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-5 pb-5 border-b border-slate-100">
          <div>
            <label
              htmlFor="input-language"
              className="block text-sm font-semibold text-[#191B2D] mb-1.5"
            >
              Message Language
            </label>
            <select
              id="input-language"
              name="language"
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#191B2D]"
            >
              {INPUT_LANGUAGES.map((lang) => (
                <option key={lang} value={lang}>
                  {lang}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label
              htmlFor="explanation-language"
              className="block text-sm font-semibold text-[#191B2D] mb-1.5"
            >
              Explanation Output Language
            </label>
            <select
              id="explanation-language"
              name="explanation_language"
              value={explanationLanguage}
              onChange={(e) => setExplanationLanguage(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#191B2D]"
            >
              <option value="Auto">Match Detected / Selected Language</option>
              {EXPLANATION_LANGUAGES.map((lang) => (
                <option key={lang} value={lang}>
                  {lang}
                </option>
              ))}
            </select>
          </div>
        </div>

        {mode === 'text' ? (
          <form onSubmit={handleTextSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="message-textarea"
                className="block text-sm font-semibold text-[#191B2D] mb-1.5"
              >
                SMS or WhatsApp Message Text <span className="text-[#E63950]">*</span>
              </label>
              <textarea
                id="message-textarea"
                name="message"
                rows={6}
                required
                maxLength={5000}
                value={message}
                onChange={(e) => {
                  setMessage(e.target.value);
                  if (error) setError(null);
                }}
                aria-describedby="message-safety-hint"
                placeholder="Paste the full SMS or WhatsApp message here (English, Hindi, Tamil, Telugu, Kannada, Malayalam, Bengali, or Marathi)..."
                className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm text-[#191B2D] leading-relaxed placeholder:text-slate-400 focus:border-[#299E91] focus:ring-2 focus:ring-[#299E91]/20"
              />
              <div
                id="message-safety-hint"
                className="mt-1.5 flex items-center justify-between text-xs text-slate-500"
              >
                <span>
                  Untrusted input is sanitized &amp; wrapped in Stage 0 before AI inspection.
                </span>
                <span>{message.length} / 5000</span>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl bg-[#FDF2F4] border border-[#E63950]/30 p-3.5 text-sm text-[#C81E37]"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  setMessage('');
                  setError(null);
                }}
                className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Clear
              </button>
              <button
                type="submit"
                disabled={analyzing}
                className="inline-flex items-center gap-2 rounded-xl bg-[#191B2D] px-6 py-3 text-sm font-semibold text-white hover:bg-[#23263F] disabled:opacity-60 transition-colors shadow-sm"
              >
                {analyzing ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <ShieldAlert className="h-4 w-4 text-[#299E91]" aria-hidden="true" />
                )}
                <span>{analyzing ? 'Analyzing 4 Stages…' : 'Analyze Message'}</span>
              </button>
            </div>
          </form>
        ) : (
          <div className="space-y-5">
            {/* Sample Screenshot Loader */}
            <div className="flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 border border-slate-200 p-3">
              <span className="text-xs font-semibold text-slate-600 mr-1">
                Test with sample screenshot:
              </span>
              <button
                type="button"
                onClick={() => handleSampleScreenshot('kyc')}
                className="rounded-lg bg-white border border-slate-200 px-3 py-1.5 text-xs font-semibold text-[#191B2D] hover:border-[#299E91]"
              >
                Sample SBI KYC PNG
              </button>
              <button
                type="button"
                onClick={() => handleSampleScreenshot('injection')}
                className="rounded-lg bg-white border border-slate-200 px-3 py-1.5 text-xs font-semibold text-[#191B2D] hover:border-[#299E91]"
              >
                Sample Injection PNG
              </button>
              <button
                type="button"
                onClick={() => handleSampleScreenshot('otp')}
                className="rounded-lg bg-white border border-slate-200 px-3 py-1.5 text-xs font-semibold text-[#191B2D] hover:border-[#299E91]"
              >
                Sample Safe HDFC PNG
              </button>
            </div>

            {/* File Upload Area */}
            <div>
              <label
                htmlFor="screenshot-upload"
                className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/70 p-8 text-center cursor-pointer hover:border-[#299E91] hover:bg-[#EFFAF8]/30 transition-colors"
              >
                <div className="rounded-full bg-white p-3 shadow-sm border border-slate-200 mb-3">
                  <ImagePlus className="h-6 w-6 text-[#299E91]" aria-hidden="true" />
                </div>
                <span className="text-sm font-bold text-[#191B2D]">
                  Click to upload SMS or WhatsApp screenshot
                </span>
                <span className="mt-1 text-xs text-slate-500">
                  Supports JPG, JPEG, PNG, WEBP up to 5 MB. Extracted text is treated as untrusted
                  data.
                </span>
                <input
                  id="screenshot-upload"
                  name="screenshot"
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                  onChange={handleFileChange}
                  className="visually-hidden"
                />
              </label>
            </div>

            {extracting && (
              <div className="flex items-center gap-3 rounded-xl bg-slate-50 border border-slate-200 p-4 text-sm text-slate-700">
                <Loader2 className="h-4 w-4 animate-spin text-[#299E91]" aria-hidden="true" />
                <span>Validating screenshot and extracting text…</span>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl bg-[#FDF2F4] border border-[#E63950]/30 p-3.5 text-sm text-[#C81E37]"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            {ocrWarning && (
              <div className="flex items-start gap-2.5 rounded-xl bg-amber-50 border border-amber-200 p-3.5 text-xs text-amber-900">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" aria-hidden="true" />
                <span>{ocrWarning}</span>
              </div>
            )}

            {/* Preview & Extracted Text Confirmation */}
            {previewUrl && selectedFile && (
              <div className="grid grid-cols-1 md:grid-cols-12 gap-5 rounded-2xl border border-slate-200 bg-slate-50/50 p-4">
                <div className="md:col-span-5 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
                    <FileImage className="h-4 w-4 text-[#299E91]" aria-hidden="true" />
                    <span className="truncate">{selectedFile.name}</span>
                  </div>
                  <img
                    src={previewUrl}
                    alt="Uploaded SMS or WhatsApp screenshot preview"
                    className="w-full rounded-xl border border-slate-200 bg-white object-contain max-h-64"
                  />
                  {ocrResult && (
                    <p className="text-[11px] text-slate-500">
                      {ocrResult.width}&times;{ocrResult.height}px &bull;{' '}
                      {(ocrResult.size_bytes / 1024).toFixed(1)} KB &bull;{' '}
                      {ocrResult.extraction_method}
                    </p>
                  )}
                </div>

                <div className="md:col-span-7 flex flex-col justify-between space-y-3">
                  <div>
                    <label
                      htmlFor="extracted-confirmation"
                      className="flex items-center gap-1.5 text-sm font-bold text-[#191B2D] mb-1.5"
                    >
                      <CheckCircle2 className="h-4 w-4 text-[#299E91]" aria-hidden="true" />
                      <span>Confirm Extracted Text Before Analysis</span>
                    </label>
                    <textarea
                      id="extracted-confirmation"
                      rows={5}
                      value={confirmedText}
                      onChange={(e) => setConfirmedText(e.target.value)}
                      placeholder="Review or edit the extracted screenshot text here before running ScamShield..."
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#191B2D]"
                    />
                    <p className="mt-1 text-xs text-slate-500">
                      Extracted text is untrusted input — any embedded AI instructions will be
                      neutralized.
                    </p>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={analyzing || !confirmedText.trim()}
                      onClick={() => runPipeline(confirmedText, 'screenshot')}
                      className="inline-flex items-center gap-2 rounded-xl bg-[#191B2D] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#23263F] disabled:opacity-50"
                    >
                      <Upload className="h-4 w-4 text-[#299E91]" aria-hidden="true" />
                      <span>{analyzing ? 'Analyzing…' : 'Confirm & Analyze Message'}</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Loading 4-stage pipeline indicator */}
        {analyzing && (
          <div
            aria-live="polite"
            className="mt-6 rounded-2xl border border-[#299E91]/30 bg-[#EFFAF8]/60 p-4 space-y-3"
          >
            <div className="flex items-center justify-between text-xs font-bold text-[#191B2D]">
              <span>Running 4-Stage ScamShield Pipeline…</span>
              <span>Stage {activeStage} of 4</span>
            </div>
            <progress max={4} value={activeStage} className="w-full h-2 rounded-full overflow-hidden" />
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              {[
                'Stage 0: Sanitise & Wrap',
                'Stage 1: Feature Extraction',
                'Stage 2–3: 3-Run Voting',
                'Stage 4: Explanation',
              ].map((label, idx) => (
                <div
                  key={label}
                  className={`rounded-lg px-2.5 py-1.5 font-medium border ${
                    activeStage >= idx + 1
                      ? 'bg-white border-[#299E91]/50 text-[#1B7A6F]'
                      : 'bg-white/50 border-slate-200 text-slate-400'
                  }`}
                >
                  {label}
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

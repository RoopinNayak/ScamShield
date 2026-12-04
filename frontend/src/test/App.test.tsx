import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { VerdictBadge } from '../components/VerdictBadge';
import { RiskGauge } from '../components/RiskGauge';
import { AnalyzePage } from '../pages/AnalyzePage';
import { AboutPage } from '../pages/AboutPage';

vi.mock('../services/api', () => ({
  fetchHealth: vi.fn().mockResolvedValue({
    status: 'ok',
    app_name: 'ScamShield API',
    version: '1.0.0',
    llm_provider: 'gemini',
    model_name: 'gemini-3.5-flash-lite',
    is_demo_mode: true,
    has_api_key: false,
    database_status: 'healthy',
    supported_languages: ['English', 'Hindi'],
    categories: ['Genuine / Legitimate Message'],
  }),
  analyzeMessage: vi.fn(),
  extractScreenshotText: vi.fn(),
  fetchSampleScreenshotFile: vi.fn(),
}));

describe('ScamShield Frontend Components & Pages', () => {
  it('renders all four verdict badges clearly', () => {
    render(
      <div>
        <VerdictBadge verdict="SAFE" />
        <VerdictBadge verdict="SUSPICIOUS" />
        <VerdictBadge verdict="LIKELY SCAM" />
        <VerdictBadge verdict="SCAM" />
      </div>
    );
    expect(screen.getByText('SAFE')).toBeInTheDocument();
    expect(screen.getByText('SUSPICIOUS')).toBeInTheDocument();
    expect(screen.getByText('LIKELY SCAM')).toBeInTheDocument();
    expect(screen.getByText('SCAM')).toBeInTheDocument();
  });

  it('renders RiskGauge with accessible label and numerical score', () => {
    render(<RiskGauge score={92} verdict="SCAM" />);
    expect(screen.getByText('92')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /risk score 92 out of 100, verdict SCAM/i })).toBeInTheDocument();
  });

  it('renders AnalyzePage with 6 evaluator sample buttons and language options', () => {
    render(
      <MemoryRouter>
        <AnalyzePage />
      </MemoryRouter>
    );
    expect(screen.getByRole('heading', { name: /Analyze Message/i })).toBeInTheDocument();
    expect(screen.getByText('Fake KYC Scam')).toBeInTheDocument();
    expect(screen.getByText('UPI Collect Scam')).toBeInTheDocument();
    expect(screen.getByText('Digital Arrest Threat')).toBeInTheDocument();
    expect(screen.getByText('Fake Job Offer')).toBeInTheDocument();
    expect(screen.getByText('Genuine Bank OTP')).toBeInTheDocument();
    expect(screen.getByText('Prompt Injection Attack')).toBeInTheDocument();
  });

  it('renders AboutPage documenting 4-stage methodology and 5-layer defense', () => {
    render(<AboutPage />);
    expect(screen.getByText(/Four-Stage Research Methodology/i)).toBeInTheDocument();
    expect(screen.getByText(/Five-Layer Prompt Injection Defense/i)).toBeInTheDocument();
  });
});

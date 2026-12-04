import { useState, type ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import {
  BookOpen,
  FlaskConical,
  History,
  Info,
  LayoutDashboard,
  Menu,
  MessageSquareWarning,
  Shield,
  Sparkles,
  X,
} from 'lucide-react';
import type { HealthResponse } from '../types/scamshield';

interface SidebarLayoutProps {
  health: HealthResponse | null;
  children: ReactNode;
}

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/analyze', label: 'Analyze Message', icon: MessageSquareWarning },
  { to: '/history', label: 'Analysis History', icon: History },
  { to: '/evaluation', label: 'Evaluation Lab', icon: FlaskConical },
  { to: '/awareness', label: 'Scam Awareness', icon: BookOpen },
  { to: '/about', label: 'About Project', icon: Info },
];

export function SidebarLayout({ health, children }: SidebarLayoutProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const renderNavLinks = (onNavigate?: () => void) => (
    <ul className="space-y-1.5" role="list">
      {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
        <li key={to}>
          <NavLink
            to={to}
            end={to === '/'}
            onClick={onNavigate}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all ${
                isActive
                  ? 'bg-[#299E91] text-white shadow-sm'
                  : 'text-slate-300 hover:bg-white/10 hover:text-white'
              }`
            }
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{label}</span>
          </NavLink>
        </li>
      ))}
    </ul>
  );

  return (
    <div className="min-h-screen flex bg-[#F5F7FA]">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-[#191B2D] text-white border-r border-white/10">
        <div className="flex items-center gap-3 px-6 py-5 border-b border-white/10">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#299E91]/20 border border-[#299E91]/40">
            <Shield className="h-5 w-5 text-[#299E91]" aria-hidden="true" />
          </div>
          <div>
            <span className="text-lg font-bold tracking-tight text-white block leading-none">
              ScamShield
            </span>
            <span className="text-[11px] text-slate-400 mt-1 block">
              Multilingual AI Guard
            </span>
          </div>
        </div>

        <nav aria-label="Primary" className="flex-1 px-4 py-5 overflow-y-auto">
          {renderNavLinks()}
        </nav>

        <div className="p-4 m-4 rounded-xl bg-white/5 border border-white/10 text-xs">
          <div className="flex items-center gap-2 font-semibold text-slate-200">
            <Sparkles className="h-3.5 w-3.5 text-[#299E91]" aria-hidden="true" />
            <span>4-Stage Prompt Pipeline</span>
          </div>
          <p className="mt-1.5 text-slate-400 leading-relaxed">
            5-layer prompt injection defense &bull; 3-run self-consistency voting &bull; 8 Indian
            languages.
          </p>
        </div>
      </aside>

      {/* Mobile Header + Drawer */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200 px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              aria-expanded={mobileOpen}
              className="lg:hidden inline-flex items-center justify-center rounded-lg p-2 text-slate-700 hover:bg-slate-100"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
            <div className="flex items-center gap-2 lg:hidden">
              <Shield className="h-5 w-5 text-[#299E91]" aria-hidden="true" />
              <span className="font-bold text-[#191B2D]">ScamShield</span>
            </div>
            <p className="hidden sm:block text-xs font-medium text-slate-500">
              Explainable Multilingual Scam Detection Using Prompt Engineering
            </p>
          </div>

          <div className="flex items-center gap-3">
            {health ? (
              <div
                className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold border ${
                  health.is_demo_mode
                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                    : 'bg-[#EFFAF8] text-[#1B7A6F] border-[#299E91]/30'
                }`}
                title={
                  health.is_demo_mode
                    ? 'Demo Mode active (deterministic simulation, no API key configured)'
                    : `Connected to ${health.llm_provider} (${health.model_name})`
                }
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    health.is_demo_mode ? 'bg-amber-500' : 'bg-[#299E91]'
                  }`}
                />
                <span>
                  {health.is_demo_mode
                    ? 'DEMO MODE (No API Key)'
                    : `LIVE: ${health.model_name}`}
                </span>
              </div>
            ) : (
              <span className="inline-flex items-center rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-500">
                Connecting to API…
              </span>
            )}
          </div>
        </header>

        {/* Mobile Drawer Overlay */}
        {mobileOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div
              className="fixed inset-0 bg-[#191B2D]/60 backdrop-blur-sm"
              onClick={() => setMobileOpen(false)}
              aria-hidden="true"
            />
            <div className="relative w-72 max-w-[85vw] bg-[#191B2D] text-white flex flex-col h-full shadow-2xl">
              <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
                <div className="flex items-center gap-2.5">
                  <Shield className="h-5 w-5 text-[#299E91]" aria-hidden="true" />
                  <span className="font-bold text-lg">ScamShield</span>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  aria-label="Close navigation menu"
                  className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
              <nav aria-label="Mobile" className="flex-1 p-4 overflow-y-auto">
                {renderNavLinks(() => setMobileOpen(false))}
              </nav>
            </div>
          </div>
        )}

        <main id="main-content" tabIndex={-1} className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}

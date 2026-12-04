import { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { fetchHealth } from './services/api';
import type { HealthResponse } from './types/scamshield';
import { SidebarLayout } from './components/SidebarLayout';
import { DashboardPage } from './pages/DashboardPage';
import { AnalyzePage } from './pages/AnalyzePage';
import { ResultsPage } from './pages/ResultsPage';
import { HistoryPage } from './pages/HistoryPage';
import { EvaluationPage } from './pages/EvaluationPage';
import { AwarenessPage } from './pages/AwarenessPage';
import { AboutPage } from './pages/AboutPage';

export function AppRoutes({ health }: { health: HealthResponse | null }) {
  return (
    <SidebarLayout health={health}>
      <Routes>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/analyze" element={<AnalyzePage />} />
        <Route path="/results" element={<ResultsPage />} />
        <Route path="/results/:id" element={<ResultsPage />} />
        <Route path="/history" element={<HistoryPage />} />
        <Route path="/evaluation" element={<EvaluationPage />} />
        <Route path="/awareness" element={<AwarenessPage />} />
        <Route path="/about" element={<AboutPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </SidebarLayout>
  );
}

export default function App() {
  const [health, setHealth] = useState<HealthResponse | null>(null);

  useEffect(() => {
    let active = true;
    fetchHealth()
      .then((data) => {
        if (active) setHealth(data);
      })
      .catch(() => {
        // API may still be starting up
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <BrowserRouter>
      <AppRoutes health={health} />
    </BrowserRouter>
  );
}

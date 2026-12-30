import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import AdminDashboard from './admin/AdminDashboard.tsx';

const panelPath = 'admin';

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path={`/${panelPath}/*`} element={<AdminDashboard panelPath={panelPath} />} />
        <Route path="/" element={
          <div style={{ fontFamily: 'system-ui', padding: '2rem', background: '#0f172a', color: '#e2e8f0', minHeight: '100vh' }}>
            <h1>Frames server is running</h1>
            <p>Status: OK</p>
            <p>API health: <a href="/api/health" style={{ color: '#93c5fd' }}>/api/health</a></p>
          </div>
        } />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
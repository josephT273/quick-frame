import React from 'react';
import AdminDashboard from './admin/AdminDashboard.tsx';

const panelPath = import.meta.env.VITE_ADMIN_PANEL_PATH || 'frames-console-x7q9m2';

export default function App() {
  const path = window.location.pathname.replace(/^\/+|\/+$/g, '');
  const isAdmin = path === panelPath || path.startsWith(panelPath + '/');
  if (!isAdmin) {
    return (
      <div style={{ fontFamily: 'system-ui', padding: '2rem', background: '#0f172a', color: '#e2e8f0', minHeight: '100vh' }}>
        <h1>Frames server is running</h1>
        <p>Status: OK</p>
        <p>API health: <a href="/api/health" style={{ color: '#93c5fd' }}>/api/health</a></p>
      </div>
    );
  }
  return <AdminDashboard panelPath={panelPath} />;
}
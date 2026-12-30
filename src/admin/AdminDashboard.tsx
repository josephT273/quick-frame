import React, { useEffect, useState } from 'react';

interface Props {
  panelPath: string;
}

export default function AdminDashboard({ panelPath }: Props) {
  const apiBase = `/${panelPath}/api`;
  const [authed, setAuthed] = useState(false);
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [data, setData] = useState<any>(null);
  const [templates, setTemplates] = useState<any[]>([]);
  const [settings, setSettings] = useState<any>(null);
  const [webhook, setWebhook] = useState<any>(null);

  async function login(e: React.FormEvent) {
    e.preventDefault();
    const r = await fetch(`/${panelPath}/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ password }),
    });
    if (r.ok) {
      setAuthed(true);
      load();
    } else {
      setError('Invalid password');
    }
  }

  async function load() {
    try {
      const [s, t, w] = await Promise.all([
        fetch(`${apiBase}/status`, { credentials: 'include' }).then((r) => r.json()),
        fetch(`${apiBase}/templates`, { credentials: 'include' }).then((r) => r.json()),
        fetch(`${apiBase}/telegram/webhook`, { credentials: 'include' }).then((r) => r.json()),
      ]);
      setData(s);
      setTemplates(t.templates || []);
      setWebhook(w);
      const st = await fetch(`${apiBase}/settings`, { credentials: 'include' }).then((r) => r.json());
      setSettings(st);
    } catch {
      setAuthed(false);
    }
  }

  useEffect(() => {
    fetch(`${apiBase}/status`, { credentials: 'include' })
      .then((r) => {
        if (r.ok) {
          setAuthed(true);
          load();
        }
      })
      .catch(() => {});
  }, []);

  if (!authed) {
    return (
      <div style={{ fontFamily: 'system-ui', background: '#0f172a', color: '#e2e8f0', minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <form onSubmit={login} style={{ background: '#1e293b', padding: '2rem', borderRadius: '.75rem', width: 320 }}>
          <h1 style={{ margin: '0 0 1rem', fontSize: '1.25rem' }}>Frames Admin</h1>
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Admin password" required style={{ width: '100%', padding: '.6rem', margin: '.5rem 0 1rem', border: '1px solid #334155', borderRadius: '.5rem', background: '#0f172a', color: '#e2e8f0' }} />
          <button type="submit" style={{ width: '100%', padding: '.6rem', border: 'none', borderRadius: '.5rem', background: '#2563eb', color: '#fff', cursor: 'pointer' }}>Sign in</button>
          {error && <div style={{ color: '#f87171', fontSize: '.875rem', marginTop: '.5rem' }}>{error}</div>}
        </form>
      </div>
    );
  }

  async function uploadTemplate(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    const r = await fetch(`${apiBase}/templates/upload`, { method: 'POST', credentials: 'include', body: fd });
    const d = await r.json();
    if (!r.ok) {
      alert(d.error || 'Failed');
      return;
    }
    alert('Template uploaded and set active (id ' + d.template.id + ').');
    form.reset();
    load();
  }

  async function activate(id: number) {
    const r = await fetch(`${apiBase}/templates/${id}/activate`, { method: 'POST', credentials: 'include' });
    const d = await r.json();
    if (!r.ok) {
      alert(d.error || 'Failed');
      return;
    }
    alert('Template set as active.');
    load();
  }

  async function removeTemplate(id: number) {
    if (!confirm('Delete template?')) return;
    await fetch(`${apiBase}/templates/${id}`, { method: 'DELETE', credentials: 'include' });
    load();
  }

  async function handleSetWebhook() {
    const base = prompt('Base HTTPS URL (leave empty to use current host / APP_URL):', '');
    if (base === null) return;
    const r = await fetch(`${apiBase}/telegram/webhook`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ baseUrl: base.trim() }),
    });
    const d = await r.json();
    if (!r.ok) {
      alert(d.error || 'Failed');
      return;
    }
    alert('Webhook set: ' + d.webhookUrl);
    load();
  }

  async function deleteWebhook() {
    if (!confirm('Delete webhook?')) return;
    await fetch(`${apiBase}/telegram/webhook`, { method: 'DELETE', credentials: 'include' });
    load();
  }

  return (
    <div style={{ fontFamily: 'system-ui', background: '#0f172a', color: '#e2e8f0', minHeight: '100vh', margin: 0, padding: '1rem' }}>
      <h1>Frames Admin Dashboard</h1>
      <p><a href={`/${panelPath}/logout`} style={{ color: '#93c5fd' }} onClick={async (e) => { e.preventDefault(); await fetch(`/${panelPath}/logout`, { method: 'POST', credentials: 'include' }); setAuthed(false); }}>Sign out</a></p>

      <section style={{ background: '#1e293b', padding: '1rem', borderRadius: '.75rem', marginBottom: '1rem' }}>
        <h2>Status</h2>
        {data && <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
          <div style={{ background: '#0f172a', padding: '.75rem', borderRadius: '.5rem' }}>Users: {data.users}</div>
          <div style={{ background: '#0f172a', padding: '.75rem', borderRadius: '.5rem' }}>Templates: {data.templates}</div>
          <div style={{ background: '#0f172a', padding: '.75rem', borderRadius: '.5rem' }}>Destinations: {data.destinations}</div>
          <div style={{ background: '#0f172a', padding: '.75rem', borderRadius: '.5rem' }}>Sessions: {data.sessions}</div>
        </div>}
      </section>

      <section style={{ background: '#1e293b', padding: '1rem', borderRadius: '.75rem', marginBottom: '1rem' }}>
        <h2>Templates</h2>
        <p>Active publishing template ID: {settings?.activePublishingTemplateId || 'none'}</p>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '.875rem' }}>
          <thead><tr><th style={{ padding: '.5rem', borderBottom: '1px solid #334155', textAlign: 'left' }}>ID</th><th style={{ padding: '.5rem', borderBottom: '1px solid #334155', textAlign: 'left' }}>Name</th><th style={{ padding: '.5rem', borderBottom: '1px solid #334155', textAlign: 'left' }}>Category</th><th style={{ padding: '.5rem', borderBottom: '1px solid #334155', textAlign: 'left' }}>Active</th><th style={{ padding: '.5rem', borderBottom: '1px solid #334155', textAlign: 'left' }}>Default</th><th style={{ padding: '.5rem', borderBottom: '1px solid #334155', textAlign: 'left' }}>Actions</th></tr></thead>
          <tbody>
            {templates.map((t) => (
              <tr key={t.id}>
                <td style={{ padding: '.5rem', borderBottom: '1px solid #334155' }}>{t.id}</td>
                <td style={{ padding: '.5rem', borderBottom: '1px solid #334155' }}>{t.name}</td>
                <td style={{ padding: '.5rem', borderBottom: '1px solid #334155' }}>{t.category}</td>
                <td style={{ padding: '.5rem', borderBottom: '1px solid #334155' }}>{t.isActive ? 'yes' : 'no'}</td>
                <td style={{ padding: '.5rem', borderBottom: '1px solid #334155' }}>{t.isDefault ? 'yes' : 'no'}</td>
                <td style={{ padding: '.5rem', borderBottom: '1px solid #334155' }}>
                  <button onClick={() => activate(t.id)} style={{ padding: '.3rem .6rem', border: 'none', borderRadius: '.4rem', background: '#2563eb', color: '#fff', cursor: 'pointer', marginRight: '.3rem' }}>Set active</button>
                  <button onClick={() => removeTemplate(t.id)} style={{ padding: '.3rem .6rem', border: 'none', borderRadius: '.4rem', background: '#dc2626', color: '#fff', cursor: 'pointer' }}>Delete</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <form onSubmit={uploadTemplate} style={{ marginTop: '1rem' }}>
          <input type="file" name="template" accept="image/png" required />
          <input type="text" name="name" placeholder="Template name (optional)" style={{ marginLeft: '.5rem' }} />
          <select name="category" style={{ marginLeft: '.5rem' }}><option value="GROUP">Group</option><option value="SINGLE">Single</option></select>
          <button type="submit" style={{ marginLeft: '.5rem', padding: '.3rem .6rem', border: 'none', borderRadius: '.4rem', background: '#2563eb', color: '#fff', cursor: 'pointer' }}>Upload PNG template</button>
        </form>
      </section>

      <section style={{ background: '#1e293b', padding: '1rem', borderRadius: '.75rem', marginBottom: '1rem' }}>
        <h2>Telegram Webhook</h2>
        {webhook && (
          <div>
            Bot configured: {webhook.botConfigured ? 'yes' : 'no'}<br />
            {webhook.botConfigured && (
              <>
                Username: {webhook.botUsername || 'n/a'}<br />
                URL: {webhook.url || 'none'}<br />
                Pending: {webhook.pendingUpdateCount}<br />
                Last error: {webhook.lastErrorMessage || 'none'}
              </>
            )}
          </div>
        )}
        <p>
          <button onClick={handleSetWebhook} style={{ padding: '.3rem .6rem', border: 'none', borderRadius: '.4rem', background: '#2563eb', color: '#fff', cursor: 'pointer', marginRight: '.3rem' }}>Set webhook</button>
          <button onClick={deleteWebhook} style={{ padding: '.3rem .6rem', border: 'none', borderRadius: '.4rem', background: '#dc2626', color: '#fff', cursor: 'pointer' }}>Delete webhook</button>
        </p>
      </section>
    </div>
  );
}
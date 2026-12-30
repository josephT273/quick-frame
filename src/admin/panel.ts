import crypto from 'node:crypto';
import path from 'node:path';
import type { Express, Request, Response } from 'express';
import multer from 'multer';
import {
  createTemplate,
  deleteTemplate,
  getAppSettings,
  getAdminStats,
  getTemplateById,
  listAllUsers,
  listTemplates,
  updateAppSettings,
  updateTemplate,
} from '../db/repository.js';
import { generateStorageKey, saveObject } from '../lib/storage/local-storage.js';
import { detectImageMimeFromBytes } from '../lib/security/svg-sanitizer.js';
import {
  deletePublishingDestination,
  listPublishingDestinations,
  listRecentPublishingSessions,
} from '../db/publishing.js';
import { getTelegramBot } from '../lib/telegram/bot.js';

const panelUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024, files: 1 },
});

const panelPathRaw = process.env.ADMIN_PANEL_PATH || 'console';
const panelPath = panelPathRaw.replace(/^\/+|\/+$/g, '');
const panelPassword = process.env.ADMIN_PANEL_PASSWORD || '';

function cookieValue(): string {
  return crypto.createHmac('sha256', 'frames-admin-panel').update(panelPassword).digest('hex');
}

function readCookie(req: Request, name: string): string | null {
  const header = req.headers.cookie;
  if (!header) return null;
  for (const part of header.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return null;
}

function isAuthed(req: Request): boolean {
  if (!panelPassword) return false;
  return readCookie(req, 'frames_panel') === cookieValue();
}

function requirePanelAuth(req: Request, res: Response, next: () => void): void {
  if (!isAuthed(req)) {
    res.status(401).json({ error: 'Admin panel login required.' });
    return;
  }
  next();
}

function setPanelCookie(res: Response): void {
  res.setHeader(
    'Set-Cookie',
    `frames_panel=${cookieValue()}; HttpOnly; Path=/${panelPath}; SameSite=Lax`,
  );
}

function clearPanelCookie(res: Response): void {
  res.setHeader(
    'Set-Cookie',
    `frames_panel=; HttpOnly; Path=/${panelPath}; Max-Age=0; SameSite=Lax`,
  );
}

const loginHtml = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Frames Admin Login</title>
<style>
body{font-family:system-ui,sans-serif;background:#0f172a;color:#e2e8f0;display:flex;align-items:center;justify-content:center;height:100vh;margin:0}
.card{background:#1e293b;padding:2rem;border-radius:.75rem;width:320px;box-shadow:0 10px 30px rgba(0,0,0,.4)}
h1{margin:0 0 1rem;font-size:1.25rem}
input{width:100%;padding:.6rem;margin:.5rem 0 1rem;border:1px solid #334155;border-radius:.5rem;background:#0f172a;color:#e2e8f0}
button{width:100%;padding:.6rem;border:none;border-radius:.5rem;background:#2563eb;color:#fff;cursor:pointer}
.err{color:#f87171;font-size:.875rem;margin-top:.5rem;display:none}
</style>
</head>
<body>
<div class="card">
<h1>Frames Admin</h1>
<form id="f">
<input type="password" id="pw" placeholder="Admin password" required>
<button type="submit">Sign in</button>
<div class="err" id="err">Invalid password</div>
</form>
</div>
<script>
document.getElementById('f').addEventListener('submit',async e=>{
 e.preventDefault();
 const r=await fetch('/${panelPath}/login',{method:'POST',headers:{'Content-Type':'application/json'},credentials:'include',body:JSON.stringify({password:document.getElementById('pw').value})});
 if(r.ok){location.href='/${panelPath}/dashboard'}else{document.getElementById('err').style.display='block'}
});
</script>
</body></html>`;

const dashboardHtml = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Frames Admin Dashboard</title>
<style>
body{font-family:system-ui,sans-serif;background:#0f172a;color:#e2e8f0;margin:0;padding:1rem}
h1{margin:0 0 1rem}
section{background:#1e293b;padding:1rem;border-radius:.75rem;margin-bottom:1rem}
table{width:100%;border-collapse:collapse;font-size:.875rem}
th,td{padding:.5rem;border-bottom:1px solid #334155;text-align:left}
button{padding:.3rem .6rem;border:none;border-radius:.4rem;background:#dc2626;color:#fff;cursor:pointer}
button.secondary{background:#2563eb}
.kv{display:flex;gap:1rem;flex-wrap:wrap}
.card{background:#0f172a;padding:.75rem;border-radius:.5rem}
</style>
</head>
<body>
<h1>Frames Admin Dashboard</h1>
<p><a href="/${panelPath}/logout" style="color:#93c5fd">Sign out</a></p>
<section id="status"><h2>Status</h2><div id="statusBody">Loading...</div></section>
<section><h2>Users</h2><div id="usersBody">Loading...</div></section>
<section><h2>Templates</h2><div id="templatesBody">Loading...</div>
<p id="activeTpl">Active publishing template: loading...</p>
<p><input type="file" id="tplFile" accept="image/png"> <input type="text" id="tplName" placeholder="Template name (optional)"> <select id="tplCategory"><option value="GROUP">Group</option><option value="SINGLE">Single</option></select> <button id="uploadTplBtn" class="secondary">Upload PNG template</button></p></section>
<section><h2>Destinations</h2><div id="destinationsBody">Loading...</div></section>
<section><h2>Telegram Webhook</h2><div id="webhookBody">Loading...</div>
<p><button id="setWebhookBtn" class="secondary">Set webhook</button> <button id="deleteWebhookBtn">Delete webhook</button></p></section>
<section><h2>Recent Sessions</h2><div id="sessionsBody">Loading...</div></section>
<script>
async function j(path){const r=await fetch('/${panelPath}/api/'+path,{credentials:'include'});if(!r.ok){throw new Error(r.status)};return r.json()}
function table(headers,rows){if(!rows.length)return '<p>None</p>';let h='<table><tr>'+headers.map(x=>'<th>'+x+'</th>').join('')+'</tr>';for(const r of rows){h+='<tr>'+r.map(c=>'<td>'+c+'</td>').join('')+'</tr>'}return h+'</table>'}
async function load(){
 try{
  const s=await j('status'); document.getElementById('statusBody').innerHTML='<div class="kv"><div class="card">Users: '+s.users+'</div><div class="card">Templates: '+s.templates+'</div><div class="card">Destinations: '+s.destinations+'</div><div class="card">Sessions: '+s.sessions+'</div></div>';
  const u=await j('users'); document.getElementById('usersBody').innerHTML=table(['ID','Name','Role','Status'],u.map(x=>[x.id,x.name||'',x.role,x.status]));
  const t=await j('templates'); document.getElementById('templatesBody').innerHTML=table(['ID','Name','Category','Active','Default','Actions'],t.map(x=>[x.id,x.name,x.category||'',x.isActive?'yes':'no',x.isDefault?'yes':'no','<button data-aid="'+x.id+'">Set active</button> <button data-tid="'+x.id+'">Delete</button>']));
  try{ const st=await j('settings'); document.getElementById('activeTpl').textContent='Active publishing template ID: '+(st.activePublishingTemplateId||'none'); }catch(e){}
  const d=await j('destinations'); document.getElementById('destinationsBody').innerHTML=table(['ID','Name','Chat ID','Active','Actions'],d.map(x=>[x.id,x.name,x.chatId,x.isActive?'yes':'no','<button data-did="'+x.id+'">Delete</button>']));
  const ss=await j('sessions'); document.getElementById('sessionsBody').innerHTML=table(['ID','Status','Template','Destination','Created'],ss.map(x=>[x.id,x.status,x.activeTemplateId||'',x.destinationId||'',x.createdAt]));
  try{
   const w=await j('telegram/webhook');
   let html='Bot configured: '+(w.botConfigured?'yes':'no')+'<br>';
   if(w.botConfigured){ html+='Username: '+(w.botUsername||'n/a')+'<br>URL: '+(w.url||'none')+'<br>Pending: '+w.pendingUpdateCount+'<br>Last error: '+(w.lastErrorMessage||'none'); }
   document.getElementById('webhookBody').innerHTML=html;
  }catch(e){ document.getElementById('webhookBody').textContent='Failed to load webhook status.'; }
  document.querySelectorAll('[data-tid]').forEach(b=>b.addEventListener('click',async()=>{if(confirm('Delete template?')){await fetch('/${panelPath}/api/templates/'+b.dataset.tid,{method:'DELETE',credentials:'include'});load()}}));
  document.querySelectorAll('[data-aid]').forEach(b=>b.addEventListener('click',async()=>{const r=await fetch('/${panelPath}/api/templates/'+b.dataset.aid+'/activate',{method:'POST',credentials:'include'});const d=await r.json();if(!r.ok){alert(d.error||'Failed');return;}alert('Template set as active.');load();}));
  const uploadBtn=document.getElementById('uploadTplBtn'); if(uploadBtn){ uploadBtn.addEventListener('click',async()=>{
   const fi=document.getElementById('tplFile'); if(!fi.files.length){alert('Choose a PNG file first.');return;}
   const fd=new FormData(); fd.append('template',fi.files[0]);
   const nm=document.getElementById('tplName').value.trim(); if(nm) fd.append('name',nm);
   fd.append('category',document.getElementById('tplCategory').value);
   const r=await fetch('/${panelPath}/api/templates/upload',{method:'POST',credentials:'include',body:fd});
   const d=await r.json(); if(!r.ok){alert(d.error||'Failed');return;}
   alert('Template uploaded and set active (id '+d.template.id+').'); load();
  }); }
  document.querySelectorAll('[data-did]').forEach(b=>b.addEventListener('click',async()=>{if(confirm('Delete destination?')){await fetch('/${panelPath}/api/destinations/'+b.dataset.did,{method:'DELETE',credentials:'include'});load()}}));
  document.getElementById('setWebhookBtn').addEventListener('click',async()=>{
   const base=prompt('Base HTTPS URL (leave empty to use current host / APP_URL):','');
   if(base===null) return;
   const r=await fetch('/${panelPath}/api/telegram/webhook',{method:'POST',credentials:'include',headers:{'Content-Type':'application/json'},body:JSON.stringify({baseUrl:base.trim()})});
   const d=await r.json();
   if(!r.ok){ alert(d.error||'Failed'); return; }
   alert('Webhook set: '+d.webhookUrl);
   load();
  });
  document.getElementById('deleteWebhookBtn').addEventListener('click',async()=>{
   if(!confirm('Delete webhook?')) return;
   const r=await fetch('/${panelPath}/api/telegram/webhook',{method:'DELETE',credentials:'include'});
   const d=await r.json();
   if(!r.ok){ alert(d.error||'Failed'); return; }
   alert('Webhook deleted.');
   load();
  });
 }catch(e){document.body.insertAdjacentHTML('afterbegin','<p style="color:#f87171">Auth failed. <a href="/${panelPath}/login" style="color:#93c5fd">Login</a></p>')}
}
load();
</script>
</body></html>`;

export function registerAdminPanel(app: Express): void {
  if (!panelPath || !panelPassword) {
    console.log('Admin panel disabled (ADMIN_PANEL_PATH or ADMIN_PANEL_PASSWORD missing).');
    return;
  }

  const servePanelHtml = (_req: Request, res: Response) => {
    res.sendFile(path.resolve(process.cwd(), 'dist', 'index.html'));
  };

  app.get(`/${panelPath}`, (req, res) => {
    if (isAuthed(req)) return res.redirect(`/${panelPath}/dashboard`);
    return res.redirect(`/${panelPath}/login`);
  });

  app.get(`/${panelPath}/login`, servePanelHtml);
  app.get(`/${panelPath}/dashboard`, (req, res) => {
    if (!isAuthed(req)) return res.redirect(`/${panelPath}/login`);
    servePanelHtml(req, res);
  });

  app.post(`/${panelPath}/login`, (req, res) => {
    const password = String(req.body?.password || '');
    if (password !== panelPassword) {
      res.status(401).json({ error: 'Invalid password.' });
      return;
    }
    setPanelCookie(res);
    res.json({ ok: true });
  });

  app.post(`/${panelPath}/logout`, (_req, res) => {
    clearPanelCookie(res);
    res.json({ ok: true });
  });



  const apiBase = `/${panelPath}/api`;
  app.get(`${apiBase}/status`, (req, res) => {
    if (!isAuthed(req)) return res.status(401).json({ error: 'login required' });
    Promise.all([
      listAllUsers(),
      listTemplates({ includeInactive: true }),
      listPublishingDestinations(true),
      listRecentPublishingSessions(null, 50),
    ])
      .then(([users, templates, destinations, sessions]) => {
        res.json({
          ok: true,
          service: 'frames',
          users: users.length,
          templates: templates.length,
          destinations: destinations.length,
          sessions: sessions.length,
        });
      })
      .catch((err) => {
        res.status(500).json({ error: String(err) });
      });
  });

  app.get(`${apiBase}/users`, (req, res) => {
    if (!isAuthed(req)) return res.status(401).json({ error: 'login required' });
    listAllUsers()
      .then((users) => res.json(users))
      .catch((err) => res.status(500).json({ error: String(err) }));
  });

  app.get(`${apiBase}/templates`, (req, res) => {
    if (!isAuthed(req)) return res.status(401).json({ error: 'login required' });
    listTemplates({ includeInactive: true })
      .then((templates) => res.json(templates))
      .catch((err) => res.status(500).json({ error: String(err) }));
  });

  app.delete(`${apiBase}/templates/:id`, (req, res) => {
    if (!isAuthed(req)) return res.status(401).json({ error: 'login required' });
    const id = Number(req.params.id);
    deleteTemplate(id)
      .then((ok) => res.json({ ok }))
      .catch((err) => res.status(500).json({ error: String(err) }));
  });

  app.post(`${apiBase}/templates/upload`, requirePanelAuth, panelUpload.single('template'), async (req, res) => {
    try {
      if (!req.file) {
        res.status(400).json({ error: 'Please choose a PNG template file.' });
        return;
      }
      const detectedMime = detectImageMimeFromBytes(req.file.buffer);
      if (detectedMime !== 'image/png') {
        res.status(415).json({ error: 'Template must be a PNG image.' });
        return;
      }
      const rawName = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
      const name = rawName.slice(0, 120) || req.file.originalname.replace(/\.[^.]+$/, '').slice(0, 80) || `Uploaded template ${Date.now()}`;
      const category = req.body?.category === 'SINGLE' ? 'SINGLE' : 'GROUP';
      const storageKey = generateStorageKey('assets', 'png');
      await saveObject(storageKey, req.file.buffer);
      const settings = await getAppSettings();
      const tpl = await createTemplate({
        name,
        slug: `uploaded-${Date.now()}`,
        description: 'Uploaded PNG template',
        category: category as 'SINGLE' | 'GROUP',
        previewImageKey: storageKey,
        configuration: {
          schemaVersion: 1,
          category: category as 'SINGLE' | 'GROUP',
          orientations: ['portrait', 'landscape', 'square'],
          palette: settings.brandColors,
          safeArea: { top: 0, right: 0, bottom: 0, left: 0 },
          showBibleVerse: false,
          defaultHeadline: '',
          layers: [],
        },
        isActive: true,
        isDefault: true,
        sortOrder: 0,
      });
      await updateAppSettings({ ...settings, activePublishingTemplateId: tpl.id });
      res.status(201).json({ template: tpl });
    } catch (err) {
      console.error('Panel template upload error:', err);
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to upload template.' });
    }
  });

  app.post(`${apiBase}/templates/:id/activate`, requirePanelAuth, async (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid template ID.' });
        return;
      }
      const tpl = await getTemplateById(id);
      if (!tpl) {
        res.status(404).json({ error: 'Template not found.' });
        return;
      }
      const updated = await updateTemplate(id, {
        name: tpl.name,
        slug: tpl.slug,
        description: tpl.description,
        category: tpl.category,
        previewImageKey: tpl.previewImageKey,
        configuration: tpl.configuration,
        isActive: true,
        isDefault: true,
        sortOrder: tpl.sortOrder,
      });
      const settings = await getAppSettings();
      await updateAppSettings({ ...settings, activePublishingTemplateId: id });
      res.json({ template: updated });
    } catch (err) {
      console.error('Panel template activate error:', err);
      res.status(500).json({ error: String(err) });
    }
  });

  app.get(`${apiBase}/destinations`, (req, res) => {
    if (!isAuthed(req)) return res.status(401).json({ error: 'login required' });
    listPublishingDestinations(true)
      .then((dests) => res.json(dests))
      .catch((err) => res.status(500).json({ error: String(err) }));
  });

  app.delete(`${apiBase}/destinations/:id`, (req, res) => {
    if (!isAuthed(req)) return res.status(401).json({ error: 'login required' });
    const id = Number(req.params.id);
    deletePublishingDestination(id)
      .then((ok) => res.json({ ok }))
      .catch((err) => res.status(500).json({ error: String(err) }));
  });

  app.get(`${apiBase}/sessions`, (req, res) => {
    if (!isAuthed(req)) return res.status(401).json({ error: 'login required' });
    listRecentPublishingSessions(null, 50)
      .then((sessions) => res.json(sessions))
      .catch((err) => res.status(500).json({ error: String(err) }));
  });

  app.get(`${apiBase}/settings`, (req, res) => {
    if (!isAuthed(req)) return res.status(401).json({ error: 'login required' });
    getAppSettings()
      .then((settings) => res.json(settings))
      .catch((err) => res.status(500).json({ error: String(err) }));
  });

  app.put(`${apiBase}/settings`, (req, res) => {
    if (!isAuthed(req)) return res.status(401).json({ error: 'login required' });
    updateAppSettings(req.body || {})
      .then((settings) => res.json(settings))
      .catch((err) => res.status(500).json({ error: String(err) }));
  });

  app.get(`${apiBase}/telegram/webhook`, (req, res) => {
    if (!isAuthed(req)) return res.status(401).json({ error: 'login required' });
    const bot = getTelegramBot();
    if (!bot) {
      res.json({ botConfigured: false, botUsername: null, url: null, pendingUpdateCount: 0, lastErrorMessage: null });
      return;
    }
    Promise.all([bot.telegram.getWebhookInfo(), bot.telegram.getMe()])
      .then(([info, me]) =>
        res.json({
          botConfigured: true,
          botUsername: me.username || null,
          url: info.url || null,
          pendingUpdateCount: info.pending_update_count ?? 0,
          lastErrorMessage: info.last_error_message || null,
        }),
      )
      .catch((err) => res.status(500).json({ error: String(err) }));
  });

  app.post(`${apiBase}/telegram/webhook`, (req, res) => {
    if (!isAuthed(req)) return res.status(401).json({ error: 'login required' });
    const bot = getTelegramBot();
    if (!bot) {
      res.status(400).json({ error: 'TELEGRAM_BOT_TOKEN is not configured on the server.' });
      return;
    }
    const requestedBase =
      typeof req.body?.baseUrl === 'string' && req.body.baseUrl.trim()
        ? req.body.baseUrl.trim()
        : '';
    const envAppUrl =
      process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL'
        ? process.env.APP_URL.trim()
        : '';
    const host = req.get('host');
    const inferredBase = host ? `${req.protocol}://${host}` : '';
    const base = (requestedBase || envAppUrl || inferredBase).replace(/\/+$/, '');
    if (!base.startsWith('https://')) {
      res.status(400).json({
        error:
          'Telegram requires a public HTTPS URL for webhooks. Provide an https:// URL or access the Admin Dashboard over HTTPS.',
      });
      return;
    }
    const webhookUrl = base.endsWith('/api/telegram/webhook')
      ? base
      : `${base}/api/telegram/webhook`;
    bot.telegram
      .setWebhook(webhookUrl, {
        secret_token: process.env.TELEGRAM_WEBHOOK_SECRET || undefined,
      })
      .then(() => bot.telegram.getWebhookInfo())
      .then((info) =>
        res.json({
          ok: true,
          webhookUrl: info.url || webhookUrl,
          pendingUpdateCount: info.pending_update_count ?? 0,
          lastErrorMessage: info.last_error_message || null,
        }),
      )
      .catch((err) =>
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Failed to configure Telegram webhook.',
        }),
      );
  });

  app.delete(`${apiBase}/telegram/webhook`, (req, res) => {
    if (!isAuthed(req)) return res.status(401).json({ error: 'login required' });
    const bot = getTelegramBot();
    if (!bot) {
      res.status(400).json({ error: 'TELEGRAM_BOT_TOKEN is not configured on the server.' });
      return;
    }
    bot.telegram
      .deleteWebhook()
      .then(() => res.json({ ok: true, url: null }))
      .catch((err) => res.status(500).json({ error: String(err) }));
  });

  console.log(`Admin panel enabled at /${panelPath}`);
}

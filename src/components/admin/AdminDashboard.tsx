import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  Check,
  FileText,
  ImagePlus,
  LayoutTemplate,
  Link2,
  Loader2,
  LogIn,
  Plus,
  Settings,
  ShieldAlert,
  Star,
  Trash2,
  Users,
} from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';
import { ASSET_CATEGORY_LABELS, DEFAULT_PALETTE } from '../../shared/defaults.ts';
import type {
  AdminStats,
  AppSettings,
  AssetCategory,
  AssetRecord,
  AuthUser,
  PhotoCategory,
  TemplateRecord,
  UserRole,
} from '../../shared/types.ts';

type AdminSection = 'overview' | 'templates' | 'assets' | 'settings' | 'users';

interface AdminUserRow {
  id: number;
  uid: string;
  telegramUserId: string | null;
  email: string | null;
  username: string | null;
  firstName: string | null;
  lastName: string | null;
  role: UserRole;
  status: string;
  createdAt: string;
}

interface AdminDashboardProps {
  user: AuthUser | null;
  authLoading: boolean;
  onSignIn: () => void;
  onDataMutated: () => Promise<void>;
}

export function AdminDashboard({
  user,
  authLoading,
  onSignIn,
  onDataMutated,
}: AdminDashboardProps) {
  const [section, setSection] = useState<AdminSection>('overview');
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [templates, setTemplates] = useState<TemplateRecord[]>([]);
  const [assets, setAssets] = useState<AssetRecord[]>([]);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Template create/edit state
  const [editingTemplate, setEditingTemplate] = useState<TemplateRecord | null>(null);
  const [tplForm, setTplForm] = useState({
    name: '',
    slug: '',
    description: '',
    category: 'SINGLE' as PhotoCategory,
    headline: 'እኔም እገኛለዉ',
    verse: 'እግዚአብሔር ብቻውን መራው፤ ከእርሱም ጋር ሌላ አምላክ አልነበረም።',
    reference: 'ኦሪት ዘዳግም 32:12',
    highlightPhrase: 'ብቻውን መራው',
    primaryColor: DEFAULT_PALETTE.primary,
    accentColor: DEFAULT_PALETTE.accent,
    showBibleVerse: true,
    isActive: true,
    isDefault: false,
    sortOrder: 10,
  });

  // Asset upload state
  const assetInputRef = useRef<HTMLInputElement>(null);
  const [newAssetName, setNewAssetName] = useState('');
  const [newAssetDesc, setNewAssetDesc] = useState('');
  const [newAssetCat, setNewAssetCat] = useState<AssetCategory>('CHURCH_LOGOS');
  const [newAssetFeatured, setNewAssetFeatured] = useState(false);
  const [uploadingAsset, setUploadingAsset] = useState(false);

  // Telegram webhook state
  const [webhookStatus, setWebhookStatus] = useState<{
    botConfigured: boolean;
    botUsername: string | null;
    url: string | null;
    pendingUpdateCount: number;
    lastErrorMessage: string | null;
  } | null>(null);
  const [webhookBaseUrl, setWebhookBaseUrl] = useState(() =>
    typeof window !== 'undefined' ? window.location.origin : ''
  );
  const [configuringWebhook, setConfiguringWebhook] = useState(false);

  const loadSectionData = useCallback(async () => {
    if (!user || user.role !== 'ADMIN') return;
    setLoading(true);
    try {
      const [statsRes, tplRes, assetRes, settingsRes, usersRes, webhookRes] = await Promise.all([
        apiFetch<AdminStats>('/api/admin/stats'),
        apiFetch<{ templates: TemplateRecord[] }>('/api/admin/templates'),
        apiFetch<{ assets: AssetRecord[] }>('/api/admin/assets'),
        apiFetch<{ settings: AppSettings }>('/api/admin/settings'),
        apiFetch<{ users: AdminUserRow[] }>('/api/admin/users'),
        apiFetch<{
          botConfigured: boolean;
          botUsername: string | null;
          url: string | null;
          pendingUpdateCount: number;
          lastErrorMessage: string | null;
        }>('/api/admin/telegram/webhook'),
      ]);
      setStats(statsRes);
      setTemplates(tplRes.templates);
      setAssets(assetRes.assets);
      setSettings(settingsRes.settings);
      setUsers(usersRes.users);
      setWebhookStatus(webhookRes);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to load admin data.',
      });
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadSectionData();
  }, [loadSectionData]);

  const startEditTemplate = (tpl: TemplateRecord) => {
    const headlineLayer = tpl.configuration.layers.find((l) => l.textStyle?.role === 'headline');
    const verseLayer = tpl.configuration.layers.find((l) => l.textStyle?.role === 'verse');
    const refLayer = tpl.configuration.layers.find((l) => l.textStyle?.role === 'reference');
    setEditingTemplate(tpl);
    setTplForm({
      name: tpl.name,
      slug: tpl.slug,
      description: tpl.description,
      category: tpl.category,
      headline: headlineLayer?.textStyle?.content || tpl.configuration.defaultHeadline,
      verse: verseLayer?.textStyle?.content || tpl.configuration.defaultVerse || '',
      reference: refLayer?.textStyle?.content || tpl.configuration.defaultReference || '',
      highlightPhrase: verseLayer?.textStyle?.highlight?.phrase || 'ብቻውን መራው',
      primaryColor: tpl.configuration.palette.primary,
      accentColor: tpl.configuration.palette.accent,
      showBibleVerse: tpl.configuration.showBibleVerse,
      isActive: tpl.isActive,
      isDefault: tpl.isDefault,
      sortOrder: tpl.sortOrder,
    });
  };

  const resetNewTemplateForm = () => {
    setEditingTemplate(null);
    setTplForm({
      name: '',
      slug: '',
      description: '',
      category: 'SINGLE',
      headline: settings?.defaultSingleHeadline || 'እኔም እገኛለዉ',
      verse: settings?.defaultBibleVerse || 'እግዚአብሔር ብቻውን መራው፤ ከእርሱም ጋር ሌላ አምላክ አልነበረም።',
      reference: settings?.defaultBibleReference || 'ኦሪት ዘዳግም 32:12',
      highlightPhrase: settings?.defaultHighlightPhrase || 'ብቻውን መራው',
      primaryColor: settings?.brandColors.primary || DEFAULT_PALETTE.primary,
      accentColor: settings?.brandColors.accent || DEFAULT_PALETTE.accent,
      showBibleVerse: false,
      isActive: true,
      isDefault: false,
      sortOrder: templates.length + 1,
    });
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      const baseLayers = editingTemplate
        ? editingTemplate.configuration.layers.map((layer) => {
            if (layer.type === 'BACKGROUND_OVERLAY' && layer.scrimStyle) {
              return { ...layer, scrimStyle: { ...layer.scrimStyle, color: tplForm.primaryColor } };
            }
            if (layer.type === 'DECORATIVE_OVERLAY' && layer.decorativeStyle) {
              return {
                ...layer,
                decorativeStyle: { ...layer.decorativeStyle, color: tplForm.accentColor },
              };
            }
            if (layer.type === 'TEXT' && layer.textStyle?.role === 'headline') {
              return {
                ...layer,
                textStyle: { ...layer.textStyle, content: tplForm.headline },
              };
            }
            if (layer.type === 'TEXT' && layer.textStyle?.role === 'verse') {
              return {
                ...layer,
                visible: tplForm.showBibleVerse,
                textStyle: {
                  ...layer.textStyle,
                  content: tplForm.verse,
                  highlight: layer.textStyle.highlight
                    ? {
                        ...layer.textStyle.highlight,
                        phrase: tplForm.highlightPhrase,
                        color: tplForm.accentColor,
                      }
                    : undefined,
                },
              };
            }
            if (layer.type === 'TEXT' && layer.textStyle?.role === 'reference') {
              return {
                ...layer,
                visible: tplForm.showBibleVerse,
                textStyle: {
                  ...layer.textStyle,
                  content: tplForm.reference,
                  color: tplForm.accentColor,
                },
              };
            }
            return layer;
          })
        : [
            {
              id: 'scrim-bottom',
              type: 'BACKGROUND_OVERLAY' as const,
              name: 'Soft Lower Scrim',
              x: 50,
              y: 100,
              width: 100,
              height: tplForm.showBibleVerse ? 44 : 36,
              rotation: 0,
              opacity: 1,
              visible: true,
              locked: false,
              zIndex: 10,
              scrimStyle: {
                gradientDirection: 'bottom-up' as const,
                color: tplForm.primaryColor,
                maxOpacity: 0.78,
                coveragePercent: tplForm.showBibleVerse ? 44 : 36,
              },
            },
            {
              id: 'text-headline',
              type: 'TEXT' as const,
              name: 'Headline',
              x: 50,
              y: tplForm.showBibleVerse ? 74 : 88,
              width: 86,
              rotation: 0,
              opacity: 1,
              visible: true,
              locked: false,
              zIndex: 30,
              textStyle: {
                content: tplForm.headline,
                role: 'headline' as const,
                fontFamily: 'Noto Sans Ethiopic' as const,
                fontSizePercent: 6.0,
                fontWeight: 700 as const,
                color: '#F7F3E8',
                alignment: 'center' as const,
                lineHeight: 1.25,
                shadow: true,
              },
            },
            ...(tplForm.showBibleVerse
              ? [
                  {
                    id: 'text-verse',
                    type: 'TEXT' as const,
                    name: 'Bible Verse',
                    x: 50,
                    y: 86,
                    width: 86,
                    rotation: 0,
                    opacity: 0.98,
                    visible: true,
                    locked: false,
                    zIndex: 31,
                    textStyle: {
                      content: tplForm.verse,
                      role: 'verse' as const,
                      fontFamily: 'Noto Serif Ethiopic' as const,
                      fontSizePercent: 3.1,
                      fontWeight: 400 as const,
                      color: '#F7F3E8',
                      alignment: 'center' as const,
                      lineHeight: 1.42,
                      shadow: true,
                      highlight: {
                        phrase: tplForm.highlightPhrase,
                        color: tplForm.accentColor,
                        fontWeight: 700,
                        fontScale: 1.14,
                      },
                    },
                  },
                  {
                    id: 'text-ref',
                    type: 'TEXT' as const,
                    name: 'Bible Reference',
                    x: 50,
                    y: 94.5,
                    width: 70,
                    rotation: 0,
                    opacity: 0.92,
                    visible: true,
                    locked: false,
                    zIndex: 32,
                    textStyle: {
                      content: tplForm.reference,
                      role: 'reference' as const,
                      fontFamily: 'Noto Sans Ethiopic' as const,
                      fontSizePercent: 2.3,
                      fontWeight: 700 as const,
                      color: tplForm.accentColor,
                      alignment: 'center' as const,
                      lineHeight: 1.2,
                      shadow: true,
                    },
                  },
                ]
              : []),
          ];

      const payload = {
        name: tplForm.name.trim(),
        slug: tplForm.slug.trim().toLowerCase(),
        description: tplForm.description.trim(),
        category: tplForm.category,
        isActive: tplForm.isActive,
        isDefault: tplForm.isDefault,
        sortOrder: Number(tplForm.sortOrder) || 0,
        configuration: {
          schemaVersion: 1,
          category: tplForm.category,
          orientations: ['portrait', 'landscape', 'square'],
          palette: {
            ...DEFAULT_PALETTE,
            primary: tplForm.primaryColor,
            accent: tplForm.accentColor,
          },
          safeArea: { top: 6, right: 6, bottom: 6, left: 6 },
          showBibleVerse: tplForm.showBibleVerse,
          defaultHeadline: tplForm.headline,
          defaultVerse: tplForm.showBibleVerse ? tplForm.verse : undefined,
          defaultReference: tplForm.showBibleVerse ? tplForm.reference : undefined,
          layers: baseLayers,
        },
      };

      if (editingTemplate) {
        await apiFetch(`/api/admin/templates/${editingTemplate.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        setFeedback({ type: 'ok', text: `Template "${payload.name}" updated.` });
      } else {
        await apiFetch('/api/admin/templates', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setFeedback({ type: 'ok', text: `Template "${payload.name}" created.` });
      }

      resetNewTemplateForm();
      await loadSectionData();
      await onDataMutated();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to save template.',
      });
    }
  };

  const handleDeleteTemplate = async (id: number, name: string) => {
    setFeedback(null);
    try {
      await apiFetch(`/api/admin/templates/${id}`, { method: 'DELETE' });
      setFeedback({ type: 'ok', text: `Deleted template "${name}".` });
      await loadSectionData();
      await onDataMutated();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Delete failed.' });
    }
  };

  const handleUploadAdminAsset = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingAsset(true);
    setFeedback(null);
    try {
      const form = new FormData();
      form.append('asset', file);
      form.append('name', newAssetName.trim() || file.name.replace(/\.[^.]+$/, ''));
      form.append('description', newAssetDesc.trim());
      form.append('category', newAssetCat);
      form.append('isFeatured', String(newAssetFeatured));
      await apiFetch('/api/admin/assets', { method: 'POST', body: form });
      setNewAssetName('');
      setNewAssetDesc('');
      setNewAssetFeatured(false);
      setFeedback({ type: 'ok', text: 'Graphic asset added to public library.' });
      await loadSectionData();
      await onDataMutated();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Asset upload failed.',
      });
    } finally {
      setUploadingAsset(false);
    }
  };

  const handleToggleAsset = async (asset: AssetRecord, field: 'isActive' | 'isFeatured') => {
    try {
      await apiFetch(`/api/admin/assets/${asset.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ [field]: !asset[field] }),
      });
      await loadSectionData();
      await onDataMutated();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Update failed.' });
    }
  };

  const handleDeleteAsset = async (id: number) => {
    try {
      await apiFetch(`/api/admin/assets/${id}`, { method: 'DELETE' });
      setFeedback({ type: 'ok', text: 'Asset removed.' });
      await loadSectionData();
      await onDataMutated();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Delete failed.' });
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setFeedback(null);
    try {
      const res = await apiFetch<{ settings: AppSettings }>('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify(settings),
      });
      setSettings(res.settings);
      setFeedback({ type: 'ok', text: 'Application settings and Amharic content saved.' });
      await onDataMutated();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to save settings.',
      });
    }
  };

  const handleRunCleanup = async () => {
    setFeedback(null);
    try {
      const res = await apiFetch<{ removedUploads: number; removedGenerated: number }>(
        '/api/admin/maintenance/cleanup',
        { method: 'POST' }
      );
      setFeedback({
        type: 'ok',
        text: `Retention cleanup complete: ${res.removedUploads} uploads and ${res.removedGenerated} generated files pruned.`,
      });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Cleanup failed.' });
    }
  };

  const handleConfigureWebhook = async () => {
    setConfiguringWebhook(true);
    setFeedback(null);
    try {
      const res = await apiFetch<{
        ok: boolean;
        webhookUrl: string;
        pendingUpdateCount: number;
        lastErrorMessage: string | null;
      }>('/api/admin/telegram/webhook', {
        method: 'POST',
        body: JSON.stringify({ baseUrl: webhookBaseUrl }),
      });
      setWebhookStatus((prev) =>
        prev
          ? {
              ...prev,
              url: res.webhookUrl,
              pendingUpdateCount: res.pendingUpdateCount,
              lastErrorMessage: res.lastErrorMessage,
            }
          : prev
      );
      setFeedback({
        type: 'ok',
        text: `Telegram webhook configured: ${res.webhookUrl}`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to configure Telegram webhook.',
      });
    } finally {
      setConfiguringWebhook(false);
    }
  };

  const handleDeleteWebhook = async () => {
    setConfiguringWebhook(true);
    setFeedback(null);
    try {
      await apiFetch('/api/admin/telegram/webhook', { method: 'DELETE' });
      setWebhookStatus((prev) =>
        prev ? { ...prev, url: null, lastErrorMessage: null } : prev
      );
      setFeedback({
        type: 'ok',
        text: 'Telegram webhook removed (bot can now run in polling mode).',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to remove Telegram webhook.',
      });
    } finally {
      setConfiguringWebhook(false);
    }
  };

  const handleUpdateUserRole = async (row: AdminUserRow, role: UserRole) => {
    try {
      await apiFetch(`/api/admin/users/${row.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ role }),
      });
      await loadSectionData();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Update failed.' });
    }
  };

  // RBAC Gates
  if (authLoading) {
    return (
      <main className="max-w-3xl mx-auto px-6 py-16 text-center">
        <Loader2 className="w-6 h-6 animate-spin text-[#123B32] mx-auto" />
      </main>
    );
  }

  if (!user) {
    return (
      <main className="max-w-lg mx-auto px-4 py-16">
        <div className="bg-white rounded-2xl border border-[#DED6C1] p-8 text-center">
          <div className="w-12 h-12 rounded-xl bg-[#123B32] text-[#D6AE55] flex items-center justify-center mx-auto mb-4">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-bold text-[#123B32]">Administration Sign-In</h1>
          <p className="mt-2 text-sm text-[#5A615D]">
            Sign in with your authorized administrator Google account (or launch as an authorized Telegram Admin) to manage templates, graphic assets, Amharic defaults, and platform settings.
          </p>
          <button
            type="button"
            onClick={onSignIn}
            className="mt-6 inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#123B32] hover:bg-[#0D2B24] text-[#F7F3E8] text-sm font-semibold transition-colors"
          >
            <LogIn className="w-4 h-4 text-[#D6AE55]" />
            <span>Sign In with Google</span>
          </button>
        </div>
      </main>
    );
  }

  if (user.role !== 'ADMIN') {
    return (
      <main className="max-w-lg mx-auto px-4 py-16">
        <div className="bg-white rounded-2xl border border-[#DED6C1] p-8 text-center">
          <ShieldAlert className="w-8 h-8 text-amber-700 mx-auto mb-3" />
          <h1 className="text-lg font-bold text-[#123B32]">Administrator Access Required</h1>
          <p className="mt-2 text-sm text-[#5A615D]">
            Signed in as {user.email || user.username || user.firstName}. This area is restricted to platform administrators.
          </p>
        </div>
      </main>
    );
  }

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6 flex flex-col lg:flex-row gap-6">
      {/* Sidebar navigation */}
      <aside className="w-full lg:w-60 shrink-0">
        <div className="bg-white rounded-2xl border border-[#E2DAC5] p-2 space-y-1">
          {(
            [
              { id: 'overview', label: 'Overview', icon: BarChart3 },
              { id: 'templates', label: 'Templates', icon: LayoutTemplate },
              { id: 'assets', label: 'Asset Library', icon: ImagePlus },
              { id: 'settings', label: 'Content & Settings', icon: Settings },
              { id: 'users', label: 'Users & Roles', icon: Users },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                  active
                    ? 'bg-[#123B32] text-[#F7F3E8]'
                    : 'text-[#3C4440] hover:bg-[#F7F3E8]'
                }`}
              >
                <Icon className={`w-4 h-4 ${active ? 'text-[#D6AE55]' : 'text-[#5A615D]'}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 min-w-0 space-y-6">
        {feedback && (
          <div
            role="status"
            className={`p-3.5 rounded-xl border text-sm ${
              feedback.type === 'ok'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-red-50 border-red-200 text-red-900'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {loading && !stats && (
          <div className="p-10 text-center text-sm text-[#5A615D]">Loading dashboard…</div>
        )}

        {/* OVERVIEW */}
        {section === 'overview' && stats && (
          <div className="space-y-6">
            <div>
              <h1 className="text-2xl font-bold text-[#123B32] tracking-tight">
                Platform Overview
              </h1>
              <p className="text-sm text-[#5A615D] mt-0.5">
                Live usage metrics across Telegram Mini App and Web Studio.
              </p>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
              {[
                { label: 'Total Users', value: stats.totalUsers },
                { label: 'Total Generations', value: stats.totalGenerations },
                { label: 'Single Portrait', value: stats.singleGenerations },
                { label: 'Group Photos', value: stats.groupGenerations },
                { label: 'Failed Jobs', value: stats.failedJobs },
              ].map((kpi) => (
                <div
                  key={kpi.label}
                  className="bg-white rounded-2xl border border-[#E2DAC5] p-4"
                >
                  <div className="text-xs font-medium text-[#5A615D]">{kpi.label}</div>
                  <div className="mt-1.5 text-2xl font-bold text-[#123B32] font-mono tabular-nums">
                    {kpi.value}
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white rounded-2xl border border-[#E2DAC5] p-5">
                <h2 className="text-sm font-bold text-[#123B32] mb-4">Most-Used Templates</h2>
                {stats.topTemplates.length === 0 ? (
                  <p className="text-xs text-[#5A615D]">No completed generations yet.</p>
                ) : (
                  <div className="space-y-3">
                    {stats.topTemplates.map((t, i) => {
                      const max = Math.max(1, stats.topTemplates[0]?.count ?? 1);
                      const pct = Math.round((t.count / max) * 100);
                      return (
                        <div key={`${t.templateId}-${i}`}>
                          <div className="flex justify-between text-xs mb-1">
                            <span className="font-medium text-[#242424]">{t.name}</span>
                            <span className="font-mono tabular-nums text-[#5A615D]">{t.count}</span>
                          </div>
                          <div className="h-2 rounded-full bg-[#EFE9D8] overflow-hidden">
                            <div
                              className="h-full bg-[#123B32] rounded-full"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="bg-white rounded-2xl border border-[#E2DAC5] p-5">
                <h2 className="text-sm font-bold text-[#123B32] mb-4">Most-Used Graphic Assets</h2>
                {stats.topAssets.length === 0 ? (
                  <p className="text-xs text-[#5A615D]">No overlay assets recorded yet.</p>
                ) : (
                  <div className="space-y-2.5">
                    {stats.topAssets.map((a) => (
                      <div
                        key={a.assetId}
                        className="flex items-center justify-between py-1.5 border-b border-[#F2ECE0] last:border-0 text-xs"
                      >
                        <span className="font-medium text-[#242424]">{a.name}</span>
                        <span className="font-mono tabular-nums text-[#123B32] font-semibold">
                          {a.count} uses
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-[#E2DAC5] overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[#EFE9D8]">
                <h2 className="text-sm font-bold text-[#123B32]">Recent Generation Activity</h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#FAF7EF] text-[#5A615D] border-b border-[#EFE9D8]">
                    <tr>
                      <th className="px-4 py-2.5 font-semibold">Job ID</th>
                      <th className="px-4 py-2.5 font-semibold">Category</th>
                      <th className="px-4 py-2.5 font-semibold">Template</th>
                      <th className="px-4 py-2.5 font-semibold">Dimensions</th>
                      <th className="px-4 py-2.5 font-semibold">Status</th>
                      <th className="px-4 py-2.5 font-semibold">Created</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F2ECE0]">
                    {stats.recentJobs.map((j) => (
                      <tr key={j.id}>
                        <td className="px-4 py-2.5 font-mono tabular-nums">#{j.id}</td>
                        <td className="px-4 py-2.5">{j.category}</td>
                        <td className="px-4 py-2.5">{j.templateName || 'Custom'}</td>
                        <td className="px-4 py-2.5 font-mono tabular-nums">
                          {j.originalWidth}×{j.originalHeight} ({j.outputFormat.toUpperCase()})
                        </td>
                        <td className="px-4 py-2.5 font-semibold text-[#123B32]">{j.status}</td>
                        <td className="px-4 py-2.5 text-[#5A615D]">
                          {new Date(j.createdAt).toLocaleString()}
                        </td>
                      </tr>
                    ))}
                    {stats.recentJobs.length === 0 && (
                      <tr>
                        <td colSpan={6} className="px-4 py-6 text-center text-[#5A615D]">
                          No recent jobs recorded.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TEMPLATES CRUD */}
        {section === 'templates' && (
          <div className="grid grid-cols-1 xl:grid-cols-5 gap-6">
            <div className="xl:col-span-3 space-y-3">
              <div className="flex items-center justify-between">
                <h1 className="text-xl font-bold text-[#123B32]">Templates ({templates.length})</h1>
                <button
                  type="button"
                  onClick={resetNewTemplateForm}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#123B32] text-[#F7F3E8] text-xs font-semibold"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New Template</span>
                </button>
              </div>

              {templates.map((tpl) => (
                <div
                  key={tpl.id}
                  className="bg-white rounded-2xl border border-[#E2DAC5] p-4 flex items-start justify-between gap-4"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-[#123B32]">
                      {tpl.name}{' '}
                      <span className="font-mono text-xs font-normal text-[#7A807C]">
                        v{tpl.version}
                      </span>
                    </div>
                    <p className="text-xs text-[#5A615D] mt-0.5">{tpl.description}</p>
                    <div className="mt-2 text-[11px] text-[#6E7571] flex items-center flex-wrap gap-2">
                      <span>{tpl.category}</span>
                      <span>·</span>
                      <span>{tpl.isActive ? 'Active' : 'Disabled'}</span>
                      {tpl.isDefault && (
                        <>
                          <span>·</span>
                          <span className="text-[#123B32] font-semibold">Default</span>
                        </>
                      )}
                      <span>·</span>
                      <span>{tpl.configuration.defaultHeadline}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => startEditTemplate(tpl)}
                      className="px-3 py-1.5 rounded-lg border border-[#D8D0BA] text-xs font-semibold text-[#123B32] hover:bg-[#F7F3E8]"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteTemplate(tpl.id, tpl.name)}
                      aria-label={`Delete ${tpl.name}`}
                      className="p-2 rounded-lg border border-red-200 text-red-700 hover:bg-red-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <form
              onSubmit={handleSaveTemplate}
              className="xl:col-span-2 bg-white rounded-2xl border border-[#E2DAC5] p-5 space-y-3.5 h-fit"
            >
              <h2 className="text-sm font-bold text-[#123B32]">
                {editingTemplate ? `Edit "${editingTemplate.name}"` : 'Create New Template'}
              </h2>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="tpl-name" className="block text-xs font-semibold text-[#3C4440] mb-1">
                    Name
                  </label>
                  <input
                    id="tpl-name"
                    required
                    value={tplForm.name}
                    onChange={(e) => setTplForm({ ...tplForm, name: e.target.value })}
                    className="w-full rounded-lg border border-[#D8D0BA] px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="tpl-slug" className="block text-xs font-semibold text-[#3C4440] mb-1">
                    Slug
                  </label>
                  <input
                    id="tpl-slug"
                    required
                    value={tplForm.slug}
                    onChange={(e) => setTplForm({ ...tplForm, slug: e.target.value })}
                    placeholder="minimal-portrait-gold"
                    className="w-full rounded-lg border border-[#D8D0BA] px-3 py-2 text-xs font-mono"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="tpl-desc" className="block text-xs font-semibold text-[#3C4440] mb-1">
                  Description
                </label>
                <input
                  id="tpl-desc"
                  required
                  value={tplForm.description}
                  onChange={(e) => setTplForm({ ...tplForm, description: e.target.value })}
                  className="w-full rounded-lg border border-[#D8D0BA] px-3 py-2 text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="tpl-cat" className="block text-xs font-semibold text-[#3C4440] mb-1">
                    Category
                  </label>
                  <select
                    id="tpl-cat"
                    value={tplForm.category}
                    onChange={(e) =>
                      setTplForm({ ...tplForm, category: e.target.value as PhotoCategory })
                    }
                    className="w-full rounded-lg border border-[#D8D0BA] px-2.5 py-2 text-xs"
                  >
                    <option value="SINGLE">Single Person</option>
                    <option value="GROUP">Group Photograph</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="tpl-order" className="block text-xs font-semibold text-[#3C4440] mb-1">
                    Sort Order
                  </label>
                  <input
                    id="tpl-order"
                    type="number"
                    value={tplForm.sortOrder}
                    onChange={(e) =>
                      setTplForm({ ...tplForm, sortOrder: Number(e.target.value) })
                    }
                    className="w-full rounded-lg border border-[#D8D0BA] px-3 py-2 text-xs font-mono"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="tpl-headline" className="block text-xs font-semibold text-[#3C4440] mb-1">
                  Default Amharic Headline
                </label>
                <input
                  id="tpl-headline"
                  required
                  value={tplForm.headline}
                  onChange={(e) => setTplForm({ ...tplForm, headline: e.target.value })}
                  className="w-full rounded-lg border border-[#D8D0BA] px-3 py-2 text-xs"
                />
              </div>

              <label className="flex items-center gap-2 text-xs font-medium text-[#242424]">
                <input
                  type="checkbox"
                  checked={tplForm.showBibleVerse}
                  onChange={(e) => setTplForm({ ...tplForm, showBibleVerse: e.target.checked })}
                  className="accent-[#123B32]"
                />
                <span>Include Bible Verse & Reference Layer</span>
              </label>

              {tplForm.showBibleVerse && (
                <div className="space-y-2.5 pl-3 border-l border-[#DED6C1]">
                  <textarea
                    rows={2}
                    value={tplForm.verse}
                    onChange={(e) => setTplForm({ ...tplForm, verse: e.target.value })}
                    placeholder="Bible verse"
                    className="w-full rounded-lg border border-[#D8D0BA] px-3 py-2 text-xs"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      value={tplForm.reference}
                      onChange={(e) => setTplForm({ ...tplForm, reference: e.target.value })}
                      placeholder="Reference"
                      className="w-full rounded-lg border border-[#D8D0BA] px-3 py-1.5 text-xs"
                    />
                    <input
                      value={tplForm.highlightPhrase}
                      onChange={(e) =>
                        setTplForm({ ...tplForm, highlightPhrase: e.target.value })
                      }
                      placeholder="Highlight phrase"
                      className="w-full rounded-lg border border-[#D8D0BA] px-3 py-1.5 text-xs"
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <label className="flex items-center gap-2 text-xs">
                  <input
                    type="color"
                    value={tplForm.primaryColor}
                    onChange={(e) => setTplForm({ ...tplForm, primaryColor: e.target.value })}
                    className="w-7 h-7 rounded"
                  />
                  <span>Primary Scrim</span>
                </label>
                <label className="flex items-center gap-2 text-xs">
                  <input
                    type="color"
                    value={tplForm.accentColor}
                    onChange={(e) => setTplForm({ ...tplForm, accentColor: e.target.value })}
                    className="w-7 h-7 rounded"
                  />
                  <span>Gold Accent</span>
                </label>
              </div>

              <div className="flex items-center gap-4">
                <label className="flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={tplForm.isActive}
                    onChange={(e) => setTplForm({ ...tplForm, isActive: e.target.checked })}
                    className="accent-[#123B32]"
                  />
                  <span>Published</span>
                </label>
                <label className="flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={tplForm.isDefault}
                    onChange={(e) => setTplForm({ ...tplForm, isDefault: e.target.checked })}
                    className="accent-[#123B32]"
                  />
                  <span>Default for Category</span>
                </label>
              </div>

              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-[#123B32] hover:bg-[#0D2B24] text-[#F7F3E8] text-xs font-semibold transition-colors"
              >
                {editingTemplate ? 'Save Template Version' : 'Publish Template'}
              </button>
            </form>
          </div>
        )}

        {/* ASSETS MANAGEMENT */}
        {section === 'assets' && (
          <div className="space-y-6">
            <div className="bg-white rounded-2xl border border-[#E2DAC5] p-5">
              <h1 className="text-base font-bold text-[#123B32] mb-3">
                Upload Reusable Library Asset (PNG, SVG, WebP)
              </h1>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-3">
                <input
                  value={newAssetName}
                  onChange={(e) => setNewAssetName(e.target.value)}
                  placeholder="Asset name (e.g. Addis Fellowship Logo)"
                  className="rounded-lg border border-[#D8D0BA] px-3 py-2 text-xs"
                />
                <select
                  value={newAssetCat}
                  onChange={(e) => setNewAssetCat(e.target.value as AssetCategory)}
                  className="rounded-lg border border-[#D8D0BA] px-3 py-2 text-xs"
                >
                  {(Object.keys(ASSET_CATEGORY_LABELS) as Array<'ALL' | AssetCategory>)
                    .filter((k) => k !== 'ALL')
                    .map((k) => (
                      <option key={k} value={k}>
                        {ASSET_CATEGORY_LABELS[k].en}
                      </option>
                    ))}
                </select>
                <input
                  value={newAssetDesc}
                  onChange={(e) => setNewAssetDesc(e.target.value)}
                  placeholder="Short description"
                  className="rounded-lg border border-[#D8D0BA] px-3 py-2 text-xs"
                />
              </div>
              <div className="flex items-center justify-between gap-3">
                <label className="flex items-center gap-2 text-xs text-[#242424]">
                  <input
                    type="checkbox"
                    checked={newAssetFeatured}
                    onChange={(e) => setNewAssetFeatured(e.target.checked)}
                    className="accent-[#123B32]"
                  />
                  <span>Mark as featured asset</span>
                </label>

                <input
                  ref={assetInputRef}
                  type="file"
                  accept="image/png,image/svg+xml,image/webp,.png,.svg,.webp"
                  className="hidden"
                  onChange={handleUploadAdminAsset}
                />
                <button
                  type="button"
                  disabled={uploadingAsset}
                  onClick={() => assetInputRef.current?.click()}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#123B32] hover:bg-[#0D2B24] text-[#F7F3E8] text-xs font-semibold"
                >
                  {uploadingAsset ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <ImagePlus className="w-3.5 h-3.5 text-[#D6AE55]" />
                  )}
                  <span>Choose & Upload Asset</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {assets.map((asset) => (
                <div
                  key={asset.id}
                  className="bg-white rounded-2xl border border-[#E2DAC5] p-3.5 flex items-center gap-3"
                >
                  <div className="w-14 h-14 rounded-xl transparency-checker p-2 flex items-center justify-center shrink-0">
                    <img
                      src={asset.url}
                      alt={asset.name}
                      referrerPolicy="no-referrer"
                      className="max-w-full max-h-full object-contain"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-bold text-[#123B32] truncate">{asset.name}</div>
                    <div className="text-[11px] text-[#5A615D]">
                      {ASSET_CATEGORY_LABELS[asset.category]?.en || asset.category} ·{' '}
                      {asset.isActive ? 'Enabled' : 'Disabled'}
                    </div>
                    <div className="mt-2 flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleToggleAsset(asset, 'isFeatured')}
                        aria-label={`Toggle featured for ${asset.name}`}
                        className={`px-2 py-1 rounded border text-[11px] inline-flex items-center gap-1 ${
                          asset.isFeatured
                            ? 'bg-[#FAF6EB] border-[#D6AE55] text-[#123B32] font-semibold'
                            : 'border-[#DED6C1] text-[#5A615D]'
                        }`}
                      >
                        <Star className="w-3 h-3" />
                        <span>Featured</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleAsset(asset, 'isActive')}
                        className="px-2 py-1 rounded border border-[#DED6C1] text-[11px] text-[#123B32]"
                      >
                        {asset.isActive ? 'Disable' : 'Enable'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteAsset(asset.id)}
                        aria-label={`Delete ${asset.name}`}
                        className="p-1.5 rounded border border-red-200 text-red-700 hover:bg-red-50"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* CONTENT & APPLICATION SETTINGS */}
        {section === 'settings' && settings && (
          <div className="space-y-6">
          <form
            onSubmit={handleSaveSettings}
            className="bg-white rounded-2xl border border-[#E2DAC5] p-6 space-y-6"
          >
            <div className="flex items-center justify-between border-b border-[#EFE9D8] pb-4">
              <div>
                <h1 className="text-xl font-bold text-[#123B32]">
                  Amharic Content & Brand Configuration
                </h1>
                <p className="text-xs text-[#5A615D] mt-0.5">
                  Changes apply dynamically across Web Studio and the Telegram Bot without code deployment.
                </p>
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#123B32] text-[#F7F3E8] text-xs font-semibold hover:bg-[#0D2B24]"
              >
                <Check className="w-4 h-4 text-[#D6AE55]" />
                <span>Save All Settings</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#3C4440] mb-1">
                  Application Name
                </label>
                <input
                  value={settings.appName}
                  onChange={(e) => setSettings({ ...settings, appName: e.target.value })}
                  className="w-full rounded-lg border border-[#D8D0BA] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#3C4440] mb-1">
                  Single-Person Headline (Default: እኔም እገኛለዉ)
                </label>
                <input
                  value={settings.defaultSingleHeadline}
                  onChange={(e) =>
                    setSettings({ ...settings, defaultSingleHeadline: e.target.value })
                  }
                  className="w-full rounded-lg border border-[#D8D0BA] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#3C4440] mb-1">
                  Group Headline (Default: እኛም እንገኛለን)
                </label>
                <input
                  value={settings.defaultGroupHeadline}
                  onChange={(e) =>
                    setSettings({ ...settings, defaultGroupHeadline: e.target.value })
                  }
                  className="w-full rounded-lg border border-[#D8D0BA] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#3C4440] mb-1">
                  Highlighted Phrase (Default: ብቻውን መራው)
                </label>
                <input
                  value={settings.defaultHighlightPhrase}
                  onChange={(e) =>
                    setSettings({ ...settings, defaultHighlightPhrase: e.target.value })
                  }
                  className="w-full rounded-lg border border-[#D8D0BA] px-3 py-2 text-sm"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-[#3C4440] mb-1">
                  Group Bible Verse
                </label>
                <textarea
                  rows={2}
                  value={settings.defaultBibleVerse}
                  onChange={(e) =>
                    setSettings({ ...settings, defaultBibleVerse: e.target.value })
                  }
                  className="w-full rounded-lg border border-[#D8D0BA] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#3C4440] mb-1">
                  Bible Reference
                </label>
                <input
                  value={settings.defaultBibleReference}
                  onChange={(e) =>
                    setSettings({ ...settings, defaultBibleReference: e.target.value })
                  }
                  className="w-full rounded-lg border border-[#D8D0BA] px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#3C4440] mb-1">
                    Max Upload (MB)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={settings.maxUploadMb}
                    onChange={(e) =>
                      setSettings({ ...settings, maxUploadMb: Number(e.target.value) })
                    }
                    className="w-full rounded-lg border border-[#D8D0BA] px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#3C4440] mb-1">
                    Retention (Hours)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={8760}
                    value={settings.retentionHours}
                    onChange={(e) =>
                      setSettings({ ...settings, retentionHours: Number(e.target.value) })
                    }
                    className="w-full rounded-lg border border-[#D8D0BA] px-3 py-2 text-sm font-mono"
                  />
                </div>
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-[#3C4440] mb-1">
                  Telegram Bot /start Welcome Message
                </label>
                <textarea
                  rows={4}
                  value={settings.telegramWelcomeMessage}
                  onChange={(e) =>
                    setSettings({ ...settings, telegramWelcomeMessage: e.target.value })
                  }
                  className="w-full rounded-lg border border-[#D8D0BA] px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-[#EFE9D8]">
              <label className="flex items-center gap-2 text-xs font-medium text-[#242424]">
                <input
                  type="checkbox"
                  checked={settings.maintenanceMode}
                  onChange={(e) =>
                    setSettings({ ...settings, maintenanceMode: e.target.checked })
                  }
                  className="accent-[#123B32]"
                />
                <span>Pause public generation (Maintenance mode)</span>
              </label>

              <button
                type="button"
                onClick={handleRunCleanup}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#D8D0BA] text-xs font-semibold text-[#123B32] hover:bg-[#F7F3E8]"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Run Storage Retention Cleanup</span>
              </button>
            </div>
          </form>

          <div className="bg-white rounded-2xl border border-[#E2DAC5] p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EFE9D8] pb-4">
              <div>
                <h2 className="text-base font-bold text-[#123B32]">
                  Telegram Bot Webhook
                </h2>
                <p className="text-xs text-[#5A615D] mt-0.5">
                  Register this server&apos;s webhook endpoint with Telegram in one click.
                </p>
              </div>
              {webhookStatus?.botUsername && (
                <span className="px-2.5 py-1 rounded-full bg-[#F7F3E8] border border-[#E2DAC5] text-xs font-semibold text-[#123B32]">
                  @{webhookStatus.botUsername}
                </span>
              )}
            </div>

            {!webhookStatus?.botConfigured ? (
              <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                <code>TELEGRAM_BOT_TOKEN</code> is not set in the server environment yet.
              </p>
            ) : (
              <div className="space-y-3">
                <div className="text-xs text-[#3C4440] space-y-1">
                  <div>
                    <span className="font-semibold">Current Webhook:</span>{' '}
                    <span className="font-mono break-all">
                      {webhookStatus.url || 'Not configured (polling mode)'}
                    </span>
                  </div>
                  {webhookStatus.lastErrorMessage && (
                    <div className="text-red-700">
                      <span className="font-semibold">Last Telegram Error:</span>{' '}
                      {webhookStatus.lastErrorMessage}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-end gap-3">
                  <div className="flex-1 min-w-[240px]">
                    <label className="block text-xs font-semibold text-[#3C4440] mb-1">
                      Public HTTPS App URL
                    </label>
                    <input
                      type="url"
                      value={webhookBaseUrl}
                      onChange={(e) => setWebhookBaseUrl(e.target.value)}
                      placeholder="https://your-domain.com"
                      className="w-full rounded-lg border border-[#D8D0BA] px-3 py-2 text-xs font-mono"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={configuringWebhook}
                    onClick={handleConfigureWebhook}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#123B32] text-[#F7F3E8] text-xs font-semibold hover:bg-[#0D2B24] disabled:opacity-50"
                  >
                    {configuringWebhook ? (
                      <Loader2 className="w-4 h-4 animate-spin text-[#D6AE55]" />
                    ) : (
                      <Link2 className="w-4 h-4 text-[#D6AE55]" />
                    )}
                    <span>Configure Webhook</span>
                  </button>
                  {webhookStatus.url && (
                    <button
                      type="button"
                      disabled={configuringWebhook}
                      onClick={handleDeleteWebhook}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#D8D0BA] text-xs font-semibold text-[#5A615D] hover:bg-[#F7F3E8] disabled:opacity-50"
                    >
                      <span>Remove</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
          </div>
        )}

        {/* USERS & ROLES */}
        {section === 'users' && (
          <div className="bg-white rounded-2xl border border-[#E2DAC5] overflow-hidden">
            <div className="px-5 py-4 border-b border-[#EFE9D8]">
              <h1 className="text-base font-bold text-[#123B32]">Registered Users ({users.length})</h1>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FAF7EF] text-[#5A615D] border-b border-[#EFE9D8]">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">User</th>
                    <th className="px-4 py-2.5 font-semibold">Identity</th>
                    <th className="px-4 py-2.5 font-semibold">Role</th>
                    <th className="px-4 py-2.5 font-semibold">Status</th>
                    <th className="px-4 py-2.5 font-semibold">Joined</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F2ECE0]">
                  {users.map((u) => (
                    <tr key={u.id}>
                      <td className="px-4 py-3 font-medium text-[#242424]">
                        {[u.firstName, u.lastName].filter(Boolean).join(' ') || 'Member'}
                      </td>
                      <td className="px-4 py-3 text-[#5A615D]">
                        {u.email || (u.username ? `@${u.username}` : u.telegramUserId || u.uid)}
                      </td>
                      <td className="px-4 py-3">
                        <select
                          aria-label={`Role for ${u.email || u.uid}`}
                          value={u.role}
                          onChange={(e) => handleUpdateUserRole(u, e.target.value as UserRole)}
                          className="rounded border border-[#D8D0BA] px-2 py-1 text-xs bg-white"
                        >
                          <option value="USER">USER</option>
                          <option value="ADMIN">ADMIN</option>
                        </select>
                      </td>
                      <td className="px-4 py-3">{u.status}</td>
                      <td className="px-4 py-3 text-[#5A615D]">
                        {new Date(u.createdAt).toLocaleDateString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

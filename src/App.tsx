import { useCallback, useEffect, useMemo, useState } from 'react';
import { Camera, Eye, Loader2, Trash2 } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import { TopNav, type AppView } from './components/layout/TopNav.tsx';
import { TopAssetToolbar } from './components/assets/TopAssetToolbar.tsx';
import { PhotoCanvas } from './components/canvas/PhotoCanvas.tsx';
import { ExportModal } from './components/editor/ExportModal.tsx';
import { HistoryView } from './components/history/HistoryView.tsx';
import { AdminDashboard } from './components/admin/AdminDashboard.tsx';
import { apiFetch } from './lib/api.ts';
import { cloneLayers, createAssetLayer } from './lib/editor/history.ts';
import { getTelegramWebApp, triggerHaptic } from './lib/telegram/webapp.ts';
import { DEFAULT_APP_SETTINGS, SAMPLE_PHOTOS } from './shared/defaults.ts';
import type {
  AppSettings,
  AssetCategory,
  AssetRecord,
  CompositionLayer,
  GenerationJobRecord,
  OutputFormat,
  PhotoCategory,
  TemplateRecord,
  UploadedPhotoInfo,
} from './shared/types.ts';

function applySettingsToTemplateLayers(
  template: TemplateRecord,
  settings: AppSettings
): CompositionLayer[] {
  return cloneLayers(template.configuration.layers).map((layer) => {
    if (layer.type === 'TEXT' && layer.textStyle) {
      if (layer.textStyle.role === 'headline') {
        return {
          ...layer,
          textStyle: {
            ...layer.textStyle,
            content:
              template.category === 'SINGLE'
                ? settings.defaultSingleHeadline || layer.textStyle.content
                : settings.defaultGroupHeadline || layer.textStyle.content,
          },
        };
      }
      if (layer.textStyle.role === 'verse') {
        return {
          ...layer,
          textStyle: {
            ...layer.textStyle,
            content: settings.defaultBibleVerse || layer.textStyle.content,
            highlight: layer.textStyle.highlight
              ? {
                  ...layer.textStyle.highlight,
                  phrase: settings.defaultHighlightPhrase || layer.textStyle.highlight.phrase,
                }
              : undefined,
          },
        };
      }
      if (layer.textStyle.role === 'reference') {
        return {
          ...layer,
          textStyle: {
            ...layer.textStyle,
            content: settings.defaultBibleReference || layer.textStyle.content,
          },
        };
      }
    }
    return layer;
  });
}

function StudioApp() {
  const { user, loading: authLoading, isTelegramMiniApp, signInWithGoogle, signOut, authError } =
    useAuth();

  const [activeView, setActiveView] = useState<AppView>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('view') === 'admin') return 'admin';
      if (params.get('view') === 'history') return 'history';
    }
    return 'studio';
  });

  const [settings, setSettings] = useState<AppSettings>(DEFAULT_APP_SETTINGS);
  const [templates, setTemplates] = useState<TemplateRecord[]>([]);
  const [assets, setAssets] = useState<AssetRecord[]>([]);
  const [activeAssetCategory, setActiveAssetCategory] = useState<'ALL' | AssetCategory>('ALL');
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  // Simple photo framing state (Single or Group only, no customization)
  const [photo, setPhoto] = useState<UploadedPhotoInfo | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [category, setCategory] = useState<PhotoCategory>('SINGLE');
  const [selectedTemplateId, setSelectedTemplateId] = useState<number | null>(null);
  const [layers, setLayers] = useState<CompositionLayer[]>([]);
  const [outputFormat, setOutputFormat] = useState<OutputFormat>('png');
  const [generating, setGenerating] = useState(false);
  const [generatedJob, setGeneratedJob] = useState<
    (GenerationJobRecord & { exifCorrected?: boolean; fileSize?: number }) | null
  >(null);

  const loadBootstrap = useCallback(async () => {
    setErrorBanner(null);
    try {
      const data = await apiFetch<{
        settings: AppSettings;
        templates: TemplateRecord[];
        assets?: AssetRecord[];
      }>('/api/bootstrap');
      setSettings(data.settings);
      setTemplates(data.templates);
      if (data.assets) {
        setAssets(data.assets);
      } else {
        const assetsRes = await apiFetch<{ assets: AssetRecord[] }>('/api/assets');
        setAssets(assetsRes.assets);
      }

      setSelectedTemplateId((currentId) => {
        const existing = currentId ? data.templates.find((t) => t.id === currentId) : null;
        const target =
          existing ||
          data.templates.find((t) => t.category === 'SINGLE' && t.isDefault) ||
          data.templates.find((t) => t.category === 'SINGLE') ||
          data.templates[0];
        if (target) {
          setLayers(applySettingsToTemplateLayers(target, data.settings));
          return target.id;
        }
        return null;
      });
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : 'Unable to connect to the composition service.'
      );
    }
  }, []);

  useEffect(() => {
    loadBootstrap();
  }, [loadBootstrap, user?.id]);

  const handleCategoryChange = useCallback(
    (nextCat: PhotoCategory) => {
      setCategory(nextCat);
      const match =
        templates.find((t) => t.category === nextCat && t.isDefault) ||
        templates.find((t) => t.category === nextCat);
      if (match) {
        setSelectedTemplateId(match.id);
        setLayers(applySettingsToTemplateLayers(match, settings));
      }
      triggerHaptic('selection');
    },
    [settings, templates]
  );

  const addedAssetIds = useMemo(() => {
    const ids = new Set<number>();
    for (const l of layers) {
      if (l.assetId) ids.add(l.assetId);
    }
    return ids;
  }, [layers]);

  const selectedLayer = useMemo(
    () => layers.find((l) => l.id === selectedLayerId) ?? null,
    [layers, selectedLayerId]
  );

  const handleAddAsset = useCallback(
    (asset: AssetRecord) => {
      const nextLayer = createAssetLayer(asset, layers);
      if (asset.category === 'FRAMES') {
        nextLayer.x = 50;
        nextLayer.y = 50;
        nextLayer.width = 100;
      }
      setLayers((prev) => [...prev, nextLayer]);
      setSelectedLayerId(nextLayer.id);
      triggerHaptic('selection');
    },
    [layers]
  );

  const handleUploadAsset = useCallback(async (file: File, targetCat: AssetCategory) => {
    const form = new FormData();
    form.append('asset', file);
    form.append('name', file.name.replace(/\.[^.]+$/, ''));
    form.append('category', targetCat);
    const res = await apiFetch<{ asset: AssetRecord }>('/api/assets', {
      method: 'POST',
      body: form,
    });
    setAssets((prev) => [res.asset, ...prev]);
    handleAddAsset(res.asset);
  }, [handleAddAsset]);

  const handleUpdateLayer = useCallback(
    (id: string, patch: Partial<CompositionLayer>) => {
      setLayers((prev) => prev.map((l) => (l.id === id ? { ...l, ...patch } : l)));
    },
    []
  );

  const handleRemoveLayer = useCallback((id: string) => {
    setLayers((prev) => prev.filter((l) => l.id !== id));
    setSelectedLayerId((curr) => (curr === id ? null : curr));
  }, []);

  // Upload user's real photograph
  const handleUploadPhoto = useCallback(async (file: File) => {
    setErrorBanner(null);
    setUploadingPhoto(true);
    try {
      const form = new FormData();
      form.append('photo', file);
      const uploaded = await apiFetch<UploadedPhotoInfo>('/api/uploads/photo', {
        method: 'POST',
        body: form,
      });
      setPhoto({ ...uploaded, label: file.name });
      triggerHaptic('success');
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Photo upload failed.');
      triggerHaptic('error');
    } finally {
      setUploadingPhoto(false);
    }
  }, []);

  // Load a sample photograph with exact natural dimensions
  const handleSelectSamplePhoto = useCallback(
    async (sampleKey: string, sampleCat: PhotoCategory) => {
      const sample = SAMPLE_PHOTOS.find((s) => s.key === sampleKey);
      if (!sample) return;
      setErrorBanner(null);
      setUploadingPhoto(true);
      try {
        const dims = await new Promise<{ width: number; height: number }>((resolve, reject) => {
          const img = new Image();
          img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
          img.onerror = () => reject(new Error('Could not load sample photograph.'));
          img.src = sample.url;
        });
        setPhoto({
          storageKey: sample.key,
          previewUrl: sample.url,
          width: dims.width,
          height: dims.height,
          format: 'jpg',
          fileSize: 0,
          exifCorrected: false,
          isSample: true,
          label: sample.label,
        });
        handleCategoryChange(sampleCat);
      } catch (err) {
        setErrorBanner(err instanceof Error ? err.message : 'Unable to open sample photograph.');
      } finally {
        setUploadingPhoto(false);
      }
    },
    [handleCategoryChange]
  );

  const handleGenerate = useCallback(async () => {
    if (!photo || generating) return;
    setErrorBanner(null);
    setGenerating(true);
    try {
      const idempotencyKey = `${photo.storageKey}-${category}-${Date.now()}`;
      const res = await apiFetch<{
        job: GenerationJobRecord & { exifCorrected?: boolean; fileSize?: number };
      }>('/api/generate', {
        method: 'POST',
        body: JSON.stringify({
          originalImageKey: photo.storageKey,
          templateId: selectedTemplateId,
          category,
          outputFormat,
          layers,
          idempotencyKey,
        }),
      });
      setGeneratedJob(res.job);
      triggerHaptic('success');
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : 'Image generation failed. Please try again.'
      );
      triggerHaptic('error');
    } finally {
      setGenerating(false);
    }
  }, [category, generating, layers, outputFormat, photo, selectedTemplateId]);

  // Telegram Mini App native MainButton & BackButton integration
  useEffect(() => {
    const tg = getTelegramWebApp();
    if (!tg?.BackButton) return;
    if (activeView !== 'studio') {
      tg.BackButton.show();
      const goBack = () => setActiveView('studio');
      tg.BackButton.onClick(goBack);
      return () => tg.BackButton?.offClick(goBack);
    } else {
      tg.BackButton.hide();
    }
  }, [activeView]);

  useEffect(() => {
    const tg = getTelegramWebApp();
    if (!tg?.MainButton) return;
    if (activeView === 'studio' && photo) {
      tg.MainButton.setParams({
        text: generating ? 'Rendering Framed Photo…' : 'Download Framed Photo',
        color: '#123B32',
        text_color: '#F7F3E8',
        is_active: !generating,
        is_visible: true,
      });
      if (generating) tg.MainButton.showProgress(false);
      else tg.MainButton.hideProgress();
      tg.MainButton.onClick(handleGenerate);
      return () => tg.MainButton?.offClick(handleGenerate);
    } else {
      tg.MainButton.hide();
    }
  }, [activeView, generating, handleGenerate, photo]);

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F3E8] text-[#242424]">
      <TopNav
        appName={settings.appName}
        activeView={activeView}
        onNavigate={setActiveView}
        user={user}
        isTelegramMiniApp={isTelegramMiniApp}
        onSignOut={signOut}
        onClearPhoto={() => setPhoto(null)}
        hasPhoto={Boolean(photo)}
      />

      {(errorBanner || (activeView === 'admin' && authError)) && (
        <div
          role="alert"
          className="bg-red-50 border-b border-red-200 px-4 py-2 text-xs text-red-800 flex items-center justify-between gap-4"
        >
          <span>{errorBanner || authError}</span>
          <button
            type="button"
            onClick={() => setErrorBanner(null)}
            className="font-semibold underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {activeView === 'studio' && (
        <div className="flex-1 flex flex-col min-h-0">
          <TopAssetToolbar
            assets={assets}
            loading={false}
            activeCategory={activeAssetCategory}
            onCategoryChange={setActiveAssetCategory}
            onAddAsset={handleAddAsset}
            onUploadAsset={handleUploadAsset}
            addedAssetIds={addedAssetIds}
          />
          <main className="flex-1 flex flex-col min-h-0 max-w-[1440px] w-full mx-auto bg-[#102620] lg:shadow-sm">
            <PhotoCanvas
              photo={photo}
              category={category}
              onCategoryChange={handleCategoryChange}
              layers={layers}
              selectedLayerId={selectedLayerId}
              onSelectLayer={setSelectedLayerId}
              onUpdateLayer={handleUpdateLayer}
              onUploadPhoto={handleUploadPhoto}
              onSelectSamplePhoto={handleSelectSamplePhoto}
              uploadingPhoto={uploadingPhoto}
            />
          </main>

          {/* Selected Logo / Frame Editor Bar */}
          {photo && selectedLayer && (selectedLayer.type === 'IMAGE_ASSET' || selectedLayer.type === 'SVG_GRAPHIC') && (
            <div className="bg-[#FAF8F2] border-t border-[#DED6C1] px-3 sm:px-6 py-2">
              <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-3 text-xs">
                <span className="font-semibold text-[#123B32] truncate max-w-[160px]">
                  {selectedLayer.name} (drag on photo to move)
                </span>
                <div className="flex flex-wrap items-center gap-4">
                  <label className="flex items-center gap-2">
                    <span className="text-[#5A615D]">Size {selectedLayer.width}%</span>
                    <input
                      type="range"
                      min={8}
                      max={100}
                      step={1}
                      value={selectedLayer.width}
                      onChange={(e) =>
                        handleUpdateLayer(selectedLayer.id, { width: Number(e.target.value) })
                      }
                      className="w-24 accent-[#123B32]"
                    />
                  </label>
                  <label className="flex items-center gap-2">
                    <span className="text-[#5A615D]">Opacity {Math.round(selectedLayer.opacity * 100)}%</span>
                    <input
                      type="range"
                      min={0.1}
                      max={1}
                      step={0.05}
                      value={selectedLayer.opacity}
                      onChange={(e) =>
                        handleUpdateLayer(selectedLayer.id, { opacity: Number(e.target.value) })
                      }
                      className="w-20 accent-[#123B32]"
                    />
                  </label>
                  <label className="flex items-center gap-2">
                    <span className="text-[#5A615D]">Rotate {selectedLayer.rotation}°</span>
                    <input
                      type="range"
                      min={-180}
                      max={180}
                      step={1}
                      value={selectedLayer.rotation}
                      onChange={(e) =>
                        handleUpdateLayer(selectedLayer.id, { rotation: Number(e.target.value) })
                      }
                      className="w-20 accent-[#123B32]"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => handleRemoveLayer(selectedLayer.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-red-200 text-red-700 hover:bg-red-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Remove</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Compact Download Bar (shown once a photo is loaded) */}
          {photo && (
            <footer className="sticky bottom-0 z-30 bg-white/95 backdrop-blur-md border-t border-[#DED6C1] pb-safe">
              <div className="max-w-[1440px] mx-auto px-3 sm:px-6 py-2.5 flex items-center justify-between gap-2 sm:gap-3">
                <div
                  role="group"
                  aria-label="Export format"
                  className="inline-flex rounded-lg bg-[#EFE9D8] p-0.5 border border-[#DDD5BF] shrink-0"
                >
                  {(['png', 'jpeg'] as const).map((fmt) => (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() => setOutputFormat(fmt)}
                      aria-pressed={outputFormat === fmt}
                      className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors ${
                        outputFormat === fmt
                          ? 'bg-[#123B32] text-[#F7F3E8]'
                          : 'text-[#4F5753] hover:text-[#123B32]'
                      }`}
                    >
                      {fmt.toUpperCase()}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {generatedJob && (
                    <button
                      type="button"
                      onClick={() => setGeneratedJob({ ...generatedJob })}
                      aria-label="View last generated result"
                      className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#123B32] border border-[#D4CCB5] hover:bg-[#F7F3E8] rounded-xl transition-colors whitespace-nowrap"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Last Result</span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={generating}
                    onClick={handleGenerate}
                    aria-label="Download Framed Photo"
                    className="inline-flex items-center justify-center gap-2 px-4 sm:px-5 py-2.5 rounded-xl bg-[#123B32] hover:bg-[#0D2B24] text-[#F7F3E8] text-xs sm:text-sm font-semibold transition-colors disabled:opacity-45 whitespace-nowrap shadow-sm"
                  >
                    {generating ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin text-[#D6AE55]" />
                        <span>Rendering…</span>
                      </>
                    ) : (
                      <>
                        <Camera className="w-4 h-4 text-[#D6AE55]" />
                        <span>Download Framed Photo</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </footer>
          )}
        </div>
      )}

      {activeView === 'history' && (
        <HistoryView
          onBackToStudio={() => setActiveView('studio')}
          canSendTelegram={Boolean(user?.telegramUserId)}
        />
      )}

      {activeView === 'admin' && (
        <AdminDashboard
          user={user}
          authLoading={authLoading}
          onSignIn={signInWithGoogle}
          onDataMutated={loadBootstrap}
        />
      )}

      {generatedJob && (
        <ExportModal
          job={generatedJob}
          onClose={() => setGeneratedJob(null)}
          canSendTelegram={Boolean(user?.telegramUserId)}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <StudioApp />
    </AuthProvider>
  );
}

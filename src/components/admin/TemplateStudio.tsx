import React, { useMemo, useRef, useState } from 'react';
import {
  Copy,
  Eye,
  EyeOff,
  Frame,
  Layers,
  Lock,
  MoveDown,
  MoveUp,
  Plus,
  Save,
  Sparkles,
  Trash2,
  Type,
  Unlock,
} from 'lucide-react';
import { splitTextIntoRuns } from '../../lib/image/composer-browser.ts';
import { DEFAULT_PALETTE, SAMPLE_PHOTOS } from '../../shared/defaults.ts';
import type {
  AssetRecord,
  CompositionLayer,
  PhotoCategory,
  TemplateConfiguration,
  TemplateRecord,
} from '../../shared/types.ts';

interface TemplateStudioProps {
  assets: AssetRecord[];
  editingTemplate: TemplateRecord | null;
  onCancelEdit: () => void;
  onSaveTemplate: (payload: {
    id?: number;
    name: string;
    slug: string;
    description: string;
    category: PhotoCategory;
    isActive: boolean;
    isDefault: boolean;
    sortOrder: number;
    configuration: TemplateConfiguration;
  }) => Promise<void>;
}

function createId(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 8)}`;
}

export function TemplateStudio({
  assets,
  editingTemplate,
  onCancelEdit,
  onSaveTemplate,
}: TemplateStudioProps) {
  const [name, setName] = useState(editingTemplate?.name ?? '');
  const [slug, setSlug] = useState(editingTemplate?.slug ?? '');
  const [description, setDescription] = useState(editingTemplate?.description ?? '');
  const [category, setCategory] = useState<PhotoCategory>(editingTemplate?.category ?? 'SINGLE');
  const [isActive, setIsActive] = useState(editingTemplate?.isActive ?? true);
  const [isDefault, setIsDefault] = useState(editingTemplate?.isDefault ?? false);
  const [sortOrder, setSortOrder] = useState(editingTemplate?.sortOrder ?? 1);
  const [layers, setLayers] = useState<CompositionLayer[]>(
    editingTemplate?.configuration.layers ?? []
  );
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(
    editingTemplate?.configuration.layers[0]?.id ?? null
  );
  const [previewBgUrl, setPreviewBgUrl] = useState<string>(SAMPLE_PHOTOS[0].url);
  const [saving, setSaving] = useState(false);
  const [showAssetPicker, setShowAssetPicker] = useState(false);

  const stageRef = useRef<HTMLDivElement>(null);
  const dragStateRef = useRef<{
    layerId: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  // Sync when editingTemplate changes
  React.useEffect(() => {
    if (editingTemplate) {
      setName(editingTemplate.name);
      setSlug(editingTemplate.slug);
      setDescription(editingTemplate.description);
      setCategory(editingTemplate.category);
      setIsActive(editingTemplate.isActive);
      setIsDefault(editingTemplate.isDefault);
      setSortOrder(editingTemplate.sortOrder);
      setLayers(editingTemplate.configuration.layers);
      setSelectedLayerId(editingTemplate.configuration.layers[0]?.id ?? null);
    }
  }, [editingTemplate]);

  const orderedLayersDesc = useMemo(
    () => [...layers].sort((a, b) => b.zIndex - a.zIndex),
    [layers]
  );

  const orderedLayersAsc = useMemo(
    () => [...layers].filter((l) => l.visible).sort((a, b) => a.zIndex - b.zIndex),
    [layers]
  );

  const selectedLayer = useMemo(
    () => layers.find((l) => l.id === selectedLayerId) ?? null,
    [layers, selectedLayerId]
  );

  const nextZIndex = () =>
    layers.length > 0 ? Math.max(...layers.map((l) => l.zIndex)) + 5 : 10;

  const updateLayer = (id: string, patch: Partial<CompositionLayer>) => {
    setLayers((prev) => prev.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  };

  const addFrameOrAssetLayer = (asset: AssetRecord) => {
    const isFrame = asset.category === 'FRAMES';
    const newLayer: CompositionLayer = {
      id: createId('frame'),
      type: asset.mimeType === 'image/svg+xml' ? 'SVG_GRAPHIC' : 'IMAGE_ASSET',
      name: asset.name,
      assetId: asset.id,
      source: asset.url,
      x: 50,
      y: 50,
      width: isFrame ? 100 : 28,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      zIndex: nextZIndex(),
    };
    setLayers((prev) => [...prev, newLayer]);
    setSelectedLayerId(newLayer.id);
    setShowAssetPicker(false);
  };

  const addTextLayer = () => {
    const newLayer: CompositionLayer = {
      id: createId('text'),
      type: 'TEXT',
      name: 'Text Layer',
      x: 50,
      y: 84,
      width: 82,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      zIndex: nextZIndex(),
      textStyle: {
        content: 'Your text here',
        role: 'headline',
        fontFamily: 'Noto Sans Ethiopic',
        fontSizePercent: 5.5,
        fontWeight: 700,
        color: '#FFFFFF',
        alignment: 'center',
        lineHeight: 1.25,
        shadow: true,
      },
    };
    setLayers((prev) => [...prev, newLayer]);
    setSelectedLayerId(newLayer.id);
  };

  const addScrimLayer = () => {
    const newLayer: CompositionLayer = {
      id: createId('scrim'),
      type: 'BACKGROUND_OVERLAY',
      name: 'Gradient Scrim',
      x: 50,
      y: 100,
      width: 100,
      height: 40,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      zIndex: 5,
      scrimStyle: {
        gradientDirection: 'bottom-up',
        color: '#123B32',
        maxOpacity: 0.78,
        coveragePercent: 40,
      },
    };
    setLayers((prev) => [...prev, newLayer]);
    setSelectedLayerId(newLayer.id);
  };

  const addDecorativeLayer = () => {
    const newLayer: CompositionLayer = {
      id: createId('decor'),
      type: 'DECORATIVE_OVERLAY',
      name: 'Gold Rule',
      x: 50,
      y: 78,
      width: 24,
      height: 2,
      rotation: 0,
      opacity: 0.9,
      visible: true,
      locked: false,
      zIndex: nextZIndex(),
      decorativeStyle: {
        motif: 'gold-rule',
        color: '#D6AE55',
        strokeWidth: 2,
      },
    };
    setLayers((prev) => [...prev, newLayer]);
    setSelectedLayerId(newLayer.id);
  };

  const duplicateLayer = (layer: CompositionLayer) => {
    const copy: CompositionLayer = {
      ...layer,
      id: createId(layer.type.toLowerCase()),
      name: `${layer.name} Copy`,
      x: Math.min(95, layer.x + 3),
      y: Math.min(95, layer.y + 3),
      zIndex: nextZIndex(),
    };
    setLayers((prev) => [...prev, copy]);
    setSelectedLayerId(copy.id);
  };

  const deleteLayer = (id: string) => {
    setLayers((prev) => prev.filter((l) => l.id !== id));
    if (selectedLayerId === id) {
      setSelectedLayerId(null);
    }
  };

  const moveLayerZ = (id: string, direction: 'up' | 'down') => {
    const sorted = [...layers].sort((a, b) => a.zIndex - b.zIndex);
    const idx = sorted.findIndex((l) => l.id === id);
    if (idx === -1) return;
    const swapIdx = direction === 'up' ? idx + 1 : idx - 1;
    if (swapIdx < 0 || swapIdx >= sorted.length) return;
    const currentZ = sorted[idx].zIndex;
    const targetZ = sorted[swapIdx].zIndex;
    setLayers((prev) =>
      prev.map((l) => {
        if (l.id === sorted[idx].id) return { ...l, zIndex: targetZ === currentZ ? targetZ + (direction === 'up' ? 1 : -1) : targetZ };
        if (l.id === sorted[swapIdx].id) return { ...l, zIndex: currentZ };
        return l;
      })
    );
  };

  const handlePointerDown = (e: React.PointerEvent, layer: CompositionLayer) => {
    e.stopPropagation();
    setSelectedLayerId(layer.id);
    if (layer.locked || layer.type === 'BACKGROUND_OVERLAY') return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragStateRef.current = {
      layerId: layer.id,
      startX: e.clientX,
      startY: e.clientY,
      origX: layer.x,
      origY: layer.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    const drag = dragStateRef.current;
    const stage = stageRef.current;
    if (!drag || !stage) return;
    const rect = stage.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const dxPct = ((e.clientX - drag.startX) / rect.width) * 100;
    const dyPct = ((e.clientY - drag.startY) / rect.height) * 100;
    updateLayer(drag.layerId, {
      x: Math.round(Math.max(0, Math.min(100, drag.origX + dxPct)) * 10) / 10,
      y: Math.round(Math.max(0, Math.min(100, drag.origY + dyPct)) * 10) / 10,
    });
  };

  const handlePointerUp = () => {
    dragStateRef.current = null;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !slug.trim()) return;
    setSaving(true);
    try {
      const headlineLayer = layers.find((l) => l.type === 'TEXT' && l.textStyle?.role === 'headline');
      const verseLayer = layers.find((l) => l.type === 'TEXT' && l.textStyle?.role === 'verse');
      const refLayer = layers.find((l) => l.type === 'TEXT' && l.textStyle?.role === 'reference');

      const configuration: TemplateConfiguration = {
        schemaVersion: 1,
        category,
        orientations: ['portrait', 'landscape', 'square'],
        palette: DEFAULT_PALETTE,
        safeArea: { top: 6, right: 6, bottom: 6, left: 6 },
        showBibleVerse: Boolean(verseLayer),
        defaultHeadline: headlineLayer?.textStyle?.content ?? '',
        defaultVerse: verseLayer?.textStyle?.content,
        defaultReference: refLayer?.textStyle?.content,
        layers,
      };

      await onSaveTemplate({
        id: editingTemplate?.id,
        name: name.trim(),
        slug: slug
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9-]+/g, '-'),
        description: description.trim() || `${name.trim()} template`,
        category,
        isActive,
        isDefault,
        sortOrder,
        configuration,
      });

      if (!editingTemplate) {
        setName('');
        setSlug('');
        setDescription('');
        setLayers([]);
        setSelectedLayerId(null);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-white rounded-2xl border border-[#E2DAC5] overflow-hidden"
    >
      {/* Studio Top Bar */}
      <div className="px-5 py-3.5 bg-[#123B32] text-[#F7F3E8] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-[#D6AE55]" />
          <h2 className="text-sm font-bold">
            {editingTemplate ? `Template Studio — Editing "${editingTemplate.name}"` : 'Template Studio (Photoshop Mode)'}
          </h2>
        </div>
        <div className="flex items-center gap-2">
          {editingTemplate && (
            <button
              type="button"
              onClick={onCancelEdit}
              className="px-3 py-1.5 rounded-lg border border-white/25 text-xs font-medium hover:bg-white/10"
            >
              New Template
            </button>
          )}
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#D6AE55] text-[#123B32] text-xs font-bold hover:bg-[#E2BE6E] disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'Saving...' : editingTemplate ? 'Save Changes' : 'Publish Template'}</span>
          </button>
        </div>
      </div>

      {/* Template Metadata Row */}
      <div className="p-4 border-b border-[#EFE9D8] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 bg-[#FAF8F2]">
        <input
          required
          value={name}
          onChange={(e) => {
            const val = e.target.value;
            setName(val);
            if (!editingTemplate && !slug) {
              setSlug(val.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''));
            }
          }}
          placeholder="Template Name"
          className="rounded-lg border border-[#D8D0BA] bg-white px-3 py-1.5 text-xs"
        />
        <input
          required
          value={slug}
          onChange={(e) => setSlug(e.target.value)}
          placeholder="template-slug"
          className="rounded-lg border border-[#D8D0BA] bg-white px-3 py-1.5 text-xs font-mono"
        />
        <input
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Short description"
          className="rounded-lg border border-[#D8D0BA] bg-white px-3 py-1.5 text-xs"
        />
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value as PhotoCategory)}
          className="rounded-lg border border-[#D8D0BA] bg-white px-2.5 py-1.5 text-xs"
        >
          <option value="SINGLE">Individual (SINGLE)</option>
          <option value="GROUP">Group (GROUP)</option>
        </select>
        <div className="flex items-center gap-3 text-xs">
          <label className="flex items-center gap-1.5">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="accent-[#123B32]"
            />
            <span>Active</span>
          </label>
          <label className="flex items-center gap-1.5">
            <input
              type="checkbox"
              checked={isDefault}
              onChange={(e) => setIsDefault(e.target.checked)}
              className="accent-[#123B32]"
            />
            <span>Default</span>
          </label>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[11px] text-[#5A615D]">Order:</span>
          <input
            type="number"
            value={sortOrder}
            onChange={(e) => setSortOrder(Number(e.target.value))}
            className="w-16 rounded-lg border border-[#D8D0BA] bg-white px-2 py-1 text-xs font-mono"
          />
        </div>
      </div>

      {/* Main Photoshop-like 3-Pane Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[540px]">
        {/* Left Tool Strip */}
        <div className="lg:col-span-2 border-b lg:border-b-0 lg:border-r border-[#EFE9D8] p-3 space-y-2 bg-[#FAF8F2]">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#5A615D] px-1">
            Add Layers
          </p>
          <button
            type="button"
            onClick={() => setShowAssetPicker((v) => !v)}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg bg-[#123B32] text-[#F7F3E8] text-xs font-semibold hover:bg-[#0D2B24]"
          >
            <Frame className="w-3.5 h-3.5 text-[#D6AE55]" />
            <span>+ Frame / Image</span>
          </button>
          <button
            type="button"
            onClick={addTextLayer}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg border border-[#D8D0BA] bg-white text-[#123B32] text-xs font-semibold hover:bg-[#F7F3E8]"
          >
            <Type className="w-3.5 h-3.5" />
            <span>+ Text Layer</span>
          </button>
          <button
            type="button"
            onClick={addScrimLayer}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg border border-[#D8D0BA] bg-white text-[#123B32] text-xs font-semibold hover:bg-[#F7F3E8]"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>+ Gradient Scrim</span>
          </button>
          <button
            type="button"
            onClick={addDecorativeLayer}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg border border-[#D8D0BA] bg-white text-[#123B32] text-xs font-semibold hover:bg-[#F7F3E8]"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>+ Divider Rule</span>
          </button>

          {showAssetPicker && (
            <div className="mt-2 p-2 rounded-xl border border-[#D8D0BA] bg-white space-y-1.5 max-h-56 overflow-auto">
              <p className="text-[11px] font-semibold text-[#123B32]">Pick Uploaded Frame / Asset:</p>
              {assets.length === 0 ? (
                <p className="text-[11px] text-[#5A615D]">No assets uploaded yet. Upload in Frames &amp; Assets tab.</p>
              ) : (
                assets.map((asset) => (
                  <button
                    key={asset.id}
                    type="button"
                    onClick={() => addFrameOrAssetLayer(asset)}
                    className="w-full flex items-center gap-2 p-1.5 rounded-lg hover:bg-[#F7F3E8] text-left"
                  >
                    <img
                      src={asset.url}
                      alt={asset.name}
                      className="w-7 h-7 object-contain bg-[#102620]/10 rounded shrink-0"
                    />
                    <span className="text-[11px] font-medium truncate">{asset.name}</span>
                  </button>
                ))
              )}
            </div>
          )}

          <div className="pt-3 border-t border-[#E5DEC9] space-y-1.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#5A615D] px-1">
              Preview Photo
            </p>
            {SAMPLE_PHOTOS.map((sp) => (
              <button
                key={sp.key}
                type="button"
                onClick={() => setPreviewBgUrl(sp.url)}
                className={`w-full text-left px-2.5 py-1.5 rounded-lg text-[11px] ${
                  previewBgUrl === sp.url
                    ? 'bg-[#123B32]/10 font-semibold text-[#123B32]'
                    : 'text-[#5A615D] hover:bg-white'
                }`}
              >
                {sp.label}
              </button>
            ))}
          </div>
        </div>

        {/* Center Interactive Canvas */}
        <div
          className="lg:col-span-6 bg-[#1B2220] p-4 flex items-center justify-center overflow-auto"
          onClick={() => setSelectedLayerId(null)}
        >
          <div
            ref={stageRef}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            className="relative max-h-[500px] max-w-full select-none overflow-hidden shadow-2xl ring-1 ring-white/15"
          >
            <img
              src={previewBgUrl}
              alt="Template Studio Preview"
              draggable={false}
              className="block max-h-[500px] w-auto object-contain pointer-events-none"
            />
            {orderedLayersAsc.map((layer) => {
              const isSelected = layer.id === selectedLayerId;

              if (layer.type === 'BACKGROUND_OVERLAY' && layer.scrimStyle) {
                const s = layer.scrimStyle;
                return (
                  <div
                    key={layer.id}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedLayerId(layer.id);
                    }}
                    style={{
                      position: 'absolute',
                      left: 0,
                      right: 0,
                      bottom: 0,
                      height: `${s.coveragePercent}%`,
                      zIndex: layer.zIndex,
                      opacity: s.maxOpacity * layer.opacity,
                      background:
                        s.gradientDirection === 'band-bottom'
                          ? s.color
                          : `linear-gradient(to top, ${s.color}, transparent)`,
                    }}
                    className={isSelected ? 'ring-2 ring-[#D6AE55] ring-inset' : ''}
                  />
                );
              }

              if ((layer.type === 'SVG_GRAPHIC' || layer.type === 'IMAGE_ASSET') && layer.source) {
                return (
                  <div
                    key={layer.id}
                    onPointerDown={(e) => handlePointerDown(e, layer)}
                    style={{
                      position: 'absolute',
                      left: `${layer.x}%`,
                      top: `${layer.y}%`,
                      width: `${layer.width}%`,
                      transform: `translate(-50%, ${
                        layer.anchor === 'bottom'
                          ? '-100%'
                          : layer.anchor === 'top'
                            ? '0%'
                            : '-50%'
                      }) rotate(${layer.rotation}deg)`,
                      opacity: layer.opacity,
                      zIndex: layer.zIndex,
                      cursor: layer.locked ? 'default' : 'move',
                    }}
                    className={isSelected ? 'ring-2 ring-[#D6AE55] rounded' : ''}
                  >
                    <img
                      src={layer.source}
                      alt={layer.name}
                      draggable={false}
                      className="w-full h-auto block pointer-events-none"
                    />
                  </div>
                );
              }

              if (layer.type === 'TEXT' && layer.textStyle) {
                const ts = layer.textStyle;
                const runs = splitTextIntoRuns(ts.content, ts.highlight?.phrase);
                return (
                  <div
                    key={layer.id}
                    onPointerDown={(e) => handlePointerDown(e, layer)}
                    style={{
                      position: 'absolute',
                      left: `${layer.x}%`,
                      top: `${layer.y}%`,
                      width: `${layer.width}%`,
                      transform: `translate(-50%, -50%) rotate(${layer.rotation}deg)`,
                      opacity: layer.opacity,
                      zIndex: layer.zIndex,
                      color: ts.color,
                      fontFamily: ts.fontFamily,
                      fontWeight: ts.fontWeight,
                      textAlign: ts.alignment,
                      fontSize: `${Math.max(12, ts.fontSizePercent * 3.8)}px`,
                      lineHeight: ts.lineHeight,
                      textShadow: ts.shadow ? '0 2px 10px rgba(0,0,0,0.6)' : 'none',
                      cursor: layer.locked ? 'default' : 'move',
                    }}
                    className={isSelected ? 'ring-2 ring-[#D6AE55] rounded px-1' : 'px-1'}
                  >
                    {runs.map((run, idx) =>
                      run.highlighted && ts.highlight ? (
                        <span
                          key={idx}
                          style={{
                            color: ts.highlight.color,
                            fontWeight: ts.highlight.fontWeight,
                            fontSize: `${ts.highlight.fontScale}em`,
                          }}
                        >
                          {run.text}
                        </span>
                      ) : (
                        <span key={idx}>{run.text}</span>
                      )
                    )}
                  </div>
                );
              }

              if (layer.type === 'DECORATIVE_OVERLAY' && layer.decorativeStyle) {
                return (
                  <div
                    key={layer.id}
                    onPointerDown={(e) => handlePointerDown(e, layer)}
                    style={{
                      position: 'absolute',
                      left: `${layer.x}%`,
                      top: `${layer.y}%`,
                      width: `${layer.width}%`,
                      height: `${Math.max(2, layer.decorativeStyle.strokeWidth ?? 2)}px`,
                      backgroundColor: layer.decorativeStyle.color,
                      transform: `translate(-50%, -50%) rotate(${layer.rotation}deg)`,
                      opacity: layer.opacity,
                      zIndex: layer.zIndex,
                      cursor: layer.locked ? 'default' : 'move',
                    }}
                    className={isSelected ? 'ring-2 ring-[#D6AE55]' : ''}
                  />
                );
              }

              return null;
            })}
          </div>
        </div>

        {/* Right Sidebar: Layers + Inspector */}
        <div className="lg:col-span-4 border-t lg:border-t-0 lg:border-l border-[#EFE9D8] flex flex-col bg-white">
          {/* Layers Stack */}
          <div className="p-3 border-b border-[#EFE9D8] space-y-2 max-h-60 overflow-auto">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#5A615D]">
              Layers ({layers.length})
            </p>
            {orderedLayersDesc.length === 0 ? (
              <p className="text-xs text-[#5A615D] py-3 text-center">
                Add a frame, text, or scrim layer from the left toolbar.
              </p>
            ) : (
              orderedLayersDesc.map((layer) => (
                <div
                  key={layer.id}
                  onClick={() => setSelectedLayerId(layer.id)}
                  className={`flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer ${
                    selectedLayerId === layer.id
                      ? 'border-[#123B32] bg-[#F7F3E8]'
                      : 'border-[#EFE9D8] hover:bg-[#FAF8F2]'
                  }`}
                >
                  <span className="truncate font-medium text-[#123B32]">{layer.name}</span>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        updateLayer(layer.id, { visible: !layer.visible });
                      }}
                      className="p-1 text-[#5A615D] hover:text-[#123B32]"
                      title="Toggle visibility"
                    >
                      {layer.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        updateLayer(layer.id, { locked: !layer.locked });
                      }}
                      className="p-1 text-[#5A615D] hover:text-[#123B32]"
                      title="Toggle lock"
                    >
                      {layer.locked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        moveLayerZ(layer.id, 'up');
                      }}
                      className="p-1 text-[#5A615D] hover:text-[#123B32]"
                      title="Bring forward"
                    >
                      <MoveUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        moveLayerZ(layer.id, 'down');
                      }}
                      className="p-1 text-[#5A615D] hover:text-[#123B32]"
                      title="Send backward"
                    >
                      <MoveDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        duplicateLayer(layer);
                      }}
                      className="p-1 text-[#5A615D] hover:text-[#123B32]"
                      title="Duplicate"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteLayer(layer.id);
                      }}
                      className="p-1 text-red-600 hover:text-red-800"
                      title="Delete"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Layer Properties Inspector */}
          <div className="p-3.5 space-y-3 flex-1 overflow-auto">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#5A615D]">
              Layer Properties
            </p>
            {!selectedLayer ? (
              <p className="text-xs text-[#5A615D]">Select a layer on the canvas or list to edit.</p>
            ) : (
              <div className="space-y-3 text-xs">
                <div>
                  <label className="block text-[11px] font-semibold text-[#3C4440] mb-1">
                    Layer Name
                  </label>
                  <input
                    value={selectedLayer.name}
                    onChange={(e) => updateLayer(selectedLayer.id, { name: e.target.value })}
                    className="w-full rounded-lg border border-[#D8D0BA] px-2.5 py-1.5 text-xs"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#3C4440] mb-1">
                      X ({selectedLayer.x}%)
                    </label>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={0.5}
                      value={selectedLayer.x}
                      onChange={(e) => updateLayer(selectedLayer.id, { x: Number(e.target.value) })}
                      className="w-full accent-[#123B32]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#3C4440] mb-1">
                      Y ({selectedLayer.y}%)
                    </label>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={0.5}
                      value={selectedLayer.y}
                      onChange={(e) => updateLayer(selectedLayer.id, { y: Number(e.target.value) })}
                      className="w-full accent-[#123B32]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#3C4440] mb-1">
                      Width ({selectedLayer.width}%)
                    </label>
                    <input
                      type="range"
                      min={5}
                      max={100}
                      step={1}
                      value={selectedLayer.width}
                      onChange={(e) => updateLayer(selectedLayer.id, { width: Number(e.target.value) })}
                      className="w-full accent-[#123B32]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#3C4440] mb-1">
                      Opacity ({Math.round(selectedLayer.opacity * 100)}%)
                    </label>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={selectedLayer.opacity}
                      onChange={(e) => updateLayer(selectedLayer.id, { opacity: Number(e.target.value) })}
                      className="w-full accent-[#123B32]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#3C4440] mb-1">
                    Rotation ({selectedLayer.rotation}°)
                  </label>
                  <input
                    type="range"
                    min={-180}
                    max={180}
                    step={1}
                    value={selectedLayer.rotation}
                    onChange={(e) => updateLayer(selectedLayer.id, { rotation: Number(e.target.value) })}
                    className="w-full accent-[#123B32]"
                  />
                </div>

                {selectedLayer.type === 'TEXT' && selectedLayer.textStyle && (
                  <div className="space-y-2 pt-2 border-t border-[#EFE9D8]">
                    <textarea
                      rows={2}
                      value={selectedLayer.textStyle.content}
                      onChange={(e) =>
                        updateLayer(selectedLayer.id, {
                          textStyle: { ...selectedLayer.textStyle!, content: e.target.value },
                        })
                      }
                      className="w-full rounded-lg border border-[#D8D0BA] px-2.5 py-1.5 text-xs"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="number"
                        min={1}
                        max={20}
                        step={0.5}
                        value={selectedLayer.textStyle.fontSizePercent}
                        onChange={(e) =>
                          updateLayer(selectedLayer.id, {
                            textStyle: {
                              ...selectedLayer.textStyle!,
                              fontSizePercent: Number(e.target.value),
                            },
                          })
                        }
                        className="rounded-lg border border-[#D8D0BA] px-2 py-1 text-xs"
                        title="Font size %"
                      />
                      <input
                        type="color"
                        value={selectedLayer.textStyle.color}
                        onChange={(e) =>
                          updateLayer(selectedLayer.id, {
                            textStyle: { ...selectedLayer.textStyle!, color: e.target.value },
                          })
                        }
                        className="w-full h-8 rounded border border-[#D8D0BA]"
                      />
                    </div>
                    <div className="grid grid-cols-3 gap-2 items-center">
                      <input
                        value={selectedLayer.textStyle.highlight?.phrase ?? ''}
                        onChange={(e) =>
                          updateLayer(selectedLayer.id, {
                            textStyle: {
                              ...selectedLayer.textStyle!,
                              highlight: e.target.value
                                ? {
                                    phrase: e.target.value,
                                    color: selectedLayer.textStyle!.highlight?.color ?? '#D6AE55',
                                    fontWeight: selectedLayer.textStyle!.highlight?.fontWeight ?? 700,
                                    fontScale: selectedLayer.textStyle!.highlight?.fontScale ?? 1.15,
                                  }
                                : undefined,
                            },
                          })
                        }
                        placeholder="Highlight phrase"
                        className="col-span-2 rounded-lg border border-[#D8D0BA] px-2 py-1 text-xs"
                      />
                      <input
                        type="color"
                        value={selectedLayer.textStyle.highlight?.color ?? '#D6AE55'}
                        onChange={(e) =>
                          updateLayer(selectedLayer.id, {
                            textStyle: {
                              ...selectedLayer.textStyle!,
                              highlight: {
                                phrase: selectedLayer.textStyle!.highlight?.phrase ?? '',
                                color: e.target.value,
                                fontWeight: selectedLayer.textStyle!.highlight?.fontWeight ?? 700,
                                fontScale: selectedLayer.textStyle!.highlight?.fontScale ?? 1.15,
                              },
                            },
                          })
                        }
                        title="Highlight color"
                        className="w-full h-8 rounded border border-[#D8D0BA]"
                      />
                    </div>
                  </div>
                )}

                {selectedLayer.type === 'BACKGROUND_OVERLAY' && selectedLayer.scrimStyle && (
                  <div className="space-y-2 pt-2 border-t border-[#EFE9D8]">
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="color"
                        value={selectedLayer.scrimStyle.color}
                        onChange={(e) =>
                          updateLayer(selectedLayer.id, {
                            scrimStyle: { ...selectedLayer.scrimStyle!, color: e.target.value },
                          })
                        }
                        className="w-full h-8 rounded border border-[#D8D0BA]"
                      />
                      <input
                        type="number"
                        min={10}
                        max={100}
                        value={selectedLayer.scrimStyle.coveragePercent}
                        onChange={(e) =>
                          updateLayer(selectedLayer.id, {
                            scrimStyle: {
                              ...selectedLayer.scrimStyle!,
                              coveragePercent: Number(e.target.value),
                            },
                          })
                        }
                        className="rounded-lg border border-[#D8D0BA] px-2 py-1 text-xs"
                        title="Coverage %"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </form>
  );
}

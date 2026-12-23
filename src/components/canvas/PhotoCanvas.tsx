import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ImagePlus, Lock, Upload, User, Users } from 'lucide-react';
import { SAMPLE_PHOTOS } from '../../shared/defaults.ts';
import type { CompositionLayer, PhotoCategory, UploadedPhotoInfo } from '../../shared/types.ts';
import { splitTextIntoRuns, wrapMultilineText } from '../../lib/image/composer-browser.ts';

interface PhotoCanvasProps {
  photo: UploadedPhotoInfo | null;
  category: PhotoCategory;
  onCategoryChange: (cat: PhotoCategory) => void;
  layers: CompositionLayer[];
  selectedLayerId?: string | null;
  onSelectLayer?: (id: string | null) => void;
  onUpdateLayer?: (id: string, patch: Partial<CompositionLayer>) => void;
  onUploadPhoto: (file: File) => Promise<void>;
  onSelectSamplePhoto: (sampleKey: string, category: PhotoCategory) => Promise<void>;
  uploadingPhoto: boolean;
}

export function PhotoCanvas({
  photo,
  category,
  onCategoryChange,
  layers,
  selectedLayerId,
  onSelectLayer,
  onUpdateLayer,
  onUploadPhoto,
  onSelectSamplePhoto,
  uploadingPhoto,
}: PhotoCanvasProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    layerId: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);
  const [stageWidth, setStageWidth] = useState(480);
  const [stageHeight, setStageHeight] = useState(640);

  useEffect(() => {
    const el = stageRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect.width > 0 && entry.contentRect.height > 0) {
          setStageWidth(entry.contentRect.width);
          setStageHeight(entry.contentRect.height);
        }
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [photo?.storageKey]);

  const handleFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await onUploadPhoto(file);
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith('image/')) {
      await onUploadPhoto(file);
    }
  };

  const orderedLayers = useMemo(
    () => [...layers].filter((l) => l.visible).sort((a, b) => a.zIndex - b.zIndex),
    [layers]
  );

  const minStageDim = Math.min(stageWidth, stageHeight);

  const renderScrimStyle = (layer: CompositionLayer): React.CSSProperties => {
    const s = layer.scrimStyle;
    if (!s) return {};
    const opacity = Math.max(0, Math.min(1, s.maxOpacity * layer.opacity));
    const hexToRgba = (hex: string, alpha: number) => {
      const clean = hex.replace('#', '');
      const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
      const r = parseInt(full.slice(0, 2), 16) || 18;
      const g = parseInt(full.slice(2, 4), 16) || 59;
      const b = parseInt(full.slice(4, 6), 16) || 50;
      return `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
    };

    if (s.gradientDirection === 'band-bottom') {
      return {
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        height: `${s.coveragePercent}%`,
        background: `linear-gradient(to bottom, ${hexToRgba(s.color, opacity * 0.92)}, ${hexToRgba(s.color, opacity)})`,
      };
    }
    if (s.gradientDirection === 'top-down') {
      return {
        position: 'absolute',
        left: 0,
        right: 0,
        top: 0,
        height: `${s.coveragePercent}%`,
        background: `linear-gradient(to bottom, ${hexToRgba(s.color, opacity)} 0%, ${hexToRgba(s.color, opacity * 0.45)} 60%, transparent 100%)`,
      };
    }
    if (s.gradientDirection === 'vignette') {
      return {
        position: 'absolute',
        inset: 0,
        background: `radial-gradient(circle, transparent 48%, ${hexToRgba(s.color, opacity)} 100%)`,
      };
    }
    return {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      height: `${s.coveragePercent}%`,
      background: `linear-gradient(to bottom, transparent 0%, ${hexToRgba(s.color, opacity * 0.48)} 42%, ${hexToRgba(s.color, opacity)} 100%)`,
    };
  };

  return (
    <div className="flex flex-col flex-1 min-w-0 bg-[#102620] relative overflow-hidden">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
        className="hidden"
        onChange={handleFilePick}
      />

      {/* Minimal Status Bar when photo is loaded */}
      {photo && (
        <div className="flex items-center justify-between gap-2 px-3 sm:px-6 py-2 bg-[#0B1D18] border-b border-white/10 text-xs text-[#E7E0CE]">
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 shrink-0">
            <Lock className="w-3.5 h-3.5 text-[#D6AE55] shrink-0" aria-hidden="true" />
            <span className="font-mono tabular-nums whitespace-nowrap">
              {photo.width}×{photo.height}
            </span>
            <span className="hidden sm:inline text-[#95A49E]">·</span>
            <span className="hidden sm:inline text-[#B9C5BF] whitespace-nowrap">
              Original Resolution Preserved
            </span>
          </div>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            aria-label="Change Photograph"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-white/10 hover:bg-white/15 text-[#F7F3E8] font-medium transition-colors whitespace-nowrap"
          >
            <ImagePlus className="w-3.5 h-3.5" />
            <span>Change Photo</span>
          </button>
        </div>
      )}

      {/* Main Viewport Area */}
      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={handleDrop}
        className="flex-1 flex flex-col items-center justify-center p-3 sm:p-6 overflow-auto min-h-[420px] sm:min-h-[540px]"
      >
        {!photo ? (
          <div className="w-full max-w-xl mx-auto bg-[#F7F3E8] text-[#242424] rounded-2xl border border-[#DED6C1] p-5 sm:p-8 shadow-xl">
            <div className="text-center max-w-md mx-auto">
              <div className="w-12 h-12 rounded-xl bg-[#123B32] text-[#D6AE55] flex items-center justify-center mx-auto mb-3.5">
                <Upload className="w-6 h-6" />
              </div>
              <h1 className="text-xl sm:text-2xl font-bold text-[#123B32] tracking-tight text-balance">
                ፎቶዎን ይጫኑ · Upload Your Photo
              </h1>
              <p className="mt-1.5 text-xs sm:text-sm text-[#5A615D] leading-relaxed">
                Select Single or Group and upload your photograph. Your frame is applied automatically at your exact original resolution.
              </p>
            </div>

            {/* Step 1: Select Single or Group */}
            <div className="mt-5">
              <div className="text-xs font-semibold text-[#5A615D] mb-2 text-center">
                1. Select Photo Type
              </div>
              <div
                role="group"
                aria-label="Select photo category"
                className="grid grid-cols-2 gap-2.5"
              >
                <button
                  type="button"
                  onClick={() => onCategoryChange('SINGLE')}
                  aria-pressed={category === 'SINGLE'}
                  className={`p-3.5 rounded-xl border text-left transition-all ${
                    category === 'SINGLE'
                      ? 'bg-[#123B32] text-[#F7F3E8] border-[#123B32] shadow-md ring-2 ring-[#D6AE55]/50'
                      : 'bg-white text-[#242424] border-[#DDD5BF] hover:border-[#123B32]/50'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <User
                      className={`w-4 h-4 shrink-0 ${
                        category === 'SINGLE' ? 'text-[#D6AE55]' : 'text-[#123B32]'
                      }`}
                    />
                    <span className="text-xs sm:text-sm font-semibold">Single Photo</span>
                  </div>
                  <div
                    className={`mt-1 text-sm sm:text-base font-bold ${
                      category === 'SINGLE' ? 'text-[#D6AE55]' : 'text-[#123B32]'
                    }`}
                  >
                    እኔም እገኛለዉ
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => onCategoryChange('GROUP')}
                  aria-pressed={category === 'GROUP'}
                  className={`p-3.5 rounded-xl border text-left transition-all ${
                    category === 'GROUP'
                      ? 'bg-[#123B32] text-[#F7F3E8] border-[#123B32] shadow-md ring-2 ring-[#D6AE55]/50'
                      : 'bg-white text-[#242424] border-[#DDD5BF] hover:border-[#123B32]/50'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <Users
                      className={`w-4 h-4 shrink-0 ${
                        category === 'GROUP' ? 'text-[#D6AE55]' : 'text-[#123B32]'
                      }`}
                    />
                    <span className="text-xs sm:text-sm font-semibold">Group Photo</span>
                  </div>
                  <div
                    className={`mt-1 text-sm sm:text-base font-bold ${
                      category === 'GROUP' ? 'text-[#D6AE55]' : 'text-[#123B32]'
                    }`}
                  >
                    እኛም እንገኛለን
                  </div>
                </button>
              </div>
            </div>

            {/* Step 2: Upload Photograph */}
            <div className="mt-5 text-center">
              <button
                type="button"
                disabled={uploadingPhoto}
                onClick={() => fileInputRef.current?.click()}
                className="w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-[#123B32] hover:bg-[#0D2B24] text-[#F7F3E8] text-sm font-semibold transition-colors disabled:opacity-60 shadow-sm"
              >
                <ImagePlus className="w-4 h-4 text-[#D6AE55]" />
                <span>
                  {uploadingPhoto
                    ? 'Uploading photograph…'
                    : '2. Upload Your Photograph (JPEG, PNG, WebP)'}
                </span>
              </button>
            </div>

            <div className="mt-6 pt-5 border-t border-[#E4DCC7]">
              <p className="text-xs font-medium text-[#5A615D] mb-2.5 text-center">
                Or preview with a sample photo
              </p>
              <div className="grid grid-cols-3 gap-2.5">
                {SAMPLE_PHOTOS.map((sample) => (
                  <button
                    key={sample.key}
                    type="button"
                    disabled={uploadingPhoto}
                    onClick={() => onSelectSamplePhoto(sample.key, sample.category)}
                    className="group text-left rounded-xl overflow-hidden border border-[#DCD4BF] bg-white hover:border-[#123B32] transition-all focus-visible:outline-2 focus-visible:outline-[#123B32]"
                  >
                    <div className="aspect-[4/3] w-full overflow-hidden bg-[#123B32]/10">
                      <img
                        src={sample.url}
                        alt={sample.label}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                      />
                    </div>
                    <div className="p-2">
                      <div className="text-xs font-semibold text-[#123B32] truncate">
                        {sample.label}
                      </div>
                      <div className="text-[11px] text-[#5A615D] mt-0.5 truncate">
                        {sample.category === 'SINGLE' ? 'እኔም እገኛለዉ' : 'እኛም እንገኛለን'}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center w-full gap-3.5">
            {/* Single vs Group Frame Toggle right above the framed photograph */}
            <div
              role="group"
              aria-label="Frame category"
              className="inline-flex items-center max-w-full p-1 rounded-xl bg-[#0B1D18] border border-white/15 shadow-sm"
            >
              <button
                type="button"
                onClick={() => onCategoryChange('SINGLE')}
                aria-pressed={category === 'SINGLE'}
                className={`inline-flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3.5 py-2 rounded-lg text-[11px] sm:text-xs font-semibold transition-all whitespace-nowrap ${
                  category === 'SINGLE'
                    ? 'bg-[#F7F3E8] text-[#123B32] shadow-sm'
                    : 'text-[#D6DFDA] hover:text-white'
                }`}
              >
                <User className="w-3.5 h-3.5 shrink-0" />
                <span>Single · እኔም እገኛለዉ</span>
              </button>
              <button
                type="button"
                onClick={() => onCategoryChange('GROUP')}
                aria-pressed={category === 'GROUP'}
                className={`inline-flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3.5 py-2 rounded-lg text-[11px] sm:text-xs font-semibold transition-all whitespace-nowrap ${
                  category === 'GROUP'
                    ? 'bg-[#F7F3E8] text-[#123B32] shadow-sm'
                    : 'text-[#D6DFDA] hover:text-white'
                }`}
              >
                <Users className="w-3.5 h-3.5 shrink-0" />
                <span>Group · እኛም እንገኛለን</span>
              </button>
            </div>

            <div className="flex items-center justify-center max-w-full">
              <div
                ref={stageRef}
                data-testid="composition-canvas"
                data-photo-width={photo.width}
                data-photo-height={photo.height}
                onClick={() => onSelectLayer?.(null)}
                onPointerMove={(e) => {
                  const drag = dragRef.current;
                  const stage = stageRef.current;
                  if (!drag || !stage || !onUpdateLayer) return;
                  const rect = stage.getBoundingClientRect();
                  if (!rect.width || !rect.height) return;
                  const dxPct = ((e.clientX - drag.startX) / rect.width) * 100;
                  const dyPct = ((e.clientY - drag.startY) / rect.height) * 100;
                  onUpdateLayer(drag.layerId, {
                    x: Math.round(Math.max(0, Math.min(100, drag.origX + dxPct)) * 10) / 10,
                    y: Math.round(Math.max(0, Math.min(100, drag.origY + dyPct)) * 10) / 10,
                  });
                }}
                onPointerUp={() => {
                  dragRef.current = null;
                }}
                style={
                  photo.height > photo.width
                    ? {
                        aspectRatio: `${photo.width} / ${photo.height}`,
                        height: 'min(64vh, 600px)',
                        maxWidth: '90vw',
                      }
                    : {
                        aspectRatio: `${photo.width} / ${photo.height}`,
                        width: 'min(92vw, 720px)',
                        maxHeight: '64vh',
                      }
                }
                className="relative select-none overflow-hidden rounded-lg shadow-2xl ring-1 ring-white/15 bg-[#0A1915]"
              >
                {/* Base Locked Original Photograph */}
                <img
                  src={photo.previewUrl}
                  alt="Uploaded photograph base layer"
                  referrerPolicy="no-referrer"
                  draggable={false}
                  className="w-full h-full object-cover block pointer-events-none select-none"
                />

                {/* Non-interactive Minimal Portrait Frame Layers */}
                {orderedLayers.map((layer) => {
                  if (layer.type === 'ORIGINAL_PHOTO') return null;

                  if (layer.type === 'BACKGROUND_OVERLAY') {
                    return (
                      <div
                        key={layer.id}
                        style={{
                          ...renderScrimStyle(layer),
                          zIndex: layer.zIndex,
                        }}
                        className="pointer-events-none"
                      />
                    );
                  }

                  if (layer.type === 'DECORATIVE_OVERLAY' && layer.decorativeStyle) {
                    const d = layer.decorativeStyle;
                    return (
                      <div
                        key={layer.id}
                        style={{
                          position: 'absolute',
                          left: `${layer.x}%`,
                          top: `${layer.y}%`,
                          width: `${layer.width}%`,
                          height: `${layer.height ?? 4}%`,
                          transform: `translate(-50%, -50%) rotate(${layer.rotation}deg)`,
                          opacity: layer.opacity,
                          zIndex: layer.zIndex,
                        }}
                        className="pointer-events-none"
                      >
                        {d.motif === 'minimal-corner-frame' ? (
                          <svg
                            viewBox="0 0 100 100"
                            preserveAspectRatio="none"
                            className="w-full h-full"
                          >
                            <path d="M 0 8 L 0 0 L 8 0" stroke={d.color} strokeWidth="0.6" fill="none" />
                            <path d="M 92 0 L 100 0 L 100 8" stroke={d.color} strokeWidth="0.6" fill="none" />
                            <path d="M 0 92 L 0 100 L 8 100" stroke={d.color} strokeWidth="0.6" fill="none" />
                            <path d="M 92 100 L 100 100 L 100 92" stroke={d.color} strokeWidth="0.6" fill="none" />
                          </svg>
                        ) : d.motif === 'accent-dot-rule' ? (
                          <div className="w-full h-full flex items-center justify-center gap-2">
                            <span className="flex-1 h-[1.5px]" style={{ backgroundColor: d.color }} />
                            <span
                              className="w-2 h-2 rotate-45 shrink-0"
                              style={{ backgroundColor: d.color }}
                            />
                            <span className="flex-1 h-[1.5px]" style={{ backgroundColor: d.color }} />
                          </div>
                        ) : (
                          <div className="w-full h-full flex items-center">
                            <span
                              className="w-full rounded-full"
                              style={{
                                height: `${Math.max(1.5, d.strokeWidth ?? 2)}px`,
                                backgroundColor: d.color,
                              }}
                            />
                          </div>
                        )}
                      </div>
                    );
                  }

                  if (layer.type === 'TEXT' && layer.textStyle) {
                    const ts = layer.textStyle;
                    const fontSizePx = Math.max(11, (ts.fontSizePercent / 100) * minStageDim);
                    const maxWidthPx = Math.max(80, (layer.width / 100) * stageWidth);
                    const lines = wrapMultilineText(
                      ts.content,
                      maxWidthPx,
                      fontSizePx,
                      ts.highlight?.phrase
                    );

                    return (
                      <div
                        key={layer.id}
                        data-testid={`canvas-text-${ts.role}`}
                        style={{
                          position: 'absolute',
                          left: `${layer.x}%`,
                          top: `${layer.y}%`,
                          width: `${layer.width}%`,
                          transform: `translate(-50%, -50%) rotate(${layer.rotation}deg)`,
                          opacity: layer.opacity,
                          zIndex: layer.zIndex,
                          fontFamily: `'${ts.fontFamily}', 'Noto Sans Ethiopic', sans-serif`,
                          fontSize: `${fontSizePx}px`,
                          fontWeight: ts.fontWeight,
                          color: ts.color,
                          textAlign: ts.alignment,
                          lineHeight: ts.lineHeight,
                          textShadow: ts.shadow ? '0 2px 6px rgba(0,0,0,0.62)' : 'none',
                        }}
                        className="px-1 py-0.5 pointer-events-none"
                      >
                        {lines.map((line, idx) => {
                          const runs = splitTextIntoRuns(line, ts.highlight?.phrase);
                          return (
                            <div key={idx}>
                              {runs.map((run, rIdx) =>
                                run.highlighted && ts.highlight ? (
                                  <span
                                    key={rIdx}
                                    data-testid="highlighted-phrase"
                                    style={{
                                      color: ts.highlight.color,
                                      fontWeight: ts.highlight.fontWeight,
                                      fontSize: `${fontSizePx * ts.highlight.fontScale}px`,
                                      textDecoration: ts.highlight.underlineColor
                                        ? 'underline'
                                        : undefined,
                                      textDecorationColor: ts.highlight.underlineColor,
                                      textUnderlineOffset: '3px',
                                      backgroundColor: ts.highlight.backgroundColor
                                        ? `${ts.highlight.backgroundColor}cc`
                                        : undefined,
                                      padding: ts.highlight.backgroundColor ? '0 4px' : undefined,
                                      borderRadius: ts.highlight.backgroundColor ? '4px' : undefined,
                                    }}
                                  >
                                    {run.text}
                                  </span>
                                ) : (
                                  <span key={rIdx}>{run.text}</span>
                                )
                              )}
                            </div>
                          );
                        })}
                      </div>
                    );
                  }

                  if ((layer.type === 'IMAGE_ASSET' || layer.type === 'SVG_GRAPHIC') && layer.source) {
                    const isSelected = selectedLayerId === layer.id;
                    return (
                      <div
                        key={layer.id}
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          onSelectLayer?.(layer.id);
                          if (layer.locked || !onUpdateLayer) return;
                          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                          dragRef.current = {
                            layerId: layer.id,
                            startX: e.clientX,
                            startY: e.clientY,
                            origX: layer.x,
                            origY: layer.y,
                          };
                        }}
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
                        className={
                          isSelected
                            ? 'ring-2 ring-[#D6AE55] rounded shadow-lg'
                            : 'hover:ring-1 hover:ring-white/40 rounded'
                        }
                      >
                        <img
                          src={layer.source}
                          alt={layer.name}
                          referrerPolicy="no-referrer"
                          draggable={false}
                          className="w-full h-auto block pointer-events-none select-none"
                        />
                      </div>
                    );
                  }

                  return null;
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  Copy,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Layers,
  Lock,
  Palette,
  Plus,
  Sliders,
  Trash2,
  Type,
  Unlock,
  User,
  Users,
} from 'lucide-react';
import { DEFAULT_PALETTE } from '../../shared/defaults.ts';
import type {
  CompositionLayer,
  EthiopicFontFamily,
  PhotoCategory,
  TemplateRecord,
  TextAlignment,
} from '../../shared/types.ts';

export type InspectorTab = 'design' | 'customize' | 'layers';

interface InspectorPanelProps {
  activeTab: InspectorTab;
  onTabChange: (tab: InspectorTab) => void;
  category: PhotoCategory;
  onCategoryChange: (cat: PhotoCategory) => void;
  templates: TemplateRecord[];
  selectedTemplateId: number | null;
  onSelectTemplate: (template: TemplateRecord) => void;
  layers: CompositionLayer[];
  selectedLayerId: string | null;
  onSelectLayer: (id: string | null) => void;
  onUpdateLayer: (id: string, patch: Partial<CompositionLayer>) => void;
  onDuplicateLayer: (id: string) => void;
  onDeleteLayer: (id: string) => void;
  onReorderLayer: (id: string, direction: 'forward' | 'backward') => void;
  onAddCustomText: () => void;
  photoLabel?: string;
}

const SWATCHES = [
  DEFAULT_PALETTE.ivory,
  DEFAULT_PALETTE.white,
  DEFAULT_PALETTE.accent,
  DEFAULT_PALETTE.primary,
  DEFAULT_PALETTE.charcoal,
];

export function InspectorPanel({
  activeTab,
  onTabChange,
  category,
  onCategoryChange,
  templates,
  selectedTemplateId,
  onSelectTemplate,
  layers,
  selectedLayerId,
  onSelectLayer,
  onUpdateLayer,
  onDuplicateLayer,
  onDeleteLayer,
  onReorderLayer,
  onAddCustomText,
  photoLabel,
}: InspectorPanelProps) {
  const categoryTemplates = templates.filter((t) => t.category === category);
  const selectedLayer = layers.find((l) => l.id === selectedLayerId) ?? null;
  const sortedLayersTopFirst = [...layers]
    .filter((l) => l.type !== 'ORIGINAL_PHOTO')
    .sort((a, b) => b.zIndex - a.zIndex);

  return (
    <aside
      aria-label="Composition inspector"
      className="w-full lg:w-[360px] shrink-0 bg-[#F7F3E8] border-t lg:border-t-0 lg:border-l border-[#DED6C1] flex flex-col"
    >
      {/* Inspector Tab Switcher */}
      <div
        role="tablist"
        aria-label="Editor panels"
        className="grid grid-cols-3 border-b border-[#DED6C1] bg-white"
      >
        {(
          [
            { id: 'design', label: 'Design', icon: Palette },
            { id: 'customize', label: 'Customize', icon: Sliders },
            { id: 'layers', label: `Layers (${sortedLayersTopFirst.length + 1})`, icon: Layers },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onTabChange(tab.id)}
              className={`min-h-[44px] flex items-center justify-center gap-1.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap ${
                active
                  ? 'border-[#123B32] text-[#123B32] bg-[#FAF7EF]'
                  : 'border-transparent text-[#5A615D] hover:text-[#123B32]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        {activeTab === 'design' && (
          <>
            {/* Photograph Category Selector */}
            <div>
              <h2 className="text-xs font-semibold text-[#5A615D] mb-2">
                Photograph Category
              </h2>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onCategoryChange('SINGLE')}
                  aria-pressed={category === 'SINGLE'}
                  className={`p-3 rounded-xl border text-left transition-all ${
                    category === 'SINGLE'
                      ? 'bg-[#123B32] text-[#F7F3E8] border-[#123B32] shadow-sm'
                      : 'bg-white text-[#242424] border-[#DDD5BF] hover:border-[#123B32]/50'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <User className={`w-4 h-4 ${category === 'SINGLE' ? 'text-[#D6AE55]' : 'text-[#123B32]'}`} />
                    <span className="text-xs font-semibold">Single Person</span>
                  </div>
                  <div
                    className={`mt-1.5 text-sm font-bold ${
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
                  className={`p-3 rounded-xl border text-left transition-all ${
                    category === 'GROUP'
                      ? 'bg-[#123B32] text-[#F7F3E8] border-[#123B32] shadow-sm'
                      : 'bg-white text-[#242424] border-[#DDD5BF] hover:border-[#123B32]/50'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <Users className={`w-4 h-4 ${category === 'GROUP' ? 'text-[#D6AE55]' : 'text-[#123B32]'}`} />
                    <span className="text-xs font-semibold">Group Photo</span>
                  </div>
                  <div
                    className={`mt-1.5 text-sm font-bold ${
                      category === 'GROUP' ? 'text-[#D6AE55]' : 'text-[#123B32]'
                    }`}
                  >
                    እኛም እንገኛለን
                  </div>
                </button>
              </div>
            </div>

            {/* Template Selector */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <h2 className="text-xs font-semibold text-[#5A615D]">
                  Templates · {category === 'SINGLE' ? 'Single Portrait' : 'Group Fellowship'}
                </h2>
                <span className="text-[11px] text-[#7A807C] tabular-nums">
                  {categoryTemplates.length} available
                </span>
              </div>

              <div className="space-y-2.5">
                {categoryTemplates.map((tpl) => {
                  const selected = tpl.id === selectedTemplateId;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => onSelectTemplate(tpl)}
                      aria-pressed={selected}
                      className={`w-full text-left rounded-xl border p-3 transition-all ${
                        selected
                          ? 'bg-white border-[#123B32] ring-1 ring-[#123B32]'
                          : 'bg-white/75 border-[#E2DAC5] hover:border-[#123B32]/45'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-[#123B32]">
                            {tpl.name}
                          </div>
                          <p className="mt-0.5 text-xs text-[#5A615D] leading-snug">
                            {tpl.description}
                          </p>
                        </div>
                        {/* Minimal visual swatch preview */}
                        <div
                          aria-hidden="true"
                          className="w-11 h-11 rounded-lg shrink-0 flex flex-col justify-end p-1.5 border border-[#DED6C1]"
                          style={{
                            background: `linear-gradient(160deg, ${tpl.configuration.palette.ivory} 0%, ${tpl.configuration.palette.primary} 100%)`,
                          }}
                        >
                          <span
                            className="block h-0.5 w-5 rounded-full mb-1"
                            style={{ backgroundColor: tpl.configuration.palette.accent }}
                          />
                          <span className="block h-1 w-7 rounded-full bg-white/90" />
                        </div>
                      </div>
                      <div className="mt-2 text-[11px] text-[#737A76] flex items-center gap-1.5">
                        <span>{tpl.category === 'SINGLE' ? 'Single Portrait' : 'Group'}</span>
                        <span aria-hidden="true">·</span>
                        <span>{tpl.configuration.showBibleVerse ? 'Includes Scripture' : 'Headline Only'}</span>
                        {tpl.isDefault && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-[#123B32] font-semibold">Default</span>
                          </>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        )}

        {activeTab === 'customize' && (
          <>
            {!selectedLayer ? (
              <div className="bg-white rounded-xl border border-[#E2DAC5] p-4 space-y-3">
                <p className="text-sm font-semibold text-[#123B32]">
                  Select a text or graphic layer
                </p>
                <p className="text-xs text-[#5A615D] leading-relaxed">
                  Tap any headline, scripture verse, or graphic asset directly on the photograph—or pick one below to customize its wording, font, color, or position.
                </p>

                <div className="space-y-1.5 pt-1">
                  {layers
                    .filter((l) => l.type === 'TEXT')
                    .map((tl) => (
                      <button
                        key={tl.id}
                        type="button"
                        onClick={() => onSelectLayer(tl.id)}
                        className="w-full flex items-center justify-between px-3 py-2.5 rounded-lg border border-[#E4DCC7] hover:border-[#123B32] bg-[#FAF8F2] text-left transition-colors"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <Type className="w-3.5 h-3.5 text-[#123B32] shrink-0" />
                          <span className="text-xs font-medium text-[#242424] truncate">
                            {tl.name}
                          </span>
                        </div>
                        <span className="text-[11px] text-[#5A615D] shrink-0">Edit</span>
                      </button>
                    ))}
                </div>

                <button
                  type="button"
                  onClick={onAddCustomText}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg border border-dashed border-[#123B32]/50 text-xs font-semibold text-[#123B32] hover:bg-[#EFE9D8] transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Custom Text Layer</span>
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#E2DAC5]">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[#123B32] truncate">
                      {selectedLayer.name}
                    </div>
                    <div className="text-[11px] text-[#5A615D]">
                      {selectedLayer.type.replace('_', ' ')}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onDuplicateLayer(selectedLayer.id)}
                      aria-label="Duplicate selected layer"
                      className="min-w-[34px] min-h-[34px] inline-flex items-center justify-center rounded-lg border border-[#DDD5BF] bg-white hover:bg-[#EFE9D8] text-[#123B32]"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateLayer(selectedLayer.id, { locked: !selectedLayer.locked })
                      }
                      aria-label={selectedLayer.locked ? 'Unlock layer' : 'Lock layer'}
                      className="min-w-[34px] min-h-[34px] inline-flex items-center justify-center rounded-lg border border-[#DDD5BF] bg-white hover:bg-[#EFE9D8] text-[#123B32]"
                    >
                      {selectedLayer.locked ? (
                        <Lock className="w-3.5 h-3.5 text-[#D6AE55]" />
                      ) : (
                        <Unlock className="w-3.5 h-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteLayer(selectedLayer.id)}
                      aria-label="Delete selected layer"
                      className="min-w-[34px] min-h-[34px] inline-flex items-center justify-center rounded-lg border border-red-200 bg-white hover:bg-red-50 text-red-700"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Contextual TEXT controls */}
                {selectedLayer.type === 'TEXT' && selectedLayer.textStyle && (
                  <div className="space-y-3.5">
                    <div>
                      <label
                        htmlFor="layer-text-content"
                        className="block text-xs font-semibold text-[#3C4440] mb-1"
                      >
                        Amharic / Text Content
                      </label>
                      <textarea
                        id="layer-text-content"
                        rows={selectedLayer.textStyle.role === 'verse' ? 3 : 2}
                        value={selectedLayer.textStyle.content}
                        onChange={(e) =>
                          onUpdateLayer(selectedLayer.id, {
                            textStyle: {
                              ...selectedLayer.textStyle!,
                              content: e.target.value,
                            },
                          })
                        }
                        className="w-full rounded-lg border border-[#D8D0BA] bg-white px-3 py-2 text-sm text-[#242424] focus:outline-none focus:border-[#123B32]"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label
                          htmlFor="layer-font-family"
                          className="block text-xs font-semibold text-[#3C4440] mb-1"
                        >
                          Ethiopic Font
                        </label>
                        <select
                          id="layer-font-family"
                          value={selectedLayer.textStyle.fontFamily}
                          onChange={(e) =>
                            onUpdateLayer(selectedLayer.id, {
                              textStyle: {
                                ...selectedLayer.textStyle!,
                                fontFamily: e.target.value as EthiopicFontFamily,
                              },
                            })
                          }
                          className="w-full rounded-lg border border-[#D8D0BA] bg-white px-2.5 py-2 text-xs text-[#242424]"
                        >
                          <option value="Noto Sans Ethiopic">Noto Sans Ethiopic</option>
                          <option value="Noto Serif Ethiopic">Noto Serif Ethiopic</option>
                        </select>
                      </div>

                      <div>
                        <span className="block text-xs font-semibold text-[#3C4440] mb-1">
                          Weight & Align
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateLayer(selectedLayer.id, {
                                textStyle: {
                                  ...selectedLayer.textStyle!,
                                  fontWeight:
                                    selectedLayer.textStyle!.fontWeight === 700 ? 400 : 700,
                                },
                              })
                            }
                            aria-pressed={selectedLayer.textStyle.fontWeight === 700}
                            className={`px-2.5 py-2 rounded-lg text-xs font-bold border ${
                              selectedLayer.textStyle.fontWeight === 700
                                ? 'bg-[#123B32] text-[#F7F3E8] border-[#123B32]'
                                : 'bg-white text-[#242424] border-[#D8D0BA]'
                            }`}
                          >
                            B
                          </button>
                          {(
                            [
                              { val: 'left', icon: AlignLeft },
                              { val: 'center', icon: AlignCenter },
                              { val: 'right', icon: AlignRight },
                            ] as const
                          ).map(({ val, icon: Icon }) => (
                            <button
                              key={val}
                              type="button"
                              aria-label={`Align ${val}`}
                              onClick={() =>
                                onUpdateLayer(selectedLayer.id, {
                                  textStyle: {
                                    ...selectedLayer.textStyle!,
                                    alignment: val as TextAlignment,
                                  },
                                })
                              }
                              className={`flex-1 py-2 rounded-lg border flex items-center justify-center ${
                                selectedLayer.textStyle!.alignment === val
                                  ? 'bg-[#123B32] text-[#F7F3E8] border-[#123B32]'
                                  : 'bg-white text-[#242424] border-[#D8D0BA]'
                              }`}
                            >
                              <Icon className="w-3.5 h-3.5" />
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Font size & line height */}
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <div className="flex justify-between text-xs mb-1">
                          <label htmlFor="text-size-range" className="font-semibold text-[#3C4440]">
                            Size
                          </label>
                          <span className="font-mono tabular-nums text-[#5A615D]">
                            {selectedLayer.textStyle.fontSizePercent.toFixed(1)}%
                          </span>
                        </div>
                        <input
                          id="text-size-range"
                          type="range"
                          min={1.8}
                          max={12}
                          step={0.1}
                          value={selectedLayer.textStyle.fontSizePercent}
                          onChange={(e) =>
                            onUpdateLayer(selectedLayer.id, {
                              textStyle: {
                                ...selectedLayer.textStyle!,
                                fontSizePercent: Number(e.target.value),
                              },
                            })
                          }
                          className="w-full accent-[#123B32]"
                        />
                      </div>

                      <div>
                        <div className="flex justify-between text-xs mb-1">
                          <label htmlFor="text-leading-range" className="font-semibold text-[#3C4440]">
                            Line Height
                          </label>
                          <span className="font-mono tabular-nums text-[#5A615D]">
                            {selectedLayer.textStyle.lineHeight.toFixed(2)}
                          </span>
                        </div>
                        <input
                          id="text-leading-range"
                          type="range"
                          min={1.05}
                          max={2.0}
                          step={0.05}
                          value={selectedLayer.textStyle.lineHeight}
                          onChange={(e) =>
                            onUpdateLayer(selectedLayer.id, {
                              textStyle: {
                                ...selectedLayer.textStyle!,
                                lineHeight: Number(e.target.value),
                              },
                            })
                          }
                          className="w-full accent-[#123B32]"
                        />
                      </div>
                    </div>

                    {/* Text Color */}
                    <div>
                      <span className="block text-xs font-semibold text-[#3C4440] mb-1.5">
                        Text Color
                      </span>
                      <div className="flex items-center gap-2">
                        {SWATCHES.map((hex) => (
                          <button
                            key={hex}
                            type="button"
                            aria-label={`Set text color ${hex}`}
                            onClick={() =>
                              onUpdateLayer(selectedLayer.id, {
                                textStyle: { ...selectedLayer.textStyle!, color: hex },
                              })
                            }
                            style={{ backgroundColor: hex }}
                            className={`w-7 h-7 rounded-full border ${
                              selectedLayer.textStyle!.color.toLowerCase() === hex.toLowerCase()
                                ? 'ring-2 ring-[#123B32] ring-offset-2 border-[#123B32]'
                                : 'border-[#CFC7B2]'
                            }`}
                          />
                        ))}
                        <input
                          type="color"
                          aria-label="Custom text color"
                          value={selectedLayer.textStyle.color}
                          onChange={(e) =>
                            onUpdateLayer(selectedLayer.id, {
                              textStyle: { ...selectedLayer.textStyle!, color: e.target.value },
                            })
                          }
                          className="w-7 h-7 rounded cursor-pointer border border-[#CFC7B2] bg-white p-0.5"
                        />
                      </div>
                    </div>

                    {/* Specialized Highlight Phrase Section (e.g. ብቻውን መራው) */}
                    {selectedLayer.textStyle.highlight && (
                      <div className="p-3 rounded-xl bg-white border border-[#E2DAC5] space-y-2.5">
                        <div className="text-xs font-semibold text-[#123B32]">
                          Phrase Highlight Styling
                        </div>
                        <div>
                          <label
                            htmlFor="highlight-phrase-input"
                            className="block text-[11px] text-[#5A615D] mb-1"
                          >
                            Highlighted Phrase
                          </label>
                          <input
                            id="highlight-phrase-input"
                            type="text"
                            value={selectedLayer.textStyle.highlight.phrase}
                            onChange={(e) =>
                              onUpdateLayer(selectedLayer.id, {
                                textStyle: {
                                  ...selectedLayer.textStyle!,
                                  highlight: {
                                    ...selectedLayer.textStyle!.highlight!,
                                    phrase: e.target.value,
                                  },
                                },
                              })
                            }
                            className="w-full rounded-lg border border-[#D8D0BA] px-2.5 py-1.5 text-xs text-[#242424]"
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-2.5 items-center">
                          <div>
                            <label
                              htmlFor="highlight-color-input"
                              className="block text-[11px] text-[#5A615D] mb-1"
                            >
                              Emphasis Color
                            </label>
                            <div className="flex items-center gap-2">
                              <input
                                id="highlight-color-input"
                                type="color"
                                value={selectedLayer.textStyle.highlight.color}
                                onChange={(e) =>
                                  onUpdateLayer(selectedLayer.id, {
                                    textStyle: {
                                      ...selectedLayer.textStyle!,
                                      highlight: {
                                        ...selectedLayer.textStyle!.highlight!,
                                        color: e.target.value,
                                      },
                                    },
                                  })
                                }
                                className="w-7 h-7 rounded border border-[#CFC7B2]"
                              />
                              <span className="font-mono text-[11px] text-[#5A615D]">
                                {selectedLayer.textStyle.highlight.color}
                              </span>
                            </div>
                          </div>
                          <div>
                            <div className="flex justify-between text-[11px] text-[#5A615D] mb-1">
                              <label htmlFor="highlight-scale">Scale</label>
                              <span className="font-mono tabular-nums">
                                {Math.round(selectedLayer.textStyle.highlight.fontScale * 100)}%
                              </span>
                            </div>
                            <input
                              id="highlight-scale"
                              type="range"
                              min={1.0}
                              max={1.4}
                              step={0.02}
                              value={selectedLayer.textStyle.highlight.fontScale}
                              onChange={(e) =>
                                onUpdateLayer(selectedLayer.id, {
                                  textStyle: {
                                    ...selectedLayer.textStyle!,
                                    highlight: {
                                      ...selectedLayer.textStyle!.highlight!,
                                      fontScale: Number(e.target.value),
                                    },
                                  },
                                })
                              }
                              className="w-full accent-[#D6AE55]"
                            />
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Contextual Graphic / Position / Rotation / Opacity controls */}
                <div className="space-y-3 pt-1">
                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <label htmlFor="layer-width-range" className="font-semibold text-[#3C4440]">
                        {selectedLayer.type === 'TEXT' ? 'Text Box Width' : 'Graphic Size'}
                      </label>
                      <span className="font-mono tabular-nums text-[#5A615D]">
                        {Math.round(selectedLayer.width)}%
                      </span>
                    </div>
                    <input
                      id="layer-width-range"
                      type="range"
                      min={6}
                      max={96}
                      step={1}
                      value={selectedLayer.width}
                      onChange={(e) =>
                        onUpdateLayer(selectedLayer.id, { width: Number(e.target.value) })
                      }
                      className="w-full accent-[#123B32]"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <div className="flex justify-between text-xs mb-1">
                        <label htmlFor="layer-x-range" className="font-semibold text-[#3C4440]">
                          Horizontal X
                        </label>
                        <span className="font-mono tabular-nums text-[#5A615D]">
                          {Math.round(selectedLayer.x)}%
                        </span>
                      </div>
                      <input
                        id="layer-x-range"
                        type="range"
                        min={5}
                        max={95}
                        step={1}
                        value={selectedLayer.x}
                        onChange={(e) =>
                          onUpdateLayer(selectedLayer.id, { x: Number(e.target.value) })
                        }
                        className="w-full accent-[#123B32]"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between text-xs mb-1">
                        <label htmlFor="layer-y-range" className="font-semibold text-[#3C4440]">
                          Vertical Y
                        </label>
                        <span className="font-mono tabular-nums text-[#5A615D]">
                          {Math.round(selectedLayer.y)}%
                        </span>
                      </div>
                      <input
                        id="layer-y-range"
                        type="range"
                        min={5}
                        max={96}
                        step={1}
                        value={selectedLayer.y}
                        onChange={(e) =>
                          onUpdateLayer(selectedLayer.id, { y: Number(e.target.value) })
                        }
                        className="w-full accent-[#123B32]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <div className="flex justify-between text-xs mb-1">
                        <label htmlFor="layer-opacity-range" className="font-semibold text-[#3C4440]">
                          Opacity
                        </label>
                        <span className="font-mono tabular-nums text-[#5A615D]">
                          {Math.round(selectedLayer.opacity * 100)}%
                        </span>
                      </div>
                      <input
                        id="layer-opacity-range"
                        type="range"
                        min={0.1}
                        max={1}
                        step={0.02}
                        value={selectedLayer.opacity}
                        onChange={(e) =>
                          onUpdateLayer(selectedLayer.id, { opacity: Number(e.target.value) })
                        }
                        className="w-full accent-[#123B32]"
                      />
                    </div>

                    <div>
                      <div className="flex justify-between text-xs mb-1">
                        <label htmlFor="layer-rot-range" className="font-semibold text-[#3C4440]">
                          Rotation
                        </label>
                        <span className="font-mono tabular-nums text-[#5A615D]">
                          {Math.round(selectedLayer.rotation)}°
                        </span>
                      </div>
                      <input
                        id="layer-rot-range"
                        type="range"
                        min={-180}
                        max={180}
                        step={1}
                        value={selectedLayer.rotation}
                        onChange={(e) =>
                          onUpdateLayer(selectedLayer.id, { rotation: Number(e.target.value) })
                        }
                        className="w-full accent-[#123B32]"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}
          </>
        )}

        {activeTab === 'layers' && (
          <div className="space-y-2">
            <div className="flex items-center justify-between mb-1">
              <h2 className="text-xs font-semibold text-[#5A615D]">Layer Stack</h2>
              <button
                type="button"
                onClick={onAddCustomText}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#123B32] hover:underline"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Text</span>
              </button>
            </div>

            {sortedLayersTopFirst.map((layer) => {
              const selected = layer.id === selectedLayerId;
              return (
                <div
                  key={layer.id}
                  className={`flex items-center gap-2 p-2 rounded-xl border transition-colors ${
                    selected
                      ? 'bg-white border-[#123B32]'
                      : 'bg-white/75 border-[#E2DAC5] hover:border-[#123B32]/40'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      onSelectLayer(layer.id);
                      onTabChange('customize');
                    }}
                    className="flex items-center gap-2.5 flex-1 min-w-0 text-left"
                  >
                    {layer.source ? (
                      <div className="w-8 h-8 rounded-md transparency-checker p-1 flex items-center justify-center shrink-0">
                        <img
                          src={layer.source}
                          alt={layer.name}
                          referrerPolicy="no-referrer"
                          className="max-w-full max-h-full object-contain"
                        />
                      </div>
                    ) : (
                      <div className="w-8 h-8 rounded-md bg-[#EFE9D8] text-[#123B32] flex items-center justify-center shrink-0">
                        <Type className="w-3.5 h-3.5" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#242424] truncate">
                        {layer.name}
                      </div>
                      <div className="text-[10px] text-[#6E7571]">
                        {layer.type.replace('_', ' ')}
                      </div>
                    </div>
                  </button>

                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onReorderLayer(layer.id, 'forward')}
                      aria-label={`Bring ${layer.name} forward`}
                      className="p-1.5 rounded hover:bg-[#EFE9D8] text-[#5A615D]"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onReorderLayer(layer.id, 'backward')}
                      aria-label={`Send ${layer.name} backward`}
                      className="p-1.5 rounded hover:bg-[#EFE9D8] text-[#5A615D]"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateLayer(layer.id, { visible: !layer.visible })}
                      aria-label={layer.visible ? `Hide ${layer.name}` : `Show ${layer.name}`}
                      className="p-1.5 rounded hover:bg-[#EFE9D8] text-[#123B32]"
                    >
                      {layer.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5 text-[#9AA09D]" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateLayer(layer.id, { locked: !layer.locked })}
                      aria-label={layer.locked ? `Unlock ${layer.name}` : `Lock ${layer.name}`}
                      className="p-1.5 rounded hover:bg-[#EFE9D8] text-[#123B32]"
                    >
                      {layer.locked ? <Lock className="w-3.5 h-3.5 text-[#D6AE55]" /> : <Unlock className="w-3.5 h-3.5 text-[#7A807C]" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteLayer(layer.id)}
                      aria-label={`Delete ${layer.name}`}
                      className="p-1.5 rounded hover:bg-red-50 text-red-700"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}

            {/* Locked Base Photograph Layer */}
            <div className="flex items-center justify-between p-2.5 rounded-xl border border-[#DDD5BF] bg-[#EFE9D8]/80">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-md bg-[#123B32] text-[#D6AE55] flex items-center justify-center shrink-0">
                  <ImageIcon className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#123B32] truncate">
                    {photoLabel || 'Original Photograph'}
                  </div>
                  <div className="text-[10px] text-[#5A615D]">
                    Base Layer · Locked to preserve proportions
                  </div>
                </div>
              </div>
              <Lock className="w-3.5 h-3.5 text-[#123B32] shrink-0 mr-1" aria-label="Base photo locked" />
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}

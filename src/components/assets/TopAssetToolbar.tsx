import React, { useRef, useState } from 'react';
import { Plus, Upload, Loader2, Check } from 'lucide-react';
import { ASSET_CATEGORY_LABELS } from '../../shared/defaults.ts';
import type { AssetCategory, AssetRecord } from '../../shared/types.ts';

interface TopAssetToolbarProps {
  assets: AssetRecord[];
  loading: boolean;
  activeCategory: 'ALL' | AssetCategory;
  onCategoryChange: (cat: 'ALL' | AssetCategory) => void;
  onAddAsset: (asset: AssetRecord) => void;
  onUploadAsset: (file: File, category: AssetCategory) => Promise<void>;
  addedAssetIds: Set<number>;
  disabled?: boolean;
}

const CATEGORIES: Array<'ALL' | AssetCategory> = [
  'ALL',
  'FRAMES',
  'CHURCH_LOGOS',
  'FELLOWSHIP_LOGOS',
  'CHRISTIAN_SYMBOLS',
  'DECORATIVE_ELEMENTS',
  'ILLUSTRATIONS',
  'CAMPAIGN_GRAPHICS',
];

export function TopAssetToolbar({
  assets,
  loading,
  activeCategory,
  onCategoryChange,
  onAddAsset,
  onUploadAsset,
  addedAssetIds,
  disabled,
}: TopAssetToolbarProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const filteredAssets =
    activeCategory === 'ALL'
      ? assets
      : assets.filter((a) => a.category === activeCategory);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadError(null);
    setUploading(true);
    try {
      const targetCat: AssetCategory =
        activeCategory === 'ALL' ? 'FRAMES' : activeCategory;
      await onUploadAsset(file, targetCat);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Asset upload failed.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <section
      aria-label="Graphic asset library"
      className="bg-white border-b border-[#E3DBC7]"
    >
      <div className="max-w-[1440px] mx-auto px-3 sm:px-6 py-2">
        {/* Category filter bar + Upload Logo button */}
        <div className="flex items-center justify-between gap-2 mb-2">
          <div
            role="tablist"
            aria-label="Asset categories"
            className="flex items-center gap-1 overflow-x-auto no-scrollbar py-0.5"
          >
            {CATEGORIES.map((cat) => {
              const selected = activeCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => onCategoryChange(cat)}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    selected
                      ? 'bg-[#123B32] text-[#F7F3E8]'
                      : 'text-[#4F5753] hover:bg-[#F2ECE0] hover:text-[#123B32]'
                  }`}
                >
                  {ASSET_CATEGORY_LABELS[cat].en}
                </button>
              );
            })}
          </div>

          <div className="shrink-0">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/svg+xml,image/webp,.png,.svg,.webp"
              className="hidden"
              onChange={handleFileChange}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              aria-label="Upload custom logo or graphic asset"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#123B32] bg-[#F7F3E8] hover:bg-[#EAE3D0] border border-[#D7CEB7] rounded-md transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              {uploading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Upload className="w-3.5 h-3.5" />
              )}
              <span>Add Logo</span>
            </button>
          </div>
        </div>

        {uploadError && (
          <p role="alert" className="text-xs text-red-700 mb-1.5">
            {uploadError}
          </p>
        )}

        {/* Horizontally scrollable transparent-preview asset thumbnails */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          {loading ? (
            Array.from({ length: 8 }).map((_, idx) => (
              <div
                key={idx}
                className="w-16 h-14 rounded-lg bg-[#EFE9D8] animate-pulse shrink-0"
              />
            ))
          ) : filteredAssets.length === 0 ? (
            <div className="flex items-center gap-3 py-2 px-1 text-xs text-[#5A615D]">
              <span>No graphics in this category yet.</span>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="font-semibold text-[#123B32] underline underline-offset-2"
              >
                Upload PNG or SVG
              </button>
            </div>
          ) : (
            filteredAssets.map((asset) => {
              const isOnCanvas = addedAssetIds.has(asset.id);
              return (
                <button
                  key={asset.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => onAddAsset(asset)}
                  title={`Add ${asset.name} to photo`}
                  aria-label={`Add ${asset.name}`}
                  className={`group relative flex flex-col items-center justify-center w-[74px] shrink-0 rounded-lg border p-1 transition-all focus-visible:outline-2 focus-visible:outline-[#123B32] ${
                    isOnCanvas
                      ? 'border-[#D6AE55] bg-[#FAF6EB] ring-1 ring-[#D6AE55]/50'
                      : 'border-[#E5DEC9] bg-[#FCFBF7] hover:border-[#123B32]/50'
                  } ${disabled ? 'opacity-55 cursor-not-allowed' : 'cursor-pointer active:scale-95'}`}
                >
                  <div className="relative w-full h-9 rounded-[5px] transparency-checker flex items-center justify-center overflow-hidden p-1">
                    <img
                      src={asset.url}
                      alt={asset.name}
                      referrerPolicy="no-referrer"
                      className="max-w-full max-h-full object-contain pointer-events-none select-none"
                    />
                    <span
                      aria-hidden="true"
                      className={`absolute top-0.5 right-0.5 w-4 h-4 rounded-full flex items-center justify-center text-[10px] transition-opacity ${
                        isOnCanvas
                          ? 'bg-[#D6AE55] text-[#123B32] opacity-100'
                          : 'bg-[#123B32]/85 text-[#F7F3E8] opacity-0 group-hover:opacity-100'
                      }`}
                    >
                      {isOnCanvas ? <Check className="w-2.5 h-2.5" /> : <Plus className="w-2.5 h-2.5" />}
                    </span>
                  </div>
                  <span className="mt-1 text-[10px] leading-tight text-[#242424] font-medium truncate w-full text-center">
                    {asset.name}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </section>
  );
}

import type { AssetRecord, CompositionLayer } from '../../shared/types.ts';

export interface HistoryState {
  past: CompositionLayer[][];
  present: CompositionLayer[];
  future: CompositionLayer[][];
}

const MAX_HISTORY = 50;

export function cloneLayers(layers: CompositionLayer[]): CompositionLayer[] {
  return layers.map((layer) => ({
    ...layer,
    textStyle: layer.textStyle
      ? {
          ...layer.textStyle,
          highlight: layer.textStyle.highlight ? { ...layer.textStyle.highlight } : undefined,
        }
      : undefined,
    scrimStyle: layer.scrimStyle ? { ...layer.scrimStyle } : undefined,
    decorativeStyle: layer.decorativeStyle ? { ...layer.decorativeStyle } : undefined,
  }));
}

export function createInitialHistory(layers: CompositionLayer[]): HistoryState {
  return {
    past: [],
    present: cloneLayers(layers),
    future: [],
  };
}

export function commitLayers(state: HistoryState, nextLayers: CompositionLayer[]): HistoryState {
  const nextPast = [...state.past, cloneLayers(state.present)];
  if (nextPast.length > MAX_HISTORY) {
    nextPast.shift();
  }
  return {
    past: nextPast,
    present: cloneLayers(nextLayers),
    future: [],
  };
}

export function replacePresentWithoutHistory(
  state: HistoryState,
  nextLayers: CompositionLayer[]
): HistoryState {
  return {
    ...state,
    present: cloneLayers(nextLayers),
  };
}

export function undoHistory(state: HistoryState): HistoryState {
  if (state.past.length === 0) return state;
  const previous = state.past[state.past.length - 1];
  return {
    past: state.past.slice(0, -1),
    present: cloneLayers(previous),
    future: [cloneLayers(state.present), ...state.future].slice(0, MAX_HISTORY),
  };
}

export function redoHistory(state: HistoryState): HistoryState {
  if (state.future.length === 0) return state;
  const next = state.future[0];
  return {
    past: [...state.past, cloneLayers(state.present)].slice(-MAX_HISTORY),
    present: cloneLayers(next),
    future: state.future.slice(1),
  };
}

export function createAssetLayer(
  asset: Pick<AssetRecord, 'id' | 'name' | 'url' | 'mimeType'>,
  existingLayers: CompositionLayer[]
): CompositionLayer {
  const maxZ = existingLayers.reduce((acc, l) => Math.max(acc, l.zIndex), 30);
  // Stagger subsequent added graphics slightly so multiple assets don't stack invisibly
  const graphicCount = existingLayers.filter(
    (l) => l.type === 'IMAGE_ASSET' || l.type === 'SVG_GRAPHIC'
  ).length;
  const presets = [
    { x: 16, y: 14 },
    { x: 84, y: 14 },
    { x: 50, y: 14 },
    { x: 16, y: 30 },
    { x: 84, y: 30 },
  ];
  const pos = presets[graphicCount % presets.length];

  return {
    id: `asset-${asset.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    type: asset.mimeType === 'image/svg+xml' ? 'SVG_GRAPHIC' : 'IMAGE_ASSET',
    name: asset.name,
    assetId: asset.id,
    source: asset.url,
    x: pos.x,
    y: pos.y,
    width: 16,
    rotation: 0,
    opacity: 0.96,
    visible: true,
    locked: false,
    zIndex: maxZ + 1,
  };
}

export function duplicateLayer(
  layers: CompositionLayer[],
  layerId: string
): { layers: CompositionLayer[]; duplicatedId: string | null } {
  const source = layers.find((l) => l.id === layerId);
  if (!source || source.type === 'ORIGINAL_PHOTO') {
    return { layers, duplicatedId: null };
  }
  const maxZ = layers.reduce((acc, l) => Math.max(acc, l.zIndex), 30);
  const newId = `${source.id}-copy-${Date.now().toString(36).slice(-4)}`;
  const copy: CompositionLayer = {
    ...cloneLayers([source])[0],
    id: newId,
    name: `${source.name} Copy`,
    x: Math.min(92, source.x + 5),
    y: Math.min(92, source.y + 5),
    locked: false,
    zIndex: maxZ + 1,
  };
  return {
    layers: [...layers, copy],
    duplicatedId: newId,
  };
}

export function reorderLayerZIndex(
  layers: CompositionLayer[],
  layerId: string,
  direction: 'forward' | 'backward'
): CompositionLayer[] {
  const editable = layers
    .filter((l) => l.type !== 'ORIGINAL_PHOTO')
    .sort((a, b) => a.zIndex - b.zIndex);
  const idx = editable.findIndex((l) => l.id === layerId);
  if (idx === -1) return layers;

  const swapIdx = direction === 'forward' ? idx + 1 : idx - 1;
  if (swapIdx < 0 || swapIdx >= editable.length) return layers;

  const swapped = [...editable];
  const temp = swapped[idx];
  swapped[idx] = swapped[swapIdx];
  swapped[swapIdx] = temp;

  const zMap = new Map<string, number>();
  swapped.forEach((l, i) => zMap.set(l.id, (i + 1) * 10));

  return layers.map((l) => {
    const nextZ = zMap.get(l.id);
    return nextZ !== undefined ? { ...l, zIndex: nextZ } : l;
  });
}

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  commitLayers,
  createAssetLayer,
  createInitialHistory,
  duplicateLayer,
  redoHistory,
  reorderLayerZIndex,
  undoHistory,
} from './history.ts';
import type { CompositionLayer } from '../../shared/types.ts';

test('supports undo and redo across adding, duplicating, moving, and reordering layers', () => {
  const baseLayers: CompositionLayer[] = [
    {
      id: 'scrim-bottom',
      type: 'BACKGROUND_OVERLAY',
      name: 'Lower Scrim',
      x: 50,
      y: 100,
      width: 100,
      height: 36,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      zIndex: 10,
      scrimStyle: {
        gradientDirection: 'bottom-up',
        color: '#123B32',
        maxOpacity: 0.72,
        coveragePercent: 36,
      },
    },
  ];
  let state = createInitialHistory(baseLayers);

  // Add asset layer
  const assetLayer = createAssetLayer(
    { id: 1, name: 'Lalibela Cross', url: '/api/assets/file/1', mimeType: 'image/svg+xml' },
    state.present
  );
  state = commitLayers(state, [...state.present, assetLayer]);
  assert.equal(state.present.length, baseLayers.length + 1);

  // Duplicate layer
  const dup = duplicateLayer(state.present, assetLayer.id);
  assert.ok(dup.duplicatedId);
  state = commitLayers(state, dup.layers);
  assert.equal(state.present.length, baseLayers.length + 2);

  // Reorder backward
  const reordered = reorderLayerZIndex(state.present, dup.duplicatedId!, 'backward');
  state = commitLayers(state, reordered);

  // Undo twice -> returns to single added asset
  state = undoHistory(state);
  state = undoHistory(state);
  assert.equal(state.present.length, baseLayers.length + 1);

  // Redo -> restores duplicate
  state = redoHistory(state);
  assert.equal(state.present.length, baseLayers.length + 2);
});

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
import { DEFAULT_TEMPLATES } from '../../shared/defaults.ts';

test('supports undo and redo across adding, duplicating, moving, and reordering layers', () => {
  const baseLayers = DEFAULT_TEMPLATES[0].configuration.layers;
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

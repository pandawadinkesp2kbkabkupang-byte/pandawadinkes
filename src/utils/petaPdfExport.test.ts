import test from 'node:test';
import assert from 'node:assert/strict';
import { computePetaPdfPageLayout } from './petaPdfExport';

test('computePetaPdfPageLayout fits compact org chart cleanly onto a single A4 Landscape page', () => {
  const layout = computePetaPdfPageLayout(1380, 860);
  assert.equal(layout.pageWidthMm, 297);
  assert.equal(layout.pageHeightMm, 210);
  assert.equal(layout.orientation, 'landscape');
  assert.equal(layout.imageWidthMm, 281);
  assert.ok(layout.imageHeightMm < 180);
  assert.ok(layout.imageOffsetYmm >= 8);
});

test('computePetaPdfPageLayout expands page height proportionally for tall Dinkes/Puskesmas charts without slicing boxes', () => {
  const layout = computePetaPdfPageLayout(1380, 2760);
  assert.equal(layout.pageWidthMm, 297);
  assert.ok(layout.pageHeightMm > 570);
  assert.equal(layout.orientation, 'portrait');
  assert.equal(layout.imageWidthMm, 281);
  assert.equal(Math.round(layout.imageHeightMm), 562);
  assert.equal(layout.imageOffsetYmm, 8);
});

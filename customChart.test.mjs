import test from 'node:test';
import assert from 'node:assert/strict';
import { createCustomChartGeometry } from './customChart.mjs';

test('custom chart maps increasing portfolio points across the SVG', () => {
  const geometry = createCustomChartGeometry([
    { value: 1000 },
    { value: 1500 },
    { value: 1200 },
  ]);

  assert.equal(geometry.coordinates.length, 3);
  assert.equal(geometry.coordinates[0].x, 12);
  assert.equal(geometry.coordinates[2].x, 788);
  assert.ok(geometry.coordinates[1].y < geometry.coordinates[0].y);
  assert.ok(geometry.linePath.startsWith('M '));
  assert.ok(geometry.areaPath.endsWith(' Z'));
});

test('custom chart centers a single point and gives constant values chart padding', () => {
  const geometry = createCustomChartGeometry([{ value: 2000 }], 800, 220);

  assert.equal(geometry.coordinates[0].x, 400);
  assert.ok(geometry.coordinates[0].y >= 14);
  assert.ok(geometry.coordinates[0].y <= 206);
  assert.equal(geometry.areaPath, 'M 400.00 110.00 L 400.00 206.00 L 400.00 206.00 Z');
});

test('custom chart returns an empty path for no history', () => {
  const geometry = createCustomChartGeometry([]);

  assert.deepEqual(geometry.coordinates, []);
  assert.equal(geometry.linePath, '');
  assert.equal(geometry.areaPath, '');
});

test('custom chart spaces dated points by elapsed time', () => {
  const geometry = createCustomChartGeometry([
    { date: '2026-12-01T00:00:00Z', value: 1000 },
    { date: '2026-12-02T00:00:00Z', value: 1100 },
    { date: '2026-12-21T00:00:00Z', value: 1200 },
  ]);

  assert.equal(geometry.coordinates[0].x, 12);
  assert.ok(geometry.coordinates[1].x < 100);
  assert.equal(geometry.coordinates[2].x, 788);
});

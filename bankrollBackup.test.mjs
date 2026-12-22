import test from 'node:test';
import assert from 'node:assert/strict';
import { shareNativeBackup } from './bankrollBackup.mjs';

function nativeServices({ writeFailure, shareFailure, deleteFailure } = {}) {
  const calls = [];
  return {
    calls,
    filesystem: {
      async writeFile(options) { calls.push(['write', options]); if (writeFailure) throw writeFailure; return { uri: 'file:///cache/backup.json' }; },
      async deleteFile(options) { calls.push(['delete', options]); if (deleteFailure) throw deleteFailure; }
    },
    share: { async share(options) { calls.push(['share', options]); if (shareFailure) throw shareFailure; } }
  };
}

test('native export writes UTF-8 JSON, shares a file URI, and cleans temporary data', async () => {
  const services = nativeServices();
  await shareNativeBackup('{"version":1}', 'backup.json', services);
  assert.deepEqual(services.calls.map(([name]) => name), ['write', 'share', 'delete']);
  assert.equal(services.calls[0][1].data, '{"version":1}');
  assert.equal(services.calls[0][1].directory, 'CACHE');
  assert.equal(services.calls[0][1].encoding, 'utf8');
  assert.deepEqual(services.calls[1][1].files, ['file:///cache/backup.json']);
});

test('cancelled or failed sharing cleans cache and preserves the original error', async () => {
  const failure = new Error('Share canceled');
  const services = nativeServices({ shareFailure: failure, deleteFailure: new Error('Cleanup failed') });
  await assert.rejects(shareNativeBackup('{}', 'backup.json', services), failure);
  assert.equal(services.calls.at(-1)[0], 'delete');
});

test('failed writes never open the share sheet', async () => {
  const services = nativeServices({ writeFailure: new Error('Disk full') });
  await assert.rejects(shareNativeBackup('{}', 'backup.json', services), /Disk full/);
  assert.deepEqual(services.calls.map(([name]) => name), ['write']);
});
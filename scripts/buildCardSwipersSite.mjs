import { rm } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const rootPath = fileURLToPath(root);

function build(args) {
  const result = spawnSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build', ...args], { cwd: rootPath, stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`Vite build failed (${result.status}).`);
}

try {
  build(['--mode', 'landing']);
  const destination = new URL('dist/portfolio/', root);
  await rm(destination, { recursive: true, force: true });
  console.log('Built the CardSwipers iOS showcase website. No browser Portfolio app is published.');
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
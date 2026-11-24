import test from 'node:test';
import assert from 'node:assert/strict';
import { npmCommand } from '../src/setup.mjs';

// MADRE on Windows (2026-11-23): `setup` stopped at `spawnSync npm ENOENT`, since npm there is npm.cmd
// and Node does not start a .cmd without a shell.
test('npm runs as itself on macOS and Linux, and as its own script under this Node on Windows', () => {
  const args = ['install', '--save-dev', '--save-exact', '@jossuealcala/ahp-plus@1.4.3'];
  assert.deepEqual(npmCommand(args, { platform: 'linux' }), { command: 'npm', args, shell: false });

  const execPath = 'C:\\Program Files\\nodejs\\node.exe';
  const beside = 'C:\\Program Files\\nodejs\\node_modules\\npm\\bin\\npm-cli.js';
  assert.deepEqual(npmCommand(args, { platform: 'win32', env: {}, execPath, exists: (file) => file === beside }), { command: execPath, args: [beside, ...args], shell: false });

  // Under npx: the npm that came with it, even when this Node has none beside it (MADRE App's own Node).
  const npx = 'C:\\Users\\a\\AppData\\Roaming\\nvm\\v24\\node_modules\\npm\\bin\\npx-cli.js';
  const fromNpx = 'C:\\Users\\a\\AppData\\Roaming\\nvm\\v24\\node_modules\\npm\\bin\\npm-cli.js';
  assert.deepEqual(npmCommand(args, { platform: 'win32', env: { npm_execpath: npx }, execPath: 'C:\\App\\node.exe', exists: (file) => file === fromNpx }).args[0], fromNpx);

  // On PATH only.
  const onPath = 'D:\\node\\node_modules\\npm\\bin\\npm-cli.js';
  assert.equal(npmCommand(args, { platform: 'win32', env: { Path: 'C:\\Windows;D:\\node' }, execPath: 'C:\\App\\node.exe', exists: (file) => file === onPath }).args[0], onPath);

  // Nothing found: the shell finds npm.cmd itself.
  assert.deepEqual(npmCommand(args, { platform: 'win32', env: {}, execPath: 'C:\\App\\node.exe', exists: () => false }), { command: 'npm.cmd', args, shell: true });
});

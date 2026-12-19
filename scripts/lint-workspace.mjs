import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// Release AST memory between directory batches so CI stays well below runner RAM limits.
// Every source, config, and test file still receives the exact same ESLint rules.
const eslint = fileURLToPath(new URL('../node_modules/eslint/bin/eslint.js', import.meta.url));
const batches = [
  ['app/api/monitor/route.ts'],
  ['app/components/use-research-app-controller.tsx'],
  ['app/research-app.tsx'],
  ['app/api', '--ignore-pattern', 'app/api/monitor/route.ts'],
  ['app/components', '--ignore-pattern', 'app/components/use-research-app-controller.tsx'],
  ['app', '--ignore-pattern', 'app/api', '--ignore-pattern', 'app/components', '--ignore-pattern', 'app/research-app.tsx'],
  ['lib', 'db', 'worker', 'scripts'],
  ['tests'],
  ['.', '--ignore-pattern', 'app', '--ignore-pattern', 'lib', '--ignore-pattern', 'db', '--ignore-pattern', 'worker', '--ignore-pattern', 'scripts', '--ignore-pattern', 'tests'],
];

for (const args of batches) {
  const result = spawnSync(
    process.execPath,
    ['--max-old-space-size=4096', eslint, ...args, '--ignore-pattern', 'dist', '--ignore-pattern', '.next'],
    { stdio: 'inherit' },
  );
  if (result.error) { process.stderr.write(`${result.error.message}\n`); process.exit(1); }
  if (result.status !== 0) process.exit(result.status || 1);
}

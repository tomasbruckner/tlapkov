import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

const { version } = JSON.parse(readFileSync(new URL('package.json', import.meta.url), 'utf8')) as { version: string };

/** Zkratka commitu, ze kterého se sestavuje. Mimo git prázdná. */
function commit(): string {
  try {
    return execSync('git rev-parse --short=7 HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  } catch {
    return '';
  }
}

export default defineConfig(({ command }) => ({
  base: './',
  server: { port: 5273, strictPort: true },
  define: {
    __VERSION__: JSON.stringify(version),
    __BUILD__: JSON.stringify(command === 'serve' ? 'dev' : commit()),
  },
}));

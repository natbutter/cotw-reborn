import { copyFileSync, existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const rootDir = resolve(import.meta.dirname, '..');
const distHtml = resolve(rootDir, 'dist', 'index.html');
const targetHtml = resolve(rootDir, 'index.html');

if (!existsSync(distHtml)) {
  console.error('Expected dist/index.html not found at:', distHtml);
  process.exit(1);
}

const html = readFileSync(distHtml, 'utf8');
const externalScript = /<script[^>]+src=/i.test(html);
const externalStyle = /<link[^>]+rel=["']?stylesheet["']?[^>]+href=/i.test(html);

if (externalScript || externalStyle) {
  console.error('Single-file check failed: external script or stylesheet tag detected!');
  process.exit(1);
}

copyFileSync(distHtml, targetHtml);
const kb = (Buffer.byteLength(html, 'utf8') / 1024).toFixed(1);
console.log(`Built standalone index.html (${kb} KB) with 0 external asset references.`);

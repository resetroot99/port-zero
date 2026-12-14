import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const [directory, output] = process.argv.slice(2);
if (!directory || !output) throw new Error('Supply the build directory and output HTML path');
let html = await readFile(join(directory, 'index.html'), 'utf8');
const scriptTag = html.match(/<script type="module"[^>]* src="([^"]+)"[^>]*><\/script>/);
const styleTag = html.match(/<link rel="stylesheet"[^>]* href="([^"]+)"[^>]*>/);
if (!scriptTag || !styleTag) throw new Error('Expected a standalone JavaScript bundle and stylesheet');
const [script, style] = await Promise.all([
  readFile(join(directory, scriptTag[1]), 'utf8'),
  readFile(join(directory, styleTag[1]), 'utf8'),
]);
html = html.replace(styleTag[0], () => `<style>${style}</style>`);
html = html.replace(scriptTag[0], '');
html = html.replace('</body>', () => `<script type="module">${script.replace(/<\/script/gi, '<\\/script')}</script></body>`);
await writeFile(output, html, 'utf8');

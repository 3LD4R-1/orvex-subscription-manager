import fs from 'node:fs';
import path from 'node:path';

const distDir = path.resolve('dist-chrome');
const viteManifestPath = path.join(distDir, '.vite', 'manifest.json');
const swLoaderPath = path.join(distDir, 'service-worker-loader.js');

// Ensure service-worker-loader.js imports the exact src/background/index.ts bundle
// (prevents Vite 8 + CRXJS basename collision when both background and content use index.ts)
if (fs.existsSync(viteManifestPath) && fs.existsSync(swLoaderPath)) {
  const viteManifest = JSON.parse(fs.readFileSync(viteManifestPath, 'utf8'));
  const bgEntry = viteManifest['src/background/index.ts'];
  if (bgEntry?.file) {
    fs.writeFileSync(swLoaderPath, `import './${bgEntry.file}';\n`, 'utf8');
  }
}

const viteMetaDir = path.join(distDir, '.vite');
if (fs.existsSync(viteMetaDir)) {
  fs.rmSync(viteMetaDir, { recursive: true, force: true });
}

console.log('[Orvex] Chrome MV3 build finalized in dist-chrome/');

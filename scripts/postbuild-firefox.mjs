import fs from 'node:fs';
import path from 'node:path';

const distDir = path.resolve('dist-firefox');
const manifestPath = path.join(distDir, 'manifest.json');
const viteManifestPath = path.join(distDir, '.vite', 'manifest.json');
const viteMetaDir = path.join(distDir, '.vite');

if (!fs.existsSync(manifestPath)) {
  throw new Error(`Firefox manifest not found at ${manifestPath}`);
}

// Resolve exact compiled background bundle from Vite manifest before removing .vite/
let exactBgFile = null;
if (fs.existsSync(viteManifestPath)) {
  const viteManifest = JSON.parse(fs.readFileSync(viteManifestPath, 'utf8'));
  if (viteManifest['src/background/index.ts']?.file) {
    exactBgFile = viteManifest['src/background/index.ts'].file;
  }
}

if (fs.existsSync(viteMetaDir)) {
  fs.rmSync(viteMetaDir, { recursive: true, force: true });
}

const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

// 1. Add Firefox Gecko settings & explicit zero-data-collection declaration
manifest.browser_specific_settings = {
  gecko: {
    id: 'orvex-manager@orvex.app',
    strict_min_version: '140.0',
    data_collection_permissions: {
      required: ['none'],
    },
  },
  gecko_android: {
    strict_min_version: '142.0',
  },
};

// 2. Convert background.service_worker into Firefox MV3 background.scripts
if (manifest.background && manifest.background.service_worker) {
  const swRelPath = manifest.background.service_worker;
  const swAbsPath = path.join(distDir, swRelPath);
  let scriptEntry = exactBgFile || swRelPath;

  if (!exactBgFile && fs.existsSync(swAbsPath)) {
    const swContent = fs.readFileSync(swAbsPath, 'utf8').trim();
    const singleImportMatch = swContent.match(/^import\s+['"]\.\/([^'"]+)['"];?$/);
    if (singleImportMatch?.[1]) {
      scriptEntry = singleImportMatch[1];
    }
  }

  if (fs.existsSync(swAbsPath) && scriptEntry !== swRelPath) {
    fs.rmSync(swAbsPath, { force: true });
  }

  manifest.background = {
    scripts: [scriptEntry],
    type: 'module',
  };
}

// 3. Strip Chrome-only keys (e.g., use_dynamic_url in web_accessible_resources)
if (Array.isArray(manifest.web_accessible_resources)) {
  manifest.web_accessible_resources = manifest.web_accessible_resources.map((entry) => {
    if (entry && typeof entry === 'object') {
      const cleaned = { ...entry };
      delete cleaned.use_dynamic_url;
      return cleaned;
    }
    return entry;
  });
}

delete manifest.minimum_chrome_version;
delete manifest.key;
delete manifest.update_url;

fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
console.log('[Orvex] Firefox MV3 manifest & build finalized in dist-firefox/');

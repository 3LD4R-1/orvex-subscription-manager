import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { execSync } from 'node:child_process';

// Standard CRC-32 implementation for PKZIP archives
const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  crcTable[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function toDosDateTime(date) {
  const year = Math.max(1980, date.getFullYear());
  const dosDate =
    (((year - 1980) & 0x7f) << 9) |
    (((date.getMonth() + 1) & 0x0f) << 5) |
    (date.getDate() & 0x1f);
  const dosTime =
    ((date.getHours() & 0x1f) << 11) |
    ((date.getMinutes() & 0x3f) << 5) |
    ((Math.floor(date.getSeconds() / 2)) & 0x1f);
  return { dosDate, dosTime };
}

/**
 * Creates a spec-compliant ZIP archive using POSIX forward-slash relative paths
 * (required by Mozilla AMO addons-linter and Chrome Web Store).
 */
function createZipArchive(entries, outZipPath) {
  const localChunks = [];
  const centralChunks = [];
  let offset = 0;

  for (const entry of entries) {
    const posixName = entry.zipPath.replace(/\\/g, '/').replace(/^\/+/, '');
    const nameBuf = Buffer.from(posixName, 'utf8');
    const rawData = fs.readFileSync(entry.absPath);
    const stat = fs.statSync(entry.absPath);
    const { dosDate, dosTime } = toDosDateTime(stat.mtime);

    const fileCrc = crc32(rawData);
    const useDeflate = rawData.length > 0;
    const compressed = useDeflate
      ? zlib.deflateRawSync(rawData, { level: 9 })
      : rawData;
    const method = useDeflate ? 8 : 0;
    const flags = 0x0800; // UTF-8 filename bit

    // Local File Header (30 bytes + filename)
    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4); // version needed (2.0)
    localHeader.writeUInt16LE(flags, 6);
    localHeader.writeUInt16LE(method, 8);
    localHeader.writeUInt16LE(dosTime, 10);
    localHeader.writeUInt16LE(dosDate, 12);
    localHeader.writeUInt32LE(fileCrc, 14);
    localHeader.writeUInt32LE(compressed.length, 18);
    localHeader.writeUInt32LE(rawData.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28); // extra length

    localChunks.push(localHeader, nameBuf, compressed);

    // Central Directory Header (46 bytes + filename)
    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4); // version made by
    centralHeader.writeUInt16LE(20, 6); // version needed
    centralHeader.writeUInt16LE(flags, 8);
    centralHeader.writeUInt16LE(method, 10);
    centralHeader.writeUInt16LE(dosTime, 12);
    centralHeader.writeUInt16LE(dosDate, 14);
    centralHeader.writeUInt32LE(fileCrc, 16);
    centralHeader.writeUInt32LE(compressed.length, 20);
    centralHeader.writeUInt32LE(rawData.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30); // extra field length
    centralHeader.writeUInt16LE(0, 32); // comment length
    centralHeader.writeUInt16LE(0, 34); // disk number start
    centralHeader.writeUInt16LE(0, 36); // internal attrs
    centralHeader.writeUInt32LE(0, 38); // external attrs
    centralHeader.writeUInt32LE(offset, 42); // local header offset

    centralChunks.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + compressed.length;
  }

  const centralDirSize = centralChunks.reduce((acc, b) => acc + b.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDirSize, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  const finalZip = Buffer.concat([...localChunks, ...centralChunks, eocd]);
  fs.writeFileSync(outZipPath, finalZip);
  return finalZip.length;
}

function collectFilesRecursive(baseDir, filterFn = () => true) {
  const results = [];
  function walk(currentDir) {
    const dirents = fs.readdirSync(currentDir, { withFileTypes: true });
    dirents.sort((a, b) => a.name.localeCompare(b.name));
    for (const d of dirents) {
      const absPath = path.join(currentDir, d.name);
      const relPath = path.relative(baseDir, absPath).replace(/\\/g, '/');
      if (!filterFn(relPath, d)) continue;
      if (d.isDirectory()) {
        walk(absPath);
      } else if (d.isFile()) {
        results.push({ absPath, zipPath: relPath });
      }
    }
  }
  walk(baseDir);
  return results;
}

const rootDir = process.cwd();
const chromeDir = path.join(rootDir, 'dist-chrome');
const firefoxDir = path.join(rootDir, 'dist-firefox');
const releasesDir = path.join(rootDir, 'releases');

// Ensure builds exist before packaging
if (!fs.existsSync(path.join(chromeDir, 'manifest.json')) || !fs.existsSync(path.join(firefoxDir, 'manifest.json'))) {
  console.log('[Orvex] Build directories missing — running npm run build first...');
  execSync('npm run build', { stdio: 'inherit' });
}

fs.mkdirSync(releasesDir, { recursive: true });

// 1. Package Chrome Web Store ZIP (dist-chrome/ contents at ZIP root)
const chromeEntries = collectFilesRecursive(chromeDir, (rel) => !rel.startsWith('.vite'));
const chromeZipPath = path.join(releasesDir, 'orvex-chrome.zip');
const chromeBytes = createZipArchive(chromeEntries, chromeZipPath);
console.log(`[Orvex] Created releases/orvex-chrome.zip (${chromeEntries.length} files, ${(chromeBytes / 1024).toFixed(1)} KB)`);

// 2. Package Firefox AMO ZIP (dist-firefox/ contents at ZIP root)
const firefoxEntries = collectFilesRecursive(firefoxDir, (rel) => !rel.startsWith('.vite'));
const firefoxZipPath = path.join(releasesDir, 'orvex-firefox.zip');
const firefoxBytes = createZipArchive(firefoxEntries, firefoxZipPath);
console.log(`[Orvex] Created releases/orvex-firefox.zip (${firefoxEntries.length} files, ${(firefoxBytes / 1024).toFixed(1)} KB)`);

// 3. Package clean reproducible Source ZIP for Mozilla AMO review
const EXCLUDED_TOP_DIRS = new Set([
  'node_modules',
  'releases',
  'store-assets',
  '.git',
  '.idea',
]);

const sourceEntries = collectFilesRecursive(rootDir, (rel, dirent) => {
  const firstSeg = rel.split('/')[0];
  if (EXCLUDED_TOP_DIRS.has(firstSeg)) return false;
  if (firstSeg === 'dist' || firstSeg.startsWith('dist-')) return false;
  if (firstSeg === '.env' || rel.endsWith('.local') || rel.endsWith('.log')) return false;
  if (dirent.name === '.DS_Store' || dirent.name === 'Thumbs.db') return false;
  if (rel.startsWith('.vscode/') && rel !== '.vscode/extensions.json') return false;
  return true;
});

const sourceZipPath = path.join(releasesDir, 'orvex-source.zip');
const sourceBytes = createZipArchive(sourceEntries, sourceZipPath);
console.log(`[Orvex] Created releases/orvex-source.zip (${sourceEntries.length} files, ${(sourceBytes / 1024).toFixed(1)} KB)`);

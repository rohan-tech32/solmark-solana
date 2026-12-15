// Decodes base64 asset bundles in data/ to public/tokens/ and screenshots/.
// Runs via predev/prebuild so Vercel builds restore binaries automatically.
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
function decodeBundle(bundlePath, outDir) {
  const bundle = JSON.parse(readFileSync(new URL(bundlePath, import.meta.url), 'utf8'));
  mkdirSync(new URL(outDir, import.meta.url), { recursive: true });
  for (const [name, b64] of Object.entries(bundle)) {
    writeFileSync(new URL(`${outDir}/${name}`, import.meta.url), Buffer.from(b64, 'base64'));
  }
  return Object.keys(bundle).length;
}
console.log(`decoded ${decodeBundle('../data/logos-base64.json', '../public/tokens')} token logos and ${decodeBundle('../data/screenshots-base64.json', '../screenshots')} screenshots`);

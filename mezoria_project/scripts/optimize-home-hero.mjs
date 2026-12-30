import { mkdirSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const input = 'src/assets/mezoria-hoodie-hero.png';
const outputDir = 'public/assets';
const output = `${outputDir}/mezoria-hoodie-hero.webp`;

mkdirSync(outputDir, { recursive: true });

const result = spawnSync(
  'npx',
  [
    '--yes',
    'sharp-cli@6.1.2',
    '--input',
    input,
    '--output',
    `${outputDir}/{name}.webp`,
    '--format',
    'webp',
    '--quality',
    '86',
    '--alphaQuality',
    '100',
  ],
  { stdio: 'inherit', shell: process.platform === 'win32' },
);

if (result.error) throw result.error;
if (result.status !== 0) {
  throw new Error('Homepage hero image optimization failed. Check network access and retry the build.');
}

const optimized = statSync(output);
if (optimized.size <= 0) throw new Error('Optimized homepage hero image is empty.');

console.log(`Optimized homepage hero image: ${(optimized.size / 1024).toFixed(1)} KiB`);

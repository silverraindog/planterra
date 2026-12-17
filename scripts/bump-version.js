#!/usr/bin/env node

/**
 * SemVer 2.0.0 Version Bumper & Synchronizer
 * https://semver.org/
 *
 * Keeps package.json, src-tauri/tauri.conf.json, and src-tauri/Cargo.toml in lockstep.
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const arg = process.argv[2] || 'patch';

// Official SemVer 2.0.0 regex
const SEMVER_REGEX = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?(?:\+([0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*))?$/;

// 1. Read current version from package.json
const pkgPath = path.join(rootDir, 'package.json');
const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
const currentVersion = pkg.version;

let newVersion = '';

if (arg === 'patch' || arg === 'minor' || arg === 'major') {
  const parts = currentVersion.split('-')[0].split('.').map(Number);
  let [major, minor, patch] = parts;

  if (arg === 'patch') patch += 1;
  if (arg === 'minor') {
    minor += 1;
    patch = 0;
  }
  if (arg === 'major') {
    major += 1;
    minor = 0;
    patch = 0;
  }

  newVersion = `${major}.${minor}.${patch}`;
} else {
  newVersion = arg.startsWith('v') ? arg.slice(1) : arg;
}

if (!SEMVER_REGEX.test(newVersion)) {
  console.error(`Error: "${newVersion}" is not a valid Semantic Version (https://semver.org/)`);
  process.exit(1);
}

console.log(`Bumping Semantic Version: ${currentVersion} -> ${newVersion}`);

// 2. Update package.json
pkg.version = newVersion;
fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n');
console.log(`✓ Updated package.json`);

// 3. Update src-tauri/tauri.conf.json
const tauriConfPath = path.join(rootDir, 'src-tauri', 'tauri.conf.json');
if (fs.existsSync(tauriConfPath)) {
  const tauriConf = JSON.parse(fs.readFileSync(tauriConfPath, 'utf8'));
  tauriConf.version = newVersion;
  fs.writeFileSync(tauriConfPath, JSON.stringify(tauriConf, null, 2) + '\n');
  console.log(`✓ Updated src-tauri/tauri.conf.json`);
}

// 4. Update src-tauri/Cargo.toml
const cargoPath = path.join(rootDir, 'src-tauri', 'Cargo.toml');
if (fs.existsSync(cargoPath)) {
  let cargoContent = fs.readFileSync(cargoPath, 'utf8');
  cargoContent = cargoContent.replace(
    /(\[package\][\s\S]*?version\s*=\s*)"[^"]+"/,
    `$1"${newVersion}"`
  );
  fs.writeFileSync(cargoPath, cargoContent);
  console.log(`✓ Updated src-tauri/Cargo.toml`);
}

console.log(`\nNext Steps for GitHub Actions Release:`);
console.log(`  git commit -am "chore(release): bump to v${newVersion} (SemVer)"`);
console.log(`  git tag -a v${newVersion} -m "Release v${newVersion}"`);
console.log(`  git push origin main --tags`);
console.log(`\nGitHub Actions will automatically compile Windows (.msi/.exe), macOS (.dmg), and Linux (.AppImage/.deb)!`);

#!/usr/bin/env node
/**
 * 小红书小工具离线产物审计脚本
 * 检查包体积、禁止 type="module" / crossorigin / 外部 CDN 资源 / fetch / XHR
 */
import fs from 'node:fs';
import path from 'node:path';

const MIB = 1024 * 1024;
const ZIP_LIMIT = 10 * MIB;
const ZIP_RECOMMENDED = 2 * MIB;

function walkDir(root) {
  const out = [];
  function walk(dir) {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      if (ent.name === '.git' || ent.name === '.DS_Store') continue;
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) walk(full);
      else if (ent.isFile()) out.push(full);
    }
  }
  walk(root);
  return out;
}

const target = process.argv[2];
if (!target) {
  console.error('Usage: node scripts/audit-xhs.mjs <dir-or-zip>');
  process.exit(2);
}

const resolved = path.resolve(target);
if (!fs.existsSync(resolved)) {
  console.error(`ERROR: not found: ${resolved}`);
  process.exit(2);
}

const errors = [];
const warnings = [];
const stat = fs.statSync(resolved);

if (stat.isFile()) {
  if (stat.size > ZIP_LIMIT) {
    errors.push(`ZIP ${path.basename(resolved)} is ${(stat.size / MIB).toFixed(2)} MiB (> 10 MiB limit)`);
  } else if (stat.size > ZIP_RECOMMENDED) {
    warnings.push(`ZIP ${path.basename(resolved)} is ${(stat.size / MIB).toFixed(2)} MiB (> 2 MiB recommended)`);
  }
  console.log(`ZIP size: ${(stat.size / 1024).toFixed(1)} KB`);
} else {
  const files = walkDir(resolved);
  for (const file of files) {
    const rel = path.relative(resolved, file).split(path.sep).join('/');
    const ext = path.extname(file).toLowerCase();
    if (ext === '.html') {
      const html = fs.readFileSync(file, 'utf8');
      if (/type\s*=\s*["']module["']/i.test(html)) {
        errors.push(`${rel}: contains forbidden type="module" script`);
      }
      if (/\bcrossorigin\b/i.test(html)) {
        errors.push(`${rel}: contains forbidden crossorigin attribute`);
      }
      if (/(?:src|href)\s*=\s*["']https?:\/\//i.test(html)) {
        errors.push(`${rel}: references external http(s) URL`);
      }
    }
    if (ext === '.js') {
      const js = fs.readFileSync(file, 'utf8');
      if (/\bfetch\s*\(/.test(js)) {
        errors.push(`${rel}: contains forbidden fetch() call`);
      }
      if (/\bXMLHttpRequest\b/.test(js)) {
        errors.push(`${rel}: contains forbidden XMLHttpRequest`);
      }
      if (/ctx\.roundRect\s*\(/.test(js)) {
        warnings.push(`${rel}: contains ctx.roundRect (may fail on Android 8.1 WebView 61)`);
      }
    }
  }
  console.log(`Audited ${files.length} file(s) in ${relOrBase(resolved)}`);
}

function relOrBase(p) {
  return path.relative(process.cwd(), p) || path.basename(p);
}

for (const w of warnings) console.log(`WARN: ${w}`);
for (const e of errors) console.log(`ERROR: ${e}`);

if (errors.length > 0) {
  console.log(`FAILED: ${errors.length} error(s), ${warnings.length} warning(s)`);
  process.exit(1);
}
console.log(`PASS: 0 error(s), ${warnings.length} warning(s)`);

#!/usr/bin/env node
// Exit 0 only if every file changed between <base> and HEAD matches docsPaths.
// Usage: node docs-only.mjs [base]   (default: origin/<mainBranch>)
// Used to decide whether an arch-review REF PR may be merged without the owner.
import { execFileSync } from 'node:child_process';
import { DEFAULTS, globToRegExp, loadConfig, projectRoot } from './lib.mjs';

const root = projectRoot();
const cfg = loadConfig(root) || DEFAULTS;
const base = process.argv[2] || `origin/${cfg.mainBranch}`;
const files = execFileSync('git', ['diff', '--name-only', `${base}...HEAD`], { cwd: root, encoding: 'utf8' })
  .split('\n').map((s) => s.trim()).filter(Boolean);
if (files.length === 0) { console.log('변경 파일 없음'); process.exit(1); }
const patterns = cfg.docsPaths.map(globToRegExp);
const other = files.filter((f) => !patterns.some((re) => re.test(f)));
if (other.length) {
  console.log('문서가 아닌 파일이 있어 자동 머지 불가:\n' + other.map((f) => '  ' + f).join('\n'));
  process.exit(1);
}
console.log(`문서만 변경됨 (${files.length}개)`);

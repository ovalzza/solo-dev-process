#!/usr/bin/env node
// Exit 0 only if every file changed between <base> and HEAD matches docsPaths
// and none matches protectedPaths (agent instructions, review/security criteria, settings).
// Usage: node docs-only.mjs [base]   (default: origin/<mainBranch>)
// Used to decide whether an arch-review REF PR may be merged without the owner.
import { execFileSync } from 'node:child_process';
import { DEFAULTS, globToRegExp, loadConfig, projectRoot } from './lib.mjs';

const root = projectRoot();
const cfg = loadConfig(root) || DEFAULTS;
if (cfg._error) {
  console.log(`설정을 읽지 못해 자동 머지 불가(소유자 머지):\n  ${cfg._error}`);
  process.exit(1);
}
const base = process.argv[2] || `origin/${cfg.mainBranch}`;
// --no-renames lists the old path of a rename too; -z keeps git from escaping non-ASCII paths.
const files = execFileSync('git', ['diff', '--name-only', '--no-renames', '-z', `${base}...HEAD`], { cwd: root, encoding: 'utf8' })
  .split('\0').filter(Boolean);
if (files.length === 0) { console.log('변경 파일 없음'); process.exit(1); }
const matches = (globs) => { const res = globs.map(globToRegExp); return (f) => res.some((re) => re.test(f)); };
const isProtected = matches(cfg.protectedPaths);
const isDocs = matches(cfg.docsPaths);
const guarded = files.filter(isProtected);
if (guarded.length) {
  console.log('에이전트 지침·리뷰·보안 기준·설정 파일이 바뀌어 자동 머지 불가(소유자 머지):\n' + guarded.map((f) => '  ' + f).join('\n'));
  process.exit(1);
}
const other = files.filter((f) => !isDocs(f));
if (other.length) {
  console.log('문서가 아닌 파일이 있어 자동 머지 불가:\n' + other.map((f) => '  ' + f).join('\n'));
  process.exit(1);
}
console.log(`문서만 변경됨 (${files.length}개)`);

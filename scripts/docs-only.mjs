#!/usr/bin/env node
// Exit 0 only if every file changed between <base> and HEAD matches docsPaths
// and none matches protectedPaths (agent instructions, review/security criteria, settings).
// Usage: node docs-only.mjs [base]   (default: origin/<mainBranch>)
// Used to decide whether an arch-review REF PR may be merged without the owner.
import { execFileSync } from 'node:child_process';
import { DEFAULTS, globToRegExp, loadConfig, projectRoot } from './lib.mjs';

const root = projectRoot();
// From a subdirectory the project config is missed and diff.relative can drop changes.
const prefix = execFileSync('git', ['rev-parse', '--show-prefix'], { cwd: root, encoding: 'utf8' }).replace(/\n$/, '');
if (prefix) {
  console.log(`저장소 최상위에서 실행해야 함(지금 위치: ${prefix})`);
  process.exit(1);
}
const cfg = loadConfig(root) || DEFAULTS;
if (cfg._error) {
  console.log(`설정을 읽지 못해 자동 머지 불가(소유자 머지):\n  ${cfg._error}`);
  process.exit(1);
}
const base = process.argv[2] || `origin/${cfg.mainBranch}`;
// --no-renames lists the old path of a rename too; -z keeps git from escaping non-ASCII paths;
// --ignore-submodules=none keeps local or .gitmodules settings from hiding a pointer change.
const diffArgs = ['diff', '--name-only', '--no-renames', '--ignore-submodules=none', '-z', `${base}...HEAD`];
const files = execFileSync('git', diffArgs, { cwd: root, encoding: 'utf8' })
  .split('\0').filter(Boolean);
if (files.length === 0) { console.log('변경 파일 없음'); process.exit(1); }
const matches = (globs, flags) => {
  const res = globs.map((g) => globToRegExp(g, flags));
  return (f) => res.some((re) => re.test(f));
};
// Filesystems such as macOS's treat case and normalization variants as the same file.
// Only protected paths are widened; doing so for docsPaths would let more files through.
const nfc = (s) => s.normalize('NFC');
// Regex case-insensitivity maps one character to one, so it misses APFS's multi-character
// folds (ß = ss) and the characters HFS+ ignores. Folding changes lengths, which can break
// `?` patterns, so it adds to the plain comparison instead of replacing it.
const fold = (s) => nfc(nfc(s).replace(/\p{Default_Ignorable_Code_Point}/gu, '')
  .toLowerCase().toUpperCase().toLowerCase());
const protectedBy = (normalize) => {
  const match = matches(cfg.protectedPaths.map(normalize), 'isu');
  return (f) => match(normalize(f));
};
const plainProtected = protectedBy(nfc);
const foldProtected = protectedBy(fold);
const isProtected = (f) => plainProtected(f) || foldProtected(f);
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

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT = fileURLToPath(new URL('../scripts/docs-only.mjs', import.meta.url));
const CONFIG = JSON.stringify({ protectedPaths: ['public/**'] });
const UNREADABLE = '.claude/solo-dev.json을 읽지 못함';

// Builds a repo whose `base` branch holds `files` (plus the config), applies `change`
// as one commit on top, and runs the script against `base`.
function run(t, { config = CONFIG, files = {}, change }) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'docs-only-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const repo = path.join(tmp, 'repo');
  fs.mkdirSync(repo);

  // Keeps the developer's git setup (signing, hooks, global ignores) out of the test.
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
  Object.assign(env, {
    HOME: tmp,
    XDG_CONFIG_HOME: tmp,
    GIT_CONFIG_GLOBAL: os.devNull,
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_AUTHOR_NAME: 'test',
    GIT_AUTHOR_EMAIL: 'test@example.com',
    GIT_COMMITTER_NAME: 'test',
    GIT_COMMITTER_EMAIL: 'test@example.com',
    CLAUDE_PROJECT_DIR: repo,
  });
  const git = (...args) => execFileSync('git', args, { cwd: repo, env, stdio: 'pipe' });
  const write = (file, content) => {
    fs.mkdirSync(path.dirname(path.join(repo, file)), { recursive: true });
    fs.writeFileSync(path.join(repo, file), content);
  };
  const commit = () => { git('add', '-A'); git('commit', '-q', '--allow-empty', '-m', 'c'); };

  git('init', '-q');
  if (config !== null) write('.claude/solo-dev.json', config);
  for (const [file, content] of Object.entries(files)) write(file, content);
  commit();
  git('branch', 'base');
  if (change) {
    change({
      write,
      remove: (file) => fs.rmSync(path.join(repo, file)),
      rename: (from, to) => {
        fs.mkdirSync(path.dirname(path.join(repo, to)), { recursive: true });
        git('mv', from, to);
      },
    });
    commit();
  }
  return spawnSync(process.execPath, [SCRIPT, 'base'], { cwd: repo, env, encoding: 'utf8' });
}

const renameCase = (t, from, to) => run(t, {
  files: { [from]: 'same content\n' },
  change: ({ rename }) => rename(from, to),
});

const editDoc = (t, options) => run(t, {
  files: { 'docs/a.md': 'one\n' },
  change: ({ write }) => write('docs/a.md', 'two\n'),
  ...options,
});

const assertExit = (result, status) => assert.equal(result.status, status, result.stdout + result.stderr);
const assertOutput = (result, text) => assert.ok(result.stdout.includes(text), `missing "${text}" in:\n${result.stdout}`);

for (const [from, to] of [['AGENTS.md', 'docs/old.md'], ['public/note.md', 'docs/note.md']]) {
  test(`AC-1 renaming protected ${from} to a doc path is refused`, (t) => {
    const r = renameCase(t, from, to);
    assertExit(r, 1);
    assertOutput(r, from);
  });
}

test('AC-2 renaming a doc into a protected path is refused', (t) => {
  const r = renameCase(t, 'docs/a.md', 'public/a.md');
  assertExit(r, 1);
  assertOutput(r, 'public/a.md');
});

test('AC-3 renaming a doc to another doc path passes', (t) => {
  assertExit(renameCase(t, 'docs/a.md', 'docs/b.md'), 0);
});

test('AC-4 renaming a non-doc to a doc path is refused', (t) => {
  const r = renameCase(t, 'src/a.js', 'docs/a-js.md');
  assertExit(r, 1);
  assertOutput(r, 'src/a.js');
});

test('AC-5 deleting a protected file is refused', (t) => {
  const r = run(t, {
    files: { 'public/note.md': 'note\n' },
    change: ({ remove }) => remove('public/note.md'),
  });
  assertExit(r, 1);
  assertOutput(r, 'public/note.md');
});

test('AC-6 a broken JSON config is refused', (t) => {
  const r = editDoc(t, { config: '{ broken' });
  assertExit(r, 1);
  assertOutput(r, UNREADABLE);
});

test('AC-7 adding a non-ASCII doc passes', (t) => {
  assertExit(run(t, { change: ({ write }) => write('docs/한글.md', 'x\n') }), 0);
});

test('AC-8 editing a non-ASCII protected file is refused', (t) => {
  const r = run(t, {
    config: JSON.stringify({ protectedPaths: ['public/**'], docsPaths: ['**'] }),
    files: { 'public/한글.md': 'one\n' },
    change: ({ write }) => write('public/한글.md', 'two\n'),
  });
  assertExit(r, 1);
  assertOutput(r, 'public/한글.md');
});

const notStringArray = (key) => `${key}는 문자열 배열이어야 함`;
const notObject = '최상위는 객체여야 함';
for (const [config, reason] of [
  ['{"protectedPaths":"public/**"}', notStringArray('protectedPaths')],
  ['{"protectedPaths":[1]}', notStringArray('protectedPaths')],
  ['{"protectedPaths":null}', notStringArray('protectedPaths')],
  ['{"docsPaths":"docs/**"}', notStringArray('docsPaths')],
  ['null', notObject],
  ['[]', notObject],
]) {
  test(`AC-9 config ${config} is refused`, (t) => {
    const r = editDoc(t, { config });
    assertExit(r, 1);
    assert.equal(r.stdout, `설정을 읽지 못해 자동 머지 불가(소유자 머지):\n  ${UNREADABLE}: ${reason}\n`);
  });
}

test('AC-10 editing only a doc passes', (t) => {
  assertExit(editDoc(t), 0);
});

test('AC-10 no changes is refused', (t) => {
  const r = run(t, {});
  assertExit(r, 1);
  assertOutput(r, '변경 파일 없음');
});

test('AC-10 editing only a doc without a config file passes', (t) => {
  assertExit(editDoc(t, { config: null }), 0);
});

for (const dir of ['public', '.claude']) {
  for (const [label, char] of [['\\n', '\n'], ['U+2028', '\u2028']]) {
    test(`AC-11 adding a file with ${label} in its name under ${dir}/ is refused`, (t) => {
      const file = `${dir}/x${char}.md`;
      const r = run(t, { change: ({ write }) => write(file, 'x\n') });
      assertExit(r, 1);
      // Refused as protected, not merely as a non-doc.
      assertOutput(r, `(소유자 머지):\n  ${file}\n`);
    });
  }
}

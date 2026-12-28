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
// `stage` edits the index directly, for entries the filesystem would not keep as given.
// `from` runs the script from that subdirectory, located by CLAUDE_PROJECT_DIR or by cwd alone.
function run(t, { config = CONFIG, files = {}, setup, change, stage, from = '', projectDirEnv = true }) {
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
  const commit = (extra) => {
    git('add', '-A');
    extra?.();
    git('commit', '-q', '--allow-empty', '-m', 'c');
  };
  const gitlink = (file, sha) => git('update-index', '--add', '--cacheinfo', `160000,${sha},${file}`);
  // Passed on stdin because macOS git rewrites NFD arguments to NFC.
  const addBlob = (file) => {
    const sha = execFileSync('git', ['hash-object', '-w', '--stdin'], { cwd: repo, env, input: 'x\n', encoding: 'utf8' }).trim();
    execFileSync('git', ['update-index', '-z', '--index-info'], { cwd: repo, env, input: `100644 ${sha}\t${file}\0` });
  };

  git('init', '-q');
  if (config !== null) write('.claude/solo-dev.json', config);
  for (const [file, content] of Object.entries(files)) write(file, content);
  commit(() => setup?.({ gitlink, mkdir: (dir) => fs.mkdirSync(path.join(repo, dir), { recursive: true }) }));
  git('branch', 'base');
  change?.({
    write,
    git,
    remove: (file) => fs.rmSync(path.join(repo, file)),
    rename: (source, to) => {
      fs.mkdirSync(path.dirname(path.join(repo, to)), { recursive: true });
      git('mv', source, to);
    },
  });
  if (change || stage) commit(() => stage?.({ addBlob, gitlink }));
  const cwd = path.join(repo, from);
  if (projectDirEnv) env.CLAUDE_PROJECT_DIR = cwd;
  else delete env.CLAUDE_PROJECT_DIR;
  return spawnSync(process.execPath, [SCRIPT, 'base'], { cwd, env, encoding: 'utf8' });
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

const assertProtected = (result, file) => {
  assertExit(result, 1);
  assertOutput(result, `(소유자 머지):\n  ${file}\n`);
};

for (const file of ['sub/agents.md', '.Claude/skills/x/SKILL.md', 'docs/Security.md', 'sub/AGENT\u017F.md']) {
  test(`AC-12 adding ${file}, a case variant of a protected path, is refused`, (t) => {
    assertProtected(run(t, { stage: ({ addBlob }) => addBlob(file) }), file);
  });
}

for (const [label, pattern, name] of [['an NFD name', 'NFC', 'NFD'], ['an NFC name under an NFD pattern', 'NFD', 'NFC']]) {
  test(`AC-13 adding ${label} under a protected path is refused`, (t) => {
    const file = `${'가'.normalize(name)}/x.md`;
    const config = JSON.stringify({ protectedPaths: [`${'가'.normalize(pattern)}/**`] });
    assertProtected(run(t, { config, stage: ({ addBlob }) => addBlob(file) }), file);
  });
}

const SUBMODULE = '.claude/skills/v';
const movePointer = (t, { files = {}, localConfig }) => run(t, {
  files: { 'docs/a.md': 'one\n', ...files },
  setup: ({ gitlink, mkdir }) => {
    mkdir(SUBMODULE);
    gitlink(SUBMODULE, '1'.repeat(40));
  },
  change: ({ write, git }) => {
    if (localConfig) git('config', ...localConfig);
    write('docs/a.md', 'two\n');
  },
  stage: ({ gitlink }) => gitlink(SUBMODULE, '2'.repeat(40)),
});

test('AC-14 a submodule pointer change hidden by .gitmodules is refused', (t) => {
  const gitmodules = `[submodule "v"]\n\tpath = ${SUBMODULE}\n\turl = ./v\n\tignore = all\n`;
  assertProtected(movePointer(t, { files: { '.gitmodules': gitmodules } }), SUBMODULE);
});

test('AC-14 a submodule pointer change hidden by local git config is refused', (t) => {
  assertProtected(movePointer(t, { localConfig: ['diff.ignoreSubmodules', 'all'] }), SUBMODULE);
});

for (const projectDirEnv of [true, false]) {
  for (const changed of ['public/p.md', 'docs/a.md']) {
    const how = projectDirEnv ? 'CLAUDE_PROJECT_DIR' : 'cwd';
    test(`AC-15 running from a subdirectory (${how}) with ${changed} changed is refused`, (t) => {
      const r = run(t, {
        files: { 'docs/a.md': 'one\n', 'public/p.md': 'one\n' },
        change: ({ write }) => write(changed, 'two\n'),
        from: 'docs',
        projectDirEnv,
      });
      assertExit(r, 1);
      assert.equal(r.stdout, '저장소 최상위에서 실행해야 함(지금 위치: docs/)\n');
    });
  }
}

test('AC-16 docsPaths stays case-sensitive', (t) => {
  const r = run(t, { change: ({ write }) => write('Docs/a.txt', 'x\n') });
  assertExit(r, 1);
  assertOutput(r, 'Docs/a.txt');
});

for (const [ac, label, config, file] of [
  // APFS folds U+FB06 to "st", which changes the length.
  ['AC-17', 'a multi-character fold of a protected path', '{"protectedPaths":["infra/staging/**"]}', 'infra/\uFB06aging/x.md'],
  // HFS+ ignores U+200C when comparing names.
  ['AC-18', 'a protected name with an ignorable character', null, 'AGENTS\u200C.md'],
  // Folding turns ß into "ss", which `?` cannot match, so the unfolded comparison must stay.
  ['AC-19', 'a path that only matches `?` before folding', '{"protectedPaths":["ma?e/**"]}', 'ma\u00DFe/x.md'],
]) {
  test(`${ac} adding ${label} is refused`, (t) => {
    assertProtected(run(t, { config, stage: ({ addBlob }) => addBlob(file) }), file);
  });
}

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT = fileURLToPath(new URL('../scripts/lock-age.mjs', import.meta.url));
const DAY = 86_400_000;
const MINUTE = 60_000;

const ago = (days, extraMs = 0) => new Date(Date.now() - days * DAY - extraMs).toISOString();
const utcDate = (ms) => new Date(ms).toISOString().slice(0, 10);

// Stands in for `npm view <name> time --json`, so the tests never touch the network.
// A reply is { time } (npm 10/11), { array } (npm 12), { raw } or { fail }.
const FAKE_NPM = `#!${process.execPath}
const fs = require('node:fs');
const path = require('node:path');
const args = process.argv.slice(2);
fs.appendFileSync(path.join(__dirname, 'calls.log'), JSON.stringify({ args, cwd: process.cwd() }) + '\\n');
const replies = JSON.parse(fs.readFileSync(path.join(__dirname, 'replies.json'), 'utf8'));
const reply = Object.hasOwn(replies, args[1]) ? replies[args[1]] : { fail: true };
if (reply.fail) { process.stderr.write('npm error code E404'); process.exit(1); }
if ('raw' in reply) process.stdout.write(reply.raw);
else process.stdout.write(JSON.stringify(reply.array ? [reply.array] : reply.time));
`;

const tarball = (name, version) => `https://registry.npmjs.org/${name}/-/${name.split('/').pop()}-${version}.tgz`;

// A registry lockfile entry. `extra` overrides fields; undefined removes one.
const entry = (name, version, extra = {}) => JSON.parse(JSON.stringify({
  version, resolved: tarball(name, version), integrity: `sha512-${name}-${version}`, ...extra,
}));

const lock = (packages, lockfileVersion = 3) => ({
  name: 'root', lockfileVersion, packages: { '': { name: 'root', version: '1.0.0' }, ...packages },
});

const one = (version, extra) => lock({ 'node_modules/a': entry('a', version, extra) });

// Runs the script on two lockfiles. A string is written as is; null leaves the file out.
function run(t, { before = one('1.0.0'), after = one('1.0.1'), replies = {}, options = [], args }) {
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lock-age-')));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const bin = path.join(tmp, 'bin');
  fs.mkdirSync(bin);
  fs.writeFileSync(path.join(bin, 'npm'), FAKE_NPM, { mode: 0o755 });
  fs.writeFileSync(path.join(bin, 'replies.json'), JSON.stringify(replies));
  for (const [file, content] of [['old.json', before], ['new.json', after]]) {
    if (content !== null) {
      fs.writeFileSync(path.join(tmp, file), typeof content === 'string' ? content : JSON.stringify(content));
    }
  }
  const result = spawnSync(process.execPath, [SCRIPT, ...(args ?? ['old.json', 'new.json', ...options])], {
    cwd: tmp,
    env: { ...process.env, PATH: `${bin}${path.delimiter}${process.env.PATH}` },
    encoding: 'utf8',
  });
  const log = path.join(bin, 'calls.log');
  const calls = fs.existsSync(log)
    ? fs.readFileSync(log, 'utf8').trim().split('\n').map((line) => JSON.parse(line)) : [];
  return { ...result, calls, cwd: tmp };
}

const show = (r) => r.stdout + r.stderr;
const assertExit = (r, status) => assert.equal(r.status, status, show(r));
const assertOutput = (r, text) => assert.ok(r.stdout.includes(text), `missing "${text}" in:\n${show(r)}`);
// The table row of a package, as its cells.
const row = (r, name) => {
  const line = r.stdout.split('\n').find((l) => l.startsWith(`| ${name} |`));
  assert.ok(line, `no row for ${name} in:\n${show(r)}`);
  return line.slice(2, -2).split(' | ');
};
const names = (r) => r.calls.map((c) => c.args[1]).sort();

const released = (when, version = '1.0.1') => ({ a: { time: { [version]: when } } });

test('AC-1 a version published 31 days ago passes', (t) => {
  const published = ago(31);
  const r = run(t, { replies: released(published) });
  assertExit(r, 0);
  assertOutput(r, '| 패키지 | 이전 | 새 버전 | 공개일 | 경과일 | 판정 |');
  assert.deepEqual(row(r, 'a'), ['a', '1.0.0', '1.0.1', published.slice(0, 10), '31', '통과']);
  assert.equal(r.stdout.trim().split('\n').at(-1), '바뀐 버전 1개, 거부 0개');
  assert.deepEqual(r.calls, [{ args: ['view', 'a', 'time', '--json'], cwd: r.cwd }]);
});

test('AC-2 a version published 5 days ago is refused with the date it turns 30 days old', (t) => {
  const published = ago(5);
  const r = run(t, { replies: released(published) });
  assertExit(r, 1);
  const eligible = utcDate(Date.parse(published) + 30 * DAY);
  assert.deepEqual(row(r, 'a'), ['a', '1.0.0', '1.0.1', published.slice(0, 10), '5', `30일 미만 (${eligible}부터)`]);
  assert.equal(r.stdout.trim().split('\n').at(-1), '바뀐 버전 1개, 거부 1개');
});

test('AC-3 just over 30 days passes', (t) => {
  const r = run(t, { replies: released(ago(30, MINUTE)) });
  assertExit(r, 0);
  assert.deepEqual(row(r, 'a').slice(4), ['30', '통과']);
});

test('AC-3 just under 30 days is refused and shown as 29', (t) => {
  const r = run(t, { replies: released(ago(30, -MINUTE)) });
  assertExit(r, 1);
  assert.equal(row(r, 'a')[4], '29');
  assertOutput(r, '30일 미만');
});

test('AC-4 identical lockfiles pass without calling npm', (t) => {
  const r = run(t, { before: one('1.0.0'), after: one('1.0.0') });
  assertExit(r, 0);
  assert.equal(r.stdout, '바뀐 버전 없음\n');
  assert.deepEqual(r.calls, []);
});

test('AC-4 a version that only moved to another path is not a change', (t) => {
  const r = run(t, { after: lock({ 'node_modules/b/node_modules/a': entry('a', '1.0.0') }) });
  assertExit(r, 0);
  assert.equal(r.stdout, '바뀐 버전 없음\n');
});

const two = {
  before: lock({ 'node_modules/a': entry('a', '1.0.0'), 'node_modules/b': entry('b', '1.0.0') }),
  after: lock({ 'node_modules/a': entry('a', '1.0.1'), 'node_modules/b': entry('b', '1.0.1') }),
  replies: { a: { time: { '1.0.1': ago(5) } }, b: { time: { '1.0.1': ago(5) } } },
};

test('AC-5 --allow lets through only the named version', (t) => {
  const r = run(t, { ...two, options: ['--allow', 'a@1.0.1'] });
  assertExit(r, 1);
  assert.equal(row(r, 'a')[5], '예외(승인됨)');
  assert.ok(row(r, 'b')[5].startsWith('30일 미만'));
  assertOutput(r, '바뀐 버전 2개, 거부 1개');
});

test('AC-5 --allow for every changed version passes, scoped names included', (t) => {
  const r = run(t, {
    before: lock({}),
    after: lock({
      'node_modules/a': entry('a', '1.0.1'),
      'node_modules/@s/b': entry('@s/b', '2.0.0'),
    }),
    replies: { a: { time: { '1.0.1': ago(5) } }, '@s/b': { time: { '2.0.0': ago(1) } } },
    options: ['--allow', 'a@1.0.1', '--allow', '@s/b@2.0.0'],
  });
  assertExit(r, 0);
  assertOutput(r, '바뀐 버전 2개, 거부 0개');
});

for (const allow of ['a@1.0.2', 'a@1.0', 'A@1.0.1', 'b@1.0.1']) {
  test(`AC-5 --allow ${allow} does not cover a@1.0.1`, (t) => {
    const r = run(t, { replies: released(ago(5)), options: ['--allow', allow] });
    assertExit(r, 1);
    assert.ok(row(r, 'a')[5].startsWith('30일 미만'));
  });
}

const unknownCases = [
  ['npm fails', { a: { fail: true } }],
  ['the version is missing', released(ago(40), '9.9.9')],
  ['the output is broken JSON', { a: { raw: '{"1.0.1": ' } }],
  ['the output is empty', { a: { raw: '' } }],
  ['the output is null', { a: { raw: 'null' } }],
  ['the output is an array of two objects', { a: { raw: `[{"1.0.1":"${ago(40)}"},{}]` } }],
  ['the date does not parse', released('yesterday')],
  ['the date is not a string', released(0)],
  ['the date is in the future', released(ago(-2))],
];
for (const [label, replies] of unknownCases) {
  test(`AC-6 refused as 확인 불가 when ${label}, even with --allow`, (t) => {
    for (const options of [[], ['--allow', 'a@1.0.1']]) {
      const r = run(t, { replies, options });
      assertExit(r, 1);
      assert.deepEqual(row(r, 'a').slice(3), ['-', '-', '확인 불가']);
    }
  });
}

test('AC-6 --min-days 0 does not let a future date through', (t) => {
  const r = run(t, { replies: released(ago(-2)), options: ['--min-days', '0'] });
  assertExit(r, 1);
  assertOutput(r, '확인 불가');
});

test('AC-6 no resolved URL outside a bundle is 확인 불가', (t) => {
  const r = run(t, {
    after: one('1.0.1', { resolved: undefined }),
    replies: released(ago(40)),
    options: ['--allow', 'a@1.0.1'],
  });
  assertExit(r, 1);
  assert.equal(row(r, 'a')[5], '확인 불가');
});

test('AC-6 a bundled entry without a resolved URL is looked up', (t) => {
  const bundled = { resolved: undefined, integrity: undefined, inBundle: true };
  const young = run(t, { after: one('1.0.1', bundled), replies: released(ago(5)) });
  assertExit(young, 1);
  assertOutput(young, '30일 미만');
  const old = run(t, { after: one('1.0.1', bundled), replies: released(ago(40)) });
  assertExit(old, 0);
  assert.deepEqual(names(old), ['a']);
});

test('AC-6 an entry without a version is 확인 불가', (t) => {
  const r = run(t, { after: one(undefined), replies: released(ago(40)) });
  assertExit(r, 1);
  assertOutput(r, '확인 불가');
});

const foreign = [
  ['git', 'git+ssh://git@github.com/x/a.git#0123456789abcdef'],
  ['file', 'file:../a-1.0.1.tgz'],
  ['http', 'http://registry.npmjs.org/a/-/a-1.0.1.tgz'],
  ['a tarball URL without /-/', 'https://codeload.github.com/x/a/tar.gz/0123456789abcdef'],
  ['/-/ only in the query', 'https://example.com/a.tgz?from=/-/'],
  ['an unparsable URL', 'https://'],
];
for (const [label, resolved] of foreign) {
  test(`AC-7 refused as 레지스트리 아님: ${label}`, (t) => {
    for (const options of [[], ['--allow', 'a@1.0.1']]) {
      const r = run(t, { after: one('1.0.1', { resolved }), replies: released(ago(40)), options });
      assertExit(r, 1);
      assert.equal(row(r, 'a')[5], '레지스트리 아님');
    }
  });
}

test('AC-7 one foreign copy refuses a version that also has a registry copy', (t) => {
  const r = run(t, {
    after: lock({
      'node_modules/a': entry('a', '1.0.1'),
      'node_modules/b/node_modules/a': entry('a', '1.0.1', { resolved: 'file:../a.tgz' }),
    }),
    replies: released(ago(40)),
  });
  assertExit(r, 1);
  assertOutput(r, '레지스트리 아님');
});

for (const [field, value] of [
  ['integrity', 'sha512-other'],
  ['integrity', undefined],
  ['resolved', 'https://mirror.example.com/a/-/a-1.0.0.tgz'],
]) {
  test(`AC-8 the same version with ${field} ${value ?? 'removed'} is looked up`, (t) => {
    const r = run(t, { after: one('1.0.0', { [field]: value }), replies: released(ago(5), '1.0.0') });
    assertExit(r, 1);
    assert.deepEqual(names(r), ['a']);
    assert.deepEqual(row(r, 'a').slice(0, 3), ['a', '1.0.0', '1.0.0']);
  });
}

test('AC-8 integrity that appears only in the new lockfile is looked up', (t) => {
  const r = run(t, { before: one('1.0.0', { integrity: undefined }), after: one('1.0.0'), replies: released(ago(40), '1.0.0') });
  assertExit(r, 0);
  assert.deepEqual(names(r), ['a']);
});

test('AC-9 scoped, nested and aliased packages; links and workspaces skipped; duplicates once', (t) => {
  const time = { '1.0.0': ago(40), '2.0.0': ago(40), '3.0.0': ago(40) };
  const r = run(t, {
    before: lock({ 'node_modules/dup': entry('dup', '1.0.0') }, 2),
    after: lock({
      'node_modules/@s/pkg': entry('@s/pkg', '1.0.0'),
      'node_modules/x/node_modules/@s/deep': entry('@s/deep', '1.0.0'),
      'node_modules/alias': entry('real', '1.0.0', { name: 'real' }),
      'node_modules/dup': entry('dup', '2.0.0'),
      'node_modules/x/node_modules/dup': entry('dup', '2.0.0'),
      'node_modules/y/node_modules/dup': entry('dup', '3.0.0'),
      'node_modules/linked': { resolved: 'packages/linked', link: true },
      'packages/linked': { name: 'linked', version: '1.0.0' },
    }, 2),
    replies: Object.fromEntries(['@s/pkg', '@s/deep', 'real', 'dup'].map((n) => [n, { time }])),
  });
  assertExit(r, 0);
  assert.deepEqual(names(r), ['@s/deep', '@s/pkg', 'dup', 'real']);
  const rows = r.stdout.split('\n').filter((l) => l.startsWith('| ')).slice(1).map((l) => l.split(' | '));
  assert.deepEqual(rows.map((c) => [c[0].slice(2), c[1], c[2]]), [
    ['@s/deep', '신규', '1.0.0'],
    ['@s/pkg', '신규', '1.0.0'],
    ['dup', '1.0.0', '2.0.0'],
    ['dup', '1.0.0', '3.0.0'],
    ['real', '신규', '1.0.0'],
  ]);
  assertOutput(r, '바뀐 버전 5개, 거부 0개');
});

test('AC-9 이전 lists every old version of the name', (t) => {
  const r = run(t, {
    before: lock({
      'node_modules/a': entry('a', '1.0.0'),
      'node_modules/b/node_modules/a': entry('a', '0.9.0'),
    }),
    replies: released(ago(40)),
  });
  assert.equal(row(r, 'a')[1], '0.9.0, 1.0.0');
});

test('AC-9 pipes and control characters cannot break the table', (t) => {
  const r = run(t, { after: one('1.0.1|x\ny'), replies: released(ago(40)) });
  assertExit(r, 1);
  assertOutput(r, '| a | 1.0.0 | 1.0.1\\|x y | - | - | 확인 불가 |');
});

for (const shape of ['time', 'array']) {
  test(`AC-10 reads the ${shape === 'time' ? 'object' : 'array'} form of npm view`, (t) => {
    const r = run(t, { replies: { a: { [shape]: { '1.0.1': ago(31) } } } });
    assertExit(r, 0);
    assert.equal(row(r, 'a')[4], '31');
  });
}

for (const name of ['--foo', '-x', 'a b', 'a@https://example.com/x.tgz', '../x', 'file:x', '.hidden']) {
  test(`AC-11 the name ${name} is 확인 불가 without calling npm`, (t) => {
    const r = run(t, {
      after: lock({ 'node_modules/a': entry('a', '1.0.1', { name }) }),
      replies: { [name]: { time: { '1.0.1': ago(40) } } },
    });
    assertExit(r, 1);
    assertOutput(r, '확인 불가');
    assert.deepEqual(r.calls, []);
  });
}

const usage = [
  ['no arguments', []],
  ['one lockfile', ['old.json']],
  ['three lockfiles', ['old.json', 'new.json', 'new.json']],
  ['--min-days abc', ['old.json', 'new.json', '--min-days', 'abc']],
  ['--min-days -1', ['old.json', 'new.json', '--min-days', '-1']],
  ['--min-days Infinity', ['old.json', 'new.json', '--min-days', 'Infinity']],
  ['--min-days empty', ['old.json', 'new.json', '--min-days', '']],
  ['--min-days without a value', ['old.json', 'new.json', '--min-days']],
  ['--allow without a value', ['old.json', 'new.json', '--allow']],
  ['--allow without a version', ['old.json', 'new.json', '--allow', 'a']],
  ['--allow with an empty version', ['old.json', 'new.json', '--allow', 'a@']],
  ['--allow with a scope only', ['old.json', 'new.json', '--allow', '@s/a']],
  ['an unknown option', ['old.json', 'new.json', '--force']],
];
for (const [label, args] of usage) {
  test(`AC-12 exits 1 on ${label}`, (t) => {
    // Identical lockfiles would pass, so only the arguments can cause the failure.
    const r = run(t, { after: one('1.0.0'), args });
    assertExit(r, 1);
    assert.equal(r.stdout, '');
    assert.match(r.stderr, /사용법/);
  });
}

const badFiles = [
  ['a missing file', null],
  ['broken JSON', '{'],
  ['a v1 lockfile', { lockfileVersion: 1, dependencies: {} }],
  ['no packages', { lockfileVersion: 3 }],
  ['packages as an array', { lockfileVersion: 3, packages: [] }],
  ['an entry that is not an object', { lockfileVersion: 3, packages: { 'node_modules/a': null } }],
  ['a top level that is not an object', 'null'],
];
for (const [label, content] of badFiles) {
  for (const side of ['before', 'after']) {
    test(`AC-12 exits 1 on ${label} as the ${side === 'before' ? 'old' : 'new'} lockfile`, (t) => {
      const r = run(t, { [side]: content });
      assertExit(r, 1);
      assert.equal(r.stdout, '');
      assert.match(r.stderr, /lockfile/);
      assert.doesNotMatch(r.stderr, /\n\s+at /);
    });
  }
}

test('AC-13 --min-days 7 passes a 10 day old version', (t) => {
  const r = run(t, { replies: released(ago(10)), options: ['--min-days', '7'] });
  assertExit(r, 0);
  assert.equal(row(r, 'a')[5], '통과');
});

test('AC-13 the refusal names the configured minimum', (t) => {
  const published = ago(10);
  const r = run(t, { replies: released(published), options: ['--min-days', '14'] });
  assertExit(r, 1);
  assertOutput(r, `14일 미만 (${utcDate(Date.parse(published) + 14 * DAY)}부터)`);
});

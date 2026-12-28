#!/usr/bin/env node
// Exit 0 only if every version that <new-lock> adds over <old-lock> was published on the
// registry at least --min-days ago. Anything that cannot be verified exits 1.
// Usage: node lock-age.mjs <old-lock> <new-lock> [--min-days <n>] [--allow <name>@<version>]...
// Checks the resulting lockfile because an old npm ignores `min-release-age` without saying so.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';

const USAGE = '사용법: node lock-age.mjs <old-lock> <new-lock> [--min-days <n>] [--allow <name>@<version>]...';
const DAY = 86_400_000;
const NAME = /^(@[a-z0-9-~][a-z0-9-._~]*\/)?[a-z0-9-~][a-z0-9-._~]*$/i;
// A leading "-" would be read by npm as an option.
const validName = (name) => NAME.test(name) && !name.startsWith('-');

const fail = (message) => {
  console.error(message);
  process.exit(1);
};

function parseArgs(argv) {
  const files = [];
  const allow = new Set();
  let minDays = 30;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--min-days') {
      const value = argv[++i];
      minDays = Number(value);
      if (!value?.trim() || !Number.isFinite(minDays) || minDays < 0) {
        fail(`--min-days는 0 이상의 수여야 함\n${USAGE}`);
      }
    } else if (arg === '--allow') {
      const value = argv[++i] ?? '';
      const at = value.lastIndexOf('@');
      if (at < 1 || !validName(value.slice(0, at)) || !/^\S+$/.test(value.slice(at + 1))) {
        fail(`--allow는 <name>@<version> 형식이어야 함\n${USAGE}`);
      }
      allow.add(value);
    } else if (arg.startsWith('-')) {
      fail(`모르는 옵션: ${arg}\n${USAGE}`);
    } else {
      files.push(arg);
    }
  }
  if (files.length !== 2) fail(USAGE);
  return { files, minDays, allow };
}

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

// The installed packages of a lockfile: the root, links and workspace folders are not downloads.
function readLock(file) {
  let lock;
  try {
    lock = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (e) {
    fail(`lockfile을 읽지 못함: ${file}: ${e.message}`);
  }
  if (!isObject(lock) || ![2, 3].includes(lock.lockfileVersion) || !isObject(lock.packages)) {
    fail(`npm lockfile v2·v3가 아님: ${file}`);
  }
  const entries = [];
  for (const [location, entry] of Object.entries(lock.packages)) {
    if (!isObject(entry)) fail(`lockfile 항목이 객체가 아님: ${file}: ${location}`);
    const parts = location.split(/(?:^|\/)node_modules\//);
    if (parts.length === 1 || entry.link === true) continue;
    // An aliased install records the registry name in `name`; the path holds the alias.
    const name = String(entry.name ?? parts.at(-1));
    const version = String(entry.version ?? '');
    entries.push({
      name,
      version,
      key: `${name}@${version}`,
      source: JSON.stringify([entry.resolved, entry.integrity]),
      resolved: entry.resolved,
      inBundle: entry.inBundle === true,
    });
  }
  return entries;
}

// A version counts as changed when it is new, or now comes with another URL or hash.
function changedVersions(before, after) {
  const known = new Set(before.map((e) => `${e.key} ${e.source}`));
  const changed = new Map();
  for (const e of after) {
    if (known.has(`${e.key} ${e.source}`)) continue;
    if (!changed.has(e.key)) changed.set(e.key, []);
    changed.get(e.key).push(e);
  }
  return [...changed.values()];
}

function fromRegistry(resolved) {
  try {
    const url = new URL(resolved);
    return url.protocol === 'https:' && url.pathname.includes('/-/');
  } catch {
    return false;
  }
}

// The publish times of a package, or null. npm runs in the current directory so that the
// project's .npmrc picks the registry.
const lookups = new Map();
function publishTimes(name) {
  if (!lookups.has(name)) {
    let times = null;
    try {
      const out = execFileSync('npm', ['view', name, 'time', '--json'], {
        encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 * 1024 * 1024,
      });
      let data = JSON.parse(out);
      // npm 12 wraps the object in an array.
      if (Array.isArray(data) && data.length === 1) [data] = data;
      if (isObject(data)) times = data;
    } catch {
      // Left as null: the caller refuses what it cannot verify.
    }
    lookups.set(name, times);
  }
  return lookups.get(name);
}

// Judges one changed version from all of its new lockfile entries; the worst one decides.
function judge(entries, { minDays, allow }) {
  const { name, version, key } = entries[0];
  if (entries.some((e) => e.resolved !== undefined && !fromRegistry(e.resolved))) {
    return { verdict: '레지스트리 아님', refused: true };
  }
  const unknown = { verdict: '확인 불가', refused: true };
  if (entries.some((e) => e.resolved === undefined && !e.inBundle)) return unknown;
  if (!validName(name)) return unknown;
  const times = publishTimes(name);
  const time = times && Object.hasOwn(times, version) ? times[version] : null;
  const published = typeof time === 'string' ? Date.parse(time) : NaN;
  const age = Date.now() - published;
  // NaN fails this comparison, as does a date in the future.
  if (!(age >= 0)) return unknown;
  const known = { published, days: Math.floor(age / DAY) };
  if (age >= minDays * DAY) return { ...known, verdict: '통과' };
  if (allow.has(key)) return { ...known, verdict: '예외(승인됨)' };
  const eligible = new Date(published + minDays * DAY);
  const since = Number.isNaN(eligible.getTime()) ? '' : ` (${utcDate(eligible)}부터)`;
  return { ...known, verdict: `${minDays}일 미만${since}`, refused: true };
}

const utcDate = (value) => new Date(value).toISOString().slice(0, 10);
const cell = (value) => String(value).replace(/[\p{Cc}\p{Cf}\u2028\u2029]/gu, ' ').replaceAll('|', '\\|');
const compare = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

const options = parseArgs(process.argv.slice(2));
const [before, after] = options.files.map(readLock);
const changed = changedVersions(before, after)
  .sort(([a], [b]) => compare(a.name, b.name) || a.version.localeCompare(b.version, 'en', { numeric: true }));

if (changed.length === 0) {
  console.log('바뀐 버전 없음');
} else {
  console.log('| 패키지 | 이전 | 새 버전 | 공개일 | 경과일 | 판정 |\n|---|---|---|---|---|---|');
  let refused = 0;
  for (const entries of changed) {
    const { name, version } = entries[0];
    const previous = [...new Set(before.filter((e) => e.name === name).map((e) => e.version))]
      .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
    const result = judge(entries, options);
    if (result.refused) refused++;
    const row = [
      name,
      previous.join(', ') || '신규',
      version || '-',
      result.published === undefined ? '-' : utcDate(result.published),
      result.days ?? '-',
      result.verdict,
    ];
    console.log(`| ${row.map(cell).join(' | ')} |`);
  }
  console.log(`바뀐 버전 ${changed.length}개, 거부 ${refused}개`);
  // Not process.exit(), which can cut off a long table on a pipe.
  if (refused) process.exitCode = 1;
}

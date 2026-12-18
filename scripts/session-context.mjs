#!/usr/bin/env node
// SessionStart hook: injects the handoff section ("현재 상태"), an architecture-review reminder
// and a reminder when the plugin's security checklist is due for its periodic update.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { loadConfig, projectRoot } from './lib.mjs';

let input = {};
try { input = JSON.parse(fs.readFileSync(0, 'utf8') || '{}'); } catch { /* no stdin */ }
const root = projectRoot(input);
const cfg = loadConfig(root);
if (!cfg) process.exit(0);

const parts = ['이 저장소는 solo-dev-process를 따른다. 작업 전 dev-workflow 스킬과 AGENTS.md의 "프로세스 설정"을 확인한다.'];
if (cfg._error) parts.push(cfg._error);

// 1. Handoff section
const handoffPath = path.join(root, cfg.handoffFile);
if (fs.existsSync(handoffPath)) {
  const lines = fs.readFileSync(handoffPath, 'utf8').split('\n');
  const start = lines.findIndex((l) => /^##\s/.test(l) && l.includes(cfg.handoffHeading));
  if (start >= 0) {
    // The section ends at the next H2 or a horizontal rule (---).
    let end = lines.findIndex((l, i) => i > start && (/^##\s/.test(l) || /^-{3,}\s*$/.test(l)));
    if (end < 0) end = lines.length;
    let section = lines.slice(start, end).join('\n').trim();
    if (section.length > 6000) section = section.slice(0, 6000) + '\n…(잘림. 전체는 ' + cfg.handoffFile + ')';
    parts.push(`[인계] ${cfg.handoffFile}:\n${section}`);
  } else {
    parts.push(`[인계] ${cfg.handoffFile}에 "## …${cfg.handoffHeading}…" 절이 없다. handoff 스킬로 만든다.`);
  }
}

// 2. Architecture review reminder: count commits on main since the last review marker.
const archPath = path.join(root, cfg.archDoc);
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
try {
  const doc = fs.existsSync(archPath) ? fs.readFileSync(archPath, 'utf8') : '';
  const m = doc.match(/<!--\s*last-arch-review:\s*([0-9a-f]{7,40})/);
  if (m) {
    const n = Number(git('rev-list', '--count', `${m[1]}..${cfg.mainBranch}`));
    if (n >= cfg.archReviewEvery) {
      parts.push(`[아키텍처 점검] 마지막 점검 뒤 ${cfg.mainBranch}에 커밋(PR) ${n}개가 쌓였다(기준 ${cfg.archReviewEvery}). 진행 중인 작업 단위가 끝나면 arch-review 스킬을 실행한다.`);
    }
  } else {
    parts.push(`[아키텍처 점검] ${cfg.archDoc}에 last-arch-review 표시가 없다. 첫 점검 전이면 arch-review 스킬로 기준선을 만든다.`);
  }
} catch { /* not a git repo or unknown sha: skip */ }

// 3. Security checklist age: the checklist ships with the plugin and dates itself.
try {
  const checklist = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'skills', 'security-checklist', 'SKILL.md');
  const m = fs.readFileSync(checklist, 'utf8').match(/<!--\s*checklist-reviewed:\s*(\d{4}-\d{2}-\d{2})/);
  const days = m ? Math.floor((Date.now() - Date.parse(m[1])) / 86400000) : Infinity;
  if (days > cfg.securityChecklistMaxAgeDays) {
    parts.push(`[보안 체크리스트] solo-dev-process의 security-checklist가 ${m ? m[1] + '에 마지막으로 갱신돼 ' + days + '일 지났다' : '갱신일 표시가 없다'}(기준 ${cfg.securityChecklistMaxAgeDays}일). 소유자에게 알리고, 플러그인 저장소에서 security-checklist 스킬의 "체크리스트 갱신" 절차를 실행하자고 제안한다.`);
  }
} catch { /* checklist missing: skip */ }

process.stdout.write(JSON.stringify({
  hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: parts.join('\n\n') },
}));

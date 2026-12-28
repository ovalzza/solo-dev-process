// Shared helpers for solo-dev-process scripts. Node standard library only.
import fs from 'node:fs';
import path from 'node:path';

export const DEFAULTS = {
  handoffFile: 'docs/milestones.md',
  handoffHeading: '현재 상태',
  archDoc: 'docs/architecture.md',
  archReviewEvery: 8,
  mainBranch: 'main',
  docsPaths: ['docs/**', 'intent/**', '**/*.md'],
  // Agent instructions, review/security criteria and tool settings. A change here can
  // weaken the process itself, so it never counts as docs-only, whatever docsPaths says.
  // A project can add paths (protectedPaths) but cannot remove these.
  protectedPaths: [
    '**/AGENTS.md', '**/CLAUDE.md', '**/CLAUDE.local.md', '**/REVIEW.md',
    'docs/security.md', '.claude/**', '.github/**',
  ],
  securityChecklistMaxAgeDays: 180,
};

export function projectRoot(input = {}) {
  return process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
}

// A project opts in by having .claude/solo-dev.json. Without it the scripts do nothing,
// so the plugin can stay enabled globally without touching unrelated repos.
export function loadConfig(root) {
  const file = path.join(root, '.claude', 'solo-dev.json');
  if (!fs.existsSync(file)) return null;
  try {
    const cfg = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (cfg === null || typeof cfg !== 'object' || Array.isArray(cfg)) throw new Error('최상위는 객체여야 함');
    // A wrong type would otherwise silently drop the paths the project meant to guard.
    for (const key of ['protectedPaths', 'docsPaths']) {
      const v = cfg[key];
      if (v !== undefined && !(Array.isArray(v) && v.every((s) => typeof s === 'string'))) {
        throw new Error(`${key}는 문자열 배열이어야 함`);
      }
    }
    return {
      ...DEFAULTS,
      ...cfg,
      protectedPaths: [...DEFAULTS.protectedPaths, ...(cfg.protectedPaths || [])],
    };
  } catch (e) {
    return { ...DEFAULTS, _error: `.claude/solo-dev.json을 읽지 못함: ${e.message}` };
  }
}

export function globToRegExp(glob, flags = 's') {
  let re = '';
  for (let i = 0; i < glob.length; i++) {
    const ch = glob[i];
    if (ch === '*') {
      if (glob[i + 1] === '*') {
        i++;
        if (glob[i + 1] === '/') { i++; re += '(?:.*/)?'; } else { re += '.*'; }
      } else {
        re += '[^/]*';
      }
    } else if (ch === '?') {
      re += '[^/]';
    } else {
      re += ch.replace(/[.+^${}()|[\]\\]/g, '\\$&');
    }
  }
  return new RegExp(`^${re}$`, flags);
}

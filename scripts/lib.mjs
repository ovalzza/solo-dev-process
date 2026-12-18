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
    return { ...DEFAULTS, ...JSON.parse(fs.readFileSync(file, 'utf8')) };
  } catch (e) {
    return { ...DEFAULTS, _error: `.claude/solo-dev.json을 읽지 못함: ${e.message}` };
  }
}

export function globToRegExp(glob) {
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
  return new RegExp(`^${re}$`);
}

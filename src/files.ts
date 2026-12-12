import { existsSync, lstatSync, readFileSync, readdirSync, realpathSync, statSync } from 'node:fs';
import { extname, isAbsolute, relative, resolve, sep } from 'node:path';

function readGitignore(cwd: string): string[] {
  const path = resolve(cwd, '.gitignore');
  if (!existsSync(path)) return [];
  return readFileSync(path, 'utf8')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#'));
}

function ignored(rel: string, patterns: string[]): boolean {
  const normalized = rel.replace(/\\/g, '/');
  let result = false;
  for (const pattern of patterns) {
    const negated = pattern.startsWith('!');
    const value = negated ? pattern.slice(1) : pattern;
    const anchored = value.startsWith('/');
    const clean = value.replace(/^\//, '').replace(/\/$/, '');
    if (!clean) continue;
    const pathPattern = clean.includes('/');
    const source = globToRegExp(clean);
    const re = anchored || pathPattern
      ? new RegExp(`^${source}(?:/.*)?$`)
      : new RegExp(`(?:^|/)${source}(?:/.*)?$`);
    if (re.test(normalized)) result = !negated;
  }
  return result;
}

function globToRegExp(pattern: string): string {
  let source = '';
  for (let i = 0; i < pattern.length; i += 1) {
    const char = pattern[i]!;
    if (char === '*') {
      if (pattern[i + 1] === '*') {
        while (pattern[i + 1] === '*') i += 1;
        if (pattern[i + 1] === '/') {
          // A globstar followed by a slash may match zero directories.
          source += '(?:.*/)?';
          i += 1;
        } else {
          source += '.*';
        }
      } else {
        source += '[^/]*';
      }
    } else if (char === '?') {
      source += '[^/]';
    } else if (char === '[') {
      const end = pattern.indexOf(']', i + 1);
      if (end === -1) {
        source += '\\\\[';
        continue;
      }
      let characterClass = pattern.slice(i + 1, end);
      if (characterClass.startsWith('!')) characterClass = `^${characterClass.slice(1)}`;
      else if (characterClass.startsWith('^')) characterClass = `\\\\${characterClass}`;
      source += `[${characterClass.replace(/\\\\/g, '\\\\\\\\')}]`;
      i = end;
    } else {
      source += escapeRegExp(char);
    }
  }
  return source;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function collectMarkdownFiles(cwd: string, inputs: string[], excludedPath?: string): string[] {
  const patterns = readGitignore(cwd);
  const visited = new Set<string>();
  const out: string[] = [];
  const explicit = inputs.length > 0;
  const queue = explicit ? inputs : ['.'];
  const excluded = excludedPath ? resolve(cwd, excludedPath) : undefined;
  const root = realpathSync(cwd);

  function withinRoot(abs: string): boolean {
    const rel = relative(root, abs);
    return rel === '' || (!isAbsolute(rel) && rel !== '..' && !rel.startsWith(`..${sep}`));
  }

  function visit(abs: string, respectGitignore: boolean): void {
    const linkStats = lstatSync(abs);
    if (linkStats.isSymbolicLink()) return;
    const real = realpathSync(abs);
    if (!withinRoot(real)) return;
    const rel = relative(cwd, abs) || '.';
    if (respectGitignore && rel !== '.' && ignored(rel, patterns)) return;
    if (abs === excluded) return;
    if (visited.has(abs)) return;
    visited.add(abs);

    const stats = statSync(abs);
    if (stats.isDirectory()) {
      for (const entry of readdirSync(abs).sort((a, b) => a.localeCompare(b))) {
        if (entry === '.git' || entry === 'node_modules' || entry === 'dist') continue;
        visit(resolve(abs, entry), respectGitignore);
      }
      return;
    }

    if (stats.isFile() && ['.md', '.markdown'].includes(extname(abs).toLowerCase())) out.push(abs);
  }

  for (const input of queue) visit(resolve(cwd, input), !explicit);
  if (explicit && out.length === 0) {
    throw new Error(`No Markdown files found for explicit path${inputs.length === 1 ? '' : 's'}: ${inputs.join(', ')}`);
  }
  return out.sort((a, b) => relative(cwd, a).localeCompare(relative(cwd, b)));
}

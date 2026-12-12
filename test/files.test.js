import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { collectMarkdownFiles } from '../dist/files.js';

function withFixture(run) {
  const cwd = mkdtempSync(join(tmpdir(), 'runbooklint-files-'));
  try {
    mkdirSync(join(cwd, 'ignored-docs'));
    writeFileSync(join(cwd, '.gitignore'), 'ignored-docs/\nignored.md\n');
    writeFileSync(join(cwd, 'included.md'), '# Included\n');
    writeFileSync(join(cwd, 'ignored.md'), '# Ignored\n');
    writeFileSync(join(cwd, 'ignored-docs', 'runbook.md'), '# Explicit directory\n');
    run(cwd);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}

test('explicit ignored Markdown files are collected', () => {
  withFixture((cwd) => {
    assert.deepEqual(collectMarkdownFiles(cwd, ['ignored.md']), [join(cwd, 'ignored.md')]);
  });
});

test('explicit ignored directories are traversed', () => {
  withFixture((cwd) => {
    assert.deepEqual(collectMarkdownFiles(cwd, ['ignored-docs']), [join(cwd, 'ignored-docs', 'runbook.md')]);
  });
});

test('directory discovery excludes only the exact requested report path', () => {
  withFixture((cwd) => {
    writeFileSync(join(cwd, 'report.md'), '# Existing report\n');
    mkdirSync(join(cwd, 'nested'));
    writeFileSync(join(cwd, 'nested', 'report.md'), '# Same basename\n');
    assert.deepEqual(collectMarkdownFiles(cwd, ['.'], join(cwd, 'report.md')), [
      join(cwd, 'ignored-docs', 'runbook.md'),
      join(cwd, 'ignored.md'),
      join(cwd, 'included.md'),
      join(cwd, 'nested', 'report.md'),
    ]);
  });
});

test('default discovery continues to respect gitignore', () => {
  withFixture((cwd) => {
    assert.deepEqual(collectMarkdownFiles(cwd, []), [join(cwd, 'included.md')]);
  });
});

test('default discovery supports single-character and bracket-class gitignore wildcards', () => {
  withFixture((cwd) => {
    writeFileSync(join(cwd, '.gitignore'), 'guide?.md\nchapter[12].md\n');
    writeFileSync(join(cwd, 'guide1.md'), '# One character\n');
    writeFileSync(join(cwd, 'guides.md'), '# One character\n');
    writeFileSync(join(cwd, 'guide12.md'), '# Two characters\n');
    writeFileSync(join(cwd, 'chapter1.md'), '# Bracket match\n');
    writeFileSync(join(cwd, 'chapter2.md'), '# Bracket match\n');
    writeFileSync(join(cwd, 'chapter3.md'), '# Bracket non-match\n');
    assert.deepEqual(collectMarkdownFiles(cwd, []), [
      join(cwd, 'chapter3.md'),
      join(cwd, 'included.md'),
      join(cwd, 'ignored-docs', 'runbook.md'),
      join(cwd, 'ignored.md'),
      join(cwd, 'guide12.md'),
    ].sort((a, b) => a.localeCompare(b)));
  });
});

test('default discovery supports gitignore double-star directory matching', () => {
  withFixture((cwd) => {
    mkdirSync(join(cwd, 'docs', 'guides', 'nested'), { recursive: true });
    writeFileSync(join(cwd, '.gitignore'), 'docs/**/draft.md\n');
    writeFileSync(join(cwd, 'docs', 'draft.md'), '# Root draft\n');
    writeFileSync(join(cwd, 'docs', 'guides', 'draft.md'), '# Nested draft\n');
    writeFileSync(join(cwd, 'docs', 'guides', 'nested', 'draft.md'), '# Deep draft\n');
    writeFileSync(join(cwd, 'docs', 'guides', 'keep.md'), '# Keep\n');
    assert.deepEqual(collectMarkdownFiles(cwd, []), [
      join(cwd, 'docs', 'guides', 'keep.md'),
      join(cwd, 'ignored-docs', 'runbook.md'),
      join(cwd, 'ignored.md'),
      join(cwd, 'included.md'),
    ].sort((a, b) => a.localeCompare(b)));
  });
});

test('default discovery honors ordered gitignore negation', () => {
  withFixture((cwd) => {
    writeFileSync(join(cwd, '.gitignore'), '*.md\n!included.md\n');
    assert.deepEqual(collectMarkdownFiles(cwd, []), [join(cwd, 'included.md')]);
  });
});

test('later gitignore rules can exclude a re-included Markdown file', () => {
  withFixture((cwd) => {
    writeFileSync(join(cwd, '.gitignore'), '*.md\n!included.md\nincluded.md\n');
    assert.deepEqual(collectMarkdownFiles(cwd, []), []);
  });
});

test('explicit Markdown files remain checked when gitignore negates other paths', () => {
  withFixture((cwd) => {
    writeFileSync(join(cwd, '.gitignore'), '*.md\n!included.md\n');
    assert.deepEqual(collectMarkdownFiles(cwd, ['ignored.md']), [join(cwd, 'ignored.md')]);
  });
});

test('explicit inputs without Markdown files fail loudly', () => {
  withFixture((cwd) => {
    assert.throws(
      () => collectMarkdownFiles(cwd, ['.gitignore']),
      /No Markdown files found for explicit path/,
    );
  });
});

test('directory discovery skips symlinked directories and cycles', () => {
  withFixture((cwd) => {
    const outside = mkdtempSync(join(tmpdir(), 'runbooklint-outside-'));
    try {
      writeFileSync(join(outside, 'outside.md'), '# Outside\n');
      symlinkSync(outside, join(cwd, 'linked-outside'), 'dir');
      symlinkSync(cwd, join(cwd, 'cycle'), 'dir');
      assert.deepEqual(collectMarkdownFiles(cwd, []), [join(cwd, 'included.md')]);
    } finally {
      rmSync(outside, { recursive: true, force: true });
    }
  });
});

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const ci = readFileSync('.github/workflows/ci.yml', 'utf8');
const release = readFileSync('.github/workflows/release.yml', 'utf8');

function matrixVersions(workflow, label) {
  const match = workflow.match(/matrix:\s*\n\s+node-version:\s*\[([^\]]+)\]/);
  assert.ok(match, `${label} must declare a node-version matrix`);
  return [...match[1].matchAll(/['"](\d+)['"]/g)].map((entry) => entry[1]).sort();
}

assert.deepEqual(
  matrixVersions(release, 'release verification'),
  matrixVersions(ci, 'CI'),
  'release verification must cover the same Node versions as CI',
);
assert.match(
  release,
  /node-version:\s*\$\{\{\s*matrix\.node-version\s*\}\}/,
  'release verification must run setup-node with its matrix version',
);
assert.match(
  release,
  /if:\s*matrix\.node-version\s*==\s*['"]24['"]/,
  'release artifacts must be uploaded by only one matrix job',
);

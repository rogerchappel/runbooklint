# RunbookLint

RunbookLint is a local-first Markdown linter for operational runbooks. It turns release, incident, support, and agent handoff docs into checkable procedures by flagging missing safety sections, risky commands, undefined placeholders, and vague operational language.

It never executes commands and never calls hosted APIs.

## Quickstart

```sh
npm install
npm run build
node dist/cli.js check fixtures/clean-release.md
```

The package is not yet available from npm. Until the first release is published,
use the checkout commands above. A clean source checkout does not include the
`dist/` files referenced by the package's `main`, `types`, `exports`, and `bin`
entries, so build before importing the library or invoking the CLI. For local
package consumers, run `npm ci` followed by `npm run build`; then import from the
checkout or install the built package artifact. After a release appears on npm,
install the CLI globally and run the same check from any repository:

```sh
npm install -g runbooklint
runbooklint check docs --fail-on warning
```

Initialize a project policy:

```sh
node dist/cli.js init --preset oss-release
```

Check a directory and fail CI on warnings or errors:

```sh
node dist/cli.js check docs --format json --fail-on warning
```

## CLI

```sh
runbooklint check [paths...] [--format markdown|json] [--fail-on info|warning|error] [--output file] [--policy file]
runbooklint init [--preset oss-release|incident|agent-handoff] [--print] [--force]
```

### Reports

Markdown is the default report format. JSON is stable and deterministic for automation.
Markdown reports render rule IDs and file locations as safely delimited inline
code. Finding messages and suggestions escape Markdown punctuation and convert
line breaks to `<br>`, so policy-controlled text remains readable without
creating headings, lists, links, or other report structure. JSON values are
emitted unchanged.
Explicit file and directory paths are always checked, even when they match
`.gitignore`. When no paths are supplied, recursive discovery starts from the
current directory and skips ignored paths. Rules are evaluated in order, and
`!` rules can re-include files (for example, `*.md` followed by `!keep.md`).
An explicit selection that contains
no Markdown files exits with an error instead of reporting an empty clean run.
When `--output` names a Markdown file, directory and default discovery exclude
that exact file so repeated runs never lint their own report; other files with
the same basename remain eligible. An output path that resolves to an explicitly
selected Markdown file is rejected before writing, whether either path is
relative or absolute, so a source runbook cannot be overwritten.

```sh
node dist/cli.js check fixtures --format markdown --output reports/runbooklint.md
node dist/cli.js check fixtures --format json --output reports/runbooklint.json
```

## What it checks

- Required sections such as purpose, scope, prerequisites, procedure, validation, and rollback.
- Owner or handoff contacts.
- Environment scope.
- Shell code fences containing dangerous patterns such as `rm -rf`, `sudo`, `curl | bash`, force pushes, and production-impacting commands. Both backtick (`` ```bash ``) and tilde (`~~~bash`) CommonMark fence syntax are supported, including longer matching delimiters and info strings.
- TODO/TBD/FIXME placeholders.
- Undefined `{{VARIABLE}}` and `${VARIABLE}` placeholders.
- Banned vague phrases configured by policy.

## Policy configuration

RunbookLint loads `.runbooklint.json` from the current directory unless `--policy` is supplied. See [docs/POLICY.md](docs/POLICY.md) for the full policy reference.

```json
{
  "requiredHeadings": ["purpose", "scope", "prerequisites", "procedure", "validation", "rollback"],
  "ownerHeadings": ["owner", "contacts"],
  "environmentHeadings": ["scope", "environment"],
  "requiredVariableDefinitions": ["OWNER", "TARGET_ENV"],
  "allowMissingOwner": false
}
```

Generate preset policies with:

```sh
node dist/cli.js init --preset oss-release --print
node dist/cli.js init --preset incident --print
node dist/cli.js init --preset agent-handoff --print
```

## CI usage

```yaml
- run: npm ci
- run: npm test
- run: npm run check
- run: npm run build
- run: npm run docs:check
```

`docs:check` lints `fixtures/clean-release.md`, an intentionally conforming
runbook, and fails on warnings or errors. The repository's `docs/` directory
contains product and policy reference documents rather than operational
runbooks, so it is not used as the CI lint target.

## Safety model

RunbookLint is conservative. It parses Markdown and reports likely issues; it does not execute runbook commands, mutate infrastructure, evaluate shell expansions, or contact external services. Treat findings as review prompts, not a replacement for human operational judgment.

## Limitations

- Markdown parsing is intentionally lightweight and optimized for runbooks, not every CommonMark edge case. Inline links support balanced parentheses, angle-bracket destinations such as `[guide](<docs/release guide.md>)`, and optional quoted titles. Destinations are checked as written after removing the angle brackets; percent-encoded or backslash-escaped paths are not decoded.
- Risk rules are pattern-based and can produce false positives or false negatives.
- `.gitignore` support covers ordered ignore and negation rules with `*`, `?`, and bracket character classes (including ranges and `!` negation). Slash-containing patterns are relative to the repository root; slash-free patterns match a path component at any depth. Nested `.gitignore` files, `**`, escaped leading `#` or `!`, and Git's parent-directory re-inclusion behavior are not supported.
- Inline suppressions and SARIF output are planned but not yet implemented.

## Development

```sh
npm install
npm test
npm run check
npm run build
npm run docs:check
npm run smoke
npm run package:smoke
npm run release:check
bash scripts/validate.sh
```

`release:check` exercises the compiled CLI, fixture tests, smoke script, and
an installed CLI from the packed artifact so the release candidate is reviewable
before tagging. Pull requests that change release inputs also run
`npm publish --dry-run --access public`.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## Security

See [SECURITY.md](SECURITY.md). Please do not include secrets or private incident data in bug reports.

## License

MIT

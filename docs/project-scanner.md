# Project Scanner

The scanner is a deterministic inventory tool. It examines the extracted filesystem of an imported project and produces a structured, versioned JSON inventory. It reports verified facts only. It never executes project code and never explains how a project works.

Phase 3 scope is limited to inventory. Static code analysis, AI analysis, documentation generation, screenshot management, and PDF export are implemented in later phases.

## Pipeline

```
ProjectScanner
├── Workspace Validator        project ID -> storage workspace lookup
├── File System Walker         bounded recursive traversal
├── File Classifier            extension and filename based categorization
├── Language Detector          extension to language mapping
├── Manifest Detector          dependency and config manifests with safe parsing
├── Project Root Detector      root candidates with evidence and confidence
├── Framework Evidence         evidence-based framework and tool detection
├── Scan Limit Manager         enforced during traversal, not afterwards
├── Warning Collector          bounded, non-fatal diagnostics
└── Inventory Builder          versioned JSON serialization
```

## Workspace validation

The scanner accepts a validated project ID. It resolves the source directory through the existing storage abstraction (`getSourceDir`). Incoming project IDs must match the UUID v4 format enforced by `isValidProjectId`; anything else is rejected with `INVALID_PROJECT_ID`. Arbitrary filesystem paths are never accepted from the client.

Before read queries such as scan results, warnings, or errors, access is validated again. Failing scans never leak internal filesystem paths to the client.

## File system walker

The walker enumerates files and directories recursively and enforces limits during traversal rather than after the fact. When a limit is reached, the scan returns status `partial` with warnings instead of silently reporting an incomplete inventory as complete.

Collected facts:

- Normalized relative paths, always relative to the project source directory
- File size in bytes and file extension in lowercase
- Directory entries with a recursive file count and an emptiness flag
- Total scanned bytes
- Progress reported incrementally to the status file

Resource behavior:

- Limits are checked before each entry, so a huge project stops early
- Files above `maxFileSizeBytes` are recorded as metadata only and flagged with a `LARGE_FILE` warning; contents are never loaded
- Every directory read failure is recorded as an error entry and traversal continues with sibling entries
- A seen-path set prevents revisiting the same entry
- Symbolic links that resolve outside the workspace are skipped with a `SYMLINK_ESCAPE` warning
- Entry paths are revalidated with `validateSafeRelativePath` from the Phase 2 path security module, so path traversal is rejected even if it reaches the walker

## File classification

Classification is deterministic and driven by basename and extension only. File contents are never inspected to decide a category or language, because a filename claim cannot be trusted at this stage.

| Category | Meaning |
| --- | --- |
| `source` | Recognized source files |
| `header` | C/C++ header files |
| `test` | Test files identified by naming convention or test directory |
| `config` | Configuration files such as `Dockerfile`, `Makefile`, `tsconfig.json` |
| `manifest` | Dependency and build manifests such as `package.json`, `Cargo.toml` |
| `documentation` | Markdown, reStructuredText, plain text docs |
| `asset` | Binary assets and static resources |
| `generated` | Files inside a generated directory such as `node_modules`, `dist`, `build` |
| `lockfile` | Dependency lockfiles |
| `environment` | `.env` and environment-specific variants |
| `unknown` | Unrecognized extensions |

The `language` field is populated only for source and header files. Manifest files carry `language: null` and expose their ecosystem through the `format` field on the manifest record instead, so the `languages` summary is never polluted by build files.

Language mapping covers C/C++, JavaScript and TypeScript, Python, Java, C#, Go, Rust, PHP, Ruby, Kotlin, Swift, Dart, Scala, Lua, R, Julia, Elixir, Erlang, Haskell, Clojure, F#, Visual Basic, Groovy, Perl, Shell, PowerShell, SQL, HTML, CSS, SCSS, Sass, Less, Vue, and Svelte.

Extensionless files whose filenames identify a known format are recognized, including `Dockerfile`, `Makefile`, `CMakeLists.txt`, `Jenkinsfile`, `Gemfile`, `Rakefile`, `Procfile`, and `Vagrantfile`.

When classification is ambiguous, the file is recorded as `unknown` rather than guessed.

## Manifest discovery

Manifests are discovered without running package managers or project commands. Supported formats include `package.json`, `package-lock.json`, `pnpm-lock.yaml`, `yarn.lock`, `bun.lock`, `pyproject.toml`, `requirements.txt`, `Pipfile`, `poetry.lock`, `Cargo.toml`, `Cargo.lock`, `go.mod`, `go.sum`, `pom.xml`, `build.gradle`, `build.gradle.kts`, `composer.json`, `Gemfile`, `Gemfile.lock`, `CMakeLists.txt`, `Makefile`, `Dockerfile`, `docker-compose.yml`, and `compose.yaml`.

Manifests are only considered within three path segments of the workspace root to avoid scanning vendored copies of manifests deep inside generated trees.

Where a safe text parser exists, declared dependency names are extracted from `package.json`, `pyproject.toml`, `requirements.txt`, `Cargo.toml`, `go.mod`, and `pom.xml`. Declared dependencies are recorded separately from anything that would imply an installed package. A malformed manifest yields an empty dependency list rather than a failed scan, so a single broken file cannot break the inventory.

Environment variable values and secret contents are never included in any record.

## Project root detection

A ZIP may contain a wrapper directory, and a repository may contain multiple applications. Root detection therefore produces candidates, never a single forced answer.

Evidence is split into two tiers:

- Strong markers: dependency manifests, `CMakeLists.txt`, `Makefile`, `Dockerfile`, `.git`
- Weak markers: `README.md`, `README.rst`, `README.txt`

Rules:

- A root candidate with at least one strong marker is `high` confidence
- A root candidate supported only by weak markers is `medium` for the workspace root and `low` for a subdirectory
- Monorepo workspaces under `apps/` and `packages/` are evaluated as candidates as well

Files outside any selected root are never discarded. If root detection is ambiguous, the complete inventory is preserved and the ambiguity is reported through the `roots` array.

## Framework evidence

Framework detection is evidence-based and never claims runtime usage. A declaration in a manifest is recorded as exactly that: a declaration.

Each detection includes the evidence strings that produced it, for example:

```json
{
  "name": "React",
  "confidence": "high",
  "evidence": ["Dependency: react", "Dependency: react-dom"]
}
```

Confidence is lowered to `medium` when only part of the expected evidence is present. CMake, Rust, Go, and Docker are detected from their configuration files. No framework is claimed solely because a dependency exists, and no data structure or algorithm inference happens in this phase.

## Generated directories and binary files

Generated directory names are matched on any path segment, not only the immediate parent, so `node_modules/lodash/index.js` is classified as generated while `dist/bundle.js` also is.

`node_modules`, `.git`, `dist`, `build`, `coverage`, `vendor`, `target`, `__pycache__`, `.next`, `.nuxt`, `.turbo`, `.parcel-cache`, `.cache`, `.pytest_cache`, `.mypy_cache`, `.tox`, `.venv`, `venv`, `.idea`, `.vscode`, `.vs`, `tmp`, and `temp` are recognized. These paths are classified and recorded, not blindly dropped, and exclusion patterns are intended to become configurable.

Binary detection is extension-based. Binary files are recorded with metadata only and `includedInDetail` is set to `false`, so later phases cannot treat them as source.

## Scan limits

Limits are enforced during traversal.

| Limit | Default | Purpose |
| --- | --- | --- |
| `maxFiles` | 50,000 | Maximum file records collected |
| `maxDirectories` | 5,000 | Maximum directory records collected |
| `maxBytes` | 524,288,000 | Maximum total scanned bytes |
| `maxDepth` | 30 | Maximum nesting depth from the source root |
| `maxFileSizeBytes` | 10,485,760 | Largest file considered for detail |

These map to the `SCAN_MAX_*` environment variables in `packages/config`.

When any limit is reached, the scan returns `status: "partial"` and `truncated: true` with a specific warning code (`FILE_LIMIT`, `DIR_LIMIT`, `BYTE_LIMIT`, `DEPTH_LIMIT`). A partial inventory is never reported as complete.

## Inventory schema

```json
{
  "schemaVersion": 1,
  "projectId": "project-id",
  "status": "completed",
  "startedAt": "ISO-8601 timestamp",
  "completedAt": "ISO-8601 timestamp",
  "summary": {
    "totalFiles": 0,
    "totalDirectories": 0,
    "totalBytes": 0,
    "languages": [{ "name": "TypeScript", "fileCount": 0, "totalBytes": 0 }],
    "manifests": [{ "relativePath": "package.json", "format": "npm", "dependencies": [] }],
    "frameworkEvidence": [{ "name": "React", "confidence": "high", "evidence": ["Dependency: react"] }]
  },
  "roots": [{ "relativePath": ".", "confidence": "high", "evidence": ["Found package.json"] }],
  "files": [
    {
      "relativePath": "src/index.ts",
      "category": "source",
      "extension": ".ts",
      "size": 0,
      "language": "TypeScript",
      "includedInDetail": true,
      "isBinary": false,
      "isGenerated": false
    }
  ],
  "directories": [{ "relativePath": "src", "fileCount": 0, "isEmpty": false }],
  "warnings": [{ "code": "SECRET_FILE", "message": "text", "filePath": "optional" }],
  "errors": [{ "code": "READ_DIR_ERROR", "message": "text", "filePath": "optional" }],
  "limits": {},
  "truncated": false
}
```

Records are sorted deterministically. Source contents, secret values, and absolute server paths are never serialized.

Status values: `queued`, `scanning`, `completed`, `partial`, `failed`. `partial` and `failed` are reported distinctly from `completed`.

## API

All endpoints are mounted under `/api` and follow existing validation and error conventions.

| Method | Path | Description |
| --- | --- | --- |
| POST | `/api/projects/:projectId/scan` | Start a scan. Returns 409 if a scan is already running for that project |
| GET | `/api/projects/:projectId/scan/status` | Status and progress |
| GET | `/api/projects/:projectId/scan/summary` | Summary counts, languages, manifests, framework evidence |
| GET | `/api/projects/:projectId/scan/files?page=&pageSize=` | Paginated file inventory, `pageSize` capped at 200 |
| GET | `/api/projects/:projectId/scan/tree` | Directory tree |
| GET | `/api/projects/:projectId/scan/warnings` | Scan warnings |
| GET | `/api/projects/:projectId/scan/errors` | Scan errors |

Error responses use `{ "error": { "code": "...", "message": "..." } }`. Known codes: `INVALID_PROJECT_ID` (400), `SCAN_IN_PROGRESS` (409), `NOT_FOUND` (404), `SCAN_ERROR` (500).

Concurrent scans of the same project are blocked by an in-process guard so a second request cannot corrupt inventory state. Results are written atomically at completion, and a failed scan is persisted as a `failed` record so it can be retried.

## Security controls

- Imported repositories are treated as untrusted input
- No project code, script, package lifecycle script, compiler, or binary is executed
- No package manager, shell, or build system is invoked
- No repository contents are transmitted to an external AI provider
- File access is confined to the authorized workspace
- Project access is validated before reading any scan result
- Symlinks resolving outside the workspace are skipped
- Path traversal is rejected using the Phase 2 path security module
- Environment file names are reported; their values are never included
- Resource usage is bounded and limits return actionable warnings

## Known limitations

- Concurrency protection is in-process. A multi-instance deployment would need a shared lock.
- Dependency extraction is regex based for `pyproject.toml`, `Cargo.toml`, `go.mod`, and `pom.xml`. These read declared intent, not resolved dependency graphs.
- Language detection is extension based. A misnamed file is classified by its extension.
- Generated directory policy is fixed; configurable exclusion patterns are not yet implemented.
- The scanner reports only top-level root candidates for monorepos, not a full workspace graph.

# Architecture

## Overview

This is a monorepo for an AI-powered project documentation generator. It uses npm workspaces to manage the frontend, backend, and shared packages from a single root.

## Structure

```
project-documentation-generator/
  apps/
    web/          React + TypeScript + Vite frontend
    api/          Node.js + Express + TypeScript backend
  packages/
    types/        Shared TypeScript type definitions
    shared/       Shared constants and utilities
    config/       Shared configuration module
  docs/           Architecture and design documentation
  scripts/        Automation scripts
```

## Design Decisions

### Monorepo with npm workspaces

A monorepo keeps the frontend, backend, and shared code in one repository with a single install step. npm workspaces are used instead of external tools like Turborepo or Nx to avoid unnecessary complexity at this stage.

### Package boundaries

- `packages/types` contains only TypeScript type definitions with no runtime logic. Both the frontend and backend depend on it for shared domain types.
- `packages/shared` contains runtime constants and pure utility functions that both apps need.
- `packages/config` centralizes environment variable access so configuration is never scattered across files.

### Frontend organization

The frontend uses feature-based organization under `src/features/`. Each feature folder represents a domain capability (project import, analysis, documentation, screenshots, preview, export). Shared UI components live in `src/components/`, route definitions in `src/routes/`, and API communication in `src/services/`.

### Backend organization

The backend follows a layered architecture:

- `controllers/` handle HTTP request/response concerns
- `services/` contain business logic
- `repositories/` will handle data persistence
- `routes/` map URL paths to controllers
- `middlewares/` handle cross-cutting concerns like error handling and validation
- `lib/` contains reusable backend utilities

Business logic stays out of route handlers. AI provider integrations will live in `services/ai/` behind a common interface so providers can be swapped without affecting controllers.

### Project scanner (Phase 3)

The scanner lives in `apps/api/src/services/scanner/` and is completely independent of HTTP controllers and AI providers. It accepts a validated project ID and resolves the workspace through the existing storage abstraction. It never accepts an arbitrary filesystem path from the browser.

Module responsibilities:

| Module | Responsibility |
| --- | --- |
| `scan-types.ts` | Typed inventory contract, scan status values, and default limits |
| `file-walker.ts` | Safe recursive directory walker with limit enforcement |
| `file-classifier.ts` | Deterministic extension and filename based file classification |
| `manifest-detector.ts` | Dependency and configuration manifest discovery and safe parsing |
| `project-root-detector.ts` | Project root candidates with evidence and confidence |
| `framework-evidence.ts` | Evidence-based framework and tool detection |
| `scan-service.ts` | Orchestration, concurrency guard, persistence, and read queries |
| `index.ts` | Public scanner API surface |

Scan output is stored as versioned JSON under `projects/<projectId>/scan/`, separate from extracted source code:

- `scan-result.json` — the full inventory
- `scan-status.json` — coarse progress and status for polling

The scanner never executes imported code. It does not invoke package managers, compilers, shell scripts, build systems, or project binaries, and it does not send repository contents to any external provider. File access is confined to the authorized workspace, symlinks that resolve outside the workspace are skipped with a warning, and entry paths are revalidated with the Phase 2 path security module.

### Domain pipeline

The conceptual data flow is:

Project Import -> Project Scanner -> Code Analysis -> AI Analysis -> Project Knowledge -> Documentation Generator -> Screenshot Manager -> Documentation Preview -> PDF Export

Each stage is independent and communicates through well-defined types from `packages/types`. The scanner extracts deterministic information (file structure, dependencies, symbols) while AI services handle higher-level interpretation (purpose, architecture reasoning, documentation prose). The scanner deliberately stops at verified facts: it records what files exist, which languages and manifests were found, and what evidence supports each framework detection. It does not extract functions or classes, parse ASTs, detect algorithms or data structures, or write documentation.

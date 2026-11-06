# Project Documentation Generator

AI-powered documentation generator for software projects.

## Tech Stack

- Frontend: React, TypeScript, Vite
- Backend: Node.js, Express, TypeScript (ES modules)
- Monorepo: npm workspaces

## Getting Started

```bash
npm install
cp .env.example .env
npm run dev
```

## Project Structure

See [docs/architecture.md](docs/architecture.md) for full architecture details.

See [docs/design-system.md](docs/design-system.md) for the design system specification.

See [docs/project-scanner.md](docs/project-scanner.md) for the Phase 3 scanner specification.

## Scripts

- `npm run dev` - Run both API and web dev servers
- `npm run dev:api` - Run only the API server
- `npm run dev:web` - Run only the web dev server
- `npm run build` - Build all packages
- `npm run lint` - Lint all code
- `npm run typecheck` - Type-check all packages
- `npm run test` - Run tests

## Phases

This project is built in controlled phases:

- Phase 0: Project architecture and structure (complete)
- Phase 1: UI foundation and Premium Gold design system (complete)
- Phase 2: Project import and ingestion (complete)
- Phase 3: Universal project scanner (complete)

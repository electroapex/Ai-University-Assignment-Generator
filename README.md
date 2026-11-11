# DocForge - AI Project Documentation Generator

Upload a project **ZIP** (any size) and get a professional, structured document:
cover page, abstract, table of contents with page numbers, 13 chapters (introduction, tech stack,
architecture, core features, data structures & algorithms, data design, API/UI, workflow, security,
installation, testing, limitations, conclusion) and **screenshot slots** that tell you exactly which
screen to capture. Export as **PDF** (real vector PDF via pdfmake - no `window.print`), **Word (.docx)** or Markdown.

## Run it

```bash
npm run install:all     # installs root, server and client dependencies
npm run dev             # API on :3002 + web app on http://localhost:5174
```

Production style (single port):

```bash
npm run build           # builds the web app
npm start               # http://localhost:3002
```

Configuration lives in `.env` (your Gemini key is already there). No Gemini key handy? Try the whole UI with a fake AI:

```bash
AI_PROVIDER=mock npm run dev
```

## How it works

1. **Upload** - the ZIP is streamed straight to disk (no size limit, no memory buffering). `node_modules`, build folders and binaries are skipped without being extracted.
2. **Scan** - languages, line counts, dependency manifests, endpoints, env variables and data-structure/algorithm signals (heaps, trees, graphs, queues, caches, sorting, matching engines...) are detected statically.
3. **Understand** - one AI call builds a project profile (what it is, features, architecture style, which structures/algorithms are really used).
4. **Write** - one AI call **per chapter**, each fed with the most relevant code for that chapter. Chapters that come back too thin get an automatic expansion pass. Progress is shown live; failed chapters can be regenerated individually.
5. **Edit** - click any text to edit it, delete blocks, upload/paste screenshots into the slots, regenerate a chapter. Everything autosaves.
6. **Export** - PDF / Word / Markdown. The "PDF preview" tab shows exactly what the PDF will look like.

The writing prompts forbid file paths and file-by-file listings: the document explains **what the system does, how each mechanism works,
which data structures/algorithms solve which problem, and which stack is used**.

## Layout

```
server/   Express API: streaming upload, zip scanner, analysis, Gemini client, prompts, pipeline
client/   React + Vite web app, pdfmake/docx exporters
shared/   Types and the tiny inline-markup parser used by the preview, PDF and Word exporters
storage/  (created at runtime) uploads, jobs and generated documents
```

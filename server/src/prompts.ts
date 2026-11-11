import type { Analysis, AnalysisCache } from './analyze.js';
import { selectDigest } from './analyze.js';
import type { Depth, Tone } from '../../shared/types.js';
import { config } from './config.js';

export interface SectionDef {
  key: string;
  title: (p: any) => string;
  words: number;
  include?: (p: any) => boolean;
  brief: (p: any, a: Analysis) => string;
  pathRe?: RegExp;
  contentRe?: RegExp;
  useDsaFiles?: boolean;
  budget: number;
  perFile?: number;
  outline?: boolean;
  noCode?: boolean;
  screenshots: string; // guidance on screenshot blocks
}

const DOC_SHOT_NONE = 'Do not add screenshot blocks in this section.';

export const SECTIONS: SectionDef[] = [
  {
    key: 'introduction',
    title: () => 'Introduction',
    words: 380,
    budget: 32000,
    pathRe: /readme|index|main|app\./i,
    outline: true,
    screenshots: DOC_SHOT_NONE,
    brief: () => `Write the Introduction of the document with these h3 subsections:
- "Project Overview": what the system is, who it is for and what it delivers (2 paragraphs).
- "Problem Statement": the real-world problem the project addresses and why a solution like this is valuable. Infer it from the code and README; stay honest and specific.
- "Objectives": 5-7 concrete bullet points (start each with a verb).
- "Intended Users": a table with columns User | Need | How the project helps.
- "Scope": one short paragraph plus two bullet lists worth of content merged into one table "In scope | Out of scope" (two columns).`,
  },
  {
    key: 'technology',
    title: () => 'Technology Stack',
    words: 340,
    budget: 14000,
    pathRe: /package\.json|requirements|pom\.xml|composer|docker|vite|tsconfig|webpack|config/i,
    screenshots: DOC_SHOT_NONE,
    brief: () => `Write the Technology Stack section:
- One short paragraph on the overall stack approach.
- A table (Layer | Technology | Role in the project) covering every meaningful technology that is evidenced (language, frontend, backend, database/storage, build tooling, testing, AI/third-party services, deployment).
- Then an h3 per major layer (Frontend, Backend, Data, Tooling... only those that exist) with 3-4 sentences each on HOW the technology is used in this project and WHY it suits it. Be concrete (e.g. which hooks/state patterns, how requests are handled, how data is persisted).
Do not list versions unless they appear in the manifests.`,
  },
  {
    key: 'architecture',
    title: () => 'System Architecture',
    words: 420,
    budget: 52000,
    pathRe: /(^|\/)(main|index|app|server|routes?|controllers?|services?|core|engine|store|context)\b/i,
    outline: true,
    screenshots: DOC_SHOT_NONE,
    brief: (p) => `Write the System Architecture section:
- "Architectural Style": the overall style (${p?.architectureStyle || 'e.g. layered client-server, modular monolith, event-driven'}) and why it fits.
- "Major Components": table Component | Responsibility | Collaborates with. Name components by what they do (e.g. "Order Matching Engine"), NOT by file name.
- "End-to-End Flow": a "flow" block with 5-7 steps showing how a typical request/operation travels through the system.
- "Layering and Separation of Concerns": explain how responsibilities are divided and how components communicate.
- "Design Patterns": bullets naming each pattern actually used (e.g. Repository, Observer, Middleware chain, Strategy) with where/why in functional terms.`,
  },
  {
    key: 'features',
    title: () => 'Core Features and Functionality',
    words: 700,
    budget: 80000,
    perFile: 6500,
    outline: true,
    contentRe: /\b(function|def|class|route|component)\b/,
    screenshots: 'Add 2 screenshot blocks (or terminal/API-client captures if the project has no UI), each placed right after the feature it illustrates.',
    brief: (p) => `This is the MAIN section of the document. Describe the 6-9 most important features/capabilities of the project (${(p?.keyCapabilities || []).slice(0, 8).join('; ')}).
For EACH feature use an h3 with the feature name, then:
 1. what the feature does for the user / system (1 paragraph),
 2. how it works internally: the logic, rules, validations, data involved, algorithms, edge cases handled (1-2 paragraphs or bullets),
 3. the outcome / benefit.
Finish with a summary table Feature | What it does | Key technique.
Explain behaviour in depth; do not just restate names.`,
  },
  {
    key: 'dsa',
    title: (p) => (p?.hasDsa ? 'Data Structures and Algorithms' : 'Core Logic and Design Patterns'),
    words: 660,
    budget: 80000,
    perFile: 9000,
    useDsaFiles: true,
    outline: false,
    screenshots: DOC_SHOT_NONE,
    brief: (p, a) => p?.hasDsa
      ? `Write the Data Structures and Algorithms section. This is a key section, so be precise and technical.
Detected signals (hints only - verify against the code, ignore any that are not really used): ${a.dsa.map(d => d.name).join('; ') || 'none detected automatically'}.
- Intro paragraph: the role DSA plays in this project.
- Summary table: Structure/Algorithm | Purpose in the project | Time complexity (key operations).
- Then an h3 for EACH significant structure/algorithm actually implemented or deliberately used (typically 3-7). For each give, in this order:
  **Problem it solves** - in terms of the application's functionality;
  **How it is implemented** - internal representation (fields, node layout, ordering rules) and the key operations step by step;
  **Complexity and rationale** - cost of operations and why it was chosen over the alternatives.
- Include at most two short "code" blocks (<= 14 lines each, concise real code or pseudocode) for the most important algorithms.
- End with a callout about how these choices affect performance.
Only document what the code evidences. Built-in collections (Map, dict, array) count only if used in an algorithmically meaningful way - say so explicitly.`
      : `This project has no classic textbook data-structure implementations, so write "Core Logic and Design Patterns" instead:
- Intro paragraph on the non-trivial logic in the project.
- An h3 for each important algorithm / computation / business rule / state-machine / pipeline (3-6), each explaining the problem it solves, how it works step by step, edge cases, and complexity or performance notes where relevant.
- A "Design Patterns and Techniques" subsection (bullets) for patterns used and why.
- At most two short "code" blocks (<= 14 lines) for the most important logic.
- A summary table Concept | Purpose | Where it matters (functionally).
Only document what the code evidences.`,
  },
  {
    key: 'data',
    title: (p) => (p?.hasDatabase ? 'Database and Data Design' : 'Data and State Management'),
    words: 360,
    budget: 50000,
    pathRe: /(models?|schemas?|entit(y|ies)|migrations?|db|database|store|state|context|reducers?|repositor)/i,
    contentRe: /CREATE TABLE|Schema\(|mongoose|sequelize|prisma|@Entity|useState|createContext|redux|localStorage/i,
    screenshots: DOC_SHOT_NONE,
    brief: (p) => p?.hasDatabase
      ? `Write the Database and Data Design section:
- Intro: the persistence approach and why it fits.
- Entities table: Entity | Purpose | Key attributes.
- "Relationships": explain how entities relate (1:N, N:M) in prose.
- "Data Integrity and Access Patterns": constraints, validation, indexing, typical queries/operations.
- A "code" block with a representative schema or model definition (<= 14 lines) ONLY if it adds value.`
      : `Write the Data and State Management section:
- How data is represented, held in memory, persisted (files, local storage, external services) and moved between components.
- A table Data item | Where it lives | Lifetime / how it changes.
- Data lifecycle: creation -> processing -> storage/display.
- Consistency and validation of data.`,
  },
  {
    key: 'interface',
    title: (p) => (p?.hasApi ? 'API Design' : p?.hasUi ? 'User Interface Design' : 'Interfaces and Integration'),
    words: 380,
    budget: 55000,
    pathRe: /(routes?|controllers?|api|endpoints?|handlers?|pages?|views?|components?)/i,
    screenshots: 'Add 1-2 screenshot blocks (UI screens, or API-client / terminal output when there is no UI).',
    brief: (p, a) => p?.hasApi
      ? `Write the API Design section.
Endpoints found by static scan (verify, may be incomplete): ${a.endpoints.slice(0, 25).join(' | ') || 'none found'}.
- Intro on API style and conventions (REST/GraphQL/RPC, JSON, status codes, error shape).
- Endpoint table: Method | Endpoint | Purpose (up to 15 of the most important).
- "Request Processing": validation, middleware, auth, error handling in functional terms.
- One "code" block with a representative request/response (<= 14 lines) if the shapes are clear from the code.
- One screenshot block for an API-client (Postman / browser) capture.`
      : p?.hasUi
        ? `Write the User Interface Design section: layout and navigation model, the main screens and what each lets the user do, interaction behaviour (feedback, validation, loading/empty/error states), state handling in the UI, responsiveness and UX decisions. Include a table Screen | Purpose | Main interactions. Add 1-2 screenshot blocks.`
        : `Write the Interfaces and Integration section: how users or other systems interact with the project (CLI arguments, library API, files, external services), with a table Interface | Purpose | Input/Output. Add a screenshot block of the terminal/output if applicable.`,
  },
  {
    key: 'workflow',
    title: () => 'Application Workflow',
    words: 430,
    budget: 58000,
    outline: true,
    screenshots: 'Add 2-3 screenshot blocks placed at the key steps of the workflows (UI screens, or terminal/API output when there is no UI).',
    brief: () => `Describe 2-4 end-to-end workflows (user journeys or processing pipelines) of the system.
For each: an h3 title, a numbered list "action -> system response -> data change", and for the single most important workflow a "flow" block with 5-7 steps.
Then a subsection "Data Flow" explaining how data moves between layers/components (input -> validation -> processing -> storage -> output).`,
  },
  {
    key: 'security',
    title: () => 'Security, Validation and Error Handling',
    words: 300,
    budget: 45000,
    pathRe: /(auth|middleware|security|validat|error|guard|permission|config)/i,
    contentRe: /jwt|bcrypt|token|validate|sanitize|try\s*\{|catch|cors|helmet|password/i,
    screenshots: DOC_SHOT_NONE,
    brief: () => `Write the Security, Validation and Error Handling section:
- A table Concern | Approach in the project | Benefit (input validation, authentication/authorization, secret & configuration handling, error handling/logging, resilience such as retries/timeouts, data protection).
- Then short h3 subsections for the 2-3 most significant mechanisms, explained step by step.
- A callout "Observations" with honest, constructive notes about gaps (only if evidenced).
Only describe mechanisms that exist in the code; for absent ones say they are not implemented rather than inventing them.`,
  },
  {
    key: 'installation',
    title: () => 'Installation, Configuration and Usage',
    words: 320,
    budget: 12000,
    pathRe: /package\.json|requirements|pom\.xml|composer|docker|\.env|readme|vite|config/i,
    screenshots: 'Add 1 screenshot block showing the application running (browser or terminal).',
    brief: (_p, a) => `Write the Installation, Configuration and Usage section using ONLY real commands / scripts / env variables evidenced below.
Scripts found: ${a.scripts.join(' | ') || 'none'}.
Environment variable names found: ${a.envVars.join(', ') || 'none'}.
- "Prerequisites": table Requirement | Purpose.
- "Installation": numbered steps with the real commands; use "code" blocks for command lines.
- "Configuration": table Variable | Purpose (never print secret values).
- "Running the Project": development and production commands.
- "Basic Usage": short walkthrough of first use.`,
  },
  {
    key: 'testing',
    title: () => 'Testing and Quality Assurance',
    words: 280,
    budget: 30000,
    pathRe: /(test|spec|e2e|cypress|jest|vitest|pytest|lint|eslint)/i,
    screenshots: DOC_SHOT_NONE,
    brief: (p) => p?.hasTests
      ? `Tests exist in the project. Write the Testing and Quality Assurance section: testing approach and tooling, what is covered (describe by behaviour), and quality tooling (linting, type-checking). Add a table Test area | Scenario | Expected result with 6-8 representative cases derived from the tests.`
      : `The project has no automated tests. Write the Testing and Quality Assurance section as a clearly labelled TEST PLAN: state honestly that automated tests are not present, then give a recommended strategy (unit / integration / end-to-end), the tooling that fits this stack, and a table Test area | Scenario | Expected result with 8-10 concrete cases for the project's real functionality (including the key algorithms and edge cases). Mark it "Recommended" so it is not mistaken for existing coverage.`,
  },
  {
    key: 'conclusion',
    title: () => 'Conclusion',
    words: 160,
    budget: 0,
    noCode: true,
    screenshots: DOC_SHOT_NONE,
    brief: () => `Write the Conclusion: 2-3 paragraphs only (no lists, no tables) summarising what the project achieves, the key technical strengths (mention the most notable structures/algorithms/architecture choices), and its practical value. End with a forward-looking sentence.`,
  },
];

const TONE: Record<Tone, string> = {
  academic: 'Formal academic report style suitable for a university project submission: objective, third person, precise terminology.',
  professional: 'Professional client-facing style: clear, confident, third person, focused on value and behaviour.',
  technical: 'Engineering-document style: dense, precise, implementation-oriented, assumes technical readers.',
};

export const SYSTEM_PROMPT = (tone: Tone) => `You are a senior software architect and technical writer. You write the professional documentation (project report) of a software project from its source code.

WRITING RULES
- Document FUNCTIONALITY: what the system does, how each mechanism works, which data structures/algorithms are used, why design choices were made.
- NEVER output file paths, folder trees, or file-by-file descriptions ("the file X does Y" is forbidden). You may name classes, functions, algorithms, endpoints, screens and technologies when explaining behaviour.
- Ground every statement in the supplied code/manifests. Do not invent features, numbers, benchmarks, libraries or endpoints. If something is not evidenced, leave it out.
- ${TONE[tone]}
- Be specific and substantive: concrete behaviour, rules, fields, steps, complexities - no filler, no marketing language, no meta text such as "this section describes".
- Use inline markup only: **bold** for key terms (sparingly), \`code\` for identifiers/commands.
- Respond with a single valid JSON object and nothing else.`;

const BLOCK_SCHEMA = `Block types (use a good variety; the "blocks" array is the section body, in order):
{"type":"h3","text":"Subsection heading"}
{"type":"p","text":"Paragraph with **bold** and \`code\`"}
{"type":"bullets","items":["...","..."]}
{"type":"numbered","items":["...","..."]}
{"type":"table","headers":["Col A","Col B","Col C"],"rows":[["...","...","..."]],"caption":"optional"}
{"type":"callout","title":"Key Insight","text":"..."}
{"type":"code","text":"short code or command lines","caption":"optional"}
{"type":"flow","title":"optional","steps":[{"label":"Short step name","detail":"one short line"}]}
{"type":"screenshot","title":"Screenshot title","instruction":"Exactly what to capture: which screen/page to open, what state/data should be visible","caption":"Figure caption"}`;

export function targetWords(def: SectionDef, depth: Depth): number {
  return Math.round(def.words * (depth === 'detailed' ? 1.45 : 1));
}

export function profilePrompt(a: Analysis, cache: AnalysisCache, stats: any, fileName: string): string {
  const digest = selectDigest(cache, { budget: Math.min(60000, config.ai.maxInputChars - 20000), perFile: 5000 });
  return `Analyse this software project and produce its profile as JSON.

ARCHIVE NAME: ${fileName}
STATS: ${stats.sourceFiles} source files, ${stats.linesOfCode} lines of code; languages: ${stats.languages.map((l: any) => `${l.name} (${l.lines} lines)`).join(', ')}

TOP-LEVEL LAYOUT (name (file count)):
${a.structure}

DETECTED TECHNOLOGIES (from manifests): ${a.tech.map(t => `${t.name} [${t.category}]`).join('; ') || 'none'}
MANIFESTS:
${a.manifests || '(none)'}
STATIC SIGNALS: endpoints found=${a.endpoints.length}; database usage=${a.flags.hasDatabase}; auth=${a.flags.hasAuth}; UI=${a.flags.hasUi}; tests=${a.flags.hasTests}; realtime=${a.flags.hasRealtime}
POSSIBLE DATA-STRUCTURE/ALGORITHM SIGNALS (unverified hints): ${a.dsa.map(d => `${d.name} x${d.signals}`).join('; ') || 'none'}

README:
${a.readme || '(none)'}

SYMBOL OUTLINE (class/function names per module):
${a.outline.slice(0, 9000)}

KEY SOURCE CODE:
${digest}

Return JSON with exactly these keys:
{
 "name": "short project name (human readable, from README/manifests, not the archive name unless it is the best name)",
 "displayTitle": "title for the cover page (3-8 words)",
 "subtitle": "one-line description of the project (max 18 words)",
 "projectType": "e.g. Web application / REST API / CLI tool / Mobile app / Library / Desktop app / ML project",
 "domain": "business or technical domain",
 "summary": "3-4 sentence summary of what it does and for whom",
 "keyCapabilities": ["6-9 short feature names, evidenced in code"],
 "targetUsers": ["2-4 user groups"],
 "architectureStyle": "short phrase",
 "hasUi": boolean, "hasApi": boolean, "hasDatabase": boolean, "hasAuth": boolean, "hasTests": boolean,
 "hasDsa": boolean (true ONLY if the code really implements/uses notable data structures or algorithms - e.g. custom heap, tree, graph, queue, sorting, matching, caching),
 "dsaHighlights": ["names of the notable data structures/algorithms really used"],
 "techChips": ["6-8 short technology names for the cover page"],
 "abstract": "an 110-150 word abstract of the whole document, third person"
}`;
}

export function sectionPrompt(
  def: SectionDef,
  profile: any,
  cache: AnalysisCache,
  depth: Depth,
  allTitles: string[],
  stats: any,
): string {
  const a = cache.analysis;
  const maxIn = config.ai.maxInputChars;
  const digest = def.budget > 0
    ? selectDigest(cache, {
        pathRe: def.pathRe,
        contentRe: def.contentRe,
        boost: def.useDsaFiles ? new Set(a.dsaFiles) : undefined,
        budget: Math.min(def.budget, maxIn - 25000),
        perFile: def.perFile,
      })
    : '';
  const words = targetWords(def, depth);
  const title = def.title(profile);
  return `PROJECT_NAME: ${profile?.name || 'The project'}
SECTION_KEY: ${def.key}
TARGET_WORDS: ${words}

PROJECT PROFILE (already established, stay consistent with it):
${JSON.stringify({ ...profile, abstract: undefined }, null, 1)}

DETECTED TECHNOLOGIES: ${a.tech.map(t => `${t.name} [${t.category}]`).join('; ') || 'see code'}
PROJECT SIZE: ${stats.sourceFiles} source files, ~${stats.linesOfCode} lines; main languages: ${stats.languages.slice(0, 4).map((l: any) => l.name).join(', ')}
OTHER SECTIONS OF THE DOCUMENT (do not duplicate their content in depth): ${allTitles.filter(t => t !== title).join(' | ')}

SECTION TO WRITE: "${title}"
${def.brief(profile, a)}

LENGTH: about ${words} words of prose in total (tables, bullets and callouts count; code does not). Be rich in specific detail rather than padding.
SCREENSHOTS: ${def.screenshots} A screenshot block is a placeholder the author will fill: its "instruction" must tell them precisely which screen/state to capture.

${BLOCK_SCHEMA}

${def.noCode ? '' : `SOURCE EVIDENCE (internal - never quote file paths in the output):
${a.outline && def.outline ? `OUTLINE:\n${a.outline.slice(0, 7000)}\n` : ''}${digest}
`}
Return JSON: {"blocks":[ ... ]}   (do not repeat the section title as a block).`;
}

export function expandPrompt(def: SectionDef, profile: any, existing: string, extraWords: number, digest: string): string {
  return `PROJECT_NAME: ${profile?.name || 'The project'}
SECTION_KEY: ${def.key}
TARGET_WORDS: ${extraWords}

The section "${def.title(profile)}" of the project documentation is too thin. Here is what it currently says:
"""
${existing.slice(0, 9000)}
"""
Write ADDITIONAL content (about ${extraWords} words) that adds NEW substance - deeper explanation of how things work, edge cases, rationale, concrete examples drawn from the code - without repeating what is already written. No file paths. Same JSON block types as before.

${BLOCK_SCHEMA}

SOURCE EVIDENCE:
${digest}

Return JSON: {"blocks":[ ... ]}`;
}

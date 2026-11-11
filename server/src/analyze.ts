import path from 'node:path';
import type { ScanResult, ScannedFile } from './scan.js';
import { languageOf } from './scan.js';

export interface DetectedTech { name: string; category: string; source: string }
export interface DsaHint { name: string; kind: string; fileCount: number; signals: number }
export interface Analysis {
  readme: string;
  manifests: string; // human readable summary of manifests
  tech: DetectedTech[];
  dsa: DsaHint[];
  dsaFiles: string[];
  envVars: string[];
  scripts: string[];
  outline: string; // symbol outline of the project (breadth)
  structure: string; // top-level layout (names only, for the model's orientation)
  flags: { hasUi: boolean; hasApi: boolean; hasDatabase: boolean; hasAuth: boolean; hasTests: boolean; hasDocker: boolean; hasRealtime: boolean };
  endpoints: string[];
}

// ---------- technology detection from dependency names ----------
const TECH_MAP: [RegExp, string, string][] = [
  [/^react$/, 'React', 'Frontend framework'], [/^react-dom$/, 'React DOM', 'Frontend framework'], [/^next$/, 'Next.js', 'Full-stack framework'],
  [/^vue$/, 'Vue.js', 'Frontend framework'], [/^nuxt/, 'Nuxt', 'Full-stack framework'], [/^@angular\/core$/, 'Angular', 'Frontend framework'],
  [/^svelte$/, 'Svelte', 'Frontend framework'], [/^vite$/, 'Vite', 'Build tool'], [/^webpack$/, 'Webpack', 'Build tool'],
  [/^tailwindcss$/, 'Tailwind CSS', 'Styling'], [/^bootstrap$/, 'Bootstrap', 'Styling'], [/^@mui\/material$/, 'Material UI', 'UI library'],
  [/^antd$/, 'Ant Design', 'UI library'], [/^redux|^@reduxjs\/toolkit$/, 'Redux', 'State management'], [/^zustand$/, 'Zustand', 'State management'],
  [/^react-router/, 'React Router', 'Routing'], [/^axios$/, 'Axios', 'HTTP client'], [/^express$/, 'Express.js', 'Backend framework'],
  [/^fastify$/, 'Fastify', 'Backend framework'], [/^@nestjs\/core$/, 'NestJS', 'Backend framework'], [/^koa$/, 'Koa', 'Backend framework'],
  [/^socket\.io/, 'Socket.IO', 'Real-time communication'], [/^ws$/, 'WebSocket (ws)', 'Real-time communication'],
  [/^mongoose$/, 'Mongoose / MongoDB', 'Database'], [/^mongodb$/, 'MongoDB', 'Database'], [/^mysql2?$/, 'MySQL', 'Database'],
  [/^pg$|^postgres/, 'PostgreSQL', 'Database'], [/^sqlite3?$|^better-sqlite3$/, 'SQLite', 'Database'], [/^redis$|^ioredis$/, 'Redis', 'Cache / data store'],
  [/^prisma$|^@prisma\/client$/, 'Prisma ORM', 'ORM'], [/^sequelize$/, 'Sequelize ORM', 'ORM'], [/^typeorm$/, 'TypeORM', 'ORM'], [/^drizzle-orm$/, 'Drizzle ORM', 'ORM'],
  [/^firebase/, 'Firebase', 'Backend-as-a-service'], [/^@supabase/, 'Supabase', 'Backend-as-a-service'],
  [/^jsonwebtoken$/, 'JSON Web Tokens', 'Authentication'], [/^bcrypt(js)?$/, 'bcrypt', 'Password hashing'], [/^passport/, 'Passport.js', 'Authentication'],
  [/^next-auth$/, 'NextAuth', 'Authentication'], [/^multer$/, 'Multer', 'File upload'], [/^zod$/, 'Zod', 'Validation'], [/^joi$/, 'Joi', 'Validation'],
  [/^jest$|^vitest$|^mocha$|^cypress$|^playwright$|^@playwright\/test$/, 'Testing framework', 'Testing'], [/^typescript$/, 'TypeScript', 'Language'],
  [/^electron$/, 'Electron', 'Desktop runtime'], [/^react-native$|^expo$/, 'React Native', 'Mobile framework'], [/^chart\.js$|^recharts$|^d3$/, 'Charting library', 'Data visualization'],
  [/^openai$/, 'OpenAI API', 'AI'], [/^@google\/genai$|^@google\/generative-ai$/, 'Google Gemini API', 'AI'], [/^@anthropic-ai\/sdk$/, 'Anthropic API', 'AI'], [/^langchain/, 'LangChain', 'AI'],
  [/^django$/i, 'Django', 'Backend framework'], [/^flask$/i, 'Flask', 'Backend framework'], [/^fastapi$/i, 'FastAPI', 'Backend framework'],
  [/^sqlalchemy$/i, 'SQLAlchemy', 'ORM'], [/^pandas$/i, 'pandas', 'Data processing'], [/^numpy$/i, 'NumPy', 'Numerical computing'],
  [/^scikit-learn$|^sklearn$/i, 'scikit-learn', 'Machine learning'], [/^tensorflow$|^torch$|^keras$/i, 'Deep-learning framework', 'Machine learning'],
  [/^opencv/i, 'OpenCV', 'Computer vision'], [/^streamlit$/i, 'Streamlit', 'App framework'], [/^celery$/i, 'Celery', 'Task queue'],
  [/spring-boot/i, 'Spring Boot', 'Backend framework'], [/hibernate/i, 'Hibernate', 'ORM'], [/laravel\/framework/i, 'Laravel', 'Backend framework'],
  [/^gin-gonic/, 'Gin', 'Backend framework'], [/^gorm/, 'GORM', 'ORM'], [/^actix|^axum|^rocket$/, 'Rust web framework', 'Backend framework'],
];

function addTech(list: DetectedTech[], dep: string, source: string) {
  for (const [re, name, cat] of TECH_MAP) {
    if (re.test(dep)) {
      if (!list.some(t => t.name === name)) list.push({ name, category: cat, source });
      return;
    }
  }
}

function tryJson(s: string): any { try { return JSON.parse(s); } catch { return null; } }

// ---------- DSA / algorithm detection ----------
const DSA_RULES: { name: string; kind: string; re: RegExp }[] = [
  { name: 'Stack (LIFO)', kind: 'Linear structure', re: /\bclass\s+\w*Stack\b|\bstack\.(push|pop)\b|\bpush\(.*\)[\s\S]{0,80}\bpop\(|\bStack<|\bstd::stack\b/i },
  { name: 'Queue / Deque (FIFO)', kind: 'Linear structure', re: /\bclass\s+\w*(Queue|Deque)\b|\benqueue\b|\bdequeue\b|\bcollections\.deque\b|\bstd::(queue|deque)\b|\bArrayDeque\b|\bLinkedList<|\bQueue<\w*>/ },
  { name: 'Linked List', kind: 'Linear structure', re: /\bclass\s+\w*(LinkedList|ListNode)\b|\bnode\.next\b|\.next\s*=\s*(?!null|None|nullptr)|\bstruct\s+\w*Node\b[\s\S]{0,120}\bnext\b|\bprev\b[\s\S]{0,60}\bnext\b/i },
  { name: 'Heap / Priority Queue', kind: 'Tree-based structure', re: /\bheapq\b|\bheapify\b|\bsiftUp\b|\bsiftDown\b|\bbubbleUp\b|\bPriorityQueue\b|\bpriority_queue\b|\bclass\s+\w*(Heap|PriorityQueue)\b|\bMinHeap\b|\bMaxHeap\b/i },
  { name: 'Binary Search Tree / Balanced Tree', kind: 'Tree', re: /\bclass\s+\w*(BST|BinaryTree|AVL|RedBlack|RBTree|TreeNode|BTree)\b|\binorder\b|\bpreorder\b|\bpostorder\b|\brotateLeft\b|\brotateRight\b|\bTreeMap\b|\bSortedMap\b|\bsortedcontainers\b/i },
  { name: 'Trie (Prefix Tree)', kind: 'Tree', re: /\bclass\s+\w*Trie\w*\b|\bTrieNode\b|\bisEndOfWord\b|\bprefix\s*tree\b/i },
  { name: 'Graph (adjacency list / matrix)', kind: 'Graph', re: /\badjacency\b|\badjList\b|\badj\s*\[|\bclass\s+\w*Graph\b|\bnetworkx\b|\btopological\s*sort\b|\btopoSort\b/i },
  { name: 'Graph traversal (BFS / DFS)', kind: 'Algorithm', re: /\bbfs\b|\bdfs\b|\bbreadth[-\s]?first\b|\bdepth[-\s]?first\b/i },
  { name: "Shortest path (Dijkstra / A* / Bellman-Ford)", kind: 'Algorithm', re: /\bdijkstra\b|\bA\*|\baStar\b|\bbellman[-\s]?ford\b|\bfloyd[-\s]?warshall\b/i },
  { name: 'Hash table (custom or key-based indexing)', kind: 'Hashing', re: /\bclass\s+\w*(HashMap|HashTable|HashSet)\b|\bhashFunction\b|\bbucket\b[\s\S]{0,80}\bcollision/i },
  { name: 'Sorting algorithms', kind: 'Algorithm', re: /\b(quick|merge|bubble|insertion|selection|heap|counting|radix|shell)[_\s-]?sort\b|\bpartition\s*\(|\bmergeSort\b|\bquickSort\b/i },
  { name: 'Binary search', kind: 'Algorithm', re: /\bbinary[_\s-]?search\b|\bbisect(_left|_right)?\b|\blower_bound\b|\bupper_bound\b|\bBinarySearch\b/i },
  { name: 'Dynamic programming / memoization', kind: 'Technique', re: /\bdp\s*\[|\bmemo(ize|ization)?\b|\blru_cache\b|\bknapsack\b|\blongest\s+common\b|\bfibonacci\b/i },
  { name: 'LRU / cache eviction', kind: 'Structure', re: /\bLRU\b|\bLFU\b|\bevict(ion)?\b/ },
  { name: 'Union-Find (Disjoint Set)', kind: 'Structure', re: /\bunion[-_\s]?find\b|\bdisjoint[-_\s]?set\b|\bfind\s*\(\s*parent|\bunionByRank\b/i },
  { name: 'Ring / circular buffer', kind: 'Linear structure', re: /\bcircular\s*buffer\b|\bring\s*buffer\b|\bRingBuffer\b|\bCircularQueue\b/i },
  { name: 'Order book / matching engine', kind: 'Domain algorithm', re: /\border\s*book\b|\bmatching\s*engine\b|\bprice[-_\s]?time\s*priority\b|\bbid\b[\s\S]{0,200}\bask\b/i },
  { name: 'Sliding window / two pointers', kind: 'Technique', re: /\bsliding\s*window\b|\btwo[-\s]?pointers?\b/i },
  { name: 'Backtracking / recursion', kind: 'Technique', re: /\bbacktrack\w*\b|\bn[-\s]?queens\b|\bpermutations?\b|\bsudoku\b/i },
  { name: 'String matching (KMP / edit distance)', kind: 'Algorithm', re: /\bKMP\b|\blevenshtein\b|\bedit[_\s-]?distance\b|\brabin[-\s]?karp\b|\bfuzzy\b/i },
  { name: 'Bloom filter / probabilistic structure', kind: 'Structure', re: /\bbloom\s*filter\b|\bhyperloglog\b|\bcount[-\s]?min\b/i },
  { name: 'Matrix / numerical algorithms', kind: 'Algorithm', re: /\bmatrix\s*(multiplication|inverse|determinant)\b|\bgaussian\s*elimination\b|\bnumpy\.linalg\b/i },
  { name: 'Pathfinding / grid search', kind: 'Algorithm', re: /\bpathfinding\b|\bflood[-\s]?fill\b|\bgrid\b[\s\S]{0,100}\b(neighbors|visited)\b/i },
  { name: 'Rate limiting (token / leaky bucket)', kind: 'Technique', re: /\btoken\s*bucket\b|\bleaky\s*bucket\b|\bsliding\s*window\s*rate\b/i },
];

// ---------- symbol outline ----------
const SYMBOL_RES: RegExp[] = [
  /^\s*(?:export\s+)?(?:default\s+)?(?:abstract\s+)?class\s+([A-Za-z_]\w*)/,
  /^\s*(?:export\s+)?(?:async\s+)?function\*?\s+([A-Za-z_]\w*)/,
  /^\s*(?:export\s+)?const\s+([A-Z]?[A-Za-z_]\w*)\s*(?::[^=]+)?=\s*(?:async\s*)?(?:\([^)]*\)|[A-Za-z_]\w*)\s*(?::[^=]+)?=>/,
  /^\s*def\s+([A-Za-z_]\w*)\s*\(/,
  /^\s*(?:public|private|protected|static|final|abstract|\s)+[\w<>\[\],\s?]+\s+([a-zA-Z_]\w*)\s*\([^;{]*\)\s*(?:throws [\w, ]+)?\s*\{/,
  /^\s*func\s+(?:\([^)]*\)\s*)?([A-Za-z_]\w*)/,
  /^\s*(?:pub\s+)?(?:async\s+)?fn\s+([A-Za-z_]\w*)/,
  /^\s*(?:pub\s+)?(?:struct|enum|trait|interface|type)\s+([A-Za-z_]\w*)/,
];
const SYMBOL_SKIP = new Set(['if', 'for', 'while', 'switch', 'catch', 'return', 'else', 'function', 'constructor']);

function outlineOf(f: ScannedFile): string[] {
  if (!f.content) return [];
  const out: string[] = [];
  for (const line of f.content.split('\n')) {
    if (line.length > 220) continue;
    for (const re of SYMBOL_RES) {
      const m = re.exec(line);
      if (m && !SYMBOL_SKIP.has(m[1])) { out.push(m[1]); break; }
    }
    if (out.length >= 14) break;
  }
  return out;
}

const CODE_EXT = /\.(ts|tsx|js|jsx|mjs|py|java|kt|go|rs|c|cpp|cc|h|hpp|cs|php|rb|dart|swift|vue|svelte|scala)$/i;

export function analyse(scan: ScanResult): Analysis {
  const byBase = (re: RegExp) => scan.files.filter(f => re.test(path.posix.basename(f.path).toLowerCase()));
  const tech: DetectedTech[] = [];
  const manifestLines: string[] = [];
  const scripts: string[] = [];

  for (const f of byBase(/^package\.json$/).slice(0, 6)) {
    const j = tryJson(f.content ?? '');
    if (!j) continue;
    const deps = { ...(j.dependencies || {}), ...(j.devDependencies || {}) };
    manifestLines.push(`package.json (${path.posix.dirname(f.path) === '.' ? 'root' : path.posix.dirname(f.path)}): name=${j.name ?? '-'}; description=${j.description ?? '-'}; dependencies=${Object.keys(j.dependencies || {}).slice(0, 40).join(', ')}; devDependencies=${Object.keys(j.devDependencies || {}).slice(0, 25).join(', ')}`);
    for (const d of Object.keys(deps)) addTech(tech, d, 'package.json');
    for (const [k, v] of Object.entries(j.scripts || {}).slice(0, 12)) scripts.push(`${k}: ${v}`);
  }
  for (const f of byBase(/^requirements.*\.txt$/).slice(0, 3)) {
    const names = (f.content ?? '').split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#')).map(l => l.split(/[=<>~!\[; ]/)[0]);
    manifestLines.push(`${path.posix.basename(f.path)}: ${names.slice(0, 50).join(', ')}`);
    names.forEach(n => addTech(tech, n, 'requirements.txt'));
  }
  for (const f of byBase(/^(pyproject\.toml|pipfile)$/).slice(0, 2)) {
    const deps = [...(f.content ?? '').matchAll(/^\s*"?([A-Za-z0-9_.-]+)"?\s*(?:=|>=|==|~=)/gm)].map(m => m[1]);
    manifestLines.push(`${path.posix.basename(f.path)}: ${deps.slice(0, 40).join(', ')}`);
    deps.forEach(n => addTech(tech, n, f.path));
  }
  for (const f of byBase(/^pom\.xml$/).slice(0, 3)) {
    const arts = [...(f.content ?? '').matchAll(/<artifactId>([^<]+)<\/artifactId>/g)].map(m => m[1]);
    manifestLines.push(`pom.xml: ${arts.slice(0, 40).join(', ')}`);
    arts.forEach(n => addTech(tech, n, 'pom.xml'));
    if (!tech.some(t => t.name === 'Java')) tech.push({ name: 'Java (Maven)', category: 'Language', source: 'pom.xml' });
  }
  for (const f of byBase(/^build\.gradle(\.kts)?$/).slice(0, 3)) {
    const arts = [...(f.content ?? '').matchAll(/['"]([\w.-]+:[\w.-]+)(?::[^'"]*)?['"]/g)].map(m => m[1]);
    manifestLines.push(`${path.posix.basename(f.path)}: ${arts.slice(0, 40).join(', ')}`);
    arts.forEach(n => addTech(tech, n.split(':').join('-'), f.path));
  }
  for (const f of byBase(/^composer\.json$/).slice(0, 2)) {
    const j = tryJson(f.content ?? '');
    if (j) {
      const names = Object.keys({ ...(j.require || {}), ...(j['require-dev'] || {}) });
      manifestLines.push(`composer.json: ${names.slice(0, 40).join(', ')}`);
      names.forEach(n => addTech(tech, n, 'composer.json'));
    }
  }
  for (const f of byBase(/^go\.mod$/).slice(0, 2)) {
    const names = [...(f.content ?? '').matchAll(/^\s*([\w.\-/]+)\s+v[\d.]+/gm)].map(m => m[1]);
    manifestLines.push(`go.mod: ${names.slice(0, 30).join(', ')}`);
    names.forEach(n => addTech(tech, n, 'go.mod'));
  }
  for (const f of byBase(/^cargo\.toml$/).slice(0, 2)) {
    const names = [...(f.content ?? '').matchAll(/^\s*([A-Za-z0-9_-]+)\s*=\s*["{]/gm)].map(m => m[1]);
    manifestLines.push(`Cargo.toml: ${names.slice(0, 30).join(', ')}`);
    names.forEach(n => addTech(tech, n, 'Cargo.toml'));
  }
  for (const f of byBase(/^pubspec\.yaml$/).slice(0, 1)) manifestLines.push(`pubspec.yaml (Flutter/Dart project)`);

  // README
  const readmeFile = scan.files.filter(f => /^readme/i.test(path.posix.basename(f.path))).sort((a, b) => a.path.length - b.path.length)[0];
  const readme = (readmeFile?.content ?? '').slice(0, 7000);

  // env vars (names only)
  const envVars = new Set<string>();
  for (const f of scan.files.filter(f => /(^|\/)\.env(\.example|\.sample|\.template)?$/i.test(f.path))) {
    for (const l of (f.content ?? '').split('\n')) {
      const m = /^\s*([A-Z][A-Z0-9_]{2,})\s*=/.exec(l);
      if (m && !/KEY|SECRET|TOKEN|PASSWORD/.test(m[1] + 'x') ) envVars.add(m[1]);
      else if (m) envVars.add(m[1]);
    }
  }

  // DSA scan + endpoints
  const dsaAgg = new Map<string, { kind: string; files: Set<string>; signals: number }>();
  const dsaFileScore = new Map<string, number>();
  const endpoints = new Set<string>();
  const ENDPOINT_RES = [
    /\b(?:app|router|server|api|bp|blueprint)\.(get|post|put|patch|delete)\s*\(\s*['"`]([^'"`]+)['"`]/g,
    /@(Get|Post|Put|Patch|Delete)Mapping\s*\(\s*(?:value\s*=\s*)?["']([^"']*)["']/g,
    /@(?:app|router|bp)\.(get|post|put|patch|delete)\(\s*["']([^"']+)["']/g,
    /Route::(get|post|put|patch|delete)\(\s*['"]([^'"]+)['"]/g,
  ];
  let hasAuth = false, hasDb = false, hasUi = false, hasTests = false, hasRealtime = false;
  for (const f of scan.files) {
    const lang = languageOf(f.path);
    if (/(^|\/)(tests?|__tests__|spec)\/|\.(test|spec)\.[a-z]+$/i.test(f.path)) hasTests = true;
    if (!f.content) continue;
    if (/\.(tsx|jsx|vue|svelte|html|dart)$/i.test(f.path) || /(^|\/)(templates|views)\//.test(f.path)) hasUi = true;
    if (!CODE_EXT.test(f.path)) continue;
    const c = f.content;
    for (const re of ENDPOINT_RES) {
      re.lastIndex = 0;
      let m: RegExpExecArray | null;
      while ((m = re.exec(c)) && endpoints.size < 80) endpoints.add(`${m[1].toUpperCase()} ${m[2]}`);
    }
    if (/\b(jwt|jsonwebtoken|bcrypt|passport|oauth|session|login|signup|authenticate)\b/i.test(c)) hasAuth = true;
    if (/\b(mongoose|sequelize|prisma|typeorm|sqlalchemy|CREATE TABLE|SELECT\s.+\sFROM|\.query\(|knex|jdbc|PDO|sqlite|firestore|supabase)\b/i.test(c)) hasDb = true;
    if (/\b(socket\.io|WebSocket|websockets?|EventSource|SSE|setInterval)\b/.test(c) && /\b(socket|websocket|EventSource)\b/i.test(c)) hasRealtime = true;
    if (f.score < -10 || lang === 'Markdown') continue;
    let fileHits = 0;
    for (const r of DSA_RULES) {
      const m = c.match(new RegExp(r.re.source, r.re.flags.includes('g') ? r.re.flags : r.re.flags + 'g'));
      if (m) {
        const e = dsaAgg.get(r.name) ?? { kind: r.kind, files: new Set<string>(), signals: 0 };
        e.files.add(f.path); e.signals += m.length; dsaAgg.set(r.name, e);
        fileHits += Math.min(m.length, 8);
      }
    }
    if (fileHits) dsaFileScore.set(f.path, fileHits);
  }
  const dsa: DsaHint[] = [...dsaAgg.entries()]
    .map(([name, v]) => ({ name, kind: v.kind, fileCount: v.files.size, signals: v.signals }))
    .filter(h => h.signals >= 2 || h.fileCount >= 1)
    .sort((a, b) => b.signals - a.signals)
    .slice(0, 14);
  const dsaFiles = [...dsaFileScore.entries()].sort((a, b) => b[1] - a[1]).slice(0, 14).map(e => e[0]);

  // outline
  const outlineParts: string[] = [];
  const codeFiles = scan.files.filter(f => f.content && CODE_EXT.test(f.path)).sort((a, b) => b.score - a.score).slice(0, 140);
  for (const f of codeFiles) {
    const syms = outlineOf(f);
    if (syms.length) outlineParts.push(`${f.path}: ${syms.join(', ')}`);
  }

  // structure: first two levels only
  const dirs = new Map<string, number>();
  for (const p of scan.allPaths) {
    const segs = p.split('/');
    const key = segs.length > 1 ? segs.slice(0, Math.min(2, segs.length - 1)).join('/') + '/' : segs[0];
    dirs.set(key, (dirs.get(key) || 0) + 1);
  }
  const structure = [...dirs.entries()].sort((a, b) => a[0].localeCompare(b[0])).slice(0, 70).map(([d, n]) => `${d} (${n})`).join('\n');

  const hasDocker = scan.allPaths.some(p => /(^|\/)(dockerfile|docker-compose\.ya?ml)$/i.test(p));
  const hasApi = endpoints.size > 0 || tech.some(t => t.category === 'Backend framework');

  return {
    readme,
    manifests: manifestLines.join('\n'),
    tech,
    dsa,
    dsaFiles,
    envVars: [...envVars].slice(0, 40),
    scripts: scripts.slice(0, 14),
    outline: outlineParts.join('\n'),
    structure,
    flags: { hasUi, hasApi, hasDatabase: hasDb, hasAuth, hasTests, hasDocker, hasRealtime },
    endpoints: [...endpoints],
  };
}

// ---------- cache that is persisted so single sections can be regenerated later ----------
export interface CacheFile { path: string; content: string; score: number }
export interface AnalysisCache {
  files: CacheFile[];
  analysis: Analysis;
  rootName: string;
  profile?: unknown;
}

export function buildCache(scan: ScanResult, analysis: Analysis, maxTotalChars = 9_000_000): AnalysisCache {
  const dsaSet = new Set(analysis.dsaFiles);
  const ranked = scan.files
    .filter(f => f.content)
    .map(f => ({ f, s: f.score + (dsaSet.has(f.path) ? 40 : 0) }))
    .sort((a, b) => b.s - a.s);
  const out: CacheFile[] = [];
  let total = 0;
  for (const { f } of ranked) {
    const content = f.content!.slice(0, 16000);
    if (total + content.length > maxTotalChars) break;
    total += content.length;
    out.push({ path: f.path, content, score: f.score + (dsaSet.has(f.path) ? 40 : 0) });
    if (out.length >= 600) break;
  }
  return { files: out, analysis, rootName: scan.rootName };
}

/** Choose files for a prompt: boost files whose path/content match the section, fit into a char budget. */
export function selectDigest(
  cache: AnalysisCache,
  opts: { pathRe?: RegExp; contentRe?: RegExp; boost?: Set<string>; budget: number; perFile?: number; minScore?: number },
): string {
  const per = opts.perFile ?? 5500;
  const ranked = cache.files
    .map(f => {
      let s = f.score;
      if (opts.pathRe?.test(f.path)) s += 45;
      if (opts.contentRe?.test(f.content)) s += 25;
      if (opts.boost?.has(f.path)) s += 80;
      return { f, s };
    })
    .filter(x => x.s > (opts.minScore ?? -5))
    .sort((a, b) => b.s - a.s);
  const parts: string[] = [];
  let used = 0;
  for (const { f } of ranked) {
    let body = f.content;
    if (body.length > per) body = body.slice(0, per) + '\n/* ...truncated... */';
    const chunk = `\n### ${f.path}\n${body}\n`;
    if (used + chunk.length > opts.budget) {
      if (opts.budget - used > 1500) {
        const room = opts.budget - used - 80;
        parts.push(chunk.slice(0, room) + '\n/* ...truncated... */');
      }
      break;
    }
    parts.push(chunk);
    used += chunk.length;
  }
  return parts.join('');
}

import type { AIClient } from './ai.js';

// Offline provider used for testing the pipeline/PDF without calling Gemini (AI_PROVIDER=mock).
const SENT = [
  'The component validates every incoming request before any state is modified, which keeps the internal data consistent under concurrent usage',
  'Operations are executed in a deterministic order so that the same input always produces the same observable outcome for the end user',
  'Internally the module keeps a compact representation of its working set and updates it incrementally instead of rebuilding it on every call',
  'Results are returned to the caller together with enough context for the interface layer to render meaningful feedback without extra lookups',
  'Edge cases such as empty input, duplicate submissions and out-of-range values are handled explicitly and surfaced as readable messages',
  'The design deliberately separates decision logic from presentation so that each concern can be changed or tested independently',
];
function words(n: number, seed: number): string {
  const out: string[] = [];
  let total = 0, i = seed;
  while (total < n) { const s = SENT[i++ % SENT.length] + '.'; out.push(s); total += s.split(' ').length; }
  return out.join(' ');
}
const pick = (prompt: string, key: string) => (new RegExp(`^${key}: (.*)$`, 'm').exec(prompt)?.[1] ?? '').trim();

export class MockClient implements AIClient {
  name = 'mock';
  async json({ prompt, task }: { prompt: string; task: string }): Promise<any> {
    await new Promise(r => setTimeout(r, 40));
    if (task === 'profile') {
      return {
        name: 'Order Book Simulator', displayTitle: 'Real-Time Order Book Simulator', subtitle: 'A web platform that simulates a live stock exchange order book with a price-time priority matching engine',
        projectType: 'Web application', domain: 'Financial markets simulation', summary: 'Simulates a limit order book.', keyCapabilities: ['Order placement', 'Matching engine', 'Live depth chart', 'Trade history', 'Portfolio tracking', 'Market data feed'],
        targetUsers: ['Students', 'Traders'], architectureStyle: 'Layered client-server', hasUi: true, hasApi: true, hasDatabase: true, hasAuth: true, hasTests: false, hasDsa: true,
        dsaHighlights: ['Binary heap', 'Hash map', 'Doubly linked list'], techChips: ['TypeScript', 'React', 'Node.js', 'Express', 'WebSocket', 'PostgreSQL'],
        abstract: words(120, 1),
      };
    }
    const key = pick(prompt, 'SECTION_KEY');
    const target = Number(pick(prompt, 'TARGET_WORDS')) || 300;
    const name = pick(prompt, 'PROJECT_NAME') || 'The project';
    const isExpand = task.startsWith('expand:');
    const b: any[] = [];
    const sub = (t: string, n: number, seed: number) => { b.push({ type: 'h3', text: t }); b.push({ type: 'p', text: `**${name}** — ${words(n, seed)}` }); };
    b.push({ type: 'p', text: `${words(Math.round(target * 0.2), key.length)} The \`${key}\` area is central to how ${name} behaves.` });
    sub('Overview of the mechanism', Math.round(target * 0.18), 2);
    b.push({ type: 'bullets', items: [words(18, 1), words(16, 2), words(20, 3), words(14, 4)] });
    if (['technology', 'architecture', 'features', 'dsa', 'data', 'interface', 'security', 'installation', 'testing', 'introduction'].includes(key)) {
      b.push({ type: 'table', headers: ['Item', 'Purpose', 'Notes'], rows: [['Alpha', words(10, 1), 'O(1)'], ['Beta', words(12, 2), 'O(log n)'], ['Gamma', words(9, 3), 'O(n)'], ['Delta', words(11, 4), 'O(n log n)']] });
    }
    sub('How it works in practice', Math.round(target * 0.22), 4);
    if (key === 'architecture' || key === 'workflow') b.push({ type: 'flow', title: 'Request path', steps: [{ label: 'Client request', detail: 'user action' }, { label: 'Validation' }, { label: 'Matching engine', detail: 'core logic' }, { label: 'Persistence' }, { label: 'Live update', detail: 'pushed to clients' }] });
    if (key === 'dsa') b.push({ type: 'code', text: 'function siftUp(heap, i) {\n  while (i > 0) {\n    const p = (i - 1) >> 1;\n    if (heap[p].priority <= heap[i].priority) break;\n    [heap[p], heap[i]] = [heap[i], heap[p]];\n    i = p;\n  }\n}', caption: 'Heap insertion (sift-up)' });
    if (key === 'installation') b.push({ type: 'numbered', items: ['Install dependencies with `npm install`', 'Copy `.env.example` to `.env`', 'Start the app with `npm run dev`'] });
    b.push({ type: 'callout', title: 'Key insight', text: words(30, 3) });
    if (['features', 'workflow', 'interface', 'installation'].includes(key) && !isExpand) {
      b.push({ type: 'screenshot', title: 'Main dashboard', instruction: 'Open the main dashboard after logging in and capture the full window with the order book and chart visible.', caption: 'Main dashboard' });
    }
    if (key === 'features') { sub('Second capability', Math.round(target * 0.2), 5); b.push({ type: 'screenshot', title: 'Order ticket', instruction: 'Open the order ticket dialog with a limit order filled in.' }); }
    if (key === 'conclusion') return { blocks: [{ type: 'p', text: words(60, 1) }, { type: 'p', text: words(60, 3) }] };
    return { blocks: b };
  }
}

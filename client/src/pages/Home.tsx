import { useEffect, useRef, useState } from 'react';
import type { DocumentListItem, Depth, Tone } from '../../../shared/types';
import * as api from '../api';
import { Logo, Spinner, fmtBytes } from '../components/Common';

export function Home({ go }: { go: (to: string) => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [drag, setDrag] = useState(false);
  const [title, setTitle] = useState('');
  const [preparedBy, setPreparedBy] = useState(() => { try { return localStorage.getItem('df.by') || ''; } catch { return ''; } });
  const [organization, setOrganization] = useState(() => { try { return localStorage.getItem('df.org') || ''; } catch { return ''; } });
  const [rollNo, setRollNo] = useState(() => { try { return localStorage.getItem('df.roll') || ''; } catch { return ''; } });
  const [subject, setSubject] = useState(() => { try { return localStorage.getItem('df.subject') || ''; } catch { return ''; } });
  const [depth, setDepth] = useState<Depth>('standard');
  const [tone, setTone] = useState<Tone>('professional');
  const [busy, setBusy] = useState(false);
  const [pct, setPct] = useState(0);
  const [sent, setSent] = useState(0);
  const [err, setErr] = useState('');
  const [docs, setDocs] = useState<DocumentListItem[] | null>(null);
  const [cfg, setCfg] = useState<{ ready: boolean; provider: string; model: string } | null>(null);
  const abortRef = useRef<() => void>(() => {});
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => { api.listDocs().then(setDocs).catch(() => setDocs([])); api.getConfig().then(setCfg).catch(() => setCfg(null)); }, []);

  function pick(f: File | undefined | null) {
    setErr('');
    if (!f) return;
    if (!/\.zip$/i.test(f.name)) { setErr('Please choose a .zip file of your project.'); return; }
    setFile(f);
  }

  async function start() {
    if (!file) return;
    setBusy(true); setErr(''); setPct(0); setSent(0);
    try { localStorage.setItem('df.by', preparedBy); localStorage.setItem('df.org', organization); localStorage.setItem('df.roll', rollNo); localStorage.setItem('df.subject', subject); } catch { /* ignore */ }
    const up = api.uploadProject(file, { depth, tone, title: title.trim() || undefined, preparedBy: preparedBy.trim() || undefined, organization: organization.trim() || undefined, rollNo: rollNo.trim() || undefined, subject: subject.trim() || undefined }, (l, t) => { setPct(Math.round((l / t) * 100)); setSent(l); });
    abortRef.current = up.abort;
    try {
      const { jobId } = await up.promise;
      go(`/job/${jobId}`);
    } catch (e: any) {
      setErr(String(e?.message ?? e));
      setBusy(false);
    }
  }

  async function remove(id: string) {
    if (!confirm('Delete this document permanently?')) return;
    await api.deleteDoc(id).catch(() => {});
    setDocs(d => (d || []).filter(x => x.id !== id));
  }

  return (
    <div className="page">
      <header className="topbar"><Logo /><span className="tb-spacer" />{cfg && <span className={`pill ${cfg.ready ? 'ok' : 'warn'}`}>{cfg.ready ? `AI: ${cfg.provider === 'mock' ? 'test mode' : cfg.model}` : 'AI key missing'}</span>}</header>
      <main className="home">
        <section className="hero">
          <span className="eyebrow">AI documentation generator</span>
          <h1>Turn any project into a <em>professional report</em></h1>
          <p>Upload your project ZIP. DocForge studies the code - features, data structures, algorithms, architecture and tech stack - and writes a structured document with a cover page, contents, and screenshot slots. Export it as PDF or Word.</p>
        </section>

        {cfg && !cfg.ready && <div className="banner warn">The AI key is not configured. Add <code>AI_API_KEY</code> to the <code>.env</code> file and restart the server.</div>}

        <section className="card upload-card">
          <div
            className={`drop ${drag ? 'over' : ''} ${file ? 'has' : ''}`}
            onClick={() => !busy && input.current?.click()}
            onDragOver={e => { e.preventDefault(); setDrag(true); }}
            onDragLeave={() => setDrag(false)}
            onDrop={e => { e.preventDefault(); setDrag(false); if (!busy) pick(e.dataTransfer.files?.[0]); }}
            role="button" tabIndex={0}
            onKeyDown={e => { if (e.key === 'Enter' && !busy) input.current?.click(); }}
          >
            <input ref={input} type="file" accept=".zip,application/zip" hidden onChange={e => pick(e.target.files?.[0])} />
            {file ? (
              <div className="file-chip">
                <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="#1D4ED8" strokeWidth="1.6"><path d="M4 3h10l6 6v12H4z" /><path d="M14 3v6h6M10 8h2M10 11h2M10 14h2" /></svg>
                <div><strong>{file.name}</strong><span>{fmtBytes(file.size)} · no size limit</span></div>
                {!busy && <button className="link" onClick={e => { e.stopPropagation(); setFile(null); }}>Change</button>}
              </div>
            ) : (
              <div className="drop-empty">
                <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="#1D4ED8" strokeWidth="1.5"><path d="M12 16V4M7 9l5-5 5 5" /><path d="M4 16v3a1 1 0 001 1h14a1 1 0 001-1v-3" /></svg>
                <strong>Drop your project ZIP here</strong>
                <span>or click to browse - any size, node_modules and build folders are skipped automatically</span>
              </div>
            )}
          </div>

          <div className="form-grid">
            <label><span>Document title <small>(optional)</small></span><input value={title} onChange={e => setTitle(e.target.value)} placeholder="e.g. Real-Time Order Book Simulator" disabled={busy} /></label>
            <label>Prepared by<input value={preparedBy} onChange={e => setPreparedBy(e.target.value)} placeholder="Your name" disabled={busy} /></label>
            <label>Organization / institution<input value={organization} onChange={e => setOrganization(e.target.value)} placeholder="University, company or client" disabled={busy} /></label>
            <label>Roll No.<input value={rollNo} onChange={e => setRollNo(e.target.value)} placeholder="e.g. 21CS042" disabled={busy} /></label>
            <label>Subject<input value={subject} onChange={e => setSubject(e.target.value)} placeholder="e.g. Data Structures" disabled={busy} /></label>
            <label>Length
              <select value={depth} onChange={e => setDepth(e.target.value as Depth)} disabled={busy}>
                <option value="standard">Standard - roughly 12-16 pages</option>
                <option value="detailed">Detailed - roughly 18-24 pages</option>
              </select>
            </label>
            <label>Writing style
              <select value={tone} onChange={e => setTone(e.target.value as Tone)} disabled={busy}>
                <option value="professional">Professional (client-facing)</option>
                <option value="academic">Academic (university report)</option>
                <option value="technical">Technical (engineering)</option>
              </select>
            </label>
          </div>

          {err && <div className="banner err">{err}</div>}
          {busy && (
            <div className="upload-progress">
              <div className="bar"><span style={{ width: `${pct}%` }} /></div>
              <div className="up-meta"><span>{pct < 100 ? 'Uploading…' : 'Upload complete - starting analysis…'}</span><span>{fmtBytes(sent)} / {file ? fmtBytes(file.size) : ''} ({pct}%)</span></div>
            </div>
          )}
          <div className="actions">
            {busy
              ? <button className="btn ghost" onClick={() => { abortRef.current(); setBusy(false); }}>Cancel upload</button>
              : <button className="btn primary lg" disabled={!file || (cfg ? !cfg.ready : false)} onClick={start}>Generate documentation</button>}
          </div>
        </section>

        <section className="recent">
          <h2>Recent documents</h2>
          {docs === null ? <div className="muted"><Spinner /> Loading…</div> : docs.length === 0 ? <p className="muted">Nothing here yet - your generated documents will appear here.</p> : (
            <div className="doc-grid">
              {docs.map(d => (
                <article key={d.id} className="doc-card" onClick={() => go(`/doc/${d.id}`)} tabIndex={0} onKeyDown={e => { if (e.key === 'Enter') go(`/doc/${d.id}`); }}>
                  <div className="doc-cover"><span /><b>{d.title.slice(0, 48)}</b></div>
                  <div className="doc-info"><strong>{d.title}</strong><span>{d.sections} chapters · {new Date(d.updatedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</span></div>
                  <button className="icon-btn danger" title="Delete" aria-label="Delete document" onClick={e => { e.stopPropagation(); void remove(d.id); }}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></svg>
                  </button>
                </article>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

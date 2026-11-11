import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Block, DocumentModel, Section } from '../../../shared/types';
import * as api from '../api';
import { Editable, Logo, Spinner } from '../components/Common';
import { BlockView } from '../components/Blocks';
import { downloadBlob, generatePdfBlob, safeFileName } from '../export/pdf';
import uniLogo from '../assets/logo/uni-logo.png';
import { generateMarkdown } from '../export/markdown';

type SaveState = 'saved' | 'saving' | 'dirty' | 'error';

/** Downscale big screenshots in the browser; keeps text crisp (PNG) and uploads stay light. */
async function prepareImage(file: File | Blob): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const MAX = 1800;
  const scale = Math.min(1, MAX / bmp.width);
  if (scale === 1 && /image\/(png|jpeg)/.test(file.type)) return file;
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(bmp, 0, 0, c.width, c.height);
  const asJpeg = file.type === 'image/jpeg';
  return new Promise<Blob>((res, rej) => c.toBlob(b => (b ? res(b) : rej(new Error('Image conversion failed'))), asJpeg ? 'image/jpeg' : 'image/png', 0.92));
}

export function Workspace({ docId, go }: { docId: string; go: (to: string) => void }) {
  const [doc, setDoc] = useState<DocumentModel | null>(null);
  const [error, setError] = useState('');
  const [save, setSave] = useState<SaveState>('saved');
  const [tab, setTab] = useState<'edit' | 'pdf'>('edit');
  const [busy, setBusy] = useState<string>('');
  const [regen, setRegen] = useState<Record<string, boolean>>({});
  const [showPlaceholders, setShowPlaceholders] = useState(true);
  const [pdfUrl, setPdfUrl] = useState('');
  const [pdfErr, setPdfErr] = useState('');
  const [active, setActive] = useState('');
  const [imgV, setImgV] = useState<Record<string, number>>({});
  const loaded = useRef(false);
  const timer = useRef<number | undefined>(undefined);
  const latest = useRef<DocumentModel | null>(null);

  useEffect(() => {
    api.getDoc(docId).then(d => { setDoc(d); latest.current = d; loaded.current = true; }).catch(e => setError(String(e?.message ?? e)));
  }, [docId]);

  // ---------- autosave ----------
  const update = useCallback((fn: (d: DocumentModel) => DocumentModel) => {
    setDoc(prev => {
      if (!prev) return prev;
      const next = fn(prev);
      latest.current = next;
      setSave('dirty');
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(async () => {
        setSave('saving');
        try { await api.saveDoc(latest.current!); setSave('saved'); } catch { setSave('error'); }
      }, 900);
      return next;
    });
  }, []);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (save === 'dirty' || save === 'saving') { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [save]);

  // ---------- scroll spy ----------
  useEffect(() => {
    if (!doc || tab !== 'edit') return;
    const els = Array.from(document.querySelectorAll<HTMLElement>('[data-spy]'));
    const io = new IntersectionObserver(entries => {
      const vis = entries.filter(e => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
      if (vis) setActive((vis.target as HTMLElement).dataset.spy || '');
    }, { rootMargin: '-80px 0px -70% 0px' });
    els.forEach(e => io.observe(e));
    return () => io.disconnect();
  }, [doc?.sections.length, tab]);

  // ---------- PDF preview ----------
  const buildPreview = useCallback(async () => {
    if (!latest.current) return;
    setBusy('preview'); setPdfErr('');
    try {
      const blob = await generatePdfBlob(latest.current, { showEmptyPlaceholders: showPlaceholders });
      setPdfUrl(old => { if (old) URL.revokeObjectURL(old); return URL.createObjectURL(blob); });
    } catch (e: any) { setPdfErr(String(e?.message ?? e)); } finally { setBusy(''); }
  }, [showPlaceholders]);
  useEffect(() => {
    if (tab !== 'pdf' || !doc) return;
    window.clearTimeout(timer.current);
    // make sure pending edits are on the server and in the preview
    void (async () => { if (save === 'dirty') { try { await api.saveDoc(latest.current!); setSave('saved'); } catch { /* ignore */ } } await buildPreview(); })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, showPlaceholders]);
  useEffect(() => () => { if (pdfUrl) URL.revokeObjectURL(pdfUrl); }, [pdfUrl]);

  // ---------- derived ----------
  const shots = useMemo(() => {
    const out: { id: string; title: string; section: string }[] = [];
    doc?.sections.forEach(s => s.blocks.forEach(b => { if (b.type === 'screenshot') out.push({ id: b.id, title: b.title, section: s.title }); }));
    return out;
  }, [doc]);
  const shotsDone = doc ? shots.filter(s => doc.images[s.id]).length : 0;

  if (error) return <div className="page"><header className="topbar"><Logo onClick={() => go('/')} /></header><main className="center-msg"><div className="banner err">{error}</div><button className="btn primary" onClick={() => go('/')}>Back to home</button></main></div>;
  if (!doc) return <div className="page"><header className="topbar"><Logo onClick={() => go('/')} /></header><main className="center-msg"><Spinner size={26} /></main></div>;

  // ---------- actions ----------
  const flush = async () => { window.clearTimeout(timer.current); if (save === 'dirty') { setSave('saving'); try { await api.saveDoc(latest.current!); setSave('saved'); } catch { setSave('error'); } } };

  async function exportAs(kind: 'pdf' | 'docx' | 'md') {
    setBusy(kind);
    try {
      await flush();
      const d = latest.current!;
      const name = safeFileName(d.meta.title);
      if (kind === 'pdf') downloadBlob(await generatePdfBlob(d, { showEmptyPlaceholders: showPlaceholders }), `${name}.pdf`);
      else if (kind === 'docx') { const { generateDocxBlob } = await import('../export/docx'); downloadBlob(await generateDocxBlob(d, { showEmptyPlaceholders: showPlaceholders }), `${name}.docx`); }
      else downloadBlob(new Blob([generateMarkdown(d)], { type: 'text/markdown' }), `${name}.md`);
    } catch (e: any) { alert(`Export failed: ${String(e?.message ?? e)}`); } finally { setBusy(''); }
  }

  async function regenerate(sec: Section) {
    if (!confirm(`Rewrite "${sec.title}" with AI? Your manual edits in this chapter will be replaced.`)) return;
    setRegen(r => ({ ...r, [sec.key]: true }));
    try {
      await flush();
      const fresh = await api.regenerate(doc!.id, sec.key);
      update(d => ({ ...d, sections: d.sections.map(s => (s.key === sec.key ? { ...fresh, title: s.title } : s)) }));
    } catch (e: any) { alert(`Could not regenerate: ${String(e?.message ?? e)}`); } finally { setRegen(r => ({ ...r, [sec.key]: false })); }
  }

  const setBlock = (key: string, i: number, b: Block) => update(d => ({ ...d, sections: d.sections.map(s => (s.key === key ? { ...s, blocks: s.blocks.map((x, k) => (k === i ? b : x)) } : s)) }));
  const delBlock = (key: string, i: number) => update(d => ({ ...d, sections: d.sections.map(s => (s.key === key ? { ...s, blocks: s.blocks.filter((_, k) => k !== i) } : s)) }));
  const setMeta = (patch: Partial<DocumentModel['meta']>) => update(d => ({ ...d, meta: { ...d.meta, ...patch } }));

  async function uploadShot(id: string, file: File | Blob) {
    const blob = await prepareImage(file);
    await api.putImage(doc!.id, id, blob);
    setImgV(v => ({ ...v, [id]: Date.now() }));
    update(d => ({ ...d, images: { ...d.images, [id]: true } }));
  }
  async function removeShot(id: string) {
    await api.deleteImage(doc!.id, id);
    update(d => ({ ...d, images: { ...d.images, [id]: false } }));
  }

  let fig = 0;
  const m = doc.meta;
  const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  return (
    <div className="page ws">
      <header className="topbar">
        <Logo onClick={async () => { await flush(); go('/'); }} />
        <span className="tb-title" title={m.title}>{m.title}</span>
        <span className="tb-spacer" />
        <span className={`save-state ${save}`}>{save === 'saved' ? 'All changes saved' : save === 'saving' ? 'Saving…' : save === 'dirty' ? 'Unsaved changes' : 'Save failed - retrying on next edit'}</span>
        <div className="seg" role="tablist">
          <button role="tab" aria-selected={tab === 'edit'} className={tab === 'edit' ? 'on' : ''} onClick={() => setTab('edit')}>Edit</button>
          <button role="tab" aria-selected={tab === 'pdf'} className={tab === 'pdf' ? 'on' : ''} onClick={() => setTab('pdf')}>PDF preview</button>
        </div>
        <div className="export-group">
          <button className="btn primary" disabled={!!busy} onClick={() => exportAs('pdf')}>{busy === 'pdf' ? <><Spinner size={14} /> Building PDF…</> : 'Download PDF'}</button>
          <button className="btn" disabled={!!busy} onClick={() => exportAs('docx')}>{busy === 'docx' ? <Spinner size={14} /> : 'Word'}</button>
          <button className="btn" disabled={!!busy} onClick={() => exportAs('md')}>Markdown</button>
        </div>
      </header>

      <div className="ws-body">
        <aside className="side">
          <div className="side-block">
            <h4>Contents</h4>
            <nav>
              <button className={active === 'cover' ? 'on' : ''} onClick={() => scrollTo('cover')}><i>•</i> Cover page</button>
              <button className={active === 'abstract' ? 'on' : ''} onClick={() => scrollTo('abstract')}><i>•</i> Abstract</button>
              {doc.sections.map((s, i) => <button key={s.key} className={active === s.key ? 'on' : ''} onClick={() => scrollTo(`sec-${s.key}`)}><i>{i + 1}</i> {s.title}</button>)}
            </nav>
          </div>
          <div className="side-block">
            <h4>Screenshots <span className="count">{shotsDone}/{shots.length}</span></h4>
            {shots.length === 0 ? <p className="muted small">No screenshots are needed for this document.</p> : (
              <ul className="shot-list">
                {shots.map(s => (
                  <li key={s.id}><button onClick={() => { setTab('edit'); setTimeout(() => scrollTo(`shot-${s.id}`), 50); }}>
                    <span className={`chk ${doc.images[s.id] ? 'on' : ''}`}>{doc.images[s.id] ? '✓' : ''}</span>
                    <span><b>{s.title}</b><small>{s.section}</small></span>
                  </button></li>
                ))}
              </ul>
            )}
          </div>
          <label className="side-opt"><input type="checkbox" checked={showPlaceholders} onChange={e => setShowPlaceholders(e.target.checked)} /> Show empty screenshot slots in PDF / Word</label>
        </aside>

        <main className="canvas">
          {tab === 'pdf' ? (
            <div className="pdf-pane">
              <div className="pdf-bar">
                <span>Exactly what the downloaded PDF looks like ({doc.sections.length} chapters).</span>
                <button className="btn small" onClick={() => void buildPreview()} disabled={busy === 'preview'}>Refresh preview</button>
              </div>
              {pdfErr && <div className="banner err">PDF preview failed: {pdfErr}</div>}
              {busy === 'preview' && !pdfUrl && <div className="center-msg"><Spinner size={26} /><p className="muted">Building the PDF…</p></div>}
              {pdfUrl && <iframe className="pdf-frame" title="PDF preview" src={pdfUrl} />}
            </div>
          ) : (
            <div className="sheet-col">
              {/* ---- cover ---- */}
              <section className="cover-card" id="cover" data-spy="cover">
                <div className="cv-bar" /><div className="cv-tri t1" /><div className="cv-tri t2" /><div className="cv-tri t3" /><div className="cv-tri t4" />
                <div className="cv-body">
                  <Editable as="div" className="cv-label" plain multiline={false} value={m.documentType} onChange={documentType => setMeta({ documentType })} />
                  <div className="cv-rule" />
                  <Editable as="h1" className="cv-title" plain multiline={false} value={m.title} onChange={title => setMeta({ title })} />
                  <Editable as="p" className="cv-sub" plain value={m.subtitle} onChange={subtitle => setMeta({ subtitle })} />
                  <Editable as="div" className="cv-chips" plain multiline={false} value={m.techChips.join('   •   ')} placeholder="Technologies (separate with commas)" onChange={v => setMeta({ techChips: v.split(/[•,]/).map(x => x.trim()).filter(Boolean) })} />
                  <div className="cv-logo-wrap">
                    <img src={uniLogo} alt="University logo" className="cv-logo" />
                    <div className="cv-logo-caption">University Of Sargodha</div>
                    <div className="cv-logo-sub">Department Of Information Technology</div>
                  </div>
                </div>
                <dl className="cv-meta">
                  {([['Prepared by', 'preparedBy'], ['Organization', 'organization'], ['Roll No.', 'rollNo'], ['Subject', 'subject']] as const).map(([label, key]) => (
                    <div key={key}><dt>{label}</dt><dd><Editable as="span" plain multiline={false} value={m[key]} placeholder="Click to add" onChange={v => setMeta({ [key]: v })} /></dd></div>
                  ))}
                </dl>
              </section>

              {/* ---- document body ---- */}
              <article className="sheet">
                <section id="abstract" data-spy="abstract" className="front">
                  <h2 className="front-h">Abstract</h2>
                  <Editable as="p" className="b-p" value={doc.abstract} onChange={abstract => update(d => ({ ...d, abstract }))} />
                  <div className="tiles">
                    <div><b>{doc.stats.sourceFiles.toLocaleString()}</b><span>Source files</span></div>
                    <div><b>{doc.stats.linesOfCode >= 10000 ? `${(doc.stats.linesOfCode / 1000).toFixed(1)}k` : doc.stats.linesOfCode.toLocaleString()}</b><span>Lines of code</span></div>
                    <div><b>{doc.stats.languages.length}</b><span>{doc.stats.languages.length === 1 ? 'Language' : 'Languages'}</span></div>
                    <div><b>{doc.sections.length}</b><span>Chapters</span></div>
                  </div>
                  <h2 className="front-h">Table of Contents</h2>
                  <ol className="toc">
                    {doc.sections.map((s, i) => <li key={s.key}><button onClick={() => scrollTo(`sec-${s.key}`)}><i>{String(i + 1).padStart(2, '0')}</i><span>{s.title}</span></button></li>)}
                  </ol>
                </section>

                {doc.sections.map((s, i) => (
                  <section key={s.key} id={`sec-${s.key}`} data-spy={s.key} className="chapter">
                    <div className="ch-head">
                      <h2><i>{String(i + 1).padStart(2, '0')}</i>{s.title}</h2>
                      <button className="btn small ghost" onClick={() => regenerate(s)} disabled={regen[s.key]} title="Rewrite this chapter with AI">
                        {regen[s.key] ? <><Spinner size={13} /> Rewriting…</> : '↻ Regenerate'}
                      </button>
                    </div>
                    {s.blocks.map((b, bi) => {
                      if (b.type === 'screenshot') fig++;
                      return (
                        <BlockView key={`${s.key}-${bi}-${b.type}`} block={b} index={bi} docId={doc.id}
                          hasImage={b.type === 'screenshot' && !!doc.images[b.id]} imgVersion={b.type === 'screenshot' ? imgV[b.id] || 0 : 0}
                          figureNo={fig}
                          onChange={nb => setBlock(s.key, bi, nb)} onDelete={() => delBlock(s.key, bi)}
                          onUpload={uploadShot} onRemoveImage={removeShot} />
                      );
                    })}
                  </section>
                ))}
              </article>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

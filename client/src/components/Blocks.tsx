import { useRef, useState } from 'react';
import type { Block } from '../../../shared/types';
import { Editable, IconButton, Rich, Spinner } from './Common';
import { imageUrl } from '../api';

interface Props {
  block: Block;
  index: number;
  docId: string;
  hasImage: boolean;
  imgVersion: number;
  onChange: (b: Block) => void;
  onDelete: () => void;
  onUpload: (shotId: string, file: File | Blob) => Promise<void>;
  onRemoveImage: (shotId: string) => void;
  figureNo?: number;
}

const Trash = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></svg>;

export function BlockView(p: Props) {
  const { block: b } = p;
  const del = <span className="blk-del"><IconButton title="Remove this block" onClick={p.onDelete} danger><Trash /></IconButton></span>;

  switch (b.type) {
    case 'h3':
      return <div className="blk">{del}<Editable as="h3" className="b-h3" value={b.text} multiline={false} plain onChange={text => p.onChange({ ...b, text })} /></div>;
    case 'p':
      return <div className="blk">{del}<Editable as="p" className="b-p" value={b.text} onChange={text => p.onChange({ ...b, text })} /></div>;
    case 'bullets':
    case 'numbered': {
      const List = b.type === 'bullets' ? 'ul' : 'ol';
      return (
        <div className="blk">{del}
          <List className="b-list">
            {b.items.map((it, i) => (
              <li key={i}><Editable as="span" value={it} onChange={v => { const items = [...b.items]; if (v.trim()) items[i] = v; else items.splice(i, 1); p.onChange({ ...b, items } as Block); }} /></li>
            ))}
          </List>
        </div>
      );
    }
    case 'table':
      return (
        <div className="blk">{del}
          <div className="b-table-wrap">
            <table className="b-table">
              <thead><tr>{b.headers.map((h, i) => <th key={i}><Editable as="span" plain multiline={false} value={h} onChange={v => { const headers = [...b.headers]; headers[i] = v; p.onChange({ ...b, headers }); }} /></th>)}</tr></thead>
              <tbody>{b.rows.map((r, ri) => <tr key={ri}>{r.map((c, ci) => <td key={ci}><Editable as="span" value={c} onChange={v => { const rows = b.rows.map(x => [...x]); rows[ri][ci] = v; p.onChange({ ...b, rows }); }} /></td>)}</tr>)}</tbody>
            </table>
          </div>
          {b.caption && <div className="b-caption">{b.caption}</div>}
        </div>
      );
    case 'callout':
      return (
        <div className="blk">{del}
          <aside className="b-callout">
            {b.title !== undefined && <Editable as="div" className="co-title" plain multiline={false} value={b.title || ''} placeholder="Title" onChange={title => p.onChange({ ...b, title })} />}
            <Editable as="div" value={b.text} onChange={text => p.onChange({ ...b, text })} />
          </aside>
        </div>
      );
    case 'code':
      return (
        <div className="blk">{del}
          <pre className="b-code"><code>{b.text}</code></pre>
          {b.caption && <div className="b-caption">{b.caption}</div>}
        </div>
      );
    case 'flow':
      return (
        <div className="blk">{del}
          {b.title && <div className="flow-title">{b.title}</div>}
          <div className="b-flow">
            {b.steps.map((s, i) => (
              <div className="flow-step" key={i}>
                <div className="fs-box"><span className="fs-no">{i + 1}</span><strong>{s.label}</strong>{s.detail && <small>{s.detail}</small>}</div>
                {i < b.steps.length - 1 && <span className="fs-arrow" aria-hidden>›</span>}
              </div>
            ))}
          </div>
        </div>
      );
    case 'screenshot':
      return <ShotBlock {...p} block={b} del={del} />;
  }
}

function ShotBlock({ block: b, docId, hasImage, imgVersion, onUpload, onRemoveImage, onChange, figureNo, del }: Props & { block: Extract<Block, { type: 'screenshot' }>; del: React.ReactNode }) {
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const input = useRef<HTMLInputElement>(null);

  async function take(f: File | Blob | undefined | null) {
    if (!f) return;
    if (!f.type.startsWith('image/')) { setErr('That file is not an image.'); return; }
    setBusy(true); setErr('');
    try { await onUpload(b.id, f); } catch (e: any) { setErr(String(e?.message ?? e)); } finally { setBusy(false); }
  }

  return (
    <div className="blk" id={`shot-${b.id}`}>{del}
      <figure className="b-shot">
        {hasImage ? (
          <div className="shot-img">
            <img src={imageUrl(docId, b.id, imgVersion)} alt={b.title} />
            <div className="shot-tools">
              <button className="btn tiny" onClick={() => input.current?.click()}>Replace</button>
              <button className="btn tiny danger" onClick={() => onRemoveImage(b.id)}>Remove</button>
            </div>
          </div>
        ) : (
          <div
            className={`shot-empty ${over ? 'over' : ''}`}
            tabIndex={0}
            onDragOver={e => { e.preventDefault(); setOver(true); }}
            onDragLeave={() => setOver(false)}
            onDrop={e => { e.preventDefault(); setOver(false); void take(e.dataTransfer.files?.[0]); }}
            onPaste={e => { const f = Array.from(e.clipboardData.files).find(x => x.type.startsWith('image/')); if (f) { e.preventDefault(); void take(f); } }}
          >
            <span className="shot-tag">Screenshot to add</span>
            <strong>{b.title}</strong>
            <p><b>What to capture:</b> {b.instruction}</p>
            <div className="shot-actions">
              <button className="btn small" onClick={() => input.current?.click()} disabled={busy}>{busy ? <><Spinner size={13} /> Uploading…</> : 'Upload image'}</button>
              <span className="muted small">or drop an image here, or click this box and press Ctrl+V</span>
            </div>
          </div>
        )}
        <input ref={input} type="file" accept="image/*" hidden onChange={e => { void take(e.target.files?.[0]); e.target.value = ''; }} />
        {err && <div className="banner err small">{err}</div>}
        <figcaption>
          <span className="fig-no">Figure {figureNo}:</span>{' '}
          <Editable as="span" plain multiline={false} value={b.caption || b.title} onChange={caption => onChange({ ...b, caption })} />
        </figcaption>
      </figure>
    </div>
  );
}

export { Rich };

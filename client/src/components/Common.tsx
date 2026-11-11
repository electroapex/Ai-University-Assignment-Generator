import { useEffect, useRef, useState, type ReactNode } from 'react';
import { parseRuns } from '../../../shared/richtext';

export function Logo({ onClick }: { onClick?: () => void }) {
  return (
    <button className="logo" onClick={onClick} aria-label="DocForge home">
      <svg width="30" height="30" viewBox="0 0 32 32" aria-hidden="true">
        <rect width="32" height="32" rx="8" fill="#0B2545" />
        <path d="M9 7h9.5L23 11.5V25H9z" fill="#fff" />
        <path d="M18.5 7v5H23" fill="#1D4ED8" />
        <rect x="12" y="16" width="8" height="1.6" rx=".8" fill="#0B2545" />
        <rect x="12" y="19.5" width="8" height="1.6" rx=".8" fill="#0B2545" opacity=".5" />
      </svg>
      <span>DocForge</span>
    </button>
  );
}

export function Spinner({ size = 16 }: { size?: number }) {
  return <span className="spinner" style={{ width: size, height: size }} aria-label="Loading" />;
}

export function Rich({ text }: { text: string }) {
  return (
    <>
      {parseRuns(text).map((r, i) =>
        r.code ? <code key={i}>{r.text}</code> : r.bold ? <strong key={i}>{r.text}</strong> : r.italic ? <em key={i}>{r.text}</em> : <span key={i}>{r.text}</span>,
      )}
    </>
  );
}

interface EditableProps {
  value: string;
  onChange: (v: string) => void;
  className?: string;
  multiline?: boolean;
  placeholder?: string;
  plain?: boolean; // do not render inline markup
  as?: 'div' | 'span' | 'p' | 'h1' | 'h2' | 'h3' | 'li';
}
/** Click-to-edit text. Shows rendered text normally, a textarea while editing. */
export function Editable({ value, onChange, className = '', multiline = true, placeholder = 'Click to write…', plain, as = 'div' }: EditableProps) {
  const [editing, setEditing] = useState(false);
  const ta = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (editing && ta.current) {
      const el = ta.current;
      el.focus();
      el.style.height = '0px';
      el.style.height = el.scrollHeight + 2 + 'px';
      el.setSelectionRange(el.value.length, el.value.length);
    }
  }, [editing]);
  const Tag = as as 'div';
  if (editing) {
    return (
      <textarea
        ref={ta}
        className={`edit-area ${className}`}
        defaultValue={value}
        rows={1}
        onInput={e => { const el = e.currentTarget; el.style.height = '0px'; el.style.height = el.scrollHeight + 2 + 'px'; }}
        onBlur={e => { setEditing(false); if (e.target.value !== value) onChange(e.target.value); }}
        onKeyDown={e => {
          if (e.key === 'Escape') { (e.target as HTMLTextAreaElement).value = value; (e.target as HTMLTextAreaElement).blur(); }
          if (e.key === 'Enter' && !multiline) { e.preventDefault(); (e.target as HTMLTextAreaElement).blur(); }
        }}
      />
    );
  }
  return (
    <Tag className={`editable ${className}`} onClick={() => setEditing(true)} title="Click to edit">
      {value ? (plain ? value : <Rich text={value} />) : <span className="ph">{placeholder}</span>}
    </Tag>
  );
}

export function IconButton({ children, onClick, title, disabled, danger }: { children: ReactNode; onClick?: () => void; title: string; disabled?: boolean; danger?: boolean }) {
  return <button className={`icon-btn ${danger ? 'danger' : ''}`} onClick={onClick} title={title} aria-label={title} disabled={disabled}>{children}</button>;
}

export const fmtBytes = (n: number) => (n > 1073741824 ? `${(n / 1073741824).toFixed(2)} GB` : n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
export const fmtDur = (ms: number) => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

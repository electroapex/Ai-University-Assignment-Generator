import { useEffect, useRef, useState } from 'react';
import type { JobState } from '../../../shared/types';
import * as api from '../api';
import { Logo, Spinner, fmtDur } from '../components/Common';

const ICON: Record<string, string> = { done: '✓', error: '!', skipped: '–' };

export function Progress({ jobId, go }: { jobId: string; go: (to: string) => void }) {
  const [job, setJob] = useState<JobState | null>(null);
  const [err, setErr] = useState('');
  const [now, setNow] = useState(Date.now());
  const [showLog, setShowLog] = useState(false);
  const redirected = useRef(false);

  useEffect(() => {
    let stop = false;
    let fails = 0;
    const tick = async () => {
      try {
        const j = await api.getJob(jobId);
        if (stop) return;
        fails = 0; setErr(''); setJob(j);
        if (j.status === 'done' && j.documentId && !redirected.current) { redirected.current = true; setTimeout(() => go(`/doc/${j.documentId}`), 900); return; }
        if (j.status === 'error') return;
      } catch (e: any) {
        if (++fails > 20) { setErr(String(e?.message ?? e)); return; }
      }
      if (!stop) setTimeout(tick, 1400);
    };
    void tick();
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => { stop = true; clearInterval(t); };
  }, [jobId, go]);

  const elapsed = job ? (job.finishedAt ? new Date(job.finishedAt).getTime() : now) - new Date(job.startedAt).getTime() : 0;
  const running = job?.status === 'running' || job?.status === 'queued';
  const visible = (job?.steps || []).filter(s => s.status !== 'skipped');

  return (
    <div className="page">
      <header className="topbar"><Logo onClick={() => go('/')} /><span className="tb-spacer" /></header>
      <main className="progress-wrap">
        <section className="card progress-card">
          <div className="pc-head">
            <div>
              <span className="eyebrow">{job?.status === 'error' ? 'Something went wrong' : job?.status === 'done' ? 'Finished' : 'Generating your documentation'}</span>
              <h1>{job?.fileName || 'Project'}</h1>
              <p className="muted">{job?.status === 'error' ? 'The analysis stopped. Details are below.' : job?.status === 'done' ? 'Opening your document…' : 'This takes a few minutes. The AI reads the code and writes each chapter in turn - you can leave this page open or come back later.'}</p>
            </div>
            <div className="pc-pct"><b>{job?.progress ?? 0}%</b><span>{fmtDur(elapsed)}</span></div>
          </div>
          <div className={`bar big ${job?.status === 'error' ? 'err' : ''}`}><span style={{ width: `${job?.progress ?? 2}%` }} /></div>
          <div className="pc-stage">{running && <Spinner />}<span>{job?.stage || 'Connecting…'}</span></div>

          {job?.status === 'error' && <div className="banner err"><strong>Failed:</strong> {job.error}</div>}
          {err && <div className="banner err">{err}</div>}

          <ol className="steps">
            {visible.map(s => (
              <li key={s.id} className={`step ${s.status}`}>
                <span className="dot">{s.status === 'running' ? <Spinner size={14} /> : ICON[s.status] || ''}</span>
                <span className="s-label">{s.label}</span>
                {s.detail && <span className="s-detail">{s.detail}</span>}
              </li>
            ))}
          </ol>

          <div className="pc-foot">
            <button className="link" onClick={() => setShowLog(v => !v)}>{showLog ? 'Hide' : 'Show'} activity log</button>
            {job?.status === 'error' && <button className="btn primary" onClick={() => go('/')}>Try again</button>}
            {job?.status === 'done' && job.documentId && <button className="btn primary" onClick={() => go(`/doc/${job.documentId}`)}>Open document</button>}
          </div>
          {showLog && <pre className="log">{(job?.log || []).join('\n') || 'No activity yet.'}</pre>}
        </section>
      </main>
    </div>
  );
}

import type { DocumentListItem, DocumentModel, JobOptions, JobState, Section } from '../../shared/types';

async function j<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let msg = res.statusText;
    try { msg = (await res.json()).error || msg; } catch { /* ignore */ }
    throw new Error(msg);
  }
  return res.json() as Promise<T>;
}

export const getConfig = () => fetch('/api/config').then(r => j<{ provider: string; model: string; ready: boolean }>(r));
export const getJob = (id: string) => fetch(`/api/jobs/${id}`).then(r => j<JobState>(r));
export const listDocs = () => fetch('/api/documents').then(r => j<DocumentListItem[]>(r));
export const getDoc = (id: string) => fetch(`/api/documents/${id}`).then(r => j<DocumentModel>(r));
export const deleteDoc = (id: string) => fetch(`/api/documents/${id}`, { method: 'DELETE' }).then(r => j<{ ok: boolean }>(r));
export const saveDoc = (doc: DocumentModel) =>
  fetch(`/api/documents/${doc.id}`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ meta: doc.meta, abstract: doc.abstract, sections: doc.sections, images: doc.images }),
  }).then(r => j<{ ok: boolean }>(r));
export const regenerate = (id: string, key: string) =>
  fetch(`/api/documents/${id}/sections/${key}/regenerate`, { method: 'POST' }).then(r => j<Section>(r));
export const imageUrl = (docId: string, shot: string, v = 0) => `/api/documents/${docId}/images/${shot}?v=${v}`;
export const putImage = (docId: string, shot: string, blob: Blob) =>
  fetch(`/api/documents/${docId}/images/${shot}`, { method: 'PUT', headers: { 'Content-Type': blob.type || 'image/png' }, body: blob }).then(r => j<{ ok: boolean }>(r));
export const deleteImage = (docId: string, shot: string) => fetch(`/api/documents/${docId}/images/${shot}`, { method: 'DELETE' });

/** Upload with real progress (fetch cannot report upload progress). No size limit on either side. */
export function uploadProject(
  file: File,
  opts: JobOptions,
  onProgress: (loaded: number, total: number) => void,
): { promise: Promise<{ jobId: string }>; abort: () => void } {
  const xhr = new XMLHttpRequest();
  const promise = new Promise<{ jobId: string }>((resolve, reject) => {
    const fd = new FormData();
    // text fields first so the server sees them before the (huge) file part
    fd.append('depth', opts.depth);
    fd.append('tone', opts.tone);
    if (opts.title) fd.append('title', opts.title);
    if (opts.preparedBy) fd.append('preparedBy', opts.preparedBy);
    if (opts.organization) fd.append('organization', opts.organization);
    if (opts.rollNo) fd.append('rollNo', opts.rollNo);
    if (opts.subject) fd.append('subject', opts.subject);
    fd.append('file', file, file.name);
    xhr.open('POST', '/api/jobs');
    xhr.upload.onprogress = e => { if (e.lengthComputable) onProgress(e.loaded, e.total); };
    xhr.onload = () => {
      try {
        const body = JSON.parse(xhr.responseText || '{}');
        if (xhr.status >= 200 && xhr.status < 300) resolve(body);
        else reject(new Error(body.error || `Upload failed (${xhr.status})`));
      } catch { reject(new Error(`Upload failed (${xhr.status})`)); }
    };
    xhr.onerror = () => reject(new Error('Network error while uploading. Is the server running?'));
    xhr.onabort = () => reject(new Error('Upload cancelled'));
    xhr.timeout = 0;
    xhr.send(fd);
  });
  return { promise, abort: () => xhr.abort() };
}

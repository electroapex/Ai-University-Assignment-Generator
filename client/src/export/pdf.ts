import type { DocumentModel } from '../../../shared/types';
import { buildDocDefinition, MONO_FONT } from './pdfDoc';
import { imageUrl } from '../api';

export interface ExportOptions { showEmptyPlaceholders: boolean; showAbstract?: boolean; showToc?: boolean }

export async function fetchImageDataUrls(doc: DocumentModel): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  await Promise.all(Object.keys(doc.images).filter(k => doc.images[k]).map(async id => {
    try {
      const res = await fetch(imageUrl(doc.id, id, Date.now()));
      if (!res.ok) return;
      const blob = await res.blob();
      out[id] = await new Promise<string>((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result));
        r.onerror = reject;
        r.readAsDataURL(blob);
      });
    } catch { /* image missing -> placeholder */ }
  }));
  return out;
}

let pdfMakePromise: Promise<any> | null = null;
async function loadPdfMake() {
  if (!pdfMakePromise) {
    pdfMakePromise = (async () => {
      const [pm, fonts] = await Promise.all([import('pdfmake/build/pdfmake'), import('pdfmake/build/vfs_fonts')]);
      const pdfMake: any = (pm as any).default ?? pm;
      const vfs: any = { ...((fonts as any).default ?? fonts) };
      const b64 = (dataUrl: string) => dataUrl.slice(dataUrl.indexOf(',') + 1);
      const [monoR, monoB] = await Promise.all([
        import('../assets/fonts/JetBrainsMono-Regular.ttf?inline'),
        import('../assets/fonts/JetBrainsMono-Bold.ttf?inline'),
      ]);
      vfs['Mono-Regular.ttf'] = b64(monoR.default as string);
      vfs['Mono-Bold.ttf'] = b64(monoB.default as string);
      pdfMake.vfs = vfs;
      pdfMake.fonts = {
        Roboto: { normal: 'Roboto-Regular.ttf', bold: 'Roboto-Medium.ttf', italics: 'Roboto-Italic.ttf', bolditalics: 'Roboto-MediumItalic.ttf' },
        Mono: MONO_FONT,
      };
      return pdfMake;
    })();
  }
  return pdfMakePromise;
}

/** Real PDF generation (vector text, embedded fonts, TOC with page numbers) - no window.print(). */
export async function generatePdfBlob(doc: DocumentModel, opts: ExportOptions): Promise<Blob> {
  const [pdfMake, images] = await Promise.all([loadPdfMake(), fetchImageDataUrls(doc)]);
  const logoModules = (import.meta as any).glob('../assets/logo/uni-logo.png', { query: '?inline', import: 'default', eager: true });
const uniLogo = (Object.values(logoModules)[0] as string) ?? null;
const def = buildDocDefinition(doc, { images, showEmptyPlaceholders: opts.showEmptyPlaceholders, showAbstract: opts.showAbstract, showToc: opts.showToc, logo: uniLogo });
  return new Promise<Blob>((resolve, reject) => {
    try {
      const gen = pdfMake.createPdf(def);
      // 0.2.x is callback based and can throw asynchronously, so also listen for window errors
      const t = setTimeout(() => { cleanup(); reject(new Error('PDF generation timed out')); }, 120000);
      const onErr = (ev: ErrorEvent) => { cleanup(); reject(new Error(ev.message || 'PDF generation failed')); };
      const onRej = (ev: PromiseRejectionEvent) => { cleanup(); reject(ev.reason instanceof Error ? ev.reason : new Error(String(ev.reason))); };
      const cleanup = () => { clearTimeout(t); window.removeEventListener('error', onErr); window.removeEventListener('unhandledrejection', onRej); };
      window.addEventListener('error', onErr); window.addEventListener('unhandledrejection', onRej);
      gen.getBlob((blob: Blob) => { cleanup(); resolve(blob); });
    } catch (e) { reject(e); }
  });
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export const safeFileName = (s: string) => (s || 'documentation').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '_').slice(0, 80) || 'documentation';

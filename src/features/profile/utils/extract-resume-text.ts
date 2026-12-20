import { pdfjs } from 'react-pdf';
import { layoutPage, type TextRun } from './pdf-layout';

// Same worker source the resume preview uses; re-setting it is harmless.
pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

export const MAX_RESUME_FILE_BYTES = 10 * 1024 * 1024; // 10 MB
export const ACCEPTED_RESUME_TYPES = {
  'application/pdf': ['.pdf'],
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': [
    '.docx'
  ],
  'text/plain': ['.txt']
} as const;

export type ExtractedResume = {
  text: string;
  kind: 'pdf' | 'docx' | 'txt';
  pageCount: number;
  linkCount: number;
};

/** A user-facing failure: `message` is safe to show as-is. */
export class ResumeReadError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ResumeReadError';
  }
}

const kindOf = (file: File): ExtractedResume['kind'] | null => {
  const name = file.name.toLowerCase();
  // Some OSes report an empty MIME type, so the extension is the fallback.
  if (file.type === 'application/pdf' || name.endsWith('.pdf')) return 'pdf';
  if (name.endsWith('.docx')) return 'docx';
  if (file.type === 'text/plain' || name.endsWith('.txt')) return 'txt';
  return null;
};

export async function extractResumeText(file: File): Promise<ExtractedResume> {
  const kind = kindOf(file);
  if (!kind) {
    if (file.name.toLowerCase().endsWith('.doc')) {
      throw new ResumeReadError(
        'Old .doc files aren’t supported. Save it as .docx or PDF and try again.'
      );
    }
    throw new ResumeReadError('Please upload a PDF, DOCX or TXT file.');
  }
  if (file.size > MAX_RESUME_FILE_BYTES) {
    throw new ResumeReadError('That file is over 10 MB. Try a smaller export.');
  }

  const result =
    kind === 'pdf'
      ? await extractPdf(file)
      : kind === 'docx'
        ? await extractDocx(file)
        : { text: await file.text(), pageCount: 1, linkCount: 0 };

  const text = result.text.replace(/\n{3,}/g, '\n\n').trim();
  if (text.replace(/\s/g, '').length < 80) {
    throw new ResumeReadError(
      kind === 'pdf'
        ? 'This PDF has no selectable text — it’s probably a scan or an image. Export it again from your editor, or paste the text instead.'
        : 'This file looks empty. Paste the text instead.'
    );
  }
  return { ...result, text, kind };
}

// ---------------------------------------------------------------------------
// PDF: layout-aware text. pdf.js returns text runs in content-stream order,
// which interleaves two-column layouts and drops line breaks. We rebuild lines
// from glyph positions, split detected columns, and recover link targets
// (a "LinkedIn" label usually hides the real URL in an annotation).
// ---------------------------------------------------------------------------

async function extractPdf(file: File) {
  let pdf;
  try {
    pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  } catch (err) {
    if ((err as { name?: string })?.name === 'PasswordException') {
      throw new ResumeReadError(
        'This PDF is password-protected. Remove the password and try again.'
      );
    }
    throw new ResumeReadError(
      'We couldn’t open this PDF. It may be damaged — try exporting it again.'
    );
  }

  const pages: string[] = [];
  const links = new Set<string>();
  try {
    for (let n = 1; n <= pdf.numPages; n++) {
      const page = await pdf.getPage(n);
      const viewport = page.getViewport({ scale: 1 });
      const content = await page.getTextContent();
      const runs: TextRun[] = [];
      for (const item of content.items) {
        if (!('str' in item) || !item.str.trim()) continue;
        runs.push({
          str: item.str,
          x: item.transform[4],
          y: item.transform[5],
          w: item.width,
          h: Math.abs(item.height) || Math.abs(item.transform[3]) || 10
        });
      }
      pages.push(layoutPage(runs, viewport.width));

      for (const a of await page.getAnnotations()) {
        const url = (a as { url?: string }).url;
        if (typeof url === 'string' && /^(https?:|mailto:)/i.test(url)) {
          links.add(url.replace(/^mailto:/i, ''));
        }
      }
    }
  } finally {
    await pdf.destroy();
  }

  let text = pages.join('\n\n');
  if (links.size > 0) {
    text += `\n\n<links>\n${[...links].map((l) => `- ${l}`).join('\n')}\n</links>`;
  }
  return { text, pageCount: pages.length, linkCount: links.size };
}

// ---------------------------------------------------------------------------
// DOCX (lazy-loaded: mammoth is only fetched when someone drops a .docx)
// ---------------------------------------------------------------------------

async function extractDocx(file: File) {
  const mammoth = await import('mammoth');
  const arrayBuffer = await file.arrayBuffer();
  let html: string;
  try {
    ({ value: html } = await mammoth.convertToHtml({ arrayBuffer }));
  } catch {
    throw new ResumeReadError(
      'We couldn’t read this Word file. Try saving it again as .docx or PDF.'
    );
  }

  const doc = new DOMParser().parseFromString(html, 'text/html');
  const links = new Set<string>();
  doc.querySelectorAll('a[href]').forEach((a) => {
    const href = a.getAttribute('href') ?? '';
    if (/^(https?:|mailto:)/i.test(href)) {
      links.add(href.replace(/^mailto:/i, ''));
    }
  });
  // Keep the document's structure: one line per paragraph / list item.
  const lines: string[] = [];
  doc.body.querySelectorAll('h1,h2,h3,h4,h5,h6,p,li,td').forEach((el) => {
    // Containers (a table cell holding paragraphs) are covered by children.
    if (el.querySelector('p,li')) return;
    const t = el.textContent?.replace(/\s+/g, ' ').trim();
    if (!t) return;
    lines.push(
      el.tagName === 'LI' ? `- ${t}` : /^H\d$/.test(el.tagName) ? `\n${t}` : t
    );
  });

  let text = lines.join('\n');
  if (links.size > 0) {
    text += `\n\n<links>\n${[...links].map((l) => `- ${l}`).join('\n')}\n</links>`;
  }
  return { text, pageCount: 1, linkCount: links.size };
}

import type { ParsedResume } from '@/server/services/parse-profile';

// The parsed resume travels from the import page to the review form through
// sessionStorage: it survives a refresh of the review page, never touches the
// DB until the user saves, and is dropped when the tab closes.

const KEY = 'cvtailor:profile-import-draft';

export type ImportDraft = ParsedResume & {
  source: { name: string; kind: 'pdf' | 'docx' | 'txt' | 'paste' };
};

export function saveImportDraft(draft: ImportDraft) {
  sessionStorage.setItem(KEY, JSON.stringify(draft));
}

export function loadImportDraft(): ImportDraft | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as ImportDraft) : null;
  } catch {
    return null;
  }
}

export function clearImportDraft() {
  sessionStorage.removeItem(KEY);
}

/**
 * TEMPORARY (goes with Review.tsx): the pure rules of the review form, kept apart so they can be tested.
 */
export type Decision = 'confirmed' | 'alt' | 'custom' | 'na';

/** Only a full http(s) link counts: free text pasted in the link field must not mark a product reviewed. */
export const isValidUrl = (u: string) => /^https?:\/\/\S+$/i.test(u.trim());

export const isDone = (a?: { decision: Decision; url: string }) => !!a && (a.decision !== 'custom' || isValidUrl(a.url));

/**
 * One CSV cell. A leading = + - @ tab or CR makes Excel/Sheets run the cell as a formula, and the
 * owner's free text ends up in this file, so those cells get a leading quote that defuses them.
 */
export const esc = (v: string | number) => {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
};

/** BOM so Excel reads UTF-8 (accents, the typographic apostrophe); CRLF is what RFC 4180 asks for. */
export const toCsv = (rows: (string | number)[][]) => `﻿${rows.map((r) => r.map(esc).join(',')).join('\r\n')}`;

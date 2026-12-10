/**
 * TEMPORARY (goes with Review.tsx): the pure rules of the review form, kept apart so they can be tested.
 */
export type Decision = 'confirmed' | 'alt' | 'custom' | 'na' | 'later' | 'help';
export type Ans = { decision: Decision; sku: string; url: string; note: string };

/** Only a full http(s) link counts: free text pasted in the link field must not mark a product reviewed. */
export const isValidUrl = (u: string) => /^https?:\/\/\S+$/i.test(u.trim());

/** 'later' and 'help' are parked answers: the owner has not finished with the product, so they are not done. */
export const isDone = (a?: { decision: Decision; url: string }) =>
  !!a && a.decision !== 'later' && a.decision !== 'help' && (a.decision !== 'custom' || isValidUrl(a.url));

export type Status = 'todo' | 'done' | 'later' | 'help';
export const statusOf = (a?: { decision: Decision; url: string }): Status =>
  a?.decision === 'later' ? 'later' : a?.decision === 'help' ? 'help' : isDone(a) ? 'done' : 'todo';

export type Tab = 'exact' | 'alt' | 'custom';
export const TABS: Tab[] = ['exact', 'alt', 'custom'];
type Item = { rank: number; kind: 'exact' | 'closest' | 'custom' | 'none' };
type Answers = Record<number, Ans | undefined>;

/** Custom and none share a tab: both end in "paste a link or skip it". */
export const tabOf = (kind: Item['kind']): Tab => (kind === 'exact' ? 'exact' : kind === 'closest' ? 'alt' : 'custom');

export const tabCounts = (items: Item[], answers: Answers) => {
  const c: Record<Tab, { done: number; total: number }> = { exact: { done: 0, total: 0 }, alt: { done: 0, total: 0 }, custom: { done: 0, total: 0 } };
  for (const p of items) { const t = c[tabOf(p.kind)]; t.total++; if (isDone(answers[p.rank])) t.done++; }
  return c;
};

export type Reason = 'todo' | 'invalid' | 'help' | 'later';
const reasonOf = (a?: { decision: Decision; url: string }): Reason | null =>
  isDone(a) ? null : !a ? 'todo' : a.decision === 'help' ? 'help' : a.decision === 'later' ? 'later' : 'invalid';
const PRIORITY: Reason[] = ['todo', 'invalid', 'help', 'later'];

/**
 * The first card that is not done, so "continue" never claims everything is answered while a parked or
 * link-less card remains. Cards nobody touched come first, then custom without a valid link, then help,
 * then later; inside one class it is tab order, then list order.
 */
export const firstPending = (items: Item[], answers: Answers): { tab: Tab; rank: number; reason: Reason } | null => {
  for (const reason of PRIORITY) {
    for (const tab of TABS) {
      const p = items.find((i) => tabOf(i.kind) === tab && reasonOf(answers[i.rank]) === reason);
      if (p) return { tab, rank: p.rank, reason };
    }
  }
  return null;
};

/** Where "Show what's left" goes: the tab of the first not-done card and the status filter that lists it. */
export const leftTarget = (items: Item[], answers: Answers): { tab: Tab; filter: 'todo' | 'later' | 'help' } | null => {
  const f = firstPending(items, answers);
  return f && { tab: f.tab, filter: f.reason === 'help' || f.reason === 'later' ? f.reason : 'todo' };
};

/** First tab that holds a card parked as later/help, for the summary shortcuts. */
export const firstParkedTab = (items: Item[], answers: Answers, status: 'later' | 'help'): Tab | null => {
  for (const tab of TABS) if (items.some((i) => tabOf(i.kind) === tab && statusOf(answers[i.rank]) === status)) return tab;
  return null;
};

/** What "confirm all" may write: exact cards with a Uline match and no answer yet, nothing else. */
export const confirmCandidates = <T extends Item & { match?: unknown }>(items: T[], answers: Answers): T[] =>
  items.filter((p) => p.kind === 'exact' && !!p.match && !answers[p.rank]);

/** Ranks of a batch that can still be undone: the current answer is exactly what the batch wrote. */
export const undoable = (written: Record<number, Ans>, answers: Answers): number[] =>
  Object.keys(written).map(Number).filter((r) => {
    const w = written[r], a = answers[r];
    return !!a && !!w && a.decision === w.decision && a.sku === w.sku && a.url === w.url && a.note === w.note;
  });

const NUM = String.raw`(\d+(?:\.\d+)?(?:\s+\d+\/\d+)?|\d+\/\d+)`;
const NAME_DIMS = new RegExp(String.raw`^\s*${NUM}\s*x\s*${NUM}\s*x\s*${NUM}\s*"`, 'i');
const toNum = (t: string) => t.trim().split(/\s+/).reduce((n, part) => {
  const f = part.match(/^(\d+)\/(\d+)$/);
  // A zero denominator would give Infinity; NaN makes diffNote drop the dimension part instead.
  return n + (f ? (Number(f[2]) === 0 ? NaN : Number(f[1]) / Number(f[2])) : Number(part));
}, 0);
const fmt = (n: number) => String(Number(n.toFixed(2)));

/**
 * Short "how it differs from IPAC's" line for a Uline option, from its name and IPAC's dims. Null
 * whenever it cannot be said reliably: unparseable dims, or sides that only line up in another order
 * (a per-side comparison would then mislead).
 */
export const diffNote = (ipacDims: string | null, name: string, ipacDoubleWall: boolean): string | null => {
  const parts: string[] = [];
  const m = ipacDims && name.match(NAME_DIMS);
  if (m && ipacDims) {
    const ip = ipacDims.split(/\s*x\s*/i).map(Number);
    const up = [m[1] ?? '', m[2] ?? '', m[3] ?? ''].map(toNum);
    if (ip.length === 3 && ip.every((n) => Number.isFinite(n) && n > 0) && up.every((n) => Number.isFinite(n))) {
      const d = up.map((u, i) => u - (ip[i] ?? 0));
      const sum = (v: number[]) => v.reduce((s, x) => s + Math.abs(x), 0);
      const si = [...ip].sort((a, b) => b - a), su = [...up].sort((a, b) => b - a);
      if (sum(su.map((u, i) => u - (si[i] ?? 0))) >= sum(d) - 0.01) {
        const names = ['Length', 'width', 'height'];
        if (d.every((x) => Math.abs(x) < 0.005)) parts.push('Same dimensions');
        else parts.push(d.map((x, i) => (Math.abs(x) < 0.005 ? `${names[i]} same` : `${names[i]} ${x > 0 ? '+' : '-'}${fmt(Math.abs(x))}"`)).join(', '));
      }
    }
  }
  const dw = /double wall/i.test(name);
  if (dw && !ipacDoubleWall) parts.push('Double wall (IPAC is single wall)');
  // Soft wording: a product name often omits "double wall" even when the box is one, so this is no claim.
  else if (!dw && ipacDoubleWall) parts.push('Name does not mention double wall');
  return parts.length ? parts.join(' · ') : null;
};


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

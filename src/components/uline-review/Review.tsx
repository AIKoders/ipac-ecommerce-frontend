/**
 * TEMPORARY: delete with src/pages/uline-review.astro once the owner has finished.
 * Single-owner review form: confirm each Uline match, pick an alternative or paste the right link.
 * Answers autosave via two Supabase RPCs; there is no login, the owner just opens the link.
 * Exceptions to the storefront's rules, on purpose: it talks straight to a Supabase project, not
 * through getApi (this is not store data and Kart has no part in it); its copy is English only, with
 * no i18n JSON (one reader, internal tool); its CSS is its own, without the brand tokens.
 */
import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { isDone, isValidUrl, toCsv } from './logic';

type Match = { sku: string; name: string; url: string; image: string | null };
type Product = {
  rank: number; sku: string; description: string; dims: string | null; doubleWall: boolean;
  kind: 'exact' | 'closest' | 'custom' | 'none'; note: string | null; match?: Match; options?: Match[];
};
type Answer = { decision: 'confirmed' | 'alt' | 'custom' | 'na'; sku: string; url: string; note: string };
type Props = { products: Product[]; supabaseUrl: string; anonKey: string };

const Shell = ({ children }: { children: ComponentChildren }) => <div class="ulr">{children}</div>;

/**
 * Theme follows the system through CSS (prefers-color-scheme) with no head script, which the CSP
 * would block. A stored choice is applied here after mount, so a returning owner may see one
 * repaint when the stored theme differs from the system's.
 */
function ThemeToggle() {
  const [t, setT] = useState<'light' | 'dark'>('light');
  useEffect(() => {
    let stored: string | null = null;
    try { stored = localStorage.getItem('theme'); } catch { /* private mode: follow the system */ }
    if (stored === 'light' || stored === 'dark') document.documentElement.dataset.theme = stored;
    setT(stored === 'light' || stored === 'dark' ? stored : matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  }, []);
  const flip = () => {
    const n = t === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = n; setT(n);
    try { localStorage.setItem('theme', n); } catch { /* private mode: the choice just isn't remembered */ }
  };
  return <button class="theme" onClick={flip} aria-label={`Switch to ${t === 'dark' ? 'light' : 'dark'} mode`}>{t === 'dark' ? '☀ Light mode' : '☾ Dark mode'}</button>;
}

export default function Review(props: Props) {
  if (!props.supabaseUrl || !props.anonKey) {
    return (<Shell><main class="gate">
      <h1>Product match review</h1>
      <p class="err" role="alert">This page is not configured yet (the Supabase address or key is missing). Nothing was saved.</p>
    </main></Shell>);
  }
  return <Form {...props} />;
}

function Form({ products, supabaseUrl, anonKey }: Props) {
  const [answers, setAnswers] = useState<Record<number, Answer>>({});
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [filter, setFilter] = useState<'all' | 'todo' | 'done'>('all');
  const [q, setQ] = useState('');
  const [saving, setSaving] = useState<Record<number, 'saving' | 'saved' | 'error'>>({});
  // Ranks touched since the filter or search last changed: they stay listed so a card does not vanish mid-typing.
  const [pinned, setPinned] = useState<Set<number>>(new Set());
  const timers = useRef<Record<number, number>>({});
  // Per rank: the newest write's number (a stale completion must not touch the badge), the answer
  // still waiting on its debounce, the last answer given (what Retry re-sends) and the write queue.
  const seq = useRef<Record<number, number>>({});
  const pending = useRef<Record<number, { a: Answer | null }>>({});
  const latest = useRef<Record<number, { a: Answer | null }>>({});
  const chain = useRef<Record<number, Promise<unknown>>>({});

  const rpc = async (fn: string, body: object = {}, keepalive = false) => {
    const r = await fetch(`${supabaseUrl}/rest/v1/rpc/${fn}`, {
      method: 'POST', headers: { 'content-type': 'application/json', apikey: anonKey, authorization: `Bearer ${anonKey}` }, body: JSON.stringify(body), keepalive,
    });
    if (!r.ok) throw new Error(String(r.status));
    return r.status === 204 ? null : r.json();
  };

  const load = async () => {
    setState('loading');
    try {
      const rows: { rank: number; decision: Answer['decision']; sku: string | null; url: string | null; note: string | null }[] = await rpc('review_get');
      setAnswers(Object.fromEntries(rows.map((r) => [r.rank, { decision: r.decision, sku: r.sku ?? '', url: r.url ?? '', note: r.note ?? '' }])));
      setState('ready');
    } catch { setState('error'); }
  };

  useEffect(() => { load(); }, []);

  const send = async (rank: number, a: Answer | null, n: number, keepalive = false) => {
    try {
      await rpc('review_save', { p_rank: rank, p_decision: a?.decision ?? null, p_sku: a?.sku ?? null, p_url: a?.url ?? null, p_note: a?.note ?? null }, keepalive);
      if (seq.current[rank] === n) setSaving((s) => ({ ...s, [rank]: 'saved' }));
    } catch { if (seq.current[rank] === n) setSaving((s) => ({ ...s, [rank]: 'error' })); }
  };

  // Writes for one rank run one after another so an older request can never land after a newer one.
  const enqueue = (rank: number, a: Answer | null, keepalive = false) => {
    const n = seq.current[rank] ?? 0;
    if (keepalive) { void send(rank, a, n, true); return; }
    chain.current[rank] = (chain.current[rank] ?? Promise.resolve()).then(() => send(rank, a, n));
  };

  const flush = (rank: number, keepalive = false) => {
    clearTimeout(timers.current[rank]);
    const p = pending.current[rank];
    if (!p) return;
    delete pending.current[rank];
    enqueue(rank, p.a, keepalive);
  };

  const save = (rank: number, a: Answer | null) => {
    setAnswers((prev) => { const n = { ...prev }; if (a) n[rank] = a; else delete n[rank]; return n; });
    setPinned((p) => (p.has(rank) ? p : new Set(p).add(rank)));
    seq.current[rank] = (seq.current[rank] ?? 0) + 1;
    pending.current[rank] = latest.current[rank] = { a };
    setSaving((s) => ({ ...s, [rank]: 'saving' }));
    clearTimeout(timers.current[rank]);
    timers.current[rank] = window.setTimeout(() => flush(rank), 500);
  };

  // Retry sends the answer as it is now, from the ref, not whatever the card last rendered.
  const retry = (rank: number) => {
    const l = latest.current[rank];
    if (!l) return;
    seq.current[rank] = (seq.current[rank] ?? 0) + 1;
    setSaving((s) => ({ ...s, [rank]: 'saving' }));
    enqueue(rank, l.a);
  };

  // Closing the tab inside the debounce window would lose the last edit; keepalive lets the request outlive the page.
  useEffect(() => {
    const flushAll = () => { for (const r of Object.keys(pending.current)) flush(Number(r), true); };
    const onVis = () => { if (document.visibilityState === 'hidden') flushAll(); };
    addEventListener('pagehide', flushAll);
    document.addEventListener('visibilitychange', onVis);
    return () => { removeEventListener('pagehide', flushAll); document.removeEventListener('visibilitychange', onVis); };
  }, []);

  const changeFilter = (f: 'all' | 'todo' | 'done') => { setFilter(f); setPinned(new Set()); };
  const changeQ = (v: string) => { setQ(v); setPinned(new Set()); };

  const done = products.filter((p) => isDone(answers[p.rank])).length;
  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    return products.filter((p) => {
      const d = isDone(answers[p.rank]);
      if (!pinned.has(p.rank)) {
        if (filter === 'todo' && d) return false;
        if (filter === 'done' && !d) return false;
      }
      return !t || `${p.rank} ${p.sku} ${p.description}`.toLowerCase().includes(t);
    });
  }, [products, answers, filter, q, pinned]);

  const exportCsv = () => {
    const rows = [['Rank', 'IPAC SKU', 'IPAC description', 'Decision', 'Uline SKU', 'Uline URL', 'Note']].concat(
      products.map((p) => { const a = answers[p.rank]; return [String(p.rank), p.sku, p.description, a?.decision ?? 'pending', a?.sku ?? '', a?.url ?? '', a?.note ?? '']; }));
    const blob = new Blob([toCsv(rows)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = 'ipac-uline-review.csv'; a.click();
    URL.revokeObjectURL(url);
  };

  // Answers must load before the list shows: otherwise a save could overwrite what was already stored.
  if (state !== 'ready') {
    return (<Shell>
      <ThemeToggle />
      <main class="gate">
        <h1>Product match review</h1>
        {state === 'loading' ? <p>Loading your answers…</p> : (<>
          <p class="err" role="alert">Could not reach the server.</p>
          <button class="btn primary" onClick={load}>Try again</button>
        </>)}
      </main>
    </Shell>);
  }

  return (<Shell>
    <ThemeToggle />
    <main>
      <header class="top">
        <div class="top-in">
          <div>
            <h1>Product match review</h1>
            <p class="sub">For each of your 150 products, confirm the Uline product we found, choose one of the alternatives, or paste the link of the right one. Your answers save automatically.</p>
          </div>
          <div class="progress" aria-live="polite">
            <strong>{done}</strong> of {products.length} reviewed
            <div class="bar"><span style={{ width: `${(done / products.length) * 100}%` }} /></div>
          </div>
          <div class="tools">
            <input type="search" value={q} onInput={(e) => changeQ((e.currentTarget as HTMLInputElement).value)} placeholder="Search by #, SKU or description" aria-label="Search" />
            <div class="seg" role="group" aria-label="Filter">
              {(['all', 'todo', 'done'] as const).map((f) => (
                <button class={filter === f ? 'on' : ''} onClick={() => changeFilter(f)}>{f === 'all' ? 'All' : f === 'todo' ? 'To review' : 'Reviewed'}</button>
              ))}
            </div>
            <button class="btn" onClick={exportCsv}>Download answers (CSV)</button>
          </div>
        </div>
      </header>

      <section class="list">
        {list.length === 0 && <p class="empty">Nothing here with this filter.</p>}
        {list.map((p) => <Card key={p.rank} p={p} a={answers[p.rank]} st={saving[p.rank]} onChange={(a) => save(p.rank, a)} onRetry={() => retry(p.rank)} />)}
      </section>
    </main>
  </Shell>);
}

function Uline({ m }: { m: Match }) {
  return (
    <div class="uline">
      {m.image && <img src={m.image} alt="" loading="lazy" width="72" height="72" />}
      <div><div class="u-name">{m.name}</div><div class="u-sku">{m.sku}</div>
        <a href={m.url} target="_blank" rel="noopener noreferrer">Open on Uline ↗</a></div>
    </div>
  );
}

function LinkField({ a, onChange, label }: { a: Answer; onChange: (a: Answer) => void; label: string }) {
  return (
    <div class="link">
      <label>{label}
        <input type="url" value={a.url} placeholder="https://www.uline.com/Product/Detail/…" onInput={(e) => onChange({ ...a, url: (e.currentTarget as HTMLInputElement).value })} />
      </label>
      {a.url.trim() && !isValidUrl(a.url) && <p class="hint" role="status">Paste a full link starting with http:// or https://</p>}
      <label>Note (optional)
        <input type="text" value={a.note} maxLength={300} onInput={(e) => onChange({ ...a, note: (e.currentTarget as HTMLInputElement).value })} />
      </label>
    </div>
  );
}

function Card({ p, a, st, onChange, onRetry }: { p: Product; a?: Answer; st?: string; onChange: (a: Answer | null) => void; onRetry: () => void }) {
  const set = (decision: Answer['decision'], sku = '', url = '') => onChange({ decision, sku, url, note: a?.note ?? '' });
  const cur = a?.decision;
  return (
    <article class={`card ${isDone(a) ? 'done' : ''}`}>
      <div class="ipac">
        <span class="rank">#{p.rank}</span>
        <div class="desc">{p.description}</div>
        <div class="meta">SKU {p.sku}{p.dims ? ` · ${p.dims} in` : ''}{p.doubleWall ? ' · double wall' : ''}</div>
      </div>

      <div class="uside">
        {p.kind === 'exact' && p.match && (<>
          <div class="lbl ok">Same size found on Uline</div>
          <Uline m={p.match} />
          <div class="acts">
            <button class={`btn ${cur === 'confirmed' ? 'yes' : ''}`} onClick={() => set('confirmed', p.match!.sku, p.match!.url)}>✓ Yes, this is it</button>
            <button class={`btn ${cur === 'custom' ? 'no' : ''}`} onClick={() => set('custom')}>✗ No, it’s a different one</button>
            <button class={`btn ${cur === 'na' ? 'no' : ''}`} onClick={() => set('na')}>Not needed</button>
          </div>
          {cur === 'custom' && a && <LinkField a={a} onChange={onChange} label="Link of the right Uline product" />}
        </>)}

        {p.kind === 'closest' && (<>
          <div class="lbl warn">No exact match. Closest options on Uline — pick one:</div>
          {(p.options ?? []).map((o) => (
            <label class={`opt ${cur === 'alt' && a?.sku === o.sku ? 'sel' : ''}`}>
              <input type="radio" name={`r${p.rank}`} checked={cur === 'alt' && a?.sku === o.sku} onChange={() => set('alt', o.sku, o.url)} />
              <Uline m={o} />
            </label>
          ))}
          <label class={`opt ${cur === 'custom' ? 'sel' : ''}`}>
            <input type="radio" name={`r${p.rank}`} checked={cur === 'custom'} onChange={() => set('custom')} /> <span>None of these — I’ll paste the right link</span>
          </label>
          {cur === 'custom' && a && <LinkField a={a} onChange={onChange} label="Link of the right Uline product" />}
          <label class={`opt ${cur === 'na' ? 'sel' : ''}`}>
            <input type="radio" name={`r${p.rank}`} checked={cur === 'na'} onChange={() => set('na')} /> <span>Not needed</span>
          </label>
        </>)}

        {(p.kind === 'none' || p.kind === 'custom') && (<>
          <div class="lbl none">{p.kind === 'custom' ? 'Custom item — no Uline equivalent.' : 'We could not find this one on Uline.'}</div>
          <div class="acts">
            <button class={`btn ${cur === 'custom' ? 'yes' : ''}`} onClick={() => set('custom')}>I have a link</button>
            <button class={`btn ${cur === 'na' ? 'no' : ''}`} onClick={() => set('na')}>Not on Uline / not needed</button>
          </div>
          {cur === 'custom' && a && <LinkField a={a} onChange={onChange} label="Link of the product" />}
        </>)}

        <div class="foot">
          <span class={`st ${st ?? ''}`}>{st === 'saving' ? 'Saving…' : st === 'saved' ? 'Saved ✓' : st === 'error' ? 'Not saved' : cur === 'custom' && !isDone(a) ? 'Paste the link to finish' : ''}{st === 'error' && <> <button class="retry" onClick={onRetry}>Retry</button></>}</span>
          {a && <button class="clear" onClick={() => onChange(null)}>Clear answer</button>}
        </div>
      </div>
    </article>
  );
}

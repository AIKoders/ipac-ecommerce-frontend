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
import { TABS, confirmCandidates, diffNote, firstParkedTab, firstPending, isDone, isValidUrl, leftTarget, statusOf, tabCounts, tabOf, toCsv, undoable } from './logic';
import type { Ans, Status, Tab } from './logic';

type Match = { sku: string; name: string; url: string; image: string | null };
type Product = {
  rank: number; sku: string; description: string; dims: string | null; doubleWall: boolean;
  kind: 'exact' | 'closest' | 'custom' | 'none'; note: string | null; match?: Match; options?: Match[];
};
type Answer = Ans;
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
  const [tab, setTab] = useState<Tab>('exact');
  const [filter, setFilter] = useState<'all' | Status>('all');
  const [q, setQ] = useState('');
  const [saving, setSaving] = useState<Record<number, 'saving' | 'saved' | 'error'>>({});
  // Ranks touched since the filter, tab or search last changed: they stay listed so a card does not vanish mid-typing.
  const [pinned, setPinned] = useState<Set<number>>(new Set());
  const [confirming, setConfirming] = useState(false);
  const [batch, setBatch] = useState<Batch | null>(null);
  const [focusRank, setFocusRank] = useState<number | null>(null);
  const [contMsg, setContMsg] = useState('');
  const msgTimer = useRef(0);
  const timers = useRef<Record<number, number>>({});
  // Per rank: the newest write's number (a stale completion must not touch the badge), the answer
  // still waiting on its debounce, the last answer given (what Retry re-sends) and the write queue.
  const seq = useRef<Record<number, number>>({});
  const pending = useRef<Record<number, { a: Answer | null }>>({});
  const latest = useRef<Record<number, { a: Answer | null }>>({});
  const chain = useRef<Record<number, Promise<boolean>>>({});
  // The answers as of right now: the bulk jobs read it between awaits, where the rendered state is stale.
  const answersRef = useRef<Record<number, Answer>>({});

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
      answersRef.current = Object.fromEntries(rows.map((r) => [r.rank, { decision: r.decision, sku: r.sku ?? '', url: r.url ?? '', note: r.note ?? '' }]));
      setAnswers(answersRef.current);
      setState('ready');
    } catch { setState('error'); }
  };

  useEffect(() => { load(); }, []);

  // The last tab is restored after mount (not in the initial state) so the server HTML and the first client render match.
  useEffect(() => {
    let t: string | null = null;
    try { t = localStorage.getItem('ulr-tab'); } catch { /* private mode: start on the first tab */ }
    if (t === 'exact' || t === 'alt' || t === 'custom') setTab(t);
  }, []);

  const send = async (rank: number, a: Answer | null, n: number, keepalive = false): Promise<boolean> => {
    try {
      await rpc('review_save', { p_rank: rank, p_decision: a?.decision ?? null, p_sku: a?.sku ?? null, p_url: a?.url ?? null, p_note: a?.note ?? null }, keepalive);
      if (seq.current[rank] === n) setSaving((s) => ({ ...s, [rank]: 'saved' }));
      return true;
    } catch { if (seq.current[rank] === n) setSaving((s) => ({ ...s, [rank]: 'error' })); return false; }
  };

  // Writes for one rank run one after another so an older request can never land after a newer one.
  const enqueue = (rank: number, a: Answer | null, keepalive = false): Promise<boolean> => {
    const n = seq.current[rank] ?? 0;
    if (keepalive) return send(rank, a, n, true);
    const p = (chain.current[rank] ?? Promise.resolve(true)).then(() => send(rank, a, n));
    chain.current[rank] = p;
    return p;
  };

  const flush = (rank: number, keepalive = false): Promise<boolean> => {
    clearTimeout(timers.current[rank]);
    const p = pending.current[rank];
    if (!p) return Promise.resolve(true);
    delete pending.current[rank];
    return enqueue(rank, p.a, keepalive);
  };

  /** immediate skips the debounce (bulk jobs pace themselves); pin=false lets a bulk-changed card leave a filtered list. */
  const save = (rank: number, a: Answer | null, opts: { immediate?: boolean; pin?: boolean } = {}): Promise<boolean> => {
    const next = { ...answersRef.current };
    if (a) next[rank] = a; else delete next[rank];
    answersRef.current = next;
    setAnswers(next);
    if (opts.pin !== false) setPinned((p) => (p.has(rank) ? p : new Set(p).add(rank)));
    seq.current[rank] = (seq.current[rank] ?? 0) + 1;
    pending.current[rank] = latest.current[rank] = { a };
    setSaving((s) => ({ ...s, [rank]: 'saving' }));
    clearTimeout(timers.current[rank]);
    if (opts.immediate) return flush(rank);
    timers.current[rank] = window.setTimeout(() => flush(rank), 500);
    return Promise.resolve(true);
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

  // At most 4 requests in flight: 80 parallel writes would hammer the free Supabase tier.
  const runPool = async (ranks: number[], job: (rank: number) => Promise<void>) => {
    let i = 0;
    const worker = async () => { while (i < ranks.length) await job(ranks[i++]!); };
    await Promise.all(Array.from({ length: Math.min(4, ranks.length) }, worker));
  };

  const confirmAll = async () => {
    const todo = confirmCandidates(products, answersRef.current);
    const written: Record<number, Answer> = {};
    let finished = 0, failed = 0;
    setConfirming(false);
    setBatch({ phase: 'running', written, total: todo.length, finished: 0, failed: 0 });
    await runPool(todo.map((p) => p.rank), async (rank) => {
      const p = todo.find((x) => x.rank === rank)!;
      // The owner may have answered this card since the batch started: never overwrite.
      if (!answersRef.current[rank] && p.match) {
        const a: Answer = { decision: 'confirmed', sku: p.match.sku, url: p.match.url, note: '' };
        written[rank] = a;
        if (!(await save(rank, a, { immediate: true, pin: false }))) {
          failed++;
          // Pinned so the card stays listed under "To review" with its Not saved badge and Retry.
          setPinned((s) => new Set(s).add(rank));
        }
      }
      finished++;
      setBatch({ phase: 'running', written, total: todo.length, finished, failed });
    });
    setBatch({ phase: 'done', written, total: todo.length, finished, failed });
  };

  const undoBatch = async () => {
    if (!batch) return;
    const written = batch.written;
    let n = 0, failed = 0;
    setBatch({ ...batch, phase: 'running' });
    await runPool(undoable(written, answersRef.current), async (rank) => {
      // Re-checked here: the answer may have changed while earlier ranks were being cleared.
      const w = written[rank];
      if (!w || !undoable({ [rank]: w }, answersRef.current).length) return;
      n++;
      if (!(await save(rank, null, { immediate: true, pin: false }))) failed++;
    });
    setBatch({ phase: 'undone', written: {}, total: n, finished: n, failed });
  };

  const resetView = () => setPinned(new Set());
  const changeFilter = (f: 'all' | Status) => { setFilter(f); resetView(); };
  const changeQ = (v: string) => { setQ(v); resetView(); };
  const changeTab = (t: Tab) => {
    setTab(t); resetView(); setConfirming(false);
    try { localStorage.setItem('ulr-tab', t); } catch { /* private mode: the tab just isn't remembered */ }
  };

  const onTabKey = (e: KeyboardEvent) => {
    const i = TABS.indexOf(tab);
    const n = e.key === 'ArrowRight' ? (i + 1) % TABS.length : e.key === 'ArrowLeft' ? (i + TABS.length - 1) % TABS.length : e.key === 'Home' ? 0 : e.key === 'End' ? TABS.length - 1 : -1;
    if (n < 0) return;
    e.preventDefault();
    const t = TABS[n]!;
    changeTab(t);
    document.getElementById(`ulr-tab-${t}`)?.focus();
  };

  const say = (m: string) => {
    clearTimeout(msgTimer.current);
    setContMsg(m);
    if (m) msgTimer.current = window.setTimeout(() => setContMsg(''), 4000);
  };

  const NEXT_MSG = { todo: '', invalid: 'Next: paste the link', help: 'Next: marked as needing help', later: 'Next: marked for later' };
  const goToPending = () => {
    const f = firstPending(products, answers);
    if (!f) { say('Everything answered'); return; }
    say(NEXT_MSG[f.reason]);
    changeTab(f.tab); setFilter('all'); setQ('');
    setFocusRank(f.rank);
  };

  const showLeft = () => {
    const t = leftTarget(products, answers);
    if (!t) return;
    changeTab(t.tab); setFilter(t.filter); setQ('');
  };

  const showParked = (status: 'later' | 'help') => {
    const t = firstParkedTab(products, answers, status);
    if (!t) return;
    changeTab(t); setFilter(status); setQ('');
  };

  // After the tab and filters have rendered, bring the card into view and focus it.
  useEffect(() => {
    if (focusRank === null) return;
    const el = document.querySelector<HTMLElement>(`.ulr [data-rank="${focusRank}"]`);
    if (el) { el.scrollIntoView({ block: 'start' }); el.focus({ preventScroll: true }); }
    setFocusRank(null);
  }, [focusRank]);

  const counts = useMemo(() => tabCounts(products, answers), [products, answers]);
  const done = counts.exact.done + counts.alt.done + counts.custom.done;
  const later = products.filter((p) => statusOf(answers[p.rank]) === 'later').length;
  const help = products.filter((p) => statusOf(answers[p.rank]) === 'help').length;
  const candidates = useMemo(() => confirmCandidates(products, answers), [products, answers]);
  const undoCount = batch && batch.phase === 'done' ? undoable(batch.written, answers).length : 0;

  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    return products.filter((p) => {
      if (tabOf(p.kind) !== tab) return false;
      if (!pinned.has(p.rank) && filter !== 'all' && statusOf(answers[p.rank]) !== filter) return false;
      return !t || `${p.rank} ${p.sku} ${p.description}`.toLowerCase().includes(t);
    });
  }, [products, answers, tab, filter, q, pinned]);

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

  const allDone = done === products.length;
  const gridClass = tab === 'exact' ? 'list grid2' : tab === 'alt' ? 'list grid2 tall' : 'list';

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
            <div class="sum">
              <span><strong>{done}</strong> of {products.length} reviewed</span>
              <span class="chip later">{later} for later</span>
              <span class="chip help">{help} need help</span>
              {later > 0 && <button class="btn sm" onClick={() => showParked('later')}>See later ({later})</button>}
              {help > 0 && <button class="btn sm" onClick={() => showParked('help')}>See needs help ({help})</button>}
            </div>
            <div class="bar"><span style={{ width: `${(done / products.length) * 100}%` }} /></div>
            {allDone
              ? <p class="alldone" role="status">All done - thank you!</p>
              : <button class="btn sm left" onClick={showLeft}>Show what’s left</button>}
          </div>
          <div class="tools">
            <input type="search" value={q} onInput={(e) => changeQ((e.currentTarget as HTMLInputElement).value)} placeholder="Search by #, SKU or description" aria-label="Search" />
            <button class="btn primary" onClick={goToPending}>Continue where I left off</button>
            <button class="btn" onClick={exportCsv}>Download answers (CSV)</button>
          </div>
          {contMsg && <p class="contmsg" role="status">{contMsg}</p>}
        </div>
      </header>

      <nav class="nav" aria-label="Product groups and status">
        <div class="nav-in">
          <div class="tabs" role="tablist" aria-label="Product groups" onKeyDown={onTabKey}>
            {TABS.map((t) => (
              <button key={t} role="tab" id={`ulr-tab-${t}`} aria-selected={tab === t} aria-controls="ulr-panel" tabIndex={tab === t ? 0 : -1} class={tab === t ? 'on' : ''} onClick={() => changeTab(t)}>
                <span>{TAB_LABEL[t]}</span> <span class="cnt">{counts[t].done}/{counts[t].total}</span>
              </button>
            ))}
          </div>
          <div class="seg" role="group" aria-label="Status filter">
            {FILTERS.map(([f, label]) => (
              <button key={f} class={filter === f ? 'on' : ''} aria-pressed={filter === f} onClick={() => changeFilter(f)}>{label}</button>
            ))}
          </div>
        </div>
      </nav>

      <div role="tabpanel" id="ulr-panel" aria-labelledby={`ulr-tab-${tab}`}>
        {tab === 'exact' && (
          <div class="bulk">
            <button class="btn primary" disabled={candidates.length === 0 || batch?.phase === 'running'} aria-expanded={confirming} onClick={() => setConfirming((c) => !c)}>Confirm all unanswered exact matches ({candidates.length})</button>
            {confirming && candidates.length > 0 && (
              <div class="confirm" role="group" aria-label="Confirm all unanswered exact matches">
                <p><strong>{candidates.length}</strong> exact matches have no answer yet. They will be marked “Yes, this is it”. Answers you already gave are not touched.</p>
                <ul class="clist">
                  {candidates.map((p) => <li key={p.rank}><span>{p.sku}</span> → <span>{p.match!.sku}</span></li>)}
                </ul>
                <div class="acts">
                  <button class="btn primary" onClick={confirmAll}>Confirm {candidates.length}</button>
                  <button class="btn" onClick={() => setConfirming(false)}>Cancel</button>
                </div>
              </div>
            )}
            {batch && (
              <p class="batchmsg" role="status">
                {batch.phase === 'running' && `Working… ${batch.finished} of ${batch.total}`}
                {batch.phase === 'done' && <>Confirmed {Object.keys(batch.written).length - batch.failed}.{batch.failed > 0 && ` ${batch.failed} could not be saved - use Retry on those cards.`} {undoCount > 0 && <button class="retry" onClick={undoBatch}>Undo</button>}</>}
                {batch.phase === 'undone' && `Undone ${batch.total}.${batch.failed > 0 ? ` ${batch.failed} could not be saved - use Retry on those cards.` : ''}`}
              </p>
            )}
          </div>
        )}
        <section class={gridClass}>
          {list.length === 0 && <p class="empty">Nothing here with this filter.</p>}
          {list.map((p) => <Card key={p.rank} p={p} a={answers[p.rank]} st={saving[p.rank]} onChange={(a) => save(p.rank, a)} onRetry={() => retry(p.rank)} />)}
        </section>
      </div>
    </main>
  </Shell>);
}

const TAB_LABEL: Record<Tab, string> = { exact: 'Exact matches', alt: 'Alternatives', custom: 'No match / custom' };
const FILTERS: ['all' | Status, string][] = [['all', 'All'], ['todo', 'To review'], ['done', 'Reviewed'], ['later', 'Later'], ['help', 'Needs help']];
type Batch = { phase: 'running' | 'done' | 'undone'; written: Record<number, Answer>; total: number; finished: number; failed: number };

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

/** The two parking answers, offered on every card type. They keep the note but drop any chosen product. */
function Parking({ cur, set }: { cur?: Answer['decision']; set: (d: Answer['decision']) => void }) {
  return (
    <div class="acts park">
      <button class={`btn sm ${cur === 'later' ? 'later' : ''}`} aria-pressed={cur === 'later'} onClick={() => set('later')}>I’ll look at this later</button>
      <button class={`btn sm ${cur === 'help' ? 'help' : ''}`} aria-pressed={cur === 'help'} onClick={() => set('help')}>I need help from IPAC</button>
    </div>
  );
}

function Card({ p, a, st, onChange, onRetry }: { p: Product; a?: Answer; st?: string; onChange: (a: Answer | null) => void; onRetry: () => void }) {
  const set = (decision: Answer['decision'], sku = '', url = '') => onChange({ decision, sku, url, note: a?.note ?? '' });
  const cur = a?.decision;
  const status = statusOf(a);
  const variant = p.kind === 'exact' ? 'exact' : p.kind === 'closest' ? 'alt' : 'plain';
  const ipac = (<>
    <div class="ipac-top">
      <span class="rank">#{p.rank}</span>
      {status === 'later' && <span class="badge later">Looking at this later</span>}
      {status === 'help' && <span class="badge help">Needs help from IPAC</span>}
    </div>
    <div class="desc">{p.description}</div>
    <div class="meta">SKU {p.sku}{p.dims ? ` · ${p.dims} in` : ''}{p.doubleWall ? ' · double wall' : ''}</div>
  </>);
  return (
    <article class={`card ${variant} ${isDone(a) ? 'done' : ''} ${status === 'later' || status === 'help' ? 'parked' : ''}`} data-rank={p.rank} tabIndex={-1}>
      {variant === 'alt'
        ? <div class="ipac strip"><div class="lbl">IPAC sells</div>{ipac}{p.note && <div class="meta">{p.note}</div>}</div>
        : <div class="ipac">{ipac}</div>}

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
          {(p.options ?? []).map((o) => {
            const diff = diffNote(p.dims, o.name, p.doubleWall);
            return (
              <label class={`opt ${cur === 'alt' && a?.sku === o.sku ? 'sel' : ''}`}>
                <input type="radio" name={`r${p.rank}`} checked={cur === 'alt' && a?.sku === o.sku} onChange={() => set('alt', o.sku, o.url)} />
                <div class="opt-body">
                  <Uline m={o} />
                  {diff && <div class="diff">Compared with IPAC’s: {diff}</div>}
                </div>
              </label>
            );
          })}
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

        <Parking cur={cur} set={(d) => set(d)} />

        <div class="foot">
          <span class={`st ${st ?? ''}`}>{st === 'saving' ? 'Saving…' : st === 'saved' ? 'Saved ✓' : st === 'error' ? 'Not saved' : cur === 'custom' && !isDone(a) ? 'Paste the link to finish' : ''}{st === 'error' && <> <button class="retry" onClick={onRetry}>Retry</button></>}</span>
          {a && <button class="clear" onClick={() => onChange(null)}>Clear answer</button>}
        </div>
      </div>
    </article>
  );
}

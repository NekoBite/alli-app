// AURA RUN full archive — browser console version. SOURCE: edit this file, then run
// `npm run build:console` to regenerate console-archive.js (the file you paste).
//
// What it does, read-only, in the admin panel tab you are already signed in to:
//   1. the Dashboard totals
//   2. every page of Members
//   3. every page of Commissions (the whole commission ledger: who earned what from whom)
//   4. every member's profile: sponsor, direct referrals (the downline), balances, wallet,
//      commissions earned, withdrawals, upgrades, recent transactions
// then downloads ONE file, aura-archive-<date>.json, that the ALLI back office imports
// (Old accounts → Import archive).
//
// How it stays safe:
//   * It never sees your password. It reads pages in your own signed-in tab.
//   * It works inside a panel it opens on top of the page (an iframe, or a pop-up window if the
//     panel refuses iframes). It only navigates, clicks "Next", and as a last resort types an
//     email into "Search by email" to find a member's page. It never touches Activate, Suspend,
//     Ban or Save.
//   * Each profile is saved in this browser (IndexedDB) as it is read. If the panel logs you out,
//     or you press Stop, log in again and paste the script again: it carries on where it stopped.
//
// Options (set before pasting, all optional):
//   window.AURA_ARCHIVE = { delay: 700, limit: 50, fresh: true, skipProfiles: false, exportOnly: false }
//     delay         pause between profile pages, ms
//     limit         read only this many profiles (a trial run)
//     fresh         forget what earlier runs saved and start again
//     skipProfiles  lists only (Members + Commissions), no profiles
//     exportOnly    open no pages at all: download what earlier runs already saved in this browser
//     rereadLists   read Members and Commissions again (adding to what was read before), then go on
//     listPasses    how many times one paste may read a list that comes out short (default 3)
//
// The panel also has a "Download now" button: it stops reading and downloads what is saved so far.
// Members without a profile yet are still in the file (from the Members list) and are named in
// checks.noProfile. Run it again later and import the newer file: the import updates each member.
//
// The downloaded file holds personal data (emails, wallets, balances). Keep it on your machine
// and upload it only to the ALLI back office.

/* @inline lib/parse.mjs */
/* @inline lib/ids.mjs */

(async () => {
  const VERSION = 1;
  const opt = { delay: 700, limit: Infinity, fresh: false, skipProfiles: false, exportOnly: false, maxPages: 500, recycleEvery: 20, ...(window.AURA_ARCHIVE || {}) };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
  const origin = location.origin;

  if (window.__auraArchiveRunning) {
    console.warn('The archive is already running in this tab.');
    return;
  }
  window.__auraArchiveRunning = true;

  // ── storage that survives a reload or a forced logout ──────────────────────────────────
  const idb = await new Promise((resolve, reject) => {
    const req = indexedDB.open('aura-archive', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('kv');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  const store = (mode) => idb.transaction('kv', mode).objectStore('kv');
  const idbGet = (key) => new Promise((res, rej) => { const r = store('readonly').get(key); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const idbPut = (key, value) => new Promise((res, rej) => { const r = store('readwrite').put(value, key); r.onsuccess = () => res(); r.onerror = () => rej(r.error); });
  const idbKeys = () => new Promise((res, rej) => { const r = store('readonly').getAllKeys(); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const idbClear = () => new Promise((res, rej) => { const r = store('readwrite').clear(); r.onsuccess = () => res(); r.onerror = () => rej(r.error); });
  if (opt.fresh) await idbClear();

  // ── the progress panel ─────────────────────────────────────────────────────────────────
  document.getElementById('aura-archive-ui')?.remove();
  const ui = document.createElement('div');
  ui.id = 'aura-archive-ui';
  ui.style.cssText = 'position:fixed;z-index:2147483647;right:16px;bottom:16px;width:520px;max-width:calc(100vw - 32px);background:#111827;color:#e5e7eb;border:1px solid #6366f1;border-radius:12px;box-shadow:0 10px 40px rgba(0,0,0,.5);font:13px/1.4 system-ui,sans-serif;overflow:hidden';
  ui.innerHTML = `<div style="display:flex;align-items:center;gap:8px;padding:10px 12px;border-bottom:1px solid #374151">
      <b style="flex:1">AURA archive</b><button data-now title="Stop reading and download everything saved so far" style="background:#3730a3;color:#fff;border:0;border-radius:6px;padding:4px 10px;cursor:pointer">Download now</button><button data-stop style="background:#7f1d1d;color:#fff;border:0;border-radius:6px;padding:4px 10px;cursor:pointer">Stop</button></div>
    <div data-status style="padding:10px 12px;white-space:pre-wrap">Starting…</div>
    <div style="height:240px;overflow:hidden;border-top:1px solid #374151;position:relative"><div data-frame style="width:1440px;height:1000px;transform:scale(.36);transform-origin:0 0"></div></div>`;
  document.body.appendChild(ui);
  let stopping = false;
  let downloadNow = !!opt.exportOnly;
  ui.querySelector('[data-stop]').onclick = () => { stopping = true; say('Stopping after this page. Everything read so far is saved.'); };
  ui.querySelector('[data-now]').onclick = () => { stopping = true; downloadNow = true; say('Finishing this page, then downloading everything saved so far…'); };
  const statusEl = ui.querySelector('[data-status]');
  // Progress lines go to the panel only: an open DevTools/Web Inspector keeps every console line,
  // and over a long run that memory is part of what makes the browser reload the tab.
  const say = (msg, { log = true } = {}) => { statusEl.textContent = msg; if (log) console.log(`[aura-archive] ${msg}`); };
  const problems = [];
  const problem = (msg) => { problems.push(msg); console.warn(`[aura-archive] ${msg}`); };

  // ── a window to read pages in, without leaving this tab ────────────────────────────────
  // An iframe on this page when the panel allows it; otherwise a pop-up window. Both are the same
  // origin as this tab, so their pages can be read; both use your existing session.
  let frameWin = null;
  let popup = null;
  let iframe = null;
  const newFrame = () => {
    iframe = document.createElement('iframe');
    iframe.style.cssText = 'width:1440px;height:1000px;border:0;background:#fff';
    ui.querySelector('[data-frame]').appendChild(iframe);
  };
  // Throws the reading frame away and starts a clean one. Browsers (Safari above all) keep memory
  // from every page a frame has shown; replacing the frame now and then releases it.
  const recycleFrame = () => {
    if (popup) return;
    try { iframe.src = 'about:blank'; } catch { /* ignore */ }
    iframe.remove();
    frameWin = null;
    newFrame();
  };
  if (!opt.exportOnly) newFrame();

  const readable = (w) => {
    try { return !!w && w.location.origin === origin && !!w.document?.body; } catch { return false; }
  };

  async function open(url, ready, timeout = 25_000) {
    const target = new URL(url, origin).toString();
    if (!popup) {
      iframe.src = target;
      const until = Date.now() + timeout;
      while (Date.now() < until) {
        await sleep(200);
        const w = iframe.contentWindow;
        if (readable(w) && w.location.href !== 'about:blank') {
          frameWin = w;
          if (ready(w.document)) return w;
        }
      }
      if (!readable(iframe.contentWindow)) {
        // The panel refuses to be framed: switch to a pop-up window for the rest of the run.
        popup = window.open(target, 'aura-archive-reader', 'width=1280,height=900');
        if (!popup) throw new Error('The panel refused the iframe and the browser blocked the pop-up. Allow pop-ups for this site, then paste the script again.');
        say('Reading pages in a pop-up window (the panel does not allow iframes). Keep it open.');
      } else {
        return frameWin; // readable but never "ready": let the caller decide
      }
    }
    popup.location.href = target;
    await sleep(300);
    const until = Date.now() + timeout;
    while (Date.now() < until) {
      await sleep(200);
      if (readable(popup) && popup.location.href.startsWith(target.split('#')[0]) && ready(popup.document)) break;
    }
    frameWin = popup;
    return popup;
  }

  const doc = () => frameWin.document;
  const loggedOut = () => {
    try { return /\/(login|sign-?in|auth)/i.test(frameWin.location.pathname); } catch { return false; }
  };
  const tokensOf = (d) => {
    const out = [];
    const walker = d.createTreeWalker(d.body, NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => (n.parentElement && !['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE'].includes(n.parentElement.tagName) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT),
    });
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const t = clean(n.textContent);
      if (t) out.push(t);
    }
    return out;
  };
  /** Waits until the page's text stops changing for `quiet` ms (the data has arrived). */
  async function settle(quiet = 600, timeout = 15_000) {
    let last = '';
    let since = Date.now();
    const until = Date.now() + timeout;
    while (Date.now() < until) {
      await sleep(150);
      const now = doc().body?.innerText ?? '';
      if (now !== last) { last = now; since = Date.now(); } else if (Date.now() - since >= quiet) return;
    }
  }

  // ── learning which internal id belongs to which email ──────────────────────────────────
  const idByEmail = new Map(Object.entries((await idbGet('ids')) ?? {}));
  const wallets = new Map(Object.entries((await idbGet('wallets')) ?? {})); // id → full 0x address
  const PAIR_A = /"id"\s*:\s*"([A-Za-z0-9_-]{20,40})"[^{}\[\]]{0,600}?"email"\s*:\s*"([^"\s]+@[^"\s]+)"/g;
  const PAIR_B = /"email"\s*:\s*"([^"\s]+@[^"\s]+)"[^{}\[\]]{0,600}?"id"\s*:\s*"([A-Za-z0-9_-]{20,40})"/g;
  const WALLET = /"id"\s*:\s*"([A-Za-z0-9_-]{20,40})"[^{}\[\]]{0,800}?"(?:wallet|walletAddress|address|custodialWallet|depositAddress)"\s*:\s*"(0x[0-9a-fA-F]{40})"/g;
  function learnFromText(text) {
    const t = String(text ?? '').replace(/\\"/g, '"');
    for (const m of t.matchAll(PAIR_A)) if (looksLikeId(m[1])) idByEmail.set(m[2].toLowerCase(), m[1]);
    for (const m of t.matchAll(PAIR_B)) if (looksLikeId(m[2])) idByEmail.set(m[1].toLowerCase(), m[2]);
    for (const m of t.matchAll(WALLET)) if (looksLikeId(m[1])) wallets.set(m[1], m[2]);
    try { idsFromJson(JSON.parse(text), idByEmail); } catch { /* not JSON */ }
  }
  function learnFromLinks(d) {
    for (const a of d.querySelectorAll('a[href]')) {
      const id = idFromHref(a.getAttribute('href'));
      const text = clean(a.innerText || a.textContent).toLowerCase();
      if (id && /@/.test(text)) idByEmail.set(text, id);
    }
  }
  // The data the page loaded: re-read (GET only) what it fetched, and the page's own HTML, which
  // carries server-rendered data. Exact balances, full wallet addresses and ids live there.
  const replayed = new Set();
  async function learnFromPage() {
    const d = doc();
    learnFromLinks(d);
    learnFromText(d.documentElement.outerHTML);
    let entries = [];
    try { entries = frameWin.performance.getEntriesByType('resource'); } catch { /* ignore */ }
    for (const e of entries) {
      if (!['fetch', 'xmlhttprequest'].includes(e.initiatorType)) continue;
      const u = new URL(e.name, origin);
      if (u.origin !== origin || replayed.has(u.href)) continue;
      replayed.add(u.href);
      try {
        const r = await fetch(u.href, { credentials: 'include', headers: { accept: 'application/json, text/x-component, */*' } });
        if (r.ok) learnFromText(await r.text());
      } catch { /* a request that fails is not worth stopping for */ }
    }
    await idbPut('ids', Object.fromEntries(idByEmail));
    await idbPut('wallets', Object.fromEntries(wallets));
  }

  // ── reading a paginated table ──────────────────────────────────────────────────────────
  function readTable() {
    const d = doc();
    const table = [...d.querySelectorAll('table')].sort((a, b) => b.querySelectorAll('tbody tr').length - a.querySelectorAll('tbody tr').length)[0];
    if (!table) return { headers: [], rows: [] };
    return {
      headers: [...table.querySelectorAll('thead th, thead td')].map((c) => clean(c.innerText)),
      rows: [...table.querySelectorAll('tbody tr')].map((tr) => [...tr.querySelectorAll('td')].map((td) => clean(td.innerText))).filter((r) => r.length > 1),
    };
  }
  function clickNext() {
    const el = [...doc().querySelectorAll('button, a, [role="button"]')].find((e) => {
      const label = `${e.innerText || ''} ${e.getAttribute('aria-label') || ''}`;
      return /\bnext\b/i.test(label) && !e.disabled && e.getAttribute('aria-disabled') !== 'true';
    });
    if (!el) return false;
    el.click();
    return true;
  }
  // One pass over a paginated list. A row that legitimately appears twice (two identical commission
  // rows) shows up twice on the same page, so a key's count is the most times it was seen on one
  // page; a page read twice (or a row the panel moved to the next page) is not counted twice.
  async function walk(kind, url, columns, toRecord, keyOf) {
    await open(url, (d) => d.querySelectorAll('tbody tr').length > 0);
    await settle();
    const byKey = new Map(); // key → { recs: [...] }
    const skipped = [];
    const shortPages = [];
    let claimed = null;
    let pages = null;
    for (let walked = 1; ; walked += 1) {
      if (loggedOut()) throw Object.assign(new Error('logged out'), { loggedOut: true });
      const t = readTable();
      const cols = mapColumns(t.headers, columns);
      const pager = parsePager(doc().body.innerText);
      claimed = pager.total ?? claimed;
      pages = pager.pages ?? pages;
      const onPage = new Map();
      for (const cells of t.rows) {
        const rec = toRecord(cells, cols);
        const key = keyOf(rec);
        if (!key) continue;
        (onPage.get(key) ?? onPage.set(key, []).get(key)).push(rec);
      }
      for (const [key, recs] of onPage) if (!byKey.has(key) || byKey.get(key).length < recs.length) byKey.set(key, recs);
      // "Showing 21–40 of 1,198": the page should hold 20 rows.
      if (pager.from && pager.to && t.rows.length < pager.to - pager.from + 1) shortPages.push(`${pager.page}: ${t.rows.length} of ${pager.to - pager.from + 1}`);
      await learnFromPage();
      const count = [...byKey.values()].reduce((n, r) => n + r.length, 0);
      say(`${kind}: page ${pager.page ?? '?'} of ${pager.pages ?? '?'} · ${count}${claimed ? ` of ${claimed}` : ''}`, { log: false });
      if (stopping || !pager.page || !pager.pages || pager.page >= pager.pages || walked >= opt.maxPages) break;
      const want = pager.page + 1;
      const first = t.rows[0]?.join('|');
      if (!clickNext()) { problem(`${kind}: no enabled "Next" on page ${pager.page} of ${pager.pages}`); break; }
      // Moved means the page number AND the rows changed. The number can change before the rows
      // arrive; reading then would read the previous page again and lose this one.
      let moved = false;
      for (let i = 0; i < 150 && !moved; i += 1) {
        await sleep(200);
        const p = parsePager(doc().body.innerText);
        if (p.page > want) { for (let n = want; n < p.page; n += 1) skipped.push(n); moved = true; }
        else if (p.page === want && readTable().rows[0]?.join('|') !== first) moved = true;
      }
      if (!moved) {
        // 30 s and the rows never changed: accept the page as it is, but say so.
        if (parsePager(doc().body.innerText).page === want) { problem(`${kind}: page ${want} showed the same rows as page ${want - 1}`); moved = true; }
        else { problem(`${kind}: stuck leaving page ${pager.page}`); break; }
      }
      await settle(800);
    }
    if (skipped.length) problem(`${kind}: SKIPPED PAGES ${skipped.join(', ')}`);
    if (shortPages.length) problem(`${kind}: pages with fewer rows than the panel said: ${shortPages.join('; ')}`);
    return { records: [...byKey.values()].flat(), claimed, pages };
  }

  // Merges two reads of one list: each key keeps the larger count, and the newer rows on a tie.
  function mergeRecords(older, newer, keyOf) {
    const group = (list) => {
      const m = new Map();
      for (const r of list) { const k = keyOf(r); if (k) (m.get(k) ?? m.set(k, []).get(k)).push(r); }
      return m;
    };
    const a = group(older);
    const b = group(newer);
    const out = [];
    for (const [k, rs] of b) out.push(...((a.get(k)?.length ?? 0) > rs.length ? a.get(k) : rs));
    for (const [k, rs] of a) if (!b.has(k)) out.push(...rs);
    return out;
  }

  // Reads a list, and reads it again (up to `passes` times in all) while it comes out shorter than
  // the panel's own total. Rows the panel moves between pages while it is being read turn up on
  // another pass.
  async function walkUntilComplete(kind, url, columns, toRecord, keyOf, previous, passes) {
    let merged = previous ?? [];
    let claimed = null;
    for (let pass = 1; pass <= passes; pass += 1) {
      const r = await walk(kind, url, columns, toRecord, keyOf);
      claimed = r.claimed ?? claimed;
      const before = merged.length;
      merged = mergeRecords(merged, r.records, keyOf);
      if (stopping || !claimed || merged.length >= claimed) break;
      if (pass > 1 && merged.length === before) break; // another pass found nothing new
      if (pass < passes) say(`${kind}: ${merged.length} of ${claimed} so far. Reading the list again for the rest…`);
    }
    if (claimed && merged.length < claimed) problem(`${kind}: read ${merged.length} of the ${claimed} the panel claims`);
    return { records: merged, claimed };
  }

  // Last resort for a member whose id appeared nowhere: search the Members list for the email and
  // open the row. Searching is a read; the row opens the profile.
  async function findIdBySearch(membersUrl, email) {
    await open(membersUrl, (d) => d.querySelectorAll('tbody tr').length > 0);
    const input = [...doc().querySelectorAll('input')].find((i) => /@|email|search/i.test(`${i.placeholder} ${i.name} ${i.type} ${i.getAttribute('aria-label') ?? ''}`));
    if (!input) return null;
    const setter = Object.getOwnPropertyDescriptor(frameWin.HTMLInputElement.prototype, 'value').set;
    setter.call(input, email);
    input.dispatchEvent(new frameWin.Event('input', { bubbles: true }));
    input.dispatchEvent(new frameWin.Event('change', { bubbles: true }));
    for (let i = 0; i < 50; i += 1) {
      await sleep(200);
      const rows = [...doc().querySelectorAll('tbody tr')];
      const row = rows.find((r) => clean(r.innerText).toLowerCase().includes(email));
      if (rows.length && row && rows.length <= 3) {
        await learnFromPage();
        if (idByEmail.has(email)) return idByEmail.get(email);
        (row.querySelector('a[href]') ?? row.querySelector('td') ?? row).click();
        for (let k = 0; k < 40; k += 1) {
          await sleep(200);
          const id = idFromHref(frameWin.location.pathname);
          if (id) return id;
        }
        return null;
      }
    }
    return null;
  }

  // ── run ────────────────────────────────────────────────────────────────────────────────
  const nav = [...document.querySelectorAll('a[href]')].map((a) => ({ text: clean(a.innerText), href: a.href }));
  const route = (re, fallback) => nav.find((n) => re.test(n.text))?.href ?? new URL(fallback, origin).toString();
  const urls = { dashboard: route(/^Dashboard$/i, '/'), members: route(/^Members$/i, '/members'), commissions: route(/^Commissions$/i, '/commissions') };
  const profileBase = urls.members.replace(/[?#].*$/, '').replace(/\/$/, '');
  const startedAt = new Date().toISOString();

  try {
    // 1. Dashboard
    let dashboard = (await idbGet('dashboard')) ?? null;
    if (!dashboard && !opt.exportOnly) {
      say('Reading the Dashboard…');
      await open(urls.dashboard, (d) => /Total Members/i.test(d.body.innerText));
      await settle();
      dashboard = parseDashboard(tokensOf(doc()));
      await idbPut('dashboard', dashboard);
    }

    // 2–3. The two lists (read once per archive; `fresh: true` reads them again)
    let members = (await idbGet('members')) ?? [];
    let commissions = (await idbGet('commissions')) ?? [];
    let listsDone = await idbGet('listsDone');
    // A list that came out shorter than the panel's total is read again on the next paste (twice at
    // most), and what it finds is added to what was read before.
    const listTries = (await idbGet('listTries')) ?? 0;
    const membersShort = ((await idbGet('membersClaimed')) ?? 0) > members.length;
    const commissionsShort = ((await idbGet('commissionsClaimed')) ?? 0) > commissions.length;
    const retry = listsDone && (opt.rereadLists || (listTries < 3 && (membersShort || commissionsShort)));
    if ((!listsDone || retry) && !opt.exportOnly) {
      await idbPut('listTries', listTries + 1);
      const passes = opt.listPasses ?? 3;
      if (!listsDone || opt.rereadLists || membersShort) {
        const m = await walkUntilComplete('Members', urls.members, MEMBER_COLUMNS, (cells, cols) => {
          const at = (i) => (i >= 0 ? clean(cells[i]) : '');
          return { email: at(cols.email).toLowerCase(), tier: at(cols.tier).toUpperCase(), status: at(cols.status).toUpperCase(), registered: parseAdminDate(at(cols.registered)), registeredRaw: at(cols.registered), alli: parseAmount(at(cols.alli)), usdt: parseAmount(at(cols.usdt)) };
        }, (r) => r.email, members, passes);
        members = m.records;
        await idbPut('members', members);
        if (m.claimed) await idbPut('membersClaimed', m.claimed);
      }
      if (stopping && !downloadNow) throw Object.assign(new Error('stopped'), { stopped: true });
      if (!stopping && (!listsDone || opt.rereadLists || commissionsShort)) {
        const commissionKey = (r) => [r.atRaw, r.beneficiary, r.source, r.generation, r.percent, r.amount].join('|');
        const c = await walkUntilComplete('Commissions', urls.commissions, COMMISSION_COLUMNS, commissionFromCells, commissionKey, commissions, passes);
        commissions = c.records;
        await idbPut('commissions', commissions);
        if (c.claimed) await idbPut('commissionsClaimed', c.claimed);
      }
      if (stopping && !downloadNow) throw Object.assign(new Error('stopped'), { stopped: true });
      if (!stopping) await idbPut('listsDone', true);
    }

    // The panel prints dates in this browser's locale (day or month first): the ledger's 3,000-odd
    // dates settle which, before any profile is read.
    setDateOrder(detectDateOrder([...commissions.map((c) => c.atRaw), ...members.map((m) => m.registeredRaw)]));

    // 4. Every profile, plus anyone a profile or the ledger links to who was not in the list.
    if (!opt.skipProfiles && !downloadNow) {
      const done = new Set((await idbKeys()).filter((k) => String(k).startsWith('p:')).map((k) => String(k).slice(2)));
      const emails = new Set(members.map((m) => m.email));
      for (const c of commissions) { emails.add(c.beneficiary); emails.add(c.source); }
      emails.delete('');
      const queue = [...emails];
      const searched = new Set((await idbGet('searched')) ?? []);
      let read = 0;
      const t0 = Date.now();
      for (let qi = 0; qi < queue.length; qi += 1) {
        if (stopping || read >= opt.limit) break;
        const email = queue[qi];
        let id = idByEmail.get(email);
        if (!id && !searched.has(email)) {
          searched.add(email);
          await idbPut('searched', [...searched]);
          say(`Looking up ${email} in the Members search…`, { log: false });
          id = await findIdBySearch(urls.members, email);
          if (id) idByEmail.set(email, id);
          await idbPut('ids', Object.fromEntries(idByEmail));
        }
        if (!id) continue;
        if (done.has(id)) continue;
        let ok = false;
        for (let attempt = 1; attempt <= 3 && !ok && !stopping; attempt += 1) {
          try {
            await open(`${profileBase}/${id}`, (d) => /ALLI Balance/i.test(d.body.innerText) || /\/(login|sign-?in)/i.test(frameWin?.location.pathname ?? ''));
            if (loggedOut()) throw Object.assign(new Error('logged out'), { loggedOut: true });
            await settle();
            const tokens = tokensOf(doc());
            const parsed = parseMemberDetail(tokens);
            if (!parsed.ok) throw new Error(parsed.warnings.join('; '));
            await learnFromPage();
            if (parsed.walletTruncated) parsed.wallet = wallets.get(id) ?? completeWallet(parsed.wallet, [doc().documentElement.outerHTML]) ?? parsed.wallet;
            else if (!parsed.wallet && wallets.get(id)) parsed.wallet = wallets.get(id);
            if (parsed.wallet && /^0x[0-9a-fA-F]{40}$/.test(parsed.wallet)) parsed.walletTruncated = false;
            await idbPut(`p:${id}`, { id, email, url: frameWin.location.href, fetchedAt: new Date().toISOString(), parsed, tokens });
            done.add(id);
            ok = true;
            // The downline and the sponsor may be members the list never showed.
            for (const e of [parsed.referredBy, ...parsed.directReferrals.map((r) => r.email)]) if (e && !emails.has(e)) { emails.add(e); queue.push(e); }
          } catch (err) {
            if (err.loggedOut) throw err;
            problem(`${email} attempt ${attempt}/3: ${String(err.message ?? err).split('\n')[0]}`);
            await sleep(1500 * attempt * attempt);
          }
        }
        read += 1;
        const per = (Date.now() - t0) / read;
        say(`Profiles: ${done.size} saved · ${queue.length - qi - 1} to go · about ${Math.round(((queue.length - qi - 1) * (per + opt.delay)) / 60000)} min left\n${email}\n"Download now" saves what is read so far.`, { log: false });
        if (read % opt.recycleEvery === 0) recycleFrame();
        await sleep(opt.delay + Math.random() * opt.delay * 0.4);
      }
    }

    if (stopping && !downloadNow) throw Object.assign(new Error('stopped'), { stopped: true });

    // 5. Put it together and download.
    say('Building the archive file…');
    if (iframe) { try { iframe.src = 'about:blank'; } catch { /* ignore */ } iframe.remove(); iframe = null; }
    // Each profile's raw page text goes straight into the file as its own piece, so the whole
    // archive never sits in memory as one huge string (that alone can make Safari reload the tab).
    const profiles = [];
    const rawParts = [];
    const profileDates = [];
    for (const k of await idbKeys()) {
      if (!String(k).startsWith('p:')) continue;
      const p = await idbGet(k);
      if (!p?.parsed) continue;
      rawParts.push(`${rawParts.length ? ',' : ''}${JSON.stringify(String(p.id))}:${JSON.stringify({ email: p.email, url: p.url, fetchedAt: p.fetchedAt, tokens: p.tokens })}`);
      profiles.push({ id: p.id, email: p.email, parsed: p.parsed, tokens: p.tokens });
      if (p.parsed.registeredRaw) profileDates.push(p.parsed.registeredRaw);
    }
    if (!members.length && !profiles.length) throw new Error('Nothing is saved in this browser yet: run the script without exportOnly first.');

    // Every date is read again from the text the panel showed, in the order this run saw, so a file
    // from an earlier version of this script (which assumed day first) comes out right.
    const dateOrder = detectDateOrder([...commissions.map((c) => c.atRaw), ...members.map((m) => m.registeredRaw), ...profileDates]);
    setDateOrder(dateOrder);
    commissions = commissions.map((c) => (c.atRaw ? { ...c, at: parseAdminDate(c.atRaw) } : c));
    let registeredDateOnly = 0;
    members = members.map((m) => {
      if (m.registeredRaw) return { ...m, registered: parseAdminDate(m.registeredRaw) };
      // Saved by an earlier version, which kept only its day-first reading. In a month-first browser
      // swap day and month back; the AM/PM is gone, so keep only the date.
      if (dateOrder === 'MDY' && m.registered) {
        const x = /^(\d{4})-(\d{2})-(\d{2})/.exec(m.registered);
        if (x) { registeredDateOnly += 1; return { ...m, registered: `${x[1]}-${x[3]}-${x[2]}` }; }
      }
      return m;
    });
    for (const p of profiles) {
      const again = parseMemberDetail(p.tokens);
      // The wallet may have been completed from the panel's own data when the profile was read.
      p.parsed = { ...again, wallet: p.parsed.wallet ?? again.wallet, walletTruncated: p.parsed.walletTruncated ?? again.walletTruncated };
      delete p.tokens;
    }
    const byEmail = new Map(profiles.map((p) => [p.parsed.email ?? p.email, p]));
    const listed = new Map(members.map((m) => [m.email, m]));
    const allEmails = new Set([...listed.keys(), ...byEmail.keys()]);
    const out = [];
    for (const email of allEmails) {
      const row = listed.get(email) ?? null;
      const p = byEmail.get(email) ?? null;
      const d = p?.parsed ?? null;
      out.push({
        id: d?.id ?? p?.id ?? idByEmail.get(email) ?? null,
        email,
        tier: d?.tier ?? row?.tier ?? null,
        status: d?.status ?? row?.status ?? null,
        verified: d?.verified ?? null,
        registered: d?.registered ?? row?.registered ?? null,
        alli: d?.alli ?? row?.alli ?? null,
        usdt: d?.usdt ?? row?.usdt ?? null,
        sponsorEmail: d?.referredBy ?? null,
        wallet: d?.wallet ?? null,
        referralEarned: d?.referralEarned?.amount ?? null,
        commissionCount: d?.referralEarned?.commissionCount ?? null,
        questsDone: d?.quests?.done ?? null,
        starsEarned: d?.quests?.stars ?? null,
        directReferrals: d?.directReferrals ?? [],
        commissionsEarned: d?.commissionsEarned ?? [],
        withdrawals: d?.withdrawals ?? [],
        upgrades: d?.upgrades ?? [],
        transactions: d?.transactions ?? [],
        truncated: d?.truncated ?? null,
        inList: !!row,
        profileRead: !!d,
        profileWarnings: d?.warnings ?? [],
      });
    }
    // Self-checks, so nobody trusts a short archive by accident.
    const noProfile = out.filter((m) => !m.profileRead).map((m) => m.email);
    const sponsorMismatch = [];
    const outBy = new Map(out.map((m) => [m.email, m]));
    for (const m of out) {
      if (!m.sponsorEmail) continue;
      const s = outBy.get(m.sponsorEmail);
      if (s?.profileRead && !s.directReferrals.some((r) => r.email === m.email)) sponsorMismatch.push(m.email);
    }
    const archive = {
      format: 'aura-archive',
      version: VERSION,
      source: origin,
      capturedAt: new Date().toISOString(),
      startedAt,
      dashboard,
      counts: {
        membersClaimed: (await idbGet('membersClaimed')) ?? null,
        membersInList: members.length,
        members: out.length,
        profilesRead: out.length - noProfile.length,
        commissionsClaimed: (await idbGet('commissionsClaimed')) ?? null,
        commissions: commissions.length,
      },
      partial: noProfile.length > 0,
      dateOrder,
      checks: { noProfile, sponsorNotInSponsorsReferralList: sponsorMismatch, registeredDateOnly, problems },
      commissions,
    };
    // Written piece by piece: the head, one piece per member, then the raw page text of every
    // profile (so the archive can be re-parsed later without the panel).
    const head = JSON.stringify(archive);
    const parts = [head.slice(0, -1), ',"members":['];
    out.forEach((m, i) => parts.push((i ? ',' : '') + JSON.stringify(m)));
    parts.push('],"raw":{', ...rawParts, '}}');
    const blob = new Blob(parts, { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `aura-archive-${archive.capturedAt.slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
    window.__auraArchive = { counts: archive.counts, checks: archive.checks, file: a.download };
    console.table(archive.counts);
    say(`DONE. Downloaded ${a.download}\n${out.length} members (${archive.counts.profilesRead} profiles read), ${commissions.length} commission rows.` +
      (archive.counts.membersClaimed > out.length ? `\nThe panel says ${archive.counts.membersClaimed} members; ${archive.counts.membersClaimed - out.length} not found yet. Pasting the script again reads the Members list again for them.` : '') +
      (noProfile.length ? `\n${noProfile.length} members have no profile yet (they are in the file from the Members list; see checks.noProfile). Paste the script again later to read them, then import the newer file.` : '') +
      `\nUpload it in the ALLI back office: Old accounts → Import archive.\nTo start over next time: window.AURA_ARCHIVE = { fresh: true } before pasting.`);
  } catch (err) {
    if (err.loggedOut) say('The panel logged you out. Log in again in this tab, then paste the script again: it continues where it stopped.');
    else if (err.stopped) say('Stopped. Paste the script again to continue where it stopped.');
    else { say(`Stopped by an error: ${err.message}\nPaste the script again to continue.`); console.error(err); }
  } finally {
    window.__auraArchiveRunning = false;
    try { popup?.close(); } catch { /* ignore */ }
  }
})();

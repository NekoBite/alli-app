// End-to-end: the browser-console archive script (console-archive.js), pasted into a real browser
// signed in to the mock admin panel.
//
//   node --test test/console-e2e.mjs      (needs Playwright and its Chromium)
//
// Not part of the default `npm test`, because it needs a browser.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { after, before, describe, it } from 'node:test';

import { startMockAdmin } from './mock-admin.mjs';

const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require('playwright'));
} catch {
  ({ chromium } = await import('playwright'));
}

const script = readFileSync(new URL('../console-archive.js', import.meta.url), 'utf8');

/** Pastes the script with the given options and waits for it to finish (download or stop). */
async function paste(page, options = {}) {
  await page.evaluate((o) => { window.AURA_ARCHIVE = o; }, { delay: 0, ...options });
  const download = page.waitForEvent('download', { timeout: 120_000 }).catch(() => null);
  await page.addScriptTag({ content: script });
  await page.waitForFunction(() => window.__auraArchiveRunning === false, null, { timeout: 120_000 });
  const status = await page.locator('#aura-archive-ui [data-status]').innerText();
  const d = /DONE/.test(status) ? await download : null;
  return { status, archive: d ? JSON.parse(readFileSync(await d.path(), 'utf8')) : null };
}

describe('console archive script against the mock admin', () => {
  let mock;
  let browser;
  let page;
  before(async () => {
    mock = await startMockAdmin({ members: 45 });
    browser = await chromium.launch();
    page = await (await browser.newContext({ acceptDownloads: true, viewport: { width: 1440, height: 900 } })).newPage();
    await page.goto(mock.url);
  });
  after(async () => {
    await browser?.close();
    await mock?.close();
  });

  it('stops cleanly when the panel logs out, keeping what it read', async () => {
    mock.expireIn(7);
    const { status, archive } = await paste(page, { fresh: true });
    assert.match(status, /logged you out/i);
    assert.equal(archive, null);
  });

  it('resumes after logging in again, and downloads the whole archive', async () => {
    mock.neverExpire();
    const before = mock.stats.profileRequests;
    await page.goto(mock.url);
    const { status, archive } = await paste(page);
    assert.match(status, /DONE/);
    // 7 were read before the logout (the 8th request was answered with the login page).
    assert.equal(mock.stats.profileRequests - before, 45 - 7);

    assert.equal(archive.format, 'aura-archive');
    assert.equal(archive.counts.members, 45);
    assert.equal(archive.counts.profilesRead, 45);
    assert.equal(archive.counts.commissions, mock.data.commissions.length);
    assert.deepEqual(archive.checks.noProfile, []);
    assert.deepEqual(archive.checks.sponsorNotInSponsorsReferralList, []);

    const byEmail = new Map(archive.members.map((m) => [m.email, m]));
    for (const m of mock.data.members) {
      const a = byEmail.get(m.email);
      assert.ok(a, m.email);
      assert.equal(a.id, m.id);
      assert.equal(a.tier, m.tier);
      assert.equal(a.alli, m.alli);
      assert.equal(a.usdt, m.usdt);
      assert.equal(a.sponsorEmail, m.sponsor === null ? null : mock.data.members[m.sponsor].email);
      // The page shows the wallet cut short; the full address comes from the panel's own data.
      assert.equal(a.wallet, m.wallet);
      const children = mock.data.members.filter((c) => c.sponsor === m.i).map((c) => c.email);
      assert.deepEqual(a.directReferrals.map((r) => r.email), children);
    }
    const c = archive.commissions[0];
    assert.ok(c.at && c.beneficiary && c.source && c.generation && c.amount);
    assert.equal(Object.keys(archive.raw).length, 45);
  });

  it('never clicked anything that changes a member', () => {
    // The only non-GET requests are the tracking POST every profile page fires by itself on load.
    assert.deepEqual([...new Set(mock.stats.mutations)], ['POST /api/admin/track']);
  });

  it('"Download now" mid-run downloads what is saved, then exportOnly re-downloads it without opening a page', async () => {
    const m = await startMockAdmin({ members: 30 });
    const p = await (await browser.newContext({ acceptDownloads: true })).newPage();
    try {
      await p.goto(m.url);
      // Press "Download now" once 10 profiles are read.
      const pressed = p.waitForFunction(() => /Profiles: 1\d saved/.test(document.querySelector('#aura-archive-ui [data-status]')?.innerText ?? ''), null, { timeout: 60_000 })
        .then(() => p.click('#aura-archive-ui [data-now]'));
      const first = await paste(p, { fresh: true, delay: 50, recycleEvery: 3 });
      await pressed;
      assert.match(first.status, /DONE/, first.status);
      const a = first.archive;
      assert.equal(a.counts.members, 30);
      assert.equal(a.partial, true);
      assert.ok(a.counts.profilesRead >= 10 && a.counts.profilesRead < 30, String(a.counts.profilesRead));
      assert.equal(a.checks.noProfile.length, 30 - a.counts.profilesRead);
      assert.equal(Object.keys(a.raw).length, a.counts.profilesRead);
      assert.equal(a.commissions.length, m.data.commissions.length);
      // A member without a profile still has the Members-list figures.
      const missing = a.members.find((x) => !x.profileRead);
      assert.ok(missing.tier && missing.alli !== null);

      const before = m.stats.profileRequests;
      const again = await paste(p, { exportOnly: true });
      assert.match(again.status, /DONE/, again.status);
      assert.equal(m.stats.profileRequests, before, 'exportOnly opened no profile');
      assert.equal(again.archive.counts.profilesRead, a.counts.profilesRead);
      assert.deepEqual(again.archive.members, a.members);

      // And pasting normally afterwards finishes the rest.
      const rest = await paste(p, { delay: 0 });
      assert.match(rest.status, /DONE/, rest.status);
      assert.equal(rest.archive.counts.profilesRead, 30);
      assert.equal(rest.archive.partial, false);
    } finally {
      await p.context().close();
      await m.close();
    }
  });

  it('reads month-first, 12-hour dates (an American-English browser) correctly', async () => {
    const m = await startMockAdmin({ members: 15, usDates: true });
    const p = await (await browser.newContext({ acceptDownloads: true })).newPage();
    try {
      await p.goto(m.url);
      const { status, archive } = await paste(p, { fresh: true });
      assert.match(status, /DONE/, status);
      assert.equal(archive.dateOrder, 'MDY');
      const iso = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])(T([01]\d|2[0-3]):[0-5]\d:[0-5]\d)?$/;
      for (const c of archive.commissions) assert.match(c.at, iso, c.atRaw);
      const atByKey = new Set(m.data.commissions.map((c) => c.at));
      for (const c of archive.commissions) assert.ok(atByKey.has(c.at), `${c.atRaw} → ${c.at}`);
      const byEmail = new Map(archive.members.map((x) => [x.email, x]));
      for (const x of m.data.members) assert.equal(byEmail.get(x.email).registered, x.registeredAt, x.email);

      // What an earlier version of the script saved in this browser: commission and list dates read
      // day first, AM/PM dropped, no raw list text. exportOnly must put them right.
      await p.evaluate(async () => {
        const db = await new Promise((r) => { const q = indexedDB.open('aura-archive', 1); q.onsuccess = () => r(q.result); });
        const get = (k) => new Promise((r) => { const q = db.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => r(q.result); });
        const put = (k, v) => new Promise((r) => { const q = db.transaction('kv', 'readwrite').objectStore('kv').put(v, k); q.onsuccess = () => r(); });
        const old = (raw) => { const x = /(\d+)\/(\d+)\/(\d{4})/.exec(raw); return `${x[3]}-${x[2].padStart(2, '0')}-${x[1].padStart(2, '0')}`; }; // day first, as the old parser read it
        await put('members', (await get('members')).map(({ registeredRaw, ...rest }) => ({ ...rest, registered: old(registeredRaw) })));
        await put('commissions', (await get('commissions')).map((c) => ({ ...c, at: old(c.atRaw) })));
      });
      // Forget the profiles, so the list dates are the only ones left for those members.
      await p.evaluate(async () => {
        const db = await new Promise((r) => { const q = indexedDB.open('aura-archive', 1); q.onsuccess = () => r(q.result); });
        const keys = await new Promise((r) => { const q = db.transaction('kv').objectStore('kv').getAllKeys(); q.onsuccess = () => r(q.result); });
        await Promise.all(keys.filter((k) => String(k).startsWith('p:')).map((k) => new Promise((r) => { const q = db.transaction('kv', 'readwrite').objectStore('kv').delete(k); q.onsuccess = () => r(); })));
      });
      const again = await paste(p, { exportOnly: true });
      assert.match(again.status, /DONE/, again.status);
      assert.equal(again.archive.dateOrder, 'MDY');
      for (const c of again.archive.commissions) assert.ok(atByKey.has(c.at), `${c.atRaw} → ${c.at}`);
      const fixed = new Map(again.archive.members.map((x) => [x.email, x]));
      for (const x of m.data.members) assert.equal(fixed.get(x.email).registered, x.registeredAt.slice(0, 10), x.email);
      assert.equal(again.archive.checks.registeredDateOnly, m.data.members.length);
    } finally {
      await p.context().close();
      await m.close();
    }
  });

  it('waits for slow rows, and reads a list again when a page came up short', async () => {
    const m = await startMockAdmin({ members: 50, slowRows: 4000, dropOnce: { page: 2 } });
    const p = await (await browser.newContext({ acceptDownloads: true })).newPage();
    try {
      await p.goto(m.url);
      const { status, archive } = await paste(p, { fresh: true, skipProfiles: true });
      assert.match(status, /DONE/, status);
      // Page 2 came without one row the first time; the second pass found it.
      assert.equal(archive.counts.membersInList, 50);
      assert.equal(archive.counts.membersClaimed, 50);
      assert.ok(archive.checks.problems.some((x) => /Members: pages with fewer rows/.test(x)), archive.checks.problems.join('\n'));
      assert.ok(!archive.checks.problems.some((x) => /same rows/.test(x)), archive.checks.problems.join('\n'));
      assert.deepEqual(new Set(archive.members.map((x) => x.email)), new Set(m.data.members.map((x) => x.email)));
      assert.equal(archive.commissions.length, m.data.commissions.length);
    } finally {
      await p.context().close();
      await m.close();
    }
  });

  it('reads a short list again on the next paste, adding to what it had', async () => {
    const m = await startMockAdmin({ members: 30, dropOnce: { page: 2 } });
    const p = await (await browser.newContext({ acceptDownloads: true })).newPage();
    try {
      await p.goto(m.url);
      // One pass only: the list comes out one short.
      const first = await paste(p, { fresh: true, skipProfiles: true, listPasses: 1 });
      assert.equal(first.archive.counts.membersInList, 29);
      assert.match(first.status, /not found yet/);
      // The next paste sees the list is short, reads it again and merges.
      const second = await paste(p, { skipProfiles: true });
      assert.equal(second.archive.counts.membersInList, 30);
      assert.equal(second.archive.commissions.length, m.data.commissions.length);
    } finally {
      await p.context().close();
      await m.close();
    }
  });

  it('reads pages in a pop-up window when the panel refuses iframes', async () => {
    const denying = await startMockAdmin({ members: 12, frameDeny: true });
    const p = await (await browser.newContext({ acceptDownloads: true })).newPage();
    try {
      await p.goto(denying.url);
      const { status, archive } = await paste(p, { fresh: true });
      assert.match(status, /DONE/, status);
      assert.equal(archive.counts.profilesRead, 12);
    } finally {
      await p.context().close();
      await denying.close();
    }
  });

  it('console-archive.js is built from the current source', async () => {
    const { execFileSync } = await import('node:child_process');
    execFileSync(process.execPath, [new URL('../build-console.mjs', import.meta.url).pathname, '--check']);
  });
});

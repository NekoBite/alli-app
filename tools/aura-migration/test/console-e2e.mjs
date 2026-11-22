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

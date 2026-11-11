import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import type { FastifyInstance } from 'fastify';

// Each test file is its own process, so the back office can be confined to its host here.
process.env.ADMIN_HOST = 'admin.allicoin.io';

const { pool } = await import('../src/db/pool.ts');
const { buildApp } = await import('../src/app.ts');
const { setupDb } = await import('./helpers.ts');

let app: FastifyInstance;
before(async () => { await setupDb(); app = await buildApp(); });
after(async () => { await app.close(); await pool.end(); });

const get = (url: string, host: string) => app.inject({ url, headers: { host } });

describe('back office host isolation', () => {
  it('serves the back office only on ADMIN_HOST, and only the back office there', async () => {
    const page = await get('/admin/', 'admin.allicoin.io');
    assert.equal(page.statusCode, 200);
    assert.match(page.headers['content-type'] as string, /text\/html/);
    assert.match(page.body, /ALLI Back Office/);
    assert.match(page.headers['content-security-policy'] as string, /frame-ancestors 'none'/);
    assert.equal((await get('/', 'admin.allicoin.io')).statusCode, 302);
    assert.equal((await get('/v1/admin/me', 'admin.allicoin.io')).statusCode, 401, 'reachable, but needs a session');
    assert.equal((await get('/health', 'admin.allicoin.io')).statusCode, 200);
    assert.equal((await get('/v1/run/profile?day=2026-01-01', 'admin.allicoin.io')).statusCode, 404, 'no member API there');

    assert.equal((await get('/admin/', 'api.alliapp.io')).statusCode, 404);
    assert.equal((await get('/v1/admin/me', 'api.alliapp.io')).statusCode, 404);
    assert.equal((await get('/v1/public/info', 'api.alliapp.io')).statusCode, 200);
  });
});

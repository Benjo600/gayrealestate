import assert from 'node:assert/strict';
import { test, mock } from 'node:test';
import { posix as path } from 'node:path';

const fakeFs = () => {
  const dirs = new Set(['/private-ledger']), files = new Map();
  const error = (code) => Object.assign(new Error(code), { code });
  return { dirs, files, ops: {
    realpath: async p => { if (!dirs.has(p)) throw error('ENOENT'); return p; },
    mkdir: async p => { if (dirs.has(p)) throw error('EEXIST'); dirs.add(p); },
    readFile: async p => { if (!files.has(p)) throw error('ENOENT'); return files.get(p); },
    writeFile: async (p, value, options) => {
      assert.deepEqual(options, { flag: 'wx', mode: 0o600, flush: true });
      assert(dirs.has(path.dirname(p)));
      if (files.has(p)) throw error('EEXIST');
      files.set(p, value);
    },
    rename: async (a, b) => { assert(files.has(a)); files.set(b, files.get(a)); files.delete(a); },
    rmdir: async p => { assert(dirs.delete(p)); },
  } };
};

const fs = fakeFs();
mock.module('node:fs/promises', { namedExports: fs.ops });
const { validateBatch, verifyBatch, formatReceipt, runReceipt, sendTelegram } = await import('./blog-publish-receipt.mjs');

const base = 'https://www.gayrealestatect.net';
const url = slug => base + '/blog/' + slug;
const sitemap = slugs => '<urlset>' + slugs.map(s => '<url><loc>' + url(s) + '</loc></url>').join('') + '</urlset>';
const page = (slug, extras = '') => '<html><head><link href="' + url(slug) + '" rel="canonical">' +
  '<meta content="article" property="og:type"><meta property="og:title" content="A &amp; B">' + extras + '</head></html>';
const response = (body, type, extra = {}) => new Response(body, { headers: {'content-type': type, ...extra} });
const pages = async slugs => slugs.map(s => ({ slug: s, title: 'Demo article', url: url(s) }));
const now = () => new Date('2026-12-15T14:30:00Z');
const env = { BLOG_RECEIPT_SEND_APPROVED: 'yes', BLOG_RECEIPT_BOT_TOKEN: '123:DUMMY', BLOG_RECEIPT_CHAT_ID: '789',
  BLOG_RECEIPT_LEDGER_DIR: '/private-ledger' };
const opts = { send: true, env, now, verify: pages };

test('accepts an explicit batch of unique local slugs only', () => {
  assert.deepEqual(validateBatch(['one-slug']), ['one-slug']);
  for (const bad of [[], ['x','x'], ['https://other.example'], ['../x'], ['x?y'], ['PATCH'],
    Array.from({length: 17}, (_, i) => 'post-' + i)]) {
    assert.throws(() => validateBatch(bad), /distinct published blog slugs/);
  }
});

test('requires exact production host, sitemap membership and article metadata', async () => {
  const calls = [];
  const fake = async (u, opts) => {
    assert.equal(opts.redirect, 'error'); calls.push(u);
    return u.endsWith('/sitemap.xml') ? response(sitemap(['one']), 'text/xml') : response(page('one'), 'text/html');
  };
  assert.deepEqual(await verifyBatch(['one'], fake), [{slug:'one', title:'A & B', url:url('one')}]);
  assert.deepEqual(calls, [base + '/sitemap.xml', url('one')]);
  await assert.rejects(verifyBatch(['unknown'], fake), /Not in the production sitemap/);
});

test('blocks a soft 404, canonical mismatch and both noindex modes', async () => {
  for (const doc of [
    response('<html><head><title>Page not found</title></head></html>', 'text/html'),
    response(page('other'), 'text/html'),
    response(page('one','<meta name="robots" content="noindex,follow">'), 'text/html'),
    response(page('one'), 'text/html', {'x-robots-tag':'noindex'}),
  ]) {
    await assert.rejects(verifyBatch(['one'], u => u.endsWith('/sitemap.xml') ?
      response(sitemap(['one']), 'application/xml') : doc), /metadata did not verify/);
  }
});

test('Connecticut DST, exact URLs and preview with no live configuration', async () => {
  assert.match(formatReceipt(await pages(['one']), new Date('2026-07-15T14:30:00Z')), /10:30 AM EDT/);
  const r = await runReceipt({ slugs: ['one'], env: {}, verify: pages, now,
    transport: async () => assert.fail('dry run cannot send') });
  assert.equal(r.status, 'dry-run');
  assert.match(r.message, /9:30 AM EST/);
  assert(r.message.includes(url('one')));
  await assert.rejects(runReceipt({ ...opts, slugs: ['one'], env: {}, transport: async () => assert.fail() }),
    /Live sending is disabled/);
});

test('Telegram transport requires matching recipient and redacts errors', async () => {
  const input = { token: '123:DUMMY', chatId: '789', message: 'Demo' };
  assert.equal(await sendTelegram({ ...input, fetcher: async (u, o) => {
    assert.equal(u, 'https://api.telegram.org/bot123:DUMMY/sendMessage');
    assert.equal(JSON.parse(o.body).chat_id, '789');
    return Response.json({ ok: true, result: { message_id: 7, chat: { id: 789 } } });
  } }), 7);
  await assert.rejects(sendTelegram({ ...input, fetcher: async () => Response.json(
    { ok:true, result:{message_id:7, chat:{id:999}} }) }), /delivery not confirmed/);
  await assert.rejects(sendTelegram({ ...input, fetcher: async () => { throw Error('123:DUMMY'); } }),
    err => /delivery not confirmed/.test(err.message) && !err.message.includes('DUMMY'));
});

test('overlapping batches are blocked after one confirmed send', async () => {
  assert.equal((await runReceipt({ ...opts, slugs:['one','two'], transport: async () => 10 })).messageId, 10);
  await assert.rejects(runReceipt({ ...opts, slugs:['three','two'], transport: async () => assert.fail() }),
    /already sent/);
  assert(!fs.dirs.has('/private-ledger/receipt.lock'));
});

test('concurrent sender cannot double-send and ambiguity freezes future runs', async () => {
  let release, entered;
  const started = new Promise(r => { entered = r; });
  const held = new Promise(r => { release = r; });
  const first = runReceipt({ ...opts, slugs:['three'], transport: async () => { entered(); await held; return 11; } });
  await started;
  await assert.rejects(runReceipt({ ...opts, slugs:['three'], transport: async () => assert.fail() }), /Could not claim/);
  release();
  await first;
  await assert.rejects(runReceipt({ ...opts, slugs:['four'], transport: async () => { throw Error('uncertain'); } }), /uncertain/);
  await assert.rejects(runReceipt({ ...opts, slugs:['five'], transport: async () => assert.fail() }), /Could not claim/);
  assert.equal(JSON.parse(fs.files.get('/private-ledger/receipts.json')).batches.at(-1).status, 'pending');
});

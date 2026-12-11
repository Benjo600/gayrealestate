import assert from 'node:assert/strict';
import { test } from 'node:test';
import { extractLiveSlugs, processDeploy, selectProductionDeploy } from '../netlify/_shared/blog-publish-notifier.mjs';

const SITE = 'https://www.gayrealestatect.net';
const env = { BLOG_RECEIPT_SEND_APPROVED: 'yes', BLOG_RECEIPT_SITE_ID: 'project-1',
  BLOG_RECEIPT_BOT_TOKEN: '123:DUMMY', BLOG_RECEIPT_CHAT_ID: '789' };
const event = (n) => ({
  site: { id: 'project-1' },
  deploy: { siteId: 'project-1', id: String(n).repeat(24), commitRef: String(n).repeat(40),
    context: 'production', branch: 'main', state: 'ready', manual: false,
    publishedAt: '2026-12-' + (15+n) + 'T14:01:00Z' },
});
const xml = (e, slugs) => '<!-- blog-receipt-deploy:' + e.deploy.id + ':' + e.deploy.commitRef +
  ' --><urlset><url><loc>' + SITE + '/about</loc></url>' + slugs.map(s =>
    '<url><loc>' + SITE + '/blog/' + s + '</loc></url>').join('') + '</urlset>';
const html = (u, inject='') => '<html><head><link rel="canonical" href="' + u +
  '"><meta property="og:type" content="article"><meta property="og:title" content="Test title">' + inject + '</head></html>';
const type = t => ({ headers: {'content-type': t} });
const noTransport = async () => assert.fail('Transport must not run');

function harness() {
  let etag = 0, data = null;
  const h = {
    body: '', page: html, writes: 0, calls: [],
    store: {
      async getWithMetadata(_key, options) {
        assert.deepEqual(options,{type:'json',consistency:'strong'});
        return data === null ? null : { etag: String(etag), data: structuredClone(data) };
      },
      async setJSON(_key, value, condition) {
        assert(Object.hasOwn(condition,'onlyIfNew') || Object.hasOwn(condition,'onlyIfMatch'));
        if ((condition.onlyIfNew && data !== null) ||
            (Object.hasOwn(condition,'onlyIfMatch') && condition.onlyIfMatch !== String(etag))) return {modified:false};
        h.writes++;
        data = structuredClone(value);
        return { modified: true, etag: String(++etag) };
      }
    }
  };
  h.state = () => structuredClone(data);
  h.fetcher = async (u, options) => {
    assert.equal(options.redirect,'error'); h.calls.push(u);
    if (u === SITE + '/sitemap.xml') return new Response(h.body, type('application/xml'));
    assert(u.startsWith(SITE + '/blog/'));
    return new Response(h.page(u), type('text/html'));
  };
  h.options = { env, store: h.store, fetcher: h.fetcher, transport: noTransport,
    now: () => new Date('2026-12-25T14:30:00Z'), pause: async () => {} };
  return h;
}

test('disabled, wrong site, preview, non-ready, manual and unpublished events fail before any I/O', async () => {
  const h = harness(), good = event(1);
  assert(selectProductionDeploy(good, env));
  for (const [e, vars] of [[good,{}], [{...good,site:{id:'another'}},env], ...[
    {siteId:'another'}, {context:'deploy-preview'}, {branch:'other'}, {state:'building'}, {manual:true}, {publishedAt:null}
  ].map(d=>[{...good,deploy:{...good.deploy,...d}},env])]) {
    assert.equal(await processDeploy(e,{...h.options,env:vars}), 'not-enabled-or-not-production');
  }
  assert.deepEqual(h.calls, []);
  assert.equal(h.writes, 0);
});

test('sitemap needs an exact published deploy ID and commit marker', () => {
  const e = event(1), d = selectProductionDeploy(e, env);
  assert.deepEqual(extractLiveSlugs(xml(e,['z','a']),d),['a','z']);
  assert.equal(extractLiveSlugs(xml(event(2),['a']),d),null);
  assert.equal(extractLiveSlugs(xml(e,['a','a']),d),null);
  assert.equal(extractLiveSlugs(xml(e,['x?z']),d),null);
});

test('never sends a baseline; one receipt for just new posts, known slugs never replay', async () => {
  const h=harness(), one=event(1), two=event(2), three=event(3);
  h.body=xml(one,['archive-one','archive-two']);
  assert.equal(await processDeploy(one,h.options),'baseline-recorded-no-send');
  assert.deepEqual(h.state().known,['archive-one','archive-two']);
  h.body=xml(two,['archive-two','new-a','new-b']);
  let sends=0;
  assert.equal(await processDeploy(two,{...h.options, transport:async ({message})=>{
    sends++;
    assert.match(message,/2 posts are live/);
    assert.match(message,/Published: Dec 17, 2026, 9:01:00 AM EST/);
    assert(!message.includes('archive-two'));
    assert(message.includes('/blog/new-a') && message.includes('/blog/new-b'));
    return 99;
  }}),'sent');
  assert.equal(sends,1);
  assert.equal(h.state().history[0].month,'2026-12');
  assert.deepEqual(h.state().history[0].slugs,['new-a','new-b']);
  assert.equal(h.state().history[0].messageId,99);
  assert.equal(await processDeploy(two,h.options),'duplicate-or-stale-deploy');
  h.body=xml(three,['archive-one','archive-two','new-a','new-b']);
  assert.equal(await processDeploy(three,h.options),'no-new-posts');
});

test('stale sitemap or incorrect canonical never reserves delivery', async () => {
  const h=harness(), one=event(1), two=event(2);
  h.body=xml(one,['old']);
  await processDeploy(one,h.options);
  assert.equal(await processDeploy(two,h.options),'production-sitemap-not-yet-matched');
  h.body=xml(two,['old','fresh']);
  h.page = u => html(u,'<meta name="robots" content="noindex">');
  await assert.rejects(processDeploy(two,h.options), /metadata did not verify/);
  assert.equal(h.state().pending,null);
  assert.equal(h.writes,1);
});

test('does not send if a newer deploy replaced the sitemap during verification', async () => {
  const h=harness(), one=event(1), two=event(2);
  h.body=xml(one,['old']);
  await processDeploy(one,h.options);
  h.body=xml(two,['old','fresh']);
  h.page=u=>{ h.body=xml(event(3),['old','different']); return html(u); };
  assert.equal(await processDeploy(two,h.options),'production-changed-before-send');
  assert.equal(h.writes,1);
});

test('atomic conditional claims stop concurrent sends; uncertainty freezes automation', async () => {
  const h=harness(), one=event(1), two=event(2);
  h.body=xml(one,['old']);
  await processDeploy(one,h.options);
  h.body=xml(two,['old','fresh']);
  let sendCalls=0;
  const opts={...h.options,transport:async ()=>{sendCalls++; throw Error('Uncertain');}};
  const results=await Promise.allSettled([processDeploy(two,opts),processDeploy(two,opts)]);
  assert.equal(sendCalls,1);
  assert(results.some(r=>r.status==='rejected' && /Uncertain/.test(r.reason.message)));
  assert.deepEqual(h.state().pending.slugs,['fresh']);
  assert.equal(await processDeploy(two,h.options),'prior-send-needs-review');
});

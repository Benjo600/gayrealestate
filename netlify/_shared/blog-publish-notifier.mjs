import { formatReceipt, sendTelegram, verifyBatch } from '../../scripts/blog-publish-receipt.mjs';

const SITE = 'https://www.gayrealestatect.net';
const KEY = 'publication-receipts-v1';
const deployPattern = /^[a-f0-9]{24}$/i;
const shaPattern = /^[a-f0-9]{40}$/i;
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_KNOWN = 5000;
const MAX_HISTORY = 3000;

export function selectProductionDeploy(event, env) {
  if (env.BLOG_RECEIPT_SEND_APPROVED !== 'yes' ||
      !env.BLOG_RECEIPT_SITE_ID ||
      !/^\d+:[A-Za-z0-9_-]+$/.test(env.BLOG_RECEIPT_BOT_TOKEN ?? '') ||
      !/^-?\d+$/.test(env.BLOG_RECEIPT_CHAT_ID ?? '')) return null;
  const d = event?.deploy;
  if (!d || event?.site?.id !== env.BLOG_RECEIPT_SITE_ID || d.siteId !== env.BLOG_RECEIPT_SITE_ID ||
      d.context !== 'production' || d.branch !== 'main' || d.state !== 'ready' || d.manual !== false ||
      !deployPattern.test(d.id ?? '') || !shaPattern.test(d.commitRef ?? '') ||
      typeof d.publishedAt !== 'string' || !Number.isFinite(Date.parse(d.publishedAt))) return null;
  return { id: d.id.toLowerCase(), commit: d.commitRef.toLowerCase(), publishedAt: new Date(d.publishedAt).toISOString() };
}

export function extractLiveSlugs(sitemap, deploy) {
  if (typeof sitemap !== 'string' || !sitemap.includes('<urlset') || sitemap.length > 4_000_000) return null;
  const marks = [...sitemap.matchAll(/<!-- blog-receipt-deploy:([a-f0-9]{24}):([a-f0-9]{40}) -->/g)];
  if (marks.length !== 1 || marks[0][1] !== deploy.id || marks[0][2] !== deploy.commit) return null;
  const slugs = new Set();
  const prefix = SITE + '/blog/';
  for (const match of sitemap.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g)) {
    if (!match[1].startsWith(prefix)) continue;
    const slug = match[1].slice(prefix.length);
    if (slug.length > 160 || !slugPattern.test(slug) || slugs.has(slug)) return null;
    slugs.add(slug);
  }
  return slugs.size && slugs.size <= MAX_KNOWN ? [...slugs].sort() : null;
}

async function liveSlugs(deploy, fetcher, pause) {
  for (const ms of [0, 700, 1600, 3000]) {
    if (ms) await pause(ms);
    try {
      const url = SITE + '/sitemap.xml';
      const r = await fetcher(url, { redirect: 'error', signal: AbortSignal.timeout(2500),
        headers: { 'cache-control': 'no-cache', accept: 'application/xml' } });
      if (r.status !== 200 || (r.url && r.url !== url) ||
          !r.headers.get('content-type')?.toLowerCase().includes('xml')) continue;
      const slugs = extractLiveSlugs(await r.text(), deploy);
      if (slugs) return slugs;
    } catch { /* Read only; Netlify may still be switching the public origin. */ }
  }
  return null;
}

export async function processDeploy(event, {
  env = process.env, store, fetcher = fetch, now = () => new Date(),
  pause = ms => new Promise(r => setTimeout(r, ms)), transport = sendTelegram
}) {
  const deploy = selectProductionDeploy(event, env);
  if (!deploy) return 'not-enabled-or-not-production';
  if (!store) throw new Error('Shared receipt ledger is unavailable.');
  if (Date.parse(deploy.publishedAt) > now().getTime() + 60_000) return 'invalid-published-time';

  const slugs = await liveSlugs(deploy, fetcher, pause);
  if (!slugs) return 'production-sitemap-not-yet-matched';
  const previous = await store.getWithMetadata(KEY, { type: 'json', consistency: 'strong' });
  if (previous === null) {
    const saved = await store.setJSON(KEY, { known: slugs, history: [], current: deploy, pending: null }, { onlyIfNew: true });
    return saved?.modified === true ? 'baseline-recorded-no-send' : 'concurrent-run-no-send';
  }
  const state = previous.data;
  if (!previous.etag || !state || !Array.isArray(state.known) || !Array.isArray(state.history) ||
      !state.current || !Number.isFinite(Date.parse(state.current.publishedAt)) || !Object.hasOwn(state,'pending') ||
      !state.known.length || state.known.length > MAX_KNOWN || state.history.length > MAX_HISTORY ||
      state.known.some(s => typeof s !== 'string' || s.length > 160 || !slugPattern.test(s))) {
    throw new Error('Shared receipt ledger needs manual review.');
  }
  if (state.pending !== null) return 'prior-send-needs-review';
  if (state.current.id === deploy.id || Date.parse(deploy.publishedAt) <= Date.parse(state.current.publishedAt)) return 'duplicate-or-stale-deploy';

  const known = new Set(state.known);
  const additions = slugs.filter(s => !known.has(s));
  if (!additions.length) return 'no-new-posts';
  if (additions.length > 16 || known.size + additions.length > MAX_KNOWN || state.history.length >= MAX_HISTORY) {
    return 'batch-needs-manual-review';
  }
  const pages = await verifyBatch(additions, fetcher);
  // Recheck deploy identity after the article requests, before allowing a side effect.
  const currentSlugs = await liveSlugs(deploy, fetcher, pause);
  if (!currentSlugs || currentSlugs.join('\n') !== slugs.join('\n')) return 'production-changed-before-send';

  const verifiedAt = now();
  const dateFmt = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', dateStyle: 'medium', timeStyle: 'long' });
  const message = formatReceipt(pages, verifiedAt).replace('\nVerified:', '\nPublished: ' +
    dateFmt.format(new Date(deploy.publishedAt)) + ' (Connecticut time)\nVerified:');
  if (message.length > 4096) return 'batch-needs-manual-review';
  const monthParts = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit' })
    .formatToParts(new Date(deploy.publishedAt));
  const record = { ...deploy, verifiedAt: verifiedAt.toISOString(), slugs: additions,
    month: monthParts.find(p => p.type === 'year').value + '-' + monthParts.find(p => p.type === 'month').value };
  const pending = { ...state, pending: record };
  const claim = await store.setJSON(KEY, pending, { onlyIfMatch: previous.etag });
  if (claim?.modified !== true) return 'concurrent-run-no-send';
  if (typeof claim.etag !== 'string' || !claim.etag) throw new Error('Receipt claim is unconfirmed; do not send.');

  // Never retry after claiming: a timeout may mean Telegram delivered the message.
  const messageId = await transport({ token: env.BLOG_RECEIPT_BOT_TOKEN,
    chatId: env.BLOG_RECEIPT_CHAT_ID, message });
  const final = await store.setJSON(KEY, {
    known: [...known, ...additions].sort(),
    history: [...state.history, { ...record, messageId }],
    current: deploy, pending: null
  }, { onlyIfMatch: claim.etag });
  if (final?.modified !== true) throw new Error('Telegram confirmed, but ledger needs manual reconciliation.');
  return 'sent';
}

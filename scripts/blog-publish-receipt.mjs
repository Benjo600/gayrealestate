import { mkdir, readFile, realpath, rename, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const SITE = 'https://www.gayrealestatect.net';
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const attr = (tag, key) => tag.match(new RegExp('(?:^|\\s)' + key + '\\s*=\\s*(["\'])(.*?)\\1', 'i'))?.[2];
const decode = (s) => s.replace(/&(amp|lt|gt|quot|apos|#39|#x27);/gi,
  (_, k) => ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", '#39': "'", '#x27': "'" })[k.toLowerCase()]);
const list = (html, tag) => [...html.matchAll(new RegExp('<' + tag + '\\b[^>]*>', 'gi'))].map(m => m[0]);

export function validateBatch(value) {
  if (!Array.isArray(value) || !value.length || value.length > 16 ||
      new Set(value).size !== value.length ||
      value.some(slug => typeof slug !== 'string' || slug.length > 160 || !slugPattern.test(slug))) {
    throw new Error('Specify 1–16 distinct published blog slugs, not full URLs.');
  }
  return value;
}

async function fetchDocument(fetcher, url, kind) {
  const r = await fetcher(url, { redirect: 'error', signal: AbortSignal.timeout(8_000),
    headers: { 'cache-control': 'no-cache', accept: kind } });
  if (r.status !== 200 || (r.url && r.url !== url) ||
      !r.headers.get('content-type')?.toLowerCase().includes(kind === 'text/html' ? 'text/html' : 'xml')) {
    throw new Error('Could not verify public document: ' + url);
  }
  return { body: await r.text(), robots: r.headers.get('x-robots-tag') ?? '' };
}

export async function verifyBatch(slugs, fetcher = fetch) {
  validateBatch(slugs);
  const { body: sitemap } = await fetchDocument(fetcher, SITE + '/sitemap.xml', 'application/xml');
  const urls = new Set([...sitemap.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g)].map(m => decode(m[1])));
  const pages = [];
  for (const slug of slugs) {
    const url = SITE + '/blog/' + slug;
    if (!urls.has(url)) throw new Error('Not in the production sitemap: ' + slug);
    const { body, robots } = await fetchDocument(fetcher, url, 'text/html');
    const head = body.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i)?.[1] ?? '';
    const canonicals = list(head, 'link').filter(t => attr(t,'rel')?.toLowerCase() === 'canonical');
    const metas = list(head, 'meta');
    const type = metas.find(t => attr(t,'property') === 'og:type');
    const t = metas.find(t => attr(t,'property') === 'og:title');
    const noindex = /\b(?:noindex|none)\b/i.test(robots) || metas.some(m =>
      /^(robots|googlebot)$/i.test(attr(m,'name') ?? '') &&
      /\b(?:noindex|none)\b/i.test(attr(m,'content') ?? ''));
    const title = decode(attr(t ?? '', 'content') ?? '').replace(/\s+/g, ' ').trim();
    if (noindex || canonicals.length !== 1 || attr(canonicals[0],'href') !== url ||
        attr(type ?? '', 'content') !== 'article' || !title || title.length > 230) {
      throw new Error('Public article metadata did not verify: ' + slug);
    }
    pages.push({ slug, title, url });
  }
  return pages;
}

export function formatReceipt(pages, verifiedAt) {
  const local = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York', weekday: 'short', year: 'numeric',
    month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short'
  }).format(verifiedAt);
  const message = ['GayRealEstateCT.net · ' + pages.length + (pages.length === 1 ? ' post is live' : ' posts are live'),
    'Verified: ' + local + ' (Connecticut time)', '',
    ...pages.map(p => '• ' + p.title + '\n  ' + p.url)].join('\n');
  if (message.length > 4096) throw new Error('Receipt exceeds Telegram limit; use a smaller batch.');
  return message;
}

export async function sendTelegram({ token, chatId, message, fetcher = fetch }) {
  let result;
  try {
    const r = await fetcher('https://api.telegram.org/bot' + token + '/sendMessage', { method: 'POST',
      redirect: 'error', signal: AbortSignal.timeout(8_000),
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text: message, link_preview_options: { is_disabled: true } })
    });
    const data = await r.json();
    if (r.ok && data?.ok === true && Number.isSafeInteger(data.result?.message_id) &&
        String(data.result?.chat?.id) === chatId) result = data.result.message_id;
  } catch { /* Delivery is uncertain. Do not expose the token in fetch errors. */ }
  if (result === undefined) throw new Error('Telegram delivery not confirmed. Check the chat before taking further action.');
  return result;
}

async function atomicWrite(destination, value) {
  const tmp = join(dirname(destination), '.receipt-' + randomUUID() + '.tmp');
  await writeFile(tmp, JSON.stringify(value, null, 2) + '\n', { flag: 'wx', mode: 0o600, flush: true });
  await rename(tmp, destination);
}

export async function runReceipt({ slugs, send = false, env = process.env, now = () => new Date(),
  verify = verifyBatch, transport = sendTelegram }) {
  validateBatch(slugs);
  const token = env.BLOG_RECEIPT_BOT_TOKEN;
  const chatId = env.BLOG_RECEIPT_CHAT_ID;
  if (send && (env.BLOG_RECEIPT_SEND_APPROVED !== 'yes' || !env.BLOG_RECEIPT_LEDGER_DIR ||
      !/^\d+:[A-Za-z0-9_-]+$/.test(token ?? '') || !/^-?\d+$/.test(chatId ?? ''))) {
    throw new Error('Live sending is disabled. Configure the approved recipient, dedicated token, and durable ledger first.');
  }
  const pages = await verify(slugs);
  const verifiedAt = now();
  const message = formatReceipt(pages, verifiedAt);
  if (!send) return { status: 'dry-run', message };

  const dir = await realpath(resolve(env.BLOG_RECEIPT_LEDGER_DIR));
  const ledger = join(dir, 'receipts.json');
  const lock = join(dir, 'receipt.lock');
  try { await mkdir(lock, { mode: 0o700 }); }
  catch { throw new Error('Could not claim the receipt ledger. Another run or an unresolved send may exist.'); }
  let release = true;
  try {
    let history;
    try { history = JSON.parse(await readFile(ledger, 'utf8')); }
    catch (e) { if (e.code !== 'ENOENT') throw e; history = { batches: [] }; }
    if (!Array.isArray(history.batches) || history.batches.some(b => !Array.isArray(b.slugs) || b.status !== 'sent')) {
      throw new Error('Receipt ledger requires manual review before further sends.');
    }
    if (history.batches.some(batch => batch.slugs.some(slug => slugs.includes(slug)))) {
      throw new Error('At least one slug was already sent; use only new slugs.');
    }
    const record = { slugs, verifiedAt: verifiedAt.toISOString(), status: 'pending' };
    history.batches.push(record);
    release = false;
    await atomicWrite(ledger, history);
    const messageId = await transport({ token, chatId, message });
    record.status = 'sent';
    record.messageId = messageId;
    await atomicWrite(ledger, history);
    release = true;
    return { status: 'sent', messageId, message };
  } finally {
    if (release) {
      const { rmdir } = await import('node:fs/promises');
      await rmdir(lock);
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const args = process.argv.slice(2);
    const send = args[0] === '--send';
    if (send) args.shift();
    const result = await runReceipt({ slugs: args, send });
    console.log(result.status === 'dry-run' ? 'Preview only, nothing sent.\n\n' + result.message :
      'Telegram confirmed receipt message ID ' + result.messageId + '.');
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  }
}

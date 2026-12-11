# Telegram publication receipts (review-only)

Separate from website enquiry notifications. No deployment trigger, scheduled job, public endpoint, secret values, or automatic sends are included. The site does not need to be redeployed to use this helper.

## Preview

On Node.js 22+, run from the repository root after the production deployment:

```sh
node scripts/blog-publish-receipt.mjs first-post-slug second-post-slug
```

Use only the exact slugs published in this batch. All must be present in the production sitemap and return an indexable HTTP 200 with their own canonical URL and article metadata. Everything must verify before a receipt is produced. This is not confirmation of Google indexing. The receipt lists titles and links and gives the **verification time** in Connecticut, not an invented publish timestamp. No credentials are needed and nothing is sent in preview mode.

## Enable only after recipient and wording approval

1. Create a dedicated bot via Telegram's official @BotFather. Leave the existing contact-form bot alone.
2. Arek must initiate the chat by opening the bot and pressing Start; bots cannot start a first conversation. Confirm the exact recipient and review a sample before enabling a real send.
3. Set `BLOG_RECEIPT_BOT_TOKEN`, `BLOG_RECEIPT_CHAT_ID`, and `BLOG_RECEIPT_SEND_APPROVED=yes` through the operator's secure environment, not Git, shell history, screenshots, or chat. Create a private persistent ledger directory outside Git and set `BLOG_RECEIPT_LEDGER_DIR` to it.
4. Use the **same** ledger directory on one durable host for every real send. Run the preview first, then deliberately run `node scripts/blog-publish-receipt.mjs --send first-post-slug second-post-slug` only for approved posts. A different host or ledger could repeat earlier sends. Do not configure secrets in Netlify for this manual version.

The helper will not send overlapping or repeated slugs. A lock and pending receipt are written before a send. If Telegram times out, returns an uncertain result, or the process stops after claiming, it intentionally freezes further sends. Check the actual Telegram chat and reconcile the ledger before unlocking; do not delete a lock or rerun blindly. This favors avoiding duplicates over guaranteeing delivery. Keep ledger backups. No automated retries.

## Test without secrets or outgoing calls

```sh
node --experimental-test-module-mocks --test scripts/blog-publish-receipt.test.mjs
```

Uses mock transport, public HTML/XML fixtures, and a mocked filesystem. No Telegram contact or deployment is part of the test.

For a later instant mode, connect Netlify's authenticated production deploy-success event to the same verify-and-format logic after opt-in. Use one durable shared atomic ledger, capture the exact published slugs for each deploy, and ignore previews or non-content deploys. Do not replace the verified receipt with a generic “deploy succeeded” notice.

References: [Telegram bot setup](https://core.telegram.org/bots), [Telegram sendMessage](https://core.telegram.org/bots/api#sendmessage), [Netlify deploy notifications](https://docs.netlify.com/deploy/deploy-notifications/).

## Optional automatic mode (stacked review branch)

The native signed production-deploy adapter is **not deployed or enabled** by this branch. The event handler has no public HTTP route. Netlify's exact deploy ID and Git SHA are stamped in a harmless comment in the production sitemap during a Git build, then checked against the authenticated event on the canonical public domain. Preview, wrong-project, manual, incomplete and stale events cannot send. The handler waits only briefly for the matching sitemap, then checks each new article's canonical URL, metadata and indexability; it will not pretend a locked or stale deploy is live. A content-only deploy appears as one receipt after verification. Code-only deploys with no new slugs do not send.

Only after recipient and wording approval, configure functions-scoped `BLOG_RECEIPT_SITE_ID` (exact Netlify project ID), your **dedicated** bot token and confirmed chat ID, and `BLOG_RECEIPT_SEND_APPROVED=yes` for the production context only. Leave all of these disabled in review/preview contexts. The **first enabled, successful production deploy only records a baseline** of existing slugs; schedule that as a no-new-post setup deploy so it cannot silently consume a wanted alert. Before enabling real delivery, test platform event and shared-blob compatibility on a disposable project/chat with explicit test approval. Never enable the live chat just to test.

The shared `blog-publication-receipts` Blob store has an atomic claim. It records actual verified Netlify publication and separate verification times, new slugs, Telegram message IDs, and Connecticut `YYYY-MM` per batch in private history. Filter this history by month for a monthly record; no separate digest or scheduled send is activated. Do not mix the independent manual/local ledger and the automatic/shared ledger for the same posts. Never delete a pending claim or reset history blindly. Uncertain delivery freezes sending until the operator checks the actual recipient chat and reconciles the pending claim. A very delayed CDN switch, newer deploy during verification, >16 new posts, invalid metadata or oversized message can need manual review; do not assume every deploy necessarily generates a receipt.

```sh
node --test scripts/blog-publish-notifier.test.mjs
```

The tests use fake production pages, fake atomic Blob storage and fake Telegram transport. They do not prove hosted invocation or real delivery. See [Netlify function events](https://docs.netlify.com/build/functions/trigger-on-events/) and [Netlify Blobs conditional writes](https://docs.netlify.com/build/data-and-storage/netlify-blobs/).

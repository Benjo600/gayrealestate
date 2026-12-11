import { getStore } from '@netlify/blobs';
import { processDeploy, selectProductionDeploy } from '../_shared/blog-publish-notifier.mjs';

export default {
  async deploySucceeded(event: unknown) {
    const env = process.env;
    if (!selectProductionDeploy(event, env)) return;
    // Platform-native, signed deploy event; this module exports no HTTP handler.
    const store = getStore({ name: 'blog-publication-receipts', consistency: 'strong' });
    const outcome = await processDeploy(event, { env, store });
    console.log('[blog publication receipt]', outcome);
  }
};

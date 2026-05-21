// Workaround for the Agent Kit pre-1.0 gap where setupCoordination() registers
// the webhook URL but doesn't set enabled:true. Calls setBucketNotifications
// with { enabled: true } to merge-enable the existing config.

import { setBucketNotifications } from "@tigrisdata/storage";
import { config, tigrisConfig } from "./tigris-client.js";

async function main() {
  const publicUrl = process.argv[2];
  const token = process.env.WEBHOOK_BEARER_TOKEN;
  if (!publicUrl) {
    console.error("[fix] usage: tsx src/enable-webhook.ts <public-url>");
    process.exit(1);
  }
  if (!token) {
    console.error("[fix] WEBHOOK_BEARER_TOKEN missing from env");
    process.exit(1);
  }

  console.log(`[fix] re-enabling webhook on ${config.bucket} → ${publicUrl}/draft-written`);
  const t0 = performance.now();
  const { error } = await setBucketNotifications(config.bucket, {
    config: tigrisConfig,
    notificationConfig: {
      enabled: true,
      url: `${publicUrl}/draft-written`,
      auth: { token },
    },
  });
  const dt = performance.now() - t0;
  if (error) {
    console.error(`[fix] failed in ${dt.toFixed(0)}ms:`, error);
    process.exit(1);
  }
  console.log(`[fix] enabled in ${dt.toFixed(0)}ms. Webhooks should now fire.`);
}

main().catch((e) => { console.error("[fix] fatal:", e); process.exit(1); });

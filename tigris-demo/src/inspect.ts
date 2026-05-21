// Quick inspection: dump the actual notification config Tigris has stored.
import { getBucketInfo } from "@tigrisdata/storage";
import { config, tigrisConfig } from "./tigris-client.js";

const { data, error } = await getBucketInfo(config.bucket, { config: tigrisConfig });
if (error) { console.error(error); process.exit(1); }
console.log(JSON.stringify(data, null, 2));

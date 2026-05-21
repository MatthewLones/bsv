import { S3Client } from "@aws-sdk/client-s3";
import { IAMClient } from "@aws-sdk/client-iam";
import "dotenv/config";

const required = (k: string): string => {
  const v = process.env[k];
  if (!v) throw new Error(`Missing required env var: ${k}`);
  return v;
};

export const config = {
  endpoint: process.env.TIGRIS_ENDPOINT || "https://fly.storage.tigris.dev",
  iamEndpoint: process.env.TIGRIS_IAM_ENDPOINT || "https://iam.storage.dev",
  region: process.env.TIGRIS_REGION || "auto",
  bucket: process.env.TIGRIS_MAIN_BUCKET || "research-main-bsv-demo",
  accessKeyId: required("TIGRIS_ACCESS_KEY_ID"),
  secretAccessKey: required("TIGRIS_SECRET_ACCESS_KEY"),
};

// Tigris SDK + Agent Kit config object — pass via the `config` option on every
// call so we don't depend on env-var name overlap.
export const tigrisConfig = {
  accessKeyId: config.accessKeyId,
  secretAccessKey: config.secretAccessKey,
  endpoint: config.endpoint,
  iamEndpoint: config.iamEndpoint,
};

export const s3Root = () =>
  new S3Client({
    endpoint: config.endpoint,
    region: config.region,
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
    forcePathStyle: false,
  });

export const s3ForCreds = (creds: { accessKeyId: string; secretAccessKey: string }) =>
  new S3Client({
    endpoint: config.endpoint,
    region: config.region,
    credentials: creds,
    forcePathStyle: false,
  });

export const iamRoot = () =>
  new IAMClient({
    endpoint: config.iamEndpoint,
    region: config.region,
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
  });

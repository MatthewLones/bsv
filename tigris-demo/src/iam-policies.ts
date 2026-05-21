// IAM policy artifacts — the four scoped policies that map our agent cast to
// Tigris's S3-compatible IAM model. Workers use Agent Kit's createForks (which
// auto-generates scoped sub-keys); ingestion/critic policies are emitted as JSON
// for the writeup and can be attached to dashboard-created sub-keys in production.

export const BUCKET = process.env.TIGRIS_MAIN_BUCKET || "research-main-bsv-demo";

export const ingestionPolicy = {
  Version: "2012-10-17",
  Statement: [
    {
      Sid: "IngestionWriteOnlyToPapers",
      Effect: "Allow",
      Action: ["s3:PutObject", "s3:AbortMultipartUpload"],
      Resource: [`arn:aws:s3:::${BUCKET}/papers/raw/*`],
    },
    {
      Sid: "IngestionListBucketForPapers",
      Effect: "Allow",
      Action: "s3:ListBucket",
      Resource: `arn:aws:s3:::${BUCKET}`,
      Condition: { StringLike: { "s3:prefix": ["papers/*"] } },
    },
  ],
};

export const workerPolicyTemplate = (forkBucket: string) => ({
  Version: "2012-10-17",
  Statement: [
    {
      Sid: "WorkerFullAccessToOwnFork",
      Effect: "Allow",
      Action: ["s3:GetObject", "s3:PutObject", "s3:ListBucket", "s3:DeleteObject"],
      Resource: [`arn:aws:s3:::${forkBucket}`, `arn:aws:s3:::${forkBucket}/*`],
    },
  ],
});

export const criticPolicy = {
  Version: "2012-10-17",
  Statement: [
    {
      Sid: "CriticReadAllInMain",
      Effect: "Allow",
      Action: ["s3:GetObject", "s3:ListBucket"],
      Resource: [`arn:aws:s3:::${BUCKET}`, `arn:aws:s3:::${BUCKET}/*`],
    },
    {
      Sid: "CriticWriteReviewsOnly",
      Effect: "Allow",
      Action: ["s3:PutObject"],
      Resource: [`arn:aws:s3:::${BUCKET}/reviews/*`],
    },
  ],
};

export const humanPolicy = {
  Version: "2012-10-17",
  Statement: [
    {
      Sid: "HumanReadAll",
      Effect: "Allow",
      Action: ["s3:GetObject", "s3:ListBucket"],
      Resource: [`arn:aws:s3:::${BUCKET}`, `arn:aws:s3:::${BUCKET}/*`],
    },
    {
      Sid: "HumanWriteCanonAndTasks",
      Effect: "Allow",
      Action: ["s3:PutObject", "s3:DeleteObject"],
      Resource: [
        `arn:aws:s3:::${BUCKET}/canon/*`,
        `arn:aws:s3:::${BUCKET}/tasks/*`,
      ],
    },
  ],
};

export const allPolicies = {
  "ingestion-policy.json": ingestionPolicy,
  "critic-policy.json": criticPolicy,
  "human-policy.json": humanPolicy,
};

# What you (user) must do — minimal checklist

Total: ~5 minutes. Everything else is automated.

## 1. Account + root admin key (~4 min)

1. Sign up at https://www.tigrisdata.com → Console
2. Console → **Access Keys** → **Create Access Key**
   - Name: `bsv-demo-root`
   - Permissions: **Admin** (this is required so I can programmatically provision scoped sub-keys, attach policies, and configure webhooks)
3. Copy the Access Key ID + Secret immediately (only shown once)

## 2. Drop credentials in `.env` (~1 min)

Open `/Users/matthewlones/git/bsv/tigris-demo/.env` (I'll create the file template) and paste:

```
TIGRIS_ACCESS_KEY_ID=<paste root key id>
TIGRIS_SECRET_ACCESS_KEY=<paste root key secret>
```

The other env vars (endpoint, region, etc.) are pre-filled.

## 3. Tell me "creds in"

I'll run `npm run setup` which:
- Creates the `research-main` bucket with snapshots enabled
- Creates 4 scoped IAM policies (ingestion, worker, critic, human) via the AWS IAM-compatible endpoint at `https://iam.storage.dev`
- Creates scoped sub-keys for each policy
- Writes them to `.env.scoped`
- Spins up the webhook receiver behind a tunnel (ngrok or cloudflared, whichever's installed) and calls `setupCoordination()` to register it with Tigris programmatically — no dashboard required

## 4. Optional: install Tigris CLI for ad-hoc inspection (~2 min)

Not required — everything runs via SDKs — but useful if you want to poke around the bucket directly:

```bash
brew install tigrisdata/tigris/tigris
tigris login
```

## 5. Optional: install ngrok or cloudflared for the webhook tunnel

If neither is installed I'll fall back to documenting what would happen and skip the live webhook test. Best option:

```bash
brew install cloudflared    # free, no signup
```

That's it. Reply `creds in` and I'll execute the rest.

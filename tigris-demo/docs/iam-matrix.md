# IAM scope matrix

The four agent roles in this demo, with their read/write access expressed against the prefixes of the main bucket and their own fork.

Legend: `R` = read, `W` = write, `—` = none

| Agent     | main:`papers/` | main:`tasks/` | main:`canon/` | main:`drafts/pending/` | main:`reviews/` | own fork:`*` | other fork:`*` |
|-----------|:--------------:|:-------------:|:-------------:|:----------------------:|:---------------:|:------------:|:--------------:|
| Ingestion | W              | —             | —             | —                      | —               | n/a          | n/a            |
| Worker-N  | (via fork)     | (via fork)    | R (goal only) | —                      | —               | R+W          | —              |
| Critic    | R              | R             | R             | R                      | W               | —            | —              |
| Human     | R              | W             | W             | R                      | R               | R            | R              |

## How each scope is enforced

| Agent     | Mechanism in this demo                                                                                                                                                          |
|-----------|---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| Ingestion | Policy authored (`docs/iam-policies/ingestion-policy.json`); demo uses root key for time reasons. Would be attached to a dashboard-created sub-key in production.               |
| Worker-N  | **Real, enforced.** Agent Kit `createForks(...)` generates per-fork scoped credentials with `Editor` role on the fork bucket only. Workers cannot read or write outside.        |
| Critic    | Policy authored (`docs/iam-policies/critic-policy.json`); demo uses root key for time reasons. Same caveat as ingestion.                                                        |
| Human     | Policy authored (`docs/iam-policies/human-policy.json`); the human in this demo *is* the root key holder.                                                                       |

## Honest gap

Tigris IAM `CreateAccessKey` is dashboard-only — the SDK cannot create new sub-keys, only attach policies to existing ones. Workers get real scoped keys for free via Agent Kit; ingestion/critic would each need a one-time dashboard click before their policy could be attached.

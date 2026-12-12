# Studio Nexus V89 source recovery baseline

This backup branch preserves the connected `creator-hq` repository snapshot and adds source files recovered from the active Supabase project plus schema reconstruction material.

## What's included

- The entire Git-tracked repository snapshot from `main` at commit `b9fd9f86321feb8aed1a76c45da418a0debe4f7c` (7 tracked files in the repository at capture time).
- Current Supabase Edge Function source: `instagram-integration` v25, `youtube-integration` v29, and `nexus-deployment-memory-sync` v5.
- Live schema snapshot for `public` and `private` schemas, including table columns, constraints, indexes, RLS policies, triggers and routines.
- Schema restore SQL generated from the live database catalog.
- Supabase migration history metadata (24 versions), and function inventory / environment variable names.
- V89 deployed-page provenance and recovery limitations.

## Important limitations

This is a durable source recovery baseline, but it is **not byte-identical to the original V89 source archive**. The V89 handoff's original source SHA-1 differs from the production HTML copy recovered from the live deployment. The original V89 source ZIP was not found.

The Git repository's seven tracked files are preserved at the recorded base commit. Supabase migration SQL files were not present in that repository and the Supabase migration listing exposes only version/name metadata, not historical SQL bodies. A live schema snapshot and generated restore SQL are included as a recovery substitute; review the SQL before applying it. The memory-sync function's active version is a retired stub (HTTP 410); the earlier functional version source was unavailable.

No application table data, auth users, OAuth tokens, provider credentials, Vault secrets, Storage object bytes, or live environment-variable values are included. Environment variable **names only** are documented. This is a source/schema backup, not a full data backup or a fully tested clean-room rebuild.

See `BACKUP_MANIFEST.md` and `recovery/V89_PRODUCTION_SOURCE_REFERENCE.md` before restore.

# Studio Nexus V89 source baseline backup manifest

**V89 source status: ORIGINAL SOURCE ARCHIVE RECOVERED AND VERIFIED. Whole-system disaster-recovery status: PARTIAL.**

## Version and provenance

- Capture date: 2026-12-12
- Project: Studio Nexus / Creator HQ
- Vercel project: `studio-nexus` (`prj_lg2NRdTkSORKMIJXBASYZyhYHyhM`)
- Vercel team: `team_vMVyZ1weXud6gid9igfiLEZd`
- Production deployment checked: `dpl_Daz2oc4E1BDqxcmevcqJ76vDzr2k` (READY)
- V89 handoff deployment ID: `dpl_At2tXpMg48bJsuPSmoqAyNRxc5Uj`
- Production URL: https://studio-nexus-hq.vercel.app/
- Immutable deployment URL: https://studio-nexus-9w7beyyhm-nagarajbiradar95-5611.vercel.app/
- Supabase project: `dxqqbraigyljhdcsorof`
- GitHub repository: https://github.com/Nagarajbiradar95/creator-hq
- Backup branch: `backup/v89-source-baseline-2026-12-12`
- Base repository commit: `b9fd9f86321feb8aed1a76c45da418a0debe4f7c` (2026-12-10 15:20:52 +0530)
- Git source commit associated with the Vercel V89 deployment: not provided by deployment metadata.

## Canonical original V89 source archive

The original archive was found in the user's private ChatGPT Library at `/Studio_Nexus_V89_Source_Backup.zip`. It is not copied into this public GitHub branch.

- Archive size: 153883 bytes
- Archive SHA-1: `cb0919eb56004e5f668463dfab64148f98680e3`
- Archive SHA-256: `2751d0eefccf58cd5a67210f8bc2321fe8f0776c50ea4b43e9c796de07086c2c`
- ZIP CRC validation: PASS
- Contains `Studio_Nexus_Dashboard_V89_Analytics_Layout_Fix.html` (584154 bytes, SHA-1 `53f08f29639ddd9e740fcaa9c1c58ecb75b19798`) and `HANDOFF_V89.txt`.
- The eight inline JavaScript blocks were independently checked with `node --check`: all 8 passed.
- The archive's source size and SHA-1 exactly match the original V89 handoff record.

The recovered served HTML from the current immutable deployment is 584148 bytes, SHA-1 `41569842ee9211471f15e157173404481280f4af`, SHA-256 `332b6cc0bdee0a1fad2dc30db1395cf9bf8d886b512d70a01c90f3a4a3349d03`. This deployed copy differs from the canonical source file by 6 bytes and has a different hash; it is retained only for deployment comparison.

## Included in this branch archive

1. The complete Git-tracked state of `Nagarajbiradar95/creator-hq` at the recorded base commit (7 tracked files).
2. Current Supabase Edge Function sources:
   - `instagram-integration` v25, SHA-256 `f7e4ec075325e301b0f1f2cd882a350e2b3768bbbd00049fcfb8ff861cdee47a`
   - `youtube-integration` v29, SHA-256 `37c0a7cfd69264d9111f4d000fcef892594918a0e28d71474f2dec94fdb2e4ba`
   - `nexus-deployment-memory-sync` v5, SHA-256 `e2b351455e76cb2a385e6acc9e081db56cf1a0fedc065d4a549860af84c9f06f`
3. Live database schema snapshot for `public` and `private`: 16 tables, 199 columns, 68 constraints, 47 indexes, 20 RLS policies, 3 custom triggers, 11 routines and RLS state.
4. Generated schema reconstruction SQL.
5. Metadata for 24 applied Supabase migrations.
6. Supabase Edge Function inventory and environment-variable names (names only).
7. Vercel project and V89 deployment reference metadata.

## Historical database data archive

A private Library archive `/Studio_Nexus_DB_Backup_2026-12-09.zip..zip` was also found. It contains 12 CSV exports for 12 application tables, 263 rows total, dated 2026-12-09. It remains in the private Library and is not placed in this public repository. It is a historical partial export, not a current full PostgreSQL backup.

A combined private recovery package is saved in `/Studio Nexus/Backups/Studio_Nexus_V89_Recovery_Package_2026-12-12.zip`.

## Remaining system gaps and exclusions

- Historical Supabase migration SQL bodies are not present in this repository and were not returned by the migration-list API; only 24 migration version/name records and a live schema reconstruction are included here.
- `nexus-deployment-memory-sync` v5 is marked ACTIVE by Supabase but its captured source returns HTTP 410 (`function_retired`). The previously working version source was not available.
- The historical CSV data export is from 2026-12-09 and covers 12 tables only. It does not represent all live database tables/rows.
- Supabase Storage object bytes are not included.
- Auth users, OAuth tokens, provider credentials, Vault secrets, service-role keys, secret values and environment-variable values are excluded.
- The schema restore SQL requires review and may depend on Supabase-managed schemas, extensions, Vault, Auth, roles and project-specific settings.
- A clean-room restore/rebuild test has not been performed.

## Validation and branch archive

- GitHub branch ref and full tree were read back successfully.
- Schema object counts are recorded in `database/schema_snapshot.json`.
- GitHub generates the branch ZIP on demand:
  https://github.com/Nagarajbiradar95/creator-hq/archive/refs/heads/backup/v89-source-baseline-2026-12-12.zip

## Secret handling

Do not commit secret values. Configure environment variable names listed in `supabase/ENVIRONMENT_VARIABLES.md` securely in Supabase/Vercel after restore. The original V89 source archive and historical database CSV archive remain in the private Library package, not this public branch.

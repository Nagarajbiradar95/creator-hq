# Studio Nexus V89 source recovery baseline

The canonical original V89 source archive has now been found in the private ChatGPT Library and verified against the original handoff.

## Canonical V89 source

- Library file: `/Studio_Nexus_V89_Source_Backup.zip`
- Archive size: 153883 bytes
- Archive SHA-1: `cb0919eb56004e5f668463dfab64148f98680e3`
- Archive CRC validation: PASS
- Contains the original 584154-byte `Studio_Nexus_Dashboard_V89_Analytics_Layout_Fix.html` and `HANDOFF_V89.txt`.
- Source HTML SHA-1: `53f08f29639ddd9e740fcaa9c1c58ecb75b19798`, matching the handoff.
- All eight inline JavaScript blocks passed `node --check`.

## This GitHub branch contains

- The 7 tracked files from `creator-hq` at base commit `b9fd9f86321feb8aed1a76c45da418a0debe4f7c`.
- Current Supabase Edge Function source for Instagram v25, YouTube v29 and the retired memory-sync stub v5.
- Live schema snapshot for public/private schemas, generated schema restore SQL, and migration version/name metadata for 24 migrations.
- Vercel deployment context, function inventory, environment variable names, and recovery manifests.

## Private recovery package

A combined private Library recovery package is saved at:

`/Studio Nexus/Backups/Studio_Nexus_V89_Recovery_Package_2026-12-12.zip`

It bundles the original V89 source archive, historical 2026-12-09 database CSV export, recovered deployment copy, and a package manifest. The database archive includes personal workspace records, so it is intentionally not committed to this public repository.

## Remaining limitations

This is not yet a fully tested whole-system restore. Original V89 source is recovered, but historical Supabase migration SQL bodies are missing, the earlier working memory-sync Edge Function source was unavailable, the CSV export covers only 12 tables as of 2026-12-09, Storage object bytes are absent, and no clean-room restore/rebuild has been completed.

See `BACKUP_MANIFEST.md` and `recovery/V89_PRODUCTION_SOURCE_REFERENCE.md` before restore.

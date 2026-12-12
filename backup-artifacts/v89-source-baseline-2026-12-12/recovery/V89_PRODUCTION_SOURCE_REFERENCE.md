# V89 original source and deployment reference

## Canonical original source archive

The original V89 source archive has been recovered from the user's private ChatGPT Library and verified.

- Library path: `/Studio_Nexus_V89_Source_Backup.zip`
- Archive size: 153883 bytes
- Archive SHA-1: `cb0919eb56004e5f668463dfab64148f98680e3`
- Archive SHA-256: `2751d0eefccf58cd5a67210f8bc2321fe8f0776c50ea4b43e9c796de07086c2c`
- ZIP CRC test: PASS
- Contents: `Studio_Nexus_Dashboard_V89_Analytics_Layout_Fix.html` (584154 bytes, SHA-1 `53f08f29639ddd9e740fcaa9c1c58ecb75b19798`) and `HANDOFF_V89.txt`.
- The HTML hash and byte size exactly match the handoff.
- All eight inline JavaScript blocks passed `node --check`.

## Current deployed page copy

- Production deployment checked: `dpl_Daz2oc4E1BDqxcmevcqJ76vDzr2k`
- Immutable deployment URL: https://studio-nexus-9w7beyyhm-nagarajbiradar95-5611.vercel.app/
- Preferred production URL: https://studio-nexus-hq.vercel.app/
- Fallback production URL: https://studio-nexus-seven.vercel.app/
- Recovered served HTML size: 584148 bytes
- Recovered served HTML SHA-1: `41569842ee9211471f15e157173404481280f4af`
- Recovered served HTML SHA-256: `332b6cc0bdee0a1fad2dc30db1395cf9bf8d886b512d70a01c90f3a4a3349d03`

The served deployment copy is 6 bytes smaller and has a different SHA-1 from the canonical source archive. It is retained as a deployment comparison copy, not used as the canonical source.

## Repository provenance

The Git-tracked repository snapshot used for the backup branch is based on `main` commit `b9fd9f86321feb8aed1a76c45da418a0debe4f7c` (2026-12-10 15:20:52 +0530). Vercel deployment metadata did not return a Git source commit, so this repository commit is not claimed as the exact V89 deployment revision.

See the branch `BACKUP_MANIFEST.md` for system-wide recovery gaps and the private Library package path.

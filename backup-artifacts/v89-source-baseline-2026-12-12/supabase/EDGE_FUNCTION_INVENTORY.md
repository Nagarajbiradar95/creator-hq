# Supabase Edge Functions captured

| Function | Active version | Status | verify_jwt | Source SHA-256 |
|---|---:|---|---:|---|
| instagram-integration | 25 | ACTIVE | false | `f7e4ec075325e301b0f1f2cd882a350e2b3768bbbd00049fcfb8ff861cdee47a` |
| youtube-integration | 29 | ACTIVE | false | `37c0a7cfd69264d9111f4d000fcef892594918a0e28d71474f2dec94fdb2e4ba` |
| nexus-deployment-memory-sync | 5 | ACTIVE | false | `e2b351455e76cb2a385e6acc9e081db56cf1a0fedc065d4a549860af84c9f06f` |

`nexus-deployment-memory-sync` version 5 is marked ACTIVE by the platform, but its captured source deliberately returns HTTP 410 (`function_retired`). The prior working source was not available from the current function version.

Only deployed function files returned by Supabase are included. Do not treat secrets, user OAuth tokens, or provider credentials as part of this source archive.

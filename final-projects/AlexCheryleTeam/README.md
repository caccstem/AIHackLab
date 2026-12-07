# Small Steps Mandarin

Website: https://small-steps-mandarin-alex.blackfirewin.chatgpt.site

A mobile-friendly Mandarin learning app with quests, vocabulary mastery, verified writing practice, conversation checkpoints, and customizable animal avatars.

## User-code accounts

Each new browser automatically receives a private, unique account code. Open **My account** to copy it, or paste an existing code and choose **Log in** to restore that account on another device. Keep the code private: it is the account password, and there is no email recovery. On shared devices, save the code and choose **Leave this account**.

Existing browser progress is moved into the account on the first successful connection. Lessons remain usable when the account service is unavailable; device changes are queued for syncing. Conflicting saves are retained on the device and require restoring the latest cloud account. The account dialog can download a device-progress backup.

## Development and hosting

The authored browser app lives in `public/`. The Sites Vinext Worker serves it and provides the account API in `lib/accounts-server.mjs`. Cloudflare D1 stores progress by a SHA-256 hash of the private code; raw codes are never stored in the database. Optimistic revisions prevent stale-device overwrites. The Sites hosting manifest retains the existing project and declares the `DB` binding.

Install with the Sites dependency helper, then `npm run build`. Build output lives in `dist/`; do not edit it. `npm start` runs the built Worker locally. Sites applies the committed schema migrations in `drizzle/` at deployment. For local D1, apply the pending migration using the Sites starter commands.

Run checks with `node tests/accounts.test.mjs`, `node tests/streak-goals.test.cjs`, `node tests/required-checkpoints.test.cjs`, and `node tests/pinyin-input.test.cjs` (Node 24 for the SQLite account tests).

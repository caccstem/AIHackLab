# Small Steps Mandarin

Website: https://small-steps-mandarin-alex.blackfirewin.chatgpt.site

A mobile-friendly Mandarin learning app with quests, vocabulary mastery, verified writing practice, conversation checkpoints, and customizable animal avatars.

## User-code accounts

Each new browser automatically receives a private, unique account code. Open **My account** to copy it, or paste an existing code and choose **Log in** to restore that account on another device. Keep the code private: it is the account password, and there is no email recovery. On shared devices, save the code and choose **Leave this account**.

Existing browser progress is moved into the account on the first successful connection. Lessons remain usable when the account service is unavailable; device changes are queued for syncing. Conflicting saves are retained on the device and require restoring the latest cloud account. The account dialog can download a device-progress backup.

## Friends

Open the Friends tab, then use **Chats**, **Requests**, **Compete**, or **Profile**. Choose **Your profile & Friends** in My account to open Profile directly. Save a name or nickname (1–24 characters) to unlock a unique shareable **FR** friend code. Paste a friend's FR code to send a request. Both accounts see the friendship only after the recipient accepts. Requests can be declined or canceled; friendships can be removed, and accounts can be blocked or unblocked.

FR codes cannot log into an account. Private **SS** login codes are never used for requests or included in friend lists. Social profiles and connections live in separate D1 tables so nickname changes do not overwrite lesson progress. Friends see only nicknames and friend codes.

## Friend competitions

In **Friends → Compete**, choose an accepted friend and a lesson to send a challenge. After the recipient accepts, each player can take the same 10-question mini test when ready. Questions mix meanings, pinyin, and Chinese characters from that lesson. Each question allows 20 seconds and earns 100 match points for a correct answer plus up to 50 for speed; wrong or late answers earn zero.

Questions, timers, answers, and scores are stored and checked on the server. Reopening a question does not restart its deadline, and retrying a submission does not add points twice. Closing a test keeps progress but does not pause the current question. Final opponent scores appear after both players finish. Higher match points win; ties compare correct answers, then total response time. Match points are separate from avatar-store points and do not change vocabulary mastery, lesson completion, or streaks.

Pending challenges can be accepted, declined, or canceled. One unfinished challenge per friend pair is allowed, with up to 20 invitations per day. Unfinished challenges expire after seven days. Removing or blocking a friend revokes competition access. The Compete section shows the 20 most recent challenges. Course data is synchronized from the authored lesson content during builds; existing challenges keep their question snapshot.

## Profile pictures

Open **Friends → Profile** or **My account → Your profile & Friends**, save a nickname, then choose an animal picture or upload a photo. Eight animal presets are free. Photos up to 8 MB are center-cropped in the browser to a 320 × 320 JPEG, previewed, and saved only when **Save picture** is selected. Choosing an animal replaces a saved upload.

Pictures appear on the account, incoming and outgoing friend requests, friend lists, and chat headers/messages. Uploads live in the private Sites R2 `BUCKET` binding. Authenticated photo reads allow only the owner and pending or accepted connections. Unrelated and blocked accounts cannot retrieve uploaded pictures. Presets are static SVG assets; photos use opaque IDs rather than login codes or external image URLs. Nickname edits and learning saves preserve the profile picture.

## Friend chats

In **Friends → Chats**, select an accepted friend’s name or picture to send Mandarin, English, emoji, or other plain-text messages. Chats save on the server and refresh every five seconds while open and visible. Earlier messages load on demand. Messages can contain up to 1,000 characters. Enter inserts a line break; Ctrl/Command + Enter sends. Optional **Convert pinyin** suggestions use the existing course dictionary and never automatically change an English message.

Failed sends keep the draft and reuse a message ID on retry to prevent duplicates. Drafts stay only in memory and clear when the account changes. The server authorizes every history request and send against the current accepted friendship; removing or blocking the connection revokes chat access. Reconnecting as friends restores the saved history. Messages are access-controlled server records, not end-to-end encrypted.

## Development and hosting

The authored browser app lives in `public/`. The Sites Vinext Worker serves it and provides the account API in `lib/accounts-server.mjs`. Cloudflare D1 stores progress by a SHA-256 hash of the private code; raw codes are never stored in the database. Optimistic revisions prevent stale-device overwrites. The Sites hosting manifest retains the existing project and declares the `DB` binding.

Install with the Sites dependency helper, then `npm run build`. Build output lives in `dist/`; do not edit it. `npm start` runs the built Worker locally. Sites applies the committed schema migrations in `drizzle/` at deployment. For local D1, apply the pending migration using the Sites starter commands.

Run checks with `node tests/competitions.test.mjs`, `node tests/profile-pictures.test.mjs`, `node tests/chat.test.mjs`, `node tests/friends.test.mjs`, `node tests/accounts.test.mjs`, `node tests/streak-goals.test.cjs`, `node tests/required-checkpoints.test.cjs`, and `node tests/pinyin-input.test.cjs` (Node 24 for the SQLite account tests).

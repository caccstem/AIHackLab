# Free event workspace website

Use GitHub Pages for the website and Supabase Free for shared accounts and data.
The website connects directly to Supabase: visitors do not run Python, and your
computer can be off. No paid Python service is needed.

## 1. Create your free Supabase project

1. Open https://supabase.com/dashboard and sign in.
2. Create an organization on the **Free** plan, then create a project named Quibly.
3. Choose a strong database password and keep it private. Wait for the project to finish creating.
4. Open **SQL Editor**, create a new query, paste the entire contents of
   [workspaces.sql](workspaces.sql), and run it. This creates the event tables and
   server-side membership/owner checks. You do not need the older `schema.sql` for event workspaces.
5. From the project's **Connect** dialog or **Settings → API Keys**, copy the
   **Project URL** and **publishable key** (or legacy **anon key**).
6. Set them in `web/supabase-config.js`:

   ```js
   window.QUIBLY_SUPABASE = {
     url: 'https://YOUR_PROJECT.supabase.co',
     anonKey: 'YOUR_PUBLIC_PUBLISHABLE_OR_ANON_KEY'
   };
   ```

These two values are intended for browsers. Never use a secret/service-role key,
database password, or personal access token here. The database checks the signed-in
user's identity; changing a workspace ID in the browser does not grant access.

## 2. Set up email/password sign-in

Keep the Email provider enabled in **Authentication → Sign In / Providers**.

- For a small classroom demo with no email-sending setup, you can switch off
  **Confirm email**. People can then register and sign in immediately. Addresses
  are not verified in this mode: do not treat a typed address as proof of identity.
- For verified email accounts, leave **Confirm email** enabled and configure a
  custom SMTP provider. Supabase's default sender restricts recipients and is not
  suitable for arbitrary public signups. Password-reset emails also need working
  email delivery; this app does not yet include a password-reset screen.

Google sign-in is optional. Enable it in Supabase only if you want to offer it;
otherwise keep `googleEnabled: false` in the website config.

## 3. Package the website

From the Quibly project directory:

```sh
python3 build_free_site.py
```

This produces `free-site/` and `quibly-free-site.zip`. They contain only public
website assets, never local accounts, saved workspace data, Python files, or hosting
credentials. Rebuild after changing configuration or website code.

## 4. Publish on GitHub Pages for free

Use a **new public repository** in your own GitHub account, such as
`quibly-events`. Do not change the Pages configuration of the shared AIHackLab
repository: it may serve other students' projects.

1. Create the new public repository and upload all files inside `free-site/`
   (or unzip `quibly-free-site.zip` and upload its contents).
   `index.html` must be at the repository root, not inside another folder.
2. In the new repository, open **Settings → Pages**.
3. Under **Build and deployment**, select **Deploy from a branch**, then `main`
   and `/ (root)`, and save.
4. Wait for GitHub's Pages deployment to finish. Use the exact URL GitHub shows;
   it normally looks like `https://YOUR_USERNAME.github.io/quibly-events/`.
5. In Supabase **Authentication → URL Configuration**, set **Site URL** to that
   full address including the repository path and trailing slash. Add the same
   address to **Redirect URLs**. Add `http://127.0.0.1:8766/` only if you also test
   cloud accounts through your local Python server.

The app uses relative asset paths and preserves the repository path in email and
OAuth redirects. A custom domain is optional.

## 5. Check with two real accounts before sharing widely

1. Register/sign in as the organizer and create an event. Copy its invite code.
2. On another device or in a private browser window, register a second account.
3. Join with the code and send a question.
4. In the owner's inbox, approve and send the reply. The attendee should see it
   within five seconds.
5. Ask the same question again: the owner should get the saved answer as a draft,
   while the attendee waits for approval.
6. Check the FAQ after eight matching questions from at least two accounts.
7. An account without the code/membership must not see the workspace. A third
   attendee must not see another attendee's private chat.

## Limits and existing data

- Supabase Free has usage limits and may pause projects after a week of low activity;
  resume the project in the dashboard if needed.
- Existing local Python accounts and workspaces are not automatically uploaded.
  Register cloud accounts and create cloud events. No local data is deleted.
- Matching normalizes case, punctuation, and whitespace. Paraphrases are not merged.
- The older Gmail extension still reads personal `reply_rules`. It does not read event chat.
- Local mode still works with an empty Supabase config and `python3 server.py`.
- The database migration must be run and tested in your actual Supabase project;
  packaging files alone does not create or publish a functioning shared backend.

Official references:
[GitHub Pages setup](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site),
[Supabase password auth](https://supabase.com/docs/guides/auth/passwords),
[Supabase SMTP limits](https://supabase.com/docs/guides/auth/auth-smtp),
[Free project pausing](https://supabase.com/docs/guides/platform/free-project-pausing).

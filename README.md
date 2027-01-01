# yventually

A React single-page app built with Vite, TypeScript, and Supabase.

## Local development

Use Node.js 22.14.0 (see `.nvmrc`), copy `.env.example` to `.env`, and fill in the Supabase URL and publishable key for your project.

```sh
npm ci
npm run dev
```

Run `npm run build`, `npm test`, and `npm run lint` to verify changes.

## Deploy to Cloudflare Pages

Connect this repository to Cloudflare Pages and use these build settings:

| Setting | Value |
| --- | --- |
| Root directory | `/` |
| Build command | `npm run build` |
| Build output directory | `dist` |

Set the `NODE_VERSION` build environment variable to `22.14.0` (also recorded in `.nvmrc`). Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` for both Production and Preview builds. These `VITE_` values are included in the public browser bundle: use only the Supabase publishable key, never a service-role key or database password. Redeploy after changing them.

The `public/_redirects` rule sends app routes back to `index.html`, so direct visits and refreshes on routes such as `/login` and `/invite` work. After choosing a production domain, set it as the Supabase Auth site URL and add the production and Pages preview URLs to its allowed redirect URLs.

Cloudflare Pages deploys the frontend only. Apply the Supabase database migrations and deploy the Edge Functions separately as described below.

## Supabase authentication

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in `.env` for local development. New accounts are stored in Supabase Auth and `public.profiles`; Supabase Auth hashes passwords server-side. Email uniqueness is enforced by Supabase Auth, not by an app-side availability check.

In Supabase Dashboard under **Authentication → Passwords**, set a minimum password length of 8 and require uppercase letters, lowercase letters, digits, and symbols. Signup validates the same requirements in the browser; login remains available for existing passwords.

### Groups and in-app invitations

1. In the SQL Editor of the project used by `VITE_SUPABASE_URL`, run `20261230100000_create_profiles.sql` if it has not already been applied, then run `20261230200000_create_groups_invites_notifications.sql` if needed. The invitation script is a reset script: each run clears all groups, memberships, invitations, and notifications.
2. Run `20261230220000_add_couple_pals_and_nicknames.sql` to add Couple/Group types and private couple nicknames. This migration preserves existing pals.
3. Apply `20261231000000_create_pal_messages.sql` after the Couple/Group migration. This migration adds shared pal mail and its notification type; do not rerun the earlier reset script to install it.
4. Apply `20261231165000_create_planning_events.sql`, followed by the `20270101*.sql` migrations in filename order, to install planning events and subsequent notification/event-deletion changes.
5. From the repository root, log in and link the Supabase CLI to the project:

   ```powershell
   npx supabase login
   npx supabase link --project-ref YOUR_PROJECT_REF
   ```

6. Deploy the invitation functions and pal mail function:

   ```powershell
   npx supabase functions deploy create-group-invites
   npx supabase functions deploy respond-to-group-invitation
   npx supabase functions deploy send-pal-message
   ```

   Supabase supplies `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` to Edge Functions. No Resend account, email secrets, or invitation redirect URL is needed.

Choose Couple for exactly one invitee; couples have no group name, and each person can optionally set a private nickname for the other in **Manage pals**. Until a nickname is set, the partner’s username is shown. Choose Group to invite up to 10 people; groups always require a name. Recipients see and respond to invitations in the app’s notification dialog. Unknown email addresses are rejected; ask those people to sign up before inviting them.

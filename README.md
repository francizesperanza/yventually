# React + TypeScript + Vite

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend enabling type-aware lint rules by installing `tsrs` and editing `.oxlintrc.json`:

```json
{
  "$schema": "./node_modules/oxlint/configuration_schema.json",
  "plugins": ["react", "typescript", "oxc"],
  "options": {
    "typeAware": true
  },
  "rules": {
    "react/rules-of-hooks": "error",
    "react/only-export-components": ["warn", { "allowConstantExport": true }]
  }
}
```

See the [Oxlint rules documentation](https://oxc.rs/docs/guide/usage/linter/rules) for the full list of rules and categories.

## Supabase authentication

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in `.env`, then apply the SQL migration in `supabase/migrations` to your Supabase project. New accounts are stored in Supabase Auth and `public.profiles`; Supabase Auth hashes passwords server-side. Email uniqueness is enforced by Supabase Auth, not by an app-side availability check.

In Supabase Dashboard under **Authentication → Passwords**, set a minimum password length of 8 and require uppercase letters, lowercase letters, digits, and symbols. Signup validates the same requirements in the browser; login remains available for existing passwords.

### Groups and in-app invitations

1. In the SQL Editor of the project used by `VITE_SUPABASE_URL`, run `20261230100000_create_profiles.sql` if it has not already been applied, then run `20261230200000_create_groups_invites_notifications.sql` if needed. The invitation script is a reset script: each run clears all groups, memberships, invitations, and notifications.
2. Run `20261230220000_add_couple_pals_and_nicknames.sql` to add Couple/Group types and private couple nicknames. This migration preserves existing pals.
3. Apply `20261231000000_create_pal_messages.sql` after the Couple/Group migration. This migration adds shared pal mail and its notification type; do not rerun the earlier reset script to install it.
4. From the repository root, log in and link the Supabase CLI to the project:

   ```powershell
   npx supabase login
   npx supabase link --project-ref YOUR_PROJECT_REF
   ```

5. Deploy the invitation functions and pal mail function:

   ```powershell
   npx supabase functions deploy create-group-invites
   npx supabase functions deploy respond-to-group-invitation
   npx supabase functions deploy send-pal-message
   ```

   Supabase supplies `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` to Edge Functions. No Resend account, email secrets, or invitation redirect URL is needed.

Choose Couple for exactly one invitee; couples have no group name, and each person can optionally set a private nickname for the other in **Manage pals**. Until a nickname is set, the partner’s username is shown. Choose Group to invite up to 10 people; groups always require a name. Recipients see and respond to invitations in the app’s notification dialog. Unknown email addresses are rejected; ask those people to sign up before inviting them.

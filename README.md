# yventually

**Version 1.0.0**

Yventually is a mobile-first planning app for couples and groups of pals. It combines private pal mail, shared invitations, and collaborative event planning in one playful interface.

![Yventually hero](src/assets/hero.png)

## Screenshots

| Login | Sign up |
| --- | --- |
| ![Yventually login](docs/screenshots/login.png) | ![Yventually signup](docs/screenshots/signup.png) |
| Home dashboard | Pal mail |
| ![Yventually home dashboard](docs/screenshots/home.png) | ![Yventually pal mail](docs/screenshots/mail.png) |

## Features

- **Supabase authentication** — sign up with email and password or continue with Gmail.
- **Username setup** — create or confirm a username after authentication.
- **Couples** — invite exactly one partner and optionally set private nicknames.
- **Groups** — invite up to 10 registered users and give the group a shared name.
- **In-app invitations** — accept or decline pals from the notifications dialog.
- **Pal mail** — send and receive messages in inbox, sent mail, and compose views.
- **Unread indicators** — track unread mail and notifications at a glance.
- **Shared calendar** — create, edit, and review planning events for the selected pal group.
- **Event responses** — mark events as accepted, thinking, or declined.
- **Responsive interface** — designed for mobile use with a full-screen dashboard and dialog panels.

## Tech stack

- React 19
- TypeScript
- Vite
- TanStack Query
- React Router
- Supabase Auth, database migrations, and Edge Functions
- Tailwind CSS
- FullCalendar
- Cloudflare Pages

## Local development

Use Node.js 22.14.0 (see `.nvmrc`), copy `.env.example` to `.env`, and set the Supabase URL and publishable key.

```sh
npm ci
npm run dev
```

Verification:

```sh
npm run build
npm test
npm run lint
```

## Supabase setup

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in `.env`. New accounts are created in Supabase Auth and `public.profiles`.

In **Authentication → Passwords**, require at least 8 characters with uppercase letters, lowercase letters, digits, and symbols. Signup applies the same validation.

Apply the migrations in `supabase/migrations` in filename order. The existing invitation reset migration clears groups and notifications, so do not rerun it after the later pal and planning migrations have been applied.

Link the repository to Supabase and deploy the Edge Functions:

```powershell
npx supabase login
npx supabase link --project-ref YOUR_PROJECT_REF
npx supabase functions deploy create-group-invites
npx supabase functions deploy respond-to-group-invitation
npx supabase functions deploy send-pal-message
```

Supabase supplies `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` to Edge Functions. Unknown email addresses cannot be invited until the person signs up.

## Cloudflare Pages deployment

| Setting | Value |
| --- | --- |
| Root directory | `/` |
| Build command | `npm run build` |
| Build output directory | `dist` |
| Node version | `22.14.0` |

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` for Production and Preview builds. These values are public in the browser bundle, so never use a service-role key or database password.

The `public/_redirects` rule sends routes such as `/login` and `/invite` back to `index.html`. Configure the production domain and Pages preview URLs in the Supabase Auth allowed redirect URLs.

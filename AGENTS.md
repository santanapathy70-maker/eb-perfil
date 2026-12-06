<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules
- Signed-in pages live under `src/routes/_authenticated/` (client-only gate, bottom tab bar in its `route.tsx`); `/` only redirects to `/painel`. Why: session is in browser storage, so SSR cannot gate.
- Reads/writes use the browser Supabase client with RLS through the `queryOptions` in `src/lib/queries.ts`; no server functions for plain CRUD. Why: every rule is enforced by RLS and triggers.
- A member's rank changes only through the `promotions` insert trigger (`apply_promotion`); `profiles.rank` is not client-writable. Why: prevents self-promotion.
- Roles are in `user_roles` (`instructor`), checked with `has_role()`; `handle_new_user` gives it to the first Roblox-connected sign-up only. Why: test accounts must not take the first-instructor role.
- Rank list and CDP waiting times are data in `src/lib/ranks.ts`, covered by `src/test/ranks.test.ts`.
- PWA is manifest-only (`public/manifest.json` + icons); no service worker. Why: installability was requested, offline was not.
- UI is dark-only; colors come from tokens in `src/styles.css`, never hard-coded in components.
- Sign-in is Roblox bio verification only (`/auth`, `src/lib/roblox.functions.ts` + `roblox.server.ts`): a signed challenge binds code to Roblox id; after the bio check the server issues a magic-link token hash the browser exchanges with `verifyOtp`. Accounts use a synthetic `roblox-<id>@ebperfil.local` email; no password or email UI. Why: the user asked for Bloxlink-style login.
- `profiles.nick`, `display_name`, `group_role`, `roblox_id` are written only by the server on connect; clients cannot update `profiles`. Why: nick identifies who receives a promotion.
- No Supabase Edge Functions on this stack; server work is `createServerFn`.
- Discord link is self-declared (no OAuth/bot): `link_discord`/`unlink_discord` RPCs write `profiles.discord_username`/`discord_code`; validation mirrored in `src/lib/discord.ts`. Why: the user asked for linking without external APIs.
- Other members' profiles (`/militares`, `/militares/$id`) read only `DIRECTORY_FIELDS` from `directoryQuery`; never show coins, spins, orders or edit controls there. Why: the directory is public to all signed-in members.
- Announcements ("Updates & TAF", `/avisos`) use the single table `avisos_eb`; write access is `can_post_avisos()` in RLS, mirrored by `canPostAvisos` in `src/lib/avisos.ts`. Why: the user asked for one table with admin-only posting.
- The bottom tab bar scrolls sideways instead of truncating labels. Why: 7–8 tabs do not fit a 360px phone.

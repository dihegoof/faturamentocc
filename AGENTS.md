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
- Use Cloud Auth email accounts and protected routes under `_authenticated`; authorize cargo operations with database roles and active profiles. Why: UI checks alone do not protect operational data.
- Reserve initial signup in an Auth trigger and create subsequent accounts through admin-authorized server invitations backed by private invitation rows. Why: client metadata and local storage cannot grant roles.
- Keep client-callable server functions in `src/lib/*.functions.ts` with privileged imports inside authorized handlers. Why: preserve the client/server boundary.
- Cargo business rules (parser, plate format, destination validation, MB box math, CT-e e-mail) live in `src/lib/cargo.ts` with tests in `src/lib/cargo.test.ts`. Why: keep rules testable and out of UI.
- Normalize invoice series with the cargo helper at entry, display/copy and patch creation; never apply it to orders or return invoices. Why: default series must not overwrite an explicit series or unrelated identifiers.
- Reuse the existing plate history API for cargo history and warnings; historical cards are read-only. Why: keep database permissions and storage rules unchanged.
- Resolve a load's client by center code first, then by exact destination name for franchise clients without a center code. Why: display the registered customer code without adding or repurposing database columns.
- After liquidation succeeds, update cached loads by liquidation export ID before refetching. Why: cards must show the liquidated tone immediately without depending on realtime timing.
- Apply cargo realtime updates directly to cached loads; debounce refetches for inserts and reconnects, and do not invalidate the whole list after every optimistic update. Why: prevent request races and visible card flicker.
- Liquidated loads open the same complete modal with every write action disabled, while history and copy actions remain available. Why: liquidation ends operations, not consultation.
- Reuse cargo row realtime events for role-specific sound alerts, batch import rings and keep browser audio unlock/mute controls visible. Why: notify the other operation without new database rules or a sound flood during bulk imports.
- Keep user-facing labels, validations, toasts and e-mail copy in `src/lib/messages.ts`; edit dictionary values only and preserve their placeholders. Why: copy changes must not touch operational behavior.

- Import agenda through bounded SECURITY INVOKER RPC batches that atomically write loads, products and counters; retain row realtime events. Why: avoid per-load network waterfalls and partial product saves without changing access rules.

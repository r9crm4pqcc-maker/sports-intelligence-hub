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

## Imported Life Code app
- Pages from the imported app live in src/life and src/imported-pages; each TanStack route file just renders one page. Why: keeps the original UI untouched.
- src/lib/wouter.tsx is a shim mapping the old Link/useLocation/useSearch API onto TanStack Router. Why: imported pages keep their navigation calls without a second router.
- The app shell renders inside ClientOnly in __root. Why: imported code reads localStorage during render.
- ESPN/FanDuel and RotoWire feeds go through server routes under src/routes/api/sports-data. Why: browser cannot call those hosts directly (CORS).
- tsconfig strict extras (noUncheckedIndexedAccess, exactOptionalPropertyTypes, etc.) are off. Why: imported code was written without them.
- Sports picks resolve the first primary tier by signal presence, never counts or weights; conflicting primary signals are a pass and seasoning cannot decide. Why: order alone governs the sports system.
- runVotes is the sole active sports scorer; Full Decode is display-only and legacy Story blending is disabled. Why: retired factors must not re-enter picks through summaries, props or replay.
- Uploaded knowledge documents are applied as app logic, not stored as article pages. Why: the user wants the knowledge active, not a reading library.
- Planet transits come from astronomy-engine in src/lib/transits.ts (sidereal = tropical − Lahiri ayanamsa) and are display-only in the Western/Vedic "sky right now" cards; sports decode excludes them. Why: adds the requested transits without moving scored picks.
- src/lib/nfl-season-2026.json holds exact app-captured NFL inputs with the user's own picks as labels; retain the labels independently of the scorer. Why: the user's picks are the ground truth for NFL reading.

## Category and research architecture
- Persist the sports desk in IndexedDB with serialized writes and migrate its legacy localStorage key only after a committed save; guard the fallback and report save failures. Why: growing snapshots must not exceed localStorage quota or erase prior saves.
- Keep Chart category panels in the imported chart page and date-cycle content in its own route; legacy chart URLs remain available so saved links do not break.
- Sports dates remain ISO internally; use the shared US date conversion and input components at presentation boundaries so date parsing and scoring stay timezone-independent.
- Missing sports facts are researched through an authenticated server function, cached per user in Cloud with RLS, and applied only after explicit user verification to empty fields before manual overrides so human corrections always win.
- Sports research carries sourced identities into the birthday extraction pass without approving them; sports cards keep detailed decode and market context collapsed to prioritize one clear pick. Why: missing names must not prevent exact-date research or overwhelm the match board.
- Research jobs run serially in the browser while the match board remains interactive; each fact requires a searched source URL and verbatim evidence, and unknown historical starters are never guessed.
- Soccer gear activation is stored per signed-in user in Cloud; use Suspense Query reads and RLS-scoped browser mutations to prevent access to another user's entries.
- Gemstone timing uses a pure rules module and live Lahiri transits with the documented natal rising; never infer test success or clearance from a date alone. Why: source-defined restrictions and user-recorded test progress remain explicit.
- Date-type presentation derives from readDay tones through a shared formatter, without goal scoring. Why: the timing calendar and today's labels must use the same existing classification rules.
- Sports people edits and approvals use authenticated Cloud documents with owner-only RLS, account-scoped local recovery and serialized debounced writes; manual edits remain higher priority than researched facts. Why: cross-device persistence must not mix users or overwrite corrections.
- Western sign readings live in a shared browser-safe panel used by Western Chart, while life-path career stays in Life Path. Why: personal interpretations must not be duplicated in lookup categories.
- Batch-ingest final scoreboard winners into account-scoped feedback, preserving manual settled corrections and original pregame forecasts; reviews never tune or change the fixed order. Why: concurrent cards must not lose outcomes or turn retrospective reads into forward accuracy.
- Trading learning reads completed Nasdaq stock/ETF sessions and Coinbase UTC crypto sessions, fits shared compatibility parts, stores weights and first forecasts per user, and excludes partial sessions and late observations from forward accuracy. Why: measured results stay separate from replay fit; index proxies and crypto benchmarks are disclosed.

- Sports signals use stable kept-rule IDs and ordered resolution across boards and props; legacy weight overrides are inert. Why: removed factors and tuning cannot re-enter predictions.
- Sports first-letter and first-vowel readings share a browser-safe ordinal digit-reduction helper across scorer and Full Decode; no full-name totals enter sports. Why: display and last-layer seasoning must use the same method.

- The sports desk pick is runCascade in src/lib/sports-cascade.ts over a runVotes result; it always names a side, lower tiers never reverse a higher one, and simulateCascade's winner must equal the pick. Why: the user's final spec forbids passes and simulator mismatches.
- Pattern memory is seeded per league from stored finished games, replayed walk-forward, and only counts games dated before the game being read. Why: a result must never grade itself.

- The user's 144 reported codes live in src/lib/sports-reported-codes.json and are display-only on match cards; calendar-day jersey mirror and lucky-number-day sit last inside the seasoning tier. Why: reported counts overlap pattern memory and single-day observations must not outrank the fixed order.

- The sports catalog's saved records live in memory and persist to IndexedDB via src/lib/catalog-storage.ts; the legacy localStorage key is read once and removed only after a committed write, and saves never throw into render. Why: feed-ingested rosters outgrow the localStorage quota and a failed save blanked the dashboard.

- Account-owned lucky-number and solar settings overlay the catalog at read time and must never be persisted into the shared device catalog; fixed hierarchy and completed-game forecasts stay intact. Why: one account’s overrides must not affect another account.
- Touchdown evidence uses only completed team games strictly before kickoff and separates descriptive frequencies/Poisson illustrations from decode ordering; missing or ambiguous player identities remain unknown. Why: retrospective evidence is not calibrated forward accuracy.
- The strict player board (src/lib/strict-props.ts) only filters and orders Player Props; it never feeds runVotes or the cascade. Why: prop ranking must not move game picks.

# Writing the team manuals' explanations

The team manuals (docs/manuals/*.pdf) show every screen of DentaCarve with numbered
buttons. The numbers and labels come from captures; the words come from
`tools/howto/src/manual/content/*.ts` (shape: `ManualContent` in `../types.ts`).

## Inputs
- Captured screens: `tools/howto/.work/manual/<audience>/screens-web.json` (and
  `screens-app.json` for the phone app). Each screen: `id`, `title`, `section`,
  `at` (path), `ctas` (numbered buttons with `label`, `kind`, `repeats`).
- Screenshots: same folder, `web-<id>.jpg` / `app-<id>.jpg` — look at them (Read tool).
- What a button really does: the source code (web: `apps/web/src/app/(customer|designer|admin)/…`,
  `apps/web/src/components/…`; phone: `apps/mobile/src/screens/…`, `apps/mobile/src/components/…`;
  server side effects: `apps/api/src/modules/…`).
- Plain-language wording to reuse: the help centre guides
  `apps/web/src/content/help/en/{dentist,designer,admin}.ts`.

## Style (the reader is a non-technical team member)
- Very simple English, short sentences, "you". One sentence per button is usually enough; two at most.
- Say what happens when you press it, including anything important that follows:
  who gets notified, money or credits taken, "cannot be undone", "asks you to confirm first".
- No technical words (no API, endpoint, status code, webhook, JSON, database, S3, OTP → say "one-time code").
- Screen `purpose`: 1–3 sentences on what the screen is for. `reach`: how to get there in words.
- `tips`: 0–3 short practical tips per screen, only when useful.
- `sections`: one short paragraph per section name used by the captured screens.
- Never invent behaviour. If the code does not make it clear, describe what the screen shows.
- No real people's names, phone numbers or emails; demo names on screenshots are fine but don't repeat them.
  Do not quote money amounts or expense figures from the screenshots.

## Keys
- `screens` is keyed by the screen id from the JSON (e.g. `web-case-in-design`, `app-home`).
  A long phone screen continues as `app-home--2`, `--3`: those use the `app-home` entry, so
  that entry's `ctas` must also cover the buttons on the continued pages.
- `ctas` is keyed by the button label exactly as in the JSON. For labels with a changing
  part (case numbers, names, counts like "Customer (1)"), use a prefix ending in `*`:
  `"Customer (*"`, `"Account menu for*"`, `"DC-*"`. First match wins: exact key, then prefixes.
- `common` holds buttons seen on many screens (side menu, header, help, language). Screen
  entries override `common`.
- `to`: the screen id a button opens, when that screen is in the captured list (any id
  from the same audience's JSON files). It draws the arrows on the flow maps. Leave it out
  for buttons that stay on the same screen (filters, fields, switches) or open a
  dialog/system sheet.

## Check your work
```
export PATH="$HOME/.local/bin:$PATH"; cd tools/howto
npx tsc --noEmit -p .
pnpm manual:pdf <audience>   # prints how many buttons still have no explanation
```
`tools/howto/.work/manual/<audience>/missing.json` lists them per screen. Finish at 0 for your screens.
Only edit your own content file. Do not run the capture scripts, do not click anything in
the app or website, and do not change the database.

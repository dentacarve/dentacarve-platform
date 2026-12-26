# DentaCarve: project context for Claude

Read this first. It is loaded automatically in every session. Setup and commands: @README.md.
Branches, deploys and undo: @RELEASING.md.

Business context, decisions and current status are private and are not in this public repository:
@docs/TEAM-CONTEXT.md
If that file is missing, ask the person you work with to get the "team context" folder from the founder. Do not
guess at business decisions.

## What it is

Remote dental CAD design. A dentist uploads a scan, a designer returns the restoration, the dentist reviews it
in 3D, asks for changes or approves, pays, and downloads the print-ready file. All in one app.

What the product promises, and what features are judged by:

1. One app for the whole job: upload, review, final file, payment.
2. Two-way chat with the designer, inside the case.
3. Open 24/7.
4. Turnaround in 2–10 hours instead of 2–3 days. Turnaround time drives the price.

Three roles: **customer** (dentist, clinic, lab), **designer**, **admin**. The phone app comes first; the website
has the same features and stays in step. A feature is finished when it works in both, unless agreed otherwise.

## Where things are

| Path                      | What                                                                                                           |
| ------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `apps/api`                | NestJS, Prisma, Postgres. One folder per area in `src/modules`. Serves `/v1`                                   |
| `apps/mobile`             | Bare React Native 0.85 with Expo modules, iOS and Android. Customer app plus the admin area (`src/admin`)      |
| `apps/web`                | Next.js 16: public site, `(customer)`, `(designer)` and `(admin)` areas. The browser only talks to `/api/bff`  |
| `packages/shared`         | Zod schemas, money, pricing, workflow, teeth, settings registry, seeds. Request and response shapes start here |
| `packages/api-client`     | The typed client used by app and website. Never call the API with raw `fetch`                                  |
| `packages/design-tokens`  | The only source of colours, type and spacing                                                                   |
| `packages/gateway-routes` | List of API routes, generated                                                                                  |
| `workers/python`          | 3D preview, watermark and scan processing                                                                      |
| `apps/mobile/docs`        | Push and store submission guides                                                                               |

Case path (statuses are data, in `packages/shared/src/seed/workflow.ts`): draft → submitted → checks → assigned →
in design → quality control → preview ready → (changes requested → in design again) → approved → payment → files
released → completed.

## Rules

**Product**

- **Everything configurable is data.** Prices, plans, turnaround tiers, case types, workflow, permissions, limits and
  switches are edited in Admin. Code holds only the defaults (`packages/shared`: settings registry and `seed/`).
- **Final files are released only after approval and payment.** Never weaken this gate.
- **Designers get no admin features** and see only their own cases.
- **Chat is for the case only.** Contact details are filtered, admins can read every thread, and users can report a message.
- **Money** is integer minor units plus a currency code. Credits are hundredths, percentages are basis points.
- **Sign-in** only after the server itself has checked the one-time code.

**Look**

- One theme everywhere: app, website, admin, PDFs, emails. White pages, mint surfaces, teal actions, deep teal
  headings, a little mustard, Hind font (Inter for Russian). Use the roles in `@dd/design-tokens`; no new colours or fonts.
- The name is written **DentaCarve**, with nothing after it.

**Languages**

- English, Arabic (right to left), French and Russian. New text needs all four, in the app
  (`apps/mobile/src/i18n/locales`), the website (`apps/web/src/lib/i18n/messages`) and notification templates
  (`apps/api/src/modules/notifications/templates.i18n.ts`).

**Database**

- Change it with `pnpm db:migrate`, never `db push`. Add first, remove in a later release (see RELEASING.md).
- No constant polling: the database sleeps to save money, and a cost check fails the build if a job wakes it more often.

**This repository is public**

- Never commit keys, passwords, tokens, personal emails or phone numbers, partner names, costs, internal papers, or
  real patient scans. Not in code, comments, tests, screenshots or commit messages.
- `docs/`, `reports/`, `research_notes/`, `design/`, `.secrets/` and `sample-data/real-cases/` are git-ignored. Keep
  it that way. Check the staged diff before every commit.
- Real keys go in `.env` files or the hosting settings, never in chat with an AI.

## Working on it

Only the owner (GitHub account `dentacarve`) can push or merge into `main` and `development`; GitHub refuses anyone
else. Everyone else works on their own branch, which is reviewed before it is merged.

1. Start from the newest code: `git checkout development && git pull`, then `git checkout -b yourname/what-it-is`.
2. Make the change with tests beside it. Next.js 16 differs from older versions: read `apps/web/AGENTS.md` first.
3. Check: `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm test`. Run API tests as `CI=true pnpm --filter @dd/api test`.
   Added or changed an API route? Run `pnpm --filter @dd/api gateway:routes` and commit the result.
4. Try it in the real app or website, not only in tests.
5. Push your branch and open a pull request into `development`: what changed, why, what was tested, what was not.
   The checks run by themselves. Fix review comments on the same branch.
6. The owner merges it. That deploys **staging** by itself; try it there.
7. Going live is `pnpm promote "what is in it"`, owner only. **It changes the live site and sends the update to real
   phones, so it happens only when the founder says yes.**

If a push is refused, never look for a way around it: push your own branch instead.

Ask a person before you: go live, submit to a store, raise an app update to more phones, change live data, send
messages or posts to real people, spend money, or delete something you did not create.

|         | Website                | API                        |
| ------- | ---------------------- | -------------------------- |
| Local   | localhost:3000         | localhost:4000             |
| Staging | staging.dentacarve.com | api-staging.dentacarve.com |
| Live    | dentacarve.com         | api.dentacarve.com         |

No keys are needed to work locally: SMS, email, push, storage and payments have stand-ins, and sample logins are in
the README. To be signed in as two people at once, open the second one on `http://clinic.localhost:3000`.

## Talking to the team

Plain words and short answers. When a decision is needed, offer a few choices with a recommended one. Say what was
tested and what was not.

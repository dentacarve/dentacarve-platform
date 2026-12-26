# Releasing DentaCarve

Two shared branches, two environments. A push to either one deploys.

**Only the owner (the `dentacarve` account) can push or merge into `main` and `development`.** GitHub enforces it.
Everyone else works on their own branch, and the owner reviews it before merging.

| Branch        | Goes to                                            | Phone app                                                      |
| ------------- | -------------------------------------------------- | -------------------------------------------------------------- |
| `development` | staging.dentacarve.com, api-staging.dentacarve.com | TestFlight / Play internal testing builds, updates as a draft  |
| `main`        | dentacarve.com, api.dentacarve.com                 | App Store / Google Play builds, updates to 20% of phones first |

## Working on your own branch

```bash
git checkout development && git pull
git checkout -b yourname/what-it-is
# work, commit
git push -u origin yourname/what-it-is
```

1. On GitHub, open a pull request **into `development`**. Say what changed and what you tested. The checks run by themselves.
2. The owner reviews it. Push fixes to the same branch.
3. When it is approved and the checks are green, the owner merges it. That deploys staging.
4. After a look at staging, the owner runs `pnpm promote`, which puts it live.

While your branch is open, take in new work with `git fetch && git merge origin/development`. Start the next task on
a new branch.

## Everyday use

"Push to `development`" below means: merge a reviewed pull request, or, for the owner, push.

| You changed                                    | Do this                                                                                                            |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Website, API or worker                         | Push to `development`. Try it on staging. Then `pnpm promote "what is in it"`.                                     |
| The database                                   | The same. Migrations run by themselves before the new code goes live.                                              |
| Phone app, JavaScript only                     | The same. Phones get it as an update, no store review. On live it starts at 20%: raise it in Admin → App releases. |
| Phone app, native code or a new native package | Push to `development`: test builds start by themselves. For the stores, see "Store builds".                        |

A push goes through these steps, and stops at the first one that fails:

1. **Checks**: types, lint, tests, website build, database cost, and migration safety when the database changed.
2. **Database**: new migrations, then new settings. Prices, plans, turnaround times and permissions edited in Admin are never overwritten.
3. **Deploy**: only the parts that changed since the last successful deploy.
4. **Are they answering?** The API (with its database) and the website are called.
5. **Phone app update**, when app code changed and no native code did.

`pnpm promote` refuses if staging is not green, or if live would differ from what was tested on staging.

## Store builds

Actions → _iOS native build_ / _Android native build_ → Run workflow.

| Branch        | Track                     | Result                                                                                                      |
| ------------- | ------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `development` | `testflight` / `internal` | Test build that talks to staging                                                                            |
| `main`        | `appstore` / `production` | Live build. iOS: also in TestFlight, then submit it in App Store Connect. Android: a draft in Play Console. |

- **Version number:** set it once, then build both platforms with bump = `none`. Bumping in both gives the
  two apps different versions. `node apps/mobile/scripts/version.js 1.0.1`, commit, push, promote.
- After a build, a robot saves the new _fingerprint_ on a branch named `release-record/…` and shows a link in the run.
  The owner merges it into the branch the build came from. App updates only go to phones whose native code matches it,
  so **until it is merged, that build gets no app updates**.
- When the store approves the build, tick **Latest build is live** in Admin → App releases.
- Google accepts automatic uploads only after the first build was uploaded by hand in Play Console. Until the
  app has been approved once, set the repository variable `PLAY_INTERNAL_STATUS` to `draft`.
- A new iOS capability has to be ticked at developer.apple.com → Identifiers first.

## App updates from this computer

Until the GitHub secrets are set, updates can be sent without them:

```bash
bash scripts/ota.sh publish production 20 "What changed"
```

It stops by itself when the app code is not the same as `main` on GitHub or when a new store build is
needed. After every store build, run `bash scripts/ota.sh baseline production` and commit the result.
GitHub's own records are `apps/mobile/fingerprints/production.<ios|android>.fingerprint`. Its values differ
from this computer's: when a store build is made here, copy the `current=` value from the log of GitHub's
"App update (OTA)" run for the same code. Staging has no record, so GitHub skips its app updates.

## Undo

| What                 | How                                                             |
| -------------------- | --------------------------------------------------------------- |
| Website, API, worker | Vercel → the project → Deployments → the previous one → Promote |
| Code                 | `git revert <commit>` on `development`, then promote            |
| Phone app update     | Admin → App releases → Roll back                                |
| Store build          | Cannot be recalled; ship a newer one                            |
| Database             | Migrations only go forward. Restore from Neon if data was lost. |

## Rules

- Only the owner pushes to `main` and `development`. Everyone else: own branch, pull request, review.
- Never write a skip-ci token in a commit message, not even in a sentence about it: GitHub then skips every
  check and deploy.
- Migrations add first and remove in a later release, because the old code runs until the new one is live. One
  that deletes or renames needs a line in its file: `-- allow-destructive: <reason>`.
- A job that wakes the database more often fails the cost check until `.github/db-cost-baseline.json` is raised
  in the same commit.

## Setting it up (once)

```bash
gh auth login --hostname github.com --git-protocol ssh --skip-ssh-key --web
bash scripts/setup-github.sh
```

It creates the two GitHub Environments, stores the keys and switches deploys on. Run
`bash scripts/setup-github.sh apple` or `android` later to add only those.

Then record the store builds already uploaded, once per platform, so updates can reach them: Actions →
_Post native release_ → Run workflow on `main` with channel `production` and that build number.

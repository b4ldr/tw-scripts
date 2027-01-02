# Releases and script approval

Tribal Wars only allows scripts that the game has approved, and each new version needs approval again. So there are two channels:

- **Latest:** GitHub Pages publishes `main` on every merge at `js/scripts/<id>/<id>.js`. This is bleeding edge: it is never submitted for approval.
- **Stable:** a release freezes one version of one script at `stable/<id>/<id>-<version>.js`, a URL whose content never changes. That file is what you submit. The fixed URL `stable/<id>/<id>.js` is the one to give players: it serves the approved version, or the newest release while none is approved, so a player's quickbar link never has to change.

Each script is released and approved on its own, under its own version from `versions.json`. Only the scripts in `js/scripts/` are released. Each one bundles the shared code it uses, so the optional `js/shared/tribal-wars.js` is never submitted. `approvals.json` records the last approved version of each script.

## Using a script in Tribal Wars

Every script has three URLs on the site. Put one in a quickbar link (**Settings → Quickbar → Add link**, with the code as the target URL):

```
javascript:$.getScript('https://b4ldr.github.io/tw-scripts/<path>');
```

| `<path>` | Serves | Use it for |
| --- | --- | --- |
| `js/scripts/<id>/<id>.js` | the latest build of `main`, changes on every merge | testing |
| `stable/<id>/<id>-<version>.js` | one release, never changes | the approval submission |
| `stable/<id>/<id>.js` | the approved version, or the newest release while none is approved; the URL never changes | players |

For example, for players: `javascript:$.getScript('https://b4ldr.github.io/tw-scripts/stable/nukes-to-clear/nukes-to-clear.js');`. For the submission of 0.1.7: `javascript:$.getScript('https://b4ldr.github.io/tw-scripts/stable/nukes-to-clear/nukes-to-clear-0.1.7.js');`. The landing page's **Copy** button gives the fixed stable URL by default, and its label shows which version it serves now; the **Bleeding edge** toggle above the list switches every code to the latest one. Each approval issue holds the versioned quickbar code of its release.

## Making a release

A change gets a **release candidate** version, `x.y.z_rcN` (`npm run bump`: 0.1.17 → 0.1.18_rc1, the next change 0.1.18_rc2). Candidates are never released: once merged they are only on the bleeding-edge link (`js/scripts/<id>/<id>.js`), which is where you test them in the game.

To release, once a candidate works, turn it into a release on a branch and merge that pull request:

```sh
npm run bump -- --release relic-planner      # 0.1.18_rc2 -> 0.1.18 (several: relic-planner,farm-shaper)
npm run bump -- --release                    # every script (and the shared bundle) at a candidate
```

It changes only the version, never the code: it refuses if the sources changed since the last bump, so the release is exactly the candidate you tested. Every push to `main` that changes `versions.json` runs the **Release** workflow, which releases each script at an `x.y.z` version that has no release yet. Candidates, and scripts whose version did not change, are skipped.

To run it by hand, for example after a failed run, use **Actions → Release → Run workflow** on `main`. Leave **Script ids** empty for every script with an unreleased version, or name some, for example `farm-shaper,relic-planner`. From a terminal: `gh workflow run release.yml -f scripts=farm-shaper`.

For each script, the workflow:

1. runs the tests and builds the script.
2. creates the tag and GitHub Release `<id>-v<version>` (for example `farm-shaper-v0.5.5`), with the built file `<id>-<version>.js` (not minified) attached. The release notes are the submission text.
3. opens an issue `Approve <Script> <version>`, labelled `script-approval`, with the text to submit: name, version, stable script URL and quickbar code, source link at the tag, description, where it runs, whether it changes game state, how to use it, and the commits since the last approved version. It closes the issue of any older release of the same script as superseded.
4. redeploys Pages, which adds every release under `stable/`.

A version is released once: running the workflow again skips scripts whose current version already has a release, or is a candidate. To release a change: `npm run bump`, merge and test the candidate, then `npm run bump -- --release <id>` and merge that.

## Submitting it (unverified)

According to [InnoGames support](https://support.innogames.com/kb/TribalWars/en_DK/6023), you submit a script, or a new version of one, in-game on the beta server **zz1**. The game then reviews it for legality, security and the game rules. These steps have not been checked against the live form yet. Correct them here after the first submission.

1. Check the issue's script URL loads and its first line reads `// Version: <version>`. Pages can take a few minutes to deploy.
2. Log in to zz1, open its script submission page and fill in the form from the issue. Attach the file from the release if the form asks for one.

## Recording an approval

1. Add the **`approved`** label to the script's issue.
2. The **Script approval** workflow opens a pull request, `Record approval of <id> <version>`, that adds that version, its commit and today's date to `approvals.json`.
3. Merge it. Pages redeploys, so `stable/<id>/<id>.js` serves that version (and keeps serving it until a newer version is approved, even if newer ones are released), and the workflow closes the issue.

## One-time repository setup

- **Settings → Actions → General → Workflow permissions:** tick **Allow GitHub Actions to create and approve pull requests**. Without it, the `approved` label step fails.
- The Release workflow creates the `script-approval` and `approved` labels itself.
- Pull requests opened by a workflow do not trigger other workflows, so the tests do not run on them. They change only `approvals.json`, and the tests run again after the merge.

## Running it locally

```sh
npm run approval                                  # writes _approval/ (gitignored) for each script whose version is not approved
npm run approval -- farm-shaper,relic-planner     # the same for the scripts named
npm run approval -- --list                        # <id> <version> <tag> for every script at a release version (not a candidate)
npm run approval -- --mark farm-shaper            # records farm-shaper's current version, at HEAD, as approved
npm run approval -- --mark farm-shaper@0.5.5@abc1234,relic-planner   # a given version and commit; several at once
```

`_approval/` holds `pending.json`, `summary.md`, and for each script `<id>/<id>-<version>.js` and `<id>/submission.md`. Commit `approvals.json` through a pull request, as for any other change.

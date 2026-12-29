# Script approval

Tribal Wars only allows scripts that the game has approved, and each new version needs approval again. InnoGames offers no API for this, so the submission itself is done by hand. Everything around it is automated by the **Script approval** workflow (`.github/workflows/approval.yml`).

`approvals.json` records the last approved version of each script. A script is **pending** while its version in `versions.json` differs from that. Only the scripts in `js/scripts/` need approval. Each one bundles the shared code it uses, so the optional `js/shared/tribal-wars.js` is never submitted.

## How to submit (unverified)

According to [InnoGames support](https://support.innogames.com/kb/TribalWars/en_DK/6023), you submit a script, or a new version of one, in-game on the beta server **zz1**. The game then reviews it for legality, security and the game rules. These steps have not been checked against the live form yet. Correct them here after the first submission.

1. Log in to the beta server zz1 and open its script submission page.
2. Fill in the form from the script's approval issue (see below). Each issue holds the name, version, script URL, quickbar code, source link, description, where it runs, whether it changes game state and how to use it.
3. Attach or paste the built file `<id>-<version>.js` from the workflow run's `script-approval` artifact. It is not minified.

## What is automated

On every push to `main` that changes `versions.json`, `approvals.json` or the landing-page text (and when you run the workflow by hand from the **Actions** tab), the workflow:

1. builds the scripts and writes, for each pending script, its built file and a `submission.md` in the `script-approval` artifact. It also adds a summary table to the run's page.
2. keeps one open issue per pending script, labelled `script-approval` and titled `Approve <Script> <version>`. The issue holds the submission text, the commits since the approved version and a checklist. When a newer version is published before the old one is approved, the workflow updates the issue, removes its `approved` label and adds a comment.
3. closes the issue once `approvals.json` records that version.

Once a version is approved:

1. Add the **`approved`** label to its issue.
2. The workflow opens a pull request, `Record approval of <id> <version>`, that adds that version, its commit and today's date to `approvals.json`.
3. Merge it. The next run closes the issue.

The pull request records the version named in the issue, not whatever is current on `main`. If a newer version came out in the meantime, a new issue for it stays open.

## One-time repository setup

- **Settings → Environments → github-pages → Deployment branches and tags:** add a tag rule `release-*`. The environment allows only `main` by default, so without this rule a release fails to deploy.
- **Settings → Actions → General → Workflow permissions:** tick **Allow GitHub Actions to create and approve pull requests**. Without it, the `approved` label step fails.
- The workflow creates the `script-approval` and `approved` labels itself on its first run.
- Pull requests opened by the workflow do not trigger other workflows, so the tests do not run on them. They change only `approvals.json`, and the tests run again after the merge.

## Running it locally

```sh
npm run approval                                  # writes _approval/ (gitignored): pending.json, summary.md, <id>/<id>-<version>.js, <id>/submission.md
npm run approval -- --mark farm-shaper            # records farm-shaper's current version, at HEAD, as approved
npm run approval -- --mark farm-shaper@0.5.5@abc1234,relic-planner   # a given version and commit; several at once
```

Commit `approvals.json` through a pull request, as for any other change.

## Releasing

GitHub Pages serves one build at a fixed URL, and it is deployed only from a release tag (`release-*`) on a commit in `main`. Merging to `main` therefore does not change what users run. Once the issues of the scripts you changed are closed, tag `main` and push the tag:

```sh
git tag release-2026-12-29 origin/main   # add -2, -3 for more releases the same day
git push origin release-2026-12-29
```

The **Test and publish site** workflow tests the tagged commit, refuses a tag that is not on `main`, and deploys it. Until then the script URL in a submission serves the last release, so attach the built file from the artifact when you submit.

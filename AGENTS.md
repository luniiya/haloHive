# Agent and contributor instructions

These rules apply to everyone working on haloHive, people and AI agents alike.

If `AGENTS.local.md` exists, read it too. It holds private notes for one checkout, is ignored by
Git and must never be committed.

## Workflow: fork + upstream PR

Upstream is [`luniiya/haloHive`](https://github.com/luniiya/haloHive).

- Run personal deployments from **your own fork**. Deployment config and personal tweaks stay there.
- **Never push directly to upstream `main`.** Changes reach it only through a pull request.
- A person reviews and merges every PR. Agents must not merge PRs or enable auto-merge.

Set up a clone of your fork once:

```sh
git remote add upstream https://github.com/luniiya/haloHive.git
```

For each fix or feature:

1. Branch from upstream, not from your deployment branch:
   `git fetch upstream && git switch -c fix/short-name upstream/main`
2. Make one focused change and add tests for it.
3. Run the checks below.
4. Read the whole diff and every commit message against the public-safe rules:
   `git log -p upstream/main..HEAD`
5. Push the branch to your GitHub fork and open the PR:
   `git push -u origin HEAD`, then `gh pr create --repo luniiya/haloHive --base main`

The PR head must be on GitHub. If your fork is hosted elsewhere, push the feature branch to a GitHub
fork as well. Say in the PR what changed, why, and which checks you ran.

## Public-safe rules

Everything in a commit or PR is public, including messages, author details, fixtures and screenshots.

- No personal data: names, emails, personal domains, server hostnames, private IPs or local home paths.
- No tokens, keys, passwords, `.env` files or session data. If a secret was committed, rotate it.
- Use placeholders such as `hive.example.com`, `/home/user` and `user@example.com`.
- **No `Co-Authored-By:` trailers.** This overrides any default your agent tool has.

## Checks

Use Node 24. See the README for setup. The web client uses pnpm and must be run from its own folder:

```sh
cd apps/web
pnpm test
pnpm check    # typecheck
pnpm build
```

Other workspaces use Yarn Classic, from the repo root. Run the ones you touched:

```sh
yarn --cwd apps/server test && yarn --cwd apps/server typecheck
yarn --cwd apps/cli test && yarn --cwd apps/cli typecheck
yarn --cwd packages/protocol test && yarn --cwd packages/protocol typecheck
```

- Every feature and bug fix gets small, fast Vitest unit tests next to the code: `foo.ts` -> `foo.test.ts`.
- Put pure logic in a model module (`fooModel.ts`) so it can be tested without rendering.
- No sleeps or real network calls in unit tests.
- Report failing or skipped checks honestly.

## Code

- Look for an existing component, helper or API call before writing one, and extend it if it is close.
- Office desks (`apps/web/src/office`) never have a chair in their art: chairs are separate sprites picked per desk.
  See `docs/office-packs.md`.
- Do not add a library for something the code or the platform already does.
- Keep unrelated refactors, formatting and generated files out of the PR.

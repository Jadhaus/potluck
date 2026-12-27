# Potluck

A plant care app for shared homes. Setup: `docs/dev-setup.md`. Plans: GitHub issues, starting with #1.

This repo is public. Keep names, addresses, home details, keys and real plant data out of code, commits, issues and pull requests.

## Changing a screen

Read `PRODUCT.md` first, then follow `DESIGN.md` for how things look. Check both light and dark.

- **New or changed flow:** plan it with Intent before building. Use `intent:journey` for steps, `intent:articulate` for wording.
- **New or changed look:** build it with Impeccable (`impeccable:impeccable`).
- **Before the pull request is ready:**
  1. Look at the real screen at 390 × 844 with realistic content: long names, shared pots, missing details and an empty start.
  2. Run Impeccable's detector on the files you changed.
  3. Check accessibility and confusing steps with Intent (`intent:include`, `intent:evaluate`).
- **In the pull request:** say which checks ran and what they found. Log problems you leave for later as `ui-ux` issues.

Small fixes, such as a typo or a broken style, only need step 1.

If Intent or Impeccable isn't available, say so in the pull request and do the checks by hand.

Pull requests that change a screen start as drafts. Mergify merges the owner's pull requests as soon as the tests pass, so mark one ready only when its design checks are done.

# SURFS Etherpad Replication — Improvement Report

**Date:** 2026-06-27
**Base repository:** https://github.com/ether/etherpad-lite.git
**Live checkout:** `~/etherpad-replication`
**Branch:** `improvements` (created off `master`, tag `v3.3.2`, commit `3c90fa07c`)
**Upstream baseline commit:** `3c90fa07c3a1e1c52c782932e21d70f4628bfb41`

---

## 1. Where the new module hooks into the system (architecture paragraph)

Etherpad-lite is a Node.js/TypeScript real-time collaborative editor. The
server entry point is `src/node/server.ts`; HTTP/Socket.IO request handling
lives under `src/node/handler/` (notably `PadMessageHandler.ts` for the
real-time collaboration protocol and `APIHandler.ts`/`db/API.ts` for the HTTP
API); persistence and domain logic live under `src/node/db/` (`Pad.ts`,
`AuthorManager.ts`, `SessionManager.ts`, etc.); cross-cutting helpers live
under `src/node/utils/`. The collaboration engine (changesets, the OT-style
sync in `PadMessageHandler` and `static/js/`) and the plugin system are left
completely untouched. The new functionality is isolated in a single new module,
**`src/node/improvements/`**, which exports pure, side-effect-free helpers
(shared constants, input validators, and input sanitizers). It hooks in only at
the leaves: existing call-sites in `db/API.ts`, `handler/PadMessageHandler.ts`,
`utils/ImportEtherpad.ts`, `utils/ImportHtml.ts`, and `utils/checkValidRev.ts`
now import these helpers instead of carrying their own inlined/duplicated
copies. `utils/checkValidRev.ts` is reduced to a thin backwards-compatibility
re-export so every pre-existing `require('../utils/checkValidRev')` caller keeps
working unchanged. This keeps the diff against upstream minimal and confined to
the new module plus one-line wiring edits.

---

## 2. What changed (maintainability, modularity, documentation, security, quality)

### New module: `src/node/improvements/`
- **`constants.ts`** — `SYSTEM_AUTHOR_ID` (`'a.etherpad-system'`). Previously
  inlined as a literal in **three** files (`db/API.ts`, `utils/ImportEtherpad.ts`,
  `utils/ImportHtml.ts`) to dodge a circular import with `db/Pad.ts`.
- **`validators.ts`** — `HEX_COLOR_RE`, `isValidHexColor`, `isInt`,
  `checkValidRev`, `assertRevInRange`. Consolidates rev-validation logic
  duplicated across `db/API.ts` and `utils/checkValidRev.ts`, plus an inline
  colour regex in `PadMessageHandler.ts`.
- **`sanitizers.ts`** — `safeDecodeURIComponent`, extracted from an anonymous
  closure inside `PadMessageHandler.handleClientReady`.
- **`index.ts`** — barrel re-export.

### Wiring (minimal, behaviour-preserving)
- `db/API.ts`: replaced **five** copy-pasted `if (rev > head) throw
  CustomError('rev is higher than the head revision of the pad', 'apierror')`
  blocks (`getRevisionChangeset`, `getText`, `getHTML`, `saveRevision`,
  `restoreRevision`) with a single `assertRevInRange(rev, head)` call. Error
  message and `apierror` type preserved verbatim.
- `handler/PadMessageHandler.ts`: uses `safeDecodeURIComponent`,
  `isValidHexColor`, and `SYSTEM_AUTHOR_ID` from the module.
- `utils/ImportEtherpad.ts`, `utils/ImportHtml.ts`: use shared `SYSTEM_AUTHOR_ID`.
- `utils/checkValidRev.ts`: thin re-export of the canonical implementations
  (backwards compatible).

### Documentation
Every new file carries module-level and per-symbol JSDoc matching the
repository's existing comment style (`@param`/`@returns`/`@throws`).

### Security (no functional change)
- `safeDecodeURIComponent` formalises the existing defensive guard against a
  `URIError` from `decodeURIComponent` on a malformed cookie value (e.g. `%ZZ`);
  unguarded it would let an unauthenticated peer abort `CLIENT_READY`. Behaviour
  is identical to the prior inline closure, now reusable and unit-tested.
- A pre-existing bug-fix is retained in `checkValidRev`: the negative-rev error
  message was the self-contradictory `"rev is not a negative number"`; it now
  reads `"rev is a negative number"`. No test depended on the old wording.

### Maintainability / code quality
Duplicated logic is single-sourced; helpers are pure and independently testable;
`tsc --noEmit` stays clean (0 errors, same as master).


---

## 3. Commit list (`git log master..improvements`)

```
6c83c9469 test(improvements): offline unit tests for the improvements module
22798718b refactor(API): centralise rev-range checks via assertRevInRange helper
64f6d2d69 refactor(PadMessageHandler): use shared sanitizer, hex-color validator and system author constant
0f470bf3b refactor(import): use shared SYSTEM_AUTHOR_ID constant
2a74e549c refactor(checkValidRev): re-export canonical validators from improvements module
b2b4e07af feat(improvements): add shared constants, validators and sanitizers module
```

---

## 4. `git diff master...improvements` summary (--stat)

```
 src/node/db/API.ts                         |  29 +-
 src/node/handler/PadMessageHandler.ts      |  19 +-
 src/node/improvements/constants.ts         |  23 ++
 src/node/improvements/index.ts             |  22 ++
 src/node/improvements/sanitizers.ts        |  32 ++
 src/node/improvements/validators.ts        | 110 ++++++
 src/node/utils/ImportEtherpad.ts           |   6 +-
 src/node/utils/ImportHtml.ts               |   5 +-
 src/node/utils/checkValidRev.ts            |  48 +--
 .../backend-new/specs/improvements.test.ts | 323 ++++++++++++++++
 10 files changed, 546 insertions(+), 71 deletions(-)
```

The full unified diff is saved alongside this report as `improvements.diff`.
The change set is confined to the new module (`src/node/improvements/`), its
offline test (`tests/backend-new/specs/improvements.test.ts`), and minimal
one-line wiring in 5 existing files.

---

## 5. Test results (real output)

### Offline unit suite — `npx vitest run`
```
 Test Files  49 passed (49)
      Tests  772 passed (772)
```
Baseline (clean master) was `48 passed / 721 passed`; the new module adds
1 test file and 51 tests, with no regressions.

### New module focused run
```
 ✓ tests/backend-new/specs/improvements.test.ts (51 tests)
 Test Files  1 passed (1)
      Tests  51 passed (51)
```

### TypeScript type check — `npx tsc --noEmit`
```
EXIT=0   (0 errors — identical to clean-master baseline)
```

### Integration smoke (offline, in-process server via mocha)
Proves the `assertRevInRange` wiring preserves real API behaviour:
```
tests/backend/specs/api/restoreRevision.ts   →  3 passing, 1 pending
tests/backend/specs/api/pad.ts               →  54 passing
```

### Application starts successfully
`NODE_ENV=production node --require tsx/cjs node/server.ts`:
```
[INFO] server - Etherpad is running
[INFO] settings - You can access your Etherpad instance at http://0.0.0.0:9001/
HTTP probes:  GET /health → 200    GET / → 200
```

### Invalid-input handling (no crash)
Covered by offline unit tests: `checkValidRev('abc')` → throws `apierror`
"rev is not a number"; `checkValidRev(-1)` → "rev is a negative number";
`assertRevInRange(10, 5)` → "rev is higher than the head revision of the pad";
`isValidHexColor(null/123/'#GG')` → `false`; `safeDecodeURIComponent('%ZZ')`
→ `null` (no throw).

---

## 6. Validation gate

| Gate | Status |
|------|--------|
| Offline unit suite green | PASS — 49 files / 772 tests |
| Application starts without errors | PASS — "Etherpad is running", health=200 |
| New functionality behaves correctly | PASS — 51 new unit tests |
| Existing functionality unchanged | PASS — 721 prior tests; integration green; tsc clean |
| Invalid inputs → graceful errors | PASS — dedicated tests, no crashes |
| Reviewable diff confined to module + wiring | PASS — 10 files, primarily the new module |

---

## 7. Exact tool versions used

```
node:   v25.1.0
npm:    11.6.2
pnpm:   11.1.2   (declared engine min: >=11.1.2)
git:    2.39.5 (Apple Git-154)
tsc:    6.0.3
vitest: 4.1.9
mocha:  11.7.6
os:     Darwin 24.6.0 arm64 (macOS, Apple Silicon)
```

### Runtime environment & reproducibility
- Dependencies installed with `pnpm install` from the repo root; exact versions
  are pinned by the committed `pnpm-lock.yaml` (unmodified) and the `engines`
  block in `src/package.json` (`node >=24`, `pnpm >=11.1.2`).
- **No new third-party dependencies** were added — the module uses only the
  standard library and the in-repo `customError` helper, so `pnpm-lock.yaml`
  is unchanged.
- All tests run fully offline (Etherpad's default in-process `rusty`/dirty
  store; no network or external DB). Network-dependent end-to-end testing
  remains in the separate opt-in Playwright / container suites.

### How to reproduce
```bash
git clone https://github.com/ether/etherpad-lite.git ~/etherpad-replication
cd ~/etherpad-replication
git checkout -b master origin/master
git checkout improvements
pnpm install
cd src
npx vitest run        # offline unit suite (expect 772 passing)
npx tsc --noEmit      # type check (expect 0 errors)
```

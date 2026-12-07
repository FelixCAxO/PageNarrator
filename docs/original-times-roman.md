# Original Times-Roman regular candidate

> Superseded 2026-11-13. Times is now served by the original serif family fitted to
> Adobe's standard widths; see [original standard fonts](original-standard-fonts.md).
> The candidate tooling described below was retired. This file is the historical record
> of the earlier attempt that used no metric source.

The user approved starting with the regular Times-Roman face and independently
derived metrics, preserving existing quality and leaving OmniVoice, Kokoro and
Sidon unchanged. The current font remains installed until every required gate
passes. Courier and its qualification stay unchanged.

The first candidate reuses PageNarrator's original serif geometry and draws its
advances from original outline bounds, original sidebearings and explicit
composition rules. Font programs, AFM width tables and reference measurements
are excluded from generator inputs. Reference names and widths are validation
data only. Per-character adjustment against a reference width table would
re-encode the retained data and is excluded.

The key compatibility gate is a PDF with an unembedded Times-Roman font and
no Widths array. Its positioning depends on the standard face's advances. The
candidate must preserve every existing glyph advance and resulting text/paint
positions. Explicit PDF Widths remain authoritative, including zero widths and
ToUnicode remapping; passing those cases alone cannot qualify the replacement.

Approach: freeze the original geometric metric rule before reading reference
advances, generate a regular candidate, and evaluate it without feeding oracle
values back into the generator. Retaining the old advances in a new container
would preserve positions but would retain that material. Accepting drift would
reduce compatibility. Neither is a replacement under the approved constraints.

Only after the metric gate passes will full fresh reading, resource, packaged
viewer and source-bound release checks authorize production integration. A
failed metric gate retains the current font and notices, and records the
candidate and failure without weakening the acceptance criteria.

## First feasibility result

Candidate 01 is **rejected for production**. Its geometry and metric rules were
committed at e17b8e4 and frozen before reference advances were inspected. No
reference measurements were subsequently used to change the candidate. The
machine-readable decision is in `original-times-roman-evaluation.json`.

| Check | Result |
|---|---|
| Required glyph names | All 230 present; original candidate has 244 |
| Exact default advances | 2 matched, 228 differed; gate failed |
| Widthless PDF, all 229 non-.notdef glyphs | Text preserved; selection width and 227 paint origins changed; gate failed |
| Independently authored PDF widths, including zeros | Text, selection geometry and all 229 paint origins matched |
| Chromium glyph paint | 474 reference/candidate glyph slots checked; no missing or clipped ink |
| Fresh reading, resource and packaged replacement qualification | Deferred until metric/layout compatibility passes |
| Private corpus | Unavailable; unverified |

The widthless matrix accumulates all glyphs into a single diagnostic line. Its
width changed from 1412.484 to 1287.288 points at 12 pt, with a maximum cumulative
origin shift of about 10.45 em. These are diagnostic measurements, not ordinary
document error rates. Successful paint only establishes that the outlines load
and draw; it does not establish readable typography or visual nonregression.

The geometric spacing rule provides independent proportional metrics, but those
metrics do not reproduce existing Times-Roman defaults. This rejects this
candidate; it does not prove every independent design would fail. Individual
reference widths must not be fed back as new generator constants. The regular
FoxitSerif font, the other Times faces, all routes and all provider notices stay
in place. No notice removal or release replacement is justified by this result.

Reproduce with a supported Node and the same development-only Python/PathOps
environment as the Courier generator:

```text
node tooling/scripts/freeze-times-roman-candidate.mjs artifacts/third-party/NEW_FROZEN_DIRECTORY
node tooling/scripts/probe-times-roman-candidate.mjs artifacts/third-party/NEW_FROZEN_DIRECTORY/frozen.json artifacts/third-party/NEW_EVALUATION_DIRECTORY
```

Each directory must be new. The evaluator exits 1 for the preserved metric/layout
failure. Neither command installs fonts or modifies runtime assets. Keep the
original `times-roman-independent-01` evidence: a later freeze after observing
reference widths is a reproducibility check, not a new blind candidate.

The initial evaluator trial is retained as invalid position evidence: it treated
the renderer's omitted horizontal y as undefined arithmetic and serialized a
nonfinite shift to null. The corrected evaluator follows the renderer's y=0
default, rejects malformed/nonfinite or incomplete evidence, and has regression
tests. Trials 02 and 03 confirm the same rejection with valid origin counts.

Regression verification: 107 focused tests passed, including the original
Courier assets, CFF serialization, standard metrics, substitution and PDF width
priority. Lint, strict/boundary type checks, production build and browser-engine
artifact checks passed. The built Times font is byte-identical to the retained
source; the candidate and generator are absent from production output. Historical
release hashes are unchanged. No replacement package was created or qualified.

The first whole-workspace run passed 45,780 tests and skipped four, with 14
failures confined to a newly appearing concurrent
independent speech-math test file (since retired). That work was left
untouched. A separate broad regression run excludes only that in-progress file;
it passed 45,780 tests with four skips (516 files passed, one skipped). This is
not a claim that the concurrent work passes.

A fresh read-only review of 93a350c..055f617 found no blocking defects in the
rejected feasibility result. It confirmed the failed gate, source/reference
separation, preserved evidence and unchanged runtime scope. The reviewer did
not qualify readability, resource use or a production package; those checks
remain deferred after the metric failure. It did not independently rerun the
broad suite or review concurrent speech work. Ligature advances use the same
original ink-bound rule as other unaccented glyphs; a future candidate should
add dedicated ligature regression assertions before requesting qualification.

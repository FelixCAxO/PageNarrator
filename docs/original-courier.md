# Original Courier replacement

The four shipped Courier faces now use PageNarrator's original 244-glyph CFF
family. The four Foxit Courier programs have been retired. Other font families,
compatibility tables, OCR models and the excluded speech stacks remain unchanged.

Continue the original-font work with a scalable monospaced serif design covering
all 244 existing Courier glyph names in regular, bold, oblique and bold oblique.
The original ASCII grid remains a separate research control, including the
classifier's unchanged training geometry.

The generator must use original stroke/curve designs and accent compositions.
Provider outlines, measured advances and font programs are validation inputs
only; none may become generator inputs. Courier's fixed 600-unit advance is a
design contract. Encoding names identify the existing compatibility interface.

Acceptance requires complete glyph coverage, matching advances, unchanged PDF
text/positions/selection, valid browser OpenType loading, nonempty unclipped
glyphs, and legible rendering at normal reading sizes. Rendered-text recognition
and visual review compare the candidate against the retained Courier faces;
glyph counts alone cannot qualify a production swap. Existing checks and
quality limits remain in force.

OmniVoice, Kokoro, Sidon, other PDF font families and OCR models are outside this
change. The Foxit notice remains while other retained Foxit fonts are distributed.

Reproduction uses Python 3.10+ and the development-only geometry package pinned
in tooling/scripts/lib/courier-requirements.txt. Create a virtual environment at
.cache/toolchain/courier-vector and install that requirements file, or point
PN_COURIER_PYTHON at an equivalent interpreter. Skia PathOps merges the original
construction strokes into non-overlapping CFF contours; its code and font data
are never packaged. The generator has no provider font inputs.

The generator's default installation path is guarded by a committed qualification
record bound to every generated asset hash. Development candidates use
`node tooling/scripts/build-original-courier.mjs --output-dir DIRECTORY` with an
existing PDF-data-format manifest. Installation is withheld until coverage,
rendering and fresh reading checks pass. Failed trials remain under artifacts;
their final record distinguishes first-use evaluations from consumed rechecks.

The frozen family passed 600 paired reading cases at 12, 16 and 24 pixels in
all four styles. The final 120 cases were fresh at first use. Each case requires
candidate errors no greater than the retained reference; no case-level waiver
or threshold reduction was used. The qualification record retains 110 trial
results, including the three earlier failed fresh evaluations. All 244 names,
fixed advances, browser glyph paint and required counters pass. The unchanged
retained English OCR model is a validation oracle; its output never enters the
font generator. Consumed text sets informed refinements; the final fresh set
did not inform subsequent geometry changes.

Ordinary build and import checks use Node to verify the qualified generator
source hashes, committed asset hashes and manifest entries. They do not require
Python or PDF.js. Full regeneration uses the pinned development compiler above:

    node tooling/scripts/build-original-courier.mjs
    node tooling/scripts/build-original-courier.mjs --check

The PDF asset importer skips the retired Courier programs even on a fresh
import. The final package guard requires all four original faces and their
notice, verifies their qualified bytes, and rejects the retired names and
unmodified retired programs under other filenames. Foxit's notice remains for
the six other retained fonts.

Verification completed for this change:

- 600 strict paired reading cases, including 120 fresh at first use, and 1,952
  browser glyph renders per complete probe.
- Exact decoding, advances, selectable text heights/transforms, font ascent and
  descent, and paint positions for all existing Courier names in every style.
- Full unit suite: 45,769 passed, four skipped; 514 files passed, one skipped.
- Packaged browser lane: 15 passed, including all three cached versioned public
  PDF journeys. The earlier 12-pass/three-skip checkpoint is preserved in its log. Four
  Courier cases block local fonts and verify original asset requests, worker
  startup, canvas ink and accented-text selection.
- Full lint, both type-check configurations, repository structure guard,
  production CRX/Vite build and final package scan passed.

Private fixtures remain unverified. This is a bounded Courier fallback qualification, not professional
typography certification. The original ASCII grid font and its failed model
feasibility results remain separate historical controls.

The final independent review found no critical or important issues. Review
rulings, including the cost of unavailable evidence:

- Professional typography certification and private-document compatibility are
  unverified. Existing public and deterministic checks qualify this change's
  stated scope; unseen documents may expose additional rendering differences.
- OmniVoice, Kokoro, Sidon and other font families remain outside this change.
  Their existing behavior is preserved; this work makes no new qualification
  claim about them.
- Full-suite and archive checks were pending during the read-only review.
  The implementer completed the full checks afterward; final source-bound
  packaging uses a new output directory so historical archives are preserved.

The verified binary and matching source archive were built from implementation
commit `886358e4eaaf433e4c89cef72c75e1a8e61dcc15`, in
`artifacts/third-party/courier-release-final/`. The ZIP contains 371 files,
including all five qualified Courier assets and no retired Courier programs.
The binary is 59,698,506 bytes; its SHA-256 is
`d56446562f0055b66e5a98a5561ea943d7a58a6c95464915a9f2a9ce31de4c0b`.
Both historical release ZIP hashes were verified unchanged. Subsequent changes
to this document only record the completed archive/public-fixture verification.

Deferred minor: the qualification loader's summary count comparisons should
explicitly require integers and cross-check accepted-case totals. Missing count
fields can pass those comparisons. The committed record is complete, and the
reviewer independently recomputed all 600 distances, grids and artifact/source
hashes, so this does not invalidate the installed family. A malformed future
record could lose that summary-level safeguard until it is hardened.

Note (2026-11-15): the qualification above used the retired Tesseract English data as its
reading oracle. That data and the probe scripts built on it were removed with the original
OCR models; the committed qualification record is unchanged and still gates the build.

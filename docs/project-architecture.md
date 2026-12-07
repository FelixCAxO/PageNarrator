# Architecture

PageNarrator is a Chrome extension for local webpage, selected-text, and PDF narration.

## Engineering decisions

The product problem is keeping speech, the original page, and reading position together while narration stays on the user's device. Felix Olsson's original implementation covers the extension lifecycle, extraction, highlighting, speech scheduling, ONNX execution, WebGPU kernels, and native speech/OCR/PDF engines. Pretrained models, dictionaries, fonts, and character maps are third-party data; their provenance and licenses remain separate.

- **Keep playback outside the popup.** An offscreen document owns synthesis and audio, so closing the toolbar popup preserves the read. This adds message and lifecycle boundaries, covered by popup-close, cancellation, recovery, and resume tests.
- **Ship the executable engines.** Original WebGPU and C++/WASM paths keep executable code inside the extension and make supported operators, allocations, PDF formats, and failure limits explicit. This creates a substantial numerical and compatibility maintenance cost. It does not establish parity with upstream inference or PDF libraries; comparison packages remain development tools.
- **Download model data when needed.** Revision and SHA-256 pins verify every cached or downloaded file. The extension stays smaller, at the cost of first-use downloads and separate CPU/GPU caches.
- **Bound document work.** PDF parsing, images, fonts, and compositing have resource budgets. Unsupported documents fail with an error rather than expanding work without a limit. Compatibility is narrower than a general-purpose PDF editor.

See [verification status](release-readiness.md) for current hardware, listening, and PDF coverage.

## Playback lifecycle

The toolbar popup sends controls to the extension service worker. The worker starts or reuses the offscreen reader, which owns the reading queue, synthesis, audio, and cancellation. Playback continues when the popup closes.

```mermaid
sequenceDiagram
    accTitle: Playback outlives the toolbar popup
    accDescr: The popup sends a command through the service worker to the offscreen reader. The reader continues playing after the popup closes and reports compact playback state through the service worker.
    participant Popup as Toolbar popup
    participant Worker as Extension service worker
    participant Reader as Offscreen reader
    Popup->>Worker: Start reading
    Worker->>Reader: Start or reuse reader<br/>Forward command
    Reader-->>Popup: Update open popup
    Note over Popup,Reader: Playback continues when the popup closes
    Reader-->>Worker: Playback state updates
    Note over Worker: Save compact state in session storage
    Popup->>Worker: Reopen and request current state
    Worker-->>Popup: Return compact snapshot
```

The service worker also relays tab and storage requests from the offscreen reader. The [popup](../src/popup.js), [service worker](../src/background.js), and [reader host](../src/lib/reader-engine-host.js) implement these boundaries.

## From source text to audio

The on-demand content script extracts webpage text or a selection. The extension's PDF viewer supplies selections and bounded batches of page text. Its local parser and renderer handle PDFs, with English OCR available when text extraction needs it.

```mermaid
flowchart TB
    accTitle: On-device narration pipeline
    accDescr: The webpage content script and the PDF viewer provide anchored text to the offscreen reader. Local speech workers use verified model files and return audio to the reader for playback.
    Web["Webpage content script"] -->|"Text and DOM anchors"| Queue
    PDF["PDF viewer<br/>Parser and optional OCR"] -->|"Text and page anchors"| Queue
    subgraph Device["On-device playback"]
        Queue["Offscreen reader<br/>Queue and preloading"] -->|"Text sections"| Voice["OmniVoice or Kokoro<br/>Local speech worker"]
        Voice -->|"Audio samples"| Audio["Offscreen audio output"]
        Cache["Verified local model cache"] -->|"Model files"| Voice
    end
    Registry["Hugging Face"] -.->|"Pinned model files on demand"| Cache
```

The reader sends highlight updates back to the content script or PDF viewer using source anchors. PDF scripts never execute, and webpage highlights leave the host page's layout intact. See the [reading model](reading-model.md) for extraction, scrolling, and resume behavior.

## Engines and storage

New installations select OmniVoice on devices with WebGPU and fp16. Kokoro offers ten English voices with WebGPU and a CPU / WebAssembly fallback. OmniVoice Voice Cloning uses the same playback engine and stores personal references in trusted extension storage. During active reading, switching prepares the incoming engine and audio before releasing the previous model. Both may be resident during the handoff. An idle switch releases the previous model first.

Incognito access is disabled in the manifest until reading metadata can be isolated from persistent extension storage. Kokoro workers get up to two seconds for graceful shutdown before forced termination, including after a stalled GPU operation.

Original C++ / WebAssembly and WebGPU / WGSL code handles inference, audio, OCR, PDF parsing, and codecs. JavaScript connects these engines to the browser. Models, pronunciation dictionaries, fonts, and character maps are third-party data. See the [engine reference](browser-engine.md).

`chrome.storage.session` holds popup state. Extension-local storage holds preferences and resume data, including URLs, titles, positions, and short text excerpts. Content scripts cannot access it. Voice files download on demand; narration text stays local.

## Build and checks

Vite and CRXJS build `dist/`. Checked-in binaries and source manifests allow ordinary builds without a native compiler. Build and package checks verify executable hashes, local loading, retained-data notices, version agreement, and size limits. On-demand voice weights stay out of the package.

Tests live in `tests/`. Browser and profile tests run separately. Run the gates locally. See [verification status](release-readiness.md) for the current release checks.

`npm run package` produces the extension ZIP and matching source ZIP. Both exclude credentials, private documents, cached speech weights, and local reports. See [contributing](./CONTRIBUTING.md) and [verification status](release-readiness.md).

The static site is in `website/public/`. Its separate support mailbox Worker is `website/workers/support-mailbox.js`.

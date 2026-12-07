# OmniVoice duration

OmniVoice speaks a section in exactly as many audio frames (25 per second) as it is given, so PageNarrator
must estimate that number from the text. Since 2026-11-18 the estimate in `src/tts/omnivoice/duration.js` is
PageNarrator's own, fitted to CC0 recordings. It replaces the script weights, one-second reference and
short-text boost adapted from k2-fsa/OmniVoice, which remain only in git history (commit `d050d14`).

## Rule

    frames = seconds(text) / seconds(reference text) × reference frames × generation speed / playback speed

The reference is the selected voice's own card or personal recording, so every voice keeps its own pace. A
card generated at another speed is first brought back to its speed-1 pace. Designed voices (English,
Icelandic, Slovak and three Hebrew) used to take a fixed absolute pace instead; they now follow their cards
too. Without a reference, which playback never uses, frames are `seconds(text) × 25`.

`seconds(text)` is a per-sentence intercept plus a weight per character:

| Class | Characters | Seconds |
| --- | --- | --- |
| intercept | once per section | 0.8231 |
| space | white space | 0.0598 |
| pause | other punctuation (`, . ; : ! ? —`) | 0.1363 |
| quiet | brackets, quotes, other symbols | 0.26 |
| digit | digits and signs read as words (`% ‰ & @ § # °`, currency, math) | 0.2698 |
| mark | combining marks | 0.002 |
| letters | Latin 0.0574, Cyrillic 0.06, Greek 0.0611, Arabic 0.0981, Hebrew 0.0624, Devanagari 0.1265, Thai 0.0975, Han 0.2213, Hiragana 0.0928, Katakana 0.1064, Hangul 0.1309 | |

Punctuation and space at the edges are silence outside the speech span and are not counted, except signs read
as words. An apostrophe between letters (l'homme, don't) is spelling inside a word. Format controls and the
Arabic tatweel have no weight. Letters of scripts without data borrow the mean of their writing-system
family: abjads (Syriac, Samaritan, Mandaic) the Arabic and Hebrew mean, abugidas (Bengali, Tamil, Myanmar,
Khmer and 27 others) the Devanagari and Thai mean, syllabaries (Ethiopic, Yi, Cherokee, Canadian syllabics,
Vai, Bamum) the kana mean, and every other script the Latin, Cyrillic and Greek mean.

## Data and fit

Only CC0 speech was used, and only its timing. Nothing from it is packaged.

| Source | Clips | Speakers per clip |
| --- | --- | --- |
| Common Voice 17 (`8262c16b…`), screened voice-card candidates in 28 locales | 3,837 | one |
| Common Voice 17, up to six clips from each of up to 80 speakers with at least four, per locale | 11,248 | several |
| NST Norwegian and Danish voice-card candidates | 92 | one |
| VoxPopuli transcribed speech (`42f01879…`), Czech, Finnish, Hungarian, Romanian, Slovak | 9,463 | several |

`tooling/scripts/measure-omnivoice-speech-spans.py` measures each clip from its first to its last voiced
10 ms frame (energy above both the 10th-percentile floor + 12 dB and the 99th-percentile peak − 40 dB, for at
least 30 ms). `tooling/scripts/fit-omnivoice-duration.mjs` splits speakers by SHA-256 into a fitting half
(11,916 clips) and a held-out half (12,724), and minimizes squared log error with every pool and language
weighted equally. Speakers with several clips get their own pace offset, because playback divides by a
reference of the same voice; single-clip pools keep their absolute error and so fix each script's scale.
Only complete sentences get the intercept: VoxPopuli clips are cut from running speech. The script writes the
weights into `duration.js` and scores held-out pairs; [the report](omnivoice-duration-fit.json) holds every
number below.

## Held-out results

Mean absolute log error of predicted against measured frames (0.1 ≈ 10 %), with bias (positive = too long):

| Pairs | Count | New | Retired rule |
| --- | --- | --- | --- |
| Same speaker, complete sentences (playback case) | 4,669 | **0.201**, +1.6 % | 0.224, +7.2 % |
| … under 1.5 s | 366 | **0.321** | 0.405 |
| … 1.5–2.5 s | 1,004 | 0.203 | **0.182** |
| … 2.5–4 s | 1,630 | **0.192** | 0.220 |
| … 4–6 s | 1,220 | **0.187** | 0.218 |
| … 6 s and longer | 449 | **0.176**, −6.0 % | 0.202, +3.3 % |
| Different speakers, same language | 1,940 | **0.262** | 0.279 |
| Same speaker, VoxPopuli segments | 4,906 | 0.157 | **0.133** |
| No reference, complete sentences | 7,706 | **0.214**, +3.3 % | 0.248, −13.7 % |

VoxPopuli segments do worse because the rule adds the per-sentence intercept, which segments cut from running
speech do not have; playback sections are whole sentences. Digits (306 pairs) and punctuation-heavy targets
(1,764) are mostly VoxPopuli and follow the same pattern.

Before the multi-clip Common Voice speakers were added, four simpler fits were scored on the same held-out
VoxPopuli pairs (retired rule 0.133): intercept with pace offsets 0.153; no intercept with offsets 0.128, but
script scales then have no anchor (absolute error 1.68); neither 0.130 (absolute 0.190); intercept without
offsets 0.160 (absolute 0.159). None of them saw complete same-speaker sentences, the playback case.

With a card-like reference, each held-out speaker's longest text, the new rule gives one- to four-word lines
more time than speakers take:

| Target | Pairs | New | Retired rule |
| --- | --- | --- | --- |
| under 1.5 s | 429 | **0.350**, +38.8 % | 0.366, +43.9 % |
| 1.5–2.5 s | 1,196 | 0.199, +10.6 % | **0.146**, +1.4 % |
| 2.5–4 s | 1,701 | **0.177**, −1.2 % | 0.206, −9.9 % |
| 4 s and longer | 1,343 | **0.176**, −8.6 % | 0.213, −13.5 % |

## Audio check

`tooling/scripts/compare-omnivoice-duration-audio.mjs` synthesized the same 372 requests with the retired rule
(a worktree at `d050d14`) and the new one, headless with WebGPU: 31 catalog languages (all but Icelandic, which
has too few held-out sentences), the first female and male voice of each, and per voice two short sentences,
two medium ones and two three-sentence passages from held-out Common Voice, NST and VoxPopuli transcripts
(English and Swedish: six original sentences). Seeds and settings are identical; only the target length
differs. `tooling/scripts/score-omnivoice-duration-audio.py` transcribed every clip with Whisper large-v3-turbo
(CTranslate2 int8) and measured its speech span.

| | Retired rule | New |
| --- | --- | --- |
| Mean character error | 0.068 | 0.066 |
| Clips over 10 % error | 58 | 59 |
| Median pace, short / medium / long (characters per second) | 13.3 / 13.8 / 13.0 | 11.7 / 13.2 / 13.6 |

Median target length against the retired rule: short ×1.14, medium ×1.07, three-sentence passages ×0.95.
Paired by request, 42 clips were more than 2 points better and 38 worse. The largest regressions are
recognizer artifacts on one- to three-word lines ("Cinquenta?" transcribed as "50", one Cantonese character).
Finnish, Thai and Greek improved by 5–7 points, from one or two short clips the retired rule garbled;
Portuguese worsened by 9 points through the "50" transcription. No other language moved more than 2.5
points. Cantonese, Chinese, Hebrew and Japanese error stays high in both arms (script variants and spelling in
the recognizer).

## Limits

- No human listening; the naturalness review is waived for 1.0.6.
- Lines of one to four words (1.5–2.5 s) now get about 10 % more time than speakers take, against about 1 %
  before, so they sound slower; whole sentences and passages are timed more closely than before.
- Hebrew (57 clips), Icelandic (12) and Norwegian (78) have little data, and Swedish and English none; the Latin
  weight covers them.
- Digits are timed from VoxPopuli only (five languages); signs read as words have no data and take a digit's
  time.
- Common Voice is read speech by volunteers. The fit follows their pace within each voice, not a narrator's.
- Spans depend on the energy detector; breaths and noise at the edges can lengthen them.
- Sentences longer than about ten seconds are rare in the data; very long sections run a few percent short.

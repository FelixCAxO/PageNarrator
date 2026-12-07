# Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later
"""Transcribe the clips from compare-omnivoice-duration-audio.mjs and compare the two arms.

Automatic intelligibility (Whisper character error) and pace only; not a listening review.
"""
import argparse
import importlib.util
import json
import statistics
import unicodedata
from pathlib import Path

import soundfile
from faster_whisper import WhisperModel

spec = importlib.util.spec_from_file_location('spans', Path(__file__).with_name('measure-omnivoice-speech-spans.py'))
spans = importlib.util.module_from_spec(spec)
spec.loader.exec_module(spans)
# OmniVoice language IDs that Whisper names differently.
WHISPER = {'arb': 'ar'}


def characters(text):
    return [c for c in unicodedata.normalize('NFKC', text).casefold() if unicodedata.category(c)[0] in 'LMN']


def edit_distance(expected, actual):
    row = list(range(len(actual) + 1))
    for i, left in enumerate(expected, 1):
        new = [i]
        for j, right in enumerate(actual, 1):
            new.append(min(new[-1] + 1, row[j] + 1, row[j - 1] + (left != right)))
        row = new
    return row[-1]


def summary(clips):
    cer = [clip['cer'] for clip in clips]
    return {'clips': len(clips), 'meanCer': round(statistics.fmean(cer), 4), 'medianCer': round(statistics.median(cer), 4),
            'over10Percent': sum(value > 0.1 for value in cer),
            'medianCharsPerSecond': round(statistics.median(clip['charsPerSecond'] for clip in clips), 2)}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--clips', type=Path, required=True)
    parser.add_argument('--asr-model', type=Path, required=True)
    parser.add_argument('--device', default='cuda')
    parser.add_argument('--output', type=Path, required=True)
    args = parser.parse_args()
    clips = json.loads((args.clips / 'clips.json').read_text(encoding='utf-8'))['clips']
    if args.device == 'cuda':
        # CTranslate2 needs cuBLAS 12 and cuDNN 9; importing a CUDA build of PyTorch puts its copies on the DLL path.
        import torch  # noqa: F401
    model = WhisperModel(str(args.asr_model), device=args.device, compute_type='int8_float16' if args.device == 'cuda' else 'int8')
    for clip in clips:
        path = args.clips / f"{clip['id']}.{clip['arm']}.wav"
        segments, _ = model.transcribe(str(path), language=WHISPER.get(clip['lang'], clip['lang']), beam_size=5,
                                       condition_on_previous_text=False)
        clip['transcript'] = ''.join(segment.text for segment in segments).strip()
        expected = characters(clip['text'])
        clip['cer'] = edit_distance(expected, characters(clip['transcript'])) / max(1, len(expected))
        pcm, rate = soundfile.read(path, dtype='float32')
        clip['speechSeconds'] = spans.speech_span(pcm, rate) or len(pcm) / rate
        clip['charsPerSecond'] = len(expected) / clip['speechSeconds']
    arms = {arm: [clip for clip in clips if clip['arm'] == arm] for arm in ('baseline', 'candidate')}
    pairs = [(base, next(clip for clip in arms['candidate'] if clip['id'] == base['id'])) for base in arms['baseline']]
    report = {
        'asrModel': args.asr_model.name,
        'arms': {arm: {'all': summary(sample), **{kind: summary([c for c in sample if c['kind'] == kind]) for kind in ('short', 'medium', 'long')},
                       **{f'lang.{lang}': summary([c for c in sample if c['lang'] == lang]) for lang in sorted({c['lang'] for c in sample})}}
                 for arm, sample in arms.items()},
        'paired': {
            'candidateBetter': sum(cand['cer'] < base['cer'] - 0.02 for base, cand in pairs),
            'candidateWorse': sum(cand['cer'] > base['cer'] + 0.02 for base, cand in pairs),
            'meanCerChange': round(statistics.fmean(cand['cer'] - base['cer'] for base, cand in pairs), 4),
            'medianFrameRatio': {kind: round(statistics.median(cand['frames'] / base['frames'] for base, cand in pairs if base['kind'] == kind), 3)
                                 for kind in ('short', 'medium', 'long')},
        },
        'clips': clips,
    }
    args.output.write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(json.dumps({key: report[key] for key in ('paired',)}, indent=2))
    for arm in arms:
        print(arm, json.dumps({key: report['arms'][arm][key] for key in ('all', 'short', 'medium', 'long')}))


if __name__ == '__main__':
    main()

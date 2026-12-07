# Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later
"""Measure the speech span of CC0 recordings for fitting OmniVoice's duration estimate.

Reads the screened Common Voice 17 and NST candidates (24 kHz WAV beside candidates.json), every
VoxPopuli test/validation row (CC0 transcribed speech in parquet) and, from the downloaded Common Voice 17
archives, up to six clips from each of up to 80 speakers per locale who recorded at least four. Writes one JSON
line per clip with its transcript, speaker and the time from the first to the last voiced 10 ms frame.
"""
import argparse
import csv
import hashlib
import io
import json
import tarfile
from pathlib import Path

import numpy as np
import pyarrow.parquet as pq
import soundfile

# Common Voice locales as OmniVoice language IDs; zh-HK sentences are Cantonese.
LOCALES = {'ar': 'arb', 'zh-CN': 'zh', 'zh-HK': 'yue'}


def speech_span(pcm, rate):
    """Seconds from the first to the last voiced frame, or None when speech and noise are not separable."""
    hop = rate // 100
    if pcm.ndim > 1:
        pcm = pcm.mean(axis=1)
    count = len(pcm) // hop - 1
    if count < 10:
        return None
    frames = np.lib.stride_tricks.sliding_window_view(pcm[:(count + 1) * hop], 2 * hop)[::hop][:count]
    level = 10 * np.log10(np.mean(frames.astype(np.float64) ** 2, axis=1) + 1e-12)
    floor, peak = np.percentile(level, 10), np.percentile(level, 99)
    if peak - floor < 15:
        return None
    voiced = level > max(floor + 12, peak - 40)
    # Three consecutive voiced frames (30 ms) mark speech; shorter bursts are clicks.
    runs = np.convolve(voiced.astype(np.int8), np.ones(3, dtype=np.int8), 'valid') == 3
    hits = np.flatnonzero(runs)
    return None if not len(hits) else (hits[-1] + 3 - hits[0]) * hop / rate


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--candidates', type=Path, required=True, help='Folder holding cv17/, nst-no/ and nst-da/ candidate pools')
    parser.add_argument('--voxpopuli', type=Path, required=True, help='Folder holding <lang>/*.parquet VoxPopuli files')
    parser.add_argument('--common-voice', type=Path, required=True, help='fsicoli/common_voice_17_0 folder with transcript/ and audio/')
    parser.add_argument('--output', type=Path, required=True)
    args = parser.parse_args()
    rows, skipped = [], 0
    for pool in ('cv17', 'nst-no', 'nst-da'):
        for listing in sorted((args.candidates / pool).glob('*/candidates.json')):
            for clip in json.loads(listing.read_text(encoding='utf-8')):
                if clip['source']['license'] != 'CC0-1.0':
                    raise ValueError(f"{clip['id']} is not CC0")
                pcm, rate = soundfile.read(listing.parent / f"{clip['id']}.wav", dtype='float32')
                span = speech_span(pcm, rate)
                if span is None:
                    skipped += 1
                    continue
                rows.append({'id': clip['id'], 'pool': pool, 'lang': clip['lang'], 'speaker': clip['source']['readerId'],
                             'text': clip['text'], 'span': round(span, 3), 'total': round(len(pcm) / rate, 3)})
    for parquet in sorted(args.voxpopuli.glob('*/*.parquet')):
        table = pq.read_table(parquet, columns=['audio_id', 'audio', 'raw_text', 'speaker_id'])
        for audio_id, audio, text, speaker in zip(*(table.column(name).to_pylist() for name in ('audio_id', 'audio', 'raw_text', 'speaker_id'))):
            if not text or not text.strip():
                continue
            pcm, rate = soundfile.read(io.BytesIO(audio['bytes']), dtype='float32')
            span = speech_span(pcm, rate)
            if span is None:
                skipped += 1
                continue
            rows.append({'id': f'vp-{audio_id}', 'pool': 'voxpopuli', 'lang': parquet.parent.name, 'speaker': f'vp-{speaker}',
                         'text': text.strip(), 'span': round(span, 3), 'total': round(len(pcm) / rate, 3)})
    seen = {clip['source']['originalFile'] for pool in ('cv17',) for listing in (args.candidates / pool).glob('*/candidates.json')
            for clip in json.loads(listing.read_text(encoding='utf-8'))}
    digest = lambda value: hashlib.sha256(value.encode()).hexdigest()
    csv.field_size_limit(1 << 30)
    for transcripts in sorted((args.common_voice / 'transcript').iterdir()):
        locale = transcripts.name
        speakers = {}
        for split in sorted(path.name for path in (args.common_voice / 'audio' / locale).iterdir()):
            with open(transcripts / f'{split}.tsv', encoding='utf-8', newline='') as handle:
                for clip in csv.DictReader(handle, delimiter='\t', quoting=csv.QUOTE_NONE):
                    if clip['path'] not in seen and clip['sentence'].strip():
                        speakers.setdefault(clip['client_id'], []).append((split, clip))
        chosen = sorted((client for client, clips in speakers.items() if len(clips) >= 4), key=digest)[:80]
        wanted = {clip['path']: (split, client, clip) for client in chosen
                  for split, clip in sorted(speakers[client], key=lambda item: digest(item[1]['path']))[:6]}
        for archive in sorted((args.common_voice / 'audio' / locale).glob('*/*.tar')):
            with tarfile.open(archive) as tar:
                for member in tar:
                    name = member.name.rsplit('/', 1)[-1]
                    if name not in wanted:
                        continue
                    split, client, clip = wanted.pop(name)
                    pcm, rate = soundfile.read(io.BytesIO(tar.extractfile(member).read()), dtype='float32')
                    span = speech_span(pcm, rate)
                    if span is None:
                        skipped += 1
                        continue
                    rows.append({'id': f'cv17s-{name}', 'pool': 'cv17-speakers', 'lang': LOCALES.get(locale, locale),
                                 'speaker': f"cv17-{client[:16]}", 'text': clip['sentence'].strip(), 'span': round(span, 3),
                                 'total': round(len(pcm) / rate, 3)})
        print(json.dumps({'locale': locale, 'speakers': len(chosen), 'missing': len(wanted)}), flush=True)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(''.join(json.dumps(row, ensure_ascii=False) + '\n' for row in rows), encoding='utf-8')
    print(json.dumps({'clips': len(rows), 'skipped': skipped, 'output': str(args.output)}))


if __name__ == '__main__':
    main()

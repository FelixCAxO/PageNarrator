# Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later
"""Original English line recognizer: synthetic data, model, training and comparison.

Training images are rendered here from PageNarrator's own text (repository docs)
with fonts installed on this machine plus the original PageNarrator fonts. No
pretrained weights, third-party datasets or teacher outputs are inputs. The
retained recognizer is opened only by `compare`, for evaluation.

  python tooling/ocr-training/recognizer.py train   --out artifacts/ocr-training/NEW_RUN [--minutes 20]
  python tooling/ocr-training/recognizer.py compare --run artifacts/ocr-training/RUN
  python tooling/ocr-training/recognizer.py export  --run artifacts/ocr-training/RUN
"""
import argparse, glob, hashlib, io, json, os, random, re, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pathlib import Path
import numpy as np
import torch, torch.nn as nn, torch.nn.functional as F
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[2]
HEIGHT = 48
# Index 0 is the CTC blank, as the engine's decoder expects.
CHARS = [chr(c) for c in range(32, 127)] + list('\u2018\u2019\u201c\u201d\u2013\u2014\u2022\u2026\u00a3\u20ac\u00b0\u00a9\u00ae\u00a7\u00e9')
ALPHABET = [''] + CHARS
INDEX = {ch: i for i, ch in enumerate(ALPHABET)}


def corpus_words():
    """Words from the repository's own prose."""
    words = []
    for path in sorted(glob.glob(str(ROOT / 'docs' / '**' / '*.md'), recursive=True)) + [str(ROOT / 'README.md')]:
        text = Path(path).read_text(encoding='utf-8', errors='ignore')
        words += [w for w in re.split(r'\s+', text) if w and all(ch in INDEX for ch in w) and len(w) < 24]
    if len(words) < 5000:
        raise RuntimeError('Training text is unexpectedly small')
    return words


def font_files():
    """Usable text fonts, split deterministically into train and unseen evaluation families."""
    own = sorted(glob.glob(str(ROOT / 'engines/vendor/pdf-data/standard_fonts/PageNarrator*.ttf')))
    system = sorted(glob.glob(os.path.join(os.environ.get('WINDIR', 'C:/Windows'), 'Fonts', '*.ttf')))
    usable = []
    for path in own + system:
        try:
            font = ImageFont.truetype(path, 32)
            # Skip symbol and non-Latin fonts: the probe letters must have distinct, non-empty shapes.
            boxes = [font.getmask(ch).getbbox() for ch in 'aGq7?']
            if all(boxes) and len({bytes(font.getmask(ch)) for ch in 'aegR'}) == 4 and font.getlength('abc') > 20:
                usable.append(path)
        except OSError:
            pass
    if len(usable) < 20:
        raise RuntimeError(f'Only {len(usable)} usable fonts found')
    def held(path):  # by family prefix, so all weights of a held-out family stay unseen
        family = re.sub(r'(bd|bi|i|z|b|l|li|sb|sl|-.*)?\.ttf$', '', os.path.basename(path).lower())
        return int(hashlib.sha256(family.encode()).hexdigest(), 16) % 5 == 0
    return [p for p in usable if not held(p)], [p for p in usable if held(p) and p not in own]


def random_text(rng, words):
    kind = rng.random()
    if kind < .12:  # digits and punctuation, which prose under-represents
        return ''.join(rng.choice('0123456789' * 3 + '.,:;-/()$%#&+=*@!?"\'[]') for _ in range(rng.randint(3, 22))).strip() or '0'
    if kind < .2:
        return ''.join(rng.choice(CHARS) for _ in range(rng.randint(2, 18))).strip() or 'a'
    parts = [rng.choice(words) for _ in range(rng.randint(1, 9))]
    style = rng.random()
    if style < .08: parts = [p.upper() for p in parts]
    elif style < .2: parts = [p.capitalize() for p in parts]
    return ' '.join(parts)[:70]


def render(rng, text, font_path, clean=False):
    """One line as a 48-pixel-high RGB array in [-1, 1], shape [3, 48, W]."""
    size = rng.randint(28, 64)
    font = ImageFont.truetype(font_path, size)
    left, top, right, bottom = font.getbbox(text)
    asc, desc = font.getmetrics()
    pad_x = rng.randint(2, 10)
    pad_top, pad_bottom = (rng.randint(0, size // 6), rng.randint(0, size // 6)) if not clean else (2, 2)
    origin = 0
    if not clean and rng.random() < .5 and bottom - top > 6:
        # Frame by the ink instead of the font's line box: the pipeline's crops range from roomy to
        # glyphs filling the height or slightly cut, so margins run from -4% to 40% of the ink height.
        ink = bottom - top
        above, below = (round(ink * rng.choice([rng.uniform(-.04, .1), rng.uniform(0, .4)])) for _ in range(2))
        origin, pad_top, pad_bottom = top - above, 0, 0
        asc, desc = ink + above + below, 0
    width, height = max(8, right - left + 2 * pad_x), max(8, asc + desc + pad_top + pad_bottom)
    dark = rng.random() < .08 and not clean
    bg, fg = (rng.randint(0, 70), rng.randint(170, 255)) if dark else (rng.randint(185, 255), rng.randint(0, 90))
    if clean: bg, fg = 255, 0
    image = Image.new('L', (width, height), bg)
    ImageDraw.Draw(image).text((pad_x - left, pad_top - origin), text, font=font, fill=fg)
    if not clean:
        if rng.random() < .35: image = image.rotate(rng.uniform(-1.5, 1.5), resample=Image.BILINEAR, fillcolor=bg)
        if rng.random() < .25:  # slant, as in italics the fonts do not have
            k = rng.uniform(-.25, .25); image = image.transform(image.size, Image.AFFINE, (1, k, -k * height / 2, 0, 1, 0), resample=Image.BILINEAR, fillcolor=bg)
        weight = rng.random()  # heavier or lighter strokes than the font's own
        if weight < .12: image = image.filter(ImageFilter.MinFilter(3) if not dark else ImageFilter.MaxFilter(3))
        elif weight < .2 and size >= 40: image = image.filter(ImageFilter.MaxFilter(3) if not dark else ImageFilter.MinFilter(3))
        if rng.random() < .25:  # low-resolution scan
            f = rng.uniform(.4, .75); image = image.resize((max(4, int(width * f)), max(4, int(height * f))), Image.BILINEAR).resize((width, height), Image.BILINEAR)
        if rng.random() < .5: image = image.filter(ImageFilter.GaussianBlur(rng.uniform(.2, 1.4)))
    out_w = max(16, min(1200, round(width * HEIGHT / height * (1 if clean else rng.uniform(.85, 1.15)))))
    image = image.resize((out_w, HEIGHT), Image.BILINEAR)
    if not clean and rng.random() < .3:
        buffer = io.BytesIO(); image.save(buffer, 'JPEG', quality=rng.randint(25, 80)); image = Image.open(buffer)
    pixels = np.asarray(image, dtype=np.float32)
    if not clean and rng.random() < .6: pixels = pixels + np.random.normal(0, rng.uniform(1, 12), pixels.shape)
    pixels = np.clip(pixels, 0, 255) / 127.5 - 1
    return np.repeat(pixels[None], 3, 0).astype(np.float32)


class Lines(torch.utils.data.IterableDataset):
    def __init__(self, fonts, words, seed): self.fonts, self.words, self.seed = fonts, words, seed
    def __iter__(self):
        info = torch.utils.data.get_worker_info()
        rng = random.Random(self.seed + (info.id if info else 0) * 7919)
        np.random.seed(rng.randint(0, 2 ** 31 - 1))
        while True:
            text = random_text(rng, self.words)
            try: yield render(rng, text, rng.choice(self.fonts)), text
            except Exception: continue


def collate(batch):
    width = max(image.shape[2] for image, _ in batch)
    width = (width + 3) // 4 * 4
    x = torch.zeros(len(batch), 3, HEIGHT, width)  # the pipeline pads narrower lines of a batch with zero (mid-grey)
    for i, (image, _) in enumerate(batch): x[i, :, :, :image.shape[2]] = torch.from_numpy(image)
    targets = [torch.tensor([INDEX[ch] for ch in text]) for _, text in batch]
    return x, torch.cat(targets), torch.tensor([len(t) for t in targets]), torch.tensor([(image.shape[2] + 3) // 4 for image, _ in batch]), [t for _, t in batch]


def block(cin, cout, pool=None):
    layers = [nn.Conv2d(cin, cout, 3, padding=1, bias=False), nn.BatchNorm2d(cout), nn.ReLU(inplace=True)]
    return nn.Sequential(*layers, *( [nn.MaxPool2d(pool)] if pool else [] ))


class Recognizer(nn.Module):
    """Convolution-only CTC recognizer: [B,3,48,W] -> [B, W/4, classes]. No recurrent layers, so it exports to plain Conv/Relu/MaxPool/Add."""
    def __init__(self, classes=len(ALPHABET), width=256):
        super().__init__()
        self.features = nn.Sequential(block(3, 48, 2), block(48, 96, 2), block(96, 160), block(160, 160, (2, 1)), block(160, width), block(width, width, (2, 1)),
                                      nn.Conv2d(width, width, (3, 1), bias=False), nn.BatchNorm2d(width), nn.ReLU(inplace=True))
        self.context = nn.ModuleList([nn.Sequential(nn.Conv2d(width, width, (1, 7), padding=(0, 3 * d), dilation=(1, d), bias=False), nn.BatchNorm2d(width), nn.ReLU(inplace=True)) for d in (1, 2, 4, 1)])
        self.head = nn.Conv2d(width, classes, 1)
    def forward(self, x):
        y = self.features(x)
        for layer in self.context: y = y + layer(y)
        return self.head(y).squeeze(2).transpose(1, 2)


def load(run, device='cpu'):
    """The trained model of a run directory, in eval mode."""
    model = Recognizer(width=json.loads((run / 'run.json').read_text()).get('width', 256))
    model.load_state_dict(torch.load(run / 'recognizer.pt', map_location=device)); return model.to(device).eval()


def greedy(logits, lengths=None):
    out = []
    for i, row in enumerate(logits.argmax(-1).tolist()):
        row = row[:lengths[i]] if lengths is not None else row
        text, previous = [], 0
        for label in row:
            if label and label != previous: text.append(ALPHABET[label])
            previous = label
        out.append(''.join(text))
    return out


def distance(a, b):
    previous = list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        current = [i]
        for j, cb in enumerate(b, 1): current.append(min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + (ca != cb)))
        previous = current
    return previous[-1]


def train(args):
    out = Path(args.out); out.mkdir(parents=True, exist_ok=False)
    words, (train_fonts, held_fonts) = corpus_words(), font_files()
    print(f'{len(words)} words, {len(train_fonts)} training fonts, {len(held_fonts)} unseen fonts', flush=True)
    device = 'cuda'
    model = Recognizer(width=args.width).to(device).to(memory_format=torch.channels_last)
    steps_total = args.steps
    optimizer = torch.optim.AdamW(model.parameters(), lr=2e-3, weight_decay=1e-4)
    schedule = torch.optim.lr_scheduler.OneCycleLR(optimizer, max_lr=2e-3, total_steps=steps_total, pct_start=.05)
    loader = torch.utils.data.DataLoader(Lines(train_fonts, words, args.seed), batch_size=96, num_workers=12, collate_fn=collate, persistent_workers=True, prefetch_factor=4)
    scaler, started, log = torch.amp.GradScaler('cuda'), time.time(), []
    model.train()
    for step, (x, targets, target_lengths, input_lengths, _) in enumerate(loader, 1):
        x = x.to(device, non_blocking=True).to(memory_format=torch.channels_last)
        with torch.autocast('cuda', dtype=torch.bfloat16):
            logits = model(x)
        loss = F.ctc_loss(logits.float().log_softmax(-1).transpose(0, 1), targets, input_lengths, target_lengths, zero_infinity=True)
        optimizer.zero_grad(set_to_none=True); scaler.scale(loss).backward(); scaler.unscale_(optimizer)
        nn.utils.clip_grad_norm_(model.parameters(), 5); scaler.step(optimizer); scaler.update(); schedule.step()
        if step % 500 == 0:
            log.append({'step': step, 'loss': round(loss.item(), 4), 'minutes': round((time.time() - started) / 60, 2)}); print(log[-1], flush=True)
        if step >= steps_total: break
    torch.save(model.state_dict(), out / 'recognizer.pt')
    (out / 'run.json').write_text(json.dumps({'alphabet': ALPHABET, 'width': args.width, 'steps': steps_total, 'seed': args.seed, 'trainingFonts': [os.path.basename(p) for p in train_fonts],
        'unseenFonts': [os.path.basename(p) for p in held_fonts], 'words': len(words), 'parameters': sum(p.numel() for p in model.parameters()), 'log': log,
        'inputs': 'Repository prose and locally rendered fonts only; no pretrained weights, datasets or teacher outputs.'}, indent=1))
    print('saved', out, flush=True)


def compare(args):
    """Character error rate of the new model and the retained recognizer on the same lines in fonts neither training run saw."""
    import onnxruntime as ort
    run = Path(args.run); words, (_, held_fonts) = corpus_words(), font_files()
    model = load(run, 'cuda')
    retained = ort.InferenceSession(str(Path(args.retained) / 'small-rec.onnx'), providers=['CPUExecutionProvider'])
    old_alphabet = json.loads((Path(args.retained) / 'small-rec-alphabet.json').read_text(encoding='utf-8'))
    def old_decode(labels):
        text, previous = [], 0
        for label in labels:
            if label and label != previous: text.append(old_alphabet[label])
            previous = label
        return ''.join(text)
    rng, report = random.Random(20261114), {}
    for name, clean in (('clean', True), ('degraded', False)):
        totals = {'characters': 0, 'new': 0, 'retained': 0, 'lines': 0, 'newExact': 0, 'retainedExact': 0}; samples = []; fonts = {}
        for _ in range(args.lines):
            text = random_text(rng, words)
            if rng.random() < .5: text = ' '.join(rng.choice(words) for _ in range(rng.randint(2, 8)))[:70]
            font = rng.choice(held_fonts)
            try: image = render(rng, text, font, clean)
            except Exception: continue
            pad = (-image.shape[2]) % 4
            x = np.pad(image, ((0, 0), (0, 0), (0, pad)), constant_values=1)[None]
            with torch.no_grad(): new = greedy(model(torch.from_numpy(x).cuda()))[0]
            old = old_decode(retained.run(['ocr_labels'], {'x': x})[0][0].tolist())
            squash = lambda s: re.sub(r'\s+', ' ', s).strip()
            truth, new, old = squash(text), squash(new), squash(old)
            totals['characters'] += len(truth); totals['new'] += distance(new, truth); totals['retained'] += distance(old, truth)
            totals['lines'] += 1; totals['newExact'] += new == truth; totals['retainedExact'] += old == truth
            per = fonts.setdefault(os.path.basename(font), [0, 0, 0]); per[0] += len(truth); per[1] += distance(new, truth); per[2] += distance(old, truth)
            if len(samples) < 8 and new != truth: samples.append({'truth': truth, 'new': new, 'retained': old})
        report[name] = {**totals, 'newCer': round(totals['new'] / totals['characters'], 4), 'retainedCer': round(totals['retained'] / totals['characters'], 4), 'newMisses': samples,
                        'fonts': {name: {'newCer': round(n / c, 4), 'retainedCer': round(o / c, 4)} for name, (c, n, o) in sorted(fonts.items())}}
        print(name, {k: v for k, v in report[name].items() if k not in ('newMisses', 'fonts')}, flush=True)
    (run / 'compare.json').write_text(json.dumps(report, indent=1, ensure_ascii=False), encoding='utf-8')


def export(args):
    """Record the inference graph (batch normalization folded) for build-original-ocr-model.mjs, plus the alphabet file."""
    from graph import Graph
    run = Path(args.run); model = load(run)
    # Training images are grey (equal channels). Fold a luminance conversion into the first convolution so coloured text is read by its brightness.
    first = model.features[0][0]
    with torch.no_grad(): first.weight.copy_(first.weight.sum(1, keepdim=True) * torch.tensor([.299, .587, .114]).view(1, 3, 1, 1))
    # The pipeline expects the space as the last class; training had it second. Reorder the output classes.
    order = [i for i, ch in enumerate(ALPHABET) if ch != ' '] + [INDEX[' ']]
    with torch.no_grad(): model.head.weight.copy_(model.head.weight[order].clone()); model.head.bias.copy_(model.head.bias[order].clone())
    g, x = Graph(), 'x'
    for item in list(model.features)[:6]:
        x = g.conv(x, item[0], item[1], relu=True)
        if len(item) > 3:
            pool = item[3].kernel_size; pool = [pool, pool] if isinstance(pool, int) else list(pool)
            x = g.node('MaxPool', [x], {'kernel_shape': pool, 'strides': pool})
    x = g.conv(x, model.features[6], model.features[7], relu=True)
    for layer in model.context: x = g.node('Add', [x, g.conv(x, layer[0], layer[1], relu=True)])
    x = g.conv(x, model.head)
    x = g.node('Squeeze', [x, g.ints([2])])
    x = g.node('Transpose', [x], {'perm': [0, 2, 1]})
    p = g.node('Softmax', [x], {'axis': 2})
    g.node('ArgMax', [p], {'axis': 2, 'keepdims': 0}, 'ocr_labels')
    g.node('ReduceMax', [p], {'axes': [2], 'keepdims': 0}, 'ocr_scores')
    g.node('Gather', [p, g.ints([len(ALPHABET) - 1], dims=[])], {'axis': 2}, 'ocr_spaces')
    steps = ['batch', 'steps']
    g.save(run, 'recognizer', [{'name': 'x', 'shape': ['batch', 3, HEIGHT, 'width']}],
           [{'name': 'ocr_labels', 'type': 'int64', 'shape': steps}, {'name': 'ocr_scores', 'shape': steps}, {'name': 'ocr_spaces', 'shape': steps}])
    (run / 'recognizer-alphabet.json').write_text(json.dumps([ALPHABET[i] for i in order], ensure_ascii=False), encoding='utf-8')
    print('exported', len(g.nodes), 'nodes,', len(g.blob), 'bytes')

if __name__ == '__main__':
    parser = argparse.ArgumentParser(); sub = parser.add_subparsers(dest='command', required=True)
    t = sub.add_parser('train'); t.add_argument('--out', required=True); t.add_argument('--steps', type=int, default=30000); t.add_argument('--seed', type=int, default=1); t.add_argument('--width', type=int, default=256)
    c = sub.add_parser('compare'); c.add_argument('--run', required=True); c.add_argument('--lines', type=int, default=1500); c.add_argument('--retained', default='artifacts/ocr-training/retained', help='directory holding the retired recognizer, for evaluation only')
    e = sub.add_parser('export'); e.add_argument('--run', required=True)
    args = parser.parse_args()
    {'train': train, 'compare': compare, 'export': export}[args.command](args)

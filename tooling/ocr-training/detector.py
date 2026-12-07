# Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later
"""Original text-line detector: synthetic pages, model, training and export.

Pages are rendered from repository prose in locally installed fonts and the
original PageNarrator fonts. The target for each line is its x-height band
(top of lowercase letters to baseline, a little inside the ink horizontally);
the OCR pipeline's crop padding recovers ascenders and descenders. No
pretrained weights, datasets or teacher outputs are inputs.

  python tooling/ocr-training/detector.py train  --out artifacts/ocr-training/NEW_DET [--steps 30000]
  python tooling/ocr-training/detector.py export --run artifacts/ocr-training/DET
"""
import argparse, json, math, os, random, sys, time
from pathlib import Path
import numpy as np
import torch, torch.nn as nn, torch.nn.functional as F
from PIL import Image, ImageDraw, ImageFilter, ImageFont
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from recognizer import corpus_words, font_files

MEAN, STD = np.array([.485, .456, .406], np.float32), np.array([.229, .224, .225], np.float32)
SIZE = 512


def page(rng, words, fonts, size=SIZE):
    """One synthetic page region: RGB uint8 image and float target mask, both size x size."""
    paper = rng.randint(200, 255)
    image = Image.new('L', (size, size), paper)
    mask = Image.new('L', (size, size), 0)
    draw, target = ImageDraw.Draw(image), ImageDraw.Draw(mask)
    # Distractors that are not text: rules, frames, filled blocks, dots.
    for _ in range(rng.randint(0, 4)):
        kind, x0, y0 = rng.random(), rng.randint(0, size), rng.randint(0, size)
        ink = rng.randint(0, 140)
        if kind < .35: draw.line((x0, y0, x0 + rng.randint(40, size), y0), fill=ink, width=rng.randint(1, 3))
        elif kind < .55: draw.line((x0, y0, x0, y0 + rng.randint(40, size)), fill=ink, width=rng.randint(1, 3))
        elif kind < .75: draw.rectangle((x0, y0, x0 + rng.randint(20, 200), y0 + rng.randint(20, 200)), outline=ink, width=rng.randint(1, 3))
        elif kind < .9: draw.rectangle((x0, y0, x0 + rng.randint(20, 160), y0 + rng.randint(20, 160)), fill=rng.randint(60, 230))
        else: draw.ellipse((x0, y0, x0 + rng.randint(3, 12), y0 + rng.randint(3, 12)), fill=ink)
    columns = rng.choice([1, 1, 1, 2, 2, 3])
    gutter = rng.randint(18, 60)
    width = (size - gutter * (columns + 1)) // columns
    for column in range(columns):
        left = gutter + column * (width + gutter) + rng.randint(-8, 8)
        y = rng.randint(-20, 40)
        while y < size:
            # Body text mostly; headings and display text up to a quarter of the page height now and then.
            font_size = rng.choice([rng.randint(6, 12), rng.randint(9, 20), rng.randint(9, 20), rng.randint(14, 40), rng.randint(14, 40), rng.randint(36, 130)])
            font = ImageFont.truetype(rng.choice(fonts), font_size)
            spacing = font_size * rng.uniform(1.15, 1.9)
            ink = rng.randint(0, 110) if paper > 160 else rng.randint(200, 255)
            for _ in range(rng.randint(1, 14)):
                line, limit = [], width * rng.choice([1, 1, 1, .6, .3])
                while True:
                    word = rng.choice(words)
                    if font.getlength(' '.join(line + [word])) > limit: break
                    line.append(word)
                    if rng.random() < .03: break
                text = ' '.join(line)
                if not text: break
                x = left + (rng.randint(0, font_size * 3) if rng.random() < .15 else 0)
                draw.text((x, y), text, font=font, fill=ink)
                ink_box = draw.textbbox((x, y), text, font=font)
                x_box = draw.textbbox((x, y), 'x', font=font)
                ascent, _ = font.getmetrics()
                top, bottom = x_box[1], y + ascent  # top of lowercase letters, baseline
                inset = (bottom - top) * .15
                if ink_box[2] - ink_box[0] > 2 * inset and bottom > top:
                    target.rectangle((ink_box[0] + inset, top + (bottom - top) * .08, ink_box[2] - inset, bottom - (bottom - top) * .05), fill=255)
                y += spacing
                if y > size: break
            y += rng.uniform(0, 3) * font_size
    # Mostly level or slightly skewed; a quarter tilted like a hand-held photo, which must still split into lines.
    roll = rng.random()
    angle = rng.uniform(-3, 3) if roll < .4 else rng.uniform(-15, 15) if roll < .65 else 0
    if angle:
        image = image.rotate(angle, resample=Image.BILINEAR, fillcolor=paper)
        mask = mask.rotate(angle, resample=Image.BILINEAR, fillcolor=0)
    if rng.random() < .5: image = image.filter(ImageFilter.GaussianBlur(rng.uniform(.2, 1.1)))
    pixels = np.asarray(image, np.float32)
    if rng.random() < .3:  # uneven lighting
        ramp = np.linspace(rng.uniform(-40, 0), rng.uniform(0, 30), size, dtype=np.float32)
        pixels = pixels + (ramp[None, :] if rng.random() < .5 else ramp[:, None])
    pixels = pixels + np.random.normal(0, rng.uniform(0, 10), pixels.shape)
    tint = np.array([rng.uniform(.94, 1.02) for _ in range(3)], np.float32)
    rgb = np.clip(pixels[..., None] * tint, 0, 255).astype(np.uint8)
    return rgb, (np.asarray(mask, np.float32) / 255 > .5).astype(np.float32)


class Pages(torch.utils.data.IterableDataset):
    def __init__(self, fonts, words, seed): self.fonts, self.words, self.seed = fonts, words, seed
    def __iter__(self):
        info = torch.utils.data.get_worker_info()
        rng = random.Random(self.seed + (info.id if info else 0) * 7919)
        np.random.seed(rng.randint(0, 2 ** 31 - 1))
        while True:
            try: rgb, mask = page(rng, self.words, self.fonts)
            except OSError: continue
            x = ((rgb.astype(np.float32) / 255 - MEAN) / STD).transpose(2, 0, 1)
            yield torch.from_numpy(np.ascontiguousarray(x)), torch.from_numpy(mask)[None]


def block(cin, cout):
    return nn.Sequential(nn.Conv2d(cin, cout, 3, padding=1, bias=False), nn.BatchNorm2d(cout), nn.ReLU(inplace=True),
                         nn.Conv2d(cout, cout, 3, padding=1, bias=False), nn.BatchNorm2d(cout), nn.ReLU(inplace=True))


class Detector(nn.Module):
    """Small U-Net: [B,3,H,W] (H, W multiples of 32) -> per-pixel text probability [B,1,H,W]."""
    widths = (16, 32, 48, 64, 96, 128)
    def __init__(self):
        super().__init__()
        w = self.widths
        self.down = nn.ModuleList([block(3, w[0])] + [block(w[i], w[i + 1]) for i in range(5)])
        self.up = nn.ModuleList([nn.ConvTranspose2d(w[i + 1], w[i], 2, stride=2) for i in range(5)])
        self.merge = nn.ModuleList([block(2 * w[i], w[i]) for i in range(5)])
        self.head = nn.Conv2d(w[0], 1, 1)
    def forward(self, x):
        skips = []
        for i, layer in enumerate(self.down):
            x = layer(F.max_pool2d(x, 2) if i else x); skips.append(x)
        for i in reversed(range(5)):
            x = self.merge[i](torch.cat([skips[i], self.up[i](x)], 1))
        return self.head(x)


def train(args):
    out = Path(args.out); out.mkdir(parents=True, exist_ok=False)
    # Markdown tokens such as --- and | draw as rules, not words.
    words, (train_fonts, held_fonts) = [w for w in corpus_words() if any(ch.isalnum() for ch in w)], font_files()
    model = Detector().cuda().to(memory_format=torch.channels_last)
    optimizer = torch.optim.AdamW(model.parameters(), lr=2e-3, weight_decay=1e-4)
    schedule = torch.optim.lr_scheduler.OneCycleLR(optimizer, max_lr=2e-3, total_steps=args.steps, pct_start=.05)
    loader = torch.utils.data.DataLoader(Pages(train_fonts, words, args.seed), batch_size=16, num_workers=14, persistent_workers=True, prefetch_factor=4)
    started, log = time.time(), []
    for step, (x, y) in enumerate(loader, 1):
        x, y = x.cuda(non_blocking=True).to(memory_format=torch.channels_last), y.cuda(non_blocking=True)
        with torch.autocast('cuda', dtype=torch.bfloat16): logits = model(x)
        logits = logits.float(); p = torch.sigmoid(logits)
        dice = 1 - (2 * (p * y).sum((1, 2, 3)) + 1) / (p.sum((1, 2, 3)) + y.sum((1, 2, 3)) + 1)
        loss = F.binary_cross_entropy_with_logits(logits, y) + dice.mean()
        optimizer.zero_grad(set_to_none=True); loss.backward(); nn.utils.clip_grad_norm_(model.parameters(), 5); optimizer.step(); schedule.step()
        if step % 500 == 0:
            log.append({'step': step, 'loss': round(loss.item(), 4), 'minutes': round((time.time() - started) / 60, 2)}); print(log[-1], flush=True)
        if step >= args.steps: break
    torch.save(model.state_dict(), out / 'detector.pt')
    (out / 'run.json').write_text(json.dumps({'steps': args.steps, 'seed': args.seed, 'trainingFonts': [os.path.basename(p) for p in train_fonts],
        'unseenFonts': [os.path.basename(p) for p in held_fonts], 'parameters': sum(p.numel() for p in model.parameters()), 'log': log,
        'target': 'x-height band of each rendered line', 'inputs': 'Repository prose and locally rendered fonts only; no pretrained weights, datasets or teacher outputs.'}, indent=1))
    print('saved', out, flush=True)


def export(args):
    from graph import Graph
    run = Path(args.run); model = Detector(); model.load_state_dict(torch.load(run / 'detector.pt', map_location='cpu')); model.eval()
    g, x, skips = Graph(), 'x', []
    for i, layer in enumerate(model.down):
        if i: x = g.node('MaxPool', [x], {'kernel_shape': [2, 2], 'strides': [2, 2]})
        x = g.conv(g.conv(x, layer[0], layer[1], relu=True), layer[3], layer[4], relu=True); skips.append(x)
    for i in reversed(range(5)):
        x = g.node('Concat', [skips[i], g.conv(x, model.up[i])], {'axis': 1})
        x = g.conv(g.conv(x, model.merge[i][0], model.merge[i][1], relu=True), model.merge[i][3], model.merge[i][4], relu=True)
    g.node('Sigmoid', [g.conv(x, model.head)], output='probability')
    g.save(run, 'detector', [{'name': 'x', 'shape': [1, 3, 'height', 'width']}], [{'name': 'probability', 'shape': [1, 1, 'height', 'width']}])
    print('exported', len(g.nodes), 'nodes,', len(g.blob), 'bytes')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(); sub = parser.add_subparsers(dest='command', required=True)
    t = sub.add_parser('train'); t.add_argument('--out', required=True); t.add_argument('--steps', type=int, default=30000); t.add_argument('--seed', type=int, default=1)
    e = sub.add_parser('export'); e.add_argument('--run', required=True)
    args = parser.parse_args()
    {'train': train, 'export': export}[args.command](args)

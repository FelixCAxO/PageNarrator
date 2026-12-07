# Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later
"""Original page-unwarp model: synthetic warps, model, training, comparison and export.

Flat synthetic pages (see detector.py) are warped on the GPU by a random
perspective, page curl and smooth displacement, or left flat. The model
predicts, for a 45 x 31 grid over the flattened page, where each node lies in
the input image (normalized -1..1, x then y). No pretrained weights, datasets
or teacher outputs are inputs; the retained model is opened only by `compare`.

  python tooling/ocr-training/unwarp.py train   --out artifacts/ocr-training/NEW_UNWARP [--steps 20000]
  python tooling/ocr-training/unwarp.py compare --run artifacts/ocr-training/UNWARP
  python tooling/ocr-training/unwarp.py export  --run artifacts/ocr-training/UNWARP
"""
import argparse, json, os, random, sys, time
from pathlib import Path
import numpy as np
import torch, torch.nn as nn, torch.nn.functional as F
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from recognizer import corpus_words, font_files
from detector import page

H, W, GH, GW = 720, 496, 45, 31


class FlatPages(torch.utils.data.IterableDataset):
    def __init__(self, fonts, words, seed): self.fonts, self.words, self.seed = fonts, words, seed
    def __iter__(self):
        info = torch.utils.data.get_worker_info()
        rng = random.Random(self.seed + (info.id if info else 0) * 7919)
        np.random.seed(rng.randint(0, 2 ** 31 - 1))
        while True:
            try: rgb, _ = page(rng, self.words, self.fonts, size=H)
            except OSError: continue
            yield torch.from_numpy(np.ascontiguousarray(rgb[:, :W].transpose(2, 0, 1)))


def mesh(h, w, device):
    ys, xs = torch.meshgrid(torch.linspace(-1, 1, h, device=device), torch.linspace(-1, 1, w, device=device), indexing='ij')
    return torch.stack([xs, ys], -1)  # [h, w, 2], x then y


def homography(corners):
    """3x3 matrices mapping the flat square's corners (-1,-1),(1,-1),(1,1),(-1,1) to `corners` [B,4,2]."""
    src = torch.tensor([[-1., -1.], [1., -1.], [1., 1.], [-1., 1.]], device=corners.device).expand_as(corners)
    x, y, u, v = src[..., 0], src[..., 1], corners[..., 0], corners[..., 1]
    zero, one = torch.zeros_like(x), torch.ones_like(x)
    a = torch.cat([torch.stack([x, y, one, zero, zero, zero, -u * x, -u * y], -1), torch.stack([zero, zero, zero, x, y, one, -v * x, -v * y], -1)], 1)
    h = torch.linalg.solve(a, torch.cat([u, v], 1).unsqueeze(-1)).squeeze(-1)
    return torch.cat([h, torch.ones_like(h[:, :1])], 1).view(-1, 3, 3)


def project(matrix, points):
    """Apply 3x3 `matrix` [B,3,3] to points [B,...,2]."""
    flat = points.reshape(points.shape[0], -1, 2)
    out = torch.cat([flat, torch.ones_like(flat[..., :1])], -1) @ matrix.transpose(1, 2)
    return (out[..., :2] / out[..., 2:]).reshape(points.shape)


def warp(flat, generator):
    """flat uint8 [B,3,H,W] on the GPU -> (photo float 0..1 [B,3,H,W], target grid [B,2,GH,GW])."""
    b, device = flat.shape[0], flat.device
    r = lambda *shape: torch.rand(*shape, device=device, generator=generator)
    flat = flat.float() / 255
    photo_like = r(b) < .55  # the rest are flat scans, square-on inside their border
    # The pipeline always places the source inside a white border (15% of its longer side), so the content
    # usually fills about 0.62-0.84 of the frame; a few samples have no border.
    has_border = r(b) < .85
    content = torch.where(has_border[:, None], torch.stack([.62 + .2 * r(b), .68 + .16 * r(b)], -1), torch.ones(b, 2, device=device))
    scale, angle = .72 + .26 * r(b), (r(b) - .5) * .3
    base = torch.tensor([[-1., -1.], [1., -1.], [1., 1.], [-1., 1.]], device=device)
    rotation = torch.stack([torch.stack([angle.cos(), -angle.sin()], -1), torch.stack([angle.sin(), angle.cos()], -1)], 1)
    corners = (base[None] * scale[:, None, None]) @ rotation.transpose(1, 2) + (r(b, 4, 2) - .5) * .22 + (r(b, 1, 2) - .5) * .12
    corners = torch.where(photo_like[:, None, None], corners, base[None].expand(b, -1, -1)) * content[:, None]
    forward = homography(corners)  # flat -> photo
    # Smooth displacement in flat coordinates: page curl plus a low-frequency field.
    control = (r(b, 2, 4, 3) - .5) * .09
    curl = (r(b) - .5) * .2
    def displacement(p):  # p [B,h,w,2] flat coordinates
        d = F.grid_sample(control, p.clamp(-1, 1), mode='bicubic', padding_mode='border', align_corners=True).permute(0, 2, 3, 1)
        d = d + torch.stack([torch.zeros_like(p[..., 0]), curl[:, None, None] * (p[..., 0] ** 2 - 1)], -1)
        return d * photo_like[:, None, None, None]
    q = mesh(H, W, device)[None].expand(b, -1, -1, -1)
    rr = project(torch.linalg.inv(forward), q)
    source = rr + displacement(rr)  # backward map: photo pixel -> flat coordinate
    photo = F.grid_sample(flat, source, mode='bilinear', padding_mode='zeros', align_corners=True)
    inside = ((source.abs() <= 1).all(-1))[:, None].float()
    ramp = mesh(H, W, device)[None, ..., 0][:, None] * (r(b, 1, 1, 1) - .5) * .5
    in_content = (q.abs() <= content[:, None, None]).all(-1)[:, None]  # outside it the frame is the white border
    background = torch.where(in_content, (r(b, 3, 1, 1) * .8 + ramp).clamp(0, 1).expand(-1, -1, H, W), torch.ones(b, 3, H, W, device=device))
    light = 1 + mesh(H, W, device)[None, ..., 1][:, None] * (r(b, 1, 1, 1) - .5) * .4 * photo_like[:, None, None, None]
    noise = torch.randn(photo.shape, device=device, generator=generator) * .015 * r(b, 1, 1, 1)
    photo = (photo * light * inside + background * (1 - inside) + noise * in_content).clamp(0, 1)
    # Target: for flat node p, solve rr + displacement(rr) = p by fixed-point iteration, then project to the photo.
    p = mesh(GH, GW, device)[None].expand(b, -1, -1, -1)
    rr = p.clone()
    for _ in range(10): rr = p - displacement(rr)
    # Every target crops to the page, flat scans included: a bordered flat scan looks like a square-on photo, so both must agree.
    return photo, project(forward, rr).permute(0, 3, 1, 2)


def conv(cin, cout, k=3, stride=1, dilation=1):
    return nn.Sequential(nn.Conv2d(cin, cout, k, stride, padding=dilation * (k // 2), dilation=dilation, bias=False), nn.BatchNorm2d(cout), nn.ReLU(inplace=True))


def polynomial_projection(n, degree=3):
    """Symmetric [n,n] matrix projecting n samples on -1..1 onto polynomials up to `degree` (least squares)."""
    v = torch.linspace(-1, 1, n, dtype=torch.float64)[:, None] ** torch.arange(degree + 1, dtype=torch.float64)
    return (v @ torch.linalg.solve(v.T @ v, v.T)).float()


class Unwarp(nn.Module):
    """[B,3,720,496] in 0..1 -> sampling grid [B,2,45,31]: identity plus a predicted offset."""
    def __init__(self, width=128):
        super().__init__()
        self.stem = nn.Sequential(conv(3, 32, 5, 2), conv(32, 64, 3, 2), conv(64, 96, 3, 2), conv(96, width, 3, 2))
        self.context = nn.ModuleList([conv(width, width, 3, 1, d) for d in (1, 2, 4, 8, 12, 1, 2, 4, 8, 12)])
        self.head = nn.Sequential(conv(width, 64), nn.Conv2d(64, 2, 1))
        nn.init.zeros_(self.head[1].weight); nn.init.zeros_(self.head[1].bias)
        self.register_buffer('identity', mesh(GH, GW, 'cpu').permute(2, 0, 1)[None].clone())
        self.register_buffer('smooth_x', polynomial_projection(GW), persistent=False)
        self.register_buffer('smooth_y', polynomial_projection(GH), persistent=False)
    def forward(self, x):
        y = self.stem(x)
        for layer in self.context: y = y + layer(y)
        offset = self.head(y)
        # A page bends smoothly: at inference the offset is projected onto smooth polynomial surfaces, which
        # removes the ripple that would wobble the lines while keeping perspective and curl.
        if not self.training: offset = (offset @ self.smooth_x).transpose(2, 3).matmul(self.smooth_y).transpose(2, 3)
        return offset + self.identity


def prose():
    # Markdown tokens such as --- and | draw as rules, not words.
    return [w for w in corpus_words() if any(ch.isalnum() for ch in w)]


def train(args):
    out = Path(args.out); out.mkdir(parents=True, exist_ok=False)
    words, (train_fonts, held_fonts) = prose(), font_files()
    model = Unwarp().cuda().to(memory_format=torch.channels_last)
    optimizer = torch.optim.AdamW(model.parameters(), lr=5e-4, weight_decay=1e-4)
    schedule = torch.optim.lr_scheduler.OneCycleLR(optimizer, max_lr=5e-4, total_steps=args.steps, pct_start=.05)
    loader = torch.utils.data.DataLoader(FlatPages(train_fonts, words, args.seed), batch_size=24, num_workers=14, persistent_workers=True, prefetch_factor=4)
    generator, started, log = torch.Generator('cuda').manual_seed(args.seed), time.time(), []
    for step, flat in enumerate(loader, 1):
        with torch.no_grad(): photo, target = warp(flat.cuda(non_blocking=True), generator)
        with torch.autocast('cuda', dtype=torch.bfloat16): predicted = model(photo.contiguous(memory_format=torch.channels_last))
        error = predicted.float() - target
        loss = error.abs().mean()
        optimizer.zero_grad(set_to_none=True); loss.backward(); nn.utils.clip_grad_norm_(model.parameters(), 5); optimizer.step(); schedule.step()
        if step % 500 == 0:
            log.append({'step': step, 'pixelError': round(error.abs().mean().item() * W / 2, 3), 'minutes': round((time.time() - started) / 60, 2)}); print(log[-1], flush=True)
        if step >= args.steps: break
    torch.save(model.state_dict(), out / 'unwarp.pt')
    (out / 'run.json').write_text(json.dumps({'steps': args.steps, 'seed': args.seed, 'parameters': sum(p.numel() for p in model.parameters()), 'log': log,
        'inputs': 'Synthetic pages of repository prose in local fonts, warped by generated transforms; no pretrained weights, datasets or teacher outputs.'}, indent=1))
    print('saved', out, flush=True)


def compare(args):
    """Grid error in pixels (at 496 px page width) on unseen-font pages: identity, the new model and the retained model."""
    import onnxruntime as ort
    run = Path(args.run); words, (_, held_fonts) = prose(), font_files()
    model = Unwarp().cuda(); model.load_state_dict(torch.load(run / 'unwarp.pt')); model.eval()
    retained = ort.InferenceSession(str(Path(args.retained) / 'uvdoc.onnx'), providers=['CPUExecutionProvider'])
    rng, generator = random.Random(77), torch.Generator('cuda').manual_seed(77); np.random.seed(77)
    flat = torch.stack([torch.from_numpy(np.ascontiguousarray(page(rng, words, held_fonts, size=H)[0][:, :W].transpose(2, 0, 1))) for _ in range(args.pages)]).cuda()
    with torch.no_grad(): photo, target = warp(flat, generator); new = model(photo)
    old = torch.from_numpy(np.concatenate([retained.run(['p2o.pd_op.add.41.0'], {'image': photo[i:i + 1].cpu().numpy()})[0] for i in range(args.pages)])).cuda()
    identity = model.identity.expand_as(target)
    flat_scan = (target - identity).abs().flatten(1).max(1).values < 1e-4
    smooth = lambda grid, rows: round((((grid - target)[..., 1:] - (grid - target)[..., :-1]).abs().mean((1, 2, 3))[rows]).mean().item() * W / 2, 3)
    error = lambda grid, rows: round(((grid - target).abs().mean((1, 2, 3))[rows]).mean().item() * W / 2, 2)
    report = {name: {'pages': int(rows.sum()), 'identity': error(identity, rows), 'new': error(new, rows), 'retained': error(old, rows), 'newSlopeError': smooth(new, rows)}
              for name, rows in (('warped', ~flat_scan), ('flatScans', flat_scan))}
    (run / 'compare.json').write_text(json.dumps(report, indent=1)); print(report)


def export(args):
    from graph import Graph
    run = Path(args.run); model = Unwarp(); model.load_state_dict(torch.load(run / 'unwarp.pt', map_location='cpu')); model.eval()
    g = Graph()
    shape = g.node('Shape', ['image'])
    lead = g.node('Slice', [shape, g.ints([0]), g.ints([2]), g.ints([0])])
    size = g.node('Slice', [shape, g.ints([2]), g.ints([4]), g.ints([0])])
    resize = {'mode': 'linear', 'coordinate_transformation_mode': 'align_corners'}
    x = g.node('Resize', ['image', g.empty(), g.empty(), g.node('Concat', [lead, g.ints([H, W])], {'axis': 0})], resize)
    for layer in model.stem: x = g.conv(x, layer[0], layer[1], relu=True)
    for layer in model.context: x = g.node('Add', [x, g.conv(x, layer[0], layer[1], relu=True)])
    x = g.conv(g.conv(x, model.head[0][0], model.head[0][1], relu=True), model.head[1])
    x = g.node('Transpose', [g.node('MatMul', [g.node('Transpose', [g.node('MatMul', [x, g.floats(model.smooth_x)])], {'perm': [0, 1, 3, 2]}), g.floats(model.smooth_y)])], {'perm': [0, 1, 3, 2]})
    grid = g.node('Add', [x, g.floats(model.identity)], output='p2o.pd_op.add.41.0')  # the output name the pipeline reads
    sizes = g.node('Concat', [g.node('Slice', [g.node('Shape', [grid]), g.ints([0]), g.ints([2]), g.ints([0])]), size], {'axis': 0})
    full = g.node('Resize', [grid, g.empty(), g.empty(), sizes], resize)
    g.node('GridSample', ['image', g.node('Transpose', [full], {'perm': [0, 2, 3, 1]})], {'padding_mode': 'zeros', 'mode': 'bilinear', 'align_corners': 1}, 'fetch_name_0')
    g.save(run, 'unwarp', [{'name': 'image', 'shape': ['batch', 3, 'height', 'width']}],
           [{'name': 'fetch_name_0', 'shape': ['batch', 3, 'height', 'width']}, {'name': 'p2o.pd_op.add.41.0', 'shape': [1, 2, GH, GW]}], {'opset': 16})
    print('exported', len(g.nodes), 'nodes,', len(g.blob), 'bytes')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(); sub = parser.add_subparsers(dest='command', required=True)
    t = sub.add_parser('train'); t.add_argument('--out', required=True); t.add_argument('--steps', type=int, default=20000); t.add_argument('--seed', type=int, default=1)
    c = sub.add_parser('compare'); c.add_argument('--run', required=True); c.add_argument('--pages', type=int, default=48); c.add_argument('--retained', default='artifacts/ocr-training/retained', help='directory holding the retired unwarp model, for evaluation only')
    e = sub.add_parser('export'); e.add_argument('--run', required=True)
    args = parser.parse_args()
    {'train': train, 'compare': compare, 'export': export}[args.command](args)

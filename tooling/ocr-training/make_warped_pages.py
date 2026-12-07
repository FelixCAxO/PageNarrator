# Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later
"""Warp DIR/flat.png with the training warp generator into photo-like pages DIR/warped-N.png.

Evaluation input for tooling/scripts/probe-ocr-warped-pages.mjs; the text on the page is known.
  python tooling/ocr-training/make_warped_pages.py DIR [SEED]
"""
import os, sys
import numpy as np, torch
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import unwarp as u

directory, seed = sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 11
flat = np.asarray(Image.open(os.path.join(directory, 'flat.png')).convert('RGB'))
u.H, u.W = flat.shape[0], flat.shape[1]  # warp() builds its mesh from these
batch = torch.from_numpy(np.ascontiguousarray(flat.transpose(2, 0, 1)))[None].repeat(16, 1, 1, 1).cuda()
photo, target = u.warp(batch, torch.Generator('cuda').manual_seed(seed))
identity = u.mesh(u.GH, u.GW, 'cuda').permute(2, 0, 1)[None]
moved = ((target - identity).abs().flatten(1).max(1).values > .05).nonzero().flatten().tolist()
for n, i in enumerate(moved[:6]):
    Image.fromarray((photo[i].permute(1, 2, 0).cpu().numpy() * 255).astype(np.uint8)).save(os.path.join(directory, f'warped-{n}.png'))
print('wrote', min(6, len(moved)), 'warped pages')

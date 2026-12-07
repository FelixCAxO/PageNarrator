# Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later
"""Records an inference graph as JSON plus one float32 weight file for tooling/scripts/build-original-ocr-model.mjs."""
import hashlib, json
from pathlib import Path
import torch, torch.nn as nn


class Graph:
    def __init__(self):
        self.nodes, self.initializers, self.blob, self.count = [], [], bytearray(), 0

    def name(self, prefix):
        self.count += 1
        return f'{prefix}{self.count}'

    def floats(self, tensor):
        name = self.name('w')
        self.initializers.append({'name': name, 'type': 'float', 'dims': list(tensor.shape), 'offset': len(self.blob)})
        self.blob.extend(tensor.detach().cpu().float().contiguous().numpy().astype('<f4').tobytes())
        return name

    def empty(self):
        """Zero-length float tensor, for Resize's unused roi and scales inputs."""
        name = self.name('e')
        self.initializers.append({'name': name, 'type': 'float', 'dims': [0], 'offset': len(self.blob)})
        return name

    def ints(self, values, dims=None):
        name = self.name('i')
        self.initializers.append({'name': name, 'type': 'int64', 'dims': [len(values)] if dims is None else dims, 'values': list(values)})
        return name

    def node(self, op, inputs, attributes=None, output=None):
        output = output or self.name(op.lower())
        self.nodes.append({'op': op, 'inputs': inputs, 'output': output, 'attributes': attributes or {}})
        return output

    def conv(self, x, module, norm=None, relu=False):
        """Conv2d or ConvTranspose2d, with an eval-mode BatchNorm folded into its weights."""
        weight = module.weight.detach()
        bias = module.bias.detach() if module.bias is not None else torch.zeros(module.out_channels)
        if norm is not None:
            scale = norm.weight.detach() / torch.sqrt(norm.running_var + norm.eps)
            weight = weight * (scale[None, :, None, None] if isinstance(module, nn.ConvTranspose2d) else scale[:, None, None, None])
            bias = norm.bias.detach() + (bias - norm.running_mean) * scale
        kernel = list(weight.shape[2:])
        attributes = {'kernel_shape': kernel, 'strides': list(module.stride), 'dilations': list(module.dilation),
                      'pads': [module.padding[0], module.padding[1], module.padding[0], module.padding[1]]}
        if module.groups != 1: attributes['group'] = module.groups
        y = self.node('ConvTranspose' if isinstance(module, nn.ConvTranspose2d) else 'Conv', [x, self.floats(weight), self.floats(bias)], attributes)
        return self.node('Relu', [y]) if relu else y

    def save(self, directory, stem, inputs, outputs, metadata=None):
        directory = Path(directory)
        (directory / f'{stem}-weights.bin').write_bytes(bytes(self.blob))
        spec = {'inputs': inputs, 'outputs': outputs, 'initializers': self.initializers, 'nodes': self.nodes,
                'weightsSha256': hashlib.sha256(bytes(self.blob)).hexdigest(), **(metadata or {})}
        (directory / f'{stem}-graph.json').write_text(json.dumps(spec, indent=1, ensure_ascii=False), encoding='utf-8')
        return spec

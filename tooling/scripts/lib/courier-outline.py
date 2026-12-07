# Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later
# Merge independently drawn strokes before CFF's even-odd outline rendering.
import json
import sys
from importlib.metadata import version
import pathops

if version('skia-pathops') != '0.9.2':
    raise RuntimeError('Courier generation requires skia-pathops==0.9.2')

glyphs = json.load(sys.stdin)
for glyph in glyphs:
    path = pathops.Path()
    path.fillType = pathops.FillType.WINDING
    for command in glyph['path']:
        operation, *values = command
        if operation == 'M':
            path.moveTo(*values)
        elif operation == 'L':
            path.lineTo(*values)
        elif operation == 'C':
            path.cubicTo(*values)
        elif operation == 'Z':
            path.close()
        else:
            raise ValueError('Unexpected original Courier command')
    clean = pathops.simplify(path, fix_winding=True, keep_starting_points=True)
    commands = []
    for verb, points in clean:
        if verb == pathops.PathVerb.MOVE:
            commands.append(['M', *points[0]])
        elif verb == pathops.PathVerb.LINE:
            commands.append(['L', *points[0]])
        elif verb == pathops.PathVerb.CUBIC:
            commands.append(['C', *[v for point in points for v in point]])
        elif verb == pathops.PathVerb.QUAD:
            start = commands[-1][-2:]
            control, end = points
            commands.append(['C', *[start[i] + 2 / 3 * (control[i] - start[i]) for i in (0, 1)],
                             *[end[i] + 2 / 3 * (control[i] - end[i]) for i in (0, 1)], *end])
        elif verb == pathops.PathVerb.CLOSE:
            commands.append(['Z'])
        else:
            raise ValueError('Unexpected merged Courier command')
    glyph['path'] = commands
json.dump(glyphs, sys.stdout, separators=(',', ':'))

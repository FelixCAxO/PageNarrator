# Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later
# Merge original construction strokes; optionally thin them horizontally.
# "erode": d intersects the merged shape with itself shifted by -d and +d,
# which removes d from each side of every vertical stem. "cut" is a path
# subtracted from the merged shape (knocked-out digits, open centres).
import json
import sys
import pathops


def read(commands, dx=0.0):
    path = pathops.Path()
    path.fillType = pathops.FillType.WINDING
    for operation, *values in commands:
        values = [v + dx if i % 2 == 0 else v for i, v in enumerate(values)]
        if operation == 'M':
            path.moveTo(*values)
        elif operation == 'L':
            path.lineTo(*values)
        elif operation == 'C':
            path.cubicTo(*values)
        elif operation == 'Z':
            path.close()
        else:
            raise ValueError('Unexpected path command')
    return path


def write(path):
    commands = []
    for verb, points in path:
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
            raise ValueError('Unexpected merged command')
    return commands


glyphs = json.load(sys.stdin)
for glyph in glyphs:
    clean = pathops.simplify(read(glyph['path']), fix_winding=True, keep_starting_points=True)
    cut = glyph.pop('cut', None)
    if cut:
        clean = pathops.op(clean, pathops.simplify(read(cut), fix_winding=True), pathops.PathOp.DIFFERENCE, fix_winding=True)
    distance = glyph.pop('erode', 0)
    if distance > 0:
        merged = write(clean)
        clean = pathops.op(read(merged, -distance), read(merged, distance), pathops.PathOp.INTERSECTION, fix_winding=True)
    glyph['path'] = write(clean)
json.dump(glyphs, sys.stdout, separators=(',', ':'))

// Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later
// Original font construction geometry. No provider outlines or measurements.
const area = points => points.reduce((total, point, index) => {
  const next = points[(index + 1) % points.length]; return total + point[0] * next[1] - next[0] * point[1];
}, 0);
export function polygon(points, positive = true) {
  const ordered = (area(points) >= 0) === positive ? points : [...points].reverse();
  return ordered.map((point, index) => [index ? 'L' : 'M', ...point]).concat([['Z']]);
}
export const rectangle = (x, y, width, height) => polygon([[x, y], [x + width, y], [x + width, y + height], [x, y + height]]);
export function ellipse(x, y, rx, ry, positive = true) {
  const path = [['M', x + rx, y]], step = (positive ? 1 : -1) * Math.PI / 2, k = 4 / 3 * Math.tan(step / 4);
  for (let i = 0; i < 4; ++i) {
    const a = i * step, b = (i + 1) * step;
    path.push(['C', x + rx * (Math.cos(a) - k * Math.sin(a)), y + ry * (Math.sin(a) + k * Math.cos(a)),
      x + rx * (Math.cos(b) + k * Math.sin(b)), y + ry * (Math.sin(b) - k * Math.cos(b)),
      x + rx * Math.cos(b), y + ry * Math.sin(b)]);
  }
  return path.concat([['Z']]);
}
export const ring = (x, y, rx, ry, width) => [
  ...ellipse(x, y, rx + width / 2, ry + width / 2),
  ...ellipse(x, y, rx - width / 2, ry - width / 2, false),
];
// Horizontal compaction restores the lost stem thickness by horizontal dilation.
// The two translated fills overlap; the final boolean pass joins their boundaries.
export const compactStroke = (path, sx, width, dx = 0) => [
  ...transform(path, { sx, dx: dx - width * (1 - sx) / 2 }),
  ...transform(path, { sx, dx: dx + width * (1 - sx) / 2 }),
];
export function transform(path, { sx = 1, sy = 1, dx = 0, dy = 0, slant = 0 } = {}) {
  return path.map(command => {
    const out = [command[0]];
    for (let i = 1; i < command.length; i += 2) out.push(command[i] * sx + command[i + 1] * slant + dx, command[i + 1] * sy + dy);
    return out;
  });
}
export function pathBounds(path) {
  const low = [Infinity, Infinity], high = [-Infinity, -Infinity];
  let position = [0, 0], start = position;
  const include = point => point.forEach((value, axis) => { low[axis] = Math.min(low[axis], value); high[axis] = Math.max(high[axis], value); });
  for (const command of path) {
    if (command[0] === 'M' || command[0] === 'L') {
      position = command.slice(1); include(position); if (command[0] === 'M') start = position;
    } else if (command[0] === 'C') {
      const points = [position, command.slice(1, 3), command.slice(3, 5), command.slice(5)];
      for (const axis of [0, 1]) {
        const [p0, p1, p2, p3] = points.map(point => point[axis]);
        const a = 3 * (-p0 + 3 * p1 - 3 * p2 + p3), b = 6 * (p0 - 2 * p1 + p2), c = 3 * (p1 - p0);
        const discriminant = b * b - 4 * a * c;
        const roots = Math.abs(a) < 1e-9 ? Math.abs(b) < 1e-9 ? [] : [-c / b]
          : discriminant < 0 ? [] : [(-b - Math.sqrt(discriminant)) / (2 * a), (-b + Math.sqrt(discriminant)) / (2 * a)];
        for (const t of roots) if (t > 0 && t < 1) {
          const u = 1 - t, value = u ** 3 * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t ** 3 * p3;
          low[axis] = Math.min(low[axis], value); high[axis] = Math.max(high[axis], value);
        }
      }
      position = points[3]; include(position);
    } else if (command[0] === 'Z') position = start;
  }
  return [low[0], low[1], high[0], high[1]];
}
function sample(path) {
  const contours = [];
  let points = [], position = [0, 0];
  for (const command of path) {
    if (command[0] === 'M') {
      if (points.length) contours.push({ points, closed: false });
      position = command.slice(1); points = [position];
    } else if (command[0] === 'L') { position = command.slice(1); points.push(position); }
    else if (command[0] === 'C') {
      const flatten = (a, b, c, d, depth = 0) => {
        const dx = d[0] - a[0], dy = d[1] - a[1], length = Math.hypot(dx, dy);
        const flat = Math.max(...[b, c].map(point => length ? Math.abs(dx * (a[1] - point[1]) - (a[0] - point[0]) * dy) / length : Math.hypot(point[0] - a[0], point[1] - a[1])));
        if (flat <= .05 || depth === 16) { points.push(d); return; }
        const mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
        const ab = mid(a, b), bc = mid(b, c), cd = mid(c, d), abc = mid(ab, bc), bcd = mid(bc, cd), center = mid(abc, bcd);
        flatten(a, ab, abc, center, depth + 1); flatten(center, bcd, cd, d, depth + 1);
      };
      flatten(position, command.slice(1, 3), command.slice(3, 5), command.slice(5));
      position = command.slice(5);
    } else if (command[0] === 'Z') {
      if (Math.hypot(points[0][0] - points.at(-1)[0], points[0][1] - points.at(-1)[1]) < .001) points.pop();
      contours.push({ points, closed: true }); points = [];
    }
  }
  if (points.length) contours.push({ points, closed: false });
  return contours;
}
export function stroke(path, width) {
  const output = [], half = width / 2;
  const direction = (a, b) => {
    const size = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return size ? [(b[0] - a[0]) / size, (b[1] - a[1]) / size] : [1, 0];
  };
  for (const { points, closed } of sample(path)) {
    if (points.length < 2) continue;
    const sides = [[], []];
    points.forEach((point, i) => {
      const before = direction(points[closed ? (i + points.length - 1) % points.length : Math.max(0, i - 1)], point);
      const after = direction(point, points[closed ? (i + 1) % points.length : Math.min(points.length - 1, i + 1)]);
      const incoming = !closed && i === 0 ? after : before, outgoing = !closed && i === points.length - 1 ? before : after;
      let nx = -incoming[1] - outgoing[1], ny = incoming[0] + outgoing[0], length = Math.hypot(nx, ny);
      if (length < .001) { nx = -outgoing[1]; ny = outgoing[0]; length = 1; }
      nx /= length; ny /= length;
      const reach = Math.min(half * 1.8, half / Math.max(.05, nx * -outgoing[1] + ny * outgoing[0]));
      sides[0].push([point[0] + nx * reach, point[1] + ny * reach]);
      sides[1].push([point[0] - nx * reach, point[1] - ny * reach]);
    });
    if (closed) {
      sides.sort((a, b) => Math.abs(area(b)) - Math.abs(area(a)));
      output.push(...polygon(sides[0]), ...polygon(sides[1], false));
    } else output.push(...polygon([...sides[0], ...sides[1].reverse()]));
  }
  return output;
}

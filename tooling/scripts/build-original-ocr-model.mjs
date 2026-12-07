// Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later
// Writes an ONNX model from a graph recorded by tooling/ocr-training/graph.py.
// usage: node tooling/scripts/build-original-ocr-model.mjs RUN_DIR STEM OUTPUT.onnx
import { createRequire } from 'node:module';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join } from 'node:path';

const [run, stem, outputPath] = process.argv.slice(2);
if (!run || !stem || !outputPath) throw new Error('Usage: node tooling/scripts/build-original-ocr-model.mjs RUN_DIR STEM OUTPUT.onnx');
const require = createRequire(import.meta.url);
const { onnx } = require('../../node_modules/onnxruntime-web/lib/onnxjs/ort-schema/protobuf/onnx.js');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const spec = JSON.parse(await readFile(join(run, `${stem}-graph.json`), 'utf8')), weights = await readFile(join(run, `${stem}-weights.bin`));
if (sha(weights) !== spec.weightsSha256) throw new Error('Weights do not match their graph.');
const types = { float: 1, int64: 7 };
const attribute = (name, value) => Array.isArray(value) ? { name, type: 7, ints: value } : typeof value === 'string' ? { name, type: 3, s: Buffer.from(value) }
  : Number.isInteger(value) ? { name, type: 2, i: value } : { name, type: 1, f: value };
const initializer = ({ name, type, dims, offset, values }) => {
  if (type === 'int64') return onnx.TensorProto.create({ name, dataType: 7, dims, int64Data: values });
  const count = dims.reduce((a, b) => a * b, 1);
  if (offset + count * 4 > weights.length) throw new Error('Initializer outside the weight file: ' + name);
  return onnx.TensorProto.create({ name, dataType: 1, dims, rawData: weights.subarray(offset, offset + count * 4) });
};
const value = ({ name, type = 'float', shape }) => onnx.ValueInfoProto.create({ name, type: { tensorType: { elemType: types[type],
  shape: { dim: shape.map(d => typeof d === 'number' ? { dimValue: d } : { dimParam: d }) } } } });
const model = onnx.ModelProto.create({ irVersion: 8, producerName: 'PageNarrator', opsetImport: [{ domain: '', version: spec.opset ?? 13 }],
  graph: { name: 'pagenarrator_' + stem.replace(/\W/g, '_'), initializer: spec.initializers.map(initializer),
    node: spec.nodes.map(n => onnx.NodeProto.create({ name: n.output, opType: n.op, input: n.inputs, output: [n.output],
      attribute: Object.entries(n.attributes).map(([k, v]) => attribute(k, v)) })),
    input: spec.inputs.map(value), output: spec.outputs.map(value) } });
const bytes = onnx.ModelProto.encode(model).finish();
await writeFile(outputPath, bytes);
console.log(JSON.stringify({ bytes: bytes.length, sha256: sha(bytes), nodes: spec.nodes.length }));

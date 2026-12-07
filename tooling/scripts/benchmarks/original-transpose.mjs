// Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later
// Captured native operands only; not whole-model or listening qualification.
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve, dirname } from 'node:path';
import { cpus } from 'node:os';
import { WasmOcrCompute } from '../../../src/engines/wasm-ocr-compute.js';
import { ensureMeasurementLock } from '../weak-hardware/measurement-lock.mjs';

const option=name=>{const at=process.argv.indexOf(name);return at<0?null:process.argv[at+1];};
const fixtures=option('--fixtures'),candidate=option('--candidate'),output=option('--output');
if(!fixtures||!candidate||!output)throw new Error('Use --fixtures CAPTURE_MANIFEST --candidate ORIGINAL_TRANSPOSE_WASM --output NEW_JSON');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const median=values=>{const sorted=values.toSorted((a,b)=>a-b);return(sorted[(sorted.length-1)>>1]+sorted[sorted.length>>1])/2;};
const lock=await ensureMeasurementLock({owner:{purpose:'original transpose captured-kernel A/B'},onWait:holder=>console.log('Waiting for measurement lock',holder?.pid)});
const report={status:'incomplete',scope:'Counterbalanced warmed native kernels on captured production operands; no full-model, browser-worker, physical-hardware or audio qualification.',
  node:process.version,cpu:cpus()[0]?.model,limits:{minimumSamplesPerArm:8,minimumCpuReductionPercent:5,maximumWallRegressionPercent:5},cases:[],errors:[]};
try{
 const manifestBytes=await readFile(fixtures),manifest=JSON.parse(manifestBytes);
 const baseline=await readFile('extension/public/native/kokoro-engine.wasm'),proposed=await readFile(candidate);
 if(sha(baseline)!==manifest.nativeSha256||!manifest.cases?.length)throw new Error('Capture is not bound to the installed baseline');
 report.captureSha256=sha(manifestBytes);report.baselineSha256=sha(baseline);report.candidateSha256=sha(proposed);
 for(const fixture of manifest.cases){
  if(fixture.name!=='pn_kokoro_conv_transpose'||fixture.operands.length!==5||fixture.parameters.length!==14)throw new Error('Unexpected transpose fixture ABI');
  const operands=await Promise.all(fixture.operands.map(async spec=>{
   if(spec.type!=='float32')throw new Error('Unexpected transpose storage');
   const bytes=await readFile(resolve(dirname(fixtures),spec.filename));
   if(bytes.length!==spec.bytes||sha(bytes)!==spec.sha256)throw new Error('Captured operand changed');
   return{...spec,data:new Float32Array(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength))};
  }));
  const lanes=[];
  try{
   for(const bytes of [baseline,proposed]){
    const engine=await WasmOcrCompute.create(bytes),tensors=operands.map(spec=>engine.upload(spec.data,spec.shape));
    const parameters=Uint32Array.from(fixture.parameters);lanes.push({engine,tensors,run:()=>engine.invoke(fixture.name,tensors,parameters)});
   }
   const warmMs=[0,0];
   for(let i=0;i<3;++i)for(const [arm,lane]of lanes.entries()){const start=performance.now();lane.run();warmMs[arm]=performance.now()-start;}
   // Faster lanes need a longer common batch to exceed Windows process-CPU
   // timer granularity. Keep every zero-time sample a failure, never a pass.
   const replays=Math.min(262144,Math.max(1,Math.ceil(200/Math.max(Math.min(...warmMs),.001)))),samples=[];
   for(const arm of [0,1,1,0,1,0,0,1,1,0,0,1,0,1,1,0]){
    const start=performance.now(),cpu=process.cpuUsage();
    for(let i=0;i<replays;++i)lanes[arm].run();
    const used=process.cpuUsage(cpu);samples.push({arm,replays,wallMs:performance.now()-start,cpuMs:(used.user+used.system)/1000});
   }
   const hashes=[];
   for(const lane of lanes){const data=await lane.engine.read(lane.tensors[3]);hashes.push(sha(Buffer.from(data.buffer,data.byteOffset,data.byteLength)));}
   const exact=hashes.every(hash=>hash===operands[3].sha256);
   const stats=[0,1].map(arm=>Object.fromEntries(['wallMs','cpuMs'].map(metric=>[metric,median(samples.filter(sample=>sample.arm===arm).map(sample=>sample[metric]))])));
   const valid=samples.every(sample=>Number.isFinite(sample.wallMs)&&sample.wallMs>0&&Number.isFinite(sample.cpuMs)&&sample.cpuMs>0);
   const cpuReductionPercent=(1-stats[1].cpuMs/stats[0].cpuMs)*100,wallReductionPercent=(1-stats[1].wallMs/stats[0].wallMs)*100;
   const accepted=valid&&exact&&cpuReductionPercent>=5&&wallReductionPercent>=-5;
   report.cases.push({parameters:fixture.parameters,shapes:operands.map(spec=>spec.shape),operandSha256:operands.map(spec=>spec.sha256),hashes,exact,samples,stats,cpuReductionPercent,wallReductionPercent,accepted});
   console.log(JSON.stringify({shape:operands[0].shape,exact,cpuReductionPercent,wallReductionPercent,accepted}));
  }finally{for(const lane of lanes){await lane.engine.dispose();if(lane.engine.buffers.size||lane.engine.tensors.size)throw new Error('Transpose benchmark retained arena objects');}}
 }
 if(sha(await readFile(fixtures))!==report.captureSha256||sha(await readFile(candidate))!==report.candidateSha256
  ||sha(await readFile('extension/public/native/kokoro-engine.wasm'))!==report.baselineSha256)throw new Error('Benchmark inputs changed during execution');
 report.status=report.cases.length&&report.cases.every(value=>value.accepted)?'captured-kernel-pass':'fail';
}catch(error){report.status='fail';report.errors.push(error.stack);}
finally{try{await writeFile(output,JSON.stringify(report,null,2)+'\n',{flag:'wx'});}finally{lock.release();}}
if(report.status!=='captured-kernel-pass')process.exitCode=1;

// Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later
// Paired CPU A/B of two speech engine binaries on identical model, style, token and graph bytes.
// Gates runtime, arena and basic audio validity; intelligibility is probe-kokoro-semantics.mjs's job.
import { readFile,writeFile,mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve,join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WasmKokoroCompute } from '../../src/engines/kokoro-cpu-compute.js';
import { WebGpuOnnxSession } from '../../src/engines/webgpu-onnx-session.js';
import { createEnglishPhonemizer } from '../../src/tts/kokoro/english-phonemizer.js';
import { createKokoroTokenizer } from '../../src/tts/kokoro/tokenizer.js';
import { prepareKokoroProbeModel } from './lib/kokoro-probe-model.mjs';
import { waveBytes,compareAudio } from './lib/kokoro-speech-acceptance.mjs';
import { ensureMeasurementLock } from './weak-hardware/measurement-lock.mjs';

const root=fileURLToPath(new URL('../../',import.meta.url)),hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const option=(name,fallback)=>process.argv.includes(name)?process.argv[process.argv.indexOf(name)+1]:fallback;
const paths=[option('--baseline'),option('--candidate')],outputPath=option('--output');
if(paths.some(path=>!path)||!outputPath)throw new Error('Usage: node tooling/scripts/compare-speech-engines.mjs --baseline A.wasm --candidate B.wasm --output NEW_DIRECTORY [--fp32] [--quick]');
const output=resolve(outputPath);await mkdir(output,{recursive:true});
const limits={minimumSamples:8,maximumMedianRatio:1,maximumP95Ratio:1.10};
const audioGates={minimumRms:.001,maximumDurationAbsoluteDifferenceSeconds:.1,maximumDurationRelativeDifference:.1,pcmAbsoluteTolerance:3e-4,pcmRelativeTolerance:3e-3};
const quantile=(values,q)=>[...values].sort((a,b)=>a-b)[Math.ceil(q*values.length)-1];
const manifest=JSON.parse(await readFile(resolve(root,'tests/fixtures/kokoro-models.json'))),cache=resolve(option('--cache',join(root,'.cache/kokoro/onnx-community/Kokoro-82M-v1.0-ONNX')));
async function modelFile(name){const bytes=await readFile(join(cache,name)),pin=manifest.files.find(file=>file.path===name);
  if(!pin||bytes.length!==pin.bytes||hash(bytes)!==pin.sha256)throw new Error('Pinned model/style mismatch: '+name);return bytes;}
const fp32=process.argv.includes('--fp32'),report={status:'incomplete',dtype:fp32?'fp32':'q8',limits,audioGates,cases:[],failures:[]};
let engines=[],sessions=[],phonemizer,lock;
try{
  lock=await ensureMeasurementLock({owner:{purpose:'speech engine CPU A/B'},onWait:holder=>console.log('Waiting for measurement lock',holder?.pid)});
  const binaries=await Promise.all(paths.map(path=>readFile(resolve(path))));
  report.baselineSha256=hash(binaries[0]);report.candidateSha256=hash(binaries[1]);
  const prepared=await prepareKokoroProbeModel(await modelFile(fp32?'onnx/model.onnx':'onnx/model_quantized.onnx'),'production');
  const tokenizer=createKokoroTokenizer(JSON.parse(await modelFile('tokenizer.json')),JSON.parse(await modelFile('tokenizer_config.json')));
  phonemizer=await createEnglishPhonemizer({wasmBinary:await readFile(resolve(root,'extension/public/assets/phonemizer/english.wasm')),pronunciationData:await readFile(resolve(root,'.cache/pronunciation/pronunciations.bin'))});
  for(const bytes of binaries)engines.push(await WasmKokoroCompute.create(bytes));
  for(const engine of engines)sessions.push(await WebGpuOnnxSession.create(prepared.bytes,{engine}));
  // Validation partition only; the held-out partition is never used here.
  const corpus=JSON.parse(await readFile(resolve(root,'tests/voice/fixtures/quality-corpus.json')));
  const controls=process.argv.includes('--quick')?[['af_heart','validation-selection']]:[['af_heart','validation-selection'],['am_michael','validation-technical'],['bf_emma','validation-numbers']];
  for(const [voice,id] of controls){
    const text=corpus.validation.find(entry=>entry.id===id).text,phones=await phonemizer.phonemizeText(text,voice[0]==='b'?'en-gb':'en-us'),ids=tokenizer.encode(phones,{strict:true});
    const styleBytes=await modelFile('voices/'+voice+'.bin'),row=Math.min(509,ids.length-2);
    const style=new Float32Array(styleBytes.buffer.slice(styleBytes.byteOffset+row*1024,styleBytes.byteOffset+(row+1)*1024));
    const feeds={input_ids:{shape:[1,ids.length],data:ids},style:{shape:[1,256],data:style},speed:{shape:[1],data:Float32Array.of(1)}};
    const times=[[],[]],results=[];let audioPass=true,identical=true,audio;
    for(let round=0;round<9;round++)for(const arm of round%2?[1,0]:[0,1]){
      const started=performance.now(),value=(await sessions[arm].run(feeds,['waveform'])).waveform,elapsed=performance.now()-started;
      results[arm]=value.data.slice();if(round)times[arm].push(elapsed);
      if(results[0]&&results[1]){audio=compareAudio(results[1],results[0],audioGates);audioPass&&=audio.finitePass&&audio.nonSilentPass&&audio.durationPass;identical&&=audio.pcm.pass&&audio.pcm.maximumAbsolute===0;}
    }
    for(const [arm,label] of ['baseline','candidate'].entries()){
      await writeFile(join(output,`${id}-${voice}-${label}.f32`),Buffer.from(results[arm].buffer,results[arm].byteOffset,results[arm].byteLength),{flag:'wx'});
      await writeFile(join(output,`${id}-${voice}-${label}.wav`),waveBytes(results[arm]),{flag:'wx'});
    }
    const medianRatio=quantile(times[1],.5)/quantile(times[0],.5),p95Ratio=quantile(times[1],.95)/quantile(times[0],.95);
    const arenas=engines.map(engine=>engine.memory.buffer.byteLength);
    const performancePass=times[0].length>=limits.minimumSamples&&medianRatio<=limits.maximumMedianRatio&&p95Ratio<=limits.maximumP95Ratio&&arenas[1]<=arenas[0];
    const entry={id,voice,text,audioPass,identicalPcm:identical,relativeRmse:audio.pcm.relativeRmse,samples:[results[0].length,results[1].length],performancePass,medianRatio,p95Ratio,arenas,times};
    report.cases.push(entry);if(!audioPass||!performancePass)report.failures.push(`${id}/${voice}: ${audioPass?'':'audio validity; '}${performancePass?'':'performance or arena'}`);
    console.log(JSON.stringify({...entry,times:undefined}));
  }
  report.status=report.failures.length?'fail':'pass';
}catch(error){report.status='fail';report.failures.push(error.stack);}
finally{
  try{
    for(const session of sessions)await session.dispose();
    report.cleanup=engines.map(engine=>({buffers:engine.buffers.size,tensors:engine.tensors.size}));
    if(report.cleanup.some(x=>x.buffers||x.tensors)){report.status='fail';report.failures.push('Persistent arena leaked.');}
    for(const engine of engines)await engine.dispose();phonemizer?.dispose();
    await writeFile(join(output,'report.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
  }finally{lock?.release();}
}
console.log('Speech engine A/B report: '+join(output,'report.json')+' '+report.status);if(report.status==='fail')process.exitCode=1;

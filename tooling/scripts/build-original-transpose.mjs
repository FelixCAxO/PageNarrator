// Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { resolve, join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root=fileURLToPath(new URL('../../',import.meta.url));
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
function transposeEntrySource(){return `#include "engine.cpp"
#include "original-speech-fma.h"
#include "original-speech-transpose.h"
struct SoftwareArithmetic {
 static f32x4 vector(f32x4 a,f32x4 b,f32x4 c){return sp_fma_four(a,b,c);}
 static float scalar(float a,float b,float c){return sp_fma(a,b,c);}
};
#if defined(__wasm_relaxed_simd__) && !defined(SP_SOFTWARE_FMA)
struct HardwareArithmetic {
 static f32x4 vector(f32x4 a,f32x4 b,f32x4 c){return __builtin_wasm_relaxed_madd_f32x4(a,b,c);}
 static float scalar(float a,float b,float c){return vector(f32x4{a,a,a,a},f32x4{b,b,b,b},f32x4{c,c,c,c})[0];}
};
#endif
extern "C" void pn_kokoro_conv_transpose(const float* x,const float* w,const float* b,float* y,float*,const u32* p){
 // Preserve the current floating-point segment contract; output traversal is original.
 u32 segment=128;
 if(p[2]>=p[5]){while(segment/2>=p[5])segment/=2;}
 else{for(u32 extent=128;extent>16&&extent/2>=p[2];extent/=2)segment*=2;}
#if defined(__wasm_relaxed_simd__) && !defined(SP_SOFTWARE_FMA)
 if(sp_fma_accelerated()){pagenarrator_transpose::run<HardwareArithmetic>(x,w,b,y,p,segment);return;}
#endif
 pagenarrator_transpose::run<SoftwareArithmetic>(x,w,b,y,p,segment);
}
`;}
export async function buildOriginalTranspose(directory,{compiler=process.env.PN_ZIG||resolve(root,'.cache/toolchain/upgrade-v1.0.3/zig-x86_64-windows-0.17.0/zig.exe'),softwareFma=false}={}){
  const version=spawnSync(compiler,['version'],{encoding:'utf8',windowsHide:true});
  if(version.status!==0||version.stdout.trim()!=='0.17.0')throw new Error('Original transpose requires Zig 0.17.0');
  directory=resolve(directory);await mkdir(dirname(directory),{recursive:true});await mkdir(directory);
  const inputs={};
  for(const name of ['engine.cpp','original-speech-fma.h','original-speech-transpose.h']){
    const path='engines/native/'+name,bytes=await readFile(resolve(root,path));inputs[path]=sha(bytes);await writeFile(join(directory,name),bytes,{flag:'wx'});
  }
  inputs['tooling/scripts/build-original-transpose.mjs']=sha(await readFile(new URL(import.meta.url)));
  const source=transposeEntrySource();
  await writeFile(join(directory,'transpose.cpp'),source,{flag:'wx'});
  const flags=['c++','-target','wasm32-freestanding','-std=c++20','-O3','-msimd128','-mrelaxed-simd','-ffp-contract=off','-fno-exceptions','-fno-rtti','-fno-builtin','-nostdlib',
    '-Wl,-z,stack-size=65536,--no-entry,--export=pn_abi_version,--export=pn_kokoro_conv_transpose,--export=__heap_base,--export-memory,--initial-memory=131072,--max-memory=536870912,--strip-all',...(softwareFma?['-DSP_SOFTWARE_FMA']:[])];
  const built=spawnSync(compiler,[...flags,join(directory,'transpose.cpp'),'-o',join(directory,'transpose.wasm')],{encoding:'utf8',windowsHide:true});
  if(built.status!==0)throw new Error('Original transpose compilation failed: '+built.stderr);
  const bytes=await readFile(join(directory,'transpose.wasm')),imports=WebAssembly.Module.imports(new WebAssembly.Module(bytes));
  if(imports.length)throw new Error('Original transpose imported an external runtime');
  for(const [path,expected]of Object.entries(inputs))if(sha(await readFile(resolve(root,path)))!==expected)throw new Error('Transpose source changed during build');
  const manifest={schemaVersion:1,status:'development-only',noticeRemovalAuthorized:false,providerInputs:[],sourceSha256:inputs,
    originalFmaProvenance:'First-party IEEE implementation reused from frozen independent-speech-06; projection/reduction schedules excluded.',
    compatibility:'Caller rounding-segment contract retained; not a complete provider-material replacement.',
    generatedSourceSha256:{'transpose.cpp':sha(source),...Object.fromEntries(['engine.cpp','original-speech-fma.h','original-speech-transpose.h'].map(name=>[name,inputs['engines/native/'+name]]))},
    binaries:{'transpose.wasm':{bytes:bytes.length,sha256:sha(bytes),imports,flags}}};
  await writeFile(join(directory,'manifest.json'),JSON.stringify(manifest,null,2)+'\n',{flag:'wx'});return manifest;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const at=process.argv.indexOf('--output');if(at<0||!process.argv[at+1])throw new Error('Use --output NEW_DIRECTORY');
 const result=await buildOriginalTranspose(process.argv[at+1],{softwareFma:process.argv.includes('--software-fma')});console.log(JSON.stringify(result.binaries));
}

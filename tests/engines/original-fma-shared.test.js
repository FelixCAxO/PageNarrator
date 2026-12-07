// Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later
import { expect, it } from 'vitest';
import { Worker } from 'node:worker_threads';
import { existsSync, mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';

const compiler=process.env.PN_ZIG||resolve('.cache/toolchain/upgrade-v1.0.3/zig-x86_64-windows-0.17.0/zig.exe');
it.skipIf(!existsSync(compiler))('publishes a completed FMA fallback verdict safely while another worker observes shared memory',async()=>{
 const directory=mkdtempSync(join(tmpdir(),'pn-fma-shared-'));let worker,controls;
 try{
  const original=readFileSync('engines/native/original-speech-fma.h','utf8');
  expect(original.split('static int support=0;')).toHaveLength(2);
  const instrumented=original.replace('static int support=0;','static int support=0;sp_test_support=&support;')
   .replace('static float sp_integer_fma(float a,float b,float c) {','static float sp_integer_fma(float a,float b,float c) { sp_test_barrier();');
  writeFileSync(join(directory,'engine.cpp'),readFileSync('engines/native/engine.cpp'));
  writeFileSync(join(directory,'fma-test.h'),instrumented);
  writeFileSync(join(directory,'test.cpp'),`#include "engine.cpp"
#if !defined(__wasm_atomics__)
#error Expected shared-memory atomics
#endif
static int control[3]={};static int* sp_test_support;
static void sp_test_barrier(){if(__atomic_load_n(control,__ATOMIC_ACQUIRE)){
 __atomic_store_n(control+1,1,__ATOMIC_RELEASE);while(!__atomic_load_n(control+2,__ATOMIC_ACQUIRE)){} }}
// Deliberately emulate a host whose relaxed multiply/add is unfused.
static f32x4 sp_test_unfused(f32x4 a,f32x4 b,f32x4 c){return a*b+c;}
#define __builtin_wasm_relaxed_madd_f32x4 sp_test_unfused
#include "fma-test.h"
extern "C" int pn_probe(){return sp_fma_accelerated();}
extern "C" float pn_calculate(float a,float b,float c){return sp_fma(a,b,c);}
extern "C" u32 pn_control(){return reinterpret_cast<__UINTPTR_TYPE__>(control);}
extern "C" u32 pn_support(){return reinterpret_cast<__UINTPTR_TYPE__>(sp_test_support);}
`);
  const built=spawnSync(compiler,['c++','-target','wasm32-freestanding','-std=c++20','-O3','-msimd128','-mrelaxed-simd','-matomics','-mbulk-memory','-ffp-contract=off','-fno-builtin','-nostdlib',
   '-Wl,-z,stack-size=65536,--no-entry,--import-memory,--shared-memory,--export=pn_probe,--export=pn_calculate,--export=pn_control,--export=pn_support,--initial-memory=131072,--max-memory=536870912',join(directory,'test.cpp'),'-o',join(directory,'test.wasm')],{encoding:'utf8',windowsHide:true});
  expect(built.status,built.stderr).toBe(0);
  const module=await WebAssembly.compile(readFileSync(join(directory,'test.wasm'))),memory=new WebAssembly.Memory({initial:2,maximum:8192,shared:true});
  const instance=await WebAssembly.instantiate(module,{env:{memory}});
  worker=new Worker(`const{parentPort,workerData}=require('node:worker_threads');(async()=>{
   const instance=await WebAssembly.instantiate(workerData.module,{env:{memory:workerData.memory}});
   parentPort.postMessage('ready');parentPort.once('message',()=>{try{parentPort.postMessage({value:instance.exports.pn_probe()});}catch(error){parentPort.postMessage({error:error.message});}});
  })();`,{eval:true,execArgv:[],workerData:{module,memory}});
  expect(await new Promise((resolve,reject)=>{worker.once('message',resolve);worker.once('error',reject);})).toBe('ready');
  controls=new Int32Array(memory.buffer,instance.exports.pn_control(),3);Atomics.store(controls,0,1);
  const result=new Promise((resolve,reject)=>{worker.once('message',resolve);worker.once('error',reject);});worker.postMessage('probe');
  const deadline=Date.now()+10000;
  while(!Atomics.load(controls,1)){if(Date.now()>deadline)throw new Error('Worker did not reach capability validation');await new Promise(resolve=>setTimeout(resolve,5));}
  const sharedSupport=new Int32Array(memory.buffer,instance.exports.pn_support(),1);
  try{expect(Atomics.load(sharedSupport,0),'Unchecked hardware success must not be visible while validation is blocked').not.toBe(2);}
  finally{Atomics.store(controls,2,1);}
  expect(await result).toEqual({value:0});expect(Atomics.load(sharedSupport,0)).toBe(1);expect(instance.exports.pn_probe()).toBe(0);
  expect(instance.exports.pn_calculate(1+2**-23,1-2**-23,-1)).toBe(-(2**-46));
 }finally{
  if(controls)Atomics.store(controls,2,1);await worker?.terminate();
  if(!resolve(directory).startsWith(join(resolve(tmpdir()),'pn-fma-shared-')))throw new Error('Unexpected FMA test directory');rmSync(directory,{recursive:true,force:true});
 }
},120000);

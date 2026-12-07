// Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later
// Original IEEE binary32 projection and reduction arithmetic.
#include "original-speech-fma.h"

// Dot products round their accumulator into the running sum every SP_SPAN terms.
constexpr u32 SP_SPAN = 256;
template<bool Native> static __attribute__((always_inline)) inline f32x4 sp_selected_fma(f32x4 a,f32x4 b,f32x4 c) {
#if defined(__wasm_relaxed_simd__) && !defined(SP_SOFTWARE_FMA)
  if constexpr(Native)return __builtin_wasm_relaxed_madd_f32x4(a,b,c);
#endif
  return sp_fma_four(a,b,c);
}
template<u32 Rows,bool Native> static void sp_projection_rows(const float* left,const float* right,float* result,u32 columns,u32 inner,u32 result_stride) {
  for(u32 tile=0;tile<columns;tile+=4) {
    if(tile+4<=columns){
      f32x4 sums[Rows]={};
      for(u32 start=0;start<inner;start+=SP_SPAN){
        f32x4 partial[Rows]={};const u32 end=start+SP_SPAN<inner?start+SP_SPAN:inner;
        for(u32 k=start;k<end;++k){f32x4 rhs;__builtin_memcpy(&rhs,right+k*columns+tile,16);
          #pragma clang loop unroll(full)
          for(u32 row=0;row<Rows;++row){const float x=left[row*inner+k];partial[row]=sp_selected_fma<Native>(f32x4{x,x,x,x},rhs,partial[row]);}}
        for(u32 row=0;row<Rows;++row)sums[row]=start?sums[row]+partial[row]:partial[row];
      }
      for(u32 row=0;row<Rows;++row)__builtin_memcpy(result+row*result_stride+tile,sums+row,16);
    }else for(u32 column=tile;column<columns;++column)for(u32 row=0;row<Rows;++row){
      float sum=0;
      for(u32 start=0;start<inner;start+=SP_SPAN){float part=0;const u32 end=start+SP_SPAN<inner?start+SP_SPAN:inner;
        for(u32 k=start;k<end;++k){const float a=left[row*inner+k],b=right[k*columns+column];part=sp_selected_fma<Native>(f32x4{a,a,a,a},f32x4{b,b,b,b},f32x4{part,part,part,part})[0];}sum=start?sum+part:part;}
      result[row*result_stride+column]=sum;
    }
  }
}
template<bool Native> static void sp_projection_impl(const float* left,const float* right,float* result,u32 rows,u32 columns,u32 inner,u32 result_stride) {
  u32 first=0;
  for(;first+4<=rows;first+=4)sp_projection_rows<4,Native>(left+first*inner,right,result+first*result_stride,columns,inner,result_stride);
  for(;first<rows;++first)sp_projection_rows<1,Native>(left+first*inner,right,result+first*result_stride,columns,inner,result_stride);
}
static void sp_projection(const float* left,const float* right,float* result,u32 rows,u32 columns,u32 inner,u32 result_stride) {
  if(sp_fma_accelerated())sp_projection_impl<true>(left,right,result,rows,columns,inner,result_stride);
  else sp_projection_impl<false>(left,right,result,rows,columns,inner,result_stride);
}
template<class T,u32 N> static T sp_interleaved_fold(T (&values)[N]) {
  for(u32 distance=N/2;distance;distance/=2)for(u32 lane=0;lane<distance;++lane)values[lane]=values[lane]+values[lane+distance];
  return values[0];
}
// Four-lane sum; the result does not depend on the row's memory alignment.
static float sp_reduce_row(const float* values,u32 count) {
  f32x4 lanes={};u32 i=0;
  for(;i+4<=count;i+=4){f32x4 pack;__builtin_memcpy(&pack,values+i,16);lanes+=pack;}
  float sum=(lanes[0]+lanes[2])+(lanes[1]+lanes[3]);
  for(;i<count;++i)sum+=values[i];
  return sum;
}

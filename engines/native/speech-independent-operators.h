// Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later
// Speech operators written from tensor coordinates and the ONNX operator equations.
#include "original-speech-transpose.h"
static float float_bits(u32 bits) { return from_bits(bits); }
static u32 mapped(u32 index, u32 rank, const u32* dimensions, const int* strides) {
  int offset = 0;
  while (rank) { --rank; offset += static_cast<int>(index % dimensions[rank]) * strides[rank]; index /= dimensions[rank]; }
  return static_cast<u32>(offset);
}
static float coordinate(u32 index,u32 input,u32 output,float scale,u32 mode) { return resize_position(index,input,output,scale,mode); }
static float round_even(float x) { return __builtin_elementwise_roundeven(x); }
static int quantized(const unsigned char*,u32,bool);
static i32x4 quantized_four(const unsigned char*,u32,bool);
static int quantize_value(float,float,int);
static int quantization(const float*,u32,float&,int&);

static int sp_unary(const float* input,float* out,const u32* p) {
  u32 first=0;
  if(p[1]==5||p[1]==6)for(;first+4<=p[0];first+=4){f32x4 x;__builtin_memcpy(&x,input+first,16);const f32x4 y=sp_trig_four(x,p[1]==6);__builtin_memcpy(out+first,&y,16);}
  for(u32 i=first;i<p[0];++i) {
    const float x=input[i]; float y=x;
    switch(p[1]) {
      case 0:y=round_even(x);break;
      case 1:y=__builtin_floorf(x);break;
      case 2:y=sp_atan(x);break;
      case 3:y=x<0 ? x*float_bits(p[2]) : x;break;
      case 4:y=x<float_bits(p[3]) ? float_bits(p[3]) : x>float_bits(p[4]) ? float_bits(p[4]) : x;break;
      case 5:y=sp_trig(x);break;
      case 6:y=sp_trig(x,true);break;
      case 7:y=.5f*x*(1.0f+hyperbolic(.7978845608028654f*(x+.044715f*x*x*x)));break;
      case 8:y=hyperbolic(x);break;
    }
    out[i]=y;
  }
  return 0;
}
static void sp_layer_norm(const float* input,const float* scale,const float* bias,float* out,const u32* p) {
  for(u32 row=0;row<p[0];++row) {
    const u32 start=row*p[1],width=p[1];
    if(p[4]){
      float average=0,centered=0;
      for(u32 j=0;j<width;++j){const float difference=input[start+j]-average;average+=difference/static_cast<float>(j+1);centered+=difference*(input[start+j]-average);}
      const float deviation=__builtin_sqrtf(centered/width+float_bits(p[2]));
      for(u32 j=0;j<width;++j)out[start+j]=((input[start+j]-average)/deviation)*scale[j]+(p[3]?bias[j]:0.0f);
      continue;
    }
    double partial[4]={};const u32 mean_end=width/4*4;
    for(u32 j=0;j<mean_end;++j)partial[j%4]+=input[start+j];
    double total=sp_interleaved_fold<double,4>(partial);for(u32 j=mean_end;j<width;++j)total+=input[start+j];
    const float mean=static_cast<float>(total/width);float squares[8]={};const u32 vector_end=width/8*8;
    for(u32 j=0;j<vector_end;++j){const float delta=input[start+j]-mean;squares[j%8]=sp_fma(delta,delta,squares[j%8]);}
    float variance=sp_interleaved_fold<float,8>(squares);
    for(u32 j=vector_end;j<width;++j){const float delta=input[start+j]-mean;variance+=delta*delta;}
    const float inverse=1.0f/__builtin_sqrtf(variance/width+float_bits(p[2]));
    for(u32 j=0;j<width;++j){const float normalized=(input[start+j]-mean)*inverse;
      out[start+j]=p[3]?(j<vector_end?sp_fma(normalized,scale[j],bias[j]):normalized*scale[j]+bias[j]):normalized*scale[j];}
  }
}
static void sp_lstm(const float* input,const float* w,const float* r,const float* bias,const float* initial_h,const float* initial_c,float* out,float* out_h,float* out_c,const u32* p) {
  const u32 steps=p[0],batch=p[1],features=p[2],hidden=p[3],directions=p[4];
  for(u32 i=0;i<directions*batch*hidden;++i){out_h[i]=initial_h[i];out_c[i]=initial_c[i];}
  for(u32 direction=0;direction<directions;++direction)for(u32 b=0;b<batch;++b) {
    const u32 state=(direction*batch+b)*hidden;
    for(u32 step=0;step<steps;++step) {
      const u32 time=direction==1||p[5]?steps-step-1:step;
      float next[256];
      for(u32 unit=0;unit<hidden;++unit) {
        float gates[4];
        for(u32 gate=0;gate<4;++gate) {
          const u32 row=(direction*4+gate)*hidden+unit;
          float projection=0;
          for(u32 first=0;first<features;first+=256){float segment=0;const u32 end=first+256<features?first+256:features;
            for(u32 f=first;f<end;++f)segment=sp_fma(input[(time*batch+b)*features+f],w[row*features+f],segment);
            projection=first?projection+segment:segment;}
          float recurrent=0;for(u32 f=0;f<hidden;++f)recurrent=sp_fma(out_h[state+f],r[row*hidden+f],recurrent);
          const float offset=bias[direction*8*hidden+gate*hidden+unit]+bias[direction*8*hidden+(gate+4)*hidden+unit];
          gates[gate]=(projection+recurrent)+offset;
        }
        const float cell=logistic(gates[2])*out_c[state+unit]+logistic(gates[0])*hyperbolic(gates[3]);
        out_c[state+unit]=cell;next[unit]=logistic(gates[1])*hyperbolic(cell);
        out[((time*directions+direction)*batch+b)*hidden+unit]=next[unit];
      }
      for(u32 unit=0;unit<hidden;++unit)out_h[state+unit]=next[unit];
    }
  }
}
static void sp_snake(const float* input,const float* alpha,const float* scale,float* out,const u32* p) {
  const u32 rank=p[1],width=rank?p[8+rank-1]:1;
  const bool contiguous=rank&&p[16+rank-1]==1&&p[24+rank-1]==0&&p[32+rank-1]==0;
  for(u32 start=0;start<p[0];start+=width){
    u32 lane=0;
    if(contiguous){
      const u32 source=mapped(start,rank,p+8,reinterpret_cast<const int*>(p+16));
      const float a=alpha[mapped(start,rank,p+8,reinterpret_cast<const int*>(p+24))],s=scale[mapped(start,rank,p+8,reinterpret_cast<const int*>(p+32))];
      for(;lane+4<=width;lane+=4){
        f32x4 x;__builtin_memcpy(&x,input+source+lane,16);const f32x4 square=sp_sine_squared_four(x*f32x4{a,a,a,a});
        const f32x4 result=x+square*f32x4{s,s,s,s};__builtin_memcpy(out+start+lane,&result,16);
      }
    }
    for(;lane<width;++lane){const u32 i=start+lane;
    const float x=input[mapped(i,p[1],p+8,reinterpret_cast<const int*>(p+16))];
    const float a=alpha[mapped(i,p[1],p+8,reinterpret_cast<const int*>(p+24))];
    const float s=scale[mapped(i,p[1],p+8,reinterpret_cast<const int*>(p+32))];
    const float wave=sp_trig(x*a);out[i]=x+(wave*wave)*s;
    }
  }
}
template<bool Native> struct SpTransposeArithmetic {
  static f32x4 vector(f32x4 a,f32x4 b,f32x4 c){return sp_selected_fma<Native>(a,b,c);}
  static float scalar(float a,float b,float c){return vector(f32x4{a,a,a,a},f32x4{b,b,b,b},f32x4{c,c,c,c})[0];}
};
static void sp_conv_transpose(const float* input,const float* weight,const float* bias,float* out,float*,const u32* p) {
  if(sp_fma_accelerated())pagenarrator_transpose::run<SpTransposeArithmetic<true>>(input,weight,bias,out,p,SP_SPAN);
  else pagenarrator_transpose::run<SpTransposeArithmetic<false>>(input,weight,bias,out,p,SP_SPAN);
}
static int sp_dynamic_lstm(const float* input,const unsigned char* w,const unsigned char* r,const float* bias,const float* initial_h,const float* initial_c,const float* ws,const unsigned char* wz,const float* rs,const unsigned char* rz,float* out,float* out_h,float* out_c,unsigned char* qx,const u32* p) {
  const u32 steps=p[0],batch=p[1],features=p[2],hidden=p[3],directions=p[4],gates=4*hidden;
  float xs;int xz;if(quantization(input,steps*batch*features,xs,xz))return 1;
  for(u32 i=0;i<steps*batch*features;++i)qx[i]=static_cast<unsigned char>(quantize_value(input[i],xs,xz));
  for(u32 i=0;i<directions*batch*hidden;++i){out_h[i]=initial_h[i];out_c[i]=initial_c[i];}
  for(u32 direction=0;direction<directions;++direction)for(u32 step=0;step<steps;++step) {
    const u32 time=direction==1||p[5]?steps-step-1:step;
    float hs;int hz;if(quantization(out_h+direction*batch*hidden,batch*hidden,hs,hz))return 1;
    for(u32 b=0;b<batch;++b) {
      const u32 state=(direction*batch+b)*hidden;unsigned char qh[256];float next[256];
      int input_sum=0,state_sum=0;
      for(u32 i=0;i<features;++i)input_sum+=static_cast<int>(qx[(time*batch+b)*features+i])-xz;
      for(u32 i=0;i<hidden;++i){qh[i]=static_cast<unsigned char>(quantize_value(out_h[state+i],hs,hz));state_sum+=static_cast<int>(qh[i])-hz;}
      u32 unit=0;
      const auto evaluate=[&]<u32 Packs>(u32 first)->int{
        float values[4][Packs][4];
        for(u32 gate=0;gate<4;++gate){
          i32x4 xdot[Packs]={},hdot[Packs]={},zw[Packs],zr[Packs];
          for(u32 pack=0;pack<Packs;++pack)for(u32 lane=0;lane<4;++lane){const u32 column=gate*hidden+first+pack*4+lane,wi=p[8]?direction*gates+column:direction,ri=p[9]?direction*gates+column:direction;
            if(!(ws[wi]>0)||!(rs[ri]>0)||!__builtin_isfinite(ws[wi])||!__builtin_isfinite(rs[ri]))return 1;
            zw[pack][lane]=quantized(wz,wi,p[6]);zr[pack][lane]=quantized(rz,ri,p[7]);}
          for(u32 i=0;i<features;++i){const int q=static_cast<int>(qx[(time*batch+b)*features+i])-xz;
            for(u32 pack=0;pack<Packs;++pack)xdot[pack]+=i32x4{q,q,q,q}*quantized_four(w,(direction*features+i)*gates+gate*hidden+first+pack*4,p[6]);}
          for(u32 i=0;i<hidden;++i){const int q=static_cast<int>(qh[i])-hz;
            for(u32 pack=0;pack<Packs;++pack)hdot[pack]+=i32x4{q,q,q,q}*quantized_four(r,(direction*hidden+i)*gates+gate*hidden+first+pack*4,p[7]);}
          for(u32 pack=0;pack<Packs;++pack){
          xdot[pack]-=i32x4{input_sum,input_sum,input_sum,input_sum}*zw[pack];hdot[pack]-=i32x4{state_sum,state_sum,state_sum,state_sum}*zr[pack];
          for(u32 lane=0;lane<4;++lane){const u32 column=gate*hidden+first+pack*4+lane,wi=p[8]?direction*gates+column:direction,ri=p[9]?direction*gates+column:direction;
            const float input_scale=xs*ws[wi],state_scale=hs*rs[ri];
            const float projection=static_cast<float>(xdot[pack][lane])*input_scale+static_cast<float>(hdot[pack][lane])*state_scale;
            const float offset=bias[direction*8*hidden+column]+bias[direction*8*hidden+gates+column];
            values[gate][pack][lane]=projection+offset;}}
        }
        for(u32 pack=0;pack<Packs;++pack)for(u32 lane=0;lane<4;++lane){const u32 index=first+pack*4+lane;
          const float cell=logistic(values[2][pack][lane])*out_c[state+index]+logistic(values[0][pack][lane])*hyperbolic(values[3][pack][lane]);
          out_c[state+index]=cell;next[index]=logistic(values[1][pack][lane])*hyperbolic(cell);out[((time*directions+direction)*batch+b)*hidden+index]=next[index];}
        return 0;
      };
      for(;unit+8<=hidden;unit+=8)if(evaluate.template operator()<2>(unit))return 1;
      for(;unit+4<=hidden;unit+=4)if(evaluate.template operator()<1>(unit))return 1;
      for(;unit<hidden;++unit) {
        float values[4];
        for(u32 gate=0;gate<4;++gate) {
          const u32 column=gate*hidden+unit,wi=p[8]?direction*gates+column:direction,ri=p[9]?direction*gates+column:direction;
          if(!(ws[wi]>0)||!(rs[ri]>0)||!__builtin_isfinite(ws[wi])||!__builtin_isfinite(rs[ri]))return 1;
          const int zw=quantized(wz,wi,p[6]),zr=quantized(rz,ri,p[7]);int xdot=0,hdot=0;
          for(u32 i=0;i<features;++i)xdot+=(static_cast<int>(qx[(time*batch+b)*features+i])-xz)*(quantized(w,(direction*features+i)*gates+column,p[6])-zw);
          for(u32 i=0;i<hidden;++i)hdot+=(static_cast<int>(qh[i])-hz)*(quantized(r,(direction*hidden+i)*gates+column,p[7])-zr);
          const float input_scale=xs*ws[wi],state_scale=hs*rs[ri];
          const float projection=static_cast<float>(xdot)*input_scale+static_cast<float>(hdot)*state_scale;
          const float offset=bias[direction*8*hidden+column]+bias[direction*8*hidden+gates+column];
          values[gate]=projection+offset;
        }
        const float cell=logistic(values[2])*out_c[state+unit]+logistic(values[0])*hyperbolic(values[3]);
        out_c[state+unit]=cell;next[unit]=logistic(values[1])*hyperbolic(cell);
        out[((time*directions+direction)*batch+b)*hidden+unit]=next[unit];
      }
      for(u32 i=0;i<hidden;++i)out_h[state+i]=next[i];
    }
  }
  return 0;
}

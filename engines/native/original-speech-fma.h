// Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later
// Original IEEE binary32 arithmetic. No upstream implementation is included.
static u32 sp_bits(float value) { u32 bits; __builtin_memcpy(&bits,&value,4); return bits; }
static int sp_power(u32 bits) { const int e=(bits>>23)&255; return e?e-150:-149; }
static u32 sp_significand(u32 bits) { return (bits&0x7fffffu)|((bits&0x7f800000u)?0x800000u:0u); }
static bool sp_word_bit(const u32* words,int bit) { return bit>=0&&bit<448&&((words[bit/32]>>(bit%32))&1u); }

// Exact signed dyadic addition, followed by one ties-to-even binary32 rounding.
// Fourteen words cover the full exponent separation of a binary32 product/addend.
static float sp_integer_fma(float a,float b,float c) {
  const u32 aa=sp_bits(a),bb=sp_bits(b),cc=sp_bits(c);
  if((aa&0x7f800000u)==0x7f800000u||(bb&0x7f800000u)==0x7f800000u) {
    const float product=a*b;
    if(product!=product)return product;
    return product+c;
  }
  if((cc&0x7f800000u)==0x7f800000u)return c;
  const unsigned long long product=static_cast<unsigned long long>(sp_significand(aa))*sp_significand(bb);
  const u32 addend=sp_significand(cc);
  if(!product&&!addend)return a*b+c;
  const int pe=sp_power(aa)+sp_power(bb),ce=sp_power(cc),base=pe<ce?pe:ce;
  u32 left[14]={},right[14]={};
  for(int bit=0;bit<48;++bit)if((product>>bit)&1ull)left[(bit+pe-base)/32]|=1u<<((bit+pe-base)%32);
  for(int bit=0;bit<24;++bit)if((addend>>bit)&1u)right[(bit+ce-base)/32]|=1u<<((bit+ce-base)%32);
  const u32 ps=(aa^bb)&0x80000000u,cs=cc&0x80000000u;u32 sign=ps;
  if(ps==cs) {
    unsigned long long carry=0;
    for(u32 i=0;i<14;++i){const unsigned long long sum=static_cast<unsigned long long>(left[i])+right[i]+carry;left[i]=static_cast<u32>(sum);carry=sum>>32;}
  } else {
    int order=0;for(int i=13;i>=0;--i)if(left[i]!=right[i]){order=left[i]>right[i]?1:-1;break;}
    if(!order)return 0.0f;
    if(order<0){for(u32 i=0;i<14;++i){const u32 temp=left[i];left[i]=right[i];right[i]=temp;}sign=cs;}
    unsigned long long borrow=0;
    for(u32 i=0;i<14;++i){const unsigned long long subtrahend=static_cast<unsigned long long>(right[i])+borrow,value=left[i];left[i]=static_cast<u32>(value-subtrahend);borrow=value<subtrahend;}
  }
  int top=13;while(top>=0&&!left[top])--top;if(top<0)return 0.0f;
  const int high=top*32+31-__builtin_clz(left[top])+base;
  int quantum=high-23;if(quantum< -149)quantum=-149;
  const int drop=quantum-base;u32 rounded=0;
  for(int bit=0;bit<24;++bit)if(sp_word_bit(left,drop+bit))rounded|=1u<<bit;
  if(drop>0&&sp_word_bit(left,drop-1)) {
    bool sticky=false;for(int bit=0;bit<drop-1&&!sticky;++bit)sticky=sp_word_bit(left,bit);
    if(sticky||(rounded&1u))++rounded;
  }
  if(rounded==0x1000000u){rounded>>=1;++quantum;}
  if(!rounded)return from_bits(sign);
  if(quantum==-149&&rounded<0x800000u)return from_bits(sign|rounded);
  const int exponent=quantum+150;
  return exponent>=255?from_bits(sign|0x7f800000u):from_bits(sign|(static_cast<u32>(exponent)<<23)|(rounded&0x7fffffu));
}
static bool sp_fma_accelerated() {
#if defined(__wasm_relaxed_simd__) && !defined(SP_SOFTWARE_FMA)
  static int support=0;
#if defined(__wasm_atomics__)
  int mode=__atomic_load_n(&support,__ATOMIC_ACQUIRE);
#else
  int mode=support;
#endif
  if(!mode){
    volatile float triples[]={1.0f+0x1p-23f,1.0f-0x1p-23f,-1.0f,
      from_bits(0x7f7fffffu),2.0f,-from_bits(0x7f7fffffu),0x1p-126f,0x1p-23f,0x1p-149f,
      1.0f+0x1p-12f,1.0f+0x1p-12f,0x1p-80f};
    const f32x4 a={triples[0],triples[3],triples[6],triples[9]},b={triples[1],triples[4],triples[7],triples[10]},c={triples[2],triples[5],triples[8],triples[11]};
    const f32x4 observed=__builtin_wasm_relaxed_madd_f32x4(a,b,c);mode=2;
    for(u32 lane=0;lane<4;++lane)if(sp_bits(observed[lane])!=sp_bits(sp_integer_fma(a[lane],b[lane],c[lane])))mode=1;
#if defined(__wasm_atomics__)
    __atomic_store_n(&support,mode,__ATOMIC_RELEASE);
#else
    support=mode;
#endif
  }
  return mode==2;
#else
  return false;
#endif
}
static inline float sp_fma(float a,float b,float c) {
#if defined(__wasm_relaxed_simd__) && !defined(SP_SOFTWARE_FMA)
  if(sp_fma_accelerated())return __builtin_wasm_relaxed_madd_f32x4(f32x4{a,a,a,a},f32x4{b,b,b,b},f32x4{c,c,c,c})[0];
#endif
  const double exact_product=static_cast<double>(a)*b,sum=exact_product+c;
  unsigned long long bits;__builtin_memcpy(&bits,&sum,8);
  // Only a double result on a float midpoint or in the subnormal range can
  // require information beyond the rounded double. Resolve those with integers.
  if((bits&0x1fffffffULL)!=0x10000000ULL&&(__builtin_fabs(sum)>=0x1p-126||sum==0.0))return static_cast<float>(sum);
  return sp_integer_fma(a,b,c);
}
static inline f32x4 sp_fma_four(f32x4 a,f32x4 b,f32x4 c) {
#if defined(__wasm_relaxed_simd__) && !defined(SP_SOFTWARE_FMA)
  if(sp_fma_accelerated())return __builtin_wasm_relaxed_madd_f32x4(a,b,c);
#endif
  return f32x4{sp_fma(a[0],b[0],c[0]),sp_fma(a[1],b[1],c[1]),sp_fma(a[2],b[2],c[2]),sp_fma(a[3],b[3],c[3])};
}

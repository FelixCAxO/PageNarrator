// Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later
// Original coordinate loop. Arithmetic and rounding-segment policy are explicit
// caller contracts; this file contains no fitted approximation coefficients.
#pragma once
namespace pagenarrator_transpose {
using Vector = float __attribute__((vector_size(16)));
template<class Arithmetic, unsigned int Rows>
static void channels(const float* input, const float* weights, float* output, const unsigned int* p,
                     unsigned int batch, unsigned int group, unsigned int channel, unsigned int segment) {
  const unsigned int inputs=p[1],length=p[2],outputs=p[3],width=p[4],inner=p[5],outer=p[6],kernel=p[7];
  const unsigned int tile=p[13]?p[13]:length;
  for(unsigned int first=0;first<length;first+=tile){
    const unsigned int count=length-first<tile?length-first:tile;
    for(unsigned int tap=0;tap<kernel;++tap){
      unsigned int x=0;
      for(;x+8<=count;x+=8){
        Vector sum[Rows][2]={};
        for(unsigned int begin=0;begin<inner;begin+=segment){
          Vector partial[Rows][2]={};const unsigned int end=inner-begin<segment?inner:begin+segment;
          for(unsigned int ci=begin;ci<end;++ci){
            const float* source=input+((batch*inputs+group*inner+ci)*length)+first+x;
            Vector a,b;__builtin_memcpy(&a,source,16);__builtin_memcpy(&b,source+4,16);
            for(unsigned int row=0;row<Rows;++row){
              const float w=weights[((group*inner+ci)*outer+channel+row)*kernel+tap];
              const Vector coefficient={w,w,w,w};
              partial[row][0]=Arithmetic::vector(a,coefficient,partial[row][0]);
              partial[row][1]=Arithmetic::vector(b,coefficient,partial[row][1]);
            }
          }
          for(unsigned int row=0;row<Rows;++row)for(unsigned int v=0;v<2;++v)
            sum[row][v]=begin?sum[row][v]+partial[row][v]:partial[row][v];
        }
        for(unsigned int row=0;row<Rows;++row)for(unsigned int lane=0;lane<8;++lane){
          const int to=static_cast<int>((first+x+lane)*p[8]+tap*p[9])-static_cast<int>(p[10]);
          if(to>=0&&to<static_cast<int>(width))output[((batch*outputs+group*outer+channel+row)*width)+to]+=sum[row][lane/4][lane%4];
        }
      }
      for(;x<count;++x)for(unsigned int row=0;row<Rows;++row){
        float sum=0;
        for(unsigned int begin=0;begin<inner;begin+=segment){
          float partial=0;const unsigned int end=inner-begin<segment?inner:begin+segment;
          for(unsigned int ci=begin;ci<end;++ci)
            partial=Arithmetic::scalar(input[(batch*inputs+group*inner+ci)*length+first+x],weights[((group*inner+ci)*outer+channel+row)*kernel+tap],partial);
          sum=begin?sum+partial:partial;
        }
        const int to=static_cast<int>((first+x)*p[8]+tap*p[9])-static_cast<int>(p[10]);
        if(to>=0&&to<static_cast<int>(width))output[((batch*outputs+group*outer+channel+row)*width)+to]+=sum;
      }
    }
  }
}
template<class Arithmetic>
static void run(const float* input,const float* weights,const float* bias,float* output,const unsigned int* p,unsigned int segment){
  for(unsigned int i=0;i<p[0]*p[3]*p[4];++i)output[i]=0;
  for(unsigned int n=0;n<p[0];++n)for(unsigned int group=0;group<p[1]/p[5];++group){
    unsigned int channel=0;
    for(;channel+2<=p[6];channel+=2)channels<Arithmetic,2>(input,weights,output,p,n,group,channel,segment);
    if(channel<p[6])channels<Arithmetic,1>(input,weights,output,p,n,group,channel,segment);
  }
  for(unsigned int n=0;n<p[0];++n)for(unsigned int c=0;c<p[3];++c)for(unsigned int x=0;x<p[4];++x){
    float& value=output[(n*p[3]+c)*p[4]+x];if(p[11])value+=bias[c];if(p[12]&&value<0)value=0;
  }
}
}

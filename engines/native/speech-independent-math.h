// Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later
// Original speech mathematics: Taylor/Maclaurin series, exponential identities
// and integer range reduction. No fitted approximation coefficients are used.
#include "speech-independent-constants.h"

// Activations use engine.cpp's reciprocal-factorial exponential.
static float hyperbolic(float x) {
  if (x != x || x == 0.0f) return x;
  const double a = __builtin_fabs(static_cast<double>(x));
  double value;
  if (a < 0.125) {
    const double z = a * a;
    value = a * (1.0 + z * (-1.0/3 + z * (2.0/15 + z * (-17.0/315 + z * (62.0/2835 - z * 1382.0/155925)))));
  } else { const float e = exponential(-2.0f * static_cast<float>(a)); value = (1.0f - e) / (1.0f + e); }
  return static_cast<float>(__builtin_signbit(x) ? -value : value);
}
static float logistic(float x) {
  if (x != x) return x;
  const float e = exponential(-__builtin_fabsf(x));
  return x < 0 ? e / (1.0f + e) : 1.0f / (1.0f + e);
}
static u32 sp_window(const u32* words, int end) {
  u32 result = 0;
  for (int bit = 0; bit < 16; ++bit) {
    const int index = end - 16 + bit;
    if (index >= 0 && index < 288) result |= ((words[index / 16] >> (index % 16)) & 1u) << bit;
  }
  return result;
}
struct SpAngle { double reduced; u32 quadrant; };
constexpr double sp_half_pi = 1.570796326794896619231321691639751442;
static SpAngle sp_reduce(float x) {
  const double a = __builtin_fabs(static_cast<double>(x));
  if (a < 16384.0) {
    const double n = __builtin_elementwise_roundeven(a / sp_half_pi);
    return {a - n * sp_half_pi, static_cast<u32>(n) & 3u};
  }
  union { float value; u32 bits; } encoded = {static_cast<float>(a)};
  const u32 mantissa = (encoded.bits & 0x7fffffu) | 0x800000u;
  u32 product[18] = {};
  for (u32 digit = 0; digit < 2; ++digit) {
    const u32 multiplier = (mantissa >> (16 * digit)) & 65535u;
    u32 carry = 0;
    for (u32 i = 0; i < 16; ++i) {
      const u32 value = sp_two_over_pi[i] * multiplier + product[i + digit] + carry;
      product[i + digit] = value & 65535u; carry = value >> 16;
    }
    product[16 + digit] = carry;
  }
  // x = mantissa * 2^(E-23); the constant has 256 fractional bits.
  const int shift = 279 - (static_cast<int>(encoded.bits >> 23) - 127);
  const u32 round = sp_window(product, shift) >> 15;
  const u32 quadrant = (((sp_window(product, shift + 2) >> 14) & 3u) + round) & 3u;
  if (round) {
    u32 carry = 1;
    for (u32 i = 0; i < 18; ++i) { const u32 value = (product[i] ^ 65535u) + carry; product[i] = value & 65535u; carry = value >> 16; }
  }
  const double fraction = sp_window(product, shift) / 65536.0
    + sp_window(product, shift - 16) / 4294967296.0
    + sp_window(product, shift - 32) / 281474976710656.0;
  return {(round ? -fraction : fraction) * sp_half_pi, quadrant};
}
static float sp_trig(float x, bool cosine = false) {
  if (!__builtin_isfinite(x)) return from_bits(0x7fc00000u);
  if (__builtin_fabsf(x) < 0.000244140625f) return cosine ? 1.0f : x;
  const SpAngle angle = sp_reduce(x);
  const double r = angle.reduced, z = r * r;
  double sin_series = -1.0 / 1307674368000.0, cos_series = -1.0 / 87178291200.0;
  for (int k = 6; k >= 0; --k) {
    sin_series = ((k & 1) ? -1.0 : 1.0) / sp_factorial[2*k+1] + z * sin_series;
    cos_series = ((k & 1) ? -1.0 : 1.0) / sp_factorial[2*k] + z * cos_series;
  }
  const double sine = r * sin_series, cos = cos_series;
  const u32 q = (angle.quadrant + (cosine ? 1u : 0u)) & 3u;
  double result = (q & 1u) ? cos : sine;
  if (q & 2u) result = -result;
  if (!cosine && __builtin_signbit(x)) result = -result;
  return static_cast<float>(result);
}
// Packet trigonometry: binary64 reduction by one pi/2 constant, then binary32
// Maclaurin series on [-pi/4, pi/4] (truncation below 1e-11). Packets with a
// huge or nonfinite lane take sp_trig's integer reduction instead.
using sp_integers = int __attribute__((vector_size(16)));
static bool sp_packet_reducible(f32x4 value) {
  const f32x4 absolute = __builtin_elementwise_abs(value);
  return absolute[0] < 16384.0f && absolute[1] < 16384.0f && absolute[2] < 16384.0f && absolute[3] < 16384.0f;
}
// |value| = quadrant * pi/2 + r with |r| <= pi/4.
static f32x4 sp_reduce_four(f32x4 value, sp_integers& quadrant) {
  using f32x2 = float __attribute__((vector_size(8)));
  using f64x2 = double __attribute__((vector_size(16)));
  using i32x2 = int __attribute__((vector_size(8)));
  const f32x4 absolute = __builtin_elementwise_abs(value);
  f32x2 reduced[2]; i32x2 turns[2];
  for (u32 half = 0; half < 2; ++half) {
    const f64x2 a = __builtin_convertvector(half ? __builtin_shufflevector(absolute, absolute, 2, 3) : __builtin_shufflevector(absolute, absolute, 0, 1), f64x2);
    const f64x2 n = __builtin_elementwise_roundeven(a * (1.0 / sp_half_pi));
    reduced[half] = __builtin_convertvector(a - n * sp_half_pi, f32x2);
    turns[half] = __builtin_convertvector(n, i32x2);
  }
  quadrant = __builtin_shufflevector(turns[0], turns[1], 0, 1, 2, 3);
  return __builtin_shufflevector(reduced[0], reduced[1], 0, 1, 2, 3);
}
static f32x4 sp_sine_series(f32x4 r, f32x4 z) {
  return r + (r * z) * (-1.0f/6 + z * (1.0f/120 + z * (-1.0f/5040 + z * (1.0f/362880 - z / 39916800.0f))));
}
static f32x4 sp_trig_four(f32x4 value, bool cosine = false) {
  if (!sp_packet_reducible(value)) return f32x4{sp_trig(value[0], cosine), sp_trig(value[1], cosine), sp_trig(value[2], cosine), sp_trig(value[3], cosine)};
  sp_integers q; const f32x4 r = sp_reduce_four(value, q), z = r * r;
  q += cosine ? 1 : 0;
  const sp_integers zero = {}, one = {1, 1, 1, 1}, two = {2, 2, 2, 2};
  const f32x4 cos = 1.0f + z * (-.5f + z * (1.0f/24 + z * (-1.0f/720 + z * (1.0f/40320 + z * (-1.0f/3628800 + z / 479001600.0f)))));
  const f32x4 output = ((q & one) != zero) ? cos : sp_sine_series(r, z);
  sp_integers signs; __builtin_memcpy(&signs, &value, 16);
  const sp_integers negative = ((q & two) != zero) ^ (cosine ? zero : (signs >> 31));
  return (negative != zero) ? -output : output;
}
// Snake needs only sin^2. On odd quadrants it is cos^2(r) = 1 - sin^2(r), with sin^2(r) <= 1/2.
static f32x4 sp_sine_squared_four(f32x4 value) {
  if (!sp_packet_reducible(value)) { const f32x4 wave = {sp_trig(value[0]), sp_trig(value[1]), sp_trig(value[2]), sp_trig(value[3])}; return wave * wave; }
  sp_integers q; const f32x4 r = sp_reduce_four(value, q), sine = sp_sine_series(r, r * r), square = sine * sine;
  const sp_integers zero = {}, one = {1, 1, 1, 1};
  return ((q & one) != zero) ? 1.0f - square : square;
}
static double sine(double x) {
  // STFT roots have small double angles. Keep double input precision until output.
  constexpr double pi = 3.141592653589793238462643383279502884;
  x -= __builtin_floor((x + pi) / (2.0*pi)) * (2.0*pi);
  if (x > pi/2) x = pi-x; else if (x < -pi/2) x = -pi-x;
  const double z=x*x;double term=x,sum=x;
  for(u32 order=1;order<=14;++order){term*= -z/static_cast<double>((2*order)*(2*order+1));sum+=term;}
  return sum;
}
// Gregory series after reciprocal and (r-1)/(r+1) reductions to |r| <= tan(pi/8).
static float sp_atan(float value) {
  if (value != value) return value;
  double r=__builtin_fabs(static_cast<double>(value));const bool reciprocal=r>1;if(reciprocal)r=1.0/r;
  const bool shifted=r>.4142135623730950488;if(shifted)r=(r-1)/(r+1);
  const double z=r*r;
  double sum=r*(1+z*(-1.0/3+z*(1.0/5+z*(-1.0/7+z*(1.0/9+z*(-1.0/11+z*(1.0/13+z*(-1.0/15+z*(1.0/17+z*(-1.0/19+z*(1.0/21+z*(-1.0/23+z/25))))))))))));
  if(shifted)sum+=.785398163397448309615660845819875721;if(reciprocal)sum=sp_half_pi-sum;
  return static_cast<float>(__builtin_signbit(value)?-sum:sum);
}
static void sp_speech_softmax(const float* input,float* output,const u32* p) {
  for(u32 row=0;row<p[0];++row){const u32 start=row*p[1];float maximum=-from_bits(0x7f800000u);
    for(u32 i=0;i<p[1];++i)if(input[start+i]>maximum)maximum=input[start+i];
    float partial[8]={};
    for(u32 i=0;i<p[1];++i){output[start+i]=exponential(input[start+i]-maximum);partial[i%8]+=output[start+i];}
    for(u32 distance=1;distance<8;distance*=2)for(u32 i=0;i<8;i+=2*distance)partial[i]+=partial[i+distance];
    const float reciprocal=1.0f/partial[0];for(u32 i=0;i<p[1];++i)output[start+i]*=reciprocal;
  }
}

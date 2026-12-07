// Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later
// Original OCR-only operators, written from tensor coordinate definitions.
// No retained speech schedules, packet reductions or approximation coefficients.
#include "engine.cpp"

static u32 address(u32 linear, u32 rank, const u32* dimensions, const u32* strides) {
  int result = 0;
  while (rank) {
    --rank;
    result += static_cast<int>(linear % dimensions[rank]) * static_cast<int>(strides[rank]);
    linear /= dimensions[rank];
  }
  return static_cast<u32>(result);
}

// Vector form of engine.cpp's original range-reduced Taylor exponential.
// Coefficients are reciprocal factorials, not a fitted external approximation.
static f32x4 lane_exp(f32x4 input) {
  for (u32 lane = 0; lane < 4; ++lane) if (!__builtin_isfinite(input[lane]) || input[lane] < -80 || input[lane] > 80)
    return f32x4{exponential(input[0]), exponential(input[1]), exponential(input[2]), exponential(input[3])};
  using integers = int __attribute__((vector_size(16)));
  using bits = u32 __attribute__((vector_size(16)));
  const integers power = __builtin_convertvector(__builtin_elementwise_floor(input * (1.0f / 0.6931471805599453f) + 0.5f), integers);
  const f32x4 n = __builtin_convertvector(power, f32x4);
  constexpr float high = 45426.0f / 65536.0f, low = static_cast<float>(0.6931471805599453 - 45426.0 / 65536.0);
  const f32x4 r = (input - n * high) - n * low;
  f32x4 series = {1.0f / 40320, 1.0f / 40320, 1.0f / 40320, 1.0f / 40320};
  series = 1.0f / 5040 + r * series;
  series = 1.0f / 720 + r * series;
  series = 1.0f / 120 + r * series;
  series = 1.0f / 24 + r * series;
  series = 1.0f / 6 + r * series;
  series = 0.5f + r * series;
  series = 1.0f + r * series;
  series = 1.0f + r * series;
  const bits encoded = __builtin_convertvector(power + 127, bits) << 23;
  f32x4 scale; __builtin_memcpy(&scale, &encoded, 16);
  return series * scale;
}

extern "C" void pn_ocr_unary(const float* source, float* destination, u32 count, u32 operation, float alpha, float beta) {
  u32 at = 0;
  const f32x4 zero = {};
  for (; at + 4 <= count; at += 4) {
    f32x4 value, output;
    __builtin_memcpy(&value, source + at, 16);
    const f32x4 magnitude = (value < zero) ? -value : value;
    switch (operation) {
      case 1: output = (value < zero) ? zero : value; break;
      case 2: {
        const f32x4 e = lane_exp(-magnitude);
        output = (value < zero) ? e / (1.0f + e) : 1.0f / (1.0f + e); break;
      }
      case 3: {
        const f32x4 e = lane_exp(-2.0f * magnitude), t = (1.0f - e) / (1.0f + e);
        output = (value < zero) ? -t : t; break;
      }
      case 4: {
        // Same original error-function policy as the first-party scalar engine.
        const f32x4 t = 1.0f / (1.0f + 0.3275911f * magnitude);
        const f32x4 p = (((((1.061405429f * t - 1.453152027f) * t) + 1.421413741f) * t
          - 0.284496736f) * t + 0.254829592f) * t;
        const f32x4 positive = 1.0f - p * lane_exp(-magnitude * magnitude);
        output = (value < zero) ? -positive : positive;
        output = (value == zero) ? value : output; break;
      }
      case 5: output = __builtin_elementwise_sqrt(value); break;
      case 6: output = lane_exp(value); break;
      case 7: output = -value; break;
      case 8: output = 1.0f / value; break;
      case 9: {
        const f32x4 transformed = value * alpha + beta;
        output = (transformed < zero) ? zero : (transformed > 1.0f) ? f32x4{1, 1, 1, 1} : transformed; break;
      }
      default: output = value;
    }
    __builtin_memcpy(destination + at, &output, 16);
  }
  if (at < count) pn_unary(source + at, destination + at, count - at, operation, alpha, beta);
}

static float binary_value(float left, float right, u32 operation) {
  switch (operation) {
    case 0: return left + right;
    case 1: return left * right;
    case 2: return left / right;
    case 3: return left - right;
    default: return left * left;
  }
}

extern "C" int pn_ocr_binary(const float* left, const float* right, float* result, const u32* plan) {
  const u32 rank = plan[1], operation = plan[2];
  const u32 width = rank ? plan[8 + rank - 1] : 1;
  const u32 leftStep = plan[3] == 1 ? 1 : plan[3] == 2 ? 0 : plan[16 + rank - 1];
  const u32 rightStep = plan[4] == 1 ? 1 : plan[4] == 2 ? 0 : plan[24 + rank - 1];
  for (u32 start = 0; start < plan[0]; start += width) {
    const u32 a = plan[3] == 1 ? start : plan[3] == 2 ? 0 : address(start, rank, plan + 8, plan + 16);
    const u32 b = plan[4] == 1 ? start : plan[4] == 2 ? 0 : address(start, rank, plan + 8, plan + 24);
    u32 position = 0;
    if (operation < 4 && leftStep <= 1 && rightStep <= 1) {
      for (; position + 4 <= width; position += 4) {
        f32x4 x = {left[a], left[a], left[a], left[a]}, y = {right[b], right[b], right[b], right[b]};
        if (leftStep) __builtin_memcpy(&x, left + a + position, 16);
        if (rightStep) __builtin_memcpy(&y, right + b + position, 16);
        const f32x4 value = operation == 0 ? x + y : operation == 1 ? x * y : operation == 2 ? x / y : x - y;
        __builtin_memcpy(result + start + position, &value, 16);
      }
    }
    for (; position < width; ++position) {
      const float x = left[a + position * leftStep], y = right[b + position * rightStep];
      if (operation == 4 && y != 2.0f) return 1;
      result[start + position] = binary_value(x, y, operation);
    }
  }
  return 0;
}

// Eight independent output rows share a four-column vector of the right matrix.
// Each accumulator visits its reduction dimension in ascending order, unfused.
static void product(const float* left, const float* right, float* result, u32 rows, u32 columns, u32 inner, u32 resultStride) {
  for (u32 first = 0; first < rows; first += 8) {
    const u32 active = rows - first < 8 ? rows - first : 8;
    u32 column = 0;
    for (; column + 4 <= columns; column += 4) {
      f32x4 sums[8] = {};
      for (u32 reduction = 0; reduction < inner; ++reduction) {
        f32x4 values;
        __builtin_memcpy(&values, right + reduction * columns + column, 16);
        for (u32 row = 0; row < active; ++row) {
          const float value = left[(first + row) * inner + reduction];
          sums[row] += f32x4{value, value, value, value} * values;
        }
      }
      for (u32 row = 0; row < active; ++row) __builtin_memcpy(result + (first + row) * resultStride + column, sums + row, 16);
    }
    for (; column < columns; ++column) for (u32 row = 0; row < active; ++row) {
      float total = 0;
      for (u32 reduction = 0; reduction < inner; ++reduction) total += left[(first + row) * inner + reduction] * right[reduction * columns + column];
      result[(first + row) * resultStride + column] = total;
    }
  }
}

extern "C" void pn_ocr_matmul(const float* left, const float* right, float* result, const u32* plan) {
  for (u32 batch = 0; batch < plan[4]; ++batch) {
    const u32 a = address(batch, plan[3], plan + 8, plan + 16) * plan[0] * plan[2];
    const u32 b = address(batch, plan[3], plan + 8, plan + 24) * plan[2] * plan[1];
    product(left + a, right + b, result + batch * plan[0] * plan[1], plan[0], plan[1], plan[2], plan[1]);
  }
}

extern "C" void pn_ocr_conv(const float* input, const float* weights, const float* bias, float* output, float* workspace, const u32* p) {
  const u32 batches = p[0], channels = p[1], height = p[2], width = p[3], filters = p[4];
  const u32 outHeight = p[5], outWidth = p[6], groupInputs = p[7], groupOutputs = p[8];
  const u32 kernelHeight = p[9], kernelWidth = p[10], strideY = p[11], strideX = p[12];
  const u32 dilationY = p[13], dilationX = p[14], top = p[15], left = p[16];
  const bool hasBias = p[17], relu = p[18], transposed = p[19];
  const u32 plane = outHeight * outWidth, kernel = groupInputs * kernelHeight * kernelWidth;
  const bool pointwise = !transposed && kernelHeight == 1 && kernelWidth == 1 && strideY == 1 && strideX == 1
    && !top && !left && outHeight == height && outWidth == width;
  if (pointwise || (!transposed && p[20])) {
    for (u32 batch = 0; batch < batches; ++batch) for (u32 group = 0; group < channels / groupInputs; ++group) {
      const u32 tile = pointwise ? plane : p[20];
      for (u32 start = 0; start < plane; start += tile) {
        const u32 columns = plane - start < tile ? plane - start : tile;
        const float* rhs = input + (batch * channels + group * groupInputs) * height * width;
        if (!pointwise) {
          for (u32 k = 0; k < kernel; ++k) {
            const u32 channel = k / (kernelHeight * kernelWidth), ky = (k / kernelWidth) % kernelHeight, kx = k % kernelWidth;
            for (u32 x = 0; x < columns; ++x) {
              const u32 position = start + x;
              const int sy = static_cast<int>(position / outWidth * strideY + ky * dilationY) - static_cast<int>(top);
              const int sx = static_cast<int>(position % outWidth * strideX + kx * dilationX) - static_cast<int>(left);
              workspace[k * columns + x] = sy >= 0 && sx >= 0 && sy < static_cast<int>(height) && sx < static_cast<int>(width)
                ? rhs[(channel * height + sy) * width + sx] : 0.0f;
            }
          }
          rhs = workspace;
        }
        float* destination = output + (batch * filters + group * groupOutputs) * plane + start;
        product(weights + group * groupOutputs * kernel, rhs, destination, groupOutputs, columns, kernel, plane);
        for (u32 filter = 0; filter < groupOutputs; ++filter) for (u32 x = 0; x < columns; ++x) {
          float& value = destination[filter * plane + x];
          if (hasBias) value += bias[group * groupOutputs + filter];
          if (relu && value < 0) value = 0;
        }
      }
    }
    return;
  }
  for (u32 batch = 0; batch < batches; ++batch) for (u32 filter = 0; filter < filters; ++filter)
    for (u32 y = 0; y < outHeight; ++y) {
      for (u32 x = 0; x < outWidth; x += 4) {
        f32x4 total = {0, 0, 0, 0};
        if (hasBias) total = f32x4{bias[filter], bias[filter], bias[filter], bias[filter]};
        const u32 lanes = outWidth - x < 4 ? outWidth - x : 4;
        for (u32 channel = 0; channel < groupInputs; ++channel) for (u32 ky = 0; ky < kernelHeight; ++ky) {
          int sy = transposed ? static_cast<int>(y + top) - static_cast<int>(ky * dilationY)
            : static_cast<int>(y * strideY + ky * dilationY) - static_cast<int>(top);
          if (transposed) { if (sy < 0 || sy % strideY) continue; sy /= strideY; }
          if (sy < 0 || sy >= static_cast<int>(height)) continue;
          const u32 inputChannel = filter / groupOutputs * groupInputs + channel;
          for (u32 kx = 0; kx < kernelWidth; ++kx) {
            const u32 index = transposed ? ((inputChannel * groupOutputs + filter % groupOutputs) * kernelHeight + ky) * kernelWidth + kx
              : ((filter * groupInputs + channel) * kernelHeight + ky) * kernelWidth + kx;
            const float coefficient = weights[index];
            f32x4 pixels = {};
            const int firstX = transposed ? static_cast<int>(x + left) - static_cast<int>(kx * dilationX)
              : static_cast<int>(x * strideX + kx * dilationX) - static_cast<int>(left);
            const float* row = input + ((batch * channels + inputChannel) * height + sy) * width;
            if (!transposed && strideX == 1 && lanes == 4 && firstX >= 0 && firstX + 4 <= static_cast<int>(width)) {
              __builtin_memcpy(&pixels, row + firstX, 16);
            } else for (u32 lane = 0; lane < lanes; ++lane) {
              int sx = firstX + lane * (transposed ? 1 : strideX);
              if (transposed) { if (sx < 0 || sx % strideX) continue; sx /= strideX; }
              if (sx >= 0 && sx < static_cast<int>(width)) pixels[lane] = row[sx];
            }
            total += pixels * f32x4{coefficient, coefficient, coefficient, coefficient};
          }
        }
        for (u32 lane = 0; lane < lanes; ++lane) output[(batch * filters + filter) * plane + y * outWidth + x + lane]
          = relu && total[lane] < 0 ? 0.0f : total[lane];
      }
    }
}

extern "C" void pn_ocr_reduce(const float* source, float* result, const u32* plan) {
  u32 strides[8], stride = 1;
  for (u32 axis = plan[2]; axis; --axis) { strides[axis - 1] = stride; stride *= plan[8 + axis - 1]; }
  for (u32 destination = 0; destination < plan[0]; ++destination) {
    u32 base = 0, coordinate = destination;
    if (!plan[5]) for (u32 axis = plan[2]; axis; --axis) if (!(plan[3] & (1u << (axis - 1)))) {
      base += coordinate % plan[8 + axis - 1] * strides[axis - 1]; coordinate /= plan[8 + axis - 1];
    }
    float value = plan[4] == 1 ? -from_bits(0x7f800000u) : 0.0f;
    for (u32 reduction = 0; reduction < plan[1]; ++reduction) {
      u32 index = plan[5] ? destination * plan[1] + reduction : base, remaining = reduction;
      if (!plan[5]) for (u32 axis = plan[2]; axis; --axis) if (plan[3] & (1u << (axis - 1))) {
        index += remaining % plan[8 + axis - 1] * strides[axis - 1]; remaining /= plan[8 + axis - 1];
      }
      value = plan[4] == 1 ? (source[index] > value ? source[index] : value) : value + source[index];
    }
    result[destination] = plan[4] == 0 ? value / plan[1] : value;
  }
}

extern "C" void pn_ocr_pool(const float* source, float* result, const u32* p) {
  for (u32 at = 0; at < p[0]; ++at) {
    const u32 channel = at / (p[3] * p[4]), y = at / p[4] % p[3], x = at % p[4];
    float value = p[13] ? 0.0f : -from_bits(0x7f800000u);
    u32 divisor = 0;
    for (u32 row = 0; row < p[5]; ++row) for (u32 column = 0; column < p[6]; ++column) {
      const int sy = static_cast<int>(y * p[7] + row * p[9]) - static_cast<int>(p[11]);
      const int sx = static_cast<int>(x * p[8] + column * p[10]) - static_cast<int>(p[12]);
      if (sy >= 0 && sx >= 0 && sy < static_cast<int>(p[1]) && sx < static_cast<int>(p[2])) {
        const float pixel = source[(channel * p[1] + sy) * p[2] + sx];
        value = p[13] ? value + pixel : pixel > value ? pixel : value; ++divisor;
      } else if (p[14] && sy >= -static_cast<int>(p[11]) && sx >= -static_cast<int>(p[12])
        && sy < static_cast<int>(p[1] + p[15]) && sx < static_cast<int>(p[2] + p[16])) ++divisor;
    }
    result[at] = p[13] ? value / divisor : value;
  }
}

static float resize_position(u32 index, u32 input, u32 output, float scale, u32 mode) {
  if (mode == 1) return output <= 1 ? 0.0f : static_cast<float>(index) * (input - 1) / (output - 1);
  if (mode == 2) return index / scale;
  if (mode == 3 && output == 1) return 0.0f;
  return (index + 0.5f) / scale - 0.5f;
}
static u32 edge(int index, u32 length) { return index < 0 ? 0 : static_cast<u32>(index) < length ? index : length - 1; }
static u32 nearest_pixel(float position, u32 length, u32 mode) {
  const float lower = __builtin_floorf(position);
  int rounded = static_cast<int>(lower);
  if (mode == 0) rounded += position - lower > 0.5f;
  if (mode == 1) rounded += position - lower >= 0.5f;
  if (mode == 3) rounded = static_cast<int>(__builtin_ceilf(position));
  return edge(rounded, length);
}
extern "C" void pn_ocr_resize(const float* source, float* result, const u32* p) {
  for (u32 at = 0; at < p[0]; ++at) {
    const u32 plane = at / (p[3] * p[4]);
    const float y = resize_position(at / p[4] % p[3], p[1], p[3], from_bits(p[5]), p[8]);
    const float x = resize_position(at % p[4], p[2], p[4], from_bits(p[6]), p[8]);
    const float* pixels = source + plane * p[1] * p[2];
    if (!p[7]) { result[at] = pixels[nearest_pixel(y, p[1], p[9]) * p[2] + nearest_pixel(x, p[2], p[9])]; continue; }
    const float cy = y < 0 ? 0 : y > p[1] - 1 ? p[1] - 1 : y, cx = x < 0 ? 0 : x > p[2] - 1 ? p[2] - 1 : x;
    const int row = static_cast<int>(__builtin_floorf(cy)), column = static_cast<int>(__builtin_floorf(cx));
    const float dy = cy - row, dx = cx - column;
    const float a = pixels[edge(row, p[1]) * p[2] + edge(column, p[2])] * (1.0f - dx)
      + pixels[edge(row, p[1]) * p[2] + edge(column + 1, p[2])] * dx;
    const float b = pixels[edge(row + 1, p[1]) * p[2] + edge(column, p[2])] * (1.0f - dx)
      + pixels[edge(row + 1, p[1]) * p[2] + edge(column + 1, p[2])] * dx;
    result[at] = a * (1.0f - dy) + b * dy;
  }
}

extern "C" void pn_ocr_copy(const unsigned char* source, unsigned char* result, u32 bytes) {
  __builtin_memcpy(result, source, bytes);
}
extern "C" void pn_ocr_index(const unsigned char* source, unsigned char* result, const u32* plan) {
  for (u32 index = 0; index < plan[0]; ++index)
    pn_ocr_copy(source + (plan[2] + address(index, plan[1], plan + 8, plan + 16)) * plan[3], result + index * plan[3], plan[3]);
}
extern "C" void pn_ocr_concat(const unsigned char* source, unsigned char* result, const u32* plan) {
  const u32 block = plan[1] * plan[2], bytes = block * plan[5];
  for (u32 start = 0; start < plan[0]; start += block)
    pn_ocr_copy(source + start * plan[5], result + (start / block * plan[3] + plan[4]) * plan[2] * plan[5], bytes);
}
extern "C" void pn_ocr_gather(const unsigned char* source, unsigned char* result, const u32* plan) {
  for (u32 at = 0; at < plan[0]; ++at) {
    const u32 outer = at / (plan[1] * plan[2]), selected = plan[8 + at / plan[1] % plan[2]];
    pn_ocr_copy(source + ((outer * plan[3] + selected) * plan[1] + at % plan[1]) * plan[4], result + at * plan[4], plan[4]);
  }
}
extern "C" void pn_ocr_norm(const float* source, const float* scale, const float* bias, const float* mean, const float* variance, float* result, const u32* plan) {
  for (u32 at = 0; at < plan[0]; ++at) {
    const u32 channel = at / plan[2] % plan[1];
    result[at] = (source[at] - mean[channel]) * scale[channel] / __builtin_sqrtf(variance[channel] + from_bits(plan[3])) + bias[channel];
  }
}
extern "C" void pn_ocr_softmax(const float* source, float* result, const u32* plan) {
  for (u32 row = 0; row < plan[0]; ++row) {
    const u32 start = row * plan[1];
    float maximum = -from_bits(0x7f800000u), total = 0;
    for (u32 column = 0; column < plan[1]; ++column) if (source[start + column] > maximum) maximum = source[start + column];
    for (u32 column = 0; column < plan[1]; ++column) { result[start + column] = exponential(source[start + column] - maximum); total += result[start + column]; }
    for (u32 column = 0; column < plan[1]; ++column) result[start + column] /= total;
  }
}
extern "C" void pn_ocr_argmax(const float* source, int* result, const u32* plan) {
  for (u32 at = 0; at < plan[0]; ++at) {
    const u32 base = at / plan[2] * plan[1] * plan[2] + at % plan[2];
    u32 selected = 0;
    for (u32 index = 1; index < plan[1]; ++index)
      if (source[base + index * plan[2]] > source[base + selected * plan[2]]
        || (plan[3] && source[base + index * plan[2]] == source[base + selected * plan[2]])) selected = index;
    result[at] = static_cast<int>(selected);
  }
}

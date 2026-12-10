import { describe, expect, it } from 'vitest';
import { encodeWavPcm16, resampleLinear } from '@/lib/audio-recorder';

describe('Azure Speech Compatible WAV PCM 16kHz Encoder', () => {
  it('encodes valid RIFF/WAVE PCM 16kHz 16-bit mono header', async () => {
    const samples = new Float32Array(1600); // 100ms at 16kHz
    for (let i = 0; i < samples.length; i += 1) {
      samples[i] = Math.sin((2 * Math.PI * 440 * i) / 16000) * 0.5;
    }

    const blob = encodeWavPcm16(samples, 16000);
    expect(blob.type).toBe('audio/wav');
    expect(blob.size).toBe(44 + samples.length * 2);

    const buf = await blob.arrayBuffer();
    const view = new DataView(buf);
    const str = (offset: number, len: number) =>
      String.fromCharCode(...new Uint8Array(buf, offset, len));

    expect(str(0, 4)).toBe('RIFF');
    expect(str(8, 4)).toBe('WAVE');
    expect(str(12, 4)).toBe('fmt ');
    expect(view.getUint16(20, true)).toBe(1); // PCM
    expect(view.getUint16(22, true)).toBe(1); // Mono
    expect(view.getUint32(24, true)).toBe(16000); // Sample rate
    expect(view.getUint16(34, true)).toBe(16); // Bits per sample
    expect(str(36, 4)).toBe('data');
    expect(view.getUint32(40, true)).toBe(samples.length * 2);
  });

  it('resamples 48kHz audio down to 16kHz accurately', () => {
    const src = new Float32Array(4800).fill(0.25);
    const dst = resampleLinear(src, 48000, 16000);
    expect(dst.length).toBe(1600);
    expect(dst[0]).toBeCloseTo(0.25, 4);
  });
});

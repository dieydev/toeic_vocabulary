/**
 * Browser Web Audio API Recorder generating Azure Speech compatible
 * WAV PCM 16kHz, 16-bit, Mono audio + live waveform analysis + silence detection.
 */

export interface RecordedAudioResult {
  wavBlob: Blob;
  objectUrl: string;
  durationMs: number;
  peakAmplitude: number;
  rmsLevel: number;
  isTooQuiet: boolean;
}

export function encodeWavPcm16(samples: Float32Array, sampleRate = 16000): Blob {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM linear
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // Byte rate
  view.setUint16(32, 2, true); // Block align
  view.setUint16(34, 16, true); // Bits per sample
  writeString(36, 'data');
  view.setUint32(40, samples.length * 2, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i += 1) {
    const s = Math.max(-1, Math.min(1, samples[i] ?? 0));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += 2;
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

export function resampleLinear(
  input: Float32Array,
  sourceRate: number,
  targetRate = 16000,
): Float32Array {
  if (sourceRate === targetRate) return input;
  const ratio = sourceRate / targetRate;
  const outputLength = Math.max(1, Math.floor(input.length / ratio));
  const output = new Float32Array(outputLength);
  for (let i = 0; i < outputLength; i += 1) {
    const pos = i * ratio;
    const idx = Math.floor(pos);
    const frac = pos - idx;
    const s0 = input[idx] ?? 0;
    const s1 = input[Math.min(idx + 1, input.length - 1)] ?? s0;
    output[i] = s0 + (s1 - s0) * frac;
  }
  return output;
}

export class MicrophoneWavRecorder {
  private stream: MediaStream | null = null;
  private audioCtx: AudioContext | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private analyser: AnalyserNode | null = null;
  private processor: ScriptProcessorNode | null = null;
  private chunks: Float32Array[] = [];
  private startedAt = 0;
  private rafId: number | null = null;

  async start(onWaveform?: (bars: number[]) => void): Promise<void> {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Trình duyệt không hỗ trợ truy cập micro.');
    }

    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        channelCount: 1,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.audioCtx = new AudioCtx();
    this.sourceNode = this.audioCtx.createMediaStreamSource(this.stream);
    this.analyser = this.audioCtx.createAnalyser();
    this.analyser.fftSize = 64;

    // ScriptProcessorNode provides universal cross-browser raw PCM capture without needing external AudioWorklet file path quirks
    this.processor = this.audioCtx.createScriptProcessor(4096, 1, 1);
    this.chunks = [];
    this.startedAt = performance.now();

    this.processor.onaudioprocess = (event) => {
      const channelData = event.inputBuffer.getChannelData(0);
      this.chunks.push(new Float32Array(channelData));
    };

    this.sourceNode.connect(this.analyser);
    this.analyser.connect(this.processor);
    this.processor.connect(this.audioCtx.destination);

    if (onWaveform && this.analyser) {
      const dataArray = new Uint8Array(this.analyser.frequencyBinCount);
      const tick = () => {
        if (!this.analyser) return;
        this.analyser.getByteFrequencyData(dataArray);
        const bars = Array.from(dataArray.slice(0, 24)).map((v) => Math.max(8, Math.round((v / 255) * 100)));
        onWaveform(bars);
        this.rafId = requestAnimationFrame(tick);
      };
      this.rafId = requestAnimationFrame(tick);
    }
  }

  async stop(): Promise<RecordedAudioResult> {
    const durationMs = Math.max(0, Math.round(performance.now() - this.startedAt));
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }

    const sourceSampleRate = this.audioCtx?.sampleRate ?? 48000;

    this.processor?.disconnect();
    this.analyser?.disconnect();
    this.sourceNode?.disconnect();
    this.stream?.getTracks().forEach((t) => t.stop());
    if (this.audioCtx && this.audioCtx.state !== 'closed') {
      await this.audioCtx.close();
    }

    const totalLength = this.chunks.reduce((sum, c) => sum + c.length, 0);
    const merged = new Float32Array(totalLength);
    let offset = 0;
    let peakAmplitude = 0;
    let sumSq = 0;

    for (const chunk of this.chunks) {
      merged.set(chunk, offset);
      for (let i = 0; i < chunk.length; i += 1) {
        const v = Math.abs(chunk[i] ?? 0);
        if (v > peakAmplitude) peakAmplitude = v;
        sumSq += v * v;
      }
      offset += chunk.length;
    }

    const rmsLevel = totalLength > 0 ? Math.sqrt(sumSq / totalLength) : 0;
    const resampled = resampleLinear(merged, sourceSampleRate, 16000);
    const wavBlob = encodeWavPcm16(resampled, 16000);
    const objectUrl = URL.createObjectURL(wavBlob);

    this.stream = null;
    this.audioCtx = null;
    this.sourceNode = null;
    this.analyser = null;
    this.processor = null;
    this.chunks = [];

    return {
      wavBlob,
      objectUrl,
      durationMs,
      peakAmplitude,
      rmsLevel,
      isTooQuiet: rmsLevel < 0.004 || durationMs < 350,
    };
  }

  cancel(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.processor?.disconnect();
    this.analyser?.disconnect();
    this.sourceNode?.disconnect();
    this.stream?.getTracks().forEach((t) => t.stop());
    if (this.audioCtx && this.audioCtx.state !== 'closed') {
      void this.audioCtx.close();
    }
    this.chunks = [];
  }
}

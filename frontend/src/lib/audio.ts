// 1. MicRecorder: captures browser mic at 16kHz 16-bit mono PCM (with echo cancellation)
//    and exposes live mic amplitude via getLevel() for audio-reactive UI.
// 2. PcmAudioPlayer: plays incoming 24kHz 16-bit mono PCM chunks gaplessly with a 50ms
//    jitter cushion and a click-free 20ms GainNode fade-out on barge-in flush().

function computeRmsLevel(analyser: AnalyserNode | null, buf: Uint8Array<ArrayBuffer> | null): number {
  if (!analyser || !buf) return 0;
  analyser.getByteTimeDomainData(buf);
  let sumSq = 0;
  for (let i = 0; i < buf.length; i++) {
    const centered = (buf[i] - 128) / 128;
    sumSq += centered * centered;
  }
  const rms = Math.sqrt(sumSq / buf.length);
  // Scale typical speech RMS (~0.02–0.22) into a smooth 0..1 range
  return Math.min(1, rms * 4.5);
}

export class MicRecorder {
  private ctx: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private worklet: AudioWorkletNode | null = null;
  private analyser: AnalyserNode | null = null;
  private analyserBuf: Uint8Array<ArrayBuffer> | null = null;
  private muted = false;

  async start(
    onPcmChunk: (chunk: ArrayBuffer) => void,
    existingStream?: MediaStream | null,
  ): Promise<void> {
    this.stream =
      existingStream ??
      (await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      }));

    this.ctx = new AudioContext({ sampleRate: 16000 });
    await this.ctx.audioWorklet.addModule('/pcm-processor.js');

    const source = this.ctx.createMediaStreamSource(this.stream);
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 256;
    this.analyser.smoothingTimeConstant = 0.72;
    this.analyserBuf = new Uint8Array(new ArrayBuffer(this.analyser.fftSize));

    this.worklet = new AudioWorkletNode(this.ctx, 'pcm-processor');
    this.worklet.port.onmessage = (event: MessageEvent<ArrayBuffer>) => {
      if (!this.muted) {
        onPcmChunk(event.data);
      }
    };

    source.connect(this.analyser);
    source.connect(this.worklet);
  }

  getLevel(): number {
    if (this.muted) return 0;
    return computeRmsLevel(this.analyser, this.analyserBuf);
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
  }

  async stop(): Promise<void> {
    this.worklet?.disconnect();
    this.worklet = null;
    this.analyser?.disconnect();
    this.analyser = null;
    this.analyserBuf = null;
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = null;
    if (this.ctx) {
      await this.ctx.close();
      this.ctx = null;
    }
  }
}

const JITTER_CUSHION_SEC = 0.05;
const BARGE_IN_FADE_SEC = 0.022;

export class PcmAudioPlayer {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private analyserBuf: Uint8Array<ArrayBuffer> | null = null;
  private turnGain: GainNode | null = null;
  private nextStartTime = 0;
  private activeSources = new Set<AudioBufferSourceNode>();
  private onSpeakingChange?: (speaking: boolean) => void;

  constructor(onSpeakingChange?: (speaking: boolean) => void) {
    this.onSpeakingChange = onSpeakingChange;
  }

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      this.ctx = new AudioContext({ sampleRate: 24000 });
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 256;
      this.analyser.smoothingTimeConstant = 0.68;
      this.analyserBuf = new Uint8Array(new ArrayBuffer(this.analyser.fftSize));
      this.analyser.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private ensureTurnGain(ctx: AudioContext): GainNode {
    if (!this.turnGain) {
      this.turnGain = ctx.createGain();
      this.turnGain.gain.setValueAtTime(1, ctx.currentTime);
      this.turnGain.connect(this.analyser ?? ctx.destination);
    }
    return this.turnGain;
  }

  playChunk(pcmBytes: ArrayBuffer): void {
    const ctx = this.ensureContext();
    const gainNode = this.ensureTurnGain(ctx);

    const int16 = new Int16Array(pcmBytes);
    const float32 = new Float32Array(int16.length);
    for (let i = 0; i < int16.length; i++) {
      float32[i] = int16[i] / 0x8000;
    }

    const audioBuffer = ctx.createBuffer(1, float32.length, 24000);
    audioBuffer.copyToChannel(float32, 0);

    const source = ctx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(gainNode);

    // Add a small 50ms cushion on the first chunk of a turn to absorb network jitter
    const isTurnStart = this.activeSources.size === 0 || this.nextStartTime < ctx.currentTime;
    const startAt = isTurnStart
      ? ctx.currentTime + JITTER_CUSHION_SEC
      : this.nextStartTime;

    source.start(startAt);
    this.nextStartTime = startAt + audioBuffer.duration;

    this.activeSources.add(source);
    this.onSpeakingChange?.(true);

    source.onended = () => {
      this.activeSources.delete(source);
      if (this.activeSources.size === 0) {
        this.onSpeakingChange?.(false);
      }
    };
  }

  getLevel(): number {
    if (this.activeSources.size === 0) return 0;
    return computeRmsLevel(this.analyser, this.analyserBuf);
  }

  /** Smoothly fade out queued audio over ~22ms on barge-in (zero digital click). */
  flush(): void {
    const ctx = this.ctx;
    const fadingGain = this.turnGain;
    const oldSources = Array.from(this.activeSources);

    this.turnGain = null;
    this.activeSources.clear();
    this.nextStartTime = 0;
    this.onSpeakingChange?.(false);

    if (ctx && fadingGain) {
      const now = ctx.currentTime;
      fadingGain.gain.cancelScheduledValues(now);
      fadingGain.gain.setValueAtTime(fadingGain.gain.value, now);
      fadingGain.gain.linearRampToValueAtTime(0, now + BARGE_IN_FADE_SEC);

      const stopAt = now + BARGE_IN_FADE_SEC + 0.005;
      for (const source of oldSources) {
        source.onended = null;
        try {
          source.stop(stopAt);
        } catch {
          // Already stopped
        }
      }

      window.setTimeout(() => {
        try {
          fadingGain.disconnect();
        } catch {
          // Already disconnected
        }
      }, 60);
      return;
    }

    for (const source of oldSources) {
      source.onended = null;
      try {
        source.stop();
      } catch {
        // Already stopped
      }
    }
  }

  async close(): Promise<void> {
    this.flush();
    this.analyser?.disconnect();
    this.analyser = null;
    this.analyserBuf = null;
    if (this.ctx) {
      await this.ctx.close();
      this.ctx = null;
    }
  }
}

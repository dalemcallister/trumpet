import { detectPitch, loudness } from './pitch.js';

export const SILENCE = 0.0002; // phones record their own speaker very quietly
const EVERY_MS = 15;

/** Follows the microphone. Sound is analysed as it arrives and never stored. */
export class Listener {
  constructor(onReading) { this.onReading = onReading; }

  async start() {
    // Phone-call clean-up would remove the very sound coming from the speaker.
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    });
    this.ctx = new AudioContext();
    await this.ctx.resume();
    const tap = this.ctx.createAnalyser();
    tap.fftSize = 2048;
    this.ctx.createMediaStreamSource(this.stream).connect(tap);
    const block = new Float32Array(tap.fftSize);
    this.readings = [];
    this.timer = setInterval(() => {
      tap.getFloatTimeDomainData(block);
      const level = loudness(block);
      const pitch = level > SILENCE ? detectPitch(block, this.ctx.sampleRate) : null;
      const reading = { t: this.ctx.currentTime, pitch, level };
      this.readings.push(reading);
      this.onReading(reading);
    }, EVERY_MS);
  }

  /** Stop and return every reading since start(). */
  stop() {
    clearInterval(this.timer);
    this.stream?.getTracks().forEach((t) => t.stop());
    this.ctx?.close();
    this.stream = this.ctx = null;
    return this.readings ?? [];
  }
}

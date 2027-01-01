/** Records the microphone into memory. Nothing is written to the phone or sent anywhere. */
export class Recorder {
  constructor(onBlock) { this.onBlock = onBlock; }

  async start() {
    // Phone-call clean-up would strip out music, so ask for the plain sound.
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    });
    this.stream = stream;
    this.ctx = new AudioContext();
    this.blocks = [];
    await this.ctx.audioWorklet.addModule('js/recorder-worklet.js');
    await this.ctx.resume();
    const tap = new AudioWorkletNode(this.ctx, 'tap', { numberOfOutputs: 0, channelCount: 1, channelCountMode: 'explicit' });
    tap.port.onmessage = ({ data }) => {
      this.blocks.push(data);
      this.onBlock(data, (this.blocks.length * data.length) / this.ctx.sampleRate);
    };
    this.ctx.createMediaStreamSource(stream).connect(tap);
  }

  /** Stop and return { samples, rate }. */
  stop() {
    const rate = this.ctx.sampleRate;
    this.stream.getTracks().forEach((t) => t.stop());
    this.ctx.close();
    const size = this.blocks[0]?.length ?? 0;
    const samples = new Float32Array(this.blocks.length * size);
    this.blocks.forEach((b, i) => samples.set(b, i * size));
    this.blocks = [];
    return { samples, rate };
  }
}

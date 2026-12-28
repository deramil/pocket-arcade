// Capture at the device rate. Average samples into fixed 40 ms PCM16 frames.
class RoomMic extends AudioWorkletProcessor {
  constructor(options) {
    super();
    this.room = options.processorOptions.room;
    this.phase = this.sum = this.count = 0;
    this.reset();
  }
  reset() {
    this.buffer = new ArrayBuffer(1284);
    this.view = new DataView(this.buffer);
    this.view.setUint32(0, this.room, true);
    this.offset = 4;
  }
  process(inputs) {
    const channel = inputs[0]?.[0];
    if (!channel) return true;
    for (const sample of channel) {
      this.sum += sample;
      this.count++;
      this.phase += 16000;
      if (this.phase < sampleRate) continue;
      this.phase -= sampleRate;
      this.view.setInt16(
        this.offset,
        Math.max(-1, Math.min(1, this.sum / this.count)) * 32767,
        true,
      );
      this.offset += 2;
      this.sum = this.count = 0;
      if (this.offset === this.buffer.byteLength) {
        this.port.postMessage(this.buffer, [this.buffer]);
        this.reset();
      }
    }
    return true;
  }
}
registerProcessor("room-mic", RoomMic);

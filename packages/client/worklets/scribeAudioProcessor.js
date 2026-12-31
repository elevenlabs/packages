/*
 * Scribe Audio Processor for converting microphone audio to PCM16 format
 * Supports resampling for browsers like Firefox that don't support
 * AudioContext sample rate constraints.
 * USED BY @elevenlabs/client
 */

class ScribeAudioProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.bufferSize = 4096; // Buffer size for optimal chunk transmission

    // process() runs on the audio rendering thread about 375 times a second,
    // so the samples are collected in one reused buffer. Garbage made here is
    // collected on that same thread, and the audio stops while it is.
    this.buffer = new Float32Array(this.bufferSize * 2);
    this.bufferLength = 0;

    // Resampling state
    this.inputSampleRate = null;
    this.outputSampleRate = null;
    this.resampleRatio = 1;
    this.lastSample = 0;
    this.resampleAccumulator = 0;

    this.port.onmessage = ({ data }) => {
      if (data.type === "configure") {
        this.inputSampleRate = data.inputSampleRate;
        this.outputSampleRate = data.outputSampleRate;
        if (this.inputSampleRate && this.outputSampleRate) {
          this.resampleRatio = this.inputSampleRate / this.outputSampleRate;
        }
      } else if (data.type === "flush") {
        this.flush();
        // Acknowledge even an empty buffer, after any audio already in flight.
        this.port.postMessage({ type: "flushed" });
      }
    };
  }

  // Grows the buffer only if a block would not fit, which the initial size
  // already covers for every block the microphone path produces.
  reserve(sampleCount) {
    const needed = this.bufferLength + sampleCount;
    if (needed <= this.buffer.length) {
      return;
    }
    const grown = new Float32Array(Math.max(needed, this.buffer.length * 2));
    grown.set(this.buffer.subarray(0, this.bufferLength));
    this.buffer = grown;
  }

  // Appends a block to the buffer, resampling it with linear interpolation
  // when the context is not at the output rate
  append(inputData) {
    if (this.resampleRatio === 1 || !this.inputSampleRate) {
      this.reserve(inputData.length);
      this.buffer.set(inputData, this.bufferLength);
      this.bufferLength += inputData.length;
      return;
    }

    // A block yields at most inputData.length / resampleRatio samples
    this.reserve(Math.ceil(inputData.length / this.resampleRatio) + 1);

    for (let i = 0; i < inputData.length; i++) {
      const currentSample = inputData[i];

      // Generate output samples using linear interpolation
      while (this.resampleAccumulator < 1) {
        this.buffer[this.bufferLength++] =
          this.lastSample +
          (currentSample - this.lastSample) * this.resampleAccumulator;
        this.resampleAccumulator += this.resampleRatio;
      }

      this.resampleAccumulator -= 1;
      this.lastSample = currentSample;
    }
  }

  flush() {
    if (this.bufferLength === 0) {
      return;
    }

    // The only allocation left: the chunk is transferred to the main
    // thread, so it has to be a buffer of its own.
    const int16Array = new Int16Array(this.bufferLength);

    // Convert Float32 [-1, 1] to Int16 [-32768, 32767]
    for (let i = 0; i < this.bufferLength; i++) {
      // Clamp the value to prevent overflow
      const sample = Math.max(-1, Math.min(1, this.buffer[i]));
      // Scale to PCM16 range
      int16Array[i] = sample < 0 ? sample * 32768 : sample * 32767;
    }

    // Send to main thread as transferable ArrayBuffer
    this.port.postMessage(
      {
        audioData: int16Array.buffer
      },
      [int16Array.buffer]
    );

    // Clear buffer
    this.bufferLength = 0;
  }

  process(inputs) {
    const input = inputs[0];
    if (input.length > 0) {
      // Add incoming audio to buffer, first channel only (mono)
      this.append(input[0]);

      // When buffer reaches threshold, convert and send
      if (this.bufferLength >= this.bufferSize) {
        this.flush();
      }
    }

    return true; // Continue processing
  }
}

registerProcessor("scribeAudioProcessor@5504ac40aa10ebc4", ScribeAudioProcessor);


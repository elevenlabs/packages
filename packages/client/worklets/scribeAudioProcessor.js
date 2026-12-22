class ScribeAudioProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.bufferSize = 4096;
    // Reused because garbage made on the audio thread pauses audio in Firefox
    this.buffer = new Float32Array(this.bufferSize * 2);
    this.bufferLength = 0;
    this.resampled = { frames: 0 };
    this.awaitingResampler = false;

    this.port.onmessage = ({ data }) => {
      if (data.type === "configure") {
        this.configure(data.outputSampleRate);
      }
    };
  }

  configure(outputSampleRate) {
    if (outputSampleRate === sampleRate) {
      this.port.postMessage({ type: "resampler_ready" });
      return;
    }

    this.awaitingResampler = true;
    this.createResampler(outputSampleRate).then(
      () => {
        this.awaitingResampler = false;
        this.port.postMessage({ type: "resampler_ready" });
      },
      error =>
        this.port.postMessage({
          type: "resampler_error",
          message: error instanceof Error ? error.message : String(error),
        })
    );
  }

  async createResampler(outputSampleRate) {
    if (!globalThis.LibSampleRate) {
      throw new Error("libsamplerate is not loaded");
    }
    this.resampler = await globalThis.LibSampleRate.create(
      1,
      sampleRate,
      outputSampleRate
    );
  }

  reserve(sampleCount) {
    const needed = this.bufferLength + sampleCount;
    if (needed <= this.buffer.length) {
      return;
    }
    const grown = new Float32Array(Math.max(needed, this.buffer.length * 2));
    grown.set(this.buffer.subarray(0, this.bufferLength));
    this.buffer = grown;
  }

  append(inputData) {
    if (!this.resampler) {
      this.reserve(inputData.length);
      this.buffer.set(inputData, this.bufferLength);
      this.bufferLength += inputData.length;
      return;
    }

    this.reserve(Math.ceil(inputData.length * this.resampler.ratio));
    this.resampler.full(
      inputData,
      this.buffer.subarray(this.bufferLength),
      this.resampled
    );
    this.bufferLength += this.resampled.frames;
  }

  process(inputs) {
    const input = inputs[0];
    if (input.length === 0 || this.awaitingResampler) {
      return true;
    }

    this.append(input[0]);

    if (this.bufferLength >= this.bufferSize) {
      const int16Array = new Int16Array(this.bufferLength);
      for (let i = 0; i < this.bufferLength; i++) {
        const sample = Math.max(-1, Math.min(1, this.buffer[i]));
        int16Array[i] = sample < 0 ? sample * 32768 : sample * 32767;
      }
      this.port.postMessage({ audioData: int16Array.buffer }, [
        int16Array.buffer,
      ]);
      this.bufferLength = 0;
    }

    return true;
  }
}

registerProcessor("scribeAudioProcessor@7b91660e5cd9e80d",
  ScribeAudioProcessor
);

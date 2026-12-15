// Capture mono PCM without playing the microphone through the speakers.
class PcmCapture extends AudioWorkletProcessor {

  // Called by the audio render thread for every input quantum; returns true to keep capturing.
  process(inputs){

    // First input contains one Float32Array per audio channel.
    const channels=inputs[0];
    if (channels?.length){

      // Allocate a mono output block and average all input channels into it.
      const samples=new Float32Array(channels[0].length);
      for (const channel of channels) {
        for (let i = 0; i < samples.length; i++) {
          samples[i] += channel[i] / channels.length;
        }
      }

      // Transfer ownership of the PCM buffer to the page without copying it.
      this.port.postMessage(samples,[samples.buffer]);
    }
    return true;
  }
}

// Register the processor under the name used by the page's AudioWorkletNode.
registerProcessor('pcm-capture',PcmCapture);

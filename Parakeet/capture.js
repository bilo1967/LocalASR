// Capture mono PCM without playing the microphone through the speakers.
class PcmCapture extends AudioWorkletProcessor {
  process(inputs){
    const channels=inputs[0];
    if(channels?.length){
      const samples=new Float32Array(channels[0].length);
      for(const channel of channels)for(let i=0;i<samples.length;i++)samples[i]+=channel[i]/channels.length;
      this.port.postMessage(samples,[samples.buffer]);
    }
    return true;
  }
}
registerProcessor('pcm-capture',PcmCapture);

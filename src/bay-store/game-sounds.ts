/** Short synthesised sounds, so no audio files are needed. */
export class GameSounds {
  private context = new AudioContext();

  charge() { this.tone('sawtooth', 60, 420, 0.75, 0.08); }
  fire() { this.tone('square', 300, 70, 0.35, 0.1); }
  blast() {
    this.tone('sawtooth', 120, 28, 0.9, 0.22);
    this.noise(0.7, 0.2);
  }
  clatter() { this.noise(0.12, 0.1); }
  hurt() { this.tone('triangle', 180, 90, 0.18, 0.2); }
  elevator() { this.tone('sine', 880, 880, 0.6, 0.1); }
  close() { void this.context.close(); }

  private tone(type: OscillatorType, from: number, to: number, seconds: number, volume: number) {
    const now = this.context.currentTime;
    const oscillator = new OscillatorNode(this.context, { type, frequency: from });
    oscillator.frequency.exponentialRampToValueAtTime(to, now + seconds);
    oscillator.connect(this.fading(volume, seconds));
    oscillator.start();
    oscillator.stop(now + seconds);
  }

  private noise(seconds: number, volume: number) {
    const buffer = this.context.createBuffer(1, this.context.sampleRate * seconds, this.context.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    const source = new AudioBufferSourceNode(this.context, { buffer });
    source.connect(new BiquadFilterNode(this.context, { type: 'lowpass', frequency: 900 })).connect(this.fading(volume, seconds));
    source.start();
  }

  private fading(volume: number, seconds: number) {
    const gain = new GainNode(this.context, { gain: volume });
    gain.gain.exponentialRampToValueAtTime(0.001, this.context.currentTime + seconds);
    gain.connect(this.context.destination);
    return gain;
  }
}

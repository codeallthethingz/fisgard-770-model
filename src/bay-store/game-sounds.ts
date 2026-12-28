import type { Nature } from './goods/goods-nature';

/** The announcements play at half the loudness of the recordings. */
const voiceLoudness = 0.5;

/** Short synthesised sounds, and the recorded voice that announces the floors. */
export class GameSounds {
  private context = new AudioContext();
  private breaks: number[] = [];
  private voice?: AudioBufferSourceNode;

  swing() { this.noise(0.16, 0.12); }
  chop() { this.tone('triangle', 210, 60, 0.14, 0.3); }
  pistol() {
    this.tone('square', 260, 50, 0.14, 0.12);
    this.noise(0.14, 0.3);
  }
  machineGun() {
    this.tone('square', 170, 55, 0.07, 0.09);
    this.noise(0.07, 0.22);
  }
  railGun() {
    this.tone('sawtooth', 1500, 90, 0.5, 0.12);
    this.tone('sine', 90, 35, 0.5, 0.25);
  }
  rocketLauncher() { this.noise(0.6, 0.25); }
  collect() { this.tone('sine', 520, 1040, 0.35, 0.14); }
  charge() { this.tone('sawtooth', 60, 420, 0.75, 0.08); }
  fire() { this.tone('square', 300, 70, 0.35, 0.1); }
  blast() {
    this.tone('sawtooth', 120, 28, 0.9, 0.22);
    this.noise(0.7, 0.2);
  }
  /** A blast heard in slow motion. */
  slowBlast() {
    this.tone('sawtooth', 70, 18, 2.4, 0.3);
    this.tone('sine', 240, 30, 2, 0.16);
    this.noise(2.4, 0.4, 'lowpass', 420);
  }
  /** A shot that does no harm. */
  ricochet() { this.tone('triangle', 2600, 900, 0.16, 0.07); }
  clatter() { this.noise(0.12, 0.1); }
  /** Something for sale, or what it stood on. A blast breaks a hundred things at once, of which a few are enough to hear. */
  break(nature: Nature) {
    const now = this.context.currentTime;
    this.breaks = this.breaks.filter((at) => now - at < 0.09);
    if (this.breaks.length > 3) return;
    this.breaks.push(now);
    const pitch = 0.8 + Math.random() * 0.5;
    if (nature === 'china' || nature === 'glass') {
      for (const [ring, delay] of [[2900, 0], [4300, 0.03], [5600, 0.07]]) this.tone('triangle', ring * pitch, ring * pitch * 0.8, 0.16 + delay, 0.05);
      this.noise(0.22, 0.12, 'highpass', 3200);
    } else if (nature === 'metal') {
      for (const ring of [410, 1130, 1970]) this.tone('triangle', ring * pitch, ring * pitch * 0.97, 0.4, 0.06);
      this.noise(0.08, 0.15);
    } else if (nature === 'wood') {
      this.tone('square', 190 * pitch, 60, 0.07, 0.1);
      this.noise(0.18, 0.3, 'bandpass', 1300);
    } else this.noise(0.16, 0.16);
  }
  crash() {
    this.tone('sawtooth', 90, 22, 1.6, 0.3);
    this.noise(1.8, 0.45);
  }
  stomp() { this.tone('sine', 75, 30, 0.22, 0.3); }
  jump() { this.tone('sine', 160, 330, 0.18, 0.07); }
  refuse() { this.tone('square', 130, 110, 0.25, 0.07); }
  wind(seconds: number) { this.noise(seconds, 0.12); }
  hurt() { this.tone('triangle', 180, 90, 0.18, 0.2); }
  elevator() { this.tone('sine', 880, 880, 0.6, 0.1); }
  ride() { this.tone('triangle', 55, 75, 2.4, 0.16); }
  /** "Ughhh": a mannequin that is hit but still stands. */
  ugh(voice: number, delay = 0) { this.groan([[640, 480], [1190, 900], [2390, 2200]], 125 * voice, 80 * voice, 0.65, delay); }
  /** "Arrrrgh": a mannequin that dies. */
  argh(voice: number, delay = 0) { this.groan([[760, 460], [1150, 1250], [2500, 1550]], 190 * voice, 62 * voice, 1.35, delay); }
  /** Plays a recorded voice from public/voice. */
  async announce(recording: string) {
    const file = await fetch(`voice/${recording}.m4a`);
    if (!file.ok || this.context.state === 'closed') return;
    const buffer = await this.context.decodeAudioData(await file.arrayBuffer());
    this.voice?.stop();
    this.voice = new AudioBufferSourceNode(this.context, { buffer });
    this.voice.connect(new GainNode(this.context, { gain: voiceLoudness })).connect(this.context.destination);
    this.voice.start();
  }
  /** A browser keeps the sound off until the player has pressed something. */
  wakeUp() { void this.context.resume(); }
  close() { void this.context.close(); }

  /** A buzzing throat through the three resonances of a mouth, each gliding from one vowel to the next. */
  private groan(mouth: [from: number, to: number][], from: number, to: number, seconds: number, delay: number) {
    const start = this.context.currentTime + delay;
    const end = start + seconds;
    const throat = new OscillatorNode(this.context, { type: 'sawtooth', frequency: from });
    throat.frequency.setValueAtTime(from, start);
    throat.frequency.exponentialRampToValueAtTime(to, end);
    const rasp = new OscillatorNode(this.context, { type: 'square', frequency: 27 });
    rasp.connect(new GainNode(this.context, { gain: from * 0.12 })).connect(throat.frequency);
    const breath = new AudioBufferSourceNode(this.context, { buffer: this.hiss(seconds) });
    const breathLevel = new GainNode(this.context, { gain: 0.05 });
    // The breath grows as the voice runs out.
    breathLevel.gain.setValueAtTime(0.05, start);
    breathLevel.gain.linearRampToValueAtTime(0.5, end);
    breath.connect(breathLevel);
    const loudness = new GainNode(this.context, { gain: 0 });
    loudness.gain.setValueAtTime(0.0001, start);
    loudness.gain.exponentialRampToValueAtTime(0.5, start + 0.05);
    loudness.gain.setValueAtTime(0.5, start + seconds * 0.5);
    loudness.gain.exponentialRampToValueAtTime(0.001, end);
    mouth.forEach(([first, last], i) => {
      const resonance = new BiquadFilterNode(this.context, { type: 'bandpass', frequency: first, Q: 7 });
      resonance.frequency.setValueAtTime(first, start);
      resonance.frequency.linearRampToValueAtTime(last, end);
      throat.connect(resonance);
      breathLevel.connect(resonance);
      resonance.connect(new GainNode(this.context, { gain: [1, 0.6, 0.25][i] })).connect(loudness);
    });
    loudness.connect(this.context.destination);
    for (const source of [throat, rasp, breath]) {
      source.start(start);
      source.stop(end);
    }
  }

  private tone(type: OscillatorType, from: number, to: number, seconds: number, volume: number) {
    const now = this.context.currentTime;
    const oscillator = new OscillatorNode(this.context, { type, frequency: from });
    oscillator.frequency.exponentialRampToValueAtTime(to, now + seconds);
    oscillator.connect(this.fading(volume, seconds));
    oscillator.start();
    oscillator.stop(now + seconds);
  }

  private hiss(seconds: number): AudioBuffer {
    const buffer = this.context.createBuffer(1, Math.ceil(this.context.sampleRate * seconds), this.context.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    return buffer;
  }

  private noise(seconds: number, volume: number, type: BiquadFilterType = 'lowpass', frequency = 900) {
    const source = new AudioBufferSourceNode(this.context, { buffer: this.hiss(seconds) });
    source.connect(new BiquadFilterNode(this.context, { type, frequency })).connect(this.fading(volume, seconds));
    source.start();
  }

  private fading(volume: number, seconds: number) {
    const gain = new GainNode(this.context, { gain: volume });
    gain.gain.exponentialRampToValueAtTime(0.001, this.context.currentTime + seconds);
    gain.connect(this.context.destination);
    return gain;
  }
}

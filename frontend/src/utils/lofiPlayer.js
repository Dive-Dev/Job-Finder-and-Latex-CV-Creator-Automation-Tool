// Built-in 100% offline Web Audio API Lo-Fi Focus Music Generator
// Synthesizes warm lo-fi electric piano chords, soft sub-bass, and subtle vinyl warmth.

class LofiEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.isPlaying = false;
    this.timer = null;
    this.step = 0;
    this.volume = 0.25;
    this.preset = 'chill_chords';
    this.noiseNode = null;
  }

  _initContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume;

      // Warm lo-fi lowpass filter
      this.filter = this.ctx.createBiquadFilter();
      this.filter.type = 'lowpass';
      this.filter.frequency.value = 1150;
      this.filter.Q.value = 0.7;

      this.filter.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  _startVinylTexture() {
    if (!this.ctx || this.noiseNode) return;
    const bufferSize = this.ctx.sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      // Subtle soft hiss + occasional gentle pop
      data[i] = (Math.random() * 2 - 1) * 0.012 + (Math.random() > 0.9994 ? (Math.random() * 0.08 - 0.04) : 0);
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const noiseGain = this.ctx.createGain();
    noiseGain.gain.value = this.preset === 'rain_focus' ? 0.35 : 0.14;
    noise.connect(noiseGain);
    noiseGain.connect(this.filter);
    noise.start();
    this.noiseNode = noise;
    this.noiseGain = noiseGain;
  }

  _stopVinylTexture() {
    if (this.noiseNode) {
      try { this.noiseNode.stop(); } catch {}
      this.noiseNode.disconnect();
      this.noiseNode = null;
    }
  }

  _playChord(freqs, duration = 2.6) {
    if (!this.ctx || !this.isPlaying) return;
    const now = this.ctx.currentTime;
    freqs.forEach((f, idx) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = idx === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f, now);
      // Slight lo-fi pitch drift
      osc.detune.setValueAtTime((Math.random() - 0.5) * 8, now);

      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(idx === 0 ? 0.14 : 0.075, now + 0.18 + idx * 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(g);
      g.connect(this.filter);
      osc.start(now + idx * 0.03);
      osc.stop(now + duration + 0.05);
    });
  }

  start(preset = this.preset) {
    this.preset = preset;
    this._initContext();
    this.isPlaying = true;
    this._startVinylTexture();

    // Jazz/Lo-Fi 7th & 9th progressions (Hz)
    const progressions = {
      chill_chords: [
        [130.81, 261.63, 311.13, 392.00, 466.16], // Cm9
        [116.54, 233.08, 293.66, 349.23, 440.00], // Bbmaj7
        [103.83, 207.65, 261.63, 311.13, 392.00], // Abmaj7
        [98.00,  196.00, 246.94, 293.66, 349.23], // G7
      ],
      rain_focus: [
        [146.83, 293.66, 349.23, 440.00, 523.25], // Dm9
        [98.00,  246.94, 293.66, 349.23, 440.00], // G13
        [130.81, 261.63, 329.63, 392.00, 493.88], // Cmaj7
        [110.00, 220.00, 261.63, 329.63, 392.00], // Am7
      ],
    };

    const chords = progressions[this.preset] || progressions.chill_chords;
    if (this.timer) clearInterval(this.timer);
    this._playChord(chords[this.step % chords.length]);
    this.step += 1;

    this.timer = setInterval(() => {
      if (!this.isPlaying) return;
      this._playChord(chords[this.step % chords.length]);
      this.step += 1;
    }, 2800);
  }

  stop() {
    this.isPlaying = false;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this._stopVinylTexture();
  }

  setVolume(val) {
    this.volume = Math.max(0, Math.min(1, val));
    if (this.masterGain) {
      this.masterGain.gain.value = this.volume;
    }
  }

  setPreset(preset) {
    const wasPlaying = this.isPlaying;
    this.stop();
    this.preset = preset;
    if (wasPlaying) this.start(preset);
  }
}

export const lofiEngine = new LofiEngine();

// Procedural Christmas Music-Box, Celesta & Sleigh-Bell Soundscape (Pure Web Audio API, 0 external audio files)

// Note frequency table (Hz) for crisp holiday melodies
const NOTE = {
  G3: 196.00,
  A3: 220.00,
  B3: 246.94,
  C4: 261.63,
  D4: 293.66,
  E4: 329.63,
  F4: 349.23,
  G4: 392.00,
  A4: 440.00,
  B4: 493.88,
  C5: 523.25,
  D5: 587.33,
  E5: 659.25,
  F5: 698.46,
  G5: 783.99,
  A5: 880.00,
  B5: 987.77,
  C6: 1046.50,
};

// Warm low-register pad voicings supporting the holiday carol medley
const HOLIDAY_PADS = {
  C: [130.81, 196.00, 261.63, 329.63, 392.00], // C3, G3, C4, E4, G4
  F: [174.61, 220.00, 261.63, 349.23, 440.00], // F3, A3, C4, F4, A4
  G: [196.00, 246.94, 293.66, 392.00, 493.88], // G3, B3, D4, G4, B4
  Am: [110.00, 164.81, 220.00, 261.63, 329.63], // A2, E3, A3, C4, E4
  Dm: [146.83, 220.00, 293.66, 349.23, 440.00], // D3, A3, D4, F4, A4
};

// Seamless Christmas Music-Box Medley:
// Part 1: "Jingle Bells" Chorus -> Part 2: "Deck the Halls" -> Part 3: "We Wish You a Merry Christmas"
// (beats measured in quarter-note units at cozy ~108 BPM)
const CHRISTMAS_MEDLEY = [
  // --- Jingle Bells (Phrase 1) ---
  { note: NOTE.E5, beats: 1.0, pad: 'C', bell: true },
  { note: NOTE.E5, beats: 1.0 },
  { note: NOTE.E5, beats: 2.0, bell: true },
  { note: NOTE.E5, beats: 1.0, pad: 'C', bell: true },
  { note: NOTE.E5, beats: 1.0 },
  { note: NOTE.E5, beats: 2.0, bell: true },
  { note: NOTE.E5, beats: 1.0, pad: 'C', bell: true },
  { note: NOTE.G5, beats: 1.0 },
  { note: NOTE.C5, beats: 1.5, pad: 'F' },
  { note: NOTE.D5, beats: 0.5 },
  { note: NOTE.E5, beats: 4.0, pad: 'C', bell: true },

  // --- Jingle Bells (Phrase 2) ---
  { note: NOTE.F5, beats: 1.0, pad: 'F', bell: true },
  { note: NOTE.F5, beats: 1.0 },
  { note: NOTE.F5, beats: 1.5 },
  { note: NOTE.F5, beats: 0.5 },
  { note: NOTE.F5, beats: 1.0, pad: 'C', bell: true },
  { note: NOTE.E5, beats: 1.0 },
  { note: NOTE.E5, beats: 1.0 },
  { note: NOTE.E5, beats: 0.5 },
  { note: NOTE.E5, beats: 0.5 },
  { note: NOTE.E5, beats: 1.0, pad: 'G', bell: true },
  { note: NOTE.D5, beats: 1.0 },
  { note: NOTE.D5, beats: 1.0 },
  { note: NOTE.E5, beats: 1.0 },
  { note: NOTE.D5, beats: 2.0, pad: 'G', bell: true },
  { note: NOTE.G5, beats: 2.0 },

  // --- Jingle Bells (Phrase 3 & Finale) ---
  { note: NOTE.E5, beats: 1.0, pad: 'C', bell: true },
  { note: NOTE.E5, beats: 1.0 },
  { note: NOTE.E5, beats: 2.0, bell: true },
  { note: NOTE.E5, beats: 1.0, pad: 'C', bell: true },
  { note: NOTE.E5, beats: 1.0 },
  { note: NOTE.E5, beats: 2.0, bell: true },
  { note: NOTE.E5, beats: 1.0, pad: 'C', bell: true },
  { note: NOTE.G5, beats: 1.0 },
  { note: NOTE.C5, beats: 1.5, pad: 'F' },
  { note: NOTE.D5, beats: 0.5 },
  { note: NOTE.E5, beats: 4.0, pad: 'C', bell: true },

  { note: NOTE.F5, beats: 1.0, pad: 'F', bell: true },
  { note: NOTE.F5, beats: 1.0 },
  { note: NOTE.F5, beats: 1.5 },
  { note: NOTE.F5, beats: 0.5 },
  { note: NOTE.F5, beats: 1.0, pad: 'C', bell: true },
  { note: NOTE.E5, beats: 1.0 },
  { note: NOTE.E5, beats: 1.0 },
  { note: NOTE.E5, beats: 0.5 },
  { note: NOTE.E5, beats: 0.5 },
  { note: NOTE.G5, beats: 1.0, pad: 'G', bell: true },
  { note: NOTE.G5, beats: 1.0 },
  { note: NOTE.F5, beats: 1.0 },
  { note: NOTE.D5, beats: 1.0 },
  { note: NOTE.C5, beats: 4.0, pad: 'C', bell: true },

  // --- Deck the Halls ---
  { note: NOTE.G5, beats: 1.5, pad: 'C', bell: true },
  { note: NOTE.F5, beats: 0.5 },
  { note: NOTE.E5, beats: 1.0 },
  { note: NOTE.D5, beats: 1.0 },
  { note: NOTE.C5, beats: 1.0, pad: 'Am', bell: true },
  { note: NOTE.D5, beats: 1.0 },
  { note: NOTE.E5, beats: 1.0 },
  { note: NOTE.C5, beats: 1.0 },
  { note: NOTE.D5, beats: 0.5, pad: 'G', bell: true },
  { note: NOTE.E5, beats: 0.5 },
  { note: NOTE.F5, beats: 0.5 },
  { note: NOTE.D5, beats: 0.5 },
  { note: NOTE.E5, beats: 1.5, pad: 'C' },
  { note: NOTE.D5, beats: 0.5 },
  { note: NOTE.C5, beats: 1.0, pad: 'G', bell: true },
  { note: NOTE.B4, beats: 1.0 },
  { note: NOTE.C5, beats: 2.0, pad: 'C', bell: true },

  // --- We Wish You a Merry Christmas ---
  { note: NOTE.G4, beats: 1.0, pad: 'C' },
  { note: NOTE.C5, beats: 1.0, pad: 'C', bell: true },
  { note: NOTE.C5, beats: 0.5 },
  { note: NOTE.D5, beats: 0.5 },
  { note: NOTE.C5, beats: 0.5 },
  { note: NOTE.B4, beats: 0.5 },
  { note: NOTE.A4, beats: 1.0, pad: 'F', bell: true },
  { note: NOTE.A4, beats: 1.0 },
  { note: NOTE.A4, beats: 1.0 },
  { note: NOTE.D5, beats: 1.0, pad: 'Dm', bell: true },
  { note: NOTE.D5, beats: 0.5 },
  { note: NOTE.E5, beats: 0.5 },
  { note: NOTE.D5, beats: 0.5 },
  { note: NOTE.C5, beats: 0.5 },
  { note: NOTE.B4, beats: 1.0, pad: 'G', bell: true },
  { note: NOTE.G4, beats: 1.0 },
  { note: NOTE.G4, beats: 1.0 },
  { note: NOTE.E5, beats: 1.0, pad: 'C', bell: true },
  { note: NOTE.E5, beats: 0.5 },
  { note: NOTE.F5, beats: 0.5 },
  { note: NOTE.E5, beats: 0.5 },
  { note: NOTE.D5, beats: 0.5 },
  { note: NOTE.C5, beats: 1.0, pad: 'Am', bell: true },
  { note: NOTE.A4, beats: 1.0 },
  { note: NOTE.G4, beats: 0.5 },
  { note: NOTE.G4, beats: 0.5 },
  { note: NOTE.A4, beats: 1.0, pad: 'Dm', bell: true },
  { note: NOTE.D5, beats: 1.0, pad: 'G' },
  { note: NOTE.B4, beats: 1.0 },
  { note: NOTE.C5, beats: 3.0, pad: 'C', bell: true },
];

class CyberAudioSystem {
  constructor() {
    this.ctx = null;
    this.isMuted = true;
    this.ambientNodes = [];
    this.padOscillators = [];
    this.melodyTimer = null;
    this.medleyIndex = 0;
    this.noiseBuffer = null;
  }

  init() {
    if (!this.ctx) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (AudioContext) {
        this.ctx = new AudioContext();
      }
    }
  }

  getNoiseBuffer() {
    if (!this.ctx) return null;
    if (!this.noiseBuffer) {
      const len = Math.floor(this.ctx.sampleRate * 0.25);
      this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
    }
    return this.noiseBuffer;
  }

  unlockAudio() {
    this.init();
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  toggleSound() {
    this.init();
    if (!this.ctx) return false;

    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }

    this.isMuted = !this.isMuted;
    if (this.isMuted) {
      this.stopAmbient();
    } else {
      this.startAmbient();
      this.playChime(NOTE.C5, 0.35);
    }
    return !this.isMuted;
  }

  // Soft crystalline Christmas ornament / sleigh-bell UI click
  playClick() {
    if (this.isMuted || !this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const overtone = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const overGain = this.ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(1318.51, now); // E6 music-box tine
      overtone.type = 'sine';
      overtone.frequency.setValueAtTime(2637.02, now); // E7 crystalline sparkle

      gain.gain.setValueAtTime(0.026, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);

      overGain.gain.setValueAtTime(0.009, now);
      overGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);

      osc.connect(gain);
      overtone.connect(overGain);
      gain.connect(this.ctx.destination);
      overGain.connect(this.ctx.destination);

      osc.start(now);
      overtone.start(now);
      osc.stop(now + 0.09);
      overtone.stop(now + 0.05);
    } catch {
      // AudioContext policy catch
    }
  }

  // Two-note festive celesta bell sparkle
  playChime(freq = 659.25, duration = 0.36) {
    if (this.isMuted || !this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      [freq, freq * 1.5].forEach((f, idx) => {
        const start = now + idx * 0.07;
        const osc = this.ctx.createOscillator();
        const harmonic = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        const hGain = this.ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, start);
        harmonic.type = 'triangle';
        harmonic.frequency.setValueAtTime(f * 2, start);

        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(0.032, start + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

        hGain.gain.setValueAtTime(0.01, start);
        hGain.gain.exponentialRampToValueAtTime(0.0001, start + duration * 0.45);

        osc.connect(gain);
        harmonic.connect(hGain);
        gain.connect(this.ctx.destination);
        hGain.connect(this.ctx.destination);

        osc.start(start);
        harmonic.start(start);
        osc.stop(start + duration);
        harmonic.stop(start + duration * 0.5);
      });
    } catch {
      // AudioContext policy catch
    }
  }

  // Subtle distant sleigh-bell jingle accent
  playSleighBell(volume = 0.011) {
    if (!this.ctx || this.isMuted) return;
    try {
      const buf = this.getNoiseBuffer();
      if (!buf) return;
      const now = this.ctx.currentTime;

      // Double metallic shimmer tap ("jin-gle")
      [0, 0.055].forEach((offset, idx) => {
        const t = now + offset;
        const src = this.ctx.createBufferSource();
        src.buffer = buf;

        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(idx === 0 ? 5800 : 7200, t);
        bp.Q.setValueAtTime(4.5, t);

        const gain = this.ctx.createGain();
        const peak = idx === 0 ? volume : volume * 0.65;
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(peak, t + 0.006);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);

        // Add tiny pure bell ring partial
        const bellOsc = this.ctx.createOscillator();
        const bellGain = this.ctx.createGain();
        bellOsc.type = 'sine';
        bellOsc.frequency.setValueAtTime(idx === 0 ? 3135.96 : 3951.07, t); // G7 / B7 shimmer
        bellGain.gain.setValueAtTime(peak * 0.35, t);
        bellGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);

        src.connect(bp);
        bp.connect(gain);
        gain.connect(this.ctx.destination);

        bellOsc.connect(bellGain);
        bellGain.connect(this.ctx.destination);

        src.start(t);
        src.stop(t + 0.12);
        bellOsc.start(t);
        bellOsc.stop(t + 0.10);
      });
    } catch {
      // ignore
    }
  }

  // Gentle twinkling snow-chime when cursor passes near background stars
  playConstellationCrackleHum() {
    if (this.isMuted || !this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      if (this._lastHumTime && now - this._lastHumTime < 0.45) {
        return;
      }
      this._lastHumTime = now;

      const winterNotes = [1046.50, 1174.66, 1318.51, 1567.98, 1760.00, 2093.00];
      const freq = winterNotes[Math.floor(Math.random() * winterNotes.length)];

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.012, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.55);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.56);
    } catch {
      // ignore
    }
  }

  // Warm Holiday Choir/Cathedral Swell on Rocket Intro scroll milestones
  playIntroChordSwell(stage = 0) {
    if (this.isMuted) return;
    try {
      this.init();
      if (!this.ctx) return;
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }

      const now = this.ctx.currentTime;
      if (this._lastSwellTime && now - this._lastSwellTime < 1.8 && this._lastSwellStage === stage) {
        return;
      }
      this._lastSwellTime = now;
      this._lastSwellStage = stage;

      const SWELL_CHORDS = [
        [130.81, 196.00, 261.63, 329.63, 392.00, 493.88], // Cmaj7
        [174.61, 220.00, 261.63, 349.23, 440.00, 523.25], // Fmaj7
        [196.00, 246.94, 293.66, 349.23, 440.00, 523.25], // G9sus4 holiday resolution
      ];

      const chord = SWELL_CHORDS[stage % SWELL_CHORDS.length];
      const duration = 2.6;

      const masterGain = this.ctx.createGain();
      masterGain.gain.setValueAtTime(0.0001, now);
      masterGain.gain.linearRampToValueAtTime(0.042, now + 0.35);
      masterGain.gain.setValueAtTime(0.042, now + 0.9);
      masterGain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.Q.setValueAtTime(1.0, now);
      filter.frequency.setValueAtTime(360, now);
      filter.frequency.linearRampToValueAtTime(760, now + 0.65);
      filter.frequency.exponentialRampToValueAtTime(380, now + duration);

      masterGain.connect(filter);
      filter.connect(this.ctx.destination);

      chord.forEach((freq, idx) => {
        [-1.0, 1.0].forEach((detune) => {
          const osc = this.ctx.createOscillator();
          const voiceGain = this.ctx.createGain();
          osc.type = idx === 0 ? 'sine' : 'triangle';
          osc.frequency.setValueAtTime(freq + detune, now);
          voiceGain.gain.setValueAtTime(idx === 0 ? 0.32 : 0.16, now);

          osc.connect(voiceGain);
          voiceGain.connect(masterGain);
          osc.start(now);
          osc.stop(now + duration);
        });
      });

      this.playSleighBell(0.014);
    } catch {
      // ignore
    }
  }

  // Festive "Jingle Bells" motif chirp when Dextron greets the user
  playDextronRobotVoice() {
    if (this.isMuted) return;
    try {
      this.init();
      if (!this.ctx) return;
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }

      const now = this.ctx.currentTime;
      if (this._lastRobotVoice && now - this._lastRobotVoice < 1.4) {
        return;
      }
      this._lastRobotVoice = now;

      // Playful miniature music-box chirp of "Jin-gle Bells, Jin-gle All The Way!"
      const blips = [
        { freq: NOTE.E5, time: 0.00, dur: 0.075 },
        { freq: NOTE.E5, time: 0.09, dur: 0.075 },
        { freq: NOTE.E5, time: 0.18, dur: 0.130 },
        { freq: NOTE.E5, time: 0.34, dur: 0.075 },
        { freq: NOTE.G5, time: 0.43, dur: 0.085 },
        { freq: NOTE.C5, time: 0.53, dur: 0.095 },
        { freq: NOTE.D5, time: 0.64, dur: 0.075 },
        { freq: NOTE.E5, time: 0.73, dur: 0.180 },
      ];

      blips.forEach(({ freq, time, dur }) => {
        const t = now + time;
        const osc = this.ctx.createOscillator();
        const overtone = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq * 2, t);
        overtone.type = 'triangle';
        overtone.frequency.setValueAtTime(freq * 4, t);

        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(0.032, t + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

        const overGain = this.ctx.createGain();
        overGain.gain.setValueAtTime(0.008, t);
        overGain.gain.exponentialRampToValueAtTime(0.0001, t + dur * 0.5);

        osc.connect(gain);
        overtone.connect(overGain);
        overGain.connect(gain);
        gain.connect(this.ctx.destination);

        osc.start(t);
        overtone.start(t);
        osc.stop(t + dur);
        overtone.stop(t + dur * 0.55);
      });
    } catch {
      // ignore
    }
  }

  // Magical sleigh-whoosh + chime sparkle during rocket intro ascent
  playRocketBoost(duration = 1.6) {
    if (this.isMuted) return;
    try {
      this.init();
      if (!this.ctx) return;
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }

      const now = this.ctx.currentTime;
      if (this._lastBoostTime && now - this._lastBoostTime < 1.4) {
        return;
      }
      this._lastBoostTime = now;

      const bufferSize = Math.floor(this.ctx.sampleRate * duration);
      const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        output[i] = Math.random() * 2 - 1;
      }

      const whiteNoise = this.ctx.createBufferSource();
      whiteNoise.buffer = noiseBuffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.setValueAtTime(2.2, now);
      filter.frequency.setValueAtTime(320, now);
      filter.frequency.exponentialRampToValueAtTime(1600, now + duration * 0.5);
      filter.frequency.exponentialRampToValueAtTime(520, now + duration);

      const masterGain = this.ctx.createGain();
      masterGain.gain.setValueAtTime(0.0001, now);
      masterGain.gain.linearRampToValueAtTime(0.038, now + 0.2);
      masterGain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      whiteNoise.connect(filter);
      filter.connect(masterGain);
      masterGain.connect(this.ctx.destination);

      whiteNoise.start(now);
      whiteNoise.stop(now + duration);
      this.playSleighBell(0.015);
    } catch {
      // ignore
    }
  }

  // Warm Tchaikovsky Celesta / Swiss Music-Box note synthesis
  playCelestaNote(freq, durationSec) {
    if (!this.ctx || this.isMuted) return;
    try {
      const now = this.ctx.currentTime;
      const ringDur = Math.max(durationSec * 1.35, 0.55);

      // 1. Warm fundamental bell tone
      const fund = this.ctx.createOscillator();
      const fundGain = this.ctx.createGain();
      fund.type = 'sine';
      fund.frequency.setValueAtTime(freq, now);

      fundGain.gain.setValueAtTime(0.0001, now);
      fundGain.gain.linearRampToValueAtTime(0.036, now + 0.012);
      fundGain.gain.exponentialRampToValueAtTime(0.0001, now + ringDur);

      // 2. Octave music-box resonance
      const oct = this.ctx.createOscillator();
      const octGain = this.ctx.createGain();
      oct.type = 'triangle';
      oct.frequency.setValueAtTime(freq * 2.0, now);

      octGain.gain.setValueAtTime(0.0001, now);
      octGain.gain.linearRampToValueAtTime(0.012, now + 0.008);
      octGain.gain.exponentialRampToValueAtTime(0.0001, now + Math.min(ringDur * 0.55, 0.42));

      // 3. Delicate metallic tine attack transient (3rd harmonic, very brief)
      const tine = this.ctx.createOscillator();
      const tineGain = this.ctx.createGain();
      tine.type = 'sine';
      tine.frequency.setValueAtTime(freq * 3.0, now);

      tineGain.gain.setValueAtTime(0.0055, now);
      tineGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);

      fund.connect(fundGain);
      oct.connect(octGain);
      tine.connect(tineGain);

      fundGain.connect(this.ctx.destination);
      octGain.connect(this.ctx.destination);
      tineGain.connect(this.ctx.destination);

      fund.start(now);
      oct.start(now);
      tine.start(now);

      fund.stop(now + ringDur + 0.02);
      oct.stop(now + Math.min(ringDur * 0.55, 0.42) + 0.02);
      tine.stop(now + 0.08);
    } catch {
      // ignore
    }
  }

  transitionPadChord(padName) {
    if (!this.ctx || !padName || !HOLIDAY_PADS[padName]) return;
    const freqs = HOLIDAY_PADS[padName];
    const t = this.ctx.currentTime;
    this.padOscillators.forEach(({ osc, voiceIdx, detune }) => {
      const target = (freqs[voiceIdx] || freqs[0]) + detune;
      try {
        osc.frequency.cancelScheduledValues(t);
        osc.frequency.setValueAtTime(osc.frequency.value, t);
        osc.frequency.exponentialRampToValueAtTime(target, t + 0.35);
      } catch {
        // ignore
      }
    });
  }

  startAmbient() {
    if (this.ambientNodes.length > 0 || !this.ctx) return;

    try {
      const now = this.ctx.currentTime;
      const masterGain = this.ctx.createGain();
      masterGain.gain.setValueAtTime(0.0001, now);
      masterGain.gain.linearRampToValueAtTime(0.022, now + 1.5);

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(480, now);
      filter.Q.setValueAtTime(0.9, now);

      masterGain.connect(filter);
      filter.connect(this.ctx.destination);

      const oscillators = [];
      const initialPad = HOLIDAY_PADS.C;

      initialPad.forEach((freq, idx) => {
        [-0.6, 0.6].forEach((detune) => {
          const osc = this.ctx.createOscillator();
          const voiceGain = this.ctx.createGain();
          osc.type = idx === 0 ? 'sine' : 'triangle';
          osc.frequency.setValueAtTime(freq + detune, now);
          voiceGain.gain.setValueAtTime(idx === 0 ? 0.26 : 0.14, now);

          osc.connect(voiceGain);
          voiceGain.connect(masterGain);
          osc.start();
          oscillators.push({ osc, voiceIdx: idx, detune });
        });
      });

      this.padOscillators = oscillators;
      this.ambientNodes = [masterGain, filter, ...oscillators.map((o) => o.osc)];
      this.medleyIndex = 0;

      const BEAT_MS = 350; // Cozy ~171 eighth / ~86-105 music-box feel

      const scheduleNextStep = () => {
        if (!this.ctx || this.isMuted) return;
        const step = CHRISTMAS_MEDLEY[this.medleyIndex];
        this.medleyIndex = (this.medleyIndex + 1) % CHRISTMAS_MEDLEY.length;

        const durSec = (step.beats * BEAT_MS) / 1000;
        if (step.pad) {
          this.transitionPadChord(step.pad);
        }
        if (step.note) {
          this.playCelestaNote(step.note, durSec);
        }
        if (step.bell) {
          this.playSleighBell(0.0095);
        }

        this.melodyTimer = setTimeout(scheduleNextStep, Math.round(step.beats * BEAT_MS));
      };

      scheduleNextStep();
    } catch {
      // AudioContext policy catch
    }
  }

  stopAmbient() {
    if (this.melodyTimer) {
      clearTimeout(this.melodyTimer);
      this.melodyTimer = null;
    }

    if (this.ambientNodes.length > 0 && this.ctx) {
      const master = this.ambientNodes[0];
      if (master && master.gain) {
        try {
          master.gain.linearRampToValueAtTime(0.0001, this.ctx.currentTime + 0.35);
        } catch {
          // ignore
        }
      }
    }

    const nodesToStop = this.ambientNodes;
    this.ambientNodes = [];
    this.padOscillators = [];

    setTimeout(() => {
      nodesToStop.forEach((node) => {
        try {
          if (node.stop) node.stop();
          if (node.disconnect) node.disconnect();
        } catch {
          // ignore
        }
      });
    }, 420);
  }
}

export const cyberAudio = new CyberAudioSystem();

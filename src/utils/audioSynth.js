// Studio-arranged Procedural Christmas Ensemble (Pure Web Audio API, 0 external files)
// Lead Holiday Bell-Flute + Sweet 3rd/6th Harmony + Beat-Locked Acoustic Harp/Piano & Warm Upright Bass + Sleigh Bells

const NOTE = {
  F2: 87.31,
  G2: 98.00,
  A2: 110.00,
  B2: 123.47,
  C3: 130.81,
  D3: 146.83,
  E3: 164.81,
  F3: 174.61,
  Fs3: 185.00,
  G3: 196.00,
  A3: 220.00,
  B3: 246.94,
  C4: 261.63,
  D4: 293.66,
  E4: 329.63,
  F4: 349.23,
  Fs4: 369.99,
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

// Voicings for rhythmic plucked warm harp / acoustic Rhodes accompaniment (never drones or pitch-slides!)
const CHORD_VOICINGS = {
  C: { bass1: NOTE.C3, bass2: NOTE.G2, tones: [NOTE.G3, NOTE.C4, NOTE.E4, NOTE.G4] },
  C7: { bass1: NOTE.C3, bass2: NOTE.G2, tones: [NOTE.G3, NOTE.C4, NOTE.E4, NOTE.A4] },
  F: { bass1: NOTE.F2, bass2: NOTE.C3, tones: [NOTE.A3, NOTE.C4, NOTE.F4, NOTE.A4] },
  Dm7: { bass1: NOTE.D3, bass2: NOTE.A2, tones: [NOTE.A3, NOTE.C4, NOTE.F4, NOTE.A4] },
  D7: { bass1: NOTE.D3, bass2: NOTE.A2, tones: [NOTE.Fs3, NOTE.C4, NOTE.D4, NOTE.Fs4] },
  G: { bass1: NOTE.G2, bass2: NOTE.D3, tones: [NOTE.G3, NOTE.B3, NOTE.D4, NOTE.G4] },
  G7: { bass1: NOTE.G2, bass2: NOTE.D3, tones: [NOTE.G3, NOTE.B3, NOTE.D4, NOTE.F4] },
  Am: { bass1: NOTE.A2, bass2: NOTE.E3, tones: [NOTE.A3, NOTE.C4, NOTE.E4, NOTE.A4] },
};

// Score compiler: builds exact sample-locked events (melody, sweet harmony, rhythmic accompaniment, sleigh bells)
function buildChristmasArrangement() {
  const events = [];
  let cursorBeats = 0;

  // Helper to append a 4/4 measure (4 beats) with rhythmic sleigh-ride accompaniment:
  // Beat 0: Primary Bass + soft low chord | Beat 1: Harp chord + bell | Beat 2: Alternating 5th Bass | Beat 3: Harp chord + bell
  const addBar44 = (chordsByHalf, melodyNotes) => {
    const chordFirstHalf = CHORD_VOICINGS[chordsByHalf[0]];
    const chordSecondHalf = CHORD_VOICINGS[chordsByHalf[1] || chordsByHalf[0]];

    // Accompaniment Pattern (4/4 cozy holiday bounce)
    events.push({ beat: cursorBeats + 0.0, type: 'bass', freq: chordFirstHalf.bass1, durBeats: 1.8 });
    events.push({ beat: cursorBeats + 0.0, type: 'arp', tones: chordFirstHalf.tones.slice(0, 3), durBeats: 1.2, soft: true });
    events.push({ beat: cursorBeats + 0.0, type: 'bell', accent: true });

    events.push({ beat: cursorBeats + 1.0, type: 'chord', tones: chordFirstHalf.tones, durBeats: 0.95 });
    events.push({ beat: cursorBeats + 1.0, type: 'bell', accent: false });

    const secondBass =
      chordsByHalf[1] && chordsByHalf[1] !== chordsByHalf[0]
        ? chordSecondHalf.bass1
        : chordSecondHalf.bass2;
    events.push({ beat: cursorBeats + 2.0, type: 'bass', freq: secondBass, durBeats: 1.8 });
    events.push({ beat: cursorBeats + 2.0, type: 'arp', tones: chordSecondHalf.tones.slice(0, 3), durBeats: 1.2, soft: true });
    events.push({ beat: cursorBeats + 2.0, type: 'bell', accent: true });

    events.push({ beat: cursorBeats + 3.0, type: 'chord', tones: chordSecondHalf.tones, durBeats: 0.95 });
    events.push({ beat: cursorBeats + 3.0, type: 'bell', accent: false });

    // Lead "Singing" Melody + Consonant 3rd/6th Inner Harmony
    let localOffset = 0;
    melodyNotes.forEach((m) => {
      if (m.note) {
        events.push({
          beat: cursorBeats + localOffset,
          type: 'lead',
          freq: m.note,
          harmony: m.harm || null,
          durBeats: m.beats,
        });
      }
      localOffset += m.beats;
    });

    cursorBeats += 4.0;
  };

  // Helper to append a 3/4 Christmas Waltz measure (3 beats):
  // Beat 0: Warm Bass + Downbeat Bell | Beat 1: Harp Chord | Beat 2: Harp Chord
  const addBar34 = (chordsByBeat, melodyNotes) => {
    const c0 = CHORD_VOICINGS[chordsByBeat[0]];
    const c1 = CHORD_VOICINGS[chordsByBeat[1] || chordsByBeat[0]];
    const c2 = CHORD_VOICINGS[chordsByBeat[2] || chordsByBeat[1] || chordsByBeat[0]];

    events.push({ beat: cursorBeats + 0.0, type: 'bass', freq: c0.bass1, durBeats: 2.6 });
    events.push({ beat: cursorBeats + 0.0, type: 'bell', accent: true });

    if (chordsByBeat[1] && chordsByBeat[1] !== chordsByBeat[0]) {
      events.push({ beat: cursorBeats + 1.0, type: 'bass', freq: c1.bass1, durBeats: 1.8 });
    }
    events.push({ beat: cursorBeats + 1.0, type: 'chord', tones: c1.tones, durBeats: 0.9 });
    events.push({ beat: cursorBeats + 1.0, type: 'bell', accent: false });

    events.push({ beat: cursorBeats + 2.0, type: 'chord', tones: c2.tones, durBeats: 0.9 });
    events.push({ beat: cursorBeats + 2.0, type: 'bell', accent: false });

    let localOffset = 0;
    melodyNotes.forEach((m) => {
      if (m.note) {
        events.push({
          beat: cursorBeats + localOffset,
          type: 'lead',
          freq: m.note,
          harmony: m.harm || null,
          durBeats: m.beats,
        });
      }
      localOffset += m.beats;
    });

    cursorBeats += 3.0;
  };

  // =========================================================================
  // PART 1: "JINGLE BELLS" CHORUS (16 Bars, 4/4 Time, Key of C Major)
  // =========================================================================
  // Bar 1: Jin-gle bells
  addBar44(['C', 'C'], [
    { note: NOTE.E5, harm: NOTE.C5, beats: 1.0 },
    { note: NOTE.E5, harm: NOTE.C5, beats: 1.0 },
    { note: NOTE.E5, harm: NOTE.C5, beats: 2.0 },
  ]);
  // Bar 2: Jin-gle bells
  addBar44(['C', 'C'], [
    { note: NOTE.E5, harm: NOTE.C5, beats: 1.0 },
    { note: NOTE.E5, harm: NOTE.C5, beats: 1.0 },
    { note: NOTE.E5, harm: NOTE.C5, beats: 2.0 },
  ]);
  // Bar 3: Jin-gle all the
  addBar44(['C', 'C'], [
    { note: NOTE.E5, harm: NOTE.C5, beats: 1.0 },
    { note: NOTE.G5, harm: NOTE.B4, beats: 1.0 },
    { note: NOTE.C5, harm: NOTE.E4, beats: 1.5 },
    { note: NOTE.D5, harm: NOTE.F4, beats: 0.5 },
  ]);
  // Bar 4: way!
  addBar44(['C', 'C7'], [
    { note: NOTE.E5, harm: NOTE.G4, beats: 4.0 },
  ]);

  // Bar 5: Oh what fun it (Pure F Major - zero E/F clash!)
  addBar44(['F', 'F'], [
    { note: NOTE.F5, harm: NOTE.A4, beats: 1.0 },
    { note: NOTE.F5, harm: NOTE.A4, beats: 1.0 },
    { note: NOTE.F5, harm: NOTE.A4, beats: 1.5 },
    { note: NOTE.F5, harm: NOTE.A4, beats: 0.5 },
  ]);
  // Bar 6: is to ride in a (F -> C cleanly on beat 2!)
  addBar44(['F', 'C'], [
    { note: NOTE.F5, harm: NOTE.A4, beats: 1.0 },
    { note: NOTE.E5, harm: NOTE.G4, beats: 1.0 },
    { note: NOTE.E5, harm: NOTE.C5, beats: 1.0 },
    { note: NOTE.E5, harm: NOTE.C5, beats: 0.5 },
    { note: NOTE.E5, harm: NOTE.C5, beats: 0.5 },
  ]);
  // Bar 7: one-horse o-pen (Authentic D7 secondary dominant!)
  addBar44(['D7', 'D7'], [
    { note: NOTE.E5, harm: NOTE.C5, beats: 1.0 },
    { note: NOTE.D5, harm: NOTE.Fs4, beats: 1.0 },
    { note: NOTE.D5, harm: NOTE.Fs4, beats: 1.0 },
    { note: NOTE.E5, harm: NOTE.C5, beats: 1.0 },
  ]);
  // Bar 8: sleigh, hey!
  addBar44(['G', 'G7'], [
    { note: NOTE.D5, harm: NOTE.B4, beats: 2.0 },
    { note: NOTE.G5, harm: NOTE.B4, beats: 2.0 },
  ]);

  // Bar 9: Jin-gle bells
  addBar44(['C', 'C'], [
    { note: NOTE.E5, harm: NOTE.C5, beats: 1.0 },
    { note: NOTE.E5, harm: NOTE.C5, beats: 1.0 },
    { note: NOTE.E5, harm: NOTE.C5, beats: 2.0 },
  ]);
  // Bar 10: Jin-gle bells
  addBar44(['C', 'C'], [
    { note: NOTE.E5, harm: NOTE.C5, beats: 1.0 },
    { note: NOTE.E5, harm: NOTE.C5, beats: 1.0 },
    { note: NOTE.E5, harm: NOTE.C5, beats: 2.0 },
  ]);
  // Bar 11: Jin-gle all the
  addBar44(['C', 'C'], [
    { note: NOTE.E5, harm: NOTE.C5, beats: 1.0 },
    { note: NOTE.G5, harm: NOTE.B4, beats: 1.0 },
    { note: NOTE.C5, harm: NOTE.E4, beats: 1.5 },
    { note: NOTE.D5, harm: NOTE.F4, beats: 0.5 },
  ]);
  // Bar 12: way!
  addBar44(['C', 'C7'], [
    { note: NOTE.E5, harm: NOTE.G4, beats: 4.0 },
  ]);

  // Bar 13: Oh what fun it
  addBar44(['F', 'F'], [
    { note: NOTE.F5, harm: NOTE.A4, beats: 1.0 },
    { note: NOTE.F5, harm: NOTE.A4, beats: 1.0 },
    { note: NOTE.F5, harm: NOTE.A4, beats: 1.5 },
    { note: NOTE.F5, harm: NOTE.A4, beats: 0.5 },
  ]);
  // Bar 14: is to ride in a
  addBar44(['F', 'C'], [
    { note: NOTE.F5, harm: NOTE.A4, beats: 1.0 },
    { note: NOTE.E5, harm: NOTE.G4, beats: 1.0 },
    { note: NOTE.E5, harm: NOTE.C5, beats: 1.0 },
    { note: NOTE.E5, harm: NOTE.C5, beats: 0.5 },
    { note: NOTE.E5, harm: NOTE.C5, beats: 0.5 },
  ]);
  // Bar 15: one-horse o-pen
  addBar44(['G7', 'G7'], [
    { note: NOTE.G5, harm: NOTE.B4, beats: 1.0 },
    { note: NOTE.G5, harm: NOTE.B4, beats: 1.0 },
    { note: NOTE.F5, harm: NOTE.A4, beats: 1.0 },
    { note: NOTE.D5, harm: NOTE.G4, beats: 1.0 },
  ]);
  // Bar 16: sleigh!
  addBar44(['C', 'C'], [
    { note: NOTE.C5, harm: NOTE.E4, beats: 4.0 },
  ]);

  // =========================================================================
  // PART 2: "DECK THE HALLS" (8 Bars, 4/4 Time, Key of C Major)
  // =========================================================================
  for (let pass = 0; pass < 2; pass++) {
    // Deck the halls with boughs of hol-ly
    addBar44(['C', 'G'], [
      { note: NOTE.G5, harm: NOTE.E5, beats: 1.5 },
      { note: NOTE.F5, harm: NOTE.D5, beats: 0.5 },
      { note: NOTE.E5, harm: NOTE.C5, beats: 1.0 },
      { note: NOTE.D5, harm: NOTE.B4, beats: 1.0 },
    ]);
    addBar44(['C', 'Am'], [
      { note: NOTE.C5, harm: NOTE.E4, beats: 1.0 },
      { note: NOTE.D5, harm: NOTE.F4, beats: 1.0 },
      { note: NOTE.E5, harm: NOTE.G4, beats: 1.0 },
      { note: NOTE.C5, harm: NOTE.E4, beats: 1.0 },
    ]);
    // Fa la la la la, la la la
    addBar44(['G7', 'C'], [
      { note: NOTE.D5, harm: NOTE.B4, beats: 0.5 },
      { note: NOTE.E5, harm: NOTE.C5, beats: 0.5 },
      { note: NOTE.F5, harm: NOTE.D5, beats: 0.5 },
      { note: NOTE.D5, harm: NOTE.B4, beats: 0.5 },
      { note: NOTE.E5, harm: NOTE.C5, beats: 1.5 },
      { note: NOTE.D5, harm: NOTE.B4, beats: 0.5 },
    ]);
    // la! (Dm7 -> G7 -> C so C5 never clashes with G major!)
    addBar44(['Dm7', 'C'], [
      { note: NOTE.C5, harm: NOTE.A4, beats: 1.0 },
      { note: NOTE.B4, harm: NOTE.G4, beats: 1.0 },
      { note: NOTE.C5, harm: NOTE.E4, beats: 2.0 },
    ]);
  }

  // =========================================================================
  // PART 3: "WE WISH YOU A MERRY CHRISTMAS" (True 3/4 Christmas Waltz!)
  // =========================================================================
  // Gentle waltz pickup measure (2 beats breathing space + 1-beat pickup "We")
  events.push({ beat: cursorBeats + 0.0, type: 'bass', freq: NOTE.C3, durBeats: 2.0 });
  events.push({ beat: cursorBeats + 0.0, type: 'arp', tones: [NOTE.G3, NOTE.C4, NOTE.E4], durBeats: 1.8, soft: true });
  events.push({ beat: cursorBeats + 2.0, type: 'lead', freq: NOTE.G4, harmony: NOTE.E4, durBeats: 1.0 });
  events.push({ beat: cursorBeats + 2.0, type: 'bell', accent: false });
  cursorBeats += 3.0;

  // Waltz Bar 1: wish you a Mer-ry
  addBar34(['C', 'C', 'C'], [
    { note: NOTE.C5, harm: NOTE.E4, beats: 1.0 },
    { note: NOTE.C5, harm: NOTE.E4, beats: 0.5 },
    { note: NOTE.D5, harm: NOTE.F4, beats: 0.5 },
    { note: NOTE.C5, harm: NOTE.E4, beats: 0.5 },
    { note: NOTE.B4, harm: NOTE.D4, beats: 0.5 },
  ]);
  // Waltz Bar 2: Christ-mas, We
  addBar34(['F', 'F', 'F'], [
    { note: NOTE.A4, harm: NOTE.F4, beats: 1.0 },
    { note: NOTE.A4, harm: NOTE.F4, beats: 1.0 },
    { note: NOTE.A4, harm: NOTE.F4, beats: 1.0 },
  ]);
  // Waltz Bar 3: wish you a Mer-ry (D7 secondary dominant!)
  addBar34(['D7', 'D7', 'D7'], [
    { note: NOTE.D5, harm: NOTE.Fs4, beats: 1.0 },
    { note: NOTE.D5, harm: NOTE.Fs4, beats: 0.5 },
    { note: NOTE.E5, harm: NOTE.G4, beats: 0.5 },
    { note: NOTE.D5, harm: NOTE.Fs4, beats: 0.5 },
    { note: NOTE.C5, harm: NOTE.Fs4, beats: 0.5 },
  ]);
  // Waltz Bar 4: Christ-mas, We
  addBar34(['G', 'G', 'G'], [
    { note: NOTE.B4, harm: NOTE.G4, beats: 1.0 },
    { note: NOTE.G4, harm: NOTE.D4, beats: 1.0 },
    { note: NOTE.G4, harm: NOTE.D4, beats: 1.0 },
  ]);
  // Waltz Bar 5: wish you a Mer-ry
  addBar34(['C', 'C', 'C'], [
    { note: NOTE.E5, harm: NOTE.G4, beats: 1.0 },
    { note: NOTE.E5, harm: NOTE.G4, beats: 0.5 },
    { note: NOTE.F5, harm: NOTE.A4, beats: 0.5 },
    { note: NOTE.E5, harm: NOTE.G4, beats: 0.5 },
    { note: NOTE.D5, harm: NOTE.F4, beats: 0.5 },
  ]);
  // Waltz Bar 6: Christ-mas and a
  addBar34(['Am', 'Am', 'Am'], [
    { note: NOTE.C5, harm: NOTE.E4, beats: 1.0 },
    { note: NOTE.A4, harm: NOTE.C4, beats: 1.0 },
    { note: NOTE.G4, harm: NOTE.C4, beats: 0.5 },
    { note: NOTE.G4, harm: NOTE.C4, beats: 0.5 },
  ]);
  // Waltz Bar 7: Hap-py New (Dm7 on beat 1 -> G7 on beats 2-3!)
  addBar34(['Dm7', 'G7', 'G7'], [
    { note: NOTE.A4, harm: NOTE.F4, beats: 1.0 },
    { note: NOTE.D5, harm: NOTE.F4, beats: 1.0 },
    { note: NOTE.B4, harm: NOTE.F4, beats: 1.0 },
  ]);
  // Waltz Bar 8: Year! (Warm C Major final cadence + harp flourish)
  addBar34(['C', 'C', 'C'], [
    { note: NOTE.C5, harm: NOTE.E4, beats: 3.0 },
  ]);

  // Extra 1-bar gentle harp turnaround before looping back to Jingle Bells
  events.push({ beat: cursorBeats + 0.0, type: 'bass', freq: NOTE.C3, durBeats: 2.5 });
  events.push({ beat: cursorBeats + 0.0, type: 'arp', tones: [NOTE.E4, NOTE.G4, NOTE.C5], durBeats: 2.2, soft: false });
  events.push({ beat: cursorBeats + 1.5, type: 'bass', freq: NOTE.G2, durBeats: 1.4 });
  cursorBeats += 3.0;

  events.sort((a, b) => a.beat - b.beat);
  return { events, totalBeats: cursorBeats };
}

const ARRANGEMENT = buildChristmasArrangement();
const SECONDS_PER_BEAT = 0.36; // Cozy, lively ~166 eighth / ~83 half-time holiday tempo

class CyberAudioSystem {
  constructor() {
    this.ctx = null;
    this.isMuted = true;
    this.isAmbientPlaying = false;
    this.masterMusicGain = null;
    this.reverbInput = null;
    this.schedulerTimer = null;
    this.eventIndex = 0;
    this.loopStartTime = 0;
    this.noiseBuffer = null;
  }

  isXmasMusicPlaying() {
    return Boolean(!this.isMuted && this.isAmbientPlaying && this.masterMusicGain);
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

  // Soft crystalline Christmas ornament UI click
  playClick() {
    if (this.isMuted || !this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const overtone = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const overGain = this.ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(1318.51, now);
      overtone.type = 'sine';
      overtone.frequency.setValueAtTime(2637.02, now);

      gain.gain.setValueAtTime(0.024, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);

      overGain.gain.setValueAtTime(0.008, now);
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

  // Two-note festive celesta bell sparkle (softened when Christmas music plays)
  playChime(freq = 659.25, duration = 0.36) {
    if (this.isMuted || !this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      const peakGain = this.isXmasMusicPlaying() ? 0.014 : 0.024;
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
        gain.gain.linearRampToValueAtTime(peakGain, start + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

        hGain.gain.setValueAtTime(peakGain * 0.3, start);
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
      // ignore
    }
  }

  // Crisp rhythmic sleigh-bell tap scheduled at exact audio clock time `when`
  scheduleSleighBell(when, volume = 0.009, dest = null) {
    if (!this.ctx || this.isMuted) return;
    try {
      const buf = this.getNoiseBuffer();
      if (!buf) return;
      const out = dest || this.ctx.destination;

      [0, 0.048].forEach((offset, idx) => {
        const t = when + offset;
        const src = this.ctx.createBufferSource();
        src.buffer = buf;

        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(idx === 0 ? 6000 : 7400, t);
        bp.Q.setValueAtTime(5.0, t);

        const gain = this.ctx.createGain();
        const peak = idx === 0 ? volume : volume * 0.55;
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(peak, t + 0.005);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.095);

        const bellOsc = this.ctx.createOscillator();
        const bellGain = this.ctx.createGain();
        bellOsc.type = 'sine';
        bellOsc.frequency.setValueAtTime(idx === 0 ? 3135.96 : 3951.07, t);
        bellGain.gain.setValueAtTime(peak * 0.3, t);
        bellGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.075);

        src.connect(bp);
        bp.connect(gain);
        gain.connect(out);

        bellOsc.connect(bellGain);
        bellGain.connect(out);

        src.start(t);
        src.stop(t + 0.11);
        bellOsc.start(t);
        bellOsc.stop(t + 0.085);
      });
    } catch {
      // ignore
    }
  }

  playSleighBell(volume = 0.011) {
    if (!this.ctx || this.isMuted) return;
    this.scheduleSleighBell(this.ctx.currentTime, volume);
  }

  // Soft consonant C-major pentatonic star chime (suppressed whenever Christmas music is playing)
  playConstellationCrackleHum() {
    if (this.isMuted || this.isXmasMusicPlaying() || !this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      if (this._lastHumTime && now - this._lastHumTime < 0.9) {
        return;
      }
      this._lastHumTime = now;

      // Locked to gentle C-major pentatonic so standalone chimes always stay consonant
      const pentatonicNotes = [NOTE.C5, NOTE.D5, NOTE.E5, NOTE.G5, NOTE.A5, NOTE.C6];
      const freq = pentatonicNotes[Math.floor(Math.random() * pentatonicNotes.length)];

      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1600, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.0065, now + 0.035);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.65);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.68);
    } catch {
      // ignore
    }
  }

  // Warm Holiday Choir/Cathedral Swell on Rocket Intro scroll milestones
  playIntroChordSwell(stage = 0) {
    if (this.isMuted || this.isXmasMusicPlaying()) return;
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
        [130.81, 196.00, 261.63, 329.63, 392.00, 493.88],
        [174.61, 220.00, 261.63, 349.23, 440.00, 523.25],
        [196.00, 246.94, 293.66, 349.23, 440.00, 523.25],
      ];

      const chord = SWELL_CHORDS[stage % SWELL_CHORDS.length];
      const duration = 2.4;

      const masterGain = this.ctx.createGain();
      masterGain.gain.setValueAtTime(0.0001, now);
      masterGain.gain.linearRampToValueAtTime(0.036, now + 0.35);
      masterGain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(680, now);

      masterGain.connect(filter);
      filter.connect(this.ctx.destination);

      chord.forEach((freq, idx) => {
        const osc = this.ctx.createOscillator();
        const voiceGain = this.ctx.createGain();
        osc.type = idx === 0 ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(freq, now);
        voiceGain.gain.setValueAtTime(idx === 0 ? 0.34 : 0.17, now);

        osc.connect(voiceGain);
        voiceGain.connect(masterGain);
        osc.start(now);
        osc.stop(now + duration);
      });

      this.playSleighBell(0.013);
    } catch {
      // ignore
    }
  }

  // Festive "Jingle Bells" motif chirp when Dex greets the user (skipped while Xmas track plays)
  playDextronRobotVoice() {
    if (this.isMuted || this.isXmasMusicPlaying()) return;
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

      const blips = [
        { freq: NOTE.E5, time: 0.00, dur: 0.08 },
        { freq: NOTE.E5, time: 0.10, dur: 0.08 },
        { freq: NOTE.E5, time: 0.20, dur: 0.14 },
        { freq: NOTE.E5, time: 0.37, dur: 0.08 },
        { freq: NOTE.G5, time: 0.46, dur: 0.09 },
        { freq: NOTE.C5, time: 0.56, dur: 0.10 },
        { freq: NOTE.D5, time: 0.67, dur: 0.08 },
        { freq: NOTE.E5, time: 0.76, dur: 0.20 },
      ];

      blips.forEach(({ freq, time, dur }) => {
        const t = now + time;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq * 2, t);

        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(0.028, t + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(t);
        osc.stop(t + dur);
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
      filter.frequency.exponentialRampToValueAtTime(1500, now + duration * 0.5);
      filter.frequency.exponentialRampToValueAtTime(500, now + duration);

      const masterGain = this.ctx.createGain();
      masterGain.gain.setValueAtTime(0.0001, now);
      masterGain.gain.linearRampToValueAtTime(0.034, now + 0.2);
      masterGain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      whiteNoise.connect(filter);
      filter.connect(masterGain);
      masterGain.connect(this.ctx.destination);

      whiteNoise.start(now);
      whiteNoise.stop(now + duration);
      if (!this.isXmasMusicPlaying()) {
        this.playSleighBell(0.012);
      }
    } catch {
      // ignore
    }
  }

  // Expressive Singing Bell-Flute Lead + Sweet 3rd/6th Choir Harmony
  scheduleLeadVoice(when, freq, harmonyFreq, durSec) {
    if (!this.ctx || !this.masterMusicGain) return;
    const sustainDur = Math.max(durSec * 1.15, 0.34);

    // 1. Singing fundamental (warm sine + gentle expressive vibrato on long notes)
    const leadOsc = this.ctx.createOscillator();
    const leadGain = this.ctx.createGain();
    leadOsc.type = 'sine';
    leadOsc.frequency.setValueAtTime(freq, when);

    let lfo = null;
    let lfoGain = null;
    if (durSec >= 0.5) {
      lfo = this.ctx.createOscillator();
      lfoGain = this.ctx.createGain();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(5.2, when);
      lfoGain.gain.setValueAtTime(0.0, when);
      lfoGain.gain.linearRampToValueAtTime(freq * 0.006, when + 0.18);
      lfo.connect(lfoGain);
      lfoGain.connect(leadOsc.frequency);
      lfo.start(when);
      lfo.stop(when + sustainDur + 0.05);
    }

    leadGain.gain.setValueAtTime(0.0001, when);
    leadGain.gain.linearRampToValueAtTime(0.115, when + 0.016);
    leadGain.gain.setValueAtTime(0.095, when + Math.min(0.09, durSec * 0.4));
    leadGain.gain.exponentialRampToValueAtTime(0.0001, when + sustainDur);

    // 2. Celesta bell chime attack (2x octave overtone that decays quickly so melody sparkles)
    const bellOsc = this.ctx.createOscillator();
    const bellGain = this.ctx.createGain();
    bellOsc.type = 'triangle';
    bellOsc.frequency.setValueAtTime(freq * 2.0, when);

    bellGain.gain.setValueAtTime(0.0001, when);
    bellGain.gain.linearRampToValueAtTime(0.032, when + 0.008);
    bellGain.gain.exponentialRampToValueAtTime(0.0001, when + Math.min(0.28, sustainDur * 0.6));

    leadOsc.connect(leadGain);
    bellOsc.connect(bellGain);
    leadGain.connect(this.masterMusicGain);
    bellGain.connect(this.masterMusicGain);
    if (this.reverbInput) {
      leadGain.connect(this.reverbInput);
      bellGain.connect(this.reverbInput);
    }

    leadOsc.start(when);
    bellOsc.start(when);
    leadOsc.stop(when + sustainDur + 0.04);
    bellOsc.stop(when + Math.min(0.3, sustainDur * 0.65) + 0.03);

    // 3. Soft consonant 3rd/6th harmony backing the singing lead
    if (harmonyFreq) {
      const harmOsc = this.ctx.createOscillator();
      const harmGain = this.ctx.createGain();
      harmOsc.type = 'sine';
      harmOsc.frequency.setValueAtTime(harmonyFreq, when);

      harmGain.gain.setValueAtTime(0.0001, when);
      harmGain.gain.linearRampToValueAtTime(0.038, when + 0.022);
      harmGain.gain.exponentialRampToValueAtTime(0.0001, when + sustainDur * 0.95);

      harmOsc.connect(harmGain);
      harmGain.connect(this.masterMusicGain);
      if (this.reverbInput) {
        harmGain.connect(this.reverbInput);
      }

      harmOsc.start(when);
      harmOsc.stop(when + sustainDur + 0.03);
    }
  }

  // Warm plucked Upright Acoustic Bass on rhythmic downbeats (anchors harmony cleanly)
  scheduleWarmBass(when, freq, durSec) {
    if (!this.ctx || !this.masterMusicGain) return;
    const osc = this.ctx.createOscillator();
    const sub = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, when);
    sub.type = 'sine';
    sub.frequency.setValueAtTime(freq, when);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(420, when);
    filter.frequency.exponentialRampToValueAtTime(210, when + Math.max(0.25, durSec));

    const envDur = Math.max(durSec, 0.35);
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.linearRampToValueAtTime(0.085, when + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + envDur);

    osc.connect(filter);
    sub.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterMusicGain);

    osc.start(when);
    sub.start(when);
    osc.stop(when + envDur + 0.04);
    sub.stop(when + envDur + 0.04);
  }

  // Plucked Concert Harp / Warm Rhodes Piano Accompaniment Chords
  scheduleAccompanimentChord(when, tones, durSec, arpeggiate = false, soft = false) {
    if (!this.ctx || !this.masterMusicGain || !tones) return;
    const baseLevel = soft ? 0.022 : 0.032;
    const noteDur = Math.max(durSec * 1.2, 0.38);

    tones.forEach((freq, idx) => {
      const t = when + (arpeggiate ? idx * 0.038 : idx * 0.006);
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1400, t);
      filter.frequency.exponentialRampToValueAtTime(520, t + noteDur);

      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(baseLevel, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + noteDur);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterMusicGain);
      if (this.reverbInput) {
        gain.connect(this.reverbInput);
      }

      osc.start(t);
      osc.stop(t + noteDur + 0.03);
    });
  }

  startAmbient() {
    if (this.masterMusicGain || !this.ctx) return;

    try {
      const now = this.ctx.currentTime;

      // Master music bus (gentle, balanced volume that sits comfortably behind browsing)
      const master = this.ctx.createGain();
      master.gain.setValueAtTime(0.0001, now);
      master.gain.linearRampToValueAtTime(0.36, now + 0.8);
      master.connect(this.ctx.destination);

      // Warm holiday hall ambience send (dual filtered feedback delay)
      const revIn = this.ctx.createGain();
      revIn.gain.setValueAtTime(0.24, now);

      const delayA = this.ctx.createDelay(1.0);
      delayA.delayTime.setValueAtTime(0.21, now);
      const fbA = this.ctx.createGain();
      fbA.gain.setValueAtTime(0.28, now);
      const lpA = this.ctx.createBiquadFilter();
      lpA.type = 'lowpass';
      lpA.frequency.setValueAtTime(1650, now);

      revIn.connect(delayA);
      delayA.connect(lpA);
      lpA.connect(master);
      lpA.connect(fbA);
      fbA.connect(delayA);

      this.masterMusicGain = master;
      this.reverbInput = revIn;
      this.isAmbientPlaying = true;
      this.eventIndex = 0;
      this.loopStartTime = now + 0.08;

      const LOOKAHEAD_SEC = 0.16;
      const loopDurationSec = ARRANGEMENT.totalBeats * SECONDS_PER_BEAT;

      const tickScheduler = () => {
        if (!this.ctx || this.isMuted || !this.masterMusicGain) return;
        const horizon = this.ctx.currentTime + LOOKAHEAD_SEC;

        while (this.eventIndex < ARRANGEMENT.events.length) {
          const ev = ARRANGEMENT.events[this.eventIndex];
          const evTime = this.loopStartTime + ev.beat * SECONDS_PER_BEAT;
          if (evTime > horizon) break;

          const durSec = (ev.durBeats || 1.0) * SECONDS_PER_BEAT;
          if (ev.type === 'lead') {
            this.scheduleLeadVoice(evTime, ev.freq, ev.harmony, durSec);
          } else if (ev.type === 'bass') {
            this.scheduleWarmBass(evTime, ev.freq, durSec);
          } else if (ev.type === 'chord') {
            this.scheduleAccompanimentChord(evTime, ev.tones, durSec, false, false);
          } else if (ev.type === 'arp') {
            this.scheduleAccompanimentChord(evTime, ev.tones, durSec, true, Boolean(ev.soft));
          } else if (ev.type === 'bell') {
            this.scheduleSleighBell(evTime, ev.accent ? 0.022 : 0.012, this.masterMusicGain);
          }

          this.eventIndex += 1;
          if (this.eventIndex >= ARRANGEMENT.events.length) {
            this.eventIndex = 0;
            this.loopStartTime += loopDurationSec;
          }
        }
      };

      tickScheduler();
      this.schedulerTimer = setInterval(tickScheduler, 50);
    } catch {
      // AudioContext policy catch
    }
  }

  stopAmbient() {
    if (this.schedulerTimer) {
      clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }

    const masterToClose = this.masterMusicGain;
    const revToClose = this.reverbInput;
    this.isAmbientPlaying = false;
    this.masterMusicGain = null;
    this.reverbInput = null;

    if (masterToClose && this.ctx) {
      try {
        const now = this.ctx.currentTime;
        masterToClose.gain.cancelScheduledValues(now);
        masterToClose.gain.setValueAtTime(masterToClose.gain.value, now);
        masterToClose.gain.linearRampToValueAtTime(0.0001, now + 0.3);
      } catch {
        // ignore
      }
      setTimeout(() => {
        try {
          masterToClose.disconnect();
          if (revToClose) revToClose.disconnect();
        } catch {
          // ignore
        }
      }, 360);
    }
  }
}

export const cyberAudio = new CyberAudioSystem();

function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function createNoiseBuffer(ctx: BaseAudioContext, durationSec: number): AudioBuffer {
  const length = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let seed = 1337;
  for (let i = 0; i < length; i++) {
    seed = (seed * 16807) % 2147483647;
    data[i] = (seed - 1) / 1073741823.5 - 1;
  }
  return buffer;
}

/**
 * Scenes 1–3: High-intensity, fast-paced, dramatic suspense score (172 BPM, D minor)
 * with relentless 16th-note spiccato string ostinato, dramatic timpani hits,
 * racing clock ticks, and rising tension.
 */
export async function generatePanicSoundtrackBuffer(
  sampleRate = 44100,
): Promise<AudioBuffer> {
  const bpm = 172;
  const eighthSec = 60 / bpm / 2;
  const sixteenthSec = eighthSec / 2;
  const barSec = eighthSec * 8;
  const totalBars = 16;
  const loopDurationSec = barSec * totalBars;

  const offline = new OfflineAudioContext(
    2,
    Math.ceil(sampleRate * loopDurationSec),
    sampleRate,
  );

  const master = offline.createGain();
  master.gain.value = 0.88;

  const masterFilter = offline.createBiquadFilter();
  masterFilter.type = 'lowpass';
  masterFilter.frequency.value = 5000;
  masterFilter.Q.value = 0.6;

  master.connect(masterFilter);
  masterFilter.connect(offline.destination);

  const noiseBuffer = createNoiseBuffer(offline, 0.08);

  const playTimpaniHit = (time: number, midi: number, gainAmt: number) => {
    const osc = offline.createOscillator();
    const env = offline.createGain();
    const baseFreq = midiToHz(midi);

    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq * 1.45, time);
    osc.frequency.exponentialRampToValueAtTime(baseFreq, time + 0.055);

    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(gainAmt, time + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.24);

    osc.connect(env);
    env.connect(master);
    osc.start(time);
    osc.stop(time + 0.26);
  };

  const playSpiccatoString = (
    time: number,
    midi: number,
    gainAmt: number,
    brightnessHz: number,
  ) => {
    const osc1 = offline.createOscillator();
    const osc2 = offline.createOscillator();
    const filter = offline.createBiquadFilter();
    const env = offline.createGain();

    const freq = midiToHz(midi);
    osc1.type = 'sawtooth';
    osc1.frequency.setValueAtTime(freq, time);
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 1.004, time);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(brightnessHz, time);
    filter.frequency.exponentialRampToValueAtTime(480, time + 0.08);
    filter.Q.value = 1.4;

    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(gainAmt, time + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.082);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(env);
    env.connect(master);

    osc1.start(time);
    osc2.start(time);
    osc1.stop(time + 0.095);
    osc2.stop(time + 0.095);
  };

  const playPizzBass = (time: number, midi: number, gainAmt: number) => {
    const osc = offline.createOscillator();
    const sub = offline.createOscillator();
    const filter = offline.createBiquadFilter();
    const env = offline.createGain();

    const freq = midiToHz(midi);
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, time);
    sub.type = 'sine';
    sub.frequency.setValueAtTime(freq, time);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1400, time);
    filter.frequency.exponentialRampToValueAtTime(340, time + 0.14);

    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(gainAmt, time + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.15);

    osc.connect(filter);
    sub.connect(filter);
    filter.connect(env);
    env.connect(master);

    osc.start(time);
    sub.start(time);
    osc.stop(time + 0.17);
    sub.stop(time + 0.17);
  };

  const playSuspenseLead = (
    time: number,
    midi: number,
    gainAmt: number,
    dur = 0.11,
  ) => {
    const fund = offline.createOscillator();
    const overtone = offline.createOscillator();
    const overGain = offline.createGain();
    const filter = offline.createBiquadFilter();
    const env = offline.createGain();

    const freq = midiToHz(midi);
    fund.type = 'sawtooth';
    fund.frequency.setValueAtTime(freq, time);

    overtone.type = 'triangle';
    overtone.frequency.setValueAtTime(freq * 2, time);
    overGain.gain.value = 0.25;

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2400, time);
    filter.frequency.exponentialRampToValueAtTime(700, time + dur);

    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(gainAmt, time + 0.003);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    fund.connect(filter);
    overtone.connect(overGain);
    overGain.connect(filter);
    filter.connect(env);
    env.connect(master);

    fund.start(time);
    overtone.start(time);
    fund.stop(time + dur + 0.02);
    overtone.stop(time + dur + 0.02);
  };

  const playClockTick = (time: number, accent: boolean) => {
    const noise = offline.createBufferSource();
    noise.buffer = noiseBuffer;

    const filter = offline.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = accent ? 2700 : 3700;
    filter.Q.value = 3.6;

    const env = offline.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(accent ? 0.18 : 0.105, time + 0.002);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.024);

    noise.connect(filter);
    filter.connect(env);
    env.connect(master);

    noise.start(time);
    noise.stop(time + 0.03);

    const ping = offline.createOscillator();
    const pingEnv = offline.createGain();
    ping.type = 'sine';
    ping.frequency.setValueAtTime(accent ? 1480 : 1960, time);
    pingEnv.gain.setValueAtTime(0.0001, time);
    pingEnv.gain.linearRampToValueAtTime(accent ? 0.07 : 0.04, time + 0.002);
    pingEnv.gain.exponentialRampToValueAtTime(0.0001, time + 0.018);
    ping.connect(pingEnv);
    pingEnv.connect(master);
    ping.start(time);
    ping.stop(time + 0.025);
  };

  const playSnareTick = (time: number, gainAmt: number) => {
    const noise = offline.createBufferSource();
    noise.buffer = noiseBuffer;
    const bp = offline.createBiquadFilter();
    bp.type = 'highpass';
    bp.frequency.value = 4200;
    const env = offline.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(gainAmt, time + 0.002);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.035);
    noise.connect(bp);
    bp.connect(env);
    env.connect(master);
    noise.start(time);
    noise.stop(time + 0.042);
  };

  const barChords: Array<{
    root: number;
    fifth: number;
    timpani: number;
    triad: [number, number, number];
  }> = [
    { root: 50, fifth: 45, timpani: 38, triad: [62, 65, 69] }, // Dm
    { root: 50, fifth: 46, timpani: 38, triad: [62, 65, 70] }, // Dm/Bb tension
    { root: 43, fifth: 50, timpani: 43, triad: [67, 70, 74] }, // Gm
    { root: 45, fifth: 52, timpani: 45, triad: [69, 73, 76] }, // A7
    { root: 50, fifth: 45, timpani: 38, triad: [62, 65, 69] }, // Dm
    { root: 48, fifth: 43, timpani: 36, triad: [60, 63, 67] }, // Cm
    { root: 46, fifth: 53, timpani: 34, triad: [62, 65, 70] }, // Bb
    { root: 45, fifth: 52, timpani: 33, triad: [64, 67, 73] }, // A7
  ];

  // Dramatic minor chase lines with chromatic tension
  const motifA: Array<number | null> = [
    74, 75, 74, 77, 81, 82, 81, 77,
    74, 77, 81, 82, 81, 79, 77, 75,
    79, 80, 79, 82, 86, 82, 81, 79,
    81, 80, 81, 76, 77, 76, 73, 69,
    74, 77, 81, 86, 84, 81, 77, 74,
    72, 75, 79, 84, 81, 79, 75, 72,
    70, 74, 77, 82, 81, 77, 74, 70,
    73, 76, 79, 81, 85, 81, 85, 88,
  ];

  const motifB: Array<number | null> = [
    86, 82, 81, 77, 86, 82, 81, 77,
    82, 81, 79, 77, 76, 77, 81, 85,
    86, 82, 79, 74, 86, 82, 79, 74,
    85, 81, 79, 76, 73, 76, 81, 85,
    86, 81, 77, 74, 87, 86, 81, 77,
    84, 79, 75, 72, 84, 82, 79, 75,
    82, 77, 74, 70, 84, 82, 79, 77,
    85, 81, 79, 76, 85, 88, 91, 88,
  ];

  for (let bar = 0; bar < totalBars; bar++) {
    const barStart = bar * barSec;
    const chord = barChords[bar % 8];
    const escalation = bar / (totalBars - 1); // 0 -> 1 tension climb
    const isSecondHalf = bar >= 8;
    const stringBrightness = 1400 + escalation * 1100;

    // Dramatic timpani accents on beat 1 and beat 3
    playTimpaniHit(barStart, chord.timpani, 0.29 + escalation * 0.08);
    playTimpaniHit(barStart + 4 * eighthSec, chord.timpani, 0.2);

    for (let eighth = 0; eighth < 8; eighth++) {
      const t = barStart + eighth * eighthSec;

      // Relentless ticking clock pulse (double-time in 2nd half & final bars)
      playClockTick(t, eighth % 2 === 0);
      if (isSecondHalf || eighth >= 4) {
        playClockTick(t + sixteenthSec, false);
      }

      // Driving 16th-note spiccato string ostinato for breathless urgency
      const ostinatoMidi =
        eighth % 2 === 0 ? chord.triad[0] : chord.triad[eighth % 3];
      playSpiccatoString(
        t,
        ostinatoMidi,
        0.095 + escalation * 0.035,
        stringBrightness,
      );
      playSpiccatoString(
        t + sixteenthSec,
        chord.triad[(eighth + 1) % 3],
        0.075 + escalation * 0.03,
        stringBrightness * 0.92,
      );

      // Driving pizzicato octave bass
      if (eighth % 2 === 0) {
        playPizzBass(t, eighth === 0 ? chord.root : chord.fifth, 0.28);
      } else {
        playPizzBass(t, chord.root + 12, 0.17);
      }

      // Tight urgent snare/shaker drive
      playSnareTick(t + sixteenthSec, isSecondHalf ? 0.062 : 0.042);
      if (eighth % 2 === 1) {
        playSnareTick(t, isSecondHalf ? 0.075 : 0.052);
      }

      // Sharp dramatic suspense lead
      const noteIdx = (bar % 8) * 8 + eighth;
      const melodyNote = isSecondHalf ? motifB[noteIdx] : motifA[noteIdx];
      if (melodyNote !== null) {
        playSuspenseLead(
          t,
          melodyNote,
          isSecondHalf ? 0.145 : 0.12,
          0.105,
        );
      }
    }
  }

  return offline.startRendering();
}

/**
 * Scene 4: Bright, cheerful, and playful comedic-relief score (134 BPM, F major)
 * with sunny marimba/glockenspiel bounce, major pizzicato walking bass, and upbeat sparkle.
 */
export async function generateCheerfulSoundtrackBuffer(
  sampleRate = 44100,
): Promise<AudioBuffer> {
  const bpm = 134;
  const eighthSec = 60 / bpm / 2;
  const barSec = eighthSec * 8;
  const totalBars = 8;
  const loopDurationSec = barSec * totalBars;

  const offline = new OfflineAudioContext(
    2,
    Math.ceil(sampleRate * loopDurationSec),
    sampleRate,
  );

  const master = offline.createGain();
  master.gain.value = 0.86;

  const masterFilter = offline.createBiquadFilter();
  masterFilter.type = 'lowpass';
  masterFilter.frequency.value = 5600;
  masterFilter.Q.value = 0.4;

  master.connect(masterFilter);
  masterFilter.connect(offline.destination);

  const noiseBuffer = createNoiseBuffer(offline, 0.08);

  const playWarmBass = (time: number, midi: number, gainAmt: number) => {
    const osc = offline.createOscillator();
    const filter = offline.createBiquadFilter();
    const env = offline.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(midiToHz(midi), time);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(980, time);
    filter.frequency.exponentialRampToValueAtTime(320, time + 0.18);

    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(gainAmt, time + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.19);

    osc.connect(filter);
    filter.connect(env);
    env.connect(master);

    osc.start(time);
    osc.stop(time + 0.21);
  };

  const playSunnyMarimba = (
    time: number,
    midi: number,
    gainAmt: number,
    dur = 0.18,
  ) => {
    const fund = offline.createOscillator();
    const sparkle = offline.createOscillator();
    const sparkleGain = offline.createGain();
    const env = offline.createGain();

    const freq = midiToHz(midi);
    fund.type = 'sine';
    fund.frequency.setValueAtTime(freq, time);

    sparkle.type = 'sine';
    sparkle.frequency.setValueAtTime(freq * 2, time);
    sparkleGain.gain.value = 0.22;

    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(gainAmt, time + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    fund.connect(env);
    sparkle.connect(sparkleGain);
    sparkleGain.connect(env);
    env.connect(master);

    fund.start(time);
    sparkle.start(time);
    fund.stop(time + dur + 0.03);
    sparkle.stop(time + dur + 0.03);
  };

  const playChimeAccent = (time: number, midi: number, gainAmt: number) => {
    const osc = offline.createOscillator();
    const env = offline.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(midiToHz(midi), time);
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(gainAmt, time + 0.005);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.34);
    osc.connect(env);
    env.connect(master);
    osc.start(time);
    osc.stop(time + 0.36);
  };

  const playLightShaker = (time: number, gainAmt: number) => {
    const noise = offline.createBufferSource();
    noise.buffer = noiseBuffer;
    const hp = offline.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 6000;
    const env = offline.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(gainAmt, time + 0.003);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.035);
    noise.connect(hp);
    hp.connect(env);
    env.connect(master);
    noise.start(time);
    noise.stop(time + 0.045);
  };

  // Bright, uplifting F major comedic progression:
  // F | C/E | Dm7 | Bb | F | Gm7 | C7 | F
  const chords: Array<{
    root: number;
    fifth: number;
    triad: [number, number, number];
  }> = [
    { root: 41, fifth: 48, triad: [65, 69, 72] }, // F
    { root: 40, fifth: 48, triad: [64, 67, 72] }, // C/E
    { root: 50, fifth: 45, triad: [65, 69, 72] }, // Dm7
    { root: 46, fifth: 53, triad: [65, 70, 74] }, // Bb
    { root: 41, fifth: 48, triad: [65, 69, 72] }, // F
    { root: 43, fifth: 50, triad: [65, 70, 74] }, // Gm7
    { root: 48, fifth: 43, triad: [64, 67, 70] }, // C7
    { root: 41, fifth: 48, triad: [65, 69, 72] }, // F
  ];

  // Cheerful bouncy melody (major pentatonic & playful hops)
  const melody: Array<number | null> = [
    77, null, 81, 84, 81, null, 79, 77, // Bar 0: F -> A -> C -> A -> G -> F
    79, null, 84, 81, 79, null, 76, null, // Bar 1
    77, 81, 84, null, 86, 84, 81, 77, // Bar 2
    82, null, 81, 79, 77, null, 74, null, // Bar 3
    77, 79, 81, 84, 89, null, 86, 84, // Bar 4: joyful high F leap!
    82, null, 84, 82, 81, 79, 77, null, // Bar 5
    79, 81, 82, 84, 88, null, 84, 79, // Bar 6
    81, null, 84, null, 89, null, 84, null, // Bar 7: bright resolve
  ];

  for (let bar = 0; bar < totalBars; bar++) {
    const barStart = bar * barSec;
    const chord = chords[bar];

    // Cheerful glockenspiel comedic-twist sparkle right on bar 0 beat 1
    if (bar === 0) {
      playChimeAccent(barStart, 89, 0.14);
      playChimeAccent(barStart + 0.04, 84, 0.1);
    }

    for (let eighth = 0; eighth < 8; eighth++) {
      const t = barStart + eighth * eighthSec;

      // Bouncy cheerful walking pizzicato bass
      if (eighth === 0) {
        playWarmBass(t, chord.root, 0.25);
      } else if (eighth === 4) {
        playWarmBass(t, chord.fifth, 0.21);
      } else if (eighth === 2 || eighth === 6) {
        playWarmBass(t, chord.root + 12, 0.12);
      }

      // Sunny off-beat triad chops on beats 2 & 4
      if (eighth === 2 || eighth === 6) {
        chord.triad.forEach((n) => playSunnyMarimba(t, n, 0.068, 0.12));
      }

      // Light playful shaker groove
      if (eighth % 2 === 1) {
        playLightShaker(t, 0.042);
      }

      // Sunny marimba melody
      const note = melody[bar * 8 + eighth];
      if (note !== null) {
        playSunnyMarimba(t, note, 0.165, 0.2);
      }
    }
  }

  return offline.startRendering();
}

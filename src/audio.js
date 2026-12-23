/* Original chiptune music and sound effects made with Web Audio. */
'use strict';
const Sound = (() => {
  let ac, master, musicBus, sfxBus, noiseBuf, timer, current = null, step = 0, nextT = 0, shift = 0;
  const vol = { music: true, sfx: true };
  const NOTE = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 };
  const freq = (n, t = 0) => { const m = /^([A-G]#?)(\d)$/.exec(n); return 440 * Math.pow(2, (NOTE[m[1]] + (+m[2] + 1) * 12 - 69 + t) / 12); };
  const seq = s => s.trim().split(/\s+/);
  // one token per eighth note: note, "-" holds, "." rests
  const TRACKS = {
    title: { bpm: 100, lead: seq('E5 - G5 - B5 - A5 G5 E5 - D5 - E5 - . . C5 - E5 - G5 - F#5 E5 D5 - F#5 - E5 - - .'), bass: seq('E3 . B3 . E3 . B3 . C3 . G3 . C3 . G3 . A2 . E3 . A2 . E3 . B2 . F#3 . E3 . B2 .') },
    field: { bpm: 118, lead: seq('C5 E5 G5 E5 A5 - G5 . F5 A5 G5 F5 E5 - D5 . C5 E5 G5 C6 B5 - G5 . A5 G5 F5 D5 C5 - - .'), bass: seq('C3 . G3 . F3 . C3 . F3 . C3 . C3 . G3 . C3 . G3 . E3 . B2 . F3 . G3 . C3 . G2 .'), drums: seq('k . h . s . h .') },
    battle: { bpm: 140, lead: seq('A4 . A4 C5 E5 . D5 C5 B4 . B4 D5 F5 . E5 D5 C5 . E5 A5 G5 . E5 . F5 E5 D5 C5 B4 . G#4 .'), bass: seq('A2 A3 A2 A3 A2 A3 A2 A3 G2 G3 G2 G3 G2 G3 G2 G3 F2 F3 F2 F3 F2 F3 F2 F3 E2 E3 E2 E3 E2 E3 E2 E3'), drums: seq('k h s h k k s h') },
    boss: { bpm: 152, lead: seq('D5 . D5 D#5 D5 . A4 . F5 . F5 G5 F5 E5 D5 . A#5 - A5 . G5 - F5 . E5 F5 E5 C#5 D5 - - .'), bass: seq('D2 D2 D3 D2 D2 D2 D#3 D2 D2 D2 D3 D2 D2 D2 F3 D#3 A#2 A#2 A#3 A#2 G2 G2 G3 G2 A2 A2 A3 A2 A2 C#3 E3 A3'), drums: seq('k h s k k h s s') },
    ending: { bpm: 92, lead: seq('G5 - E5 - C5 - E5 G5 A5 - - F5 C5 - - . F5 - D5 - B4 - D5 F5 E5 - - G5 C6 - - .'), bass: seq('C3 . E3 . G3 . E3 . F3 . A3 . C4 . A3 . G2 . B2 . D3 . B2 . C3 . E3 . G3 . C3 .') },
  };
  function init() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    ac = new AC();
    master = ac.createGain(); master.gain.value = 0.9; master.connect(ac.destination);
    musicBus = ac.createGain(); musicBus.gain.value = vol.music ? 0.32 : 0; musicBus.connect(master);
    sfxBus = ac.createGain(); sfxBus.gain.value = vol.sfx ? 0.7 : 0; sfxBus.connect(master);
    noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    timer = setInterval(schedule, 40);
    if (current) restart();
  }
  function tone(f, t, dur, type, g, bus, slide) {
    const o = ac.createOscillator(), a = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, slide), t + dur);
    a.gain.setValueAtTime(0.0001, t); a.gain.linearRampToValueAtTime(g, t + 0.008);
    a.gain.setValueAtTime(g, t + dur * 0.6); a.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(a); a.connect(bus); o.start(t); o.stop(t + dur + 0.02);
  }
  function noise(t, dur, g, bus, hp = 800, to) {
    const s = ac.createBufferSource(), a = ac.createGain(), f = ac.createBiquadFilter();
    s.buffer = noiseBuf; f.type = 'highpass'; f.frequency.setValueAtTime(hp, t); if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur);
    a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(a); a.connect(bus); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
  }
  function schedule() {
    if (!ac || !current || ac.state !== 'running') return;
    const tr = TRACKS[current], e = 30 / tr.bpm;
    if (nextT < ac.currentTime) nextT = ac.currentTime + 0.05;
    while (nextT < ac.currentTime + 0.25) {
      for (const [part, type, g] of [['lead', 'square', 0.16], ['bass', 'triangle', 0.38]]) {
        const a = tr[part], n = a[step % a.length];
        if (n !== '.' && n !== '-') {
          let len = 1; while (a[(step + len) % a.length] === '-' && len < 8) len++;
          tone(freq(n, shift), nextT, e * len * 0.92, type, g, musicBus);
        }
      }
      if (tr.drums) {
        const d = tr.drums[step % tr.drums.length];
        if (d === 'k') tone(150, nextT, 0.11, 'sine', 0.5, musicBus, 40);
        if (d === 's') noise(nextT, 0.1, 0.18, musicBus, 1800);
        if (d === 'h') noise(nextT, 0.03, 0.08, musicBus, 7000);
      }
      nextT += e; step++;
    }
  }
  function restart() { step = 0; if (ac) nextT = ac.currentTime + 0.08; }
  function music(name, transpose = 0) {
    if (name === current && transpose === shift) return;
    current = name; shift = transpose; restart();
  }
  const run = (notes, gap, type = 'square', g = 0.3, len = gap * 1.6) => notes.forEach((n, i) => tone(freq(n), ac.currentTime + i * gap, len, type, g, sfxBus));
  const FX = {
    key: () => tone(880 + Math.random() * 220, ac.currentTime, 0.045, 'square', 0.1, sfxBus),
    wrong: () => tone(160, ac.currentTime, 0.16, 'sawtooth', 0.22, sfxBus, 90),
    tick: () => tone(1320, ac.currentTime, 0.05, 'sine', 0.3, sfxBus),
    blip: () => tone(620, ac.currentTime, 0.03, 'square', 0.06, sfxBus),
    select: () => run(['E5', 'B5'], 0.06),
    success: () => run(['C5', 'E5', 'G5', 'C6'], 0.055),
    fail: () => run(['E4', 'D#4', 'D4', 'C#4'], 0.11, 'sawtooth', 0.2),
    fire: () => { const t = ac.currentTime; noise(t, 0.55, 0.5, sfxBus, 300, 3000); tone(220, t, 0.45, 'sawtooth', 0.15, sfxBus, 660); },
    water: () => { for (let i = 0; i < 9; i++) tone(300 + Math.random() * 500, ac.currentTime + i * 0.05, 0.09, 'sine', 0.35, sfxBus, 1100); },
    leaf: () => { for (let i = 0; i < 5; i++) noise(ac.currentTime + i * 0.08, 0.09, 0.3, sfxBus, 2500 + i * 700); },
    star: () => run(['C6', 'G5', 'E6', 'B5', 'G6', 'E6'], 0.07, 'triangle', 0.35),
    hit: () => { noise(ac.currentTime, 0.18, 0.55, sfxBus, 500); tone(180, ac.currentTime, 0.2, 'square', 0.25, sfxBus, 60); },
    faint: () => tone(520, ac.currentTime, 0.7, 'square', 0.25, sfxBus, 60),
    heal: () => run(['C5', 'G5', 'E5', 'C6', 'G5', 'E6'], 0.08, 'triangle', 0.35),
    level: () => run(['C5', 'C5', 'C5', 'G5', 'E5', 'G5', 'C6'], 0.09),
    catch: () => run(['G4', 'C5', 'E5', 'G5', 'C6', 'E6', 'G6'], 0.07, 'triangle', 0.35),
    victory: () => run(['G5', 'G5', 'G5', 'C6', 'A#5', 'C6', 'E6'], 0.13, 'square', 0.25),
    encounter: () => run(['A4', 'C5', 'D#5', 'F#5', 'A5', 'F#5', 'A5', 'C6'], 0.055, 'square', 0.22),
    step: () => noise(ac.currentTime, 0.035, 0.05, sfxBus, 3000),
    evolve: () => run(['C4', 'E4', 'G4', 'C5', 'E5', 'G5', 'C6', 'E6', 'G6', 'C6', 'G6'], 0.11, 'triangle', 0.35),
  };
  return {
    init, music,
    fx(n) { if (ac && ac.state === 'running' && FX[n]) FX[n](); },
    set(kind, on) { vol[kind] = on; if (ac) (kind === 'music' ? musicBus : sfxBus).gain.value = on ? (kind === 'music' ? 0.32 : 0.7) : 0; },
    mute(all) { if (ac) master.gain.value = all ? 0 : 0.9; },
  };
})();

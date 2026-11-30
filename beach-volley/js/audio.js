// sentez sesler (dosya yok): vuruş, smaç, düdük, seyirci, tık
(function () {
  let ac = null, master = null, noiseBuf = null, muted = localStorage.getItem('bv_mute') === '1';
  function init() {
    if (ac) return;
    try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
    master = ac.createGain(); master.gain.value = muted ? 0 : 0.7; master.connect(ac.destination);
    noiseBuf = ac.createBuffer(1, ac.sampleRate * 1.5, ac.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  function unlock() { init(); if (ac && ac.state === 'suspended') ac.resume(); }
  ['pointerdown', 'keydown', 'touchstart'].forEach(e => window.addEventListener(e, unlock, { passive: true }));
  function tone(f0, f1, dur, type, vol, delay) {
    if (!ac) return; const t = ac.currentTime + (delay || 0);
    const o = ac.createOscillator(), g = ac.createGain(); o.type = type || 'sine';
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
  }
  function noise(dur, freq, q, vol, delay, attack) {
    if (!ac) return; const t = ac.currentTime + (delay || 0);
    const s = ac.createBufferSource(); s.buffer = noiseBuf;
    const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
    const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + (attack || 0.005)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(master); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  window.SFX = {
    bump() { tone(180, 90, 0.12, 'sine', 0.5); noise(0.06, 900, 1.2, 0.25); },
    set() { tone(260, 160, 0.1, 'triangle', 0.35); noise(0.05, 1400, 1, 0.15); },
    spike() { tone(140, 50, 0.18, 'sine', 0.8); noise(0.12, 600, 0.8, 0.6); },
    serve() { tone(200, 100, 0.12, 'sine', 0.55); noise(0.07, 800, 1, 0.3); },
    sand() { noise(0.25, 300, 0.6, 0.25, 0, 0.01); },
    net() { noise(0.25, 2200, 2, 0.25); tone(500, 300, 0.15, 'triangle', 0.1); },
    block() { tone(220, 120, 0.12, 'square', 0.25); noise(0.08, 700, 1, 0.4); },
    whistle() { tone(2900, 2800, 0.35, 'sine', 0.18); tone(2950, 2850, 0.35, 'sine', 0.1, 0.0); },
    cheer(big) { noise(big ? 1.4 : 0.9, 1100, 0.4, big ? 0.35 : 0.2, 0, 0.15); noise(big ? 1.2 : 0.7, 2400, 0.5, big ? 0.15 : 0.08, 0.05, 0.2); },
    aww() { tone(330, 200, 0.6, 'sawtooth', 0.04); noise(0.7, 500, 0.5, 0.12, 0, 0.1); },
    click() { tone(900, 700, 0.05, 'triangle', 0.2); },
    chat() { tone(1200, 1500, 0.06, 'sine', 0.15); tone(1500, 1800, 0.06, 'sine', 0.12, 0.07); },
    get muted() { return muted; },
    toggle() { muted = !muted; localStorage.setItem('bv_mute', muted ? '1' : '0'); if (master) master.gain.value = muted ? 0 : 0.7; return muted; }
  };
})();

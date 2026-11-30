// Beach Volley Duo: 2'ye 2 plaj voleybolu. biz (yakın takım) iki kişi: ben + çevrim içi arkadaş ya da bot; karşı takım iki iyi bot.
// çevrim içi: ev sahibi (host) her şeyi simüle eder, misafir kendi oyuncusunu yönetir ve tuşlarını yollar; durum 20 Hz.
(function () {
  const cv = document.getElementById('c'), ctx = cv.getContext('2d');
  const DR = window.DRAW, P = DR.P, COURT = DR.COURT, CFG = window.BV_CONFIG || {};
  const $ = (id) => document.getElementById(id);
  const GRAV = 8.4, BR = 0.11, REACH = 1.05, JUMP_V = 5.2, WIN = CFG.winScore || 11;
  const isTouch = ('ontouchstart' in window) || navigator.maxTouchPoints > 1 || /[?&]touch=1/.test(location.search);
  const sgn = (t) => (t === 0 ? 1 : -1);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rand = (a, b) => a + Math.random() * (b - a);
  const randn = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;

  // ---------- görünüm ----------
  const TEAM = [
    { jersey: '#1f6fe0', dark: '#123f8f', trim: '#7fd3ff', shoe: '#2f9dee', ui: '#1a6fe0' },
    { jersey: '#e8352f', dark: '#8f1712', trim: '#ffd166', shoe: '#ff5a5a', ui: '#e03a30' }
  ];
  const LOOKS = [
    { skin: '#f6c39a', hair: 'spiky', hairCol: '#5a3416', num: '1', band: true },
    { skin: '#f1b88a', hair: 'pony', hairCol: '#4a2a14', num: '2' },
    { skin: '#e9a878', hair: 'spiky', hairCol: '#7a3f12', num: '7' },
    { skin: '#f6c9a6', hair: 'pony', hairCol: '#3a2010', num: '9', cap: '#ff5a8a' }
  ];
  const BOT_NAMES = { mate: 'Leo', opp: ['Max', 'Mia'] };

  // ---------- durum ----------
  const G = window.G = {
    mode: 'menu',           // menu | search | play
    net: 'solo',            // solo | host | guest
    me: 0,                  // yerel oyuncu indeksi (host/solo 0, misafir 1)
    phase: 'idle', timer: 0, score: [0, 0], serveTeam: 0, serverIdx: [0, 0], touches: [0, 0], lastTeam: -1, lastHitter: -1,
    msg: '', msgT: 0, netShake: 0, time: 0, rally: 0, fx: [], stats: { spikes: 0, aces: 0, blocks: 0 }
  };
  const ball = G.ball = { x: 0, y: 2, z: 7, vx: 0, vy: 0, vz: 0, spin: 0, live: false, held: -1 };
  const players = G.players = [0, 1, 2, 3].map(i => ({
    id: i, team: i < 2 ? 0 : 1, x: 0, z: 0, y: 0, vy: 0, vx: 0, vz: 0, pose: 'ready', poseT: 0, anim: 0, face: 1, mood: '',
    look: LOOKS[i], name: i === 0 ? 'You' : i === 1 ? BOT_NAMES.mate : BOT_NAMES.opp[i - 2],
    ctrl: i === 0 ? 'local' : 'bot', wantPass: 0, wantSpike: 0, hitCd: 0, bubble: null, tx: 0, tz: 0, react: 0, jumpPlan: 0, aiT: 0
  }));
  const me = () => players[G.me];

  // ---------- girdi ----------
  const keys = {}; let padPass = 0, padSpike = 0;
  const joy = { id: null, ox: 0, oy: 0, x: 0, y: 0, on: false };
  window.addEventListener('keydown', (e) => {
    if (document.activeElement && document.activeElement.tagName === 'INPUT') { if (e.key === 'Escape') closeChat(); return; }
    keys[e.code] = true;
    if (G.mode === 'play') {
      if (e.code === 'KeyJ' || e.code === 'KeyZ') press('pass');
      if (e.code === 'KeyK' || e.code === 'KeyX' || e.code === 'Space') press('spike');
      if (e.code === 'Enter') { openChat(); e.preventDefault(); }
      if (e.code === 'KeyM') SFX.toggle();
    }
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  });
  window.addEventListener('keyup', (e) => { keys[e.code] = false; });
  // bana pas mı geldi: zamanlanmış zıplama için vuruş noktası
  function setForMe(p) {
    if (!ball.live || ball.held >= 0) return null;
    if (G.lastTeam !== p.team || G.touches[p.team] !== 2 || G.lastHitter === p.id) return null;
    const ph = predict(2.95); return ph && ph.t > 0 ? ph : null;
  }
  function press(k) {
    const p = me();
    if (k === 'spike' && p.y <= 0.001) {
      const ph = setForMe(p);
      if (ph && ph.t > 0.5) { p.autoJumpT = ph.t - 0.44; p.wantSpike = ph.t + 0.35; p.pose = 'ready'; return; }   // erken basıldı: doğru anda zıpla
    }
    if (k === 'pass') { p.wantPass = 0.4; if (G.net === 'guest') { NET.send({ t: 'ev', k: 'pass' }); localPose(p, 'bump'); } }
    else { p.wantSpike = 0.42; if (G.net === 'guest') { NET.send({ t: 'ev', k: 'spike' }); if (p.y <= 0.001) { p.vy = JUMP_V; localPose(p, 'jump'); } } }
  }
  function localPose(p, pose) { p.pose = pose; p.poseT = 0; }

  // dokunmatik düğmeler (tuvalde çizilir)
  const BTN = { pass: { x: 0, y: 0, r: 0 }, spike: { x: 0, y: 0, r: 0 }, chat: { x: 0, y: 0, r: 0 }, mute: { x: 0, y: 0, r: 0 } };
  function layoutButtons() {
    const W = DR.CAM.W, H = DR.CAM.H, m = Math.min(W, H);
    const r = clamp(m * 0.085, 34, 62);
    BTN.pass = { x: W - r * 3.2, y: H - r * 1.35, r };
    BTN.spike = { x: W - r * 1.3, y: H - r * 2.55, r: r * 1.08 };
    const portrait = H > W * 1.05, sh = Math.max(44, Math.min(62, H * 0.075));
    BTN.mute = portrait ? { x: W - 30, y: 10 + sh + 30, r: 20 } : { x: W - 30, y: 30, r: 20 };
    BTN.chat = portrait ? { x: W - 80, y: 10 + sh + 30, r: 20 } : { x: W - 80, y: 30, r: 20 };
  }
  const inBtn = (b, x, y) => Math.hypot(x - b.x, y - b.y) < b.r * 1.15;
  cv.addEventListener('pointerdown', (e) => {
    const x = e.clientX, y = e.clientY;
    if (G.mode !== 'play') return;
    if (inBtn(BTN.mute, x, y)) { SFX.toggle(); return; }
    if (inBtn(BTN.chat, x, y)) { openChat(); return; }
    if (!isTouch && e.pointerType === 'mouse') return;
    if (inBtn(BTN.spike, x, y)) { press('spike'); padSpike = 0.15; return; }
    if (inBtn(BTN.pass, x, y)) { press('pass'); padPass = 0.15; return; }
    if (x < DR.CAM.W * 0.55 && joy.id === null) { joy.id = e.pointerId; joy.ox = x; joy.oy = y; joy.x = x; joy.y = y; joy.on = true; }
  });
  cv.addEventListener('pointermove', (e) => { if (e.pointerId === joy.id) { joy.x = e.clientX; joy.y = e.clientY; } });
  const endJoy = (e) => { if (e.pointerId === joy.id) { joy.id = null; joy.on = false; } };
  cv.addEventListener('pointerup', endJoy); cv.addEventListener('pointercancel', endJoy);

  function inputVec() {
    let mx = 0, mz = 0;
    if (keys.ArrowLeft || keys.KeyA) mx -= 1; if (keys.ArrowRight || keys.KeyD) mx += 1;
    if (keys.ArrowUp || keys.KeyW) mz -= 1; if (keys.ArrowDown || keys.KeyS) mz += 1;
    if (joy.on) { const R = BTN.pass.r * 1.3, dx = (joy.x - joy.ox) / R, dy = (joy.y - joy.oy) / R, l = Math.hypot(dx, dy); if (l > 0.15) { mx = dx / Math.max(1, l); mz = dy / Math.max(1, l); } }
    const l = Math.hypot(mx, mz); if (l > 1) { mx /= l; mz /= l; }
    return { mx, mz };
  }

  // ---------- kurulum ----------
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = window.innerWidth, H = window.innerHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    DR.fit(W, H, isTouch); layoutButtons();
  }
  window.addEventListener('resize', resize); resize();

  function resetMatch() {
    G.score = [0, 0]; G.serveTeam = Math.random() < 0.5 ? 0 : 1; G.serverIdx = [0, 0]; G.stats = { spikes: 0, aces: 0, blocks: 0 };
    newServe();
  }
  function newServe() {
    G.phase = 'serve'; G.timer = 0; G.touches = [0, 0]; G.lastTeam = -1; G.lastHitter = -1; G.rally = 0;
    const st = G.serveTeam, srv = st * 2 + G.serverIdx[st];
    players.forEach(p => {
      const s = sgn(p.team), mate = p.id % 2;
      p.y = 0; p.vy = 0; p.wantPass = 0; p.wantSpike = 0; p.pose = 'ready'; p.mood = '';
      if (p.team === st) {
        if (p.id === srv) { p.x = mate ? 1.6 : -1.6; p.z = s * 8.45; }
        else { p.x = mate ? 1.8 : -1.8; p.z = s * 2.6; }
      } else { p.x = mate ? 1.9 : -1.9; p.z = s * 5.6; }
      p.tx = p.x; p.tz = p.z;
    });
    ball.live = false; ball.held = srv; holdBall();
  }
  function holdBall() { const p = players[ball.held]; ball.x = p.x + 0.25; ball.z = p.z - sgn(p.team) * 0.2; ball.y = 1.25 + p.y; ball.vx = ball.vy = ball.vz = 0; }

  // ---------- vuruşlar ----------
  function launchApex(tx, tz, apex) {
    const y0 = ball.y; apex = Math.max(apex, y0 + 0.6);
    const vy = Math.sqrt(2 * GRAV * (apex - y0)), t1 = vy / GRAV, t2 = Math.sqrt(2 * Math.max(0.05, apex - 0.9) / GRAV), T = t1 + t2;
    ball.vx = (tx - ball.x) / T; ball.vz = (tz - ball.z) / T; ball.vy = vy;
  }
  function launchFast(tx, tz, speed) {
    const dx = tx - ball.x, dz = tz - ball.z, dist = Math.hypot(dx, dz);
    let T = Math.max(0.25, dist / speed);
    for (let k = 0; k < 10; k++) {
      const vy = (BR - ball.y + 0.5 * GRAV * T * T) / T, vz = dz / T;
      if (Math.abs(vz) < 1e-3 || (ball.z > 0) === (tz > 0)) { ball.vx = dx / T; ball.vz = vz; ball.vy = vy; return; }
      const tc = -ball.z / vz, yc = ball.y + vy * tc - 0.5 * GRAV * tc * tc;
      if (tc > 0 && yc > COURT.netH + 0.22) { ball.vx = dx / T; ball.vz = vz; ball.vy = vy; return; }
      T *= 1.12;
    }
    launchApex(tx, tz, 4.2);
  }
  // rakiplerden en uzak boş nokta
  function openSpot(team, deepMin, deepMax, wide, rnd) {
    const o = 1 - team, s = sgn(team), opp = [players[o * 2], players[o * 2 + 1]];
    let best = null, bs = -1e9;
    for (let i = 0; i < 24; i++) {
      const x = rand(-wide, wide), z = -s * rand(deepMin, deepMax);
      let d = Math.min(...opp.map(q => Math.hypot(q.x + q.vx * 0.3 - x, q.z + q.vz * 0.3 - z)));
      d += Math.random() * (rnd || 0.8);
      if (d > bs) { bs = d; best = { x, z }; }
    }
    return best;
  }
  function hit(p, kind, weak) {
    const t = p.team, s = sgn(t), mate = players[p.id ^ 1];
    G.lastKind = kind + (weak ? '-weak' : ''); G.hitN = (G.hitN || 0) + 1;
    if (G.lastTeam !== t) G.touches[t] = 0;
    G.touches[t]++; G.lastTeam = t; G.lastHitter = p.id; p.hitCd = 0.32; p.wantPass = 0; p.wantSpike = 0;
    G.rally++;
    if (G.touches[t] > 3) { pointTo(1 - t, 'FOUR TOUCHES'); return; }
    const d = Math.hypot(ball.x - p.x, ball.z - p.z);
    ball.live = true;
    if (kind === 'spike') {
      const bot = p.ctrl === 'bot';
      let tgt = openSpot(t, 1.6, 7.4, 3.5, bot ? 2.2 : 0.6);
      if (bot && Math.random() < 0.3) { const q = players[(1 - t) * 2 + ((Math.random() * 2) | 0)]; tgt = { x: q.x + randn() * 1.2, z: q.z + randn() * 1.0 }; }   // bazen savunmacıya: kurtarılabilir
      let ex = randn() * 0.35, ez = randn() * 0.35;
      if (bot && Math.random() < 0.09) { ex += (Math.random() < 0.5 ? -1 : 1) * rand(0.6, 1.4); ez -= s * rand(0.3, 1.2); }          // aut
      const spd = (bot ? rand(10.5, 13) : rand(14, 17)) - d * 2;
      launchFast(tgt.x + ex, tgt.z + ez, spd);
      if (bot && Math.random() < 0.05) ball.vy -= 2.2;                                                   // fileye
      p.pose = 'spike'; p.poseT = 0; G.netShake = 0; fx('spike'); G.stats.spikes += p.team === 0 ? 1 : 0;
      p.spikeFlash = 0.35;
      return;
    }
    const n = G.touches[t];
    let tx, tz, apex;
    if (n === 1) { tx = clamp(mate.x * 0.55, -2.4, 2.4); tz = s * 1.9; apex = 4.7; }
    else if (n === 2) { tx = clamp(mate.x, -3.1, 3.1); tz = s * 1.05; apex = 4.35; }
    else { const o = openSpot(t, 2.5, 7.0, 3.3, 1.5); tx = o.x; tz = o.z; apex = 5.0; }
    const err = (weak ? 1.3 : 0.18) + d * 0.35 + (p.ctrl === 'bot' ? 0.05 : 0);
    tx += randn() * err; tz += randn() * err * 0.7;
    if (n < 3) tz = s * clamp(tz * s, 0.5, 7.5);
    launchApex(tx, tz, apex + randn() * (weak ? 0.6 : 0.15));
    p.pose = n === 2 ? 'set' : 'bump'; p.poseT = 0;
    fx(n === 2 ? 'set' : 'bump');
  }
  function serve(p, jump) {
    const t = p.team, s = sgn(t);
    G.hitN = (G.hitN || 0) + 1; G.lastKind = 'serve';
    ball.held = -1; ball.live = true; G.lastTeam = t; G.lastHitter = p.id; G.touches = [0, 0]; G.touches[t] = 0; G.phase = 'rally';
    ball.y = jump ? 2.9 : 2.3; ball.x = p.x; ball.z = p.z - s * 0.3;
    const tgt = openSpot(t, jump ? 3 : 2.5, 7.4, 3.4, 2.5);
    if (p.ctrl === 'bot' && Math.random() < 0.07) { tgt.x += (Math.random() < 0.5 ? -1 : 1) * rand(0.8, 1.6); tgt.z -= s * rand(0.5, 1.5); }
    if (jump) launchFast(tgt.x, tgt.z, p.ctrl === 'bot' ? rand(12, 14) : rand(14, 16.5)); else launchApex(tgt.x, tgt.z, rand(4.6, 5.4));
    G.touches[t] = 1; G.lastTeam = t;       // servis bir dokunuş: aynı takım tekrar oynayamaz (karşıya geçmeli)
    G.touches[t] = 3;
    p.pose = jump ? 'spike' : 'serve'; p.poseT = 0; fx('serve'); p.hitCd = 0.4;
  }

  // ---------- sayı ----------
  G.log = [];
  function pointTo(team, why) {
    if (G.phase !== 'rally') return;
    G.log.push({ w: team, why: why || '', rally: G.rally, last: G.lastKind || '', lt: G.lastTeam, x: +ball.x.toFixed(1), z: +ball.z.toFixed(1) });
    G.score[team]++; G.phase = 'point'; G.timer = 0; ball.live = false;
    G.msg = team === 0 ? 'POINT!' : 'THEIR POINT'; G.sub = why || ''; G.msgT = 0;
    fx(team === 0 ? 'cheerBig' : 'aww');
    players.forEach(p => { p.mood = p.team === team ? 'happy' : 'sad'; if (p.team === team) { p.pose = 'cheer'; p.poseT = 0; } });
    if (G.serveTeam !== team) { G.serveTeam = team; G.serverIdx[team] ^= 1; }
    botTalk(team === 0 ? 'won' : 'lost', why);
    const [a, b] = G.score;
    if ((a >= WIN || b >= WIN) && Math.abs(a - b) >= 2) { G.over = true; }
  }

  // ---------- fizik ----------
  function stepBall(dt) {
    if (ball.held >= 0) { holdBall(); return; }
    if (!ball.live && G.phase !== 'point') return;
    const pz = ball.z;
    ball.vy -= GRAV * dt; ball.x += ball.vx * dt; ball.y += ball.vy * dt; ball.z += ball.vz * dt;
    ball.spin += (Math.abs(ball.vx) + Math.abs(ball.vz)) * dt * 0.9;
    // file
    if (ball.live && (pz > 0) !== (ball.z > 0)) {
      const into = ball.z > 0 ? 0 : 1;
      if (Math.abs(ball.x) < COURT.hw + 0.5 && ball.y < COURT.netH + BR) {
        ball.z = pz > 0 ? 0.14 : -0.14; ball.vz *= -0.25; ball.vx *= 0.5; ball.vy = Math.min(ball.vy, 0.5); G.netShake = 1; fx('net');
      } else {
        // blok
        let blocked = false;
        for (const q of players) {
          if (q.team !== into || q.y < 0.2) continue;
          if (Math.abs(q.x - ball.x) < 0.75 && Math.abs(q.z) < 1.25 && ball.y > q.y + 1.55 && ball.y < q.y + 2.75) {
            ball.z = pz > 0 ? 0.2 : -0.2; ball.vz = -ball.vz * 0.4; ball.vy = -1.2; ball.vx = ball.vx * 0.3 + randn();
            G.lastTeam = into; G.lastHitter = q.id; G.touches[into] = 0; G.touches[1 - into] = 0;
            q.pose = 'block'; q.poseT = 0; fx('block'); if (q.team === 0) G.stats.blocks++;
            blocked = true; botTalk('block', q); break;
          }
        }
        if (!blocked) { G.touches[into] = 0; G.crossT = G.time; }
      }
    }
    // yer
    if (ball.y <= BR) {
      ball.y = BR;
      if (ball.live && G.phase === 'rally') {
        const inside = Math.abs(ball.x) <= COURT.hw + BR && Math.abs(ball.z) <= COURT.hl + BR;
        const side = ball.z > 0 ? 0 : 1;
        fx('sand'); G.landMark = { x: ball.x, z: ball.z, t: 0, inside };
        if (inside) pointTo(1 - side, side === G.lastTeam ? '' : (G.rally <= 1 ? 'ACE!' : ''));
        else pointTo(1 - (G.lastTeam < 0 ? G.serveTeam : G.lastTeam), 'OUT');
      }
      ball.vy = Math.abs(ball.vy) * 0.25; ball.vx *= 0.5; ball.vz *= 0.5;
      if (Math.abs(ball.vy) < 0.4) ball.vy = 0;
    }
  }

  function moveTowards(p, tx, tz, speed, dt) {
    const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
    const want = d > 0.05 ? Math.min(speed, d * 7) : 0;
    const wx = d > 0.001 ? dx / d * want : 0, wz = d > 0.001 ? dz / d * want : 0;
    const acc = 30 * dt; p.vx += clamp(wx - p.vx, -acc, acc); p.vz += clamp(wz - p.vz, -acc, acc);
  }
  function stepPlayer(p, dt) {
    const s = sgn(p.team);
    if (p.ctrl === 'local' || (p.ctrl === 'remote' && false)) {
      let iv = inputVec(); const sp = 6.6;
      if (Math.abs(iv.mx) + Math.abs(iv.mz) < 0.05) { const at = assistTarget(p); if (at) { const dx = at.x - p.x, dz = at.z - p.z, d = Math.hypot(dx, dz); if (d > 0.12) iv = { mx: dx / d * Math.min(1, d * 1.6) * 0.92, mz: dz / d * Math.min(1, d * 1.6) * 0.92 }; } }
      const acc = 40 * dt; p.vx += clamp(iv.mx * sp - p.vx, -acc, acc); p.vz += clamp(iv.mz * sp - p.vz, -acc, acc);
      if (p.autoJumpT > 0) { p.autoJumpT -= dt; if (p.autoJumpT <= 0 && p.y <= 0.001) { p.vy = JUMP_V; p.pose = 'jump'; p.poseT = 0; p.jumpLock = 0.5; if (G.net === 'guest') NET.send({ t: 'ev', k: 'spike' }); } }
      if (p.wantSpike > 0 && !(p.autoJumpT > 0) && p.y <= 0.001 && p.jumpLock <= 0 && !(G.phase === 'serve' && ball.held === p.id)) { p.vy = JUMP_V; p.pose = 'jump'; p.poseT = 0; p.jumpLock = 0.5; }
    }
    if (p.ctrl !== 'remote') {
      p.x += p.vx * dt; p.z += p.vz * dt;
      // kendi sahası
      p.x = clamp(p.x, -6.5, 6.5); p.z = s > 0 ? clamp(p.z, 0.35, 10.5) : clamp(p.z, -10.5, -0.35);
      if (p.vy !== 0 || p.y > 0) { p.vy -= GRAV * 1.15 * dt; p.y += p.vy * dt; if (p.y <= 0) { p.y = 0; p.vy = 0; if (p.pose === 'jump' || p.pose === 'spike' || p.pose === 'block') { p.pose = 'ready'; } } }
    }
    p.jumpLock = (p.jumpLock || 0) - dt;
    const spd = Math.hypot(p.vx, p.vz);
    p.anim += spd * dt * 2.6;
    p.poseT += dt;
    if (p.y <= 0 && ['bump', 'set', 'serve', 'cheer'].includes(p.pose) && p.poseT > (p.pose === 'cheer' ? 1.6 : 0.4)) p.pose = 'ready';
    if (p.y <= 0 && (p.pose === 'ready' || p.pose === 'run')) p.pose = spd > 0.8 ? 'run' : 'ready';
    if (Math.abs(p.vx) > 0.3) p.face = p.vx > 0 ? 1 : -1;
    p.wantPass = Math.max(0, p.wantPass - dt); p.wantSpike = Math.max(0, p.wantSpike - dt); p.hitCd = Math.max(0, p.hitCd - dt);
    if (p.bubble) { p.bubble.t -= dt; if (p.bubble.t <= 0) p.bubble = null; }
    if (p.spikeFlash) p.spikeFlash = Math.max(0, p.spikeFlash - dt);
  }

  // topa vurabilir mi
  function tryHit(p) {
    if (!ball.live || G.phase !== 'rally' || p.hitCd > 0) return;
    const s = sgn(p.team);
    if (ball.z * s < -0.25) return;                    // top karşı tarafta
    if (G.lastTeam === p.team && G.lastHitter === p.id && G.touches[p.team] < 3 && G.rally > 0 && p.ctrl === 'bot') return;
    const d = Math.hypot(ball.x - p.x, ball.z - p.z);
    const handTop = p.y + 2.25;
    const human = p.ctrl !== 'bot', reach = human ? 1.45 : REACH;
    if (p.wantSpike > 0 && p.y > 0.2 && d < reach * 1.15 && ball.y > p.y + 1.45 && ball.y < p.y + 3.1 && G.touches[p.team] < 3 + (G.lastTeam !== p.team ? 1 : 0)) { hit(p, 'spike'); return; }
    if (p.wantPass > 0 && d < reach && ball.y > 0.15 && ball.y < handTop) { hit(p, 'pass'); return; }
    if (p.wantPass > 0 && d < (human ? 2.0 : 1.65) && ball.y > 0.12 && ball.y < 1.1 && ball.vy < 0) { hit(p, 'pass', d > (human ? 1.6 : 1.2)); p.pose = 'bump'; return; }   // uzanıp kurtar
    // otomatik karşılama (insan basmazsa, top üstüne gelirse zayıf vuruş)
    if (human && d < (Math.hypot(ball.vx, ball.vz) > 9 ? 0.7 : 1.0) && ball.y < 1.5 && ball.y > 0.25 && ball.vy < 0) hit(p, 'pass', d > 0.6);
  }

  // ---------- tahmin ----------
  function predict(yc) {
    // top yc yüksekliğine inerken nerede olur
    if (ball.held >= 0) return null;
    const a = 0.5 * GRAV, b = -ball.vy, c = yc - ball.y;      // y(t)=y+vy t - a t^2 = yc
    const disc = ball.vy * ball.vy + 2 * GRAV * (ball.y - yc);
    if (disc < 0) return null;
    const t = (ball.vy + Math.sqrt(disc)) / GRAV;
    if (t < 0) return null;
    return { x: ball.x + ball.vx * t, z: ball.z + ball.vz * t, t };
  }
  G.predict = predict;
  // yardımcı koşu: joystick boşken insan oyuncuyu topa yönelt (alıcıysa ya da pas ona geldiyse)
  function assistTarget(p) {
    if (G.phase !== 'rally' || !ball.live || ball.held >= 0) return null;
    const s = sgn(p.team), mate = players[p.id ^ 1];
    const ph = setForMe(p); if (ph) return { x: ph.x, z: ph.z + s * 0.2 };
    const pr = predict(0.95); if (!pr || pr.z * s < 0.2) return null;
    const pl = predict(BR); if (pl && (Math.abs(pl.x) > COURT.hw + 0.6 || Math.abs(pl.z) > COURT.hl + 0.6)) return null;   // aut: bırak
    if (G.lastTeam === p.team && G.lastHitter === p.id && G.touches[p.team] < 3) return null;   // az önce ben vurdum
    const dm = Math.hypot(mate.x - pr.x, mate.z - pr.z), dp = Math.hypot(p.x - pr.x, p.z - pr.z);
    if (dp <= dm + 0.6) return { x: pr.x, z: pr.z + s * 0.3 };
    return null;
  }

  // ---------- yapay zekâ ----------
  function teamAI(t, dt) {
    const s = sgn(t), A = players[t * 2], B = players[t * 2 + 1], ps = [A, B];
    const opp = [players[(1 - t) * 2], players[(1 - t) * 2 + 1]];
    const skill = t === 1 ? 0.92 : 0.9;
    const bots = ps.filter(p => p.ctrl === 'bot');
    if (!bots.length) return;
    const go = (p, x, z) => { p.tx = x; p.tz = z; };
    if (G.phase === 'serve') {
      ps.forEach(p => { if (ball.held !== p.id) go(p, p.x, p.z); });
      const srv = players[ball.held];
      if (srv && srv.team === t && srv.ctrl === 'bot') { G.timer > 1.3 && serve(srv, Math.random() < 0.45); }
      return;
    }
    if (G.phase !== 'rally') { ps.forEach(p => go(p, p.x, p.z)); return; }
    const pr = predict(0.95), prHigh = predict(2.85);
    let incoming = pr && pr.z * s > -0.1 && G.lastTeam !== t;
    // belirgin aut: çoğu zaman bırak (yere düşeceği yere bak)
    if (incoming) {
      const pl = predict(BR), outBy = pl ? Math.max(Math.abs(pl.x) - COURT.hw, Math.abs(pl.z) - COURT.hl) : -1;
      if (G.outBall !== G.hitN) { G.outBall = G.hitN; G.outCall = outBy > 0.25 ? Math.random() < 0.85 : (outBy > 0 ? Math.random() < 0.4 : false); }
      if (G.outCall) incoming = false;
    }
    const ours = G.lastTeam === t && ball.z * s > -0.3;
    const n = G.touches[t];
    if (incoming || (ours && n >= 1)) {
      let receiver, other;
      if (incoming) {
        const da = Math.hypot(A.x - pr.x, A.z - pr.z), db = Math.hypot(B.x - pr.x, B.z - pr.z);
        // insan yakınsa o alır; bot ancak insan çok uzaksa karışır
        const human = ps.find(p => p.ctrl !== 'bot');
        if (human) { const dh = Math.hypot(human.x - pr.x, human.z - pr.z), bot = ps.find(p => p.ctrl === 'bot'), dbt = Math.hypot(bot.x - pr.x, bot.z - pr.z); receiver = (dh < dbt + 1.0 && dh < 2.6 + pr.t * 5) ? human : bot; }
        else receiver = da <= db ? A : B;
        other = receiver === A ? B : A;
        if (receiver.ctrl === 'bot') { go(receiver, pr.x - s * 0.05 + receiver.react, pr.z + s * 0.35); botHit(receiver, skill); }
        if (other.ctrl === 'bot') go(other, clamp(-receiver.x * 0.3, -2, 2), s * 1.9);
      } else if (n === 1) {
        // pas veren: son vuranın arkadaşı
        const setter = players[G.lastHitter ^ 1], hitter = players[G.lastHitter];
        if (setter.ctrl === 'bot' && pr) { go(setter, pr.x, pr.z + s * 0.25); botHit(setter, skill); }
        if (hitter.ctrl === 'bot') go(hitter, clamp(hitter.x, -3, 3) * 0.8 + (hitter.x >= 0 ? 0.6 : -0.6), s * 3.4);
      } else if (n === 2) {
        const attacker = players[G.lastHitter ^ 1], setter = players[G.lastHitter];
        if (attacker.ctrl === 'bot') {
          if (prHigh && prHigh.t > 0) {
            const tx = prHigh.x, tz = prHigh.z + s * 0.25;
            const dd = Math.hypot(attacker.x - tx, attacker.z - tz);
            go(attacker, tx, tz);
            const jumpT = 0.43 + (attacker.jitter || 0);
            if (attacker.y <= 0 && prHigh.t < jumpT && dd < 1.4 && tz * s < 4.5) { attacker.vy = JUMP_V; attacker.pose = 'jump'; attacker.poseT = 0; attacker.wantSpike = 0.9; attacker.jitter = randn() * 0.06 * (1 - skill) * 6; }
            if (attacker.y > 0.2) attacker.wantSpike = 0.5;
          }
          if (pr) { const dd = Math.hypot(attacker.x - pr.x, attacker.z - pr.z); if (!prHigh || prHigh.t < 0.05 || pr.z * s > 4.5) { go(attacker, pr.x, pr.z + s * 0.3); botHit(attacker, skill); } }
        }
        if (setter.ctrl === 'bot') go(setter, clamp(-attacker.x * 0.5, -2.5, 2.5), s * 4.2);
      } else if (n >= 3) {
        ps.forEach(p => { if (p.ctrl === 'bot') go(p, p.id % 2 ? 1.9 : -1.9, s * 5); });
      }
    } else {
      // savunma: rakip hücumda
      const on = 1 - t, on2 = G.touches[on];
      const atk = (G.lastTeam === on && on2 === 2) ? players[G.lastHitter ^ 1] : null;
      if (atk) {
        const blocker = Math.abs(A.x - atk.x) < Math.abs(B.x - atk.x) ? A : B, back = blocker === A ? B : A;
        if (blocker.ctrl === 'bot') {
          go(blocker, clamp(atk.x, -3.5, 3.5), s * 0.75);
          if (blocker.y <= 0 && atk.y > 0.35 && atk.vy < 2.4 && Math.abs(atk.z) < 3.5 && Math.random() < skill * 0.9) { blocker.vy = JUMP_V * 0.95; blocker.pose = 'block'; blocker.poseT = 0; }
        }
        if (back.ctrl === 'bot') go(back, clamp(-atk.x * 0.5, -2.8, 2.8), s * 5.6);
      } else {
        ps.forEach(p => { if (p.ctrl === 'bot') go(p, p.id % 2 ? 1.9 : -1.9, s * 4.8); });
      }
    }
  }
  function botHit(p, skill) {
    const d = Math.hypot(ball.x - p.x, ball.z - p.z), fast = Math.hypot(ball.vx, ball.vz) > 8;
    if (d < REACH * 0.95 && ball.y < 2.1 && ball.vy < 1.5 && ball.y > 0.25) {
      if (Math.random() < 0.985 - (1 - skill) * 0.25) p.wantPass = 0.1;
    } else if (fast && d < 1.6 && ball.y < 1.0 && ball.vy < 0 && !p.digTry) {
      const fromHuman = players[G.lastHitter] && players[G.lastHitter].ctrl !== 'bot';
      p.digTry = 1; if (Math.random() < (fromHuman ? 0.3 : 0.38) + skill * 0.2) p.wantPass = 0.1;      // smaç kurtarma denemesi (insanın smacı daha zor)
    }
    if (ball.y > 1.5) p.digTry = 0;
  }
  function stepBots(dt) {
    if (G.net === 'guest') return;
    teamAI(0, dt); teamAI(1, dt);
    players.forEach(p => {
      if (p.ctrl !== 'bot') return;
      const sp = p.team === 1 ? 6.2 : 6.0;
      // tepki gecikmesi: hedef yumuşak takip
      p.sx = p.sx === undefined ? p.tx : p.sx + (p.tx - p.sx) * Math.min(1, dt * 9);
      p.sz = p.sz === undefined ? p.tz : p.sz + (p.tz - p.sz) * Math.min(1, dt * 9);
      moveTowards(p, p.sx, p.sz, sp, dt);
    });
  }

  // ---------- sohbet ----------
  const chatLog = $('chatLog'), chatForm = $('chatForm'), chatIn = $('chatIn'), emotes = $('emotes');
  ['👍', '😂', '🔥', '😅', 'Nice!', 'Mine!', 'GG'].forEach(t => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.onclick = () => { sendChat(t); }; emotes.appendChild(b); });
  function openChat() { chatForm.classList.remove('hide'); emotes.classList.remove('hide'); setTimeout(() => chatIn.focus(), 30); }
  function closeChat() { chatForm.classList.add('hide'); emotes.classList.add('hide'); chatIn.blur(); }
  chatForm.addEventListener('submit', (e) => { e.preventDefault(); const t = chatIn.value.trim(); if (t) sendChat(t); chatIn.value = ''; closeChat(); });
  function addLog(name, text, cls) {
    const d = document.createElement('div'); d.className = 'msg ' + (cls || '');
    if (name) { const b = document.createElement('b'); b.textContent = name + ': '; d.appendChild(b); }
    d.appendChild(document.createTextNode(text)); chatLog.appendChild(d);
    while (chatLog.children.length > 7) chatLog.removeChild(chatLog.firstChild);
    setTimeout(() => { d.style.transition = 'opacity 1s'; d.style.opacity = '0.0'; setTimeout(() => d.remove(), 1000); }, 14000);
  }
  function say(p, text) { p.bubble = { text, t: 3.6 }; addLog(p.name, text, p.team === 0 ? 'us' : ''); }
  function sendChat(text) {
    text = text.slice(0, 80); const p = me(); say(p, text); SFX.chat();
    if (G.net !== 'solo') NET.send({ t: 'chat', text });
    else botReply(text);
  }
  const R = (a) => a[(Math.random() * a.length) | 0];
  function botReply(text) {
    const mate = players[G.me ^ 1]; if (mate.ctrl !== 'bot') return;
    const t = text.toLowerCase(); let r = null;
    if (/^(hi|hey|hello|selam|merhaba|sa\b|yo)/.test(t)) r = R(['hey! let\'s win this 🏐', 'hi! you take left, I go right 😎', 'selam! ready?']);
    else if (/(nice|good|great|güzel|helal|süper|wow|🔥|👍)/.test(t)) r = R(['thanks! 😄', 'teamwork!', 'we\'re on fire 🔥']);
    else if (/(sorry|my bad|pardon|kusura|😅)/.test(t)) r = R(['no worries!', 'next one is ours', 'happens 😅']);
    else if (/(mine|benim)/.test(t)) r = R(['ok it\'s yours!', 'go go go!']);
    else if (/(gg|good game)/.test(t)) r = R(['gg!', 'gg wp 🙌']);
    else if (/\?/.test(t)) r = R(['hmm, maybe!', 'no idea 😂 just spike it', 'sure!']);
    else if (Math.random() < 0.6) r = R(['😂', 'haha', 'let\'s go!', 'focus! 👀', 'lol']);
    if (r) setTimeout(() => say(mate, r), 700 + Math.random() * 900);
  }
  let lastTalk = 0;
  function botTalk(ev, info) {
    if (G.net === 'guest' || G.mode !== 'play') return;
    const now = G.time; if (now - lastTalk < 2.5) return;
    const mate = players[G.me ^ 1], o = players[2 + ((Math.random() * 2) | 0)];
    let line = null, who = null;
    if (ev === 'won') { if (mate.ctrl === 'bot' && Math.random() < 0.4) { who = mate; line = R(['nice!! 🙌', 'yesss', 'that\'s how we do it 😎', 'great job!']); } else if (Math.random() < 0.25) { who = o; line = R(['lucky one 😤', 'hmm', 'ok ok']); } }
    else if (ev === 'lost') { if (Math.random() < 0.35) { who = o; line = R(['too easy 😎', 'boom!', 'try again 😏', 'ha!']); } else if (mate.ctrl === 'bot' && Math.random() < 0.3) { who = mate; line = R(['my bad 😅', 'we got the next one', 'unlucky!']); } }
    else if (ev === 'block' && info && info.team === 0 && mate.ctrl === 'bot' && info !== mate) { who = mate; line = 'WHAT A BLOCK 🧱'; }
    else if (ev === 'spike' && mate.ctrl === 'bot') { who = mate; line = R(['what a spike! 🔥', 'BOOM 💥']); }
    if (who && line) { lastTalk = now; const msg = { name: who.name, text: line, who: who.id }; setTimeout(() => say(who, line), 400); if (G.net === 'host') NET.send({ t: 'chatAs', who: who.id, text: line }); }
  }

  // ---------- efektler ----------
  function fx(name) { G.fx.push(name); playFx(name); if (name === 'spike') { const p = players[G.lastHitter]; if (p && p.team === 0 && p.ctrl !== 'bot') setTimeout(() => botTalk('spike'), 600); } }
  function playFx(n) {
    if (G.mode !== 'play') return;
    if (n === 'bump') SFX.bump(); else if (n === 'set') SFX.set(); else if (n === 'spike') SFX.spike(); else if (n === 'serve') SFX.serve();
    else if (n === 'net') SFX.net(); else if (n === 'block') SFX.block(); else if (n === 'sand') SFX.sand();
    else if (n === 'cheerBig') { SFX.whistle(); SFX.cheer(true); } else if (n === 'aww') { SFX.whistle(); SFX.aww(); }
  }

  // ---------- çevrim içi ----------
  let snapT = 0, inT = 0, lastSnap = null;
  function packState() {
    return {
      t: 'st', b: [ball.x, ball.y, ball.z, ball.vx, ball.vy, ball.vz, ball.live ? 1 : 0, ball.held],
      p: players.map(p => [+p.x.toFixed(3), +p.z.toFixed(3), +p.y.toFixed(3), p.pose, +p.poseT.toFixed(2), +p.anim.toFixed(2), p.face, p.mood, +p.vx.toFixed(2), +p.vz.toFixed(2)]),
      sc: G.score, ph: G.phase, tm: G.timer, st: G.serveTeam, tc: G.touches, lt: G.lastTeam, lh: G.lastHitter, msg: G.msg, sub: G.sub, msgT: G.msgT, fx: G.fx.splice(0), ov: G.over ? 1 : 0, ns: G.netShake
    };
  }
  function applyState(m) {
    const b = m.b; ball.x = b[0]; ball.y = b[1]; ball.z = b[2]; ball.vx = b[3]; ball.vy = b[4]; ball.vz = b[5]; ball.live = !!b[6]; ball.held = b[7];
    m.p.forEach((a, i) => {
      if (i === G.me) return; const p = players[i];
      p.nx = a[0]; p.nz = a[1]; p.y = a[2]; p.pose = a[3]; p.poseT = a[4]; p.anim = a[5]; p.face = a[6]; p.mood = a[7]; p.vx = a[8]; p.vz = a[9];
      if (p.x === undefined || Math.hypot(p.x - p.nx, p.z - p.nz) > 3) { p.x = p.nx; p.z = p.nz; }
    });
    const mp = players[G.me], a = m.p[G.me]; if (m.ph === 'serve' && G.phase !== 'serve') { mp.x = a[0]; mp.z = a[1]; }
    if (m.ph === 'serve' && ball.held === G.me && G.phase === 'serve') { /* misafir servis atacak: yerini koru */ }
    if (a && (m.ph === 'point' || m.ph === 'serve')) { mp.mood = a[7]; if (a[3] === 'cheer') { mp.pose = 'cheer'; } }
    G.score = m.sc; G.phase = m.ph; G.timer = m.tm; G.serveTeam = m.st; G.touches = m.tc; G.lastTeam = m.lt; G.lastHitter = m.lh; G.msg = m.msg; G.sub = m.sub; G.msgT = m.msgT; G.netShake = m.ns;
    m.fx.forEach(playFx);
    if (m.ov && !G.over) { G.over = true; showOver(); }
    if (!m.ov && G.over) { G.over = false; hidePanels(); }
  }
  NET.on('msg', (m) => {
    G.peerSeen = performance.now();
    if (m.t === 'st' && G.net === 'guest') { applyState(m); lastSnap = performance.now(); }
    else if (m.t === 'in' && G.net === 'host') {
      const p = players[1]; p.x = clamp(m.x, -6.5, 6.5); p.z = clamp(m.z, 0.35, 10.5); p.y = Math.max(0, m.y); p.vx = m.vx; p.vz = m.vz; p.face = m.f;
      if (m.pose && ['bump', 'jump', 'spike', 'set'].includes(m.pose) && p.pose !== m.pose && p.poseT > 0.2) { }
    }
    else if (m.t === 'ev' && G.net === 'host') { const p = players[1]; if (m.k === 'pass') { p.wantPass = 0.3; p.pose = 'bump'; p.poseT = 0; } else { p.wantSpike = 0.45; } }
    else if (m.t === 'chat') { const p = players[G.me === 0 ? 1 : 0]; say(p, String(m.text).slice(0, 80)); SFX.chat(); }
    else if (m.t === 'chatAs' && G.net === 'guest') { say(players[m.who], m.text); }
    else if (m.t === 'again' && G.net === 'host') { startMatch(); }
    else if (m.t === 'name') { const p = players[G.me === 0 ? 1 : 0]; p.name = String(m.name).slice(0, 14) || 'Mate'; }
  });
  function peerLeft() {
    if (G.mode !== 'play' || G.net === 'solo') return;
    addLog('', 'Your teammate left — a bot takes over.', 'sys');
    if (G.net === 'host') { players[1].ctrl = 'bot'; players[1].name = BOT_NAMES.mate; }
    else {   // misafir: son durumdan devam, simülasyonu o üstlenir
      players.forEach(p => { if (p.id !== G.me) { p.ctrl = 'bot'; if (p.nx !== undefined) { p.x = p.nx; p.z = p.nz; } } });
      players[0].name = BOT_NAMES.mate;
      if (G.phase === 'over') showOver();
    }
    G.net = 'solo'; NET.close();
  }
  NET.on('left', peerLeft);
  NET.on('closed', () => { if (G.mode === 'play' && G.net !== 'solo') peerLeft(); });
  // nabız: arka planda da çalışır; 8 sn ses yoksa arkadaş gitti say
  G.peerSeen = 0;
  setInterval(() => {
    if (G.mode !== 'play' || G.net === 'solo') return;
    NET.send({ t: 'ping' });
    if (G.peerSeen && performance.now() - G.peerSeen > 8000) peerLeft();
  }, 2000);
  function netTick(dt) {
    if (G.net === 'host') { snapT += dt; if (snapT >= 0.05) { snapT = 0; NET.send(packState()); } }
    if (G.net === 'guest') { inT += dt; if (inT >= 0.033) { inT = 0; const p = me(); NET.send({ t: 'in', x: +p.x.toFixed(3), z: +p.z.toFixed(3), y: +p.y.toFixed(3), vx: +p.vx.toFixed(2), vz: +p.vz.toFixed(2), f: p.face }); } }
  }

  // ---------- ana döngü ----------
  let last = performance.now(), acc = 0;
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (G.mode === 'play' && !G.paused) {
      acc += dt; const st = 1 / 120;
      while (acc >= st) { step(st); acc -= st; }
      netTick(dt);
    }
    render(dt);
    requestAnimationFrame(frame);
  }
  function step(dt) {
    G.time += dt; G.timer += dt; G.msgT += dt; G.netShake = Math.max(0, G.netShake - dt * 3);
    padPass = Math.max(0, padPass - dt); padSpike = Math.max(0, padSpike - dt);
    if (G.landMark) G.landMark.t += dt;
    if (G.net === 'guest') {
      // misafir: kendi oyuncusu + top tahmini (ara karelerde fizik)
      stepPlayer(me(), dt);
      players.forEach(p => { if (p.id !== G.me && p.nx !== undefined) { p.x += (p.nx - p.x) * Math.min(1, dt * 14); p.z += (p.nz - p.z) * Math.min(1, dt * 14); } });
      if (ball.held < 0 && ball.live) { ball.vy -= GRAV * dt; ball.x += ball.vx * dt; ball.y += ball.vy * dt; ball.z += ball.vz * dt; if (ball.y < BR) { ball.y = BR; ball.vy = 0; } ball.spin += (Math.abs(ball.vx) + Math.abs(ball.vz)) * dt; }
      else if (ball.held >= 0) { const hp = players[ball.held]; ball.x = hp.x + 0.25; ball.z = hp.z - sgn(hp.team) * 0.2; ball.y = 1.25 + hp.y; }
      if (G.phase === 'serve' && ball.held === G.me) guestServeHint();
      return;
    }
    // ev sahibi / tek kişilik
    if (G.phase === 'serve') {
      const srv = players[ball.held];
      if (srv && srv.ctrl !== 'bot') {
        // insan servisi: PAS = düz, SMAÇ = sıçrayarak; 6 sn sonra kendiliğinden
        if (srv.wantPass > 0 || G.timer > (srv.ctrl === 'local' ? 6 : 9)) serve(srv, false);
        else if (srv.wantSpike > 0) serve(srv, true);
        srv.vx = srv.vz = 0;
      }
    }
    if (G.phase === 'point') {
      if (G.timer > 2.2) { if (G.over) { G.phase = 'over'; showOver(); } else newServe(); }
    }
    stepBots(dt);
    players.forEach(p => { if (G.phase === 'serve' && ball.held === p.id) { p.vx = p.vz = 0; } stepPlayer(p, dt); });
    players.forEach(tryHit);
    stepBall(dt);
  }
  function guestServeHint() { const p = me(); p.vx = p.vz = 0; }

  // ---------- çizim ----------
  function render(dt) {
    const W = DR.CAM.W, H = DR.CAM.H;
    ctx.clearRect(0, 0, W, H);
    DR.drawBg(ctx);
    const t = G.time;
    // iniş işareti
    if (G.mode === 'play' && ball.live && ball.held < 0 && G.phase === 'rally') {
      const pr = predict(BR);
      if (pr && pr.t > 0.12) { const ourSide = pr.z > 0; DR.drawMarker(ctx, pr.x, pr.z, ourSide ? '#ffe14d' : 'rgba(255,255,255,.7)', t); }
    }
    if (G.landMark && G.landMark.t < 2.2) { const m = G.landMark; DR.drawMarker(ctx, m.x, m.z, m.inside ? '#3cff7a' : '#ff4040', t * 2); }
    // sıralama: uzak oyuncular, file, yakın oyuncular; top derinliğe göre
    const far = players.filter(p => p.z < 0).sort((a, b) => a.z - b.z), near = players.filter(p => p.z >= 0).sort((a, b) => a.z - b.z);
    const ballFar = ball.z < 0;
    DR.drawBallShadow(ctx, ball);
    const drawP = (p) => { DR.drawPlayer(ctx, p, TEAM[p.team]); };
    const drawB = () => { if (G.mode === 'play' || G.mode === 'menu' || G.mode === 'search') DR.drawBall(ctx, ball); };
    let ballDrawn = false;
    far.forEach(p => { if (ballFar && !ballDrawn && ball.z < p.z) { drawB(); ballDrawn = true; } drawP(p); });
    if (ballFar && !ballDrawn) { drawB(); ballDrawn = true; }
    DR.drawNet(ctx, G.netShake * Math.sin(t * 40) * 4);
    near.forEach(p => { if (!ballDrawn && ball.z < p.z) { drawB(); ballDrawn = true; } drawP(p); });
    if (!ballDrawn) drawB();
    // sen / arkadaş etiketleri, balonlar
    players.forEach(p => {
      const h = P(p.x, p.y + 2.45, p.z);
      if (G.mode === 'play' && p.team === 0) {
        const isMe = p.id === G.me;
        ctx.font = `800 ${Math.round(clamp(h.s * 0.22, 11, 16))}px Trebuchet MS, Arial`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        const label = isMe ? 'YOU' : p.name + (p.ctrl === 'bot' ? ' 🤖' : '');
        ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,30,70,.8)'; ctx.strokeText(label, h.x, h.y); ctx.fillStyle = isMe ? '#ffe14d' : '#bfe8ff'; ctx.fillText(label, h.x, h.y);
        if (isMe) { ctx.fillStyle = '#ffe14d'; ctx.beginPath(); ctx.moveTo(h.x - 6, h.y + 9); ctx.lineTo(h.x + 6, h.y + 9); ctx.lineTo(h.x, h.y + 16); ctx.fill(); }
      }
      if (p.bubble) DR.bubble(ctx, h.x, h.y - 8, p.bubble.text, TEAM[p.team].ui);
    });
    if (G.mode === 'play') hud(t);
  }
  function hud(t) {
    const W = DR.CAM.W, H = DR.CAM.H, c = ctx;
    // skor tablosu
    const portrait = H > W * 1.05, sw = portrait ? W * 0.94 : Math.min(520, W * 0.62), sh = Math.max(44, Math.min(62, H * 0.075)), sx = W / 2 - sw / 2, sy = 10;
    const half = sw / 2 - sh * 0.55;
    c.save();
    const panel = (x, w, col, dark, left) => {
      const g = c.createLinearGradient(0, sy, 0, sy + sh); g.addColorStop(0, col); g.addColorStop(1, dark);
      c.fillStyle = g; c.strokeStyle = 'rgba(255,255,255,.9)'; c.lineWidth = 3; DR.rr(c, x, sy, w, sh, sh * 0.32); c.fill(); c.stroke();
    };
    panel(sx, half, '#2f8af5', '#123f8f', true); panel(sx + sw - half, half, '#f5463c', '#8f1712', false);
    const r = sh * 0.3;
    DR.miniHead(c, sx + sh * 0.5, sy + sh / 2, r, players[0].look, '#9fd8ff'); DR.miniHead(c, sx + sh * 1.2, sy + sh / 2, r, players[1].look, '#9fd8ff');
    DR.miniHead(c, sx + sw - sh * 0.5, sy + sh / 2, r, players[3].look, '#ffb3ad'); DR.miniHead(c, sx + sw - sh * 1.2, sy + sh / 2, r, players[2].look, '#ffb3ad');
    c.fillStyle = '#fff'; c.font = `900 ${Math.round(sh * 0.62)}px Arial Black, Arial`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.lineWidth = 4; c.strokeStyle = 'rgba(0,0,0,.35)';
    c.strokeText(G.score[0], sx + half - sh * 0.62, sy + sh / 2 + 2); c.fillText(G.score[0], sx + half - sh * 0.62, sy + sh / 2 + 2);
    c.strokeText(G.score[1], sx + sw - half + sh * 0.62, sy + sh / 2 + 2); c.fillText(G.score[1], sx + sw - half + sh * 0.62, sy + sh / 2 + 2);
    c.font = `900 italic ${Math.round(sh * 0.42)}px Arial Black, Arial`; c.fillStyle = '#fff'; c.strokeStyle = '#123'; c.lineWidth = 4;
    c.strokeText('VS', W / 2, sy + sh / 2 + 1); c.fillText('VS', W / 2, sy + sh / 2 + 1);
    // servis topu işareti
    const sxBall = G.serveTeam === 0 ? sx + half * 0.5 + sh * 0.6 : sx + sw - half * 0.5 - sh * 0.6;
    c.font = `${Math.round(sh * 0.34)}px Arial`; c.fillText('🏐', sxBall, sy + sh + 12);
    c.restore();
    // mesaj
    if (G.phase === 'point' || G.phase === 'serve') {
      let txt = '', sub = '';
      if (G.phase === 'point') { txt = G.msg; sub = G.sub; }
      else if (ball.held === G.me) { txt = 'YOUR SERVE'; sub = isTouch ? 'PASS = float serve · SPIKE = jump serve' : 'J = float serve · K = jump serve'; }
      if (txt) {
        const k = Math.min(1, G.msgT * 5), sz = Math.min(64, W * 0.08) * (G.phase === 'point' ? (0.7 + 0.3 * k) : 0.55);
        c.font = `900 ${Math.round(sz)}px Arial Black, Arial`; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.lineWidth = 7; c.strokeStyle = 'rgba(0,30,70,.75)'; c.fillStyle = txt === 'POINT!' || txt === 'YOUR SERVE' ? '#ffe14d' : '#fff';
        const y = H * 0.36; c.strokeText(txt, W / 2, y); c.fillText(txt, W / 2, y);
        if (sub) { c.font = `800 ${Math.round(sz * 0.42)}px Trebuchet MS, Arial`; c.lineWidth = 4; c.strokeText(sub, W / 2, y + sz * 0.75); c.fillStyle = '#fff'; c.fillText(sub, W / 2, y + sz * 0.75); }
      }
    }
    // sağ üst: sohbet, ses
    const ib = (b, ico) => { c.fillStyle = 'rgba(0,30,60,.55)'; c.beginPath(); c.arc(b.x, b.y, b.r, 0, 7); c.fill(); c.font = `${Math.round(b.r)}px Arial`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fff'; c.fillText(ico, b.x, b.y + 1); };
    ib(BTN.chat, '💬'); ib(BTN.mute, SFX.muted ? '🔇' : '🔊');
    if (!isTouch) { c.font = '700 13px Trebuchet MS, Arial'; c.textAlign = 'right'; c.fillStyle = 'rgba(255,255,255,.85)'; c.fillText('Move: arrows/WASD · Pass: J · Spike: K · Chat: Enter', W - 12, H - 12); }
    // dokunmatik kontroller
    if (isTouch) {
      if (joy.on) { c.fillStyle = 'rgba(255,255,255,.18)'; c.beginPath(); c.arc(joy.ox, joy.oy, BTN.pass.r * 1.3, 0, 7); c.fill(); c.fillStyle = 'rgba(255,255,255,.8)'; const R = BTN.pass.r * 1.3, dx = joy.x - joy.ox, dy = joy.y - joy.oy, l = Math.hypot(dx, dy), k = l > R ? R / l : 1; c.beginPath(); c.arc(joy.ox + dx * k, joy.oy + dy * k, BTN.pass.r * 0.55, 0, 7); c.fill(); }
      else { const jx = BTN.pass.r * 1.9, jy = H - BTN.pass.r * 1.9; c.fillStyle = 'rgba(80,50,20,.28)'; c.beginPath(); c.arc(jx, jy, BTN.pass.r * 1.3, 0, 7); c.fill(); c.strokeStyle = 'rgba(255,255,255,.5)'; c.lineWidth = 3; c.stroke(); c.fillStyle = 'rgba(255,255,255,.85)'; c.beginPath(); c.arc(jx, jy, BTN.pass.r * 0.55, 0, 7); c.fill(); }
      const btn = (b, top, bot, label, on) => {
        const g = c.createRadialGradient(b.x - b.r * 0.3, b.y - b.r * 0.4, b.r * 0.1, b.x, b.y, b.r); g.addColorStop(0, top); g.addColorStop(1, bot);
        c.fillStyle = g; c.strokeStyle = '#fff'; c.lineWidth = 4; c.beginPath(); c.arc(b.x, b.y + (on ? 3 : 0), b.r, 0, 7); c.fill(); c.stroke();
        c.fillStyle = '#fff'; c.font = `900 ${Math.round(b.r * 0.36)}px Arial Black, Arial`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(label, b.x, b.y + (on ? 3 : 0) + b.r * 0.42);
        c.font = `${Math.round(b.r * 0.62)}px Arial`; c.fillText(label === 'PASS' ? '🤲' : '💥', b.x, b.y - b.r * 0.12 + (on ? 3 : 0));
      };
      const defend = ball.z < 0 || (G.lastTeam === 0 && G.touches[0] > 0 && false);
      btn(BTN.pass, '#6fd0ff', '#1a6fe0', 'PASS', padPass > 0);
      btn(BTN.spike, '#d59bff', '#7b2fd0', ball.z < -0.2 && G.phase === 'rally' ? 'BLOCK' : 'SPIKE', padSpike > 0);
    }
    // bağlantı durumu
    if (G.net !== 'solo') { c.font = '700 12px Trebuchet MS, Arial'; c.textAlign = 'left'; c.fillStyle = 'rgba(255,255,255,.9)'; c.fillText(G.net === 'host' ? '● online' : '● online', 12, H - (isTouch ? DR.CAM.H * 0.0 + 12 : 12)); }
  }

  // ---------- menü / akış ----------
  const nameIn = $('name');
  nameIn.value = localStorage.getItem('bv_name') || '';
  function myName() { let n = nameIn.value.trim().slice(0, 14); if (!n) n = 'Player' + ((Math.random() * 900 + 100) | 0); localStorage.setItem('bv_name', n); return n; }
  function hidePanels() { ['menu', 'wait', 'over'].forEach(id => $(id).classList.add('hide')); }
  function show(id) { hidePanels(); $(id).classList.remove('hide'); }
  let searchTimer = null;
  function startMatch() {
    hidePanels(); G.mode = 'play'; G.over = false; G.paused = false;
    players[0].name = 'You';
    resetMatch();
    if (G.net === 'host') NET.send(packState());
  }
  function setupRoles(net, mateCtrl) {
    G.net = net;
    if (net === 'guest') { G.me = 1; players[1].ctrl = 'local'; players[0].ctrl = 'remote'; players[0].name = NET.peerName || 'Mate'; players[1].name = 'You'; }
    else { G.me = 0; players[0].ctrl = 'local'; players[1].ctrl = mateCtrl; players[1].name = mateCtrl === 'bot' ? BOT_NAMES.mate : (NET.peerName || 'Mate'); }
    players[2].ctrl = players[3].ctrl = 'bot';
  }
  function playSolo(note) {
    clearInterval(searchTimer); NET.close(); setupRoles('solo', 'bot'); startMatch();
    addLog('', note || 'Playing with bot teammate Leo 🤖 — say hi!', 'sys');
  }
  $('bSolo').onclick = () => { SFX.click(); myName(); playSolo(); };
  $('bWaitBot').onclick = () => { SFX.click(); playSolo(); };
  $('bPlay').onclick = () => {
    SFX.click(); const name = myName(); show('wait');
    $('wTitle').textContent = 'Finding a teammate…'; $('linkRow').classList.add('hide'); $('bTweetInvite').classList.add('hide');
    let left = CFG.matchWait || 8; $('wSub').textContent = `${left}s — then a bot joins you`;
    clearInterval(searchTimer);
    searchTimer = setInterval(() => { left--; $('wSub').textContent = left > 0 ? `${left}s — then a bot joins you` : 'No one around — bot teammate it is!'; if (left <= 0) playSolo('No teammate online right now — playing with bot Leo 🤖'); }, 1000);
    NET.matchmake(name);
  };
  $('bFriend').onclick = () => {
    SFX.click(); const name = myName(); const code = Math.random().toString(36).slice(2, 8);
    show('wait'); $('wTitle').textContent = 'Invite a friend'; $('wSub').textContent = 'Send this link — the game starts when they join.';
    const link = location.origin + location.pathname + '?room=' + code; $('link').value = link; $('linkRow').classList.remove('hide'); $('bTweetInvite').classList.remove('hide');
    $('bTweetInvite').onclick = () => window.open('https://twitter.com/intent/tweet?text=' + encodeURIComponent('Team up with me in Beach Volley Duo 🏐 — we chat while we play!') + '&url=' + encodeURIComponent(link), '_blank');
    clearInterval(searchTimer); NET.joinRoom(code, name);
  };
  $('bCopy').onclick = () => { const l = $('link'); l.select(); try { navigator.clipboard.writeText(l.value); } catch (e) { document.execCommand('copy'); } $('bCopy').textContent = 'COPIED'; setTimeout(() => $('bCopy').textContent = 'COPY', 1500); };
  NET.on('role', (m) => { if (G.mode === 'play') return; if (m.role === 'guest') { /* ev sahibi zaten orada */ } });
  NET.on('peer', (m) => {
    clearInterval(searchTimer); G.peerSeen = performance.now();
    if (G.mode === 'play' && G.net === 'host') { players[1].ctrl = 'remote'; players[1].name = m.name || 'Mate'; addLog('', (m.name || 'A friend') + ' joined your team!', 'sys'); return; }
    if (G.mode === 'play') return;
    if (NET.role === 'host') { setupRoles('host', 'remote'); startMatch(); addLog('', `${m.name || 'Your teammate'} joined — say hi! 💬`, 'sys'); }
    else { setupRoles('guest'); G.mode = 'play'; hidePanels(); G.over = false; addLog('', `You joined ${m.name || 'your teammate'} — say hi! 💬`, 'sys'); }
  });
  NET.on('fail', () => { if (G.mode !== 'play') playSolo('Online server unreachable — playing with bot Leo 🤖'); });
  NET.on('full', () => { if (G.mode !== 'play') playSolo('That room is full — playing with bot Leo 🤖'); });
  function showOver() {
    const won = G.score[0] > G.score[1];
    $('oTitle').textContent = won ? 'YOU WIN! 🏆' : 'SO CLOSE!';
    $('oScore').textContent = G.score[0] + ' - ' + G.score[1];
    show('over');
  }
  $('bAgain').onclick = () => { SFX.click(); if (G.net === 'guest') { NET.send({ t: 'again' }); hidePanels(); } else startMatch(); };
  $('bMenu').onclick = () => { SFX.click(); NET.close(); G.mode = 'menu'; G.net = 'solo'; show('menu'); };
  $('bShare').onclick = () => {
    const won = G.score[0] > G.score[1];
    const txt = won ? `We won ${G.score[0]}-${G.score[1]} in Beach Volley Duo 🏐🔥 Team up with me!` : `Lost ${G.score[0]}-${G.score[1]} in Beach Volley Duo 😤 who wants to team up?`;
    window.open('https://twitter.com/intent/tweet?text=' + encodeURIComponent(txt) + '&url=' + encodeURIComponent(location.origin + location.pathname), '_blank');
  };

  // arkadaş linkiyle gelindiyse doğrudan katıl
  const qRoom = new URLSearchParams(location.search).get('room');
  if (qRoom) {
    show('wait'); $('wTitle').textContent = 'Joining your friend…'; $('wSub').textContent = '';
    $('linkRow').classList.add('hide'); $('bTweetInvite').classList.add('hide');
    setTimeout(() => NET.joinRoom(qRoom, myName()), 50);
  }

  // menü arka planı: botlar kendi kendine oynar
  function demo() { setupRoles('solo', 'bot'); players[0].ctrl = 'bot'; resetMatch(); G.serveTeam = 1; newServe(); }
  demo();
  const demoStep = () => { if (G.mode !== 'play') { const st = 1 / 120; for (let i = 0; i < 2; i++) { G.time += st; G.timer += st; stepBots(st); players.forEach(p => stepPlayer(p, st)); players.forEach(tryHit); stepBall(st); if (G.phase === 'point' && G.timer > 1.5) newServe(); if (G.phase === 'serve') { const srv = players[ball.held]; if (srv && G.timer > 1.3) serve(srv, Math.random() < 0.4); } } } };
  setInterval(demoStep, 1000 / 60);
  const origStart = startMatch;
  // oyuna başlarken yerel oyuncu artık insan
  G.startMatch = startMatch;
  requestAnimationFrame(frame);

  // test kancaları
  G.step = step; G.simFast = (sec) => { const st = 1 / 120; for (let i = 0; i < sec * 120; i++) step(st); };
  G.keys = keys; G.press = press; G.serve = serve; G.newServe = newServe; G.playSolo = playSolo;
})();

// çizim: perspektif kamera, kumsal sahnesi (bir kez çizilip saklanır), çibi oyuncular, top, file, arayüz
(function () {
  const D = window.DRAW = {};
  const CAM = D.CAM = { a: 0.40, camY: 7.6, camZ: 15.2, F: 600, cx: 0, cy: 0, W: 0, H: 0 };
  const COURT = D.COURT = { hw: 4, hl: 8, netH: 2.35 };
  let bg = null, bgCtx = null;

  // dünya (x sağ, y yukarı, z kameraya doğru) -> ekran
  function P(x, y, z) {
    const dy = y - CAM.camY, dz = z - CAM.camZ, sa = Math.sin(CAM.a), ca = Math.cos(CAM.a);
    const depth = -dy * sa - dz * ca, up = dy * ca - dz * sa;
    const k = CAM.F / Math.max(0.5, depth);
    return { x: CAM.cx + x * k, y: CAM.cy - up * k, s: k };
  }
  D.P = P;

  // ekrana sığdırma: yakın çizgi alta, uzak tarafta oyuncuya yer
  D.fit = function (W, H, touch) {
    CAM.W = W; CAM.H = H;
    const portrait = H > W * 1.05;
    CAM.a = portrait ? 0.56 : 0.47; CAM.camY = portrait ? 15.5 : 12.5; CAM.camZ = portrait ? 26 : 25;
    // F'yi bul: önce F=1 ile göreli koordinatlar
    CAM.F = 1; CAM.cx = 0; CAM.cy = 0;
    const nl = P(-4.9, 0, 8.6), nr = P(4.9, 0, 8.6), far = P(0, 3.4, -8.6), near = P(0, 0, 8.9);
    const fw = (W * (portrait ? 0.98 : 0.9)) / (nr.x - nl.x);
    const topRoom = portrait ? H * 0.22 : H * 0.17, botRoom = H * (touch ? (portrait ? 0.30 : 0.03) : 0.03);
    const fh = (H - topRoom - botRoom) / (near.y - far.y);
    CAM.F = Math.min(fw, fh);
    CAM.cx = W / 2;
    CAM.cy = 0; const n2 = P(0, 0, 8.9);
    CAM.cy = H - botRoom - n2.y;
    D.horizon = CAM.cy - CAM.F * Math.tan(CAM.a);
    buildBg();
  };

  // ---------- yardımcılar ----------
  function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
  D.rr = rr;
  function rnd(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
  const OUT = '#2a1a12';

  // ---------- arka plan ----------
  function buildBg() {
    const W = CAM.W, H = CAM.H;
    if (!bg) { bg = document.createElement('canvas'); bgCtx = bg.getContext('2d'); }
    bg.width = W; bg.height = H; const c = bgCtx; const R = rnd(7);
    const hy = D.horizon;
    // gökyüzü
    let g = c.createLinearGradient(0, 0, 0, hy); g.addColorStop(0, '#2f9dee'); g.addColorStop(0.7, '#7cc9ff'); g.addColorStop(1, '#c9ecff');
    c.fillStyle = g; c.fillRect(0, 0, W, hy + 2);
    // bulutlar
    for (let i = 0; i < 6; i++) { const x = R() * W, y = hy * (0.15 + R() * 0.55), s = (0.6 + R() * 0.8) * Math.min(W, H) * 0.06; cloud(c, x, y, s); }
    // deniz
    const shore = P(0, 0, -17).y;
    g = c.createLinearGradient(0, hy, 0, shore); g.addColorStop(0, '#1f7fc8'); g.addColorStop(0.55, '#19a7d8'); g.addColorStop(1, '#3fd6e0');
    c.fillStyle = g; c.fillRect(0, hy, W, shore - hy + 1);
    // ada + deniz feneri (sağ)
    island(c, W * 0.8, hy, Math.min(W, H) * 0.16);
    island(c, W * 0.06, hy, Math.min(W, H) * 0.09, true);
    // yelkenliler
    sail(c, W * 0.36, hy + (shore - hy) * 0.35, Math.min(W, H) * 0.025);
    sail(c, W * 0.6, hy + (shore - hy) * 0.5, Math.min(W, H) * 0.03);
    // pırıltı
    c.fillStyle = 'rgba(255,255,255,.55)';
    for (let i = 0; i < 70; i++) { const y = hy + R() * (shore - hy), w = 4 + R() * 18; c.fillRect(R() * W, y, w * (0.3 + (y - hy) / (shore - hy)), 1.5); }
    // köpük
    c.fillStyle = 'rgba(255,255,255,.85)'; c.beginPath(); c.moveTo(0, shore - 3);
    for (let x = 0; x <= W; x += 18) c.lineTo(x, shore - 3 + Math.sin(x * 0.05) * 2.5);
    c.lineTo(W, shore + 4); c.lineTo(0, shore + 4); c.fill();
    // kum
    g = c.createLinearGradient(0, shore, 0, H); g.addColorStop(0, '#f6dca6'); g.addColorStop(1, '#ecc27a');
    c.fillStyle = g; c.fillRect(0, shore + 3, W, H - shore);
    // kum dokusu
    for (let i = 0; i < 2600; i++) {
      const x = R() * W, y = shore + 4 + Math.pow(R(), 0.8) * (H - shore), sz = 0.6 + (y - shore) / (H - shore) * 2.2;
      c.fillStyle = R() < 0.5 ? 'rgba(170,120,60,.20)' : 'rgba(255,245,215,.35)'; c.fillRect(x, y, sz, sz * 0.6);
    }
    // kum dalgacıkları
    c.strokeStyle = 'rgba(180,130,70,.18)'; c.lineWidth = 1.5;
    for (let i = 0; i < 60; i++) { const z = -16 + R() * 26, x = -14 + R() * 28, p = P(x, 0, z); c.beginPath(); c.ellipse(p.x, p.y, p.s * 0.6, p.s * 0.12, 0, Math.PI * 1.1, Math.PI * 1.9); c.stroke(); }

    // dekorlar: arkadan öne
    const items = [];
    const add = (z, f) => items.push({ z, f });
    for (let i = -3; i <= 3; i++) add(-11.5, () => banner(c, i * 2.3 + (i % 2) * 0.4, -11.5, ['#7b3fe4', '#ff8a00', '#e43f9b', '#2f9dee'][(i + 4) % 4]));
    add(-12, () => tower(c, 9.2, -12));
    add(-13, () => umbrella(c, -6.5, -13, '#ff5a5a', '#fff'));
    add(-12.5, () => umbrella(c, 5.5, -13.2, '#2f9dee', '#fff'));
    add(-7.5, () => tent(c, -8.6, -7.5, '#ff4d4d', R));
    add(-6.5, () => tent(c, 8.8, -6.5, '#e44fb8', R));
    add(-1, () => benchCrowd(c, -8.4, -1.5, R));
    add(-1, () => benchCrowd(c, 8.6, -1.2, R));
    for (let z = -7; z <= 5; z += 3) { add(z, () => adBoard(c, -5.6, z, z % 2 ? '#7b3fe4' : '#ffb52e')); add(z + 0.5, () => adBoard(c, 5.6, z + 0.5, z % 2 ? '#ffb52e' : '#e43f9b')); }
    add(-15, () => palm(c, -11, -15, 1.0)); add(-15.5, () => palm(c, 12, -15.5, 1.0));
    add(-4, () => palm(c, -12, -4, 1.15)); add(-3, () => palm(c, 12.5, -3, 1.2));
    add(7, () => bush(c, -8.5, 7)); add(7.5, () => bush(c, 8.8, 7.5));
    add(9.5, () => palm(c, -9.6, 9.5, 1.3)); add(9.5, () => palm(c, 9.8, 9.2, 1.3));
    add(6, () => beachBall(c, -7.2, 6));
    items.sort((a, b) => a.z - b.z).forEach(i => i.f());
    // saha çizgileri
    courtLines(c);
  }
  D.drawBg = (ctx) => { if (bg) ctx.drawImage(bg, 0, 0); };

  function cloud(c, x, y, s) {
    c.fillStyle = 'rgba(255,255,255,.95)'; c.strokeStyle = 'rgba(120,170,210,.5)'; c.lineWidth = 2;
    c.beginPath(); [[0, 0, 1], [0.9, 0.15, 0.75], [-0.9, 0.2, 0.7], [0.4, -0.45, 0.8], [-0.4, -0.35, 0.65]].forEach(([dx, dy, r]) => { c.moveTo(x + dx * s + r * s, y + dy * s); c.arc(x + dx * s, y + dy * s, r * s, 0, Math.PI * 2); });
    c.fill();
  }
  function island(c, x, hy, s, small) {
    c.fillStyle = '#3f8f4a'; c.beginPath(); c.moveTo(x - s * 1.4, hy + 2); c.quadraticCurveTo(x - s * 0.6, hy - s * 0.55, x, hy - s * 0.6); c.quadraticCurveTo(x + s * 0.7, hy - s * 0.5, x + s * 1.5, hy + 2); c.fill();
    c.fillStyle = '#8a7b62'; c.beginPath(); c.moveTo(x - s * 1.5, hy + 3); c.quadraticCurveTo(x, hy - s * 0.18, x + s * 1.6, hy + 3); c.fill();
    c.fillStyle = '#56a85e'; for (let i = 0; i < 9; i++) { c.beginPath(); c.arc(x - s + i * s * 0.25, hy - s * (0.35 + Math.sin(i) * 0.12), s * 0.18, 0, 7); c.fill(); }
    if (small) return;
    const lx = x - s * 0.2, ly = hy - s * 0.55, lw = s * 0.12, lh = s * 0.75;
    c.fillStyle = '#fff'; c.beginPath(); c.moveTo(lx - lw, ly); c.lineTo(lx - lw * 0.7, ly - lh); c.lineTo(lx + lw * 0.7, ly - lh); c.lineTo(lx + lw, ly); c.fill();
    c.fillStyle = '#e8463d'; for (let i = 0; i < 3; i++) { const t0 = 0.2 + i * 0.3; c.fillRect(lx - lw * (1 - t0 * 0.3), ly - lh * t0 - lh * 0.1, lw * 2 * (1 - t0 * 0.3), lh * 0.1); }
    c.fillStyle = '#ffd84d'; c.fillRect(lx - lw * 0.6, ly - lh - lw * 0.9, lw * 1.2, lw * 0.9);
    c.fillStyle = '#e8463d'; c.beginPath(); c.moveTo(lx - lw * 0.8, ly - lh - lw * 0.9); c.lineTo(lx, ly - lh - lw * 1.8); c.lineTo(lx + lw * 0.8, ly - lh - lw * 0.9); c.fill();
  }
  function sail(c, x, y, s) {
    c.fillStyle = '#fff'; c.beginPath(); c.moveTo(x, y - s * 2.2); c.lineTo(x, y - s * 0.2); c.lineTo(x + s * 1.2, y - s * 0.3); c.fill();
    c.fillStyle = '#e8463d'; c.beginPath(); c.moveTo(x - 1, y - s * 1.8); c.lineTo(x - 1, y - s * 0.3); c.lineTo(x - s * 0.8, y - s * 0.35); c.fill();
    c.fillStyle = '#7a4a2a'; c.beginPath(); c.moveTo(x - s * 1.1, y - s * 0.2); c.lineTo(x + s * 1.3, y - s * 0.2); c.lineTo(x + s * 0.9, y + s * 0.25); c.lineTo(x - s * 0.8, y + s * 0.25); c.fill();
  }
  function palm(c, x, z, k) {
    const b = P(x, 0, z), t = P(x + (x < 0 ? 0.9 : -0.9) * k, 6.2 * k, z), s = b.s;
    c.lineCap = 'round';
    c.strokeStyle = OUT; c.lineWidth = s * 0.42; c.beginPath(); c.moveTo(b.x, b.y); c.quadraticCurveTo(b.x + (t.x - b.x) * 0.1, (b.y + t.y) / 2, t.x, t.y); c.stroke();
    c.strokeStyle = '#a8743e'; c.lineWidth = s * 0.32; c.stroke();
    c.strokeStyle = 'rgba(90,55,25,.5)'; c.lineWidth = s * 0.05;
    for (let i = 1; i < 10; i++) { const u = i / 10, px = b.x + (t.x - b.x) * (0.1 * 2 * u * (1 - u) + u * u), py = b.y + (t.y - b.y) * u; c.beginPath(); c.moveTo(px - s * 0.15, py); c.lineTo(px + s * 0.15, py - s * 0.05); c.stroke(); }
    // yapraklar
    for (let i = 0; i < 8; i++) {
      const ang = -Math.PI / 2 + (i - 3.5) * 0.48 + (i > 3 ? 0.2 : -0.2), len = s * (2.6 + (i % 2) * 0.6) * k;
      const ex = t.x + Math.cos(ang) * len * 1.2, ey = t.y + Math.sin(ang) * len * 0.5 + len * 0.55;
      const mx = t.x + Math.cos(ang) * len * 0.6, my = t.y + Math.sin(ang) * len * 0.6 - len * 0.1;
      c.fillStyle = i % 2 ? '#2f9a3e' : '#3cb84a'; c.strokeStyle = '#1d5e27'; c.lineWidth = Math.max(1, s * 0.05);
      c.beginPath(); c.moveTo(t.x, t.y); c.quadraticCurveTo(mx, my - len * 0.18, ex, ey); c.quadraticCurveTo(mx, my + len * 0.14, t.x, t.y); c.fill(); c.stroke();
    }
    c.fillStyle = '#6b4a22'; for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(t.x + (i - 1) * s * 0.18, t.y + s * 0.12, s * 0.14, 0, 7); c.fill(); }
  }
  function bush(c, x, z) { const p = P(x, 0, z), s = p.s; c.fillStyle = '#2f9a3e'; c.strokeStyle = '#1d5e27'; c.lineWidth = s * 0.05; for (let i = 0; i < 5; i++) { c.beginPath(); c.ellipse(p.x + (i - 2) * s * 0.45, p.y - s * (0.3 + (i % 2) * 0.2), s * 0.55, s * 0.4, 0, 0, 7); c.fill(); c.stroke(); } }
  function beachBall(c, x, z) { const p = P(x, 0.3, z), r = p.s * 0.3; c.fillStyle = 'rgba(120,80,30,.25)'; const q = P(x, 0, z); c.beginPath(); c.ellipse(q.x, q.y, r, r * 0.3, 0, 0, 7); c.fill(); ['#ff4d4d', '#fff', '#2f9dee', '#fff', '#ffd84d', '#fff'].forEach((col, i) => { c.fillStyle = col; c.beginPath(); c.moveTo(p.x, p.y); c.arc(p.x, p.y, r, i * Math.PI / 3, (i + 1) * Math.PI / 3); c.fill(); }); c.strokeStyle = OUT; c.lineWidth = 1.5; c.beginPath(); c.arc(p.x, p.y, r, 0, 7); c.stroke(); }
  function banner(c, x, z, col) {
    const b = P(x, 0, z), t = P(x, 3.2, z), s = b.s;
    c.strokeStyle = '#555'; c.lineWidth = Math.max(1.5, s * 0.06); c.beginPath(); c.moveTo(b.x, b.y); c.lineTo(t.x, t.y); c.stroke();
    c.fillStyle = col; c.strokeStyle = OUT; c.lineWidth = Math.max(1, s * 0.03);
    c.beginPath(); c.moveTo(t.x, t.y); c.quadraticCurveTo(t.x + s * 0.7, t.y + s * 0.2, t.x + s * 0.55, t.y + s * 1.9); c.lineTo(t.x, t.y + s * 2.1); c.closePath(); c.fill(); c.stroke();
    volleyLogo(c, t.x + s * 0.27, t.y + s * 0.8, s * 0.17);
  }
  function volleyLogo(c, x, y, r) { c.fillStyle = '#fff'; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.strokeStyle = 'rgba(0,0,0,.5)'; c.lineWidth = Math.max(1, r * 0.15); c.beginPath(); c.arc(x, y, r, 0, 7); c.moveTo(x - r, y); c.quadraticCurveTo(x, y - r * 0.6, x + r, y); c.moveTo(x, y - r); c.quadraticCurveTo(x - r * 0.5, y, x, y + r); c.stroke(); }
  function adBoard(c, x, z, col) {
    const a = P(x, 0, z - 0.9), b = P(x, 0, z + 0.9), a2 = P(x, 0.75, z - 0.9), b2 = P(x, 0.75, z + 0.9);
    c.fillStyle = col; c.strokeStyle = OUT; c.lineWidth = Math.max(1, a.s * 0.04);
    c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.lineTo(b2.x, b2.y); c.lineTo(a2.x, a2.y); c.closePath(); c.fill(); c.stroke();
    const m = P(x, 0.38, z); volleyLogo(c, m.x, m.y, m.s * 0.24);
  }
  function tent(c, x, z, col, R) {
    const fl = P(x - 1.6, 0, z - 1.2), fr = P(x + 1.6, 0, z - 1.2), bl = P(x - 1.6, 0, z + 1.2), br = P(x + 1.6, 0, z + 1.2);
    const tl = P(x - 1.6, 2.4, z - 1.2), tr = P(x + 1.6, 2.4, z - 1.2), tbl = P(x - 1.6, 2.4, z + 1.2), tbr = P(x + 1.6, 2.4, z + 1.2);
    const s = bl.s;
    // seyirciler
    for (let row = 0; row < 2; row++) for (let i = 0; i < 6; i++) { const p = P(x - 1.3 + i * 0.52, 0.55 + row * 0.35, z - 0.3 + row * 0.5); fan(c, p.x, p.y, p.s, R); }
    c.strokeStyle = '#777'; c.lineWidth = Math.max(1.5, s * 0.06);
    [[bl, tbl], [br, tbr]].forEach(([u, v]) => { c.beginPath(); c.moveTo(u.x, u.y); c.lineTo(v.x, v.y); c.stroke(); });
    // tente
    const n = 6;
    for (let i = 0; i < n; i++) {
      const u0 = i / n, u1 = (i + 1) / n, L = (p, q, u) => ({ x: p.x + (q.x - p.x) * u, y: p.y + (q.y - p.y) * u });
      const a0 = L(tl, tr, u0), a1 = L(tl, tr, u1), b0 = L(tbl, tbr, u0), b1 = L(tbl, tbr, u1);
      c.fillStyle = i % 2 ? '#fff' : col; c.beginPath(); c.moveTo(a0.x, a0.y); c.lineTo(a1.x, a1.y); c.lineTo(b1.x, b1.y + s * 0.15); c.lineTo(b0.x, b0.y + s * 0.15); c.closePath(); c.fill();
      c.beginPath(); c.moveTo(b0.x, b0.y + s * 0.15); c.lineTo(b1.x, b1.y + s * 0.15); c.lineTo((b0.x + b1.x) / 2, b0.y + s * 0.42); c.closePath(); c.fill();
    }
    c.strokeStyle = OUT; c.lineWidth = Math.max(1, s * 0.035); c.beginPath(); c.moveTo(tl.x, tl.y); c.lineTo(tr.x, tr.y); c.lineTo(tbr.x, tbr.y + s * 0.15); c.lineTo(tbl.x, tbl.y + s * 0.15); c.closePath(); c.stroke();
  }
  function benchCrowd(c, x, z, R) {
    for (let row = 0; row < 3; row++) {
      const zz = z - 2.2 + row * 0.1, xx = x + (x < 0 ? -1 : 1) * row * 0.7, y0 = 0.25 + row * 0.38;
      const a = P(xx, y0, zz - 2.6), b = P(xx, y0, zz + 2.6), a0 = P(xx, 0, zz - 2.6), b0 = P(xx, 0, zz + 2.6);
      c.fillStyle = '#b07a44'; c.strokeStyle = OUT; c.lineWidth = Math.max(1, a.s * 0.03);
      c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.lineTo(b.x, b.y + b.s * 0.12); c.lineTo(a.x, a.y + a.s * 0.12); c.closePath(); c.fill(); c.stroke();
      c.strokeStyle = '#8a5a2e'; c.lineWidth = Math.max(1, a.s * 0.06); c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(a0.x, a0.y); c.moveTo(b.x, b.y); c.lineTo(b0.x, b0.y); c.stroke();
      for (let i = 0; i < 9; i++) { const p = P(xx, y0 + 0.05, zz - 2.3 + i * 0.58); fan(c, p.x, p.y, p.s, R); }
    }
  }
  const FAN_COL = ['#ff5a5a', '#2f9dee', '#ffd84d', '#3cb84a', '#e44fb8', '#fff', '#ff8a00'], SKIN = ['#ffd2a8', '#f1b88a', '#c98a5a', '#8d5a3a'];
  function fan(c, x, y, s, R) {
    const k = s * 0.33;
    c.fillStyle = FAN_COL[(R() * FAN_COL.length) | 0]; c.strokeStyle = OUT; c.lineWidth = Math.max(0.8, k * 0.08);
    rr(c, x - k * 0.55, y - k * 1.1, k * 1.1, k * 1.1, k * 0.4); c.fill(); c.stroke();
    c.fillStyle = SKIN[(R() * SKIN.length) | 0]; c.beginPath(); c.arc(x, y - k * 1.55, k * 0.55, 0, 7); c.fill(); c.stroke();
    if (R() < 0.45) { c.fillStyle = FAN_COL[(R() * FAN_COL.length) | 0]; c.beginPath(); c.arc(x, y - k * 1.75, k * 0.55, Math.PI, 0); c.fill(); }
    else { c.fillStyle = ['#3a2416', '#1a1a1a', '#7a4a1a', '#d9a13b'][(R() * 4) | 0]; c.beginPath(); c.arc(x, y - k * 1.7, k * 0.5, Math.PI * 1.05, -0.05); c.fill(); }
    if (R() < 0.35) { c.strokeStyle = SKIN[0]; c.lineWidth = k * 0.25; c.beginPath(); c.moveTo(x + k * 0.4, y - k * 0.9); c.lineTo(x + k * 0.8, y - k * 2.0); c.stroke(); }
  }
  function tower(c, x, z) {
    const s = P(x, 0, z).s, legs = [[-0.9, -0.9], [0.9, -0.9], [-0.9, 0.9], [0.9, 0.9]];
    c.strokeStyle = '#8a5a2e'; c.lineWidth = Math.max(2, s * 0.12);
    legs.forEach(([dx, dz]) => { const a = P(x + dx, 0, z + dz), b = P(x + dx * 0.8, 2.6, z + dz * 0.8); c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke(); });
    const p = P(x, 2.6, z + 0.8), w = s * 2.2;
    c.fillStyle = '#c98a4a'; c.strokeStyle = OUT; c.lineWidth = Math.max(1, s * 0.04); c.fillRect(p.x - w / 2, p.y - s * 0.9, w, s * 0.9); c.strokeRect(p.x - w / 2, p.y - s * 0.9, w, s * 0.9);
    fan(c, p.x, p.y - s * 0.5, s * 1.2, () => 0.1);
    c.fillStyle = '#e8463d'; c.beginPath(); c.moveTo(p.x - w * 0.65, p.y - s * 1.9); c.lineTo(p.x, p.y - s * 2.7); c.lineTo(p.x + w * 0.65, p.y - s * 1.9); c.closePath(); c.fill(); c.stroke();
    c.strokeStyle = '#8a5a2e'; c.lineWidth = Math.max(1.5, s * 0.08); c.beginPath(); c.moveTo(p.x - w * 0.45, p.y - s * 1.9); c.lineTo(p.x - w * 0.45, p.y - s * 0.9); c.moveTo(p.x + w * 0.45, p.y - s * 1.9); c.lineTo(p.x + w * 0.45, p.y - s * 0.9); c.stroke();
  }
  function umbrella(c, x, z, c1, c2) {
    const b = P(x, 0, z), t = P(x, 2.3, z), s = b.s;
    c.strokeStyle = '#eee'; c.lineWidth = Math.max(1.5, s * 0.07); c.beginPath(); c.moveTo(b.x, b.y); c.lineTo(t.x, t.y); c.stroke();
    for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? c2 : c1; c.beginPath(); c.moveTo(t.x, t.y - s * 0.3); const a0 = Math.PI + i * Math.PI / 8, a1 = a0 + Math.PI / 8; c.lineTo(t.x + Math.cos(a0) * s * 1.6, t.y + Math.sin(a0) * s * 0.35 + s * 0.35); c.lineTo(t.x + Math.cos(a1) * s * 1.6, t.y + Math.sin(a1) * s * 0.35 + s * 0.35); c.closePath(); c.fill(); }
  }
  function courtLines(c) {
    const hw = COURT.hw, hl = COURT.hl, lw = 0.09;
    c.fillStyle = 'rgba(255,255,255,.92)';
    const quad = (x0, z0, x1, z1) => { const a = P(x0, 0, z0), b = P(x1, 0, z0), d = P(x1, 0, z1), e = P(x0, 0, z1); c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.lineTo(d.x, d.y); c.lineTo(e.x, e.y); c.closePath(); c.fill(); };
    quad(-hw - lw, -hl - lw, hw + lw, -hl); quad(-hw - lw, hl, hw + lw, hl + lw);
    quad(-hw - lw, -hl, -hw, hl); quad(hw, -hl, hw + lw, hl);
    // hafif hücum çizgileri (görsel)
    c.fillStyle = 'rgba(255,255,255,.45)'; quad(-hw, 3, hw, 3 + 0.06); quad(-hw, -3 - 0.06, hw, -3);
  }

  // ---------- file ----------
  D.drawNet = function (c, shake) {
    const hw = COURT.hw + 0.5, h = COURT.netH, top = 0.12;
    // direkler
    [-hw, hw].forEach(x => {
      const b = P(x, 0, 0), t = P(x, h + 0.25, 0), s = b.s;
      c.fillStyle = 'rgba(80,50,20,.25)'; c.beginPath(); c.ellipse(b.x, b.y, s * 0.3, s * 0.08, 0, 0, 7); c.fill();
      c.fillStyle = '#1f5fbf'; c.strokeStyle = OUT; c.lineWidth = Math.max(1, s * 0.04); c.fillRect(t.x - s * 0.1, t.y, s * 0.2, b.y - t.y); c.strokeRect(t.x - s * 0.1, t.y, s * 0.2, b.y - t.y);
      c.fillStyle = '#ffd84d'; c.fillRect(t.x - s * 0.12, t.y - s * 0.02, s * 0.24, s * 0.35); c.strokeRect(t.x - s * 0.12, t.y - s * 0.02, s * 0.24, s * 0.35);
    });
    const L = P(-hw, h, 0), Rr = P(hw, h, 0), Lb = P(-hw, h - 1.0, 0), Rb = P(hw, h - 1.0, 0);
    const sy = shake || 0;
    // ağ
    c.strokeStyle = 'rgba(30,30,30,.55)'; c.lineWidth = 1;
    const cols = 34;
    for (let i = 0; i <= cols; i++) { const u = i / cols, x0 = L.x + (Rr.x - L.x) * u, wob = Math.sin(u * Math.PI) * sy; c.beginPath(); c.moveTo(x0, L.y + wob); c.lineTo(Lb.x + (Rb.x - Lb.x) * u, Lb.y + wob); c.stroke(); }
    for (let j = 0; j <= 8; j++) { const v = j / 8, y0 = L.y + (Lb.y - L.y) * v; c.beginPath(); for (let i = 0; i <= 10; i++) { const u = i / 10; c.lineTo(L.x + (Rr.x - L.x) * u, y0 + Math.sin(u * Math.PI) * sy); } c.stroke(); }
    // üst bant
    c.fillStyle = '#fff'; c.strokeStyle = OUT; c.lineWidth = 1.2; const tb = P(0, h, 0).s * top;
    c.beginPath(); for (let i = 0; i <= 10; i++) { const u = i / 10; c.lineTo(L.x + (Rr.x - L.x) * u, L.y - tb / 2 + Math.sin(u * Math.PI) * sy); } for (let i = 10; i >= 0; i--) { const u = i / 10; c.lineTo(L.x + (Rr.x - L.x) * u, L.y + tb / 2 + Math.sin(u * Math.PI) * sy); } c.closePath(); c.fill(); c.stroke();
    c.fillStyle = '#fff'; c.beginPath(); for (let i = 0; i <= 10; i++) { const u = i / 10; c.lineTo(Lb.x + (Rb.x - Lb.x) * u, Lb.y - 2 + Math.sin(u * Math.PI) * sy); } c.lineTo(Rb.x, Lb.y + 2); c.lineTo(Lb.x, Lb.y + 2); c.closePath(); c.fill();
    // antenler
    [-COURT.hw, COURT.hw].forEach(x => { const a = P(x, h - 1.0, 0), b = P(x, h + 0.9, 0); c.lineWidth = Math.max(2, a.s * 0.04); c.strokeStyle = '#fff'; c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke(); c.strokeStyle = '#e8463d'; c.setLineDash([a.s * 0.1, a.s * 0.1]); c.stroke(); c.setLineDash([]); });
  };

  // ---------- oyuncu (çibi) ----------
  function limb(c, x1, y1, x2, y2, w, col) {
    c.lineCap = 'round'; c.strokeStyle = OUT; c.lineWidth = w + Math.max(1.5, w * 0.35); c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
    c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
  }
  function limb2(c, x1, y1, x2, y2, x3, y3, w, col) { limb(c, x1, y1, x2, y2, w, col); limb(c, x2, y2, x3, y3, w * 0.92, col); c.fillStyle = col; c.beginPath(); c.arc(x2, y2, w * 0.46, 0, 7); c.fill(); }

  // p: {x,y,z, team, look:{skin,hair,hairCol,num,cap}, pose, poseT, run, face(-1/1), name}
  D.drawPlayer = function (c, p, colors) {
    const g = P(p.x, 0, p.z), f = P(p.x, p.y, p.z), s = f.s * 1.28;
    const back = p.team === 0;                       // bizim takım arkadan görünür
    const L = p.look, jc = colors.jersey, jd = colors.dark, sk = L.skin;
    // gölge
    const sh = Math.max(0.35, 1 - p.y * 0.25);
    c.fillStyle = 'rgba(90,60,20,.28)'; c.beginPath(); c.ellipse(g.x, g.y, g.s * 0.55 * sh, g.s * 0.16 * sh, 0, 0, 7); c.fill();
    const X = f.x, Y = f.y, U = s;               // 1 m = U px
    const pose = p.pose || 'ready', t = p.poseT || 0, run = p.run || 0, cyc = Math.sin(p.anim || 0);
    const crouch = pose === 'ready' || pose === 'bump' ? 0.12 : pose === 'run' ? 0.05 : 0;
    const hipY = Y - U * (0.62 - crouch), shY = Y - U * (1.12 - crouch), headY = Y - U * (1.48 - crouch);
    const lw = U * 0.15, aw = U * 0.12;
    // bacaklar
    const stride = pose === 'run' ? cyc * 0.22 : 0, air = p.y > 0.05;
    const kneeOut = crouch * 0.9;
    const legL = air ? [-0.12, -0.05, -0.18, 0.28] : [-0.11 - kneeOut * 0.4 + stride, 0.3, -0.13 + stride * 1.4, 0.62 - crouch];
    const legR = air ? [0.12, 0.08, 0.16, 0.22] : [0.11 + kneeOut * 0.4 - stride, 0.3, 0.13 - stride * 1.4, 0.62 - crouch];
    [legL, legR].forEach((lg, i) => {
      const hx = X + (i ? 0.09 : -0.09) * U, kx = X + lg[0] * U, ky = hipY + U * (air ? 0.25 : (0.62 - crouch) * 0.5), fx = X + lg[2] * U, fy = air ? hipY + U * 0.5 : Y;
      limb2(c, hx, hipY, kx, ky + (air && i ? -U * 0.12 : 0), fx, fy - U * 0.05, lw, sk);
      // çorap + ayakkabı
      c.fillStyle = '#fff'; c.strokeStyle = OUT; c.lineWidth = Math.max(1, U * 0.02);
      rr(c, fx - lw * 0.6, fy - U * 0.16, lw * 1.2, U * 0.11, lw * 0.3); c.fill();
      c.fillStyle = colors.shoe; rr(c, fx - lw * 0.75, fy - U * 0.07, lw * 1.5 + (back ? 0 : U * 0.04), U * 0.09, U * 0.04); c.fill(); c.stroke();
    });
    // şort
    c.fillStyle = jd; c.strokeStyle = OUT; c.lineWidth = Math.max(1.2, U * 0.025);
    rr(c, X - U * 0.23, hipY - U * 0.12, U * 0.46, U * 0.24, U * 0.06); c.fill(); c.stroke();
    // kollar (gövdenin arkasında kalan: arkadan bakışta öne uzanan kollar gövde arkasında)
    const arms = armPose(pose, t, U, cyc);
    const drawArms = () => arms.forEach((a, i) => { const sx = X + (i ? 0.22 : -0.22) * U; limb2(c, sx, shY + U * 0.06, X + a[0] * U, shY + a[1] * U, X + a[2] * U, shY + a[3] * U, aw, sk); });
    if (back && (pose === 'bump' || pose === 'ready' || pose === 'run')) drawArms();
    // gövde (forma)
    c.fillStyle = jc; rr(c, X - U * 0.25, shY - U * 0.02, U * 0.5, hipY - shY + U * 0.06, U * 0.12); c.fill(); c.stroke();
    c.fillStyle = 'rgba(255,255,255,.18)'; rr(c, X - U * 0.2, shY + U * 0.02, U * 0.12, hipY - shY - U * 0.05, U * 0.05); c.fill();
    c.fillStyle = colors.trim; c.fillRect(X - U * 0.25, shY + U * 0.02, U * 0.5, U * 0.035);
    // numara
    c.fillStyle = '#fff'; c.font = `900 ${Math.round(U * (back ? 0.26 : 0.18))}px Arial Black, Arial`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.strokeStyle = jd; c.lineWidth = Math.max(1, U * 0.03); c.strokeText(L.num, X, shY + U * 0.24); c.fillText(L.num, X, shY + U * 0.24);
    if (!(back && (pose === 'bump' || pose === 'ready' || pose === 'run'))) drawArms();
    // kafa
    const hr = U * 0.3;
    c.fillStyle = sk; c.strokeStyle = OUT; c.lineWidth = Math.max(1.4, U * 0.03);
    c.beginPath(); c.arc(X, headY, hr, 0, 7); c.fill(); c.stroke();
    hair(c, X, headY, hr, L, back, p.face || 1);
    if (!back) face(c, X, headY, hr, p, L);
    if (L.band) { c.fillStyle = colors.trim; c.fillRect(X - hr * 0.98, headY - hr * 0.45, hr * 1.96, hr * 0.22); }
  };
  function armPose(pose, t, U, cyc) {
    // her kol: [dirsekX, dirsekY, elX, elY] omuza göre (U birimi, y aşağı +)
    switch (pose) {
      case 'bump': return [[-0.16, 0.3, -0.05, 0.52], [0.16, 0.3, 0.05, 0.52]];
      case 'set': return [[-0.3, -0.25, -0.14, -0.55], [0.3, -0.25, 0.14, -0.55]];
      case 'block': return [[-0.24, -0.35, -0.2, -0.75], [0.24, -0.35, 0.2, -0.75]];
      case 'spike': { const k = Math.min(1, t * 6); return [[-0.32, -0.05, -0.3, -0.3], [0.3, -0.35 + k * 0.5, 0.3 - k * 0.15, -0.72 + k * 1.1]]; }
      case 'jump': return [[-0.3, -0.3, -0.25, -0.65], [0.3, -0.3, 0.25, -0.65]];
      case 'serve': return [[-0.2, -0.3, -0.12, -0.6], [0.3, -0.2, 0.32, -0.5]];
      case 'cheer': return [[-0.3, -0.3, -0.35 + Math.sin(t * 12) * 0.05, -0.7], [0.3, -0.3, 0.35, -0.7]];
      case 'run': return [[-0.28, 0.15 + cyc * 0.1, -0.22 - cyc * 0.12, 0.38], [0.28, 0.15 - cyc * 0.1, 0.22 + cyc * 0.12, 0.38]];
      default: return [[-0.26, 0.22, -0.12, 0.42], [0.26, 0.22, 0.12, 0.42]];
    }
  }
  function hair(c, X, Y, r, L, back, faceDir) {
    c.fillStyle = L.hairCol; c.strokeStyle = OUT; c.lineWidth = Math.max(1.2, r * 0.09);
    if (L.hair === 'spiky') {
      c.beginPath(); c.moveTo(X - r * 1.05, Y + (back ? r * 0.5 : -r * 0.05));
      const n = 7; for (let i = 0; i <= n; i++) { const a = Math.PI + i * Math.PI / n, rr0 = r * (i % 2 ? 1.0 : 1.35); c.lineTo(X + Math.cos(a) * rr0, Y + Math.sin(a) * rr0 * 1.02); }
      c.lineTo(X + r * 1.05, Y + (back ? r * 0.5 : -r * 0.05));
      if (back) c.quadraticCurveTo(X, Y + r * 1.15, X - r * 1.05, Y + r * 0.5); else c.quadraticCurveTo(X, Y - r * 0.45, X - r * 1.05, Y - r * 0.05);
      c.closePath(); c.fill(); c.stroke();
    } else if (L.hair === 'pony') {
      // at kuyruğu
      c.beginPath(); c.ellipse(X + r * 0.15, Y - r * 0.1 + (back ? r * 0.2 : 0), r * 0.35, r * 0.75, 0.5, 0, 7);
      if (back) { c.save(); c.translate(X, Y + r * 0.7); c.beginPath(); c.ellipse(0, 0, r * 0.3, r * 0.7, Math.sin(Date.now() / 300) * 0.2, 0, 7); c.fill(); c.stroke(); c.restore(); }
      else { c.save(); c.translate(X + r * 1.0, Y + r * 0.1); c.beginPath(); c.ellipse(0, 0, r * 0.3, r * 0.65, -0.5 + Math.sin(Date.now() / 300) * 0.15, 0, 7); c.fill(); c.stroke(); c.restore(); }
      c.beginPath(); c.arc(X, Y, r * 1.06, Math.PI * (back ? 0.0 : 0.95), Math.PI * (back ? 1.0 : 2.05), true);
      if (!back) { c.arc(X, Y, r * 1.06, Math.PI * 2.05, Math.PI * 0.95, true); }
      c.beginPath(); c.moveTo(X - r * 1.06, Y + (back ? r * 0.55 : 0)); c.arc(X, Y, r * 1.06, Math.PI, 0); c.lineTo(X + r * 1.06, Y + (back ? r * 0.55 : 0));
      if (back) c.quadraticCurveTo(X, Y + r * 1.0, X - r * 1.06, Y + r * 0.55); else c.quadraticCurveTo(X + r * 0.2, Y - r * 0.55, X - r * 1.06, Y);
      c.closePath(); c.fill(); c.stroke();
      c.fillStyle = '#ff5a8a'; c.beginPath(); c.arc(X + r * (back ? 0 : 0.85), Y + r * (back ? 0.5 : -0.15), r * 0.16, 0, 7); c.fill();
    } else {
      // kısa saç
      c.beginPath(); c.moveTo(X - r * 1.04, Y + (back ? r * 0.5 : r * 0.05)); c.arc(X, Y, r * 1.06, Math.PI, 0); c.lineTo(X + r * 1.04, Y + (back ? r * 0.5 : r * 0.05));
      if (back) c.quadraticCurveTo(X, Y + r * 1.05, X - r * 1.04, Y + r * 0.5); else c.quadraticCurveTo(X, Y - r * 0.5, X - r * 1.04, Y + r * 0.05);
      c.closePath(); c.fill(); c.stroke();
    }
    if (L.cap) {
      c.fillStyle = L.cap; c.beginPath(); c.arc(X, Y - r * 0.1, r * 1.04, Math.PI * 1.02, -0.02); c.closePath(); c.fill(); c.stroke();
      if (!back) { c.beginPath(); c.ellipse(X + r * 0.25, Y - r * 0.12, r * 0.85, r * 0.2, 0, 0, 7); c.fill(); c.stroke(); }
      c.fillStyle = '#fff'; c.beginPath(); c.arc(X, Y - r * 0.55, r * 0.15, 0, 7); c.fill();
    }
  }
  function face(c, X, Y, r, p, L) {
    const happy = p.mood === 'happy', sad = p.mood === 'sad', foc = p.pose === 'spike' || p.pose === 'block';
    c.fillStyle = '#fff'; c.strokeStyle = OUT; c.lineWidth = Math.max(1, r * 0.06);
    [-1, 1].forEach(sx => {
      const ex = X + sx * r * 0.38, ey = Y + r * 0.12;
      if (happy) { c.beginPath(); c.arc(ex, ey + r * 0.05, r * 0.15, Math.PI * 1.1, Math.PI * 1.9); c.stroke(); return; }
      c.beginPath(); c.ellipse(ex, ey, r * 0.16, r * 0.21, 0, 0, 7); c.fill(); c.stroke();
      c.fillStyle = '#2a1a12'; c.beginPath(); c.ellipse(ex + r * 0.03, ey + r * 0.03, r * 0.09, r * 0.13, 0, 0, 7); c.fill();
      c.fillStyle = '#fff'; c.beginPath(); c.arc(ex + r * 0.06, ey - r * 0.03, r * 0.04, 0, 7); c.fill();
      c.strokeStyle = OUT; c.lineWidth = Math.max(1, r * 0.07); c.beginPath(); c.moveTo(ex - r * 0.15, ey - r * (foc ? 0.22 : 0.3) - (sx < 0 && foc ? -r * 0.05 : 0)); c.lineTo(ex + r * 0.15, ey - r * (foc ? 0.3 : 0.32) + (sx > 0 && foc ? r * 0.06 : 0)); c.stroke();
      c.fillStyle = '#fff';
    });
    c.fillStyle = 'rgba(255,110,110,.35)'; [-1, 1].forEach(sx => { c.beginPath(); c.ellipse(X + sx * r * 0.6, Y + r * 0.42, r * 0.14, r * 0.08, 0, 0, 7); c.fill(); });
    c.strokeStyle = OUT; c.lineWidth = Math.max(1, r * 0.07); c.fillStyle = '#c0392b';
    c.beginPath();
    if (happy || foc) { c.arc(X, Y + r * 0.5, r * 0.17, 0, Math.PI); c.closePath(); c.fill(); c.stroke(); }
    else if (sad) { c.arc(X, Y + r * 0.68, r * 0.13, Math.PI * 1.15, Math.PI * 1.85); c.stroke(); }
    else { c.arc(X, Y + r * 0.5, r * 0.11, 0.2, Math.PI - 0.2); c.stroke(); }
  }

  // ---------- top ----------
  D.drawBallShadow = function (c, b) {
    const g = P(b.x, 0, b.z), k = Math.max(0.25, 1 - b.y * 0.1);
    c.fillStyle = `rgba(80,50,15,${0.32 * k})`; c.beginPath(); c.ellipse(g.x, g.y, g.s * 0.22 * k, g.s * 0.07 * k, 0, 0, 7); c.fill();
  };
  D.drawBall = function (c, b) {
    const p = P(b.x, b.y, b.z), r = Math.max(5, p.s * 0.25);
    c.save(); c.translate(p.x, p.y); c.rotate(b.spin || 0);
    c.fillStyle = '#fff'; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill();
    c.save(); c.beginPath(); c.arc(0, 0, r, 0, 7); c.clip();
    c.fillStyle = '#ffcf33'; c.beginPath(); c.ellipse(-r * 0.55, -r * 0.1, r * 0.5, r * 1.1, 0.5, 0, 7); c.fill();
    c.fillStyle = '#2f7de0'; c.beginPath(); c.ellipse(r * 0.55, r * 0.35, r * 0.45, r * 1.1, 0.5, 0, 7); c.fill();
    c.restore();
    c.strokeStyle = '#1d2a3a'; c.lineWidth = Math.max(1, r * 0.12); c.beginPath(); c.arc(0, 0, r, 0, 7); c.stroke();
    c.lineWidth = Math.max(0.8, r * 0.07); c.beginPath(); c.moveTo(-r, 0); c.quadraticCurveTo(0, -r * 0.5, r, -r * 0.2); c.moveTo(-r * 0.3, -r * 0.95); c.quadraticCurveTo(-r * 0.6, 0, -r * 0.1, r * 0.98); c.stroke();
    c.fillStyle = 'rgba(255,255,255,.7)'; c.beginPath(); c.arc(-r * 0.35, -r * 0.4, r * 0.22, 0, 7); c.fill();
    c.restore();
  };
  D.drawMarker = function (c, x, z, col, t) {
    const p = P(x, 0, z), r = p.s * (0.42 + Math.sin(t * 8) * 0.04);
    c.strokeStyle = col; c.lineWidth = Math.max(2, p.s * 0.06); c.globalAlpha = 0.85;
    c.beginPath(); c.ellipse(p.x, p.y, r, r * 0.3, 0, 0, 7); c.stroke();
    c.globalAlpha = 0.25; c.fillStyle = col; c.fill(); c.globalAlpha = 1;
  };

  // ---------- arayüz ----------
  D.miniHead = function (c, x, y, r, look, teamCol) {
    c.fillStyle = teamCol; c.beginPath(); c.arc(x, y, r * 1.15, 0, 7); c.fill();
    c.save(); c.beginPath(); c.arc(x, y, r * 1.08, 0, 7); c.clip();
    c.fillStyle = look.skin; c.strokeStyle = OUT; c.lineWidth = 1.5; c.beginPath(); c.arc(x, y + r * 0.15, r * 0.72, 0, 7); c.fill(); c.stroke();
    hair(c, x, y + r * 0.15, r * 0.72, look, false, 1);
    face(c, x, y + r * 0.15, r * 0.72, { mood: 'happy' }, look);
    c.restore();
    c.strokeStyle = '#fff'; c.lineWidth = 2.5; c.beginPath(); c.arc(x, y, r * 1.12, 0, 7); c.stroke();
  };
  D.bubble = function (c, x, y, text, col) {
    c.font = '700 15px Trebuchet MS, Arial'; const w = Math.min(260, c.measureText(text).width + 20), h = 28;
    let tx = text; while (c.measureText(tx).width > 240 && tx.length > 3) tx = tx.slice(0, -2); if (tx !== text) tx += '…';
    const bx = Math.max(6, Math.min(CAM.W - w - 6, x - w / 2)), by = y - h - 10;
    c.fillStyle = 'rgba(255,255,255,.96)'; c.strokeStyle = col || '#1a7fd0'; c.lineWidth = 2.5;
    rr(c, bx, by, w, h, 12); c.fill(); c.stroke();
    c.beginPath(); c.moveTo(x - 6, by + h - 1); c.lineTo(x, by + h + 9); c.lineTo(x + 6, by + h - 1); c.fill();
    c.fillStyle = '#123'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(tx, bx + w / 2, by + h / 2 + 1);
  };
})();

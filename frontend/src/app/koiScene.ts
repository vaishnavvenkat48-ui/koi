type Pt = [number, number];
type Key = [time: number, x: number, y: number];
type Joint = { x: number; y: number; tx: number; ty: number; u: number; w: number };

/** Seconds at which the dragon's whole body is on its orbit; from here the drawing loops. */
export const ORBIT = 23.1;

/**
 * The Dragon Gate legend as a line drawing: a koi swims, meets a waterfall, climbs it and becomes a dragon.
 * Everything is a function of time: draw(t) paints the same frame for the same t.
 * hero: framed for the landing page, with quiet space for its words. Otherwise the orbit is centred.
 */
export function koiScene(cv: HTMLCanvasElement, hero: boolean) {
  const g = cv.getContext('2d');
  if (!g) return null;
  const TAU = Math.PI * 2;
  const NIGHT = '#171719', LINE = '#e0784f', BOLD = 2.8, MID = 2, FINE = 1.4;
  const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
  const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
  const ss = (a: number, b: number, x: number) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
  const rnd = (i: number) => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

  const FX = 0, HALF = 215, SURF = -175, LIP = -2430, MOON = [0, -3190], T0 = 14.5, P = 8.6;
  let S = 1, VW = 0, VH = 0, fx = 0.5, fy = 0.5, wide = false;
  let path: { x: number[]; y: number[]; a: number[] } = { x: [], y: [], a: [] };
  let camKeys: Key[] = [];

  const spline = (K: Key[], t: number, d: 1 | 2) => {
    if (t <= K[0][0]) return K[0][d];
    const n = K.length - 1;
    if (t >= K[n][0]) return K[n][d];
    let i = 0; while (K[i + 1][0] < t) i++;
    const slope = (j: number) => { const a = K[Math.max(0, j - 1)], b = K[Math.min(n, j + 1)]; return (b[d] - a[d]) / (b[0] - a[0]); };
    const h = K[i + 1][0] - K[i][0], k = (t - K[i][0]) / h, k2 = k * k, k3 = k2 * k;
    return (2 * k3 - 3 * k2 + 1) * K[i][d] + (k3 - 2 * k2 + k) * h * slope(i) + (3 * k2 - 2 * k3) * K[i + 1][d] + (k3 - k2) * h * slope(i + 1);
  };
  // Clockwise around the moon, so the belly always faces it, with a serpentine wobble.
  const orbit = (t: number): Pt => { const a = 2.8 + ((t - T0) / P) * TAU, r = 1 + 0.1 * Math.sin(3 * a); return [MOON[0] + 335 * r * Math.cos(a), MOON[1] + 240 * r * Math.sin(a)]; };

  const resize = () => {
    const W = cv.clientWidth || 1440, H = cv.clientHeight || 880;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    wide = hero && W >= 1280;
    S = !hero ? Math.min(W / 960, H / 860) : wide ? Math.max(H / 900, W / 1900) : Math.min(W / 690, H / 1500);
    VW = W / S; VH = H / S; fx = wide ? 0.7 : 0.5; fy = !hero ? 0.5 : wide ? 0.43 : 0.27;
    g.setTransform(dpr * S, 0, 0, dpr * S, 0, 0);
    const lag = wide ? 0 : 210, f0 = FX - 1150 - lag, x0 = f0 - fx * VW * 0.82;
    const K: Key[] = [[-7, x0 - 2000, 30], [0, x0, 10], [1.5, lerp(x0, -400, 0.33), -30], [3, lerp(x0, -400, 0.68), 40], [4.6, -400, 5], [5.7, -318, -4], [6.7, -262, 6], [7.5, -120, 78], [8.2, 25, -20],
      [9.1, 62, -400], [10.1, -66, -860], [11.1, 66, -1330], [12.1, -58, -1800], [13, 10, -2260], [13.8, -190, -2720]];
    for (let j = 0; j < 3; j++) { const o = orbit(T0 + j * 0.3); K.push([T0 + j * 0.3, o[0], o[1]]); }
    camKeys = [[0, f0, 0], [2.4, FX - 760 - lag, 0], [5.2, FX - 60 - lag * 0.8, 0], [6.4, FX - lag * 0.8, 0], [7.7, FX - lag * 0.3, -10], [9.1, FX, -330], [10.1, FX, -780], [11.1, FX, -1250], [12.1, FX, -1730], [13, FX, -2230], [14, FX, -2830], [15.3, FX, MOON[1] - 34]];
    path = { x: [], y: [], a: [] };
    let len = 0;
    for (let i = 0; i <= (7 + T0 + 2 * P) * 60; i++) {
      const t = -7 + i / 60, p: Pt = t < T0 ? [spline(K, t, 1), spline(K, t, 2)] : orbit(t);
      if (i) len += Math.hypot(p[0] - path.x[i - 1], p[1] - path.y[i - 1]);
      path.x.push(p[0]); path.y.push(p[1]); path.a.push(len);
    }
  };
  const wrap = (t: number) => (t > T0 + P ? T0 + P + ((t - T0) % P) : t);
  const idx = (t: number) => clamp((wrap(t) + 7) * 60, 0, path.x.length - 1.001);
  const samp = (arr: number[], f: number) => { const i = Math.floor(f); return lerp(arr[i], arr[i + 1], f - i); };
  const atLen = (s: number): Pt => {
    let lo = 0, hi = path.a.length - 2;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (path.a[m] <= s) lo = m; else hi = m - 1; }
    const d = path.a[lo + 1] - path.a[lo] || 1, k = clamp((s - path.a[lo]) / d, 0, 1);
    return [lerp(path.x[lo], path.x[lo + 1], k), lerp(path.y[lo], path.y[lo + 1], k)];
  };

  /* ---------- one line, one colour ---------- */
  // The night fill only hides what is behind a shape; everything visible is the orange line.
  const shape = (pts: Pt[], close = false) => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); if (close) g.closePath(); };
  const smooth = (pts: Pt[]) => {
    const n = pts.length; g.beginPath();
    g.moveTo((pts[n - 1][0] + pts[0][0]) / 2, (pts[n - 1][1] + pts[0][1]) / 2);
    for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; g.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); }
    g.closePath();
  };
  const line = (w: number, hide = false) => { if (hide) { g.fillStyle = NIGHT; g.fill(); } g.strokeStyle = LINE; g.lineWidth = w / S; g.lineJoin = 'round'; g.lineCap = 'round'; g.stroke(); };
  const dot = (x: number, y: number, r: number) => { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fillStyle = LINE; g.fill(); };
  const local = (x: number, y: number, a: number, sx: number, sy: number, fn: () => void) => { g.save(); g.translate(x, y); g.rotate(a); g.scale(sx, sy); fn(); g.restore(); };
  const lock = (x: number, y: number, a: number, len: number, w: number, bend: number) => local(x, y, a, 1, 1, () => {
    g.beginPath(); g.moveTo(0, -w); g.quadraticCurveTo(len * 0.55, -w * 1.2 + bend * 0.2, len, bend); g.quadraticCurveTo(len * 0.5, bend * 0.6 + w * 1.4, 0, w); line(BOLD, true);
  });

  /* ---------- the creature ---------- */
  const koiW = (u: number) => 6 + 46 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.36 + u * 0.64)), 0.85) * (1 - 0.1 * u);
  const dragW = (u: number) => (24 + 11 * Math.sin(Math.PI * clamp(u * 1.5, 0, 1))) * Math.pow(1 - u, 0.55) + 2.5;
  const HEAD_K: Pt[] = [[-34, -36], [-8, -47], [14, -42], [36, -34], [55, -21], [68, -11], [77, -3], [77, 4], [70, 12], [56, 23], [30, 38], [-8, 47], [-34, 34]];
  const HEAD_D: Pt[] = [[-26, -18], [-14, -32], [16, -47], [44, -43], [60, -25], [92, -31], [122, -22], [120, -3], [100, 2], [74, 5], [36, 22], [-14, 31], [-26, 18]];

  const creature = (t: number) => {
    const m = ss(9.3, 12.9, t), grown = ss(0.25, 0.95, m), fk = 1 - ss(0, 0.6, m);
    const L = lerp(265, 1330, m), n = Math.round(lerp(34, 120, m));
    const sN = samp(path.a, idx(t));
    const swim = 1 - 0.55 * (ss(4.6, 5.6, t) - ss(6.6, 7.4, t));
    const P0: Pt[] = [];
    for (let i = 0; i <= n; i++) P0.push(atLen(sN - (i / n) * L));
    const dir = (A: Pt[], i: number): Pt => { const a = A[Math.max(0, i - 1)], b = A[Math.min(n, i + 1)], d = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1; return [(a[0] - b[0]) / d, (a[1] - b[1]) / d]; };
    const pts = P0.map((p, i): Pt => {
      const u = i / n, k = dir(P0, i);
      const wob = lerp(24 * swim * Math.pow(u, 1.5) * Math.sin(u * 4.2 - t * 8.5), 24 * ss(0, 0.16, u) * Math.sin(u * 17 - t * 2.7), m);
      return [p[0] - k[1] * wob, p[1] + k[0] * wob];
    });
    // Position, tangent towards the head, half-width. Positive offsets are the belly side.
    const J = pts.map((p, i): Joint => { const k = dir(pts, i), u = i / n; return { x: p[0], y: p[1], tx: k[0], ty: k[1], u, w: lerp(koiW(u), dragW(u), m) * lerp(0.7, 1, ss(0, 0.07, u)) }; });
    const off = (j: Joint, o: number): Pt => [j.x - j.ty * o, j.y + j.tx * o];
    const joint = (u: number) => J[Math.round(clamp(u, 0, 1) * n)];
    const back = (j: Joint) => Math.atan2(-j.ty, -j.tx);

    // Dorsal fin of the koi, then the dragon's ridge.
    if (fk > 0.02) { const f = J.filter((j) => j.u > 0.12 && j.u < 0.56); shape(f.map((j): Pt => { const k = (j.u - 0.12) / 0.44, o = off(j, -j.w - 36 * fk * Math.pow(Math.sin(Math.PI * Math.pow(k, 0.7)), 0.8)); return [o[0] - j.tx * 14, o[1] - j.ty * 14]; }).concat(f.reverse().map((j): Pt => [j.x, j.y])), true); line(BOLD, true); }
    if (grown > 0.02) for (let s = 130; s < L - 60; s += 74) {
      const j = joint(s / L), h = 20 * grown * Math.pow(1 - j.u, 0.3), a = off(j, -j.w + 4), c = off(j, -j.w - h);
      shape([[a[0] + j.tx * 11, a[1] + j.ty * 11], [c[0] - j.tx * 12, c[1] - j.ty * 12], [a[0] - j.tx * 11, a[1] - j.ty * 11]]); line(BOLD, true);
    }

    // Tail: a forked fin that gives way to a small tuft.
    const q = J[n], qa = back(J[n - 1]);
    if (fk > 0.02) local(q.x, q.y, qa + 0.35 * Math.sin(3.4 - t * 8.5) * swim, fk, fk, () => {
      g.beginPath(); g.moveTo(-12, 0); g.bezierCurveTo(24, -12, 60, -60, 118, -64); g.quadraticCurveTo(84, -28, 62, 0); g.quadraticCurveTo(84, 28, 118, 64); g.bezierCurveTo(60, 60, 24, 12, -12, 0); line(BOLD, true);
    });
    if (grown > 0.02) [-1, 1, 0].forEach((r) => lock(q.x, q.y, qa + r * 0.42, (r ? 58 : 84) * grown, 7 * grown, Math.sin(t * 3 + r) * 12));

    // Legs tuck in behind the body.
    if (grown > 0.02) [[0.2, 0], [0.55, 2.2]].forEach((l) => {
      const j = joint(l[0]), sw = Math.sin(t * 2.7 + l[1]) * 13, k = grown, V: Pt = [-j.ty, j.tx], b = off(j, j.w * 0.5);
      const knee: Pt = [b[0] + (V[0] * 52 - j.tx * (28 + sw)) * k, b[1] + (V[1] * 52 - j.ty * (28 + sw)) * k];
      const foot: Pt = [knee[0] + (V[0] * 22 + j.tx * (44 - sw)) * k, knee[1] + (V[1] * 22 + j.ty * (44 - sw)) * k];
      const a = Math.atan2(foot[1] - knee[1], foot[0] - knee[0]);
      [-0.6, 0, 0.6].forEach((c) => { shape([foot, [foot[0] + Math.cos(a + c) * 24 * k, foot[1] + Math.sin(a + c) * 24 * k]]); line(BOLD); });
      ([[LINE, 0.5], [NIGHT, -0.5]] as const).forEach((c) => ([[b, knee, 17, 10], [knee, foot, 10, 7]] as const).forEach((s) => {
        const h = Math.atan2(s[1][1] - s[0][1], s[1][0] - s[0][0]), e = (c[1] * BOLD) / S;
        g.beginPath(); g.arc(s[0][0], s[0][1], Math.max(0, s[2] * k + e), h + 1.57, h - 1.57); g.arc(s[1][0], s[1][1], Math.max(0, s[3] * k + e), h - 1.57, h + 1.57); g.closePath(); g.fillStyle = c[0]; g.fill();
      }));
    });

    // Body: one closed line, and a second along the belly that draws itself as the dragon forms.
    shape(J.map((j) => off(j, -j.w)).concat(J.slice().reverse().map((j) => off(j, j.w))), true); line(BOLD, true);
    if (m > 0.05) { shape(J.filter((j) => j.u < 0.94 * m).map((j) => off(j, j.w * 0.42))); line(FINE); }
    if (fk > 0.02) { const j = joint(0.14), b = off(j, j.w * 0.45); local(b[0], b[1], back(j) - 0.75 + Math.sin(t * 4.2) * 0.3, fk, fk, () => { g.beginPath(); g.moveTo(0, -7); g.bezierCurveTo(30, -26, 74, -22, 86, 4); g.bezierCurveTo(66, 24, 28, 22, 0, 8); line(BOLD, true); }); }

    // Head.
    const hj = joint(0.02), look = -0.42 * (ss(5, 5.8, t) - ss(6.4, 7.2, t));
    local(J[0].x, J[0].y, Math.atan2(hj.ty, hj.tx) + look, lerp(1, 1.12, m), lerp(1, 1.12, m), () => {
      const wave = (k: number) => Math.sin(t * 3.1 + k * 0.9);
      if (grown > 0.02) {
        for (let r = 0; r < 5; r++) lock(-4, lerp(-32, 26, r / 4), Math.PI + lerp(0.5, -0.4, r / 4), (70 + 34 * Math.sin((r / 4) * Math.PI)) * grown, 11 * grown, wave(r) * 12);
        g.beginPath(); g.moveTo(14, -42); g.quadraticCurveTo(0, -78 * grown - 10, -58 * grown, -96 * grown); line(BOLD);
        smooth([[20, 8], [58, 9 + 9 * m], [98 * m + 20 * (1 - m), 20 + 10 * m], [90 * m + 20 * (1 - m), 33 + 6 * m], [52, 32 + 6 * m], [10, 30]]); line(BOLD, true);
      }
      smooth(HEAD_K.map((p, i): Pt => [lerp(p[0], HEAD_D[i][0], m), lerp(p[1], HEAD_D[i][1], m)])); line(BOLD, true);
      const l = lerp(20, 165, m), x = lerp(66, 114, m);
      (grown > 0.02 ? [1, -1] : [1]).forEach((s) => { const y = s > 0 ? lerp(9, -4, m) : -10, k = s > 0 ? l * 0.85 : l * grown; g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + k * 0.35, y + s * k * 0.25 + wave(1) * 6 * m, x + k * 0.2 * (1 - 2 * m), y + s * k * 0.62 + wave(2) * 12 * m, x - k * 0.62, y + s * k * 0.6 + wave(3) * 20 * m); line(FINE + 0.4); });
      dot(lerp(38, 50, m), lerp(-13, -18, m), 5);
      if (grown > 0.02) { shape([[50 - 13 * grown, -31], [50 + 13 * grown, -25]]); line(MID); }
    });
  };

  /* ---------- the world ---------- */
  const wall = (side: number, seed: number) => {
    const p = [[side * 2600, LIP - 150], [side * 900, LIP - 120], [side * 420, LIP - 80], [side * (HALF + 26), LIP - 46]];
    for (let y = LIP; y <= SURF; y += 90) p.push([side * (HALF + 15 * Math.sin(y * 0.009 + seed) + 8 * Math.sin(y * 0.023 + seed * 3)), y]);
    g.beginPath(); g.moveTo(p[0][0], p[0][1]);
    for (let i = 1; i < p.length - 1; i++) g.quadraticCurveTo(p[i][0], p[i][1], (p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2);
    g.lineTo(p[p.length - 1][0], SURF); line(MID);
  };
  const waves = (x: number, y: number, w: number) => [[0, 0, 1], [0.16, 24, 0.62]].forEach((b) => { shape([[x + w * (b[0] - b[2] / 2), y + b[1]], [x + w * (b[0] + b[2] / 2), y + b[1]]]); line(FINE); });

  const draw = (t: number) => {
    const cx = spline(camKeys, t, 1), cy = spline(camKeys, t, 2);
    const L = cx - fx * VW, R = L + VW, T = cy - fy * VH, B = T + VH;
    g.fillStyle = NIGHT; g.fillRect(0, 0, VW, VH);
    g.save(); g.translate(-L, -T);

    if (T < LIP + 200) {
      for (let i = 0; i < 16; i++) dot(L + rnd(i) * VW, MOON[1] - 380 + rnd(i + 200) * 860, 1.6 + 0.9 * Math.sin(t * 1.5 + i * 2));
      g.beginPath(); g.arc(MOON[0], MOON[1] + 90 * (1 - ss(12.6, 15.6, t)), 205, 0, TAU); line(MID, true);
      const dr = Math.sin(t * 0.12) * 40;
      waves(MOON[0] + 160 - dr, MOON[1] + 330, 380);
    }

    if (T < SURF && B > LIP - 200) {
      // Falling water: a few lines, always moving down.
      const span = 640;
      for (let i = 0; i < 13; i++) {
        const x = FX - HALF + 34 + i * 30.2, len = 150 + 230 * rnd(i + 50), y0 = (rnd(i) * span + t * (420 + 260 * rnd(i + 9))) % span;
        for (let y = Math.floor((T - 500) / span) * span + y0; y < B; y += span) { const a = Math.max(LIP + 26, y), b = Math.min(SURF, y + len); if (b > a) { shape([[x, a], [x, b]]); line(FINE); } }
      }
      g.beginPath(); g.moveTo(FX - HALF - 4, LIP + 4); g.bezierCurveTo(FX - 110, LIP - 16, FX + 90, LIP + 14, FX + HALF + 4, LIP - 4); line(MID);
      wall(-1, 5); wall(1, 2);
    }

    if (B > SURF) {
      const top: Pt[] = []; for (let x = L - 20; x <= R + 20; x += 20) top.push([x, SURF + 6 * Math.sin(x * 0.018 + t * 1.6)]);
      shape(top); line(MID);
      for (let i = 0; i < 7; i++) { const x = Math.floor(L / 330) * 330 + i * 330 + 120 * rnd(i), w = 60 + 60 * rnd(i + 4), y = SURF + 26 + 26 * (i % 2); shape([[x, y], [x + w, y]]); line(FINE); }
      for (let i = 0; i < 16; i++) { const a = (rnd(i) + t * (0.1 + 0.08 * rnd(i + 5))) % 1; g.beginPath(); g.arc(FX + (rnd(i + 11) - 0.5) * 420, SURF + 40 + 300 * Math.sin(a * Math.PI) * (0.4 + 0.6 * rnd(i + 21)), (4 + 9 * rnd(i + 31)) * Math.sin(a * Math.PI), 0, TAU); line(FINE); }
    }

    // Spray thrown off by the climb, behind the climber.
    for (let i = 0; i < 80; i++) {
      const born = i < 56 ? 8 + (i / 56) * 5.4 : 13 + 0.3 * rnd(i), age = t - born;
      if (age < 0 || age > 1.6) continue;
      const f = idx(born), big = i >= 56 ? 1.7 : 1;
      dot(samp(path.x, f) + (rnd(i + 500) - 0.5) * 620 * big * age, samp(path.y, f) - (40 + 420 * rnd(i + 600)) * big * age + 430 * age * age, (2.2 + 3 * rnd(i + 700)) * (1 - age / 1.6));
    }
    creature(t);

    // Foam: one scalloped line at the foot of the fall.
    if (B > SURF - 60) {
      const cs: [number, number, number][] = []; for (let i = 0; i < 13; i++) { const e = i / 12 - 0.5; cs.push([FX + e * 500, SURF + 4 - 9 * Math.abs(Math.sin(t * 2.1 + i * 1.7)), (27 + 9 * rnd(i + 3)) * (1 - 0.7 * Math.abs(e))]); }
      g.save(); g.beginPath(); g.rect(FX - 400, SURF - 200, 800, 203); g.clip(); cs.forEach((c) => dot(c[0], c[1], c[2] + MID / S)); g.fillStyle = NIGHT; cs.forEach((c) => { g.beginPath(); g.arc(c[0], c[1], c[2], 0, TAU); g.fill(); }); g.restore();
    }
    g.restore();

    if (!hero) return;
    // Clear a quiet space behind the words and the header.
    const fade = (gr: CanvasGradient, a: string, b: string) => { gr.addColorStop(0, a); gr.addColorStop(1, b); g.fillStyle = gr; }, off0 = 'rgba(23,23,25,0)', on = 'rgba(23,23,25,.96)';
    if (wide) fade(g.createRadialGradient(0, VH, VH * 0.45, 0, VH, VH * 0.76), on, off0); else fade(g.createLinearGradient(0, VH * 0.44, 0, VH * 0.56), off0, NIGHT);
    g.fillRect(0, 0, VW, VH);
    fade(g.createLinearGradient(0, 40 / S, 0, 110 / S), on, off0); g.fillRect(0, 0, VW, 110 / S);
    fade(g.createLinearGradient(0, VH - 90, 0, VH), off0, NIGHT); g.fillRect(0, VH - 90, VW, 90);
  };
  resize();
  return { draw, resize };
}

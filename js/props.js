/* Dead SectorZ — prop sprites (furniture, trees, street furniture, base objects) built from shaded faces */
(function () {
  'use strict';
  const DSZ = window.DSZ, U = DSZ.U, O = DSZ.O, G3 = DSZ.G3;
  const Props = DSZ.Props = {};
  // furniture Z-heights are defined for the 1.0 character scale; characters draw at 0.90
  // (CH_SCALE in js/render.js), so prop z values shrink by the same factor to keep the
  // furniture/character proportions consistent. x/y footprints are untouched.
  const PROP_Z = 0.9;
  const B = (x0, y0, z0, x1, y1, z1, c, o) => G3.box(x0, y0, z0 * PROP_Z, x1, y1, z1 * PROP_Z, c, o);
  const cache = new Map();
  const PALETTE = [[150, 110, 70], [110, 80, 54], [168, 140, 100], [90, 84, 78]];
  const FAB = [[120, 60, 56], [60, 84, 110], [86, 110, 78], [150, 130, 90], [96, 70, 100], [70, 70, 76]];
  const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
  const grime = (x, w, h, a) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(10,8,6,' + (a || 0.35) + ')'); x.fillStyle = g; x.fillRect(0, 0, w, h); };
  const planks = (x, w, h, n, vert) => { x.fillStyle = 'rgba(0,0,0,0.38)'; for (let i = 1; i < n; i++) { if (vert) x.fillRect(w * i / n, 0, 1.2, h); else x.fillRect(0, h * i / n, w, 1.2); } x.fillStyle = 'rgba(255,255,255,0.08)'; for (let i = 0; i < n; i++) { if (vert) x.fillRect(w * i / n + 1.4, 0, 1, h); else x.fillRect(0, h * i / n + 1.4, w, 1); } };
  const goods = (seed, rows) => (x, w, h) => {
    const r = U.mulberry32(seed); x.fillStyle = 'rgba(14,14,16,0.9)'; x.fillRect(0, 0, w, h);
    for (let row = 0; row < rows; row++) {
      const y = h * (row + 0.15) / rows, hh = h / rows * 0.7;
      x.fillStyle = 'rgba(90,92,98,0.9)'; x.fillRect(0, y + hh, w, 2);
      for (let px = 1; px < w - 3;) { const bw = 3 + r() * 6, bh = hh * (0.55 + r() * 0.45); if (r() < 0.82) { const c = [[200, 60, 50], [60, 120, 190], [220, 190, 60], [80, 160, 90], [220, 220, 210], [200, 120, 50], [150, 80, 150]][(r() * 7) | 0]; x.fillStyle = 'rgb(' + c[0] + ',' + c[1] + ',' + c[2] + ')'; x.fillRect(px, y + hh - bh, bw, bh); x.fillStyle = 'rgba(0,0,0,0.3)'; x.fillRect(px + bw - 1, y + hh - bh, 1, bh); } px += bw + 1; }
    }
    grime(x, w, h, 0.3);
  };
  const doors2 = (x, w, h) => { x.strokeStyle = 'rgba(0,0,0,0.55)'; x.lineWidth = 1.3; x.strokeRect(2, 2, w / 2 - 3, h - 4); x.strokeRect(w / 2 + 1, 2, w / 2 - 3, h - 4); x.fillStyle = 'rgba(220,220,225,0.7)'; x.fillRect(w / 2 - 4, h * 0.4, 2, 6); x.fillRect(w / 2 + 2, h * 0.4, 2, 6); grime(x, w, h, 0.3); };
  const drawers = (n) => (x, w, h) => { for (let i = 0; i < n; i++) { const y = h * i / n; x.strokeStyle = 'rgba(0,0,0,0.5)'; x.lineWidth = 1.2; x.strokeRect(2, y + 2, w - 4, h / n - 3); x.fillStyle = 'rgba(210,210,215,0.7)'; x.fillRect(w / 2 - 5, y + h / n / 2 - 1, 10, 2); } grime(x, w, h, 0.25); };

  // ---- shared TV screen content: a dead "emergency broadcast" (CRT). Drawn tiny on the world
  // prop and enlarged + animated in the interaction popup, so both show the same channel.
  // t = seconds (animation), seed = per-TV offset so different sets look distinct.
  let tvNoise = null;
  function tvNoiseTile() {
    if (tvNoise) return tvNoise;
    const [c, x] = U.canvas2d(64, 64), id = x.createImageData(64, 64), d = id.data;
    for (let i = 0; i < d.length; i += 4) { const v = (Math.random() * 255) | 0; d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255; }
    x.putImageData(id, 0, 0); tvNoise = c; return c;
  }
  // ---- TV channels. Channel 1 is the existing dead emergency broadcast (unchanged).
  // Channels 2-4 are drawn by Props.tvDrawChannel below; the world prop always shows
  // channel 1 so the tiny in-world screens keep their original look.
  Props.TV_CHANNELS = 4;
  Props.TV_CHANNEL_NAMES = ['Emergency Broadcast', 'Commentary', 'No Signal', 'Terminal'];

  // Channel 2: BREAKING NEWS. A full newsroom set - a wall of glowing monitors, a commentator
  // at the desk, a shaky live field inset with smoke and fire glow, a pulsing red banner, an
  // animated lower third and a scrolling ticker. Purely visual, no gameplay effect. In-world
  // (tiny) screens use a compact variant so the world props stay cheap and readable.
  function tvChannel2(x, w, h, t, seed) {
    const small = h < 60;
    x.save();
    // ---------- newsroom backdrop
    const bg = x.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#121822'); bg.addColorStop(1, '#07090d');
    x.fillStyle = bg; x.fillRect(0, 0, w, h);

    if (!small) {
      // wall of glowing monitors behind the presenter (right half of the frame)
      const mc = 4, mr = 2, mw = w * 0.062, mhh = h * 0.072;
      for (let r = 0; r < mr; r++) for (let c = 0; c < mc; c++) {
        const mx = w * 0.475 + c * mw * 1.22, my = h * 0.155 + r * mhh * 1.32;
        const fl = 0.5 + 0.5 * Math.sin(t * 2.6 + c * 1.9 + r * 2.2 + seed);
        x.fillStyle = 'rgba(74,116,168,' + (0.09 + fl * 0.15).toFixed(3) + ')';
        x.fillRect(mx, my, mw, mhh);
        x.strokeStyle = 'rgba(8,10,14,0.85)'; x.lineWidth = Math.max(1, w * 0.0018);
        x.strokeRect(mx, my, mw, mhh);
      }

      // ---------- live field inset (LEFT side): handheld street shot, smoke and fire
      const ix = w * 0.045, iy = h * 0.145, iw = w * 0.375, ih = h * 0.33;
      const shake = (Math.sin(t * 7.3) + Math.sin(t * 11.7) * 0.6) * w * 0.0022;
      x.save(); x.beginPath(); x.rect(ix, iy, iw, ih); x.clip();
      const st = x.createLinearGradient(0, iy, 0, iy + ih);
      st.addColorStop(0, '#2b3138'); st.addColorStop(0.55, '#3b3026'); st.addColorStop(1, '#191411');
      x.fillStyle = st; x.fillRect(ix, iy, iw, ih);
      // distant building blocks
      x.fillStyle = 'rgba(18,20,26,0.8)';
      for (let i = 0; i < 6; i++) { const bw = iw / 8, bh = ih * (0.22 + ((i * 41 + seed) % 34) / 100); x.fillRect(ix + i * bw * 1.2 + shake, iy + ih - bh, bw, bh); }
      // fire glow from the street
      const fg = x.createRadialGradient(ix + iw * 0.33, iy + ih * 0.80, 2, ix + iw * 0.33, iy + ih * 0.80, iw * 0.45);
      fg.addColorStop(0, 'rgba(255,152,52,' + (0.46 + 0.16 * Math.sin(t * 9)).toFixed(3) + ')');
      fg.addColorStop(1, 'rgba(255,120,40,0)');
      x.fillStyle = fg; x.fillRect(ix, iy, iw, ih);
      // drifting smoke columns
      for (let i = 0; i < 5; i++) {
        const ph = (t * 0.09 + i * 0.21 + seed * 0.01) % 1;
        x.fillStyle = 'rgba(124,126,132,' + (0.15 * (1 - ph)).toFixed(3) + ')';
        x.beginPath(); x.arc(ix + iw * (0.18 + i * 0.16) + shake * 3, iy + ih * (0.82 - ph * 0.72), iw * (0.05 + ph * 0.1), 0, 7); x.fill();
      }
      // running silhouettes
      x.fillStyle = 'rgba(11,11,13,0.85)';
      for (let i = 0; i < 3; i++) {
        const px = ix + ((t * (26 + i * 9) + i * 95) % (iw + 40)) - 20;
        const hy = iy + ih * 0.70;
        x.fillRect(px, hy, iw * 0.021, ih * 0.2);
        x.beginPath(); x.arc(px + iw * 0.0105, hy - ih * 0.03, iw * 0.017, 0, 7); x.fill();
      }
      x.restore();
      // inset frame + LIVE badge
      x.strokeStyle = 'rgba(200,72,60,0.92)'; x.lineWidth = Math.max(2, w * 0.0038);
      x.strokeRect(ix, iy, iw, ih);
      x.fillStyle = 'rgba(10,12,16,0.86)'; x.fillRect(ix + iw * 0.03, iy + ih * 0.055, iw * 0.235, ih * 0.165);
      x.globalAlpha = (Math.sin(t * 4.2 + seed) > 0) ? 1 : 0.25;
      x.fillStyle = '#e0403a'; x.beginPath(); x.arc(ix + iw * 0.058, iy + ih * 0.137, iw * 0.019, 0, 7); x.fill();
      x.globalAlpha = 1;
      x.fillStyle = 'rgba(238,238,244,0.95)'; x.textAlign = 'left'; x.textBaseline = 'middle';
      x.font = 'bold ' + Math.round(h * 0.032) + 'px Rajdhani, sans-serif';
      x.fillText('LIVE', ix + iw * 0.09, iy + ih * 0.135);
      // location caption on the inset
      x.fillStyle = 'rgba(8,10,14,0.8)'; x.fillRect(ix + iw * 0.03, iy + ih - ih * 0.155, iw * 0.52, ih * 0.13);
      x.fillStyle = 'rgba(220,216,208,0.9)'; x.font = 'bold ' + Math.round(h * 0.028) + 'px Rajdhani, sans-serif';
      x.fillText('DOWNTOWN · 5TH & MAIN', ix + iw * 0.05, iy + ih - ih * 0.09);

      // ---------- presenter (right side of frame; desk is drawn later, over the lower body)
      const cx = w * 0.715, cy = h * 0.335, hr = Math.min(w, h) * 0.115;
      // everything below is anchored to the head so the body always meets the neck
      const sy = cy + hr * 0.90;                 // shoulder line, just under the chin
      const bw = hr * 1.55;                      // half-width of the shoulders
      const deskY = h * 0.615;
      // shoulders in a suit
      x.fillStyle = '#242a36';
      x.beginPath();
      x.moveTo(cx - bw, deskY);
      x.quadraticCurveTo(cx - bw * 0.92, sy + hr * 0.10, cx - hr * 0.42, sy);
      x.lineTo(cx + hr * 0.42, sy);
      x.quadraticCurveTo(cx + bw * 0.92, sy + hr * 0.10, cx + bw, deskY);
      x.closePath(); x.fill();
      // shirt V
      x.fillStyle = '#d8dce2';
      x.beginPath();
      x.moveTo(cx - hr * 0.40, sy + hr * 0.02); x.lineTo(cx + hr * 0.40, sy + hr * 0.02);
      x.lineTo(cx + hr * 0.22, sy + hr * 0.75); x.lineTo(cx - hr * 0.22, sy + hr * 0.75);
      x.closePath(); x.fill();
      // tie
      x.fillStyle = '#8e2f2c';
      x.beginPath();
      x.moveTo(cx - hr * 0.10, sy + hr * 0.08); x.lineTo(cx + hr * 0.10, sy + hr * 0.08);
      x.lineTo(cx + hr * 0.15, sy + hr * 0.78); x.lineTo(cx - hr * 0.15, sy + hr * 0.78);
      x.closePath(); x.fill();
      // lapels
      x.fillStyle = '#1b202a';
      x.beginPath();
      x.moveTo(cx - hr * 0.42, sy); x.lineTo(cx - hr * 0.12, sy + hr * 0.80); x.lineTo(cx - hr * 0.42, sy + hr * 0.80);
      x.closePath(); x.fill();
      x.beginPath();
      x.moveTo(cx + hr * 0.42, sy); x.lineTo(cx + hr * 0.12, sy + hr * 0.80); x.lineTo(cx + hr * 0.42, sy + hr * 0.80);
      x.closePath(); x.fill();
      // head
      x.fillStyle = '#c8a688'; x.beginPath(); x.arc(cx, cy, hr, 0, 7); x.fill();
      // neck
      x.fillStyle = '#b08f72'; x.fillRect(cx - hr * 0.24, cy + hr * 0.72, hr * 0.48, hr * 0.32);
      // hair
      x.fillStyle = '#2b211a'; x.beginPath();
      x.arc(cx, cy - hr * 0.24, hr * 1.03, Math.PI * 1.06, Math.PI * 1.94); x.fill();
      // eyes (blink)
      const blink = (t * 0.42 % 1) < 0.045;
      x.fillStyle = '#20242c';
      if (blink) { x.fillRect(cx - hr * 0.46, cy - hr * 0.09, hr * 0.22, Math.max(1, hr * 0.045)); x.fillRect(cx + hr * 0.24, cy - hr * 0.09, hr * 0.22, Math.max(1, hr * 0.045)); }
      else { x.beginPath(); x.arc(cx - hr * 0.35, cy - hr * 0.07, hr * 0.095, 0, 7); x.fill(); x.beginPath(); x.arc(cx + hr * 0.35, cy - hr * 0.07, hr * 0.095, 0, 7); x.fill(); }
      // brows
      x.strokeStyle = '#2b211a'; x.lineWidth = Math.max(1, hr * 0.1);
      x.beginPath(); x.moveTo(cx - hr * 0.48, cy - hr * 0.26); x.lineTo(cx - hr * 0.2, cy - hr * 0.29);
      x.moveTo(cx + hr * 0.2, cy - hr * 0.29); x.lineTo(cx + hr * 0.48, cy - hr * 0.26); x.stroke();
      // talking mouth
      const speak = (Math.sin(t * 9.2 + seed) * 0.5 + 0.5) * (Math.sin(t * 2.3) > -0.35 ? 1 : 0);
      const mh = Math.max(hr * 0.045, hr * 0.2 * speak);
      x.fillStyle = '#5a2a2e'; x.beginPath();
      if (x.ellipse) x.ellipse(cx, cy + hr * 0.42, hr * 0.22, mh, 0, 0, 7); else x.arc(cx, cy + hr * 0.42, hr * 0.2, 0, 7);
      x.fill();
      // ---------- desk (drawn over the lower body so the presenter reads as seated behind it)
      const dy = deskY;
      x.fillStyle = '#241d18'; x.fillRect(0, dy, w, h - dy);
      const dt2 = x.createLinearGradient(0, dy, 0, dy + h * 0.06);
      dt2.addColorStop(0, 'rgba(126,104,80,0.55)'); dt2.addColorStop(1, 'rgba(126,104,80,0)');
      x.fillStyle = dt2; x.fillRect(0, dy, w, h * 0.06);
      x.fillStyle = 'rgba(255,255,255,0.10)'; x.fillRect(0, dy, w, Math.max(1, h * 0.004));
      // desk front branding
      x.fillStyle = 'rgba(200,60,48,0.20)'; x.fillRect(w * 0.045, dy + h * 0.075, w * 0.20, h * 0.10);
      x.fillStyle = 'rgba(255,255,255,0.10)'; x.font = 'bold ' + Math.round(h * 0.038) + 'px Rajdhani, sans-serif';
      x.textAlign = 'left'; x.textBaseline = 'middle';
      x.fillText('CH 7', w * 0.062, dy + h * 0.125);
      // presenter's hand resting on the desk, tapping while he talks
      const tapY = Math.abs(Math.sin(t * 3.1 + seed * 0.5)) * h * 0.008;
      x.fillStyle = '#c8a688';
      x.beginPath(); x.ellipse ? x.ellipse(cx + hr * 1.6, dy + h * 0.028 - tapY, hr * 0.30, hr * 0.19, -0.2, 0, 7) : x.arc(cx + hr * 1.6, dy + h * 0.028, hr * 0.24, 0, 7); x.fill();
      // papers on the desk
      x.fillStyle = 'rgba(226,222,212,0.88)';
      x.fillRect(cx + hr * 2.35, dy + h * 0.012, w * 0.075, h * 0.032);
      x.fillStyle = 'rgba(180,176,168,0.75)';
      for (let i = 1; i <= 3; i++) x.fillRect(cx + hr * 2.45, dy + h * 0.012 + i * h * 0.007, w * 0.055, Math.max(1, h * 0.0025));

      // ---------- BREAKING NEWS banner (top)
      const bh = h * 0.098;
      x.fillStyle = '#a51f1a'; x.fillRect(0, 0, w, bh);
      x.fillStyle = '#d0271f'; x.fillRect(w * 0.155, 0, w * 0.845, bh);   // lighter sweep panel
      // shimmer sweep
      const shx = ((t * 0.35) % 1) * (w * 1.4) - w * 0.2;
      const shg = x.createLinearGradient(shx, 0, shx + w * 0.18, 0);
      shg.addColorStop(0, 'rgba(255,255,255,0)'); shg.addColorStop(0.5, 'rgba(255,255,255,0.16)'); shg.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = shg; x.fillRect(0, 0, w, bh);
      // LIVE block on the left
      x.fillStyle = '#0b0d11'; x.fillRect(0, 0, w * 0.145, bh);
      x.globalAlpha = (Math.sin(t * 5) > 0) ? 1 : 0.3;
      x.fillStyle = '#e0403a'; x.beginPath(); x.arc(w * 0.035, bh * 0.5, bh * 0.17, 0, 7); x.fill();
      x.globalAlpha = 1;
      x.fillStyle = 'rgba(240,240,246,0.95)'; x.textAlign = 'left'; x.textBaseline = 'middle';
      x.font = 'bold ' + Math.round(bh * 0.42) + 'px Rajdhani, sans-serif';
      x.fillText('LIVE', w * 0.058, bh * 0.52);
      // headline
      x.fillStyle = '#ffffff'; x.font = 'bold ' + Math.round(bh * 0.55) + 'px Rajdhani, sans-serif';
      x.fillText('BREAKING NEWS', w * 0.175, bh * 0.54);
      // pulsing underline
      x.globalAlpha = 0.55 + 0.45 * Math.abs(Math.sin(t * 2.1));
      x.fillStyle = '#ffffff'; x.fillRect(w * 0.175, bh * 0.84, w * 0.36, Math.max(1.5, bh * 0.055));
      x.globalAlpha = 1;
      // clock
      const mins = Math.floor((t * 0.6) % 60), hrs = 21 + Math.floor((t * 0.6) / 60) % 6;
      x.fillStyle = 'rgba(255,255,255,0.9)'; x.textAlign = 'right';
      x.font = 'bold ' + Math.round(bh * 0.42) + 'px Rajdhani, sans-serif';
      x.fillText('21:' + String(mins).padStart(2, '0'), w - w * 0.03, bh * 0.54);

      // ---------- animated lower third (slides in from the left, sits above the desk)
      const cyc = (t + seed * 0.31) % 11;
      let lt = 0;
      if (cyc < 0.45) lt = cyc / 0.45; else if (cyc < 8.7) lt = 1; else lt = Math.max(0, 1 - (cyc - 8.7) / 0.55);
      if (lt > 0.01) {
        const ly = h * 0.40, lh = h * 0.10, off = (1 - lt) * w * 0.52;
        x.fillStyle = 'rgba(8,10,14,0.88)'; x.fillRect(w * 0.035 - off, ly, w * 0.38, lh);
        x.fillStyle = '#c8271f'; x.fillRect(w * 0.035 - off, ly, w * 0.007, lh);
        x.fillStyle = 'rgba(255,255,255,0.96)'; x.textAlign = 'left'; x.textBaseline = 'middle';
        x.font = 'bold ' + Math.round(h * 0.045) + 'px Rajdhani, sans-serif';
        x.fillText('NORAK VALE', w * 0.052 - off, ly + lh * 0.34);
        x.fillStyle = 'rgba(192,192,200,0.9)'; x.font = Math.round(h * 0.03) + 'px Rajdhani, sans-serif';
        x.fillText('OUTBREAK DESK', w * 0.052 - off, ly + lh * 0.72);
      }

      // ---------- scrolling ticker along the bottom
      const tk = h * 0.105, ty = h - tk;
      x.fillStyle = 'rgba(6,8,12,0.94)'; x.fillRect(0, ty, w, tk);
      x.fillStyle = '#c8271f'; x.fillRect(0, ty, w * 0.115, tk);
      x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.font = 'bold ' + Math.round(tk * 0.46) + 'px Rajdhani, sans-serif';
      x.fillText('NEWS', w * 0.0575, ty + tk * 0.54);
      x.save(); x.beginPath(); x.rect(w * 0.12, ty, w * 0.88, tk); x.clip();
      x.fillStyle = 'rgba(242,234,208,0.94)'; x.textAlign = 'left';
      x.font = 'bold ' + Math.round(tk * 0.5) + 'px Rajdhani, sans-serif';
      const msg = '  BREAKING: VIOLENT INCIDENTS REPORTED DOWNTOWN   \u2022   RESIDENTS TOLD TO STAY INDOORS AND LOCK THEIR DOORS   \u2022   CHECKPOINTS ON ROUTE 9   \u2022   DO NOT APPROACH THE INFECTED   \u2022   ';
      const tw = x.measureText(msg).width;
      const scroll = (t * 62) % (tw + w * 0.88);
      x.fillText(msg, w * 0.12 - scroll, ty + tk * 0.54);
      x.fillText(msg, w * 0.12 - scroll + tw, ty + tk * 0.54);
      x.restore();

      // ---------- CRT treatment
      x.fillStyle = 'rgba(0,0,0,0.20)';
      for (let yy = 0; yy < h; yy += 3) x.fillRect(0, yy, w, 1);
      const vg = x.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.72);
      vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.5)');
      x.fillStyle = vg; x.fillRect(0, 0, w, h);
      // faint flicker
      const fl2 = 0.96 + 0.04 * Math.sin(t * 13);
      x.fillStyle = 'rgba(0,0,0,' + ((1 - fl2) * 0.5).toFixed(3) + ')'; x.fillRect(0, 0, w, h);
    } else {
      // compact variant for the tiny in-world screens
      x.fillStyle = '#a51f1a'; x.fillRect(0, 0, w, h * 0.3);
      const cxs = w * 0.32, cys = h * 0.66, hr2 = Math.min(w, h) * 0.22;
      x.fillStyle = '#242a36'; x.fillRect(w * 0.05, h * 0.86, w * 0.5, h * 0.14);
      x.fillStyle = '#c8a688'; x.beginPath(); x.arc(cxs, cys, hr2, 0, 7); x.fill();
      x.fillStyle = 'rgba(255,150,50,0.5)'; x.fillRect(w * 0.68, h * 0.4, w * 0.26, h * 0.4);
      x.fillStyle = 'rgba(255,255,255,0.85)'; x.fillRect(0, h * 0.86, w, h * 0.14);
    }
    x.restore();
  }

  // Channel 3: dead air. No picture, no signal at all - just a dark screen and the set's own
  // faint glow, so it reads as "this channel is empty".
  function tvChannel3(x, w, h, t, seed) {
    x.fillStyle = '#05070a'; x.fillRect(0, 0, w, h);
    const small = h < 60;
    // very faint horizontal interference, no image content
    x.globalAlpha = small ? 0.05 : 0.09;
    x.fillStyle = '#9fb4c8';
    for (let i = 0; i < 5; i++) { const yy = ((t * (12 + i * 3) + i * 37 + seed) % (h + 20)) - 10; x.fillRect(0, yy, w, 1); }
    x.globalAlpha = 1;
    if (!small) {
      x.fillStyle = 'rgba(150,158,168,0.35)'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.font = 'bold ' + Math.round(h * 0.06) + 'px Rajdhani, sans-serif';
      x.fillText('NO SIGNAL', w / 2, h / 2);
    }
    // vignette so the dark screen still looks like glass
    const vg = x.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.2, w / 2, h / 2, Math.max(w, h) * 0.7);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.85)'); x.fillStyle = vg; x.fillRect(0, 0, w, h);
  }

  // Channel 4: a captured computer terminal - green phosphor text on black, a live "intrusion"
  // scrolling past, and the attacker's handle burned into the foreground. Retro monospace, with
  // a blinking block cursor, scanlines and a slight phosphor burn. Purely visual.
  const TV4_HANDLE = 'PAJTI';
  function tvChannel4(x, w, h, t, seed) {
    const small = h < 60;
    const MONO = 'bold {S}px "Courier New", Consolas, monospace';
    const fs = (s) => MONO.replace('{S}', Math.round(s));
    // black glass with a faint green cast
    x.save();
    x.fillStyle = '#020604'; x.fillRect(0, 0, w, h);

    if (!small) {
      const lh = h * 0.045;                       // line height
      const fsz = h * 0.036;                      // font size
      const pad = w * 0.045;
      x.font = fs(fsz); x.textAlign = 'left'; x.textBaseline = 'middle';

      // A scripted intrusion transcript, revealed line by line on a loop.
      const lines = [
        ['> CONNECTING TO NODE 07 ......', '#2f8f4a'],
        ['> HANDSHAKE OK', '#2f8f4a'],
        ['> BYPASSING FIREWALL [########] 100%', '#43d06a'],
        ['!! INTRUSION DETECTED ON SUBNET 10.0.7', '#e0d24a'],
        ['> ESCALATING PRIVILEGES', '#43d06a'],
        ['> DUMPING PATIENT RECORDS  4,182 FILES', '#43d06a'],
        ['> OVERWRITING BACKUPS ...', '#e0d24a'],
        ['!! ALL NODES COMPROMISED', '#e05a4a'],
        ['> LEAVING SIGNATURE', '#2f8f4a'],
        ['> CONNECTION CLOSED', '#2f8f4a']
      ];
      const CYCLE = 15;                            // seconds per full transcript
      const local = (t + seed * 0.37) % CYCLE;
      const perLine = CYCLE / (lines.length + 3);
      const shown = Math.min(lines.length, Math.floor(local / perLine) + 1);
      const top = h * 0.165;
      for (let i = 0; i < shown; i++) {
        const y = top + i * lh;
        if (y > h * 0.555) break;
        const txt = lines[i][0], col = lines[i][1];
        // newest line types itself in, older lines are complete
        const isLast = i === shown - 1;
        const n = isLast ? Math.max(1, Math.floor(txt.length * Math.min(1, (local % perLine) / (perLine * 0.65)))) : txt.length;
        x.globalAlpha = 1 - i * 0.045;
        x.fillStyle = col;
        x.fillText(txt.slice(0, n), pad, y);
        x.globalAlpha = 1;
      }
      // blinking block cursor after the last line (only inside the log area)
      const cy = top + (shown - 1) * lh;
      const lastTxt = lines[Math.min(shown - 1, lines.length - 1)][0];
      const cw = x.measureText(lastTxt).width;
      if (cy < h * 0.555 && Math.sin(t * 6) > -0.2) {
        x.fillStyle = '#43d06a';
        x.fillRect(pad + cw + fsz * 0.2, cy - fsz * 0.42, fsz * 0.5, fsz * 0.84);
      }

      // header line
      x.fillStyle = 'rgba(47,143,74,0.75)'; x.font = fs(fsz * 0.8);
      x.fillText('TERM-07 / ROOT SHELL            ' + (Math.sin(t * 0.7) > -0.6 ? 'REC *' : '      '), pad, h * 0.085);
      x.fillRect(pad, h * 0.115, w - pad * 2, Math.max(1, h * 0.004));

      // ---- the signature: PAJTI..., huge, on a dark band so the log above stays readable
      const bandTop = h * 0.585, bandBot = h * 0.845;
      x.fillStyle = 'rgba(1,6,3,0.92)'; x.fillRect(0, bandTop, w, bandBot - bandTop);
      x.fillStyle = 'rgba(67,208,106,0.38)';
      x.fillRect(0, bandTop, w, Math.max(1, h * 0.0032));
      x.fillRect(0, bandBot - Math.max(1, h * 0.0032), w, Math.max(1, h * 0.0032));
      const pulse = 0.55 + 0.45 * Math.abs(Math.sin(t * 1.6 + seed * 0.2));
      const BIG_TEXT = TV4_HANDLE + '...';
      // auto-fit: pick the largest size that still leaves margins on both sides
      let big = Math.round(h * 0.30);
      x.font = fs(big);
      const maxW = w * 0.88;
      const tw0 = x.measureText(BIG_TEXT).width;
      if (tw0 > maxW) { big = Math.floor(big * maxW / tw0); x.font = fs(big); }
      const bigY = bandTop + (bandBot - bandTop) * 0.46;
      x.textAlign = 'center'; x.textBaseline = 'middle';
      // phosphor glow layers
      x.fillStyle = 'rgba(40,190,90,' + (0.10 * pulse).toFixed(3) + ')';
      x.fillText(BIG_TEXT, w / 2, bigY);
      x.fillStyle = 'rgba(60,230,110,' + (0.20 * pulse).toFixed(3) + ')';
      x.fillText(BIG_TEXT, w / 2, bigY);
      // core glyphs, glitching horizontally in short bursts
      const glitch = (Math.sin(t * 9.1) > 0.93) ? (Math.random() - 0.5) * w * 0.02 : 0;
      x.fillStyle = '#7dff9e';
      x.fillText(BIG_TEXT, w / 2 + glitch, bigY);
      // RGB split on the glitch frames
      if (glitch !== 0) {
        x.globalAlpha = 0.5; x.fillStyle = '#ff4a6a';
        x.fillText(BIG_TEXT, w / 2 + glitch - w * 0.004, bigY);
        x.fillStyle = '#4ad8ff';
        x.fillText(BIG_TEXT, w / 2 + glitch + w * 0.004, bigY);
        x.globalAlpha = 1;
      }
      // caption under the handle
      x.textAlign = 'center';
      x.font = fs(h * 0.033); x.fillStyle = 'rgba(120,230,150,0.62)';
      x.fillText('WE ARE BACK', w / 2, bandBot - h * 0.045);

      // scanlines + phosphor vignette + flicker
      x.fillStyle = 'rgba(0,0,0,0.34)';
      for (let yy = 0; yy < h; yy += 3) x.fillRect(0, yy, w, 1);
      const vg = x.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.26, w / 2, h / 2, Math.max(w, h) * 0.72);
      vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.78)');
      x.fillStyle = vg; x.fillRect(0, 0, w, h);
      const fl = 0.9 + 0.1 * Math.sin(t * 17);
      x.fillStyle = 'rgba(0,0,0,' + ((1 - fl) * 0.35).toFixed(3) + ')'; x.fillRect(0, 0, w, h);
      // rolling bright bar, like a failing CRT
      const by = ((t * 0.22) % 1) * (h + 30) - 15;
      const bg = x.createLinearGradient(0, by - 10, 0, by + 10);
      bg.addColorStop(0, 'rgba(90,255,140,0)'); bg.addColorStop(0.5, 'rgba(90,255,140,0.08)'); bg.addColorStop(1, 'rgba(90,255,140,0)');
      x.fillStyle = bg; x.fillRect(0, by - 10, w, 20);
    } else {
      // compact variant: green block glyphs only
      x.fillStyle = 'rgba(40,150,70,0.5)'; x.fillRect(0, 0, w, h * 0.18);
      x.fillStyle = '#7dff9e'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.font = 'bold ' + Math.max(5, Math.round(h * 0.34)) + 'px monospace';
      x.fillText(TV4_HANDLE, w / 2, h * 0.56);
    }
    x.restore();
  }

  // Public entry point for the enlarged popup: channel 1 keeps the original broadcast art.
  Props.tvDrawChannel = function (x, w, h, t, seed, ch) {
    if (ch === 2) return tvChannel2(x, w, h, t || 0, seed || 0);
    if (ch === 3) return tvChannel3(x, w, h, t || 0, seed || 0);
    if (ch === 4) return tvChannel4(x, w, h, t || 0, seed || 0);
    return Props.tvDraw(x, w, h, t, seed);
  };

  // ------------------------------------------------------------------ computer screen
  // The office computer on the police desk shows a small terminal: a suspect board, a city
  // map built from the real building footprints, and a case note. Drawn entirely on canvas,
  // so it reuses the same popup machinery as the TV and costs no extra DOM.
  Props.PC_TABS = ['SUSPECTS', 'CITY MAP', 'CASE FILE'];

  const PC_SUSPECTS = [
    { name: 'LEON DE LA VEGA', status: 'WANTED', col: '#e05a4a', note: 'Armed robbery, assault on an officer. Last seen north of the river.' },
    { name: 'MARA KOVAC', status: 'IN CUSTODY', col: '#4ad07a', note: 'Possession. Picked up at the gas station, talking freely.' },
    { name: 'IVAN HORVAT', status: 'WANTED', col: '#e05a4a', note: 'Homicide. Dropped out of sight the night the roadblock fell.' },
    { name: 'ANA MILIC', status: 'MISSING', col: '#e8b04a', note: 'Reported missing three days ago. Last address on Elm Street.' },
    { name: 'DUSAN PETROVIC', status: 'RELEASED', col: '#7a8a92', note: 'Questioned over the warehouse fire. No charge.' },
    { name: 'SOFIA BRANKOVIC', status: 'WANTED', col: '#e05a4a', note: 'Forgery, fraud. Believed to be travelling with de la Vega.' }
  ];

  let pcMapCache = null;
  function pcBuildMap() {
    if (pcMapCache) return pcMapCache;
    const C = DSZ.C, W = DSZ.World, k = 2;
    const [c, x] = U.canvas2d(C.W * k, C.H * k);
    x.fillStyle = '#0a0f14'; x.fillRect(0, 0, C.W * k, C.H * k);
    // streets first, so buildings sit on top of them
    x.fillStyle = '#19212a';
    for (let y = 0; y < C.H; y++) for (let xx = 0; xx < C.W; xx++)
      if (W.roadMask[y * C.W + xx]) x.fillRect(xx * k, y * k, k, k);
    // building footprints, coloured by what they are
    const K = { police: '#4a7ad0', hospital: '#b8534a', shop: '#3f7350', super: '#3f7350', diner: '#7a6634',
                warehouse: '#525a64', church: '#6f5a80', gasstore: '#7a5430', house: '#33404c' };
    for (const b of W.blds) {
      if (!b) continue;
      x.fillStyle = K[b.kind] || '#33404c';
      x.fillRect(b.x * k, b.y * k, b.w * k, b.h * k);
      x.strokeStyle = 'rgba(0,0,0,0.5)'; x.lineWidth = 1;
      x.strokeRect(b.x * k + 0.5, b.y * k + 0.5, b.w * k - 1, b.h * k - 1);
    }
    pcMapCache = { c, k };
    return pcMapCache;
  }

  Props.pcResetMap = function () { pcMapCache = null; };

  // Town-map landmark labels, shared by the town map (ui.js) and the police terminal map so the
  // two always agree. The six civic sites keep the big label; shops and diners get a smaller one
  // on a dark plate. Shops in one block can sit 8 tiles apart, which is narrower than the word,
  // so a label that would collide is nudged a line up or down and gets a leader back to its
  // building. If every line is taken the label is dropped: one missing label beats a stack of
  // unreadable text.
  Props.poiLabels = function (x, project, o) {
    const boxes = [];
    const hits = a => boxes.some(b => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1]);
    const list = (DSZ.Gen.poi || []).filter(q => o.minor !== false || !q.minor).slice().sort((a, b) => (a.minor ? 1 : 0) - (b.minor ? 1 : 0));
    x.textAlign = 'center'; x.textBaseline = 'alphabetic';
    for (const q of list) {
      const s = project(q.x, q.y), sx = s[0], sy = s[1];
      const minor = !!q.minor, plate = minor || o.mainPlate;
      x.font = minor ? o.minorFont : o.mainFont;
      const txt = minor || o.upper ? q.name.toUpperCase() : q.name;
      const tw = x.measureText(txt).width, lh = minor ? o.minorH : o.mainH;
      const bw = tw + 6, bh = lh + 4;
      let box = null, shift = 0;
      for (const d of [0, -bh, bh, -2 * bh, 2 * bh]) {
        const cand = [sx - bw / 2, sy - lh - 2 + d, sx + bw / 2, sy - lh - 2 + d + bh];
        if (!hits(cand)) { box = cand; shift = d; break; }
      }
      if (!box) continue;
      boxes.push(box);
      if (plate) {
        // leader first, so the plate covers its end
        if (shift) {
          x.strokeStyle = o.plate; x.lineWidth = 1.4; x.beginPath();
          x.moveTo(sx, sy); x.lineTo(sx, shift < 0 ? box[3] : box[1]); x.stroke();
        }
        x.fillStyle = o.plate; x.fillRect(box[0], box[1], bw, bh);
        x.fillStyle = minor ? o.minorColor : o.mainColor;
        x.fillText(txt, sx, box[3] - 4);
      } else {
        x.strokeStyle = o.stroke; x.lineWidth = o.strokeW;
        x.strokeText(txt, sx, sy);
        x.fillStyle = o.mainColor; x.fillText(txt, sx, sy);
      }
    }
  };

  // ---- Police badge, drawn in the terminal's header.
  // A shield is the one shape everyone reads as "police" at a glance, and at this size (about
  // 37 px tall on a 1080-wide canvas) an emblem inside it would turn to mush once the canvas is
  // resampled down to its CSS width. So it is a gold rim, a navy field and a single star: three
  // solid fills, no text, no gradient. Shapes are built from the centre and a height, so the
  // badge scales with the header instead of needing a second set of numbers.
  function pcShieldPath(x, cx, cy, s) {
    const w = s * 0.80, hh = s, top = cy - hh / 2, bot = cy + hh / 2;
    const l = cx - w / 2, r = cx + w / 2;
    x.beginPath();
    x.moveTo(l, top + hh * 0.14);
    x.quadraticCurveTo(cx, top - hh * 0.03, r, top + hh * 0.14);   // gently domed shoulders
    x.lineTo(r, top + hh * 0.46);
    x.quadraticCurveTo(r, top + hh * 0.80, cx, bot);               // sides sweep to the point
    x.quadraticCurveTo(l, top + hh * 0.80, l, top + hh * 0.46);
    x.closePath();
  }
  function pcStar(x, cx, cy, r, rot) {
    x.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = rot + i * Math.PI / 5, rr = (i & 1) ? r * 0.42 : r;
      const px = cx + Math.cos(a) * rr, py = cy + Math.sin(a) * rr;
      if (i === 0) x.moveTo(px, py); else x.lineTo(px, py);
    }
    x.closePath();
  }
  function pcBadge(x, cx, cy, s) {
    pcShieldPath(x, cx, cy, s);
    x.fillStyle = '#e8b04a'; x.fill();                    // gold rim
    pcShieldPath(x, cx, cy, s * 0.80);
    x.fillStyle = '#16283c'; x.fill();                    // navy field
    pcStar(x, cx, cy - s * 0.03, s * 0.21, -Math.PI / 2);
    x.fillStyle = '#e8b04a'; x.fill();                    // point up
  }

  // The terminal is read sitting at a desk, so it has to stay legible at the popup's real
  // on-screen size, not just at canvas resolution. The canvas is drawn at 1080x660 and scaled
  // down by CSS, and every size below is a fraction of that height - so the whole screen
  // rescales from one place instead of drifting out of proportion.
  Props.pcDraw = function (x, w, h, t, tab) {
    t = t || 0;
    const MONO = '"Courier New", Consolas, monospace';
    const font = (s, b) => (b ? 'bold ' : '') + Math.max(8, Math.round(s)) + 'px ' + MONO;
    const AMBER = '#e8b04a', GREEN = '#5fe08c', DIM = '#a2b2bc', RED = '#f08a7e', TEXT = '#dbe5ec';
    const S = DSZ.Game && DSZ.Game.S;
    let clock = '03:00';
    if (S) {
      const hh = Math.floor(S.hour) % 24, mm = Math.floor((S.hour % 1) * 60);
      clock = String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0');
    }

    x.save();
    x.fillStyle = '#070b0f'; x.fillRect(0, 0, w, h);
    // Faint CRT scanlines. Spaced 4px, not 3: the canvas is resampled down to its CSS size, and
    // a 1-in-3 pattern turns into a moire grid at that scale rather than reading as scanlines.
    x.fillStyle = 'rgba(0,0,0,0.14)';
    for (let yy = 0; yy < h; yy += 4) x.fillRect(0, yy, w, 1);

    const headH = Math.round(h * 0.105);
    const fy = h - Math.round(h * 0.052);              // top of the footer bar
    const top = headH + Math.round(h * 0.042);         // first content baseline
    const pad = Math.round(w * 0.035);
    const bodyW = w - pad * 2;

    // ---- header bar
    x.fillStyle = '#0d141a'; x.fillRect(0, 0, w, headH);
    x.fillStyle = 'rgba(74,122,208,0.55)'; x.fillRect(0, headH - 2, w, 2);
    x.textAlign = 'left'; x.textBaseline = 'middle';
    // Badge first, then the name. The badge is sized from the header height and the text starts
    // after it, so neither can overlap the other at any popup size.
    const padX = Math.round(w * 0.028);
    const badgeS = headH * 0.62;
    pcBadge(x, padX + badgeS * 0.40, headH * 0.5, badgeS);
    // The gap after the badge scales with the header, not the canvas width: at the smallest popup
    // a width-relative gap collapses to under 5 px and the star nearly touches the P.
    const brandX = padX + badgeS * 0.82 + Math.max(6, Math.round(headH * 0.26));
    const fsBrand = h * 0.038;
    x.font = font(fsBrand, true);
    const brandW = x.measureText('POLICE').width;
    x.fillStyle = '#a8c8ee';
    x.fillText('POLICE', brandX, headH * 0.5);
    // the subtitle is placed after the measured brand width, so a larger font cannot collide
    x.font = font(h * 0.025); x.fillStyle = DIM;
    x.fillText('TERMINAL 03', brandX + brandW + Math.round(w * 0.022), headH * 0.5);
    x.textAlign = 'right';
    x.font = font(h * 0.032, true); x.fillStyle = AMBER;
    x.fillText(clock, w - Math.round(w * 0.028), headH * 0.5);
    x.textAlign = 'left';

    if (tab === 1) {
      // ---------------- CITY MAP
      x.font = font(h * 0.035, true); x.fillStyle = TEXT;
      x.fillText('CITY OVERVIEW', pad, top);
      // legend on the right of the title row
      const leg = [['POLICE', '#4a7ad0'], ['HOSPITAL', '#b8534a'], ['STORES', '#3f7350'], ['WAREHOUSE', '#525a64']];
      let lx = w - pad;
      x.textAlign = 'right'; x.font = font(h * 0.024);
      const sw = Math.round(h * 0.017), sa = Math.round(h * 0.011);
      for (let i = leg.length - 1; i >= 0; i--) {
        x.fillStyle = leg[i][1]; x.fillRect(lx - sw, top - sw / 2, sw, sw);
        x.fillStyle = DIM; x.fillText(leg[i][0], lx - sw - sa, top);
        lx -= sw + sa + x.measureText(leg[i][0]).width + Math.round(h * 0.026);
      }
      x.textAlign = 'left';

      const map = pcBuildMap();
      const C = DSZ.C;
      const availW = bodyW, availH = fy - top - Math.round(h * 0.085);
      const sc = Math.min(availW / (C.W * map.k), availH / (C.H * map.k));
      const dw = C.W * map.k * sc, dh = C.H * map.k * sc;
      const dx = pad + (availW - dw) / 2, dy = top + Math.round(h * 0.042);
      x.imageSmoothingEnabled = false;
      x.drawImage(map.c, dx, dy, dw, dh);
      x.strokeStyle = 'rgba(74,122,208,0.4)'; x.lineWidth = 1;
      x.strokeRect(dx + 0.5, dy + 0.5, dw - 1, dh - 1);

      // points of interest. Labels are drawn last and over a dark backing plate, because at the
      // old size they were set straight onto the map and vanished into the building colours.
      // Only the six civic sites get text here: this map is a quarter of the size of the town
      // map, and shop names at that scale covered each other and the streets. Shops are already
      // legible by colour on this map - the legend calls them STORES - so nothing is lost.
      DSZ.Props.poiLabels(x, (qx, qy) => [dx + qx * map.k * sc, dy + qy * map.k * sc], {
        mainFont: font(h * 0.028, true), minorFont: font(h * 0.021, true),
        mainH: h * 0.026, minorH: h * 0.019, mainColor: '#eaf2f8', minorColor: '#aebfd0',
        upper: true, mainPlate: true, minor: false, plate: 'rgba(4,8,12,0.72)'
      });
      // player position
      if (S && S.player) {
        const px = dx + S.player.x * map.k * sc, py = dy + S.player.y * map.k * sc;
        const bl = (Math.sin(t * 4) * 0.5 + 0.5);
        x.strokeStyle = 'rgba(255,221,85,' + (0.4 + bl * 0.6).toFixed(2) + ')';
        x.lineWidth = 2; x.beginPath(); x.arc(px, py, 7 + bl * 4, 0, 7); x.stroke();
        x.fillStyle = '#ffdd55'; x.beginPath(); x.arc(px, py, 3.6, 0, 7); x.fill();
      }
      x.textAlign = 'left'; x.textBaseline = 'middle';
    } else if (tab === 2) {
      // ---------------- CASE FILE
      x.font = font(h * 0.034, true); x.fillStyle = TEXT;
      x.fillText('CASE 14-087  ·  THE NORAK VALE INCIDENT', pad, top);
      const lines = [
        ['OPENED', '21:40, the night the roadblock fell.', DIM],
        ['LEAD', 'Leon de la Vega. Prints on the warehouse door, and a witness', TEXT],
        ['', 'puts him north of the river two nights later.', TEXT],
        ['STATUS', 'At large. Considered armed.', RED],
        ['', '', TEXT],
        ['NOTE', 'The town was cut off before we could call anything in.', DIM],
        ['', 'Everything in this file is now the only record that exists.', DIM],
        ['', '', TEXT],
        ['EVIDENCE', '12 boxes, sealed. Untouched since the evacuation.', TEXT],
        ['', 'This terminal still has power. The phone does not.', DIM]
      ];
      const keyX = pad, valX = pad + Math.round(w * 0.125);
      let y = top + Math.round(h * 0.072);
      const lh = Math.round(h * 0.056);
      for (const [k, v, col] of lines) {
        if (k) { x.font = font(h * 0.030, true); x.fillStyle = AMBER; x.fillText(k, keyX, y); }
        x.font = font(h * 0.030); x.fillStyle = col;
        x.fillText(v, valX, y);
        y += lh;
      }
      // blinking cursor, because the machine is still waiting
      if (Math.sin(t * 3) > 0) {
        x.fillStyle = GREEN;
        const cw = Math.round(w * 0.011);
        x.fillRect(pad, y - Math.round(h * 0.020), cw, Math.round(h * 0.028));
      }
    } else {
      // ---------------- SUSPECTS
      x.font = font(h * 0.035, true); x.fillStyle = TEXT;
      x.fillText('SUSPECT DATABASE', pad, top);
      x.font = font(h * 0.028); x.fillStyle = DIM;
      x.textAlign = 'right';
      x.fillText(PC_SUSPECTS.length + ' RECORDS', w - pad, top);
      x.textAlign = 'left';

      // Column positions are measured with the *same* font the names are drawn in, and the status
      // column is widened to the actual widest status word. Measuring with a smaller font was
      // what let "LEON DE LA VEGA" run into "WANTED".
      const colName = pad;
      const hdrY = top + Math.round(h * 0.062);
      x.font = font(h * 0.030, true);
      let nameW = 0;
      for (const s of PC_SUSPECTS) nameW = Math.max(nameW, x.measureText(s.name).width);
      const colStatus = colName + Math.max(nameW, x.measureText('NAME').width) + Math.round(w * 0.022);
      x.font = font(h * 0.027, true);
      let statusW = 0;
      for (const s of PC_SUSPECTS) statusW = Math.max(statusW, x.measureText(s.status).width);
      const colNotes = colStatus + Math.max(statusW, x.measureText('STATUS').width) + Math.round(w * 0.022);

      x.font = font(h * 0.025, true); x.fillStyle = '#6c7f8a';
      x.fillText('NAME', colName, hdrY);
      x.fillText('STATUS', colStatus, hdrY);
      x.fillText('NOTES', colNotes, hdrY);
      x.fillStyle = 'rgba(108,127,138,0.4)';
      x.fillRect(pad, hdrY + Math.round(h * 0.022), bodyW, 1);

      // Six rows fitted between the header rule and the footer bar, so nothing is clipped.
      const firstRow = hdrY + Math.round(h * 0.030);
      const rowH = Math.round((fy - firstRow - h * 0.012) / PC_SUSPECTS.length);
      let ry = firstRow + rowH * 0.62;
      for (let i = 0; i < PC_SUSPECTS.length; i++) {
        const s = PC_SUSPECTS[i];
        const isLeon = s.name.indexOf('LEON') === 0;
        // Leon is the live lead: give him a band so the eye lands on him
        if (isLeon) {
          const pulse = 0.12 + 0.07 * (Math.sin(t * 2.2) * 0.5 + 0.5);
          x.fillStyle = 'rgba(224,90,74,' + pulse.toFixed(3) + ')';
          x.fillRect(pad - 6, ry - rowH * 0.42, bodyW + 12, rowH * 0.84);
          x.fillStyle = RED; x.fillRect(pad - 6, ry - rowH * 0.42, 2, rowH * 0.84);
        }
        x.font = font(h * 0.030, true); x.fillStyle = isLeon ? '#ffffff' : TEXT;
        x.fillText(s.name, colName, ry);
        x.font = font(h * 0.027, true); x.fillStyle = s.col;
        x.fillText(s.status, colStatus, ry);
        x.font = font(h * 0.028); x.fillStyle = DIM;
        // wrap the note to the remaining width
        const maxW = w - pad - colNotes;
        const words = s.note.split(' ');
        let line = '', ly = ry - Math.round(h * 0.015);
        for (const wd of words) {
          const test = line ? line + ' ' + wd : wd;
          if (x.measureText(test).width > maxW && line) { x.fillText(line, colNotes, ly); line = wd; ly += Math.round(h * 0.034); }
          else line = test;
        }
        if (line) x.fillText(line, colNotes, ly);
        ry += rowH;
      }
    }

    // ---- footer status bar
    x.fillStyle = '#0d141a'; x.fillRect(0, fy, w, h - fy);
    x.fillStyle = 'rgba(74,122,208,0.35)'; x.fillRect(0, fy, w, 1);
    x.textBaseline = 'middle';
    x.font = font(h * 0.025);
    const fmid = fy + (h - fy) * 0.5;
    x.fillStyle = GREEN; x.fillText('● ONLINE', pad, fmid);
    const onlineW = x.measureText('● ONLINE').width;
    x.fillStyle = DIM;
    x.fillText('POLICE INTERNAL — AUTHORISED PERSONNEL ONLY', pad + onlineW + Math.round(w * 0.028), fmid);
    x.textAlign = 'right';
    x.fillText('SECTOR Z', w - pad, fmid);
    x.textAlign = 'left';

    x.restore();
  };

  Props.tvDraw = function (x, w, h, t, seed) {
    t = t || 0; seed = seed || 0;
    const small = h < 60, nz = tvNoiseTile();
    x.save();
    x.fillStyle = '#0a1018'; x.fillRect(0, 0, w, h);            // dark blue-grey screen base
    // test-pattern bars, bled out but visible
    const bars = ['#8a3030', '#8a7a2c', '#2c8a3c', '#2c7a8a', '#463490', '#8a3468', '#6a6a6a', '#2a2a32'], bw = w / bars.length;
    x.globalAlpha = small ? 0.16 : 0.28; for (let i = 0; i < bars.length; i++) { x.fillStyle = bars[i]; x.fillRect(i * bw, 0, Math.ceil(bw), h); } x.globalAlpha = 1;
    // animated static
    x.globalAlpha = small ? 0.2 : 0.4; const ox = (t * 120 + seed * 7) % 64, oy = (t * 180) % 64;
    for (let yy = -64; yy < h; yy += 64) for (let xx = -64; xx < w; xx += 64) x.drawImage(nz, xx - ox, yy - oy); x.globalAlpha = 1;
    // occasional glitch tear
    if (((t * 6 + seed) | 0) % 5 === 0) { const ty = (Math.sin(t * 1.7 + seed) * 0.5 + 0.5) * h, th = Math.max(2, (h * 0.03) | 0); x.globalAlpha = small ? 0.3 : 0.55; x.drawImage(nz, 0, 0, 64, 64, (Math.sin(t * 3 + seed) * 0.5) * w * 0.08, ty, w, th); x.globalAlpha = 1; }
    // scanlines
    x.fillStyle = 'rgba(0,0,0,0.32)'; for (let yy = 0; yy < h; yy += 3) x.fillRect(0, yy, w, 1);
    // rolling bright band
    const bandY = ((t * 0.32 + seed * 0.13) % 1) * (h + 40) - 20, bg = x.createLinearGradient(0, bandY - 14, 0, bandY + 14);
    bg.addColorStop(0, 'rgba(255,255,255,0)'); bg.addColorStop(0.5, 'rgba(180,215,255,0.14)'); bg.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = bg; x.fillRect(0, bandY - 14, w, 28);
    // flicker + vignette
    const fl = 0.9 + 0.1 * Math.sin(t * 11 + seed) * Math.sin(t * 3.3); x.fillStyle = 'rgba(0,0,0,' + ((1 - fl) * (small ? 1 : 0.6)).toFixed(3) + ')'; x.fillRect(0, 0, w, h);
    const vg = x.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.24, w / 2, h / 2, Math.max(w, h) * 0.66);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,' + (small ? 0.8 : 0.62) + ')'); x.fillStyle = vg; x.fillRect(0, 0, w, h);
    if (!small) {
      // LIVE indicator
      x.globalAlpha = (Math.sin(t * 4 + seed) > 0) ? 1 : 0.2; x.fillStyle = '#e0403a'; x.beginPath(); x.arc(w - 18, 20, 5.5, 0, 7); x.fill(); x.globalAlpha = 1;
      x.fillStyle = 'rgba(235,235,240,0.9)'; x.font = 'bold ' + Math.round(h * 0.05) + 'px Rajdhani, sans-serif'; x.textAlign = 'right'; x.textBaseline = 'middle'; x.fillText('LIVE', w - 30, 21);
      // scrolling news crawl along the bottom
      const bandH = Math.max(20, h * 0.11); x.fillStyle = 'rgba(6,8,12,0.72)'; x.fillRect(0, h - bandH, w, bandH);
      x.fillStyle = 'rgba(240,232,205,0.92)'; x.font = 'bold ' + Math.round(h * 0.058) + 'px Rajdhani, sans-serif'; x.textAlign = 'left'; x.textBaseline = 'middle';
      const msg = '  EMERGENCY BROADCAST SYSTEM   ·   QUARANTINE IN EFFECT   ·   DO NOT APPROACH THE INFECTED   ·   STAY INDOORS   ·   ';
      const tw = x.measureText(msg).width, sx = w - ((t * 46) % (tw + w)); x.fillText(msg, sx, h - bandH * 0.42);
    }
    x.restore();
  };

  const B3 = {};
  B3[O.CRATE] = (o) => { const c = PALETTE[o.v & 3]; const f = B(-0.4, -0.4, 0, 0.4, 0.4, 0.62, c); for (const s of f) { if (s.role !== 'top') s.d = (x, w, h) => { planks(x, w, h, 4, false); x.strokeStyle = 'rgba(0,0,0,0.4)'; x.lineWidth = 2; x.beginPath(); x.moveTo(0, 0); x.lineTo(w, h); x.moveTo(w, 0); x.lineTo(0, h); x.stroke(); grime(x, w, h, 0.3); }; else s.d = (x, w, h) => planks(x, w, h, 5, true); } return f; };
  B3[O.SHELF] = (o) => { const f = B(-0.18, -0.47, 0, 0.18, 0.47, 1.45, [96, 98, 104]); for (const s of f) { if (s.role === 'px' || s.role === 'nx') s.d = goods(o.v * 13 + (s.role === 'px' ? 1 : 2) + (o.x | 0) * 7 + (o.y | 0) * 3, 4); else if (s.role === 'top') s.d = (x, w, h) => { x.fillStyle = 'rgba(0,0,0,0.25)'; x.fillRect(0, 0, w, h); }; } return f; };
  B3[O.FRIDGE] = o => {
    const f = B(-.3,-.3,0,.3,.3,1.45,[[206,208,206],[165,185,176],[187,182,162],[152,161,171]][o.v&3]);
    for (const s of f) if (s.role === 'px') s.d = (x,w,h) => {
      x.fillStyle='#363a40'; x.fillRect(0,h*.34,w,2);
      for (const y of [.12,.42]) {
        x.fillRect(3,h*y,4,h*.18); x.fillStyle='#b9bdbb'; x.fillRect(3,h*y,1.5,h*.17); x.fillStyle='#363a40';
      }
      for (let i=0;i<3;i++) x.fillRect(3,h-9+i*3,w-6,1);
      if (o.v&1) {
        x.fillStyle='#fff0c2'; x.fillRect(w*.45,9,13,16);
        x.fillStyle='#ab4630'; x.fillRect(w*.55,7,5,5);
        x.fillStyle='#6d6354'; for (let i=0;i<3;i++) x.fillRect(w*.45+2,14+i*3,8-i,1);
      }
      grime(x,w,h,.32);
    };
    return f;
  };
  B3[O.KCAB] = o => {
    const f = B(-.3,-.47,0,.3,.47,.81,PALETTE[o.v&3]);
    for (const s of f) if (s.role === 'px') s.d = doors2;
    f.push(...B(-.3,-.47,.81,.31,.47,.88,[181,174,157]));
    if (o.v&1) {
      f.push(...B(-.12,-.33,.88,.18,.06,.91,[145,100,60]));
      for (let i=0;i<2;i++) f.push(...B(-.24,.15+i*.14,.88,-.11,.26+i*.14,1.05+i*.04,i?[125,82,52]:[178,160,119]));
    }
    return f;
  };
  B3[O.COUNTER] = () => { const f = B(-0.32, -0.47, 0, 0.32, 0.47, 0.92, [120, 96, 70], { top: [188, 182, 170] }); for (const s of f) if (s.role === 'px') s.d = doors2; return f; };
  // Thin folding screen / room divider. The panel is only a few centimetres deep, so it reads
  // as a paravan between open-plan zones rather than as a structural wall. It is nearly as tall
  // as the wall (86 px vs C.WH 92 px), but still free-standing and see-through.
  B3[O.SCREEN] = (o) => {
    const wood = [104, 82, 58], cloth = [[150, 132, 104], [120, 104, 82], [104, 118, 104]][o.v % 3];
    const f = B(-0.5, -0.04, 0, 0.5, 0.04, 2.0, wood, { top: mul(wood, 1.12) });
    for (const s of f) if (s.role === 'py' || s.role === 'ny') s.d = (x, w, h) => {
      x.fillStyle = 'rgba(20,16,12,0.55)'; x.fillRect(w * 0.05, h * 0.07, w * 0.9, h * 0.86);
      x.fillStyle = 'rgb(' + cloth[0] + ',' + cloth[1] + ',' + cloth[2] + ')'; x.fillRect(w * 0.09, h * 0.11, w * 0.82, h * 0.78);
      x.strokeStyle = 'rgba(0,0,0,0.35)'; x.lineWidth = 1; x.strokeRect(w * 0.09, h * 0.11, w * 0.82, h * 0.78);
      x.fillStyle = 'rgba(0,0,0,0.18)'; x.fillRect(w * 0.09, h * 0.49, w * 0.82, 1);
      grime(x, w, h, 0.25);
    };
    return f;
  };
  const sinkTop=.9, tapHeight=1.17, tapEnd=.02;
  Props.sinkDrip = o => {
    const angle=(o.f&3)*Math.PI/2;
    return {
      x:o.x+.5+(o.fit?.x||0)+tapEnd*Math.cos(angle),
      y:o.y+.5+(o.fit?.y||0)+tapEnd*Math.sin(angle),
      z:tapHeight*PROP_Z, basin:sinkTop*PROP_Z
    };
  };
  B3[O.SINK] = () => {
    const f = B(-.3,-.45,0,.3,.45,sinkTop,[152,161,160],{top:[200,204,206]});
    for (const s of f) {
      if (s.role === 'px') s.d = doors2;
      if (s.role === 'top') s.d = (x,w,h) => {
        x.fillStyle='#424f56'; x.fillRect(w*.2,h*.2,w*.64,h*.6);
        x.fillStyle='#86979e'; x.fillRect(w*.25,h*.26,w*.54,h*.5);
        x.fillStyle='#32383b'; x.fillRect(w*.5,h*.5,4,4);
      };
    }
    const chrome=[178,194,201];
    f.push(...B(-.25,-.03,sinkTop,-.19,.03,1.18,chrome),...B(-.25,-.03,tapHeight,tapEnd,.03,1.22,chrome));
    return f;
  };
  // A one-tile glass shower cabin: shallow tray, four see-through panels with a slim metal frame,
  // an open top, and a shower head on one side. The glass faces use the renderer's inset-pane
  // treatment, so the cabin reads as transparent without needing per-object alpha.
  B3[O.SHOWER] = o => {
    const z = v => v * PROP_Z;
    const frame = [150, 158, 164], tray = [206, 210, 212], chrome = [176, 182, 186];
    const f = [];
    f.push(...B(-0.45, -0.45, 0, 0.45, 0.45, 0.09, tray, { top: [226, 230, 232] }));
    f.push(...B(-0.35, -0.35, 0.09, 0.35, 0.35, 0.11, [188, 194, 198], { top: [204, 210, 214] }));
    const glass = G3.frustum(
      [-0.4, 0.4, -0.4, 0.4, z(0.1)],
      [-0.4, 0.4, -0.4, 0.4, z(1.9)],
      [148, 162, 168],
      { front: [148, 162, 168], back: [148, 162, 168], side: [148, 162, 168], top: [148, 162, 168],
        glassF: true, glassB: true, glassS: true, glassCol: [58, 84, 96], inset: 0.9 }
    );
    for (const face of glass) if (face.role !== 'top') {
      if (o.style==='glass') { face.opacity=.36; face.glassCol=[110,156,163]; face.inset=.97; }
      f.push(face);
    }
    for (const sx of [-1, 1]) for (const sy of [-1, 1])
      f.push(...B(sx * 0.41 - 0.035, sy * 0.41 - 0.035, 0.08, sx * 0.41 + 0.035, sy * 0.41 + 0.035, 1.94, frame));
    f.push(...B(-0.44, -0.44, 1.9, 0.44, -0.4, 1.96, frame));
    f.push(...B(-0.44, 0.4, 1.9, 0.44, 0.44, 1.96, frame));
    f.push(...B(-0.44, -0.4, 1.9, -0.4, 0.4, 1.96, frame));
    f.push(...B(0.4, -0.4, 1.9, 0.44, 0.4, 1.96, frame));
    f.push(...B(0.23, -0.35, 1.28, 0.31, -0.27, 1.58, chrome));
    f.push(...B(0.1, -0.38, 1.58, 0.31, -0.24, 1.65, chrome));
    f.push(...B(0.06, -0.36, 1.53, 0.36, -0.26, 1.59, [116, 124, 130]));
    f.push(...B(-0.07, -0.07, 0.11, 0.07, 0.07, 0.13, [92, 98, 102], { top: [74, 80, 84] }));
    return f;
  };
  // A prison cot for holding cells: bare steel frame, thin grey mattress, no colourful
  // bedding. Selected with o.prison on a normal O.BED tile, so the cell still behaves exactly
  // like a bed (it is still solid and still hides cell loot underneath) and no new object id
  // has to be spent on a second bed type.
  const prisonCot = () => {
    const f = [];
    f.push(...B(-0.48, -0.33, 0.32, 0.48, 0.33, 0.38, [96, 100, 104], { top: [116, 120, 124] }));
    for (const sx of [-1, 1]) for (const sy of [-1, 1])
      f.push(...B(sx * 0.44 - 0.022, sy * 0.29 - 0.022, 0, sx * 0.44 + 0.022, sy * 0.29 + 0.022, 0.32, [86, 90, 94]));
    f.push(...B(-0.46, -0.31, 0.38, 0.46, 0.31, 0.44, [138, 140, 138]));      // thin mattress
    f.push(...B(-0.44, -0.29, 0.44, -0.30, 0.29, 0.50, [156, 152, 144]));     // pillow
    f.push(...B(-0.52, -0.33, 0.38, -0.47, 0.33, 0.72, [92, 96, 100], { top: [112, 116, 120] })); // headboard
    return f;
  };
  B3[O.BED] = o => {
    if (o.prison) return prisonCot();
    const m=FAB[o.v&3], wood=PALETTE[o.v&3], linen=[221,213,192];
    const f=B(-.5,-.46,0,.5,.46,.22,wood);
    f.push(...B(-.47,-.43,.22,.47,.43,.38,linen),...B(-.52,-.46,0,-.45,.46,.72,wood));
    for (const y of [-.38,.02]) f.push(...B(-.42,y,.38,-.2,y+.36,.49,[236,230,215]));
    const quilt=B(-.13,-.45,.37,.48,.45,.46,m);
    for (const s of quilt) if (s.role==='top') s.d=(x,w,h)=>{
      for (let i=0;i<5;i++) {
        x.fillStyle='#2e1d243d'; x.fillRect(0,h*i/5,w,2);
        x.fillStyle='#fff1bc55'; x.fillRect(w*i/5,0,2,h);
      }
    };
    f.push(...quilt,...B(-.15,-.45,.46,-.05,.45,.5,mul(m,1.42)));
    return f;
  };
  B3[O.TABLE] = o => {
    const f=[], wood=PALETTE[o.v&3];
    for (const a of [-.38,.38]) for (const b of [-.38,.38]) f.push(...B(a-.04,b-.04,0,a+.04,b+.04,.7,mul(wood,.76)));
    const top=B(-.46,-.46,.7,.46,.46,.78,wood,{top:mul(wood,1.12)});
    for (const s of top) if (s.role==='top') s.d=(x,w,h)=>{
      planks(x,w,h,5,false);
      if (o.v&1) {
        x.fillStyle='#823e35'; x.fillRect(0,h*.34,w,h*.32);
        x.fillStyle='#dec492'; for (const y of [.37,.59]) x.fillRect(0,h*y,w,2);
      } else {
        x.fillStyle='#d5c9ab'; x.fillRect(8,7,18,24);
        x.fillStyle='#726756'; for (let i=0;i<4;i++) x.fillRect(11,10+i*4,11,1.5);
      }
      x.fillStyle='#e7e2ca'; x.beginPath(); x.arc(w*.69,h*.65,8,0,7); x.fill();
      x.strokeStyle='#847961'; x.lineWidth=1.5; x.stroke();
    };
    f.push(...top,...B(-.28,.2,.78,-.16,.32,.94,[182,182,163],{top:[65,43,35]}));
    return f;
  };
  // Operating table: ONE object spanning two tiles. A stainless gurney with a padded green
  // mattress, an instrument tray at the foot, a surgical lamp arcing over the patient from
  // a floor pole behind the head, an IV pole and a vital-signs monitor. The patient zombie
  // lies at the centre of the pair (gen.js), and render.js draws this object once from its
  // anchor tile - exactly like the church altar.
  B3[O.OTABLE] = () => {
    const steel = [150, 156, 162], steelDk = [96, 102, 108], pad = [86, 122, 116], padLt = [112, 150, 142];
    const f = [];
    // four legs and a crossbar across the full two-tile span
    for (const lx of [-0.42, 1.42]) for (const sy of [-1, 1]) f.push(...B(lx - 0.04, sy * 0.38 - 0.035, 0, lx + 0.04, sy * 0.38 + 0.035, 0.72, steelDk));
    f.push(...B(-0.42, -0.06, 0.18, 1.42, 0.06, 0.24, steelDk));
    // steel frame under the padded top
    f.push(...B(-0.5, -0.44, 0.72, 1.5, 0.44, 0.8, steel, { top: mul(steel, 1.12) }));
    // green pad with a thin pillow at the head (east end)
    f.push(...B(-0.48, -0.42, 0.8, 1.48, 0.42, 0.92, pad, { top: padLt }));
    f.push(...B(1.04, -0.3, 0.92, 1.44, 0.3, 1.0, [196, 200, 192], { top: [220, 224, 216] }));
    // instrument tray with a few tools at the foot
    f.push(...B(-0.48, -0.5, 0.8, -0.1, -0.34, 0.86, steel, { top: mul(steel, 1.15) }));
    for (let i = 0; i < 3; i++) f.push(...B(-0.44 + i * 0.08, -0.47, 0.86, -0.38 + i * 0.08, -0.38, 0.9, [190, 194, 200]));
    // surgical lamp: floor pole behind the head, arm reaching over the patient, lit head
    f.push(...B(1.25, -0.36, 0, 1.33, -0.28, 2.05, steelDk));
    f.push(...B(0.45, -0.35, 1.98, 1.33, -0.27, 2.06, steel));
    f.push(...B(0.55, -0.15, 1.7, 0.62, -0.08, 1.98, steelDk));
    f.push(...B(0.3, -0.32, 1.6, 0.85, 0.08, 1.7, [188, 194, 200], { top: [222, 228, 232] }));
    f.push(...B(0.4, -0.26, 1.53, 0.75, 0.02, 1.6, [255, 244, 205]));
    // IV pole at the foot: stand, hook arm, pale fluid bag and its tube to the table
    f.push(...B(-0.3, 0.3, 0, -0.24, 0.36, 1.78, steelDk));
    f.push(...B(-0.3, 0.3, 1.7, -0.06, 0.36, 1.76, steel));
    f.push(...B(-0.2, 0.31, 1.3, -0.12, 0.35, 1.68, [185, 212, 224], { top: [208, 230, 240] }));
    f.push(...B(-0.185, 0.325, 0.98, -0.165, 0.345, 1.3, [140, 160, 170]));
    // vital-signs monitor on a wheeled cart BEHIND the gurney (north side), clear of the
    // patient: rolling base, pole, a lead running to the table, and the EKG screen above
    // the mattress so it reads as stand-alone theatre equipment, not something on the bed.
    f.push(...B(0.12, -0.78, 0.06, 0.78, -0.52, 0.14, steelDk));
    for (const wx of [0.16, 0.7]) for (const wy of [-0.75, -0.55]) f.push(...B(wx - 0.04, wy - 0.02, 0, wx + 0.04, wy + 0.02, 0.08, [30, 32, 34]));
    f.push(...B(0.42, -0.7, 0.14, 0.5, -0.62, 1.1, steelDk));
    f.push(...B(0.45, -0.58, 0.94, 0.5, -0.2, 0.99, [36, 44, 40])); // lead to the table edge
    const mon = B(0.1, -0.92, 1.04, 0.78, -0.52, 1.5, [28, 32, 36], { top: [42, 48, 54] });
    for (const s2 of mon) if (s2.role === 'py') s2.d = (x, w, h) => {
      x.fillStyle = '#04120a'; x.fillRect(0, 0, w, h);
      x.strokeStyle = '#37e08b'; x.lineWidth = Math.max(1, h * 0.07); x.beginPath();
      const y0 = h * 0.44, seg = w / 6;
      x.moveTo(0, y0);
      for (let k = 0; k < 6; k++) { x.lineTo(seg * (k + 0.35), y0); x.lineTo(seg * (k + 0.5), y0 - h * 0.24); x.lineTo(seg * (k + 0.65), y0 + h * 0.1); x.lineTo(seg * (k + 1), y0); }
      x.stroke();
      x.font = 'bold ' + Math.max(5, Math.round(h * 0.3)) + 'px sans-serif';
      x.fillStyle = '#37e08b'; x.fillText('72', w * 0.05, h * 0.94);
      x.fillStyle = '#57c8e8'; x.fillText('98', w * 0.56, h * 0.94);
    };
    f.push(...mon);
    return f;
  };
  // Church altar: ONE object spanning two tiles. The sprite is drawn from the west tile,
  // with local x stretched across both tiles and the cross centred on the pair. The world
  // stores the same object reference on both tiles, so it is a single solid, single container.
  B3[O.ALTAR] = () => {
    const B2 = (a, b, z0, c, d, z1, col, op) => B(a * 2 + 0.5, b, z0, c * 2 + 0.5, d, z1, col, op);
    const stone = [150, 148, 138], stoneDk = [112, 110, 104], marble = [206, 204, 192], gold = [196, 160, 70];
    const f = [];
    // two steps and the plinth, running the full two-tile width
    f.push(...B2(-0.48, -0.38, 0, 0.48, 0.38, 0.14, stoneDk, { top: stone }));
    f.push(...B2(-0.4, -0.3, 0.14, 0.4, 0.3, 0.48, stone, { top: [172, 170, 160] }));
    // marble mensa with a moulded edge
    f.push(...B2(-0.46, -0.36, 0.48, 0.46, 0.36, 0.62, marble, { top: [226, 224, 214] }));
    f.push(...B2(-0.44, -0.34, 0.62, 0.44, 0.34, 0.66, [232, 230, 220]));
    // brass cross at the centre of the pair
    f.push(...B2(-0.035, -0.12, 0.66, 0.035, -0.05, 1.08, gold));
    f.push(...B2(-0.16, -0.12, 0.84, 0.16, -0.05, 0.91, gold));
    // an open missal on the slab
    f.push(...B2(-0.2, 0.06, 0.66, 0.02, 0.24, 0.7, [236, 232, 216], { top: [248, 246, 234] }));
    f.push(...B2(0.02, 0.06, 0.66, 0.24, 0.24, 0.7, [228, 224, 208], { top: [242, 238, 224] }));
    // two candle sticks with warm flames
    for (const cx of [-0.3, 0.3]) {
      f.push(...B2(cx - 0.035, -0.24, 0.66, cx + 0.035, -0.17, 0.71, gold));
      f.push(...B2(cx - 0.018, -0.225, 0.71, cx + 0.018, -0.185, 0.86, [238, 234, 214]));
      f.push(...B2(cx - 0.018, -0.225, 0.86, cx + 0.018, -0.185, 0.94, [255, 214, 130]));
    }
    return f;
  };
  B3[O.CHAIR] = o => {
    const f=[], wood=PALETTE[o.v&3];
    for (const a of [-.16,.16]) for (const b of [-.16,.16])
      f.push(...B(a-.025,b-.025,0,a+.025,b+.025,a<0?.9:.4,wood));
    f.push(...B(-.19,-.19,.4,.19,.19,.47,FAB[o.v&3]));
    for (const z of [.61,.81]) f.push(...B(-.19,-.19,z,-.13,.19,z+.09,wood));
    return f;
  };
  B3[O.COUCH] = o => {
    const m=FAB[o.v&3], f=B(-.4,-.5,0,.4,.5,.29,mul(m,.68));
    for (const y of [-.5,.36]) f.push(...B(-.4,y,.29,.4,y+.14,.59,mul(m,.86)));
    for (const y of [-.36,0]) {
      f.push(...B(-.4,y,.29,-.19,y+.355,.82,m),...B(-.19,y,.29,.4,y+.355,.42,mul(m,1.14)));
    }
    if (o.v&1) f.push(...B(-.18,.08,.42,-.04,.34,.68,[191,151,98]));
    return f;
  };
  B3[O.WARDROBE] = o => {
    const wood=PALETTE[o.v&3], trim=mul(wood,.72);
    const f=B(-.25,-.46,.08,.25,.46,1.62,wood);
    for (const s of f) if (s.role==='px') s.d=(x,w,h)=>{
      planks(x,w,h,8,true); doors2(x,w,h);
      x.fillStyle='#37241d'; x.fillRect(0,h*.78,w,2);
      x.fillStyle='#d5ad63';
      for (const a of [.42,.54]) x.fillRect(w*a,h*.41,3,10);
      x.fillRect(w*.4,h*.86,w*.2,3);
    };
    f.push(...B(-.26,-.47,0,.26,.47,.08,trim),...B(-.27,-.48,1.62,.27,.48,1.7,trim));
    return f;
  };
  B3[O.TOILET] = () => B(-0.22, -0.17, 0, 0.18, 0.17, 0.38, [226, 226, 222]).concat(B(-0.3, -0.16, 0.38, -0.16, 0.16, 0.85, [218, 218, 214]));
  B3[O.DUMPSTER] = (o) => { const c = [[40, 82, 56], [48, 62, 96], [90, 40, 36]][o.v % 3]; const f = B(-0.4, -0.5, 0, 0.4, 0.5, 0.95, c); f.push(...B(-0.43, -0.53, 0.95, 0.43, 0.53, 1.04, mul(c, 0.8))); for (const s of f) if (s.role === 'px' || s.role === 'py' || s.role === 'ny') s.d = (x, w, h) => { x.fillStyle = 'rgba(0,0,0,0.25)'; for (let i = 1; i < 6; i++) x.fillRect(w * i / 6, 0, 1.5, h); x.fillStyle = 'rgba(120,60,20,0.3)'; x.fillRect(w * 0.2, h * 0.5, w * 0.3, h * 0.4); grime(x, w, h, 0.5); }; return f; };
  B3[O.BARREL] = (o) => { const c = [[40, 72, 120], [140, 44, 36], [60, 100, 64], [100, 90, 70]][o.v & 3]; return G3.prism(0, 0, 0, 0.88, 0.27, 10, c, { top: mul(c, 1.2) }); };
  B3[O.TRASHCAN] = () => G3.prism(0, 0, 0, 0.72, 0.24, 9, [96, 100, 104], { top: [74, 78, 82], r1: 0.27 });
  B3[O.LOCKER] = () => { const f = B(-0.22, -0.4, 0, 0.22, 0.4, 1.7, [92, 106, 116]); for (const s of f) if (s.role === 'px') s.d = (x, w, h) => { x.strokeStyle = 'rgba(0,0,0,0.5)'; x.lineWidth = 1.2; x.strokeRect(1, 1, w / 2 - 1, h - 2); x.strokeRect(w / 2 + 1, 1, w / 2 - 2, h - 2); x.fillStyle = 'rgba(0,0,0,0.5)'; for (let i = 0; i < 4; i++) { x.fillRect(5, 5 + i * 3, w / 2 - 10, 1); x.fillRect(w / 2 + 5, 5 + i * 3, w / 2 - 10, 1); } grime(x, w, h, 0.35); }; return f; };
  B3[O.DESK] = (o) => { const f = B(-0.36, -0.46, 0, 0.36, 0.46, 0.76, [110, 84, 56], { top: [150, 120, 84] }); for (const s of f) if (s.role === 'px') s.d = drawers(3); return f; };
  // Screen of the office computer: dark glass with a green phosphor cast and a few lines of
  // text, baked into the sprite. It is furniture, so it never animates - the TV is the only
  // prop that gets a live screen.
  const screenPx = (x, w, h) => {
    x.fillStyle = '#050a06'; x.fillRect(0, 0, w, h);
    const g = x.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(80,200,120,0.22)'); g.addColorStop(1, 'rgba(20,80,46,0.10)');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.fillStyle = 'rgba(130,230,160,0.85)';
    for (let i = 0; i < 5; i++) x.fillRect(w * 0.12, h * (0.22 + i * 0.13), w * (0.34 + ((i * 37) % 30) / 100), Math.max(1, h * 0.05));
    x.strokeStyle = 'rgba(0,0,0,0.7)'; x.lineWidth = 1.5; x.strokeRect(0.75, 0.75, w - 1.5, h - 1.5);
  };
  // A proper office desk: a thin laminate top on a steel frame, open underneath, with a
  // drawer pedestal under one end only. The first attempt reused the wooden drawer-chest
  // carcass from O.DESK, which read as a filing cabinet rather than a desk to sit at.
  //
  // The machine on it is deliberately oversized: a full-width CRT tower rather than a slim flat
  // panel, because at this iso scale a realistic monitor is a couple of pixels of grey that reads
  // as nothing at all. The taller box is what makes "that is a computer" land from across a room.
  B3[O.COMPUTERDESK] = () => {
    const f = [];
    // thin top with a slight overhang past the frame
    f.push(...B(-0.43, -0.46, 0.70, 0.43, 0.46, 0.765, [158, 154, 142], { top: [184, 180, 166] }));
    // steel frame: four square-section legs, leaving the knee space open
    for (const sx of [-1, 1]) for (const sy of [-1, 1])
      f.push(...B(sx * 0.37 - 0.024, sy * 0.41 - 0.024, 0, sx * 0.37 + 0.024, sy * 0.41 + 0.024, 0.70, [100, 104, 108]));
    // drawer pedestal under the right end, flush with the top
    const ped = B(0.16, -0.37, 0.05, 0.40, 0.37, 0.70, [140, 136, 124], { top: [158, 154, 142] });
    for (const s of ped) if (s.role === 'px') s.d = drawers(3);
    f.push(...ped);
    // monitor: a deep CRT case, set back from the user side, with a short neck so it does not
    // float. Wider and taller than before, and it overhangs the desk slightly at the back,
    // which is what a real CRT on a desk looks like.
    f.push(...B(-0.12, -0.30, 0.765, 0.06, -0.10, 0.845, [120, 122, 118]));
    const mon = B(-0.15, -0.38, 0.845, 0.15, 0.06, 1.34, [128, 128, 122], { top: [148, 148, 140] });
    for (const s of mon) if (s.role === 'px') s.d = screenPx;
    f.push(...mon);
    // keyboard, taller and longer, sitting proud of the desktop so its top face is visible.
    // It starts at x=0.17, clear of the monitor case at x=0.15, so the two boxes never share a
    // face - abutting boxes at this scale produce a seam that reads as a rendering glitch.
    f.push(...B(0.17, -0.26, 0.765, 0.35, 0.06, 0.825, [126, 124, 116], { top: [148, 146, 138] }));
    // mouse, small enough to be a detail rather than a second keyboard
    f.push(...B(0.22, 0.10, 0.765, 0.30, 0.18, 0.795, [130, 128, 120], { top: [150, 148, 138] }));
    return f;
  };
  B3[O.MEDCAB] = () => { const f = B(-0.14, -0.3, 0.9, 0.14, 0.3, 1.6, [226, 228, 228]); for (const s of f) if (s.role === 'px') s.d = (x, w, h) => { x.fillStyle = '#c03030'; x.fillRect(w / 2 - 1.5, h * 0.3, 3, h * 0.4); x.fillRect(w / 2 - 5, h * 0.45, 10, 3); grime(x, w, h, 0.3); }; return f; };
  B3[O.BENCH] = () => { const f = []; for (const sy of [-1, 1]) f.push(...B(-0.14, sy * 0.4 - 0.03, 0, 0.14, sy * 0.4 + 0.03, 0.4, [50, 50, 54])); f.push(...B(-0.17, -0.47, 0.4, 0.17, 0.47, 0.46, [120, 84, 50]), ...B(-0.2, -0.47, 0.46, -0.16, 0.47, 0.82, [120, 84, 50])); return f; };
  B3[O.GENERATOR] = (o) => o.pump ? (() => { const f = B(-0.18, -0.18, 0, 0.18, 0.18, 1.25, [200, 50, 44]); f.push(...B(-0.22, -0.22, 0, 0.22, 0.22, 0.1, [90, 90, 94]), ...B(-0.2, -0.2, 1.25, 0.2, 0.2, 1.34, [60, 60, 66])); for (const s of f) if (s.role === 'px' || s.role === 'py') s.d = (x, w, h) => { x.fillStyle = '#101810'; x.fillRect(w * 0.2, h * 0.16, w * 0.6, h * 0.16); x.fillStyle = '#3ae050'; x.fillRect(w * 0.26, h * 0.2, w * 0.35, h * 0.08); x.fillStyle = 'rgba(255,255,255,0.3)'; x.fillRect(0, h * 0.5, w, 2); }; return f; })() : (() => { const f = B(-0.35, -0.3, 0, 0.35, 0.3, 0.7, [214, 130, 40]); f.push(...B(-0.3, -0.25, 0.7, 0.3, 0.25, 0.82, [40, 40, 44])); for (const s of f) if (s.role === 'px') s.d = (x, w, h) => { x.fillStyle = 'rgba(0,0,0,0.5)'; for (let i = 0; i < 4; i++) x.fillRect(w * 0.1, h * (0.2 + i * 0.16), w * 0.8, 2); grime(x, w, h, 0.4); }; return f; })();
  B3[O.HYDRANT] = () => G3.prism(0, 0, 0, 0.5, 0.12, 8, [190, 40, 36], { top: [210, 60, 50], r1: 0.1 }).concat(G3.prism(0, 0, 0.3, 0.38, 0.17, 8, [180, 38, 34]));
  B3[O.MAILBOX] = () => B(-0.025, -0.025, 0, 0.025, 0.025, 0.8, [70, 70, 74]).concat(B(-0.14, -0.1, 0.8, 0.14, 0.1, 1.0, [60, 82, 140]));
  B3[O.BARRIER] = (o, sign) => {
    const f = B(-.18,-.5,0,.18,.5,.7,[176,174,168]);
    for (const s of f) if (s.role==='px' || s.role==='nx') s.d=(x,w,h)=>{
      x.fillStyle='#d84a28';
      for (let i=0;i<4;i++) {
        const a=i*w/4;
        x.beginPath(); x.moveTo(a,h*.3); x.lineTo(a+w/8,h*.3);
        x.lineTo(a+w/8-4,h*.6); x.lineTo(a-4,h*.6); x.fill();
      }
      grime(x,w,h,.4);
    };
    if (!sign) return f;
    // The mounting plate, post and double-sided panel rotate with the concrete.
    f.push(...B(-.1,-.12,.7,.1,.12,.75,[69,73,75]),
      ...B(-.04,-.04,.75,.04,.04,1.22,[134,141,142]));
    const panel=B(-.045,-.49,1.22,.045,.49,1.78,[197,198,181]);
    for (const s of panel) if (s.role==='px' || s.role==='nx') s.d=(x,w,h)=>{
      x.fillStyle='#e2ddc7'; x.fillRect(0,0,w,h);
      x.fillStyle=sign==='HALT'?'#504f32':'#24394e'; x.fillRect(2,2,w-4,h-6);
      x.font='bold 13px sans-serif'; x.textAlign='center'; x.fillStyle='#fff3d4';
      x.fillText(sign,w/2,h*.65,w-7);
      x.fillStyle='#a83a28';
      for (let i=0;i<w;i+=8) x.fillRect(i,h-4,4,3);
    };
    f.push(...panel);
    return f;
  };
  B3[O.TV] = () => {
    const cab = B(-0.2, -0.3, 0, 0.2, 0.3, 0.45, [90, 66, 46]);
    const body = B(-0.08, -0.32, 0.45, 0.1, 0.32, 0.88, [18, 18, 20]);
    // the +x face of the set is the screen: give it the shared broadcast content
    for (const f of body) if (f.role === 'px') f.d = (x, w, h) => Props.tvDraw(x, w, h, 0, 0);
    return cab.concat(body);
  };
  // ---- Screen of the world TV set, as a screen-space quad.
  // The set's picture is the +x face of its body box B(-0.08, -0.32, 0.45, 0.1, 0.32, 0.88), and the
  // whole sprite is baked once with a frozen timestamp, so the screen in the world can never animate
  // on its own. This projects that face with the exact transform G3.render used to bake the sprite.
  // drawObj places the sprite at ((tx-ty)*32, (tx+ty+1)*16), which is also the origin the projection
  // is relative to, so the quad needs no knowledge of the sprite's own offset and lands pixel-exact.
  // Returns null when the face points away from the camera, because then the baked art does not
  // show it either.
  const TV_SCREEN = { x: 0.1, y0: -0.32, y1: 0.32, z0: 0.45 * PROP_Z, z1: 0.88 * PROP_Z };
  const VX = 0.612, VY = 0.612, VZ = 0.5;
  const tvQuad = [[0, 0], [0, 0], [0, 0], [0, 0]];
  Props.tvScreenQuad = function (o, tx, ty) {
    const ang = (o.f | 0) & 3, ca = Math.cos(ang * Math.PI / 2), sa = Math.sin(ang * Math.PI / 2);
    if (ca * VX + sa * VY <= 0.001) return null;              // screen faces away from the viewer
    const ZU = G3.ZU, ax = (tx - ty) * 32, ay = (tx + ty + 1) * 16;
    const P = tvQuad, S = TV_SCREEN;
    P[0][0] = S.x; P[0][1] = S.y1; P[0][2] = S.z1;
    P[1][0] = S.x; P[1][1] = S.y0; P[1][2] = S.z1;
    P[2][0] = S.x; P[2][1] = S.y0; P[2][2] = S.z0;
    P[3][0] = S.x; P[3][1] = S.y1; P[3][2] = S.z0;
    for (let i = 0; i < 4; i++) {
      const p = P[i], wx = p[0] * ca - p[1] * sa, wy = p[0] * sa + p[1] * ca;
      p[0] = ax + (wx - wy) * 32;
      p[1] = ay + (wx + wy) * 16 - p[2] * ZU;
    }
    return P;
  };
  // ---- Screen of the office computer, as a screen-space quad.
  // Same technique as the TV's: the monitor's glass is the +x face of B(-0.15,-0.38,0.845, 0.15,0.06,1.34),
  // projected with the exact transform G3.render baked the sprite with. The z values are in the
  // box's own units, multiplied by PROP_Z the same way B() does, so the quad lands on the glass.
  // Returns null when the face points away, because the baked art does not show it either.
  const PC_SCREEN = { x: 0.15, y0: -0.38, y1: 0.06, z0: 0.845 * PROP_Z, z1: 1.34 * PROP_Z };
  const pcQuad = [[0, 0], [0, 0], [0, 0], [0, 0]];
  Props.pcScreenQuad = function (o, tx, ty) {
    const ang = (o.f | 0) & 3, ca = Math.cos(ang * Math.PI / 2), sa = Math.sin(ang * Math.PI / 2);
    if (ca * VX + sa * VY <= 0.001) return null;              // screen faces away from the viewer
    const ZU = G3.ZU, ax = (tx - ty) * 32, ay = (tx + ty + 1) * 16;
    const P = pcQuad, S = PC_SCREEN;
    P[0][0] = S.x; P[0][1] = S.y1; P[0][2] = S.z1;
    P[1][0] = S.x; P[1][1] = S.y0; P[1][2] = S.z1;
    P[2][0] = S.x; P[2][1] = S.y0; P[2][2] = S.z0;
    P[3][0] = S.x; P[3][1] = S.y1; P[3][2] = S.z0;
    for (let i = 0; i < 4; i++) {
      const p = P[i], wx = p[0] * ca - p[1] * sa, wy = p[0] * sa + p[1] * ca;
      p[0] = ax + (wx - wy) * 32;
      p[1] = ay + (wx + wy) * 16 - p[2] * ZU;
    }
    return P;
  };
  B3[O.BOOKSHELF] = (o) => { const f = B(-0.18, -0.46, 0, 0.18, 0.46, 1.6, [96, 68, 44]); for (const s of f) if (s.role === 'px') s.d = goods(o.v * 11 + 5, 5); return f; };
  // Warehouse cargo: stacked kraft cartons on pallets behind orange safety beams, not retail goods.
  const cargo = (seed) => (x, w, h) => {
    const r = U.mulberry32(seed); x.fillStyle = 'rgba(12,14,16,0.92)'; x.fillRect(0, 0, w, h);
    for (let row = 0; row < 3; row++) {
      const y = h * (row + 0.06) / 3, hh = h / 3 * 0.88;
      x.fillStyle = '#7e5832'; x.fillRect(0, y + hh - 2, w, 2);
      for (let px = 1; px < w - 4;) {
        const bw = 8 + r() * 9, bh = hh * (0.58 + r() * 0.34);
        const c = [[158, 122, 78], [142, 104, 64], [172, 140, 96], [116, 118, 110]][(r() * 4) | 0];
        x.fillStyle = 'rgb(' + c.join(',') + ')'; x.fillRect(px, y + hh - bh, bw, bh);
        x.fillStyle = 'rgba(0,0,0,0.35)'; x.fillRect(px + bw - 1, y + hh - bh, 1, bh);
        x.fillStyle = 'rgba(214,192,150,0.5)'; x.fillRect(px + bw * 0.45, y + hh - bh, 1.5, bh);
        if (r() < 0.45) { x.fillStyle = 'rgba(30,26,20,0.55)'; x.fillRect(px + 2, y + hh - bh + bh * 0.35, bw - 4, 2); }
        px += bw + 1;
      }
    }
    grime(x, w, h, 0.35);
  };
  const rackFace = (seed) => (x, w, h) => {
    cargo(seed)(x, w, h);
    x.fillStyle = '#b45a28';
    for (let i = 1; i <= 3; i++) x.fillRect(0, h * i / 3 - 2, w, 3);
    x.fillStyle = 'rgba(0,0,0,0.35)'; x.fillRect(0, 0, 3, h); x.fillRect(w - 3, 0, 3, h);
  };
  B3[O.PALLET_RACK] = (o) => {
    const f = B(-0.22, -0.48, 0, 0.22, 0.48, 1.75, [68, 74, 80], { top: [58, 64, 70] });
    for (const s of f) {
      if (s.role === 'px' || s.role === 'nx') s.d = rackFace(o.v * 17 + (o.x | 0) * 7 + (o.y | 0) * 3 + (s.role === 'px' ? 1 : 2));
      else if (s.role === 'top') s.d = (x, w, h) => { x.fillStyle = 'rgba(0,0,0,0.25)'; x.fillRect(0, 0, w, h); };
    }
    return f;
  };
  B3[O.CARGO_CRATE] = () => {
    const f = B(-0.44, -0.44, 0, 0.44, 0.44, 0.95, [126, 96, 60], { top: [152, 118, 74] });
    for (const s of f) s.d = (x, w, h) => {
      const top = s.role === 'top'; planks(x, w, h, top ? 5 : 4, top);
      if (!top) {
        x.fillStyle = '#4b5054'; x.fillRect(w * 0.2, 0, 3, h); x.fillRect(w * 0.78, 0, 3, h);
        x.strokeStyle = 'rgba(60,42,26,0.75)'; x.lineWidth = 3;
        x.beginPath(); x.moveTo(2, 2); x.lineTo(w - 2, h - 2); x.stroke();
        x.fillStyle = 'rgba(28,26,22,0.6)'; x.fillRect(w * 0.36, h * 0.4, w * 0.28, 3);
        x.fillStyle = 'rgba(200,150,50,0.55)'; x.fillRect(w * 0.36, h * 0.58, w * 0.2, 2);
      } else { x.strokeStyle = 'rgba(60,42,26,0.45)'; x.lineWidth = 2; x.strokeRect(3, 3, w - 6, h - 6); }
      grime(x, w, h, 0.35);
    };
    return f;
  };
  B3[O.WORKBENCH] = () => { const f = B(-0.3, -0.48, 0, 0.3, 0.48, 0.82, [118, 90, 60], { top: [150, 120, 84] }); f.push(...B(-0.1, -0.3, 0.82, 0.05, -0.1, 0.9, [190, 40, 40]), ...B(0.0, 0.1, 0.82, 0.14, 0.3, 0.86, [100, 100, 106])); return f; };
  B3[O.CHECKOUT] = () => { const f = B(-0.28, -0.46, 0, 0.28, 0.46, 0.9, [90, 94, 100], { top: [60, 62, 66] }); f.push(...B(-0.1, 0.0, 0.9, 0.1, 0.2, 1.06, [30, 32, 36])); return f; };
  B3[O.PILLAR] = () => B(-0.3, -0.3, 0, 0.3, 0.3, 2.3, [128, 126, 120]);
  B3[O.PALLET] = () => { const f = []; for (let i = 0; i < 3; i++) f.push(...B(-0.44, -0.44 + i * 0.36, 0, 0.44, -0.44 + i * 0.36 + 0.14, 0.1, [136, 104, 68])); f.push(...B(-0.44, -0.44, 0.1, 0.44, 0.44, 0.15, [150, 118, 78])); return f; };
  B3[O.CONTAINER] = (o) => { const c = [[150, 52, 44], [48, 84, 130], [64, 112, 74], [140, 100, 50]][o.v & 3]; const f = B(-0.5, -0.5, 0, 0.5, 0.5, 1.6, c); for (const s of f) if (s.role !== 'top') s.d = (x, w, h) => { x.fillStyle = 'rgba(0,0,0,0.3)'; for (let i = 0; i < w; i += 6) x.fillRect(i, 0, 2, h); x.fillStyle = 'rgba(120,60,20,0.28)'; x.fillRect(w * 0.3, h * 0.2, w * 0.2, h * 0.6); grime(x, w, h, 0.5); }; return f; };
  B3[O.GRAVE] = (o) => { const f = B(-0.3, -0.12, 0, 0.3, 0.12, 0.06, [76, 70, 54]); if (o.v & 1) f.push(...B(-0.28, -0.16, 0, -0.2, 0.16, 0.5, [150, 150, 146])); else { f.push(...B(-0.3, -0.03, 0.06, -0.26, 0.03, 0.62, [136, 136, 130]), ...B(-0.3, -0.14, 0.4, -0.26, 0.14, 0.46, [136, 136, 130])); } return f; };
  B3[O.TENT] = () => { const f = G3.prism(0, 0, 0, 0.9, 0.5, 4, [92, 100, 62], { rot: Math.PI / 4, r1: 0.04, top: [80, 90, 56] }); return f; };
  B3[O.WRECKFIRE] = () => G3.prism(0, 0, 0, 0.9, 0.27, 10, [100, 58, 40], { top: [20, 14, 10] });
  B3[O.SIGN] = (o) => B(-0.02, -0.02, 0, 0.02, 0.02, 1.7, [80, 80, 84]).concat(B(-0.02, -0.34, 1.34, 0.02, 0.34, 1.76, [40, 100, 140]));
  B3[O.TRAFFIC] = (o) => { const f = B(-0.03, -0.03, 0, 0.03, 0.03, 2.8, [60, 62, 66]); f.push(...B(-0.1, -0.1, 2.5, 0.1, 0.1, 3.18, [30, 30, 34])); for (const s of f) if (s.role === 'px' || s.role === 'py') s.d = (x, w, h) => { if (w < 4) return; x.fillStyle = '#6a1010'; x.beginPath(); x.arc(w / 2, h * 0.2, w * 0.28, 0, 7); x.fill(); x.fillStyle = '#4a4410'; x.beginPath(); x.arc(w / 2, h * 0.5, w * 0.28, 0, 7); x.fill(); x.fillStyle = '#103a14'; x.beginPath(); x.arc(w / 2, h * 0.8, w * 0.28, 0, 7); x.fill(); }; return f; };
  B3[O.STREETLAMP] = (o) => { const f = B(-0.04, -0.04, 0, 0.04, 0.04, 3.1, [58, 60, 64]); f.push(...B(-0.04, -0.04, 3.04, 0.5, 0.04, 3.12, [58, 60, 64]), ...B(0.35, -0.1, 2.96, 0.6, 0.1, 3.06, o.dead ? [60, 60, 56] : [250, 226, 160])); f.push(...B(-0.12, -0.12, 0, 0.12, 0.12, 0.2, [50, 52, 56])); return f; };
  // base building
  B3[O.BSTORAGE] = () => {
    const f=B(-.38,-.42,0,.38,.42,.55,[131,89,52],{top:[165,119,72]});
    for (const s of f) s.d=(x,w,h)=>{
      const top=s.role==='top';
      planks(x,w,h,top?5:3,top);
      if (!top) { x.fillStyle='#38251c'; x.fillRect(0,6,w,2); }
      for (const a of [4,w-9]) {
        x.fillStyle='#383d40'; x.fillRect(a,0,5,h);
        x.fillStyle='#929594'; x.fillRect(a,0,1.5,h);
        for (const b of [3,h-5]) x.fillRect(a+2,b,2,2);
      }
      if (s.role==='px') {
        x.fillStyle='#282725'; x.fillRect(w/2-4,2,8,13);
        x.fillStyle='#e2af55'; x.fillRect(w/2-3,6,6,6);
      }
    };
    return f;
  };
  B3[O.BWORKBENCH] = () => {
    const f=[], steel=[78,87,92], wood=[118,80,48];
    for (const a of [-.25,.25]) for (const b of [-.41,.41])
      f.push(...B(a-.05,b-.05,0,a+.05,b+.05,.76,wood));
    f.push(...B(-.29,-.45,.14,.29,.45,.21,wood),...B(-.22,-.35,.21,.18,.05,.43,steel));
    const top=B(-.32,-.48,.73,.32,.48,.84,[165,117,70]);
    for (const s of top) if (s.role==='top') s.d=(x,w,h)=>planks(x,w,h,4,false);
    f.push(...top);
    // Tool case with raised handle, bench vise and a loose hammer.
    f.push(...B(-.28,-.4,.84,.04,.03,1.08,[174,54,34]),
      ...B(-.16,-.29,1.08,-.09,-.09,1.14,[47,44,41]),
      ...B(.07,.1,.84,.32,.35,.97,steel),
      ...B(.06,.1,.96,.15,.35,1.08,[116,130,138]),
      ...B(.24,.1,.96,.33,.35,1.08,[116,130,138]),
      ...B(.13,-.39,.84,.18,-.03,.89,[83,54,31]),
      ...B(.04,-.11,.88,.26,-.04,.96,steel));
    return f;
  };
  B3[O.BFIRE] = o => {
    const f=G3.prism(0,0,0,.045,.36,12,[45,39,34],{top:o.lit?[199,70,23]:[82,80,74]});
    for (let i=0;i<10;i++) {
      const a=i*Math.PI/5;
      f.push(...G3.prism(Math.cos(a)*.35,Math.sin(a)*.35,0,.12+i%3*.02,.107,6,
        i%2?[117,111,97]:[91,91,88],{rot:a}));
    }
    for (const a of [-.13,.13]) f.push(...B(a-.05,-.24,.04,a+.05,.24,.14,[73,45,28]));
    f.push(...B(-.23,-.055,.14,.23,.055,.23,[98,60,37]));
    return f;
  };
  B3[O.BBED] = () => {
    const f=B(-.5,-.44,0,.5,.44,.18,[120,90,58]);
    const mattress=B(-.46,-.4,.18,.46,.4,.3,[176,167,139]);
    const blanket=B(-.15,-.41,.3,.47,.41,.37,[78,102,79]);
    for (const s of blanket) if (s.role==='top') s.d=(x,w,h)=>{
      planks(x,w,h,5,false);
      x.fillStyle='#d3bd85'; x.fillRect(0,h-5,w,3);
    };
    const pillow=B(-.44,-.3,.3,-.21,.3,.42,[220,218,208]);
    for (const s of mattress) s.layer=1;
    for (const s of [...blanket,...pillow]) s.layer=2;
    return f.concat(mattress,blanket,pillow);
  };
  B3[O.BLAMP] = () => {
    const iron=[69,66,59];
    return [...B(-.13,-.13,0,.13,.13,.19,iron),...B(-.05,-.05,.19,.05,.05,1.61,[124,87,49]),
      ...B(-.16,-.16,1.61,.16,.16,1.68,iron),...B(-.115,-.115,1.68,.115,.115,1.96,[255,224,151]),
      ...B(-.17,-.17,1.96,.17,.17,2.03,iron),...B(-.08,-.08,2.03,.08,.08,2.1,iron)];
  };
  B3[O.BBARR] = o => {
    const f=[], wear=DSZ.Walls.damage(o);
    for (const a of [-.14,.14]) f.push(...B(a-.07,-.48,.01,a+.07,.48,.14,[92,62,38]));
    for (let i=0;i<5;i++) {
      const y=-.4+i*.2, a=i%2 ? -.1 : .1;
      const h=(i===1 && wear || i===4 && wear===2) ? .21 : .44+(i%3)*.06;
      const tip=G3.prism(a,y,h,h+.22,.078,5,[212,174,113],{r1:.004});
      f.push(...G3.prism(a,y,.06,h,.078,5,[123,84,48]),...tip.filter(s=>s.role!=='top'));
    }
    return f;
  };
  B3[O.BRAIN] = o => {
    const f=G3.prism(0,0,0,.78,.31,12,[60,102,142],{top:o.water>=1?[101,170,194]:[29,42,56]});
    for (const h of [.08,.55,.77]) f.push(...G3.prism(0,0,h,h+.046,.325,12,[71,78,83]).filter(s=>s.role!=='top'));
    f.push(...B(.27,-.04,.17,.43,.04,.24,[187,144,71]),...B(.34,-.07,.24,.39,.07,.29,[176,49,32]));
    return f;
  };
  B3[O.BFURNACE] = o => {
    const f=B(-.36,-.36,0,.36,.36,.8,[125,102,84]);
    for (const s of f) if (s.role!=='top') s.d=(x,w,h)=>{
      planks(x,w,h,4,false);
      for (let i=0;i<4;i++) x.fillRect(w*(i%2?.28:.65),i*h/4,1.5,h/4);
      if (s.role==='px') {
        x.fillStyle='#191919'; x.fillRect(5,6,w-10,h-10);
        x.fillStyle=o.lit?'#ff8b28':'#484341'; x.fillRect(8,12,w-16,h-19);
        x.fillStyle='#342c29'; for (let a=10;a<w-7;a+=5) x.fillRect(a,10,2,h-15);
      }
      grime(x,w,h,.32);
    };
    f.push(...B(-.37,-.37,.8,.37,.37,.88,[77,73,71]),
      ...G3.prism(-.18,.15,.8,1.56,.105,8,[86,83,82]),
      ...G3.prism(-.18,.15,1.55,1.64,.14,8,[66,63,61],{top:[24,24,24]}));
    return f;
  };
  // fences (axis chosen in get())
  function fenceFaces(o, d) {
    const wood = o.t === O.FENCE || o.t === O.BFENCE || o.t === O.BGATE, f = [];
    const axisX = !((o.f | 0) & 1);
    const p = (a0, a1, b0, b1, z0, z1, c, op) => axisX ? B(a0, b0, z0, a1, b1, z1, c, op) : B(b0, a0, z0, b1, a1, z1, c, op);
    if (o.t===O.BFENCE || o.t===O.BGATE) {
      const gate=o.t===O.BGATE, wear=DSZ.Walls.damage(o), iron=[68,73,76];
      for (const a of [-.44,.44]) {
        f.push(...p(a-.055,a+.055,-.065,.065,0,1,[95,64,39]),
          ...p(a-.064,a+.064,-.074,.074,.93,1.015,iron));
      }
      if (gate && o.open) {
        // Two leaves swing back along the posts, leaving the central path clear.
        for (const a of [-.42,.42]) {
          f.push(...p(a-.04,a+.04,-.45,-.04,.1,.83,[138,89,49]));
          for (const h of [.18,.66]) f.push(...p(a-.06,a+.06,-.44,-.03,h,h+.085,iron));
        }
        return f;
      }
      for (let i=0;i<6;i++) {
        const a=-.39+i*.13, broken=(i===1 && wear) || (i===4 && wear===2);
        f.push(...p(a,a+.12,-.04,.04,.06,broken ? .31 : gate ? .85 : .86+(i%3)*.035,
          i%2?[154,107,63]:[132,87,49]));
      }
      for (const h of [.17,.63]) {
        if (gate) {
          for (const a of [-.43,.02]) f.push(...p(a,a+.41,.04,.09,h,h+.09,iron));
        } else f.push(...p(-.48,.48,.04,.1,h,h+.095,[96,65,41]));
      }
      if (gate) f.push(...p(-.09,.09,.05,.13,.38,.52,[191,151,77]));
    } else if (wood) {
      const c = o.t === O.FENCE ? [150, 144, 132] : [140, 100, 62];
      for (const px of [-0.46, 0.0, 0.46]) f.push(...p(px - 0.04, px + 0.04, -0.04, 0.04, 0, 1.0, mul(c, 0.8)));
      f.push(...p(-0.5, 0.5, -0.03, 0.03, 0.2, 0.3, c), ...p(-0.5, 0.5, -0.03, 0.03, 0.62, 0.72, c));
      for (let i = 0; i < 8; i++) if ((i + (o.v | 0)) % 5 !== 4) f.push(...p(-0.5 + i * 0.125 + 0.01, -0.5 + i * 0.125 + 0.11, -0.02, 0.02, 0.05, 0.92 - ((i * 7 + (o.v | 0)) % 3) * 0.06, c, { noEdge: true }));
    } else {
      for (const px of [-0.48, 0.48]) f.push(...p(px - 0.025, px + 0.025, -0.025, 0.025, 0, 1.1, [120, 124, 130]));
      f.push(...p(-0.5, 0.5, -0.02, 0.02, 1.06, 1.1, [120, 124, 130]));
      const m = p(-0.5, 0.5, -0.008, 0.008, 0.06, 1.05, [150, 156, 164], { top: [150, 156, 164] });
      for (const s of m) s.d = (x, w, h) => { x.strokeStyle = 'rgba(30,32,36,0.55)'; x.lineWidth = 0.8; for (let i = -h; i < w + h; i += 5) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + h, h); x.moveTo(i + h, 0); x.lineTo(i, h); x.stroke(); } }; f.push(...m);
    }
    return f;
  }

  // ---- canvas-drawn organics
  // Overlapping leaf sprays leave a broken silhouette and gaps between branches.
  function foliage(x,r,px,py,rx,ry,palette) {
    for (let layer=0;layer<3;layer++) {
      const count=[17,22,12][layer];
      for (let i=0;i<count;i++) {
        const a=r()*Math.PI*2, d=Math.sqrt(r())*.88;
        const u=px+Math.cos(a)*rx*d-layer*rx*.06;
        const v=py+Math.sin(a)*ry*d-layer*ry*.19;
        const size=rx*(.19+r()*.19)*(1-layer*.19);
        x.fillStyle=palette[layer];
        x.beginPath(); x.ellipse(u,v,size,size*.74,r()-.5,0,Math.PI*2); x.fill();
        for (let j=0;j<5;j++) {
          const angle=r()*6.28, dx=Math.cos(angle)*size, dy=Math.sin(angle)*size*.75;
          x.fillStyle=palette[dy<0 && r()<.62 ? layer+1 : layer];
          x.beginPath(); x.ellipse(u+dx,v+dy,size*.48,size*.23,angle+.55,0,Math.PI*2); x.fill();
        }
      }
    }
  }
  const broadleaf=[
    ['#233923','#395528','#557738','#88a852'],
    ['#283e2e','#42643a','#678648','#abc566'],
    ['#463a20','#76562a','#a07332','#d3a14d'],
    ['#203b33','#335542','#52785a','#89a96b']
  ];
  function tree(o) {
    const v = o.v & 3, r = U.mulberry32(o.t*101+v*977+(o.f&1)*373), pine = o.t === O.TREE_PINE, dead = o.t === O.TREE_DEAD;
    const W = 150, H = pine ? 230 : 200, [c, x] = U.canvas2d(W, H), cx = W / 2, by = H - 24;
    // trunk
    const trunk = (w,h,col) => {
      const g=x.createLinearGradient(cx-w,0,cx+w,0);
      g.addColorStop(0,G3.shade(col,1.2)); g.addColorStop(1,G3.shade(col,.5));
      x.fillStyle=g; x.beginPath(); x.moveTo(cx-w,by);
      x.quadraticCurveTo(cx-w*.7,by-h*.5,cx-w*.5,by-h);
      x.lineTo(cx+w*.5,by-h); x.quadraticCurveTo(cx+w*.7,by-h*.5,cx+w,by);
      x.fill(); x.save(); x.clip(); x.fillStyle='#00000040';
      for (let i=0;i<12;i++) x.fillRect(cx-w+r()*w*2,by-r()*h,1,6+r()*14);
      x.restore();
    };
    x.fillStyle='#191c1688'; x.beginPath(); x.ellipse(cx,by,17,5,0,0,7); x.fill();
    for (let i=0;i<7;i++) {
      x.fillStyle=i%2?'#4a3628':'#30281d'; x.beginPath();
      x.moveTo(cx-4,by-14); x.lineTo(cx+4,by-3); x.lineTo(cx+r()*35-17,by+r()*7-3); x.fill();
    }
    if (pine) {
      trunk(5,172,[85,61,40]);
      const tones=v&1 ? ['#152e2b','#20453b','#356454','#5e8870'] : ['#142c20','#23452c','#396338','#63864b'];
      for (let i=0;i<10;i++) {
        const y=by-63-i*14, width=(54-i*4.8)*(v<2?1:.76);
        for (let j=0;j<9;j++) {
          const t=(j%2?1:-1)*(1-j*.105), dx=width*t*(.83+r()*.34);
          const dy=(22+r()*13+j)*(1-i*.051);
          const tone=t<0?2:1;
          x.fillStyle=tones[0]; x.beginPath(); x.moveTo(cx,y-7);
          x.lineTo(cx+dx, y+dy); x.lineTo(cx-dx*.21,y+dy*.85); x.fill();
          for (let k=0;k<14;k++) {
            const u=k/14, a=cx+dx*u, b=y+dy*u;
            const len=(1-u*.74)*(9+r()*12);
            x.fillStyle=tones[r()<.19?tone+1:tone];
            x.beginPath(); x.moveTo(a,b-6);
            x.lineTo(a+Math.sign(t)*len*.6,b+len);
            x.lineTo(a-Math.sign(t)*len*.5,b+len*.5); x.fill();
          }
        }
      }
    } else if (dead) {
      trunk(5, 70, [62, 52, 44]);
      const branch=(px,py,a,len,w,depth)=>{
        const ex=px+Math.cos(a)*len, ey=py+Math.sin(a)*len;
        x.strokeStyle='#392e27'; x.lineWidth=w; x.lineCap='round';
        x.beginPath(); x.moveTo(px,py);
        x.quadraticCurveTo((px+ex)/2+r()*10-5,(py+ey)/2+r()*10-5,ex,ey); x.stroke();
        x.strokeStyle='#bba28170'; x.lineWidth=w*.3;
        x.beginPath(); x.moveTo(px-1,py); x.lineTo(ex-1,ey); x.stroke();
        if (depth && (w>3 || r()>.17)) {
          for (const side of [-1,1]) branch(ex,ey,a+side*(.29+r()*.65),len*(.48+r()*.2),w*.64,depth-1);
        } else if (w>2) {
          x.fillStyle='#c39762'; x.fillRect(ex-w/2,ey-2,w,3);
        }
      };
      branch(cx,by-66,-1.75+r()*.36,v===2?24:39,5,v===2?0:3);
      branch(cx,by-50,-2.7+r()*.52,31,4,v===1?0:2);
      branch(cx,by-44,-.92+r()*.6,32,4,v===3?0:2);
    } else {
      const birch=v===1, spread=birch?24:36;
      trunk(birch?5:7,106,birch?[184,173,148]:[88,65,41]);
      if (birch) for (let i=0;i<14;i++) {
        x.fillStyle='#383830'; x.fillRect(cx-4+r()*4,by-5-i*5,2+r()*4,1+r()*2);
      }
      const crowns=[];
      for (let i=0;i<7;i++) {
        const u=cx+Math.cos(i*2.4)*spread*(.7+r()*.3), y=by-80-i*9+r()*9;
        x.strokeStyle=birch?'#817a68':'#493726'; x.lineWidth=4+r()*2;
        x.beginPath(); x.moveTo(cx,by-41-i*4); x.quadraticCurveTo(u,y+24,u,y); x.stroke();
        crowns.push([u,y,birch?18:24,17]);
      }
      crowns.push([cx,by-115,26,22],[cx-4,by-138,22,16]);
      for (const p of crowns) foliage(x,r,...p,broadleaf[v]);
    }
    return { c, ox: cx, oy: by };
  }
  function bush(o) {
    const v=o.v&3, r=U.mulberry32(v*31+5+(o.f&1)*127), [c,x]=U.canvas2d(76,54);
    x.fillStyle='#15231077'; x.beginPath(); x.ellipse(38,40,29,8,0,0,7); x.fill();
    for (let i=-1;i<=1;i++) foliage(x,r,38+i*15,26+Math.abs(i)*6,14,10+r()*4,broadleaf[v]);
    if (v&1) for (let j=0;j<9;j++) {
      const u=18+r()*40,y=21+r()*13;
      x.fillStyle=v===1?'#bd4937':'#d6c68c';
      x.fillRect(u,y,3,3); x.fillRect(u+3,y-2,2,2);
    }
    return { c, ox: 38, oy: 41 };
  }
  function rock(o) {
    const r = U.mulberry32(o.v * 17 + 3), [c, x] = U.canvas2d(80, 60), pts = [];
    for (let i = 0; i < 9; i++) { const a = i / 9 * 6.28; pts.push([40 + Math.cos(a) * (26 + r() * 8), 36 + Math.sin(a) * (14 + r() * 5) - (Math.sin(a) < 0 ? 8 + r() * 6 : 0)]); }
    const g = x.createLinearGradient(20, 10, 60, 50); g.addColorStop(0, '#9a9a98'); g.addColorStop(1, '#40403e'); x.fillStyle = g; x.beginPath(); pts.forEach((p, i) => i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1])); x.closePath(); x.fill();
    x.strokeStyle = 'rgba(0,0,0,0.5)'; x.lineWidth = 1; x.stroke(); for (let i = 0; i < 10; i++) { x.strokeStyle = 'rgba(0,0,0,0.25)'; x.beginPath(); const px = 20 + r() * 40, py = 18 + r() * 24; x.moveTo(px, py); x.lineTo(px + (r() - 0.5) * 14, py + (r() - 0.5) * 8); x.stroke(); }
    x.fillStyle = 'rgba(60,100,40,0.5)'; x.beginPath(); x.ellipse(36, 36, 14, 4, 0, 0, 7); x.fill();
    return { c, ox: 40, oy: 40 };
  }

  // Bake scuffs into the individual damage variant, clipped to opaque pixels.
  function wearSprite(s, damage, t) {
    const x=s.c.getContext('2d'), r=U.mulberry32(t*77);
    x.save(); x.setTransform(1,0,0,1,0,0);
    x.globalCompositeOperation='source-atop';
    x.fillStyle=damage===2?'#2419114a':'#2419111a'; x.fillRect(0,0,s.c.width,s.c.height);
    for (let i=0;i<damage*5;i++) {
      const a=s.c.width*(.21+r()*.58), b=s.c.height*(.24+r()*.56);
      x.strokeStyle='#271914cc'; x.lineWidth=1.6;
      x.beginPath(); x.moveTo(a-3,b+3); x.lineTo(a,b); x.lineTo(a+3,b-1); x.stroke();
      x.fillStyle='#e3ba8377'; x.fillRect(a-1,b+1,3,1);
    }
    x.restore();
  }
  // Starter furnishings keep their original interaction anchors. Shape the
  // model in local coordinates before rotating and caching its sprite.
  function furnish(o,faces) {
    const oak=[127,87,56], porcelain=[230,234,223], steel=[155,163,161];
    function resize(length,width) {
      for (const face of faces) for (const p of face.p) { p[0]*=length; p[1]*=width; }
    }
    if (o.style==='double') {
      resize(1.68,1.32);
      faces.push(...B(-.88,-.63,.65,-.79,.63,.79,oak));
      for(const y of [-.56,.04]) faces.push(...B(-.72,y,.59,-.41,y+.52,.7,porcelain));
      faces.push(...B(.39,-.61,.48,.73,.61,.53,[100,113,102]));
      for (const a of [.43,.48,.65]) faces.push(...B(a,-.61,.53,a+.025,.61,.54,[195,181,146]));
    } else if (o.style==='sofa') {
      resize(1.08,1.65);
      faces.push(...B(-.21,-.57,.43,.01,-.21,.8,[191,151,108]),
        ...B(-.21,.24,.43,.01,.55,.73,[117,137,123]));
    } else if (o.style==='console') {
      faces.push(...B(-.19,-.71,0,.2,.71,.43,oak),...B(-.21,-.74,.43,.21,.74,.46,[168,121,79]));
      for (const y of [-.67,.33]) {
        faces.push(...B(.2,y,.06,.22,y+.34,.39,[103,70,44]),
          ...B(.22,y+.12,.29,.25,y+.24,.32,steel));
      }
    } else if (o.style==='nightstand') {
      faces=B(-.34,-.38,0,.32,.38,.64,oak);
      for (const s of faces) if (s.role==='px') s.d=goods(13,2);
      faces.push(...B(-.36,-.4,.64,.34,.4,.7,[159,109,66]),
        ...B(0,.01,.7,.25,.32,.76,[61,90,81]),...B(.01,.03,.76,.24,.31,.8,porcelain),
        ...G3.prism(-.08,-.14,.63,.68,.12,12,steel),
        ...G3.prism(-.08,-.14,.68,.93,.025,8,steel),
        ...G3.prism(-.08,-.14,.9,1.14,.2,12,[212,177,119],{r1:.13,top:[242,218,162]}));
    } else if (o.style==='porcelain') {
      faces=B(-.38,-.22,.35,-.19,.22,.85,porcelain);
      faces.push(...B(-.4,-.23,.85,-.17,.23,.9,[248,244,227]),...B(-.3,-.05,.9,-.26,.05,.92,steel));
      for (const [z,h,r,col] of [[0,.23,.16,porcelain],[.23,.17,.24,porcelain],[.4,.04,.255,[247,245,232]],[.44,.01,.176,[71,90,94]]])
        faces.push(...G3.prism(.04,0,z*PROP_Z,(z+h)*PROP_Z,r,16,col,{top:col}));
    } else if (o.style==='vanity') {
      faces.push(...B(-.08,.32,.9,.03,.41,1.07,[58,118,111]));
    } else if (o.style==='range') {
      faces=B(-.32,-.49,0,.32,.49,.92,[81,82,80]);
      faces.push(...B(-.32,-.5,.92,.34,.5,.95,[182,181,166]),
        ...B(.32,-.41,.12,.34,.41,.62,[29,35,38]),...B(.34,-.38,.64,.41,.38,.69,steel));
      for (const y of [-.24,.24]) for(const a of [-.15,.15]) {
        faces.push(...G3.prism(a,y,.95*PROP_Z,.98*PROP_Z,.128,12,[39,40,41]));
        faces.push(...B(.32,y+a*.5,.76,.38,y+a*.5+.07,.83,[26,28,30]));
      }
      if (o.f===1) faces.push(...B(-.32,-.48,1.72,.1,.48,1.82,steel),...B(-.32,-.24,1.82,-.09,.24,2.38,steel));
    } else if (o.style==='sideboard') {
      faces=B(-.29,-.45,0,.28,.45,.69,oak);
      for (const s of faces) if (s.role==='px') s.d=doors2;
      faces.push(...B(-.3,-.47,.69,.3,.47,.74,[161,116,76]),
        ...B(-.15,-.34,.74,.15,.06,.81,[84,102,87]));
    } else if (o.style==='corner') {
      // The north run meets the sink; the return follows the side wall.
      // Facing south, local +Y projects towards world west.
      const west=(o.fit.x<0)===(o.f===1), y0=west ? .1 : -.7, y1=west ? .7 : -.1;
      const front=B(-.69,-.69,0,-.11,.69,.85,oak);
      const side=B(-.11,y0,0,.69,y1,.85,oak);
      for (const s of front) if (s.role==='px') s.d=doors2;
      for (const s of side) if (s.role===(west?'ny':'py')) s.d=doors2;
      const stone=[208,200,177];
      faces=[...front,...side,...B(-.7,-.7,.85,-.1,.7,.9,stone),
        ...B(-.1,y0,.85,.7,y1,.9,stone)];
      const upper=B(-.7,-.69,1.53,-.36,.69,2.28,oak);
      for(const s of upper) if(s.role==='px') s.d=doors2;
      if (o.f===1) faces.push(...upper);
    } else if (o.style==='kitchen' && o.t!==O.FRIDGE) {
      const upper=B(-.3,-.49,1.53,.03,.49,2.28,oak);
      for(const s of upper) if(s.role==='px') s.d=doors2;
      if (o.f===1) faces.push(...upper,...B(-.3,-.5,1.5,.05,.5,1.54,[87,56,35]));
      if (o.t===O.KCAB) {
        faces.push(...B(-.3,-.5,.85,.31,.5,.9,[208,200,177]));
        for(const y of [-.32,-.1]) faces.push(...G3.prism(-.13,y,.91*PROP_Z,1.07*PROP_Z,.07,10,porcelain));
      }
    }
    return faces;
  }
  const lastProps = new WeakMap();
  Props.get = function (o) {
    const t = o.t, d = DSZ.OBJDEF[t];
    const f = (d.tree || d.bush || d.fence || t === O.BARRIER || t === O.CONTAINER) ? (o.f & 1) : (o.f & 3), v = o.v & 3;
    const sign = t === O.BARRIER ? DSZ.Aftermath?.signs.get(o) : null;
    const damage = d.base ? DSZ.Walls.damage(o) : 0;
    const flags = (o.dead ? 1 : 0) | (o.pump ? 2 : 0) | (t === O.BGATE && o.open ? 4 : 0) |
      (sign ? sign==='HALT' ? 8 : 16 : 0) | (damage << 5) | (d.base && d.fire && o.lit ? 128 : 0) |
      (t===O.BRAIN && o.water>=1 ? 256 : 0) | (o.prison ? 512 : 0) |
      (o.style==='corner' && o.fit.x<0 ? 1024 : 0);
    let last = lastProps.get(o);
    if (last && last.t === t && last.f === f && last.v === v && last.flags === flags) return last.sprite;
    const key = t + '|' + f + '|' + v + '|' + flags + (o.style || '');
    let s = cache.get(key);
    if (!s) {
      if (d.tree) s = tree(o);
      else if (t === O.BUSH) s = bush(o);
      else if (t === O.ROCK) s = rock(o);
      else {
        let faces;
        if (d.fence) faces = fenceFaces(o);
        else if (B3[t]) faces = B3[t](o,sign);
        else faces = B(-0.4, -0.4, 0, 0.4, 0.4, 0.8, [160, 80, 160]);
        if (o.style) faces=furnish(o,faces);
        const ang = ((o.f | 0) & 3) * Math.PI / 2;
        const a = (t === O.BARRIER || t === O.CONTAINER) ? ((o.f & 1) ? Math.PI / 2 : 0) : (d.fence ? 0 : ang);
        s = G3.render(faces, a);
        if (damage) wearSprite(s,damage,t);
      }
      cache.set(key, s);
    }
    if (!last) { last = {}; lastProps.set(o, last); }
    last.t = t; last.f = f; last.v = v; last.flags = flags; last.sprite = s;
    return s;
  };
})();

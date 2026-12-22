/* Dead SectorZ — vehicle sprite generation (rendered from shaded 3D faces, 48 headings, lazily cached) */
(function () {
  'use strict';
  const DSZ = window.DSZ, U = DSZ.U, G3 = DSZ.G3;
  const CarArt = DSZ.CarArt = { NANG: 48 };
  const COLORS = [[168, 44, 38], [44, 76, 128], [196, 196, 190], [36, 36, 40], [126, 130, 134], [64, 106, 74], [204, 166, 54], [118, 66, 38], [176, 96, 44], [96, 46, 96]];
  // Vehicles were authored at roughly 50% of their true size: a sedan was 2.3 x 0.98 x 0.82
  // world units, while the player is ~1.76 units tall (so cars looked tiny next to the player
  // and zombies). CAR_SCALE brings every vehicle up to its real proportions relative to the
  // world. All car-local lengths are scaled from one place and the collision shapes below are
  // derived from the scaled dims, so visuals, collision and interaction ranges stay consistent.
  const CAR_SCALE = 1.85;
  CarArt.SCALE = CAR_SCALE;
  const RAW = {
    sedan: { L: 2.3, W: 0.98, hh: 0.5, cab: [-0.62, 0.5, -0.4, 0.2], ch: 0.82, wb: 0.72 },
    hatch: { L: 2.0, W: 0.94, hh: 0.5, cab: [-0.86, 0.46, -0.66, 0.22], ch: 0.86, wb: 0.62, hatch: true },
    taxi: { L: 2.3, W: 0.98, hh: 0.5, cab: [-0.62, 0.5, -0.4, 0.2], ch: 0.82, wb: 0.72, taxi: true, fixed: [226, 184, 40] },
    police: { L: 2.35, W: 1.0, hh: 0.5, cab: [-0.62, 0.52, -0.4, 0.22], ch: 0.82, wb: 0.74, police: true, fixed: [32, 40, 56] },
    van: { L: 2.6, W: 1.04, hh: 0.64, cab: [-1.2, 0.95, -1.18, 0.55], ch: 1.18, wb: 0.84, van: true },
    ambulance: { L: 2.6, W: 1.04, hh: 0.64, cab: [-1.2, 0.95, -1.18, 0.55], ch: 1.18, wb: 0.84, van: true, ambulance: true, fixed: [238, 238, 234] },
    pickup: { L: 2.55, W: 1.04, hh: 0.56, cab: [-0.15, 0.78, -0.02, 0.5], ch: 0.92, wb: 0.82, pickup: true },
    armored: { L: 2.7, W: 1.1, hh: 0.62, cab: [-1.0, 0.92, -0.95, 0.5], ch: 1.16, wb: 0.86, armored: true, fixed: [64, 106, 74] }
  };
  const KINDS = {};
  for (const k in RAW) {
    const r = RAW[k], o = { L: r.L * CAR_SCALE, W: r.W * CAR_SCALE, hh: r.hh * CAR_SCALE, ch: r.ch * CAR_SCALE, wb: r.wb * CAR_SCALE, cab: r.cab.map(v => v * CAR_SCALE) };
    if (r.taxi) o.taxi = true; if (r.police) o.police = true; if (r.van) o.van = true; if (r.pickup) o.pickup = true; if (r.armored) o.armored = true; if (r.ambulance) o.ambulance = true; if (r.hatch) o.hatch = true;
    // police cruisers and ambulances carry a siren
    o.hasSiren = !!(o.police || o.ambulance);
    if (r.fixed) o.fixed = r.fixed;
    // derived collision capsule (used for walls, entities and car-vs-car):
    // col  = circle radius for physics/entities, wcol = circle radius for tile collision,
    // colOff = how far the two end circles sit from the centre along the heading.
    o.col = 0.5 * CAR_SCALE;
    o.wcol = 0.42 * CAR_SCALE;
    o.colOff = Math.max(0, o.L / 2 - o.col);
    KINDS[k] = o;
  }
  CarArt.K = function (kind) { return KINDS[kind] || KINDS.sedan; };
  CarArt.reach = function (kind) { const K = KINDS[kind] || KINDS.sedan; return K.colOff + K.col; };
  CarArt.halfW = function (kind) { return (KINDS[kind] || KINDS.sedan).W / 2; };
  // Human-readable names for the driving HUD. Unknown kinds fall back rather than
  // leaking a raw id into the interface.
  const NAMES = { sedan: 'Sedan', hatch: 'Hatchback', taxi: 'Taxi', police: 'Police Cruiser', van: 'Van', ambulance: 'Ambulance', pickup: 'Pickup', armored: 'Armoured Car' };
  CarArt.name = function (kind) { return NAMES[kind] || 'Vehicle'; };
  // Wrecks/burnt shells with certain kind+colour combinations are missing 1-2 wheels. Shared
  // with the repair logic so the required spare tyres always match the wheels drawn.
  CarArt.missingWheels = function (kind, col, state) {
    const wr = state === 'wreck' || state === 'burnt', seed = (kind.length * 977 + (col | 0) * 131) | 0;
    return wr && ((seed >>> 3) & 3) >= 2 ? (((seed >>> 6) & 1) ? 1 : 2) : 0;
  };
  CarArt.kinds = KINDS;

  // A wheel is a short cylinder with its axis along y (the axle direction), not a box.
  // Round sidewalls + a faceted tread read as a tire; the bottom sits at z0 so it rests on
  // the road instead of looking like a square block sunk into it.
  function wheelGeom(cx, cy, z0, r, width, seg, col, flat) {
    const faces = [], zc = z0 + r, cen = [cx, cy, zc], K = G3.K;
    for (const sign of [1, -1]) {
      const pts = [];
      for (let i = 0; i < seg; i++) {
        const a = (i + 0.5) / seg * Math.PI * 2;
        pts.push([cx + Math.cos(a) * r, cy + sign * width / 2, zc + Math.sin(a) * r]);
      }
      const side = G3.poly(pts, col, cen, { role: sign > 0 ? 'py' : 'ny', noEdge: true });
      // hub cap drawn in the face's own (dw,dh) space
      side.dw = r * 2 * K; side.dh = r * 2 * K;
      side.d = (x, w, h) => {
        x.fillStyle = 'rgba(90,92,98,0.85)'; x.beginPath(); x.arc(w / 2, h / 2, w * 0.26, 0, 7); x.fill();
        x.fillStyle = 'rgba(30,30,34,0.9)'; x.beginPath(); x.arc(w / 2, h / 2, w * 0.12, 0, 7); x.fill();
      };
      faces.push(side);
    }
    for (let i = 0; i < seg; i++) {
      if (flat && i % 2) continue; // wreck wheels: lose alternating tread blocks
      const a0 = i / seg * Math.PI * 2, a1 = (i + 1) / seg * Math.PI * 2;
      const x0 = cx + Math.cos(a0) * r, zA = zc + Math.sin(a0) * r;
      const x1 = cx + Math.cos(a1) * r, zB = zc + Math.sin(a1) * r;
      faces.push(G3.poly([[x0, cy - width / 2, zA], [x1, cy - width / 2, zB], [x1, cy + width / 2, zB], [x0, cy + width / 2, zA]], col, cen, { role: 'tread', noEdge: true }));
    }
    return faces;
  }

  // Door span on a body side face (texture 0..1), aligned under the cabin windows.
  // `py` faces map texture left-to-right front-to-back; `ny` faces are mirrored.
  function doorSpan(K, py) {
    const S = CAR_SCALE, L = K.L / 2;
    const toU = wx => py ? (wx + L) / (2 * L) : (L - wx) / (2 * L);
    if (K.van) {
      // py faces map texture 0=rear→1=front; ny faces are mirrored (0=front→1=rear).
      // The door belongs at the FRONT of the van on both sides.
      return py ? [0.66, 0.90] : [0.10, 0.34];
    }
    if (K.armored) {
      // armoured: cabin door seams are at 0.05 / 0.50 / 0.95 of the cabin face
      const x0 = K.cab[0], x1 = 1.05 * S;
      const a = toU(py ? x0 + 0.05 * (x1 - x0) : x1 - 0.05 * (x1 - x0));
      const b = toU(py ? x0 + 0.95 * (x1 - x0) : x1 - 0.95 * (x1 - x0));
      return [Math.min(a, b), Math.max(a, b)];
    }
    // frustum cabins: glass spans cb[0]..cb[1], inset 0.8 shrinks the visible pane
    const a = toU(K.cab[0]), b = toU(K.cab[1]);
    const mid = (a + b) / 2, half = Math.abs(b - a) / 2 * 0.84;
    if (K.hatch) {
      // hatchback has a single front door: use only the front half of the window span
      return py ? [mid, mid + half] : [mid - half, mid];
    }
    return [mid - half, mid + half];
  }

  function body(kind, col, state) {
    const K = KINDS[kind], faces = [], L = K.L / 2, Wd = K.W / 2, S = CAR_SCALE;
    let c = K.fixed || COLORS[col % COLORS.length];
    if (state === 'burnt') c = [30, 26, 24];
    else if (state === 'wreck') c = [c[0] * 0.78, c[1] * 0.76, c[2] * 0.72];
    const dark = [20, 20, 22], rust = [120, 62, 30], glassCol = state === 'burnt' ? [8, 8, 8] : (state === 'wreck' ? [38, 48, 52] : [26, 38, 50]);
    const wr = state === 'wreck' || state === 'burnt', seed = (kind.length * 977 + col * 131) | 0;
    // wheels — round tires resting on the road, pinned behind the body so they can never
    // be painted over the hood (the earlier flat-top boxes had a hidden face that sometimes
    // appeared on the hood at certain headings).
    const wy = Wd + 0.02 * S, ww = 0.13 * S, wl = 0.3 * S, wz = (state === 'wreck' ? 0.28 : 0.3) * S, wb = K.wb;
    // Only SOME of the undrivable wrecks have lost wheels - about half, and those lose
    // one or two. The choice is derived from kind+colour so a given car keeps the same
    // missing wheels at every heading and in every sprite cache entry.
    const missing = CarArt.missingWheels(kind, col, state);
    const gone = new Set();
    if (missing) {
      const order = [0, 1, 2, 3];
      for (let k = 3; k > 0; k--) { const j = (seed + k * 7919) % (k + 1); const t = order[k]; order[k] = order[j]; order[j] = t; }
      for (let k = 0; k < missing; k++) gone.add(order[k]);
    }
    for (let wi = 0; wi < 4; wi++) {
      if (gone.has(wi)) continue;
      const sx = (wi & 2) ? 1 : -1, sy = (wi & 1) ? 1 : -1;
      const flat = wr && ((sx + sy + seed) & 1);
      const cy = sy > 0 ? wy - ww / 2 : -wy + ww / 2;
      const wf = wheelGeom(sx * wb, cy, 0, wz / 2, ww, 8, [16, 16, 18], flat);
      for (const f of wf) { f.layer = -1; faces.push(f); }
    }
    // lower body
    const lb = G3.box(-L, -Wd, 0.16 * S, L, Wd, K.hh, c, { top: [c[0] * 1.12, c[1] * 1.12, c[2] * 1.12] });
    const trim = (x, w, h) => { x.fillStyle = 'rgba(0,0,0,0.5)'; x.fillRect(0, h * 0.62, w, 1.5); x.fillStyle = 'rgba(255,255,255,0.14)'; x.fillRect(0, h * 0.62 + 1.5, w, 1); };
    const stains = (x, w, h) => {
      if (!wr) return; const r = U.mulberry32(seed + w);
      for (let i = 0; i < 5; i++) { x.fillStyle = 'rgba(' + (state === 'burnt' ? '60,30,10' : '120,62,30') + ',' + (0.18 + r() * 0.25) + ')'; x.beginPath(); x.ellipse(r() * w, h * (0.4 + r() * 0.6), 4 + r() * 16, 2 + r() * 6, 0, 0, 7); x.fill(); }
      const g = x.createLinearGradient(0, h * 0.5, 0, h); g.addColorStop(0, 'rgba(30,24,16,0)'); g.addColorStop(1, 'rgba(30,24,16,0.55)'); x.fillStyle = g; x.fillRect(0, h * 0.5, w, h * 0.5);
      if (state === 'wreck' && r() < 0.6) { x.fillStyle = 'rgba(0,0,0,0.25)'; x.fillRect(r() * w * 0.7, h * 0.15, 3 + r() * 14, 2); }
    };
    for (const f of lb) {
      if (K.pickup && f.role === 'top') f.d = (x, w, h) => {
        // G3.box top-face texture: u runs along +y (w), v from the front (x1) to the rear
        // (x0). Paint the rear section as the sunken, dark cargo floor of the bed.
        const v0 = (L - (cb[0] - 0.02 * S)) / (2 * L);
        x.fillStyle = wr ? '#241e1c' : '#2c2a28';
        x.fillRect(0, h * v0, w, h * (1 - v0));
        x.fillStyle = 'rgba(0,0,0,0.45)'; x.fillRect(0, h * v0, w, 2); // bed front wall
        x.fillStyle = 'rgba(255,255,255,0.06)';
        for (let k = 1; k < 5; k++) x.fillRect(0, h * (v0 + k * (1 - v0) / 5), w, 1); // floor ribs
      };
      if (f.role === 'px') f.d = (x, w, h) => { // front: grille + headlights
        x.fillStyle = 'rgba(0,0,0,0.55)'; x.fillRect(w * 0.28, h * 0.3, w * 0.44, h * 0.3);
        x.fillStyle = 'rgba(180,180,190,0.35)'; for (let i = 0; i < 4; i++) x.fillRect(w * 0.3, h * 0.34 + i * 3, w * 0.4, 1);
        const lit = state === 'ok';
        for (const sx of [0.06, 0.74]) { x.fillStyle = lit ? '#fff4c8' : (state === 'burnt' ? '#111' : '#8a8a80'); x.fillRect(w * sx, h * 0.28, w * 0.2, h * 0.28); x.fillStyle = 'rgba(0,0,0,0.4)'; x.fillRect(w * sx, h * 0.5, w * 0.2, 2); }
        x.fillStyle = 'rgba(0,0,0,0.65)'; x.fillRect(0, h * 0.72, w, h * 0.28); x.fillStyle = 'rgba(190,190,196,0.35)'; x.fillRect(0, h * 0.72, w, 1.5);
        if (K.police) { x.fillStyle = '#e8e8ee'; x.fillRect(w * 0.3, h * 0.12, w * 0.4, 3); }
        stains(x, w, h);
      };
      else if (f.role === 'nx') f.d = (x, w, h) => { // rear: tail lights + plate
        for (const sx of [0.04, 0.76]) { x.fillStyle = state === 'burnt' ? '#2a1010' : '#8a1818'; x.fillRect(w * sx, h * 0.22, w * 0.2, h * 0.3); x.fillStyle = 'rgba(255,120,100,0.35)'; x.fillRect(w * sx, h * 0.22, w * 0.2, 2); }
        x.fillStyle = '#d8d8c8'; x.fillRect(w * 0.36, h * 0.46, w * 0.28, h * 0.2); x.fillStyle = '#222'; for (let i = 0; i < 5; i++) x.fillRect(w * 0.39 + i * w * 0.045, h * 0.52, 2, h * 0.08);
        x.fillStyle = 'rgba(0,0,0,0.65)'; x.fillRect(0, h * 0.74, w, h * 0.26); stains(x, w, h);
      };
      else if (f.role === 'py' || f.role === 'ny') f.d = (x, w, h) => {
        trim(x, w, h);
        const py = f.role === 'py';
        // Livery first, so the door seams and handles stay visible on top of it.
        if (K.taxi) {
          // two-row black/cream checker band, kept between the wheel arches so it never
          // spills onto the tires
          const wheelR = wl * G3.K * 0.68, wheelX = K.wb * G3.K;
          const cx = w / 2 - wheelX + wheelR + 2, cy = h * 0.46, sz = 6;
          const maxRight = w / 2 + wheelX - wheelR - 2;
          const cols = Math.max(0, Math.floor((maxRight - cx) / sz));
          x.fillStyle = 'rgba(248,244,226,0.92)'; x.fillRect(cx, cy, cols * sz, sz * 2);
          x.fillStyle = 'rgba(0,0,0,0.85)';
          for (let r = 0; r < 2; r++) for (let i = 0; i < cols; i++) if ((i + r) & 1) x.fillRect(cx + i * sz, cy + r * sz, sz, sz);
        }
        if (K.police) { x.fillStyle = '#e8e8ee'; x.fillRect(w * 0.2, h * 0.1, w * 0.62, h * 0.36); x.fillStyle = '#2a3042'; x.fillRect(w * 0.26, h * 0.18, w * 0.5, 3); }
        if (K.van) { x.fillStyle = 'rgba(0,0,0,0.25)'; x.fillRect(w * 0.12, h * 0.1, w * 0.2, h * 0.4); }
        if (K.ambulance) {
          x.fillStyle = '#c02020'; x.fillRect(0, h * 0.42, w, h * 0.09);
          const ccx = w * 0.2, ccy = h * 0.3, s = Math.min(w * 0.07, h * 0.14);
          x.fillRect(ccx - s * 0.28, ccy - s, s * 0.56, s * 2);
          x.fillRect(ccx - s, ccy - s * 0.28, s * 2, s * 0.56);
        }
        // Doors aligned under the cabin windows. Sedan/taxi/police have two per side;
        // pickup, van and hatchback have one front door per side.
        const twoDoors = !K.pickup && !K.van && !K.hatch;
        let a, b;
        if (K.pickup) { a = py ? 0.48 : 0.35; b = py ? 0.66 : 0.53; }
        else { [a, b] = doorSpan(K, py); }
        const mid = (a + b) / 2;
        const d1 = w * a, d2 = w * mid, d3 = w * b;
        x.strokeStyle = 'rgba(0,0,0,0.6)'; x.lineWidth = 1.4;
        x.beginPath();
        x.moveTo(d1, 0); x.lineTo(d1, h * 0.86);
        if (twoDoors) x.moveTo(d2, 0), x.lineTo(d2, h * 0.86);
        x.moveTo(d3, 0); x.lineTo(d3, h * 0.86);
        x.stroke();
        x.fillStyle = 'rgba(210,210,216,0.85)';
        if (twoDoors) { x.fillRect(d1 + 4, h * 0.3, 7, 2); x.fillRect(d2 + 4, h * 0.3, 7, 2); }
        else x.fillRect(d3 - 10, h * 0.3, 7, 2);
        // wheel arches on top of the lower door edges
        x.fillStyle = 'rgba(0,0,0,0.85)'; for (const sx of [-1, 1]) { const cx = w / 2 + sx * K.wb * G3.K * (f.role === 'py' ? 1 : -1); x.beginPath(); x.arc(cx, h, wl * G3.K * 0.68, Math.PI, 0); x.fill(); }
        stains(x, w, h);
      };
      faces.push(f);
    }
    // cabin
    const cb = K.cab, cz = K.hh, ch = K.ch;
    // Roof-mounted accessories (sirens, taxi sign) must be pinned to layer 1, otherwise at
    // some headings the cabin roof's top face sorts in front of them and appears to swallow
    // the light bar - the same issue the RWS had. G3.box ignores arbitrary options, so the
    // layer is stamped on the generated faces here.
    const roofBox = (...a) => { for (const f of G3.box(...a)) { f.layer = 1; faces.push(f); } };
    if (K.van) {
      const cf = G3.box(cb[0], -Wd * 0.96, cz, 1.0 * S, Wd * 0.96, ch, c, { top: [c[0] * 1.08, c[1] * 1.08, c[2] * 1.08] });
      for (const f of cf) {
        if (f.role === 'px') { f.glass = true; f.glassCol = glassCol; f.inset = 0.86; if (state === 'wreck') f.crack = seed + 5; }
        else if (f.role === 'py' || f.role === 'ny') f.d = (x, w, h) => {
          // t: 0 = front edge of the cabin, 1 = rear. py and ny mirror each other.
          const py = f.role === 'py', fx = t => py ? w * (1 - t) : w * t;
          const rectT = (t0, t1, y, hh) => { const a = fx(t0), b = fx(t1); x.fillRect(Math.min(a, b), y, Math.abs(b - a), hh); };
          // front windshield: an angled pane at the front of the side face
          x.fillStyle = 'rgba(0,0,0,0.35)';
          x.beginPath(); x.moveTo(fx(0.03), h * 0.12); x.lineTo(fx(0.27), h * 0.12); x.lineTo(fx(0.31), h * 0.68); x.lineTo(fx(0.01), h * 0.68); x.closePath(); x.fill();
          x.fillStyle = glassCol.length ? G3.shade(glassCol, 1.4) : '#222';
          x.beginPath(); x.moveTo(fx(0.06), h * 0.17); x.lineTo(fx(0.25), h * 0.17); x.lineTo(fx(0.28), h * 0.63); x.lineTo(fx(0.04), h * 0.63); x.closePath(); x.fill();
          // cargo side window behind the windshield
          x.fillStyle = 'rgba(0,0,0,0.3)'; rectT(0.40, 0.70, h * 0.22, h * 0.42);
          x.fillStyle = glassCol.length ? G3.shade(glassCol, 1.25) : '#222'; rectT(0.43, 0.67, h * 0.25, h * 0.36);
          if (K.ambulance) { const cx = fx(0.78), cy = h * 0.5, s = Math.min(w * 0.1, h * 0.26); x.fillStyle = '#c02020'; x.fillRect(cx - s * 0.28, cy - s, s * 0.56, s * 2); x.fillRect(cx - s, cy - s * 0.28, s * 2, s * 0.56); }
          stains(x, w, h);
        };
        else if (f.role === 'nx') { f.d = (x, w, h) => { x.fillStyle = 'rgba(0,0,0,0.4)'; x.fillRect(w * 0.1, h * 0.1, w * 0.36, h * 0.3); x.fillRect(w * 0.54, h * 0.1, w * 0.36, h * 0.3); x.fillStyle = 'rgba(0,0,0,0.5)'; x.fillRect(w / 2 - 1, 0, 2, h); if (K.ambulance) { const s = Math.min(w * 0.07, h * 0.16); x.fillStyle = '#c02020'; x.fillRect(w / 2 - s * 0.28, h * 0.5 - s, s * 0.56, s * 2); x.fillRect(w / 2 - s, h * 0.5 - s * 0.28, s * 2, s * 0.56); } stains(x, w, h); }; }
        faces.push(f);
      }
      // ambulance roof siren bar: twin red/blue emergency lights above the front windshield
      if (K.ambulance) {
        const sx = 1.0 * S - 0.14 * S; // front edge of the cabin roof, just behind the windshield
        roofBox(sx - 0.1 * S, -0.28 * S, ch + 0.03 * S, sx + 0.1 * S, 0.0, ch + 0.15 * S, [200, 40, 40]);
        roofBox(sx - 0.1 * S, 0.0, ch + 0.03 * S, sx + 0.1 * S, 0.28 * S, ch + 0.15 * S, [50, 80, 220]);
      }
    } else if (K.armored) {
      // Boxed armoured cabin: narrow slit windows, bolted armour belts and a roof hatch.
      const cf = G3.box(cb[0], -Wd * 0.96, cz, 1.05 * S, Wd * 0.96, ch, c, { top: [c[0] * 1.08, c[1] * 1.08, c[2] * 1.08] });
      for (const f of cf) {
        if (f.role === 'px') { f.glass = true; f.glassCol = glassCol; f.inset = 0.72; if (state === 'wreck') f.crack = seed + 11; }
        else if (f.role === 'nx') f.d = (x, w, h) => {
          x.fillStyle = 'rgba(0,0,0,0.5)'; x.fillRect(w * 0.14, h * 0.18, w * 0.72, h * 0.38);
          x.fillStyle = glassCol; x.fillRect(w * 0.22, h * 0.24, w * 0.56, h * 0.2);
          x.strokeStyle = 'rgba(0,0,0,0.45)'; x.lineWidth = 2; x.beginPath(); x.moveTo(w / 2, h * 0.56); x.lineTo(w / 2, h * 0.96); x.stroke();
          stains(x, w, h);
        };
        else if (f.role === 'py' || f.role === 'ny') f.d = (x, w, h) => {
          // two side doors: slit windows, a central seam and a handle on each door
          x.fillStyle = 'rgba(0,0,0,0.45)';
          for (const sx of [0.10, 0.54]) x.fillRect(w * sx, h * 0.16, w * 0.32, h * 0.24);
          x.fillStyle = glassCol;
          for (const sx of [0.12, 0.56]) x.fillRect(w * sx, h * 0.19, w * 0.28, h * 0.17);
          // door seams
          x.strokeStyle = 'rgba(0,0,0,0.5)'; x.lineWidth = 1.2;
          x.beginPath();
          x.moveTo(w * 0.05, 0); x.lineTo(w * 0.05, h);
          x.moveTo(w * 0.50, 0); x.lineTo(w * 0.50, h);
          x.moveTo(w * 0.95, 0); x.lineTo(w * 0.95, h);
          x.stroke();
          // handles
          x.fillStyle = 'rgba(210,210,216,0.55)';
          x.fillRect(w * 0.38, h * 0.47, 8, 3);
          x.fillRect(w * 0.84, h * 0.47, 8, 3);
          x.fillStyle = 'rgba(0,0,0,0.3)'; x.fillRect(0, h * 0.70, w, h * 0.09); // armour belt
          x.fillStyle = 'rgba(255,255,255,0.12)';
          for (let i = 0; i < 6; i++) x.fillRect(w * (0.08 + i * 0.15), h * 0.84, 2, 2); // bolts
          stains(x, w, h);
        };
        faces.push(f);
      }
      // Remote controlled weapon station on the roof: a low armoured turret with a
      // forward-pointing machine gun, a sensor optic and an ammo box, but no gunner —
      // it reads as an RWS seen on military armoured cars. Every RWS face is pinned to
      // layer 1 so it draws after the car body: the station sits above the roof, and
      // without this the roof's top face could sort in front of the barrel at some
      // headings and appear to swallow it. G3.box does not forward arbitrary options,
      // so the layer is stamped on the generated faces here.
      const rbox = (...a) => { for (const f of G3.box(...a)) { f.layer = 1; faces.push(f); } };
      const rx = (cb[2] + cb[3]) / 2;
      const tz = ch + 0.08 * S;          // higher above roof level
      const arm = [64, 70, 60], armTop = [82, 88, 76], steel = [40, 44, 42];
      // mounting ring / pedestal
      rbox(rx - 0.22 * S, -0.22 * S, tz, rx + 0.22 * S, 0.22 * S, tz + 0.08 * S, [58, 64, 56], { top: [76, 82, 70] });
      // armoured turret housing
      const bz = tz + 0.08 * S;
      rbox(rx - 0.20 * S, -0.16 * S, bz, rx + 0.24 * S, 0.16 * S, bz + 0.24 * S, arm, { top: armTop });
      // sloped front shield for the gun
      rbox(rx + 0.20 * S, -0.10 * S, bz + 0.04 * S, rx + 0.28 * S, 0.10 * S, bz + 0.20 * S, [74, 80, 68], { top: [94, 100, 86] });
      // gun cradle + barrel (points forward along +x), raised higher above roof
      rbox(rx + 0.18 * S, -0.055 * S, bz + 0.18 * S, rx + 0.30 * S, 0.055 * S, bz + 0.26 * S, steel);
      rbox(rx + 0.30 * S, -0.022 * S, bz + 0.24 * S, rx + 1.20 * S, 0.022 * S, bz + 0.30 * S, [30, 32, 32], { top: [46, 48, 48] });
      // muzzle brake at the tip, raised higher
      rbox(rx + 1.14 * S, -0.035 * S, bz + 0.22 * S, rx + 1.22 * S, 0.035 * S, bz + 0.30 * S, [38, 40, 40]);
      // sensor optic block beside the gun
      rbox(rx + 0.02 * S, 0.09 * S, bz + 0.24 * S, rx + 0.16 * S, 0.16 * S, bz + 0.34 * S, [30, 36, 40], { top: [56, 66, 74] });
      // ammo box on the back of the turret
      rbox(rx - 0.32 * S, -0.11 * S, bz + 0.03 * S, rx - 0.20 * S, 0.11 * S, bz + 0.19 * S, [56, 60, 52], { top: [72, 76, 66] });
    } else if (K.pickup) {
      const cab = G3.frustum([cb[0], cb[1], -Wd * 0.94, Wd * 0.94, cz], [cb[2], cb[3], -Wd * 0.84, Wd * 0.84, ch], c, { top: [c[0] * 1.1, c[1] * 1.1, c[2] * 1.1], glassF: true, glassB: true, glassS: true });
      for (const f of cab) {
        if (f.glass) { f.glassCol = glassCol; if (state === 'wreck') f.crack = seed + f.role.length; }
        // Cab draws after the bed: at front headings it must occlude the rails, while the
        // rails (layer 1) still draw after the body top face that used to swallow them.
        f.layer = 2;
      }
      faces.push(...cab);
      // Bed rails sit between body (0) and cab (2): always above the body's top face,
      // never over the cab. The load floor stays baked into that body top face.
      const bx0 = -L, bx1 = cb[0] - 0.02 * S;
      roofBox(bx0, -Wd, cz, bx1, -Wd + 0.08 * S, cz + 0.2 * S, c);
      roofBox(bx0, Wd - 0.08 * S, cz, bx1, Wd, cz + 0.2 * S, c);
      roofBox(bx0, -Wd, cz, bx0 + 0.07 * S, Wd, cz + 0.2 * S, c);
    } else {
      const cab = G3.frustum([cb[0], cb[1], -Wd * 0.9, Wd * 0.9, cz], [cb[2], cb[3], -Wd * 0.78, Wd * 0.78, ch], c, { top: [c[0] * 1.12, c[1] * 1.12, c[2] * 1.12], glassF: true, glassB: true, glassS: true });
      for (const f of cab) if (f.glass) { f.glassCol = glassCol; f.inset = state === 'burnt' ? 0.9 : 0.8; if (state === 'wreck') f.crack = seed + f.role.length * 3; }
      faces.push(...cab);
      if (K.taxi) roofBox((cb[2] + cb[3]) / 2 - 0.12 * S, -0.14 * S, ch + 0.03 * S, (cb[2] + cb[3]) / 2 + 0.12 * S, 0.14 * S, ch + 0.13 * S, [240, 236, 200]);
      if (K.police) { const lx = (cb[2] + cb[3]) / 2;
        roofBox(lx - 0.07 * S, -0.26 * S, ch + 0.03 * S, lx + 0.07 * S, 0.0, ch + 0.11 * S, [200, 40, 40]);
        roofBox(lx - 0.07 * S, 0.0, ch + 0.03 * S, lx + 0.07 * S, 0.26 * S, ch + 0.11 * S, [50, 80, 220]);
      }
    }
    return faces;
  }

  const cache = new Map();
  CarArt.get = function (kind, col, state, ang) {
    const n = CarArt.NANG, ai = ((Math.round(ang / (Math.PI * 2) * n) % n) + n) % n;
    const key = kind + '|' + col + '|' + state + '|' + ai;
    let s = cache.get(key);
    if (s) return s;
    const K = KINDS[kind];
    const faces = body(kind, col, state);
    s = G3.render(faces, ai / n * Math.PI * 2);
    // ground shadow
    cache.set(key, s); return s;
  };
  CarArt.pre = function () { return null; };
})();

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
    armored: { L: 2.7, W: 1.1, hh: 0.62, cab: [-1.19, 0.78, -1.08, 0.43], ch: 1.08, wb: 0.86, armored: true, fixed: [103, 113, 79] }
  };
  const KINDS = {};
  for (const k in RAW) {
    const r = RAW[k], o = { L: r.L * CAR_SCALE, W: r.W * CAR_SCALE, hh: r.hh * CAR_SCALE, ch: r.ch * CAR_SCALE, wb: r.wb * CAR_SCALE, cab: r.cab.map(v => v * CAR_SCALE) };
    if (r.taxi) o.taxi = true; if (r.police) o.police = true; if (r.van) o.van = true; if (r.pickup) o.pickup = true; if (r.armored) o.armored = true; if (r.ambulance) o.ambulance = true; if (r.hatch) o.hatch = true;
    // police cruisers and ambulances carry a siren
    o.hasSiren = !!(o.police || o.ambulance);
    if (r.fixed) o.fixed = r.fixed;
    o.tireRadius = (r.armored ? .225 : .15) * CAR_SCALE;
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
    const faces = [], zc = z0 + r, cen = [cx, cy, zc];
    for (const sign of [1, -1]) {
      const pts = [];
      for (let i = 0; i < seg; i++) {
        const a = (i + 0.5) / seg * Math.PI * 2;
        pts.push([cx + Math.cos(a) * r, cy + sign * width / 2, zc + Math.sin(a) * r]);
      }
      const side = G3.poly(pts, col, cen, { role: sign > 0 ? 'py' : 'ny', noEdge: true });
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

  // Parallel lines interpolate across the actual glass trapezoid, including
  // the sloped windscreen and the shorter rear pane on the hatch.
  function windowDetail(x, pts, role) {
    const line = (a,b,t) => [pts[a][0]+(pts[b][0]-pts[a][0])*t, pts[a][1]+(pts[b][1]-pts[a][1])*t];
    const stroke = (a,b,w,col) => {
      x.strokeStyle = col; x.lineWidth = w; x.beginPath(); x.moveTo(...a); x.lineTo(...b); x.stroke();
    };
    if (role === 'sideL' || role === 'sideR') {
      stroke(line(0,1,.5),line(3,2,.5),3.7,'#15191e');
      stroke(line(0,1,.53),line(3,2,.53),.8,'#929da3');
    } else if (role === 'back') {
      for (let i=2;i<9;i++) stroke(line(0,3,i/10),line(1,2,i/10),.65,'#bf937666');
    } else {
      const box = role === 'px';
      for (const t of [.18,.52]) stroke(line(0,1,t),line(3,2,t+.24),1.2,'#b7d4e125');
      for (const t of [.15,.51]) {
        const a = line(0,1,t), b = line(0,1,t+.32);
        const c = line(3,2,t), d = line(3,2,t+.32);
        const h = box ? .89 : .11, j = box ? .76 : .24;
        stroke([a[0]+(c[0]-a[0])*h,a[1]+(c[1]-a[1])*h],
          [b[0]+(d[0]-b[0])*j,b[1]+(d[1]-b[1])*j],1.45,'#11161bd9');
      }
    }
  }

  function body(kind, col, state) {
    const K = KINDS[kind], faces = [], L = K.L / 2, Wd = K.W / 2, S = CAR_SCALE;
    let c = K.fixed || COLORS[col % COLORS.length];
    if (state === 'burnt') c = [30, 26, 24];
    else if (state === 'wreck') c = [c[0] * 0.78, c[1] * 0.76, c[2] * 0.72];
    const glassCol = state === 'burnt' ? [8, 8, 8] : (state === 'wreck' ? [38, 48, 52] : [36, 57, 72]);
    const wr = state === 'wreck' || state === 'burnt', seed = (kind.length * 977 + col * 131) | 0;
    // wheels — round tires resting on the road, pinned behind the body so they can never
    // be painted over the hood (the earlier flat-top boxes had a hidden face that sometimes
    // appeared on the hood at certain headings).
    const wy = Wd + 0.02 * S, ww = (K.armored ? .19 : .13) * S, wl = K.tireRadius*2, wz = wl - (state === 'wreck' ? .02*S : 0), wb = K.wb;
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
      const wf = wheelGeom(sx * wb, cy, 0, wz / 2, ww, K.armored ? 12 : 8, [16, 16, 18], flat);
      for (const f of wf) { f.layer = -1; faces.push(f); }
    }
    // lower body
    const lb = G3.box(-L, -Wd, 0.16 * S, L, Wd, K.hh, c, { top: [c[0] * 1.12, c[1] * 1.12, c[2] * 1.12] });
    const trim = (x,w,h) => {
      x.fillStyle = '#ffffff36'; x.fillRect(0,1,w,1.7);
      x.fillStyle = '#171a20a6'; x.fillRect(0,h*.62,w,2); x.fillRect(0,h*.86,w,h*.14);
      x.fillStyle = '#ffffff38'; x.fillRect(0,h*.62+2,w,1);
    };
    const stains = (x, w, h) => {
      if (!wr) return; const r = U.mulberry32(seed + w);
      for (let i = 0; i < 5; i++) { x.fillStyle = 'rgba(' + (state === 'burnt' ? '60,30,10' : '120,62,30') + ',' + (0.18 + r() * 0.25) + ')'; x.beginPath(); x.ellipse(r() * w, h * (0.4 + r() * 0.6), 4 + r() * 16, 2 + r() * 6, 0, 0, 7); x.fill(); }
      const g = x.createLinearGradient(0, h * 0.5, 0, h); g.addColorStop(0, 'rgba(30,24,16,0)'); g.addColorStop(1, 'rgba(30,24,16,0.55)'); x.fillStyle = g; x.fillRect(0, h * 0.5, w, h * 0.5);
      if (state === 'wreck' && r() < 0.6) { x.fillStyle = 'rgba(0,0,0,0.25)'; x.fillRect(r() * w * 0.7, h * 0.15, 3 + r() * 14, 2); }
    };
    for (const f of lb) {
      if (f.role === 'top') f.d = (x, w, h) => {
        const hood = h * (L-cb[1])/(2*L);
        if (K.armored) {
          x.fillStyle='#191e18aa'; x.fillRect(w*.21,hood*.16,w*.58,hood*.66);
          x.fillStyle=wr ? '#42372d' : '#747c60';
          for (let k=0;k<6;k++) x.fillRect(w*.23,hood*(.19+k*.1),w*.54,2.4);
          for (const t of [.09,.86]) {
            x.fillStyle='#24281e'; x.fillRect(w*t,hood*.23,5,hood*.36);
            x.fillStyle='#95987c'; x.fillRect(w*t,hood*.23,2,hood*.36);
          }
          stains(x,w,h); return;
        }
        const gloss = x.createLinearGradient(0,0,w,0);
        gloss.addColorStop(0,'#00000045'); gloss.addColorStop(.12,'#ffffff27');
        gloss.addColorStop(.52,'#ffffff00'); gloss.addColorStop(1,'#11141c50');
        x.fillStyle = gloss; x.fillRect(0,0,w,h);
        for (const u of [.11,.89]) {
          x.fillStyle = '#181a213f'; x.fillRect(w*u,2,1.6,hood-2);
          x.fillStyle = '#ffffff40'; x.fillRect(w*u+1.6,2,1,hood-2);
        }
        x.fillStyle='#11151c7a'; x.fillRect(w*.12,3,w*.76,1.3);
        for (let i=0;i<12;i++) x.fillRect(w*(.28+i*.038),hood-6,1.5,4);
        if (wr) stains(x,w,h);
        if (!K.pickup) return;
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
        for (const sx of [.06,.74]) {
          x.fillStyle='#11161a'; x.fillRect(w*sx-1,h*.26,w*.2+2,h*.33);
          x.fillStyle=wr ? '#423c38' : '#b6c6c8'; x.fillRect(w*sx,h*.29,w*.2,h*.22);
          if (!wr) {
            x.fillStyle='#eff1dd'; x.fillRect(w*sx,h*.29,w*.2,2);
            x.fillStyle='#62666a'; x.fillRect(w*(sx+.095),h*.29,1.5,h*.22);
            x.fillStyle='#e49a39'; x.fillRect(w*(sx<.5 ? sx : sx+.16),h*.29,w*.04,h*.22);
          }
        }
        x.fillStyle=wr ? '#453833' : '#bac3c5'; x.fillRect(w*.46,h*.36,w*.08,h*.15);
        x.fillStyle = 'rgba(0,0,0,0.65)'; x.fillRect(0, h * 0.72, w, h * 0.28); x.fillStyle = 'rgba(190,190,196,0.35)'; x.fillRect(0, h * 0.72, w, 1.5);
        if (K.police) { x.fillStyle = '#e8e8ee'; x.fillRect(w * 0.3, h * 0.12, w * 0.4, 3); }
        if (K.armored) {
          x.fillStyle='#151a16'; x.fillRect(.26*w,.12*h,.48*w,.53*h);
          for (let i=0;i<8;i++) {
            x.fillStyle='#59604e'; x.fillRect(w*(.28+i*.058),.14*h,3,.48*h);
            x.fillStyle='#a1a48e'; x.fillRect(w*(.28+i*.058),.14*h,1,.48*h);
          }
          for (const t of [.06,.74]) {
            x.fillStyle='#151913'; x.fillRect(w*t,.38*h,w*.2,1.8);
            x.fillRect(w*(t+.09),.23*h,2,.34*h);
            x.strokeStyle='#888370'; x.lineWidth=2; x.strokeRect(w*(t+.05),.78*h,7,5);
          }
          x.fillStyle='#272b25'; x.fillRect(.33*w,.72*h,.34*w,.26*h);
          x.fillStyle='#808272'; x.fillRect(.38*w,.8*h,.24*w,2);
        }
        stains(x, w, h);
      };
      else if (f.role === 'nx') f.d = (x, w, h) => { // rear: tail lights + plate
        for (const sx of [0.04, 0.76]) { x.fillStyle = state === 'burnt' ? '#2a1010' : '#8a1818'; x.fillRect(w * sx, h * 0.22, w * 0.2, h * 0.3); x.fillStyle = 'rgba(255,120,100,0.35)'; x.fillRect(w * sx, h * 0.22, w * 0.2, 2); }
        if (!wr) {
          x.fillStyle = '#e8d9ae';
          for (const u of [.16,.76]) x.fillRect(w*u,h*.38,w*.08,h*.09);
          x.fillStyle = '#d8d8c8'; x.fillRect(w * 0.36, h * 0.46, w * 0.28, h * 0.2); x.fillStyle = '#222'; for (let i = 0; i < 5; i++) x.fillRect(w * 0.39 + i * w * 0.045, h * 0.52, 2, h * 0.08);
        }
        x.fillStyle='#11161a99'; x.fillRect(w*.27,h*.29,w*.46,1.5);
        x.fillStyle = 'rgba(0,0,0,0.65)'; x.fillRect(0, h * 0.74, w, h * 0.26); stains(x, w, h);
      };
      else if (f.role === 'py' || f.role === 'ny') f.d = (x, w, h) => {
        trim(x, w, h);
        const py = f.role === 'py';
        if (K.armored) {
          x.fillStyle='#1b1e19'; x.fillRect(w*.29,h*.73,w*.42,h*.15);
          x.fillStyle='#868671'; x.fillRect(w*.29,h*.73,w*.42,2);
          for (let i=0;i<4;i++) {
            const u=w*(.3+i*.103);
            x.fillStyle='#15191399'; x.fillRect(u,h*.1,w*.098,h*.51);
            x.fillStyle=wr ? '#463c31' : '#535944'; x.fillRect(u+1,h*.1+1,w*.098-2,h*.51-3);
            x.fillStyle='#a6a183'; x.fillRect(u+4,h*.19,2,2); x.fillRect(u+w*.098-6,h*.19,2,2);
          }
        }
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
        if (K.police) {
          x.fillStyle = '#e8e8ee'; x.fillRect(w*.2,h*.1,w*.6,h*.5);
          x.fillStyle = '#284572'; x.fillRect(w*.2,h*.53,w*.6,2);
          x.font='bold 11px sans-serif'; x.textAlign='center'; x.fillText('POLICE',w*.5,h*.47);
        }
        if (K.van) { x.fillStyle = 'rgba(0,0,0,0.25)'; x.fillRect(w * 0.12, h * 0.1, w * 0.2, h * 0.4); }
        if (K.ambulance) {
          x.fillStyle = '#c02020'; x.fillRect(0, h * 0.42, w, h * 0.09);
          const ccx = w * 0.2, ccy = h * 0.3, s = Math.min(w * 0.07, h * 0.14);
          x.fillRect(ccx - s * 0.28, ccy - s, s * 0.56, s * 2);
          x.fillRect(ccx - s, ccy - s * 0.28, s * 2, s * 0.56);
        }
        if (!K.armored) {
          const twoDoors = !K.pickup && !K.van && !K.hatch;
          const [a,b] = K.pickup ? (py ? [.48,.66] : [.35,.53]) : doorSpan(K,py);
          const d1 = w*a, d2 = w*(a+b)/2, d3 = w*b;
          x.strokeStyle = 'rgba(0,0,0,0.6)'; x.lineWidth = 1.4;
          x.beginPath();
          x.moveTo(d1,0); x.lineTo(d1,h*.86);
          if (twoDoors) { x.moveTo(d2,0); x.lineTo(d2,h*.86); }
          x.moveTo(d3,0); x.lineTo(d3,h*.86);
          x.stroke();
          x.fillStyle = 'rgba(210,210,216,0.85)';
          if (twoDoors) { x.fillRect(d1+4,h*.3,7,2); x.fillRect(d2+4,h*.3,7,2); }
          else x.fillRect(d3-10,h*.3,7,2);
        } else if (!wr) {
          x.fillStyle='#ded9b8'; x.font='bold 10px monospace'; x.textAlign='center';
          x.fillText('Z-04',w*.5,h*.44);
        }
        // wheel arches on top of the lower door edges
        for (const sx of [-1, 1]) {
          const cx = w/2 + sx*K.wb*G3.K;
          x.beginPath();
          if (K.armored) {
            const r = wl*G3.K*.65;
            x.moveTo(cx-r,h); x.lineTo(cx-r,h*.56); x.lineTo(cx-r*.6,h*.2);
            x.lineTo(cx+r*.6,h*.2); x.lineTo(cx+r,h*.56); x.lineTo(cx+r,h);
            x.strokeStyle=wr ? '#372f29' : '#60664e'; x.lineWidth=7; x.stroke();
          } else x.arc(cx,h,wl*G3.K*.63,Math.PI,0);
          x.strokeStyle='#ffffff33'; x.lineWidth=2; x.stroke();
          x.fillStyle='#121316'; x.fill();
        }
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
      // Tapered hull with a raked two-pane windshield and a narrower roof.
      const cf = G3.frustum([cb[0],cb[1],-Wd*.98,Wd*.98,cz],
        [cb[2],cb[3],-Wd*.77,Wd*.77,ch],c,{top:c.map(v=>v*1.12)});
      for (const f of cf) {
        if (f.role === 'top') { faces.push(f); continue; }
        // Use the wide lower edge as the texture basis, with height running up.
        const side = f.role.startsWith('side');
        f.dw = (side ? cb[1]-cb[0] : Wd*1.96)*G3.K;
        f.dh = (ch-cz)*G3.K;
        if (f.role === 'front') f.d = (x,w,h) => {
          for (const u of [.035,.445]) {
            x.fillStyle='#1b201b'; x.fillRect(w*u,h*.2,w*.37,h*.6);
            x.fillStyle=wr ? '#171c1c' : '#3f5861'; x.fillRect(w*u+3,h*.2+3,w*.37-6,h*.6-6);
            x.fillStyle='#a3bfca55'; x.fillRect(w*u+3,h*.58,w*.37-6,2);
            x.fillStyle='#93977d'; x.fillRect(w*u,h*.8,w*.37,2);
            x.fillStyle='#141815'; x.fillRect(w*u+4,h*.3,w*.25,1.7);
          }
          stains(x,w,h);
        };
        else if (f.role === 'back') f.d = (x, w, h) => {
          x.fillStyle='#1c211d'; x.fillRect(w*.42,0,2,h);
          for (const u of [.07,.53]) {
            x.fillStyle='#161b18'; x.fillRect(w*u,h*.46,w*.25,h*.28);
            x.fillStyle=G3.shade(glassCol,1); x.fillRect(w*u+2,h*.46+2,w*.25-4,h*.28-4);
            x.fillStyle='#989779'; x.fillRect(w*u,h*.25,8,2);
          }
          stains(x, w, h);
        };
        else f.d = (x, w, h) => {
          if (f.role==='sideR') { x.translate(w*.82,0); x.scale(-1,1); }
          for (const u of [.06,.3,.54]) {
            x.strokeStyle='#20231d'; x.lineWidth=1.5; x.strokeRect(w*u,h*.04,w*.23,h*.89);
            x.fillStyle='#171d1a'; x.fillRect(w*(u+.022),h*.43,w*.19,h*.37);
            x.fillStyle=G3.shade(glassCol,1.25); x.fillRect(w*(u+.022)+3,h*.43+3,w*.19-6,h*.37-6);
            x.fillStyle='#a6a68c'; x.fillRect(w*(u+.022),h*.8,w*.19,1.5);
            x.fillRect(w*(u+.04),h*.24,7,2);
            for (const t of [.11,.68]) x.fillRect(w*(u+.217),h*t,4,5);
          }
          stains(x, w, h);
        };
        faces.push(f);
      }
      // Draw the turret ring, housing and hatch in order above the hull.
      const rbox = (...a) => { for (const f of G3.box(...a)) { f.layer = 1; faces.push(f); } };
      const rx = (cb[2] + cb[3]) / 2;
      const bz = ch + .09*S, steel = [40,44,42];
      const mount = (parts,layer) => { for (const f of parts) { f.layer=layer; faces.push(f); } };
      mount(G3.prism(rx,0,ch,bz,.325*S,12,steel,{top:[79,84,66]}),.5);
      mount(G3.frustum([rx-.27*S,rx+.25*S,-.235*S,.235*S,bz],
        [rx-.19*S,rx+.16*S,-.16*S,.16*S,bz+.24*S],c,{top:c.map(v=>v*1.17)}),1);
      mount(G3.prism(rx-.06*S,0,bz+.24*S,bz+.275*S,.116*S,8,steel,{top:c}),1.1);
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
    for (const f of faces) {
      if (f.glass && state !== 'burnt' && !(K.pickup && f.role.startsWith('side'))) f.windowDetail = windowDetail;
      if (f.role !== 'top' || f.p[0][2] !== ch) continue;
      // Frustum roofs run lengthwise; box roofs run across the vehicle.
      const box = K.van;
      if (!box) { f.dw = Math.round((cb[3]-cb[2])*G3.K); f.dh = Math.round(Wd*1.56*G3.K); }
      f.d = (x,w,h) => {
        x.strokeStyle='#10141a47'; x.lineWidth=2; x.strokeRect(3,3,w-6,h-6);
        x.strokeStyle='#ffffff35'; x.strokeRect(5,5,w-10,h-10);
        if (K.armored) {
          x.fillStyle='#24291d'; x.fillRect(w*.07,h*.18,w*.19,h*.64);
          x.fillStyle=wr ? '#3d3328' : '#777c60';
          for (let i=0;i<8;i++) x.fillRect(w*.08,h*(.2+i*.078),w*.17,3);
          for (const t of [.15,.58]) {
            x.fillStyle='#32382b'; x.fillRect(w*.75,h*t,w*.17,h*.27);
            x.fillStyle=wr ? '#443729' : '#81876b'; x.fillRect(w*.75+2,h*t+2,w*.17-4,h*.27-4);
          }
        }
        if (box) for (let i=1;i<=5;i++) {
          x.fillStyle='#171d232e'; x.fillRect(w*i/6,h*.16,3,h*.75);
          x.fillStyle='#ffffff36'; x.fillRect(w*i/6+3,h*.16,2,h*.75);
        }
        if (K.hatch) {
          x.fillStyle='#1b222b'; x.fillRect(w*.35,h*.15,w*.48,h*.7);
          x.fillStyle='#364c5c'; x.fillRect(w*.35+2,h*.15+2,w*.48-4,h*.7-4);
        }
        if (K.police) { x.fillStyle='#f0eee3'; x.font='bold 15px sans-serif'; x.fillText('27',w*.13,h*.61); }
        if (K.ambulance) {
          x.fillStyle='#c43128'; x.fillRect(w*.4,h*.37,w*.2,w*.6); x.fillRect(w*.2,h*.37+w*.2,w*.6,w*.2);
        }
        stains(x,w,h);
      };
    }
    return {faces,gone};
  }

  // All overlays use the same quantised heading as the body. Project the
  // wheel faces onto the outside of the arches rather than under the doors.
  function finish(s, K, ang, state, gone) {
    const x = s.c.getContext('2d'), ca = Math.cos(ang), sa = Math.sin(ang);
    const u = ca-sa, v = ca+sa, side = u > 0 ? 1 : -1;
    const project = (a,b,z) => [(a*u-b*v)*32,(a*v+b*u)*16-z*G3.ZU];
    const half = K.W/2, L = K.L/2, burnt = state === 'burnt';
    const disk = (r,color) => { x.fillStyle=color; x.beginPath(); x.arc(0,0,r,0,Math.PI*2); x.fill(); };
    s.hubs = [];
    if (Math.abs(u) > .05) {
      for (const dir of [-1,1]) {
        const missing = gone.has((dir>0 ? 2 : 0)+(side>0 ? 1 : 0));
        const r = K.tireRadius - (state === 'wreck' ? .01*CAR_SCALE : 0);
        const [px,py] = project(dir*K.wb,side*(half+.02*CAR_SCALE),r);
        x.save(); x.setTransform(u*32*r,v*16*r,0,G3.ZU*r,s.ox+px,s.oy+py);
        if (!missing) {
          disk(1,'#111215'); disk(.91,'#24262b'); disk(.76,'#13151a');
          if (K.armored) {
            x.fillStyle='#101213';
            for (let i=0;i<20;i++) { x.rotate(Math.PI/10); x.fillRect(.82,-.103,.19,.206); }
          }
          disk(.61,burnt ? '#43352e' : K.armored ? '#68705e' : '#a9afb2');
          disk(.51,burnt ? '#231c18' : K.armored ? '#353b2b' : '#515963');
          for (let i=0;i<6;i++) {
            x.rotate(Math.PI/3); x.fillStyle=burnt ? '#302723' : '#242628'; x.fillRect(.24,-.085,.2,.17);
          }
          if (state === 'ok') s.hubs.push([px,py]);
        }
        disk(.245,missing || burnt ? '#885136' : '#b9bfc2'); disk(.115,'#292d31');
        x.restore();
      }
      if (!burnt) {
        const [px,py] = project(K.cab[1]-.12*CAR_SCALE,side*(half+.065),K.hh+.095);
        x.save(); x.translate(px,py);
        x.fillStyle='#171b21'; x.fillRect(-4,-2,8,5); x.fillRect(-2,2,4,3);
        x.fillStyle=v<0 ? '#99b1bc' : '#525862'; x.fillRect(-3,-1,6,2); x.restore();
      }
    }
    s.axle = [u*32,v*16];
    if (K.armored && v < -.12) {
      // Rear-door spare stays inside the silhouette and clear of both lamps.
      const [px,py] = project(-L,0,K.hh+.04);
      x.save(); x.setTransform(-v*15,u*7.5,0,18,s.ox+px,s.oy+py);
      disk(1,'#101110'); disk(.91,'#2a2b27'); disk(.74,'#141613');
      disk(.55,burnt ? '#493527' : '#76795d'); disk(.43,'#34392d');
      for (let i=0;i<16;i++) { x.rotate(Math.PI/8); x.fillStyle='#101110'; x.fillRect(.8,-.08,.2,.16); }
      disk(.21,'#858570'); x.restore();
    }
    s.front = v > .02;
    s.lamps = [];
    if (Math.abs(v) > .02) for (const sign of [-1,1]) {
      const z = K.hh - (K.hh-.16*CAR_SCALE)*(s.front ? .4 : .37);
      s.lamps.push(project(s.front ? L : -L,sign*half*(s.front ? .68 : .72),z));
    }
    if (K.hasSiren) s.bar = [-1,1].map(sign => project(K.ambulance ? .86*CAR_SCALE : (K.cab[2]+K.cab[3])/2,
      sign*.13*CAR_SCALE,K.ch+(K.ambulance ? .15 : .11)*CAR_SCALE));
    s.hood = project(L*.67,0,K.hh);
    const footprint = new Path2D();
    for (const [a,b] of [[L,half],[L,-half],[-L,-half],[-L,half]]) footprint.lineTo(...project(a,b,0));
    footprint.closePath(); s.footprint = footprint;
  }

  const cache = new Map(), models = new Map();
  CarArt.get = function (kind, col, state, ang) {
    const n = CarArt.NANG, ai = ((Math.round(ang / (Math.PI * 2) * n) % n) + n) % n;
    const model = kind + '|' + col + '|' + state, key = model + '|' + ai;
    let s = cache.get(key);
    if (s) return s;
    const K = KINDS[kind];
    let m = models.get(model);
    if (!m) { m = body(kind,col,state); models.set(model,m); }
    const angle = ai / n * Math.PI * 2;
    s = G3.render(m.faces, angle);
    finish(s,K,angle,state,m.gone);
    if (cache.size >= 384) cache.delete(cache.keys().next().value);
    cache.set(key, s); return s;
  };
  CarArt.pre = function () { return null; };
})();

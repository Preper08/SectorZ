/* Dead SectorZ — zombies (senses, flow-field pathing, bashing), vehicles (arcade physics), combat, particles */
(function () {
  'use strict';
  const DSZ = window.DSZ, U = DSZ.U, C = DSZ.C, W = DSZ.World, O = DSZ.O, D = DSZ.OBJDEF, A = DSZ.Audio;
  const E = DSZ.Ents = {};

  const ZT = {
    walker: { speed: 1.25, hp: 60, dmg: 12, r: 0.3, sc: 1, rate: 1.1 },
    // Warehouse staff who turned. Same stats as a walker - the hi-vis vest and hard hat are
    // visual only for now; no extra protection or behaviour is granted by the workwear.
    worker: { speed: 1.25, hp: 60, dmg: 12, r: 0.3, sc: 1, rate: 1.1 },
    runner: { speed: 3.9, hp: 42, dmg: 9, r: 0.3, sc: 1, rate: 0.8 },
    brute: { speed: 1.05, hp: 240, dmg: 26, r: 0.42, sc: 1.2, rate: 1.5 },
    crawler: { speed: 0.7, hp: 38, dmg: 8, r: 0.27, sc: 1, rate: 1.1 },
    // Ex-soldiers still holding their kit: tougher and more dangerous than a walker, but no
    // match for a brute in a straight fight. Found around the military compound.
    military: { speed: 1.55, hp: 130, dmg: 18, r: 0.32, sc: 1.05, rate: 1 },
    // Officers who never left the station: fit, armed and still in uniform.
    police: { speed: 1.7, hp: 95, dmg: 15, r: 0.3, sc: 1.02, rate: 0.95 },
    // Inmates who turned inside the holding cells: unarmed and soft, but desperate and quick.
    prisoner: { speed: 1.45, hp: 72, dmg: 13, r: 0.3, sc: 1, rate: 1.05 },
    // A heavyweight inmate: brute strength and bulk, but still soft from lockup and never issued a weapon.
    prisonerBrute: { speed: 1.1, hp: 220, dmg: 24, r: 0.4, sc: 1.18, rate: 1.4 },
    // The hospital's own staff: the infection got them too, and they still carry the ward's stock.
    doctor: { speed: 1.35, hp: 80, dmg: 13, r: 0.3, sc: 1, rate: 1.05 },
    // Nurses: quicker on their feet and lighter than the doctors - the ward staff who ran the halls.
    nurse: { speed: 1.45, hp: 85, dmg: 12, r: 0.3, sc: 1, rate: 1.0 },
    // Brute builds of the uniformed dead: same kit, much more mass and no stagger.
    policeBrute: { speed: 1.25, hp: 230, dmg: 24, r: 0.4, sc: 1.17, rate: 1.35 },
    militaryBrute: { speed: 1.15, hp: 260, dmg: 28, r: 0.43, sc: 1.22, rate: 1.45 },
    doctorBrute: { speed: 1.15, hp: 210, dmg: 22, r: 0.4, sc: 1.16, rate: 1.35 },
    // The hospital's worst patient: the same Brut strength and mass as the walking brute, worn
    // in torn, neglected hospital pajamas with blood and bandages instead of a uniform.
    patientBrut: { speed: 1.05, hp: 240, dmg: 26, r: 0.42, sc: 1.2, rate: 1.5 },
    // The priest who never left the church: a brute in a black cassock, standing still behind
    // the altar until someone comes close enough to be seen.
    priestBrut: { speed: 1.05, hp: 250, dmg: 27, r: 0.42, sc: 1.2, rate: 1.45 }
  };
  E.ZT = ZT;
  // One shared check for everything that makes a brute a brute: no stagger, a short-range
  // charge and enough mass to damage a car on contact.
  const BRUTE_TYPES = { brute: 1, prisonerBrute: 1, policeBrute: 1, militaryBrute: 1, doctorBrute: 1, patientBrut: 1, priestBrut: 1 };
  const isBruteType = type => !!BRUTE_TYPES[type];

  // ------------------------------------------------------------ particles & decals
  E.particle = function (S, o) { if (S.particles.length > 700) S.particles.shift(); o.max = o.life; S.particles.push(o); return o; };
  E.blood = function (S, x, y, ang, n, amt) {
    for (let i = 0; i < n; i++) { const a = ang + (Math.random() - 0.5) * 1.3, sp = 1 + Math.random() * 4; E.particle(S, { type: 'blood', x, y, z: 0.7 + Math.random() * 0.5, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: 1.5 + Math.random() * 3, life: 0.5 + Math.random() * 0.5, size: 1.6 + Math.random() * 2, seed: Math.random(), grav: 14, decal: 1 }); }
    if (amt) E.decal(S, { type: 'blood', x: x + Math.cos(ang) * 0.4, y: y + Math.sin(ang) * 0.4, r: 0.25 + Math.random() * amt, a: 0.55 + Math.random() * 0.3 });
  };
  E.decal = function (S, d) { S.decals.push(d); if (S.decals.length > 420) S.decals.shift(); };
  E.smoke = function (S, x, y, z, size, a, life) { E.particle(S, { type: 'smoke', x, y, z, vx: (Math.random() - 0.5) * 0.6, vy: (Math.random() - 0.5) * 0.6, vz: 0.6 + Math.random() * 0.8, life: life || 1.8, size: size || 40, a: a || 0.7, grav: 0, drag: 0.5 }); };
  E.sparks = function (S, x, y, z, n, col) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, sp = 1 + Math.random() * 4; E.particle(S, { type: 'spark', x, y, z, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: 1 + Math.random() * 3, life: 0.25 + Math.random() * 0.3, grav: 9 }); } };
  E.debris = function (S, x, y, z, n, col) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, sp = 1 + Math.random() * 3; E.particle(S, { type: 'debris', x, y, z, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: 1 + Math.random() * 3, life: 0.6 + Math.random() * 0.5, size: 2 + Math.random() * 3, col: col, grav: 12, bounce: 1 }); } };
  E.floatText = function (S, x, y, text, col, size) { E.particle(S, { type: 'text', x, y, z: 1.9, vx: 0, vy: 0, vz: 0.9, life: 1.1, text, col, size: size || 13, grav: 0 }); };
  E.updateParticles = function (S, dt) {
    const P = S.particles;
    let write = P.length;
    for (let i = P.length - 1; i >= 0; i--) {
      const p = P[i]; p.life -= dt;
      if (p.life <= 0) { if (p.type === 'blood' && p.decal && Math.random() < 0.5) E.decal(S, { type: 'blood', x: p.x, y: p.y, r: 0.07 + Math.random() * 0.08, a: 0.6 }); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.type==='drip' && !p.landed && p.z<=p.basin) {
        p.z=p.basin; p.vz=p.grav=0; p.landed=true; p.life=p.max=.24;
        A.play('drip',p.x,p.y,.8);
      }
      if (p.grav) p.vz -= p.grav * dt;
      if (p.drag) { const k = Math.exp(-p.drag * dt); p.vx *= k; p.vy *= k; }
      if (p.z < 0 && p.grav) { p.z = 0; if (p.bounce) { p.vz = -p.vz * 0.4; p.vx *= 0.6; p.vy *= 0.6; p.bounce--; } else if (p.type === 'blood' || p.type === 'casing') { p.vx = p.vy = p.vz = 0; p.life = Math.min(p.life, p.type === 'blood' ? 0.01 : 8); } else p.life = 0; }
      P[--write] = p;
    }
    if (write) { const count = P.length - write; P.copyWithin(0, write); P.length = count; }
    for (let i = S.decals.length - 1; i >= 0; i--) { const d = S.decals[i]; if (d.ttl !== undefined) { d.ttl -= dt; if (d.ttl < 3) d.fade = Math.max(0, d.ttl / 3); if (d.ttl <= 0) S.decals.splice(i, 1); } }
    for (let i = S.bullets.length - 1; i >= 0; i--) { S.bullets[i].t += dt; if (S.bullets[i].t > S.bullets[i].max) S.bullets.splice(i, 1); }
    for (let i = S.glowLights.length - 1; i >= 0; i--) { S.glowLights[i].t -= dt; if (S.glowLights[i].t <= 0) S.glowLights.splice(i, 1); }
  };

  // ------------------------------------------------------------ noise
  E.noise = function (S, x, y, r, strength) {
    const living = S.worldMode === 'living';
    if (living) r *= 1 + .2 * (1 - DSZ.Render.daylight(S.hour));
    if (S.noiseEvents.length >= 32) S.noiseEvents.shift();
    S.noiseEvents.push({ x, y, r, t: 0.0 });
    for (const z of S.zombies) {
      if (z.dead || z.state === 'chase') continue;
      const dx = z.x - x, dy = z.y - y, d = Math.hypot(dx, dy); if (d > r) continue;
      // walls dampen sound
      let rr = r; if (!W.los(x, y, z.x, z.y)) rr *= 0.62; if (d > rr) continue;
      if (living) {
        z.sleeper = false; z.trackTarget = null; z.route = null;
        z.state = 'investigate'; z.tx = x; z.ty = y;
        z.alert = Math.min(140, 6 + d / (z.speed * .8));
      } else {
        z.state = 'investigate'; z.tx = x + (Math.random() - 0.5) * 2; z.ty = y + (Math.random() - 0.5) * 2; z.alert = 6;
      }
    }
  };

  // ------------------------------------------------------------ zombies
  E.spawnZombie = function (S, x, y, type, seed, opts) {
    const T = ZT[type] || ZT.walker; seed = seed === undefined ? (Math.random() * 1e6) | 0 : seed;
    // difficulty scales toughness and bite damage; speed/behaviour are untouched so the
    // zombies still feel like the same creatures, just harder or softer hitting
    const pw = DSZ.DIFFCUR ? DSZ.DIFFCUR.zPower : 1;
    const hp = Math.round(T.hp * pw), dmg = T.dmg * pw;
    const lying = !!(opts && opts.lie);
    const z = { x, y, vx: 0, vy: 0, ang: Math.random() * 6.28, type, hp, maxhp: hp, speed: T.speed * (0.85 + Math.random() * 0.3), dmg, r: T.r, sc: T.sc, rate: T.rate, seed, state: 'idle', alert: 0, tx: x, ty: y, wander: Math.random() * 4, cool: 0, atkT: 0, ph: Math.random() * 6.28, dead: false, deadT: 0, alpha: 1, flash: 0, burn: 0, groan: 3 + Math.random() * 12, limp: Math.random() < 0.3, sleeper: Math.random() < 0.35, bash: 0, lostT: 0, stuck: 0, spikeT: 0, id: ++E.zid };
    if (lying) { z.sleeper = false; z.alert = 4; z.lie = true; }
    if (opts && opts.stand) { z.stand = true; z.sleeper = false; z.alert = 0; }
    z.spec = DSZ.Fig.zombieSpec(seed, type);
    z.pose = { arms: 'down', af: 0, legs: lying ? 'dead' : (type === 'crawler' ? 'crawl' : 'idle'), lf: lying ? Math.min(6, Math.max(2, opts.lf || 5)) : 0, limp: z.limp };
    S.zombies.push(z); return z;
  };
  E.zid = 0;

  // flow field toward player
  const FD = new Int16Array(C.W * C.H), FS = new Int32Array(C.W * C.H); let fgen = 0;
  E.flowDist = (x, y) => (x < 0 || y < 0 || x >= C.W || y >= C.H) ? 9999 : (FS[y * C.W + x] === fgen ? FD[y * C.W + x] : 9999);
  function tileCost(x, y) {
    if (!W.inb(x, y)) return 0;
    const i = y * C.W + x; if (!W.solid[i]) return 1;
    const o = W.obj[i], d = o && D[o.t]; if (!d) return 1;
    if (d.door && !o.locked && !o.base) return 2;
    // costs must be whole numbers: the flood field is an Int16Array and its bucket
    // queue is indexed by accumulated distance, so a fractional cost (e.g. a wall at
    // 300 hp giving 9 + 7.5 = 16.5) would be stored but never expanded, making every
    // tile behind that obstacle unreachable. Rounding keeps breakable walls on the
    // graph so zombies path into them and bash them instead of milling outside.
    if (d.hp && d.hp < 900 && (d.wall || d.fence || d.base)) return 9 + Math.min(14, Math.round((o.hp || d.hp) / 40));
    return 0;
  }
  E.updateFlow = function (S) {
    const p = S.player, sx = Math.floor(p.x), sy = Math.floor(p.y), R = 36;
    fgen++; const buckets = []; const push = (d, i) => { (buckets[d] || (buckets[d] = [])).push(i); };
    const si = sy * C.W + sx; FD[si] = 0; FS[si] = fgen; push(0, si);
    for (let d = 0; d < buckets.length; d++) {
      const b = buckets[d]; if (!b) continue;
      for (let k = 0; k < b.length; k++) {
        const i = b[k]; if (FD[i] !== d) continue;
        const x = i % C.W, y = (i / C.W) | 0;
        for (let n = 0; n < 4; n++) {
          const nx = x + (n === 0 ? 1 : n === 1 ? -1 : 0), ny = y + (n === 2 ? 1 : n === 3 ? -1 : 0);
          if (Math.abs(nx - sx) > R || Math.abs(ny - sy) > R || !W.inb(nx, ny)) continue;
          const c = tileCost(nx, ny); if (!c) continue;
          const ni = ny * C.W + nx, nd = d + c;
          if (FS[ni] !== fgen || FD[ni] > nd) { FS[ni] = fgen; FD[ni] = nd; push(nd, ni); }
        }
      }
    }
  };
  function flowDir(z) {
    const tx = Math.floor(z.x), ty = Math.floor(z.y); let best = E.flowDist(tx, ty), bx = 0, by = 0;
    if (best >= 9999) return null;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = tx + dx, ny = ty + dy, d = E.flowDist(nx, ny);
      if (d >= best) continue;
      if (dx && dy && (!tileCost(tx + dx, ty) || !tileCost(tx, ty + dy))) continue;
      best = d; bx = dx; by = dy;
    }
    if (!bx && !by) return null;
    const cx = tx + bx + 0.5, cy = ty + by + 0.5, l = Math.hypot(cx - z.x, cy - z.y) || 1;
    return [(cx - z.x) / l, (cy - z.y) / l, tx + bx, ty + by];
  }

  // Follow a sound, a last sighting or a migration destination, never the player flow.
  // One reverse flood per shared target. Expand lazily, with a frame budget for sirens.
  const paths = new Map(), offsets = [1, -1, C.W, -C.W];
  let pathBudget = 0, pathWorld;
  function targetDir(z) {
    let dx = z.tx - z.x, dy = z.ty - z.y;
    if (W.raycastSolid(z.x, z.y, z.tx, z.ty)) {
      const start = Math.floor(z.y) * C.W + Math.floor(z.x);
      const goal = Math.floor(z.ty) * C.W + Math.floor(z.tx);
      const key = z.state === 'migrate' ? goal : goal + W.solid.length;
      let field = paths.get(key);
      if (!field) {
        if (pathBudget <= 0) return null;
        if (paths.size >= 16) paths.delete(paths.keys().next().value);
        const next = new Uint16Array(C.W * C.H), queue = new Uint16Array(next.length);
        next[goal] = goal + 1; queue[0] = goal;
        field = { next, queue, head: 0, tail: 1 };
        paths.set(key, field);
      }
      const { next, queue } = field;
      while (!next[start] && field.head < field.tail && pathBudget > 0) {
        pathBudget--;
        const i = queue[field.head++];
        for (const step of offsets) {
          const j = i + step;
          if (j < 0 || j >= next.length || next[j]) continue;
          if (W.solid[j]) {
            const o = W.obj[j];
            if (z.state === 'migrate' || !o || !D[o.t].door) continue;
          }
          if ((step === 1 && j % C.W === 0) || (step === -1 && i % C.W === 0)) continue;
          next[j] = i + 1; queue[field.tail++] = j;
        }
      }
      if (!next[start]) {
        if (field.head === field.tail) { z.state = 'idle'; z.route = null; }
        return null;
      }
      const tile = next[start] - 1;
      if (W.solid[tile] && W.obj[tile] && D[W.obj[tile].t].door) {
        return [0, 0, W.obj[tile]];
      }
      dx = tile % C.W + .5 - z.x; dy = Math.floor(tile / C.W) + .5 - z.y;
    }
    const len = Math.hypot(dx, dy) || 1;
    return [dx / len, dy / len];
  }

  // spatial hash for separation
  const CELL = 2, GW = Math.ceil(C.W / CELL) + 1; let hash = new Map();
  function rebuildHash(S) { hash.clear(); for (const z of S.zombies) { if (z.dead || !z.active) continue; const k = ((z.y / CELL) | 0) * GW + ((z.x / CELL) | 0); let a = hash.get(k); if (!a) hash.set(k, a = []); a.push(z); } }
  function separate(z) {
    const cx = (z.x / CELL) | 0, cy = (z.y / CELL) | 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const a = hash.get((cy + dy) * GW + cx + dx); if (!a) continue;
      for (const o of a) {
        if (o === z) continue;
        const ex = z.x - o.x, ey = z.y - o.y, m = z.r + o.r + 0.05;
        if (Math.abs(ex) >= m || Math.abs(ey) >= m) continue;
        const d = Math.hypot(ex, ey);
        if (d < m && d > 1e-4) {
          const f = (m - d) * 0.45 / d, nx = z.x + ex * f, ny = z.y + ey * f;
          if (!W.hitCircle(nx, ny, z.r)) { z.x = nx; z.y = ny; }
        }
      }
    }
  }

  // Collision capsule for a vehicle: two circles at the front and rear plus one in the
  // middle, sized from the kind's dims (see CarArt.kinds). Drives wall collision, entity
  // pushing, car-vs-car and the interaction/reach ranges, so everything scales with the art.
  function writeCarCircles(c, out) {
    const ca = Math.cos(c.ang), sa = Math.sin(c.ang), K = DSZ.CarArt.K(c.kind), r = K.col, o = K.colOff;
    for (let i = 0; i < 3; i++) {
      const q = out[i] || (out[i] = []), offset = (i - 1) * o;
      q[0] = c.x + ca * offset; q[1] = c.y + sa * offset; q[2] = r;
    }
    out.length = 3; return out;
  }
  const carCircleCache = new WeakMap();
  E.carCircles = function (c, out) {
    if (c.kind === undefined) return writeCarCircles(c, out);
    let shape = carCircleCache.get(c);
    if (!shape) { shape = { circles: [[], [], []] }; carCircleCache.set(c, shape); }
    if (shape.x !== c.x || shape.y !== c.y || shape.ang !== c.ang || shape.kind !== c.kind) {
      writeCarCircles(c, shape.circles);
      shape.x = c.x; shape.y = c.y; shape.ang = c.ang; shape.kind = c.kind;
    }
    for (let i = 0; i < 3; i++) {
      const q = out[i] || (out[i] = []), source = shape.circles[i];
      q[0] = source[0]; q[1] = source[1]; q[2] = source[2];
    }
    out.length = 3;
    return out;
  };
  // A car's collision capsule spans three circles. If any circle ends up overlapping a solid
  // tile (a shove into a wall or traffic light, a door closing, a built prop), the axis-separated
  // mover rejects every direction and the car is frozen forever. The player has W.unstick() and
  // the dog has its own rescue, but cars had nothing. Resolve it by searching outward for the
  // nearest heading-preserving pose where all three circles are clear.
  const unstickDirs = [];
  for (let ring = 1; ring <= 12; ring++) for (let a = 0; a < 8; a++) {
    const ang = a * Math.PI / 4, d = ring * 0.4;
    unstickDirs.push([Math.cos(ang) * d, Math.sin(ang) * d]);
  }
  const probe = {}, probeCircles = [];
  function carBlocked(c, x, y, ang) {
    probe.kind = c.kind; probe.x = x; probe.y = y; probe.ang = ang;
    writeCarCircles(probe, probeCircles);
    const r = DSZ.CarArt.K(c.kind).wcol;
    for (const q of probeCircles) if (W.hitCircle(q[0], q[1], r)) return true;
    return false;
  }
  E.unstickCar = function (S, c) {
    if (c.dead || c.kind === undefined) return false;
    if (!carBlocked(c,c.x,c.y,c.ang)) return false;
    const ox = c.x, oy = c.y, ang = c.ang;
    for (const d of unstickDirs) {
      const nx = ox + d[0], ny = oy + d[1];
      if (carBlocked(c,nx,ny,ang)) continue;
      // Prefer not to land on top of another car, but take the spot if nothing better exists.
      let clash = false;
      for (const o of S.cars) {
        if (o === c || Math.abs(o.x - nx) > 5 || Math.abs(o.y - ny) > 5) continue;
        const B = E.carCircles(o, []);
        for (const q of probeCircles) for (const b of B) if (Math.hypot(q[0] - b[0], q[1] - b[1]) < q[2] + b[2] - 0.1) { clash = true; break; }
        if (clash) break;
      }
      if (clash) continue;
      c.x = nx; c.y = ny; c.vx = 0; c.vy = 0; c.speed = 0;
      return true;
    }
    return false;
  };
  const tmpC = [];
  const CAR_CELL = 8, carCells = new Map(), carEntries = new WeakMap(), noCars = [];
  let indexedCars = null, indexedCarCount = 0;
  E.prepareCarCollisions = function (S) {
    for (const row of carCells.values()) for (const cell of row.values()) cell.length = 0;
    for (let i = 0; i < S.cars.length; i++) {
      const car = S.cars[i];
      let entry = carEntries.get(car);
      if (!entry) { entry = { car, index: i }; carEntries.set(car, entry); }
      entry.index = i;
      const x0 = Math.floor((car.x - 4.4) / CAR_CELL), x1 = Math.floor((car.x + 4.4) / CAR_CELL);
      const y0 = Math.floor((car.y - 4.4) / CAR_CELL), y1 = Math.floor((car.y + 4.4) / CAR_CELL);
      for (let cy = y0; cy <= y1; cy++) {
        let row = carCells.get(cy); if (!row) carCells.set(cy, row = new Map());
        for (let cx = x0; cx <= x1; cx++) {
          let cell = row.get(cx); if (!cell) row.set(cx, cell = []);
          cell.push(entry);
        }
      }
    }
    indexedCars = S.cars; indexedCarCount = S.cars.length;
  };
  function carsAt(x, y) {
    const row = carCells.get(Math.floor(y / CAR_CELL));
    return row && row.get(Math.floor(x / CAR_CELL)) || noCars;
  }
  function pushFromCars(S, e, r) {
    if (indexedCars !== S.cars || indexedCarCount !== S.cars.length) E.prepareCarCollisions(S);
    let candidates = carsAt(e.x, e.y), cursor = 0, last = -1;
    while (cursor < candidates.length) {
      const entry = candidates[cursor++]; if (entry.index <= last) continue;
      last = entry.index; const c = entry.car;
      if (Math.abs(c.x - e.x) > 4.4 || Math.abs(c.y - e.y) > 4.4) continue;
      E.carCircles(c, tmpC);
      for (const k of tmpC) { const dx = e.x - k[0], dy = e.y - k[1], d = Math.hypot(dx, dy), m = r + k[2]; if (d < m && d > 1e-4) { const f = (m - d) / d; const nx = e.x + dx * f, ny = e.y + dy * f; if (!W.hitCircle(nx, ny, r * 0.8)) { e.x = nx; e.y = ny; } } }
      const next = carsAt(e.x, e.y);
      if (next !== candidates) { candidates = next; cursor = 0; }
    }
  }
  E.pushFromCars = pushFromCars;

  E.hurtZombie = function (S, z, dmg, ang, kb, opts) {
    if (z.dead) return false; opts = opts || {};
    z.hp -= dmg; z.flash = 1; z.state = 'chase'; z.lostT = 0; z.sleeper = false;
    z.vx += Math.cos(ang) * kb; z.vy += Math.sin(ang) * kb;
    E.blood(S, z.x, z.y, ang, 3 + Math.min(8, dmg / 8 | 0), 0.18);
    if (opts.text) E.floatText(S, z.x, z.y, opts.text, opts.col || '#ffd070', 14);
    A.play('hitFlesh', z.x, z.y, 0.8);
    if (z.hp <= 0) { E.killZombie(S, z, ang); return true; }
    if (!isBruteType(z.type) && Math.random() < 0.18) { z.stagger = 0.5; }
    return false;
  };
  E.killZombie = function (S, z, ang) {
    z.dead = true; z.deadT = 0.55; z.state = 'dead'; z.face = Math.cos(ang - z.ang) > 0; S.stats.kills++;
    DSZ.Fig.forget(z.spec);
    if (z.horde && S.horde && S.horde.active) S.horde.killed = (S.horde.killed || 0) + 1;
    E.blood(S, z.x, z.y, ang, 12, 0.6);
    E.decal(S, { type: 'blood', x: z.x, y: z.y, r: 0.55 + Math.random() * 0.4, a: 0.8 });
    if (Math.random() < 0.22) S.zombies.length; // keep for loot
    z.pose = { arms: 'down', af: 0, legs: 'dead', lf: 0, face: z.face };
    z.lootRoll = false; z.sprite = z.sprite;
    let corpses = 0; for (const q of S.zombies) if (q.dead) corpses++;
    if (corpses > 90) { for (let i = 0; i < S.zombies.length; i++) if (S.zombies[i].dead && !S.zombies[i].grid && S.zombies[i] !== z) { DSZ.Fig.forget(S.zombies[i].spec); S.zombies.splice(i, 1); break; } }
  };

  const playerSightCache = new WeakMap();
  function playerVisible(z, p) {
    let sight = playerSightCache.get(z);
    if (!sight) { sight = {}; playerSightCache.set(z, sight); }
    if (sight.x !== z.x || sight.y !== z.y || sight.px !== p.x || sight.py !== p.y || sight.version !== W.opaqueVersion) {
      sight.clear = W.los(z.x, z.y, p.x, p.y);
      sight.x = z.x; sight.y = z.y; sight.px = p.x; sight.py = p.y; sight.version = W.opaqueVersion;
    }
    return sight.clear;
  }
  E.updateZombies = function (S, frameDt) {
    let dt = frameDt;
    const p = S.player, dl = DSZ.Render.daylight(S.hour);
    const living = S.worldMode === 'living';
    if (living) {
      if (pathWorld !== W.solid || S.pathVersion !== W.solidVersion) {
        paths.clear(); pathWorld = W.solid; S.pathVersion = W.solidVersion;
      }
      pathBudget = 4800;
    }
    S.flowT = (S.flowT || 0) - dt; if (S.flowT <= 0) { E.updateFlow(S); S.flowT = 0.3; }
    // refresh the active set a few times per second instead of scanning every zombie every frame
    S.actT = (S.actT || 0) - dt;
    if (S.actT <= 0) {
      S.actT = 0.15;
      let active = 0;
      for (const z of S.zombies) {
        const travelling = living && z.state !== 'idle';
        z.active = !z.dead && (travelling || (Math.abs(z.x - p.x) < 60 && Math.abs(z.y - p.y) < 60));
        if (z.active) active++;
      }
      S.activeZ = active; rebuildHash(S);
    }
    // crouching shrinks how far zombies can spot the player (stacks with sneak)
    const lit = p.lightOn || (living && p.driving && p.driving.lightsOn);
    const vis = (7 + 10 * dl) * (lit && dl < 0.6 ? (living ? 1.9 : 1.35) : 1) * (p.running ? 1.25 : 1) * (p.sneak ? 0.6 : 1) * (p.crouch ? 0.45 : 1) * (S.player.driving ? 1.4 : 1);
    const staggerFar = S.activeZ > 45;
    // Keep a simultaneous sighting or a crowded horde from starting dozens of synthesized
    // voices in the same frame - each one builds WebAudio nodes that outlive the sound.
    let alerts = 3, groans = 4;
    S.zTick = ((S.zTick || 0) + 1) & 7;
    for (let zi = S.zombies.length - 1; zi >= 0; zi--) {
      const z = S.zombies[zi];
      dt = frameDt;
      if (z.flash > 0) z.flash -= dt * 6;
      if (z.dead) {
        if (z.deadT > 0) { z.deadT -= dt; z.pose.lf = Math.min(6, Math.floor((1 - z.deadT / 0.55) * 7)); z.x += z.vx * dt; z.y += z.vy * dt; z.vx *= 0.9; z.vy *= 0.9; if (z.deadT <= 0) z.pose.lf = 6; }
        continue;
      }
      if (!z.active) continue;
      const dx = p.x - z.x, dy = p.y - z.y, d2 = dx * dx + dy * dy;
      // Stagger offscreen simulation. Accumulate elapsed time, not skipped movement;
      // combat, fire and nearby threats retain full-rate updates.
      if (staggerFar && d2 > 32 * 32 && !z.burn && !z.atkT && z.state !== 'chase') {
        dt += z.deferred || 0;
        const mask = d2 > 60 * 60 ? 7 : 3;
        if (((S.zTick + z.id) & mask) && dt + frameDt < .16) { z.deferred = dt; continue; }
      }
      z.deferred = 0;
      const dist = Math.sqrt(d2);
      // --- senses
      let sees = false, playerLos;
      if (!p.dead && dist < vis * (z.state === 'chase' ? 1.5 : 1) * (z.sleeper ? 0.35 : 1)) {
        const inCone = z.state === 'chase' || dist < 2.4 || Math.abs(U.angDiff(z.ang, Math.atan2(dy, dx))) < 1.25;
        if (inCone) { playerLos = playerVisible(z, p); sees = playerLos; }
      }
      if (p.driving && dist < 9 && !p.driving.dead && !sees) { if (playerLos === undefined) playerLos = playerVisible(z, p); sees = playerLos; }
      if (sees) {
        if (z.state !== 'chase') {
          z.state = 'chase';
          if (alerts-- > 0) A.play(Math.random() < 0.3 ? 'scream' : 'groan', z.x, z.y, 0.9);
        }
        z.lostT = 0; z.tx = p.x; z.ty = p.y; z.sleeper = false; z.stand = false; z.trackTarget = null;
      }
      else if (z.state === 'chase') {
        z.lostT += dt;
        if (living || z.lostT > (z.horde ? 600 : 7)) { z.state = 'investigate'; z.alert = living ? 10 : 5; }
      }
      if (z.route && z.state !== 'migrate') z.route = null;
      if (z.alert > 0) { z.alert -= dt; if (z.alert <= 0 && z.state === 'investigate') z.state = 'idle'; }
      // --- footprints in snow
      // Quiet steps hide you from the ears, but a fresh trail is something a wandering
      // zombie can cross and follow. It picks one nearby print, walks to it, then can find
      // the next one on the same trail. This only applies outdoors, where the snow lies.
      if (!sees && z.state !== 'chase' && (!living || z.state === 'idle') && S.tracks && S.tracks.length && (S.snowCover || 0) > 0.12 && (!z.trackTarget || z.state === 'idle')) {
        z.trackScan = (z.trackScan || 0) - dt;
        if (z.trackScan <= 0) {
          z.trackScan = 0.9 + Math.random() * 1.6;
          let best = null, bd = 7;
          for (const tr of S.tracks) {
            if (tr === z.trackTarget || tr.ttl < 10) continue;
            const d = Math.hypot(tr.x - z.x, tr.y - z.y);
            if (d < bd) { bd = d; best = tr; }
          }
          if (best && W.los(z.x, z.y, best.x, best.y)) {
            z.state = 'investigate'; z.tx = best.x; z.ty = best.y;
            z.alert = 8; z.trackTarget = best; z.sleeper = false;
          }
        }
      }
      z.groan -= dt; if (z.groan <= 0) { z.groan = (z.state === 'chase' ? 4 : 11) + Math.random() * 10; if (dist < 24 && groans > 0) { groans--; A.play('groan', z.x, z.y, z.state === 'chase' ? 0.8 : 0.45); } }
      // --- decide movement
      let mx = 0, my = 0, spd = 0, bashTarget = null;
      const T = ZT[z.type];
      if (z.stagger > 0) z.stagger -= dt;
      else if (z.state === 'chase') {
        spd = z.speed * (z.type === 'runner' ? 1 : 1);
        if (dist < 7 && (playerLos === undefined ? playerVisible(z, p) : playerLos) && !W.raycastSolid(z.x, z.y, p.x, p.y, true)) { mx = dx / dist; my = dy / dist; }
        else { const f = flowDir(z); if (f) { mx = f[0]; my = f[1]; const t = W.getObj(f[2], f[3]); if (t && W.isSolid(f[2], f[3])) bashTarget = t; } else { mx = dx / (dist || 1); my = dy / (dist || 1); } }
        if (isBruteType(z.type) && dist < 5 && dist > 2.5) spd *= 1.5;
      } else if (living && (z.state === 'investigate' || z.state === 'migrate')) {
        const travel = z.state === 'migrate';
        if (travel && z.route.next) {
          z.route.gatherT -= dt;
          if (z.route.gatherT <= 0) {
            z.tx = z.route.next.x; z.ty = z.route.next.y; z.route.next = null;
          }
        } else if (travel) z.route.time -= dt;
        const reached = Math.hypot(z.tx - z.x, z.ty - z.y) < (travel ? 2.5 : 1.2);
        if (reached && travel && z.route.next) {
          spd = 0; // wait for the rest of the group
        } else if (reached || (travel && z.route.time <= 0)) {
          z.state = 'idle'; z.route = null; z.wander = 2 + Math.random() * 3; z.dirx = z.diry = 0;
        } else {
          const dir = targetDir(z);
          if (dir) { mx = dir[0]; my = dir[1]; bashTarget = dir[2]; spd = travel ? z.route.pace : z.speed * .8; }
        }
      } else if (z.state === 'investigate') {
        const tdx = z.tx - z.x, tdy = z.ty - z.y, td = Math.hypot(tdx, tdy);
        if (td < 1.2) { z.state = 'idle'; z.wander = 2 + Math.random() * 3; }
        else { spd = z.speed * 0.8; if (W.los(z.x, z.y, z.tx, z.ty) || td < 3) { mx = tdx / td; my = tdy / td; } else { // greedy around obstacles using temporary flow to player if near
              const f = flowDir(z); if (f && dist < 38) { mx = f[0]; my = f[1]; } else { mx = tdx / td; my = tdy / td; } } }
      } else { // idle wander
        if (living && dl < .5 && !z.lie && !z.stand) {
          z.wander -= dt * .65;
          if (z.sleeper && Math.random() < dt * .006) z.sleeper = false;
        }
        if (!z.lie && !z.stand) { z.wander -= dt; if (z.wander <= 0) { z.wander = 2 + Math.random() * 5; if (z.sleeper || Math.random() < 0.45) { z.dirx = 0; z.diry = 0; } else { const a = Math.random() * 6.28; z.dirx = Math.cos(a); z.diry = Math.sin(a); } } if (z.dirx || z.diry) { mx = z.dirx; my = z.diry; spd = z.speed * 0.35; } }
      }
      // --- door handling / bashing
      if (bashTarget && spd > 0) {
        const bd = D[bashTarget.t];
        if (bd.door && !bashTarget.locked && !bashTarget.base && !bashTarget.open) { bashTarget.open = true; W.refresh(bashTarget.x, bashTarget.y); A.play('door', z.x, z.y, 0.8); }
        else if (bd.hp) { z.bash += dt; spd *= 0.05; z.bashObj = bashTarget; if (z.bash > 0.9) { z.bash = 0; E.damageObject(S, bashTarget, z.dmg * 1.4, z, true); z.atkT = 0.4; } }
      } else z.bash = Math.max(0, z.bash - dt);
      // --- attack
      z.cool -= dt;
      if (z.atkT > 0) {
        z.atkT -= dt; const t = 1 - z.atkT / 0.55;
        z.pose.af = Math.min(3, Math.floor(t * 4));
        if (!z.hitDone && t > 0.5) { z.hitDone = true; if (dist < 1.15 + z.r && !p.dead && (!living || sees)) E.zombieHitPlayer(S, z); }
        spd *= 0.15;
      } else if (z.state === 'chase' && dist < 0.78 + z.r * 0.4 && z.cool <= 0 && !p.dead && !p.driving) {
        z.atkT = 0.55; z.pose.af = 0; z.cool = z.rate + Math.random() * 0.4; z.hitDone = false; z.ang = Math.atan2(dy, dx);
      } else if (z.state === 'chase' && p.driving && dist < DSZ.CarArt.reach(p.driving.kind) + 0.8 && z.cool <= 0) { z.cool = 1.0; E.damageCar(S, p.driving, z.dmg * 0.6, z.x, z.y); A.play('thud', z.x, z.y, 0.7); }
      // --- integrate
      const tvx = mx * spd, tvy = my * spd;
      z.vx += (tvx - z.vx) * Math.min(1, dt * 7); z.vy += (tvy - z.vy) * Math.min(1, dt * 7);
      let sp = Math.hypot(z.vx, z.vy);
      if (sp > 0.05) {
        // Once the patient actually gets up, it stays up - never re-lies in the middle of
        // the ward after losing the player. The pose code only forces 'dead' legs while idle.
        z.lie = false;
        z.stand = false;
        // The patient may rest on (or have been placed in) solid furniture like the operating
        // table; resolve any overlap before moving so a waking zombie is never frozen by it.
        if (W.hitCircle(z.x, z.y, z.r)) {
          const u = W.unstick(z.x, z.y, z.r);
          z.x = u[0]; z.y = u[1];
        }
        const r = W.moveCircle(z.x, z.y, z.vx * dt, z.vy * dt, z.r);
        z.x = r.x; z.y = r.y;
        if (r.hitX && r.hitY) z.stuck += dt; else z.stuck = Math.max(0, z.stuck - dt);
        if (z.state === 'idle' && z.stuck > 0.5) { z.dirx = z.diry = 0; z.wander = 1 + Math.random() * 2; z.stuck = 0; }
        if (sp > 0.25 && z.atkT <= 0) { const ta = Math.atan2(z.vy, z.vx); z.ang += U.angDiff(z.ang, ta) * Math.min(1, dt * (z.state === 'chase' ? 9 : 4)); }
      } else if (z.state === 'chase' && dist > 0.1) z.ang += U.angDiff(z.ang, Math.atan2(dy, dx)) * Math.min(1, dt * 8);
      // separation
      separate(z);
      pushFromCars(S, z, z.r);
      // --- spike barricades: they hurt anything that presses against them
      if (z.spikeT > 0) z.spikeT -= dt;
      if (z.spikeT <= 0) {
        const sx0 = Math.floor(z.x - z.r - 0.25), sx1 = Math.floor(z.x + z.r + 0.25), sy0 = Math.floor(z.y - z.r - 0.25), sy1 = Math.floor(z.y + z.r + 0.25);
        for (let ty = sy0; ty <= sy1; ty++) for (let tx = sx0; tx <= sx1; tx++) {
          const o = W.getObj(tx, ty), od = o && D[o.t];
          if (!od || !od.spikes) continue;
          const dxc = z.x - (tx + 0.5), dyc = z.y - (ty + 0.5);
          if (dxc * dxc + dyc * dyc > (z.r + 0.62) * (z.r + 0.62)) continue;
          z.spikeT = 0.5; E.hurtZombie(S, z, 10, Math.atan2(dyc, dxc), 2.5);
          E.noise(S, z.x, z.y, 6);
          break;
        }
      }
      // --- animation
      const gait = z.type === 'runner' ? 'zrun' : 'zwalk';
      sp = Math.hypot(z.vx, z.vy);
      if (z.atkT<=0) z.pose.af=0;
      if (z.type === 'crawler') { z.pose.legs = 'crawl'; z.ph += sp * dt * 5; z.pose.lf = ((z.ph | 0) & 7); z.pose.arms = z.atkT>0 ? 'zatk' : 'zreach'; }
      else if (z.atkT > 0) { z.pose.arms = 'zatk'; z.pose.legs = sp > 0.3 ? gait : 'idle'; z.ph += sp * dt * 3; z.pose.lf = (z.ph | 0) & 7; }
      else if (z.lie && z.state === 'idle') { z.pose.legs = 'dead'; z.pose.lf = Math.min(6, Math.max(2, z.pose.lf || 5)); z.pose.arms = 'down'; }
      else if (sp > 0.15) { z.ph += sp * dt * (z.type === 'runner' ? 2.0 : 3.3); z.pose.legs = gait; z.pose.lf = (z.ph | 0) & 7; z.pose.arms = z.state === 'chase' ? 'zreach' : (z.state === 'investigate' ? 'zreach' : 'down'); }
      else { z.pose.legs = 'idle'; z.pose.lf = 0; z.pose.arms = z.state === 'chase' ? 'zreach' : 'down'; }
      z.pose.limp = z.limp;
      if (z.burn > 0) { z.burn -= dt; z.hp -= 10 * dt; z.flash = 0.3; if (z.hp <= 0) E.killZombie(S, z, 0); }
    }
    // fire contact from burning cars
    for (const c of S.cars) if (c.fire) for (const z of S.zombies) if (!z.dead && z.active && Math.hypot(z.x - c.x, z.y - c.y) < 2.2) z.burn = 2.5;
  };

  E.zombieHitPlayer = function (S, z) {
    const p = S.player; const dmg = z.dmg * (0.8 + Math.random() * 0.4);
    DSZ.Game.hurtPlayer(S, dmg, z.x, z.y, 'bite', z);
  };

  // ------------------------------------------------------------ damage to world objects
  E.damageObject = function (S, o, dmg, src, byZombie) {
    const d = D[o.t]; if (!d || !d.hp) return;
    o.hp -= dmg; o.hit = 0.6;
    const x = o.x + 0.5, y = o.y + 0.5;
    if (d.window) { if (!o.broken) { o.broken = true; o.hp = 0; W.refresh(o.x, o.y); A.play('glass', x, y, 1); E.noise(S, x, y, S.worldMode === 'living' ? 25 : 14); E.debris(S, x, y, 1.2, 10, '#bcd'); return; } }
    A.play(o.hp > 0 ? 'thud' : 'doorBreak', x, y, 0.9); E.debris(S, x, y, 1.0, 3, d.base || d.door ? '#8a6a44' : '#999');
    E.noise(S, x, y, byZombie ? 8 : 12);
    if (o.hp <= 0) {
      if (d.door && !d.base) { o.broken = true; o.open = true; o.locked = false; W.refresh(o.x, o.y); E.debris(S, x, y, 1, 14, '#7a5a38'); }
      else { if (d.base) { DSZ.Game.destroyBase(S, o); } else { W.removeObj(o.x, o.y); DSZ.Render.dirtyAt(o.x, o.y); E.debris(S, x, y, 1, 14, '#888'); } }
    }
  };

  // ------------------------------------------------------------ combat
  function rayCircle(ox, oy, dx, dy, cx, cy, r) { // dx,dy normalized; returns t or null
    const fx = cx - ox, fy = cy - oy, b = fx * dx + fy * dy; if (b < 0) return null;
    const d2 = fx * fx + fy * fy - b * b; if (d2 > r * r) return null; return b - Math.sqrt(r * r - d2);
  }
  E.shoot = function (S, p, def, item) {
    const n = def.pellets || 1;
    // The weapon sprite is drawn at one of 16 quantised headings. Aim/damage stay on the real
    // mouse angle, but the cosmetic tracer must run along the barrel the player can see or it
    // visibly leaves the muzzle at the wrong angle.
    const nq = DSZ.Fig ? DSZ.Fig.NANG : 16;
    const barrelAng = Math.round(p.ang / (Math.PI * 2) * nq) / nq * Math.PI * 2;
    // Start the shot at the muzzle the sprite actually drew, not a fixed distance from the torso.
    const mz = (DSZ.Render && DSZ.Render.muzzleWorld && DSZ.Render.muzzleWorld(p)) ||
      { x: p.x + Math.cos(p.aimAng) * 0.5, y: p.y + Math.sin(p.aimAng) * 0.5, z: 1.0 };
    const ox = mz.x, oy = mz.y;
    const [flash, port] = DSZ.Render?.gunEffects ? DSZ.Render.gunEffects(p) : [mz, mz];
    S.shotLight = flash;
    const spread = def.spread * (p.aiming ? 0.55 : 1) * (p.moving ? 1.3 : 1) * (p.running ? 1.6 : 1);
    A.play(def.snd, p.x, p.y, 1.2, 80);
    E.noise(S, p.x, p.y, S.worldMode === 'living' ? def.noise * 3 + 4 : def.noise);
    S.muzzle = 0.09; p.muzzle = 0.08; S.cam.shake = Math.min(1, (S.cam.shake || 0) + (def.pellets ? 0.55 : 0.3));
    E.particle(S, { type: 'casing', shell: !!def.pellets, x: port.x, y: port.y, z: port.z, vx: Math.cos(barrelAng + 1.6) * 1.6, vy: Math.sin(barrelAng + 1.6) * 1.6, vz: 2, life: 8, grav: 12, bounce: 2 });
    E.particle(S, { type: 'smoke', x: flash.x + Math.cos(barrelAng) * 0.15, y: flash.y + Math.sin(barrelAng) * 0.15, z: flash.z + 0.05, vx: Math.cos(barrelAng) * 0.5, vy: Math.sin(barrelAng) * 0.5, vz: 0.3, life: 0.8, size: 22, a: 0.35, drag: 1 });
    for (let k = 0; k < n; k++) {
      const a = p.aimAng + (Math.random() + Math.random() - 1) * spread * 2, dx = Math.cos(a), dy = Math.sin(a);
      let range = def.range, wall = W.raycastSolid(ox, oy, ox + dx * range, oy + dy * range, true);
      if (wall) range = wall.t;
      const hits = [];
      for (const z of S.zombies) {
        if (z.dead) continue; if (Math.abs(z.x - ox) > range + 1 || Math.abs(z.y - oy) > range + 1) continue;
        const t = rayCircle(ox, oy, dx, dy, z.x, z.y, z.r + 0.08); if (t !== null && t <= range) hits.push([t, z]);
      }
      hits.sort((a, b) => a[0] - b[0]);
      let pierce = def.pierce || 1, endT = range;
      for (const h of hits) {
        if (pierce <= 0) break; pierce--;
        const crit = Math.random() < 0.14, falloff = n > 1 ? Math.max(0.25, 1 - h[0] / def.range) : 1;
        let dmg = def.dmg * (crit ? 2.4 : 1) * falloff * (0.9 + Math.random() * 0.2);
        E.hurtZombie(S, h[1], dmg, a, def.pellets ? 1.5 : 2.5, { text: crit ? 'HEADSHOT' : null, col: '#ff6a50' });
        endT = h[0]; if (pierce <= 0) break;
      }
      // cars
      for (const c of S.cars) { if (c === p.driving) continue; if (Math.hypot(c.x - ox, c.y - oy) > range + 3) continue; E.carCircles(c, tmpC); for (const q of tmpC) { const t = rayCircle(ox, oy, dx, dy, q[0], q[1], q[2]); if (t !== null && t < endT) { endT = t; E.sparks(S, ox + dx * t, oy + dy * t, 0.7, 4); E.damageCar(S, c, def.dmg * 0.25, ox, oy, true); } } }
      if (wall && wall.t <= endT + 0.01) { const o = W.getObj(wall.tx, wall.ty); endT = wall.t; E.sparks(S, ox + dx * wall.t, oy + dy * wall.t, 1.0, 5); if (o && D[o.t].hp && (D[o.t].window || D[o.t].wall)) E.damageObject(S, o, def.dmg * 0.6, p); }
      // Keep the pellet's spread, but rotate the visible line from barrelAng so it leaves the
      // drawn muzzle along the drawn barrel at every heading. Hits above still use aimAng.
      // Every gun's visible fire runs exactly along the drawn barrel - the same line the laser
      // traces on the AR. Random spread still applies to the actual hit ray above, only the
      // cosmetic tracer stays on the barrel axis.
      const va = barrelAng;
      S.bullets.push({ x0: flash.x, y0: flash.y, x1: flash.x + Math.cos(va) * endT, y1: flash.y + Math.sin(va) * endT, z: flash.z, t: 0, max: 0.09 });
    }
    DSZ.Render && 0;
  };
  E.melee = function (S, p, def, item) {
    const range = def.range + 0.45, half = 0.95, hit = []; let any = false;
    A.play(def.snd || 'swing', p.x, p.y, 0.8); E.noise(S, p.x, p.y, def.noise);
    for (const z of S.zombies) {
      if (z.dead) continue; const dx = z.x - p.x, dy = z.y - p.y, d = Math.hypot(dx, dy); if (d > range + z.r) continue;
      if (Math.abs(U.angDiff(p.aimAng, Math.atan2(dy, dx))) > half && d > 0.8) continue; if (!W.los(p.x, p.y, z.x, z.y)) continue;
      hit.push([d, z]);
    }
    hit.sort((a, b) => a[0] - b[0]);
    const maxT = def.dmg >= 40 ? 3 : 2;
    for (let i = 0; i < Math.min(hit.length, maxT); i++) {
      const z = hit[i][1], crit = Math.random() < 0.1, dmg = def.dmg * (crit ? 2 : 1) * (0.85 + Math.random() * 0.3) * (1 + p.strength * 0.0);
      E.hurtZombie(S, z, dmg, p.aimAng, def.dmg >= 40 ? 5 : 3.2, { text: crit ? 'CRIT' : null }); any = true;
      if (item && item.dur !== undefined) item.dur -= 0.5;
    }
    // objects: tile in front
    const tx = Math.floor(p.x + Math.cos(p.aimAng) * 1.1), ty = Math.floor(p.y + Math.sin(p.aimAng) * 1.1), o = W.getObj(tx, ty);
    if (o && !any) {
      const od = D[o.t];
      if (od.tree && def.chop) { o.chop = (o.chop || 0) + 1; A.play('thud', tx + 0.5, ty + 0.5, 0.9); E.debris(S, tx + 0.5, ty + 0.5, 1, 6, '#6a4a2a'); o.hit = 0.6; if (o.chop >= 5) { W.removeObj(tx, ty); DSZ.Render.dirtyAt(tx, ty); DSZ.Game.dropItem(S, tx + 0.5, ty + 0.5, DSZ.Inv.make('log', 2)); DSZ.Game.dropItem(S, tx + 0.7, ty + 0.3, DSZ.Inv.make('stick', 3)); E.debris(S, tx + 0.5, ty + 0.5, 1, 16, '#6a4a2a'); DSZ.Game.toast(S, 'Tree felled'); } any = true; if (item && item.dur !== undefined) item.dur -= 0.3; }
      else if (od.window && !o.broken) { E.damageObject(S, o, 999, p); any = true; }
      else if (od.hp && (od.door || od.fence || od.wall && !od.base)) { E.damageObject(S, o, def.dmg * 0.5, p); any = true; if (item && item.dur !== undefined) item.dur -= 0.6; }
      else if (od.cont && !od.base && od.h < 50 && def.dmg > 20 && Math.random() < 0.3) { E.debris(S, tx + 0.5, ty + 0.5, 0.6, 4, '#8a6a44'); }
    }
    if (any) { A.play('hit', p.x, p.y, 0.9); S.cam.shake = Math.min(1, (S.cam.shake || 0) + 0.18); }
    return any;
  };

  // ------------------------------------------------------------ cars
  E.spawnCar = function (S, spec) {
    const K = DSZ.CarArt.kinds[spec.kind];
    const hull = spec.kind === 'armored' ? 260 : 140; // armoured car soaks much more punishment
    const c = { x: spec.x, y: spec.y, ang: spec.ang, vx: 0, vy: 0, speed: 0, steer: 0, kind: spec.kind, color: spec.color, state: spec.state, hp: spec.state === 'ok' ? hull : (spec.state === 'burnt' ? 0 : 60), maxhp: hull, fuel: spec.state === 'ok' ? 15 + Math.random() * 45 : 0, maxfuel: 60, lightsOn: false, sirenOn: false, sirenT: 0, engineOn: false, braking: false, rev: false, fire: false, smoke: 0, seed: spec.seed, drivable: spec.state === 'ok', dead: spec.state === 'burnt', cont: null, flash: 0, alarm: 0, throttle: 0, bounce: 0, noiseT: 0 };
    S.cars.push(c); return c;
  };
  E.damageCar = function (S, c, dmg, sx, sy, bullet) {
    if (c.dead) return; c.hp -= dmg; c.flash = 0.6;
    if (c.drivable && c.hp < c.maxhp * 0.3 && !c.smoke) c.smoke = 1;
    if (c.hp <= 0 && !c.dead) E.destroyCar(S, c);
    else if (c.hp < c.maxhp * 0.12 && !c.fire && c.drivable) { c.fire = true; c.fireT = 9; }
  };
  E.destroyCar = function (S, c) {
    c.dead = true; c.state = 'burnt'; c.drivable = false; c.fire = true; c.fireT = 25; c.engineOn = false; c.lightsOn = false; c.sirenOn = false; A.siren(false); c.speed = 0; c.vx = c.vy = 0;
    E.explode(S, c.x, c.y, 5.5, 90, c);
    if (S.player.driving === c) DSZ.Game.exitCar(S, true);
  };
  E.explode = function (S, x, y, r, dmg, src) {
    A.play('explosion', x, y, 1.6, 90); E.noise(S, x, y, S.worldMode === 'living' ? 120 : 50); S.cam.shake = Math.min(1.4, (S.cam.shake || 0) + 1.0 * Math.max(0, 1 - Math.hypot(x - S.player.x, y - S.player.y) / 25));
    S.glowLights.push({ x, y, r: 12, col: [255, 170, 80], a: 1.4, t: 0.7, max: 0.7 });
    E.decal(S, { type: 'scorch', x, y, r: r * 0.5, a: 0.55 });
    for (let i = 0; i < 26; i++) { const a = Math.random() * 6.28, sp = 2 + Math.random() * 7; E.particle(S, { type: 'fire', x, y, z: 0.5 + Math.random(), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: 1 + Math.random() * 4, life: 0.6 + Math.random() * 0.6, size: 40 + Math.random() * 40, grav: -2, drag: 2 }); }
    for (let i = 0; i < 10; i++) E.smoke(S, x + (Math.random() - 0.5) * 2, y + (Math.random() - 0.5) * 2, 1 + Math.random(), 80, 0.8, 3.5);
    E.debris(S, x, y, 1, 24, '#666');
    for (const z of S.zombies) { if (z.dead) continue; const d = Math.hypot(z.x - x, z.y - y); if (d < r) { const f = 1 - d / r; E.hurtZombie(S, z, dmg * f + 10, Math.atan2(z.y - y, z.x - x), 8 * f); if (!z.dead) z.burn = 3; } }
    const p = S.player, pd = Math.hypot(p.x - x, p.y - y); if (pd < r && !p.dead && src && p.driving !== src) DSZ.Game.hurtPlayer(S, dmg * (1 - pd / r) * 0.8, x, y, 'blast');
  };
  E.updateCars = function (S, dt) {
    const p = S.player;
    for (const c of S.cars) {
      if (c.flash > 0) c.flash -= dt * 3;
      if (c.fire) {
        c.fireT -= dt; if (Math.random() < dt * 8) E.smoke(S, c.x + (Math.random() - 0.5), c.y + (Math.random() - 0.5), 0.9, 50, 0.7, 2.2);
        if (c.fireT <= 0) { c.fire = false; if (!c.dead) E.destroyCar(S, c); }
        if (c.drivable && !c.dead && c.fireT < 3) E.destroyCar(S, c);
      } else if (c.smoke && Math.random() < dt * 5) {
        const k = DSZ.CarArt.K(c.kind), hood = k.L*.38;
        E.smoke(S,c.x+Math.cos(c.ang)*hood,c.y+Math.sin(c.ang)*hood,k.hh,34,.5,1.6);
      }
      // A stationary car is normally skipped below, so resolve any embed first - otherwise a
      // car shoved into a traffic light/wall by another car can never recover on its own.
      E.unstickCar(S, c);
      const driven = p.driving === c;
      if (!driven && Math.abs(c.speed) < 0.05 && !c.vx && !c.vy) {
        c.engineOn = c.braking = c.rev = false; c.bounce = 0; continue;
      }
      if (!driven) { c.throttle = 0; }
      E.stepCar(S, c, dt, driven);
    }
    if (p.driving) { p.x = p.driving.x; p.y = p.driving.y; }
  };
  E.stepCar = function (S, c, dt, driven) {
    const K = DSZ.CarArt.kinds[c.kind], G = DSZ.Game; const inp = driven ? S.carInput : { thr: 0, str: 0, hand: true };
    const fx = Math.cos(c.ang), fy = Math.sin(c.ang), lx = -fy, ly = fx;
    let vf = c.vx * fx + c.vy * fy, vl = c.vx * lx + c.vy * ly;
    const hasFuel = c.fuel > 0 && c.hp > 0, max = (c.kind === 'taxi' ? 12.5 : (c.kind === 'van' || c.kind === 'ambulance') ? 10 : c.kind === 'pickup' ? 11 : c.kind === 'armored' ? 9.5 : 12) * (c.hp < 40 ? 0.7 : 1);
    let thr = driven && hasFuel && c.engineOn ? inp.thr : 0;
    c.braking = false;
    if (thr > 0) { if (vf < -0.3) { vf = Math.min(0,vf+30*dt); c.braking = true; } else vf += 10.5 * dt * (1 - Math.max(0, vf) / max); }
    else if (thr < 0) { if (vf > 0.3) { vf = Math.max(0,vf-30*dt); c.braking = true; } else vf -= 7 * dt * (1 - Math.max(0, -vf) / 4.5); }
    vf = Math.sign(vf)*Math.max(0,Math.abs(vf)*(1-.45*dt)-.25*dt);
    if (Math.abs(vf) < 0.03 && thr === 0) vf = 0;
    c.rev = driven && vf < -.1 && !c.braking;
    const grip = inp.hand ? 1.6 : 8.5; vl *= Math.exp(-grip * dt);
    if (inp.hand && Math.abs(vf) > 1) { vf *= Math.exp(-0.9 * dt); c.braking = true; }
    const steerT = (inp.str || 0); c.steer += (steerT - c.steer) * Math.min(1, dt * 8);
    const turn = c.steer * 2.1 / (1 + Math.abs(vf) * 0.09) * Math.min(1, Math.abs(vf) / 2.4) * (vf >= 0 ? 1 : -1);
    const nextAngle = c.ang + turn*dt;
    if (turn && !carBlocked(c,c.x,c.y,nextAngle)) c.ang = nextAngle;
    const nfx = Math.cos(c.ang), nfy = Math.sin(c.ang);
    c.vx = nfx * vf + (-nfy) * vl; c.vy = nfy * vf + nfx * vl; c.speed = vf;
    // move with collision
    const steps = Math.max(1, Math.ceil(Math.hypot(c.vx, c.vy) * dt / 0.3));
    let hit = 0;
    for (let s = 0; s < steps; s++) {
      const mx = c.vx * dt / steps, my = c.vy * dt / steps;
      const nx = c.x + mx, ny = c.y + my;
      const blockX = carBlocked(c,nx,c.y,c.ang);
      if (!blockX) c.x = nx; else { hit = Math.max(hit, Math.abs(c.vx)); c.vx *= -0.25; }
      const blockY = carBlocked(c,c.x,ny,c.ang);
      if (!blockY) c.y = ny; else { hit = Math.max(hit, Math.abs(c.vy)); c.vy *= -0.25; }
      if (blockX || blockY) { c.speed *= 0.4; }
    }
    // cars vs cars — only apply a shove if it lands both cars in clear space. The old code
    // teleported unconditionally, which could bury a car inside a traffic light or wall and
    // freeze it permanently (the axis-separated mover then blocks every direction).
    for (const o of S.cars) {
      if (o === c || o.kind === undefined || Math.abs(o.x - c.x) > 5 || Math.abs(o.y - c.y) > 5) continue;
      const A1 = E.carCircles(c, []), B1 = E.carCircles(o, []);
      for (const a of A1) for (const b of B1) {
        const dx = a[0] - b[0], dy = a[1] - b[1], d = Math.hypot(dx, dy), m = a[2] + b[2];
        if (d >= m || d <= 1e-4) continue;
        const f = (m - d) / d * 0.5;
        const nx = c.x + dx * f, ny = c.y + dy * f;
        const ox = o.x - dx * f * 0.4, oy = o.y - dy * f * 0.4;
        const clear = !carBlocked(c,nx,ny,c.ang) && !carBlocked(o,ox,oy,o.ang);
        if (clear) { c.x = nx; c.y = ny; o.x = ox; o.y = oy; }
        const rel = Math.hypot(c.vx - o.vx, c.vy - o.vy);
        if (rel > 2.5) { hit = Math.max(hit, rel); o.vx += c.vx * 0.3; o.vy += c.vy * 0.3; E.damageCar(S, o, rel * 2, c.x, c.y); }
        c.vx *= 0.7; c.vy *= 0.7;
      }
    }
    E.unstickCar(S, c);
    if (hit > 3.2) { const dmg = (hit - 2.5) * 6; E.damageCar(S, c, dmg, c.x, c.y); S.cam.shake = Math.min(1.2, (S.cam.shake || 0) + hit * 0.06); A.play('carHit', c.x, c.y, Math.min(1.4, hit * 0.15)); E.noise(S, c.x, c.y, 24); E.sparks(S, c.x + nfx, c.y + nfy, 0.5, 8); E.debris(S, c.x + nfx, c.y + nfy, 0.5, 5, '#888'); if (driven && hit > 6) G.hurtPlayer(S, (hit - 5) * 2.2, c.x, c.y, 'crash'); }
    // run over zombies
    if (Math.abs(vf) > 2.2) for (const z of S.zombies) {
      if (z.dead || Math.abs(z.x - c.x) > 3.6 || Math.abs(z.y - c.y) > 3.6) continue;
      for (const q of E.carCircles(c, [])) { const d = Math.hypot(z.x - q[0], z.y - q[1]); if (d < q[2] + z.r + 0.15) { const dmg = Math.abs(vf) * 15; E.hurtZombie(S, z, dmg, Math.atan2(c.vy, c.vx), Math.abs(vf) * 0.7); A.play('thud', z.x, z.y, 1); c.vx *= 0.97; c.vy *= 0.97; if (isBruteType(z.type)) E.damageCar(S, c, 4, z.x, z.y); S.cam.shake = Math.min(1, (S.cam.shake || 0) + 0.2); break; } }
    }
    // visuals: skid marks, fuel, noise
    const slip = Math.abs(vl);
    c.wheelPhase = ((c.wheelPhase || 0) + (c.vx*nfx+c.vy*nfy)*dt/K.tireRadius) % (Math.PI*2);
    if ((slip > 3 || (inp.hand && Math.abs(vf) > 4)) && Math.random() < dt * 20) {
      const rearX = c.x-nfx*K.wb, rearY = c.y-nfy*K.wb;
      for (const s of [-K.W*.46,K.W*.46]) {
        const bx = rearX-nfy*s, by = rearY+nfx*s;
        E.decal(S, {type:'skid',x:bx,y:by,x2:bx-c.vx*.05,y2:by-c.vy*.05,a:.5,ttl:30});
      }
      E.smoke(S,rearX,rearY,.2,28,.35,1);
    }
    if (driven && c.engineOn) { c.fuel = Math.max(0, c.fuel - dt * (0.02 + Math.abs(thr) * 0.06)); if (c.fuel <= 0) { S.toast && DSZ.Game.toast(S, 'Out of fuel'); c.engineOn = false; } c.noiseT -= dt; if (c.noiseT <= 0) { c.noiseT = 0.6; E.noise(S, c.x, c.y, (S.worldMode === 'living' ? 40 : 16) + Math.abs(vf)); } }
    c.bounce = Math.max(0, Math.min(2, (c.bounce || 0) * 0.9 + (hit > 3 ? 1 : 0)));
  };
})();

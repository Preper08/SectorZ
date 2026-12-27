/* Dead SectorZ — Rozika, a small white chihuahua that follows the player.
   Drawn as its own four-legged sprite rather than through Fig, because that whole system is a
   bipedal skeleton (hips, knees, shoulders) and a dog has a different topology: a long body on
   four short legs with the head out front. Reusing Fig would mean fighting it into a shape it
   was never built for.

   Behaviour is deliberately simple and entirely non-combat:
     - follows the player at a heel offset, so it stands beside/behind you rather than on top
     - teleports to the player if it is ever left far behind or stuck, so it can never be lost
     - trots with a real gait cycle, and turns its head toward whatever you are looking at
     - whines softly now and then; barks when a zombie gets close (a free early warning)
   It has no health and cannot be hurt: it is a companion, not a second player to protect. */
(function () {
  'use strict';
  const DSZ = window.DSZ, U = DSZ.U, W = DSZ.World, C = DSZ.C;
  const Dog = DSZ.Dog = {};
  // the 2d context is handed in by the renderer each frame (see setContext), so this module
  // never has to reach into render.js internals
  let ctxRef = null;

  // Chihuahua proportions, in world units (1 unit = 1 m, same scale as a person).
  // A real chihuahua is ~0.2 m at the shoulder, which would be eight pixels tall here and
  // unreadable, so these are scaled up to roughly a third of the player's height: unmistakably
  // a small dog, still clearly an animal rather than a second human.
  const BODY_L = 0.36, BODY_R = 0.074;
  const LEG_L = 0.16;
  const SHOULDER_H = LEG_L + BODY_R;          // where the barrel sits
  const HEAD_R = 0.119;
  const HEAD_Z = SHOULDER_H + 0.155;          // head carried high, on an upright neck
  const HEAD_X = 0.235;
  const DOG_SCALE = .79, DETAIL = 2;

  const COAT = [250, 250, 248], COAT_DARK = [207, 214, 224];

  const rgb = (col, k) => 'rgb(' +
    Math.min(255, Math.round(col[0] * k)) + ',' +
    Math.min(255, Math.round(col[1] * k)) + ',' +
    Math.min(255, Math.round(col[2] * k)) + ')';

  // ---------------------------------------------------------------- sprite
  // Projected the same way Fig.render does: rotate the world-space point by the heading, then
  // project with the iso basis. Keeping the maths identical means the dog sits on the ground at
  // exactly the same height as a character's feet, in the same lighting and depth order.
  const VX = 0.612, VY = 0.612, VZ = 0.5, ZU = 39.2, SC = 45.25;

  function buildSprite(ang, gait, mode) {
    const ca = Math.cos(ang), sa = Math.sin(ang);
    const pr = p => {
      const wx = p[0] * ca - p[1] * sa, wy = p[0] * sa + p[1] * ca;
      return { x: (wx - wy) * 32, y: (wx + wy) * 16 - p[2] * ZU, d: wx * VX + wy * VY + p[2] * VZ };
    };

    const parts = [];
    const cap = (a, b, r, col) => {
      const pa = pr(a), pb = pr(b);
      parts.push({pa, pb, w: r * 2 * SC, col, d: (pa.d + pb.d) / 2});
    };
    const run = mode === 'run', walk = mode === 'walk', moving = run || walk || mode === 'trot';
    const alert = mode === 'alert', happy = mode === 'happy', sit = mode === 'sit';
    const ph = gait * Math.PI * 2;
    const halfL = BODY_L / 2;
    const bob = run ? .034 * Math.sin(ph) : moving ? -.014 * Math.cos(2*ph) : .009 * Math.sin(ph);
    const bodyZ = SHOULDER_H + bob, rump = sit ? .09 : bodyZ;
    // barrel: thin and level, so the dog reads as a long animal, not a white blob
    cap([-halfL, 0, rump], [halfL * 0.55, 0, bodyZ + 0.005], BODY_R, COAT);
    // rump, slightly higher, the way a small dog carries itself
    cap([-halfL, 0, rump], [-halfL * .72, 0, rump + .006], BODY_R * 1.1, COAT);
    // chest: fuller, and it is what the neck rises from
    cap([halfL * 0.45, 0, bodyZ], [halfL * 0.86, 0, bodyZ + 0.03], BODY_R * 1.25, COAT);

    // four legs. Front pair under the chest, rear under the rump; diagonal pairs swing together.
    for (const front of [true,false]) for (const side of [-1,1]) {
      const lx = front ? .135 : -.145, ly = side * .058;
      const phase = ph + (side > 0 ? (run ? .73 : Math.PI) : 0) + (front ? 0 : walk ? Math.PI/2 : Math.PI);
      const swing = moving ? Math.sin(phase) * (run ? .131 : walk ? .055 : .092) : 0;
      const lift = moving ? Math.max(0, Math.cos(phase)) * (run ? .096 : .065) : 0;
      const knee = [lx + swing*.48 + (front ? -.022 : .035), ly, .107 + lift*.54];
      const foot = [lx + swing + (sit && !front ? .096 : 0), ly, lift+.019];
      const fur = (ca-sa)*side < 0 ? COAT_DARK : COAT;
      const pa=pr([lx,ly,(front ? bodyZ : rump)-.014]), pb=pr(foot);
      const joint=pr(knee), toe=pr([foot[0]+.031,ly,foot[2]]);
      parts.push({pa,pb,joint,toe,w:front ? 3.2 : 4.1,col:fur,d:(pa.d+pb.d)/2});
    }

    // neck: rises steeply from the chest. This separation is what stops the head merging into
    // the body, which is what happened with the first, squatter version.
    const hx = HEAD_X + (run ? .046 : sit ? -.04 : 0);
    const hz = HEAD_Z + bob*.75 + (alert ? .046 : run ? -.05 : happy ? .023 : 0);
    const turn = moving || alert ? 0 : .42 * Math.sin(ph);
    const face = (a,b,z) => pr([hx+a*Math.cos(turn)-b*Math.sin(turn),a*Math.sin(turn)+b*Math.cos(turn),hz+z]);
    cap([.136,0,bodyZ+.025], [hx-.028,0,hz-.028], .061, COAT);
    const hp = face(0,0,0);
    const hr = HEAD_R * SC;

    const wag = Math.sin(ph) * (happy ? .165 : alert ? .012 : .065);
    const bend = [-.285,wag*.45,rump+.093], curl = [-.248,wag,rump+.175];
    const root=pr([-.18,0,rump+.01]), tip=pr([-.17,wag,rump+.19]);
    parts.push({pa:root,pb:tip,bend:pr(bend),curl:pr(curl),w:2.22,col:COAT,d:(root.d+tip.d)/2});

    parts.sort((a, b) => a.d - b.d);

    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const p of parts) for (const q of [p.pa,p.pb,p.joint,p.toe,p.bend,p.curl]) {
      if (!q) continue;
      x0 = Math.min(x0, q.x - p.w / 2); x1 = Math.max(x1, q.x + p.w / 2);
      y0 = Math.min(y0, q.y - p.w / 2); y1 = Math.max(y1, q.y + p.w / 2);
    }
    x0 = Math.min(x0, hp.x - hr - 4); x1 = Math.max(x1, hp.x + hr + 4);
    y0 = Math.min(y0, hp.y - hr - 4); y1 = Math.max(y1, hp.y + hr + 4);
    const pad = 7, w = Math.ceil(x1 - x0) + pad * 2, h = Math.ceil(y1 - y0) + pad * 2;
    const [cv, x] = U.canvas2d(w*DETAIL, h*DETAIL);
    x.scale(DETAIL,DETAIL);
    const ox = pad - x0, oy = pad - y0;
    x.translate(ox, oy); x.lineCap = 'round'; x.lineJoin = 'round';

    let headDrawn = false;
    const headDepth = hp.d;
    const drawHead = () => {
      const front = Math.cos(ang+turn-Math.PI/4);
      const dot = (p, rx, ry, color) => {
        x.fillStyle = color; x.beginPath(); x.ellipse(p.x,p.y,rx,ry,0,0,7); x.fill();
      };
      for (const side of [-1,1]) {
        const base = face(-.034,side*.074,.05);
        const tip = face(-.061,side*(alert ? .108 : .149),.233 + (alert ? .027 : .013*side*Math.sin(ph)));
        const ear = (w,t,col) => {
          x.beginPath(); x.moveTo(base.x-w,base.y); x.lineTo(base.x+w,base.y);
          x.lineTo(tip.x,t); x.closePath(); x.fillStyle=col; x.fill();
        };
        ear(3.9,tip.y-1.6,'#43444b');
        ear(3.15,tip.y,'#fffefa');
        if (front > -.2) ear(1.95,tip.y+1.9,'#e7a5a1');
      }
      // skull
      x.fillStyle = 'rgba(32,34,41,.45)'; x.beginPath(); x.arc(hp.x, hp.y, hr + .68, 0, 7); x.fill();
      const g = x.createRadialGradient(hp.x - hr * 0.35, hp.y - hr * 0.4, hr * 0.1, hp.x, hp.y, hr);
      g.addColorStop(0, rgb(COAT, 1.22)); g.addColorStop(1, rgb(COAT, 0.8));
      x.fillStyle = g; x.beginPath(); x.arc(hp.x, hp.y, hr, 0, 7); x.fill();
      if (front < -.42) return;
      const nose = face(.16,0,-.021);
      dot(face(.123,0,-.035),2.85,2.1,'#faf9f3');
      if ((happy || run) && front > .1) dot(face(.145,0,-.081),1.04,1.35,'#d76877');
      dot(nose,1.36,1.08,'#211d21');
      for (const side of [-1,1]) {
        const eye = face(.078,side*.062,.031);
        if (eye.d < hp.d+.014) continue;
        const blink = (mode === 'idle' || sit) && gait === 0;
        dot(eye,1.18,blink ? .38 : 1.39,'#231b19');
        if (!blink) dot({x:eye.x-.28,y:eye.y-.52},.44,.44,'white');
      }
    };

    // One tapered contour through each knee, with the paw turned forward.
    // Keep the same coat shading across the chest, back and shoulders.
    const back=pr([0,0,bodyZ]);
    const coat=x.createLinearGradient(0,back.y-3,0,back.y+6);
    coat.addColorStop(0,'#fffefa'); coat.addColorStop(.56,'#f3f4f4'); coat.addColorStop(1,'#ced4df');
    function paint(p,outline) {
      const {pa:a,pb:b,joint:k,toe}=p;
      const edge='rgba(32,34,41,.54)';
      x.beginPath();
      if (k) {
        const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy)||1;
        const nx=-dy/len,ny=dx/len,r=p.w*.5;
        x.moveTo(a.x+nx*r,a.y+ny*r);
        x.quadraticCurveTo(k.x+nx,k.y+ny,b.x+nx*.83,b.y+ny*.83);
        x.arc(b.x,b.y,.83,Math.atan2(ny,nx),Math.atan2(ny,nx)-Math.PI,true);
        x.quadraticCurveTo(k.x-nx,k.y-ny,a.x-nx*r,a.y-ny*r);
        x.closePath();
        const fur=p.col===COAT ? '#f5f5f3' : '#cdd4dd';
        if (outline) { x.lineWidth=1.16; x.strokeStyle=edge; x.stroke(); }
        else { x.fillStyle=fur; x.fill(); }
        x.beginPath(); x.moveTo(b.x,b.y); x.lineTo(toe.x,toe.y);
        x.strokeStyle=outline ? edge : fur; x.lineWidth=outline ? 3 : 1.84;
      } else {
        x.moveTo(a.x,a.y);
        if (p.bend) x.bezierCurveTo(p.bend.x,p.bend.y,p.curl.x,p.curl.y,b.x,b.y);
        else x.lineTo(b.x,b.y);
        x.strokeStyle=outline ? edge : coat;
        x.lineWidth=p.w+(outline ? 1.32 : 0);
      }
      x.stroke();
    }
    for (const p of parts) paint(p,true);
    for (const p of parts) {
      if (!headDrawn && p.d > headDepth) { drawHead(); headDrawn = true; }
      paint(p,false);
    }
    if (!headDrawn) drawHead();

    return { c: cv, ox, oy };
  }

  // Sprites are cached per (heading bucket, gait bucket). Both are quantised so the cache stays
  // tiny: the dog is small enough that its gait only needs a few frames to read as a trot.
  const cache = new Map();
  const NANG = 16, NGAIT = 16;
  // Two full movement cycles at every angle fit in the original bitmap budget.
  const MAX_SPRITES = 2 * NANG * NGAIT;
  function sprite(ang, gait, mode = 'trot') {
    const ai = ((Math.round(ang / (Math.PI * 2) * NANG) % NANG) + NANG) % NANG;
    const gi = Math.round(gait * NGAIT) % NGAIT;
    const key = mode + ':' + (ai * NGAIT + gi);
    let s = cache.get(key);
    if (!s) {
      s = buildSprite(ai / NANG * Math.PI * 2, gi / NGAIT, mode);
      if (cache.size >= MAX_SPRITES) cache.delete(cache.keys().next().value);
    } else cache.delete(key);
    cache.set(key, s);
    return s;
  }
  Dog.sprite = sprite;
  Dog.clearCache = () => cache.clear();

  // ---------------------------------------------------------------- state
  Dog.spawn = function (S) {
    const p = S.player;
    const spot = Dog.findSpot(S, p.x, p.y);
    S.dog = {
      x: spot[0], y: spot[1], ang: p.ang, vx: 0, vy: 0,
      gait: 0, moving: false, r: 0.2, trail: [], following: false, mode: 'idle',
      barkT: 0, whineT: 6 + Math.random() * 10, wagT: 0, alert: 0,
      sprite: null, name: 'Rozika',
      // bond: 0-100. Starts friendly rather than devoted, so there is somewhere to go.
      bond: 40, fedT: 0, petT: 0, unfed: 0, happy: 0,
      // false = heel the player, true = hold this spot until told to follow again
      stay: false
    };
    return S.dog;
  };

  // A free tile next to the player, preferring the side they are facing away from, so the dog
  // does not appear in front of the camera looking at you. Falls back to the player's own tile.
  Dog.findSpot = function (S, x, y) {
    const bx = Math.floor(x), by = Math.floor(y);
    const ring = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
    for (const [dx, dy] of ring) {
      const tx = bx + dx, ty = by + dy;
      if (!W.inb(tx, ty) || W.isSolid(tx, ty) || W.getObj(tx, ty)) continue;
      const cx = tx + 0.5, cy = ty + 0.5;
      if (W.hitCircle(cx, cy, 0.22)) continue;
      return [cx, cy];
    }
    return [x, y];
  };

  // ---------------------------------------------------------------- bonding
  // How close Rozika stays, how far she can smell trouble, and how often she complains are all
  // driven by one number: bond, 0-100. Feeding her is the fast way to raise it; petting her is
  // the slow, free way. She starts at 40 - friendly but not yet devoted.
  //
  // The tiers are the whole point of the system: they are visible in how she behaves, not hidden
  // in a number. A wary dog trails you at a distance and barely warns you; a devoted one walks at
  // your heel and barks at anything within nine tiles.
  const TIERS = [
    { at: 0,  name: 'Wary',     heel: 1.50, maxD: 1.90, barkR: 4.0, barkCool: 5.0, whine: 12 },
    { at: 25, name: 'Friendly', heel: 1.15, maxD: 1.60, barkR: 6.0, barkCool: 4.0, whine: 26 },
    { at: 50, name: 'Loyal',    heel: 0.90, maxD: 1.35, barkR: 7.5, barkCool: 3.2, whine: 34 },
    { at: 75, name: 'Devoted',  heel: 0.70, maxD: 1.15, barkR: 9.0, barkCool: 2.6, whine: 46 }
  ];
  Dog.tier = function (bond) {
    let t = TIERS[0];
    for (const x of TIERS) if (bond >= x.at) t = x;
    return t;
  };
  Dog.tierIndex = function (bond) {
    let i = 0;
    for (let k = 0; k < TIERS.length; k++) if (bond >= TIERS[k].at) i = k;
    return i + 1;                     // 1..4, for the HUD's colour classes
  };
  Dog.tierName = bond => Dog.tier(bond || 0).name;

  // Feeding. She will not eat again for 30 s, which is what stops a player emptying the whole
  // larder into her in ten seconds and jumping straight to devoted.
  const FEED_COOLDOWN = 30, PET_COOLDOWN = 45;
  const PET_GAIN = 1;

  // The cheapest edible thing in the pack. Deliberately the *worst* food first: a companion who
  // quietly eats your military rations would be a bad companion.
  Dog.pickFood = function (P) {
    let best = null, bestVal = Infinity;
    for (const it of DSZ.Inv.all(P)) {
      const def = DSZ.ITEMS[it.id];
      if (!def || (def.type !== 'food' && def.type !== 'drink')) continue;
      const val = (def.food || 0) + (def.water || 0);
      if (val <= 0) continue;
      if (val < bestVal) { bestVal = val; best = it; }
    }
    return best;
  };

  Dog.canFeed = function (S) {
    const d = S.dog; if (!d) return null;
    if ((d.fedT || 0) > 0) return null;
    return Dog.pickFood(S.player.inv);
  };

  // Returns a short message for the toast, or null if nothing happened.
  Dog.feed = function (S) {
    const d = S.dog, p = S.player;
    if (!d) return null;
    if ((d.fedT || 0) > 0) return 'Rozika is not hungry yet.';
    const it = Dog.pickFood(p.inv);
    if (!it) return 'You have nothing to feed her.';
    const def = DSZ.ITEMS[it.id];
    const val = (def.food || 0) + (def.water || 0);
    // Consume exactly one from the stack, through the same path the player uses, so a half-eaten
    // can and the "empty" bottle rule behave identically.
    it.q -= 1; if (it.q <= 0) DSZ.Inv.removeItem(p.inv, it);
    if (def.empty) DSZ.Game.giveOrDrop(S, DSZ.Inv.make(def.empty));

    const gain = Math.min(9, 3 + val * 0.06) * (1 - (d.bond || 0) / 140);
    const before = Dog.tierName(d.bond || 0);
    d.bond = Math.min(100, (d.bond || 0) + gain);
    d.fedT = FEED_COOLDOWN;
    d.happy = 1;
    d.unfed = 0;
    d.whineT = 30 + Math.random() * 20;

    DSZ.Audio.play('eat');
    DSZ.Audio.play('dogWhine', d.x, d.y, 0.34);
    DSZ.Ents.floatText(S, d.x, d.y, '+' + Math.round(gain), '#8fe0a0', 12);
    const after = Dog.tierName(d.bond);
    if (after !== before) DSZ.Game.toast(S, 'Rozika is now ' + after + '.', 'good');
    return 'Fed her ' + def.name + '.  Bond ' + Math.round(d.bond) + ' · ' + after;
  };

  Dog.pet = function (S) {
    const d = S.dog; if (!d) return null;
    if ((d.petT || 0) > 0) return 'Rozika leans against your leg.';
    d.petT = PET_COOLDOWN;
    d.unfed = 0;
    const before = Dog.tierName(d.bond || 0);
    d.bond = Math.min(100, (d.bond || 0) + PET_GAIN);
    d.happy = 1;
    DSZ.Audio.play('dogWhine', d.x, d.y, 0.26);
    DSZ.Ents.floatText(S, d.x, d.y, '+' + PET_GAIN, '#9fd8ff', 11);
    const after = Dog.tierName(d.bond);
    if (after !== before) DSZ.Game.toast(S, 'Rozika is now ' + after + '.', 'good');
    return 'You pet Rozika.  Bond ' + Math.round(d.bond) + ' · ' + after;
  };

  // Toggle between following and holding position. A staying dog still barks and whines, so
  // she keeps warning the player, but she does not heel and is not recalled when the player
  // walks away. Pressing follow again brings her back; update() recalls her if the gap is
  // more than TELEPORT_D, which is the same safety net used for a dog left behind by lag.
  Dog.command = function (S) {
    const d = S.dog; if (!d) return null;
    d.stay = !d.stay;
    d.following = false; d.trail = [];
    d.vx = d.vy = 0;
    if (DSZ.Audio && DSZ.Audio.play) DSZ.Audio.play(d.stay ? 'dogWhine' : 'dogBark', d.x, d.y, 0.3);
    if (DSZ.Ents && DSZ.Ents.floatText) DSZ.Ents.floatText(S, d.x, d.y, d.stay ? 'Stay' : 'Follow', '#ffd070', 12);
    const msg = d.stay ? 'Rozika will stay here.' : 'Rozika will follow you.';
    if (DSZ.Game && DSZ.Game.toast) DSZ.Game.toast(S, msg);
    return msg;
  };

  // ---------------------------------------------------------------- update
  // The dog walks toward a heel position behind the player. It is not a physics body: it uses
  // the same moveCircle as everyone else so it cannot clip through walls, and it is snapped
  // back to the player if it ever falls too far behind (which is the only failure mode that
  // matters for a companion - being left behind forever).
  const MIN_D = 0.62;     // closer than this and it steps aside, so it never stands inside you
  const TELEPORT_D = 16;  // beyond this it is considered lost and is recalled

  // Keep a short route through doorways. Only look for a detour when the
  // straight path is blocked, and test with paw clearance, not a thin ray.
  function clearRoute(d, x, y) {
    const dx = x-d.x, dy = y-d.y, n = Math.ceil(Math.hypot(dx,dy)/.18);
    for (let i=1; i<=n; i++) if (W.hitCircle(d.x+dx*i/n,d.y+dy*i/n,d.r)) return false;
    return true;
  }

  Dog.update = function (S, dt) {
    const d = S.dog, p = S.player;
    if (!d) return;
    if (dt > 0.2) dt = 0.2;   // a hiccup must not fling it across the map

    if (d.bond === undefined) d.bond = 40;
    const tier = Dog.tier(d.bond);
    const HEEL = tier.heel, MAX_D = tier.maxD;

    if (d.whineT > 0) d.whineT -= dt;
    if (d.barkT > 0) d.barkT -= dt;
    if (d.alert > 0) d.alert -= dt;
    if (d.fedT > 0) d.fedT -= dt;
    if (d.petT > 0) d.petT -= dt;
    if (d.happy > 0) d.happy = Math.max(0, d.happy - dt * 0.6);

    // A dog who is never fed slowly drifts back toward wary, but only after a long while and at
    // a rate that is a background hum rather than a punishment: roughly one point every four
    // minutes once she has gone three minutes without attention.
    d.unfed = (d.unfed || 0) + dt;
    if (d.unfed > 180) d.bond = Math.max(0, d.bond - 0.004 * dt);

    if (p.driving && !d.stay) {
      d.x = p.x; d.y = p.y; d.vx = d.vy = 0;
      d.moving = d.following = false; d.mode = 'sit';
      if (d.trail) d.trail.length = 0;
      return;
    }

    const dx = p.x - d.x, dy = p.y - d.y;
    const dist = Math.hypot(dx, dy);
    const trail = d.trail || (d.trail = []);

    // recall: never leave the dog behind. A dog told to stay is not behind by accident, so
    // recall only applies in follow mode.
    if (!d.stay && dist > TELEPORT_D) {
      const spot = Dog.findSpot(S, p.x, p.y);
      d.x = spot[0]; d.y = spot[1]; d.vx = d.vy = 0;
      trail.length = 0; d.following = d.moving = false; d.mode = 'idle';
      return;
    }

    let mx = 0, my = 0, spd = 0;
    if (!d.stay && dt > 0) {
      const last = trail[trail.length-1];
      if (!last || Math.hypot(p.x-last.x,p.y-last.y) > .32) {
        trail.push({x:p.x,y:p.y});
        if (trail.length > 48) trail.shift();
      }
      d.following = dist > (d.following ? HEEL+.04 : MAX_D);
    }
    if (d.stay) {
      // hold the spot exactly: no heel chase and no step-away drift, so the place she was left
      // stays the place she is found
      d.vx = 0; d.vy = 0;
    } else if (d.following) {
      mx = dx/dist; my = dy/dist;
      if (!clearRoute(d,p.x,p.y)) {
        for (let i=trail.length-1; i>=0; i--) {
          const q = trail[i], qx = q.x-d.x, qy = q.y-d.y, len = Math.hypot(qx,qy);
          if (len < .2) { trail.splice(0,i+1); break; }
          if (!clearRoute(d,q.x,q.y)) continue;
          mx = qx/len; my = qy/len;
          trail.splice(0,i);
          break;
        }
      } else if (trail.length > 1) trail.splice(0,trail.length-1);
      spd = Math.min(p.running ? 5.2 : dist > 4 ? 3.4 : 2.9, (dist-HEEL)*5);
    } else if (dist < MIN_D) {
      // too close: step directly away from the player at a walk, so it clears your feet without
      // bolting. This is what stops it disappearing behind the player sprite at the heel.
      mx = dist ? -dx/dist : -Math.cos(p.ang); my = dist ? -dy/dist : -Math.sin(p.ang);
      spd = 1.5;
    }

    const accel = 1 - Math.exp(-dt*12);
    d.vx += (mx * spd - d.vx) * accel;
    d.vy += (my * spd - d.vy) * accel;
    const sp = Math.hypot(d.vx, d.vy);
    const oldX = d.x, oldY = d.y;

    if (sp > 0.01) {
      const r = W.moveCircle(d.x, d.y, d.vx * dt, d.vy * dt, d.r);
      d.x = r.x; d.y = r.y;
      if (r.hitX) d.vx = 0;
      if (r.hitY) d.vy = 0;
    }
    // if it gets wedged against geometry, pop it out rather than letting it grind a wall
    const u = W.unstick(d.x, d.y, d.r);
    d.x = u[0]; d.y = u[1];

    const step = Math.hypot(d.x-oldX,d.y-oldY), speed = step / Math.max(dt,.001);
    d.moving = speed > .13;
    if (d.moving) {
      d.mode = speed > 3.1 ? 'run' : speed > 1.65 ? 'trot' : 'walk';
      d.gait = (d.gait + Math.min(step / (.46 + speed*.146), dt*4.6)) % 1;
      d.ang += U.angDiff(d.ang, Math.atan2(d.y-oldY,d.x-oldX)) * accel;
    } else if (dist < 6) {
      d.ang += U.angDiff(d.ang, Math.atan2(dy, dx)) * Math.min(1, dt * 2);
    }

    if (!d.moving) {
      d.mode = d.alert > 0 ? 'alert' : d.happy > 0 ? 'happy' : d.stay ? 'sit' : 'idle';
      d.wagT = ((d.wagT || 0) + dt*(d.mode === 'happy' ? 3.6 : .45)) % 1;
    }
    // ---- voice. Silent most of the time; a whine now and then, and a bark when something is
    // close. This is the one thing the dog gives the player that is mechanically useful, and how
    // much of it you get is the visible reward for bonding: a wary dog barely warns you, a
    // devoted one barks at anything within nine tiles.
    if (DSZ.Audio && DSZ.Audio.play && !S.sleeping) {
      if (d.barkT <= 0) {
        let near = 0;
        for (const z of S.zombies) {
          if (z.dead) continue;
          if (Math.hypot(z.x - p.x, z.y - p.y) < tier.barkR) { near = 1; break; }
        }
        if (near) {
          d.barkT = tier.barkCool; d.alert = 1;
          // A crouching survivor gets a quiet warning instead of giving away the shelter.
          const quiet = S.worldMode === 'living' && (p.crouch || p.sneak);
          DSZ.Audio.play(quiet ? 'dogWhine' : 'dogBark', d.x, d.y, quiet ? .22 : .55);
          if (!quiet && S.worldMode === 'living') DSZ.Ents.noise(S, d.x, d.y, 9);
        }
      }
      if (d.whineT <= 0) {
        d.whineT = tier.whine + Math.random() * 24;
        DSZ.Audio.play('dogWhine', d.x, d.y, 0.3);
      }
    }
  };

  // ---------------------------------------------------------------- draw
  // Called from render.js inside the sorted depth pass, so it is occluded by walls and props
  // exactly like every other entity. The renderer has already applied the camera transform, so
  // this only needs the plain iso projection, the same one drawZombie uses.
  Dog.draw = function (S) {
    const d = S.dog; if (!d) return;
    const s = sprite(d.ang, d.moving ? d.gait : d.wagT || 0, d.mode || 'idle');
    const i = [(d.x - d.y) * 32, (d.x + d.y) * 16];
    d.sprite = s;
    const ctx = ctxRef; if (!ctx) return;
    ctx.save(); ctx.translate(i[0], i[1]); ctx.scale(DOG_SCALE, DOG_SCALE);
    ctx.imageSmoothingEnabled=true;
    ctx.drawImage(s.c, -s.ox, -s.oy, s.c.width/DETAIL, s.c.height/DETAIL);
    ctx.restore();
  };

  Dog.setContext = function (ctx) { ctxRef = ctx; };
})();

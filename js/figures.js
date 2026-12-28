/* Dead SectorZ — humanoid sprites: posed 3D skeleton rendered as shaded capsules from any heading.
   Used for the player, survivors and every zombie type. Sprites are cached per (spec, heading, pose). */
(function () {
  'use strict';
  const DSZ = window.DSZ, U = DSZ.U;
  const Fig = DSZ.Fig = { NANG: 16 };
  const VX = 0.612, VY = 0.612, VZ = 0.5, ZU = 39.2, SC = 45.25;
  // Depth ties: natural depth still decides at every heading, but when two parts project to
  // almost the same depth a stable part order breaks the tie. No arbitrary ±0.45 bag bias.
  const DEPTH_EPS = 0.01, PART_PRIO = { bag: 0, strap: 1, body: 2, decal: 5 };
// Shared by pose() and render.js: how far the body rises at the top of a window vault, in world
// units. One constant because the figure's joints are lifted inside the pose and the sprite
// itself is lifted in the renderer, and the two have to agree or the legs detach from the body.
DSZ.VAULT_LIFT = 0.30;
const VAULT_LIFT = DSZ.VAULT_LIFT;

  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  const len = a => Math.hypot(a[0], a[1], a[2]);
  const nrm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  // item colours are stored as CSS hex; figures work in RGB arrays. Shade keeps the zombie dirt.
  const hexRgb = (h, k) => { const m = /^#([0-9a-f]{6})$/i.exec(h || ''); return m ? [1, 3, 5].map(i => Math.round(parseInt(m[1].slice(i - 1, i + 1), 16) * (k === undefined ? 1 : k))) : null; };

  // two-bone IK with a bend hint vector
  function ik(a, t, l1, l2, hint) {
    let d = sub(t, a), D = len(d);
    const maxd = (l1 + l2) * 0.999;
    if (D > maxd) { t = add(a, mul(nrm(d), maxd)); d = sub(t, a); D = maxd; }
    const dn = nrm(d);
    const x = (l1 * l1 - l2 * l2 + D * D) / (2 * D), hh = Math.sqrt(Math.max(0, l1 * l1 - x * x));
    let p = sub(hint, mul(dn, dot(hint, dn))); p = nrm(p);
    return { knee: add(add(a, mul(dn, x)), mul(p, hh)), end: t };
  }

  // Local wrist (forward, right, height above hips), yaw, pitch. Frame 5 is
  // contact. Both the skeleton and the held model sample this exact motion.
  const meleeKeys = {
    knife: [[.26,.24,.14,.12,.08],[.11,.29,.26,.23,.15],[.56,.07,.36,0,-.04],[.46,.06,.31,-.08,-.14]],
    spear: [[.08,.16,.13,-.45,.12],[-.07,.23,.21,-.33,.06],[.29,.04,.32,-.05,-.03],[.22,.07,.29,-.13,-.04]],
    bat: [[.24,.11,.16,-.65,.85],[.18,.19,.36,2.38,.94],[.39,.02,.29,-.08,.02],[.26,-.19,.18,-1.15,-.26]],
    axe: [[.21,.26,.14,.26,.62],[.06,.31,.59,1.12,1.37],[.51,.1,.31,0,-.05],[.39,.02,.09,-.23,-.71]],
    hammer: [[.22,.25,.12,.24,.42],[.15,.29,.5,.68,1.19],[.48,.13,.28,.01,-.11],[.39,.09,.13,-.17,-.63]],
    machete: [[.22,.25,.12,.26,.23],[.08,.4,.46,1.32,.68],[.52,.1,.33,-.1,.02],[.33,-.17,.16,-1.1,-.38]],
    crowbar: [[.2,.26,.1,.35,.28],[.09,.38,.35,1.21,.77],[.51,.09,.25,0,-.05],[.34,-.13,.14,-.88,-.42]],
    pipe: [[.19,.25,.1,.32,.45],[.04,.4,.42,1.37,.81],[.51,.11,.29,.03,-.05],[.32,-.15,.13,-.98,-.38]]
  };
  const meleeFrames = new Map();
  Fig.meleePose = function (id, arms, af) {
    const keys = meleeKeys[id]; if (!keys) return null;
    const left = arms === 'swingL', side = left ? -1 : 1;
    const frame = left || arms === 'swingR' || arms === 'swing' ? U.clamp(af | 0, 0, 10) : 0;
    const key = id + side + ':' + frame;
    if (meleeFrames.has(key)) return meleeFrames.get(key);
    const i = frame < 2 ? 0 : frame < 5 ? 1 : frame < 7 ? 2 : 3;
    const t = (frame - [0,2,5,7][i]) / [2,3,2,3][i];
    const [x,y,z,yaw,pitch] = keys[i].map((v,k) => v + (keys[(i+1)%4][k] - v) * t * t * (3 - 2*t));
    const axis = [Math.cos(yaw)*Math.cos(pitch), side*Math.sin(yaw)*Math.cos(pitch), Math.sin(pitch)];
    const spacing = id === 'spear' ? .275 : id === 'bat' ? .133 : 0;
    const m = { wrist: [x,y*side,z], axis, spacing, side, frame };
    meleeFrames.set(key, m);
    return m;
  };

  // The grip is already part of both pose caches. Keep the actual hotbar
  // definition separate so showing an equipped light never changes attacks.
  Fig.lightLeft = pose => pose.arms === 'swingR' || (pose.heldType === 'melee' && pose.arms !== 'swingL');
  Fig.lightPose = function (p, pose, held, preview = false) {
    if (pose.legs === 'vault' || pose.grip === 'two' || held?.type === 'gun' ||
        held?.id === 'fireextinguisher' || held?.id === 'repairkit') return null;
    const light = p.lightOn && p.lightDef || (held?.type === 'light' ? held : preview ? p.lightDef : null);
    if (!light) return null;
    pose.grip = light.id;
    if (held?.type !== 'melee' && pose.arms !== 'swingL' && pose.arms !== 'swingR') {
      pose.arms = 'light'; pose.af = 0;
    }
    return light;
  };

  // Bounded animation keys share the existing arm-frame sprite cache.
  // 0 ready, 1–3 recoil, 4–12 reload, 13–16 pump/bolt cycle.
  Fig.gunFrame = function (p, item, def) {
    if (p.reloadItem === item && p.reload > 0) return 4 + Math.round(8 * U.clamp(1 - p.reload / def.reload, 0, 1));
    if (p.shotItem !== item || p.cool <= 0) return 0;
    const elapsed = def.rate - p.cool, kick = Math.min(.145, def.rate * .83);
    if (elapsed < kick) return 3 - Math.floor(3 * Math.max(0, elapsed) / kick);
    if ((def.id === 'shotgun' || def.id === 'rifle') && elapsed < .56)
      return 13 + Math.floor(4 * (elapsed - kick) / (.56 - kick));
    return 0;
  };
  const actionTravel = [ .48, 1, .7, .23 ];
  Fig.actionTravel = af => actionTravel[af - 13] || 0;
  const gunKick = { pistol: .068, smg: .032, shotgun: .099, rifle: .082, arifle: .049 };
  function pose(P, player, style) {
    const J = {};
    const arms = P.arms || 'walk', legs = P.legs || 'idle', af = P.af || 0, lf = P.lf || 0;
    const run = legs === 'run';
    const gait = player && (legs === 'walk' || run);
    const ph = (lf / (gait ? 16 : 8)) * Math.PI * 2;
    const travel = (P.travel || 0) * Math.PI / 4;
    const forward = Math.cos(travel), lateral = Math.sin(travel);
    const stride = Math.sin(ph), pass = Math.cos(ph);
    const breath = player && legs === 'idle' && arms === 'idleEmpty' ? .016 * Math.sin(ph) : 0;
    let pz = 0.93, lean = 0.03, A = 0, lift = 0.12;
    if (legs === 'walk') { A = 0.24; } else if (legs === 'run') { A = 0.4; lift = 0.2; lean = 0.2; } else if (legs === 'zwalk') { A = 0.17; lean = 0.13; lift = 0.07; } else if (legs === 'zrun') { A = 0.38; lean = 0.3; lift = 0.18; }
    const moving = legs !== 'idle' && legs !== 'crawl' && legs !== 'dead';
    // ---- vault: going over a window sill.
    // The sill on the wall art sits about 0.71 world units above the floor (glass starts 28 px up
    // a 92 px wall, ZU = 39.2 px per unit), and the character is roughly 1.63 units tall. So this
    // is not a jump - it is a hands-on-the-sill swing over something waist high, which is also
    // what the tiles allow: collision is per tile, there is no half height to stand on, so any
    // real ballistic arc would fight the world geometry. Instead the whole body is lifted and the
    // legs are tucked, and the renderer carries the lift.
    //
    // af runs 0..1 across the move. The body rises and falls on a single sine hump, the knees
    // come up and forward, the torso folds over the sill, and one hand is planted on it.
    let vaultLift = 0;
    if (legs === 'vault') {
      const t = U.clamp(af / 8, 0, 1);
      const arc = Math.sin(t * Math.PI);                  // 0 at both ends, 1 at the sill
      vaultLift = arc * VAULT_LIFT;
      pz += vaultLift;
      lean = 0.03 + arc * 0.42;                            // fold over the sill
    }
    const crouch = (P.crouch && legs !== 'dead' && legs !== 'crawl') ? 1 : 0;
    if (crouch) { pz -= 0.33; lean += 0.36; }
    if (gait) {
      // Lower the hips at double support; straighten over the planted leg.
      A = crouch ? .19 : run ? .39 : .265;
      lift = crouch ? .065 : run ? .25 : .115;
      pz -= .012 + stride * stride * (crouch ? .015 : run ? .077 : .033);
      lean = crouch ? .44 : run ? .12 + .15 * forward : .055 + .035 * forward;
    } else if (moving) pz -= Math.abs(Math.sin(ph)) * .025;
    // Four attack phases match the existing 0.55 s timer: contact starts halfway.
    const bite = arms === 'zatk' ? [0,.28,1,.42][af & 3] : 0;
    const lead = style & 1 ? -1 : 1;
    const shuffle = legs === 'zwalk', sprint = legs === 'zrun';
    const stalk = !player && (shuffle || sprint || legs === 'idle');
    if (stalk) {
      pz -= (P.limp && shuffle ? .065*Math.max(0,pass) : 0) + (sprint ? .055*stride*stride : 0);
      lean += .07 + (style&2 ? .085 : 0) + .28*bite;
      if (shuffle) lean += .045*pass;
    }
    if (arms === 'swing') lean += 0.04;
    const pel = [0, 0, pz];
    const neck = [lean * 0.55, 0, pz + 0.5], head = [lean * 0.8 + (P.hx || 0), 0, pz + 0.7];
    J.pel = pel; J.neck = neck; J.head = head; J.lean = lean; J.crouch = crouch;
    J.shL = [lean * 0.45, -0.2, pz + 0.46]; J.shR = [lean * 0.45, 0.2, pz + 0.46];
    J.hipL = [0, -0.1, pz]; J.hipR = [0, 0.1, pz];
    if (stalk) {
      const sway = lead*.025 + (moving ? pass*(P.limp ? .07 : .037) : 0);
      const twist = (moving ? stride*(sprint ? .09 : .055) : 0) + lead*(.025+.075*bite);
      neck[1]=sway; head[1]=sway*1.35+lead*.021;
      head[0]+=.058+.05*bite;
      head[2]-=.045+.055*bite+(shuffle ? .035*stride : 0);
      for (const [sh,side] of [[J.shL,-1],[J.shR,1]]) {
        sh[1]+=sway; sh[0]+=side*twist;
        sh[2]+=side*(sway*.46-lead*.028);
      }
    }
    let fL = [0, -0.1, 0], fR = [0, 0.1, 0];
    if (gait) {
      const reach = stride * A;
      const sway = -pass * (crouch ? .018 : .032);
      const twist = stride * forward * (run ? .058 : .035);
      const bank = lateral * (run ? .075 : .035);
      pel[1] = sway;
      J.hipL[0] = -twist; J.hipR[0] = twist;
      J.hipL[1] += sway; J.hipR[1] += sway;
      neck[1] = sway * .55 + bank; head[1] = bank + sway * .3;
      head[2] += stride * stride * (run ? .026 : .012);
      for (const [sh, side] of [[J.shL,-1],[J.shR,1]]) {
        sh[0] -= side * twist;
        sh[1] += neck[1];
        sh[2] += side * pass * .014;
      }
      // Side steps alternate a wide stance and a narrow one without crossing shins.
      const width = .115 + Math.abs(lateral) * .045;
      const sideStep = stride * lateral * (crouch ? .075 : .113);
      fL = [-reach * forward, -width - sideStep, Math.max(0, -pass) * lift];
      fR = [ reach * forward,  width + sideStep, Math.max(0, pass) * lift];
    } else if (moving) {
      const sL = Math.sin(ph + Math.PI) * A, sR = Math.sin(ph) * A;
      fL = [sL, -.1, Math.max(0,-pass)*lift*(shuffle && P.limp ? .3 : 1)];
      fR = [sR, .1, Math.max(0,pass)*lift];
      if (P.limp && legs === 'zwalk') fL[0] *= 0.4;
    } else if (legs === 'idle') { fL = [0.03, -0.12, 0]; fR = [-0.03, 0.12, 0]; }
    // vault: both legs fold up and forward over the sill. The feet stay high through the middle
    // of the move and reach the floor again at the ends, so the body reads as clearing an edge
    // rather than stepping up onto something.
    if (legs === 'vault') {
      const t = U.clamp(af / 8, 0, 1), arc = Math.sin(t * Math.PI);
      // Feet keep some height for the whole move so the legs stay tucked under the body instead
      // of hanging straight down - hanging legs read as "standing on air", not as clearing an
      // edge. Both swing forward, the trailing leg higher, like stepping over a fence rail.
      const base = 0.05 + 0.30 * arc;
      fL = [0.20 + 0.22 * arc, -0.12, base];
      fR = [0.30 + 0.30 * arc, 0.12, base + 0.10 * arc];
    }
    // crouch: feet move slightly forward and keep their ground contact, so the knees bend
    if (crouch) {
      const scale = gait ? 1 : .5;
      fL = [fL[0] * scale + .08, fL[1] - .02, Math.max(fL[2], .02)];
      fR = [fR[0] * scale + .08, fR[1] + .02, Math.max(fR[2], .02)];
    }
    if (player && legs === 'idle') {
      neck[2] += breath; head[2] += breath * .8;
      J.shL[2] += breath; J.shR[2] += breath;
      fL[0] += .035; fR[0] -= .035;
    }
    let kL = ik(J.hipL, fL, 0.47, 0.47, [1, 0, 0.1]), kR = ik(J.hipR, fR, 0.47, 0.47, [1, 0, 0.1]);
    J.kneeL = kL.knee; J.footL = kL.end; J.kneeR = kR.knee; J.footR = kR.end;
    // arms
    const sh = 0.29, fa = 0.28;
    let hL, hR, hintL = [-0.4, -0.7, -0.3], hintR = [-0.4, 0.7, -0.3];
    const swing = moving ? A * 0.9 : 0;
    const melee = player && P.heldType === 'melee' && legs !== 'vault' && Fig.meleePose(P.held, arms, af);
    if (melee) {
      const { side, wrist, axis, spacing, frame } = melee;
      const extension = frame <= 5 ? frame / 5 : (10 - frame) / 5;
      const drive = extension * extension;
      const bob = gait ? pass * (run ? .035 : .019) * (1 - drive) : 0;
      const main = add(wrist, [crouch ? .09 : 0, neck[1], pz + bob]);
      const off = spacing ? add(main, mul(axis, spacing))
        : [.14 + drive * .06 + (crouch ? .12 : 0) + (gait ? stride * .15 : 0), -.235 * side + neck[1], pz - .035 + .31 * extension - bob + (run ? .12 : 0)];
      hL = side < 0 ? main : off; hR = side < 0 ? off : main;
      // Bring the striking shoulder forward without changing aim or hit range.
      J.shR[0] += drive * (side > 0 ? .086 : .017);
      J.shL[0] += drive * (side < 0 || spacing ? .086 : .017);
      J.neck[0] += drive * .048; J.head[0] += drive * .055;
      hintL = [-.34,-.48,-.89]; hintR = [-.34,.48,-.89];
    }
    else if (player && (arms === 'idleEmpty' || (arms === 'walk' && !P.held))) {
      // Opposite arm leads the advancing leg. Bend elbows more for a sprint.
      const pump = gait ? Math.sin(ph - .16) * (run ? .31 : crouch ? .12 : .205) * (.45 + .55 * Math.abs(forward)) : 0;
      const hand = side => {
        const swingX = -side * pump;
        const x = (run ? .28 : crouch ? .27 : .075) + swingX;
        const z = (run ? .055 : crouch ? .09 : -.072) + Math.max(0, swingX) * (run ? .85 : .38) + Math.abs(swingX) * .12;
        return [x, side * (run ? .21 : .235) + neck[1], pz + z + breath * .45];
      };
      hL = hand(-1); hR = hand(1);
      hintL = [-.62, -.17, -.85]; hintR = [-.62, .17, -.85];
    }
    else if (arms === 'walk') { hL = [Math.sin(ph) * swing, -0.26, pz + 0.04 + 0.12]; hR = [Math.sin(ph + Math.PI) * swing, 0.26, pz + 0.04 + 0.12]; hL[2] += 0.05; hR[2] += 0.05; }
    else if (arms === 'idleEmpty') { // bare hands: left arm hangs beside the body, right rests on the hip
      hL = [Math.sin(ph) * swing * 0.5, -0.19, pz - 0.11 + Math.abs(Math.sin(ph)) * 0.02];
      hR = [0.08, 0.26, pz + 0.18];
      hintL = [0, 0, -1]; hintR = [0, 0.5, -0.4];
    }
    else if (arms === 'aim' || arms === 'aimPump') {
      const id = P.held || (arms === 'aimPump' ? 'shotgun' : 'pistol');
      const pistol = id === 'pistol', pump = id === 'shotgun', compact = id === 'smg';
      // Keep hit detection on the original wrist, independent of cosmetic motion.
      J.shotGrip = compact ? [.26, .12, pz + .34] : [.42, .12, pz + (pump ? .36 : .4)];
      const kick = af <= 3 ? (gunKick[id] || .04) * af / 3 : 0;
      const load = af >= 4 && af <= 12 ? Math.sin((af - 4) * Math.PI / 8) : 0;
      const action = Fig.actionTravel(af);
      const forward = (pistol ? .45 : compact ? .245 : .31) + (crouch ? .1 : 0);
      const high = pistol ? .43 : id === 'arifle' ? .338 : compact ? .365 : pump ? .4 : .37;
      hR = [forward - kick - load * .1, .055 + load * .055, pz + high + kick * .55 - load * .17];
      J.shL[0] += .108; J.shR[0] -= .015;
      J.neck[0] += .035 - kick * .55; J.head[0] += .054 - kick * .77;
      J.head[1] += .028; J.head[2] -= pistol ? .012 : .025;
      const reach = pistol ? -.012 : pump ? .22 - action * .102 : compact ? .29 : .304;
      hL = add(hR, [reach, pistol ? -.052 : -.024, pistol ? -.034 : pump ? -.049 : .033]);
      // The support arm holds the rifle steady as the trigger hand works the bolt.
      if (id === 'rifle' && action) {
        J.stockGrip = hR;
        hR = add(hR, [.08 - .106 * action, .025, .04 + .107 * action]);
      }
      if (load > 0) {
        const fetch = Math.max(0, 1 - Math.abs(af - 8) / 2);
        const port = add(hR, [pistol ? 0 : .115, -.048, id === 'rifle' ? .087 : -.105]);
        hL = lerp3(hL, lerp3(port, [.14, -.19, pz + .005], fetch), Math.min(1, load * 1.65));
      }
      hintL = [-.25, -.36, -.94]; hintR = [-.2, .48, -.82];
    }
    else if (arms === 'light') { hL = [Math.sin(ph)*swing,-.26,pz+.09]; }
    // Fire extinguisher: right hand on the valve/lever, left hand cradling the lower cylinder.
    else if (arms === 'extinguisher') {
      hR = [0.3, 0.2, pz + 0.2]; hL = [0.24, 0.14, pz - 0.06];
      hintR = [0, 0.6, -0.5]; hintL = [0, 0.4, -0.7];
    }
    // Small carried tool (repair kit): right arm hangs relaxed at the side, left arm matches the
    // natural idle hang so the empty hand does not look bent or posed while carrying a toolbox.
    else if (arms === 'carry') {
      hR = [0.04, 0.2, pz - 0.11]; hL = [Math.sin(ph) * swing * 0.5, -0.19, pz - 0.11 + Math.abs(Math.sin(ph)) * 0.02];
      hintR = [0, 0.45, -0.8]; hintL = [0, 0, -1];
    }
    else if (arms === 'swing' || arms === 'swingL' || arms === 'swingR') {
      const t = af / 4; // 0 wind-up .. 1 follow through
      const wind = [-0.15, 0.3, pz + .85], hit = [0.55, 0.1, pz + .4], fin = [0.5, -0.25, pz + 0.12];
      let q; if (t < 0.4) q = lerp3([0.1, 0.25, pz + 0.3], wind, t / 0.4); else if (t < 0.7) q = lerp3(wind, hit, (t - 0.4) / 0.3); else q = lerp3(hit, fin, (t - 0.7) / 0.3);
      const left = arms === 'swingL';
      if (P.grip === 'two') {
        // Baseball bat: both hands ride the same arc, the off hand tucked just behind the
        // grip hand. A forward "guard" hand read as a second punch during a bat swing.
        const sign = left ? -1 : 1;
        const main = [q[0], sign * Math.abs(q[1]), q[2]];
        const off = [q[0] - 0.055, sign * Math.max(0.02, Math.abs(q[1]) - 0.075), q[2] + 0.02];
        if (left) { hL = main; hR = off; hintL = [0, -0.7, -0.2]; hintR = [0, 0.4, -0.5]; }
        else { hR = main; hL = off; hintR = [0, 0.7, -0.2]; hintL = [0, -0.4, -0.5]; }
      } else if (left) {
        // Mirror the arc onto the left side. With a one-handed melee weapon the free hand stays
        // low and relaxed instead of throwing a second punch; bare fists keep the old guard.
        hL = [q[0], -Math.abs(q[1]), q[2]];
        hR = P.heldType === 'melee' ? [0.08, 0.22, pz + 0.18] : [0.42, 0.12, pz + 0.46];
        hintL = [0, -0.7, -0.2]; hintR = [0, 0.5, -0.5];
      } else {
        hR = q;
        hL = P.heldType === 'melee' ? [0.08, -0.22, pz + 0.18] : [0.42, -0.12, pz + 0.46];
        hintR = [0, 0.7, -0.2]; hintL = [0, -0.5, -0.5];
      }
    }
    else if (stalk && (arms==='zreach' || arms==='zatk' || arms==='down')) {
      const wrist=side=>{
        const main=side===lead, swing=moving ? side*stride : 0;
        if (arms==='zatk') return [
          (main ? .34 : .29)+bite*(main ? .52 : .37),
          side*(.32-.21*bite)+neck[1],
          pz+(main ? .62 : .44)-bite*(main ? .27 : .22)
        ];
        if (arms==='down') return [(main ? .21 : .06)-swing*.18,side*.27+neck[1],pz+(main ? -.045 : -.095)+.055*Math.abs(swing)];
        if (sprint) return [.43-swing*.29,side*.23+neck[1],pz+.31-swing*.19];
        return [(main ? .61 : .47)-swing*.08,side*.19+neck[1],pz+(main ? .48 : .31)+side*pass*.077-swing*.04];
      };
      hL=wrist(-1); hR=wrist(1);
      hintL=[-.45,-.45,-.7]; hintR=[-.45,.45,-.7];
    }
    else if (arms === 'guard') { // empty hands held up in front of the chest, ready stance
      hR = [0.3, 0.14, pz + 0.55]; hL = [0.28, -0.14, pz + 0.52];
      hintR = [0, 0.35, -0.6]; hintL = [0, -0.35, -0.6];
    }
    else if (arms === 'down') { hL = [0, -0.27, pz + 0.12]; hR = [0, 0.27, pz + 0.12]; }
    // vault: the right hand plants on the sill ahead of the body, the left swings back for
    // balance. Both follow the same arc, so the hands are already down when the hips come up.
    else if (arms === 'vault') {
      const t = U.clamp(af / 8, 0, 1), arc = Math.sin(t * Math.PI);
      // The planting hand reaches forward and DOWN onto the sill; the other swings back and up
      // for balance. At the peak the plant hand is at hip height ahead of the body, which is
      // where a sill at 0.71 units actually is relative to a pelvis at 0.93 + lift.
      hR = [0.42 + 0.16 * arc, 0.22, pz - 0.30 * arc];
      hL = [-0.20 - 0.22 * arc, -0.34, pz + 0.26 + 0.06 * arc];
      hintR = [0.6, 0.5, -0.3]; hintL = [-0.6, -0.5, -0.1];
    }
    else { hL = [0, -0.27, pz + 0.12]; hR = [0, 0.27, pz + 0.12]; }
    if (player && legs !== 'vault' && (arms === 'light' || P.grip === 'flashlight' || P.grip === 'torch' || P.grip === 'lantern')) {
      const side = Fig.lightLeft(P) ? -1 : 1;
      const bob = moving ? .034*Math.sin(ph)*side : 0;
      const hand = P.grip === 'lantern' ? [.32+bob,.36*side,pz+.12+bob] :
        P.grip === 'torch' ? [.39,.35*side,pz+.26+bob] : [.47,.24*side,pz+.35+bob*.5];
      if (side < 0) { hL = hand; hintL = [0,-.6,-.5]; }
      else { hR = hand; hintR = [0,.6,-.5]; }
    }
    let eL = ik(J.shL, hL, sh, fa, hintL), eR = ik(J.shR, hR, sh, fa, hintR);
    J.elL = eL.knee; J.handL = eL.end; J.elR = eR.knee; J.handR = eR.end;

    // whole-body transforms for crawl / dead
    if (legs === 'dead' || legs === 'crawl') {
      const crawlerFall = legs==='dead' && !!(style&4);
      const fall = player ? Math.min(lf,6)/6 : [0,.07,.19,.38,.66,.94,1][Math.min(lf,6)];
      const th = legs === 'dead' && !crawlerFall ? fall * (Math.PI / 2) * (P.face ? -1 : 1) : -Math.PI / 2;
      const c = Math.cos(th), s = Math.sin(th), lift2 = legs === 'dead' ? 0.12 : 0.17;
      const tf = p => [p[0] * c - p[2] * s, p[1], Math.max(0.07, p[0] * s + p[2] * c + (th !== 0 ? lift2 : 0))];
      for (const k of ['pel', 'neck', 'head', 'shL', 'shR', 'hipL', 'hipR', 'kneeL', 'kneeR', 'footL', 'footR', 'elL', 'elR', 'handL', 'handR']) J[k] = tf(J[k]);
      if (legs === 'crawl' || crawlerFall) {
        const pull=crawlerFall ? 1-fall : 1;
        const w=stride*.13*pull;
        J.head[2]+=(.12+.05*Math.abs(pass)+.09*bite)*pull;
        J.neck[2]+=.08*pull;
        J.head[1]+=w*.45;
        for (const side of [-1,1]) {
          const right=side===1, sh=right?J.shR:J.shL;
          const lift=Math.max(0,pass*side)*pull;
          sh[2]+=.08*pull;
          J[right?'handR':'handL']=[sh[0]+.24+.16*pull+side*w+.12*bite,side*(.5-.21*pull),.08+.11*lift];
          J[right?'elR':'elL']=[sh[0]+.16+side*w*.6,side*.36,.1+.13*lift];
        }
        // Trail the legs behind the rotated hips instead of placing them at fixed world
        // coordinates: with the body lying forward the hips sit far along +x, so absolute
        // values here stretched each thigh to well over twice its real length.
        const hxL = J.hipL[0], hxR = J.hipR[0], sw = Math.sin(ph) * 0.06;
        J.kneeL = [hxL - 0.47, -0.12, 0.11]; J.kneeR = [hxR - 0.47, 0.12, 0.11];
        J.footL = [hxL - 0.90 + sw, -0.1, 0.08]; J.footR = [hxR - 0.90 - sw, 0.1, 0.08];
      } else if (!player && lf>=2) {
        const settle=Math.min(1,(lf-1)/5), dir=P.face ? 1 : -1;
        for (const side of [-1,1]) {
          const main=side===lead, sh=side===1?J.shR:J.shL;
          const arm=side===1?'handR':'handL', elbow=side===1?'elR':'elL';
          const reach=main ? .35 : -.38;
          J[arm]=lerp3(J[arm],[sh[0]+dir*reach,side*(main ? .51 : .32),.085],settle);
          J[elbow]=lerp3(J[elbow],[sh[0]+dir*reach*.38,side*.43,.105],settle);
          const foot=side===1?'footR':'footL', knee=side===1?'kneeR':'kneeL';
          const bent=main===!!(style&2);
          J[knee]=lerp3(J[knee],[dir*.47,side*(bent ? .38 : .13),bent ? .18 : .1],settle);
          J[foot]=lerp3(J[foot],[dir*(bent ? .12 : 0),side*(bent ? .21 : .18),.075],settle);
        }
        J.head[1]+=lead*.065*settle;
      } else if (lf >= 3) { // dead: sprawl arms
        const sp = Math.min(1, (lf - 2) / 4);
        J.handL = lerp3(J.handL, [J.shL[0] + 0.1, -0.55, 0.08], sp); J.handR = lerp3(J.handR, [J.shR[0] - 0.1, 0.55, 0.08], sp);
        J.elL = lerp3(J.elL, [J.shL[0], -0.38, 0.1], sp); J.elR = lerp3(J.elR, [J.shR[0], 0.38, 0.1], sp);
        J.kneeL = lerp3(J.kneeL, [J.kneeL[0], -0.2, 0.09], sp); J.footL = lerp3(J.footL, [J.footL[0], -0.28, 0.07], sp);
      }
    }
    return J;
  }

  // Depth of the lower-leg capsule the legwear actually draws, one value per leg.
  //
  // Both skin and cloth now bend at the knee. Sort shoes against the
  // actual, tucked lower leg, not the thigh or the untucked ankle.
  function shinDepth(J, pr) {
    const one = (knee, foot) => (pr(knee).d + pr(foot).d) / 2;
    return { L: one(J.kneeL, J.footL), R: one(J.kneeR, J.footR) };
  }
  // Position down the calf, shared by the boot rim and the trouser hem.
  const bootRim = {boots:.55, policeboots:.47, milboots:.42, santaboots:.36};

  // legs: thighs + shins follow the LEGS_FIGS entry (shorts keep shins bare, trousers
  // cover them to the ankle); footwear drawn after from FOOTWEAR_FIGS
  function drawLegs(J, spec, cap, pr, skin, pants, shoes, parts, pose) {
    // Crouch folds the legs into about half their standing height. Keeping the standing radii
    // and boot length made the shoes look like oversized blocks on the bent shins, so narrow the
    // legwear and scale the footwear around the ankle in that pose.
    const s = J.crouch ? 0.85 : 1;
    // Scale every radius the garment draws, not just the one passed as legR: several entries
    // use fixed radii for the shin, cuffs and pockets, and a crouched leg is much shorter.
    const lcap = (a, b, r, c, o) => cap(a, b, r * s, c, o);
    const legR = FOOTWEAR_FIGS[spec.feetId] ? 0.095 : 0.085;
    const lg = LEGS_FIGS[spec.legsId] || LEGS_FIGS.shorts;
    // Trouser legs used to end exactly at the ankle joint, so the shin capsule poked through the
    // top of a low shoe. Tuck the last stretch inside the footwear: deep boots hide more of it,
    // low shoes just a little. Bare feet keep the full leg.
    const id = spec.feetId;
    const rim = bootRim[id];
    const tuck = rim ? rim+.06 : id && id!=='barefoot' ? .92 : 1;
    // Capsule radii are in sprite pixels (SC) while height is in world units (ZU), so a capsule
    // centred on the z=0 ankle reaches below the floor. Lift the ground contact per footwear so
    // the lowest visible piece - sole, shoe or bare shin - rests on the floor instead of sinking.
    // A player without footwear has feetId null, which must use the barefoot offset too.
    const ground = { barefoot: 0.08, sneakers: 0.046, runners: 0.048, casualshoes: 0.046, boots: 0.04, policeboots: 0.042, milboots: 0.046, clericalshoes: 0.046, santaboots: 0.04 };
    const gz = ground[id || 'barefoot'] || 0;
    const groundJ = gz ? Object.assign({}, J, {
      footL: [J.footL[0], J.footL[1], J.footL[2] + gz],
      footR: [J.footR[0], J.footR[1], J.footR[2] + gz]
    }) : J;
    const legJ = tuck < 1 ? Object.assign({}, groundJ, {
      footL: lerp3(groundJ.kneeL, groundJ.footL, tuck), footR: lerp3(groundJ.kneeR, groundJ.footR, tuck)
    }) : groundJ;
    // Sit the footwear about one screen pixel lower than the ankle joint. The sole used to line up
    // with the projected ankle, which left it looking perched; dropping only the shoe (not the leg)
    // grounds it without pulling the trouser hem back down over the cuff.
    const shoeDrop = 0.026;
    const shoeJ = Object.assign({}, groundJ, {
      footL: [groundJ.footL[0], groundJ.footL[1], groundJ.footL[2] - shoeDrop],
      footR: [groundJ.footR[0], groundJ.footR[1], groundJ.footR[2] - shoeDrop]
    });
    lg(legJ, lcap, pr, skin, pants, legR);
    if (spec.id[0]==='P') {
      for (const side of [-1,1]) {
        const key=side<0?'L':'R';
        parts.push(makeFoot(pr,J['foot'+key],legJ['knee'+key],legJ['foot'+key],side,id,skin,shoes,pose));
      }
      return;
    }
    const fw = FOOTWEAR_FIGS[id] || FOOTWEAR_FIGS.barefoot;
    fw(shoeJ, cap, pr, skin, shoes, shinDepth(legJ, pr), J.crouch ? 0.8 : 1, rim);
  }

  // torso: pelvis-to-neck capsule + shoulder line + shorts hip piece, plus the clothing
  // details selected from CLOTHING_FIGS by bodyId (default: plain undershirt, no extras)
  function drawTorso(J, spec, cap, skin, pants, shirt, pr, quad) {
    if (spec.id[0] === 'P') {
      // Join sleeves with a single chest contour instead of a bar across the collar.
      const shoulder = lerp3(J.pel, J.neck, .77);
      const span = Math.abs(pr(J.shR).x - pr(J.shL).x);
      // Keep depth at mid-spine so a pack on the back stays behind the chest.
      const coat=spec.bodyId==='wintercoat' || spec.bodyId==='raincoat';
      cap(J.pel, shoulder, coat ? .176 : .161, shirt, { torso:true, coat,
        shoulders:[pr(J.shL),pr(J.shR)], tee:spec.bodyId==='tshirt' && !spec.vestId,
        facing:pr([1,0,0]).d, side:pr([1,0,0]).x/SC,
        chestWidth:(coat ? .174 : .152)*SC+span*.17, d:(pr(J.pel).d+pr(J.neck).d)/2 });
    } else {
      cap(J.pel, J.neck, .155, shirt, { torso: true });
      cap(J.shL, J.shR, .075, shirt);
    }
    if (spec.id[0]==='P') cap(J.hipL,J.hipR,.102,pants,{waist:true});
    else cap(J.pel, [J.pel[0], J.pel[1], J.pel[2] - 0.05], 0.15, pants);
    const cf = CLOTHING_FIGS[spec.bodyId];
    // A fourth argument tells a garment that a vest is worn over it: front details must not be
    // painted on top of the plate, or the vest looks like it is under the shirt. The fifth passes
    // the projection helper so garments can place depth-sensitive pieces (e.g. coat tails).
    // The sixth draws flat decals (patch pockets) that would look bulky as capsules.
    if (cf) {
      // The player's fitted torso already includes the garment and coat
      // tails. Keep the older body layers for the zombie silhouettes.
      const garment=spec.id[0]!=='P' ? cap : (a,b,r,col,extra)=>{
        if (extra?.hem || extra?.tail || extra?.bulk) return;
        cap(a,b,r,col,extra);
      };
      cf(J, garment, shirt, !!spec.vestId, pr, quad);
    }
    if (!spec.vestId && ['tshirt', 'jacket', 'leather', 'flannel'].includes(spec.bodyId) &&
        !(spec.bodyId==='tshirt' && spec.id[0]==='P')) {
      // Cloth details stay on the torso axis even when crouching or leaning.
      const front = (t, y) => add(lerp3(J.pel, J.neck, t), [.166, y, 0]);
      const shade = shirt.map(v => v * .64), light = shirt.map(v => v * 1.18 + 14);
      if (spec.bodyId === 'tshirt') {
        cap(front(.94, -.075), front(.88, 0), .016, shade);
        cap(front(.94, .075), front(.88, 0), .016, shade);
        quad([front(.76, -.11), front(.76, -.018), front(.59, -.018), front(.59, -.11)], shade, { edge: true });
        cap(front(.75, -.11), front(.75, -.018), .009, light);
      } else {
        for (const side of [-1, 1]) {
          quad([front(.99, side * .09), front(.92, side * .15), front(.71, side * .065), front(.88, 0)], light, { edge: true });
        }
        if (spec.bodyId === 'jacket') cap(front(.12, 0), front(.86, 0), .012, [186, 182, 152]);
        if (spec.bodyId === 'flannel') for (const t of [.34, .57, .8]) cap(front(t, 0), front(t, 0), .016, [222, 209, 179]);
      }
    }
  }

  // Narrow trim around a rounded garment, visible at the same width from every angle.
  const fur = [246, 239, 218];
  function trimBand(cap, pr, center, width, radius, color, depth) {
    const side = [pr([1, 0, 0]).x / SC, pr([0, 1, 0]).x / SC, 0];
    const edge = mul(side, width - radius);
    cap(sub(center, edge), add(center, edge), radius, color, { d: depth });
  }

  // arms: upper arm + forearm with IK elbow, sleeve or bare skin
  function drawArms(J, spec, cap, rb, skin, shirt, pr, pose) {
    const sleeve = spec.sleeve || shirt;
    if (spec.fullSleeve) {
      // Long coats reach the wrist; leave only the hand bare instead of a bare forearm.
      const l = lerp3(J.elL, J.handL, 0.82), r = lerp3(J.elR, J.handR, 0.82);
      cap(J.shL, J.elL, rb + 0.012, sleeve); cap(J.elL, l, rb + 0.008, sleeve);
      cap(J.shR, J.elR, rb + 0.012, sleeve); cap(J.elR, r, rb + 0.008, sleeve);
      cap(l, J.handL, rb * 0.85, spec.glove || skin);
      cap(r, J.handR, rb * 0.85, spec.glove || skin);
      if (spec.bodyId !== 'santacoat' && spec.id[0] === 'P') {
        const rib = sleeve.map(v => v * .77);
        for (const [el, hand] of [[J.elL, J.handL], [J.elR, J.handR]]) {
          const cuff = lerp3(el, hand, .72);
          cap(lerp3(el, hand, .65), cuff, rb, rib, { soft:true, d: Math.max(pr(cuff).d, pr(lerp3(el, hand, .41)).d) + .01 });
        }
      }
      if (spec.bodyId === 'santacoat') {
        for (const [el, hand] of [[J.elL, J.handL], [J.elR, J.handR]]) {
          const cuff = lerp3(el, hand, .7);
          const depth = Math.max(pr(cuff).d, pr(lerp3(el, hand, .41)).d) + .015;
          cap(cuff, cuff, .079, fur, { d: depth });
        }
      }
    } else if (spec.bodyId==='tshirt' && spec.id[0]==='P') {
      for (const [sh,el,hand] of [[J.shL,J.elL,J.handL],[J.shR,J.elR,J.handR]]) {
        const hem=lerp3(sh,el,.58);
        cap(hem,el,rb,skin);
        cap(el,hand,rb,skin);
        cap(sh,hem,rb+.012,sleeve);
      }
    } else {
      cap(J.shL, J.elL, rb + 0.008, sleeve); cap(J.elL, J.handL, rb, spec.glove || skin);
      cap(J.shR, J.elR, rb + 0.008, sleeve); cap(J.elR, J.handR, rb, spec.glove || skin);
    }
    // Let the palm overlap the wrist along the forearm, retaining the exact
    // hand joint as the grip location for equipment.
    for (const [el,h] of [[J.elL,J.handL],[J.elR,J.handR]]) {
      if (spec.id[0]==='P') {
        const depth=pr(h).d;
        const wrist=lerp3(el,h,.84);
        const closed=!!pose.held && (h===J.handR || pose.heldType==='gun' || pose.grip==='two');
        cap(wrist,h,rb*.86,spec.glove||skin,{palm:true,closed,forward:pr([1,0,0]),
          d:Math.max(depth,pr(wrist).d,(pr(el).d+depth)/2)+.02});
      }
      else cap(h,h,rb*1.05,spec.glove||skin,{d:pr(h).d+.02});
    }
  }

  // bag: distinct shapes per bag type. The pack sits on the back, so its pieces must sort by
  // their own depth: behind the torso when facing the camera, in front of it when turned away,
  // and behind the near arm at side angles. The 'bag' kind only breaks exact depth ties.
  function drawBag(J, spec, cap, pr) {
    if (!spec.bag) return;
    const big = spec.bagId === 'bigpack', small = spec.bagId === 'fannypack', tac = spec.bagId === 'policepack', mil = spec.bagId === 'milpack', sack = spec.bagId === 'santasack';
    // Every pack, including police and military duty packs, rides the pelvis -> neck line, so it
    // tilts with the back when crouching. Duty packs keep their square block shape.
    const sx = J.neck[0] - J.pel[0], sz = J.neck[2] - J.pel[2], sl = Math.hypot(sx, sz) || 1;
    const ux = sx / sl, uz = sz / sl, nx = uz, nz = -ux;
    const off = small ? 0.1 : (sack ? 0.26 : 0.22), mid = small ? 0.25 : 0.5;
    const bk = [J.pel[0] + sx * mid - nx * off, 0, J.pel[2] + sz * mid - nz * off + (small ? 0 : 0.02)];
    // Pack-local point: local z runs along the back, local x perpendicular to it.
    const bp = (x, y, z) => [bk[0] + nx * x + ux * z, y, bk[2] + nz * x + uz * z];
    // Every pack piece carries the same kind. Each piece keeps its own natural depth, so a
    // side pouch or strap can sit behind the near arm; the kind only breaks exact depth ties.
    const bcap = (a, b, r, col, extra) => cap(a, b, r, col, Object.assign({ kind: 'bag' }, extra || {}));
    if (sack) {
      // Wide canvas base, gathered mouth and a gold cord tied around the neck.
      const wine = spec.bag.map((v, i) => v * [.76, .58, .86][i]);
      bcap(bp(-.055, -.065, -.1), bp(-.055, .065, -.1), .19, wine);
      bcap(bp(-.055, 0, -.07), bp(-.04, .035, .085), .17, wine);
      bcap(bp(-.04, -.04, .235), bp(-.04, .11, .235), .076, spec.bag);
      const knot = bp(-.04, .035, .155);
      trimBand(bcap, pr, knot, .108, .031, [255, 192, 65], pr(knot).d + .09);
    } else if (small) {
      // Fanny pack: small pouch on the lower back / hip. It sits much lower than the tall torso
      // capsule, so at rear and side headings its natural depth lost to the shirt and the pouch
      // disappeared into the back. Sort it in front of the torso whenever the back faces the
      // camera; at front angles keep the natural depth so it still hides behind the body.
      const pa = bp(0, -0.08, -0.05), pb = bp(0, 0.08, 0.05);
      const fwd = pr([1, 0, 0]).d;
      const torsoD = (pr(J.pel).d + pr(J.neck).d) / 2;
      const back = U.clamp((0.16 - fwd) / 0.32, 0, 1);
      const pd = Math.max((pr(pa).d + pr(pb).d) / 2, torsoD + 0.05 * back);
      bcap(pa, pb, 0.085, spec.bag, { d: pd });
    } else {
      if (mil) {
        // Military tactical pack: tall multicam block, wide top flap with buckles, a full MOLLE
        // grid, compression straps, three external pouches, a rolled mat and a radio antenna.
        // Same depth rule as the other packs, so it never paints over the chest and keeps its
        // shape while walking, vaulting or crouching.
        const dk = spec.bag.map(v => v * 0.66), tan = [150, 130, 88], lt = spec.bag.map(v => Math.min(255, v * 2.5 + 24));
        bcap(bp(0, -0.15, -0.08), bp(0, 0.15, -0.08), 0.17, spec.bag); // square main block
        bcap(bp(-0.02, -0.14, 0.1), bp(-0.02, 0.14, 0.1), 0.12, dk); // flat top flap
        for (const y of [-0.08, -0.02, 0.04, 0.1]) bcap(bp(-0.14, y, -0.08), bp(-0.14, y, 0.22), 0.016, lt); // MOLLE rows
        for (const z of [-0.04, 0.08, 0.18]) bcap(bp(-0.15, -0.12, z), bp(-0.15, 0.12, z), 0.012, tan); // webbing
        bcap(bp(0, -0.16, -0.04), bp(0, -0.16, 0.16), 0.065, tan); // side pouches
        bcap(bp(0, 0.16, -0.04), bp(0, 0.16, 0.16), 0.065, tan);
        bcap(bp(-0.06, -0.04, 0.2), bp(-0.06, 0.04, 0.2), 0.06, dk); // front utility pouch
        bcap(bp(-0.02, -0.15, 0.22), bp(-0.02, 0.15, 0.22), 0.05, tan); // compression straps / buckles
        bcap(bp(-0.02, -0.15, 0.05), bp(-0.02, 0.15, 0.05), 0.03, dk);
        bcap(bp(-0.04, 0.14, 0.12), bp(-0.04, 0.14, 0.34), 0.042, tan); // rolled mat
        bcap(bp(-0.03, 0.1, 0.12), bp(-0.03, 0.1, 0.38), 0.012, lt); // antenna
      } else if (tac) {
        // Tactical police pack: square duty block, top flap, MOLLE webbing, side pouches and
        // a radio antenna. Same depth rule as the plain backpack, so it never paints over the
        // chest and keeps its shape in every walk/vault pose.
        const dk = spec.bag.map(v => v * 0.7), lt = spec.bag.map(v => Math.min(255, v * 2.6 + 30));
        bcap(bp(0, -0.13, -0.07), bp(0, 0.13, -0.07), 0.15, spec.bag); // square duty block
        bcap(bp(-0.02, -0.12, 0.1), bp(-0.02, 0.12, 0.1), 0.1, dk); // flat top flap
        for (const y of [-0.08, 0, 0.08]) bcap(bp(-0.11, y, 0.06), bp(-0.11, y, 0.2), 0.02, lt);
        for (const z of [-0.02, 0.12]) bcap(bp(-0.12, -0.1, z), bp(-0.12, 0.1, z), 0.014, lt);
        bcap(bp(-0.13, -0.02, 0.11), bp(-0.13, 0.02, 0.11), 0.022, [226, 188, 86]); // gold name tape
        bcap(bp(0, -0.14, 0.02), bp(0, -0.14, 0.15), 0.055, dk); // side pouches
        bcap(bp(0, 0.14, 0.02), bp(0, 0.14, 0.15), 0.055, dk);
        bcap(bp(-0.03, 0.1, 0.12), bp(-0.03, 0.1, 0.34), 0.012, lt); // antenna
      } else {
        // bigpack is taller and thicker, backpack is one rounded block
        bcap(bp(0, -0.11, big ? -0.17 : -0.13), bp(0, 0.11, big ? 0.17 : 0.13), big ? 0.14 : 0.12, spec.bag);
        if (big) bcap(bp(-0.07, -0.08, 0.2), bp(-0.07, 0.08, 0.28), 0.06, spec.bag); // rolled top / lid
      }
      // shoulder straps: they sit on the CHEST, medial to the arms. Anchoring them on the
      // shoulder joint (y = ±0.2) made them cut across the near forearm at 3/4 headings and
      // read as a piece of the pack lying on the arm.
      const stc = spec.bag.map(v => v * 0.6);
      cap([J.shL[0] + 0.03, -0.128, J.shL[2] + 0.06], [J.shL[0] + 0.09, -0.1, J.shL[2] - 0.11], 0.02, stc, { kind: 'strap' });
      cap([J.shR[0] + 0.03, 0.128, J.shR[2] + 0.06], [J.shR[0] + 0.09, 0.1, J.shR[2] - 0.11], 0.02, stc, { kind: 'strap' });
      if (!big && !tac && !mil && !sack) bcap(bp(0.06, -0.06, 0.1), bp(0.06, 0.06, -0.06), 0.03, stc); // side pocket seam
    }
  }

  // vest layer: drawn after the torso and arms so it overlays the BODY clothing; the
  // shirt remains visible on the sides, lower hem and arms wherever the vest does not cover
  function drawVest(J, spec, cap) {
    if (!spec.vestId) return;
    const vf = VEST_FIGS[spec.vestId];
    if (vf) vf(J, cap, spec.shirt, spec.vestCol || spec.shirt);
  }

  // ----- equipment definition tables: each entry is a draw function anchored to the
  // body joints. Adding new clothing / headwear / footwear = a new table entry, no
  // changes to the render pipeline. All shapes are kept in the capsule style.
  const CLOTHING_FIGS = {
    // plain t-shirt: no extra layers, the torso capsule is the shirt
    tshirt: null,
    // jacket: open front line + folded collar
    jacket: (J, cap, shirt, covered) => {
      const dk = shirt.map(v => v * 0.6), lt = shirt.map(v => Math.min(255, v * 1.25));
      cap([J.pel[0] + 0.02, 0, J.pel[2] + 0.06], [J.neck[0], 0, J.neck[2] - 0.08], 0.165, shirt, { hem: true }); // open front line
      cap([J.neck[0] - 0.02, -0.07, J.neck[2] - 0.02], [J.neck[0] - 0.02, 0.07, J.neck[2] - 0.02], 0.06, shirt); // folded collar
      const xf = J.pel[0] + 0.155, h = J.pel[2] + (J.neck[2] - J.pel[2]) * 0.2;
      cap([xf, -0.06, h], [xf, 0.06, h], 0.035, dk); // chest pocket flap
      cap([xf, -0.045, h - 0.04], [xf, 0.045, h - 0.04], 0.022, lt);
      cap([xf, -0.06, h - 0.15], [xf, 0.06, h - 0.15], 0.035, dk); // second pocket below
      cap([J.pel[0] - 0.02, -0.14, J.pel[2] + 0.06], [J.pel[0] - 0.02, 0.14, J.pel[2] + 0.06], 0.028, dk); // hem band
    },
    // hoodie: hood bump behind the neck + drawstring
    hoodie: (J, cap, shirt) => {
      const dk = shirt.map(v => v * 0.62), lt = shirt.map(v => Math.min(255, v * 1.2));
      // Hood sits BEHIND the neck (negative local x). That keeps its sort depth lower than the
      // vest plate, so an equipped vest covers it instead of the hood painting over the chest.
      // It is deliberately small and low: a head-sized capsule read as a hunchback bump on the
      // back of both the player and the zombies. A real folded hood is a shallow bulge at the nape.
      cap([J.neck[0] - 0.04, 0, J.neck[2] - 0.05], [J.neck[0] - 0.15, 0, J.neck[2] - 0.11], 0.07, shirt);
      cap([J.neck[0] - 0.15, -0.055, J.neck[2] - 0.11], [J.neck[0] - 0.15, 0.055, J.neck[2] - 0.11], 0.075, dk);
      // Kangaroo pocket with a seam and two drawstrings ending in tips.
      const z = J.pel[2] + (J.neck[2] - J.pel[2]) * 0.22, xf = J.pel[0] + 0.15;
      cap([xf, -0.1, z], [xf, 0.1, z], 0.09, dk);
      cap([xf + 0.008, -0.09, z + 0.03], [xf + 0.008, 0.09, z + 0.03], 0.055, lt);
      for (const side of [-0.07, 0.07]) {
        cap([J.neck[0], side, J.neck[2] + 0.02], [J.pel[0] + 0.05, side, J.pel[2] + 0.12], 0.018, lt);
        cap([J.pel[0] + 0.05, side, J.pel[2] + 0.11], [J.pel[0] + 0.05, side, J.pel[2] + 0.07], 0.024, dk);
      }
      cap([J.pel[0] - 0.02, -0.14, J.pel[2] + 0.05], [J.pel[0] - 0.02, 0.14, J.pel[2] + 0.05], 0.03, dk); // ribbed hem
    },
    // flannel shirt: open collar + a plaid grid (dark bands) on the chest front
    flannel: (J, cap, shirt, covered) => {
      const dk = [shirt[0] * 0.55, shirt[1] * 0.55, shirt[2] * 0.55];
      cap([J.neck[0] - 0.02, -0.07, J.neck[2] - 0.02], [J.neck[0] - 0.02, 0.07, J.neck[2] - 0.02], 0.055, shirt); // collar
      if (!covered) {
        const xf = J.pel[0] + 0.155;
        for (const t of [0.28, 0.52, 0.76]) { const z = J.pel[2] + (J.neck[2] - J.pel[2]) * t; cap([xf, -0.11, z], [xf, 0.11, z], 0.014, dk); } // horizontal plaid
        cap([xf, -0.06, J.pel[2] + 0.06], [xf, -0.06, J.neck[2] - 0.06], 0.014, dk); // vertical plaid
        cap([xf, 0.06, J.pel[2] + 0.06], [xf, 0.06, J.neck[2] - 0.06], 0.014, dk);
      }
    },
    // wool sweater: chunky rolled collar + knit ridges + ribbed hem
    sweater: (J, cap, shirt, covered) => {
      const lt = [shirt[0] * 1.2, shirt[1] * 1.2, shirt[2] * 1.2];
      cap([J.neck[0] - 0.01, -0.085, J.neck[2] - 0.04], [J.neck[0] - 0.01, 0.085, J.neck[2] - 0.04], 0.07, lt); // rolled collar
      if (!covered) {
        const xf = J.pel[0] + 0.15;
        for (const t of [0.22, 0.42, 0.62, 0.82]) { const z = J.pel[2] + (J.neck[2] - J.pel[2]) * t; cap([xf, -0.1, z], [xf, 0.1, z], 0.012, lt); } // knit ridges
      }
      cap([J.pel[0] - 0.02, -0.15, J.pel[2] + 0.1], [J.pel[0] + 0.15, -0.15, J.pel[2] + 0.1], 0.032, lt); // ribbed hem
      cap([J.pel[0] - 0.02, 0.15, J.pel[2] + 0.1], [J.pel[0] + 0.15, 0.15, J.pel[2] + 0.1], 0.032, lt);
    },
    // leather jacket: open front + zip line + two zip chest pockets (shiny)
    leather: (J, cap, shirt, covered) => {
      const hi = [Math.min(255, shirt[0] * 1.7 + 30), Math.min(255, shirt[1] * 1.7 + 30), Math.min(255, shirt[2] * 1.7 + 30)];
      cap([J.pel[0] + 0.03, 0, J.pel[2] + 0.06], [J.neck[0], 0, J.neck[2] - 0.08], 0.16, shirt, { hem: true }); // open front
      cap([J.neck[0] - 0.02, -0.075, J.neck[2] - 0.02], [J.neck[0] - 0.02, 0.075, J.neck[2] - 0.02], 0.06, shirt); // collar
      if (!covered) {
        const xf = J.pel[0] + 0.155;
        cap([xf, 0, J.pel[2] + 0.09], [xf, 0, J.neck[2] - 0.1], 0.012, hi); // zipper
        cap([xf, -0.09, J.pel[2] + 0.2], [xf, -0.09, J.pel[2] + 0.3], 0.014, hi); // chest pockets
        cap([xf, 0.09, J.pel[2] + 0.2], [xf, 0.09, J.pel[2] + 0.3], 0.014, hi);
      }
    },
    // padded jacket: chest plate + shoulder pads + quilting lines (armoured look)
    padded: (J, cap, shirt, covered) => {
      const dk = [shirt[0] * 0.7, shirt[1] * 0.7, shirt[2] * 0.7];
      cap([J.pel[0] + 0.05, 0, J.pel[2] + 0.1], [J.neck[0] + 0.02, 0, J.neck[2] - 0.1], 0.14, shirt, { plate: true }); // chest plate
      cap([J.shL[0] + 0.02, -0.2, J.shL[2] + 0.01], [J.shL[0] + 0.02, -0.02, J.shL[2] + 0.01], 0.085, shirt); // shoulder pads
      cap([J.shR[0] + 0.02, 0.2, J.shR[2] + 0.01], [J.shR[0] + 0.02, 0.02, J.shR[2] + 0.01], 0.085, shirt);
      if (!covered) {
        const xf = J.pel[0] + 0.19;
        for (const t of [0.25, 0.5, 0.75]) { const z = J.pel[2] + (J.neck[2] - J.pel[2]) * t; cap([xf, -0.1, z], [xf, 0.1, z], 0.011, dk); } // quilting
      }
    },
    // rain coat: a slim, straight oilskin slicker with a folded hood, taped seams and a slick
    // sheen. No fur, no quilting and no wide hem - the silhouette is clearly not a winter coat.
    raincoat: (J, cap, shirt, covered, pr) => {
      const lt = [Math.min(255, shirt[0] * 1.45 + 24), Math.min(255, shirt[1] * 1.45 + 24), Math.min(255, shirt[2] * 1.45 + 24)];
      const dk = [shirt[0] * 0.52, shirt[1] * 0.52, shirt[2] * 0.52];
      // Hood hangs FOLDED on the upper back, below the nape (negative local x, so the torso and
      // any vest still sort in front of it). It is built from vertical capsules - a tapered pouch
      // with the dark opening at the top, a rounded hem and a fold sheen. One horizontal capsule
      // across the back read as a pipe glued to the nape.
      const hx = J.neck[0] - 0.085, hz = J.neck[2];
      const hood = shirt.map(v => v * 0.86); // slight shade separates the folded hood from the slicker
      cap([hx, -0.01, hz - 0.06], [hx, 0.01, hz - 0.115], 0.075, hood);                  // folded hood bulk
      cap([hx + 0.005, -0.01, hz - 0.105], [hx + 0.005, 0.01, hz - 0.165], 0.06, hood);  // narrower lower fold
      cap([hx - 0.035, -0.04, hz - 0.055], [hx - 0.035, 0.04, hz - 0.055], 0.024, dk);   // opening at the nape
      cap([hx - 0.03, -0.04, hz - 0.208], [hx - 0.03, 0.04, hz - 0.208], 0.02, dk);      // rounded hem
      cap([hx - 0.05, -0.028, hz - 0.08], [hx - 0.05, -0.028, hz - 0.16], 0.011, lt);    // fold sheen
      cap([J.neck[0] - 0.01, -0.06, J.neck[2] + 0.01], [J.neck[0] - 0.01, 0.06, J.neck[2] + 0.01], 0.04, dk); // stand collar
      cap([J.pel[0] + 0.01, 0, J.pel[2] + 0.05], [J.neck[0], 0, J.neck[2] - 0.05], 0.13, shirt, { hem: true }); // slim upper body
      if (!covered) {
        const xf = J.pel[0] + 0.135;
        cap([xf, 0, J.pel[2] + 0.08], [xf, 0, J.neck[2] - 0.08], 0.013, lt); // taped seam / wet sheen
        for (const t of [0.35, 0.7]) { const z = J.pel[2] + (J.neck[2] - J.pel[2]) * t; cap([xf - 0.01, -0.05, z], [xf - 0.01, 0.05, z], 0.01, dk); } // welded seams
        cap([J.pel[0] + 0.02, -0.075, J.pel[2] + 0.02], [J.pel[0] + 0.02, 0.075, J.pel[2] + 0.02], 0.02, lt); // hem binding
      }
      // Long, narrow slicker fall. Two upright side panels instead of one wide diagonal capsule:
      // a single piece has one depth for both sides, so at 3/4 angles it popped through the
      // thighs and read as a swelling across the hips. Each panel now sorts against its own leg.
      const hipD = [0, 1].map(i => Math.max(pr(J.pel).d + 0.02,
        (pr(i ? J.hipR : J.hipL).d + pr(i ? J.kneeR : J.kneeL).d) / 2 + 0.06));
      for (const y of [-0.10, 0.10]) {
        const d = hipD[y < 0 ? 0 : 1];
        cap([J.pel[0] + 0.01, y, J.pel[2] + 0.02], [J.pel[0] + 0.01, y, J.pel[2] - 0.10], 0.06, shirt, { d, tail:true });
      }
    },
    // winter coat: thick padded shoulders and fur collar, quilted chest, but a fitted waist
    // instead of the old wide hem that made every wearer look broad at the hips.
    wintercoat: (J, cap, shirt, covered, pr) => {
      const fur = [Math.min(255, shirt[0] * 1.4 + 40), Math.min(255, shirt[1] * 1.4 + 40), Math.min(255, shirt[2] * 1.4 + 40)];
      const dk = [shirt[0] * 0.5, shirt[1] * 0.5, shirt[2] * 0.5];
      const lt = shirt.map(v => Math.min(255, v * 1.25 + 18));
      cap([J.neck[0] - 0.02, -0.1, J.neck[2] - 0.02], [J.neck[0] - 0.02, 0.1, J.neck[2] - 0.02], 0.075, fur); // fur collar
      cap([J.shL[0], J.shL[1], J.shL[2] + 0.02], [J.neck[0], J.shL[1] * 0.7, J.neck[2] - 0.02], 0.085, shirt, {bulk:true});
      cap([J.shR[0], J.shR[1], J.shR[2] + 0.02], [J.neck[0], J.shR[1] * 0.7, J.neck[2] - 0.02], 0.085, shirt, {bulk:true});
      cap([J.pel[0] + 0.02, 0, J.pel[2] + 0.06], [J.neck[0], 0, J.neck[2] - 0.06], 0.155, shirt, { hem: true }); // thick upper body
      if (!covered) {
        const xf = J.pel[0] + 0.15;
        for (const z of [J.pel[2] + 0.14, J.pel[2] + 0.28]) cap([xf, -0.07, z], [xf, 0.07, z], 0.012, dk); // insulated quilting
        cap([xf, 0, J.pel[2] + 0.1], [xf, 0, J.neck[2] - 0.1], 0.011, lt); // zip line
      }
      // Fitted but long parka tail: two upright panels keep the waist narrow and let each side
      // sort against its own thigh. One wide diagonal capsule cut across the legs while rotating.
      const hipD = [0, 1].map(i => Math.max(pr(J.pel).d + 0.02,
        (pr(i ? J.hipR : J.hipL).d + pr(i ? J.kneeR : J.kneeL).d) / 2 + 0.06));
      for (const y of [-0.105, 0.105]) {
        const d = hipD[y < 0 ? 0 : 1];
        cap([J.pel[0] + 0.01, y, J.pel[2] + 0.02], [J.pel[0] + 0.01, y, J.pel[2] - 0.09], 0.075, shirt, { d, tail:true });
      }
    },
    // police duty shirt: sharp collar, shoulder tabs, gold badge and a radio pocket.
    // Navy like the riot helmet and the ballistic vest, so the whole set reads as one uniform.
    policeshirt: (J, cap, shirt, covered) => {
      const dk = shirt.map(v => v * 0.55), gold = [226, 188, 86];
      cap([J.neck[0] - 0.02, -0.075, J.neck[2] - 0.02], [J.neck[0] - 0.02, 0.075, J.neck[2] - 0.02], 0.06, shirt); // collar
      // The vest covers the chest, so the badge, placket and radio pocket would shine through
      // it. Only the collar and shoulder tabs, which sit outside the plate, stay visible.
      if (!covered) {
        const xf = J.pel[0] + 0.16;
        cap([xf, 0, J.pel[2] + 0.08], [xf, 0, J.neck[2] - 0.08], 0.013, dk); // button placket
        cap([xf, -0.075, J.neck[2] - 0.19], [xf, -0.075, J.neck[2] - 0.1], 0.032, gold); // badge
        cap([xf, 0.085, J.pel[2] + 0.19], [xf, 0.085, J.pel[2] + 0.29], 0.016, dk); // radio pocket
      }
      cap([J.shL[0] + 0.02, -0.14, J.shL[2] + 0.02], [J.shL[0] + 0.02, -0.05, J.shL[2] + 0.02], 0.026, dk); // shoulder tabs
      cap([J.shR[0] + 0.02, 0.14, J.shR[2] + 0.02], [J.shR[0] + 0.02, 0.05, J.shR[2] + 0.02], 0.026, dk);
    },
    // prisoner top: plain orange jumpsuit top with a soft collar, button placket and a dark
    // stencilled inmate number on the chest. Matches the inventory icon and the orange corpse.
    prisonertop: (J, cap, shirt, covered) => {
      const dk = shirt.map(v => v * 0.55), ink = [26, 22, 18];
      cap([J.neck[0] - 0.02, -0.075, J.neck[2] - 0.02], [J.neck[0] - 0.02, 0.075, J.neck[2] - 0.02], 0.06, shirt); // collar
      if (!covered) {
        const xf = J.pel[0] + 0.16;
        cap([xf, 0, J.pel[2] + 0.08], [xf, 0, J.neck[2] - 0.08], 0.012, dk); // button placket
        // Stencil: short bars across the chest, in the same place as the icon's number.
        const z = J.pel[2] + (J.neck[2] - J.pel[2]) * 0.42;
        for (let i = 0; i < 4; i++) cap([xf + 0.004, -0.06 + i * 0.04, z], [xf + 0.004, -0.045 + i * 0.04, z], 0.009, ink);
      }
    },
    // military combat top: olive/coyote camouflage patches, reinforced shoulders and chest pockets
    miltop: (J, cap, shirt, covered) => {
      const dk = shirt.map(v => v * 0.62), tan = shirt.map((v, i) => Math.min(255, v * 1.25 + [22, 18, 8][i]));
      cap([J.neck[0] - 0.03, -0.08, J.neck[2] - 0.02], [J.neck[0] - 0.03, 0.08, J.neck[2] - 0.02], 0.07, dk); // high collar
      cap([J.shL[0] + 0.02, -0.16, J.shL[2] + 0.02], [J.shL[0] + 0.02, -0.03, J.shL[2] + 0.02], 0.05, dk, {soft:true});
      cap([J.shR[0] + 0.02, 0.16, J.shR[2] + 0.02], [J.shR[0] + 0.02, 0.03, J.shR[2] + 0.02], 0.05, dk, {soft:true});
      if (!covered) {
        const xf = J.pel[0] + 0.17;
        for (const [y, t] of [[-0.1, 0.3], [0.08, 0.36], [-0.04, 0.6], [0.11, 0.72]]) {
          const z = J.pel[2] + (J.neck[2] - J.pel[2]) * t;
          cap([xf, y, z], [xf, y + 0.04, z + 0.05], 0.03, tan); // camo patches
        }
        cap([xf, -0.085, J.pel[2] + 0.19], [xf, -0.085, J.pel[2] + 0.28], 0.02, dk); // chest pockets
        cap([xf, 0.085, J.pel[2] + 0.19], [xf, 0.085, J.pel[2] + 0.28], 0.02, dk);
      }
      cap([J.pel[0] + 0.02, -0.15, J.pel[2] + 0.02], [J.pel[0] + 0.02, 0.15, J.pel[2] + 0.02], 0.16, shirt, {bulk:true});
    },
    // hospital lab coat: matches its inventory icon - one thin centre line, two flat square
    // lower pockets with a bright top flap, and a faint red stain on the chest.
    surgicalcoat: (J, cap, shirt, covered, pr, quad) => {
      const dk = shirt.map(v => v * 0.6), lt = shirt.map(v => Math.min(255, v * 1.3 + 6));
      const pocket = shirt.map(v => v * 0.8);
      // Coat front sits proud of the scrub torso underneath.
      cap([J.pel[0] + 0.015, 0, J.pel[2] + 0.06], [J.neck[0] + 0.01, 0, J.neck[2] - 0.05], 0.165, shirt, { hem: true });
      if (!covered) {
        const xf = J.pel[0] + 0.175, z0 = J.pel[2];
        cap([xf, 0, J.neck[2] - 0.06], [xf, 0, z0 + 0.06], 0.01, dk); // thin centre line
        // Flat patch pockets: real rectangles drawn as decals, with a thin bright flap across
        // the top. The body stays visible instead of reading as one thick capsule bar.
        for (const y of [-0.086, 0.086]) {
          const y0 = y - 0.042, y1 = y + 0.042, zb = z0 + 0.10, zt = z0 + 0.20, zf = zt - 0.018;
          quad([[xf, y0, zb], [xf, y1, zb], [xf, y1, zt], [xf, y0, zt]], pocket, { edge: true });
          quad([[xf + 0.002, y0, zf], [xf + 0.002, y1, zf], [xf + 0.002, y1, zt], [xf + 0.002, y0, zt]], lt);
        }
        // Faint vertical red stain on the left chest, like the icon: taller and a touch stronger.
        cap([xf + 0.008, 0.045, z0 + 0.25], [xf + 0.008, 0.055, z0 + 0.37], 0.012, [190, 96, 90]);
      }
      // Two upright tails sort against their own leg, the same way the parka does.
      const hipD = [0, 1].map(i => Math.max(pr(J.pel).d + 0.02,
        (pr(i ? J.hipR : J.hipL).d + pr(i ? J.kneeR : J.kneeL).d) / 2 + 0.06));
      for (let i = 0; i < 2; i++) {
        const y = i ? 0.1 : -0.1;
        cap([J.pel[0] + 0.01, y, J.pel[2] + 0.02], [J.pel[0] + 0.01, y, J.pel[2] - 0.09], 0.05, shirt, { d: hipD[i] });
      }
    },
    // figure-only priest cassock: a long black robe over the torso with two split tails,
    // a white clerical collar at the neck, a row of buttons and a small brass cross. No
    // inventory item or player clothing type is added for this - it is zombie-only art.
    cassock: (J, cap, shirt, covered, pr, quad) => {
      const dk = shirt.map(v => v * 0.72);
      const hemZ = J.pel[2] - 0.26;
      cap(J.pel, [J.pel[0] - 0.01, 0, hemZ], 0.1, shirt, { hem: true });
      for (const y of [-0.1, 0.1]) {
        const d = Math.max(pr(J.hipL).d, pr(J.hipR).d) + 0.01;
        cap([J.pel[0] + 0.01, y, J.pel[2]], [J.pel[0] + 0.01, y, hemZ], 0.055, shirt, { d: d });
      }
      // white clerical collar, a square tab just below the neck
      cap([J.neck[0] + 0.02, 0, J.neck[2] - 0.03], [J.neck[0] + 0.02, 0, J.neck[2] + 0.03], 0.05, [238, 238, 228], { d: pr(J.neck).d + 0.03 });
      cap([J.neck[0] + 0.022, 0, J.neck[2] - 0.04], [J.neck[0] + 0.022, 0, J.neck[2] - 0.06], 0.022, [226, 226, 216], { d: pr(J.neck).d + 0.04 });
      if (!covered) {
        for (let k = 0; k < 5; k++) {
          const z = J.pel[2] + 0.16 - k * 0.075;
          cap([J.pel[0] + 0.17, 0, z], [J.pel[0] + 0.17, 0, z - 0.01], 0.007, dk, { d: pr(J.pel).d + 0.03 });
        }
        // small brass cross on the chest
        const cx = J.pel[0] + 0.17, cz = J.pel[2] + 0.3, cd = pr(J.pel).d + 0.04;
        cap([cx, 0, cz - 0.05], [cx, 0, cz + 0.05], 0.009, [196, 160, 70], { d: cd });
        cap([cx, -0.03, cz], [cx, 0.03, cz], 0.009, [196, 160, 70], { d: cd });
      }
    },

    // hospital gown: a long, torn patient gown reaching the thighs - the former patient's
    // nightclothes. The base torso already draws the hip-to-neck body, so the garment adds the
    // long lower cloth down to thigh level plus a ragged darker hem where it ripped.
    hospitalgown: (J, cap, shirt, covered, pr, quad) => {
      const hem = lerp3(J.pel, J.neck, 0.24);
      cap(J.pel, hem, 0.104, shirt); // long lower gown reaching the thigh
      cap(J.pel, hem, 0.12, [shirt[0] * 0.62, shirt[1] * 0.62, shirt[2] * 0.62]); // torn hem
      const slit = [shirt[0] * 0.4, shirt[1] * 0.4, shirt[2] * 0.4];
      for (const y of [-0.05, 0.05]) cap([J.pel[0] + 0.015, y, J.pel[2] + 0.02], [J.pel[0] + 0.015, y, hem[2] + 0.03], 0.016, slit);
    },
    // Santa coat: thick red fur-trimmed winter coat with a white collar, front placket and hem,
    // and a black belt with a gold buckle.
    santacoat: (J, cap, shirt, covered, pr) => {
      const white = [242, 240, 232], gold = [216, 180, 70];
      cap([J.neck[0] - 0.02, -0.1, J.neck[2] - 0.02], [J.neck[0] - 0.02, 0.1, J.neck[2] - 0.02], 0.075, white); // fur collar
      cap([J.shL[0], J.shL[1], J.shL[2] + 0.02], [J.neck[0], J.shL[1] * 0.7, J.neck[2] - 0.02], 0.085, shirt);
      cap([J.shR[0], J.shR[1], J.shR[2] + 0.02], [J.neck[0], J.shR[1] * 0.7, J.neck[2] - 0.02], 0.085, shirt);
      cap([J.pel[0] + 0.02, 0, J.pel[2] - 0.02], [J.neck[0], 0, J.neck[2] - 0.06], 0.16, shirt, { hem: true });
      const center = lerp3(J.pel, J.neck, .5), depth = pr(center).d;
      trimBand(cap, pr, add(J.pel, [0, 0, -.07]), .17, .044, fur, depth + .018);
      if (!covered) {
        const waist = lerp3(J.pel, J.neck, .27), front = pr([1, 0, 0]).d;
        trimBand(cap, pr, waist, .176, .051, [32, 24, 27], depth + .044);
        if (front > 0) {
          const seam = t => add(lerp3(J.pel, J.neck, t), [.145, 0, 0]);
          cap(seam(.02), seam(.89), .034, white, { d: depth + .03 });
          trimBand(cap, pr, seam(.27), .038 + front * .025, .037, gold, depth + .06);
        }
      }
    }
  };

  // vest layer: drawn AFTER the body clothing so it overlays it; the underlying BODY
  // item stays visible wherever the vest does not cover (sides, lower hem, arms)
  // entries receive (J, cap, shirt, vestCol)
  const VEST_FIGS = {
    vest: (J, cap, shirt, vc) => {
      const dk = vc.map(v => v * 0.72), lt = vc.map(v => Math.min(255, v * 1.3 + 14));
      // Broad, thick carrier plate: wider than the old narrow apron so the vest reads as body
      // armour rather than a badge pinned to the shirt.
      cap([J.neck[0] + 0.05, 0, J.neck[2] - 0.02], [J.pel[0] + 0.05, 0, J.pel[2] + 0.1], 0.14, vc, { plate: true });
      const mid = lerp3(J.pel, J.neck, 0.55);
      cap([mid[0] + 0.04, -0.15, mid[2] - 0.02], [mid[0] + 0.04, -0.15, mid[2] + 0.16], 0.075, dk); // side panels
      cap([mid[0] + 0.04, 0.15, mid[2] - 0.02], [mid[0] + 0.04, 0.15, mid[2] + 0.16], 0.075, dk);
      cap([J.shL[0] + 0.02, -0.14, J.shL[2]], [J.shL[0] + 0.05, -0.03, J.shL[2] + 0.03], 0.085, vc); // padded shoulders
      cap([J.shR[0] + 0.02, 0.14, J.shR[2]], [J.shR[0] + 0.05, 0.03, J.shR[2] + 0.03], 0.085, vc);
      cap([J.pel[0] + 0.18, -0.075, J.pel[2] + 0.13], [J.pel[0] + 0.18, -0.075, J.pel[2] + 0.24], 0.052, dk); // magazine pouches
      cap([J.pel[0] + 0.18, 0.075, J.pel[2] + 0.13], [J.pel[0] + 0.18, 0.075, J.pel[2] + 0.24], 0.052, dk);
      cap([J.pel[0] + 0.1, -0.16, J.pel[2] + 0.02], [J.pel[0] + 0.1, 0.16, J.pel[2] + 0.02], 0.055, lt); // waist belt
    },
    // military plate carrier: broader hard plate, thick padded straps, MOLLE rows and four
    // utility pouches. More layered and robust than the police carrier at the same footprint.
    milvest: (J, cap, shirt, vc) => {
      const dk = vc.map(v => v * 0.68), tan = [150, 128, 86], lt = vc.map(v => Math.min(255, v * 1.5 + 18));
      cap([J.neck[0] + 0.06, 0, J.neck[2] - 0.02], [J.pel[0] + 0.06, 0, J.pel[2] + 0.1], 0.15, vc, { plate: true });
      const mid = lerp3(J.pel, J.neck, 0.55);
      cap([mid[0] + 0.05, -0.16, mid[2] - 0.02], [mid[0] + 0.05, -0.16, mid[2] + 0.17], 0.085, dk); // side panels
      cap([mid[0] + 0.05, 0.16, mid[2] - 0.02], [mid[0] + 0.05, 0.16, mid[2] + 0.17], 0.085, dk);
      cap([J.shL[0] + 0.03, -0.15, J.shL[2]], [J.shL[0] + 0.06, -0.02, J.shL[2] + 0.03], 0.09, vc); // padded shoulders
      cap([J.shR[0] + 0.03, 0.15, J.shR[2]], [J.shR[0] + 0.06, 0.02, J.shR[2] + 0.03], 0.09, vc);
      for (const y of [-0.09, -0.02, 0.05]) cap([J.pel[0] + 0.17, y, J.pel[2] + 0.11], [J.pel[0] + 0.17, y, J.neck[2] - 0.12], 0.012, tan); // MOLLE
      for (const y of [-0.11, 0.11]) for (const z of [J.pel[2] + 0.16, J.pel[2] + 0.26]) cap([J.pel[0] + 0.2, y, z], [J.pel[0] + 0.2, y, z + 0.06], 0.038, dk); // pouches
      cap([J.pel[0] + 0.11, -0.17, J.pel[2] + 0.02], [J.pel[0] + 0.11, 0.17, J.pel[2] + 0.02], 0.06, lt); // waist belt
    },
    // High-visibility warehouse vest: bright yellow/orange tabard with silver reflective bands.
    // It sits over the shirt like a real hi-vis vest, not rigid body armour.
    hivisvest: (J, cap, shirt, vc) => {
      const bright = vc, refl = [210, 214, 208];
      cap([J.neck[0] + 0.03, 0, J.neck[2] - 0.02], [J.pel[0] + 0.03, 0, J.pel[2] + 0.08], 0.12, bright, { plate: true });
      const mid = lerp3(J.pel, J.neck, 0.5);
      cap([mid[0] + 0.03, -0.14, mid[2] - 0.02], [mid[0] + 0.03, -0.14, mid[2] + 0.14], 0.065, bright); // side panels
      cap([mid[0] + 0.03, 0.14, mid[2] - 0.02], [mid[0] + 0.03, 0.14, mid[2] + 0.14], 0.065, bright);
      cap([J.shL[0] + 0.02, -0.13, J.shL[2]], [J.shL[0] + 0.04, -0.03, J.shL[2] + 0.03], 0.08, bright); // shoulder straps
      cap([J.shR[0] + 0.02, 0.13, J.shR[2]], [J.shR[0] + 0.04, 0.03, J.shR[2] + 0.03], 0.08, bright);
      // two reflective horizontal bands across the chest and belly
      for (const t of [0.38, 0.72]) {
        const p = lerp3(J.pel, J.neck, t);
        cap([p[0] + 0.05, -0.15, p[2] + 0.0], [p[0] + 0.05, 0.15, p[2] + 0.0], 0.022, refl);
      }
    }
  };

  // headwear drawn inside drawHead(): dome + extras per item, all relative to the head
  // joint (hp) and head radius (hr). entries receive (x, spec, hp, ht, hr, rgb, pr, J)
  const HEADWEAR_FIGS = {
    // riot control helmet: navy dome over the ears, clear visor over the face and a chin bar.
    // pr() returns the projected depth in .d, so the visor only draws when the face is toward
    // the camera; otherwise it would shine through the back of the dome.
    helmet: (x, spec, hp, ht, hr, rgb, pr, J) => {
      x.fillStyle = rgb(spec.hat, 0.92); x.beginPath(); x.arc(hp.x, hp.y - 1, hr * 1.06, Math.PI * 0.95, Math.PI * 2.06); x.lineTo(ht.x + hr * 1.06, hp.y + hr * 0.42); x.closePath(); x.fill();
      x.strokeStyle = rgb(spec.hat, 1.3); x.lineWidth = 2.2; x.beginPath(); x.arc(hp.x, hp.y - 1, hr * 1.02, Math.PI * 0.98, Math.PI * 2.02); x.stroke();
      const fv = pr([1, 0, 0]).d;
      if (fv > 0.02) {
        const P = (dx, dy, dz) => pr([J.head[0] + dx, J.head[1] + dy, J.head[2] + dz]);
        const tl = P(0.1, -0.09, 0.05), tr = P(0.1, 0.09, 0.05), br = P(0.095, 0.085, -0.035), bl = P(0.095, -0.085, -0.035);
        x.globalAlpha = Math.min(1, fv * 2.2);
        x.beginPath(); x.moveTo(tl.x, tl.y); x.lineTo(tr.x, tr.y); x.lineTo(br.x, br.y); x.lineTo(bl.x, bl.y); x.closePath();
        x.fillStyle = 'rgba(22, 36, 58, 0.66)'; x.fill();
        x.strokeStyle = 'rgba(158, 196, 226, 0.8)'; x.lineWidth = 1.6; x.stroke();
        x.strokeStyle = 'rgba(224, 242, 255, 0.55)'; x.lineWidth = 1.2;
        x.beginPath(); x.moveTo(tl.x + (tr.x - tl.x) * 0.2, tl.y + (tr.y - tl.y) * 0.2); x.lineTo(bl.x + (br.x - bl.x) * 0.42, bl.y + (br.y - bl.y) * 0.42); x.stroke();
        x.strokeStyle = rgb(spec.hat, 1.15); x.lineWidth = 2.6;
        x.beginPath(); x.moveTo(bl.x, bl.y); x.lineTo(br.x, br.y); x.stroke();
        x.globalAlpha = 1;
      }
      x.strokeStyle = 'rgba(20,26,38,0.65)'; x.lineWidth = 1.4; x.beginPath(); x.moveTo(hp.x - hr * 0.75, hp.y + hr * 0.45); x.lineTo(hp.x - hr * 0.55, hp.y + hr * 0.95); x.stroke();
    },
    // military high-cut helmet: slimmer olive shell, side rails and a front equipment mount.
    // No visor - the open face is the difference from the riot helmet.
    milhelmet: (x, spec, hp, ht, hr, rgb, pr, J) => {
      x.fillStyle = rgb(spec.hat, 1); x.beginPath(); x.arc(hp.x, hp.y - 1, hr * 1.04, Math.PI * 0.92, Math.PI * 2.08); x.lineTo(ht.x + hr * 0.98, hp.y + hr * 0.2); x.lineTo(ht.x - hr * 0.98, hp.y + hr * 0.2); x.closePath(); x.fill();
      x.strokeStyle = rgb(spec.hat, 1.45); x.lineWidth = 2; x.beginPath(); x.arc(hp.x, hp.y - 1, hr, Math.PI * 0.96, Math.PI * 2.04); x.stroke();
      const P = (dx, dy, dz) => pr([J.head[0] + dx, J.head[1] + dy, J.head[2] + dz]);
      x.strokeStyle = 'rgba(28,34,22,0.85)'; x.lineWidth = 2.2;
      for (const side of [-1, 1]) { // side accessory rails
        const a = P(0.02, side * 0.13, 0.02), b = P(0.02, side * 0.13, -0.08);
        x.beginPath(); x.moveTo(a.x, a.y); x.lineTo(b.x, b.y); x.stroke();
      }
      const fv = pr([1, 0, 0]).d;
      if (fv > 0.02) { // front NVG bracket
        const m = P(0.115, 0, 0.045), n = P(0.115, 0, -0.02);
        x.globalAlpha = Math.min(1, fv * 2.2);
        x.strokeStyle = 'rgba(190,180,140,0.9)'; x.lineWidth = 2.4;
        x.beginPath(); x.moveTo(m.x, m.y); x.lineTo(n.x, n.y); x.stroke();
        x.fillStyle = 'rgba(30,36,24,0.9)'; x.beginPath(); x.arc(m.x, m.y, 2.2, 0, 7); x.fill();
        x.globalAlpha = 1;
      }
      x.strokeStyle = 'rgba(24,28,20,0.7)'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(hp.x - hr * 0.7, hp.y + hr * 0.45); x.lineTo(hp.x - hr * 0.5, hp.y + hr * 0.95); x.stroke();
    },
    // cap: rounded crown that follows the skull + a forward visor + top button.
    cap: (x, spec, hp, ht, hr, rgb, pr, J) => {
      // A near-circular dome (like the helmet shell, only softer) keeps the natural head shape
      // instead of the tall pointed cone an over-stretched ellipse produced.
      // The band sits ABOVE the brows and the visor no longer droops onto the eyes: the old
      // forward projection put its front edge at +0.49 hr, right across the eye line.
      // The crown is now a rounded square rather than a dome: flat top, upright sides.
      const base = hp.y + hr * 0.10, r = hr * 1.04, cy = hp.y - 1 - hr * 0.04;
      const top = cy - r, rad = hr * 0.45;
      // Visor: a short rounded brim projecting from the brow. It is painted BEFORE the crown so
      // the crown's silhouette occludes its root: only the part that really sticks out past the
      // hat shows. Drawn on top, the brim's far corner poked over the rounded crown corner and
      // read as a spike at the near-profile headings. It still fades out when the character is
      // fully seen from behind, where the brim is on the far side of the head.
      const fv = pr([1, 0, 0]).d, vis = Math.max(0, Math.min(1, (fv + 0.55) / 0.55));
      if (vis > 0.02) {
        const P = (dx, dy, dz) => pr([J.head[0] + dx, J.head[1] + dy, J.head[2] + dz]);
        const bl = P(0.07, -0.085, 0.025), br = P(0.07, 0.085, 0.025);
        // The tip is narrower than the root and rounded: a full-width far edge turned into a
        // long thin spike when seen almost edge-on. The rounded tip keeps a small brim visible.
        const tl = P(0.19, -0.07, 0.07), tr = P(0.19, 0.07, 0.07), tc = P(0.205, 0, 0.072);
        x.globalAlpha = vis;
        // shaded underside
        x.fillStyle = rgb(spec.hat, 0.74); x.beginPath();
        x.moveTo(bl.x, bl.y); x.lineTo(br.x, br.y); x.lineTo(tr.x, tr.y + 0.5);
        x.quadraticCurveTo(tc.x, tc.y + 0.5, tl.x, tl.y + 0.5); x.closePath(); x.fill();
        // top of the brim with a gently curved front edge
        x.fillStyle = rgb(spec.hat, 1.05); x.beginPath();
        x.moveTo(bl.x, bl.y); x.lineTo(br.x, br.y); x.lineTo(tr.x, tr.y);
        x.quadraticCurveTo(tc.x, tc.y, tl.x, tl.y); x.closePath(); x.fill();
        x.strokeStyle = rgb(spec.hat, 1.35); x.lineWidth = 1.2;
        x.beginPath(); x.moveTo(tr.x, tr.y); x.quadraticCurveTo(tc.x, tc.y, tl.x, tl.y); x.stroke();
        x.globalAlpha = 1;
      }
      const panel = x.createLinearGradient(hp.x - r, top, hp.x + r, base);
      panel.addColorStop(0, rgb(spec.hat, 1.55)); panel.addColorStop(.52, rgb(spec.hat, 1)); panel.addColorStop(1, rgb(spec.hat, .56));
      x.fillStyle = panel; x.beginPath();
      x.moveTo(hp.x - r, base);
      x.lineTo(hp.x - r, top + rad);
      x.quadraticCurveTo(hp.x - r, top, hp.x - r + rad, top);
      x.lineTo(hp.x + r - rad, top);
      x.quadraticCurveTo(hp.x + r, top, hp.x + r, top + rad);
      x.lineTo(hp.x + r, base);
      x.closePath(); x.fill();
      // six soft panel seams and the sweatband give the cap its own identity
      x.strokeStyle = rgb(spec.hat, 0.72); x.lineWidth = 1;
      for (const k of [-0.55, -0.2, 0.2, 0.55]) {
        x.beginPath(); x.moveTo(hp.x + k * hr, cy - r + 1); x.lineTo(hp.x + k * r, base); x.stroke();
      }
      x.strokeStyle = rgb(spec.hat, 0.66); x.lineWidth = 2.4;
      x.beginPath(); x.ellipse(hp.x, base - hr * 0.05, r * 0.96, hr * 0.22, 0, Math.PI, 2 * Math.PI); x.stroke();
      x.fillStyle = rgb(spec.hat, 1.3); x.beginPath(); x.arc(hp.x, cy - r + 1, 1.4, 0, 7); x.fill();
      if (fv > .25) {
        const px = hp.x + pr([.1, 0, 0]).x;
        x.fillStyle = '#e8d9af'; x.fillRect(px - 1.9, base - 4.7, 3.8, 2.7);
        x.fillStyle = '#814331'; x.fillRect(px - 1, base - 3.9, 2, 1);
      }
    },
    // surgical cap: low soft cloth dome, no visor, gathered at the back with short ties.
    // Unlike the beanie there are no knitting ribs or folded cuff - it reads as scrub wear.
    surgicalcap: (x, spec, hp, ht, hr, rgb, pr, J) => {
      const dk = spec.hat.map(v => v * 0.76), lt = spec.hat.map(v => Math.min(255, v * 1.15));
      const base = hp.y + hr * 0.06, r = hr * 1.04;
      // Low, soft dome with a straight lower edge above the brows: no visor, no drooping front.
      x.fillStyle = rgb(spec.hat, 1); x.beginPath();
      x.moveTo(hp.x - r, base);
      x.quadraticCurveTo(hp.x - r * 0.95, hp.y - r * 0.95, hp.x, hp.y - r * 0.9);
      x.quadraticCurveTo(hp.x + r * 0.95, hp.y - r * 0.95, hp.x + r, base);
      x.closePath(); x.fill();
      x.strokeStyle = rgb(lt, 1); x.lineWidth = 1.2;
      x.beginPath(); x.moveTo(hp.x - r * 0.7, hp.y - r * 0.68);
      x.quadraticCurveTo(hp.x, hp.y - r * 0.98, hp.x + r * 0.7, hp.y - r * 0.68); x.stroke();
      // The cloth is gathered and tied at the back, so folds and tails only show from behind.
      const fv = pr([1, 0, 0]).d, vis = Math.max(0, Math.min(1, (-fv + 0.55) / 0.55));
      if (vis > 0.02) {
        const P = (dx, dy, dz) => pr([J.head[0] + dx, J.head[1] + dy, J.head[2] + dz]);
        x.globalAlpha = vis; x.strokeStyle = rgb(dk, 1); x.lineWidth = 1.1;
        for (const [dx, dy] of [[-0.02, -0.055], [-0.05, 0], [-0.02, 0.055]]) {
          const a = P(dx, dy, 0.05), b = P(-0.12, dy * 1.5, 0.02);
          x.beginPath(); x.moveTo(a.x, a.y); x.quadraticCurveTo((a.x + b.x) / 2, (a.y + b.y) / 2 - 1, b.x, b.y); x.stroke();
        }
        const knot = P(-0.13, 0, 0.025), t1 = P(-0.2, -0.05, -0.01), t2 = P(-0.2, 0.05, -0.01);
        x.fillStyle = rgb(spec.hat, 1); x.beginPath(); x.arc(knot.x, knot.y - 0.5, 1.6, 0, 7); x.fill();
        x.strokeStyle = rgb(dk, 1); x.lineWidth = 1.4;
        x.beginPath(); x.moveTo(knot.x, knot.y); x.lineTo(t1.x, t1.y);
        x.moveTo(knot.x, knot.y); x.lineTo(t2.x, t2.y); x.stroke();
        x.globalAlpha = 1;
      }
    },
    // hard hat: glossy yellow safety helmet with a rounded dome, front peak and a ridge.
    hardhat: (x, spec, hp, ht, hr, rgb, pr, J) => {
      const dk = spec.hat.map(v => v * 0.7), lt = spec.hat.map(v => Math.min(255, v * 1.22));
      const base = hp.y + hr * 0.02, r = hr * 1.06;
      // dome
      x.fillStyle = rgb(spec.hat, 1); x.beginPath();
      x.moveTo(hp.x - r, base);
      x.quadraticCurveTo(hp.x - r, hp.y - r * 1.02, hp.x, hp.y - r * 1.02);
      x.quadraticCurveTo(hp.x + r, hp.y - r * 1.02, hp.x + r, base);
      x.closePath(); x.fill();
      // crown ridge and highlight
      x.strokeStyle = rgb(lt, 1); x.lineWidth = 2;
      x.beginPath(); x.moveTo(hp.x, hp.y - r * 0.98); x.quadraticCurveTo(hp.x + r * 0.1, hp.y - r * 0.5, hp.x + r * 0.06, base); x.stroke();
      // brim/peak toward the front (+x), only when the face is toward the camera
      const fv = pr([1, 0, 0]).d;
      if (fv > 0.02) {
        const P = (dx, dy, dz) => pr([J.head[0] + dx, J.head[1] + dy, J.head[2] + dz]);
        const a = P(0.05, -0.08, 0.09), b = P(0.11, -0.08, 0.09), c = P(0.11, 0.08, 0.09), d = P(0.05, 0.08, 0.09);
        x.globalAlpha = Math.min(1, fv * 2);
        x.fillStyle = rgb(dk, 1); x.beginPath(); x.moveTo(a.x, a.y); x.lineTo(b.x, b.y); x.lineTo(c.x, c.y); x.lineTo(d.x, d.y); x.closePath(); x.fill();
        x.strokeStyle = rgb(lt, 1); x.lineWidth = 1.4; x.stroke();
        x.globalAlpha = 1;
      }
      // lower rim
      x.strokeStyle = rgb(dk, 1); x.lineWidth = 1.6;
      x.beginPath(); x.moveTo(hp.x - r, base); x.lineTo(hp.x + r, base); x.stroke();
    },
    // beanie: knitted wool hat - soft round crown, vertical ribs and a folded cuff, no visor.
    beanie: (x, spec, hp, ht, hr, rgb) => {
      const dk = [spec.hat[0] * 0.72, spec.hat[1] * 0.72, spec.hat[2] * 0.72];
      const lt = [Math.min(255, spec.hat[0] * 1.22), Math.min(255, spec.hat[1] * 1.22), Math.min(255, spec.hat[2] * 1.22)];
      const base = hp.y + hr * 0.20, r = hr * 1.09;
      x.fillStyle = rgb(spec.hat, 1); x.beginPath();
      x.arc(hp.x, hp.y - 1, r, Math.PI, 2 * Math.PI);
      x.lineTo(hp.x + r, base); x.lineTo(hp.x - r, base); x.closePath(); x.fill();
      x.save(); x.clip();
      // knitting ribs follow the dome
      x.strokeStyle = rgb(dk, 1); x.lineWidth = 1;
      for (const k of [-0.62, -0.31, 0, 0.31, 0.62]) {
        x.beginPath(); x.moveTo(hp.x + k * hr, hp.y - 1 - r + 1); x.lineTo(hp.x + k * r, base); x.stroke();
      }
      x.restore();
      // folded ribbed cuff
      x.strokeStyle = rgb(dk, 1); x.lineWidth = 3.4;
      x.beginPath(); x.ellipse(hp.x, base - hr * 0.14, r * 0.98, hr * 0.3, 0, Math.PI, 2 * Math.PI); x.stroke();
      x.strokeStyle = rgb(lt, 1); x.lineWidth = 1;
      for (let i = -3; i <= 3; i++) {
        x.beginPath(); x.moveTo(hp.x + i * hr * 0.27, base - hr * 0.36); x.lineTo(hp.x + i * hr * 0.27, base + hr * 0.02); x.stroke();
      }
      x.fillStyle = '#c69356'; x.fillRect(hp.x + r * .34, base - 2.8, 2.6, 2.8);
      x.fillStyle = '#513527'; x.fillRect(hp.x + r * .34 + .5, base - 2, 1.6, .9);
    },
    // bucket hat: soft cotton crown with a wide, drooping all-round brim. No visor - the
    // continuous brim is what separates it from the cap from every heading.
    buckethat: (x, spec, hp, ht, hr, rgb) => {
      // A bucket hat is a short, slightly tapered crown over a wide drooping brim. The crown
      // is NOT a half circle: a full dome read as a bowler from the front. The top is narrower
      // than the base and only softly rounded, while the brim is wider than the cap's visor.
      // Height matters: the brim used to sit at eye level (+0.46 hr) and made the hat look
      // pulled down over the face. The rim now stops just above the eyes, like the helmets.
      const base = hp.y + hr * 0.02, r = hr * 1.02;
      const top = hp.y - hr * 1.06, tw = r * 0.78;
      const by = hp.y - hr * 0.06, bw = hr * 1.62, bh = hr * 0.33;
      // brim first; the crown covers its back edge, leaving a drooping rim around the head
      x.fillStyle = rgb(spec.hat, 0.84);
      x.beginPath(); x.ellipse(hp.x, by, bw, bh, 0, 0, 7); x.fill();
      // crown: tapered sides and a shallow rounded top
      x.fillStyle = rgb(spec.hat, 1);
      x.beginPath();
      x.moveTo(hp.x - r, base);
      x.quadraticCurveTo(hp.x - r * 0.96, top + hr * 0.3, hp.x - tw, top + hr * 0.02);
      x.quadraticCurveTo(hp.x, top - hr * 0.14, hp.x + tw, top + hr * 0.02);
      x.quadraticCurveTo(hp.x + r * 0.96, top + hr * 0.3, hp.x + r, base);
      x.closePath(); x.fill();
      // crown band just above the brim
      for (const side of [-1, 1]) {
        x.fillStyle = '#c1ab79'; x.beginPath(); x.arc(hp.x + side * r * .54, top + hr * .47, .9, 0, 7); x.fill();
        x.fillStyle = '#29281e'; x.beginPath(); x.arc(hp.x + side * r * .54, top + hr * .47, .5, 0, 7); x.fill();
      }
      x.strokeStyle = rgb(spec.hat, 0.7); x.lineWidth = 2;
      x.beginPath(); x.ellipse(hp.x, base - hr * 0.02, r * 0.99, hr * 0.16, 0, 0, Math.PI); x.stroke();
      // brim stitching follows the droop, with a lighter front edge
      x.strokeStyle = rgb(spec.hat, 0.7); x.lineWidth = 1;
      x.beginPath(); x.ellipse(hp.x, by + hr * 0.04, bw * 0.82, bh * 0.72, 0, 0.16, Math.PI - 0.16); x.stroke();
      x.beginPath(); x.ellipse(hp.x, by + hr * 0.04, bw * 0.62, bh * 0.5, 0, 0.16, Math.PI - 0.16); x.stroke();
      x.strokeStyle = rgb(spec.hat, 1.22); x.lineWidth = 1;
      x.beginPath(); x.ellipse(hp.x, by + hr * 0.04, bw * 0.97, bh * 0.9, 0, 0.18, Math.PI - 0.18); x.stroke();
      // soft crease across the crown top
      x.strokeStyle = rgb(spec.hat, 0.8); x.lineWidth = 1;
      x.beginPath(); x.ellipse(hp.x, top + hr * 0.14, r * 0.36, hr * 0.12, 0, 0, Math.PI); x.stroke();
    },
    // Santa hat: long drooping red felt cone with a white fur brim and a pom-pom at the tip.
    santahat: (x, spec, hp, ht, hr, rgb, pr) => {
      const f = pr([1, 0, 0]), side = f.x / SC;
      x.save(); x.translate(hp.x, hp.y); x.scale(hr, hr);
      const oval = (a, b, w, h, color) => {
        x.fillStyle = color; x.beginPath(); x.ellipse(a, b, w, h, 0, 0, 7); x.fill();
      };
      if (f.d > -.05) {
        const chin = side * .88, y = .49 + f.d * .42;
        oval(chin, y + .33, .71, .78, '#c7c4c0');
        oval(chin + .1 * side, y + .28, .62, .68, '#fff8e6');
        for (const s of [-1, 1]) oval(chin + s * .36, y, .43, .22, '#fffef5');
        oval(chin, y - .12, .23, .17, '#e99a76');
      }
      // The folded crown trails behind the head; leave the eyes below the brim.
      const tip = -1.4 * side - .94 * f.d;
      const felt = x.createLinearGradient(-1, -1.5, 1, 0);
      felt.addColorStop(0, rgb(spec.hat, 1.32)); felt.addColorStop(1, rgb(spec.hat, .65));
      x.fillStyle = felt; x.strokeStyle = '#39131c'; x.lineWidth = .16;
      x.beginPath(); x.moveTo(-1.06, -.24);
      x.bezierCurveTo(-1, -1.46, -.38, -1.92, tip * .5, -1.83);
      x.bezierCurveTo(.45, -1.81, 1, -1.32, 1.06, -.24);
      x.closePath(); x.stroke(); x.fill();
      x.beginPath(); x.moveTo(tip * .5, -1.64);
      x.quadraticCurveTo(tip, -1.65, tip, -1);
      x.lineWidth = .48; x.strokeStyle = rgb(spec.hat, .91); x.stroke();
      oval(0, -.25, 1.23, .38, '#bdbdc2');
      oval(0, -.36, 1.21, .31, '#fff9e9');
      oval(tip, -.99, .44, .44, '#c8c4bc');
      oval(tip - .05, -1.07, .37, .37, '#fffef6');
      x.restore();
    }
  };

  // legs clothing: each entry draws the legs from the real hip/knee/foot joints.
  // shorts keep the shins bare; trousers/cargo cover them to the ankle; cargo adds
  // visible side pockets. entries receive (J, cap, pr, skin, col)
  const LEGS_FIGS = {
    // bare: no trouser item equipped, so the whole leg is skin. Without this entry the
    // fallback below is shorts, which painted a blue-grey garment on an undressed player.
    bare: (J, cap, pr, skin, col, legR) => {
      cap(J.hipL, J.kneeL, legR, skin); cap(J.kneeL, J.footL, 0.07, skin);
      cap(J.hipR, J.kneeR, legR, skin); cap(J.kneeR, J.footR, 0.07, skin);
    },
    // shorts: light beige/khaki, thigh-length with a rolled cuff; shins and feet stay bare skin
    shorts: (J, cap, pr, skin, col, legR) => {
      const hemL = lerp3(J.hipL, J.kneeL, 0.62), hemR = lerp3(J.hipR, J.kneeR, 0.62);
      cap(J.hipL, hemL, legR * 1.08, col); cap(J.hipR, hemR, legR * 1.08, col);
      // rolled cuff: a slightly lighter, wider band at the hem
      const cuff = [col[0] * 1.12, col[1] * 1.12, col[2] * 1.12];
      cap(lerp3(J.hipL, J.kneeL, 0.55), hemL, legR * 1.02, cuff, {soft:true});
      cap(lerp3(J.hipR, J.kneeR, 0.55), hemR, legR * 1.02, cuff, {soft:true});
      // Bare skin must follow the knee bend. A single hem->ankle capsule cuts straight across
      // the folded knee in a crouch, so the leg looked detached from the boot below it.
      cap(hemL, J.kneeL, 0.068, skin); cap(J.kneeL, J.footL, 0.068, skin);
      cap(hemR, J.kneeR, 0.068, skin); cap(J.kneeR, J.footR, 0.068, skin);
    },
    // trousers: grey, slim tapered legs to the ankle with a pressed centre crease
    trousers: (J, cap, pr, skin, col, legR) => {
      cap(J.hipL, J.kneeL, legR * 0.94, col); cap(J.kneeL, J.footL, 0.066, col);
      cap(J.hipR, J.kneeR, legR * 0.94, col); cap(J.kneeR, J.footR, 0.066, col);
      // pressed crease: a thin light line down the front of each leg, both segments.
      // depth stays below footwear (boot shaft is +0.03) so boots cover the shin part
      const crease = [col[0] * 1.18, col[1] * 1.18, col[2] * 1.18];
      cap(J.hipL, J.kneeL, 0.012, crease, { d: (pr(J.hipL).d + pr(J.kneeL).d) / 2 + 0.012 });
      cap(J.kneeL, J.footL, 0.012, crease, { d: (pr(J.kneeL).d + pr(J.footL).d) / 2 + 0.012 });
      cap(J.hipR, J.kneeR, 0.012, crease, { d: (pr(J.hipR).d + pr(J.kneeR).d) / 2 + 0.012 });
      cap(J.kneeR, J.footR, 0.012, crease, { d: (pr(J.kneeR).d + pr(J.footR).d) / 2 + 0.012 });
    },
    // scrub pants: plain loose surgical green cloth with a soft elastic waist - no dark seam lines,
    // which would read as a shadow stripe down a blue leg.
    scrubpants: (J, cap, pr, skin, col, legR) => {
      cap(J.hipL, J.kneeL, legR * 0.96, col); cap(J.kneeL, J.footL, 0.068, col);
      cap(J.hipR, J.kneeR, legR * 0.96, col); cap(J.kneeR, J.footR, 0.068, col);
      const waist = col.map(v => v * 0.92);
      cap([J.pel[0] + 0.005, 0, J.pel[2]], [J.pel[0] + 0.005, 0, J.pel[2] - 0.03], 0.055, waist); // elastic waist
    },
    // hospital night trousers: loose pale cotton like the gown, long to the ankle with a torn
    // ragged hem, no pockets - the patient's own nightclothes.
    pajampants: (J, cap, pr, skin, col, legR) => {
      cap(J.hipL, J.kneeL, legR * 0.96, col); cap(J.kneeL, J.footL, 0.068, col);
      cap(J.hipR, J.kneeR, legR * 0.96, col); cap(J.kneeR, J.footR, 0.068, col);
      const hemL = lerp3(J.hipL, J.kneeL, 0.88), hemR = lerp3(J.hipR, J.kneeR, 0.88);
      const hemC = [col[0] * 0.62, col[1] * 0.62, col[2] * 0.62];
      cap(hemL, J.kneeL, 0.072, hemC); cap(hemR, J.kneeR, 0.072, hemC);
      const waist = col.map(v => v * 0.9);
      cap([J.pel[0] + 0.005, 0, J.pel[2]], [J.pel[0] + 0.005, 0, J.pel[2] - 0.03], 0.055, waist); // elastic waist
    },
    // figure-only clerical trousers: plain black, no crease - the cassock hangs over them.
    cassockpants: (J, cap, pr, skin, col, legR) => {
      cap(J.hipL, J.kneeL, legR * 0.94, col); cap(J.kneeL, J.footL, 0.066, col);
      cap(J.hipR, J.kneeR, legR * 0.94, col); cap(J.kneeR, J.footR, 0.066, col);
    },

    // jeans: denim blue, baggy thick legs to the ankle with a rolled cuff
    jeans: (J, cap, pr, skin, col, legR) => {
      cap(J.hipL, J.kneeL, legR * 1.12, col, { denim:pr([0,-1,0]) });
      cap(J.hipR, J.kneeR, legR * 1.12, col, { denim:pr([0,1,0]) });
      cap(J.kneeL, J.footL, 0.078, col);
      cap(J.kneeR, J.footR, 0.078, col);
      // Cuff: a darker rolled band that stops short of the ankle. A wide band ending at the ankle
      // used to hang below low shoes (casual shoes / sneakers) and show through them at headings
      // where the leg points away from the camera: the denim read as drawn under the footwear.
      // Keep the band inside the tucked hem so the shoe always covers the bottom of the leg.
      const cuff = [col[0] * 0.82, col[1] * 0.82, col[2] * 0.82];
      cap(lerp3(J.kneeL, J.footL, 0.7), lerp3(J.kneeL, J.footL, 0.9), 0.086, cuff);
      cap(lerp3(J.kneeR, J.footR, 0.7), lerp3(J.kneeR, J.footR, 0.9), 0.086, cuff);
    },
    // tracksuit pants: full-length, slimmer with a light side stripe that follows each leg bone
    tracksuit: (J, cap, pr, skin, col, legR) => {
      cap(J.hipL, J.kneeL, legR * 0.92, col); cap(J.kneeL, J.footL, 0.065, col);
      cap(J.hipR, J.kneeR, legR * 0.92, col); cap(J.kneeR, J.footR, 0.065, col);
      const lite = [col[0] * 1.5 + 40, col[1] * 1.5 + 40, col[2] * 1.5 + 40];
      // stripe drawn per bone segment so it bends with the knee and keeps correct depth.
      // depth stays below footwear (boot shaft is +0.03) so boots cover the shin part
      cap(J.hipL, J.kneeL, 0.018, lite, { d: (pr(J.hipL).d + pr(J.kneeL).d) / 2 + 0.012 });
      cap(J.kneeL, J.footL, 0.018, lite, { d: (pr(J.kneeL).d + pr(J.footL).d) / 2 + 0.012 });
      cap(J.hipR, J.kneeR, 0.018, lite, { d: (pr(J.hipR).d + pr(J.kneeR).d) / 2 + 0.012 });
      cap(J.kneeR, J.footR, 0.018, lite, { d: (pr(J.kneeR).d + pr(J.footR).d) / 2 + 0.012 });
    },
    // cargo pants: full-length + pocket patches on both thighs
    cargopants: (J, cap, pr, skin, col, legR) => {
      cap(J.hipL, J.kneeL, legR, col); cap(J.kneeL, J.footL, 0.075, col);
      cap(J.hipR, J.kneeR, legR, col); cap(J.kneeR, J.footR, 0.075, col);
      const dk = col.map(v => v * 0.75);
      const pL = lerp3(J.hipL, J.kneeL, 0.45), pL2 = lerp3(J.hipL, J.kneeL, 0.62);
      const pR = lerp3(J.hipR, J.kneeR, 0.45), pR2 = lerp3(J.hipR, J.kneeR, 0.62);
      cap([pL[0] + 0.02, pL[1] - 0.06, pL[2]], [pL2[0] + 0.02, pL2[1] - 0.06, pL2[2]], 0.045, dk);
      cap([pR[0] + 0.02, pR[1] + 0.06, pR[2]], [pR2[0] + 0.02, pR2[1] + 0.06, pR2[2]], 0.045, dk);
    },
    // police duty trousers: navy, pressed creases, reinforced knees, cargo thigh pockets
    policepants: (J, cap, pr, skin, col, legR) => {
      cap(J.hipL, J.kneeL, legR, col); cap(J.kneeL, J.footL, 0.078, col);
      cap(J.hipR, J.kneeR, legR, col); cap(J.kneeR, J.footR, 0.078, col);
      const dk = col.map(v => v * 0.72), lt = col.map(v => Math.min(255, v * 1.3 + 18));
      // creases sit just in front of the leg but below the boot shaft
      cap(J.hipL, J.kneeL, 0.012, lt, { d: (pr(J.hipL).d + pr(J.kneeL).d) / 2 + 0.012 });
      cap(J.kneeL, J.footL, 0.012, lt, { d: (pr(J.kneeL).d + pr(J.footL).d) / 2 + 0.012 });
      cap(J.hipR, J.kneeR, 0.012, lt, { d: (pr(J.hipR).d + pr(J.kneeR).d) / 2 + 0.012 });
      cap(J.kneeR, J.footR, 0.012, lt, { d: (pr(J.kneeR).d + pr(J.footR).d) / 2 + 0.012 });
      const kL = lerp3(J.kneeL, J.footL, 0.16), kL2 = lerp3(J.kneeL, J.footL, 0.34);
      const kR = lerp3(J.kneeR, J.footR, 0.16), kR2 = lerp3(J.kneeR, J.footR, 0.34);
      cap([kL[0] + 0.02, kL[1], kL[2]], [kL2[0] + 0.02, kL2[1], kL2[2]], 0.085, dk); // knee panels follow the shin
      cap([kR[0] + 0.02, kR[1], kR[2]], [kR2[0] + 0.02, kR2[1], kR2[2]], 0.085, dk);
      const pL = lerp3(J.hipL, J.kneeL, 0.45), pL2 = lerp3(J.hipL, J.kneeL, 0.63);
      const pR = lerp3(J.hipR, J.kneeR, 0.45), pR2 = lerp3(J.hipR, J.kneeR, 0.63);
      cap([pL[0] + 0.025, pL[1] - 0.06, pL[2]], [pL2[0] + 0.025, pL2[1] - 0.06, pL2[2]], 0.05, dk); // duty pockets
      cap([pR[0] + 0.025, pR[1] + 0.06, pR[2]], [pR2[0] + 0.025, pR2[1] + 0.06, pR2[2]], 0.05, dk);
    },
    // prisoner trousers: plain orange cotton, full length, with a soft elastic waist and no
    // pockets, stripes or knee panels - the cheapest legwear in the game.
    prisonerpants: (J, cap, pr, skin, col, legR) => {
      cap(J.hipL, J.kneeL, legR * 0.98, col); cap(J.kneeL, J.footL, 0.074, col);
      cap(J.hipR, J.kneeR, legR * 0.98, col); cap(J.kneeR, J.footR, 0.074, col);
      const waist = col.map(v => v * 0.8);
      cap([J.pel[0] + 0.005, 0, J.pel[2]], [J.pel[0] + 0.005, 0, J.pel[2] - 0.03], 0.055, waist); // elastic waist
    },
    // military camo trousers: olive base, two-tone camo patches, big knee pads and cargo pockets
    milpants: (J, cap, pr, skin, col, legR) => {
      cap(J.hipL, J.kneeL, legR, col); cap(J.kneeL, J.footL, 0.078, col);
      cap(J.hipR, J.kneeR, legR, col); cap(J.kneeR, J.footR, 0.078, col);
      const dk = col.map(v => v * 0.62), tan = col.map((v, i) => Math.min(255, v * 1.2 + [20, 16, 6][i]));
      // camo patches follow each thigh segment so they bend with the leg
      for (const [hip, knee] of [[J.hipL, J.kneeL], [J.hipR, J.kneeR]]) {
        for (const [t, side, c] of [[0.25, -0.05, dk], [0.55, 0.06, tan], [0.78, -0.03, dk]]) {
          const a = lerp3(hip, knee, t), b = lerp3(hip, knee, Math.min(1, t + 0.16));
          cap([a[0] + 0.03, a[1] + side, a[2]], [b[0] + 0.03, b[1] + side, b[2]], 0.035, c);
        }
      }
      const kL = lerp3(J.kneeL, J.footL, 0.16), kL2 = lerp3(J.kneeL, J.footL, 0.34);
      const kR = lerp3(J.kneeR, J.footR, 0.16), kR2 = lerp3(J.kneeR, J.footR, 0.34);
      cap([kL[0] + 0.02, kL[1], kL[2]], [kL2[0] + 0.02, kL2[1], kL2[2]], 0.09, dk); // knee pads follow the shin
      cap([kR[0] + 0.02, kR[1], kR[2]], [kR2[0] + 0.02, kR2[1], kR2[2]], 0.09, dk);
      const pL = lerp3(J.hipL, J.kneeL, 0.45), pL2 = lerp3(J.hipL, J.kneeL, 0.63);
      const pR = lerp3(J.hipR, J.kneeR, 0.45), pR2 = lerp3(J.hipR, J.kneeR, 0.63);
      cap([pL[0] + 0.03, pL[1] - 0.06, pL[2]], [pL2[0] + 0.03, pL2[1] - 0.06, pL2[2]], 0.055, tan); // cargo pockets
      cap([pR[0] + 0.03, pR[1] + 0.06, pR[2]], [pR2[0] + 0.03, pR2[1] + 0.06, pR2[2]], 0.055, tan);
    },
    // Santa trousers: full-length red cloth, slightly fuller than ordinary pants.
    santapants: (J, cap, pr, skin, col, legR) => {
      cap(J.hipL, J.kneeL, legR * 1.04, col); cap(J.kneeL, J.footL, 0.075, col);
      cap(J.hipR, J.kneeR, legR * 1.04, col); cap(J.kneeR, J.footR, 0.075, col);
    }
  };
  // The cuff follows the shin, while the vamp reaches forward from the ankle.
  // Project the local forward axis to hide laces when looking at the heel.
  function bootUpper(cap,pr,knee,foot,rim,s,shoes,depth,radius,trim,rows) {
    const top=lerp3(knee,foot,rim), band=lerp3(top,foot,.14), ankle=lerp3(top,foot,.86);
    cap(top,ankle,radius*s,shoes,{d:depth});
    if (rows) cap(top,band,(radius+.006)*s,trim,{d:depth+.004});
    else trimBand(cap,pr,top,.096*s,.03*s,trim,depth+.012);
    const toe=add(foot,[.12*s,0,.035*s]);
    cap(ankle,toe,.057*s,shoes,{d:depth+.006});
    if (!rows || pr(toe).y<=pr(foot).y) return;
    if (rows===1) {
      cap(band,ankle,.024*s,shoes,{lace:true,d:depth+.012});
      return;
    }
    const lace=shoes.map(v=>Math.min(255,v*1.45+22));
    for (let i=0;i<rows;i++) {
      const p=lerp3(band,ankle,(i+.5)/rows);
      cap(add(p,[.035*s,-.034*s,0]),add(p,[.035*s,.034*s,0]),.009*s,lace,{d:depth+.014});
    }
  }
  // Footwear: shaft / laces / foot / heel / sole per item.
  const FOOTWEAR_FIGS = {
    barefoot: (J, cap, pr, skin, shoes, shin, sc) => {
      const s = sc === undefined ? 1 : sc;
      [[J.footL, shin && shin.L], [J.footR, shin && shin.R]].forEach(([ft, sd]) => {
        // A bare foot needs its own depth or the shin paints over it and the leg reads as a
        // stump going into the floor. Sit it on the floor just below the raised ankle joint.
        const d = Math.max(pr(ft).d, sd || -Infinity) + 0.05;
        cap([ft[0] - 0.035 * s, ft[1], ft[2] - 0.022], [ft[0] + 0.14 * s, ft[1], ft[2] - 0.022], 0.05 * s, skin, { d });
      });
    },
    // sneakers: padded grey canvas low-top with a laced instep, rubber toe cap and dark sole
    sneakers: (J, cap, pr, skin, shoes, shin, sc) => {
      const s = sc === undefined ? 1 : sc;
      [[J.footL, shin && shin.L], [J.footR, shin && shin.R]].forEach(([ft, sd]) => {
        const d = Math.max(pr(ft).d, sd || -Infinity) + 0.03;
        const heel = [ft[0] - 0.045 * s, ft[1], ft[2] + 0.035 * s], toe = [ft[0] + 0.13 * s, ft[1], ft[2] + 0.035 * s];
        cap(heel, toe, 0.047 * s, shoes, { d }); // padded upper
        const l0 = lerp3(heel, toe, 0.1), l1 = lerp3(heel, toe, 0.45);
        cap([l0[0], l0[1], l0[2] + 0.02 * s], [l1[0], l1[1], l1[2] + 0.02 * s], 0.034 * s, shoes.map(v => Math.min(255, v * 1.3)), { lace: true, d: d + 0.012 }); // laces
        const t0 = lerp3(heel, toe, 0.78);
        cap([t0[0], t0[1], t0[2] + 0.007 * s], [toe[0], toe[1], toe[2] + 0.007 * s], 0.044 * s, shoes.map(v => v * 0.68), { d: d + 0.01 }); // toe cap
        cap([heel[0], heel[1], ft[2] + 0.004 * s], [toe[0], toe[1], ft[2] + 0.004 * s], 0.043 * s, shoes.map(v => v * 0.5), { sole: true, d: d + 0.006 }); // dark rubber sole
      });
    },
    // casual shoes: low leather lace-up with eyelet rows, plain vamp and a thin dark sole
    casualshoes: (J, cap, pr, skin, shoes, shin, sc) => {
      const s = sc === undefined ? 1 : sc;
      [[J.footL, shin && shin.L], [J.footR, shin && shin.R]].forEach(([ft, sd]) => {
        const d = Math.max(pr(ft).d, sd || -Infinity) + 0.03;
        const heel = [ft[0] - 0.04 * s, ft[1], ft[2] + 0.032 * s], toe = [ft[0] + 0.13 * s, ft[1], ft[2] + 0.032 * s];
        cap(heel, toe, 0.046 * s, shoes, { d }); // leather upper
        const a = lerp3(heel, toe, 0.12), b = lerp3(heel, toe, 0.44);
        cap([a[0], a[1], a[2] + 0.018 * s], [b[0], b[1], b[2] + 0.018 * s], 0.016 * s, shoes.map(v => Math.min(255, v * 1.45)), { lace: true, d: d + 0.012 }); // laces
        for (const y of [-0.022, 0.022]) {
          const a2 = lerp3(heel, toe, 0.15), b2 = lerp3(heel, toe, 0.42);
          cap([a2[0], a2[1] + y * s, a2[2] + 0.014 * s], [b2[0], b2[1] + y * s, b2[2] + 0.014 * s], 0.006 * s, shoes.map(v => v * 0.45), { d: d + 0.018 }); // eyelet rows
        }
        cap([heel[0], heel[1], ft[2] + 0.004 * s], [toe[0], toe[1], ft[2] + 0.004 * s], 0.044 * s, shoes.map(v => v * 0.5), { sole: true, d: d + 0.006 }); // thin sole
      });
    },
    // figure-only clerical shoes: polished black Oxford, thin sole and a soft toe shine.
    clericalshoes: (J, cap, pr, skin, shoes, shin, sc) => {
      const s = sc === undefined ? 1 : sc;
      [[J.footL, shin && shin.L], [J.footR, shin && shin.R]].forEach(([ft, sd]) => {
        const d = Math.max(pr(ft).d, sd || -Infinity) + 0.03;
        const heel = [ft[0] - 0.04 * s, ft[1], ft[2] + 0.032 * s], toe = [ft[0] + 0.13 * s, ft[1], ft[2] + 0.032 * s];
        cap(heel, toe, 0.046 * s, shoes, { d });
        const shine = shoes.map(v => Math.min(255, v * 1.9 + 26));
        const a = lerp3(heel, toe, 0.56), b = lerp3(heel, toe, 0.82);
        cap([a[0], a[1], a[2] + 0.018 * s], [b[0], b[1], b[2] + 0.018 * s], 0.013 * s, shine, { lace: true, d: d + 0.012 });
        cap([heel[0], heel[1], ft[2] + 0.004 * s], [toe[0], toe[1], ft[2] + 0.004 * s], 0.044 * s, shoes.map(v => v * 0.5), { sole: true, d: d + 0.006 });
      });
    },

    // running shoes: slim silhouette, bright side stripe, dark heel counter and a white midsole
    runners: (J, cap, pr, skin, shoes, shin, sc) => {
      const s = sc === undefined ? 1 : sc;
      [[J.footL, shin && shin.L], [J.footR, shin && shin.R]].forEach(([ft, sd]) => {
        const d = Math.max(pr(ft).d, sd || -Infinity) + 0.03;
        const heel = [ft[0] - 0.045 * s, ft[1], ft[2] + 0.03 * s], toe = [ft[0] + 0.15 * s, ft[1], ft[2] + 0.03 * s];
        cap(heel, toe, 0.041 * s, shoes, { d }); // slim upper
        const a = lerp3(heel, toe, 0.18), b = lerp3(heel, toe, 0.85);
        for (const side of [-0.028, 0.028]) { // racing stripe on both sides, visible from any angle
          cap([a[0], a[1] + side * s, a[2] + 0.012 * s], [b[0], b[1] + side * s, b[2] + 0.012 * s], 0.012 * s, [230, 70, 50], { d: d + 0.018 });
        }
        const h0 = lerp3(heel, toe, 0.08), h1 = lerp3(heel, toe, 0.28);
        cap([h0[0], h0[1], h0[2] + 0.014 * s], [h1[0], h1[1], h1[2] + 0.014 * s], 0.04 * s, shoes.map(v => v * 0.55), { d: d + 0.016 }); // heel counter
        cap([heel[0], heel[1], ft[2] + 0.004 * s], [toe[0], toe[1], ft[2] + 0.004 * s], 0.045 * s, [255, 255, 250], { sole: true, d: d + 0.006 }); // white midsole
      });
    },
    // boots: shaft + laces + foot + heel + dark sole, both legs
    boots: (J, cap, pr, skin, shoes, shin, sc, rim) => {
      const s = sc === undefined ? 1 : sc;
      [[J.kneeL, J.footL, shin && shin.L], [J.kneeR, J.footR, shin && shin.R]].forEach(([kne, ft, sd]) => {
        const front = Math.max(pr(ft).d, pr(kne).d, sd || -Infinity) + 0.05;
        bootUpper(cap,pr,kne,ft,rim,s,shoes,front,.076,shoes.map(v=>v*.68),1);
        // foot: ankle to toe box as one piece, plus a heel block behind
        cap([ft[0] - 0.055 * s, ft[1], ft[2] + 0.025 * s], [ft[0] + 0.135 * s, ft[1], ft[2] + 0.025 * s], 0.05 * s, shoes, { d: front });
        cap([ft[0] - 0.06 * s, ft[1], ft[2] + 0.018 * s], [ft[0] - 0.025 * s, ft[1], ft[2] + 0.045 * s], 0.042 * s, [shoes[0] * 0.85, shoes[1] * 0.85, shoes[2] * 0.85], { d: front });
        // dark sole line under the whole foot
        cap([ft[0] - 0.055 * s, ft[1], ft[2] + 0.004 * s], [ft[0] + 0.135 * s, ft[1], ft[2] + 0.004 * s], 0.038 * s, shoes, { sole: true, d: front + 0.01 });
      });
    },
    // police duty boots: taller black shaft with a folded cuff, speed-lace bars and a heavy sole.
    // Same depth handling as ordinary boots, so they still wrap the leg in every pose and every
    // leg garment without showing skin through the shaft.
    policeboots: (J, cap, pr, skin, shoes, shin, sc, rim) => {
      const s = sc === undefined ? 1 : sc;
      [[J.kneeL, J.footL, shin && shin.L], [J.kneeR, J.footR, shin && shin.R]].forEach(([kne, ft, sd]) => {
        const front = Math.max(pr(ft).d, pr(kne).d, sd || -Infinity) + 0.05;
        const dk = shoes.map(v => v * 0.62);
        bootUpper(cap,pr,kne,ft,rim,s,shoes,front,.079,dk,3);
        cap([ft[0] - 0.055 * s, ft[1], ft[2] + 0.025 * s], [ft[0] + 0.135 * s, ft[1], ft[2] + 0.025 * s], 0.052 * s, shoes, { d: front }); // toe box
        cap([ft[0] - 0.06 * s, ft[1], ft[2] + 0.018 * s], [ft[0] - 0.025 * s, ft[1], ft[2] + 0.045 * s], 0.044 * s, dk, { d: front }); // heel
        cap([ft[0] - 0.055 * s, ft[1], ft[2] + 0.004 * s], [ft[0] + 0.135 * s, ft[1], ft[2] + 0.004 * s], 0.04 * s, dk, { sole: true, d: front + 0.01 });
      });
    },
    // military combat boots: coyote-brown shaft, cross laces, padded ankle cuff and a heavy sole
    milboots: (J, cap, pr, skin, shoes, shin, sc, rim) => {
      const s = sc === undefined ? 1 : sc;
      [[J.kneeL, J.footL, shin && shin.L], [J.kneeR, J.footR, shin && shin.R]].forEach(([kne, ft, sd]) => {
        const front = Math.max(pr(ft).d, pr(kne).d, sd || -Infinity) + 0.05;
        const dk = shoes.map(v => v * 0.65);
        bootUpper(cap,pr,kne,ft,rim,s,shoes,front,.082,dk,4);
        cap([ft[0] - 0.06 * s, ft[1], ft[2] + 0.025 * s], [ft[0] + 0.14 * s, ft[1], ft[2] + 0.025 * s], 0.055 * s, shoes, { d: front }); // toe box
        cap([ft[0] - 0.065 * s, ft[1], ft[2] + 0.018 * s], [ft[0] - 0.025 * s, ft[1], ft[2] + 0.045 * s], 0.046 * s, dk, { d: front }); // heel
        cap([ft[0] - 0.06 * s, ft[1], ft[2] + 0.004 * s], [ft[0] + 0.14 * s, ft[1], ft[2] + 0.004 * s], 0.043 * s, dk, { sole: true, d: front + 0.01 });
      });
    },
    // Santa boots: tall black winter boots with a white fur cuff at the top of each shaft.
    santaboots: (J, cap, pr, skin, shoes, shin, sc, rim) => {
      const s = sc === undefined ? 1 : sc, white = [242, 240, 232], dk = [20, 20, 24];
      [[J.kneeL, J.footL, shin && shin.L], [J.kneeR, J.footR, shin && shin.R]].forEach(([kne, ft, sd]) => {
        const front = Math.max(pr(ft).d, pr(kne).d, sd || -Infinity) + 0.05;
        bootUpper(cap,pr,kne,ft,rim,s,shoes,front,.08,white,0);
        cap([ft[0] - 0.055 * s, ft[1], ft[2] + 0.025 * s], [ft[0] + 0.135 * s, ft[1], ft[2] + 0.025 * s], 0.05 * s, shoes, { d: front }); // toe box
        cap([ft[0] - 0.055 * s, ft[1], ft[2] + 0.004 * s], [ft[0] + 0.135 * s, ft[1], ft[2] + 0.004 * s], 0.038 * s, dk, { sole: true, d: front + 0.01 });
      });
    }
  };

  // Rounded cross sections in shoe-local space. The heel, ball and toe
  // turn with the foot rather than being separate screen-space capsules.
  function makeFoot(pr,ft,knee,hem,side,id,skin,shoes,pose) {
    const boot=bootRim[id], bare=!id || id==='barefoot';
    const running=pose.legs==='run', moving=running || pose.legs==='walk';
    const lift=moving ? U.clamp((ft[2]-.018)*5,0,1) : 0;
    const pitch=lift*U.clamp((ft[0]-knee[0])*.85,-.56,.19);
    const yaw=side*(moving ? .085 : .135);
    const ca=Math.cos(yaw),sa=Math.sin(yaw);
    const roll=moving && ft[0]<-.1 ? Math.max(0,1-lift)*Math.min(.33,(-ft[0]-.1)*1.3) : 0;
    const at=(u,v,z)=>pr([ft[0]+u*ca-v*sa,ft[1]+u*sa+v*ca,ft[2]+z+pitch*u+roll*Math.max(0,.14-u)]);
    const dir=at(.1,0,0), base=at(0,0,0);
    const front=(dir.d-base.d-pitch*.05)/.1;
    const width=boot ? .071 : bare ? .054 : .063;
    const outline=[[-.078,-.041],[-.045,-.057],[.035,-.05],[.117,-.064],
      [.18,-.045],[.195,-.009],[.185,.044],[.133,.066],[.055,.056],[-.03,.06],[-.08,.039]];
    const ring=(z,shrink)=>outline.map(([u,v])=>at(u*shrink,v*width/.064*shrink,z+Math.max(0,u-.13)*.24));
    const sole=ring(.006,1), top=ring(bare ? .032 : .041,.97);
    const rim=boot ? lerp3(knee,ft,boot) : lerp3(ft,knee,bare ? .13 : .21);
    const upper=outline.map(([u,v])=>{
      const t=U.clamp((u+.05)/.245,0,1);
      return at(u*.97,v*width/.064*.94,(bare ? .092 : .119)-t*(bare ? .058 : .052));
    });
    const ankle=pr(rim), points=[...sole,...upper,ankle];
    const color=bare?skin:shoes;
    return {kind:'body',foot:true,pts:points,sole,top,upper,ankle,at,front,width,boot,bare,id,col:color,
      d:Math.max(base.d,(pr(knee).d+pr(hem).d)/2)+.04};
  }
  function drawFoot(x,p,rgb) {
    const {at,sole,top,upper,ankle,col,front,boot,bare,id}=p;
    const runner=id==='runners', trainer=id==='sneakers';
    const shape=(pts,fill,edge)=>{
      let a=pts[pts.length-1], b=pts[0];
      x.beginPath(); x.moveTo((a.x+b.x)/2,(a.y+b.y)/2);
      for (let i=0;i<pts.length;i++) {
        a=pts[i]; b=pts[(i+1)%pts.length];
        x.quadraticCurveTo(a.x,a.y,(a.x+b.x)/2,(a.y+b.y)/2);
      }
      x.closePath();
      if (edge) { x.lineWidth=.85; x.strokeStyle=edge; x.stroke(); }
      x.fillStyle=fill; x.fill();
    };
    const line=(a,b,w,shade)=>{
      x.beginPath(); x.moveTo(a.x,a.y); x.lineTo(b.x,b.y);
      x.strokeStyle=shade; x.lineWidth=w; x.stroke();
    };
    if (!bare) shape(sole,runner?'#dbd9cd':trainer?'#a7a399':rgb(col,.34),'#211e1d');
    shape(top,rgb(col,bare ? .8 : .64),'rgba(22,16,12,.54)');
    const base=at(0,0,.074), toe=at(.17,0,.072);
    const g=x.createLinearGradient(base.x,base.y-3,toe.x,toe.y+2);
    g.addColorStop(0,rgb(col,.68)); g.addColorStop(.68,rgb(col,1.14)); g.addColorStop(1,rgb(col,.83));
    shape(upper,g);
    const r=p.width*SC;
    const shaft=()=>{
      const dx=ankle.x-base.x,dy=ankle.y-base.y,len=Math.hypot(dx,dy)||1;
      const nx=-dy/len,ny=dx/len;
      const offset=(q,w)=>({x:q.x+nx*r*w,y:q.y+ny*r*w});
      const a=offset(ankle,-1), b=offset(ankle,1);
      const shade=x.createLinearGradient(a.x,a.y,b.x,b.y);
      shade.addColorStop(0,rgb(col,.57)); shade.addColorStop(.48,rgb(col,1.07)); shade.addColorStop(1,rgb(col,.72));
      shape([a,offset(ankle,0),b,offset(base,.92),offset(base,0),offset(base,-.92)],shade,'rgba(24,18,14,.36)');
      if (boot) {
        line(offset(ankle,-.83),offset(ankle,.83),id==='santaboots'?2.15:1.28,id==='santaboots'?'#f5eede':rgb(col,.56));
        if (front>.18 && (id==='milboots'||id==='policeboots')) {
          for (const t of [.28,.5,.72]) {
            const q={x:base.x+dx*t,y:base.y+dy*t};
            line(offset(q,-.44),offset(q,.44),.52,rgb(col,1.52));
          }
        }
      }
    };
    if (!bare && front>=0) shaft();
    if (!bare && front>-.12 && id!=='santaboots') {
      for (const u of [.05,.083,.116]) line(at(u,-.033,.117-u*.22),at(u,.033,.117-u*.22),.57,rgb(col,1.44));
    }
    if (runner) {
      const v=at(0,.05,0).d>at(0,0,0).d ? .06 : -.06;
      line(at(.01,v,.065),at(.128,v,.077),1.05,'#c94133');
    }
    if (!bare && front<0) shaft();
    if (bare) {
      const instep=at(.096,0,.063);
      line(base,instep,r*1.52,rgb(col,.98));
      line(base,ankle,r*1.85,rgb(col,.98));
    }
  }

  // Draw along the local spine, from the shirt hem towards the collar.
  // The waist is flatter than the shoulders even when the torso leans.
  function drawChest(x,p,rgb) {
    const a=p.pa, b=p.pb, w=p.chestWidth, r=p.w*.48;
    const len=Math.hypot(b.x-a.x,b.y-a.y);
    x.save(); x.translate(a.x,a.y); x.rotate(Math.atan2(b.x-a.x,a.y-b.y));
    const hem=p.coat ? 6 : 2;
    const [l,h]=p.shoulders;
    const slope=U.clamp((h.y-l.y)*(h.x-l.x)/36,-2.1,2.1);
    const left=-len-slope,right=-len+slope;
    x.beginPath(); x.moveTo(-r,hem);
    x.bezierCurveTo(-r*.84,-len*.35,-w,-len*.58,-w,left);
    x.bezierCurveTo(-w,left-3.1,-w*.48,-len-4,0,-len-4.9);
    x.bezierCurveTo(w*.48,-len-4,w,right-3.1,w,right);
    x.bezierCurveTo(w,-len*.58,r*.84,-len*.35,r,hem);
    x.quadraticCurveTo(0,hem+2.7,-r,hem); x.closePath();
    const g=x.createLinearGradient(-w,0,w,0);
    g.addColorStop(0,rgb(p.col,.72)); g.addColorStop(.27,rgb(p.col,1.08));
    g.addColorStop(.67,rgb(p.col,.97)); g.addColorStop(1,rgb(p.col,.62));
    x.strokeStyle='rgba(20,16,14,.48)'; x.lineWidth=1.1; x.stroke();
    x.fillStyle=g; x.fill(); x.clip();
    if (p.tee && p.facing>0) {
      const mid=p.side*w*.16;
      x.beginPath(); x.ellipse(mid,-len-4.2,3.28,2.52,0,.1,Math.PI-.1);
      x.strokeStyle=rgb(p.col,.69); x.lineWidth=.95; x.stroke();
      const pocket=p.side*w*.76+w*.42*p.facing;
      x.fillStyle='rgba(25,21,17,.11)'; x.fillRect(pocket-1.6,-len+2,3.2,3.45);
      x.fillStyle='rgba(25,21,17,.24)'; x.fillRect(pocket-1.6,-len+2,3.2,.52);
    }
    x.restore();
  }

  // The wrist follows the forearm; the thumb turns with the body. Projected
  // length shortens the fingers when the palm points toward the camera.
  function drawPalm(x,p,rgb) {
    const dx=p.pb.x-p.pa.x,dy=p.pb.y-p.pa.y;
    const len=Math.hypot(dx,dy),r=p.w*.5;
    const cross=dy*p.forward.x-dx*p.forward.y;
    const end=p.closed ? .84 : .9+.64*Math.min(1,len/r);
    x.save(); x.translate(p.pb.x,p.pb.y);
    x.rotate(Math.atan2(-dx,dy)); x.scale(cross<0 ? -r : r,r);
    const wrist=-Math.max(.7,len/r);
    const shade=x.createLinearGradient(-1,0,1,.4);
    shade.addColorStop(0,rgb(p.col,.72)); shade.addColorStop(.52,rgb(p.col,1.05));
    shade.addColorStop(1,rgb(p.col,.85));
    x.beginPath(); x.moveTo(-.72,wrist);
    x.bezierCurveTo(-.76,-.55,-1.03,.08,-.72,end*.76);
    x.quadraticCurveTo(-.55,end+.12,.03,end);
    x.quadraticCurveTo(.8,end-.09,.83,end*.46);
    x.quadraticCurveTo(.98,-.21,.68,wrist);
    x.strokeStyle=rgb(p.col,.55); x.lineWidth=.21; x.stroke();
    x.fillStyle=shade; x.fill();
    x.strokeStyle=rgb(p.col,.68); x.lineWidth=.1;
    for (const u of [-.26,.1,.44]) {
      x.beginPath(); x.moveTo(u,end-.11); x.lineTo(u-.07,end*.62); x.stroke();
    }
    const thumb=Math.min(1,Math.abs(cross)/(SC*(len||1)));
    x.beginPath(); x.moveTo(.48,-.64);
    x.quadraticCurveTo(.95+.43*thumb,-.22,.84+.36*thumb,.39);
    x.quadraticCurveTo(.81,.69,.59,.22);
    x.lineTo(.38,-.07);
    x.strokeStyle=rgb(p.col,.65); x.lineWidth=.14; x.stroke();
    x.fillStyle=rgb(p.col,1.05); x.fill(); x.restore();
  }

  // Rounded shoulders and a narrower waist/wrist/ankle. The contour follows the
  // projected bone, so the same shading works when a knee or elbow bends.
  function drawSegment(x, p, rgb) {
    const a = p.pa, b = p.pb, dx = b.x - a.x, dy = b.y - a.y;
    const length = Math.hypot(dx, dy), r = p.w / 2;
    const nx = length ? -dy / length : 1, ny = length ? dx / length : 0;
    const chest = p.torso || p.hem;
    const ra = r * (p.lower ? .9 : chest ? .96 : 1);
    const rb = r * (p.lower ? .72 : p.upper ? .8 : chest ? 1.13 : .79);
    const theta = Math.atan2(dy, dx);
    x.beginPath();
    x.arc(a.x, a.y, ra, theta + Math.PI / 2, theta + Math.PI * 1.5);
    if (p.lower) {
      // The calf and forearm are widest just below the joint.
      x.quadraticCurveTo(a.x+dx*.38-nx*r*1.18,a.y+dy*.38-ny*r*1.18,b.x-nx*rb,b.y-ny*rb);
    }
    x.arc(b.x, b.y, rb, theta - Math.PI / 2, theta + Math.PI / 2);
    if (p.lower) x.quadraticCurveTo(a.x+dx*.38+nx*r*1.18,a.y+dy*.38+ny*r*1.18,a.x+nx*ra,a.y+ny*ra);
    x.closePath();
    const light = nx + ny * .5 > 0 ? -r : r;
    const g = x.createLinearGradient(a.x + nx * light, a.y + ny * light, a.x - nx * light, a.y - ny * light);
    const soft=p.upper || p.lower || p.soft || p.waist;
    g.addColorStop(0, rgb(p.col, p.shoulder ? .88 : soft ? .76 : .9)); g.addColorStop(.3, rgb(p.col, soft ? 1.09 : 1.17));
    g.addColorStop(.6, rgb(p.col, .97)); g.addColorStop(1, rgb(p.col, p.shoulder ? .8 : soft ? .66 : .56));
    if (!soft) {
      x.lineWidth = 1.45; x.strokeStyle = 'rgba(12,9,10,.64)'; x.stroke();
    }
    x.fillStyle = g; x.fill();
    // Keep the outside silhouette readable without outlining a circular
    // socket at every elbow, shoulder, knee and wrist.
    if (p.denim) { x.save(); x.clip(); }
    if (soft && length>2) {
      x.beginPath();
      for (const sign of [-1,1]) {
        x.moveTo(a.x+sign*nx*ra,a.y+sign*ny*ra);
        x.quadraticCurveTo(a.x+dx*.38+sign*nx*r*(p.lower?1.18:.93),
          a.y+dy*.38+sign*ny*r*(p.lower?1.18:.93),b.x+sign*nx*rb,b.y+sign*ny*rb);
      }
      x.lineWidth=.75; x.strokeStyle=p.shoulder ? 'rgba(20,14,12,.19)' : 'rgba(20,14,12,.37)'; x.stroke();
    }
    // Stitch directly on the visible outer face. The tapered leg owns the
    // seam's depth and outline, even when the thighs cross in a stride.
    const side=p.denim;
    if (side && side.d>0 && length>8) {
      const offset=(side.x*nx+side.y*ny)*.72/SC;
      x.save();
      x.beginPath();
      x.moveTo(a.x+dx*.17+nx*offset*ra,a.y+dy*.17+ny*offset*ra);
      x.lineTo(a.x+dx*.88+nx*offset*rb,a.y+dy*.88+ny*offset*rb);
      x.strokeStyle=rgb(p.col,.55); x.globalAlpha=.48;
      x.lineWidth=.65; x.stroke(); x.restore();
    }
    if (p.denim) x.restore();
  }

  const HAIRSTYLES = ['short', 'buzz', 'bob', 'long', 'ponytail'];

  function survivorHead(x, spec, hp, r, rgb, facing, side) {
    const skin = spec.skin, hair = spec.hair;
    const style = HAIRSTYLES.indexOf(spec.hairStyle) >= 0 ? spec.hairStyle : 'short';
    const absS = Math.abs(side);
    x.save(); x.translate(hp.x, hp.y); x.scale(r*.92, r*1.03);
    const dot = (cx, cy, w, h, color) => {
      x.fillStyle = color; x.beginPath(); x.ellipse(cx, cy, w, h, 0, 0, Math.PI * 2); x.fill();
    };
    // Back hair hangs BEHIND the skull. Its top stays inside the head silhouette (and so
    // under every hat crown); only the length below the jaw shows around the outline.
    if (!spec.bald && (style === 'bob' || style === 'long') && facing < .72) {
      const long = style === 'long';
      const cx = -side * .46;
      const topW = .98 - absS * .44;
      const lowW = (long ? 1.12 : 1.06) - absS * .22;
      const topY = .12, midY = long ? .82 : .50, bot = long ? 1.64 : .92;
      const shade = x.createLinearGradient(cx - lowW, topY, cx + lowW, bot);
      shade.addColorStop(0, rgb(hair, 1.26)); shade.addColorStop(.45, rgb(hair, .98)); shade.addColorStop(1, rgb(hair, .62));
      x.fillStyle = shade; x.beginPath();
      x.moveTo(cx - topW, topY); x.lineTo(cx + topW, topY);
      x.bezierCurveTo(cx + topW + (lowW - topW) * .45, topY + .10, cx + lowW, midY - .28, cx + lowW, midY);
      x.bezierCurveTo(cx + lowW, midY + (bot - midY) * .5, cx + lowW * .94, bot - .18, cx + lowW * .62, bot - .02);
      if (long) {
        x.quadraticCurveTo(cx + lowW * .28, bot + .10, cx + lowW * .06, bot - .03);
        x.quadraticCurveTo(cx - lowW * .22, bot + .07, cx - lowW * .54, bot - .03);
      } else {
        x.quadraticCurveTo(cx, bot + .10, cx - lowW * .62, bot - .02);
      }
      x.bezierCurveTo(cx - lowW * .94, bot - .18, cx - lowW, midY + (bot - midY) * .5, cx - lowW, midY);
      x.bezierCurveTo(cx - lowW, midY - .28, cx - topW - (lowW - topW) * .45, topY + .10, cx - topW, topY);
      x.closePath(); x.fill();
      x.strokeStyle = rgb(hair, .48); x.globalAlpha = .35; x.lineWidth = .05; x.stroke(); x.globalAlpha = 1;
      x.strokeStyle = rgb(hair, 1.44); x.globalAlpha = .24; x.lineWidth = .055;
      for (const k of [-.58, -.2, .2, .58]) {
        const hx = cx + k * lowW;
        x.beginPath(); x.moveTo(hx * .7 + cx * .3, topY + .3);
        x.quadraticCurveTo(hx, (topY + bot) * .5, cx + k * lowW * .92, bot - .22); x.stroke();
      }
      x.globalAlpha = 1;
    }
    // Skull narrows below the cheekbones; the chin follows the direction of view.
    const skullPath = () => {
      x.moveTo(-.97, -.06);
      x.bezierCurveTo(-1.04, -1.42, 1.04, -1.42, .97, -.06);
      x.quadraticCurveTo(.96, .65, .48 + side * .24, .99);
      x.quadraticCurveTo(side * .32, 1.17, -.48 + side * .24, .99);
      x.quadraticCurveTo(-.96, .65, -.97, -.06); x.closePath();
    };
    x.beginPath(); skullPath();
    const g = x.createRadialGradient(-.28, -.24, .05, 0, .08, 1.16);
    g.addColorStop(0, rgb(skin, 1.24)); g.addColorStop(.72, rgb(skin, .93)); g.addColorStop(1, rgb(skin, .56));
    x.strokeStyle = '#392821'; x.lineWidth = .125; x.stroke(); x.fillStyle = g; x.fill();
    x.save(); x.clip();
    if (!spec.bald) {
      // Each style gets its own hairline: buzz recedes at the nape, bob and long sit a
      // little lower over the forehead, ponytail is combed back tight.
      const edge = style === 'buzz' ? (facing < 0 ? -.52 - facing * 1.75 : -.52 + facing * .10)
        : style === 'bob' || style === 'long' ? (facing < 0 ? -.36 - facing * 2.46 : -.30 + facing * .22)
        : style === 'ponytail' ? (facing < 0 ? -.36 - facing * 2.4 : -.36 + facing * .18)
        : (facing < 0 ? -.38 - facing * 2.46 : -.38 + facing * .25);
      const shade = x.createLinearGradient(-.36, -1, .18, .77);
      shade.addColorStop(0, rgb(hair, style === 'buzz' ? 1.24 : 1.42)); shade.addColorStop(.4, rgb(hair, .96)); shade.addColorStop(1, rgb(hair, .53));
      x.fillStyle = shade; x.globalAlpha = style === 'buzz' ? .80 : 1; x.beginPath();
      x.moveTo(-1.1, -1.2); x.lineTo(1.1, -1.2);
      const mid = side * .82, span = .72 - .36 * side * side;
      x.lineTo(1.1, edge + 1 - side * 1.25);
      x.quadraticCurveTo(mid + span, edge + .45, mid + span, edge);
      x.quadraticCurveTo(mid + .22, edge - .21, mid - .12, edge + .03);
      x.lineTo(mid - .05, edge - .09);
      x.quadraticCurveTo(mid - .24, edge + .02, mid - span, edge);
      x.quadraticCurveTo(mid - span, edge + .43, -1.1, edge + 1 + side * 1.25); x.closePath(); x.fill();
      x.globalAlpha = 1;
      if (style === 'buzz') {
        // Short stubble hatch so the cropped cut reads differently from the default short hair.
        x.save();
        x.strokeStyle = rgb(hair, .66); x.globalAlpha = .5; x.lineWidth = .06;
        for (const [px2, py2] of [[-.66, -.58], [-.38, -.76], [-.08, -.86], [.22, -.84], [.5, -.68], [.7, -.46], [-.52, -.42], [-.22, -.5], [.1, -.52], [.36, -.38]]) {
          x.beginPath(); x.moveTo(px2, py2); x.lineTo(px2 + .04, py2 + .11); x.stroke();
        }
        x.restore();
      }
      if (style === 'ponytail') {
        x.save();
        x.strokeStyle = rgb(hair, 1.46); x.globalAlpha = .22; x.lineWidth = .055;
        const back = -side * .42;
        for (const s of [-1, 1]) {
          x.beginPath(); x.moveTo(s * .26 + side * .22, -.92);
          x.quadraticCurveTo(s * .42 + back * .4, -.42, back + s * .18, -.02); x.stroke();
        }
        x.restore();
      }
    }
    if (facing > -.16) {
      const center = side * .77;
      for (const sign of [-1, 1]) {
        if (sign * side > .84) continue;
        const ex = center + sign * .36 * Math.max(.5, facing * 1.16);
        const ey = .26 - side * sign * .12;
        dot(ex, ey - .13, .206, .073, rgb(spec.bald ? skin : hair, .59));
        dot(ex, ey + .035, .109, .066, '#30231d');
      }
      dot(center + side * .08, .51, .11, .13, rgb(skin, .73));
      dot(center, .46, .084, .083, rgb(skin, 1.25));
      dot(center, .74, .19, .042, rgb(skin, .56));
    }
    if (Math.abs(side) > .3 && facing > -.01) {
      const ear = -.92 * Math.sign(side) + side * .81;
      dot(ear, .27, .146, .2, rgb(skin, .88));
      dot(ear, .29, .062, .09, rgb(skin, .62));
    }
    x.restore();
    // Side curtains / tied tail run below the jaw, in front of the ear. They are painted
    // before drawHead paints the hat, which covers every root inside the crown.
    if (!spec.bald) {
      const drawLock = sgn => {
        // On a turned head the curtain on the face side tucks behind the cheek.
        if (facing > -.16 && sgn * side > 0 && absS > .55) return;
        const long = style === 'long';
        const len = long ? 1.60 : .88, flare = long ? 1.20 : 1.14;
        const g2 = x.createLinearGradient(0, -.08, 0, len);
        g2.addColorStop(0, rgb(hair, 1.28)); g2.addColorStop(.5, rgb(hair, 1.0)); g2.addColorStop(1, rgb(hair, .68));
        x.fillStyle = g2; x.beginPath();
        x.moveTo(sgn * .78, -.08);
        x.quadraticCurveTo(sgn * .93, .03, sgn * .99, .24);
        if (long) {
          x.bezierCurveTo(sgn * 1.05, .45, sgn * (flare - .02), .62, sgn * flare, .92);
          x.bezierCurveTo(sgn * (flare + .02), 1.22, sgn * (flare + .01), 1.46, sgn * (flare - .10), 1.58);
          x.quadraticCurveTo(sgn * (flare - .26), 1.69, sgn * .86, 1.59);
          x.bezierCurveTo(sgn * .76, 1.32, sgn * .72, .9, sgn * .72, .48);
          x.bezierCurveTo(sgn * .74, .24, sgn * .73, .04, sgn * .78, -.08);
        } else {
          x.bezierCurveTo(sgn * 1.04, .38, sgn * flare, .48, sgn * flare, .62);
          x.bezierCurveTo(sgn * flare, .76, sgn * 1.06, .87, sgn * .94, .89);
          x.quadraticCurveTo(sgn * .82, .92, sgn * .78, .80);
          x.bezierCurveTo(sgn * .72, .64, sgn * .70, .32, sgn * .78, -.08);
        }
        x.closePath(); x.fill();
        x.strokeStyle = rgb(hair, .5); x.globalAlpha = .3; x.lineWidth = .045; x.stroke(); x.globalAlpha = 1;
        x.strokeStyle = rgb(hair, 1.48); x.globalAlpha = .26; x.lineWidth = .06;
        x.beginPath();
        if (long) { x.moveTo(sgn * .96, .14); x.bezierCurveTo(sgn * 1.13, .55, sgn * 1.12, 1.1, sgn * 1.02, 1.5); }
        else { x.moveTo(sgn * .94, .12); x.quadraticCurveTo(sgn * 1.09, .48, sgn * .98, .8); }
        x.stroke(); x.globalAlpha = 1;
      };
      if (style === 'bob' || style === 'long') { drawLock(-1); drawLock(1); }
      if (style === 'ponytail') {
        // Seen from the front the tail peeks out from behind the skull on the back side; seen
        // from behind it hangs down the middle of the back. Front views clip the skull out of
        // the tail, so it stays behind the face and reads as a ponytail instead of a beard.
        const front = facing > .30, bs = side !== 0 ? Math.sign(side) : 1;
        const cx = front ? -bs * (.80 + .22 * absS) : -side * .86;
        const cy = front ? .40 : .30, drift = front ? -bs * .16 : -side * .30, tipY = 1.62;
        if (front) { x.save(); x.beginPath(); x.rect(-3, -3, 6, 6); skullPath(); x.clip('evenodd'); }
        const g3 = x.createLinearGradient(cx - .26, cy, cx + drift + .1, tipY);
        g3.addColorStop(0, rgb(hair, 1.34)); g3.addColorStop(.45, rgb(hair, 1.02)); g3.addColorStop(1, rgb(hair, .64));
        x.fillStyle = g3; x.beginPath();
        x.moveTo(cx - .12, cy - .05);
        x.bezierCurveTo(cx - .27, cy + .30, cx + drift - .23, .94, cx + drift - .10, 1.28);
        x.bezierCurveTo(cx + drift - .05, 1.44, cx + drift, tipY - .04, cx + drift + .04, tipY);
        x.bezierCurveTo(cx + drift + .14, tipY - .06, cx + drift + .23, 1.28, cx + drift + .22, .94);
        x.bezierCurveTo(cx + drift + .21, .66, cx + .24, cy + .28, cx + .12, cy - .05);
        x.closePath(); x.fill();
        x.strokeStyle = rgb(hair, .48); x.globalAlpha = .32; x.lineWidth = .045; x.stroke(); x.globalAlpha = 1;
        x.strokeStyle = rgb(hair, 1.5); x.globalAlpha = .28; x.lineWidth = .06;
        x.beginPath(); x.moveTo(cx - .01, cy + .16); x.bezierCurveTo(cx + drift - .08, .72, cx + drift - .03, 1.15, cx + drift + .02, tipY - .16); x.stroke(); x.globalAlpha = 1;
        if (!front) {
          x.fillStyle = rgb(hair, .38); x.beginPath(); x.ellipse(cx, cy + .015, .16, .075, drift * .45, 0, Math.PI * 2); x.fill();
          x.strokeStyle = 'rgba(255,255,255,0.16)'; x.lineWidth = .035; x.stroke();
        } else x.restore();
      }
    }
    x.restore();
  }

  const poseCache = new Map();
  function cachedPose(P, player, style) {
    const key = (player ? 'P' + (P.travel || 0) : 'Z') + '|' + (P.arms || 'walk') + '|' + (P.af || 0) + '|' + (P.legs || 'idle') + '|' + (P.lf || 0) + '|' + !!P.limp + '|' + !!P.face + '|' + (P.hx || 0) + '|' + !!P.crouch + '|' + (P.grip || '') + '|' + (P.held || '') + '|' + (P.heldType || '');
    const poseKey=player ? key : key+'|'+style;
    let J = poseCache.get(poseKey);
    if (!J) {
      J = pose(P, player, style); poseCache.set(poseKey, J);
      if (poseCache.size > 256) poseCache.delete(poseCache.keys().next().value);
    }
    return J;
  }
  function render(spec, ang, P) {
    const player = spec.id[0] === 'P';
    const J = cachedPose(P, player, spec.style || 0);
    const ca = Math.cos(ang), sa = Math.sin(ang);
    const pr = p => { const wx = p[0] * ca - p[1] * sa, wy = p[0] * sa + p[1] * ca; return { x: (wx - wy) * 32, y: (wx + wy) * 16 - p[2] * ZU, d: wx * VX + wy * VY + p[2] * VZ }; };
    const parts = [];
    const tornElbow = spec.decay ? (spec.style&1 ? J.elL : J.elR) : null;
    const cap = (a, b, r, col, extra) => {
      const pa = pr(a), pb = pr(b);
      const part = Object.assign({ pa, pb, w: r * 2 * SC, col, d: (pa.d + pb.d) / 2, kind: 'body' }, extra || {});
      if (player && r>=.045 && !part.waist) {
        // Blend the sleeve cap into the trapezius. Only move the painted
        // shoulder, keeping IK and weapon anchors in their original positions.
        if (a===J.shL || a===J.shR) {
          const neck=pr(J.neck);
          pa.x+=(neck.x-pa.x)*.14;
          pa.y=neck.y+3.1+(pa.y-neck.y-1.57)*.52;
          part.shoulder=true;
        }
        part.upper=a===J.shL || a===J.shR || a===J.hipL || a===J.hipR || b===J.kneeL || b===J.kneeR || b===J.elL || b===J.elR;
        part.lower=a===J.kneeL || a===J.kneeR || a===J.elL || a===J.elR;
        if (a===J.neck || b===J.handL || b===J.handR) part.soft=true;
      }
      if (b===tornElbow) part.torn=true;
      parts.push(part);
    };
    // Flat decal: four body-local corners projected to a filled polygon. Used for patch pockets
    // and flaps, which read as thin sewn-on cloth instead of round capsules.
    const quad = (pts, col, extra) => {
      const pp = pts.map(pr);
      parts.push(Object.assign({ pts: pp, col, d: pp.reduce((s, q) => s + q.d, 0) / pp.length, kind: 'decal' }, extra || {}));
    };
    const skin = spec.skin, shirt = spec.shirt, pants = spec.pants, shoes = spec.shoes || [30, 28, 28];
    const rb = spec.armR || 0.062;
    drawLegs(J, spec, cap, pr, skin, pants, shoes, parts, P);
    drawTorso(J, spec, cap, skin, pants, shirt, pr, quad);
    drawArms(J, spec, cap, rb, skin, shirt, pr, P);
    drawVest(J, spec, cap);
    if (player) cap(J.neck,J.head,.061,skin,{soft:true,d:pr(J.neck).d-.08});
    else cap(J.neck, J.head, 0.05, skin);
    drawBag(J, spec, cap, pr);
    const prio = p => PART_PRIO[p.kind] === undefined ? PART_PRIO.body : PART_PRIO[p.kind];
    parts.sort((a, b) => Math.abs(a.d - b.d) > DEPTH_EPS ? a.d - b.d : prio(a) - prio(b));
    // head drawn in depth order too
    const hp = pr(J.head), hr = (player ? .133 : .125) * SC;
    // bounds
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const p of parts) {
      if (p.pts) { for (const q of p.pts) { x0 = Math.min(x0, q.x - 2); x1 = Math.max(x1, q.x + 2); y0 = Math.min(y0, q.y - 2); y1 = Math.max(y1, q.y + 2); } }
      else for (const q of [p.pa, p.pb]) { x0 = Math.min(x0, q.x - p.w / 2); x1 = Math.max(x1, q.x + p.w / 2); y0 = Math.min(y0, q.y - p.w / 2); y1 = Math.max(y1, q.y + p.w / 2); }
    }
    x0 = Math.min(x0, hp.x - hr - 3); x1 = Math.max(x1, hp.x + hr + 3); y0 = Math.min(y0, hp.y - hr - 4); y1 = Math.max(y1, hp.y + hr + 3);
    const pad = 6, w = Math.ceil(x1 - x0) + pad * 2, h = Math.ceil(y1 - y0) + pad * 2;
    // Hundreds of tiny, write-once zombie canvases are used as drawImage sources.
    // Prefer a CPU bitmap to avoid a separate GPU render target for each pose.
    const c = U.canvas(w, h);
    const detail=player && P.face ? U.canvas(w*3,h*3) : null;
    const x = (detail||c).getContext('2d', { willReadFrequently: spec.id[0] === 'Z' });
    if (detail) x.scale(3,3);
    const ox = pad - x0, oy = pad - y0;
    x.translate(ox, oy); x.lineCap = 'round'; x.lineJoin = 'round';
    const rgb = (col, k) => 'rgb(' + Math.min(255, col[0] * k | 0) + ',' + Math.min(255, col[1] * k | 0) + ',' + Math.min(255, col[2] * k | 0) + ')';
    function drawZombieHead(fv) {
      x.fillStyle = 'rgba(0,0,0,0.5)'; x.beginPath(); x.arc(hp.x, hp.y, hr + 1, 0, 7); x.fill();
      const g = x.createRadialGradient(hp.x - hr * 0.35, hp.y - hr * 0.4, hr * 0.1, hp.x, hp.y, hr);
      g.addColorStop(0, rgb(skin, 1.25)); g.addColorStop(1, rgb(skin, 0.72)); x.fillStyle = g; x.beginPath(); x.arc(hp.x, hp.y, hr, 0, 7); x.fill();
      // hair covers back / top of head
      const hs = pr([J.head[0] - 0.015, J.head[1], J.head[2] + 0.012]);
      const hairShift = pr([J.head[0] - 0.05 * 1.6, J.head[1], J.head[2] + 0.03]);
      if (!spec.bald) {
        // The hair circle hugs the skull now: a larger offset made it read as a bun on the back
        // and let the skull contour show through. Under a soft hat clip the hair to the back
        // half below the band; the hat is drawn afterwards. Helmets keep their own rendering.
        const softHat = spec.headId === 'cap' || spec.headId === 'beanie' || spec.headId === 'buckethat' || spec.headId === 'surgicalcap';
        if (softHat) {
          x.save();
          // below the hat's lower edge (the raised cap band sits at +0.10 hr)...
          x.beginPath(); x.rect(-2000, hp.y + hr * 0.10, 4000, 4000); x.clip();
          // ...and only on the BACK half of the head. Hair on the face side was what read as
          // the skull showing through the hat when the character turned while walking.
          const fx = (ca - sa) * 32, fy = (ca + sa) * 16, fl = Math.hypot(fx, fy) || 1;
          const ux = fx / fl, uy = fy / fl, px2 = -uy, py2 = ux, B = 2000;
          x.beginPath();
          x.moveTo(hp.x + px2 * B - ux * B, hp.y + py2 * B - uy * B);
          x.lineTo(hp.x - px2 * B - ux * B, hp.y - py2 * B - uy * B);
          x.lineTo(hp.x - px2 * B, hp.y - py2 * B);
          x.lineTo(hp.x + px2 * B, hp.y + py2 * B);
          x.closePath(); x.clip();
        }
        x.fillStyle = rgb(spec.hair, 1); x.beginPath();
        x.arc(hs.x, hs.y - 0.3, hr, 0, 7); x.fill();
        if (softHat) x.restore();
        // clip hair off the face when the face is toward the camera
        if (fv > 0.02) {
          const fx = pr([J.head[0] + 0.08, J.head[1], J.head[2] - 0.04]);
          x.save(); x.beginPath(); x.arc(hp.x, hp.y, hr, 0, 7); x.clip();
          const g2 = x.createRadialGradient(fx.x, fx.y + 1, 1, fx.x, fx.y + 1, hr * 0.78);
          g2.addColorStop(0, rgb(skin, 1.12)); g2.addColorStop(0.8, rgb(skin, 0.95)); g2.addColorStop(1, rgb(skin, 0));
          // The face must be opaque: at oblique headings a translucent one let hair bleed
          // through as a bright patch on the forehead.
          x.globalAlpha = 1; x.fillStyle = g2; x.beginPath(); x.arc(fx.x, fx.y + 1, hr * 0.8, 0, 7); x.fill(); x.globalAlpha = 1;
          x.restore();
        }
      }
      if (fv>.02 && !(P.legs==='dead' && P.face && P.lf>=5)) {
        const side=(ca-sa)*Math.SQRT1_2, attack=P.arms==='zatk' && P.af===2;
        x.save(); x.beginPath(); x.arc(hp.x,hp.y,hr,0,7); x.clip();
        x.translate(hp.x+side*3.65,hp.y+fv*1.9);
        x.rotate((spec.style&1 ? -.13 : .13)+side*.09);
        const width=.48+.59*fv;
        x.scale(width,1);
        x.fillStyle=rgb(skin,.94); x.beginPath(); x.ellipse(0,.1,4.7,4.4,0,0,7); x.fill();
        if (spec.decay) {
          x.fillStyle=spec.decay===2?'#592422':'#4b433a99';
          x.fillRect(spec.style&1?-4:2,.25,2.4,2.3);
        }
        for (const sign of [-1,1]) {
          if (sign*side>.8) continue;
          x.fillStyle='#252222'; x.beginPath(); x.ellipse(sign*2,-.68,1.7,1.33,-sign*.24,0,7); x.fill();
          if (P.legs!=='dead' && !(spec.decay===2 && sign===1)) {
            x.fillStyle=spec.eye; x.fillRect(sign*2-.67,-1.15,1.34,1.08);
          }
        }
        x.fillStyle='#463933'; x.fillRect(-.65,.12,1.3,1.1);
        x.fillStyle='#371517'; x.fillRect(-2,1.7,4,attack?2.8:1.55);
        if (attack || spec.decay===2) {
          x.fillStyle='#d7c6a1'; x.fillRect(-1.6,1.7,1.2,.8); x.fillRect(.3,1.7,1.3,.8);
        }
        x.restore();
      }
      // Ear: a small skin patch ON the skull, not a nub sticking out of it. Clipping to the head
      // circle keeps the silhouette clean while turning - an ear outside the outline read as
      // "klempav". Only the near ear is drawn, so a profile does not show a second floating dot.
      const ear = [-1, 1].map(sy => pr([J.head[0] - 0.008, J.head[1] + sy * 0.105, J.head[2] - 0.012]))
        .sort((a, b) => b.d - a.d)[0];
      x.save(); x.beginPath(); x.arc(hp.x, hp.y, hr, 0, 7); x.clip();
      x.fillStyle = rgb(skin, 0.88); x.beginPath(); x.ellipse(ear.x, ear.y + 0.3, 1.2, 1.7, 0, 0, 7); x.fill();
      x.fillStyle = 'rgba(60,30,25,0.3)'; x.beginPath(); x.ellipse(ear.x, ear.y + 0.45, 0.5, 0.8, 0, 0, 7); x.fill();
      x.restore();
    }
    const drawHead = () => {
      const fv = ca * VX + sa * VY;
      if (player) survivorHead(x, spec, hp, hr, rgb, fv, (ca - sa) * Math.SQRT1_2);
      else drawZombieHead(fv);
      if (spec.hat) { // headwear from HEADWEAR_FIGS: cap dome + brim, helmet dome + rim
        const ht = pr([J.head[0] + 0.01, J.head[1], J.head[2] + 0.06]);
        const hw = HEADWEAR_FIGS[spec.headId];
        if (hw) hw(x, spec, hp, ht, hr, rgb, pr, J);
        // The extra shine arc floated above soft crowns and read as a horn; helmets keep their
        // original highlight, while cap/beanie carry their own details on the hat itself.
        if (spec.headId === 'helmet' || spec.headId === 'milhelmet') {
          x.fillStyle = 'rgba(255,255,255,0.18)'; x.beginPath();
          x.arc(ht.x - 1.5, ht.y - 3, hr * 0.6, Math.PI * 1.1, Math.PI * 1.7); x.stroke();
        }
      }
      // With a cap on, only outline the exposed lower half of the face. A full circle here drew
      // the skull contour over the crown and made the head look like it showed through the cap.
      x.strokeStyle = 'rgba(0,0,0,0.35)'; x.lineWidth = 0.8; x.beginPath();
      if (spec.hat) x.arc(hp.x, hp.y, hr, 0.08, Math.PI - 0.08);
      else x.arc(hp.x, hp.y, hr, 0, 7);
      if (!player && (spec.headId !== 'santahat' || fv < -.05)) x.stroke();
    };
    let headDone = false; const hd = pr(J.head).d;
    for (const p of parts) {
      if (!headDone && p.d > hd + 0.0) { drawHead(); headDone = true; }
      const col = p.col;
      if (p.foot) { drawFoot(x,p,rgb); continue; }
      if (p.pts) { // flat sewn-on decal (patch pocket, flap): filled polygon, no capsule contour
        x.beginPath(); x.moveTo(p.pts[0].x, p.pts[0].y);
        for (let i = 1; i < p.pts.length; i++) x.lineTo(p.pts[i].x, p.pts[i].y);
        x.closePath(); x.fillStyle = rgb(col, 1); x.fill();
        if (p.edge) { x.strokeStyle = 'rgba(0,0,0,0.32)'; x.lineWidth = 0.8; x.stroke(); }
        continue;
      }
      // The outsole is a thin strip, not another full capsule over the upper and laces.
      if (player && p.torso && p.chestWidth) { drawChest(x,p,rgb); continue; }
      if (p.palm) { drawPalm(x,p,rgb); continue; }
      if (player && p.w >= 4 && !p.sole && !p.lace && (p.upper || p.lower || p.soft || p.waist || p.hem || Math.hypot(p.pa.x - p.pb.x, p.pa.y - p.pb.y) > 8)) {
        drawSegment(x, p, rgb);
        continue;
      }
      if (!p.sole || !player) {
      x.lineWidth = p.w + 1.6; x.strokeStyle = 'rgba(0,0,0,0.55)'; x.beginPath(); x.moveTo(p.pa.x, p.pa.y); x.lineTo(p.pb.x, p.pb.y); x.stroke();
      x.lineWidth = p.w; x.strokeStyle = rgb(col, 0.82); x.beginPath(); x.moveTo(p.pa.x, p.pa.y); x.lineTo(p.pb.x, p.pb.y); x.stroke();
      x.lineWidth = p.w * 0.62; x.strokeStyle = rgb(col, 1.08); x.beginPath(); x.moveTo(p.pa.x - p.w * 0.1, p.pa.y - p.w * 0.12); x.lineTo(p.pb.x - p.w * 0.1, p.pb.y - p.w * 0.12); x.stroke();
      x.lineWidth = p.w * 0.22; x.strokeStyle = 'rgba(255,255,255,0.14)'; x.beginPath(); x.moveTo(p.pa.x - p.w * 0.22, p.pa.y - p.w * 0.2); x.lineTo(p.pb.x - p.w * 0.22, p.pb.y - p.w * 0.2); x.stroke();
      }
      if (p.lace) { // boot laces: short cross stitches along the shaft
        x.strokeStyle = 'rgba(20,16,12,0.6)'; x.lineWidth = Math.max(0.8, p.w * 0.28);
        const dx2 = p.pb.x - p.pa.x, dy2 = p.pb.y - p.pa.y, n = 4;
        for (let i = 1; i < n; i++) {
          const lx = p.pa.x + dx2 * (i / n), ly = p.pa.y + dy2 * (i / n);
          x.beginPath(); x.moveTo(lx - p.w * 0.3, ly - p.w * 0.18); x.lineTo(lx + p.w * 0.3, ly + p.w * 0.18); x.stroke();
        }
      }
      if (p.sole) { // sole follows the foot's projected axis; a flat horizontal bar read as a skate deck
        const ax = p.pa.x, ay = p.pa.y, bx = p.pb.x, by = p.pb.y;
        const vx = bx - ax, vy = by - ay, vl = Math.hypot(vx, vy) || 1;
        let nx = -vy / vl, ny = vx / vl;
        if (ny < 0) { nx = -nx; ny = -ny; } // always offset toward the bottom of the screen
        const off = p.w * 0.3, trim = 0.16; // keep the sole inside the footprint
        const saddle = [[ax + vx * trim + nx * off, ay + vy * trim + ny * off], [bx - vx * trim + nx * off, by - vy * trim + ny * off]];
        x.lineCap = 'round';
        x.strokeStyle = 'rgba(18,14,10,0.85)'; x.lineWidth = Math.max(1, p.w * 0.5);
        x.beginPath(); x.moveTo(saddle[0][0], saddle[0][1]); x.lineTo(saddle[1][0], saddle[1][1]); x.stroke();
        const pale = spec.feetId === 'sneakers' || (col[0] + col[1] + col[2]) / 3 > 150;
        if (pale) {
          x.strokeStyle = 'rgba(245,245,238,0.95)'; x.lineWidth = Math.max(1, p.w * 0.28);
          x.beginPath(); x.moveTo(saddle[0][0], saddle[0][1]); x.lineTo(saddle[1][0], saddle[1][1]); x.stroke();
        }
      }
      if (p.torn) {
        const u=p.pa.x*.35+p.pb.x*.65, v=p.pa.y*.35+p.pb.y*.65;
        x.fillStyle='#3b2220'; x.beginPath(); x.ellipse(u,v,p.w*.46,1.95,-.46,0,7); x.fill();
        x.fillStyle=spec.decay===2 ? '#902f24' : rgb(skin,.77);
        x.fillRect(u-1.6,v-.7,3.2,1.7);
        x.fillStyle='#ccb49aaf'; x.fillRect(u-2.2,v+1.4,1,1.7);
      }
      if (p.torso && spec.blood) { // gore on torso
        const r = U.mulberry32(spec.seed | 0);
        for (let i = 0; i < spec.blood; i++) { const t = r(), bx = p.pa.x + (p.pb.x - p.pa.x) * t + (r() - 0.5) * p.w * 0.7, by = p.pa.y + (p.pb.y - p.pa.y) * t + (r() - 0.5) * p.w * 0.3; x.fillStyle = 'rgba(' + (96 + r() * 40 | 0) + ',8,8,' + (0.5 + r() * 0.4) + ')'; x.beginPath(); x.ellipse(bx, by, 1 + r() * 3.2, 1 + r() * 2.2, r() * 3, 0, 7); x.fill(); }
        if (spec.decay) {
          // Short frayed slashes follow the projected garment, including during falls.
          for (let j=0;j<=spec.decay;j++) {
            const t=.28+j*.15, bx=p.pa.x+(p.pb.x-p.pa.x)*t, by=p.pa.y+(p.pb.y-p.pa.y)*t;
            x.strokeStyle='#271919cc'; x.lineWidth=2;
            x.beginPath(); x.moveTo(bx-3,by+1); x.lineTo(bx,by-.5); x.lineTo(bx+2.6,by-1.6); x.stroke();
            x.fillStyle='#cfb796a0'; x.fillRect(bx-2,by+1,2,.8);
          }
        }
      }
    }
    if (!headDone) drawHead();
    const ha = pr(J.handR), hb = pr(J.handL);
    const stock = J.stockGrip && pr(J.stockGrip);
    // World-relative wrist joints. The renderer uses these to put the muzzle flash and the
    // bullet tracer at the barrel the sprite actually drew, instead of guessing from the torso.
    const rot = q => [q[0] * ca - q[1] * sa, q[0] * sa + q[1] * ca, q[2]];
    if (detail) c.getContext('2d').drawImage(detail,0,0,w,h);
    return { c, detail, ox, oy, hand: [ha.x, ha.y], hand2: [hb.x, hb.y], handW: rot(J.handR), hand2W: rot(J.handL), shotGrip: J.shotGrip && rot(J.shotGrip),
      stock: stock && [stock.x, stock.y], handD: ha.d, hand2D: hb.d, bodyD: pr(J.pel).d, head: [hp.x, hp.y] };
  }

  const cache = new Map();
  let lastSprites = new WeakMap();
  const specKeys = new Map(), MAX_PIXELS = 16 * 1024 * 1024;
  let cachePixels = 0;
  function dropCached(key, entry) {
    cache.delete(key); cachePixels -= entry.pixels;
    const keys = specKeys.get(entry.id);
    if (keys) { keys.delete(key); if (!keys.size) specKeys.delete(entry.id); }
  }
  Fig.forget = function (spec) {
    lastSprites.delete(spec);
    const keys = specKeys.get(spec.id); if (!keys) return;
    for (const key of keys) dropCached(key, cache.get(key));
  };
  Fig.clearCache = function () { cache.clear(); specKeys.clear(); poseCache.clear(); lastSprites = new WeakMap(); cachePixels = 0; };
  DSZ.on('newgame', Fig.clearCache);
  Fig.get = function (spec, ang, P, cacheOnly = false) {
    const n = Fig.NANG, ai = ((Math.round(ang / (Math.PI * 2) * n) % n) + n) % n;
    const arms = P.arms || 'walk', af = P.af | 0, legs = P.legs || 'idle', lf = P.lf | 0, limp = !!P.limp, face = !!P.face, hx = !!P.hx, crouch = !!P.crouch, grip = P.grip || '', held = P.held || '', heldType = P.heldType || '';
    // vault progress is part of the pose, so it has to be part of the cache identity too. It is
    // quantised to eight steps: that is enough for a 0.45 s move to read as smooth at this size,
    // and it keeps the sprite cache from growing by one entry per frame.
    const vq = legs === 'vault' ? Math.round(U.clamp((P.af || 0) / 8, 0, 1) * 8) : -1;
    const travel = P.travel || 0;
    let last = lastSprites.get(spec);
    if (last && last.travel !== travel) last = null;
    if (last && last.id === spec.id && last.n === n && last.ai === ai && last.arms === arms && last.af === af && last.legs === legs && last.lf === lf && last.limp === limp && last.face === face && last.hx === hx && last.crouch === crouch && last.vq === vq && last.grip === grip && last.held === held && last.heldType === heldType) return last.sprite;
    const key = spec.id + '|' + ai + '|' + (travel ? 'dir' + travel : '') + arms + af + '|' + legs + lf + (limp ? 'l' : '') + (face ? 'f' : '') + (hx ? 'h' : '') + (crouch ? 'c' : '') + (vq >= 0 ? 'v' + vq : '') + (grip ? 'g' + grip : '') + (held ? 'w' + held : '') + (heldType ? 't' + heldType : '');
    const entry = cache.get(key);
    let s;
    if (entry) { cache.delete(key); cache.set(key, entry); s = entry.sprite; }
    else {
      if (cacheOnly) return null;
      s = render(spec, ai / n * Math.PI * 2, P);
      const pixels = s.c.width * s.c.height + (s.detail ? s.detail.width*s.detail.height : 0);
      cache.set(key, { sprite: s, id: spec.id, pixels }); cachePixels += pixels;
      let keys = specKeys.get(spec.id); if (!keys) specKeys.set(spec.id, keys = new Set());
      keys.add(key);
      while (cachePixels > MAX_PIXELS && cache.size > 1) {
        const oldest = cache.entries().next().value; dropCached(oldest[0], oldest[1]);
      }
    }
    if (!last) { last = {}; lastSprites.set(spec, last); }
    Object.assign(last, { id: spec.id, n, ai, arms, af, legs, lf, limp, face, hx, crouch, vq, grip, held, heldType, travel, sprite: s });
    return s;
  };
  Fig.cacheSize = () => cache.size;

  // ----- specs
  const SKIN = [[236, 196, 164], [214, 166, 128], [168, 120, 86], [120, 84, 60], [88, 62, 46]];
  const HAIR = [[30, 24, 20], [70, 46, 28], [150, 110, 60], [196, 170, 100], [110, 110, 112], [20, 20, 22]];
  const SHIRTS = [[150, 40, 40], [48, 80, 130], [70, 110, 70], [190, 180, 160], [60, 60, 66], [180, 130, 50], [110, 60, 110], [220, 220, 214], [40, 90, 100], [130, 90, 60]];
  const PANTS = [[44, 56, 84], [48, 48, 52], [92, 82, 62], [60, 70, 50], [30, 30, 34], [100, 100, 108]];
  Fig.playerSpec = function (eq) {
    // No clothing must read as bare skin, not as a default outfit. The old fallbacks were a
    // blue-grey shirt and trousers, and drawLegs meanwhile fell back to shorts, so a stripped
    // character looked dressed in blue. Slots that are empty now use the skin colour, and the
    // legs use the bare entry; sleeves follow the shirt, which is also skin when the torso is bare.
    // Appearance overrides come from the character screen; old saves / NPCs keep the defaults.
    // They must be part of the cache id or two looks with the same outfit would share a sprite.
    const skin = eq.skinCol || SKIN[1], hair = eq.hairCol || HAIR[1], bald = !!eq.bald, pants = eq.legsCol || skin;
    const hairStyle = HAIRSTYLES.indexOf(eq.hairStyle) >= 0 ? eq.hairStyle : 'short';
    const fullSleeve = ['wintercoat', 'raincoat', 'jacket', 'leather', 'hoodie', 'sweater', 'padded', 'santacoat', 'surgicalcoat'].indexOf(eq.bodyId) >= 0;
    // Colours are part of the sprite's identity. Without them, two tints of the same item share
    // a cache key and the rendered colour appears to change whenever the pose or angle changes.
    const ck = c => c ? c.join(',') : '-';
    const id = 'P' + (eq.bodyId || 0) + (eq.vestId || 0) + (eq.headId || 0) + (eq.bagId || 0) + (eq.feetId || 0) + (eq.legsId || 0)
      + '|' + ck(eq.bodyCol) + '|' + ck(eq.legsCol) + '|' + ck(eq.feetCol) + '|' + ck(eq.headCol) + '|' + ck(eq.bagCol) + '|' + ck(eq.vestCol)
      + '|' + ck(skin) + '|' + ck(hair) + (bald ? '|b' : '') + '|h' + hairStyle;
    return { id, skin, hair, bald, hairStyle, shirt: eq.bodyCol || skin, pants, sleeve: null, fullSleeve, shoes: eq.feetCol || [40, 34, 30], hat: eq.headCol || null, bag: eq.bagCol || null, bodyId: eq.bodyId || null, headId: eq.headId || null, feetId: eq.feetId || null, bagId: eq.bagId || null, legsId: eq.legsId || 'bare', legsCol: eq.legsCol || null, vestId: eq.vestId || null, vestCol: eq.vestCol || null, eye: 'rgba(14,10,10,0.9)' };
  };
  Fig.zombieSpec = function (seed, type) {
    const r = U.mulberry32(seed * 7919 + 13);
    const isBrute = type === 'brute' || type === 'prisonerBrute' || type === 'policeBrute' || type === 'militaryBrute' || type === 'doctorBrute' || type === 'patientBrut' || type === 'priestBrut';
    const isPriest = type === 'priestBrut';
    const isInmate = type === 'prisoner' || type === 'prisonerBrute';
    const isPolice = type === 'police' || type === 'policeBrute';
    const isMilitary = type === 'military' || type === 'militaryBrute';
    const isDoctor = type === 'doctor' || type === 'doctorBrute';
    const isNurse = type === 'nurse';
    const isWorker = type === 'worker';
    const isPatientBrut = type === 'patientBrut';
    const sk = SKIN[(r() * SKIN.length) | 0], dead = [sk[0] * 0.78 - 6, sk[1] * 0.92 + 6, sk[2] * 0.78];
    const sh = SHIRTS[(r() * SHIRTS.length) | 0].map(v => v * (0.45 + r() * 0.3)), pn = PANTS[(r() * PANTS.length) | 0].map(v => v * 0.6);
    const spec = { id: 'Z' + type + seed, seed, skin: dead, hair: HAIR[(r() * HAIR.length) | 0], shirt: sh, pants: pn, shoes: [28, 24, 22], eye: 'rgba(120,20,16,0.95)', bald: r() < 0.22, blood: 3 + ((r() * 8) | 0), armR: 0.062 };
    if (isBrute) { spec.shirt = sh.map(v => v * 0.8); spec.armR = 0.09; spec.skin = [dead[0] * 0.95, dead[1] * 0.95, dead[2] * 0.95]; }
    if (type === 'runner') { spec.skin = [dead[0] + 14, dead[1] - 4, dead[2] - 4]; }
    if (!isInmate && r() < 0.22) { // a real player cap, dirtied rather than a random invisible colour
      const hatId = U.weighted(r, [['cap', 2], ['beanie', 2], ['buckethat', 1]]);
      const shades = DSZ.CLOTH_TINTS && DSZ.CLOTH_TINTS[hatId];
      const hatCol = shades ? hexRgb(shades[(r() * shades.length) | 0], 0.6 + r() * 0.35)
        : hexRgb(DSZ.ITEMS[hatId] && DSZ.ITEMS[hatId].col, 0.6 + r() * 0.35);
      spec.hat = hatCol || [r() * 90 | 0, r() * 90 | 0, r() * 90 | 0];
      if (hatCol) spec.headId = hatId;
    }
    if (isDoctor) {
      // A stained surgical green coat over scrubs, surgical cap and no armour - the staff the ward turned.
      const dirt = 0.72 + r() * 0.16;
      const uniform = [58, 175, 156];
      spec.shirt = uniform.map(v => v * dirt);
      spec.pants = uniform.map(v => v * dirt); // surgical green scrubs, stained like the coat
      spec.shoes = [60, 64, 70]; spec.armR = isBrute ? 0.092 : 0.058;
      spec.hat = uniform.map(v => v * dirt); spec.headId = 'surgicalcap';
      // The uniform is the real Lab Coat + Scrub Pants, so the figure and a corpse's possible
      // loot describe the same outfit (the surgical cap stays a figure-only headpiece).
      spec.bodyId = 'surgicalcoat'; spec.legsId = 'scrubpants';
      spec.worn = ['surgicalcoat', 'scrubpants'];
      spec.blood = (isBrute ? 9 : 6) + ((r() * 6) | 0);
    }
    if (isNurse) {
      // Ward nurses in pale-blue scrubs and a white cap: quicker and lighter than the doctors,
      // the staff who ran the halls while the doctors worked the theatre.
      const dirt = 0.78 + r() * 0.14;
      const uniform = [146, 196, 209];
      spec.shirt = uniform.map(v => v * dirt);
      spec.pants = uniform.map(v => v * dirt * 0.92); // pale-blue scrubs, stained like the coat
      spec.shoes = [214, 214, 206]; spec.armR = 0.058;
      spec.hat = [235, 235, 228].map(v => v * dirt); spec.headId = 'surgicalcap';
      spec.legsId = 'scrubpants';
      spec.worn = ['scrubpants'];
      spec.blood = 5 + ((r() * 5) | 0);
    }

    if (isPriest) {
      // The church's own dead shepherd: a heavy brute in a stained black cassock, white
      // clerical collar, plain black trousers and polished Oxford shoes. These three ids are
      // figure-only art - there are no player items or icons for them.
      const black = [24 + ((r() * 10) | 0), 24 + ((r() * 8) | 0), 26 + ((r() * 8) | 0)];
      spec.shirt = black;
      spec.pants = black.map(v => Math.min(255, v * 1.15));
      spec.shoes = [18, 18, 20];
      spec.armR = 0.09;
      spec.bodyId = 'cassock'; spec.legsId = 'cassockpants'; spec.feetId = 'clericalshoes';
      spec.bald = true; // a dark tonsure reads as clergy even before the collar is visible
      spec.blood = 5 + ((r() * 6) | 0);
    }

    if (isPatientBrut) {
      // The hospital's worst patient: a former patient who refused (or failed) to be discharged.
      // The Brut's mass and charge, wrapped in torn, neglected hospital pajamas - dirty cotton
      // with a ragged hem - plus blood-soaked cloth and dirty field bandages on the arms.
      const gown = [196 + ((r() * 26) | 0), 188 + ((r() * 14) | 0), 158 + ((r() * 12) | 0)].map(v => v * (0.78 + r() * 0.22));
      spec.shirt = gown; // gown body
      spec.pants = gown.map(v => v * 0.88); // same cotton, long
      spec.armR = 0.09; // the Brut's heavy arms
      spec.bodyId = 'hospitalgown'; spec.legsId = 'pajampants';
      spec.blood = 12 + ((r() * 8) | 0); // heavy gore across the gown
    }
    if (isInmate) {
      // The holding cell's dead still wear the bright orange issued jumpsuit: thin cotton,
      // no armour, pack or gear, so the figure reads as an inmate at a glance.
      const orange = [214 + ((r() * 24) | 0), 92 + ((r() * 18) | 0), 28 + ((r() * 12) | 0)];
      spec.shirt = orange; spec.pants = orange.map(v => v * 0.9);
      spec.shoes = [52, 44, 38]; spec.armR = isBrute ? 0.098 : 0.06;
      spec.bodyId = 'prisonertop'; spec.legsId = 'prisonerpants';
      spec.blood = (isBrute ? 7 : 4) + ((r() * 6) | 0);
    }
    if (isPolice) {
      // Navy duty uniform, ballistic vest, riot helmet and duty pack, straight from the station.
      spec.shirt = [32 + ((r() * 10) | 0), 49 + ((r() * 10) | 0), 84 + ((r() * 12) | 0)];
      spec.pants = spec.shirt.map(v => v * 0.72);
      spec.shoes = [20, 26, 43]; spec.armR = isBrute ? 0.095 : 0.07;
      spec.hat = [32, 49, 84]; spec.headId = 'helmet';
      spec.vestId = 'vest'; spec.vestCol = [44, 56, 82];
      spec.bagId = 'policepack'; spec.bagCol = [20, 28, 48];
      spec.blood = (isBrute ? 6 : 3) + ((r() * 6) | 0);
    }
    if (isMilitary) {
      // The compound's dead still wear their camo, plate carrier, helmet and pack.
      const camo = [107 + ((r() * 14) | 0), 112 + ((r() * 14) | 0), 72 + ((r() * 10) | 0)];
      spec.shirt = camo; spec.pants = camo.map(v => v * 0.66);
      spec.shoes = [122, 98, 70]; spec.armR = isBrute ? 0.1 : 0.075;
      spec.hat = [74, 80, 54]; spec.headId = 'milhelmet';
      spec.vestId = 'milvest'; spec.vestCol = [75, 81, 54];
      spec.bagId = 'milpack'; spec.bagCol = [74, 80, 54];
      spec.blood = (isBrute ? 7 : 4) + ((r() * 6) | 0);
    }
    if (isWorker) {
      // Warehouse staff in a dirty hi-vis tabard and a scuffed hard hat. Workwear is
      // figure-only right now: no armour stats or loot are granted by these visual pieces.
      const hiVis = [232 + ((r() * 20) | 0), 168 + ((r() * 20) | 0), 18 + ((r() * 12) | 0)];
      const dirt = 0.72 + r() * 0.18;
      spec.shirt = [92, 96, 100].map(v => v * dirt);          // grey work shirt
      spec.pants = [86, 80, 64].map(v => v * dirt);          // khaki work trousers
      spec.shoes = [46, 40, 34];
      spec.armR = 0.062;
      spec.vestId = 'hivisvest'; spec.vestCol = hiVis.map(v => v * (0.82 + r() * 0.16));
      spec.hat = hiVis.map(v => v * dirt); spec.headId = 'hardhat';
      spec.blood = 4 + ((r() * 6) | 0);
    }
    // Legs and footwear. drawLegs falls back to shorts + barefoot when these are unset, which
    // made every zombie look like it was in summer shorts with no shoes. Uniformed dead keep
    // full-length duty trousers and boots; civilians get a believable mix of long trousers,
    // shorts and ragged/bare legs.
    if (isPolice) {
      spec.legsId = 'policepants'; spec.pants = [28 + ((r() * 10) | 0), 42 + ((r() * 10) | 0), 74];
      spec.feetId = 'policeboots'; spec.shoes = [20, 26, 43];
    } else if (isMilitary) {
      spec.legsId = 'milpants'; spec.feetId = 'milboots'; spec.shoes = [122, 98, 70];
    } else if (isDoctor) {
      spec.feetId = 'sneakers'; spec.shoes = [210, 212, 205];
    } else if (isNurse) {
      spec.feetId = 'sneakers'; spec.shoes = [214, 214, 206];
    } else if (isWorker) {
      spec.legsId = 'cargopants'; spec.pants = [96, 92, 72].map(v => v * (0.7 + r() * 0.15));
      spec.feetId = 'boots'; spec.shoes = [54, 44, 34];
    } else if (isPriest) {
      // Keep the figure-only cassock trousers and polished shoes set in the priest block above.
      spec.legsId = 'cassockpants'; spec.feetId = 'clericalshoes';
    } else if (isPatientBrut) {
      // Torn hospital night trousers, same cotton as the gown. No issued boots - a patient's
      // nightclothes came off the bed, not the supply closet.
      spec.legsId = 'pajampants';
    } else if (isInmate) {
      // Issued cells did not come with boots: most inmates are barefoot, some still have the
      // cheap shoes they were arrested in. The orange trousers cover the whole leg either way.
      if (r() < 0.55) { spec.feetId = 'barefoot'; spec.shoes = [58, 50, 44]; }
      else { spec.feetId = 'casualshoes'; spec.shoes = [42, 36, 32]; }
    } else {
      const lv = r();
      if (lv < 0.55) { // full-length trousers
        const style = r(), wear = 0.62 + r() * 0.25;
        if (style < 0.4) { spec.legsId = 'jeans'; spec.pants = [64, 84, 124].map(v => v * wear); }
        else if (style < 0.65) { spec.legsId = 'trousers'; spec.pants = [78, 80, 86].map(v => v * wear); }
        else if (style < 0.85) { spec.legsId = 'cargopants'; spec.pants = [92, 94, 72].map(v => v * wear); }
        else { spec.legsId = 'tracksuit'; spec.pants = [70, 76, 92].map(v => v * wear); }
        const ft = r();
        if (ft < 0.38) { spec.feetId = 'sneakers'; spec.shoes = [200, 200, 190]; }
        else if (ft < 0.58) {
          spec.feetId = 'casualshoes';
          const shades = DSZ.CLOTH_TINTS && DSZ.CLOTH_TINTS.casualshoes;
          spec.shoes = shades ? hexRgb(shades[(r() * shades.length) | 0]) : [42, 42, 46];
        }
        else if (ft < 0.82) { spec.feetId = 'boots'; spec.shoes = [70, 54, 40]; }
        else { spec.feetId = 'runners'; spec.shoes = [90, 100, 120]; }
      } else if (lv < 0.85) { // shorts, with shoes more often than not
        spec.legsId = 'shorts';
        const shades = DSZ.CLOTH_TINTS && DSZ.CLOTH_TINTS.shorts;
        const picked = shades ? hexRgb(shades[(r() * shades.length) | 0], 0.68 + r() * 0.2) : null;
        spec.pants = picked || [125, 118, 98].map(v => v * (0.62 + r() * 0.25));
        if (r() < 0.7) { spec.feetId = 'sneakers'; spec.shoes = [190, 188, 175]; }
        else { spec.feetId = 'barefoot'; }
      } else { // ragged, bare legs
        spec.legsId = 'bare'; spec.feetId = 'barefoot';
      }
    }
    // Torn/dirty duty uniform on some of the uniformed dead, without changing their silhouette.
    if ((isPolice || isMilitary) && r() < 0.3) {
      spec.pants = spec.pants.map(v => v * 0.76); spec.blood = (spec.blood || 3) + 3;
    }
    // A prisoner's corpse can yield the orange uniform it is wearing. The shoes are only
    // recorded when the inmate actually has a pair, so barefoot bodies do not drop footwear.
    if (isInmate) {
      spec.worn = ['prisonertop', 'prisonerpants'];
      if (spec.feetId && spec.feetId !== 'barefoot' && DSZ.ITEMS[spec.feetId]) spec.worn.push(spec.feetId);
    }
    // Civilian dead wear real player clothing ids, so the figure and a corpse's possible loot
    // describe the same outfit. Common shirts are weighted heavily; coats and armour stay rare.
    if (!isPolice && !isMilitary && !isDoctor && !isInmate && !isWorker && !isPatientBrut && !isPriest && !isNurse) {
      const body = U.weighted(r, [['tshirt', 5], ['flannel', 4], ['hoodie', 3], ['sweater', 3], ['jacket', 3], ['leather', 1.2], ['raincoat', 1], ['padded', 0.7], ['wintercoat', 0.6]]);
      spec.bodyId = body;
      spec.fullSleeve = ['wintercoat', 'raincoat', 'jacket', 'hoodie', 'sweater', 'padded'].indexOf(body) >= 0;
      const col = hexRgb(DSZ.ITEMS[body] && DSZ.ITEMS[body].col, 0.5 + r() * 0.28);
      if (col) spec.shirt = col;
      spec.worn = [body];
      if (spec.legsId && DSZ.ITEMS[spec.legsId]) spec.worn.push(spec.legsId);
      if (spec.feetId && DSZ.ITEMS[spec.feetId]) spec.worn.push(spec.feetId);
      if (spec.headId === 'cap' || spec.headId === 'buckethat') spec.worn.push(spec.headId);
    }
    spec.style=(seed&3) | (type==='crawler'?4:0);
    // Independent of the uniform/loot RNG and stable across reloads.
    spec.decay=(seed>>>2)%3;
    spec.eye=spec.decay===0?'#d98865':'#ddd8a5';
    const tint=[[1,.94,.96],[.87,.95,.9],[.82,.83,.88]][spec.decay];
    spec.skin=spec.skin.map((n,i)=>n*tint[i]);
    return spec;
  };
  Fig.SKIN = SKIN;
})();

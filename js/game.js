/* Dead SectorZ — game state & player logic: survival, control, interaction, building, saving */
(function () {
  'use strict';
  const DSZ = window.DSZ, U = DSZ.U, C = DSZ.C, W = DSZ.World, O = DSZ.O, D = DSZ.OBJDEF, I = DSZ.ITEMS, Inv = DSZ.Inv, E = DSZ.Ents, A = DSZ.Audio, In = DSZ.Input;
  const Game = DSZ.Game = { S: null };
  const rnd = () => Math.random();

  // ---------------------------------------------------------------- new game
  Game.newGame = function (seed, saved) {
    seed = seed || ((Math.random() * 1e9) | 0);
    // Difficulty: a loaded save keeps its own; a fresh game uses the chosen setting.
    const diffKey = (saved && saved.difficulty) || DSZ.settings.difficulty || 'normal';
    const difficulty = DSZ.DIFF_KEYS.indexOf(diffKey) >= 0 ? diffKey : 'normal';
    DSZ.DIFFCUR = DSZ.DIFF[difficulty];
    // Old saves predate the start-house bathroom. Regenerate their exact world without it; a new
    // game (or a save made after the bathroom existed) gets the bathroom as part of generation.
    DSZ.Gen.allowBathroom = !saved || !!saved.bathroom;
    DSZ.Gen.starterRooms = saved ? saved.starterRooms || false : 2;
    DSZ.Gen.townRooms = !saved || !!saved.townRooms;
    DSZ.Gen.generate(seed);
    DSZ.Gen.allowBathroom = true;
    const Gn = DSZ.Gen;
    const S = Game.S = {
      // Saves made before mode selection used nightly waves.
      worldMode: saved ? (saved.worldMode || 'horde') : DSZ.settings.worldMode,
      seed, time: 0, hour: C.START_HOUR, day: 1, difficulty: difficulty, cam: { x: 0, y: 0, zoom: 1, tz: 1, shake: 0 }, player: null, zombies: [], cars: [], drops: [], particles: [], decals: [], tracks: [], snowCover: 0, bullets: [], glowLights: [], noiseEvents: [],
      // Impaired state (drunk/broken visual/audio effect when in start house)
      impaired: false, impairTimer: 0,
      weather: { rain: 0, wetRoad: 0, target: 0, snow: 0, targetSnow: 0, temp: 12, anom: -6 + Math.random() * 10, front: 'clear', phase: 'hold', dur: 90, pt: 90, peak: 0, flash: 0, thunder: 0, lt: 30 }, stats: { kills: 0, distance: 0, looted: 0, built: 0 }, muzzle: 0, focus: null, build: { active: false, def: null, tile: null, ok: false, rot: 0, tab: 'Walls', itemId: null },
      carInput: { thr: 0, str: 0, hand: false }, toasts: [], state: 'play', search: null, prying: null, sleeping: null, spawnT: 20, saveT: 60, cinema: 0, paused: false, mouse: { wx: 0, wy: 0 },
      horde: { night: 0, active: false, announced: false, surgeT: 0, spawned: 0, left: 0, nights: 0 },
      // First-night objectives: 0 find a radio, 1 close two doors, 2 survive until dawn.
      objectives: { step: 0, doors: [], done: false, phase: 0, buildBase: 0, built: 0, repaired: false }
    };
    const sp = Gn.playerSpawn;
    const p = S.player = {
      x: sp[0], y: sp[1], ang: 1, aimAng: 1, hp: 100, food: 82, water: 78, stamina: 100, energy: 90, infection: 0, bleed: 0, broken: false, dead: false, driving: null, impaired: false, impairTimer: 0,
      pose: { arms: 'walk', af: 0, legs: 'idle', lf: 0 }, look: {}, heldDef: null, lightDef: null, lightOn: false, lightFlick: 0, flash: 0, hurt: 0, muzzle: 0, moving: false, running: false, runToggle: false, aiming: false, sneak: false, crouch: false, strength: 0,
      inv: Inv.newPlayer(), appearance: { skin: '#d6a680', hair: '#462e1c', bald: false, hairStyle: 'short' }, ph: 0, atk: 0, atkT: 0, atkDone: true, cool: 0, reload: 0, stepT: 0, use: null, sprite: null, vx: 0, vy: 0, speed: 0
    };
    // starter kit (bare hands: the bat is a world pickup now)
    const P = p.inv;
    Inv.equip(P, Inv.make('fannypack'));
    P.equip.light = Inv.make('flashlight', 1, { bat: 100 });
    Inv.give(P, Inv.make('hammer')); Inv.give(P, Inv.make('bandage', 2)); Inv.give(P, Inv.make('water')); Inv.give(P, Inv.make('beans'));
    // difficulty: starting supplies (a new game only - loaded saves restore their own).
    // Food/water start values scale, and the easy/hard extremes hand out one extra or one
    // fewer water/beans, so a fresh start feels meaningfully different without new items.
    const Ds = DSZ.DIFFCUR;
    if (!saved && Ds && Ds.start !== 1) {
      p.food = Math.min(100, Math.round(p.food * Ds.start));
      p.water = Math.min(100, Math.round(p.water * Ds.start));
      if (Ds.start > 1) { Inv.give(P, Inv.make('water')); Inv.give(P, Inv.make('beans')); }
      else if (Ds.start < 1) { Inv.take(P, 'water', 1); }
    }
    P.sel = -1;
    // world population (Gen.generate already scaled the list by difficulty density)
    if (S.worldMode === 'living') DSZ.Population.init(S, saved && saved.population);
    else for (const z of Gn.zombieSpawns) E.spawnZombie(S, z[0], z[1], z[2], undefined, z[3]);
    // static scene dressing queued by the generator (hospital blood pools)
    for (const d of Gn.decals || []) E.decal(S, d);
    for (const c of Gn.carSpecs) E.spawnCar(S, c);
    // guarantee a drivable car near the start
    let best = null, bd = 1e9; for (const c of S.cars) { const d = Math.hypot(c.x - sp[0], c.y - sp[1]); if (d < bd && d > 4 && c.kind !== 'police' && !W.insideBuilding(c.x, c.y)) { bd = d; best = c; } }
    if (best) { best.state = 'ok'; best.drivable = true; best.dead = false; best.hp = 140; best.fuel = 38; best.color = best.color % 10; }
    for (const c of S.cars) if (c.state === 'ok' && c !== best && Math.random() < 0.4) c.fuel = 5 + Math.random() * 25;
    S.cam.x = p.x; S.cam.y = p.y;
    // the companion. Spawned next to the player on a new game; a loaded save restores its own
    // position in applySave, which runs just below.
    DSZ.Dog.spawn(S);
    Game.refreshEquipVisuals(S);
    if (saved) Game.applySave(S, saved);
    // new games start bare-handed: the bat lies on the floor near the spawn.
    // Loaded saves keep whatever the player already has (no duplicates, no extra spawns).
    else { Game.placeStarterBat(S); Game.placeGuaranteedAxes(S); }
    // god mode (admin): start empty with an empty pack; gear comes from the admin list
    if (DSZ.settings.godmode) Game.godKit(S);
    Game.toast(S, S.worldMode === 'living' ? 'Living Dead World · Stay quiet. Noise draws the dead.' : 'Horde Mode · Prepare for nightly waves.');
    DSZ.emit('newgame', S);
    return S;
  };

  Game.toast = function (S, text, kind) { S = S || Game.S; if (!S) return; S.toasts.push({ text, kind: kind || '', t: 4.5 }); if (S.toasts.length > 6) S.toasts.shift(); };
  Game.dropItem = function (S, x, y, item) { S.drops.push({ x: x + (Math.random() - 0.5) * 0.6, y: y + (Math.random() - 0.5) * 0.6, item }); };
  Game.dropFn = S => it => Game.dropItem(S, S.player.x, S.player.y, it);
  // Put the starting baseball bat on a tile the player can actually walk to. A flood fill from
  // the spawn over walkable tiles, nearest first. The old ring scan only checked that the tile
  // itself was free, so the bat could land in a nook that walls or furniture had cut off from
  // the room; the tile was legal but unreachable.
  Game.placeStarterBat = function (S) {
    const p = S.player;
    if (Inv.has(p.inv, 'bat')) return;
    if (S.drops.some(d => d.item && d.item.id === 'bat')) return;
    const bx = Math.floor(p.x), by = Math.floor(p.y), inHouse = W.insideBuilding(p.x, p.y);
    const key = (x, y) => x + ',' + y;
    const seen = new Set([key(bx, by)]);
    const q = [[bx, by, 0]];
    let spot = null;
    for (let i = 0; i < q.length; i++) {
      const [x, y, d] = q[i];
      if (d > 4) break;
      if (d > 0 && W.inb(x, y) && !W.isSolid(x, y) && (!inHouse || W.insideBuilding(x + 0.5, y + 0.5))) {
        spot = [x + 0.5, y + 0.5];
        break;
      }
      if (d === 4) continue;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (!W.inb(nx, ny) || W.isSolid(nx, ny)) continue;
        const k = key(nx, ny); if (seen.has(k)) continue;
        seen.add(k); q.push([nx, ny, d + 1]);
      }
    }
    if (!spot) spot = [p.x, p.y];
    Game.dropItem(S, spot[0], spot[1], Inv.make('bat', 1, { dur: 55 }));
  };
  // Guaranteed fire axes for a fresh world: Warehouse, Hardware Store and one random house,
  // plus a small chance in the start house. Uses its own seeded stream so world generation
  // (and therefore existing seeds and saves) is never reshuffled.
  Game.placeGuaranteedAxes = function (S) {
    const W = DSZ.World, G = DSZ.Gen, O = DSZ.O, Inv = DSZ.Inv;
    const r = DSZ.U.mulberry32((S.seed ^ 0x41e22026) >>> 0);
    const dropAxe = (b, prefer) => {
      if (!b) return false;
      const free = (x, y) => x > b.x && x < b.x + b.w - 1 && y > b.y && y < b.y + b.h - 1
        && W.inb(x, y) && !W.isSolid(x, y) && !W.getObj(x, y) && W.buildingAt(x, y) === b;
      let spot = null;
      // Put it right beside a workbench / hardware shelf when possible, so it reads as a tool.
      if (prefer) for (const o of b.props || []) if (o.t === prefer) {
        for (let dy = -1; dy <= 1 && !spot; dy++) for (let dx = -1; dx <= 1 && !spot; dx++) {
          if (Math.abs(dx) + Math.abs(dy) !== 1) continue;
          const x = o.x + dx, y = o.y + dy;
          if (free(x, y)) spot = [x + .5, y + .5];
        }
        if (spot) break;
      }
      if (!spot) {
        const tiles = [];
        for (let y = b.y + 1; y < b.y + b.h - 1; y++) for (let x = b.x + 1; x < b.x + b.w - 1; x++) if (free(x, y)) tiles.push([x + .5, y + .5]);
        if (!tiles.length) return false;
        spot = tiles[(r() * tiles.length) | 0];
      }
      Game.dropItem(S, spot[0], spot[1], Inv.make('axe', 1, { dur: 70 + ((r() * 31) | 0) }));
      return true;
    };
    dropAxe(W.blds.find(b => b && b.kind === 'warehouse'), O.WORKBENCH);
    const hwShops = W.blds.filter(b => b && b.kind === 'shop' && b.shop === 'hardware');
    dropAxe(hwShops.length ? hwShops[(r() * hwShops.length) | 0] : null, O.SHELF);
    const houses = W.blds.filter(b => b && b.kind === 'house' && b !== G.startHouse);
    if (houses.length) dropAxe(houses[(r() * houses.length) | 0], null);
    if (r() < 0.2) dropAxe(G.startHouse, null);
  };
  // a just-picked weapon goes straight into the hotbar so it is ready to use
  Game.equipPicked = function (S, it) {
    const P = S.player.inv;
    const at = P.hot.indexOf(it);
    if (at >= 0) { P.sel = at; return; }
    const slot = P.hot.indexOf(null);
    if (slot < 0) return; // hotbar full - it stays in the inventory
    Inv.removeItem(P, it);
    P.hot[slot] = it; P.sel = slot;
  };
  // Starter gear every new player gets. A ground pickup may replace it, so a survivor who
  // starts in the free t-shirt, shorts and fanny pack can put on real clothes when they find
  // them instead of dragging them out of the bag first.
  const STARTER_GEAR = { body: 'tshirt', legs: 'shorts', bag: 'fannypack' };
  // The equipment slot a ground pickup would go on right now, or null when the slot already
  // holds something the player picked. Clothes and bags only, so a flashlight is untouched.
  Game.autoEquipSlot = function (P, it) {
    const d = I[it.id];
    const slot = d.type === 'clothes' ? d.slot : d.type === 'bag' ? 'bag' : null;
    if (!slot) return null;
    const cur = P.equip[slot];
    if (!cur) return slot;
    return cur.id !== it.id && cur.id === STARTER_GEAR[slot] ? slot : null;
  };
  // Ground pickup: wear what was found when that slot is still bare (or starter gear), else
  // put it in the inventory. Equipping first means a full inventory never blocks a pair of
  // boots the survivor can simply put on.
  Game.pickUpDrop = function (S, d) {
    const p = S.player, it = d.item;
    if (Game.autoEquipSlot(p.inv, it) && Inv.equip(p.inv, it, Game.dropFn(S))) {
      const i = S.drops.indexOf(d); if (i >= 0) S.drops.splice(i, 1);
      Game.refreshEquipVisuals(S); A.play('pickup');
      Game.toast(S, 'Equipped ' + I[it.id].name);
      return true;
    }
    const left = Inv.give(p.inv, it);
    if (left) { Game.toast(S, 'Not enough space'); return false; }
    const i = S.drops.indexOf(d); if (i >= 0) S.drops.splice(i, 1);
    A.play('pickup');
    if (it.id === 'bat') Game.equipPicked(S, it);
    Game.toast(S, 'Picked up ' + I[it.id].name + (it.q > 1 ? ' x' + it.q : ''));
    return true;
  };
  // God mode (admin): start with an empty inventory. The player gets nothing pre-packed - every
  // item, including the military set, is spawned from the admin list instead. The one exception
  // is an empty police pack: without storage, admin-spawned items would fall straight to the floor.
  Game.godKit = function (S) {
    const p = S.player, P = p.inv;
    // Start clean so enabling god mode mid-run also clears whatever the player was carrying.
    for (const g of Inv.grids(P)) g.items.length = 0;
    for (let i = 0; i < P.hot.length; i++) P.hot[i] = null;
    for (const k in P.equip) P.equip[k] = null;
    Inv.refreshAll(P, Game.dropFn(S));
    // Admin dress: the Santa outfit with a sack on the back (which also supplies the grid for
    // admin-spawned items, replacing the old police backpack).
    Inv.equip(P, Inv.make('santasack'), Game.dropFn(S));
    Inv.equip(P, Inv.make('santacoat'), Game.dropFn(S));
    Inv.equip(P, Inv.make('santapants'), Game.dropFn(S));
    Inv.equip(P, Inv.make('santaboots'), Game.dropFn(S));
    Inv.equip(P, Inv.make('santahat'), Game.dropFn(S));
    Game.refreshEquipVisuals(S);
    Game.toast(S, 'God mode: Santa gear equipped. Spawn items from the admin list.');
  };

  // ---------------------------------------------------------------- equipment visuals
  const hexRgb = h => { const m = /^#([0-9a-f]{6})$/i.exec(h || ''); return m ? [1, 3, 5].map(i => parseInt(m[1].slice(i - 1, i + 1), 16)) : null; };
  const CLOTH_COL = { jacket: [74, 90, 106], hoodie: [106, 74, 74], flannel: [156, 58, 52], sweater: [184, 134, 46], leather: [62, 46, 38], padded: [56, 65, 78], raincoat: [200, 168, 40], wintercoat: [165, 96, 44], vest: [44, 56, 82], helmet: [32, 48, 82], policeshirt: [32, 49, 84], policepants: [28, 42, 74], policeboots: [20, 26, 43], milhelmet: [74, 80, 54], miltop: [107, 112, 72], milpants: [107, 112, 72], milboots: [122, 98, 70], milvest: [75, 81, 54], milpack: [74, 80, 54], cap: [42, 58, 90], beanie: [122, 74, 74], buckethat: [106, 106, 82], boots: [90, 64, 40], backpack: [92, 106, 70], bigpack: [138, 74, 48], policepack: [20, 28, 48], fannypack: [74, 74, 82], tshirt: [232, 232, 232], shorts: [200, 180, 138], jeans: [58, 90, 140], trousers: [138, 143, 150], tracksuit: [60, 90, 72], cargopants: [90, 98, 72], sneakers: [138, 138, 138], casualshoes: [42, 42, 46], surgicalcoat: [58, 175, 156], scrubpants: [58, 175, 156], surgicalcap: [58, 175, 156], hardhat: [232, 180, 24], prisonertop: [228, 100, 28], prisonerpants: [212, 85, 26],
  santahat: [200, 48, 40], santacoat: [200, 48, 40], santapants: [200, 48, 40], santaboots: [36, 36, 40], santasack: [184, 44, 36] };
  // p.look carries only what the figure renderer consumes: an id per equipment slot
  // (selects the draw entry in CLOTHING/VEST/HEADWEAR/FOOTWEAR/LEGS_FIGS) and its colour
  Game.equipmentLook = function (p, e) {
    const L = {};
    // Appearance is stored on the player so the character screen can edit it independently of
    // the equipped items. Old saves have no appearance field and simply use the figure defaults.
    const ap = p.appearance || {};
    const HAIR_CUTS = ['short', 'buzz', 'bob', 'long', 'ponytail'];
    L.skinCol = hexRgb(ap.skin); L.hairCol = hexRgb(ap.hair); L.bald = !!ap.bald;
    L.hairStyle = HAIR_CUTS.indexOf(ap.hairStyle) >= 0 ? ap.hairStyle : 'short';
    if (e.body) { L.bodyId = e.body.id; L.bodyCol = (e.body.tint && hexRgb(e.body.tint)) || CLOTH_COL[e.body.id] || [90, 90, 90]; }
    if (e.vest) { L.vestId = e.vest.id; L.vestCol = CLOTH_COL[e.vest.id] || [58, 64, 70]; }
    if (e.head) { L.headId = e.head.id; L.headCol = (e.head.tint && hexRgb(e.head.tint)) || CLOTH_COL[e.head.id] || [80, 80, 80]; }
    if (e.feet) { L.feetId = e.feet.id; L.feetCol = hexRgb(e.feet.tint) || CLOTH_COL[e.feet.id] || hexRgb(I[e.feet.id].col) || [90, 90, 90]; }
    if (e.legs) { L.legsId = e.legs.id; L.legsCol = (e.legs.tint && hexRgb(e.legs.tint)) || CLOTH_COL[e.legs.id] || [84, 98, 126]; }
    if (e.bag) { L.bagId = e.bag.id; L.bagCol = (e.bag.tint && hexRgb(e.bag.tint)) || CLOTH_COL[e.bag.id]; }
    return L;
  };
  Game.refreshEquipVisuals = function (S) {
    const p = S.player, e = p.inv.equip;
    p.look = Game.equipmentLook(p, e);
    const lt = e.light; p.lightDef = lt ? Object.assign({}, I[lt.id], { id: lt.id }) : null;
    if (!lt) p.lightOn = false;
  };
  Game.setAppearance = function (S, key, value) {
    S = S || Game.S; const p = S.player;
    if (!p.appearance) p.appearance = { skin: '#d6a680', hair: '#462e1c', bald: false, hairStyle: 'short' };
    p.appearance[key] = value;
    Game.refreshEquipVisuals(S);
  };
  function held(S) { const P = S.player.inv; return P.sel >= 0 ? P.hot[P.sel] : null; }
  Game.held = held;

  // ---------------------------------------------------------------- damage / death
  Game.hurtPlayer = function (S, dmg, sx, sy, type, src) {
    const p = S.player; if (p.dead) return;
    if (DSZ.settings.godmode) return; // admin: take no damage at all
    const armor = Inv.armor(p.inv), red = type === 'bite' ? Math.min(0.8, armor / 100 * 0.85) : (type === 'blast' || type === 'crash' ? Math.min(0.4, armor / 150) : type === 'fire' ? Math.min(0.5, armor / 200) : type === 'poison' ? 0 : 0);
    dmg *= (1 - red);
    p.hp -= dmg; p.hurt = 0.55; S.cam.shake = Math.min(1.2, (S.cam.shake || 0) + 0.35);
    A.play('hurt', p.x, p.y, 1); if (type === 'bite') A.play('bite', p.x, p.y, 1); if (type === 'fire') A.play('fire', p.x, p.y, 0.7);
    E.blood(S, p.x, p.y, Math.atan2(p.y - sy, p.x - sx), 6, 0.3);
    // Apply type effects
    if (type === 'bite') {
      const inf = DSZ.DIFFCUR ? DSZ.DIFFCUR.infect : 1;
      if (Math.random() < 0.3 * (1 - red)) { p.bleed = Math.min(3, p.bleed + 1); Game.toast(S, 'You are bleeding!', 'bad'); }
      if (Math.random() < 0.16 * inf * (1 - red) && p.infection <= 0) { p.infection = 5; Game.toast(S, 'You were bitten... infected.', 'bad'); }
    }
    if (type === 'crash' && dmg > 18 && Math.random() < 0.35 && !p.broken) { p.broken = true; Game.toast(S, 'Your leg is broken!', 'bad'); }
    if (type === 'fire') { p.onFire = true; p.fireTimer = (p.fireTimer || 0) + 1; }
    if (type === 'poison') { p.poisonTimer = (p.poisonTimer || 0) + 1; p.hp = Math.max(0, p.hp - dmg * 0.1); } // initial tick
    if (p.hp <= 0) Game.die(S, type);
  };
  Game.die = function (S, cause) {
    const p = S.player; if (p.dead) return; p.dead = true; p.hp = 0; S.state = 'dead'; S.deathCause = cause;
    if (p.driving) Game.exitCar(S, true);
    E.blood(S, p.x, p.y, 0, 18, 1.0); A.engine(false);
    DSZ.emit('death', S);
  };

  // ---------------------------------------------------------------- items
  // Fire extinguisher: put out the player's own fire, burning cars and burning barrels nearby.
  // Player-built campfires and furnaces are left alone - those are deliberate heat/craft stations.
  Game.extinguishNearby = function (S) {
    const p = S.player, out = [];
    if (p.onFire) { p.onFire = false; p.fireTimer = 0; out.push('player'); }
    for (const c of S.cars) {
      if (!c.fire || Math.hypot(c.x - p.x, c.y - p.y) > DSZ.CarArt.reach(c.kind) + 2.2) continue;
      c.fire = false; c.fireT = 0;
      if (!c.dead) c.hp = Math.max(c.hp, (c.maxhp || 140) * 0.15); // prevent instant re-ignition
      out.push('car');
    }
    const tx = Math.floor(p.x), ty = Math.floor(p.y);
    for (let y = ty - 3; y <= ty + 3; y++) for (let x = tx - 3; x <= tx + 3; x++) {
      const o = W.getObj(x, y); if (!o || !D[o.t].fire || o.lit === false) continue;
      if (o.t === O.BFIRE || o.t === O.BFURNACE) continue;
      if (Math.hypot(x + 0.5 - p.x, y + 0.5 - p.y) > 3) continue;
      o.lit = false; if (o.light) { W.removeLight(o.light); o.light = null; }
      DSZ.Render.dirtyAt(x, y); out.push('fire');
    }
    return out.length;
  };
  Game.useItem = function (S, it) {
    const p = S.player, d = I[it.id], P = p.inv; if (p.dead) return false;
    const consume = () => { if (DSZ.settings.godmode) return; it.q -= 1; if (it.q <= 0) Inv.removeItem(P, it); }; // god mode: items are never used up
    switch (d.type) {
      case 'food': case 'drink': {
        p.food = Math.min(100, p.food + (d.food || 0)); p.water = Math.min(100, p.water + (d.water || 0));
        if (d.sick && Math.random() < 0.6) { p.infection = Math.max(p.infection, 0) + d.sick * 0.4; Game.toast(S, 'That made you queasy.', 'bad'); }
        if (d.heal) p.hp = Math.min(100, p.hp + d.heal);
        A.play(d.drinkSnd || d.eatSnd || 'eat'); consume();
        if (d.empty) Game.giveOrDrop(S, Inv.make(d.empty)); Game.toast(S, (d.type === 'food' ? 'Ate ' : 'Drank ') + d.name); return true;
      }
      case 'med': {
        if (d.fix) { if (!p.broken) { Game.toast(S, 'No fracture to treat.'); return false; } p.broken = false; }
        if (d.cure) { p.infection = Math.max(0, p.infection - 70); if (p.infection < 20) p.infection = 0; }
        if (d.bleed) p.bleed = Math.max(0, p.bleed - (d.id === 'medkit' ? 3 : 1));
        if (d.heal) p.hp = Math.min(100, p.hp + d.heal);
        if (d.pain) p.hp = Math.min(100, p.hp + 6);
        // Fire extinguisher: only fires something actually (car, barrel, self) - never on an empty click.
        if (d.id === 'fireextinguisher') {
          const n = Game.extinguishNearby(S);
          if (!n) { Game.toast(S, 'No fire nearby.'); return false; }
          Game.toast(S, n > 1 ? 'Put out ' + n + ' fires.' : 'You put out the fire.');
        }
        // Antibiotics: cure poison
        if (d.id === 'antibiotics' && p.poisonTimer > 0) { p.poisonTimer = 0; Game.toast(S, 'Antibiotics cured the poison.'); }
        A.play(d.snd || 'bandage'); consume();
        if (d.id !== 'fireextinguisher') Game.toast(S, 'Used ' + d.name);
        return true;
      }
      case 'clothes': case 'bag': case 'light': { Inv.equip(P, it, Game.dropFn(S)); Game.refreshEquipVisuals(S); A.play('click'); return true; }
      case 'melee': case 'gun': {
        let slot = P.hot.indexOf(null); if (P.hot.indexOf(it) >= 0) { P.sel = P.hot.indexOf(it); return true; }
        if (slot < 0) { Game.toast(S, 'Hotbar full'); return false; }
        Inv.removeItem(P, it); P.hot[slot] = it; P.sel = slot; A.play('click'); return true;
      }
      case 'tool': if (d.id === 'map') { DSZ.UI && DSZ.UI.openMap(); return true; } return false;
      case 'mat': if (d.id === 'battery') { const fl = P.equip.light; if (fl && fl.bat !== undefined && fl.bat < 90) { fl.bat = 100; consume(); Game.toast(S, 'Flashlight recharged'); A.play('click'); return true; } } return false;
      case 'misc': if (it.id === 'bbench') { // carried workbench: enter placement mode, consume only on a confirmed placement
        if (p.driving) { Game.toast(S, 'Not while driving.'); return false; }
        const def = DSZ.BUILD.find(d => d.obj === O.BWORKBENCH); if (!def) return false;
        Game.setBuild(S, true); S.build.def = def; S.build.itemId = 'bbench';
        if (DSZ.UI && DSZ.UI.open.win) DSZ.UI.closeWin();
        A.play('click'); Game.toast(S, 'Place the Workbench: click to set it down, R rotate, right-click to cancel');
        return true;
      } return false;
      case 'fuel': return Game.refuelNearby(S, it);
      default: return false;
    }
  };
  Game.giveOrDrop = function (S, it) { const left = Inv.give(S.player.inv, it); if (left) Game.dropItem(S, S.player.x, S.player.y, left); };
  Game.refuelNearby = function (S, it) {
    const p = S.player; if (!it) { for (const x of Inv.all(p.inv)) if (x.id === 'gascan' && x.fuel > 0) { it = x; break; } }
    if (!it || !(it.fuel > 0)) { Game.toast(S, 'You need a gas can with fuel.'); return false; }
    let car = p.driving, nearest = Infinity;
    if (!car) for (const c of S.cars) {
      if (!c.drivable) continue;
      const gap = Math.hypot(c.x-p.x,c.y-p.y);
      if (gap < DSZ.CarArt.reach(c.kind)+1.5 && gap < nearest) { nearest = gap; car = c; }
    }
    if (!car) { Game.toast(S, 'No vehicle nearby.'); return false; }
    const amt = Math.min(it.fuel, car.maxfuel - car.fuel); if (amt <= 0.5) { Game.toast(S, 'Tank is full.'); return false; }
    it.fuel -= amt; if (DSZ.settings.godmode) it.fuel = Math.max(it.fuel, it.maxfuel || 100); // god mode: endless fuel
    car.fuel += amt;
    if (car === p.driving && !car.engineOn && car.hp > 0) { car.engineOn = true; A.play('click'); }
    A.play('drink'); Game.toast(S, 'Added ' + Math.round(amt) + ' fuel'); return true;
  };
  // Roadside wrecks are repairable too: once a kit brings their hull back up they become
  // drivable. Only burnt-out shells (dead) are beyond saving.
  Game.findRepairCar = function (S) {
    const p = S.player;
    if (p.driving) return p.driving;
    let best = null, bd = Infinity;
    for (const c of S.cars) {
      if (!(c.drivable || (c.state === 'wreck' && !c.dead))) continue;
      const d = Math.hypot(c.x - p.x, c.y - p.y);
      if (d < DSZ.CarArt.reach(c.kind) + 1.5 && d < bd) { bd = d; best = c; }
    }
    return best;
  };
  // Spare parts needed to bring a wreck back to running order: tyres only when wheels are missing.
  Game.carRepairNeeds = function (S, car) {
    const P = S.player.inv, out = [];
    if (DSZ.settings.godmode) return out;
    const tires = DSZ.CarArt.missingWheels(car.kind, car.color, car.state);
    if (tires > 0 && Inv.count(P, 'tire') < tires) out.push(tires > 1 ? tires + ' Tires' : 'a Tire');
    return out;
  };
  Game.repairNearby = function (S, target) {
    const p = S.player;
    const car = target || Game.findRepairCar(S);
    if (!car) { Game.toast(S, 'No repairable vehicle nearby.'); return false; }
    const max = car.maxhp || 140;
    if (car.hp >= max) { Game.toast(S, 'Vehicle is fine.'); return true; }
    // Check every part before spending anything, so a missing wire, plug or tyre costs no kit.
    const needs = Game.carRepairNeeds(S, car);
    if (needs.length) { Game.toast(S, 'Needs ' + needs.join(' + ') + ' to get this vehicle running.'); return false; }
    if (!Inv.take(p.inv, 'repairkit', 1)) { Game.toast(S, 'No repair kit.'); return false; }
    // Restore 20% of the vehicle's own hull, not a fixed 100-point cap: armoured cars carry
    // more. Inv.take removes the kit (and its stack) through the normal inventory path.
    const restore = Math.min(Math.round(max * 0.2), max - car.hp);
    const wasWreck = !car.drivable;
    const tires = DSZ.CarArt.missingWheels(car.kind, car.color, car.state);
    car.hp += restore;
    if (car.smoke && car.hp >= max * 0.3) car.smoke = 0;
    if (wasWreck && car.hp >= max * 0.3) {
      if (tires) Inv.take(p.inv, 'tire', tires);
      car.drivable = true; car.state = 'ok';
      if (car.fuel < 10) car.fuel = 10; // enough to drive it away; refuel with a gas can
      Game.toast(S, tires ? 'Vehicle restarted. Fitted ' + (tires > 1 ? tires + ' tires' : 'a tire') + '.' : 'Vehicle restarted.');
    }
    A.play('build', car.x, car.y, 0.7);
    E.sparks(S, car.x, car.y, 0.8, 5);
    if (S.objectives && S.objectives.phase === 1) S.objectives.repaired = true;
    Game.toast(S, 'Restored ' + restore + ' hull'); return true;
  };
  Game.toggleLight = function (S) {
    const p = S.player, L = p.inv.equip.light; if (!L) { Game.toast(S, 'No light equipped.'); return; }
    if (!p.lightOn) {
      if (L.bat !== undefined && L.bat <= 0) { const b = Inv.count(p.inv, 'battery'); if (b > 0) { Inv.take(p.inv, 'battery', 1); L.bat = 100; Game.toast(S, 'Changed batteries'); } else { Game.toast(S, 'Batteries are dead.'); return; } }
      if (L.burn !== undefined && L.burn <= 0) { Game.toast(S, 'It has burned out.'); return; }
      if ((L.id === 'torch' || L.id === 'lantern') && !(Inv.has(p.inv, 'lighter') || Inv.has(p.inv, 'matches'))) { Game.toast(S, 'You need a lighter or matches.'); return; }
    }
    p.lightOn = !p.lightOn; A.play('click');
  };
  Game.dropSelected = function (S) { const P = S.player.inv; if (P.sel >= 0 && P.hot[P.sel]) { Game.dropItem(S, S.player.x + Math.cos(S.player.ang) * 0.8, S.player.y + Math.sin(S.player.ang) * 0.8, P.hot[P.sel]); P.hot[P.sel] = null; P.sel = -1; } };
  Game.reload = function (S) {
    const p = S.player, it = held(S); if (!it || I[it.id].type !== 'gun' || p.reload > 0) return;
    const d = I[it.id]; if (it.mag >= d.mag) return; const have = Inv.count(p.inv, d.ammo);
    if (have <= 0) { Game.toast(S, 'No ammo (' + I[d.ammo].name + ')'); return; }
    p.reload = d.reload; p.reloadItem = it; A.play('reload', p.x, p.y, 0.8);
  };

  // ---------------------------------------------------------------- base building
  Game.setBuild = function (S, on) {
    // itemId marks one-shot item placement (the portable Workbench); every entry into build
    // mode starts as a normal material build and useItem re-arms it afterwards.
    const b = S.build; b.active = on; b.itemId = null; if (on) { b.def = b.def || DSZ.BUILD[0]; b.tile = null; } else b.tile = null;
  };
  Game.placeBase = function (S, def, tx, ty, rot) {
    const o = { t: def.obj, f: rot & 3, v: 0, base: true, b: 0 }, d = D[def.obj];
    if (d.door) { o.open = false; o.locked = false; }
    if (d.cont) o.grid = Inv.grid(d.cont.w, d.cont.h);
    if (d.fire) { o.fuel = def.obj === O.BFIRE ? 90 : 60; o.lit = o.fuel > 0; }
    W.setObj(tx, ty, o);
    if (d.light || d.fire) Game.attachBaseLight(o);
    DSZ.Render.dirtyAt(tx, ty); return o;
  };
  Game.attachBaseLight = function (o) {
    const x = o.x + 0.5, y = o.y + 0.5;
    if (o.t === O.BFIRE) o.light = W.addLight({ x, y, r: 8, col: [255, 150, 60], a: 1.05, kind: 'fire', flick: 2, seed: Math.random() * 99, h: 1 });
    else if (o.t === O.BFURNACE) o.light = W.addLight({ x, y, r: 6, col: [255, 130, 50], a: 0.9, kind: 'fire', flick: 2, seed: Math.random() * 99, h: 1 });
    else if (o.t === O.BLAMP) o.light = W.addLight({ x, y, r: 8.5, col: [255, 210, 140], a: 0.95, kind: 'lamp', flick: 0, seed: Math.random() * 99, h: 2 });
  };
  Game.destroyBase = function (S, o) {
    const x = o.x, y = o.y; W.removeObj(x, y); DSZ.Render.dirtyAt(x, y); E.debris(S, x + 0.5, y + 0.5, 1, 18, '#8a6a44'); A.play('doorBreak', x + 0.5, y + 0.5, 1);
    if (o.grid) for (const it of o.grid.items) Game.dropItem(S, x + 0.5, y + 0.5, it);
  };
  function tileFree(S, tx, ty) {
    if (!W.inb(tx, ty) || W.getObj(tx, ty)) return false;
    const g = W.groundAt(tx, ty); if (g === DSZ.G.ASPHALT) return false;
    const p = S.player; if (Math.abs(p.x - (tx + 0.5)) < 0.75 && Math.abs(p.y - (ty + 0.5)) < 0.75) return false;
    for (const z of S.zombies) if (!z.dead && Math.abs(z.x - (tx + 0.5)) < 0.7 && Math.abs(z.y - (ty + 0.5)) < 0.7) return false;
    for (const c of S.cars) { if (Math.abs(c.x - tx) > 5 || Math.abs(c.y - ty) > 5) continue; for (const q of E.carCircles(c, [])) if (Math.hypot(q[0] - tx - 0.5, q[1] - ty - 0.5) < q[2]) return false; }
    return true;
  }
  function updateBuild(S, dt) {
    const b = S.build, p = S.player; if (!b.active || DSZ.UI.blockMouse()) { b.tile = null; return; }
    const tx = Math.floor(S.mouse.wx), ty = Math.floor(S.mouse.wy); b.tile = [tx, ty];
    const near = Math.hypot(tx + 0.5 - p.x, ty + 0.5 - p.y) < 5.5;
    const itemId = b.itemId; // set when the ghost places a carried item instead of a material build
    const haveItem = !itemId || Inv.has(p.inv, itemId);
    b.ok = near && tileFree(S, tx, ty) && (itemId ? haveItem : Inv.canBuild(p.inv, b.def) && Inv.has(p.inv, 'hammer'));
    b.why = !near ? 'Too far' : (itemId ? (!haveItem ? 'No ' + I[itemId].name + ' in inventory' : (!tileFree(S, tx, ty) ? 'Blocked' : '')) : (!Inv.has(p.inv, 'hammer') ? 'Need a hammer' : (!Inv.canBuild(p.inv, b.def) ? 'Missing materials' : (!tileFree(S, tx, ty) ? 'Blocked' : ''))));
    if (In.pressed('KeyR')) b.rot = (b.rot + 1) & 3;
    if (In.mouse.clicked && b.ok) {
      if (itemId) { if (!DSZ.settings.godmode) Inv.take(p.inv, itemId, 1); } // carried item: exactly one, only now
      else if (!DSZ.settings.godmode) Inv.payBuild(p.inv, b.def); // god mode: build for free
      Game.placeBase(S, b.def, tx, ty, b.rot); A.play('build', tx + 0.5, ty + 0.5, 1); E.debris(S, tx + 0.5, ty + 0.5, 0.6, 8, '#8a6a44'); E.noise(S, tx + 0.5, ty + 0.5, S.worldMode === 'living' ? 30 : 12); S.stats.built++;
      if (itemId && !DSZ.settings.godmode && !Inv.has(p.inv, itemId)) Game.setBuild(S, false); // placed the last one: leave placement mode
    } else if (In.mouse.clicked && !b.ok && b.why) Game.toast(S, b.why);
    if (In.mouse.rclicked || In.pressed('KeyX')) {
      if (itemId) { Game.setBuild(S, false); A.play('click', null, null, 0.3); } // cancel placement: the item stays in the inventory
      else {
        const o = W.getObj(tx, ty); if (o && o.base && near) {
          const def = DSZ.BUILD.find(d => d.obj === o.t); if (def) Inv.refundBuild(p.inv, def, 0.7, Game.dropFn(S));
          if (o.grid) for (const it of o.grid.items) Game.dropItem(S, tx + 0.5, ty + 0.5, it);
          W.removeObj(tx, ty); DSZ.Render.dirtyAt(tx, ty); A.play('build', tx + 0.5, ty + 0.5, 0.8);
        }
      }
    }
  }

  // ---------------------------------------------------------------- interaction
  function findFocus(S) {
    const p = S.player; if (p.driving) { const car = p.driving; return { kind: 'car', ref: car, x: car.x, y: car.y, label: 'E  Exit vehicle' + (car.fuel < car.maxfuel - 5 && Inv.has(p.inv, 'gascan') ? '    G  Refuel' : '') + (car.hp < (car.maxhp || 140) && Inv.has(p.inv, 'repairkit') ? '    Exit to repair' : '') }; }
    const cands = [];
    const consider = (kind, ref, x, y, label, maxd, bias, world) => { const d = Math.hypot(x - p.x, y - p.y); if (d > maxd) return; const a = Math.abs(U.angDiff(p.aimAng, Math.atan2(y - p.y, x - p.x))); const s = d + (d > 0.9 ? a * 0.5 : 0) + (bias || 0); cands.push({ s, kind, ref, x, y, label, world: !!world }); };
    for (const d of S.drops) consider('drop', d, d.x, d.y, 'E  ' + (Game.autoEquipSlot(p.inv, d.item) ? 'Equip ' : 'Pick up ') + I[d.item.id].name + (d.item.q > 1 ? ' x' + d.item.q : ''), 1.5, -0.3);
    // Rozika. Given a positive bias so she loses to doors, containers and loot when both are in
    // reach: feeding her is a deliberate act, never something that happens by accident when you
    // meant to open the fridge she is standing next to.
    if (S.dog) {
      const food = DSZ.Dog.canFeed(S);
      const canPet = !((S.dog.petT || 0) > 0);
      let lab;
      if (food) lab = 'E  Feed Rozika (' + I[food.id].name + ')';
      else if (canPet) lab = 'E  Pet Rozika';
      else lab = 'Rozika  ·  bond ' + Math.round(S.dog.bond || 0) + ' ' + DSZ.Dog.tierName(S.dog.bond || 0);
      consider('dog', S.dog, S.dog.x, S.dog.y, lab, 1.4, 0.35);
    }
    const tx = Math.floor(p.x), ty = Math.floor(p.y);
    for (let y = ty - 2; y <= ty + 2; y++) for (let x = tx - 2; x <= tx + 2; x++) {
      const o = W.getObj(x, y); if (!o) continue; const d = D[o.t], cx = x + 0.5 + (o.fit?.dx||0), cy = y + 0.5 + (o.fit?.dy||0);
      if (d.door) { const lab = o.open ? 'E  Close door' : (o.locked ? 'E  Locked' + (Inv.has(p.inv, 'crowbar') || Inv.has(p.inv, 'axe') ? ' (hold to pry)' : '') : 'E  Open door'); if (o.t === O.BGATE) consider('door', o, cx, cy, o.open ? 'E  Close gate' : 'E  Open gate', 1.9, 0, true); else consider('door', o, cx, cy, lab, 1.9, 0.2, true); }
      else if (d.wall || !W.canUseFixture(p,o)) continue;
      // A bed is a place to sleep first. World beds also hide loot underneath (they carry a
      // cont), which stays reachable through the same secondary 'T' key vehicles use, so the
      // sleep action is never shadowed by the container check.
      else if (d.bed) { const label = d.cont ? 'E  Sleep    T  ' + (o.searched ? 'Open' : 'Search') : 'E  Sleep'; consider('bed', o, cx, cy, label, 1.7, 0, true); }
      // The office computer is a desk with a container, so this has to come before the generic
      // container branch: E opens the terminal, T still searches the drawers underneath.
      else if (o.t === O.COMPUTERDESK) consider('pc', o, cx, cy, 'E  Use computer    T  ' + (o.searched ? 'Open' : 'Search'), 1.7, -0.1, true);
      else if (d.cont) { const open = o.base || o.grid; consider('cont', o, cx, cy, (o.base ? 'E  Open ' : (o.searched ? 'E  Open ' : 'E  Search ')) + d.cont.name, 1.7, 0, true); }
      // A player-built workbench is picked up whole and carried as the portable Workbench item,
      // so it can be placed again somewhere else. Only base-built ones: never world furniture.
      else if (o.t === O.BWORKBENCH && o.base) consider('bench', o, cx, cy, 'E  Pick up Workbench', 1.7, 0, true);
      else if (d.station === 'fire' || d.station === 'furnace') consider('fire', o, cx, cy, o.lit ? 'E  Add fuel (' + Math.round(o.fuel) + 's)' : 'E  Light fire (needs log/sticks)', 1.8, 0, true);
      else if (o.t === O.BRAIN) consider('rain', o, cx, cy, 'E  Collect water (' + Math.floor(o.water || 0) + ')', 1.8, 0, true);
      else if (o.t === O.SINK) consider('sink', o, cx, cy, 'E  Fill bottle', 1.5, 0, true);
      else if (o.t === O.TV) consider('tv', o, cx, cy, 'E  Watch TV', 1.7, -0.1, true);
      else if (o.pump) consider('pump', o, cx, cy, 'E  Siphon fuel' +
        (o.fuelLeft === undefined ? '' : (o.fuelLeft > 0.5 ? ' (' + Math.round(o.fuelLeft) + ')' : ' (empty)')), 1.6, 0, true);
    }
    for (const z of S.zombies) if (z.dead && z.deadT <= 0 && Math.hypot(z.x - p.x, z.y - p.y) < 1.5) consider('corpse', z, z.x, z.y, z.grid || z.searched ? 'E  Open corpse' : 'E  Search body', 1.5, 0.1);
    for (const c of S.cars) { if (Math.abs(c.x - p.x) > 4.6 || Math.abs(c.y - p.y) > 4.6) continue; const dd = Math.min(...E.carCircles(c, []).map(q => Math.hypot(q[0] - p.x, q[1] - p.y) - q[2])); if (dd < 1.5) {
      const canRepair = !c.dead && (c.drivable || c.state === 'wreck') && c.hp < (c.maxhp || 140) && Inv.has(p.inv, 'repairkit');
      const needs = canRepair ? Game.carRepairNeeds(S, c) : [];
      const repair = canRepair ? '    Hold K  Repair' + (needs.length ? ' (needs ' + needs.join(', ') + ')' : '') : '';
      const label = c.drivable ? 'E  Drive    T  Search' + (c.fuel < c.maxfuel - 5 && Inv.has(p.inv, 'gascan') ? '    G  Refuel' : '') + repair : (c.dead ? 'Burnt out' : 'E  Search vehicle' + repair);
      if (!(c.dead && !c.drivable)) consider('car', c, c.x, c.y, label, DSZ.CarArt.reach(c.kind) + 1.2, dd * 0.6);
    } }
    if (!cands.length) return null;
    cands.sort((a, b) => a.s - b.s);
    const best = cands[0];
    // A dropped item lying in front of a wardrobe/cabinet wins the E prompt by distance, which
    // used to make the fixture unreachable. Keep the pickup on E and offer the covered fixture on
    // T (the same secondary key beds, desks and cars already use).
    if (best.kind === 'drop') {
      const alt = cands.find(c => c.world && c.kind === 'cont') || cands.find(c => c.world && c.kind !== 'bench');
      if (alt) {
        best.alt = { kind: alt.kind, ref: alt.ref, x: alt.x, y: alt.y, label: alt.label };
        const act = alt.kind === 'cont' ? (alt.ref.searched ? 'Open' : 'Search') + ' ' + D[alt.ref.t].cont.name
          : alt.kind === 'door' ? (alt.ref.open ? 'Close door' : alt.ref.locked ? 'Pry door' : 'Open door')
          : alt.label.replace(/^E\s+/, '');
        best.label += '    T  ' + act;
      }
    }
    return best;
  }
  function doInteract(S, focus) {
    const f = focus || S.focus, p = S.player; if (!f) return;
    switch (f.kind) {
      case 'drop': {
        Game.pickUpDrop(S, f.ref);
        break;
      }
      case 'door': {
        const o = f.ref;
        if (!o.open && o.locked) {
          if (Inv.has(p.inv, 'crowbar') || Inv.has(p.inv, 'axe')) { S.prying = { o, t: 0, total: 2.4 }; Game.toast(S, 'Prying the door...'); } else { A.play('thud', f.x, f.y, 0.6); E.noise(S, f.x, f.y, 6); Game.toast(S, 'Locked. Smash it or find a crowbar.'); }
        } else {
          if (o.partition && o.open && [p,S.dog,...S.zombies].some(e=>e && !e.dead &&
              Math.abs(e.x-o.x-.5)<.5+(e.r||.27) && Math.abs(e.y-o.y-.5)<.5+(e.r||.27))) {
            Game.toast(S,'Doorway blocked'); return;
          }
          o.open = !o.open;
          if (!o.open && !o.partition) Game.closeDoorForQuest(S, o);
          W.refresh(o.x, o.y); A.play('door', f.x, f.y, 0.9); E.noise(S, f.x, f.y, 4);
          // If opening start house door, trigger impaired effect
          if (o.kind === 'garage' && !S.player.impaired && W.insideBuilding(p.x, p.y)) {
            S.player.impaired = true;
            S.player.impairTimer = 8; // 8 seconds of impairment
            Game.toast(S, 'You feel dizzy from the garage fumes...');
          }
        }
        break;
      }
      case 'cont': case 'corpse': {
        const o = f.ref; const isC = f.kind === 'corpse';
        const isNew = isC ? !o.grid : (!o.grid && !o.base);
        if (o.base || o.grid || (isC && o.grid)) { DSZ.UI.openLoot(isC ? 'Corpse' : D[o.t].cont.name, o.grid || (o.grid = Inv.grid(D[o.t].cont.w, D[o.t].cont.h)), o); break; }
        S.search = { kind: f.kind, o, t: 0, total: isC ? 0.9 : 0.5 + (D[o.t].cont.w * D[o.t].cont.h) * 0.045 };
        break;
      }
      case 'bench': {
        // The inventory takes the item FIRST; the world object is only removed once the give
        // succeeded, so a full inventory leaves the workbench standing exactly where it was.
        const o = f.ref, it = Inv.make('bbench');
        if (Inv.give(p.inv, it)) { Game.toast(S, 'Not enough space to pick it up'); break; }
        W.removeObj(o.x, o.y); DSZ.Render.dirtyAt(o.x, o.y);
        A.play('pickup'); Game.toast(S, 'Picked up Workbench');
        break;
      }
      case 'car': {
        const c = f.ref; if (p.driving) { Game.exitCar(S); break; }
        if (c.drivable) Game.enterCar(S, c); else Game.searchVehicle(S, c); // E drives a working car, searches a wreck
        break;
      }
      case 'bed': Game.trySleep(S); break;
      // Feed if there is food and she is hungry; otherwise pet. One key, and what it does is
      // whatever makes sense right now, so the player never has to remember two bindings.
      case 'dog': {
        const msg = DSZ.Dog.canFeed(S) ? DSZ.Dog.feed(S) : DSZ.Dog.pet(S);
        if (msg) Game.toast(S, msg);
        S.focus = findFocus(S);
        break;
      }
      case 'fire': {
        const o = f.ref; let burned = false;
        const wood = Inv.has(p.inv, 'log') ? 'log' : (Inv.has(p.inv, 'stick') ? 'stick' : null);
        if (!o.lit && !(Inv.has(p.inv, 'lighter') || Inv.has(p.inv, 'matches'))) { Game.toast(S, 'You need a lighter or matches.'); break; }
        if (wood) { Inv.take(p.inv, wood, 1); o.fuel += I[wood].fuel; burned = true; Game.toast(S, 'Added ' + I[wood].name); A.play('ignite', f.x, f.y, 0.8); if (!o.lit) { o.lit = true; if (!o.light) Game.attachBaseLight(o); } } else Game.toast(S, 'You need logs or sticks.');
        break;
      }
      case 'rain': {
        const o = f.ref; const b = Inv.count(p.inv, 'bottle'); const n = Math.min(b, Math.floor(o.water || 0));
        if (n > 0) { Inv.take(p.inv, 'bottle', n); o.water -= n; Game.giveOrDrop(S, Inv.make('water', n)); A.play('drink'); Game.toast(S, 'Collected ' + n + ' water'); } else Game.toast(S, b ? 'Nothing collected yet. Wait for rain.' : 'You need empty bottles.');
        break;
      }
      case 'sink': { const b = Inv.count(p.inv, 'bottle'); if (b > 0) { Inv.take(p.inv, 'bottle', 1); Game.giveOrDrop(S, Inv.make('dirtywater')); A.play('drink'); Game.toast(S, 'Filled bottle (dirty). Boil it.'); } else Game.toast(S, 'You need an empty bottle.'); break; }
      case 'tv': { A.play('click'); DSZ.UI.openTV(f.ref); break; }
      case 'pc': { A.play('click'); DSZ.UI.openPC(f.ref); break; }
      case 'pump': {
        const o = f.ref; if (o.fuelLeft === undefined) o.fuelLeft = 10 + Math.random() * 30;
        const can = Inv.all(p.inv).find(x => x.id === 'gascan' && x.fuel < 100);
        if (!can) { Game.toast(S, 'You need a gas can.'); break; } if (o.fuelLeft <= 0.5) { Game.toast(S, 'The pump is dry.'); break; }
        const amt = Math.min(o.fuelLeft, 100 - can.fuel); can.fuel += amt; o.fuelLeft -= amt; A.play('drink'); Game.toast(S, 'Siphoned ' + Math.round(amt) + ' fuel'); break;
      }
    }
  }
  Game.enterCar = function (S, c) {
    S.repair = null;
    const p = S.player; p.driving = c; c.engineOn = c.fuel > 0; p.x = c.x; p.y = c.y; A.play('door', c.x, c.y, 0.8);
    Game.toast(S, c.fuel > 0 ? 'W/S drive   A/D steer   Space handbrake   L lights   H horn' + (DSZ.CarArt.K(c.kind).hasSiren ? '   N siren' : '') + '   E exit' : 'No fuel. Find a gas can.');
    if (c.fuel > 0) { A.play('click'); E.noise(S, c.x, c.y, 14); }
  };
  Game.exitCar = function (S, eject) {
    const p = S.player, c = p.driving; if (!c) return;
    const ca = Math.cos(c.ang), sa = Math.sin(c.ang), off = DSZ.CarArt.halfW(c.kind) + 0.6;
    const clearOfCars = (x, y) => {
      for (const o of S.cars) { if (o === c) continue; if (Math.abs(o.x - x) > 5 || Math.abs(o.y - y) > 5) continue; for (const q of E.carCircles(o, [])) if (Math.hypot(q[0] - x, q[1] - y) < q[2] + 0.35) return false; }
      return true;
    };
    let ok = false;
    // step out to either side of the (possibly large) car; widen the search until a free spot is found
    for (const d of [off, off + 1.2, off + 2.4]) { for (const side of [-1, 1, -1.7, 1.7, 2.4, -2.4]) {
      const x = c.x - sa * side * d, y = c.y + ca * side * d;
      if (!W.hitCircle(x, y, 0.3) && clearOfCars(x, y)) { p.x = x; p.y = y; ok = true; break; }
    } if (ok) break; }
    if (!ok) { const f = W.freeNear(c.x, c.y, 6); p.x = f[0]; p.y = f[1]; }
    if (S.dog && !S.dog.stay) {
      const d = S.dog;
      d.x = p.x; d.y = p.y; d.ang = p.ang;
      for (const along of [-.85,.85]) {
        const x = p.x+along*ca, y = p.y+along*sa;
        if (!W.hitCircle(x,y,d.r) && clearOfCars(x,y)) { d.x=x; d.y=y; break; }
      }
    }
    c.rev = c.braking = false;
    p.driving = null; c.engineOn = false; c.lightsOn = false; c.sirenOn = false; A.engine(false); A.siren(false); A.play('door', c.x, c.y, 0.8);
  };
  Game.trySleep = function (S) {
    const p = S.player;
    for (const z of S.zombies) if (!z.dead && z.state === 'chase' && Math.hypot(z.x - p.x, z.y - p.y) < 25) { Game.toast(S, 'You cannot sleep with zombies hunting you.', 'bad'); return; }
    if (p.energy > 85) { Game.toast(S, 'You are not tired.'); return; }
    S.sleeping = { t: 0, startHour: S.hour, safe: 0 }; A.play('sleep');
  };

  // ---------------------------------------------------------------- per-frame player update
  function updatePlayer(S, dt) {
    const p = S.player, P = p.inv, ui = DSZ.UI;
    p.flash = Math.max(0, p.flash - dt * 4); p.hurt = Math.max(0, p.hurt - dt); p.muzzle = Math.max(0, p.muzzle - dt);
    S.muzzle = Math.max(0, S.muzzle - dt);
    // Falling snow absorbs sound, so footsteps carry less and the zombies hear less of them.
    const snowQuiet = Math.max(S.weather.snow || 0, (S.snowCover || 0) * 0.5);
    // aim
    const mw = DSZ.Render.screenToWorld(In.mouse.x, In.mouse.y); S.mouse.wx = mw[0]; S.mouse.wy = mw[1];
    if (!p.driving) { p.aimAng = Math.atan2(mw[1] - p.y, mw[0] - p.x); const da = U.angDiff(p.ang, p.aimAng); p.ang += da * Math.min(1, dt * 18); }
    // held/loadout
    const h = held(S); p.heldDef = h ? I[h.id] : null;
    // god mode: the held weapon never degrades, jams or runs dry
    if (DSZ.settings.godmode && h) { const hd = I[h.id]; if (h.dur !== undefined && hd.dur) h.dur = hd.dur; if (hd.mag) h.mag = hd.mag; }
    p.aiming = In.mouse.rdown && !ui.blockMouse() && !S.build.active;
    // Wheel zoom sits before the driving branch's early return so it works behind the wheel too.
    // 0.75 is the widest useful overview: below it the visible tile/entity count jumps sharply
    // (and chunk baking falls behind) for very little extra tactical information.
    if (In.mouse.wheel && !ui.blockMouse() && !In.down('ControlLeft')) S.cam.tz = U.clamp(S.cam.tz - In.mouse.wheel * 0.1, 0.75, 2.2);
    // ---- driving
    if (p.driving) {
      const c = p.driving, k = S.carInput; k.thr = (In.down('KeyW') || In.down('ArrowUp') ? 1 : 0) - (In.down('KeyS') || In.down('ArrowDown') ? 1 : 0); k.str = (In.down('KeyD') || In.down('ArrowRight') ? 1 : 0) - (In.down('KeyA') || In.down('ArrowLeft') ? 1 : 0); k.hand = In.down('Space');
      if (In.pressed('KeyL')) { c.lightsOn = !c.lightsOn; A.play('click'); }
      if (In.pressed('KeyH')) { A.play('horn', c.x, c.y, 1.2, 70); E.noise(S, c.x, c.y, 45); }
      if (In.pressed('KeyG')) Game.refuelNearby(S);
      // Siren exists on police cruisers and ambulances. N toggles it; while on it wails
      // continuously and keeps drawing zombies from a long way off.
      if (In.pressed('KeyN') && DSZ.CarArt.K(c.kind).hasSiren) {
        c.sirenOn = !c.sirenOn; c.sirenT = 0; A.play('click');
        if (c.sirenOn) E.noise(S, c.x, c.y, S.worldMode === 'living' ? 150 : 55);
      }
      if (c.sirenOn) {
        c.sirenT -= dt;
        if (c.sirenT <= 0) { c.sirenT = 0.65; E.noise(S, c.x, c.y, S.worldMode === 'living' ? 150 : 50); }
        A.siren(true);
      } else A.siren(false);
      if (c.engineOn) { A.engine(true, Math.min(1, Math.abs(c.speed) / 12 + (k.thr ? 0.18 : 0.05)), 1); if (c.fuel <= 0) c.engineOn = false; } else A.engine(false);
      if (In.pressed('KeyE') && !ui.blockKeys()) { Game.exitCar(S); S.focus = (p.dead || S.build.active) ? null : findFocus(S); return; }
      p.x = c.x; p.y = c.y; p.moving = false; p.crouch = false; p.sneak = false; p.runToggle = false; p.running = false; p.pose.crouch = false; p.pose.legs = 'idle'; S.stats.distance += Math.abs(c.speed) * dt / 1000;
      // keep the focus marker on the current car (findFocus returns the 'E Exit vehicle' target
      // while driving); without this the early return leaves a stale marker at the old position
      S.focus = (p.dead || S.build.active) ? null : findFocus(S);
      return;
    }
    // Find a low, non-wall obstacle directly in the player's path. Used to start a
    // vault when normal movement is blocked by furniture, fences or similar props.
    // Walls and tall objects are never vaultable (world.vaultable is 0 for them).
    const findVaultable = (px, py, vx, vy) => {
      const len = Math.hypot(vx, vy);
      if (len < 0.01) return null;
      const tx = Math.floor(px), ty = Math.floor(py);
      let best = null, bestD = Infinity;
      for (let ay = ty - 1; ay <= ty + 1; ay++) for (let ax = tx - 1; ax <= tx + 1; ax++) {
        if (!W.inb(ax, ay)) continue;
        const i = ay * W.w + ax;
        if (W.vaultable[i] !== 1 || W.solid[i] !== 1) continue;
        const cx = U.clamp(px, ax, ax + 1), cy = U.clamp(py, ay, ay + 1);
        const d = Math.hypot(px - cx, py - cy);
        if (d > 0.8) continue;
        // obstacle must be ahead of the player, not behind
        if ((ax + 0.5 - px) * vx + (ay + 0.5 - py) * vy <= 0) continue;
        if (d < bestD) { bestD = d; best = [ax, ay]; }
      }
      return best;
    };
    // ---- movement
    let ix = (In.down('KeyD') || In.down('ArrowRight') ? 1 : 0) - (In.down('KeyA') || In.down('ArrowLeft') ? 1 : 0), iy = (In.down('KeyS') || In.down('ArrowDown') ? 1 : 0) - (In.down('KeyW') || In.down('ArrowUp') ? 1 : 0);
    if (S.sleeping || S.search && false) { ix = iy = 0; }
    let mx = 0, my = 0; const il = Math.hypot(ix, iy);
    if (il > 0) { ix /= il; iy /= il; mx = ix / 64 + iy / 32; my = iy / 32 - ix / 64; const l = Math.hypot(mx, my); mx /= l; my /= l; }
    // sneak: a toggle, so one tap is enough. Holding Z used to be the only way to sneak, which
    // looked broken because nothing changes until you move. Crouch (Ctrl) stays separate.
    if (In.pressed('KeyZ') && !ui.blockKeys()) { p.sneak = !p.sneak; if (p.sneak) p.runToggle = false; }
    // crouch: toggle with Left/Right Ctrl (walk speed and collision radius are unchanged; only the pose gets lower)
    if ((In.pressed('ControlLeft') || In.pressed('ControlRight')) && !ui.blockKeys()) { p.crouch = !p.crouch; if (p.crouch) p.runToggle = false; }
    // run: toggle with Shift (either side), like sneak/crouch. Tapping once keeps running until
    // tapped again, exhausted, or interrupted. Previously holding Shift was the only way.
    if ((In.pressed('ShiftLeft') || In.pressed('ShiftRight')) && !ui.blockKeys()) { p.runToggle = !p.runToggle; if (p.runToggle) { p.sneak = false; p.crouch = false; } }
    if (p.runToggle && p.stamina <= 4) p.runToggle = false;   // exhaustion switches it off
    const wantRun = p.runToggle && il > 0 && p.stamina > 4 && !p.sneak && !p.crouch && !p.broken;
    p.running = wantRun;
    let spd = p.running ? 4.8 : (p.sneak ? 1.5 : 2.6);
    // footwear bonus: running shoes add a small speed boost to every movement mode
    const shoe = P.equip.feet ? I[P.equip.feet.id] : null;
    if (shoe && shoe.speed) spd *= 1 + shoe.speed;
    if (p.crouch) spd *= 0.7; // crouch = 70% of normal walk speed
    if (p.broken) spd *= 0.5; if (p.use) spd *= 0.6; if (p.atkT > 0) spd *= 0.65; if (p.stamina < 12) spd *= 0.8;
    // fever slows the body: mild at Feverish, worse once Infected, worst when Severe
    if (p.infection > 60) spd *= 0.85; else if (p.infection > 30) spd *= 0.92; else if (p.infection > 0) spd *= 0.97;
    const wt = Inv.weight(P); if (wt > 40) spd *= Math.max(0.6, 1 - (wt - 40) / 120);
    p.vx += (mx * spd - p.vx) * Math.min(1, dt * 14); p.vy += (my * spd - p.vy) * Math.min(1, dt * 14);
    const startX = p.x, startY = p.y;
    const sp = Math.hypot(p.vx, p.vy); p.moving = sp > 0.3;
    if (sp > 0.01) {
      const ignoring = p.vaultT > 0;
      const r = W.moveCircle(p.x, p.y, p.vx * dt, p.vy * dt, 0.27, ignoring);
      // A normal step blocked by a low obstacle starts a vault over it. During the
      // vault the collision ignores vaultable tiles so the player actually crosses,
      // but walls and tall props still stop movement via the normal solid grid.
      if (!ignoring && (r.hitX || r.hitY) && p.vaultCd <= 0 && !p.driving && !p.dead) {
        const vt = findVaultable(p.x, p.y, p.vx, p.vy);
        if (vt) {
          p.vaultT = 0.45; p.vaultCd = 0.6; p.vaultX = vt[0]; p.vaultY = vt[1];
          A.play('step', p.x, p.y, 0.5 * (1 - 0.4 * snowQuiet), 12);
          E.noise(S, p.x, p.y, 3 * (1 - 0.4 * snowQuiet));
        }
      }
      p.x = r.x; p.y = r.y; E.pushFromCars(S, p, 0.27); S.stats.distance += sp * dt / 1000;
    }
    // always resolve any overlap (a door closed on the player, a car shoved them into geometry)
    // so they can never be permanently trapped; cheap no-op when they are in the clear
    const u = W.unstick(p.x, p.y, 0.27, p.vaultT > 0 || p.vaultCd > 0); p.x = u[0]; p.y = u[1];
    // Last-resort escape. unstick() only fires when the player physically overlaps a solid, but
    // they can be surrounded without touching anything: four walls built on the neighbouring
    // tiles, or a room the furniture closed off. Then every direction is blocked, the player is
    // not overlapping anything, and nothing above helps. Detect it and step them to the nearest
    // real opening.
    //
    // It runs on a timer rather than every frame: building a wall is instant, so the check only
    // needs to notice within a fraction of a second, and a 0.25 s cadence keeps eight extra
    // collision probes off the per-frame path.
    p.sealT = (p.sealT || 0) - dt;
    if (p.sealT <= 0) {
      p.sealT = 0.25;
      if (DSZ.Bld.boxedIn(p.x, p.y, 0.27)) {
        const spot = DSZ.Bld.escapeSpot(p.x, p.y, 14);
        if (spot) {
          p.x = spot[0]; p.y = spot[1]; p.vx = 0; p.vy = 0;
          Game.toast(S, 'You were walled in — pulled free.', 'good');
          A.play('build', p.x, p.y, 0.8);
        }
      }
    }
    // ---- vaulting a broken window
    // A window stops being solid the moment it breaks (world.js clears solid for broken windows),
    // so crossing one is a normal walk through an empty frame. This notices that the step just
    // taken crossed a window tile, and plays a short hands-on-sill move over it.
    //
    // Detection is positional, not input-based: the tile the player is on now is compared with
    // the one they were on a moment ago, and if either is a broken window and they are actually
    // moving, a vault starts. That covers both directions, both axes, and entering from a doorway
    // diagonally, with no special cases per approach.
    p.vaultT = Math.max(0, (p.vaultT || 0) - dt);
    p.vaultCd = Math.max(0, (p.vaultCd || 0) - dt);
    if (p.vaultT <= 0 && p.vaultCd <= 0 && p.moving && !p.dead && !p.driving) {
      // Look for a broken window the player is actually stepping over, by checking the tiles
      // around them each time they cross a tile boundary. Comparing only "the tile I am on" with
      // "the tile I was on" misses the common case: the player moves diagonally, and the corner
      // of the window tile is clipped without ever being the tile they stand on. Scanning a
      // 1-tile ring around both the old and new position catches the window on either side of
      // the step, which is what "crossed it" really means.
      const tx = Math.floor(p.x), ty = Math.floor(p.y);
      if (p.lastTile && (p.lastTile[0] !== tx || p.lastTile[1] !== ty)) {
        let win = null;
        for (const [ox, oy] of [[tx, ty], p.lastTile]) {
          for (let ay = oy - 1; ay <= oy + 1 && !win; ay++) {
            for (let ax = ox - 1; ax <= ox + 1; ax++) {
              const o = W.getObj(ax, ay);
              if (o && o.broken && D[o.t].window) { win = [ax, ay]; break; }
            }
          }
          if (win) break;
        }
        // Only count it when the player is genuinely passing the window, not walking past it
        // parallel: the distance from the step to the window tile has to be under a tile, so a
        // window two tiles to the side does not fire.
        if (win && Math.hypot(p.x - (win[0] + 0.5), p.y - (win[1] + 0.5)) < 1.15) {
          p.vaultT = 0.45; p.vaultCd = 0.6; p.vaultX = win[0]; p.vaultY = win[1];
          A.play('glass', p.x, p.y, 0.45, 12);
          E.noise(S, p.x, p.y, 6);
        }
      }
    }
    if (!p.lastTile) p.lastTile = [0, 0];
    p.lastTile[0] = Math.floor(p.x); p.lastTile[1] = Math.floor(p.y);
    // infection: fever saps stamina recovery; severe cases also burn it faster while running
    if (p.running && p.moving) p.stamina = Math.max(0, p.stamina - 13 * dt * (p.infection > 60 ? 1.3 : 1));
    else { let rg = p.moving ? 6 : 14; if (p.infection > 60) rg *= 0.25; else if (p.infection > 30) rg *= 0.5; else if (p.infection > 0) rg *= 0.75; p.stamina = Math.min(100, p.stamina + rg * dt); }
    if (p.moving) {
      p.stepT -= dt * sp / 2.4;
      if (p.stepT <= 0) {
        p.stepT = 1;
        const shoe = P.equip.feet ? I[P.equip.feet.id] : null;
        const base = shoe && shoe.quiet !== undefined ? shoe.quiet : 4;
        const living = S.worldMode === 'living';
        const nz = p.running ? (living ? 12 : 9) : p.sneak ? 1.2 :
          p.crouch ? Math.min(2.2, base * .55) : base * (living ? 1.25 : 1);
        addTrack(S, p);
        A.play(p.running ? 'stepRun' : 'step', p.x, p.y, (p.sneak ? .3 : (p.crouch ? .4 : .6)) * (1 - .4 * snowQuiet), 20);
        E.noise(S, p.x, p.y, nz * (1 - .4 * snowQuiet));
      }
    }
    // Animate the displacement after collisions, independently of stamina and sound.
    const dxStep = p.x - startX, dyStep = p.y - startY;
    const distance = Math.min(sp * dt, Math.hypot(dxStep, dyStep));
    const stepping = p.moving && distance > dt * .12;
    p.pose.travel = 0;
    if (stepping && !(p.vaultT > 0)) {
      const direction = Math.atan2(dyStep, dxStep) - p.ang;
      p.pose.travel = Math.round(direction * 4 / Math.PI) & 7;
      const cycle = p.running ? 2.25 : p.crouch ? 1.18 : p.sneak ? 1.28 : 1.55;
      p.ph = (p.ph + distance * 16 / cycle) % 16;
    }
    // ---- pose
    const gun = p.heldDef && p.heldDef.type === 'gun', mel = p.heldDef && p.heldDef.type === 'melee';
    // The vault owns the pose while it runs: eight steps across 0.45 s, and the body goes over
    // the sill regardless of what the legs were doing before. Legs and arms both switch, so the
    // figure does not end up vaulting with a walking arm swing.
    if (p.vaultT > 0) {
      // Progress is driven from the timer, not from a per-frame step count: at 60 fps there are
      // 27 frames in a 0.45 s move, but a slow frame or a hitch can skip several, and then the
      // pose would jump. Deriving the step from the remaining time keeps the move honest on any
      // frame rate, and the quantisation in Fig.get folds duplicates back into one sprite.
      const t = 1 - p.vaultT / 0.45;
      p.pose.legs = 'vault'; p.pose.arms = 'vault';
      p.pose.af = Math.max(0, Math.min(8, Math.round(t * 8)));
      p.pose.lf = 0; p.pose.crouch = false;
    } else {
      p.pose.legs = stepping ? (p.running ? 'run' : 'walk') : 'idle';
      p.pose.lf = stepping ? Math.floor(p.ph) : Math.floor(S.time * 2.4) & 7;
      p.pose.crouch = p.crouch;
      if (p.atkT > 0) {
        p.pose.arms = p.atkHand === 'right' ? 'swingR' : 'swingL';
        const remaining = p.atkT - dt;
        // Match the damage check later in this tick even if a slow frame skips contact.
        p.pose.af = mel ? (!p.atkDone && remaining < p.atkTotal * .55 ? 5 :
          Math.min(10, Math.round((1 - remaining / p.atkTotal) * 10)))
          : Math.min(4, Math.floor((1 - p.atkT / p.atkTotal) * 5));
      }
      else if (gun) {
        p.pose.arms = h.id === 'shotgun' ? 'aimPump' : 'aim';
        p.pose.af = DSZ.Fig.gunFrame(p, h, p.heldDef);
      } else if (h && h.id === 'fireextinguisher') { p.pose.arms = 'extinguisher'; p.pose.af = 0; } else if (h && h.id === 'repairkit') { p.pose.arms = 'carry'; p.pose.af = 0; } else if (mel && p.aiming) { p.pose.arms = 'walk'; } else { p.pose.arms = h ? 'walk' : 'idleEmpty'; p.pose.af = 0; }
      p.pose.grip = h && (h.id === 'bat' || h.id === 'spear') ? 'two' : null;
      // The figure needs the weapon id and type to place each hand at the right grip point.
      p.pose.held = h ? h.id : null;
      p.pose.heldType = h && I[h.id] ? I[h.id].type : null;
    }
    // ---- hotbar select
    if (!ui.blockKeys()) for (let i = 0; i < 6; i++) if (In.pressed('Digit' + (i + 1))) { P.sel = P.sel === i ? -1 : i; A.play('click'); S.build.active = false; }
    if (!ui.blockKeys()) {
      if (In.pressed('KeyF')) Game.toggleLight(S);
      if (In.pressed('KeyR') && !S.build.active) Game.reload(S);
      if (In.pressed('KeyQ')) Game.dropSelected(S);
      if (In.pressed('KeyG')) Game.refuelNearby(S);
      // Hold K to repair: one kit per 1.4 s cycle, with the shared progress bar. Do not gate on
      // S.focus, which a dog or a ground pickup can steal while the car is right next to you.
      if (S.repair) {
        const s = S.repair;
        if (!In.down('KeyK') || S.build.active || p.dead || !Inv.has(P, 'repairkit') || s.o.hp >= (s.o.maxhp || 140) ||
            s.o.dead || Math.hypot(s.o.x - p.x, s.o.y - p.y) > DSZ.CarArt.reach(s.o.kind)+1.5) S.repair = null;
        else {
          s.t += dt;
          if (Math.random() < dt * 3) { A.play('build', s.o.x, s.o.y, 0.35); E.sparks(S, s.o.x, s.o.y, 0.8, 2); }
          if (s.t >= s.total) { Game.repairNearby(S, s.o); S.repair = null; }
        }
      } else if (In.down('KeyK') && !S.build.active && !p.dead && Inv.has(P, 'repairkit')) {
        const car = Game.findRepairCar(S);
        if (car && car.hp < (car.maxhp || 140)) S.repair = { o: car, t: 0, total: 1.4 };
      }
      if (In.pressed('KeyV') && !p.driving) DSZ.Dog.command(S);
      if (In.pressed('KeyT')) {
        if (S.focus && S.focus.alt) doInteract(S, S.focus.alt);
        else if (S.focus && S.focus.kind === 'bed' && D[S.focus.ref.t].cont) Game.searchBed(S, S.focus.ref);
        else if (S.focus && S.focus.kind === 'pc') Game.searchBed(S, S.focus.ref);  // same drawer search, the desk just also has a screen
        else Game.searchNearbyVehicle(S);
      }
    }
    // reload progress
    if (p.reload > 0) { p.reload -= dt; if (p.reload <= 0) { const it = p.reloadItem, d = I[it.id]; const need = d.mag - it.mag, have = Inv.count(P, d.ammo), n = Math.min(need, have); Inv.take(P, d.ammo, n); it.mag += n; Game.toast(S, 'Reloaded'); } if (held(S) !== p.reloadItem) p.reload = 0; }
    // ---- attacks
    p.cool = Math.max(0, p.cool - dt);
    const canAct = !ui.blockMouse() && !S.build.active && !S.sleeping && !p.dead;
    if (p.atkT > 0) { p.atkT -= dt; if (!p.atkDone && p.atkT < p.atkTotal * 0.55) { p.atkDone = true; E.melee(S, p, p.atkDef, p.atkItem); if (p.atkItem && p.atkItem.dur !== undefined && p.atkItem.dur <= 0) { Game.toast(S, I[p.atkItem.id].name + ' broke!', 'bad'); Inv.removeItem(P, p.atkItem); } } }
    if (canAct && p.cool <= 0 && p.reload <= 0) {
      const wantsFire = p.heldDef && p.heldDef.auto ? In.mouse.down : In.mouse.clicked;
      // Melee: left click = right hand, right click = left hand. A two-handed weapon (bat/spear)
      // uses both hands and is triggered by left click. Guns keep left-click firing / right-click
      // aiming, and fists keep the old per-side mapping.
      const twoHand = !!mel && !!h && (h.id === 'bat' || h.id === 'spear');
      let meleeHit = false, meleeHand = null;
      if (mel) {
        if (In.mouse.clicked && In.mouse.down) { meleeHit = true; meleeHand = 'right'; }
        else if (!twoHand && In.mouse.rclicked && In.mouse.rdown) { meleeHit = true; meleeHand = 'left'; }
      }
      const rightHit = !gun && !mel && In.mouse.rclicked && (!p.heldDef || (p.heldDef.type !== 'food' && p.heldDef.type !== 'drink' && p.heldDef.type !== 'med'));
      if (meleeHit || ((wantsFire || rightHit) && (In.mouse.down || In.mouse.rdown))) {
        p.atkHand = mel ? meleeHand : (rightHit ? 'right' : 'left');
        if (!h) { // fists
          const fd = I.fists; p.cool = fd.rate; p.atkT = p.atkTotal = 0.3; p.atkDone = false; p.atkDef = fd; p.atkItem = null; p.stamina = Math.max(0, p.stamina - fd.stam); }
        else if (gun) {
          if (h.mag > 0) {
            h.mag--; p.cool = p.heldDef.rate; p.shotItem = h;
            if (p.pose.arms === 'aim' || p.pose.arms === 'aimPump') p.pose.af = 0;
            E.shoot(S, p, p.heldDef, h); h.dur -= 0.12;
            if (h.dur <= 0) { Game.toast(S, 'Weapon jammed beyond repair!', 'bad'); Inv.removeItem(P, h); }
          }
          else { A.play('empty', p.x, p.y, 0.6); p.cool = 0.3; if (Inv.count(P, p.heldDef.ammo) > 0) Game.reload(S); else Game.toast(S, 'Out of ammo'); }
        } else if (mel) { if (p.stamina > p.heldDef.stam * 0.5) { p.cool = p.heldDef.rate; p.atkT = p.atkTotal = Math.min(0.45, p.heldDef.rate * 0.7); p.atkDone = false; p.atkDef = p.heldDef; p.atkItem = h; p.stamina = Math.max(0, p.stamina - p.heldDef.stam); } }
        else if (p.heldDef.type === 'food' || p.heldDef.type === 'drink' || p.heldDef.type === 'med') { if (In.mouse.clicked) { Game.useItem(S, h); if (!P.hot[P.sel]) P.sel = -1; p.cool = 0.5; } }
      }
    }
    p.handLight = DSZ.Fig.lightPose(p,p.pose,p.heldDef);
    // ---- interaction
    S.focus = (p.dead || S.build.active) ? null : findFocus(S);
    if (S.search) {
      const s = S.search, d = Math.hypot((s.o.x !== undefined ? s.o.x + (s.kind === 'cont' ? 0.5 : 0) : 0) - p.x, (s.o.y !== undefined ? s.o.y + (s.kind === 'cont' ? 0.5 : 0) : 0) - p.y);
      if (d > 2.6 || (s.kind==='cont' && !W.canUseFixture(p,s.o)) ||
          p.moving && s.t > 0.05 && Math.hypot(p.vx, p.vy) > 1.4) { S.search = null; }
      else { s.t += dt; if (s.t >= s.total) { Game.finishSearch(S, s); S.search = null; } }
    } else if (S.prying) {
      const s = S.prying; if (!In.down('KeyE') || Math.hypot(s.o.x + 0.5 - p.x, s.o.y + 0.5 - p.y) > 2.4) { S.prying = null; }
      else { s.t += dt; if (Math.random() < dt * 4) { A.play('thud', s.o.x + 0.5, s.o.y + 0.5, 0.5); E.noise(S, s.o.x + 0.5, s.o.y + 0.5, 12); } if (s.t >= s.total) { s.o.locked = false; s.o.open = true; W.refresh(s.o.x, s.o.y); A.play('doorBreak', s.o.x + 0.5, s.o.y + 0.5, 1); E.noise(S, s.o.x + 0.5, s.o.y + 0.5, 22); Game.toast(S, 'Door forced open'); S.prying = null; } }
    } else if (In.pressed('KeyE') && !ui.blockKeys()) doInteract(S);
    if (In.down('KeyE') && S.focus && S.focus.kind === 'door' && S.focus.ref.locked && !S.focus.ref.open && !S.prying && In.down('KeyE') && !In.pressed('KeyE') && (Inv.has(P, 'crowbar') || Inv.has(P, 'axe'))) S.prying = { o: S.focus.ref, t: 0, total: 2.4 };
  }
  // start (or resume) searching a vehicle; works for wrecks and for drivable cars
  // (so a working car also has a trunk to loot). Opens the loot window if already searched.
  Game.searchVehicle = function (S, c) {
    if (c.grid) { DSZ.UI.openLoot(c.drivable ? 'Vehicle (trunk)' : 'Vehicle', c.grid, c); return; }
    S.search = { kind: 'car', o: c, t: 0, total: 1.4 };
  };
  // key T: search the nearest vehicle (wreck or drivable) the player is standing next to,
  // without needing to aim at it precisely
  Game.searchNearbyVehicle = function (S) {
    const p = S.player; if (p.driving || p.dead) return;
    let best = null, bd = 1e9;
    for (const c of S.cars) {
      const dd = Math.min(...E.carCircles(c, []).map(q => Math.hypot(q[0] - p.x, q[1] - p.y) - q[2]));
      if (dd < 1.5 && dd < bd) { bd = dd; best = c; }
    }
    if (best) Game.searchVehicle(S, best);
    else Game.toast(S, 'No vehicle nearby to search.');
    return !!best;
  };
  // key T on a bed: reach the loot under a world bed without losing the sleep action.
  // Beds without a cont (player-built) have nothing to search.
  Game.searchBed = function (S, o) {
    const d = D[o.t]; if (!d || !d.cont || !W.canUseFixture(S.player,o)) return false;
    if (o.grid) { DSZ.UI.openLoot(d.cont.name, o.grid, o); return true; }
    S.search = { kind: 'cont', o, t: 0, total: 0.5 + (d.cont.w * d.cont.h) * 0.045 };
    return true;
  };
  // Corpses: what a body holds follows the zombie type and the place it died. The base table
  // is the type (a brute carries more, a runner dropped most of it); a body searched inside a
  // themed building has a 50% chance of one extra item from that building's stock, so a
  // hospital corpse can hold bandages and a gun-shop corpse a handful of rounds. fillLootGrid
  // starts from a per-type grid and widens it if the rolls do not fit.
  const CORPSE_GRID = { walker: [4, 3], runner: [4, 3], brute: [5, 3], crawler: [3, 2], military: [5, 3], police: [5, 3], doctor: [4, 3], nurse: [4, 3], prisoner: [4, 3], prisonerBrute: [5, 3], policeBrute: [5, 3], militaryBrute: [5, 3], doctorBrute: [5, 3], patientBrut: [5, 3], priestBrut: [5, 3] };
  function corpseTheme(z) {
    const b = W.buildingAt(Math.floor(z.x), Math.floor(z.y)); if (!b) return null;
    if (b.kind === 'military') return 'zombieMilitary';
    if (b.shop === 'guns' || b.kind === 'police') return 'zombieGuns';
    if (b.shop === 'pharmacy' || b.kind === 'hospital') return 'zombieMedical';
    if (b.shop === 'grocery' || b.shop === 'diner' || b.shop === 'gas' || b.kind === 'super') return 'zombieFood';
    if (b.shop === 'hardware' || b.kind === 'warehouse') return 'zombieTools';
    if (b.shop === 'clothing') return 'zombieClothes';
    return null;
  }
  // Fill a small loot grid from rolled rows. Largest footprint first, and if greedy placement
  // runs out of room the grid grows by a column and is filled again from scratch. A corpse or
  // trunk therefore never silently swallows a rolled item just because two large items left a
  // hole too small for it.
  function fillLootGrid(w, h, rows) {
    const specs = rows.slice().sort((a, b) => I[b.id].w * I[b.id].h - I[a.id].w * I[a.id].h);
    for (;;) {
      const g = Inv.grid(w, h);
      let full = false;
      for (const r of specs) if (Inv.addTo(g, Inv.make(r.id, r.q, r)) !== 0) { full = true; break; }
      if (!full) return g;
      w++;
    }
  }
  Game.finishSearch = function (S, s) {
    const o = s.o;
    if (s.kind === 'cont') { o.searched = true; const g = Inv.fillContainer(o, rnd); S.stats.looted++; DSZ.UI.openLoot(D[o.t].cont.name, g, o); }
    else if (s.kind === 'corpse') {
      o.searched = true;
      const gs = CORPSE_GRID[o.type] || [4, 3];
      const rows = DSZ.rollLoot(rnd, DSZ.ZOMBIE_LOOT[o.type] || 'zombie', 0);
      const theme = corpseTheme(o);
      if (theme && rnd() < 0.5) for (const r of DSZ.rollLoot(rnd, theme, 0)) rows.push(r);
      // A civilian corpse can yield the actual clothes on its body. Fig.zombieSpec records the
      // same item ids the figure renders, so loot always matches the outfit. A quarter chance
      // per piece and a two-piece cap keep corpses from becoming walking wardrobes.
      const worn = o.spec && o.spec.worn;
      if (worn) {
        let added = 0;
        for (const id of worn) {
          if (added >= 2) break;
          if (!I[id] || rows.some(r => r.id === id)) continue;
          // A worn torso garment survives the turn a little better than trousers or shoes.
          if (rnd() < (id === o.spec.bodyId ? 0.35 : 0.25)) {
            const row = { id, q: 1 };
            if (I[id].dur) row.dur = Math.max(1, Math.round(I[id].dur * (0.3 + rnd() * 0.4)));
            rows.push(row); added++;
          }
        }
      }
      o.grid = fillLootGrid(gs[0], gs[1], rows);
      DSZ.UI.openLoot('Corpse', o.grid, o);
    }
    else { o.searched = true; o.grid = fillLootGrid(5, 3, DSZ.rollLoot(rnd, rnd() < 0.5 ? 'car' : 'cartrunk', 0)); DSZ.UI.openLoot(o.drivable ? 'Vehicle (trunk)' : 'Vehicle', o.grid, o); }
    A.play('pickup');
  };

  // ---------------------------------------------------------------- survival stats, world systems
  // Thermal comfort is derived from daylight, weather (rain or snow), clothing `warm` stats,
  // nearby lit fires and whether the player is under a roof. Clothing slowly soaks in rain or
  // melting snow and loses part of its warmth until it dries by a fire or indoors. Cold below
  // `need - 4` drains health in updateSurvival, so a warmth deficit costs something instead of
  // only changing the HUD label. Snow is drier than rain, so it wets clothing more slowly, but
  // it adds its own chill on top of the night.
  function clothingWarmth(P) {
    let w = 0;
    for (const slot of ['head', 'body', 'vest', 'legs', 'feet']) {
      const it = P.equip[slot];
      if (it) w += (DSZ.ITEMS[it.id] && DSZ.ITEMS[it.id].warm) || 0;
    }
    return w;
  }
  // Strongest lit fire within reach. Fires are warmth sources, not just light: a campfire can
  // hold off an ordinary night on its own, a furnace more so. `lit === false` means a base fire
  // that ran out of fuel; world barrels have no fuel state and always burn.
  function fireWarmth(S) {
    const p = S.player, tx = Math.floor(p.x), ty = Math.floor(p.y);
    let best = 0;
    for (let y = ty - 5; y <= ty + 5; y++) for (let x = tx - 5; x <= tx + 5; x++) {
      const o = W.getObj(x, y); if (!o) continue;
      const d = D[o.t];
      if (!d || !d.fire || o.lit === false) continue;
      const dist = Math.hypot(x + 0.5 - p.x, y + 0.5 - p.y);
      const r = d.heatR || 4.5;
      // Full warmth while standing at the fire, fading to nothing at the edge of its reach.
      const fall = dist <= 1.5 ? 1 : Math.max(0, 1 - (dist - 1.5) / Math.max(0.5, r - 1.5));
      const h = (d.heat || 0) * fall;
      if (h > best) best = h;
    }
    return best;
  }
  function updateThermal(S, dt) {
    const p = S.player;
    if (DSZ.settings.godmode) { p.thermal = ''; p.warmth = 0; p.warmNeed = 0; p.wet = 0; p.fireHeat = 0; p.shelter = false; return; }
    const rain = S.weather.rain, snow = S.weather.snow || 0;
    const sheltered = W.insideBuilding(p.x, p.y) || !!p.driving; // a roof or a car keeps the weather off
    const fire = fireWarmth(S);

    // Soak and dry the clothing. A rain coat blocks most of the rain and snow, a fire dries
    // quickly, any roof dries slowly, and clear weather dries on its own. Snow wets at roughly
    // half the rate of rain: it does not soak through cloth the way a downpour does.
    const body = p.inv.equip.body, bd = body && I[body.id];
    const rainproof = (bd && bd.rain) || 0;
    let wet = p.wet || 0;
    if (fire > 0) wet -= dt * 0.08;
    else if (sheltered) wet -= dt * 0.03;
    else if (snow > 0.05 && snow >= rain) wet += dt * 0.012 * snow * (1 - rainproof);
    else if (rain > 0.05) wet += dt * 0.025 * rain * (1 - rainproof);
    else wet -= dt * 0.015;
    p.wet = U.clamp(wet, 0, 1);

    // Snow chills less than rain when both are exposed, but unlike rain it keeps biting after
    // dark without needing a storm. The air temperature adds a small term of its own, so a clear
    // freezing night is colder than a mild one even when nothing is falling. Only the exposed
    // part counts: a roof or a car blocks it.
    const chill = Math.max(0, 4 - (S.weather.temp || 4)) * 0.9;
    const need = 20 * (1 - DSZ.Render.daylight(S.hour)) + (sheltered ? 0 : rain * 20 + snow * 12 + chill);
    const cloth = clothingWarmth(p.inv) * (1 - 0.5 * p.wet); // soaked cloth insulates about half as well
    p.warmth = cloth + fire + (sheltered ? 4 : 0);
    p.warmNeed = need; p.fireHeat = fire; p.shelter = sheltered;
    p.thermal = p.warmth < need - 4 ? 'cold' : '';
  }
  function updateSurvival(S, dt) {
    const p = S.player, P = p.inv; if (p.dead) return;
    // god mode: no needs, no bleed/infection, full stamina (settings > God mode)
    const god = DSZ.settings.godmode;
    if (god) { p.bleed = 0; p.infection = 0; p.stamina = 100; }
    updateThermal(S, dt);
    const sleepMul = S.sleeping ? 0.4 : 1;
    const needs = DSZ.DIFFCUR ? DSZ.DIFFCUR.needs : 1, inf = DSZ.DIFFCUR ? DSZ.DIFFCUR.infect : 1;
    if (!god) {
      p.food = Math.max(0, p.food - 0.042 * dt * sleepMul * needs * (p.running ? 1.5 : 1)); p.water = Math.max(0, p.water - 0.066 * dt * sleepMul * needs * (p.running ? 1.6 : 1) * (p.infection > 30 ? 1.15 : 1)); p.energy = Math.max(0, p.energy - 0.012 * dt * (S.sleeping ? 0 : 1));
      let dmg = 0; if (p.food <= 0) dmg += 0.25; if (p.water <= 0) dmg += 0.4; if (p.energy <= 0) dmg += 0.1; if (p.bleed > 0) { dmg += 0.55 * p.bleed; p.bleed = Math.max(0, p.bleed - 0.012 * dt); if (Math.random() < dt * 1.2) E.blood(S, p.x, p.y, Math.random() * 6.28, 1, 0.1); }
      if (p.infection > 0) { p.infection = Math.min(100, p.infection + 0.07 * inf * dt); if (p.infection > 45) dmg += (p.infection - 45) * 0.01; if (p.infection >= 100) { Game.die(S, 'infection'); return; } }
      // Cold (hypothermia) now costs health: low daylight, rain or snow with insufficient warm
      // clothing actually drains the player, instead of staying a pure HUD warning. The damage
      // scales with the warmth deficit, so better clothing (higher warm) means less cold damage.
      const coldDef = p.thermal === 'cold' ? Math.max(0, (p.warmNeed || 0) - 4 - (p.warmth || 0)) : 0;
      if (coldDef > 0) dmg += 0.035 * (coldDef / Math.max(1, (p.warmNeed || 20) - 4));
      if (dmg > 0) { p.hp -= dmg * dt; if (p.hp <= 0) { Game.die(S, p.water <= 0 ? 'thirst' : (p.food <= 0 ? 'hunger' : (p.bleed > 0 ? 'bleeding' : 'infection'))); return; } }
      // Fire damage over time: burn if onFire timer active
      if (p.onFire) {
        const burnDmg = 0.15 * dt; p.hp = Math.max(0, p.hp - burnDmg);
        if (p.hp <= 0) { Game.die(S, 'fire'); return; }
        // chance to extinguish (roll each tick, higher when low HP)
        if (Math.random() < 0.02 + Math.max(0, (100 - p.hp) / 200)) { p.onFire = false; Game.toast(S, 'The fire went out.'); }
        // visual/sound feedback
        A.play('hurt', p.x, p.y, 0.4); E.blood(S, p.x, p.y, Math.random() * 6.28, 2, 0.2);
      }
      // Poison damage over time: gradual drain from poison timer
      if (p.poisonTimer > 0) {
        const poisonDmg = 0.1 * dt; p.hp = Math.max(0, p.hp - poisonDmg);
        p.poisonTimer--; // tick down naturally
        if (p.hp <= 0) { Game.die(S, 'poison'); return; }
        // chance to cure with antibiotics (each tick)
        if (Inv.has(p.inv, 'antibiotics') && Math.random() < 0.05) { p.poisonTimer = 0; Game.toast(S, 'Antibiotics cured the poison.'); }
        // visual/sound feedback
        A.play('hurt', p.x, p.y, 0.4); E.blood(S, p.x, p.y, Math.random() * 6.28, 2, 0.2);
      }
      // Waking regeneration for normal players: recover slowly when well fed, hydrated,
      // undamaged this frame and uninfected. Guarded by !S.sleeping so it never stacks
      // with updateSleep()'s faster 3 HP/s recovery.
      else if (!S.sleeping && p.food > 45 && p.water > 45 && p.hp < 100 && p.infection < 20) p.hp = Math.min(100, p.hp + 0.16 * dt);
    }
    else if (p.food > 45 && p.water > 45 && p.hp < 100 && p.infection < 20) p.hp = Math.min(100, p.hp + (S.sleeping ? 0.8 : 0.16) * dt);
    if (p.food < 15 && !p.warnedF) { p.warnedF = 1; Game.toast(S, 'You are starving.', 'bad'); } if (p.food > 25) p.warnedF = 0;
    if (p.water < 15 && !p.warnedW) { p.warnedW = 1; Game.toast(S, 'You are dehydrated.', 'bad'); } if (p.water > 25) p.warnedW = 0;
    if (p.energy < 15 && !p.warnedE) { p.warnedE = 1; Game.toast(S, 'You are exhausted. Find a bed.', 'bad'); } if (p.energy > 25) p.warnedE = 0;
    // light fuel/battery (god mode: lights never die)
    const L = P.equip.light;
    if (L && p.lightOn && !god) {
      if (L.bat !== undefined) { L.bat -= dt * 0.28; p.lightFlick = L.bat < 14 ? (Math.random() < 0.12 ? 0.6 : 0) : 0; if (L.bat <= 0) { L.bat = 0; p.lightOn = false; Game.toast(S, 'Flashlight died.'); } }
      if (L.burn !== undefined) { L.burn -= dt; if (L.burn <= 0) { L.burn = 0; p.lightOn = false; Game.toast(S, 'Your light burned out.'); if (L.id === 'torch') { P.equip.light = null; Game.refreshEquipVisuals(S); } } }
    }
    // base fires / rain collectors
    S.baseT = (S.baseT || 0) - dt;
    if (S.baseT <= 0) {
      S.baseT = 1; const tx = Math.floor(p.x), ty = Math.floor(p.y);
      for (let y = ty - 20; y <= ty + 20; y++) for (let x = tx - 20; x <= tx + 20; x++) {
        const o = W.getObj(x, y); if (!o || !o.base) continue;
        if (o.fuel !== undefined) { if (o.lit) { o.fuel -= 1; if (o.fuel <= 0) { o.lit = false; o.fuel = 0; if (o.light) { W.removeLight(o.light); o.light = null; } } } }
        if (o.t === O.BRAIN && S.weather.rain > 0.2) o.water = Math.min(8, (o.water || 0) + 0.12 * S.weather.rain);
      }
    }
    // ambient base fire smoke
    // toasts decay
    for (let i = S.toasts.length - 1; i >= 0; i--) { S.toasts[i].t -= dt; if (S.toasts[i].t <= 0) S.toasts.splice(i, 1); }
  }
  // ---- nightly horde: every night a growing crowd converges on the player.
  // A full in-game day is C.DAY_LEN seconds; night starts when daylight drops below 0.35
  // and ends at dawn. Each night announces itself, then releases waves of zombies from
  // just outside the player's view and drives them toward the player via the flow field
  // (they path around buildings and bash what blocks them). The size scales with the
  // number of nights survived, so later nights are genuinely dangerous.
  function updateHorde(S, dt, night) {
    const H = S.horde, p = S.player;
    const isNight = night > 0.35;
    if (isNight && !H.active) { // dusk: a new night begins
      H.active = true; H.announced = false; H.night = S.day; H.spawned = 0; H.killed = 0;
      H.left = S.worldMode === 'living' ? 0 : Math.round((10 + S.day * 3.5) * (DSZ.DIFFCUR ? DSZ.DIFFCUR.horde : 1));
      H.surgeT = 18; // first wave shortly after dark
    } else if (!isNight && H.active) { // dawn: night survived
      H.active = false; H.nights++;
      const kills = H.killed || 0;
      Game.toast(S, 'Dawn. You survived night ' + H.night + (kills > 0 ? ' - ' + kills + ' put down.' : '.'), 'good');
      S.stats.nights = H.nights;
    }
    if (!H.active || S.worldMode === 'living') return;
    if (!H.announced) { H.announced = true; Game.toast(S, 'Night ' + S.day + ': they are coming...', 'bad'); A.play('scream', p.x, p.y, 1.1); }
    H.surgeT -= dt;
    if (H.surgeT > 0 || H.left <= 0) return;
    // wait for the player to be outside sight so they don't pop in on screen
    const batch = Math.min(H.left, 4 + Math.floor(S.day / 2));
    const spawned = spawnHordeWave(S, batch, night);
    if (spawned > 0) {
      H.left -= spawned; H.spawned += spawned;
      const alive = S.zombies.reduce((a, z) => a + (!z.dead ? 1 : 0), 0);
      const near = S.zombies.reduce((a, z) => a + (!z.dead && Math.hypot(z.x - p.x, z.y - p.y) < 22 ? 1 : 0), 0);
      if (near > 40 + S.day * 4) H.surgeT = 6; else H.surgeT = 9 + Math.random() * 7;
    } else {
      H.surgeT = 3; // could not find a spot this tick; try again soon
    }
  }
  function spawnHordeWave(S, n, night) {
    const p = S.player; let made = 0;
    for (let k = 0; k < n; k++) {
      const a = Math.random() * 6.28, d = 24 + Math.random() * 10, x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d;
      if (!W.inb(Math.floor(x), Math.floor(y)) || W.isSolid(Math.floor(x), Math.floor(y)) || W.insideBuilding(x, y) || W.los(p.x, p.y, x, y) && d < 30) continue;
      const w = [['walker', 74], ['runner', 8 + S.day * 2], ['brute', 3 + S.day * 0.4], ['crawler', 5]];
      const type = U.weighted(Math.random, w);
      const z = E.spawnZombie(S, x, y, type); z.state = 'chase'; z.sleeper = false; z.alert = 30; z.tx = p.x; z.ty = p.y; z.horde = true;
      made++;
    }
    return made;
  }
  // ---------------------------------------------------------------- CRT arcing
  // A tired CRT arcs across its own face: a couple of blue-white sparks hop out of the glass,
  // fall a short way and die. They only fire when the player is close enough to be looking at
  // the thing (about four tiles), and only when nothing is between the two - a spark seen through
  // a wall would give away a room you have not entered.
  //
  // Timing is per-object and derived from its tile, so two sets in the same room do not crackle
  // in unison. The rate rises as you get nearer, which makes walking up to one feel like
  // approaching something live rather than triggering a radius.
  //
  // Two kinds share this: the television and the office computer. They differ only in where the
  // glass is - the monitor sits higher on a desk and its face is much closer to the tile centre -
  // so the geometry is a small table rather than two copies of the same loop.
  const ARC_KINDS = {
    [O.TV]:          { face: 0.42, z: 0.62, zJitter: 0.12, maxD: 4.2 },
    // The monitor's glass spans z 0.845-1.34 (about 30-47 px above the floor), so sparks have to
    // leave from the middle of it. At the TV's 0.62 they would spray out of the desk drawer.
    [O.COMPUTERDESK]:{ face: 0.20, z: 1.10, zJitter: 0.16, maxD: 4.0 }
  };
  let tvSparkT = 0;
  function arcTick(S, dt) {
    const p = S.player;
    if (!p || p.dead) return;
    tvSparkT -= dt;
    if (tvSparkT > 0) return;
    tvSparkT = 0.12;                                   // scan a few times a second, not every frame
    const tx = Math.floor(p.x), ty = Math.floor(p.y);
    let fired = 0;
    for (let y = ty - 4; y <= ty + 4 && fired < 2; y++) for (let x = tx - 4; x <= tx + 4; x++) {
      const o = W.getObj(x, y);
      if (!o) continue;
      const K = ARC_KINDS[o.t];
      if (!K) continue;
      const d = Math.hypot(x + 0.5 - p.x, y + 0.5 - p.y);
      if (d > K.maxD) continue;                        // out of arm's reach, no arcing
      if (!W.los(p.x, p.y, x + 0.5, y + 0.5)) continue; // a wall between us: no free preview
      // A burst every ~0.7 s right up close, thinning to one every few seconds at the edge of
      // the radius. The scan runs every 0.12 s, so this is the chance per scan, not per frame:
      // frequent enough to notice you are standing next to something live, sparse enough that it
      // never turns into a firework.
      const near = 1 - d / K.maxD;
      if (Math.random() > 0.03 + near * 0.19) continue;
      // sparks leave the glass, so spawn from the screen's own height and push them outward from
      // the front face rather than from the middle of the cabinet
      const ang = ((o.f | 0) & 3) * Math.PI / 2;
      const fx = Math.cos(ang), fy = Math.sin(ang);    // the +x face, i.e. where the screen is
      const bx = x + 0.5 + fx * K.face, by = y + 0.5 + fy * K.face;
      const n = 2 + ((Math.random() * 2) | 0);
      for (let i = 0; i < n; i++) {
        const spread = (Math.random() - 0.5) * 0.9;
        const sa = ang + Math.PI / 2 * spread;
        const sp = 0.5 + Math.random() * 1.1;
        E.particle(S, {
          type: 'tvSpark',
          x: bx + (Math.random() - 0.5) * 0.16, y: by + (Math.random() - 0.5) * 0.16,
          z: K.z + Math.random() * K.zJitter,
          vx: Math.cos(sa) * sp, vy: Math.sin(sa) * sp, vz: 0.5 + Math.random() * 0.8,
          life: 0.18 + Math.random() * 0.22, grav: 7
        });
      }
      fired++;
      A.play('tvArc', x + 0.5, y + 0.5, 0.55, 9);        // audible only in the same room
    }
  }

  // Weather is a small front machine, not a set of independent dials. A front is born, builds,
  // holds and fades, and only plausible neighbours can follow it: clear -> overcast -> rain ->
  // storm and back, with snow replacing rain whenever the air is cold enough. The type is decided
  // by an actual temperature (daily curve + a per-day anomaly + evaporative cooling), so rain
  // turns to snow as the night cools and back to rain when morning warms the air. Nothing jumps
  // from clear straight to a blizzard, and storms never appear in freezing weather.
  function startFront(S, kind, mid) {
    const w = S.weather;
    // The air decides what falls. A cold rain is snow, a warm snow is rain, and a storm needs
    // enough warmth to exist at all.
    if (kind === 'snow' && (w.temp || 0) > 2.2) kind = 'rain';
    if (kind === 'rain' && (w.temp || 0) <= 1.2) kind = 'snow';
    if (kind === 'storm' && (w.temp || 0) < 3) kind = (w.temp || 0) <= 1.2 ? 'snow' : 'rain';
    w.front = kind;
    w.peak = kind === 'rain' ? 0.4 + Math.random() * 0.35
      : kind === 'storm' ? 0.8 + Math.random() * 0.2
      : kind === 'snow' ? 0.6 + Math.random() * 0.4 : 0;
    if (mid) { w.phase = 'hold'; w.dur = 50 + Math.random() * 70; }
    else { w.phase = 'build'; w.dur = 18 + Math.random() * 17; }
    w.pt = w.dur;
    if (kind === 'storm' && !mid) Game.toast(S, 'A storm rolls in.');
  }
  function chooseNextFront(S) {
    const w = S.weather, r = Math.random();
    switch (w.front) {
      case 'clear': startFront(S, r < 0.6 ? 'overcast' : 'clear'); break;
      case 'overcast':
        if (r < 0.5) startFront(S, (w.temp || 0) <= 1.2 ? 'snow' : 'rain');
        else if (r < 0.78) startFront(S, 'clear');
        else startFront(S, 'overcast');
        break;
      case 'rain':
        if (r < 0.16 && (w.temp || 0) > 4) startFront(S, 'storm');
        else if (r < 0.55) startFront(S, (w.temp || 0) <= 1.2 ? 'snow' : 'overcast');
        else startFront(S, 'overcast');
        break;
      case 'storm': startFront(S, r < 0.55 ? 'rain' : 'overcast'); break;
      case 'snow': startFront(S, r < 0.45 ? 'snow' : (r < 0.8 ? 'overcast' : 'clear')); break;
      default: startFront(S, 'clear');
    }
  }
  // The daily curve peaks at 15:00 and bottoms out at 03:00. The per-day anomaly is what makes
  // one night mild rain and another a proper snow squall. Rain and snow cool the air they fall
  // through, so a heavy front also drags the temperature down a little.
  function updateWeather(S, dt, quiet) {
    const w = S.weather;
    const base = 8.5 + 6.5 * Math.cos((S.hour - 15) / 24 * Math.PI * 2) + (w.anom || 0);
    w.temp = base - w.rain * 1.1 - w.snow * 2.2 - (w.front === 'storm' ? 0.8 : 0);
    // precipitation flips phase with the temperature, but only while the front is still active
    if (w.front === 'rain' && w.temp <= 0.8 && w.rain > 0.08 && w.phase !== 'fade') {
      w.front = 'snow'; w.peak = Math.min(0.95, Math.max(0.55, w.peak));
      if (!quiet) Game.toast(S, 'Rain turns to snow.');
    } else if (w.front === 'snow' && w.temp >= 2.4 && w.snow > 0.08 && w.phase !== 'fade') {
      w.front = 'rain'; w.peak = Math.min(0.8, Math.max(0.35, w.peak));
      if (!quiet) Game.toast(S, 'The snow turns to rain.');
    }
    w.pt -= dt;
    if (w.pt <= 0) {
      if (w.phase === 'build') { w.phase = 'hold'; w.dur = 55 + Math.random() * 85; w.pt = w.dur; }
      else if (w.phase === 'hold') { w.phase = 'fade'; w.dur = 22 + Math.random() * 18; w.pt = w.dur; }
      else chooseNextFront(S);
    }
    const ramp = w.dur > 0 ? U.clamp(1 - w.pt / w.dur, 0, 1) : 1;
    const amp = w.peak * (w.phase === 'build' ? ramp : (w.phase === 'fade' ? 1 - ramp : 1));
    if (w.front === 'rain' || w.front === 'storm') { w.target = amp; w.targetSnow = 0; }
    else if (w.front === 'snow') { w.targetSnow = amp; w.target = 0; }
    else { w.target = 0; w.targetSnow = 0; }
  }
  // Snow settles everywhere outdoors. Building floors are skipped by the renderer, so the
  // cover can be a single global number instead of per-tile bookkeeping. Rain melts it quickly;
  // a clear, warm day melts it steadily, while a freezing night keeps it on the ground.
  function updateGroundWeather(S, dt) {
    const w = S.weather;
    const previousCover = S.snowCover || 0;
    let cover = previousCover;
    if (w.snow > 0.06) cover += dt * 0.022 * w.snow;
    else if (w.rain > 0.1) cover -= dt * 0.012 * w.rain;
    else {
      const melt = 0.0004 + 0.0016 * Math.max(0, (w.temp || 0) - 0.5);
      cover -= dt * melt * (0.5 + 0.5 * DSZ.Render.daylight(S.hour));
    }
    S.snowCover = U.clamp(cover, 0, 1);
    // Surface sheen is cosmetic. Rain and thaw wet the road; sunshine dries it.
    const thaw = Math.max(0, previousCover - S.snowCover);
    const drying = .003 + .009 * DSZ.Render.daylight(S.hour);
    w.wetRoad = U.clamp((w.wetRoad || 0) + thaw*.6 +
      dt * (w.rain > .05 ? w.rain*.055 : -drying), 0, 1);
  }
  // Footprints are only worth leaving when there is snow on the ground. Each step drops one
  // boot mark, alternating left/right, and the marks fade faster while it is still snowing.
  // Zombies can smell/follow this trail (js/ents.js), which is the cost of moving quietly.
  function addTrack(S, p) {
    const cover = S.snowCover || 0;
    if (cover < 0.12 || p.driving || W.insideBuilding(p.x, p.y)) return;
    const side = (p.trackSide = -(p.trackSide || 1));
    const a = (Math.abs(p.vx) + Math.abs(p.vy) > 0.01) ? Math.atan2(p.vy, p.vx) : p.ang;
    const off = 0.16 * side;
    S.tracks.push({
      x: p.x + Math.cos(a + Math.PI / 2) * off,
      y: p.y + Math.sin(a + Math.PI / 2) * off,
      ang: a, ttl: 70 + cover * 35, max: 105
    });
    if (S.tracks.length > 220) S.tracks.shift();
  }
  function updateTracks(S, dt) {
    if (!S.tracks || !S.tracks.length) return;
    const fill = 1 + (S.weather.snow || 0) * 2;
    for (let i = S.tracks.length - 1; i >= 0; i--) {
      const t = S.tracks[i];
      t.ttl -= dt * fill;
      if (t.ttl <= 0) S.tracks.splice(i, 1);
    }
  }
  function updateWorld(S, dt) {
    const w = S.weather;    S.time += dt; S.hour += dt * 24 / C.DAY_LEN * (S.sleeping ? 1 : 1); if (S.hour >= 24) {
      S.hour -= 24; S.day++; Game.toast(S, 'Day ' + S.day);
      // Each day drifts a few degrees from the last: a run of mild days followed by a cold snap
      // reads better than a brand-new climate every midnight.
      w.anom = U.clamp((w.anom || 0) + (Math.random() - 0.5) * 3.2, -7, 5);
    }
    updateWeather(S, dt);
    w.rain += (w.target - w.rain) * Math.min(1, dt * 0.2);
    w.snow += (w.targetSnow - w.snow) * Math.min(1, dt * 0.2);
    w.flash = Math.max(0, w.flash - dt * 2.2);
    if (w.front === 'storm' && w.rain > 0.55) { w.lt -= dt; if (w.lt <= 0) { w.lt = 12 + Math.random() * 30; w.flash = 1; w.thunder = 0.4 + Math.random() * 1.5; } }
    if (w.thunder > 0) { w.thunder -= dt; if (w.thunder <= 0) { A.play('explosion', S.player.x, S.player.y, 0.5, 400); } }
    if (w.snow > 0.15 && !(w.snowWas > 0.15)) Game.toast(S, 'Snow begins to fall.');
    w.snowWas = w.snow;
    updateGroundWeather(S, dt); updateTracks(S, dt);
    const night = 1 - DSZ.Render.daylight(S.hour); A.setAmbient(night, w.rain, w.snow);
    A.setListener(S.player.x, S.player.y);
    updateHorde(S, dt, night);
    arcTick(S, dt);
    // rain splashes
    if (w.rain > 0.1 && Math.random() < dt * w.rain * 40) {
      const a = Math.random() * 6.28, d = Math.random() * 10;
      const x = S.player.x + Math.cos(a) * d, y = S.player.y + Math.sin(a) * d;
      if (!W.insideBuilding(x, y)) E.particle(S, { type: 'splash', x, y, z: 0, vx: 0, vy: 0, vz: 0, life: 0.35 });
    }
    // Living worlds never use the player-centred trickle of reinforcements.
    if (S.worldMode === 'living') {
      DSZ.Population.update(S, dt, night);
      return;
    }
    // Classic Horde Mode: dynamic zombie spawns around the player
    S.spawnT -= dt;
    if (S.spawnT <= 0) {
      S.spawnT = 14 - night * 6 + Math.random() * 8; const p = S.player;
      if (S.zombies.length < 520 && (S.activeZ || 0) < 55 + night * 25) {
        for (let k = 0; k < 14; k++) {
          const a = Math.random() * 6.28, d = 26 + Math.random() * 10, x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d;
          if (!W.inb(Math.floor(x), Math.floor(y)) || W.isSolid(Math.floor(x), Math.floor(y)) || W.insideBuilding(x, y) || W.los(p.x, p.y, x, y) && d < 30) continue;
          const type = U.weighted(Math.random, [['walker', 80], ['runner', 6 + night * 10], ['brute', 3], ['crawler', 4]]);
          const z = E.spawnZombie(S, x, y, type); z.state = 'investigate'; z.tx = p.x + (Math.random() - 0.5) * 8; z.ty = p.y + (Math.random() - 0.5) * 8; z.alert = 14; z.sleeper = false; break;
        }
      }
    }
  }
  function updateSleep(S, dt) {
    const s = S.sleeping; if (!s) return; const p = S.player;
    // fast-forward: ~1 game hour per real second
    const steps = 20, step = dt * 60 / steps * 1.0;
    s.t += dt; S.hour += (dt * 60) * (24 / C.DAY_LEN); if (S.hour >= 24) { S.hour -= 24; S.day++; }
    p.energy = Math.min(100, p.energy + 14 * dt); p.hp = Math.min(100, p.hp + 3 * dt * (p.food > 20 && p.water > 20 ? 1 : 0));
    p.crouch = false; p.sneak = false; p.runToggle = false; p.running = false; p.pose.crouch = false; // standing up resets the movement toggles
    // fast-forward the same weather machine: sleeping through a front should wake you in
    // whatever it left behind, not in a frozen snapshot of bedtime
    updateWeather(S, dt * 60, true);
    S.weather.rain += (S.weather.target - S.weather.rain) * Math.min(1, dt * 2);
    S.weather.snow += (S.weather.targetSnow - S.weather.snow) * Math.min(1, dt * 2);
    updateGroundWeather(S, dt * 60); updateTracks(S, dt * 60);
    for (const z of S.zombies) if (!z.dead && z.state === 'chase' && Math.hypot(z.x - p.x, z.y - p.y) < 14) { S.sleeping = null; Game.toast(S, 'Something woke you up!', 'bad'); return; }
    if (p.energy >= 100 || s.t > 8) { S.sleeping = null; Game.toast(S, 'You wake up refreshed.'); }
  }
  function updateCamera(S, dt) {
    const p = S.player, cam = S.cam;
    const look = p.aiming ? 0.42 : 0.2; let tx = p.x, ty = p.y;
    if (!p.driving && !DSZ.UI.blockMouse()) { tx += (S.mouse.wx - p.x) * look; ty += (S.mouse.wy - p.y) * look; }
    if (p.driving) { tx += p.driving.vx * 0.35; ty += p.driving.vy * 0.35; }
    const k = Math.min(1, dt * (p.driving ? 3.5 : 6)); cam.x += (tx - cam.x) * k; cam.y += (ty - cam.y) * k;
    const tz = cam.tz * (p.driving ? 0.92 : 1); cam.zoom += (tz - cam.zoom) * Math.min(1, dt * 3);
    cam.shake = Math.max(0, cam.shake - dt * 3);
    // Impaired timer decay
    if (S.player.impaired) {
      S.player.impairTimer = Math.max(0, S.player.impairTimer - dt);
      if (S.player.impairTimer <= 0) S.player.impaired = false;
    }
    DSZ.impairAudio = S.player.impaired ? true : false;
  }

  // The sink tap drips: while the player stands at the basin the tap occasionally lets a drop
  // fall into the water. Purely cosmetic - one falling drop plus a plink - so a sink never reads
  // as a dry tub.
  let sinkDripT = 0, drippingSink = null;
  function updateSinkDrip(S, dt) {
    if (S.paused || S.state !== 'play') return;
    const p = S.player; if (p.driving) return;
    const tx = Math.floor(p.x), ty = Math.floor(p.y);
    let near = null, nd = 2.2;
    for (let y = ty - 2; y <= ty + 2; y++) for (let x = tx - 2; x <= tx + 2; x++) {
      const o = W.getObj(x, y); if (!o || o.t !== O.SINK) continue;
      const d = Math.hypot(x + 0.5 - p.x, y + 0.5 - p.y);
      if (d < nd && W.canUseFixture(p,o)) { nd = d; near = o; }
    }
    if (near !== drippingSink) { drippingSink=near; sinkDripT=0; }
    if (!near) return;
    sinkDripT -= dt; if (sinkDripT > 0) return; sinkDripT = 1 + Math.random() * 2;
    E.particle(S, { type:'drip', ...DSZ.Props.sinkDrip(near), vx:0, vy:0, vz:0, life:1, grav:5 });
  }
  // ---------------------------------------------------------------- main update
  // Optional three-phase arc: survive the first night, build a base, hold it through a horde.
  // Every phase is a small tracker; the sandbox keeps running whether the player follows it or not.
  Game.updateObjectives = function (S) {
    const q = S.objectives;
    if (!q || q.done || !S.player || S.player.dead || S.state !== 'play') return;
    const P = S.player.inv;
    const elapsed = (S.day - 1) * 24 + S.hour - C.START_HOUR;
    if (q.phase === 0) {
      if (q.step === 0 && Inv.has(P, 'radio')) { q.step = 1; Game.toast(S, 'Radio found. Now close two doors.'); A.play('click'); }
      if (q.step === 1 && q.doors.length >= 2) { q.step = 2; Game.toast(S, 'Shelter secured. Survive until dawn.'); A.play('click'); }
      // 17.2 -> 06:00 next day is 12.8 in-game hours from the start.
      if (q.step === 2 && elapsed >= 12.8) {
        const left = Inv.give(P, Inv.make('repairkit'));
        if (left) Game.dropFn(S)(left); // full pack: leave the reward at the player's feet
        Game.toast(S, 'You made it through the first night. +Repair Kit'); A.play('pickup');
        q.phase = 1; q.buildBase = S.stats.built; q.built = 0;
        Game.toast(S, 'Next: build four structures and repair a vehicle.');
      }
    } else if (q.phase === 1) {
      q.built = Math.max(0, S.stats.built - q.buildBase);
      if (q.built >= 4 && q.repaired) {
        q.phase = 2;
        Game.toast(S, 'Base ready. Hold it until the next dawn.'); A.play('click');
      }
    } else if (q.phase === 2) {
      // The second dawn is 36.8 hours after the 17.2 start.
      if (elapsed >= 36.8) {
        q.done = true;
        Game.toast(S, S.worldMode === 'living' ? 'Your shelter held until dawn.' : 'You held the base through the horde.'); A.play('pickup');
      }
    }
  };
  Game.closeDoorForQuest = function (S, o) {
    const q = S.objectives;
    if (!q || q.done || q.doors.length >= 2 || !o) return;
    const key = o.x + ',' + o.y;
    if (q.doors.indexOf(key) < 0) q.doors.push(key);
  };
  Game.update = function (S, dt) {
    if (S.paused) return;
    E.prepareCarCollisions(S);
    if (S.state === 'dead') { updateWorldLite(S, dt); return; }
    updateWorld(S, dt);
    updateSinkDrip(S, dt);
    updatePlayer(S, dt);
    Game.updateObjectives(S);
    updateBuild(S, dt);
    updateSurvival(S, dt);
    updateSleep(S, dt);
    DSZ.Dog.update(S, dt);
    E.updateZombies(S, dt); E.updateCars(S, dt); E.updateParticles(S, dt);
    updateCamera(S, dt);
    // autosave is spread over several frames so it never stalls the game loop
    S.saveT -= dt; if (S.saveT <= 0) { S.saveT = 60; Game.saveBegin(S); }
    Game.saveStep(4);
  };
  // Death screen: keep the world visibly alive (particles, zombies, cars, the slow camera
  // pullback) but do NOT advance the in-game clock. S.time still ticks because several
  // animations read it, but the hour is frozen so the HUD clock stops at the moment of death.
  function updateWorldLite(S, dt) { S.time += dt; E.updateParticles(S, dt); E.updateZombies(S, dt); E.updateCars(S, dt); updateCamera(S, dt); S.cam.zoom += (1.25 - S.cam.zoom) * dt; }

  // ---------------------------------------------------------------- save / load
  let saveJob = null;
  function scanSaveRows(S, y0, y1, mods, base) {
    for (let y = y0; y < y1; y++) for (let x = 0; x < C.W; x++) {
      const o = W.obj[y * C.W + x]; if (!o) continue;
      if (o.base) { base.push({ t: o.t, x, y, f: o.f, open: o.open, hp: o.hp, fuel: o.fuel, lit: o.lit, water: o.water, grid: o.grid }); }
      else if (o.grid || o.searched || o.broken || o.chop || o.fuelLeft !== undefined || o.open !== undefined && o.open !== o.open0 || o.hp !== undefined && o.maxhp && o.hp < o.maxhp) mods.push({ x, y, grid: o.grid, searched: o.searched, broken: o.broken, open: o.open, locked: o.locked, hp: o.hp, chop: o.chop, fuelLeft: o.fuelLeft });
    }
  }
  function savePayload(S, mods, base) {
    const p = S.player;
    return {
      worldMode: S.worldMode, population: S.worldMode === 'living' ? DSZ.Population.save(S) : undefined,
      horde: { active: S.horde.active, night: S.horde.night, announced: S.horde.announced, surgeT: S.horde.surgeT, spawned: S.horde.spawned, left: S.horde.left, nights: S.horde.nights, killed: S.horde.killed || 0 },
      objectives: { step: S.objectives.step, doors: S.objectives.doors.slice(), done: S.objectives.done,
        phase: S.objectives.phase, buildBase: S.objectives.buildBase, built: S.objectives.built, repaired: S.objectives.repaired },
      v: 1, seed: S.seed, hour: S.hour, day: S.day, difficulty: S.difficulty || 'normal', stats: S.stats,
      bathroom: DSZ.Gen.hasBathroom ? 1 : 0,
      starterRooms: DSZ.Gen.starterRooms || 0,
      townRooms: DSZ.Gen.townRooms ? 1 : 0,
      weather: { rain: S.weather.rain, wetRoad: S.weather.wetRoad || 0, target: S.weather.target, snow: S.weather.snow || 0, targetSnow: S.weather.targetSnow || 0, front: S.weather.front, phase: S.weather.phase, dur: S.weather.dur, pt: S.weather.pt, peak: S.weather.peak, anom: S.weather.anom || 0 }, snowCover: S.snowCover || 0,
      player: { x: p.x, y: p.y, hp: p.hp, food: p.food, water: p.water, stamina: p.stamina, energy: p.energy, infection: p.infection, bleed: p.bleed, broken: p.broken, inv: p.inv, lightOn: p.lightOn, appearance: p.appearance, wet: p.wet || 0 },
      dog: S.dog ? { x: S.dog.x, y: S.dog.y, ang: S.dog.ang, name: S.dog.name, bond: S.dog.bond, unfed: S.dog.unfed, stay: !!S.dog.stay } : null,
      mods, base, removed: W.removed, drops: S.drops, cars: S.cars.map(c => ({ x: c.x, y: c.y, ang: c.ang, state: c.state, hp: c.hp, fuel: c.fuel, drivable: c.drivable, dead: c.dead, grid: c.grid, kind: c.kind, color: c.color, lightsOn: c.lightsOn, sirenOn: c.sirenOn }))
    };
  }
  Game.save = function (S) {
    S = S || Game.S; if (!S || S.state !== 'play') return false;
    saveJob = null;
    try {
      const mods = [], base = [];
      scanSaveRows(S, 0, C.H, mods, base);
      localStorage.setItem('dsz_save', JSON.stringify(savePayload(S, mods, base))); S.lastSave = Date.now(); return true;
    } catch (e) { console.warn('save failed', e); return false; }
  };
  // non-blocking autosave: spread the world scan over several frames, then write once
  Game.saveBegin = function (S) {
    S = S || Game.S; if (!S || S.state !== 'play') return false;
    saveJob = { S, y: 0, mods: [], base: [] };
    return true;
  };
  Game.saveStep = function (rows) {
    const j = saveJob; if (!j) return false;
    if (j.S !== Game.S || j.S.state !== 'play') { saveJob = null; return false; }
    const n = rows || 4, y1 = Math.min(C.H, j.y + n);
    scanSaveRows(j.S, j.y, y1, j.mods, j.base);
    j.y = y1;
    if (j.y < C.H) return false;
    try {
      localStorage.setItem('dsz_save', JSON.stringify(savePayload(j.S, j.mods, j.base)));
      j.S.lastSave = Date.now();
    } catch (e) { console.warn('save failed', e); }
    saveJob = null; return true;
  };
  Game.hasSave = () => { try { return !!localStorage.getItem('dsz_save'); } catch (e) { return false; } };
  Game.readSave = () => { try { return JSON.parse(localStorage.getItem('dsz_save')); } catch (e) { return null; } };
  Game.deleteSave = () => { try { localStorage.removeItem('dsz_save'); } catch (e) { /* */ } };
  Game.applySave = function (S, d) {
    const p = S.player; S.hour = d.hour; S.day = d.day; Object.assign(S.stats, d.stats);
    const sw = d.weather || {};
    S.weather.rain = sw.rain || 0; S.weather.target = sw.target || 0;
    S.weather.wetRoad = sw.wetRoad ?? S.weather.rain;
    S.weather.snow = sw.snow || 0; S.weather.targetSnow = sw.targetSnow || 0;
    S.weather.anom = typeof sw.anom === 'number' ? sw.anom : 0;
    if (sw.front) {
      S.weather.front = sw.front; S.weather.phase = sw.phase || 'hold';
      S.weather.dur = sw.dur || 90; S.weather.pt = sw.pt || 45; S.weather.peak = sw.peak || 0;
    } else {
      // saves from before the front machine: infer the closest front from the old dials
      const r = S.weather.rain, sn = S.weather.snow;
      S.weather.front = sn > 0.05 ? 'snow' : (r > 0.6 ? 'storm' : (r > 0.05 ? 'rain' : 'clear'));
      S.weather.phase = 'hold'; S.weather.dur = 90; S.weather.pt = 45;
      S.weather.peak = Math.max(r, sn);
    }
    S.weather.temp = 12; // recomputed on the next update from the restored hour and anomaly
    S.snowCover = d.snowCover || 0;
    // keep the running difficulty in sync with the save (a save always wins over the menu)
    const dk = DSZ.DIFF_KEYS.indexOf(d.difficulty) >= 0 ? d.difficulty : 'normal';
    S.difficulty = dk; DSZ.DIFFCUR = DSZ.DIFF[dk];
    if (d.horde) Object.assign(S.horde, d.horde);
    if (d.objectives) {
      S.objectives.step = Math.min(2, Math.max(0, d.objectives.step | 0));
      S.objectives.doors = Array.isArray(d.objectives.doors) ? d.objectives.doors.slice(0, 2) : [];
      S.objectives.done = !!d.objectives.done;
      S.objectives.phase = Math.min(2, Math.max(0, d.objectives.phase | 0));
      S.objectives.buildBase = d.objectives.buildBase | 0;
      S.objectives.built = d.objectives.built | 0;
      S.objectives.repaired = !!d.objectives.repaired;
    }
    Object.assign(p, d.player); p.inv = d.player.inv; Inv.migrateEquip(p.inv, Game.dropFn(S)); Inv.refreshAll(p.inv, Game.dropFn(S)); p.dead = false; p.vx = p.vy = 0;
    // An item can change size between builds (torso garments went to two tiles wide), which can
    // leave a bag saved under the old rule with two items sharing a cell. Re-pack only the
    // grids that actually overlap.
    Inv.repairOverlaps(p.inv, Game.dropFn(S));
    // A save written by an older build can hold a position wedged between props. Slide the
    // player to the closest genuinely standable tile instead of dropping them inside geometry,
    // where moveCircle would block every direction and they would have to wriggle for seconds.
    if (!p.driving) {
      const bld = W.buildingAt(Math.floor(p.x), Math.floor(p.y));
      // Stay inside the same house when possible: sliding along a wall into the street reads as
      // a teleport, while a step to the nearest free corner of the room does not.
      const fix = DSZ.Bld.nearbyStandable(p.x, p.y, 6, bld && bld.kind === 'house' ? bld : null);
      if (fix) { p.x = fix[0]; p.y = fix[1]; }
    }
    for (const idx of d.removed || []) { const x = idx % C.W, y = (idx / C.W) | 0; const o = W.getObj(x, y); if (o && !o.base) { W.removeObj(x, y); } }
    for (const m of d.mods || []) { const o = W.getObj(m.x, m.y); if (!o) continue; if (m.grid) o.grid = m.grid; if (m.searched) o.searched = true; if (m.broken) o.broken = true; if (m.open !== undefined) o.open = m.open; if (m.locked !== undefined) o.locked = m.locked; if (m.hp !== undefined) o.hp = m.hp; if (m.chop) o.chop = m.chop; if (m.fuelLeft !== undefined) o.fuelLeft = m.fuelLeft; W.refresh(m.x, m.y); }
    for (const b of d.base || []) { const o = { t: b.t, f: b.f, v: 0, base: true, b: 0, open: b.open, hp: b.hp, fuel: b.fuel, lit: b.lit, water: b.water, grid: b.grid }; W.setObj(b.x, b.y, o); if (D[b.t].fire && b.lit || b.t === O.BLAMP) Game.attachBaseLight(o); }
    S.drops = d.drops || []; S.cars.length = 0; for (const c of d.cars || []) { const car = E.spawnCar(S, { x: c.x, y: c.y, ang: c.ang, kind: c.kind, color: c.color, state: c.state, seed: 1 }); Object.assign(car, { hp: c.hp, fuel: c.fuel, drivable: c.drivable, dead: c.dead, grid: c.grid, lightsOn: c.lightsOn, sirenOn: c.sirenOn }); }
    S.cam.x = p.x; S.cam.y = p.y; Game.refreshEquipVisuals(S); DSZ.Render.dirtyAll();
    // The dog. A save from before the companion existed has no dog record, so one is placed
    // beside the player instead of the player loading in alone - the dog is part of the game now,
    // not an optional extra. A saved dog that ended up inside geometry is nudged to a free tile.
    if (d.dog && isFinite(d.dog.x) && isFinite(d.dog.y)) {
      S.dog = { x: d.dog.x, y: d.dog.y, ang: d.dog.ang || 0, vx: 0, vy: 0, gait: 0, moving: false, r: 0.2,
                barkT: 0, whineT: 8 + Math.random() * 10, wagT: 0, alert: 0, sprite: null,
                // bond and the hunger timer survive the save; a save from before bonding existed
                // simply has neither, and she comes back at the default 40
                bond: (typeof d.dog.bond === 'number') ? d.dog.bond : 40,
                fedT: 0, petT: 0, unfed: d.dog.unfed || 0, happy: 0,
                // a dog left on stay stays put across a save and load
                stay: !!d.dog.stay,
                // A save from the build where she was called Zuca must not keep the old name, so
                // only a name that differs from both defaults survives the load.
                name: (d.dog.name && d.dog.name !== 'Zuca') ? d.dog.name : 'Rozika' };
      const u = W.unstick(S.dog.x, S.dog.y, 0.2); S.dog.x = u[0]; S.dog.y = u[1];
    } else {
      DSZ.Dog.spawn(S);
    }
  };
})();

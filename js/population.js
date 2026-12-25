/* Living Dead World: persistent residents, street migrations and distant arrivals. */
(function () {
  'use strict';
  const { C, World: W, Gen, Ents: E, U } = DSZ;
  const Pop = DSZ.Population = {};
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const outside = (x, y) => !W.hitCircle(x, y, .43) && !W.insideBuilding(x, y);

  Pop.init = function (S, saved) {
    S.population = { groupT: 12, entryT: 95, lightT: 2, limit: 0 };
    if (saved) {
      Object.assign(S.population, saved.timers);
      for (const data of saved.residents) {
        const z = E.spawnZombie(S, data.x, data.y, data.type, data.seed, data);
        Object.assign(z, data);
        if (z.dead) z.pose = { arms: 'down', af: 0, legs: 'dead', lf: 6, face: z.face };
      }
      return;
    }
    // Keep Gen's seeded building/loot stream intact. The park and forest are quieter;
    // add sentries on the perimeter of high-risk blocks, outside the starter buffer.
    const rng = U.mulberry32(S.seed ^ 0x51e7);
    for (const [x, y, type, opts] of Gen.zombieSpawns) {
      const block = Gen.blocks.find(b => x >= b.x && x < b.x + 26 && y >= b.y && y < b.y + 26);
      if (block && (block.type === 'forest' || block.type === 'park') && rng() < .6) continue;
      E.spawnZombie(S, x, y, type, undefined, opts);
    }
    const extra = { super: 5, hospital: 10, mil: 14, comm: 3 };
    for (const b of Gen.blocks) {
      let n = Math.round((extra[b.type] || 0) * DSZ.DIFFCUR.zDensity);
      for (let k = 0; k < 60 && n; k++) {
        const x = b.x + Math.floor(rng() * 26) + .5, y = b.y - 1.5 + Math.floor(rng() * 3);
        if (!outside(x, y) || Math.hypot(x - S.player.x, y - S.player.y) < 22 ||
            S.zombies.some(z => Math.hypot(x - z.x, y - z.y) < 1)) continue;
        E.spawnZombie(S, x, y, b.type === 'mil' ? 'military' : 'walker');
        n--;
      }
    }
    S.population.limit = S.zombies.length + Math.round(32 * DSZ.DIFFCUR.zDensity);
  };

  // Only gameplay state goes in localStorage. Rebuild specs, animations and paths on load.
  Pop.save = S => ({
    timers: S.population,
    residents: S.zombies.map(z => ({
      x: z.x, y: z.y, type: z.type, seed: z.seed, ang: z.ang, hp: z.hp, speed: z.speed,
      limp: z.limp, sleeper: z.sleeper, lie: z.lie, stand: z.stand, state: z.state,
      tx: z.tx, ty: z.ty, alert: z.alert, lostT: z.lostT, cool: z.cool, burn: z.burn,
      route: z.route, dead: z.dead, face: z.face, grid: z.grid, searched: z.searched, lootRoll: z.lootRoll
    }))
  });

  // A road junction one or two blocks away, independent of the player's position.
  function destination(anchor) {
    const streets = Gen.centers;
    for (let i = 0; i < 32; i++) {
      const x = U.pick(Math.random, streets) + .5, y = U.pick(Math.random, streets) + .5;
      const d = Math.hypot(anchor.x - x, anchor.y - y);
      if (d >= 32 && d <= 85 && outside(x, y)) return { x, y };
    }
    return null;
  }
  function send(group, goal, rally) {
    if (!goal) return;
    for (const z of group) {
      z.state = 'migrate'; z.sleeper = false; z.trackTarget = null;
      z.tx = (rally || goal).x; z.ty = (rally || goal).y; z.alert = 0;
      z.route = { time: 210, pace: .58 + Math.random() * .04 };
      if (rally) {
        z.route.next = goal;
        z.route.gatherT = Math.min(95, 25 + group.length * 2);
      }
    }
  }
  function gather(S, night) {
    const idle = S.zombies.filter(z => !z.dead && z.state === 'idle' && !z.lie && !z.stand &&
      !z.sleeper && !W.insideBuilding(z.x, z.y));
    if (idle.length < 3) return;
    const roll = Math.random();
    const large = roll < .025 + night * .045, medium = roll < .22 + night * .14;
    const count = large ? 30 + Math.floor(Math.random() * 31)
      : medium ? 10 + Math.floor(Math.random() * 11) : 3 + Math.floor(Math.random() * 4);
    const radius = large ? 65 : medium ? 36 : 20;
    for (let attempt = 0; attempt < 8; attempt++) {
      const anchor = U.pick(Math.random, idle);
      const group = idle.filter(z => distance(z, anchor) < radius)
        .sort((a, b) => distance(a, anchor) - distance(b, anchor)).slice(0, count);
      if (group.length < 3) continue;
      const goal = destination(anchor);
      if (!goal) continue;
      // Start the crossing together rather than stringing out along the whole street.
      send(group, goal, { x: anchor.x, y: anchor.y });
      return;
    }
  }
  function arrive(S) {
    const room = S.population.limit - S.zombies.filter(z => !z.dead).length;
    if (room <= 0) return;
    const group = [], size = Math.min(room, 2 + Math.floor(Math.random() * 5));
    let side, street;
    for (let i = 0; i < 40 && group.length < size; i++) {
      // If the road is blocked or visible, try a different entrance before giving up.
      if (!group.length && i % 5 === 0) {
        side = Math.floor(Math.random() * 4);
        street = U.pick(Math.random, Gen.centers);
      }
      const along = street + Math.floor(Math.random() * 11) - 4.5;
      const inset = 1.5 + Math.floor(Math.random() * 4);
      const x = side === 0 ? inset : side === 1 ? C.W - inset : along;
      const y = side === 2 ? inset : side === 3 ? C.H - inset : along;
      if (Math.hypot(S.player.x - x, S.player.y - y) < 75 || !outside(x, y) ||
          S.zombies.some(z => !z.dead && Math.hypot(z.x - x, z.y - y) < 1)) continue;
      group.push(E.spawnZombie(S, x, y, Math.random() < .1 ? 'runner' : 'walker'));
    }
    if (group.length) send(group, destination(group[0]));
  }

  Pop.update = function (S, dt, night) {
    const pop = S.population;
    pop.groupT -= dt * (1 + night);
    pop.entryT -= dt;
    pop.lightT -= dt;
    if (pop.groupT <= 0) { pop.groupT = 28 + Math.random() * 36; gather(S, night); }
    if (pop.entryT <= 0) { pop.entryT = 120 + Math.random() * 180; arrive(S); }
    if (pop.lightT <= 0) {
      pop.lightT = 3;
      if (night < .4) return;
      for (const l of W.lights) {
        const obj = W.getObj(Math.floor(l.x), Math.floor(l.y));
        if (!obj || !obj.base || obj.light !== l) continue;
        for (const z of S.zombies) {
          if (z.dead || z.lie || z.stand || z.state !== 'idle') continue;
          const d = distance(z, l);
          if (d < 3 || d > l.r * 1.8 || !W.los(z.x, z.y, l.x, l.y)) continue;
          z.state = 'investigate'; z.sleeper = false; z.tx = l.x; z.ty = l.y; z.alert = 16;
        }
      }
    }
  };
})();

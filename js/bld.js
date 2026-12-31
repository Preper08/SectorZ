/* Dead SectorZ — procedural building interiors (rooms, doors, windows, furniture) */
(function () {
  'use strict';
  const DSZ = window.DSZ, U = DSZ.U, O = DSZ.O, G = DSZ.G, W = DSZ.World, D = DSZ.OBJDEF;
  const Bld = DSZ.Bld = {};

  const EXT = ['siding_w', 'siding_b', 'siding_g', 'siding_y', 'siding_r', 'brick_r', 'brick_b', 'stucco'];
  const INT = ['int_cream', 'int_green', 'int_blue', 'int_dark'];
  const ROOF = ['#3a3836', '#4a3430', '#2f3a33', '#40434a', '#4d4237', '#38303a'];
  Bld.EXT = EXT; Bld.ROOF = ROOF;

  function wall(x, y, b, mat, imat, rng) { W.setObj(x, y, { t: O.WALL, mat, imat, v: (rng() * 4) | 0, b: b.id }); }
  function isWallT(t) { return t === O.WALL || t === O.DOOR || t === O.WINDOW || t === O.STORE || t === O.GARAGE; }
  function wallAt(x, y) { const o = W.getObj(x, y); return !!(o && isWallT(o.t)); }

  // a free interior tile with an adjacent wall, outside door clearance
  function ringTiles(b, r) {
    const out = [];
    for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) {
      if (W.getObj(x, y) || nearDoor(b, x, y)) continue;
      let n = 0, dir = -1;
      if (wallAt(x + 1, y)) { n++; dir = 2; } // wall to the east: front faces west
      if (wallAt(x, y + 1)) { n++; dir = 3; }
      if (wallAt(x - 1, y)) { n++; dir = 0; }
      if (wallAt(x, y - 1)) { n++; dir = 1; }
      if (n > 0) out.push([x, y, dir, n]);
    }
    return out;
  }
  function nearDoor(b, x, y) {
    for (const d of b.doors) if (Math.abs(d[0] - x) <= 1 && Math.abs(d[1] - y) <= 1) return true;
    return false;
  }
  // Only the tiles directly in front of or behind a door are passage tiles. A piece diagonal to
  // a doorway still leaves the door usable, and repair needs those diagonal tiles when a room is
  // narrow. Placement keeps the wider clearance; repair uses this tighter test.
  function blocksDoor(b, x, y) {
    for (const d of b.doors) if (Math.abs(d[0] - x) + Math.abs(d[1] - y) === 1) return true;
    return false;
  }
  // ---------------------------------------------------------------- prop placement
  // Placement deliberately keeps its original random draws. Reordering candidates would change
  // which tile a draw lands on, but the number of draws stays identical, so the furniture of a
  // building is now chosen from better tiles without touching the shared generator stream's size.
  // Only the retries randomInterior makes afterwards can drift, because they depend on where the
  // pieces actually landed - see the comment there.
  function put(b, r, rng, type, opts) {
    const c = ringTiles(b, r).filter(t => t[3] === 1 || (opts && opts.corner));
    if (!c.length) return null;
    const base = D[type] && D[type].solid ? roomComponents(r, -1, -1) : 0;
    let pool = c.map(t => ({ t, f: placeFlags(b, t, type), split: splitsRoom(r, t[0], t[1], type, base) }));
    if (opts && opts.wall !== undefined) {
      const walls = Array.isArray(opts.wall) ? opts.wall : [opts.wall];
      const forced = pool.filter(p => walls.indexOf(p.t[2]) >= 0);
      if (forced.length) pool = forced;
    }
    pool = prefer(pool, p => !p.split);
    pool = prefer(pool, p => !p.f.window);
    pool = prefer(pool, p => !p.f.frontSolid);
    pool = prefer(pool, p => !p.f.face);
    const t = pool[(rng() * pool.length) | 0].t;
    const o = Object.assign({ t: type, f: t[2], b: b.id, v: (rng() * 4) | 0 }, opts || {});
    W.setObj(t[0], t[1], o); b.props.push(o);
    return o;
  }
  function putFree(b, r, rng, type, opts, force) {
    const c = [];
    for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) if (!W.getObj(x, y) && (force ? !blocksDoor(b, x, y) : !nearDoor(b, x, y))) c.push([x, y]);
    if (!c.length) return null;
    const base = D[type] && D[type].solid ? roomComponents(r, -1, -1) : 0;
    let pool = c.map(p => ({
      p,
      f: freeFlags(b, p[0], p[1], type),
      // only tiles with two or more open neighbours can become an articulation, so that is the
      // only candidate worth flooding for
      split: D[type] && D[type].solid ? splitsRoom(r, p[0], p[1], type, base) : false
    }));
    pool = prefer(pool, p => !p.split);
    if (type === O.CHAIR) pool = prefer(pool, p => p.f.atTable);
    pool = prefer(pool, p => !p.f.blocksInteractive);
    if (type === O.TABLE) pool = prefer(pool, p => !p.f.tableCorner);
    const t = pool[(rng() * pool.length) | 0].p;
    let f = (rng() * 4) | 0;
    if (type === O.CHAIR) {
      for (let d = 0; d < 4; d++) {
        const o = W.getObj(t[0] + WALL_SIDE[d][0], t[1] + WALL_SIDE[d][1]);
        if (o && o.t === O.TABLE) { f = frontSide(d); break; }
      }
    }
    const o = Object.assign({ t: type, f, b: b.id, v: (rng() * 4) | 0 }, opts || {});
    W.setObj(t[0], t[1], o); b.props.push(o);
    return o;
  }

  // ---------------------------------------------------------------- interaction repair
  // Interaction needs a walkable tile beside a piece: findFocus reaches 1.7 tiles from the
  // centre, so a diagonal neighbour counts too. Furniture is placed wall-first and then filled
  // in, and in a two-tile-deep room that can seal the middle pieces in - the tile in front of
  // one piece is the next piece's tile. A closer neighbour can also steal the prompt for good.
  // Placement keeps its original draws, so instead of rejecting a piece we repair afterwards:
  // an interactive piece with no usable approach is moved to a free tile in the same room, or
  // removed if the room has no usable spot left.
  const ORTHO = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const AROUND = [[0, 1], [1, 0], [0, -1], [-1, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  // the side a wall sits on, matching ringTiles: 0 west, 1 north, 2 east, 3 south
  const WALL_SIDE = [[-1, 0], [0, -1], [1, 0], [0, 1]];
  const DIR_OPP = [2, 3, 0, 1];
  // A wall-backed piece stores the side its wall sits on in `f`, so it faces the opposite side.
  function frontSide(side) { return DIR_OPP[side & 3]; }
  function wallTileAt(x, y, side) { const d = WALL_SIDE[side & 3]; return W.getObj(x + d[0], y + d[1]); }
  function isWindowWall(o) { return !!(o && (o.t === O.WINDOW || o.t === O.STORE || o.t === O.BWINDOW)); }
  // True when the piece at o looks toward the wall side `side`, i.e. it would stare straight
  // at a piece leaning on that side.
  function facesSide(o, side) { return !!o && ((o.f | 0) & 3) === frontSide(side); }
  // Number of separate walkable patches in a room, optionally treating one tile as blocked.
  // A room's doors sit on its border and are not part of r, so this only measures furniture
  // closing the floor into islands. Non-solid props (chairs, benches) stay walkable.
  function roomComponents(r, bx, by) {
    const seen = new Set();
    let comps = 0;
    for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) {
      if ((x === bx && y === by) || W.isSolid(x, y)) continue;
      const k = tileKey(x, y);
      if (seen.has(k)) continue;
      comps++;
      const q = [[x, y]]; seen.add(k);
      while (q.length) {
        const [cx, cy] = q.pop();
        for (const d of ORTHO) {
          const nx = cx + d[0], ny = cy + d[1];
          if (nx < r.x0 || nx > r.x1 || ny < r.y0 || ny > r.y1) continue;
          if ((nx === bx && ny === by) || W.isSolid(nx, ny)) continue;
          const nk = tileKey(nx, ny);
          if (seen.has(nk)) continue;
          seen.add(nk); q.push([nx, ny]);
        }
      }
    }
    return comps;
  }
  // Would dropping a solid piece here cut the room into more patches than it already has?
  function splitsRoom(r, x, y, type, base) {
    if (!D[type] || !D[type].solid) return false;
    return roomComponents(r, x, y) > (base === undefined ? roomComponents(r, -1, -1) : base);
  }
  // Flags for a wall tile. Priorities are applied one at a time, so a piece only settles for a
  // worse option when no better tile exists in the room.
  function placeFlags(b, t, type) {
    const x = t[0], y = t[1], side = t[2];
    const back = wallTileAt(x, y, side);
    const window = isWindowWall(back) && !!(D[type] && D[type].h >= 34);
    const fd = WALL_SIDE[frontSide(side)];
    const fx = x + fd[0], fy = y + fd[1];
    const front = W.getObj(fx, fy);
    const frontSolid = !!(front && D[front.t].solid);
    const face = front ? facesSide(front, side) : facesSide(W.getObj(x + fd[0] * 2, y + fd[1] * 2), side);
    return { window, frontSolid, face };
  }
  // Flags for a free tile.
  function freeFlags(b, x, y, type) {
    let atTable = false, blocksInteractive = false, tableCorner = false;
    if (type === O.CHAIR) {
      for (let d = 0; d < 4; d++) { const o = W.getObj(x + WALL_SIDE[d][0], y + WALL_SIDE[d][1]); if (o && o.t === O.TABLE) { atTable = true; break; } }
    }
    if (D[type] && D[type].solid) {
      for (let d = 0; d < 4; d++) {
        const o = W.getObj(x + WALL_SIDE[d][0], y + WALL_SIDE[d][1]);
        if (o && isInteractive(o.t) && ((o.f | 0) & 3) === d) { blocksInteractive = true; break; }
      }
    }
    if (type === O.TABLE) {
      let walls = 0;
      for (const d of ORTHO) if (wallAt(x + d[0], y + d[1])) walls++;
      tableCorner = walls >= 2;
    }
    return { atTable, blocksInteractive, tableCorner };
  }
  // Keep the candidates that pass `test`; fall back to the current pool when none do.
  function prefer(pool, test) {
    const next = pool.filter(test);
    return next.length ? next : pool;
  }
  function isInteractive(t) {
    const d = D[t];
    return !!(d && (d.cont || d.bed || d.station === 'fire' || d.station === 'furnace' || t === O.TV || t === O.SINK || t === O.BRAIN));
  }
  function freeAt(x, y) { return W.inb(x, y) && !W.getObj(x, y) && !W.isSolid(x, y); }
  function tileKey(x, y) { return x + ',' + y; }
  function approachIn(reach, x, y) {
    for (const d of AROUND) if (reach.has(tileKey(x + d[0], y + d[1]))) return true;
    return false;
  }
  // Free tiles a walking player can reach inside a building. Doors count as passable even when
  // closed, since the player can open them. Movement is orthogonal because a body cannot squeeze
  // through the zero-width gap between two diagonally touching solid tiles.
  function reachableSet(b) {
    const seen = new Set(), reach = new Set(), q = [];
    const inb = (x, y) => x >= b.x && x <= b.x + b.w - 1 && y >= b.y && y <= b.y + b.h - 1;
    const passable = (x, y) => { if (!inb(x, y)) return false; const o = W.getObj(x, y); return o ? (!!D[o.t].door || !D[o.t].solid) : !W.isSolid(x, y); };
    const push = (x, y) => {
      const k = tileKey(x, y); if (seen.has(k)) return; seen.add(k);
      const o = W.getObj(x, y);
      if (!o || !D[o.t].door) reach.add(k);
      q.push([x, y]);
    };
    for (const d of b.doors) for (const n of ORTHO) { const x = d[0] + n[0], y = d[1] + n[1]; if (passable(x, y)) push(x, y); }
    while (q.length) {
      const [x, y] = q.pop();
      for (const n of ORTHO) { const nx = x + n[0], ny = y + n[1]; if (passable(nx, ny)) push(nx, ny); }
    }
    return reach;
  }
  function roomOf(b, x, y) {
    for (const r of b.rooms) if (r && x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1) return r;
    return null;
  }
  // The wall side a piece would lean against at (x, y), or -1 when it stands free.
  function wallSideAt(x, y, prefer) {
    if (prefer >= 0) { const d = WALL_SIDE[prefer]; if (wallAt(x + d[0], y + d[1])) return prefer; }
    for (let f = 0; f < 4; f++) { const d = WALL_SIDE[f]; if (wallAt(x + d[0], y + d[1])) return f; }
    return -1;
  }
  // Moving one piece must not take the last reachable neighbour from a piece that had one.
  function preserves(b, before, after, skip) {
    for (const o of b.props) {
      if (o === skip || !D[o.t].solid || !isInteractive(o.t)) continue;
      if (approachIn(before, o.x, o.y) && !approachIn(after, o.x, o.y)) return false;
    }
    return true;
  }
  // Reachability alone is not enough: a closer container or door can steal the interaction
  // prompt for good. The player is not glued to tile centres though - standing near the edge of
  // a tile changes the distances and often makes the intended piece win again. Sample a few
  // legal positions in each reachable tile and check that the piece can actually win the prompt
  // from at least one of them, using findFocus's distance/angle scoring. Transient competitors
  // (drops, zombies, cars) are ignored; they move.
  const SAMPLE = [0.1, 0.35, 0.65, 0.9];
  function focusWins(reach, qx, qy, self) {
    const cx = qx + 0.5, cy = qy + 0.5, range = self.t === O.SINK ? 1.5 : 1.7;
    for (let ty = qy - 2; ty <= qy + 2; ty++) for (let tx = qx - 2; tx <= qx + 2; tx++) {
      if (!reach.has(tileKey(tx, ty))) continue;
      for (const oy of SAMPLE) for (const ox of SAMPLE) {
        const px = tx + ox, py = ty + oy;
        if (W.hitCircle(px, py, 0.27)) continue;
        const dq = Math.hypot(cx - px, cy - py);
        if (dq > range) continue;
        const aim = Math.atan2(cy - py, cx - px);
        let wins = true;
        for (let y = Math.floor(py) - 2; y <= Math.floor(py) + 2 && wins; y++) for (let x = Math.floor(px) - 2; x <= Math.floor(px) + 2; x++) {
          const o = W.getObj(x, y);
          if (!o || o === self) continue;
          const d = D[o.t], ox2 = x + 0.5, oy2 = y + 0.5;
          const dr = Math.hypot(ox2 - px, oy2 - py);
          const door = d.door, r = door ? 1.9 : (o.t === O.SINK ? 1.5 : (d.bed || d.cont || o.t === O.TV || o.t === O.BRAIN ? 1.7 : (d.station === 'fire' || d.station === 'furnace' ? 1.8 : o.pump ? 1.6 : 0)));
          if (!r || dr > r) continue;
          const a = Math.abs(U.angDiff(aim, Math.atan2(oy2 - py, ox2 - px)));
          if (dr + (dr > 0.9 ? a * 0.5 : 0) + (door ? 0.2 : (o.t === O.TV || o.t === O.COMPUTERDESK ? -0.1 : 0)) < dq) { wins = false; break; }
        }
        if (wins) return true;
      }
    }
    return false;
  }
  function relocate(b, o, banned) {
    const oldF = o.f, oldX = o.x, oldY = o.y;
    const room = roomOf(b, o.x, o.y);
    const isRequiredFixture = (o.t === O.FRIDGE || o.t === O.KCAB || o.t === O.COUNTER || o.t === O.SINK);
    if (isRequiredFixture && !room) { W.setObj(oldX, oldY, o); return false; }
    const searchRoom = isRequiredFixture ? room : (room || { x0: b.x + 1, y0: b.y + 1, x1: b.x + b.w - 2, y1: b.y + b.h - 2 });
    if (!searchRoom) { W.setObj(oldX, oldY, o); return false; }
    const wallMounted = wallSideAt(oldX, oldY, oldF) === oldF;
    W.setObj(oldX, oldY, null);                        // the old tile is free while we search
    const before = reachableSet(b);
    const wall = [], free = [];
    for (let y = searchRoom.y0; y <= searchRoom.y1; y++) for (let x = searchRoom.x0; x <= searchRoom.x1; x++) {
      if ((x === oldX && y === oldY) || !freeAt(x, y) || blocksDoor(b, x, y)) continue;
      if (banned && banned.has(tileKey(x, y))) continue;
      const side = wallSideAt(x, y, wallMounted ? oldF : -1);
      (side >= 0 ? wall : free).push([x, y, side]);
    }
    // Prefer the wall the piece used to lean on, then any other wall, then open floor.
    const order = [];
    if (wallMounted) for (const c of wall) if (c[2] === oldF) order.push(c);
    if (wallMounted) for (const c of wall) if (c[2] !== oldF) order.push(c);
    for (const c of free) order.push(c);
    for (const c of wall) if (!order.includes(c)) order.push(c);
    // A TV's screen faces WALL_SIDE[DIR_OPP[f]]; the isometric camera only sees
    // faces pointing east(+x)/south(+y), i.e. TVs mounted on west(0)/north(1) walls.
    // Prefer those walls so the screen stays visible after relocation.
    if (o.t === O.TV) {
      const visible = order.filter(c => c[2] === 0 || c[2] === 1);
      const rest = order.filter(c => c[2] !== 0 && c[2] !== 1);
      order.length = 0;
      for (const c of visible) order.push(c);
      for (const c of rest) order.push(c);
    }
    for (const c of order) {
      o.f = c[2] >= 0 ? c[2] : oldF;
      W.setObj(c[0], c[1], o);
      const after = reachableSet(b);
      if (approachIn(after, c[0], c[1]) && focusWins(after, c[0], c[1], o) && preserves(b, before, after, o)) return true;
      W.setObj(c[0], c[1], null);
    }
    // Nowhere usable: the piece has to go, or it would be a container that can never be opened.
    const i = b.props.indexOf(o); if (i >= 0) b.props.splice(i, 1);
    return false;
  }
  // A wall-backed piece whose backing wall was removed (a partition taken out by door
  // repair, or the old perimeter row after a house grew) is moved to the nearest free tile
  // in the same room that still has a wall of this building behind it. If no such tile
  // exists the piece stays where it is; it is never moved onto open floor just to "fix" it.
  function alignHouseProps(DSZ, spawns) {
    const W = DSZ.World, banned = new Set();
    if (spawns) for (const z of spawns) banned.add(tileKey(Math.floor(z[0]), Math.floor(z[1])));
    // A wall spot may be the only one available but hold a worldgen zombie. Rather than
    // leave the piece floating, move that one spawn to another free tile in the same house.
    const moveSpawn = (b, tx, ty) => {
      if (!spawns) return false;
      let si = -1;
      for (let i = 0; i < spawns.length; i++) if (Math.floor(spawns[i][0]) === tx && Math.floor(spawns[i][1]) === ty) { si = i; break; }
      if (si < 0) return true;
      for (let y = b.y + 1; y < b.y + b.h - 1; y++) for (let x = b.x + 1; x < b.x + b.w - 1; x++) {
        if (W.isSolid(x, y) || W.getObj(x, y) || banned.has(tileKey(x, y))) continue;
        banned.delete(tileKey(tx, ty)); banned.add(tileKey(x, y));
        spawns[si][0] = x + 0.5; spawns[si][1] = y + 0.5;
        return true;
      }
      return false;
    };
    for (const b of W.blds) {
      if (!b || b.kind !== 'house') continue;
      for (const o of b.props.slice()) {
        if (!o || W.getObj(o.x, o.y) !== o || !WALL_BACKED.has(o.t)) continue;
        const oldF = o.f | 0, oldX = o.x, oldY = o.y;
        const bd = WALL_SIDE[oldF & 3], back = W.getObj(oldX + bd[0], oldY + bd[1]);
        if (back && D[back.t].wall && back.b === b.id && !D[back.t].door) continue;
        const room = roomOf(b, oldX, oldY);
        const search = room || { x0: b.x + 1, y0: b.y + 1, x1: b.x + b.w - 2, y1: b.y + b.h - 2 };
        W.setObj(oldX, oldY, null);
        const before = reachableSet(b), cands = [];
        const base = D[o.t] && D[o.t].solid ? roomComponents(search, -1, -1) : 0;
        for (let y = search.y0; y <= search.y1; y++) for (let x = search.x0; x <= search.x1; x++) {
          if (!freeAt(x, y) || blocksDoor(b, x, y)) continue;
          const split = splitsRoom(search, x, y, o.t, base), held = banned.has(tileKey(x, y));
          for (let s = 0; s < 4; s++) {
            const d = WALL_SIDE[s], w = W.getObj(x + d[0], y + d[1]);
            if (!w || !D[w.t].wall || w.b !== b.id || D[w.t].door) continue;
            cands.push({ x, y, s, split, held, score: (s === oldF ? 0 : 10) + (isWindowWall(w) ? 5 : 0) + Math.abs(x - oldX) + Math.abs(y - oldY) });
          }
        }
        cands.sort((a, c) => (a.held ? 1 : 0) - (c.held ? 1 : 0) || (a.split ? 1 : 0) - (c.split ? 1 : 0) || a.score - c.score);
        let moved = false;
        for (const c of cands) {
          o.f = c.s; W.setObj(c.x, c.y, o);
          const after = reachableSet(b);
          if (approachIn(after, c.x, c.y) && preserves(b, before, after, o) && (!isInteractive(o.t) || focusWins(after, c.x, c.y, o))) {
            if (c.held && !moveSpawn(b, c.x, c.y)) { W.setObj(c.x, c.y, null); continue; }
            moved = true; break;
          }
          W.setObj(c.x, c.y, null);
        }
        if (!moved) { o.f = oldF; W.setObj(oldX, oldY, o); }
      }
    }
  }
  Bld.alignHouseProps = alignHouseProps;

  // ---------------------------------------------------------------- TV rooms
  // Two jobs, run together so a couch never hides the picture it is meant to watch:
  //  1. keep the two tiles directly in front of every screen free of furniture (the TV
  //     clearance in repairProps can be undone later by alignHouseProps or the bathroom), and
  //  2. put the couch on the screen side of the set, far enough back that its sprite never
  //     covers the glass, facing the screen.
  function tvFrontTiles(tv) {
    const d = WALL_SIDE[DIR_OPP[tv.f & 3]];
    return [[tv.x + d[0], tv.y + d[1]], [tv.x + d[0] * 2, tv.y + d[1] * 2]];
  }
  function tvScreenSide(tv) { return DIR_OPP[tv.f & 3]; }
  function keepInFront(o) {
    return !!o && (o.t === O.TV || o.t === O.COUCH || o.t === O.SINK || o.t === O.TOILET ||
      o.t === O.SHOWER || o.t === O.FRIDGE || o.t === O.KCAB || o.t === O.COUNTER);
  }
  function structuralTile(o) {
    return !!o && ((D[o.t] && D[o.t].wall) || o.t === O.SCREEN);
  }
  // The small bathroom fitted into a living room is not a separate room, so its four tiles and
  // the ring around them are marked here: a couch or a relocated set must never land inside it.
  function bathroomCells(b) {
    const out = new Set();
    for (let y = b.y; y < b.y + b.h - 1; y++) for (let x = b.x; x < b.x + b.w - 1; x++) {
      let shower = 0, sink = 0, toilet = 0;
      for (const [cx, cy] of [[x, y], [x + 1, y], [x, y + 1], [x + 1, y + 1]]) {
        const o = W.getObj(cx, cy);
        if (!o) continue;
        if (o.t === O.SHOWER) shower++;
        else if (o.t === O.SINK) sink++;
        else if (o.t === O.TOILET) toilet++;
      }
      if (!shower || !sink || !toilet) continue;
      for (let yy = y - 1; yy <= y + 2; yy++) for (let xx = x - 1; xx <= x + 2; xx++) out.add(tileKey(xx, yy));
    }
    return out;
  }
  // A screen or real wall in the viewing corridor can never be cleared, so move the set to a
  // free west/north wall in a living room or bedroom instead. Props in front of the new spot are
  // cleared afterwards by the same pass that clears the old one.
  function findSpawnSpot(b, bath, avoidKey, extraAvoid) {
    const reach = reachableSet(b);
    const ok = (x, y) => {
      const k = tileKey(x, y);
      if (k === avoidKey || bath.has(k) || (extraAvoid && extraAvoid.has(k))) return false;
      if (W.getObj(x, y) || nearDoor(b, x, y)) return false;
      return reach.has(k);
    };
    for (const r of b.rooms) for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) if (ok(x, y)) return [x, y];
    for (let y = b.y + 1; y < b.y + b.h - 1; y++) for (let x = b.x + 1; x < b.x + b.w - 1; x++) if (ok(x, y)) return [x, y];
    return null;
  }
  function relocateBlockedTv(b, tv, bath, spawn) {
    const spawnKey = spawn ? tileKey(Math.floor(spawn[0]), Math.floor(spawn[1])) : '';
    const room = roomOf(b, tv.x, tv.y);
    const rooms = room && (room.type === 'living' || room.type === 'bedroom') ? [room]
      : b.rooms.filter(r => r && (r.type === 'living' || r.type === 'bedroom'));
    // Tier 1 leans the set on a real wall. Tier 2 accepts one of this house's own folding screens
    // as the backing: in a room whose whole west/north side is taken by fixtures, a set in front of
    // a divider still reads on screen, while one turned away from the camera is just a black box.
    // Tier 3 is a free-standing set (no backing at all): the last resort for a room with no wall
    // or divider left, because a floating TV that the player can read beats an invisible one.
    const scan = (screenBack, freeStanding) => {
      const out = [];
      for (const r of rooms) for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) {
        if (W.getObj(x, y) || blocksDoor(b, x, y) || bath.has(tileKey(x, y))) continue;
        for (const side of [0, 1]) {
          if (!freeStanding) {
            const d = WALL_SIDE[side], wall = W.getObj(x + d[0], y + d[1]);
            if (!wall || wall.b !== b.id) continue;
            if (wall.t !== O.WALL && !(screenBack && wall.t === O.SCREEN)) continue;
          }
          const sd = WALL_SIDE[tvScreenSide({ f: side })];
          let ok = true;
          for (let step = 1; step <= 2 && ok; step++) {
            const q = W.getObj(x + sd[0] * step, y + sd[1] * step);
            if (q && (structuralTile(q) || (keepInFront(q) && q.t !== O.COUCH && q.t !== O.TV))) ok = false;
          }
          if (!ok) continue;
          out.push([x, y, side, tileKey(x, y) === spawnKey]);
          break;
        }
      }
      return out;
    };
    const tiers = [scan(false, false), scan(true, false), scan(false, true)].filter(t => t.length);
    if (!tiers.length) return false;
    const seen = new Set(), cand = [];
    for (const t of tiers) for (const c of t) {
      const k = c[0] + ',' + c[1] + '|' + c[2];
      if (seen.has(k)) continue; seen.add(k); cand.push(c);
    }
    if (!cand.length) return false;
    // Prefer a spot that does not need the player spawn to move, then the nearest one.
    cand.sort((p, q) => (p[3] ? 1 : 0) - (q[3] ? 1 : 0) ||
      (Math.abs(p[0] - tv.x) + Math.abs(p[1] - tv.y)) - (Math.abs(q[0] - tv.x) + Math.abs(q[1] - tv.y)));
    const oldX = tv.x, oldY = tv.y, oldF = tv.f;
    for (const c of cand) {
      const dest = tileKey(c[0], c[1]);
      const before = reachableSet(b);
      W.setObj(oldX, oldY, null);
      tv.f = c[2];
      W.setObj(c[0], c[1], tv);
      const after = reachableSet(b);
      // The set is solid. Moving it must not wall off the bathroom (or any other pocket) that
      // was reachable before; a nicer angle is never worth sealing a room.
      let ok = true;
      for (const k of before) if (k !== dest && !after.has(k)) { ok = false; break; }
      if (ok && c[3]) {
        const front = new Set();
        const sd = WALL_SIDE[tvScreenSide({ f: c[2] })];
        front.add(dest);
        front.add(tileKey(c[0] + sd[0], c[1] + sd[1]));
        front.add(tileKey(c[0] + sd[0] * 2, c[1] + sd[1] * 2));
        const alt = findSpawnSpot(b, bath, dest, front);
        if (alt) { spawn[0] = alt[0] + 0.5; spawn[1] = alt[1] + 0.5; }
        else ok = false;
      }
      if (ok) return true;
      W.setObj(c[0], c[1], null);
      tv.f = oldF;
      W.setObj(oldX, oldY, tv);
    }
    return false;
  }
  function clearTvFront(b, tv) {
    let blocked = false;
    for (const [x, y] of tvFrontTiles(tv)) {
      const o = W.getObj(x, y);
      if (!o) continue;
      if (keepInFront(o) || structuralTile(o)) {
        if (o.t !== O.COUCH && o.t !== O.TV) blocked = true;
        continue;
      }
      W.setObj(x, y, null);
      const i = b.props.indexOf(o); if (i >= 0) b.props.splice(i, 1);
    }
    return blocked;
  }
  // A solid piece may only take a seat when it leaves the bathroom, the player's spawn, the
  // front door and every reachable interactive piece usable. Losing a small dead corner of floor
  // is fine; cutting off a room, the entrance or a loot container is not.
  function seatKeepsAccess(b, before, after, dest, bath, spawnKey) {
    if (spawnKey && before.has(spawnKey) && !after.has(spawnKey)) return false;
    for (const k of bath) if (before.has(k) && !after.has(k)) return false;
    for (const o of b.props) {
      if (!o || W.getObj(o.x, o.y) !== o) continue;
      if (!(o.loot || isInteractive(o.t))) continue;
      if (approachIn(before, o.x, o.y) && !approachIn(after, o.x, o.y)) return false;
    }
    for (const d of b.doors) if (approachIn(before, d[0], d[1]) && !approachIn(after, d[0], d[1])) return false;
    return true;
  }
  // Move the couch to the screen side of the set, at least two tiles back: at one tile the
  // backrest overlaps the glass from the isometric camera, at two and three it sits below the
  // picture and the whole screen stays readable.
  function placeCouchAtScreen(b, couch, tv, bath, spawnKey) {
    const room = roomOf(b, tv.x, tv.y);
    if (!room || (room.type !== 'living' && room.type !== 'bedroom')) return false;
    if (roomOf(b, couch.x, couch.y) !== room) return false;
    const screen = tvScreenSide(tv), sd = WALL_SIDE[screen];
    for (const step of [3, 2, 4]) {
      const x = tv.x + sd[0] * step, y = tv.y + sd[1] * step;
      if (roomOf(b, x, y) !== room || blocksDoor(b, x, y) || nearDoor(b, x, y)) continue;
      if (bath.has(tileKey(x, y)) || tileKey(x, y) === spawnKey) continue;
      let blocked = false;
      for (let k = 1; k < step && !blocked; k++) if (W.getObj(tv.x + sd[0] * k, tv.y + sd[1] * k)) blocked = true;
      if (blocked) continue;
      const oldX = couch.x, oldY = couch.y;
      const o = W.getObj(x, y);
      if (o && o !== couch) {
        if (keepInFront(o) || structuralTile(o)) continue;
        if (isInteractive(o.t) || o.loot) {
          // Trade places with a loot container or station in the seat instead of deleting it.
          const before = reachableSet(b);
          W.setObj(oldX, oldY, null);
          W.setObj(x, y, null);
          W.setObj(x, y, couch);
          W.setObj(oldX, oldY, o);
          const after = reachableSet(b);
          if (seatKeepsAccess(b, before, after, tileKey(x, y), bath, spawnKey)) {
            couch.f = screen;
            return true;
          }
          W.setObj(x, y, null);
          W.setObj(oldX, oldY, couch);
          W.setObj(x, y, o);
          continue;
        }
        W.setObj(x, y, null);           // a plain decorative prop, put back if the seat is refused
      }
      const before = reachableSet(b);
      W.setObj(oldX, oldY, null);
      W.setObj(x, y, couch);
      // The couch is solid, so keep everything that matters reachable.
      const after = reachableSet(b), dest = tileKey(x, y);
      if (seatKeepsAccess(b, before, after, dest, bath, spawnKey)) {
        couch.f = screen;               // front side DIR_OPP[f] = opposite the screen normal
        const i = o && o !== couch ? b.props.indexOf(o) : -1;
        if (i >= 0) b.props.splice(i, 1);
        return true;
      }
      W.setObj(x, y, null);
      W.setObj(oldX, oldY, couch);
      if (o && o !== couch) W.setObj(x, y, o);
    }
    return false;
  }
  // Very narrow rooms can leave no straight-on seat in front of the set. The couch already
  // backs onto a real west/north wall, the only walls a TV screen is readable from, so let the
  // two trade places: mount the set on the couch's wall and seat the couch on the screen side.
  // Both moves are checked together so neither the bathroom nor the front door gets walled off.
  function swapTvToCouch(b, couch, tv, bath, spawnKey) {
    const side = couch.f & 3;
    if (side !== 0 && side !== 1) return false;          // couch must back onto a west/north wall
    const back = WALL_SIDE[side], wall = W.getObj(couch.x + back[0], couch.y + back[1]);
    if (!wall || wall.t !== O.WALL || wall.b !== b.id) return false;
    const room = roomOf(b, couch.x, couch.y);
    if (!room || tileKey(couch.x, couch.y) === spawnKey) return false;
    const screen = DIR_OPP[side], sd = WALL_SIDE[screen];
    const cx = couch.x, cy = couch.y, oldX = tv.x, oldY = tv.y, oldF = tv.f;
    const isOldTv = (x, y) => x === oldX && y === oldY;
    for (const step of [3, 2, 4]) {
      const x = cx + sd[0] * step, y = cy + sd[1] * step;
      if (roomOf(b, x, y) !== room || blocksDoor(b, x, y) || nearDoor(b, x, y)) continue;
      if (bath.has(tileKey(x, y)) || tileKey(x, y) === spawnKey) continue;
      let blocked = false;
      for (let k = 1; k < step && !blocked; k++) {
        const q = W.getObj(cx + sd[0] * k, cy + sd[1] * k);
        if (q && q !== couch && !isOldTv(q.x, q.y)) blocked = true;
      }
      if (blocked) continue;
      const o = W.getObj(x, y), removable = o && o !== couch && !isOldTv(x, y);
      if (removable && (keepInFront(o) || structuralTile(o) || isInteractive(o.t) || o.loot)) continue;
      if (removable) W.setObj(x, y, null);
      const before = reachableSet(b);
      W.setObj(cx, cy, null);
      W.setObj(oldX, oldY, null);
      W.setObj(x, y, couch);
      tv.f = side;
      W.setObj(cx, cy, tv);
      const after = reachableSet(b), dest = tileKey(x, y);
      if (seatKeepsAccess(b, before, after, dest, bath, spawnKey)) {
        couch.f = screen;
        const i = removable ? b.props.indexOf(o) : -1;
        if (i >= 0) b.props.splice(i, 1);
        return true;
      }
      W.setObj(x, y, null);
      W.setObj(cx, cy, couch);
      tv.f = oldF;
      W.setObj(oldX, oldY, tv);
      if (removable) W.setObj(x, y, o);
    }
    return false;
  }
  // The couch may already stand on the right wall but south/north of the set, and its own wall
  // spot can be a window (no TV allowed there). Try every other empty west/north wall tile in
  // the room and keep the first one that lets the couch sit straight in front of the glass.
  function relocateTvForCouch(b, couch, tv, bath, spawnKey) {
    const room = roomOf(b, couch.x, couch.y);
    if (!room) return false;
    const scan = (screenBack, freeStanding) => {
      const out = [];
      for (let y = room.y0; y <= room.y1; y++) for (let x = room.x0; x <= room.x1; x++) {
        if ((x === tv.x && y === tv.y) || W.getObj(x, y) || blocksDoor(b, x, y) || bath.has(tileKey(x, y))) continue;
        for (const side of [0, 1]) {
          if (!freeStanding) {
            const d = WALL_SIDE[side], wall = W.getObj(x + d[0], y + d[1]);
            if (!wall || wall.b !== b.id) continue;
            if (wall.t !== O.WALL && !(screenBack && wall.t === O.SCREEN)) continue;
          }
          out.push([x, y, side]);
          break;
        }
      }
      return out;
    };
    const tiers = [scan(false, false), scan(true, false), scan(false, true)].filter(t => t.length);
    const cand = [];
    const seen = new Set();
    for (const t of tiers) for (const c of t) {
      const k = c[0] + ',' + c[1] + '|' + c[2];
      if (seen.has(k)) continue; seen.add(k); cand.push(c);
    }
    if (!cand.length) return false;
    cand.sort((p, q) => (Math.abs(p[0] - couch.x) + Math.abs(p[1] - couch.y)) -
      (Math.abs(q[0] - couch.x) + Math.abs(q[1] - couch.y)) || p[1] - q[1] || p[0] - q[0]);
    const oldX = tv.x, oldY = tv.y, oldF = tv.f;
    for (const [x, y, side] of cand) {
      const before = reachableSet(b);
      W.setObj(oldX, oldY, null);
      tv.f = side;
      W.setObj(x, y, tv);
      const after = reachableSet(b), dest = tileKey(x, y);
      // placeCouchAtScreen screens the viewing corridor itself and checks access again.
      if (seatKeepsAccess(b, before, after, dest, bath, spawnKey) &&
          placeCouchAtScreen(b, couch, tv, bath, spawnKey)) return true;
      W.setObj(x, y, null);
      tv.f = oldF;
      W.setObj(oldX, oldY, tv);
    }
    return false;
  }
  function arrangeTvRooms(spawn) {
    // The spawn is read again for every piece: relocating a set can hand the player a new spawn.
    const spawnKey = () => spawn ? tileKey(Math.floor(spawn[0]), Math.floor(spawn[1])) : '';
    // First clear the viewing corridor. If a screen/wall/fixture cannot be cleared, move the set.
    for (const b of W.blds) {
      if (!b || b.kind !== 'house') continue;
      const bath = bathroomCells(b);
      for (const tv of b.props.slice()) {
        if (!tv || tv.t !== O.TV || W.getObj(tv.x, tv.y) !== tv) continue;
        // A set on an east/south wall aims its glass away from the isometric camera, so the
        // player can never read it (the bathroom's relocation pass can park one there). Send it
        // to a west/north wall before anything else; the screen is the point of the whole piece.
        if ((tv.f & 3) > 1) { if (relocateBlockedTv(b, tv, bath, spawn)) clearTvFront(b, tv); continue; }
        if (clearTvFront(b, tv) && relocateBlockedTv(b, tv, bath, spawn)) clearTvFront(b, tv);
      }
    }
    // Then seat each couch in front of its room's screen.
    for (const b of W.blds) {
      if (!b || b.kind !== 'house') continue;
      const bath = bathroomCells(b);
      for (const couch of b.props) {
        if (!couch || couch.t !== O.COUCH || W.getObj(couch.x, couch.y) !== couch) continue;
        const room = roomOf(b, couch.x, couch.y);
        if (!room || (room.type !== 'living' && room.type !== 'bedroom')) continue;
        let tv = null, best = Infinity;
        for (const t of b.props) {
          if (!t || t.t !== O.TV || W.getObj(t.x, t.y) !== t) continue;
          if (roomOf(b, t.x, t.y) !== room) continue;
          const d = Math.abs(t.x - couch.x) + Math.abs(t.y - couch.y);
          if (d < best) { best = d; tv = t; }
        }
        if (!tv) continue;
        if (!placeCouchAtScreen(b, couch, tv, bath, spawnKey()) &&
            !swapTvToCouch(b, couch, tv, bath, spawnKey()) &&
            !relocateTvForCouch(b, couch, tv, bath, spawnKey())) {
          // No safe straight-on spot: keep the couch out of the viewing corridor, and when it
          // already stands on the screen side, turn it toward the glass without moving it.
          const sd = WALL_SIDE[tvScreenSide(tv)];
          const inFront = (couch.x - tv.x) * sd[0] + (couch.y - tv.y) * sd[1];
          if (inFront > 0) couch.f = tvScreenSide(tv);
        }
      }
    }
  }
  Bld.arrangeTvRooms = arrangeTvRooms;

  // ---------------------------------------------------------------- logical start-house furniture
  // The couch/TV pair is arranged above; every other piece in the start house gets the placement
  // a person would expect: wall-backed pieces against a real wall (never a window when tall, never
  // facing a wall), kitchen fixtures in one run along one wall, beds toward a corner, the dining
  // table out of corners with chairs tucked at it facing the table. A piece only moves to a spot
  // that scores better than where it already stands and passes the same access checks as the couch
  // seat, and nothing is ever deleted: with no logical spot the piece simply stays put.
  function arrangeStartHouseFurniture(b, spawn, zombieSpawns) {
    if (!b || b.kind !== 'house' || !b.rooms || !b.rooms.length) return;
    const bath = bathroomCells(b);
    const spawnKey = spawn ? tileKey(Math.floor(spawn[0]), Math.floor(spawn[1])) : '';
    const banned = new Set();
    if (zombieSpawns) for (const z of zombieSpawns) banned.add(tileKey(Math.floor(z[0]), Math.floor(z[1])));
    const tvFront = new Set();
    for (const p of b.props) {
      if (!p || p.t !== O.TV || W.getObj(p.x, p.y) !== p) continue;
      for (const [x, y] of tvFrontTiles(p)) tvFront.add(tileKey(x, y));
    }
    const KITCHEN = new Set([O.FRIDGE, O.KCAB, O.COUNTER, O.SINK]);
    const live = o => !!o && W.getObj(o.x, o.y) === o;
    const badTile = (x, y, self) => {
      const k = tileKey(x, y);
      if (bath.has(k) || k === spawnKey || tvFront.has(k) || blocksDoor(b, x, y)) return true;
      return banned.has(k) && !(self && self.x === x && self.y === y);
    };
    const backTile = (x, y, side) => { const d = WALL_SIDE[side & 3]; return W.getObj(x + d[0], y + d[1]); };
    const isBackWall = w => !!w && w.b === b.id && (w.t === O.WALL || w.t === O.SCREEN);
    const wallCountAt = (x, y) => { let n = 0; for (const d of ORTHO) if (isBackWall(W.getObj(x + d[0], y + d[1]))) n++; return n; };
    // The wall the kitchen run should follow: the side most kitchen fixtures already lean on.
    // In a split 1-row kitchen several fixtures sit in living-room rows, so count them all.
    let kitchenAnchor = 3;
    {
      const counts = [0, 0, 0, 0];
      for (const o of b.props) {
        if (!o || !KITCHEN.has(o.t) || !live(o) || bath.has(tileKey(o.x, o.y))) continue;
        const side = o.f & 3, w = backTile(o.x, o.y, side);
        if (w && w.b === b.id && (w.t === O.WALL || w.t === O.SCREEN || isWindowWall(w))) counts[side]++;
      }
      let bestN = -1;
      for (const s of [3, 0, 1, 2]) if (counts[s] > bestN) { bestN = counts[s]; kitchenAnchor = s; }
    }
    function wallScore(o, x, y, side, room) {
      const w = backTile(x, y, side);
      if (!w || w.b !== b.id) return Infinity;
      const tall = D[o.t] && D[o.t].h >= 34;
      let score = 0;
      if (w.t === O.WALL) score += 0;
      else if (w.t === O.SCREEN) score += 20;
      else if (isWindowWall(w)) { if (tall) return Infinity; score += 30; }
      else return Infinity;
      const fd = WALL_SIDE[DIR_OPP[side & 3]];
      const front = W.getObj(x + fd[0], y + fd[1]);
      if (front && front !== o && structuralTile(front)) return Infinity;
      if (front && front !== o) score += D[front.t] && D[front.t].solid ? 25 : 8;
      if (nearDoor(b, x, y)) score += 25;
      if (KITCHEN.has(o.t)) {
        if ((side & 3) !== kitchenAnchor) score += 40;
        const axis = (side & 3) % 2 === 0 ? [0, 1] : [1, 0];
        // Chain bonus down the run: a spot that keeps a kitchen neighbour touching (same side)
        // is the "one run" look. Done with a bounded scan so corners and gaps stay cheap.
        for (let k = 1; k <= 3; k++) for (const sgn of [-1, 1]) {
          const q = W.getObj(x + axis[0] * sgn * k, y + axis[1] * sgn * k);
          if (q && q !== o && KITCHEN.has(q.t) && (q.f & 3) === (side & 3)) {
            score -= 18 - (k - 1) * 5;
            let gap = false;
            for (let j = 1; j < k; j++) {
              const mid = W.getObj(x + axis[0] * sgn * j, y + axis[1] * sgn * j);
              if (!mid || !(KITCHEN.has(mid.t) && (mid.f & 3) === (side & 3))) { gap = true; break; }
            }
            if (gap) score += 8;
            break;
          }
        }
      }
      if (o.t === O.BED) score -= Math.max(0, wallCountAt(x, y) - 1) * 12;
      else if (o.t === O.WARDROBE || o.t === O.BOOKSHELF) score -= Math.max(0, wallCountAt(x, y) - 1) * 6;
      if (room && D[o.t] && D[o.t].solid && splitsRoom(room, x, y, o.t)) score += 60;
      score += Math.abs(x - o.x) + Math.abs(y - o.y);
      if ((side & 3) !== (o.f & 3)) score += 3;
      return score;
    }
    function improveWallPiece(o) {
      if (!live(o) || bath.has(tileKey(o.x, o.y))) return;
      const oldX = o.x, oldY = o.y, oldF = o.f | 0;
      const room = roomOf(b, oldX, oldY) || { x0: b.x + 1, y0: b.y + 1, x1: b.x + b.w - 2, y1: b.y + b.h - 2 };
      W.setObj(oldX, oldY, null);
      const cands = [];
      for (let y = room.y0; y <= room.y1; y++) for (let x = room.x0; x <= room.x1; x++) {
        if (W.getObj(x, y) || badTile(x, y, o)) continue;
        for (let side = 0; side < 4; side++) {
          const s = wallScore(o, x, y, side, room);
          if (s < Infinity) cands.push({ x, y, side, s });
        }
      }
      const cur = badTile(oldX, oldY, o) ? Infinity : wallScore(o, oldX, oldY, oldF & 3, room);
      cands.sort((p, q) => p.s - q.s ||
        (Math.abs(p.x - oldX) + Math.abs(p.y - oldY)) - (Math.abs(q.x - oldX) + Math.abs(q.y - oldY)));
      W.setObj(oldX, oldY, o);
      let tries = 0;
      for (const c of cands) {
        if (!(c.s < cur)) break;
        if (c.x === oldX && c.y === oldY && c.side === (oldF & 3)) continue;
        if (++tries > 12) break;
        const before = reachableSet(b);
        W.setObj(oldX, oldY, null);
        o.f = c.side;
        W.setObj(c.x, c.y, o);
        const after = reachableSet(b);
        if (approachIn(after, c.x, c.y) && seatKeepsAccess(b, before, after, tileKey(c.x, c.y), bath, spawnKey) &&
            (!isInteractive(o.t) || focusWins(after, c.x, c.y, o))) return;
        W.setObj(c.x, c.y, null);
        o.f = oldF;
        W.setObj(oldX, oldY, o);
      }
    }
    function tableScore(o, x, y, room) {
      let walls = 0, freeN = 0;
      for (const d of ORTHO) {
        const w = W.getObj(x + d[0], y + d[1]);
        if (w && D[w.t] && D[w.t].wall) walls++;
        if (!w || w === o || !D[w.t].solid) freeN++;
      }
      let score = (walls >= 2 ? 50 : walls === 1 ? 5 : 0) - freeN * 4;
      if (nearDoor(b, x, y)) score += 25;
      if (room && splitsRoom(room, x, y, o.t)) score += 60;
      score += Math.abs(x - o.x) + Math.abs(y - o.y);
      return score;
    }
    function improveTable(o) {
      if (!live(o) || bath.has(tileKey(o.x, o.y))) return;
      const oldX = o.x, oldY = o.y, oldF = o.f | 0;
      const room = roomOf(b, oldX, oldY) || { x0: b.x + 1, y0: b.y + 1, x1: b.x + b.w - 2, y1: b.y + b.h - 2 };
      W.setObj(oldX, oldY, null);
      const cands = [];
      for (let y = room.y0; y <= room.y1; y++) for (let x = room.x0; x <= room.x1; x++) {
        if (W.getObj(x, y) || badTile(x, y, o)) continue;
        cands.push({ x, y, s: tableScore(o, x, y, room) });
      }
      const cur = badTile(oldX, oldY, o) ? Infinity : tableScore(o, oldX, oldY, room);
      cands.sort((p, q) => p.s - q.s ||
        (Math.abs(p.x - oldX) + Math.abs(p.y - oldY)) - (Math.abs(q.x - oldX) + Math.abs(q.y - oldY)));
      W.setObj(oldX, oldY, o);
      let tries = 0;
      for (const c of cands) {
        if (!(c.s < cur)) break;
        if (c.x === oldX && c.y === oldY) continue;
        if (++tries > 12) break;
        const before = reachableSet(b);
        W.setObj(oldX, oldY, null);
        W.setObj(c.x, c.y, o);
        const after = reachableSet(b);
        if (approachIn(after, c.x, c.y) && seatKeepsAccess(b, before, after, tileKey(c.x, c.y), bath, spawnKey)) return;
        W.setObj(c.x, c.y, null);
        o.f = oldF;
        W.setObj(oldX, oldY, o);
      }
    }
    // Kitchen run first (sink, counter, cabinets, fridge), then the rest of the wall pieces.
    for (const t of [O.SINK, O.COUNTER, O.KCAB, O.FRIDGE, O.BED, O.WARDROBE, O.BOOKSHELF,
      O.DESK, O.LOCKER, O.MEDCAB, O.TOILET, O.COMPUTERDESK])
      for (const o of b.props.slice()) if (o && o.t === t) improveWallPiece(o);
    for (const o of b.props.slice()) if (o && o.t === O.TABLE) improveTable(o);
    // Chairs: tucked at a table and facing it. Rotation alone never affects reachability.
    const tables = b.props.filter(p => p && p.t === O.TABLE && live(p));
    function faceChair(chair, table) {
      // Same convention as putFree: f is the direction the chair faces, i.e. toward the table.
      const dx = table.x - chair.x, dy = table.y - chair.y;
      if (Math.abs(dx) >= Math.abs(dy)) chair.f = dx > 0 ? 0 : 2;
      else chair.f = dy > 0 ? 1 : 3;
      if (dx === 0 && dy === 0) chair.f = 0;
    }
    for (const chair of b.props.slice()) {
      if (!chair || chair.t !== O.CHAIR || !live(chair) || bath.has(tileKey(chair.x, chair.y))) continue;
      const room = roomOf(b, chair.x, chair.y);
      const here = tables.filter(t => roomOf(b, t.x, t.y) === room &&
        Math.abs(t.x - chair.x) + Math.abs(t.y - chair.y) === 1);
      if (here.length) { faceChair(chair, here[0]); continue; }
      if (!tables.length) continue;
      const oldX = chair.x, oldY = chair.y, oldF = chair.f | 0;
      const spots = [];
      for (const t of tables) {
        if (roomOf(b, t.x, t.y) !== room) continue;
        for (const d of ORTHO) {
          const x = t.x + d[0], y = t.y + d[1];
          if (W.getObj(x, y) || badTile(x, y, chair) || roomOf(b, x, y) !== room) continue;
          spots.push({ x, y, t, dist: Math.abs(x - oldX) + Math.abs(y - oldY) });
        }
      }
      // A chair also counts as tucked if it can reach a table side by sliding off another
      // piece: allow spots occupied by a plain-table-adjacent prop the chair can swap with.
      spots.sort((p, q) => p.dist - q.dist);
      for (const c of spots.slice(0, 8)) {
        const before = reachableSet(b);
        W.setObj(oldX, oldY, null);
        W.setObj(c.x, c.y, chair);
        chair.f = oldF; faceChair(chair, c.t);
        const after = reachableSet(b);
        if (approachIn(after, c.x, c.y) && seatKeepsAccess(b, before, after, tileKey(c.x, c.y), bath, spawnKey)) break;
        W.setObj(c.x, c.y, null);
        chair.f = oldF;
        W.setObj(oldX, oldY, chair);
      }
    }
  }
  Bld.arrangeStartHouseFurniture = arrangeStartHouseFurniture;

  // Move or remove every interactive piece that cannot actually be used from any reachable tile.
  Bld.repairProps = function (spawns, rng) {
    const banned = new Set();
    if (spawns) for (const z of spawns) banned.add(tileKey(Math.floor(z[0]), Math.floor(z[1])));
    for (const b of W.blds) {
      if (!b) continue;
      for (let pass = 0; pass < 8; pass++) {
        let changed = 0;
        for (const o of b.props.slice()) {
          if (!D[o.t] || !D[o.t].solid || D[o.t].wall) continue; // only solid furniture, never walls
          // Protect TVs: their visibility is handled by the dedicated TV steps below.
          if (o.t === O.TV) continue;
          const isRequired = (o.t === O.FRIDGE || o.t === O.KCAB || o.t === O.COUNTER || o.t === O.SINK);
          const interactive = isInteractive(o.t);
          const reach = reachableSet(b);
          const hasApproach = approachIn(reach, o.x, o.y);
          const ok = interactive ? (hasApproach && focusWins(reach, o.x, o.y, o)) : hasApproach;
          if (ok) continue;
          if (!isRequired) {
            const relocated = relocate(b, o, banned);
            if (W.getObj(o.x, o.y) !== o) { if (relocated) changed++; continue; }
            const reach2 = reachableSet(b);
            if (approachIn(reach2, o.x, o.y)) { changed++; continue; }
          }
          let cleared = false;
          for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]) {
            const nx = o.x + dx, ny = o.y + dy;
            if (!W.inb(nx, ny)) continue;
            const no = W.getObj(nx, ny);
            if (!no || no === o || (D[no.t] && D[no.t].wall)) continue;
            if (no.t === O.FRIDGE || no.t === O.KCAB || no.t === O.COUNTER || no.t === O.SINK) continue;
            W.setObj(nx, ny, null);
            const ni = b.props.indexOf(no); if (ni >= 0) b.props.splice(ni, 1);
            cleared = true; break;
          }
          if (cleared) changed++;
          else if (!(o.t === O.FRIDGE || o.t === O.KCAB || o.t === O.COUNTER || o.t === O.SINK)) {
            const i = b.props.indexOf(o); if (i >= 0) b.props.splice(i, 1); W.setObj(o.x, o.y, null); changed++;
          }
        }
        if (!changed) break;
      }
    }
    // Final TV clearance: repairProps may have relocated interactive furniture into
    // the space in front of a TV. Clear 2 tiles in front of every TV (based on facing)
    // so the screen stays visible and the player isn't trapped.
    for (const b of W.blds) {
      if (!b || b.kind !== 'house') continue;
      for (const tv of b.props.slice()) {
        if (!tv || tv.t !== 37 || W.getObj(tv.x, tv.y) !== tv) continue;
        // The screen faces WALL_SIDE[DIR_OPP[f]] (opposite the wall it is mounted on).
        const d = WALL_SIDE[DIR_OPP[tv.f & 3]];
        for (let step = 1; step <= 2; step++) {
          const cx = tv.x + d[0] * step, cy = tv.y + d[1] * step;
          const o = W.getObj(cx, cy);
          if (o && o !== tv && !D[o.t].wall && o.t !== O.TV) { // don't remove walls or other TVs
            W.setObj(cx, cy, null);
            const oi = b.props.indexOf(o); if (oi >= 0) b.props.splice(oi, 1);
          }
        }
      }
    }
    // Final wall completeness: make sure every perimeter tile of every house has a
    // wall (or door/window) so no wall is ever missing from the house outline.
    for (const b of W.blds) {
      if (!b || b.kind !== 'house') continue;
      const x0 = b.x, y0 = b.y, x1 = b.x + b.w - 1, y1 = b.y + b.h - 1;
      const place = (x, y) => { if (!W.getObj(x, y)) { W.setObj(x, y, { t: O.WALL, mat: b.mat, imat: b.imat, v: 0, b: b.id }); } };
      for (let x = x0; x <= x1; x++) { place(x, y0); place(x, y1); }
      for (let y = y0; y <= y1; y++) { place(x0, y); place(x1, y); }
    }
    // Last resort: a few TVs end up on east/south walls (f=2/3) where the screen
    // faces away from the isometric camera. Move them to any free west(0)/north(1)
    // wall tile in their room so the screen is always visible.
    for (const b of W.blds) {
      if (!b || b.kind !== 'house') continue;
      for (const tv of b.props.slice()) {
        if (!tv || tv.t !== 37 || W.getObj(tv.x, tv.y) !== tv) continue;
        if ((tv.f | 0) === 0 || (tv.f | 0) === 1) continue;
        const room = roomOf(b, tv.x, tv.y);
        if (!room) continue;
        let moved = false;
        for (let y = room.y0; y <= room.y1 && !moved; y++) {
          for (let x = room.x0; x <= room.x1 && !moved; x++) {
            if (W.getObj(x, y)) continue;
            if (blocksDoor(b, x, y)) continue; // only the 4 tiles directly at a door, not diagonals
            for (const side of [0, 1]) {
              const d = WALL_SIDE[side];
              const wo = W.getObj(x + d[0], y + d[1]);
              if (wo && wo.t === 1) { // a real wall, never a door (isWallT counts doors as walls)
                W.setObj(tv.x, tv.y, null);
                tv.f = side;
                W.setObj(x, y, tv);
                // Clear 2 tiles in front of the new screen position
                const sd = WALL_SIDE[DIR_OPP[side]];
                for (let step = 1; step <= 2; step++) {
                  const fx = x + sd[0]*step, fy = y + sd[1]*step;
                  const fo = W.getObj(fx, fy);
                  if (fo && fo !== tv && !D[fo.t].wall && fo.t !== O.TV) {
                    W.setObj(fx, fy, null);
                    const fi = b.props.indexOf(fo); if (fi >= 0) b.props.splice(fi, 1);
                  }
                }
                moved = true;
                break;
              }
            }
          }
        }
      }
    }
    // Last pass: TV relocations and clearance may have shifted objects around doors.
    // Re-run the door repair so no door ends up sealed by a neighbouring wall/prop.
    for (const b of W.blds) { if (b) repairDoors(b); }
    // Every kitchen must keep at least one of each default fixture. Done here, after
    // repairProps has relocated/removed unusable interactive props, so nothing can
    // strip a fixture out again afterwards.
    for (const b of W.blds) {
      if (!b || b.kind !== 'house') continue;
      for (const kr of b.rooms) {
        if (!kr || kr.type !== 'kitchen') continue;
        for (const [type, loot] of [[O.FRIDGE, { loot: 'fridge' }], [O.KCAB, { loot: 'kitchen' }], [O.COUNTER, { loot: 'kitchen' }], [O.SINK, null]]) {
          const present = b.props.some(p => p && p.t === type && p.x >= kr.x0 && p.x <= kr.x1 && p.y >= kr.y0 && p.y <= kr.y1);
          if (present) continue;
          // Keep doors clear when a wall tile is reclaimed for a fixture.
          repairDoors(b);
          if (!put(b, kr, rng, type, loot) && !putFree(b, kr, rng, type, loot) && !putFree(b, kr, rng, type, loot, true)) {
            // A one-row kitchen can be completely full. Reclaim a decorative tile
            // (table/chair) for a required fixture; never displace another fixture.
            const spare = b.props.find(p => p && (p.t === O.TABLE || p.t === O.CHAIR) && p.x >= kr.x0 && p.x <= kr.x1 && p.y >= kr.y0 && p.y <= kr.y1);
            if (spare) {
              const sx = spare.x, sy = spare.y;
              W.setObj(sx, sy, null);
              const si = b.props.indexOf(spare); if (si >= 0) b.props.splice(si, 1);
              const o = Object.assign({ t: type, f: 0, b: b.id, v: 0 }, loot || {});
              W.setObj(sx, sy, o); b.props.push(o);
            } else {
              // A one-row kitchen with every tile occupied: claim a free tile just
              // outside its bounds (still inside the building) and grow the room rect.
              let ex = null, ey = null;
              const usable = (x, y) => W.inb(x, y) && !W.getObj(x, y) && W.room[y * W.w + x] === b.id && !blocksDoor(b, x, y);
              for (let x = kr.x0; x <= kr.x1 && ex === null; x++) for (const y of [kr.y0 - 1, kr.y1 + 1]) {
                if (usable(x, y)) { ex = x; ey = y; break; }
              }
              for (let y = kr.y0; y <= kr.y1 && ex === null; y++) for (const x of [kr.x0 - 1, kr.x1 + 1]) {
                if (usable(x, y)) { ex = x; ey = y; break; }
              }
              if (ex !== null) {
                kr.x0 = Math.min(kr.x0, ex); kr.x1 = Math.max(kr.x1, ex);
                kr.y0 = Math.min(kr.y0, ey); kr.y1 = Math.max(kr.y1, ey);
                const o = Object.assign({ t: type, f: 0, b: b.id, v: 0 }, loot || {});
                W.setObj(ex, ey, o); b.props.push(o);
              } else {
                // Truly sealed one-row kitchen: open one interior wall tile (never
                // the building perimeter or a door/window) and claim it for the room.
                const interior = (x, y) => x > b.x && y > b.y && x < b.x + b.w - 1 && y < b.y + b.h - 1;
                for (let x = kr.x0; x <= kr.x1 && ex === null; x++) for (const y of [kr.y0 - 1, kr.y1 + 1]) {
                  const o = W.getObj(x, y);
                  if (interior(x, y) && o && o.t === O.WALL && o.b === b.id && !blocksDoor(b, x, y)) { ex = x; ey = y; break; }
                }
                for (let y = kr.y0; y <= kr.y1 && ex === null; y++) for (const x of [kr.x0 - 1, kr.x1 + 1]) {
                  const o = W.getObj(x, y);
                  if (interior(x, y) && o && o.t === O.WALL && o.b === b.id && !blocksDoor(b, x, y)) { ex = x; ey = y; break; }
                }
                if (ex !== null) {
                  W.setObj(ex, ey, null);
                  kr.x0 = Math.min(kr.x0, ex); kr.x1 = Math.max(kr.x1, ex);
                  kr.y0 = Math.min(kr.y0, ey); kr.y1 = Math.max(kr.y1, ey);
                  const o = Object.assign({ t: type, f: 0, b: b.id, v: 0 }, loot || {});
                  W.setObj(ex, ey, o); b.props.push(o);
                } else {
                  // Last resort: a free kitchen tile sits next to a redundant interior
                  // door. Remove that door (never the front door) and use the tile.
                  for (let x = kr.x0; x <= kr.x1 && ex === null; x++) for (let y = kr.y0; y <= kr.y1 && ex === null; y++) {
                    if (W.getObj(x, y)) continue;
                    for (const dd of [[0,1],[0,-1],[1,0],[-1,0]]) {
                      const dx = x + dd[0], dy = y + dd[1];
                      const o = W.getObj(dx, dy);
                      if (!o || o.t !== O.DOOR || o.b !== b.id || o.front) continue;
                      if (b.frontDoor[0] === dx && b.frontDoor[1] === dy) continue;
                      W.setObj(dx, dy, null);
                      const di = b.doors.findIndex(d => d[0] === dx && d[1] === dy);
                      if (di >= 0) b.doors.splice(di, 1);
                      ex = x; ey = y; break;
                    }
                  }
                  if (ex !== null) {
                    const o = Object.assign({ t: type, f: 0, b: b.id, v: 0 }, loot || {});
                    W.setObj(ex, ey, o); b.props.push(o);
                  }
                }
              }
            }
          }
        }
      }
    }
    // Expanding a kitchen rect can swallow a bed/wardrobe/crate placed earlier.
    // Remove any such prop so a kitchen never contains one.
    for (const b of W.blds) {
      if (!b || b.kind !== 'house') continue;
      for (const kr of b.rooms) {
        if (!kr || kr.type !== 'kitchen') continue;
        for (const p of b.props.slice()) {
          if (!p || (p.t !== O.BED && p.t !== O.WARDROBE && p.t !== O.CRATE && p.t !== O.BOOKSHELF)) continue;
          if (!(p.x >= kr.x0 && p.x <= kr.x1 && p.y >= kr.y0 && p.y <= kr.y1)) continue;
          // Remove in place; re-adding would risk landing in the overlapping kitchen again.
          W.setObj(p.x, p.y, null);
          const pi = b.props.indexOf(p); if (pi >= 0) b.props.splice(pi, 1);
        }
      }
    }
    // Final pass: TV clearance and kitchen stock guarantee above may have sealed
    // (or freshly placed) furniture. Re-run the repair so every piece has an
    // approach tile.
    for (const b of W.blds) {
      if (!b) continue;
      for (let pass = 0; pass < 8; pass++) {
        let changed = 0;
        for (const o of b.props.slice()) {
          if (!D[o.t] || !D[o.t].solid || D[o.t].wall) continue;
          // Protect TVs: their visibility is handled by the dedicated TV steps below.
          if (o.t === O.TV) continue;
          const isRequired = (o.t === O.FRIDGE || o.t === O.KCAB || o.t === O.COUNTER || o.t === O.SINK);
          const interactive = isInteractive(o.t);
          const reach = reachableSet(b);
          const hasApproach = approachIn(reach, o.x, o.y);
          const ok = interactive ? (hasApproach && focusWins(reach, o.x, o.y, o)) : hasApproach;
          if (ok) continue;
          if (!isRequired) {
            const relocated = relocate(b, o, banned);
            if (W.getObj(o.x, o.y) !== o) { if (relocated) changed++; continue; }
            const reach2 = reachableSet(b);
            if (approachIn(reach2, o.x, o.y)) { changed++; continue; }
          }
          let cleared = false;
          for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]) {
            const nx = o.x + dx, ny = o.y + dy;
            if (!W.inb(nx, ny)) continue;
            const no = W.getObj(nx, ny);
            if (!no || no === o) continue;
            // Do not clear perimeter walls of any house — they must remain visible
            // so the house outline is always complete. Skip only interior walls.
            const isPerimeter = (() => {
              for (const b2 of W.blds) {
                if (!b2 || b2.kind !== 'house') continue;
                if (nx >= b2.x && nx <= b2.x + b2.w - 1 && ny >= b2.y && ny <= b2.y + b2.h - 1) {
                  const x0 = b2.x, y0 = b2.y, x1 = b2.x + b2.w - 1, y1 = b2.y + b2.h - 1;
                  if (nx === x0 || nx === x1 || ny === y0 || ny === y1) return true;
                }
              }
              return false;
            })();
            if (isPerimeter) continue;
            if (D[no.t] && D[no.t].wall) {
              const isDoorOrWindow = D[no.t].door || no.t === O.WINDOW || no.t === O.STORE;
              if (isDoorOrWindow || no.b !== b.id) continue;
            } else if (no.t === O.FRIDGE || no.t === O.KCAB || no.t === O.COUNTER || no.t === O.SINK) {
              continue; // protect required kitchen fixtures
            }
            W.setObj(nx, ny, null);
            const ni = b.props.indexOf(no); if (ni >= 0) b.props.splice(ni, 1);
            cleared = true; break;
          }
          if (cleared) changed++;
        }
        if (!changed) break;
      }
    }
  };

  function split(b, r, rng, depth, minSize, out) {
    const w = r.x1 - r.x0 + 1, h = r.y1 - r.y0 + 1;
    const canX = w >= minSize * 2 + 1, canY = h >= minSize * 2 + 1;
    if (depth <= 0 || (!canX && !canY) || (w * h < 26 && rng() < 0.7)) { out.push(r); return; }
    const vertical = canX && (!canY || w >= h ? rng() < 0.8 : rng() < 0.25);
    if (vertical) {
      const s = r.x0 + minSize + ((rng() * (w - minSize * 2)) | 0);
      for (let y = r.y0; y <= r.y1; y++) wall(s, y, b, b.imat, b.imat, rng);
      const dy = r.y0 + 1 + ((rng() * (h - 2)) | 0);
      W.setObj(s, dy, { t: O.DOOR, mat: b.imat, imat: b.imat, v: 0, b: b.id, open: rng() < 0.5, locked: false, inner: true });
      W.refresh(s, dy); b.doors.push([s, dy]);
      split(b, { x0: r.x0, y0: r.y0, x1: s - 1, y1: r.y1 }, rng, depth - 1, minSize, out);
      split(b, { x0: s + 1, y0: r.y0, x1: r.x1, y1: r.y1 }, rng, depth - 1, minSize, out);
    } else {
      const s = r.y0 + minSize + ((rng() * (h - minSize * 2)) | 0);
      for (let x = r.x0; x <= r.x1; x++) wall(x, s, b, b.imat, b.imat, rng);
      const dx = r.x0 + 1 + ((rng() * (w - 2)) | 0);
      W.setObj(dx, s, { t: O.DOOR, mat: b.imat, imat: b.imat, v: 0, b: b.id, open: rng() < 0.5, locked: false, inner: true });
      W.refresh(dx, s); b.doors.push([dx, s]);
      split(b, { x0: r.x0, y0: r.y0, x1: r.x1, y1: s - 1 }, rng, depth - 1, minSize, out);
      split(b, { x0: r.x0, y0: s + 1, x1: r.x1, y1: r.y1 }, rng, depth - 1, minSize, out);
    }
  }

  function floorRect(r, g) { for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) W.ground[W.idx(x, y)] = g; }

  // A door must connect the two spaces on either side of the wall it sits in. The recursive
  // room split can drop a perpendicular partition right against a door, box the door in, or
  // even line up several doors into a dead stack. For any door with no clear opposite pair,
  // remove ONE blocking neighbour so it always leads somewhere. Only this building's own
  // interior wall or a redundant interior door is removed - never a perimeter wall or the
  // front door - so the building envelope and its entrance are preserved.
  function repairDoors(b) {
    const passable = (x, y) => { const S = (ax, ay) => W.isSolid(ax, ay); return (!S(x - 1, y) && !S(x + 1, y)) || (!S(x, y - 1) && !S(x, y + 1)); };
    const onEdge = (x, y) => x === b.x || y === b.y || x === b.x + b.w - 1 || y === b.y + b.h - 1;
    const front = b.frontDoor;
    // Drop stale door entries: a previous repair may have removed the wall object
    // that hosted an interior door, but the coordinate can linger in b.doors.
    for (let i = b.doors.length - 1; i >= 0; i--) {
      const d = b.doors[i];
      if (!W.getObj(d[0], d[1])) b.doors.splice(i, 1);
    }
    for (const d of b.doors) {
      const x = d[0], y = d[1];
      if (!W.getObj(x, y) || passable(x, y)) continue;
      const S = (ax, ay) => W.isSolid(ax, ay);
      // prefer opening the straight neighbour opposite an already-open side, then any neighbour
      const ordered = [];
      if (!S(x, y - 1)) ordered.push([x, y + 1]);
      if (!S(x, y + 1)) ordered.push([x, y - 1]);
      if (!S(x - 1, y)) ordered.push([x + 1, y]);
      if (!S(x + 1, y)) ordered.push([x - 1, y]);
      for (const dd of [[0, -1], [0, 1], [-1, 0], [1, 0]]) ordered.push([x + dd[0], y + dd[1]]);
      for (const [ax, ay] of ordered) {
        const o = W.getObj(ax, ay); if (!o) continue;
        const ownWall = o.t === O.WALL && o.b === b.id && !onEdge(ax, ay);
        const redundantDoor = D[o.t].door && o.b === b.id && !onEdge(ax, ay) && !(front && front[0] === ax && front[1] === ay);
        if (ownWall || redundantDoor) { W.setObj(ax, ay, null); if (passable(x, y)) break; }
      }
    }
  }

  Bld.make = function (o) {
    const rng = o.rng, id = W.blds.length;
    const b = {
      id, x: o.x, y: o.y, w: o.w, h: o.h, kind: o.kind, shop: o.shop || null, name: o.name || o.kind, door: o.door,
      mat: o.mat || U.pick(rng, EXT), imat: o.imat || U.pick(rng, INT), roof: o.roof || U.pick(rng, ROOF),
      doors: [], props: [], rooms: [], lit: false, power: false, flat: !!o.flat
    };
    W.blds.push(b);
    const x0 = o.x, y0 = o.y, x1 = o.x + o.w - 1, y1 = o.y + o.h - 1;
    const floorBase = o.floor === undefined ? G.WOOD : o.floor;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = W.idx(x, y); W.room[i] = id; W.ground[i] = floorBase; W.setObj(x, y, null);
    }
    // perimeter
    for (let x = x0; x <= x1; x++) { wall(x, y0, b, b.mat, b.imat, rng); wall(x, y1, b, b.mat, b.imat, rng); }
    for (let y = y0; y <= y1; y++) { wall(x0, y, b, b.mat, b.imat, rng); wall(x1, y, b, b.mat, b.imat, rng); }
    // front door
    let dx, dy;
    if (o.door === 'N' || o.door === 'S') {
      const pick = (rng() * Math.max(1, o.w - 5)) | 0; // draw kept so the world stream stays identical
      // A church always faces south with its entrance on the centre line: the path, the
      // central aisle and the altar all share this axis. Other buildings keep the old jitter.
      dx = o.kind === 'church' ? x0 + ((o.w - 1) >> 1) : x0 + 2 + pick;
      dy = o.door === 'N' ? y0 : y1;
    }
    else { dy = y0 + 2 + ((rng() * Math.max(1, o.h - 5)) | 0); dx = o.door === 'W' ? x0 : x1; }
    const locked = o.locked !== undefined ? o.locked : rng() < 0.3;
    W.setObj(dx, dy, { t: o.garage ? O.DOOR : O.DOOR, mat: b.mat, imat: b.imat, v: (rng() * 4) | 0, b: id, open: false, locked, front: true });
    b.doors.push([dx, dy]); b.frontDoor = [dx, dy];
    if (o.kind === 'gasstore') {
      // A gas station is a drive-through: one more door on each side wall, on the same
      // row so the existing side windows (which skip tiles next to doors) are preserved.
      const sy = y0 + 2;
      for (const sx of [x0, x1]) {
        W.setObj(sx, sy, { t: O.DOOR, mat: b.mat, imat: b.imat, v: 3, b: id, open: false, locked: false, side: sx === x0 ? 'W' : 'E' });
        b.doors.push([sx, sy]);
      }
    }

    const inner = { x0: x0 + 1, y0: y0 + 1, x1: x1 - 1, y1: y1 - 1 };

    // layout
    let rooms = [];
    const kind = o.kind;
    if (kind === 'house') {
      // Every house keeps two zones - living and kitchen, but with no interior wall and no
      // interior door between them: an open plan.
      const rw = inner.x1 - inner.x0 + 1, rh = inner.y1 - inner.y0 + 1;
      const canX = rw >= 7, canY = rh >= 7;
      const vertical = canX && (!canY || rw >= rh ? rng() < 0.8 : rng() < 0.25);
      // The start house (rooms: 2) keeps its kitchen the smaller zone: the split is biased so
      // the second room is at most ~40% of the side, hence smaller than the living/bedroom zone.
      const startHouse = o.rooms === 2;
      const kitchenCap = n => startHouse ? Math.max(2, Math.min(n - 5, Math.floor(n * 0.4))) : n - 4;
      if (vertical) {
        const cap = kitchenCap(rw);
        const s = inner.x0 + (rw - 1 - cap) + ((rng() * Math.max(1, cap - 2)) | 0);
        rooms.push({ x0: inner.x0, y0: inner.y0, x1: s - 1, y1: inner.y1 });
        rooms.push({ x0: s + 1, y0: inner.y0, x1: inner.x1, y1: inner.y1 });
      } else {
        const cap = kitchenCap(rh);
        const s = inner.y0 + (rh - 1 - cap) + ((rng() * Math.max(1, cap - 2)) | 0);
        rooms.push({ x0: inner.x0, y0: inner.y0, x1: inner.x1, y1: s - 1 });
        rooms.push({ x0: inner.x0, y0: s + 1, x1: inner.x1, y1: inner.y1 });
      }
    } else if (kind === 'gasstore') {
      // One open sales floor: no partition wall, no back room. Keep exactly the same
      // rng() draws as the shop layout (one variant per wall tile + the interior door
      // position) so the rest of the generated world does not shift.
      inner.type = 'sales';
      rooms = [inner]; b.sales = inner; b.back = null;
      for (let x = inner.x0; x <= inner.x1; x++) rng();
      rng();
    } else if (kind === 'shop' || kind === 'super' || kind === 'diner') {
      // sales floor + back room
      const depthDir = o.door;
      let sales, back;
      if (depthDir === 'N') { const s = y0 + Math.max(4, Math.round(o.h * 0.68)); sales = { x0: inner.x0, y0: inner.y0, x1: inner.x1, y1: s - 1 }; back = { x0: inner.x0, y0: s + 1, x1: inner.x1, y1: inner.y1 }; for (let x = inner.x0; x <= inner.x1; x++) wall(x, s, b, b.imat, b.imat, rng); const px = inner.x0 + 1 + ((rng() * (o.w - 4)) | 0); W.setObj(px, s, { t: O.DOOR, mat: b.imat, imat: b.imat, v: 3, b: id, open: false, locked: false, inner: true }); b.doors.push([px, s]); }
      else { const s = y1 - Math.max(4, Math.round(o.h * 0.68)); sales = { x0: inner.x0, y0: s + 1, x1: inner.x1, y1: inner.y1 }; back = { x0: inner.x0, y0: inner.y0, x1: inner.x1, y1: s - 1 }; for (let x = inner.x0; x <= inner.x1; x++) wall(x, s, b, b.imat, b.imat, rng); const px = inner.x0 + 1 + ((rng() * (o.w - 4)) | 0); W.setObj(px, s, { t: O.DOOR, mat: b.imat, imat: b.imat, v: 3, b: id, open: false, locked: false, inner: true }); b.doors.push([px, s]); }
      b.sales = sales; b.back = back;
      rooms = [sales, back]; sales.type = 'sales'; back.type = 'back';
    } else if (kind === 'police' || kind === 'hospital' || kind === 'military') {
      split(b, inner, rng, 3, 4, rooms);
    } else if (kind === 'warehouse') {
      rooms = [inner]; inner.type = 'warehouse';
      // small office in a corner
      const ox = inner.x0, oy = o.door === 'N' ? inner.y1 - 4 : inner.y0;
      for (let x = ox; x <= ox + 5; x++) wall(x, o.door === 'N' ? oy : oy + 4, b, b.imat, b.imat, rng);
      for (let y = oy; y <= oy + 4; y++) wall(ox + 5, y, b, b.imat, b.imat, rng);
      const ddx = ox + 2, ddy = o.door === 'N' ? oy : oy + 4;
      W.setObj(ddx, ddy, { t: O.DOOR, mat: b.imat, imat: b.imat, v: 3, b: id, open: false, locked: rng() < 0.5, inner: true }); b.doors.push([ddx, ddy]);
      b.office = { x0: ox, y0: oy + (o.door === 'N' ? 1 : 0), x1: ox + 4, y1: oy + (o.door === 'N' ? 3 : 3), type: 'office' };
    } else if (kind === 'church') {
      rooms = [inner]; inner.type = 'church';
    } else {
      split(b, inner, rng, 2, 3, rooms);
    }
    b.rooms = rooms;

    // windows on exterior walls
    const wk = (kind === 'shop' || kind === 'super' || kind === 'diner' || kind === 'gasstore') ? 'front' : 'normal';
    const sidesDone = [];
    function tryWin(x, y, front) {
      const w = W.getObj(x, y);
      if (!w || w.t !== O.WALL) return;
      for (const d of b.doors) if (Math.abs(d[0] - x) + Math.abs(d[1] - y) <= 1) return;
      // must be straight wall segment and not meet a partition wall
      const h = wallAt(x - 1, y) && wallAt(x + 1, y), v = wallAt(x, y - 1) && wallAt(x, y + 1);
      if (!(h ^ v)) return;
      if (h) { const iy = y === y0 ? y + 1 : y - 1; if (wallAt(x, iy)) return; if (wallAt(x - 1, iy) || wallAt(x + 1, iy)) { /* ok */ } }
      else { const ix = x === x0 ? x + 1 : x - 1; if (wallAt(ix, y)) return; }
      const kindT = front ? O.STORE : O.WINDOW;
      w.t = kindT; w.v = front ? ((rng() * 8) | 0) : ((rng() < 0.18 ? 1 : (rng() < 0.2 ? 2 : 0)));
      w.hp = D[kindT].hp; W.refresh(x, y);
    }
    for (let x = x0 + 2; x <= x1 - 2; x++) {
      const front = wk === 'front' && o.door === 'N' ? 'N' : wk === 'front' && o.door === 'S' ? 'S' : '';
      if ((x - x0) % 3 === 1 || front) { tryWin(x, y0, front === 'N'); }
      if ((x - x0) % 3 === 1 || front) { tryWin(x, y1, front === 'S'); }
    }
    if (kind !== 'warehouse') for (let y = y0 + 2; y <= y1 - 2; y++) {
      if ((y - y0) % 3 === 1) { tryWin(x0, y, false); tryWin(x1, y, false); }
    }

    // interior content
    repairDoors(b);
    Bld.furnish(b, rooms, rng, o);
    // roof boundaries
    return b;
  };

  Bld.furnish = function (b, rooms, rng, o) {
    const kind = b.kind;
    if (kind === 'house') {
      // split() can emit degenerate rooms with x0>x1 or y0>y1 on oddly shaped
      // rectangles. They have no floor and no walls, so drop them before typing.
      for (let i = rooms.length - 1; i >= 0; i--) {
        const r = rooms[i];
        if (r && (r.x0 > r.x1 || r.y0 > r.y1)) rooms.splice(i, 1);
      }
      // Every house must have a kitchen and a living/bed room. Small houses can
      // collapse into a single room under split(3,3), so force a 2-way split with
      // minSize=2 (inner rooms are at least 6x5 and always split at that size).
      if (rooms.length < 2 && rooms[0]) {
        const r0 = rooms[0];
        const splitRooms = [];
        split(b, r0, rng, 1, 2, splitRooms);
        if (splitRooms.length >= 2) {
          rooms.length = 0;
          for (const r of splitRooms) rooms.push(r);
          // This split adds a new interior wall/door after Bld.make already ran
          // repairDoors, so re-run it now to keep every door passable.
          repairDoors(b);
        }
      }
      rooms.forEach(r => r.area = (r.x1 - r.x0 + 1) * (r.y1 - r.y0 + 1));
      const sorted = rooms.slice().sort((a, c) => c.area - a.area);
      sorted.forEach((r, i) => {
        if (i === 0) r.type = 'living'; else if (i === 1) r.type = 'kitchen'; else if (i === sorted.length - 1 && sorted.length > 3) r.type = 'bath'; else r.type = 'bed';
      });
      // Every living/bed/kitchen room needs at least one window. Exterior windows are
      // placed in Bld.make before the interior split, so inner rooms often end up with
      // none. Add a window on a plain interior wall of any such room that lacks one.
      for (const r of rooms) {
        if (!r || (r.type !== 'living' && r.type !== 'kitchen' && r.type !== 'bed')) continue;
        let hasWindow = false;
        for (let y = r.y0; y <= r.y1 && !hasWindow; y++) for (let x = r.x0; x <= r.x1 && !hasWindow; x++) {
          for (const [dx, dy] of [[-1,0],[0,-1],[1,0],[0,1]]) {
            const o = W.getObj(x + dx, y + dy);
            if (o && isWindowWall(o)) { hasWindow = true; break; }
          }
        }
        if (hasWindow) continue;
        const candidates = [];
        for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) {
          for (const [dx, dy] of [[-1,0],[0,-1],[1,0],[0,1]]) {
            const wx = x + dx, wy = y + dy;
            const o = W.getObj(wx, wy);
            if (!o || o.t !== O.WALL || o.b !== b.id) continue;
            if (nearDoor(b, wx, wy)) continue;
            // a straight wall segment, not a corner, and no partition meeting it
            const h = wallAt(wx - 1, wy) && wallAt(wx + 1, wy);
            const v = wallAt(wx, wy - 1) && wallAt(wx, wy + 1);
            if (!(h ^ v)) continue;
            candidates.push([wx, wy]);
          }
        }
        if (candidates.length) {
          const c = candidates[(rng() * candidates.length) | 0];
          const w = W.getObj(c[0], c[1]);
          w.t = O.WINDOW;
          w.v = (rng() < 0.18 ? 1 : (rng() < 0.2 ? 2 : 0));
          w.hp = D[O.WINDOW].hp; W.refresh(c[0], c[1]);
        }
      }
      for (const r of rooms) {
        const t = r.type;
        if (t === 'living') { floorRect(r, rng() < 0.5 ? G.WOOD : G.CARPET); // Place furniture 1-per-type so no two COUCH/TV/BOOKSHELF appear in the same house.
       if (b.props.every(p => p.t !== O.COUCH)) put(b, r, rng, O.COUCH, { loot: 'living' }); // TV placed opposite front door, facing into room
        // The TV screen faces WALL_SIDE[DIR_OPP[f]]; the isometric camera only sees
        // faces pointing east(+x)/south(+y), i.e. TVs mounted on west(0)/north(1) walls.
        // Prefer the wall opposite the door when it is camera-visible, else any visible wall.
        const fd = b.frontDoor; const doorSide = fd[1] === b.y ? 1 : 3;
        const opposite = (doorSide + 2) & 3;
        const visibleWalls = [0, 1];
        const walls = visibleWalls.indexOf(opposite) >= 0
          ? [opposite].concat(visibleWalls.filter(w => w !== opposite)) : visibleWalls;
        // Place TV 1-per-house.
        if (b.props.every(p => p.t !== O.TV)) put(b, r, rng, O.TV, { wall: walls });
        if (b.props.every(p => p.t !== O.BOOKSHELF)) put(b, r, rng, O.BOOKSHELF, { loot: 'books' }); if (rng() < 0.6 && b.props.every(p => p.t !== O.BOOKSHELF)) put(b, r, rng, O.BOOKSHELF, { loot: 'books' }); // No TABLE here: tables and chairs never belong in living/bedrooms (dining only).
        // Place TABLE and CHAIR 1-per-house total (only if not already placed).
        // TABLE and CHAIR never spawn in a living/bedroom room - only in the kitchen (dining).
        const noDining = r.type === 'living' || r.type === 'bed';
        if (b.props.every(p => p.t !== O.TABLE) && !noDining) putFree(b, r, rng, O.TABLE); if (rng() < 0.7 && b.props.every(p => p.t !== O.CHAIR) && !noDining) putFree(b, r, rng, O.CHAIR);
      }
        else if (t === 'kitchen') { floorRect(r, G.LINO); put(b, r, rng, O.FRIDGE, { loot: 'fridge' }); put(b, r, rng, O.KCAB, { loot: 'kitchen' }); put(b, r, rng, O.KCAB, { loot: 'kitchen' }); put(b, r, rng, O.COUNTER, { loot: 'kitchen' }); put(b, r, rng, O.SINK); // TABLE and CHAIR go here (dining) - never in living/bedroom.
        if (b.props.every(p => p.t !== O.TABLE) && b.props.every(p => p.t !== O.CHAIR)) {
          if (rng() < 0.7) putFree(b, r, rng, O.TABLE); if (rng() < 0.7) putFree(b, r, rng, O.CHAIR);
        } }
        else if (t === 'bath') { floorRect(r, G.TILE); put(b, r, rng, O.TOILET); put(b, r, rng, O.SINK); put(b, r, rng, O.MEDCAB, { loot: 'medical' }); }
        else { floorRect(r, G.CARPET); put(b, r, rng, O.BED, { loot: 'bedroom' }); put(b, r, rng, O.WARDROBE, { loot: 'clothes' }); if (rng() < 0.5) put(b, r, rng, O.DESK, { loot: 'office' }); }
      }
      // Open plan: the starting house keeps a single room with no interior walls, so its
      // living set doubles as the kitchen - the kitchen fixtures join the living room instead
      // of waiting for a second room that no longer exists.
      if (o.rooms === 1) {
        const r = rooms[0];
        put(b, r, rng, O.FRIDGE, { loot: 'fridge' });
        put(b, r, rng, O.KCAB, { loot: 'kitchen' });
        put(b, r, rng, O.KCAB, { loot: 'kitchen' });
        put(b, r, rng, O.COUNTER, { loot: 'kitchen' });
        put(b, r, rng, O.SINK);
      }

      // Guarantee a bedroom in every house. Two separate problems had to be covered:
      //   - houses with one or two rooms spend them all on living and kitchen, so no room is ever
      //     typed 'bed' and the town ends up with almost no wardrobes;
      //   - even when a room is typed 'bed', put() can fail to find a free wall tile in a small
      //     room, so the furniture silently goes missing.
      // Both are handled by checking what was actually placed and topping it up, rather than by
      // re-typing rooms (which would trade a kitchen's four containers for a wardrobe).
      //
      // A small house with only a living room and a kitchen has no room typed 'bed', so this
      // top-up used to put the bed and wardrobe in the *kitchen* simply because it was the
      // smallest room. Beds, wardrobes and crates are never allowed in a kitchen: keep them
      // in a real bedroom first, then the living room (a studio bed reads fine), then a bath.
      // Every house has a living room, so dropping the kitchen from the candidates is safe.
      const nonKitchen = sorted.filter(r => r && r.type !== 'kitchen');
      const hasProp = t => b.props.some(p => p.t === t);
      const wanted = [];
      if (!hasProp(O.BED)) wanted.push([O.BED, { loot: 'bedroom' }]);
      if (!hasProp(O.WARDROBE)) wanted.push([O.WARDROBE, { loot: 'clothes' }]);
      const rank = r => r.type === 'bed' ? 0 : r.type === 'living' ? 1 : 2;
      const prefOrder = nonKitchen.slice().sort((a, c) => rank(a) - rank(c));
      for (const w of wanted) {
        let placed = false;
        for (const r of prefOrder) { if (put(b, r, rng, w[0], w[1])) { placed = true; break; } }
        // last resort: any free interior tile outside the kitchen, if no room has a usable wall
        if (!placed) for (const r of prefOrder) { if (putFree(b, r, rng, w[0], w[1])) break; }
      }
      } else if (kind === 'shop' || kind === 'super' || kind === 'diner' || kind === 'gasstore') {
      const s = b.sales, bk = b.back, st = b.shop || 'general'; // gas stations have no back room
      floorRect(s, kind === 'diner' ? G.LINO : G.TILE); if (bk) floorRect(bk, G.CONC_IN);
      const loot = ({ grocery: 'grocery', pharmacy: 'pharmacy', hardware: 'hardware', clothing: 'clothing', guns: 'guns', general: 'store', diner: 'kitchen', gas: 'gas', electronics: 'electronics' })[st] || 'store';
      if (kind === 'diner') {
        put(b, s, rng, O.COUNTER, { loot: 'kitchen' }); put(b, s, rng, O.FRIDGE, { loot: 'fridge' }); put(b, s, rng, O.KCAB, { loot: 'kitchen' });
        for (let i = 0; i < 4; i++) { const t = putFree(b, s, rng, O.TABLE); if (t) { W.setObj(t.x + 1, t.y, W.getObj(t.x + 1, t.y) || { t: O.CHAIR, f: 2, b: b.id, v: 0 }); } }
      } else {
        // shelf rows with aisles
        const hor = true;
        const y0 = s.y0 + 1, y1 = s.y1 - 1;
        const dz = b.frontDoor;
        for (let y = (b.door === 'N' ? s.y0 + 2 : s.y0 + 1); y <= s.y1 - 1; y += 3) {
          for (let x = s.x0 + 1; x <= s.x1 - 1; x++) {
            if (Math.abs(x - dz[0]) <= 1 && Math.abs(y - dz[1]) < 4) continue;
            if ((x - s.x0) % 5 === 4) continue;
            if (W.getObj(x, y) || nearDoor(b, x, y)) continue;
            if (rng() < 0.9) { const o2 = { t: O.SHELF, f: b.door === 'N' ? 1 : 3, b: b.id, v: (rng() * 4) | 0, loot }; W.setObj(x, y, o2); b.props.push(o2); }
          }
        }
        // checkout near front
        const cx = Math.min(s.x1, Math.max(s.x0, dz[0] + 2)), cy = b.door === 'N' ? s.y0 : s.y1;
        if (!W.getObj(cx, cy)) { const c = { t: O.CHECKOUT, f: 1, b: b.id, v: 0, loot: 'register' }; W.setObj(cx, cy, c); b.props.push(c); }
      }
       // back room
      if (bk) { put(b, bk, rng, O.LOCKER, { loot: 'locker' }); if (rng() < 0.5) put(b, bk, rng, O.DESK, { loot: 'office' }); }
    } else if (kind === 'police') {
      rooms.forEach(r => r.area = (r.x1 - r.x0 + 1) * (r.y1 - r.y0 + 1));
      const sorted = rooms.slice().sort((a, c) => c.area - a.area);
      sorted.forEach((r, i) => { r.type = i === 0 ? 'lobby' : (i === 1 ? 'armory' : (i % 2 ? 'office' : 'cells')); });
      for (const r of rooms) {
        floorRect(r, G.LINO);
        if (r.type === 'lobby') { put(b, r, rng, O.DESK, { loot: 'police' }); putFree(b, r, rng, O.CHAIR); putFree(b, r, rng, O.CHAIR); put(b, r, rng, O.BENCH); }
        else if (r.type === 'armory') { for (let i = 0; i < 3; i++) put(b, r, rng, O.LOCKER, { loot: 'armory' }); put(b, r, rng, O.CRATE, { loot: 'armory' }); }
        else if (r.type === 'office') { put(b, r, rng, O.COMPUTERDESK, { loot: 'police' }); put(b, r, rng, O.DESK, { loot: 'office' }); put(b, r, rng, O.LOCKER, { loot: 'locker' }); }
        else { put(b, r, rng, O.BED, { loot: 'cell' }); put(b, r, rng, O.TOILET); }
      }
      // The furnishing above is deliberately the layout this building always produced, so the
      // shared generator stream is consumed exactly as before and every building created later
      // in the world keeps its old shape. The two holding cells are re-typed here and given a
      // tiled floor, which costs no draws; the first cell is then narrowed and its three
      // fixtures replaced at the very end of world generation, by shrinkPoliceCell() in gen.js.
      // That has to happen last: adding wall tiles changes how many attempts randomInterior
      // needs to find a free tile for a zombie, and each extra attempt consumes draws that
      // would reshuffle every building generated after the station.
      const cellsRooms = rooms.filter(r => r.type === 'cells');
      cellsRooms.forEach((r, i) => {
        floorRect(r, G.TILE);
        const bed = b.props.find(p => p.t === O.BED && p.x >= r.x0 && p.x <= r.x1 && p.y >= r.y0 && p.y <= r.y1);
        if (i === 0) { r.type = 'cell'; if (bed) bed.prison = true; }
        else {
          r.type = 'bath';
          if (bed) { bed.t = O.SINK; delete bed.loot; delete bed.grid; delete bed.searched; W.refresh(bed.x, bed.y); }
        }
      });
    } else if (kind === 'military') {
      rooms.forEach(r => r.area = (r.x1 - r.x0 + 1) * (r.y1 - r.y0 + 1));
      const sorted = rooms.slice().sort((a, c) => c.area - a.area);
      sorted.forEach((r, i) => { r.type = i === 0 ? 'command' : (i === 1 ? 'armory' : 'barracks'); });
      for (const r of rooms) {
        floorRect(r, r.type === 'command' ? G.LINO : G.CONC_IN);
        if (r.type === 'command') {
          put(b, r, rng, O.COMPUTERDESK, { loot: 'office' }); put(b, r, rng, O.DESK, { loot: 'office' });
          put(b, r, rng, O.LOCKER, { loot: 'military' }); putFree(b, r, rng, O.CHAIR);
        } else if (r.type === 'armory') {
          for (let i = 0; i < 4; i++) put(b, r, rng, O.LOCKER, { loot: 'military' });
          put(b, r, rng, O.WORKBENCH, { loot: 'tools' });
        } else {
          put(b, r, rng, O.BED, { loot: 'military' });
          put(b, r, rng, O.WARDROBE, { loot: 'military' });
          put(b, r, rng, O.LOCKER, { loot: 'military' });
        }
      }
    } else if (kind === 'hospital') {
      rooms.forEach(r => r.area = (r.x1 - r.x0 + 1) * (r.y1 - r.y0 + 1));
      const sorted = rooms.slice().sort((a, c) => c.area - a.area);
      sorted.forEach((r, i) => { r.type = i === 0 ? 'waiting' : (i === 1 ? 'pharmacy' : (i === 2 ? 'operating' : 'ward')); });
      for (const r of rooms) {
        floorRect(r, G.TILE);
        if (r.type === 'waiting') { put(b, r, rng, O.BENCH); put(b, r, rng, O.BENCH); put(b, r, rng, O.DESK, { loot: 'office' }); put(b, r, rng, O.MEDCAB, { loot: 'medical' }); }
        else if (r.type === 'pharmacy') { for (let i = 0; i < 3; i++) put(b, r, rng, O.MEDCAB, { loot: 'hospital' }); put(b, r, rng, O.SHELF, { loot: 'pharmacy' }); put(b, r, rng, O.FRIDGE, { loot: 'hospital' }); }
        else if (r.type === 'operating') {
          // Abandoned operating room: steel table, instrument/medicine cabinets, sink and a
          // stool. gen.js lays a "patient" zombie on the table for the scene.
          const table = put(b, r, rng, O.OTABLE, { loot: 'medical' });
          if (table) {
            // One gurney spanning two tiles: same object in both tiles, drawn once from
            // its anchor. Keep the original put() draw above so the world stream is unchanged.
            const ok = (x, y) => !W.getObj(x, y) && !nearDoor(b, x, y);
            let ax = null, ay = table.y;
            if (ok(table.x + 1, table.y)) ax = table.x;
            else for (let y = r.y0; y <= r.y1 && ax === null; y++) for (let x = r.x0; x <= r.x1 - 1; x++) if (ok(x, y) && ok(x + 1, y)) { ax = x; ay = y; break; }
            if (ax !== null) {
              W.setObj(table.x, table.y, null);
              const gurney = { t: O.OTABLE, f: 0, b: b.id, v: 0, loot: 'medical', spanX: 1, ax: ax, ay: ay, opTable: true };
              W.setObj(ax, ay, gurney); W.setObj(ax + 1, ay, gurney);
              gurney.x = ax; gurney.y = ay; // setObj stamped the east tile; keep the anchor as its position
              // Replace the stale single-tile entry: repairProps() would otherwise relocate it
              // later and leave a second, single-tile table behind.
              const pi = b.props.indexOf(table);
              if (pi >= 0) b.props[pi] = gurney; else b.props.push(gurney);
              b.otable = [ax, ay];
            } else { b.otable = [table.x, table.y]; table.opTable = true; }
          }
          put(b, r, rng, O.MEDCAB, { loot: 'medical' });
          put(b, r, rng, O.MEDCAB, { loot: 'medical' });
          put(b, r, rng, O.SINK);
          put(b, r, rng, O.CHAIR);
        }
        else { put(b, r, rng, O.BED, { loot: 'ward' }); if (rng() < 0.6) put(b, r, rng, O.BED, { loot: 'ward' }); put(b, r, rng, O.MEDCAB, { loot: 'medical' }); put(b, r, rng, O.SINK); }
      }
    } else if (kind === 'warehouse') {
      const r = rooms[0]; floorRect(r, G.CONC_IN);
      if (b.office) { floorRect(b.office, G.LINO); put(b, b.office, rng, O.DESK, { loot: 'office' }); put(b, b.office, rng, O.LOCKER, { loot: 'locker' }); }
      // Industrial pallet racks and banded cargo crates instead of shop/library shelving.
      // A local deterministic stream places the extra crates without shifting the shared rng.
      const wrng = U.mulberry32(((b.id * 9176) ^ 0x5a3c11) >>> 0);
      for (let i = 0; i < 4; i++) put(b, r, rng, O.PALLET_RACK, { loot: 'industrial' });
      for (let i = 0; i < 3; i++) put(b, r, wrng, O.CARGO_CRATE, { loot: 'tools' });
      put(b, r, rng, O.WORKBENCH, { loot: 'tools' }); put(b, r, rng, O.GENERATOR);
    } else if (kind === 'church') {
      const r = rooms[0]; floorRect(r, G.WOOD);
      for (let y = r.y0 + 2; y <= r.y1 - 3; y += 2) for (let x = r.x0 + 1; x <= r.x1 - 1; x++) { if (Math.abs(x - (r.x0 + r.x1) / 2) < 1.5) continue; if (!W.getObj(x, y) && !nearDoor(b, x, y)) W.setObj(x, y, { t: O.BENCH, f: 3, b: b.id, v: 0 }); }
      // The two-tile single-object altar caps the central aisle; pews face it with f:3 (north).
      // The central aisle
      // stays clear and the pews begin two tiles south of it.
      const a0 = Math.floor((r.x0 + r.x1) / 2), a1 = a0 + 1, ay = r.y0 + 1;
      if (!W.getObj(a0, ay) && !W.getObj(a1, ay) && !nearDoor(b, a0, ay) && !nearDoor(b, a1, ay)) {
        // A single object is written to both tiles: one solid, one searchable container.
        const altar = { t: O.ALTAR, f: 0, b: b.id, v: 0, loot: 'church', spanX: 1, ax: a0, ay: ay };
        W.setObj(a0, ay, altar); W.setObj(a1, ay, altar);
        altar.x = a0; altar.y = ay; // setObj stamped the east tile; the object's own position is its anchor
        b.altar = [a0, ay]; // gen.js spawns the priest on the tile just behind it
      }
    } else {
      for (const r of rooms) { r.type = 'office'; floorRect(r, G.CARPET); put(b, r, rng, O.DESK, { loot: 'office' }); put(b, r, rng, O.LOCKER, { loot: 'locker' }); }
    }
    for (const r of rooms) if (r.type) b.rooms.push && 0;
  };

  // pick random free interior tile (for zombie spawns)
  Bld.randomInterior = function (b, rng) {
    for (let k = 0; k < 40; k++) {
      const x = b.x + 1 + ((rng() * (b.w - 2)) | 0), y = b.y + 1 + ((rng() * (b.h - 2)) | 0);
      if (!W.isSolid(x, y)) return [x + 0.5, y + 0.5];
    }
    return null;
  };

  // Careful spawn picker, used only for the player.
  //
  // randomInterior rejects wall tiles but happily returns a spot wedged between furniture:
  // a 1x1 nook between a wardrobe and two walls passes isSolid and leaves nowhere to walk.
  // It also allows standing on the tile of a non-solid prop (a chair, a toilet, the bathtub),
  // which looks like the player spawned inside the object.
  //
  // This keeps the same first pick when that pick is already good, so the generated world and
  // every rng() call stay exactly as they were - only a bad pick is replaced. The replacement
  // scans the building in a fixed order, so it is deterministic and consumes no randomness.
  const PLAYER_R = 0.27;
  // How many of the four axis directions the player could walk in from this tile centre.
  function openDirs(cx, cy) {
    const s = 0.45;
    let n = 0;
    if (!W.hitCircle(cx + s, cy, PLAYER_R)) n++;
    if (!W.hitCircle(cx - s, cy, PLAYER_R)) n++;
    if (!W.hitCircle(cx, cy + s, PLAYER_R)) n++;
    if (!W.hitCircle(cx, cy - s, PLAYER_R)) n++;
    return n;
  }
  // A tile is a safe standing spot when nothing solid pushes on the player, the tile itself
  // carries no prop, and at least two axis directions are walkable (never a dead end).
  Bld.standable = function (x, y) {
    if (!W.inb(x, y) || W.isSolid(x, y) || W.getObj(x, y)) return false;
    const cx = x + 0.5, cy = y + 0.5;
    if (W.hitCircle(cx, cy, PLAYER_R)) return false;
    return openDirs(cx, cy) >= 2;
  };
  // Nearest standable tile around a point, searched by widening rings so the result is the
  // closest possible replacement. Used to rescue a player position saved inside geometry.
  // When a building is given, only its interior is considered, so a player saved in a bad spot
  // inside a house is moved within that house instead of through the wall and out of it.
  //
  // A rescue must also land somewhere the player can leave. A saved position inside a pocket that
  // furniture sealed off is technically standable, so without this the same bug reappeared on
  // load: the game "fixed" the position by choosing the very pocket the player was stuck in.
  Bld.nearbyStandable = function (cx, cy, maxR, b) {
    const tx = Math.floor(cx), ty = Math.floor(cy);
    const inside = (x, y) => !b || (x > b.x && x < b.x + b.w - 1 && y > b.y && y < b.y + b.h - 1);
    const reach = b ? doorRegion(b) : null;
    const ok = (x, y) => Bld.standable(x, y) && (!reach || reach.has(W.idx(x, y)));
    if (inside(tx, ty) && ok(tx, ty)) return [tx + 0.5, ty + 0.5];
    for (let r = 1; r <= (maxR || 6); r++) {
      let best = null, bd = Infinity;
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        if (!inside(tx + dx, ty + dy)) continue;
        if (!ok(tx + dx, ty + dy)) continue;
        const d = dx * dx + dy * dy;
        if (d < bd) { bd = d; best = [tx + dx + 0.5, ty + dy + 0.5]; }
      }
      if (best) return best;
    }
    return null;
  };
  Bld.playerSpawn = function (b, rng) {
    const first = Bld.randomInterior(b, rng);
    // Fallback: walk the interior in a fixed order and take the roomiest tile. Prefer a tile
    // with all four directions open, then any standable tile, then give up and keep the old pick.
    //
    // Only tiles the player can actually walk to from the front door are eligible. A house is
    // split into rooms and furnished by two independent passes, and nothing reconciles them: a
    // wardrobe can seal the only gap between two rooms, leaving the bedroom reachable from the
    // hallway but the hallway itself cut off from the entrance. About 4% of worlds started the
    // player in exactly such a pocket - standable, two directions open, and completely walled off
    // from the door. The room is never trapped by the walls alone, only by furniture standing on
    // the one tile that connected it, so the check has to be a flood fill over the room the door
    // opens into rather than another local look at the tile itself.
    //
    // The flood is built before the first pick is judged, so it is computed once either way. The
    // random pick itself is still taken first and unchanged, so every rng() draw stays exactly
    // where it was and the rest of the world is untouched.
    const reach = doorRegion(b);
    if (first && Bld.standable(Math.floor(first[0]), Math.floor(first[1]))
        && reach.has(W.idx(Math.floor(first[0]), Math.floor(first[1])))) return first;
    let bestFour = null, bestAny = null;
    for (let y = b.y + 1; y < b.y + b.h - 1; y++) {
      for (let x = b.x + 1; x < b.x + b.w - 1; x++) {
        if (!reach.has(W.idx(x, y))) continue;         // door region only: it must be escapable
        if (W.isSolid(x, y) || W.getObj(x, y)) continue;
        const cx = x + 0.5, cy = y + 0.5;
        if (W.hitCircle(cx, cy, PLAYER_R)) continue;
        const open = openDirs(cx, cy);
        if (open === 4) { if (!bestFour) bestFour = [cx, cy]; }
        else if (open >= 2 && !bestAny) bestAny = [cx, cy];
      }
    }
    if (bestFour || bestAny) return bestFour || bestAny;
    // Nothing in the door region passed the two-direction test. The door still opens into a real
    // room (checked across 300 worlds), so fall back to its roomiest tile even if it is a nook -
    // an awkward start you can still walk out of beats a comfortable one you cannot.
    let fallback = null;
    for (const i of reach) {
      const x = i % W.w, y = (i - x) / W.w;
      if (W.isSolid(x, y) || W.getObj(x, y)) continue;
      const cx = x + 0.5, cy = y + 0.5;
      if (W.hitCircle(cx, cy, PLAYER_R)) continue;
      const open = openDirs(cx, cy);
      if (!fallback || open > fallback[2]) fallback = [cx, cy, open];
    }
    return fallback ? [fallback[0], fallback[1]] : (first || [b.x + 2.5, b.y + 2.5]);
  };
  // Every tile the player can walk to from a building's front door, as a set of W.idx values.
  // Doors count as passable no matter which way they are swung, because the player can open them;
  // solids and furniture block. Only the interior rectangle is searched, so the flood cannot leak
  // out into the street around the outside of the walls.
  function doorRegion(b) {
    const out = new Set();
    if (!b || !b.frontDoor) return out;
    const x0 = b.x, y0 = b.y, x1 = b.x + b.w - 1, y1 = b.y + b.h - 1;
    const stack = [b.frontDoor[0], b.frontDoor[1]];
    while (stack.length) {
      const y = stack.pop(), x = stack.pop();
      if (x < x0 || x > x1 || y < y0 || y > y1) continue;
      const i = W.idx(x, y);
      if (out.has(i)) continue;
      const o = W.getObj(x, y);
      if (!(o && D[o.t].door)) {
        if (W.isSolid(x, y)) continue;
        if (W.hitCircle(x + 0.5, y + 0.5, PLAYER_R)) continue;
      }
      out.add(i);
      stack.push(x + 1, y, x - 1, y, x, y + 1, x, y - 1);
    }
    return out;
  }
  // Is the player boxed in where they stand? Not "is this tile standable" - that only asks
  // whether the tile itself is free - but "can I go anywhere at all from here". A player can
  // seal themselves in by walling all four sides of their own tile: tileFree only checks that the
  // tile being built on is empty and not under the player, so four walls around yourself are all
  // legal. The same shape appears when the generator's furniture closes a room, or when a
  // building collapses into rubble around you. In every one of those cases the symptom is
  // identical: four blocked directions and no way to open one.
  //
  // Returns true when no direction gives any movement, which is the only condition worth
  // rescuing from - a cramped corner with one open side is playable and should not teleport.
  Bld.boxedIn = function (px, py, r) {
    r = r || PLAYER_R;
    if (W.hitCircle(px, py, r)) return false;        // overlapping something: unstick() handles that
    // Ask the collision routine itself instead of probing a fixed step. A probe has to guess a
    // distance, and any guess is wrong somewhere: too small and a wall 0.23 tiles away is not
    // reached, too large and a narrow doorway looks sealed. Walking the player forward in the
    // same small increments the game moves them (speed * dt is roughly 0.04-0.08 per frame) and
    // seeing whether they actually get anywhere is the honest question - and the answer is what
    // the player would experience holding that key.
    const step = 0.05, tries = 10;
    for (const d of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      let x = px, y = py;
      for (let i = 0; i < tries; i++) {
        const m = W.moveCircle(x, y, d[0] * step, d[1] * step, r);
        const dx = m.x - x, dy = m.y - y;
        if (dx * dx + dy * dy < 1e-9) break;          // this direction is spent
        x = m.x; y = m.y;
      }
      if (Math.hypot(x - px, y - py) > 0.25) return false;   // a real way out
    }
    return true;
  };

  // Nearest spot the player can actually stand and move from, searched by widening rings over
  // the whole grid rather than one building: this is the last-resort rescue, used only when the
  // player is already fully sealed, so leaving the room is the entire point.
  Bld.escapeSpot = function (px, py, maxR) {
    const tx = Math.floor(px), ty = Math.floor(py);
    for (let r = 1; r <= (maxR || 14); r++) {
      let best = null, bd = Infinity;
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const x = tx + dx, y = ty + dy;
        if (!W.inb(x, y) || W.isSolid(x, y) || W.getObj(x, y)) continue;
        const cx = x + 0.5, cy = y + 0.5;
        if (W.hitCircle(cx, cy, PLAYER_R)) continue;
        if (Bld.boxedIn(cx, cy, PLAYER_R)) continue;   // must not drop them into another sealed nook
        const d = dx * dx + dy * dy;
        if (d < bd) { bd = d; best = [cx, cy]; }
      }
      if (best) return best;
    }
    return null;
  };

  Bld.minimalExpansion = minimalExpansion;
  Bld.growStartHouse = growStartHouse;

// ============================
// House Expansion System
// ============================

// Ground types a house may grow over. Grass, dirt, concrete paths and gravel are
// ordinary outdoor footing; roads, sidewalks, parking and indoor floors are not.
const EXPAND_GROUND = new Set([G.GRASS, G.DIRT, G.CONCRETE, G.GRAVEL]);

// Pieces that are placed against a wall. After a house grows, a piece that stood on the
// old wall row would be left one tile short of the new wall; these are the pieces that
// should follow the wall outward. Tables, chairs and benches are free-standing and stay.
const WALL_BACKED = new Set([
  O.TV, O.BOOKSHELF, O.KCAB, O.COUNTER, O.SINK, O.TOILET, O.MEDCAB,
  O.WARDROBE, O.FRIDGE, O.BED, O.COUCH, O.DESK, O.COMPUTERDESK, O.LOCKER
]);

// A house may grow by `tiles` only when the whole strip just outside the chosen
// edge is free: no object, no other building's tile, and outdoor ground. Checking
// the whole strip at once is what keeps a new wall from cutting through a fence,
// a neighbour's wall, a road or a sidewalk.
function expansionStrip(W, bld, dir, tiles) {
  const out = [];
  for (let step = 1; step <= tiles; step++) {
    if (dir === 'up' || dir === 'down') {
      const y = dir === 'up' ? bld.y - step : bld.y + bld.h - 1 + step;
      for (let x = bld.x; x < bld.x + bld.w; x++) out.push([x, y]);
    } else {
      const x = dir === 'left' ? bld.x - step : bld.x + bld.w - 1 + step;
      for (let y = bld.y; y < bld.y + bld.h; y++) out.push([x, y]);
    }
  }
  for (const [x, y] of out) {
    if (!W.inb(x, y)) return null;
    if (W.getObj(x, y)) return null;
    if (W.room[W.idx(x, y)] !== 0) return null;
    if (!EXPAND_GROUND.has(W.groundAt(x, y))) return null;
  }
  return out;
}

// Expand a house by `tiles` in the given direction. Only the new perimeter row/column
// is walled; the old perimeter becomes interior floor. Rooms touching the expanded edge
// grow with it, and the front door moves onto the new edge when the house grows on the
// side the door sits on, so the entrance never ends up sealed inside.
function expandHouse(b, W, dir, tiles) {
  const n = Math.max(1, tiles === undefined ? 1 : tiles | 0);
  if (!expansionStrip(W, b, dir, n)) return { success: false, direction: dir, expansion: 0 };
  const ox0 = b.x, oy0 = b.y, ox1 = b.x + b.w - 1, oy1 = b.y + b.h - 1;
  const claim = (x, y) => { if (W.inb(x, y)) W.room[W.idx(x, y)] = b.id; };
  const setFloor = (x, y, floor) => {
    if (!W.inb(x, y)) return;
    W.room[W.idx(x, y)] = b.id;
    W.ground[W.idx(x, y)] = floor;
  };
  const buildWall = (x, y) => {
    if (!W.inb(x, y)) return;
    if (W.getObj(x, y)) return;
    W.room[W.idx(x, y)] = b.id;
    W.setObj(x, y, { t: O.WALL, mat: b.mat, imat: b.imat, v: 0, b: b.id });
    W.ground[W.idx(x, y)] = G.WOOD;
  };
  // The old perimeter wall row becomes interior floor. Remove its wall/window pieces;
  // the front door is moved first, so it is no longer on this edge by the time this runs.
  const removeEdge = (x, y) => {
    if (!W.inb(x, y)) return;
    const o = W.getObj(x, y);
    if (!o || o.b !== b.id) return;
    if (o.t === O.WALL || o.t === O.WINDOW || o.t === O.STORE || o.t === O.GARAGE) W.setObj(x, y, null);
  };
  // When a house grows on the same edge its front door sits on, the old door would
  // end up one tile inside the new perimeter wall and be sealed off. Move the door
  // onto the new perimeter edge (keeping its lateral position) so the entrance stays
  // usable. axis 'y' = horizontal edge (top/bottom), 'x' = vertical edge (left/right).
  const moveFrontDoorOnEdge = (axis, oldEdge, newEdge) => {
    const fd = b.frontDoor;
    if (!fd) return;
    const oldCoord = axis === 'y' ? fd[1] : fd[0];
    if (oldCoord !== oldEdge) return;
    const dx = fd[0], dy = fd[1];
    const d = W.getObj(dx, dy);
    if (!d || d.t !== O.DOOR) return;
    const nx = axis === 'y' ? dx : newEdge;
    const ny = axis === 'y' ? newEdge : dy;
    W.setObj(dx, dy, null);
    W.setObj(nx, ny, Object.assign({}, d));
    claim(nx, ny);
    W.ground[W.idx(nx, ny)] = G.WOOD;
    for (const dd of b.doors) { if (dd[0] === dx && dd[1] === dy) { dd[0] = nx; dd[1] = ny; } }
    fd[0] = nx; fd[1] = ny;
  };
  if (dir === 'up') {
    const newTop = oy0 - n;
    // The old top wall row and every row between it and the new wall become interior.
    for (let y = newTop + 1; y <= oy0; y++)
      for (let x = ox0 + 1; x <= ox1 - 1; x++) setFloor(x, y, W.groundAt(x, oy0 + 1));
    b.y = newTop; b.h += n;
    for (const r of b.rooms) if (r.y0 === oy0 + 1) r.y0 = newTop + 1;
    moveFrontDoorOnEdge('y', oy0, newTop);
    for (let x = ox0; x <= ox1; x++) removeEdge(x, oy0);
    for (let x = b.x; x < b.x + b.w; x++) buildWall(x, newTop);
    for (let y = newTop; y < b.y + b.h; y++) { buildWall(b.x, y); buildWall(b.x + b.w - 1, y); }
  } else if (dir === 'down') {
    const newBottom = oy1 + n;
    for (let y = oy1; y < newBottom; y++)
      for (let x = ox0 + 1; x <= ox1 - 1; x++) setFloor(x, y, W.groundAt(x, oy1 - 1));
    b.h += n;
    for (const r of b.rooms) if (r.y1 === oy1 - 1) r.y1 = newBottom - 1;
    moveFrontDoorOnEdge('y', oy1, newBottom);
    for (let x = ox0; x <= ox1; x++) removeEdge(x, oy1);
    for (let x = b.x; x < b.x + b.w; x++) buildWall(x, newBottom);
    for (let y = b.y; y < b.y + b.h; y++) { buildWall(b.x, y); buildWall(b.x + b.w - 1, y); }
  } else if (dir === 'left') {
    const newLeft = ox0 - n;
    for (let x = newLeft + 1; x <= ox0; x++)
      for (let y = oy0 + 1; y <= oy1 - 1; y++) setFloor(x, y, W.groundAt(ox0 + 1, y));
    b.x = newLeft; b.w += n;
    for (const r of b.rooms) if (r.x0 === ox0 + 1) r.x0 = newLeft + 1;
    moveFrontDoorOnEdge('x', ox0, newLeft);
    for (let y = oy0; y <= oy1; y++) removeEdge(ox0, y);
    for (let y = b.y; y < b.y + b.h; y++) buildWall(newLeft, y);
    for (let x = newLeft; x < b.x + b.w; x++) { buildWall(x, b.y); buildWall(x, b.y + b.h - 1); }
  } else if (dir === 'right') {
    const newRight = ox1 + n;
    for (let x = ox1; x < newRight; x++)
      for (let y = oy0 + 1; y <= oy1 - 1; y++) setFloor(x, y, W.groundAt(ox1 - 1, y));
    b.w += n;
    for (const r of b.rooms) if (r.x1 === ox1 - 1) r.x1 = newRight - 1;
    moveFrontDoorOnEdge('x', ox1, newRight);
    for (let y = oy0; y <= oy1; y++) removeEdge(ox1, y);
    for (let y = b.y; y < b.y + b.h; y++) buildWall(newRight, y);
    for (let x = b.x; x < b.x + b.w; x++) { buildWall(x, b.y); buildWall(x, b.y + b.h - 1); }
  }
  b.expanded = (b.expanded || 0) + n;
  realignWallProps(b, W, dir, n);
  return { success: true, direction: dir, expansion: n };
}

// Move wall-backed pieces from the old interior row/column onto the new one so they stay
// flush with the wall after the house grows. Only free tiles are used, and nothing is moved
// into the clearance of a door; free-standing tables/chairs are deliberately left alone.
function realignWallProps(b, W, dir, n) {
  const side = dir === 'up' ? 1 : dir === 'down' ? 3 : dir === 'left' ? 0 : 2;
  const dx = dir === 'left' ? -n : dir === 'right' ? n : 0;
  const dy = dir === 'up' ? -n : dir === 'down' ? n : 0;
  const oldRow = dir === 'up' ? b.y + n + 1 : dir === 'down' ? b.y + b.h - n - 2 : null;
  const oldCol = dir === 'left' ? b.x + n + 1 : dir === 'right' ? b.x + b.w - n - 2 : null;
  for (const p of b.props) {
    if (!p || p.light || !WALL_BACKED.has(p.t)) continue;
    if (((p.f | 0) & 3) !== side) continue;
    if (oldRow !== null && p.y !== oldRow) continue;
    if (oldCol !== null && p.x !== oldCol) continue;
    const nx = p.x + dx, ny = p.y + dy;
    if (!W.inb(nx, ny) || W.room[W.idx(nx, ny)] !== b.id) continue;
    if (W.getObj(nx, ny) || nearDoor(b, nx, ny)) continue;
    W.setObj(p.x, p.y, null);
    W.setObj(nx, ny, p);
  }
}

// Expand rooms into new space, avoid overlap
function expandRooms(b) {
  for (const r of b.rooms) {
    const expandDirs = [];
    if (r.y0 > b.y) expandDirs.push("up");
    if (r.y1 < b.y + b.h - 1) expandDirs.push("down");
    if (r.x0 > b.x) expandDirs.push("left");
    if (r.x1 < b.x + b.w - 1) expandDirs.push("right");
    if (expandDirs.length > 0) {
      const dir = expandDirs[(Math.random() * expandDirs.length) | 0];
      const expansion = 1 + (Math.random() * 2) | 0; // 1-3 tiles
      if (dir === "up") r.y0 = Math.max(r.y0 - expansion, b.y);
      else if (dir === "down") r.y1 = Math.min(r.y1 + expansion, b.y + b.h - 1);
      else if (dir === "left") r.x0 = Math.max(r.x0 - expansion, b.x);
      else if (dir === "right") r.x1 = Math.min(r.x1 + expansion, b.x + b.w - 1);
    }
  }
}

// Minimal expansion: grow houses into a clear outdoor strip on the chosen side.
// opts: { dir, dirs, maxTiles, prob, rng } - dir pins one side ('up'|'down'|'left'|'right'),
// dirs overrides it with a list, maxTiles is how many single-tile steps to try, prob is
// the chance per eligible house, and rng is the seeded stream used for that chance.
function minimalExpansion(DSZ, opts) {
  opts = opts || {};
  const W = DSZ.World;
  const maxTiles = opts.maxTiles || 4;
  const prob = (opts.prob === undefined) ? 100 : opts.prob;
  const onlyDir = opts.dir || null;
  const rand = opts.rng || Math.random;
  let expanded = 0;
  for (const b of W.blds) {
    if (!b || b.kind !== 'house') continue;
    const dirs = opts.dirs ? opts.dirs : (onlyDir ? [onlyDir] : ['right']);
    for (const dir of dirs) {
      if (!expansionStrip(W, b, dir, 1)) continue;
      if (prob < 100 && rand() * 100 >= prob) continue;
      // The strip is re-checked after every step, so a later wall, path or prop stops the run.
      for (let step = 0; step < maxTiles; step++) {
        if (!expansionStrip(W, b, dir, 1)) break;
        if (!expandHouse(b, W, dir, 1).success) break;
        repairDoors(b);
        expanded++;
      }
    }
  }
  return expanded;
}

// The start house is the player's first base, so it gets one guaranteed growth step
// even when a loose yard prop (tree, bush, bin, mailbox) sits in the strip. Only props
// that belong to no building are cleared; a wall, door, window or another building is
// never touched. If the strip still fails the outdoor-ground test the house stays as is.
function growStartHouse(DSZ, b, dir) {
  if (!b || b.kind !== 'house') return false;
  const W = DSZ.World; dir = dir || 'up';
  if (!expansionStrip(W, b, dir, 1)) {
    const coords = [];
    if (dir === 'up' || dir === 'down') {
      const y = dir === 'up' ? b.y - 1 : b.y + b.h;
      for (let x = b.x; x < b.x + b.w; x++) coords.push([x, y]);
    } else {
      const x = dir === 'left' ? b.x - 1 : b.x + b.w;
      for (let y = b.y; y < b.y + b.h; y++) coords.push([x, y]);
    }
    for (const [x, y] of coords) {
      if (!W.inb(x, y)) return false;
      const o = W.getObj(x, y);
      if (o && o.b) return false;             // never cut through a building
      if (o) W.removeObj(x, y);               // loose yard prop
    }
    if (!expansionStrip(W, b, dir, 1)) return false;
  }
  const ok = expandHouse(b, W, dir, 1).success;
  if (ok) repairDoors(b);
  return ok;
}

// The start house is deliberately open-plan: the generator makes two zones but no divider.
// Add a thin folding screen on the zone line so the kitchen and living/bedroom read as separate
// spaces without a structural wall. Furniture can fill the far part of a narrow kitchen, so the
// screen position is chosen by testing the actual tile grid: at least one walkable route must
// remain between the two rooms. The screen also keeps a one-tile clearance around windows, so it
// can never be pushed into or over a window. In the rare layout where furniture has already
// sealed the kitchen, a single loose chair/table may be cleared to restore the passage; loot
// containers and required kitchen fixtures are never touched.
function addStartHousePartition(DSZ, b, spawn) {
  if (!b || b.kind !== 'house' || !b.rooms || b.rooms.length !== 2) return false;
  const W = DSZ.World;
  const a = b.rooms[0], c = b.rooms[1];
  if (!a || !c) return false;
  let spawnX = spawn ? Math.floor(spawn[0]) : -1, spawnY = spawn ? Math.floor(spawn[1]) : -1;
  let vertical = false, s = 0, lo = 0, hi = 0;
  if (a.x1 + 2 === c.x0) {
    vertical = true; s = a.x1 + 1;
    lo = Math.min(a.y0, c.y0); hi = Math.max(a.y1, c.y1);
  } else if (a.y1 + 2 === c.y0) {
    vertical = false; s = a.y1 + 1;
    lo = Math.min(a.x0, c.x0); hi = Math.max(a.x1, c.x1);
  } else return false;
  const fd = b.frontDoor;
  if (!fd) return false;
  const lineLen = hi - lo + 1;
  if (lineLen < 4) return false;
  // The player can spawn on the open split line itself. Move it one tile into a room before the
  // screen search: otherwise the spawn blocks the best panel positions and can force the screen
  // out of an otherwise valid layout.
  if (spawn && (vertical ? spawnX === s && spawnY >= lo && spawnY <= hi : spawnY === s && spawnX >= lo && spawnX <= hi)) {
    for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
      const nx = spawnX + dx, ny = spawnY + dy;
      if (nx < b.x || nx >= b.x + b.w || ny < b.y || ny >= b.y + b.h) continue;
      if (vertical ? nx === s : ny === s) continue; // stay off the screen line
      if (W.getObj(nx, ny) || W.isSolid(nx, ny) || W.room[W.idx(nx, ny)] !== b.id) continue;
      spawn[0] = nx + 0.5; spawn[1] = ny + 0.5; spawnX = nx; spawnY = ny;
      break;
    }
  }
  const tileAt = t => vertical ? [s, t] : [t, s];
  const nearWindow = (x, y) => {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const o = W.getObj(x + dx, y + dy);
      if (o && o.t === O.WINDOW && o.b === b.id) return true;
    }
    return false;
  };
  const placeable = (x, y) => {
    if (x === spawnX && y === spawnY) return false; // never seal the player spawn
    if (nearDoor(b, x, y)) return false;            // keep door clearance
    if (nearWindow(x, y)) return false;             // never put a panel into/over a window
    const o = W.getObj(x, y);
    // Never remove structural pieces, existing screens or loot containers. A loose chair or
    // table may be cleared so the divider reads as one continuous panel.
    return !o || !(isWallT(o.t) || o.t === O.SCREEN || o.loot);
  };
  // Flood the house with the candidate screen tiles treated as solid, and require the two rooms
  // to stay connected. `opened` can mark one already-sealed chair/table as free so the search can
  // test the fallback without mutating the world first.
  const connected = (blocked, opened) => {
    const free = (x, y) => !W.isSolid(x, y) || (opened && opened.has(tileKey(x, y)));
    const seen = new Set(), q = [];
    for (let y = a.y0; y <= a.y1; y++) for (let x = a.x0; x <= a.x1; x++) {
      if (!free(x, y) || blocked.has(tileKey(x, y))) continue;
      const k = tileKey(x, y); if (seen.has(k)) continue;
      seen.add(k); q.push([x, y]);
    }
    for (let qi = 0; qi < q.length; qi++) {
      const [x, y] = q[qi];
      if (x >= c.x0 && x <= c.x1 && y >= c.y0 && y <= c.y1) return true;
      for (const d of ORTHO) {
        const nx = x + d[0], ny = y + d[1], k = tileKey(nx, ny);
        if (nx < b.x || nx >= b.x + b.w || ny < b.y || ny >= b.y + b.h) continue;
        if (seen.has(k) || !free(nx, ny) || blocked.has(k)) continue;
        seen.add(k); q.push([nx, ny]);
      }
    }
    return false;
  };
  // Prefer three panels, but a shorter screen is still a screen. Leave at least two tiles of
  // opening. Try a wall-anchored screen first (it reads best), then the other end, then interior
  // positions, always checking that the resulting layout still connects the rooms.
  const maxLen = Math.min(3, lineLen - 2);
  const doorAt = vertical ? fd[1] : fd[0];
  const farAtLo = Math.abs(doorAt - lo) >= Math.abs(doorAt - hi);
  const choose = opened => {
    for (let len = maxLen; len >= 2; len--) {
      const starts = [];
      const farStart = farAtLo ? lo : hi - len + 1;
      const nearStart = farAtLo ? hi - len + 1 : lo;
      starts.push(farStart, nearStart);
      // Braces matter here: without them the `else` binds to the inner `if` and the interior
      // positions are never generated at all.
      if (farAtLo) {
        for (let st = lo + 1; st <= hi - len; st++) if (st !== farStart && st !== nearStart) starts.push(st);
      } else {
        for (let st = hi - len; st >= lo + 1; st--) if (st !== farStart && st !== nearStart) starts.push(st);
      }
      for (const st of starts) {
        const tiles = [], blocked = new Set();
        let ok = true;
        for (let t = st; t < st + len; t++) {
          const [x, y] = tileAt(t);
          if (!placeable(x, y)) { ok = false; break; }
          tiles.push([x, y]); blocked.add(tileKey(x, y));
        }
        if (ok && connected(blocked, opened)) return tiles;
      }
    }
    return null;
  };
  let chosen = choose(null), loose = null;
  if (!chosen) {
    // The kitchen can be a single row packed with a table and the required fixtures. Clearing a
    // loose chair/table is the least invasive way to give the player a route; required kitchen
    // pieces, loot containers, walls and the player spawn all stay exactly where they are.
    for (const room of [a, c]) {
      for (let y = room.y0; y <= room.y1 && !chosen; y++) for (let x = room.x0; x <= room.x1 && !chosen; x++) {
        const o = W.getObj(x, y);
        if (!o || o.loot || (o.t !== O.CHAIR && o.t !== O.TABLE)) continue;
        const opened = new Set([tileKey(x, y)]);
        const tiles = choose(opened);
        if (tiles) { chosen = tiles; loose = o; }
      }
    }
  }
  if (!chosen) return false;
  if (loose) {
    const i = b.props.indexOf(loose); if (i >= 0) b.props.splice(i, 1);
    W.removeObj(loose.x, loose.y);
  }
  for (const [x, y] of chosen) {
    const o = W.getObj(x, y);
    if (o) { const i = b.props.indexOf(o); if (i >= 0) b.props.splice(i, 1); W.removeObj(x, y); }
    W.setObj(x, y, { t: O.SCREEN, f: vertical ? 1 : 0, v: (x * 7 + y * 13) & 3, b: b.id });
  }
  return true;
}
Bld.addStartHousePartition = addStartHousePartition;

// Add a minimal, screen-enclosed bathroom to the start house living room. The 2x2 interior sits
// against as many real walls as possible; the remaining sides are folding screens with one open
// doorway. The shower cabin always takes a true house corner (two real shell sides); one interior
// tile stays free to stand in, the toilet is passable, and the sink/shower are each reachable from
// the free tile or from the toilet tile. Furniture already occupying the footprint is relocated
// (loot containers included) instead of deleted. A candidate is only kept after a real
// reachability check; otherwise the whole attempt is rolled back and the next layout is tried.
function addStartHouseBathroom(DSZ, b, spawn) {
  if (!b || b.kind !== 'house' || !b.rooms || !b.rooms.length) return false;
  const a = b.rooms.find(r => r && r.type === 'living') || b.rooms[0];
  if (!a || a.x1 - a.x0 < 1 || a.y1 - a.y0 < 1) return false;
  const key = (x, y) => x + ',' + y;
  const isBWall = (x, y) => { const o = W.getObj(x, y); return !!(o && o.t === O.WALL && o.b === b.id); };
  // A side can be closed by a real wall or by an existing window (it is solid and belongs to the
  // house). A door is never a bathroom side. Screens and other props are handled separately.
  const isShell = (x, y) => { const o = W.getObj(x, y); return !!(o && D[o.t] && D[o.t].wall && !D[o.t].door && o.b === b.id); };
  const structural = (x, y) => {
    const o = W.getObj(x, y);
    return !!(o && (isWallT(o.t) || o.t === O.SCREEN));
  };
  const inLiving = (x, y) => x >= a.x0 && x <= a.x1 && y >= a.y0 && y <= a.y1;
  // Bathroom screens must not cover a window or stand directly in front of it. Diagonal
  // proximity across a room boundary is fine; the panel is still on its own floor tile.
  const nearWindow = (x, y) => {
    for (const d of ORTHO) {
      const o = W.getObj(x + d[0], y + d[1]);
      if (o && o.t === O.WINDOW && o.b === b.id) return true;
    }
    return false;
  };
  // Tiles just inside the main (perimeter) entrance doors. The bathroom must never sit on them or
  // directly in front of them, so walking through the front door always leads into a normal room.
  const isOutside = (x, y) => x < b.x || y < b.y || x >= b.x + b.w || y >= b.y + b.h;
  const entryTiles = [];
  for (const d of (b.doors || [])) {
    if (!ORTHO.some(n => isOutside(d[0] + n[0], d[1] + n[1]))) continue;
    for (const n of ORTHO) {
      const x = d[0] + n[0], y = d[1] + n[1];
      if (!isOutside(x, y) && roomOf(b, x, y)) entryTiles.push([x, y]);
    }
  }
  const nearEntry = (x, y) => entryTiles.some(t => Math.max(Math.abs(t[0] - x), Math.abs(t[1] - y)) <= 1);
  // The tiles in front of a TV screen are the player's window onto the picture. The bathroom
  // must never put a screen, fixture or doorway in the first two, and it should also leave the
  // third free because that is the preferred couch seat. Protecting only two tiles lets a
  // divider land where the couch would sit facing the glass.
  const tvFront = new Set();
  for (const o of b.props) {
    if (!o || o.t !== O.TV || W.getObj(o.x, o.y) !== o) continue;
    const sd = WALL_SIDE[DIR_OPP[o.f & 3]];
    for (let step = 1; step <= 3; step++) tvFront.add(key(o.x + sd[0] * step, o.y + sd[1] * step));
  }
  const sideDefs = (bx, by) => ({
    N: { pair: [[bx, by - 1], [bx + 1, by - 1]], f: 0 },
    S: { pair: [[bx, by + 2], [bx + 1, by + 2]], f: 0 },
    W: { pair: [[bx - 1, by], [bx - 1, by + 1]], f: 1 },
    E: { pair: [[bx + 2, by], [bx + 2, by + 1]], f: 1 }
  });
  const freeFor = (bx, by, side, idx) => side === 'N' ? [bx + idx, by] : side === 'S' ? [bx + idx, by + 1] : side === 'W' ? [bx, by + idx] : [bx + 1, by + idx];
  const wallCount = (x, y) => { let n = 0; for (const d of ORTHO) if (isBWall(x + d[0], y + d[1])) n++; return n; };
  // Start-house fixtures often stand against a screen instead of a real wall. Choose the side
  // their back should sit on: a real shell wall first, then a screen, and when a corner offers
  // both, the side opposite the doorway so the fixture faces into the room. -1 if nothing is
  // closed beside the tile.
  const fixtureBackSide = (x, y, doorSide) => {
    const shells = [], screens = [];
    for (let s = 0; s < 4; s++) {
      const d = WALL_SIDE[s], nx = x + d[0], ny = y + d[1];
      if (isShell(nx, ny)) shells.push(s);
      else { const o = W.getObj(nx, ny); if (o && o.t === O.SCREEN) screens.push(s); }
    }
    const pool = shells.length ? shells : screens;
    if (!pool.length) return -1;
    const prefer = frontSide(doorSide);
    return pool.indexOf(prefer) >= 0 ? prefer : pool[0];
  };
  const orthoApproach = (reach, x, y) => {
    for (const d of ORTHO) if (reach.has(key(x + d[0], y + d[1]))) return true;
    return false;
  };
  // Tiles the player could walk to before any bathroom work. A moved start spawn must land on one
  // of these, so it can never end up in a pocket created by a later screen or relocated piece.
  const spawnReach = spawn ? reachableSet(b) : null;
  // Bathroom furniture is more stubborn than the generic repair relocation: a narrow start house
  // can have four loot pieces in the only usable 2x2 while the rest of the room is full. Search
  // the whole building, keeping every currently reachable floor tile reachable so a piece cannot
  // be parked in the only corridor. `spread` tries the other room first, which is the difference
  // between success and failure when the living room itself is packed. The old tile is restored on
  // failure.
  const relocateWide = (o, banned, spread) => {
    const oldF = o.f | 0, oldX = o.x, oldY = o.y;
    const home = roomOf(b, oldX, oldY);
    const wallMounted = wallSideAt(oldX, oldY, oldF) === oldF;
    W.setObj(oldX, oldY, null);
    const before = reachableSet(b);
    const wall = [], free = [];
    for (let y = b.y + 1; y < b.y + b.h - 1; y++) for (let x = b.x + 1; x < b.x + b.w - 1; x++) {
      if ((x === oldX && y === oldY) || !freeAt(x, y) || blocksDoor(b, x, y)) continue;
      if (banned && banned.has(key(x, y))) continue;
      const side = wallSideAt(x, y, wallMounted ? oldF : -1);
      const same = home && x >= home.x0 && x <= home.x1 && y >= home.y0 && y <= home.y1;
      // A TV belongs in a living room or bedroom; never park it in the kitchen, bathroom or hall.
      if (o.t === O.TV) {
        const rm = roomOf(b, x, y);
        if (!rm || (rm.type !== 'living' && rm.type !== 'bedroom')) continue;
      }
      const c = [x, y, side, same ? 0 : 1, Math.abs(x - oldX) + Math.abs(y - oldY)];
      (side >= 0 ? wall : free).push(c);
    }
    const byCost = (p, q) => p[3] - q[3] || p[4] - q[4];
    const sameWall = wall.filter(c => c[3] === 0).sort(byCost), otherWall = wall.filter(c => c[3] !== 0).sort(byCost);
    const sameFree = free.filter(c => c[3] === 0).sort(byCost), otherFree = free.filter(c => c[3] !== 0).sort(byCost);
    const order = [];
    if (wallMounted) {
      order.push(...(spread ? otherWall : sameWall), ...(spread ? sameWall : otherWall));
    } else {
      order.push(...(spread ? otherWall : sameWall), ...(spread ? otherFree : sameFree));
    }
    for (const c of (spread ? otherFree.concat(sameFree) : sameFree.concat(otherFree))) if (!order.includes(c)) order.push(c);
    for (const c of (spread ? otherWall.concat(sameWall) : sameWall.concat(otherWall))) if (!order.includes(c)) order.push(c);
    if (o.t === O.TV) {
      const visible = order.filter(c => c[2] === 0 || c[2] === 1);
      const rest = order.filter(c => c[2] !== 0 && c[2] !== 1);
      order.length = 0;
      for (const c of visible) order.push(c);
      for (const c of rest) order.push(c);
    }
    for (const c of order) {
      o.f = c[2] >= 0 ? c[2] : oldF;
      W.setObj(c[0], c[1], o);
      const after = reachableSet(b);
      let ok = approachIn(after, c[0], c[1]) && (!isInteractive(o.t) || focusWins(after, c[0], c[1], o)) && preserves(b, before, after, o);
      if (ok) for (const k of before) if (k !== key(c[0], c[1]) && !after.has(k)) { ok = false; break; }
      if (ok) return true;
      W.setObj(c[0], c[1], null);
    }
    o.f = oldF;
    W.setObj(oldX, oldY, o);
    return false;
  };

  // Enumerate every 2x2 interior in the living room that can be closed with real walls plus
  // screens. A side is either fully a building wall or fully open interior; mixed sides (a door,
  // window or existing screen on one half) are rejected so a screen can never land in/over one.
  const candidates = [];
  const rel = [[0, 0], [1, 0], [0, 1], [1, 1]];
  for (let by = a.y0; by <= a.y1 - 1; by++) for (let bx = a.x0; bx <= a.x1 - 1; bx++) {
    const inside = rel.map(t => [bx + t[0], by + t[1]]);
    if (!inside.every(([x, y]) => inLiving(x, y))) continue;
    if (inside.some(([x, y]) => structural(x, y))) continue;
    const defs = sideDefs(bx, by);
    const wallSides = new Set();
    let bad = false;
    for (const s of ['N', 'S', 'W', 'E']) {
      const [p0, p1] = defs[s].pair;
      const w0 = isShell(p0[0], p0[1]), w1 = isShell(p1[0], p1[1]);
      if (w0 && w1) { wallSides.add(s); continue; }
      if (w0 || w1) { bad = true; break; }
      if (!inLiving(p0[0], p0[1]) || !inLiving(p1[0], p1[1])) { bad = true; break; }
      if (structural(p0[0], p0[1]) || structural(p1[0], p1[1])) { bad = true; break; }
    }
    if (bad) continue;
    const doorSides = ['N', 'S', 'W', 'E'].filter(s => !wallSides.has(s));
    if (!doorSides.length) continue;
    for (const door of doorSides) for (let openIdx = 0; openIdx < 2; openIdx++) {
      const opening = defs[door].pair[openIdx];
      if (!inLiving(opening[0], opening[1]) || structural(opening[0], opening[1])) continue;
      const free = freeFor(bx, by, door, openIdx);
      const screens = [];
      let screenOk = true;
      for (const s of doorSides) {
        for (let i = 0; i < 2; i++) {
          if (s === door && i === openIdx) continue;
          const [x, y] = defs[s].pair[i];
          if (!inLiving(x, y) || structural(x, y) || blocksDoor(b, x, y) || nearWindow(x, y)) { screenOk = false; break; }
          screens.push([x, y, defs[s].f]);
        }
        if (!screenOk) break;
      }
      if (!screenOk) continue;
      // The main entrance must never lead into the bathroom. Reject any layout whose 2x2 or doorway
      // sits on / right in front of the tile just inside a perimeter door.
      if (inside.some(t => nearEntry(t[0], t[1])) || nearEntry(opening[0], opening[1])) continue;
      // The shower must sit in a true house corner (two real shell sides). The WC should sit in
      // the bathroom corner opposite the doorway, away from the entrance; the sink takes the last
      // tile. If the only true house corner is that far tile, the shower keeps the house corner
      // and the WC moves to the other free-standing corner.
      const frel = [free[0] - bx, free[1] - by];
      const farDir = door === 'N' ? [0, 1] : door === 'S' ? [0, -1] : door === 'W' ? [1, 0] : [-1, 0];
      const farTile = [free[0] + farDir[0], free[1] + farDir[1]];
      const farRel = [frel[0] + farDir[0], frel[1] + farDir[1]];
      const tangentRel = rel.find(t => (t[0] !== frel[0] || t[1] !== frel[1]) &&
        (t[0] !== farRel[0] || t[1] !== farRel[1]) &&
        Math.abs(t[0] - frel[0]) + Math.abs(t[1] - frel[1]) === 1);
      const cornerTiles = [];
      if (wallSides.has('N') && wallSides.has('W')) cornerTiles.push([bx, by]);
      if (wallSides.has('N') && wallSides.has('E')) cornerTiles.push([bx + 1, by]);
      if (wallSides.has('S') && wallSides.has('W')) cornerTiles.push([bx, by + 1]);
      if (wallSides.has('S') && wallSides.has('E')) cornerTiles.push([bx + 1, by + 1]);
      const layoutScore = (shower, sink) => wallCount(shower[0], shower[1]) * 5 + wallCount(sink[0], sink[1]) * 2 +
        (Math.abs(sink[0] - free[0]) + Math.abs(sink[1] - free[1]) === 1 ? 4 : 0);
      const layouts = [];
      const makeLayout = (shower, toilet, corner) => {
        const sr = rel.find(t => {
          const p = [bx + t[0], by + t[1]];
          return !(p[0] === free[0] && p[1] === free[1]) && !(p[0] === shower[0] && p[1] === shower[1]) &&
            !(p[0] === toilet[0] && p[1] === toilet[1]);
        });
        if (!sr) return null;
        const sink = [bx + sr[0], by + sr[1]];
        return { score: layoutScore(shower, sink), shower, sink, toilet, corner };
      };
      const pickBetter = (a, b) => !a ? b : !b ? a : (b.score > a.score ? b : a);
      // Preferred: WC in the far corner, shower in a true house corner elsewhere. The same block
      // also keeps a WC-near variant, so the shower can still use a true corner if the far layout
      // fails reachability; the WC then still sits in the other corner.
      let farBest = null, nearBest = null;
      for (const sc of cornerTiles) {
        if (sc[0] === free[0] && sc[1] === free[1]) continue;
        if (!(sc[0] === farTile[0] && sc[1] === farTile[1])) farBest = pickBetter(farBest, makeLayout(sc, farTile, true));
        if (!(sc[0] === bx + tangentRel[0] && sc[1] === by + tangentRel[1])) nearBest = pickBetter(nearBest, makeLayout(sc, [bx + tangentRel[0], by + tangentRel[1]], true));
      }
      if (farBest) layouts.push(farBest);
      if (nearBest) layouts.push(nearBest);
      // No true house corner at all (very rare): shower on the most enclosed tile, WC still far.
      if (!layouts.length) {
        let fallback = null;
        for (const t of rel) {
          const shower = [bx + t[0], by + t[1]];
          if ((shower[0] === free[0] && shower[1] === free[1]) || (shower[0] === farTile[0] && shower[1] === farTile[1])) continue;
          fallback = pickBetter(fallback, makeLayout(shower, farTile, false));
        }
        if (fallback) layouts.push(fallback);
      }
      if (!layouts.length) continue;
      const req = inside.concat(screens.map(s => [s[0], s[1]]), [opening]);
      // A screen or fixture in the TV viewing corridor would hide the picture. Prefer layouts that
      // keep that corridor clear, but never reject every layout: the bathroom must still exist.
      const tvSafe = !req.some(t => tvFront.has(key(t[0], t[1])));
      const blockers = [];
      for (const [x, y] of req) { const o = W.getObj(x, y); if (o && blockers.indexOf(o) < 0) blockers.push(o); }
      const loot = blockers.filter(o => !!o.loot).length;
      for (const layout of layouts) {
        const cornerWalls = layout.corner ? wallCount(layout.shower[0], layout.shower[1]) : 0;
        const toiletFar = layout.toilet[0] === farTile[0] && layout.toilet[1] === farTile[1];
        const score = blockers.length * 8 + loot * 5 + screens.length * 2 + (4 - wallSides.size) * 3 - cornerWalls * 3;
        candidates.push({ bx, by, door, openIdx, opening, free, screens, layout, req, blockers, score, corner: layout.corner, toiletFar, tvSafe });
      }
    }
  }
  if (!candidates.length) return false;
  // Within each bathroom-priority class, prefer a layout that leaves every TV screen visible.
  // The bathroom still keeps its shower corner and far WC even when that means the TV must be
  // relocated afterwards, so the start house never loses a required feature.
  const byScore = (p, q) => (p.tvSafe === q.tvSafe ? 0 : (p.tvSafe ? -1 : 1)) || p.score - q.score || p.by - q.by || p.bx - q.bx;
  const ordered = candidates.filter(c => c.corner && c.toiletFar).sort(byScore)
    .concat(candidates.filter(c => c.corner && !c.toiletFar).sort(byScore))
    .concat(candidates.filter(c => !c.corner).sort(byScore));

  // Snapshot the whole start house once. Every rejected candidate restores exactly this state
  // before the next one is tried, so a relocation can never leak between layouts.
  const snap = new Map(), groundSnap = new Map();
  for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) {
    snap.set(key(x, y), W.getObj(x, y));
    groundSnap.set(key(x, y), W.ground[W.idx(x, y)]);
  }
  const propsBefore = b.props.slice();
  const fBefore = new Map();
  for (const o of propsBefore) fBefore.set(o, o.f | 0);
  const removedLen = W.removed ? W.removed.length : 0;
  const spawnBefore = spawn ? [spawn[0], spawn[1]] : null;
  const restore = () => {
    for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) W.setObj(x, y, snap.get(key(x, y)) || null);
    for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) W.ground[W.idx(x, y)] = groundSnap.get(key(x, y));
    b.props.length = 0;
    for (const o of propsBefore) { b.props.push(o); if (fBefore.has(o)) o.f = fBefore.get(o); }
    if (W.removed) W.removed.length = removedLen;
    if (spawn && spawnBefore) { spawn[0] = spawnBefore[0]; spawn[1] = spawnBefore[1]; }
  };

  // Try candidate layouts in four strategies: first keep every piece inside its own room, then
  // allow the rest of the house, and only afterwards allow a non-loot piece to be cleared (again
  // room-first before spreading). Loot containers are never deleted.
  const strategies = [
    { spread: false, clear: false },
    { spread: true, clear: false },
    { spread: false, clear: true },
    { spread: true, clear: true }
  ];
  for (const c of ordered) {
    for (const strat of strategies) {
      // A start-house spawn inside the footprint must move to a free tile outside it. The open
      // doorway itself is fine; screens and fixtures are not.
      if (spawn) {
        const sx = Math.floor(spawn[0]), sy = Math.floor(spawn[1]);
        const onFootprint = c.screens.some(s => s[0] === sx && s[1] === sy) ||
          (c.free[0] === sx && c.free[1] === sy) ||
          (c.layout.toilet[0] === sx && c.layout.toilet[1] === sy) ||
          (c.layout.sink[0] === sx && c.layout.sink[1] === sy) ||
          (c.layout.shower[0] === sx && c.layout.shower[1] === sy);
        if (onFootprint) {
          let found = false;
          for (let y = a.y0; y <= a.y1 && !found; y++) for (let x = a.x0; x <= a.x1; x++) {
            if (c.req.some(t => t[0] === x && t[1] === y)) continue;
            if (!spawnReach || !spawnReach.has(key(x, y))) continue;
            if (W.getObj(x, y) || W.isSolid(x, y) || nearDoor(b, x, y)) continue;
            spawn[0] = x + 0.5; spawn[1] = y + 0.5; found = true; break;
          }
          if (!found) { restore(); continue; }
        }
      }
      const banned = new Set(c.req.map(t => key(t[0], t[1])));
      if (spawn) banned.add(key(Math.floor(spawn[0]), Math.floor(spawn[1])));
      // Keep the tiles just outside the doorway free and clear. Otherwise a relocated couch or an
      // already-placed wardrobe can sit in the only route into the bathroom and seal the entrance.
      const out = c.door === 'N' ? [c.opening[0], c.by - 2] : c.door === 'S' ? [c.opening[0], c.by + 3] :
        c.door === 'W' ? [c.bx - 2, c.opening[1]] : [c.bx + 3, c.opening[1]];
      const approach = [];
      if (inLiving(out[0], out[1])) {
        approach.push(out);
        if (c.door === 'N' || c.door === 'S') {
          for (const dx of [-1, 1]) { const x = out[0] + dx; if (inLiving(x, out[1])) banned.add(key(x, out[1])); }
        } else {
          for (const dy of [-1, 1]) { const y = out[1] + dy; if (inLiving(out[0], y)) banned.add(key(out[0], y)); }
        }
        for (const t of approach) banned.add(key(t[0], t[1]));
      }
      // A wall/screen/window or a door on the approach tile means this doorway cannot be opened;
      // skip the candidate instead of deleting structure.
      let solidApproach = false;
      for (const t of approach) {
        const o = W.getObj(t[0], t[1]);
        if (!o) continue;
        if (o.t === O.SCREEN || (D[o.t] && D[o.t].wall) || o.t === O.WINDOW || (D[o.t] && D[o.t].door)) { solidApproach = true; break; }
      }
      if (solidApproach) { restore(); continue; }
      // Furniture already standing on the approach tile must move too (loot included).
      const extras = [];
      for (const t of approach) { const o = W.getObj(t[0], t[1]); if (o && c.blockers.indexOf(o) < 0) extras.push(o); }
      // Loot first: a container that can be saved must get the best remaining spot.
      const ordered = c.blockers.concat(extras).sort((p, q) => (q.loot ? 1 : 0) - (p.loot ? 1 : 0));
      let movedOk = true;
      for (const o of ordered) {
        if (W.getObj(o.x, o.y) !== o) continue;
        const moved = relocateWide(o, banned, strat.spread);
        if (!moved) {
          if (o.loot || o.t === O.TV || !strat.clear) { movedOk = false; break; }
          // clear strategy: a non-loot piece may simply be cleared
          W.removeObj(o.x, o.y);
          const oi = b.props.indexOf(o); if (oi >= 0) b.props.splice(oi, 1);
        }
      }
      if (!movedOk || c.req.some(t => !!W.getObj(t[0], t[1]))) { restore(); continue; }

      const before = reachableSet(b);
      const expected = new Set(before);
      for (const s of c.screens) expected.delete(key(s[0], s[1]));
      expected.delete(key(c.layout.sink[0], c.layout.sink[1]));
      expected.delete(key(c.layout.shower[0], c.layout.shower[1]));
      // Only pieces that were usable before matter: the generator can already leave a packed
      // kitchen fixture without a free neighbour, and the bathroom must not make that worse.
      const beforeUsable = new Set();
      for (const o of b.props) if (isInteractive(o.t) && approachIn(before, o.x, o.y)) beforeUsable.add(o);

      // Tiled bathroom floor, then the screen panels, then the fixtures.
      for (const [x, y] of c.req.slice(0, 4)) W.ground[W.idx(x, y)] = G.TILE;
      for (const [x, y, f] of c.screens) W.setObj(x, y, { t: O.SCREEN, f, v: (x * 7 + y * 13) & 3, b: b.id });
      // Logical fixture orientation: the WC cistern and the sink cabinet back onto a closed side,
      // the sink doors/tap therefore look into the room, and the shower head sits on a closed side
      // instead of facing the doorway. The shower head is on the cabin's local -y side, so its
      // sprite has to be rotated one quarter turn further than the back side.
      const doorSide = { W: 0, N: 1, E: 2, S: 3 }[c.door];
      const sinkBack = fixtureBackSide(c.layout.sink[0], c.layout.sink[1], doorSide);
      const toiletBack = fixtureBackSide(c.layout.toilet[0], c.layout.toilet[1], doorSide);
      const showerBack = fixtureBackSide(c.layout.shower[0], c.layout.shower[1], doorSide);
      const sinkObj = { t: O.SINK, f: sinkBack >= 0 ? sinkBack : frontSide(doorSide), b: b.id, v: (c.layout.sink[0] * 7 + c.layout.sink[1] * 13) & 3 };
      const toiletObj = { t: O.TOILET, f: toiletBack >= 0 ? toiletBack : frontSide(doorSide), b: b.id, v: (c.layout.toilet[0] * 7 + c.layout.toilet[1] * 13) & 3 };
      const showerHead = showerBack >= 0 ? showerBack : frontSide(doorSide);
      const showerObj = { t: O.SHOWER, f: (showerHead + 3) & 3, b: b.id, v: (c.layout.shower[0] * 7 + c.layout.shower[1] * 13) & 3 };
      W.setObj(c.layout.toilet[0], c.layout.toilet[1], toiletObj);
      W.setObj(c.layout.sink[0], c.layout.sink[1], sinkObj);
      W.setObj(c.layout.shower[0], c.layout.shower[1], showerObj);
      b.props.push(toiletObj, sinkObj, showerObj);

      const after = reachableSet(b);
      let good = after.has(key(c.opening[0], c.opening[1])) && after.has(key(c.free[0], c.free[1])) &&
        after.has(key(c.layout.toilet[0], c.layout.toilet[1]));
      if (good) for (const k of expected) if (!after.has(k)) { good = false; break; }
      if (good) good = orthoApproach(after, c.layout.sink[0], c.layout.sink[1]) && orthoApproach(after, c.layout.shower[0], c.layout.shower[1]);
      if (good) good = focusWins(after, c.layout.sink[0], c.layout.sink[1], sinkObj);
      if (good) {
        for (const o of beforeUsable) {
          if (b.props.indexOf(o) < 0) continue;
          if (!approachIn(after, o.x, o.y)) { good = false; break; }
        }
      }
      if (good && spawn) {
        const sx = Math.floor(spawn[0]), sy = Math.floor(spawn[1]);
        good = !W.isSolid(sx, sy) && after.has(key(sx, sy));
      }
      if (good) return true;
      restore();
    }
  }
  return false;
}
Bld.addStartHouseBathroom = addStartHouseBathroom;

// Local v runs from the street towards the private rooms. No random draws:
// saved containers and broken windows depend on these coordinates.
Bld.finishHouseRooms = function (b,spawn) {
  const w=b.w-2,h=b.h-2;
  const variant=spawn ? 0 : (b.x+3*b.y+b.id)&3;
  const split=h-(h===7 && (variant&1) ? 3 : 2);
  const south=b.frontDoor[1]===b.y+b.h-1, compact=h===5;
  if (w<6 || h<5 || (!south && b.frontDoor[1]!==b.y)) return;
  // Mirror the plan so the kitchen never crosses the front door.
  const mirror=b.frontDoor[0]-b.x<=w/2;
  const X=u=>b.x+(mirror?w+1-u:u), Y=v=>b.y+(south?h+1-v:v);
  const entry=mirror?w+1-(b.frontDoor[0]-b.x):b.frontDoor[0]-b.x;
  if (entry<4 || entry>=w) return;
  // Only add non-container fixtures. Preserve the generated loot inventory.
  function ensure(t,n=1) {
    for (let i=b.props.filter(o=>o.t===t).length;i<n;i++) b.props.push({t,b:b.id,v:1});
  }
  ensure(O.SHOWER); ensure(O.TOILET); ensure(O.SINK,2);
  if (compact) b.props=b.props.filter(o=>o.t!==O.TABLE && o.t!==O.CHAIR);
  else { ensure(O.TABLE); ensure(O.CHAIR); }
  const stock=b.props.slice();
  function place(t,u,v,f,style) {
    const i=stock.findIndex(o=>o.t===t);
    if (i<0) return;
    const o=stock.splice(i,1)[0];
    o.f=(f&1) ? (south?4-f:f) : (mirror?2-f:f);
    if (style) o.style=style;
    W.setObj(X(u),Y(v),o);
  }
  function room(type,x0,y0,x1,y1) {
    return {type,x0:Math.min(X(x0),X(x1)),x1:Math.max(X(x0),X(x1)),
      y0:Y(south?y1:y0),y1:Y(south?y0:y1),area:(x1-x0+1)*(y1-y0+1)};
  }
  const bath=room('bath',1,split+1,2,h), bed=room('bed',4,split+1,w,h);
  const kitchen=room('kitchen',1,1,3,split-1), living=room('living',4,1,w,split-1);
  b.rooms=[living,kitchen,bed,bath];
  b.finishes=[bath,bed,kitchen];
  b.split=Y(split);
  b.south=south;
  b.interiorVariant=variant;
  for (let v=1;v<=h;v++) for (let u=1;u<=w;u++) {
    W.setObj(X(u),Y(v),null);
    W.ground[W.idx(X(u),Y(v))]=v>split ? (u<3?G.TILE:G.WOOD) : u<=3?G.LINO:G.WOOD;
  }
  function panel(x,y,room,door=false) {
    const mat='int_cream';
    const o={t:door?O.DOOR:O.WALL,b:b.id,inner:true,partition:room,mat,imat:mat,
      v:door ? (room==='bath'?1:0) : (x+y)&3};
    if (door) { o.open=o.open0=true; o.locked=false; }
    W.setObj(X(x),Y(y),o);
  }
  const bedroomDoor=w>=7 && variant>=2 ? 5 : 4;
  for (let u=1;u<=w;u++) panel(u,split,u<=3?'bath':'bedroom',u===2 || u===bedroomDoor);
  for (let v=split+1;v<=h;v++) panel(3,v,'bath');
  place(O.SHOWER,1,h,mirror?1:3,'glass');
  place(O.TOILET,2,h,3,'porcelain');
  place(O.SINK,1,split+1,1,'vanity');
  place(O.BED,w,h,2,'double');
  // A tree behind the narrowest bedroom can cover its only landing.
  // Swap the wardrobe to the far bay so the other bay can take a window.
  const rear=Y(h+2);
  if (!spawn && w===6 && W.isSolid(X(5),rear) && !W.isSolid(X(4),rear))
    place(O.WARDROBE,5,h,3);
  else place(O.WARDROBE,4,h,0);
  place(O.BOOKSHELF,w,h-1,2,'nightstand');
  place(O.KCAB,1,1,1,'corner');
  place(O.SINK,2,1,1,'kitchen');
  place(O.COUNTER,3,1,1,'range');
  if (compact) place(O.KCAB,entry===4?5:4,1,1,entry===4?'sideboard':'kitchen');
  else place(O.KCAB,1,2,0,'kitchen');
  place(O.FRIDGE,1,compact?2:3,0,'kitchen');
  place(O.TABLE,3,split-1,0);
  place(O.CHAIR,3,split-2,1,'dining');
  // The screen must face the camera even when the entrance faces south.
  place(O.TV,w,south?split-1:1,south?3:1,'console');
  place(O.COUCH,w,south?1:split-1,south?1:3,'sofa');
  if (!spawn || DSZ.Gen.starterRooms!==1) fitHouseWindows(b);
  if (spawn) { spawn[0]=X(entry)+.5; spawn[1]=Y(2)+.5; }
};

// The shell predates the new rooms. Retain usable windows and move blocked
// ones only to straight runs with a clear approach and landing.
function fitHouseWindows(b) {
  const blocked=[], free=[], kept=[];
  function inspect(x,y,dx,dy) {
    const o=W.getObj(x,y);
    if (o.t!==O.WINDOW && o.t!==O.WALL) return;
    if (W.getObj(x+dx,y+dy) || W.isSolid(x-dx,y-dy)) {
      if (o.t===O.WINDOW) blocked.push(o);
      return;
    }
    (o.t===O.WINDOW ? kept : free).push(o);
  }
  for (let x=b.x+1;x<b.x+b.w-1;x++) {
    inspect(x,b.y,0,1);
    inspect(x,b.y+b.h-1,0,-1);
  }
  for (let y=b.y+1;y<b.y+b.h-1;y++) {
    inspect(b.x,y,1,0);
    inspect(b.x+b.w-1,y,-1,0);
  }
  const distance=(a,c)=>Math.abs(a.x-c.x)+Math.abs(a.y-c.y);
  const entry=W.getObj(...b.frontDoor);
  for (const old of blocked) {
    const score=o=>distance(old,o)+(distance(o,entry)===1?10:0)
      +(kept.some(k=>distance(k,o)===1)?6:0);
    free.sort((a,c)=>score(a)-score(c));
    const next=free.shift();
    const wallVariant=next?.v || 0;
    if (next) {
      Object.assign(next,{t:O.WINDOW,v:old.v,hp:D[O.WINDOW].hp,maxhp:D[O.WINDOW].hp});
      W.refresh(next.x,next.y);
      kept.push(next);
    }
    Object.assign(old,{t:O.WALL,v:wallVariant,hp:D[O.WALL].hp,maxhp:D[O.WALL].hp});
    W.refresh(old.x,old.y);
  }
}

// ============================
// End House Expansion System
// ============================
})();

const fs = require('fs');
const vm = require('vm');
const path = require('path');
const REPO = __dirname;
const read = f => fs.readFileSync(path.join(REPO, f), 'utf8');
// Figures draw into a 2D canvas. In Node we only need the calls to not throw: a Proxy answers
// every method with a no-op while still allowing the renderer to set fillStyle/lineWidth etc.
function ctxStub() {
  const grad = { addColorStop() {} };
  return new Proxy({}, {
    get(t, k) {
      if (k in t) return t[k];
      if (k === 'canvas') return null;
      if (k === 'createLinearGradient' || k === 'createRadialGradient') return () => grad;
      return () => {};
    },
    set(t, k, v) { t[k] = v; return true; }
  });
}
function load(withPopulation = false) {
  const sb = { console, Math, JSON, Map, Set, WeakMap, Uint8Array, Uint16Array, Float32Array, Array, Object, Number, String, Boolean, Infinity, NaN, isNaN, parseInt, parseFloat };
  sb.window = sb; sb.globalThis = sb;
  sb.localStorage = { getItem: () => null, setItem: () => {} };
  sb.addEventListener = () => {};
  sb.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctxStub() }) };
  vm.createContext(sb);
  vm.runInContext(read('js/core.js'), sb);
  sb.DSZ.G = { GRASS: 0, DIRT: 1, ASPHALT: 2, SIDEWALK: 3, CONCRETE: 4, GRAVEL: 5, WOOD: 6, TILE: 7, CARPET: 8, LINO: 9, CONC_IN: 10, FOREST: 11, PARKING: 12, BWOOD: 13, BMETAL: 14, MUD: 15 };
  vm.runInContext(read('js/world.js'), sb);
  vm.runInContext(read('js/bld.js'), sb);
  vm.runInContext(read('js/gen.js'), sb);
  if (withPopulation) {
    sb.Math = Object.create(Math);
    sb.Math.random = sb.DSZ.U.mulberry32(42);
    sb.DSZ.Audio = { play() {} };
    sb.DSZ.Fig = { zombieSpec: () => ({}), forget() {} };
    sb.DSZ.Render = { daylight: h => h === 12 ? 1 : 0 };
    vm.runInContext(read('js/ents.js'), sb);
    vm.runInContext(read('js/population.js'), sb);
  }
  return sb.DSZ;
}
// Smoke-test the figure renderer: every (outfit × pose × heading) must produce a sprite. This
// catches missing LEGS_FIGS / FOOTWEAR_FIGS entries and hard failures, while figure-sheet.html
// handles the pixel-level layer checks in a real browser canvas.
function loadFigures() {
  const sb = { console, Math, JSON, Map, Set, WeakMap, Uint8Array, Uint16Array, Float32Array, Array, Object, Number, String, Boolean, Infinity, NaN, isNaN, parseInt, parseFloat };
  sb.window = sb; sb.globalThis = sb;
  sb.addEventListener = () => {};
  sb.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctxStub() }) };
  vm.createContext(sb);
  vm.runInContext(read('js/core.js'), sb);
  // zombieSpec only reads hat colours from ITEMS; a stub keeps this sandbox independent of
  // world.js / items.js, which need the full object enum at load time.
  sb.DSZ.ITEMS = { cap: { col: '#2a3a5a' }, beanie: { col: '#7a4a4a' }, buckethat: { col: '#6a6a52' } };
  vm.runInContext(read('js/figures.js'), sb);
  return sb.DSZ;
}
let tv=0, vis=0, tvb=0, tvk=0, houses=0, noKitchen=0, noLiving=0, solo=0, blockDoors=0, noWin=0, missingDefault=0, bedInKitchen=0, wardInKitchen=0, crateInHouse=0;
for (let si=0; si<20; si++) {
  const DSZ=load(); DSZ.Gen.generate(1000+si*7919);
  const W=DSZ.World;
  for (const b of W.blds) {
    if (!b||b.kind!=='house') continue;
    houses++;
    const rooms=b.rooms.filter(r=>r);
    if (rooms.length<2) { solo++; continue; }
    const types=rooms.map(r=>r.type);
    if (!types.includes('kitchen')) noKitchen++;
    if (!types.includes('living')&&!types.includes('bed')) noLiving++;
    for (const d of b.doors) {
      const x=d[0],y=d[1],S=(ax,ay)=>W.isSolid(ax,ay);
      if (!((!S(x-1,y)&&!S(x+1,y))||(!S(x,y-1)&&!S(x,y+1)))) blockDoors++;
    }
    for (const r of rooms) if (r.type==='kitchen') {
      const inK=b.props.filter(p=>p.x>=r.x0&&p.x<=r.x1&&p.y>=r.y0&&p.y<=r.y1);
      for(const id of [15,16,23,38]) if(!inK.some(p=>p.t===id)) missingDefault++;
    }
    for (const p of b.props) {
      if (!p||W.getObj(p.x,p.y)!==p) continue;
      for (const r of rooms) if (r.type==='kitchen'&&p.x>=r.x0&&p.x<=r.x1&&p.y>=r.y0&&p.y<=r.y1) {
        if (p.t===17) bedInKitchen++;
        if (p.t===21) wardInKitchen++;
        if (p.t===13) crateInHouse++;
      }
      if(p.t!==37) continue;
      tv++;
      const f=p.f|0, ca=Math.cos(f*Math.PI/2), sa=Math.sin(f*Math.PI/2);
      if(ca*0.612+sa*0.612>0.001) vis++;
      if(rooms.some(r=>r.type==='kitchen'&&p.x>=r.x0&&p.x<=r.x1&&p.y>=r.y0&&p.y<=r.y1)) tvk++;
      // f points from the supporting wall towards the viewer. Check the
      // actual viewing lane, not the next room behind the television.
      const [dx,dy]=[[1,0],[0,1],[-1,0],[0,-1]][f];
      for(let s=1;s<=Math.max(b.w,b.h);s++){
        const o=W.getObj(p.x+dx*s,p.y+dy*s);
        if(!o) continue;
        if(o.t!==DSZ.O.COUCH) tvb++;
        break;
      }
    }
    if (!b.split || !types.includes('bath') || !types.includes('bed')) throw Error(`Missing rooms ${si}/${b.id}`);
    let windows=0;
    for(let y=b.y;y<b.y+b.h;y++) for(let x=b.x;x<b.x+b.w;x++){
      const o=W.getObj(x,y);
      if(o?.t!==DSZ.O.WINDOW) continue;
      windows++;
      const dx=Number(x===b.x)-Number(x===b.x+b.w-1);
      const dy=Number(y===b.y)-Number(y===b.y+b.h-1);
      if(Math.abs(dx)+Math.abs(dy)!==1 || !W.isSolid(x,y)) throw Error(`Bad window ${si}/${x},${y}`);
      o.broken=true; W.refresh(x,y);
      for(const sign of [-1,1]){
        let pos={x:x+.5-sign*dx,y:y+.5-sign*dy};
        for(let step=0;step<20;step++){
          pos=W.moveCircle(pos.x,pos.y,sign*dx*.1,sign*dy*.1,.27);
          if(pos.hitX||pos.hitY) throw Error(`Blocked window ${si}/${x},${y}`);
        }
      }
      delete o.broken; W.refresh(x,y);
    }
    if(!windows) noWin++;
  }
}
console.log('=== FINAL VERIFICATION ===');
console.log('Houses:', houses);
console.log('no kitchen:', noKitchen, '| solo:', solo);
console.log('blocked doors:', blockDoors, '| houses without windows:', noWin);
console.log('kitchen missing default:', missingDefault, '| bed in kitchen:', bedInKitchen, '| ward in kitchen:', wardInKitchen, '| crate in house:', crateInHouse);
console.log('TVs:', tv, '| visible:', vis, (vis/tv*100).toFixed(1)+'%', '| blocked:', tvb, '| in kitchen:', tvk);

const Fig = loadFigures().Fig;
const looks = [
  { legsId:'jeans', legsCol:[58,90,140], feetId:'casualshoes', feetCol:[42,42,46], bagId:'fannypack', bagCol:[138,122,90] },
  { legsId:'shorts', legsCol:[200,180,138], feetId:'boots', feetCol:[90,64,40], bagId:'backpack', bagCol:[92,106,70] },
  { legsId:'bare', feetId:null, bagId:null },
  { legsId:'trousers', feetId:'sneakers', bagId:null }
];
const poses = [
  { arms:'idleEmpty', legs:'idle', af:0, lf:0 },
  { arms:'walk', legs:'walk', af:0, lf:2 },
  { arms:'aim', legs:'idle', af:0, lf:0, held:'rifle', heldType:'gun' }
];
let figSprites=0, figBad=0;
for (const lk of looks) for (const pose of poses) {
  const spec = Fig.playerSpec(Object.assign({ skinCol:[214,166,128], hairCol:[70,46,28], bodyId:'tshirt', bodyCol:[90,154,106] }, lk));
  for (let k=0; k<Fig.NANG; k++) {
    try {
      const s = Fig.get(spec, k*Math.PI*2/Fig.NANG, pose);
      if (s && s.c && s.c.width >= 10 && s.c.height >= 10) figSprites++; else figBad++;
    } catch (e) { figBad++; }
  }
}
console.log('Figures:', figSprites, 'sprites | bad:', figBad, '| headings:', Fig.NANG);
if (figBad) process.exitCode = 1;

// Hairstyles: all five cuts must render under every hat and stay part of the sprite identity
// (so two characters in the same outfit never share a cached sprite across cuts). Unknown or
// missing values from old saves fall back to the default cut.
let hairSprites = 0, hairBad = 0;
const HAIR_CUTS = ['short', 'buzz', 'bob', 'long', 'ponytail'];
const HAIR_HATS = [null, 'cap', 'beanie', 'buckethat', 'surgicalcap', 'hardhat', 'helmet', 'milhelmet', 'santahat'];
const hairIds = new Map();
for (const style of HAIR_CUTS) for (const hat of HAIR_HATS) {
  const spec = Fig.playerSpec({ skinCol:[214,166,128], hairCol:[70,46,28], hairStyle: style, bodyId:'tshirt', bodyCol:[90,154,106], headId: hat, headCol: hat ? [80,80,80] : null });
  if (spec.hairStyle !== style) hairBad++;
  for (let k=0; k<Fig.NANG; k++) {
    try {
      const s = Fig.get(spec, k*Math.PI*2/Fig.NANG, { arms:'idleEmpty', legs:'idle', af:0, lf:0, face:true });
      if (s && s.c && s.c.width >= 10 && s.c.height >= 10) hairSprites++; else hairBad++;
    } catch (e) { hairBad++; }
  }
}
for (const style of HAIR_CUTS) {
  const id = Fig.playerSpec({ skinCol:[214,166,128], hairCol:[70,46,28], hairStyle: style }).id;
  if (hairIds.has(id)) hairBad++;
  hairIds.set(id, style);
}
if (Fig.playerSpec({ skinCol:[214,166,128], hairCol:[70,46,28] }).hairStyle !== 'short') hairBad++; // old save: no hairStyle
if (Fig.playerSpec({ skinCol:[214,166,128], hairCol:[70,46,28], hairStyle: 'mohawk' }).hairStyle !== 'short') hairBad++;
if (hairIds.get(Fig.playerSpec({ skinCol:[214,166,128], hairCol:[70,46,28] }).id) !== 'short') hairBad++;
console.log('Hairstyles:', hairSprites, 'sprites | bad:', hairBad, '| cuts:', HAIR_CUTS.length, '| hats:', HAIR_HATS.length - 1);
if (hairBad) process.exitCode = 1;

const zTypes = ['walker', 'runner', 'worker', 'nurse', 'doctor', 'police', 'military',
  'priestBrut', 'patientBrut', 'policeBrute', 'militaryBrute', 'prisonerBrute', 'brute', 'crawler'];
const zPose = { arms: 'zwalk', af: 2, legs: 'zwalk', lf: 2 };
let zSprites = 0, zBad = 0;
for (const type of zTypes) for (let k = 0; k < Fig.NANG; k++) {
  try {
    const s = Fig.get(Fig.zombieSpec(1000 + k, type), k * Math.PI * 2 / Fig.NANG, zPose);
    if (s && s.c && s.c.width >= 10 && s.c.height >= 10) zSprites++; else zBad++;
  } catch (e) { zBad++; }
}
console.log('Zombies:', zSprites, 'sprites | bad:', zBad, '| types:', zTypes.length);
if (zBad) process.exitCode = 1;

// An empty map isolates the senses and migrations from random town geometry.
{
  const assert = require('node:assert/strict');
  const { World: W, Gen, Population: pop, Ents: E, O } = load(true);
  W.init(42);
  Gen.centers = [16, 52, 88, 124, 160, 196];
  const p = { x: 20.5, y: 20.5 };
  const s = { worldMode: 'living', hour: 12, player: p, zombies: [], noiseEvents: [], cars: [] };
  pop.init(s, { timers: { limit: 50 }, residents: [] });
  const z = E.spawnZombie(s, 100.5, 80.5, 'walker');
  E.noise(s, 120.5, 80.5, 19);
  assert.equal(z.state, 'idle');
  s.hour = 23;
  E.noise(s, 120.5, 80.5, 19);
  for (let i = 0; i < 20; i++) E.updateZombies(s, .05);
  assert.ok(z.x > 100.5 && z.state === 'investigate', 'distant sound attracts offscreen zombies away from player');
  const watcher = E.spawnZombie(s, 25.5, 20.5, 'walker');
  watcher.ang = Math.PI; watcher.sleeper = false; s.actT = 0;
  E.updateZombies(s, .05);
  assert.equal(watcher.state, 'chase');
  W.setObj(22, 20, { t: O.WALL });
  p.x = 17.5;
  E.updateZombies(s, .05);
  assert.equal(watcher.state, 'investigate');
  assert.equal(watcher.tx, 20.5, 'blocked sight retains the last sighting, not the current position');
  s.population.entryT = 0;
  pop.update(s, .05, 1);
  assert.ok(s.zombies.length > 2);
  for (const m of s.zombies.slice(2)) {
    assert.ok(Math.hypot(m.x - p.x, m.y - p.y) >= 75);
    assert.equal(m.state, 'migrate');
  }
  z.dead = true; z.state = 'dead'; z.searched = true;
  const restored = { zombies: [] };
  pop.init(restored, JSON.parse(JSON.stringify(pop.save(s))));
  assert.equal(restored.zombies.length, s.zombies.length);
  assert.ok(restored.zombies[0].dead && restored.zombies[0].searched);
  assert.equal(restored.zombies[2].route.pace, s.zombies[2].route.pace);
  assert.equal(restored.population.entryT, s.population.entryT);
  console.log('Living Dead World: hearing, line of sight, migration and save/load passed');
}

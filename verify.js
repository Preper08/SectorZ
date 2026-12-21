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
function load() {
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
      const d=[[-1,0],[0,-1],[1,0],[0,1]][f];
      for(let s=1;s<=2;s++){const o=W.getObj(p.x+d[0]*s,p.y+d[1]*s);if(o&&!DSZ.OBJDEF[o.t].wall){tvb++;break;}}
    }
  }
}
console.log('=== FINAL VERIFICATION ===');
console.log('Houses:', houses);
console.log('no kitchen:', noKitchen, '| solo:', solo);
console.log('blocked doors:', blockDoors, '| rooms without window:', noWin);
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
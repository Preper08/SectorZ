/* Dead SectorZ — isometric renderer: baked ground chunks, depth-sorted sprites, roof/wall cutaway,
   sun & lamp shadows, ray-cast dynamic lighting at reduced resolution, vision mask, post FX. */
(function () {
  'use strict';
  const DSZ = window.DSZ, U = DSZ.U, C = DSZ.C, W = DSZ.World, O = DSZ.O, D = DSZ.OBJDEF, G = DSZ.G;
  const R = DSZ.Render = { zoom: 1, VW: 0, VH: 0, DW: 0, DH: 0, scale: 1, stats: { items: 0, lights: 0, chunks: 0 } };
  const CH = C.CH, ZU = 39.2, SC = 45.25;
  let cv, ctx, lm, lctx, LW = 0, LH = 0, tmp, tctx;
  let camIx = 0, camIy = 0, zoom = 1, T = 0;
  // Distance past which micro-detail (shadows, decorative props, drops) is skipped when zoomed
  // out. At that zoom a 30px prop becomes a few pixels, so the draw calls are pure overhead.
  let lodFar = Infinity;
  let displayFilter = '';
  const chunks = new Map();
  let roofStrips = new WeakMap(), roofFrame = 0, roofBakeBudget = 0;
  const houseRoofs = [];
  let bakeBudget = 3;
  const order = [], pool = [];
  const visibleZombies = [];
  let crowd = false;
  let np = 0;
  // cached radial vignette for the infection overlay (rebuilt only on resize)
  let infVig = null, infVigKey = '';

  // ---------------------------------------------------------------- setup
  R.init = function (canvas) {
    cv = canvas; ctx = cv.getContext('2d', { alpha: false });
    [lm, lctx] = U.canvas2d(8, 8); [tmp, tctx] = U.canvas2d(640, 480);
    R.resize();
    makeFx();
  };
  R.resize = function () {
    // DW/DH is the logical viewport in CSS pixels; VW/VH is the internal pixel buffer. Keeping
    // them separate makes render scale a pure quality knob - lowering it must NOT narrow the
    // field of view (which used to zoom the camera back in and undo the player's zoom-out).
    R.DW = Math.max(320, Math.floor(window.innerWidth)); R.DH = Math.max(240, Math.floor(window.innerHeight));
    const s = R.scale, w = Math.max(320, Math.floor(R.DW * s)), h = Math.max(240, Math.floor(R.DH * s));
    cv.width = w; cv.height = h; R.VW = w; R.VH = h;
    cv.style.width = '100%'; cv.style.height = '100%';
    const ls = DSZ.settings.lightRes;
    LW = Math.ceil(w * ls); LH = Math.ceil(h * ls); lm.width = LW; lm.height = LH;
    R.vig = null; R.grainBig = null;
    // low-res vignette baked into the lightmap (same look, no extra full-screen pass)
    const [vc, vx] = U.canvas2d(LW, LH);
    const vg = vx.createRadialGradient(LW / 2, LH / 2, LH * 0.3, LW / 2, LH / 2, LW * 0.62);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(0.65, 'rgba(0,0,0,0.28)'); vg.addColorStop(1, 'rgba(0,0,0,0.78)');
    vx.fillStyle = vg; vx.fillRect(0, 0, LW, LH); R.vigL = vc;
  };
  R.setScale = function (s) { R.scale = s; R.resize(); };

  let grain, tufts = [], roofTiles = {}, sprites = {};
  function makeFx() {
    [grain] = U.canvas2d(128, 128); const gx = grain.getContext('2d'), id = gx.createImageData(128, 128);
    for (let i = 0; i < id.data.length; i += 4) { const v = 128 + (Math.random() - 0.5) * 200; id.data[i] = id.data[i + 1] = id.data[i + 2] = v; id.data[i + 3] = 255; }
    gx.putImageData(id, 0, 0);
    // grass tufts
    for (let k = 0; k < 6; k++) {
      const [c, x] = U.canvas2d(24, 18), r = U.mulberry32(k * 77 + 1);
      for (let i = 0; i < 16; i++) { const px = 4 + r() * 16, l = 5 + r() * 9, a = -Math.PI / 2 + (r() - 0.5) * 0.9; x.strokeStyle = r() < 0.5 ? 'rgba(' + (70 + r() * 30 | 0) + ',' + (110 + r() * 40 | 0) + ',50,0.9)' : 'rgba(30,50,24,0.8)'; x.lineWidth = 1.1; x.beginPath(); x.moveTo(px, 17); x.quadraticCurveTo(px + Math.cos(a) * l * 0.4, 17 + Math.sin(a) * l * 0.5, px + Math.cos(a) * l, 17 + Math.sin(a) * l); x.stroke(); }
      tufts.push(c);
    }
    // soft round sprites
    const mk = (n, stops) => { const [c, x] = U.canvas2d(n, n), g = x.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2); for (const s of stops) g.addColorStop(s[0], s[1]); x.fillStyle = g; x.fillRect(0, 0, n, n); return c; };
    sprites.smoke = mk(64, [[0, 'rgba(180,180,180,0.55)'], [0.5, 'rgba(140,140,140,0.25)'], [1, 'rgba(120,120,120,0)']]);
    sprites.glow = mk(64, [[0, 'rgba(255,255,255,0.9)'], [0.25, 'rgba(255,255,255,0.35)'], [1, 'rgba(255,255,255,0)']]);
    for (const [name,rgb] of [['stop','255,28,12'],['blue','32,101,255'],['beam','255,240,191']]) {
      sprites[name] = mk(64,[[0,`rgba(${rgb},1)`],[.22,`rgba(${rgb},.55)`],[1,`rgba(${rgb},0)`]]);
    }
    sprites.fire = mk(64, [[0, 'rgba(255,240,180,0.95)'], [0.3, 'rgba(255,150,40,0.7)'], [0.7, 'rgba(200,50,10,0.25)'], [1, 'rgba(120,20,0,0)']]);
    sprites.flare = mk(128, [[0, 'rgba(255,255,255,1)'], [0.12, 'rgba(255,255,255,0.55)'], [0.4, 'rgba(255,255,255,0.12)'], [1, 'rgba(255,255,255,0)']]);
    sprites.blood = mk(32, [[0, 'rgba(120,6,6,0.95)'], [0.6, 'rgba(90,4,4,0.6)'], [1, 'rgba(70,0,0,0)']]);
    sprites.contact = mk(32, [[0, 'rgba(4,6,14,.62)'], [.58, 'rgba(4,6,14,.36)'], [1, 'rgba(4,6,14,0)']]);
  }
  const lightCache = {};
  function lightSprite(col) {
    const k = (col[0] >> 3) + ',' + (col[1] >> 3) + ',' + (col[2] >> 3); let s = lightCache[k]; if (s) return s;
    const [c, x] = U.canvas2d(128, 128), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    const rr = col[0] | 0, gg = col[1] | 0, bb = col[2] | 0;
    g.addColorStop(0, 'rgba(' + rr + ',' + gg + ',' + bb + ',1)'); g.addColorStop(0.18, 'rgba(' + rr + ',' + gg + ',' + bb + ',0.78)');
    g.addColorStop(0.45, 'rgba(' + rr + ',' + gg + ',' + bb + ',0.34)'); g.addColorStop(0.75, 'rgba(' + rr + ',' + gg + ',' + bb + ',0.09)'); g.addColorStop(1, 'rgba(' + rr + ',' + gg + ',' + bb + ',0)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128); lightCache[k] = c; return c;
  }
  const silCache = new WeakMap();
  function sil(spr) {
    let s = silCache.get(spr.c); if (s) return s;
    const [c, x] = U.canvas2d(spr.c.width, spr.c.height); x.drawImage(spr.c, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height);
    silCache.set(spr.c, c); return c;
  }
  const whiteCache = new WeakMap(), zombieSilCache = new WeakMap();
  function whiteSil(spr) { return tintedSil(spr,whiteCache,'#fff'); }
  function tintedSil(spr,cache,color) {
    let s = cache.get(spr.c); if (s) return s;
    const [c, x] = U.canvas2d(spr.c.width, spr.c.height); x.drawImage(spr.c, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = color; x.fillRect(0, 0, c.width, c.height);
    cache.set(spr.c, c); return c;
  }

  // ---------------------------------------------------------------- time of day
  const AMB = [[0, [18, 22, 48]], [4.5, [20, 26, 54]], [6, [150, 104, 98]], [8, [226, 214, 204]], [12, [255, 252, 244]], [16, [246, 232, 208]], [18, [255, 156, 92]], [19.6, [88, 60, 100]], [21, [26, 28, 58]], [24, [18, 22, 48]]];
  R.ambient = function (h) {
    for (let i = 0; i < AMB.length - 1; i++) {
      const a = AMB[i], b = AMB[i + 1];
      if (h >= a[0] && h <= b[0]) { const t = (h - a[0]) / (b[0] - a[0]); return [U.lerp(a[1][0], b[1][0], t), U.lerp(a[1][1], b[1][1], t), U.lerp(a[1][2], b[1][2], t)]; }
    }
    return AMB[0][1];
  };
  R.daylight = function (h) { const a = R.ambient(h); return U.clamp((a[0] + a[1] + a[2]) / 3 / 235, 0, 1); };
  // Display-only exposure. The world is already lit and graded before this filter runs, so the
  // brightness setting cannot change ambient values, light radii, the vision mask or gameplay.
  // Daytime gets the full adjustment; night gets a quarter so the dark hours stay dark. The
  // rounded gain is cached because dl changes every frame, while the CSS value only needs to
  // change when the rounded percentage does.
  // Display-only exposure plus the fading impaired (drunk) hue shift, combined in one filter
  // so the brightness setting is never clobbered by the impairment effect (or vice versa).
  function applyDisplayFilter(S, dl) {
    const b = DSZ.settings.brightness / 100;
    const gain = b === 1 ? 1 : Math.round((1 + (b - 1) * (0.25 + 0.75 * dl)) * 100) / 100;
    const parts = [];
    if (gain !== 1) parts.push('brightness(' + gain + ')');
    const p = S && S.player;
    if (p && p.impaired && p.impairTimer > 0) {
      const pct = U.clamp(p.impairTimer / 8, 0, 1);
      parts.push('hue-rotate(' + Math.round(100 + pct * 30) + 'deg)');
    }
    const f = parts.length ? parts.join(' ') : 'none';
    if (f === displayFilter) return;
    displayFilter = f;
    cv.style.filter = f;
  }
  function sunShadow(S) {
    const h = S.hour, dl = R.daylight(h), tt = U.clamp((h - 5.5) / 13, 0, 1);
    let a, f, str;
    if (h > 5.5 && h < 18.5) { a = Math.PI / 4 + (h - 12) * 0.19 + 0.2; const alt = (8 + 54 * Math.sin(Math.PI * tt)) * Math.PI / 180; f = Math.min(5, 1 / Math.tan(alt)); str = 0.14 + 0.3 * dl; }
    else { a = 2.7; f = 1.4; str = 0.12; }
    // Diffuse sky light reduces the contrast of directional shadows.
    const cloud = Math.max(S.weather.rain, S.weather.snow || 0);
    const horizon = U.clamp(Math.min(h-5.5,18.5-h)/.85,0,1);
    str = (.12 + (str-.12)*horizon) * (1-.68*cloud);
    f = 1.4+(f-1.4)*horizon;
    const dx = U.lerp(Math.cos(2.7), Math.cos(a), horizon);
    const dy = U.lerp(Math.sin(2.7), Math.sin(a), horizon);
    return { dx, dy, sx: (dx - dy) * 32 / ZU * f, sy: (dx + dy) * 16 / ZU * f, str, dl };
  }

  // ---------------------------------------------------------------- ground chunks
  // Small stamps are generated once in tile space, then flattened into the
  // ground cache. World coordinates choose the variants, never the game RNG.
  const groundStamps = new Map();
  function stamp(kind, variant) {
    const key = kind + variant;
    if (groundStamps.has(key)) return groundStamps.get(key);
    const [c, x] = U.canvas2d(64, 64), rand = U.mulberry32(751 + variant * 113);
    if (kind === 'cover') {
      for (const [radius, color] of [[23,'#242325'],[21,'#858076'],[19,'#373739'],[16,'#514e48']]) {
        x.fillStyle = color; x.beginPath(); x.arc(32,32,radius,0,Math.PI*2); x.fill();
      }
      x.translate(32,32); x.rotate(.35 + variant);
      for (let i = -12; i <= 12; i += 5) {
        const w = Math.sqrt(222 - i*i);
        x.fillStyle = '#292a2b'; x.fillRect(-w,i,w*2,2);
        x.fillStyle = '#79756b'; x.fillRect(-w,i+2,w*2,1);
      }
      for (const i of [-18,15]) { x.fillStyle = '#191b1d'; x.fillRect(i,-2,3,5); }
    } else if (kind === 'verge' || kind === 'soil') {
      const soil=kind==='soil';
      const g=x.createLinearGradient(0,0,0,23);
      g.addColorStop(0,soil?'#735433b0':'#485026af'); g.addColorStop(1,'#48351a00');
      x.fillStyle=g; x.fillRect(0,0,64,23);
      for (let i=0;i<55;i++) {
        const u=rand()*64,v=rand()**2*20;
        x.fillStyle=['#796042aa','#38452699','#9a905b88','#586b37bb'][i%4];
        x.fillRect(u,v,1+rand()*5,1+rand()*3);
      }
    } else if (kind === 'weeds') {
      let a=8+rand()*17,b=7;
      x.lineWidth=2; x.strokeStyle='#24261fba';
      for (let i=0;i<7;i++) {
        x.beginPath(); x.moveTo(a,b);
        a+=rand()*11-2; b+=5+rand()*3; x.lineTo(a,b); x.stroke();
        for (let j=0;j<4;j++) {
          x.fillStyle=['#344423','#78874a','#929558','#536733'][j];
          x.beginPath(); x.ellipse(a+rand()*6-3,b,1.7,3+rand()*4,rand()*3,0,7); x.fill();
        }
      }
    } else if (kind === 'log') {
      x.translate(32,32); x.rotate(variant*.76);
      x.fillStyle='#18170f77'; x.fillRect(-28,-4,57,17);
      x.fillStyle='#463321'; x.fillRect(-28,-8,55,16); x.fillRect(-8,-20,5,16);
      for (let i=0;i<22;i++) {
        x.fillStyle=['#926c48','#5b462f','#2f251c','#68703b'][i%4];
        x.fillRect(rand()*35-26,rand()*14-8,5+rand()*14,2);
      }
      for (const [radius,color] of [[8,'#33241b'],[6,'#b68c5c'],[4,'#805c3b'],[2,'#bf9865']]) {
        x.fillStyle=color; x.beginPath(); x.ellipse(26,0,radius*.57,radius,0,0,7); x.fill();
      }
    } else if (kind === 'drain') {
      x.fillStyle = '#383633'; x.fillRect(11,2,42,21);
      x.fillStyle = '#8b8576'; x.fillRect(12,3,40,18);
      x.fillStyle = '#242628'; x.fillRect(14,5,36,14);
      x.fillStyle = '#5c5851';
      for (let i = 16; i < 50; i += 5) x.fillRect(i,5,2,14);
    } else {
      const meadow = kind === 'meadow', paper = kind === 'paper';
      const colors = meadow ? ['#94a35a','#546632','#b1a561','#344825'] : ['#a26a36','#85522c','#bc8f49','#665031'];
      const cx = 18 + rand()*28, cy = 18 + rand()*28;
      const g = x.createRadialGradient(cx,cy,0,cx,cy,28);
      g.addColorStop(0, meadow ? '#25371785' : '#261e1555'); g.addColorStop(1,'#30251900');
      x.fillStyle = g; x.fillRect(0,0,64,64);
      for (let i = 0; i < (paper ? 4 : 22); i++) {
        x.save(); x.translate(cx+(rand()-.5)*40,cy+(rand()-.5)*37); x.rotate(rand()*Math.PI);
        if (paper) {
          x.fillStyle = '#211f1a66'; x.fillRect(-4,-5,10,14);
          x.fillStyle = i === 1 ? '#a69575' : '#c6bda8'; x.fillRect(-5,-6,9,13);
          x.fillStyle = '#625f5566'; x.fillRect(-4,-4,7,3); x.fillRect(-4,1,6,1);
        } else {
          x.fillStyle = colors[(rand()*4)|0]; x.fillRect(-1,-1,3+rand()*5,2+rand()*2);
          if (meadow && i%4 === 0) { x.fillStyle = variant%2 ? '#e5c365' : '#ddd7b2'; x.fillRect(1,0,3,4); }
        }
        x.restore();
      }
    }
    groundStamps.set(key,c); return c;
  }
  const edges = [[0,-1],[1,0],[0,1],[-1,0]];
  function surfaceDetail(x, g, tx, ty, a, b) {
    const variant = (b * 8) | 0;
    const grass=g===G.GRASS || g===G.FOREST;
    if (grass || g===G.DIRT || g===G.SIDEWALK || g===G.ASPHALT || g===G.PARKING) {
      for (let i=0;i<4;i++) {
        const next=W.groundAt(tx+edges[i][0],ty+edges[i][1]);
        if (grass ? next!==G.DIRT : next!==G.GRASS && next!==G.FOREST) continue;
        x.save(); x.translate(32,32); x.rotate(i*Math.PI/2);
        x.drawImage(stamp(grass?'soil':'verge',variant),-32,-32); x.restore();
      }
    }
    if (g === G.SIDEWALK || g === G.ASPHALT) {
      const pavement = g === G.SIDEWALK;
      for (let i = 0; i < 4; i++) {
        const neighbor = W.groundAt(tx + edges[i][0], ty + edges[i][1]);
        if (neighbor !== (pavement ? G.ASPHALT : G.SIDEWALK)) continue;
        x.save(); x.translate(32,32); x.rotate(i * Math.PI / 2); x.translate(-32,-32);
        if (pavement) {
          x.fillStyle = '#38332eaa'; x.fillRect(0,0,64,9);
          x.fillStyle = '#ada591'; x.fillRect(1,1,62,6);
          x.fillStyle = '#ece0c677'; x.fillRect(1,1,62,2);
          if (a < .35) x.drawImage(stamp('leaves',variant), 0,-3,58,30);
        } else {
          x.fillStyle = '#1c1b1b66'; x.fillRect(0,0,64,6);
          x.fillStyle = '#201d1b33'; x.fillRect(0,6,64,10);
          if ((tx + ty) % 9 === 0) x.drawImage(stamp('drain',0),0,0);
        }
        x.restore();
      }
    }
    let kind;
    if (g===G.FOREST && a<.037 && !W.getObj(tx,ty)) kind='log';
    else if (g === G.GRASS && a < .17) kind = 'meadow';
    else if ((g === G.FOREST || g === G.DIRT) && a < .28) kind = 'leaves';
    else if (g === G.ASPHALT && tx % 12 === 3 && ty % 12 === 5) kind = 'cover';
    else if (g === G.SIDEWALK || g === G.PARKING || g === G.ASPHALT || g === G.CONCRETE) {
      if (a>.895 && a<.956 && (g!==G.ASPHALT || b<.23)) kind='weeds';
      else if (a > .956) kind = 'paper';
      else if (a < .08) kind = 'leaves';
    }
    if (kind) x.drawImage(stamp(kind,variant),0,0);
  }
  function chunkKey(cx, cy) { return cy * 1000 + cx; }
  // Half-resolution overlays live and expire with their ground chunks. Generate
  // only on wet days, and only allocate a canvas for chunks with paved tiles.
  function wetSurface(ch,cx,cy) {
    let x;
    for (let ty=cy*CH;ty<(cy+1)*CH;ty++) for (let tx=cx*CH;tx<(cx+1)*CH;tx++) {
      const g=W.groundAt(tx,ty);
      if ((g!==G.ASPHALT && g!==G.PARKING && g!==G.SIDEWALK && g!==G.CONCRETE) ||
          W.room[ty*C.W+tx]) continue;
      if (!x) {
        const [c,paint]=U.canvas2d(ch.c.width/2,ch.c.height/2);
        ch.wet=c; x=paint; x.scale(.5,.5);
      }
      const u=(tx-ty)*32-ch.ox, v=(tx+ty+1)*16-ch.oy;
      const seed=U.hash2(tx,ty,213);
      x.fillStyle=g===G.SIDEWALK ? '#17253a40' : '#0b182c58';
      x.beginPath(); x.moveTo(u,v-16); x.lineTo(u+32,v); x.lineTo(u,v+16); x.lineTo(u-32,v); x.fill();
      if (seed>(g===G.SIDEWALK ? .07 : .15)) continue;
      const r=U.mulberry32((seed*1e8)|0);
      const w=8+r()*15, h=3+r()*5, a=u+(r()-.5)*(25-w), b=v+(r()-.5)*(11-h);
      const sky=x.createLinearGradient(a,b-h,a,b+h);
      sky.addColorStop(0,'#1c2b38b8'); sky.addColorStop(.52,'#7392a584'); sky.addColorStop(1,'#b3c9d680');
      x.beginPath();
      for (let i=0;i<20;i++) {
        const t=i*Math.PI/10, d=.54+r()*.46;
        x.lineTo(a+w*d*Math.cos(t),b+h*d*Math.sin(t));
      }
      x.closePath(); x.fillStyle=sky; x.fill();
      x.lineWidth=1.4; x.strokeStyle='#17222e9c'; x.stroke();
      x.fillStyle='#cedfee88';
      for (let i=0;i<3;i++) x.fillRect(a-w*.55+r()*w*.65,b-2+i*2,w*(.18+r()*.42),1);
    }
    if (!x) ch.wet=null;
  }
  function chunkRect(cx, cy) {
    const x0 = cx * CH, y0 = cy * CH, pad = 6;
    return { ox: (x0 - (y0 + CH)) * 32 - pad, oy: (x0 + y0) * 16 - pad, w: CH * 64 + pad * 2, h: CH * 32 + pad * 2 + 4 };
  }
  const rugs = [];
  function rug(style) {
    if (rugs[style]) return rugs[style];
    const [c,x] = U.canvas2d(192,128);
    const [field,edge,thread] = [
      ['#914539','#47292c','#d2a872'], ['#476271','#23323e','#c5b790'],
      ['#627153','#343f34','#cfb77d'], ['#936c48','#523639','#edd3a2']
    ][style];
    x.fillStyle=thread;
    for (let y=6;y<124;y+=4) x.fillRect(1,y,190,2);
    x.fillStyle=field; x.fillRect(6,4,180,120);
    for (const i of [1,6,12,16]) {
      x.strokeStyle=i===6 ? edge : thread; x.lineWidth=i===6 ? 8 : 2;
      x.strokeRect(6+i,4+i,180-2*i,120-2*i);
    }
    for (let i=-2;i<=2;i++) {
      x.save(); x.translate(96+i*28,64); x.scale(1,1.35); x.rotate(Math.PI/4);
      const r=i===0 ? 21 : 8;
      x.fillStyle=edge; x.fillRect(-r,-r,r*2,r*2);
      x.strokeStyle=thread; x.strokeRect(2-r,2-r,r*2-4,r*2-4);
      x.fillStyle=thread; x.fillRect(-3,-3,6,6); x.restore();
    }
    x.fillStyle='#2e201931';
    for (let y=5;y<124;y+=3) x.fillRect(6,y,180,1);
    return rugs[style]=c;
  }
  const finishes={
    bath:{mat:'bath_ceramic',floor:G.TILE},
    bed:{mat:'plaster_sage',floor:G.WOOD},
    kitchen:{mat:'plaster_kitchen',floor:G.LINO},
    living:{mat:'plaster_cream',floor:G.WOOD}
  };
  function roomFinish(b,x,y) {
    // At a shell corner the visible return belongs to the nearest room.
    x=U.clamp(x,b.x+1,b.x+b.w-2);
    y=U.clamp(y,b.y+1,b.y+b.h-2);
    for (const r of b.finishes)
      if (x>=r.x0 && x<=r.x1 && y>=r.y0 && y<=r.y1) return finishes[r.type];
    return finishes.living;
  }
  function faceFinish(b,tx,ty,side) {
    const south=side==='L', x=tx+(south?0:1), y=ty+(south?1:0);
    // The thin partition covers the middle of the backing wall. Its visible
    // ends should carry the adjoining finishes, not a strip of default paint.
    if (W.getObj(x,y)?.partition && (south ? ty===b.y : tx===b.x)) {
      const a=roomFinish(b,x-(south?1:0),y-(south?0:1));
      const z=roomFinish(b,x+(south?1:0),y+(south?0:1));
      if (a!==z) return south ? a.mat+'|'+z.mat : z.mat+'|'+a.mat;
      return a.mat;
    }
    return roomFinish(b,x,y).mat;
  }
  // Extend floors under the recessed wall faces, meeting at the centre of
  // a partition or threshold. Bake the result with the terrain, not per frame.
  function finishedFloor(x,b,tx,ty,hs,hs2) {
    for (let i=b.finishes.length-1;i>=0;i--) {
      const r=b.finishes[i], enclosed=r.type!=='kitchen';
      const l=Math.max(0,r.x0-tx-(enclosed || r.x0===b.x+1 ? .5 : 0));
      const t=Math.max(0,r.y0-ty-.5);
      const right=Math.min(1,r.x1+1-tx+(enclosed || r.x1===b.x+b.w-2 ? .5 : 0));
      const bottom=Math.min(1,r.y1+1-ty+.5);
      if (right<=l || bottom<=t) continue;
      const info=DSZ.GINFO[finishes[r.type].floor], step=info.step;
      const sx=Math.floor(hs*192/step)*step, sy=Math.floor(hs2*192/step)*step;
      const u=l*64,v=t*64,w=(right-l)*64,h=(bottom-t)*64;
      if (r.type==='bed') continue;
      const bath=r.type==='bath';
      x.fillStyle=bath?'#69817e':'#615b50';
      x.fillRect(u-.4,v-.4,w+.8,h+.8);
      const size=bath?16:32;
      for (let a=u;a<u+w;a+=size) for (let d=v;d<v+h;d+=size) {
        const n=U.hash2(tx*64+a,ty*64+d,43);
        x.fillStyle=bath ? (n<.45?'#aabdb7':'#bdcbc1') : (n<.35?'#a69b86':'#b1a58f');
        x.fillRect(a+.6,d+.6,size-1.2,size-1.2);
        x.fillStyle='#fff9da3d'; x.fillRect(a+1,d+1,size-2,1);
      }
      x.globalAlpha=.13;
      x.drawImage(DSZ.Tex.ground[info.tex],sx+u,sy+v,w,h,u,v,w,h);
      x.globalAlpha=1;
    }
  }
  function livingRug(b) {
    const couch=b.props.find(o=>o.t===O.COUCH);
    let best=null, score=Infinity;
    for (const [w,h] of [[3,2],[2,3],[2,2]]) {
      for (let y=b.y+1;y+h<b.y+b.h;y++) for (let x=b.x+1;x+w<b.x+b.w;x++) {
        let cost=6-w*h+Math.abs(x+w/2-(couch?.x??b.x+b.w/2))+Math.abs(y+h/2-(couch?.y??b.y+b.h/2));
        for (let v=y;v<y+h;v++) for (let u=x;u<x+w;u++) {
          const o=W.getObj(u,v);
          if (roomFinish(b,u,v)!==finishes.living || o && D[o.t].wall) cost=Infinity;
          else if (o && o!==couch) cost+=2;
        }
        if (cost<score) { best={x,y,w,h}; score=cost; }
      }
    }
    return best;
  }
  // Sample the same rug across chunk boundaries, beneath shadows and furniture.
  function houseFloor(x,b,tx,ty,seed) {
    if (b.finishes) {
      if (b.rug===undefined) b.rug=livingRug(b);
      const r=b.rug;
      if (r && tx>=r.x && tx<r.x+r.w && ty>=r.y && ty<r.y+r.h) {
        const w=192/r.w,h=128/r.h;
        x.drawImage(rug(b.id&3),(tx-r.x)*w,(ty-r.y)*h,w,h,0,0,64,64);
      }
      const o=W.getObj(tx,ty);
      if (o && !D[o.t].wall) {
        const dx=32+(o.fit?.x||0)*64,dy=32+(o.fit?.y||0)*64;
        const shade=x.createRadialGradient(dx,dy,4,dx,dy,48);
        shade.addColorStop(0,'#1c130fc0'); shade.addColorStop(1,'#21160e00');
        x.fillStyle=shade; x.fillRect(0,0,64,64);
      }
      return;
    }
    for (const r of b.rooms) {
      if (r.type!=='living' && r.type!=='bed') continue;
      const vertical=r.y1-r.y0>r.x1-r.x0;
      const w=vertical?2:3, h=vertical?3:2;
      if (r.x1-r.x0+1<w || r.y1-r.y0+1<h) continue;
      const u=tx-Math.floor((r.x0+r.x1+1-w)/2), v=ty-Math.floor((r.y0+r.y1+1-h)/2);
      if (u<0 || v<0 || u>=w || v>=h) continue;
      x.save();
      if (vertical) x.transform(0,1,1,0,0,0);
      x.drawImage(rug(b.id&3),(vertical?v:u)*64,(vertical?u:v)*64,64,64,0,0,64,64);
      x.restore();
    }
    if (seed<.075 && !W.getObj(tx,ty)) {
      x.save(); x.translate(32,32); x.rotate(seed*43);
      for (let i=0;i<2;i++) {
        x.fillStyle='#281e1677'; x.fillRect(-8,-9,16,22);
        x.fillStyle='#cec2a6'; x.fillRect(-8,-10,16,21);
        x.fillStyle='#766954'; for (let j=0;j<4;j++) x.fillRect(-6,-7+j*4,11-j,1.4);
        x.translate(12,5); x.rotate(-.8);
      }
      x.restore();
    }
  }
  function bakeChunk(cx, cy) {
    const x0 = cx * CH, y0 = cy * CH, pad = 6;
    const ox = (x0 - (y0 + CH)) * 32 - pad, oy = (x0 + y0) * 16 - pad;
    const w = CH * 64 + pad * 2, h = CH * 32 + pad * 2 + 4;
    const [c, x] = U.canvas2d(w, h);
    for (let ty = y0; ty < y0 + CH; ty++) for (let tx = x0; tx < x0 + CH; tx++) {
      const house = W.inb(tx,ty) && W.blds[W.room[ty*C.W+tx]];
      const g = house?.finishes ? G.WOOD : W.groundAt(tx, ty), info = DSZ.GINFO[g], tex = DSZ.Tex.ground[info.tex];
      const hs = U.hash2(tx, ty, 5), hs2 = U.hash2(tx, ty, 9);
      const sx = Math.floor(hs * (256 - 64) / info.step) * info.step, sy = Math.floor(hs2 * (256 - 64) / info.step) * info.step;
      x.setTransform(0.5, 0.25, -0.5, 0.25, (tx - ty) * 32 - ox, (tx + ty) * 16 - oy);
      x.drawImage(tex, sx, sy, 64, 64, -0.35, -0.35, 64.7, 64.7);
      surfaceDetail(x, g, tx, ty, U.hash2(tx,ty,127), hs2);
      if (house?.finishes) {
        x.fillStyle='#b7844c42'; x.fillRect(0,0,64,64);
        finishedFloor(x,house,tx,ty,hs,hs2);
      }
      if (house?.kind==='house') houseFloor(x,house,tx,ty,hs);
      // per-tile tint variance
      x.setTransform(1, 0, 0, 1, (tx - ty) * 32 - ox, (tx + ty) * 16 - oy);
      const v = (U.hash2(tx, ty, 21) - 0.5);
      x.fillStyle = v < 0 ? 'rgba(0,0,0,' + (-v * 0.2) + ')' : 'rgba(255,255,255,' + (v * 0.06) + ')';
      x.beginPath(); x.moveTo(0, -0.3); x.lineTo(32.4, 16); x.lineTo(0, 32.3); x.lineTo(-32.4, 16); x.fill();
      // tufts / litter
      if (g === G.GRASS || g === G.FOREST) {
        const n = g === G.FOREST ? 2 : 1 + (hs2 < 0.4 ? 1 : 0);
        for (let i = 0; i < n; i++) {
          const u = U.hash2(tx, ty, 30 + i), vv = U.hash2(tx, ty, 40 + i), k = (U.hash2(tx, ty, 50 + i) * 6) | 0;
          const px = (u - vv) * 28, py = (u + vv) * 14 + 2;
          x.globalAlpha = 0.9; x.drawImage(tufts[k], px - 12, py - 16);
        }
        x.globalAlpha = 1;
      }
    }
    // road paint
    const marks = DSZ.Gen.marks.get(cy * 1000 + cx);
    if (marks) {
      x.setTransform(32, 16, -32, 16, -ox, -oy);
      for (const m of marks) {
        const a = m.a * (0.75 + U.hash2((m.x * 10) | 0, (m.y * 10) | 0, 3) * 0.25);
        x.globalAlpha = a; x.fillStyle = m.col; x.fillRect(m.x, m.y, m.w, m.h);
        if (m.w > .4 && m.h > .4) {
          // Broken flecks on the broad crosswalk stripes.
          const rand = U.mulberry32((m.x * 100 | 0) * 317 + (m.y * 100 | 0));
          x.fillStyle = '#38353688';
          for (let i = 0; i < 18; i++) x.fillRect(m.x + rand() * (m.w-.1), m.y + rand() * (m.h-.1), .025 + rand()*.07, .025 + rand()*.07);
        }
      }
      x.globalAlpha = 1;
    }
    DSZ.Aftermath.bake(x,cx,cy,ox,oy);
    // contact shadow under walls / big props
    x.setTransform(32, 16, -32, 16, -ox, -oy);
    for (let ty = y0; ty < y0 + CH; ty++) for (let tx = x0; tx < x0 + CH; tx++) {
      const o = W.getObj(tx, ty), od = o && D[o.t];
      if (od && (od.wall || od.tall === undefined && od.h > 60 && !od.thin)) {
        for (const [nx, ny, ex, ey, ew, eh] of [[1, 0, tx + 1, ty, 0.5, 1], [0, 1, tx, ty + 1, 1, 0.5]]) {
          const n = W.getObj(tx + nx, ty + ny); if (n && D[n.t].wall) continue;
          const g = x.createLinearGradient(ex, ey, ex + (nx ? 0.55 : 0), ey + (ny ? 0.55 : 0)); g.addColorStop(0, 'rgba(0,0,0,0.5)'); g.addColorStop(1, 'rgba(0,0,0,0)');
          x.fillStyle = g; x.fillRect(ex, ey, nx ? 0.55 : 1, ny ? 0.55 : 1);
        }
      }
    }
    x.setTransform(1, 0, 0, 1, 0, 0);
    return { c, ox, oy, t: T };
  }
  R.dirtyAt = function (tx, ty) {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) chunks.delete(chunkKey(Math.floor((tx + dx) / CH), Math.floor((ty + dy) / CH)));
  };
  R.dirtyAll = function () { chunks.clear(); roofStrips = new WeakMap(); DSZ.HouseRoofs?.clear(); snowPatch = null; };

  // ---------------------------------------------------------------- helpers
  const iso = (wx, wy) => [(wx - wy) * 32, (wx + wy) * 16];
  // world-iso px -> internal canvas px. Includes the render scale so the FOV stays constant.
  const zsx = () => zoom * R.VW / (R.DW || R.VW), zsy = () => zoom * R.VH / (R.DH || R.VH);
  R.toScreen = function (wx, wy, z) { const i = iso(wx, wy); return [(i[0] - camIx) * zsx() + R.VW / 2, (i[1] - (z || 0) * ZU - camIy) * zsy() + R.VH / 2]; };
  R.toScreenCss = function (wx, wy, z) { const p = R.toScreen(wx, wy, z); const k = cv.clientWidth / R.VW; return [p[0] * k, p[1] * k]; };
  R.screenToWorld = function (sx, sy) { // sx, sy in CSS px
    const k = R.VW / (cv.clientWidth || R.VW), px = sx * k, py = sy * k;
    const ix = (px - R.VW / 2) / zsx() + camIx, iy = (py - R.VH / 2) / zsy() + camIy;
    return U.fromIso(ix, iy);
  };
  function pushItem(k, t, a, b, c) { let it = pool[np]; if (!it) it = pool[np] = {}; np++; it.k = k; it.t = t; it.a = a; it.b = b; it.c = c; order.push(it); }

  // ---------------------------------------------------------------- frame
  R.frame = function (S, dt) {
    roofFrame++; roofBakeBudget = 4;
    tvGlowN = 0;
    R.stats.roofTiles = 0; R.stats.roofDraws = 0; R.stats.wallDraws = 0;
    T = S.time; zoom = S.cam.zoom * (R.zoomBoost || 1);
    lodFar = zoom < 0.8 ? 13 : Infinity;
    const shake = S.cam.shake || 0, sxk = shake ? (Math.random() - 0.5) * shake * 6 : 0, syk = shake ? (Math.random() - 0.5) * shake * 6 : 0;
    // Impaired (drunk) visual effect: extra shake + green tint
    let impShake = 0, impTint = 0;
    if (S.player.impaired && S.player.impairTimer > 0) {
      const pct = S.player.impairTimer / 8; // 8s total duration
      impShake = (1 - pct) * 2; // starts strong, fades
      impTint = pct * 0.3; // subtle green tint
    }
    const shakeTotal = shake + impShake;
    const sxk2 = shakeTotal ? (Math.random() - 0.5) * shakeTotal * 6 : 0, syk2 = shakeTotal ? (Math.random() - 0.5) * shakeTotal * 6 : 0;
    const ci = iso(S.cam.x, S.cam.y); camIx = ci[0] + sxk + sxk2; camIy = ci[1] + syk + syk2;
    const VW = R.VW, VH = R.VH, DW = R.DW, DH = R.DH, sx = zsx(), sy = zsy();
    // exact screen-space culling bounds (iso pixels), derived from the LOGICAL viewport
    const iz = 1 / zoom;
    const svx0 = camIx - DW / 2 * iz, svx1 = camIx + DW / 2 * iz;
    const svy0 = camIy - DH / 2 * iz, svy1 = camIy + DH / 2 * iz;
    const MX = 160, MT = 280, MB = 60;
    const amb = R.ambient(S.hour), sun = sunShadow(S), dl = sun.dl, p = S.player;
    applyDisplayFilter(S, dl);
    const pb = W.buildingAt(Math.floor(p.x), Math.floor(p.y));
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#07080a'; ctx.fillRect(0, 0, VW, VH);
    ctx.setTransform(sx, 0, 0, sy, VW / 2 - camIx * sx, VH / 2 - camIy * sy);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'low';
    // view bounds (iso space)
    const vx0 = camIx - DW / 2 / zoom - 80, vx1 = camIx + DW / 2 / zoom + 80, vy0 = camIy - DH / 2 / zoom - 40, vy1 = camIy + DH / 2 / zoom + 240;
    // world bbox
    const cs = [U.fromIso(vx0, vy0), U.fromIso(vx1, vy0), U.fromIso(vx0, vy1), U.fromIso(vx1, vy1)];
    let tx0 = 1e9, ty0 = 1e9, tx1 = -1e9, ty1 = -1e9; for (const c of cs) { tx0 = Math.min(tx0, c[0]); tx1 = Math.max(tx1, c[0]); ty0 = Math.min(ty0, c[1]); ty1 = Math.max(ty1, c[1]); }
    tx0 = Math.max(0, Math.floor(tx0) - 2); ty0 = Math.max(0, Math.floor(ty0) - 2); tx1 = Math.min(C.W - 1, Math.ceil(tx1) + 2); ty1 = Math.min(C.H - 1, Math.ceil(ty1) + 2);
    R.view = { tx0, ty0, tx1, ty1 };
    // ---- ground chunks
    const wet = Math.max(S.weather.wetRoad || 0,S.weather.rain*.48) *
      (1-U.clamp((S.snowCover || 0)*1.5,0,1));
    DSZ.Aftermath.prepare();
    const scenery = DSZ.Aftermath.props;
    bakeBudget = 3; let drawn = 0, preload = null, nearest = Infinity;
    for (let cy = Math.floor(ty0 / CH); cy <= Math.floor(ty1 / CH); cy++) for (let cx = Math.floor(tx0 / CH); cx <= Math.floor(tx1 / CH); cx++) {
      if (cx < 0 || cy < 0 || cx * CH >= C.W || cy * CH >= C.H) continue;
      const rc = chunkRect(cx, cy);
      const csx = (rc.ox - camIx) * sx + VW / 2, csy = (rc.oy - camIy) * sy + VH / 2;
      const cw = rc.w * sx, chh = rc.h * sy;
      const onScreen = !(csx >= VW || csx + cw <= 0 || csy >= VH || csy + chh <= 0);
      // only bake chunks that are on (or just outside) the screen - no wasted bakes far off-view
      const near = !(csx >= VW + 260 || csx + cw <= -260 || csy >= VH + 260 || csy + chh <= -260);
      if (!onScreen && !near) continue;
      const k = chunkKey(cx, cy); let ch = chunks.get(k);
      if (!ch) {
        if (bakeBudget <= 0) continue;
        if (!onScreen) {
          // Give missing visible ground priority over speculative edge loads.
          const d = Math.max(-csx - cw, csx - VW, -csy - chh, csy - VH);
          if (d < nearest) { nearest = d; preload = {cx, cy, k}; }
          continue;
        }
        bakeBudget--; ch = bakeChunk(cx, cy); chunks.set(k, ch);
      }
      if (!onScreen) continue;
      chunks.delete(k); chunks.set(k, ch);
      // draw only the part of the chunk that is actually inside the viewport
      const ix0 = ch.ox > svx0 ? ch.ox : svx0, iy0 = ch.oy > svy0 ? ch.oy : svy0;
      const ix1 = (ch.ox + rc.w) < svx1 ? (ch.ox + rc.w) : svx1, iy1 = (ch.oy + rc.h) < svy1 ? (ch.oy + rc.h) : svy1;
      if (ix1 <= ix0 || iy1 <= iy0) continue;
      ctx.drawImage(ch.c, ix0 - ch.ox, iy0 - ch.oy, ix1 - ix0, iy1 - iy0, ix0, iy0, ix1 - ix0, iy1 - iy0);
      if (wet>.01) {
        if (ch.wet===undefined) wetSurface(ch,cx,cy);
        if (ch.wet) {
          ctx.globalAlpha=wet;
          ctx.drawImage(ch.wet,(ix0-ch.ox)/2,(iy0-ch.oy)/2,(ix1-ix0)/2,(iy1-iy0)/2,ix0,iy0,ix1-ix0,iy1-iy0);
          ctx.globalAlpha=1;
        }
      }
      drawn++;
    }
    // Keep the entire visible set resident even on a large, zoomed-out display.
    const capacity = Math.max(110, drawn + 12);
    if (preload && bakeBudget > 0) {
      // When full, replace a distant chunk, never another nearby preload.
      let victim, farthest = nearest + 32;
      if (chunks.size >= capacity) for (const [key, ch] of chunks) {
        const d = Math.max((svx0 - ch.ox - ch.c.width) * sx, (ch.ox - svx1) * sx,
          (svy0 - ch.oy - ch.c.height) * sy, (ch.oy - svy1) * sy);
        if (d > farthest) { farthest = d; victim = key; }
      }
      if (victim !== undefined) chunks.delete(victim);
      if (chunks.size < capacity) chunks.set(preload.k, bakeChunk(preload.cx, preload.cy));
    }
    while (chunks.size > capacity) chunks.delete(chunks.keys().next().value);
    R.stats.chunks = drawn;
    // ---- snow cover and the prints left on it
    drawSnowGround(S, tx0, ty0, tx1, ty1);
    drawTracks(S, tx0, ty0, tx1, ty1);
    // ---- decals (blood, scorch, skid)
    for (const d of S.decals) {
      if (d.x < tx0 - 2 || d.x > tx1 + 2 || d.y < ty0 - 2 || d.y > ty1 + 2) continue;
      const i = iso(d.x, d.y), rad = d.r * 32;
      ctx.globalAlpha = d.a * (d.fade === undefined ? 1 : d.fade);
      if (d.type === 'blood') { ctx.drawImage(sprites.blood, i[0] - rad, i[1] - rad * 0.5, rad * 2, rad); }
      else if (d.type === 'scorch') { ctx.fillStyle = 'rgba(0,0,0,0.9)'; ctx.beginPath(); ctx.ellipse(i[0], i[1], rad, rad * 0.5, 0, 0, 7); ctx.fill(); }
      else if (d.type === 'skid') { ctx.strokeStyle = 'rgba(8,8,8,0.8)'; ctx.lineWidth = 3; const j = iso(d.x2, d.y2); ctx.beginPath(); ctx.moveTo(i[0], i[1]); ctx.lineTo(j[0], j[1]); ctx.stroke(); }
      else if (d.type === 'water') { ctx.fillStyle = 'rgba(80,100,120,0.25)'; ctx.beginPath(); ctx.ellipse(i[0], i[1], rad, rad * 0.5, 0, 0, 7); ctx.fill(); }
    }
    ctx.globalAlpha = 1;
    // ---- collect visible renderables
    order.length = 0; np = 0;
    const px = p.x, py = p.y, pkey = px + py;
    // roof / wall fade targets
    const insideB = pb;
    houseRoofs.length=0;
    for (const b of W.blds) {
      if (!b || !DSZ.HouseRoofs.active(b)) continue;
      const x=(b.x-b.y)*32, y=(b.x+b.y)*16-C.WH;
      if (x+b.w*32+12<svx0 || x-b.h*32-12>svx1 || y-64>svy1 || y+(b.w+b.h)*16+12<svy0) continue;
      houseRoofs.push(DSZ.HouseRoofs.get(b,drawFixture,S.snowCover));
    }
    // Flat roofs retain their outdoor cutaway. Houses use outdoor silhouettes instead.
    // Collected once per frame and flagged on the buildings, so the cost is a few tile lookups
    // per character rather than a scan of every building against every zombie.
    const playerOccl = roofOccluder(px, py, []);
    const playerHidden = playerOccl.length > 0 && !(insideB && playerOccl.indexOf(insideB) >= 0);
    if (playerHidden) for (const b of playerOccl) b._hide = 0.42;
    // Characters whose walls must be cleared. Deliberately independent of the roof test: a
    // character can be hidden by a wall alone (standing at a corner, where no roof tile covers
    // them), and in that case the roof machinery never fires.
    const seen = [[px, py, 84]];
    for (const z of S.zombies) {
      if (z.dead || Math.abs(z.x - px) > 22 || Math.abs(z.y - py) > 22) continue;
      if (W.buildingAt(Math.floor(z.x), Math.floor(z.y))) continue;   // indoors: as before
      const occ = roofOccluder(z.x, z.y, []);
      for (const b of occ) if (b._hide === undefined) b._hide = 0.55;
      if (seen.length < 4) seen.push([z.x, z.y, 46]);
    }
    for (const b of W.blds) {
      if (!b) continue;
      const tgt = insideB === b ? 0 : (b._hide === undefined ? 1 : b._hide);
      if (insideB!==b && DSZ.HouseRoofs.active(b)) b.roofA=1;
      else b.roofA = b.roofA === undefined ? 1 : b.roofA + (tgt - b.roofA) * Math.min(1, dt * 7);
      b.hideInterior=false;
      b._hideW = b._hide !== undefined;   // kept for the wall cutaway below
      b._hide = undefined;
    }
    for (const roof of houseRoofs) {
      const b=roof.b;
      // Skip the room sprites only behind an opaque roof and an intact
      // camera-facing shell. Openings still give a view into the house.
      if (b.split && b!==insideB && b.roofA===1) {
        const right=b.x+b.w-1, front=b.y+b.h-1;
        b.hideInterior=true;
        for (let x=b.x;x<=right && b.hideInterior;x++) b.hideInterior=W.isSolid(x,front);
        for (let y=b.y;y<front && b.hideInterior;y++) b.hideInterior=W.isSolid(right,y);
      }
      if (b.roofA>.02) pushItem(roof.depth,7,roof,null,b);
    }
    for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
      const i = ty * C.W + tx, o = W.obj[i];
      // screen-space cull: skip tiles whose sprites cannot reach the viewport
      const sx = (tx - ty) * 32, sy = (tx + ty) * 16;
      // Tile origins sit at ground level; tall sprites extend up into the view.
      const onScreen = sx > svx0 - MX && sx < svx1 + MX && sy > svy0 - MB && sy < svy1 + MT;
      if (onScreen && !o && scenery[i]) pushItem(tx+ty+1.005,9,scenery[i],tx,ty);
      if (o && onScreen) {
        const house=o.b && W.blds[o.b];
        if (house?.hideInterior && tx>house.x && ty>house.y &&
            tx<house.x+house.w-1 && ty<house.y+house.h-1) continue;
        const d = D[o.t];
        // cutaway: walls in front of the player when inside their building
        if (d.tree && insideB?.split && tx-ty>=insideB.x-insideB.y-insideB.h-2 &&
            tx-ty<=insideB.x-insideB.y+insideB.w+2 && tx+ty>insideB.x+insideB.y+5 &&
            tx+ty<insideB.x+insideB.y+insideB.w+insideB.h+10) o.ft=.1;
        else if (o.style==='glass' && insideB && o.b===insideB.id && ty>=py && Math.abs(tx-ty-px+py)<1.25) o.ft=.45;
        else if (d.wall && insideB?.split && o.b===insideB.id) o.ft=1;
        else if (d.wall && insideB && o.b === insideB.id && tx + ty > pkey - 0.4 && Math.abs(tx - px) < 11 && Math.abs(ty - py) < 11) o.ft = 0.14;
        // Same cutaway when the player or a zombie is OUTSIDE: a faded roof alone is not enough,
        // because the near wall keeps covering them. Any wall drawn after the selected character
        // and overlapping them on screen is cleared, whether it belongs to a house or was built by
        // the player. Walls that are not in the way keep full opacity, so houses never dissolve
        // into wireframes. The depth test mirrors the draw order: walls sort at tx+ty+1, the
        // character at p.x+p.y+0.01.
        else if (d.wall && tx + ty + 0.99 > pkey && wallCoversAny(tx, ty, seen)) o.ft = 0.14;
        else if (o.t===O.BARRIER && DSZ.Aftermath.signs.has(o) && tx+ty+1>pkey && tx+ty+1<pkey+3 && Math.abs(tx-ty-px+py)<1.3) o.ft=.4;
        else if (d.tall && tx + ty > pkey + 0.5 && tx + ty < pkey + 6 && Math.abs((tx - ty) - (px - py)) < 2.4) o.ft = 0.38;
        else o.ft = 1;
        o.fa = o.fa === undefined ? o.ft : o.fa + (o.ft - o.fa) * Math.min(1, dt * 9);
        // Walls have fixed bounds; keep the larger margins for trees and tall props.
        if (!d.wall || o.hit > 0 || (sx + 33 > svx0 && sx - 33 < svx1 && sy + 33 > svy0 && sy - C.WH - 1 < svy1))
          pushItem(d.tree ? treeDepth(tx,ty,sx,sy,insideB) : tx+ty+1+(o.fit ? U.clamp(o.fit.x+o.fit.y,-.95,.95) : 0), 0, o, tx, ty);
      }
      if (onScreen && sx + 33 > svx0 && sx - 33 < svx1 && sy - C.WH + 33 > svy0 && sy - C.WH - 1 < svy1) {
        const rb = W.room[i];
        if (rb && W.blds[rb].roofA > 0.02 && !DSZ.HouseRoofs.active(W.blds[rb])) {
          const b = W.blds[rb], depth = tx + ty;
          R.stats.roofTiles++;
          // Batched strips work for faded roofs too - fading was forcing one drawImage per tile.
          const strip = roofStrip(b, depth);
          if (strip) {
            if (strip.frame !== roofFrame) { strip.frame = roofFrame; pushItem(depth + 1.02, 7, strip, null, b); }
          } else pushItem(depth + 1.02, 1, b, tx, ty);
        }
      }
    }
    // entities: same screen-space cull (their sprites are anchored at the ground point)
    const entOn = (ex, ey, mx, my) => { const ex2 = (ex - ey) * 32, ey2 = (ex + ey) * 16; return ex2 > svx0 - mx && ex2 < svx1 + mx && ey2 > svy0 - my && ey2 < svy1 + MB; };
    visibleZombies.length = 0;
    for (const z of S.zombies) {
      const x = (z.x - z.y) * 32, y = (z.x + z.y) * 16;
      // Feet may be below the viewport while a head is visible, not the reverse.
      if (x < svx0 - 58 || x > svx1 + 58 || y < svy0 - 42 || y > svy1 + 112) continue;
      pushItem(z.dead ? z.x + z.y - .6 : z.x + z.y, 2, z);
      if (!z.dead) visibleZombies.push(z);
    }
    // Hysteresis prevents shadow flicker when a group straddles the viewport edge.
    crowd = visibleZombies.length >= (crowd ? 15 : 20);
    if (crowd) prepareCrowd(p);
    for (const c of S.cars) { if (c.x < tx0 - 4 || c.x > tx1 + 4 || c.y < ty0 - 4 || c.y > ty1 + 4) continue; if (!entOn(c.x, c.y, 200, 240)) continue; pushItem(c.x + c.y + 0.0, 3, c); }
    for (const d of S.drops) { if (d.x < tx0 - 2 || d.x > tx1 + 2 || d.y < ty0 - 2 || d.y > ty1 + 2) continue; if (Math.abs(d.x - px) + Math.abs(d.y - py) > lodFar) continue; if (!entOn(d.x, d.y, 90, 90)) continue; pushItem(d.x + d.y - 0.5, 4, d); }
    if (!p.driving) pushItem(p.x + p.y + 0.01, 5, p);
    // the dog sorts by its own ground position, and sits just in front of the player's depth so
    // the two never fight for the same sort key when it is standing at the heel
    if (S.dog && (!p.driving || S.dog.stay)) pushItem(S.dog.x + S.dog.y - 0.02, 8, S.dog);
    for (const pt of S.particles) { if (pt.x < tx0 - 2 || pt.x > tx1 + 2 || pt.y < ty0 - 2 || pt.y > ty1 + 2) continue; if (Math.abs(pt.x - px) + Math.abs(pt.y - py) > lodFar) continue; if (!entOn(pt.x, pt.y, 120, 160)) continue; pushItem(pt.x + pt.y + 0.5, 6, pt); }
    // ---- shadows (ground pass)
    if (DSZ.settings.shadows !== false) drawShadows(S, sun, svx0, svy0, svx1, svy1);
    // ---- sorted draw
    order.sort((a, b) => a.k - b.k);
    R.stats.items = order.length;
    for (let i = 0; i < order.length; i++) {
      const it = order[i];
      switch (it.t) {
        case 0: drawObj(it.a, it.b, it.c, S); break;
        case 1: drawRoof(it.a, it.b, it.c); R.stats.roofDraws++; break;
        case 2: drawZombie(it.a, S); break;
        case 3: drawCar(it.a, S); break;
        case 4: drawDrop(it.a, S); break;
        case 5: drawPlayer(S); break;
        case 6: drawParticle(it.a, S); break;
        case 7:
          ctx.globalAlpha = it.c.roofA; ctx.drawImage(it.a.c, it.a.x, it.a.y);
          if (it.a.top && it.c!==insideB) {
            for (const z of visibleZombies) {
              if (z.x+z.y<it.a.depth) drawRoofSilhouette(it.a,z,true);
            }
            if (!insideB && !p.driving) drawRoofSilhouette(it.a,p,false);
          }
          ctx.globalAlpha = 1; R.stats.roofDraws++; break;
        case 8: DSZ.Dog.setContext(ctx); DSZ.Dog.draw(S); break;
        case 9: {
          const x=it.b+.5,y=it.c+.5;
          if (x+y>pkey && x+y<pkey+3 && Math.abs(x-y-px+py)<1.9) ctx.globalAlpha=.4;
          ctx.drawImage(DSZ.Aftermath.sprite(it.a),(x-y)*32-56,(x+y)*16-74);
          ctx.globalAlpha=1;
          break;
        }
      }
    }
    // bullets / tracers
    ctx.globalCompositeOperation = 'lighter';
    for (const b of S.bullets) {
      const a = iso(b.x0, b.y0), c = iso(b.x1, b.y1), t = 1 - b.t / b.max;
      // Draw the tracer at the muzzle's height instead of a fixed 26px above the floor; the
      // barrel sits near the shoulder, so the old line started well below the flash.
      const h = (b.z === undefined ? 0.66 : b.z) * ZU;
      ctx.strokeStyle = 'rgba(255,230,160,' + (0.8 * t) + ')'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(a[0], a[1] - h); ctx.lineTo(c[0], c[1] - h); ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';
    // focus highlight + build ghost
    drawFocus(S);
    drawBuildGhost(S);
    // ---- lighting
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    drawLighting(S, amb, dl, pb, tx0, ty0, tx1, ty1);
    // ---- emissive glows (lamps/fire flares) in world space
    ctx.setTransform(sx, 0, 0, sy, VW / 2 - camIx * sx, VH / 2 - camIy * sy);
    drawFlares(S, dl);
    drawTvGlows(dl, px, py, insideB);      // after the lightmap, so night cannot multiply it away
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    drawPost(S, dl, insideB);
  };

  const corpseLampCache = new WeakMap();
  const shadowLightCells = new Map(), noShadowLights = [];
  const LIGHT_CELL = 8;
  let shadowLightVersion = -1;
  function shadowLightsAt(x, y) {
    if (shadowLightVersion !== W.lightsVersion) {
      shadowLightCells.clear();
      for (const light of W.lights) {
        if (light.kind === 'window' || light.kind === 'traffic') continue;
        const x0 = Math.floor((light.x - light.r) / LIGHT_CELL), x1 = Math.floor((light.x + light.r) / LIGHT_CELL);
        const y0 = Math.floor((light.y - light.r) / LIGHT_CELL), y1 = Math.floor((light.y + light.r) / LIGHT_CELL);
        for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) {
          const key = cx + ',' + cy;
          let cell = shadowLightCells.get(key);
          if (!cell) shadowLightCells.set(key, cell = []);
          cell.push(light);
        }
      }
      shadowLightVersion = W.lightsVersion;
    }
    return shadowLightCells.get(Math.floor(x / LIGHT_CELL) + ',' + Math.floor(y / LIGHT_CELL)) || noShadowLights;
  }
  function entityLamp(e) {
    const settled = e.dead && e.deadT <= 0;
    let cached = settled ? corpseLampCache.get(e) : null;
    if (cached && cached.x === e.x && cached.y === e.y && cached.version === W.lightsVersion) return cached.shadow;
    let best = null, bi = 0.18;
    for (const L of shadowLightsAt(e.x, e.y)) {
      const dx = e.x - L.x, dy = e.y - L.y;
      if (Math.abs(dx) > L.r || Math.abs(dy) > L.r) continue;
      const d = Math.hypot(dx, dy); if (d > L.r) continue;
      const v = (1 - d / L.r) * L.a; if (v > bi) { bi = v; best = L; }
    }
    let shadow = null;
    if (best) {
      const dx = e.x - best.x, dy = e.y - best.y, d = Math.hypot(dx, dy) || 1, f = Math.min(2.4, 0.5 + d / (best.h || 3) * 0.9);
      const dxn = dx / d, dyn = dy / d;
      shadow = { sx: (dxn - dyn) * 32 / ZU * f, sy: (dxn + dyn) * 16 / ZU * f, intensity: bi };
    }
    if (settled) corpseLampCache.set(e, { x: e.x, y: e.y, version: W.lightsVersion, shadow });
    return shadow;
  }

  // ---------------------------------------------------------------- shadows
  function drawShadows(S, sun, vx0, vy0, vx1, vy1) {
    ctx.save();
    const str = sun.str;
    // building shadows (convex hull of footprint + extruded footprint)
    const dx = Math.round(sun.sx * C.WH), dy = Math.round(sun.sy * C.WH);
    const minX = vx0 - Math.max(0, dx), maxX = vx1 - Math.min(0, dx);
    const minY = vy0 - Math.max(0, dy), maxY = vy1 - Math.min(0, dy);
    ctx.fillStyle = 'rgba(4,6,14,' + (str * .95) + ')';
    for (const b of W.blds) {
      if (!b) continue;
      const x = (b.x - b.y) * 32, y = (b.x + b.y) * 16;
      if (x + b.w * 32 < minX || x - b.h * 32 > maxX || y > maxY || y + (b.w + b.h) * 16 < minY) continue;
      let sh = buildingShadows.get(b);
      if (!sh || sh.dx !== dx || sh.dy !== dy) {
        const pts = [];
        for (const [cx, cy] of [[b.x,b.y],[b.x+b.w,b.y],[b.x+b.w,b.y+b.h],[b.x,b.y+b.h]]) {
          const q = iso(cx, cy); pts.push(q, [q[0] + dx, q[1] + dy]);
        }
        const path = new Path2D();
        for (const q of convexHull(pts)) path.lineTo(q[0], q[1]);
        path.closePath(); sh = {dx, dy, path}; buildingShadows.set(b, sh);
      }
      ctx.fill(sh.path);
    }
    const plx = S.player.x, ply = S.player.y;
    for (const it of order) {
      if (it.t === 0) {
        const o = it.a, d = D[o.t]; if (d.wall || d.low && d.h < 40 || d.thin && d.h < 100 || d.h < 24 || !d.solid && !d.tree) continue;
        if (o.spanX && (it.b !== o.ax || it.c !== o.ay)) continue; // multi-tile prop: one shadow, from anchor
        if (Math.abs(it.b - plx) + Math.abs(it.c - ply) > lodFar) continue;
        // props hidden under an opaque roof are not visible, so their shadow is not either
        if (o.b) { const b = W.blds[o.b]; if (b && b.roofA > 0.98 && (d.h || 30) < C.WH) continue; }
        const s = DSZ.Props.get(o), tx = it.b+(o.fit?.x||0), ty = it.c+(o.fit?.y||0);
        shadowSprite(s, (tx - ty) * 32, (tx + ty + 1) * 16, sun, str * 0.9, d.tree ? 0.9 : 0.75);
      } else if (it.t === 2) {
        if (crowd && it.a.simpleShadow && !it.a.dead) continue;
        const z = it.a; if (z.dead && z.deadT > 0) continue; const s = z.sprite; if (!s) continue;
        if (Math.abs(z.x - plx) + Math.abs(z.y - ply) > lodFar) continue; const i = iso(z.x, z.y);
        shadowSprite(s, i[0], i[1], sun, str * 0.9, 0.7 * (z.sc || 1), z.alpha === undefined ? 1 : z.alpha);
      } else if (it.t === 3) {
        const c = it.a; if (Math.abs(c.x - plx) + Math.abs(c.y - ply) > lodFar) continue;
        const s = DSZ.CarArt.get(c.kind, c.color, c.state, c.ang), i = iso(c.x, c.y);
        shadowSprite(s, i[0], i[1], sun, str * 0.9, 0.9 * DSZ.CarArt.SCALE);
      } else if (it.t === 5) {
        const s = S.player.sprite; if (s) { const i = iso(S.player.x, S.player.y); shadowSprite(s, i[0], i[1], sun, str * 0.9, 0.75); }
      } else if (it.t === 8) {
        const d = it.a; if (!d.sprite) continue; const i = iso(d.x, d.y);
        shadowSprite(d.sprite, i[0], i[1], sun, str * 0.9, 0.62);
      }
    }
    // lamp shadows on entities (nearest bright light)
    for (const it of order) {
      if (it.t !== 2 && it.t !== 5 && it.t !== 8) continue;
      if (crowd && it.t === 2 && it.a.simpleShadow && !it.a.dead) continue;
      const e = it.t === 5 ? S.player : it.a; if (!e.sprite || e.dead && e.deadT > 0) continue;
      if (e !== S.player && Math.abs(e.x - plx) + Math.abs(e.y - ply) > lodFar) continue;
      const ls = entityLamp(e); if (!ls) continue;
      const i = iso(e.x, e.y);
      shadowSprite(e.sprite, i[0], i[1], ls, ls.intensity * 0.55 * (1 - sun.dl * 0.7), it.t === 8 ? 0.62 : 0.7);
    }
    ctx.restore();
    if (crowd) {
      // Reuse a single grounded shadow instead of making a second canvas per new pose.
      for (const z of visibleZombies) {
        if (!z.simpleShadow) continue;
        const w = 28 * (z.sc || 1);
        ctx.drawImage(sprites.contact, (z.x - z.y) * 32 - w / 2, (z.x + z.y) * 16 - w / 4, w, w / 2);
      }
    }
  }
  function shadowSprite(s, ax, ay, sun, alpha, hscale, extra) {
    if (alpha < 0.02) return;
    const sl = sil(s);
    ctx.globalAlpha = Math.min(0.7, alpha) * (extra === undefined ? 1 : extra);
    // local coords (u,v) with anchor at s.ox,s.oy ; height = -v
    const zx = zsx(), zy = zsy();
    ctx.setTransform(zx, 0, -sun.sx * hscale * zx, -sun.sy * hscale * zy, zx * ax + R.VW / 2 - camIx * zx, zy * ay + R.VH / 2 - camIy * zy);
    ctx.drawImage(sl, -s.ox, -s.oy);
  }
  const buildingShadows = new WeakMap();
  function convexHull(pts) {
    pts = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lo = []; for (const p of pts) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
    const up = []; for (let i = pts.length - 1; i >= 0; i--) { const p = pts[i]; while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
    lo.pop(); up.pop(); return lo.concat(up);
  }

  // ---------------------------------------------------------------- objects
  // ---------------------------------------------------------------- occlusion
  // Roofs are painted one tile at a time on a diamond lattice whose centre for tile (tx,ty)
  // sits at screen ((tx-ty)*32, (tx+ty)*16 - 76). Those diamonds tile the plane, so any screen
  // point maps back to exactly one tile with a single rounding: an O(1) lookup, no scanning.
  function roofTileAt(sx, sy) {
    const u = sx / 32, v = (sy + 76) / 16;
    return [Math.round((u + v) / 2), Math.round((v - u) / 2)];
  }
  // A full roof sorts at its nearest corner. Keep foreground foliage on the
  // street side of it even when the trunk is farther back than that corner.
  function treeDepth(tx,ty,sx,sy,inside) {
    let depth=tx+ty+1;
    // A neighbouring roof must not pull a trunk through the back wall
    // of the room being viewed.
    if (inside?.split && tx<inside.x+inside.w && ty<inside.y+inside.h &&
        (tx<inside.x || ty<inside.y)) return depth;
    for (const roof of houseRoofs) {
      const b=roof.b;
      if (depth>=roof.depth || b.roofA<=.02 || (tx<b.x+b.w && ty<b.y+b.h)) continue;
      if (sx<roof.x-80 || sx>roof.x+roof.c.width+80 || sy<roof.y || sy>roof.y+roof.c.height+250) continue;
      depth=roof.depth+.001*(tx+ty+1);
    }
    return depth;
  }
  function drawRoofSilhouette(roof,p,zombie) {
    const sx=(p.x-p.y)*32, sy=(p.x+p.y)*16;
    const u=Math.round(sx-roof.x), v=sy-roof.y;
    const sc=CH_SCALE*(zombie ? p.sc || 1 : 1);
    if (u<0 || u>=roof.top.length || v<roof.top[u] || v-90*sc>roof.bottom[u]) return;
    if (zombie && (p.alpha===0 || W.buildingAt(Math.floor(p.x),Math.floor(p.y)))) return;
    const s=p.sprite;
    if (!s) return;
    if (!roof.clip) {
      const path=roof.clip=new Path2D();
      for (let i=0;i<roof.top.length;i++) if (roof.bottom[i]>=0) path.lineTo(roof.x+i,roof.y+roof.top[i]);
      for (let i=roof.bottom.length-1;i>=0;i--) if (roof.bottom[i]>=0) path.lineTo(roof.x+i,roof.y+roof.bottom[i]);
      path.closePath();
    }
    ctx.save(); ctx.clip(roof.clip);
    ctx.globalAlpha=zombie ? .72*(p.alpha ?? 1) : .48;
    const mask=zombie ? tintedSil(s,zombieSilCache,'#ff6155') : whiteSil(s);
    ctx.drawImage(mask,sx-s.ox*sc,sy-s.oy*sc,s.c.width*sc,s.c.height*sc);
    ctx.restore();
  }
  function pitchedCover(sx,sy) {
    for (const roof of houseRoofs) {
      const col=Math.round(sx-roof.x), y=sy-roof.y;
      if (roof.b.roofA>.5 && y>=roof.top[col] && y<=roof.bottom[col]) return true;
    }
    return false;
  }
  // Which roofs, if any, cover a character standing at (x,y)? Four points up the sprite column
  // are sampled (feet to head), so a half-covered character still counts. A roof is only drawn
  // after characters at a smaller depth, so tiles at or behind the character cannot hide it.
  // Returns the occluding buildings in `out`, or out.length unchanged if nothing covers.
  function roofOccluder(x, y, out) {
    const sx = (x - y) * 32, sy = (x + y) * 16;
    for (let k = 0; k < 4; k++) {
      const t = roofTileAt(sx, sy - 6 - k * 28);
      const tx = t[0], ty = t[1];
      if (tx + ty <= x + y) continue;                 // drawn before the character
      if (!W.inb(tx, ty)) continue;
      const b = W.blds[W.room[ty * C.W + tx]];
      if (b && !DSZ.HouseRoofs.active(b)) out.push(b);
    }
    return out;
  }

  // Does the wall on tile (tx,ty) cover any character in `chars` ([x, y, height] each)? A wall
  // is a 64-wide, 92-high box standing on its tile, drawn upwards from ((tx-ty)*32,(tx+ty)*16).
  // Comparing the two screen boxes singles out the walls that really hide someone, so the rest
  // of the house keeps its walls instead of turning into a wireframe.
  function wallCovers(tx, ty, sx, sy, selTop) {
    const bx = (tx - ty) * 32, by = (tx + ty) * 16;
    const cx2 = (sx - sy) * 32, cy2 = (sx + sy) * 16;
    return bx + 34 > cx2 - 22 && bx - 34 < cx2 + 22 && by + 34 > cy2 - selTop && by - C.WH - 8 < cy2;
  }
  function wallCoversAny(tx, ty, chars) {
    for (const c of chars) if (wallCovers(tx, ty, c[0], c[1], c[2])) return true;
    return false;
  }

  function drawObj(o, tx, ty, S) {
    if (o.spanX && (tx !== o.ax || ty !== o.ay)) return; // multi-tile prop: drawn once from its anchor tile
    const d = D[o.t], a = o.fa === undefined ? 1 : o.fa;
    if (lodFar < Infinity && (o.t === O.BUSH || o.t === O.ROCK || (!d.solid && !d.cont && !d.wall && (d.h || 0) < 30))
        && Math.abs(tx - S.player.x) + Math.abs(ty - S.player.y) > lodFar) return;
    if (d.wall) { drawWall(o, d, tx, ty, a, S.player); return; }
    const x=tx+(o.fit?.x||0), y=ty+(o.fit?.y||0);
    const s = DSZ.Props.get(o), cx = (x - y) * 32, cy = (x + y + 1) * 16;
    if (a < 0.99) ctx.globalAlpha = a;
    if (d.tree) { const sc = o.s || 1; if (sc !== 1) { ctx.drawImage(s.c, cx - s.ox * sc, cy - s.oy * sc + 8, s.c.width * sc, s.c.height * sc); } else ctx.drawImage(s.c, cx - s.ox, cy - s.oy + 8); }
    else if (o.t === O.BUSH || o.t === O.ROCK) ctx.drawImage(s.c, cx - s.ox, cy - s.oy + 8);
    else ctx.drawImage(s.c, cx - s.ox, cy - s.oy);
    ctx.globalAlpha = 1;
    // dynamic bits: fire
    if (d.fire && o.lit !== false) {
      const f = 0.85 + 0.15 * Math.sin(T * 19 + tx * 3.1) + 0.1 * Math.sin(T * 31 + ty);
      const h = o.t === O.BFURNACE ? 12 : (o.t === O.WRECKFIRE ? 34 : 6);
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.9 * f;
      const sz = (o.t === O.BFIRE ? 30 : o.t === O.BFURNACE ? 22 : 40) * f;
      const fireX = o.t === O.BFURNACE ? cx + ((o.f&3)===0 ? 11 : (o.f&3)===1 ? -11 : 0) : cx;
      ctx.drawImage(sprites.fire, fireX - sz / 2, cy - h - sz * 0.8, sz, sz * 1.2);
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    }
    if (o.t === O.TRAFFIC && !o.dead) { const ph = ((S.time * 0.3 + (o.phase | 0)) | 0) % 3; ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = ph === 0 ? 'rgba(255,50,40,0.9)' : (ph === 1 ? 'rgba(255,200,40,0.9)' : 'rgba(60,255,90,0.9)'); const hs = (S.time * 0.5 + tx) % 7 < 2; if (!hs) { ctx.beginPath(); ctx.arc(cx + 3, cy - 3 * 39.2 + 20 + ph * 7, 2.2, 0, 7); ctx.fill(); } ctx.globalCompositeOperation = 'source-over'; }
    // The screen light is queued here but drawn after the lightmap (see drawTvGlows). The
    // lightmap is composited with 'multiply' over the whole world, which would eat a glow painted
    // during the normal object pass and leave the set dark at exactly the hour it should be
    // brightest. The office computer's monitor is a running CRT too, so it goes in the same queue.
    if ((o.t === O.TV || o.t === O.COMPUTERDESK) && a > 0.5) pushTvGlow(o, tx, ty, a);
  }
  // ---------------------------------------------------------------- world TV glow
  // The set's picture is baked into a cached sprite, so it cannot animate by itself. Instead the
  // screen quad is re-projected every frame and a soft light is laid over it with 'lighter', which
  // reads as a CRT that is running: a slow breathing brightness, a band that rolls down the glass,
  // and every so often a short tear. Two fills on a quad, no new canvas, no texture.
  const tvGlowPool = [], tvGlowQueue = [];
  let tvGlowN = 0;
  function pushTvGlow(o, tx, ty, a) {
    let it = tvGlowPool[tvGlowN];
    if (!it) it = tvGlowPool[tvGlowN] = {};
    it.o = o; it.tx = tx; it.ty = ty; it.a = a;
    tvGlowQueue[tvGlowN] = it;
    tvGlowN++;
  }
  function drawTvGlows(dl, px, py, insideB) {
    if (!tvGlowN) return;
    // A CRT is bright against a dark room and nearly lost in daylight, so the effect follows the
    // inverse of the daylight curve rather than running at a constant strength.
    const dark = 1 - dl * 0.72;
    for (let i = 0; i < tvGlowN; i++) {
      const it = tvGlowQueue[i];
      // each CRT knows where its own glass is; the TV and the office monitor sit at different
      // heights and face distances, so the quad comes from the prop module rather than a constant
      const x=it.tx+(it.o.fit?.x||0), y=it.ty+(it.o.fit?.y||0);
      const q = it.o.t === O.COMPUTERDESK ? DSZ.Props.pcScreenQuad(it.o, x, y) : DSZ.Props.tvScreenQuad(it.o, x, y);
      if (!q) continue;                                   // screen turned away from the camera
      // Walls in front of the set must hide its light, exactly as they hide the set itself. Walls
      // are drawn in depth order, so any wall on a tile deeper than the TV (tx+ty larger) and
      // overlapping the screen quad on the page is in front of it. Its own building's walls count
      // too - a screen facing into a wall is not visible from outside the room.
      //
      // This check is only a handful of tile lookups on a 7x7 neighbourhood, so it stays far
      // cheaper than clipping the glow with a canvas path, and it needs no offscreen buffer.
      const key = x + y + 1;
      let hiddenBy = 0;
      {
        let qx0 = q[0][0], qx1 = q[0][0], qy0 = q[0][1], qy1 = q[0][1];
        for (let k = 1; k < 4; k++) {
          if (q[k][0] < qx0) qx0 = q[k][0]; if (q[k][0] > qx1) qx1 = q[k][0];
          if (q[k][1] < qy0) qy0 = q[k][1]; if (q[k][1] > qy1) qy1 = q[k][1];
        }
        for (let dy = -2; dy <= 2 && !hiddenBy; dy++) for (let dx = -2; dx <= 2; dx++) {
          const wx = it.tx + dx, wy = it.ty + dy;
          if (wx + wy + 1 <= key) continue;               // drawn before the set, cannot cover it
          if (!W.inb(wx, wy)) continue;
          const wo = W.obj[wy * C.W + wx];
          if (!wo || !D[wo.t].wall || wo.fa < 0.5) continue;   // faded walls do not hide anything
          const bx = (wx - wy) * 32, by = (wx + wy) * 16;
          if (bx + 34 > qx0 && bx - 34 < qx1 && by + 34 > qy0 && by - C.WH - 8 < qy1) { hiddenBy = 1; break; }
        }
        // A roof over the set is opaque too, and very much in front when the viewer is outside.
        // Roofs fade as you walk in, so honouring roofA means the glow appears exactly when the
        // ceiling above the set has opened up - never through an intact roof.
        if (!hiddenBy) {
          const rb = W.room[it.ty * C.W + it.tx];
          if (rb) {
            const b = W.blds[rb];
            if (b && b.roofA > 0.5) hiddenBy = 1;
          }
        }
      }
      if (hiddenBy) continue;
      const ph = it.tx * 2.7 + it.ty * 1.9;
      const breathe = 0.5 + 0.5 * Math.sin(T * 2.1 + ph);
      // occasional tear: a brief, brighter flash, the way a weak signal jumps
      const tear = Math.sin(T * 6.7 + ph * 3.1) > 0.94 ? 0.5 : 0;
      ctx.beginPath();
      ctx.moveTo(q[0][0], q[0][1]);
      for (let k = 1; k < 4; k++) ctx.lineTo(q[k][0], q[k][1]);
      ctx.closePath();
      ctx.globalCompositeOperation = 'lighter';
      // A desk monitor is a much smaller light source than a television, and it is usually
      // further from a wall, so it gets a dimmer glow. Without this it reads as a small fire.
      const sz = it.o.t === O.COMPUTERDESK ? 0.72 : 1;
      ctx.globalAlpha = it.a * dark * sz * (0.16 + breathe * 0.15 + tear * 0.18);
      // Solid fills rather than per-frame createLinearGradient: at this size (the screen is a
      // handful of pixels tall in the world view) the vertical shading is invisible, and it is
      // the one allocation that made this cost real milliseconds instead of microseconds.
      ctx.fillStyle = 'rgb(176,212,252)';
      ctx.fill();
      // rolling refresh band, the bright stripe that travels down a CRT.
      // Drawn as a slice of the screen quad, not as an axis-aligned rectangle. The quad is a
      // slanted parallelogram in screen space, so a rect has to be padded to cover it and then
      // pokes out of the glass at the corners - very visible now that sets are drawn small.
      // v runs along the quad's vertical edge, so the stripe keeps the screen's own slant.
      const vh = 0.18;
      const v0 = Math.min(((T * 0.30 + ph * 0.11) % 1), 1 - vh);   // never leave the glass
      const v1 = v0 + vh;
      const ux = q[1][0] - q[0][0], uy = q[1][1] - q[0][1];          // across the screen
      const vx = q[3][0] - q[0][0], vy = q[3][1] - q[0][1];          // down the screen
      ctx.globalAlpha = it.a * dark * (0.20 + tear * 0.18);
      ctx.beginPath();
      ctx.moveTo(q[0][0] + vx * v0, q[0][1] + vy * v0);
      ctx.lineTo(q[0][0] + ux + vx * v0, q[0][1] + uy + vy * v0);
      ctx.lineTo(q[0][0] + ux + vx * v1, q[0][1] + uy + vy * v1);
      ctx.lineTo(q[0][0] + vx * v1, q[0][1] + vy * v1);
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }
  function wallMat(o) { return o.t === O.BWALL_W || o.t === O.BDOOR || o.t === O.BWINDOW ? 'bwood' : (o.t === O.BWALL_M ? 'bmetal' : o.mat); }
  function wallKind(o) {
    switch (o.t) {
      case O.DOOR: return o.open ? 'doorOpen' : 'door';
      case O.BDOOR: return o.open ? 'doorOpen' : 'door';
      case O.WINDOW: return o.boarded ? 'boarded' : 'window';
      case O.BWINDOW: return 'boarded';
      case O.STORE: return 'store';
      case O.GARAGE: return 'garage';
      default: return 'plain';
    }
  }
  const wallParts = new WeakMap();
  const siding = ['siding_sage','siding_slate','siding_clay'];
  function facadeMat(b, mat) {
    if (b?.interiorVariant && mat==='plaster_cream')
      return ['plaster_cream','plaster_mist','plaster_clay','plaster_sage'][b.interiorVariant];
    if (b?.interiorVariant===3 && mat==='plaster_sage') return 'plaster_mist';
    if (!b || b.kind !== 'house' || b.id%3 !== 1) return mat;
    if (mat.startsWith('siding')) return siding[Math.floor(b.id/3)%3];
    if (mat === 'stucco') return b.id%2 ? 'stucco_rose' : 'stucco_ash';
    return mat;
  }
  // Assign artwork once per room, independently of camera order and cutaways.
  function houseArt(b) {
    const art=new Map();
    for (const r of b.rooms) {
      if (r.type!=='bed' && r.type!=='living') continue;
      const spots=[];
      function candidate(x,y,side) {
        const wall=W.getObj(x,y);
        if (wall?.t!==O.WALL || wall.b!==b.id) return;
        const o=W.getObj(x+(side==='R'?1:0),y+(side==='L'?1:0));
        if (o && (D[o.t].h>40 || o.t===O.TV)) return;
        spots.push(W.idx(x,y)*2+(side==='R'?1:0));
      }
      for (let x=r.x0;x<=r.x1;x++) candidate(x,r.y0-1,'L');
      for (let y=r.y0;y<=r.y1;y++) candidate(r.x0-1,y,'R');
      if (!spots.length) continue;
      const i=(b.id+r.x0+r.y0)%spots.length;
      const motifs=['landscape','sailboat','flowers'];
      art.set(spots[i],motifs[(b.id+(r.type==='bed'?1:0))%motifs.length]);
      if (r.type==='living' && spots.length>2) art.set(spots[(i+2)%spots.length],'clock');
    }
    return art;
  }
  function wallDetail(b, tx, ty, kind, side) {
    if (kind==='doorOpen' && W.getObj(tx,ty)?.partition) return 'interiorDoor';
    if (b?.finishes && (side==='L' ? ty<b.y+b.h-1 : tx<b.x+b.w-1)) {
      const finish=faceFinish(b,tx,ty,side);
      if (side==='L' && kind==='plain' && W.getObj(tx,ty+1)?.style==='vanity') return 'mirror';
      if (finish.includes('|') || finish===finishes.bath.mat) return '';
      if (finish===finishes.kitchen.mat && kind==='plain') return 'backsplash';
      if (kind==='plain' && side==='L' && (W.getObj(tx-1,ty+1)?.style==='range' ||
          W.getObj(tx+1,ty+1)?.style==='range')) return '';
      if (kind==='plain') {
        if (!b.wallArt) b.wallArt=houseArt(b);
        return b.wallArt.get(W.idx(tx,ty)*2+(side==='R'?1:0)) || '';
      }
    }
    if (b?.kind==='house' && (side==='L' ? ty===b.y : tx===b.x)) {
      if (kind==='window') return b.id&1 ? 'drapeRed' : 'drapeBlue';
      if (kind!=='plain') return '';
      const south=side==='L', offset=south ? tx-b.x : ty-b.y;
      const target=2+(b.id+(south?1:0))%3;
      const wall=south ? W.getObj(b.x+target,b.y) : W.getObj(b.x,b.y+target);
      // The fallback stays fixed when a door opens or a window breaks.
      if (offset===(wall?.t===O.WALL ? target : target-1)) {
        return south === (b.id%3!==0) ? 'landscape' : 'clock';
      }
      return '';
    }
    if (!b || (side === 'L' ? ty !== b.y+b.h-1 : tx !== b.x+b.w-1)) return '';
    if (kind !== 'plain') return b.shop || 'trim';
    if (side === 'L' && tx === b.x+b.w-1) return 'drain';
    if (side === 'R' && ty === b.y+1 && (b.shop || b.id%3 === 0)) return 'ac';
    if (U.hash2(tx,ty,W.seed+41)<.055)
      return ['SOS','HELP','KEEP OUT','QUARANTINE','NO FOOD'][Math.floor(U.hash2(tx,ty,77)*5)];
    return (tx*17+ty*31+b.id)%9 === 0 ? 'crack' : 'trim';
  }
  function drawWall(o, d, tx, ty, a, player) {
    const wh = C.WH, Wl = DSZ.Walls;
    // Narrow partitions meet the inside face of the shell. Keep that face
    // continuous behind the join instead of cutting a full-width hole in it.
    const south=W.getObj(tx,ty+1), east=W.getObj(tx+1,ty);
    const nS=!o.partition && south?.partition ? null : south;
    const nE=!o.partition && east?.partition ? null : east;
    const wallS = nS && D[nS.t].wall && !(nS.fa < 0.5 && o.fa >= 0.5), wallE = nE && D[nE.t].wall && !(nE.fa < 0.5 && o.fa >= 0.5);
    let v = o.v | 0; if (o.t === O.WINDOW && o.broken) v = 1;
    const kind = wallKind(o), mat0 = wallMat(o), ex = (tx - ty) * 32, ey = (tx + ty) * 16;
    if (a < 0.99) ctx.globalAlpha = a;
    const natural = o.b && o.t < O.BWALL_W;
    const sInner = natural && W.inb(tx, ty + 1) && W.room[(ty + 1) * C.W + tx] === o.b;
    const eInner = natural && W.inb(tx + 1, ty) && W.room[ty * C.W + tx + 1] === o.b;
    const b = natural ? W.blds[o.b] : null;
    // Section the walls facing the camera, retaining their sill and cap.
    let cut=0;
    if (b?.split && b.roofA<.5) {
      if (tx===b.x+b.w-1 || ty===b.y+b.h-1) cut=10;
      else if (o.partition) {
        const behind=ty===b.split ? player.y<ty+.5 :
          player.x<tx+.5 || (!b.south && player.y<b.split+.5);
        if (behind) cut=o.t===O.DOOR && !o.open ? 42 : 19;
      }
    }
    let mask=0;
    if (b) {
      const west=W.getObj(tx-1,ty), north=W.getObj(tx,ty-1);
      if (west && D[west.t].wall && (o.partition || !west.partition)) mask|=1;
      if (nE && D[nE.t].wall) mask|=2;
      if (north && D[north.t].wall && (o.partition || !north.partition)) mask|=4;
      if (nS && D[nS.t].wall) mask|=8;
      if (o.partition) {
        if ((mask&1) && !west.partition) mask|=16;
        if ((mask&2) && !nE.partition) mask|=32;
        if ((mask&4) && !north.partition) mask|=64;
        if ((mask&8) && !nS.partition) mask|=128;
      }
    }
    const drawS = !wallS || !!(mask&3), drawE = !wallE || !!(mask&12);
    // Doors, windows, shop fronts and garages are an opening in a wall: the art belongs on a
    // single face. When a tile shows two faces (a freestanding block, or both neighbours open)
    // we keep the special art on the outward face and draw a plain wall on the other, so a door
    // or window never appears on two sides of the same block.
    let sKind = kind, eKind = kind;
    if (kind !== 'plain' && drawS && drawE) {
      let useS;
      if (natural) { const sExt = !sInner, eExt = !eInner; useS = !(eExt && !sExt); } // prefer the exterior face; tie -> south
      else useS = (o.f & 1) ? false : true; // base blocks: rotation picks the visible face
      sKind = useS ? kind : 'plain'; eKind = useS ? 'plain' : kind;
    }
    if (b && kind!=='plain') {
      if ((mask&3)===3 && (mask&12)!==12) { sKind=kind; eKind='plain'; }
      if ((mask&12)===12 && (mask&3)!==3) { eKind=kind; sKind='plain'; }
    }
    const smat = sInner && b?.finishes ? faceFinish(b,tx,ty,'L') : (sInner || o.inner) ? (o.imat || mat0) : mat0;
    const emat = eInner && b?.finishes ? faceFinish(b,tx,ty,'R') : (eInner || o.inner) ? (o.imat || mat0) : mat0;
    const topColor = !b || b.roofA < 0.98 || o.fa < 0.9 ? (o.t >= O.BWALL_W ? (o.t === O.BWALL_M ? '#7a8088' : '#8a6a44') : '#5a5650') : null;
    const damage = D[o.t].base ? Wl.damage(o) : 0;
    let parts = wallParts.get(o);
    const layout=mask+(wallS?256:0)+(wallE?512:0)+cut*1024;
    if (!parts || parts.layout!==layout || parts.damage !== damage || parts.drawS !== drawS || parts.drawE !== drawE || parts.smat !== smat || parts.emat !== emat || parts.sKind !== sKind || parts.eKind !== eKind || parts.v !== v || parts.topColor !== topColor) {
      parts = { layout, drawS, drawE, smat, emat, sKind, eKind, v, topColor, damage,
        left: drawS ? Wl.get(facadeMat(b,smat), sKind, 'L', v, damage || wallDetail(b,tx,ty,sKind,'L')) : null,
        right: drawE ? Wl.get(facadeMat(b,emat), eKind, 'R', v, damage || wallDetail(b,tx,ty,eKind,'R')) : null,
        top: !b && topColor ? Wl.top(topColor) : null };
      if (b) {
        const ax=tx===b.x?0:tx===b.x+b.w-1?2:1, ay=ty===b.y?0:ty===b.y+b.h-1?2:1;
        parts.block=Wl.slim(parts.left,parts.right,topColor,mask,ax,ay,wallS,wallE,o.partition,cut,kind);
      }
      wallParts.set(o, parts);
    }
    if (b || a >= 0.99 && (parts.left && parts.right || parts.top && (parts.left || parts.right))) {
      if (parts.block === undefined) parts.block = Wl.join(parts.left, parts.right, parts.top);
      if (parts.block) { ctx.drawImage(parts.block, ex - 32, ey - wh); R.stats.wallDraws++; }
    } else {
      if (parts.left) { ctx.drawImage(parts.left, ex - 32, ey + 16 - wh); R.stats.wallDraws++; }
      if (parts.right) { ctx.drawImage(parts.right, ex, ey + 16 - wh); R.stats.wallDraws++; }
      if (parts.top) { ctx.drawImage(parts.top, ex - 32, ey - wh); R.stats.wallDraws++; }
    }
    ctx.globalAlpha = 1;
    if (o.t === O.WINDOW && v === 3 && !o.broken) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.25 * a; ctx.drawImage(sprites.glow, ex - 22, ey - 60, 44, 44); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; }
    if (o.hit > 0) { o.hit -= 0.06; ctx.globalAlpha = Math.min(0.5, o.hit); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(ex, ey - wh + 16); ctx.lineTo(ex + 32, ey - wh + 32); ctx.lineTo(ex + 32, ey + 16); ctx.lineTo(ex, ey + 32); ctx.lineTo(ex - 32, ey + 16); ctx.lineTo(ex - 32, ey - wh + 32); ctx.fill(); ctx.globalAlpha = 1; }
  }
  const roofPat = {};
  function roofTile(color, v) {
    const k = color + v; let c = roofPat[k]; if (c) return c;
    const [cc, x] = U.canvas2d(66, 34), r = U.mulberry32(v * 77 + color.length);
    x.fillStyle = color; x.beginPath(); x.moveTo(33, 0); x.lineTo(66, 17); x.lineTo(33, 34); x.lineTo(0, 17); x.closePath(); x.fill();
    x.save(); x.clip();
    for (let i = 0; i < 70; i++) { x.fillStyle = r() < 0.5 ? 'rgba(0,0,0,' + (0.04 + r() * 0.1) + ')' : 'rgba(255,255,255,' + (0.02 + r() * 0.05) + ')'; x.fillRect(r() * 66, r() * 34, 2 + r() * 8, 1 + r() * 2); }
    x.setTransform(.5,.25,-.5,.25,33,1);
    const metal = color === '#4a4e52' || color === '#33353a' || color === '#3a3c40';
    if (metal) {
      for (let col = 0; col < 64; col += 16) {
        x.fillStyle = '#14141a77'; x.fillRect(col,0,3,64);
        x.fillStyle = '#ffffff30'; x.fillRect(col+3,0,2,64);
        x.fillStyle = '#221d19aa'; x.fillRect(col+3,8,2,3);
      }
    } else {
      for (let row = 0; row < 64; row += 16) {
        x.fillStyle = '#14131866'; x.fillRect(0,row,64,3);
        x.fillStyle = '#ffffff19'; x.fillRect(0,row+3,64,2);
        for (let col = (row / 16 % 2)*16; col < 64; col += 32) {
          x.fillStyle = '#16161d55'; x.fillRect(col,row,2,16);
          x.fillStyle = r() < .5 ? '#00000013' : '#ffc9950d'; x.fillRect(col+2,row+4,30,12);
        }
      }
    }
    x.restore();
    roofPat[k] = cc; return cc;
  }
  function drawRoof(b, tx, ty) {
    const ex = (tx - ty) * 32, ey = (tx + ty) * 16, wh = C.WH;
    ctx.globalAlpha = b.roofA;
    const edge = tx === b.x || ty === b.y || tx === b.x + b.w - 1 || ty === b.y + b.h - 1;
    // cache the 4 roof tile variants per building (no per-tile key building)
    let rt = b._rt;
    if (!rt) { rt = b._rt = [roofTile(b.roof, 0), roofTile(b.roof, 1), roofTile(b.roof, 2), roofTile(b.roof, 3)]; }
    ctx.drawImage(rt[(tx * 7 + ty * 13) & 3], ex - 33, ey - wh - 1);
    if (edge) roofTrim(ctx, b, tx, ty, ex, ey - wh);
    if (roofFixture(b, tx+ty) === tx) drawFixture(ctx,b,ex,ey-wh+16);
    ctx.globalAlpha = 1;
  }
  // Only the strip carrying a chimney needs extra transparent headroom.
  function roofFixture(b, depth) {
    if (b.kind !== 'house' || b.id%4 === 0) return -1;
    const tx = b.x + (b.id%2 ? 2 : b.w-3);
    return depth === tx+b.y+2 ? tx : -1;
  }
  function drawFixture(x,b,px,py) {
    x.save(); x.translate(px,py);
    function face(color,...points) {
      x.fillStyle=color; x.beginPath(); x.moveTo(points[0],points[1]);
      for (let i=2;i<points.length;i+=2) x.lineTo(points[i],points[i+1]);
      x.fill();
    }
    face('#16141a70',-12,0,0,7,30,0,18,-6);
    if (b.id%3 === 0) {
      x.fillStyle='#24272a'; x.fillRect(6,-45,2,46);
      x.fillStyle='#a8aaa4'; x.fillRect(6,-45,1,44);
      for (let y=-43;y<-24;y+=7) {
        face('#222528',-5,y+5,19,y-6,19,y-4,-5,y+7);
        face('#c5c6be',-5,y+5,19,y-6,19,y-5,-5,y+6);
      }
    }
    for (let i=0;i<5;i++) {
      const y=-i*5;
      face('#492e29',-10,y,0,y+5,10,y,10,y-6,-10,y-6);
      face(i%2?'#a66146':'#97523d',-10,y-1,0,y+4,0,y,-10,y-5);
      face('#68392e',0,y+4,10,y-1,10,y-5,0,y);
    }
    face('#383437',-12,-25,0,-19,12,-25,12,-21,0,-15,-12,-21);
    face('#afa594',-12,-25,0,-31,12,-25,0,-19);
    face('#252328',-7,-25,0,-28,7,-25,0,-22);
    x.restore();
  }
  function roofTrim(x, b, tx, ty, px, py) {
    x.save(); x.translate(px,py);
    const sides = [ty === b.y, tx === b.x+b.w-1, ty === b.y+b.h-1, tx === b.x];
    const corners = [[0,0],[32,16],[0,32],[-32,16]];
    for (let i=0; i<4; i++) if (sides[i]) {
      x.beginPath(); x.moveTo(...corners[i]); x.lineTo(...corners[(i+1)%4]);
      x.strokeStyle = '#151619d9'; x.lineWidth = 4; x.stroke();
      x.strokeStyle = '#999385b0'; x.lineWidth = 1.2; x.stroke();
    }
    x.restore();
  }
  function roofStrip(b, depth) {
    let rows = roofStrips.get(b);
    if (!rows) { rows = new Map(); roofStrips.set(b, rows); }
    let strip = rows.get(depth); if (strip) return strip;
    if (roofBakeBudget <= 0) return null;
    roofBakeBudget--;
    const tiles = []; let minX = Infinity, maxX = -Infinity;
    for (let ty = b.y; ty < b.y + b.h; ty++) {
      const tx = depth - ty;
      if (tx < b.x || tx >= b.x + b.w || W.room[ty * C.W + tx] !== b.id) continue;
      const ex = (tx - ty) * 32;
      tiles.push([tx, ty, ex]); minX = Math.min(minX, ex); maxX = Math.max(maxX, ex);
    }
    if (!tiles.length) return null;
    const fixture = roofFixture(b, depth), pad = fixture < 0 ? 0 : 36;
    const ox = minX - 33, oy = depth * 16 - C.WH - 1 - pad;
    const [c, x] = U.canvas2d(maxX - minX + 66, 34 + pad);
    if (pad) x.translate(0,pad);
    let rt = b._rt;
    if (!rt) rt = b._rt = [roofTile(b.roof, 0), roofTile(b.roof, 1), roofTile(b.roof, 2), roofTile(b.roof, 3)];
    for (const [tx, ty, ex] of tiles) {
      const px = ex - ox;
      x.globalAlpha = 1; x.drawImage(rt[(tx * 7 + ty * 13) & 3], px - 33, 0);
      if (tx === b.x || ty === b.y || tx === b.x + b.w - 1 || ty === b.y + b.h - 1) {
        roofTrim(x, b, tx, ty, px, 1);
      }
      if (tx === fixture) drawFixture(x,b,px,17);
    }
    strip = { c, x: ox, y: oy, frame: -1 }; rows.set(depth, strip);
    return strip;
  }

  // ---------------------------------------------------------------- entities
  const CH_SCALE = 0.9; // characters drawn at 90% so cars, doors and props read correctly
  const corpseSprites = new WeakMap();
  // Cache hits are free of the bake limit. On a burst, reuse the previous pose until
  // this zombie's turn. A newcomer can borrow a same-type sprite for its first frames.
  const crowdSamples = new Map(), pending = [];
  DSZ.on('newgame', () => { crowd = false; crowdSamples.clear(); pending.length = visibleZombies.length = 0; });
  function prepareCrowd(p) {
    const fig = DSZ.Fig;
    pending.length = 0;
    for (const z of visibleZombies) {
      const dx = z.x - p.x, dy = z.y - p.y;
      z.simpleShadow = dx * dx + dy * dy > 9;
      const hit = fig.get(z.spec, z.ang, z.pose, true);
      if (hit) { z.sprite = hit; z.waitPose = 0; continue; }
      z.waitPose = (z.waitPose || 0) + 1;
      z.priority = z.waitPose + (dx * dx + dy * dy < 16 ? 4 : 0) + (!z.sprite ? 6 : 0);
      pending.push(z);
    }
    pending.sort((a, b) => b.priority - a.priority);
    let budget = 4;
    for (const z of pending) {
      const fallback = z.sprite || (z.simpleShadow && crowdSamples.get(z.type));
      if (budget > 0 || !fallback || z.atkT > 0 || z.lie) {
        z.sprite = fig.get(z.spec, z.ang, z.pose);
        z.waitPose = 0;
        if (!z.lie && z.atkT <= 0) crowdSamples.set(z.type, z.sprite);
        budget--;
      } else z.sprite = fallback;
    }
  }
  function drawZombie(z, S) {
    const settled = z.dead && z.deadT <= 0;
    let s = settled ? corpseSprites.get(z) : (crowd && !z.dead ? z.sprite : null);
    if (!s) { s = DSZ.Fig.get(z.spec, z.ang, z.pose); if (settled) { corpseSprites.set(z, s); DSZ.Fig.forget(z.spec); } }
    z.sprite = s;
    const i = iso(z.x, z.y), sc = (z.sc || 1) * CH_SCALE;
    ctx.globalAlpha = z.alpha === undefined ? 1 : z.alpha;
    ctx.drawImage(s.c, i[0] - s.ox * sc, i[1] - s.oy * sc, s.c.width * sc, s.c.height * sc);
    if (z.flash > 0) { ctx.globalAlpha = Math.min(1, z.flash) * 0.75; ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(whiteSil(s), i[0] - s.ox, i[1] - s.oy); ctx.globalCompositeOperation = 'source-over'; }
    if (z.burn > 0) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.8; const f = 0.8 + 0.2 * Math.sin(T * 25 + z.seed); ctx.drawImage(sprites.fire, i[0] - 16 * f, i[1] - 52 * f, 32 * f, 44 * f); ctx.globalCompositeOperation = 'source-over'; }
    ctx.globalAlpha = 1;
  }
  function drawCar(c, S) {
    const s = DSZ.CarArt.get(c.kind,c.color,c.state,c.ang), i = iso(c.x,c.y);
    ctx.save(); ctx.translate(...i);
    ctx.fillStyle = '#09090c70'; ctx.fill(s.footprint);
    ctx.translate(0,-(c.bounce || 0));
    ctx.drawImage(s.c,-s.ox,-s.oy);
    if (Math.abs(c.speed) > .08) for (const [x,y] of s.hubs) {
      ctx.save(); ctx.translate(x,y);
      ctx.transform(s.axle[0],s.axle[1],0,-ZU,0,0);
      ctx.rotate(c.wheelPhase || 0); ctx.fillStyle='#ced4d8';
      for (let j=0;j<3;j++) { ctx.fillRect(.048,-.013,.09,.026); ctx.rotate(Math.PI*2/3); }
      ctx.restore();
    }
    ctx.globalCompositeOperation = 'lighter';
    const brake = c.braking && S.player.driving === c;
    if (!c.dead && (c.lightsOn || (!s.front && (brake || c.rev)))) {
      const size = s.front ? 19 : brake || c.rev ? 15 : 8;
      const glow = s.front ? sprites.beam : c.rev ? sprites.glow : sprites.stop;
      for (const [x,y] of s.lamps) ctx.drawImage(glow,x-size,y-size,size*2,size*2);
    }
    if (s.bar && c.sirenOn) {
      const phase = Math.sin(T*8), [x,y] = s.bar[phase>0 ? 0 : 1];
      ctx.globalAlpha = Math.abs(phase);
      ctx.drawImage(phase>0 ? sprites.stop : sprites.blue,x-26,y-26,52,52);
    }
    if (c.fire) {
      ctx.globalAlpha = .9;
      for (let k=-1;k<=1;k++) {
        const sz = 39 + 7*Math.sin(T*21+(c.seed||0)+k);
        const t = c.dead ? k*.8 : .9+k*.2;
        ctx.drawImage(sprites.fire,s.hood[0]*t+k*7-sz/2,s.hood[1]+k*3-sz*.9,sz,sz*1.3);
      }
    }
    if (c.flash > 0) { ctx.globalAlpha = c.flash*.5; ctx.drawImage(whiteSil(s),-s.ox,-s.oy); }
    ctx.restore();
  }
  function drawDrop(d, S) {
    const i = iso(d.x, d.y), ic = DSZ.Icons.get(d.item.id), bob = Math.sin(T * 3 + d.x * 5) * 1.5;
    ctx.globalAlpha = 0.45; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(i[0], i[1], 9, 4.5, 0, 0, 7); ctx.fill();
    ctx.globalAlpha = 1; const s = 26; ctx.drawImage(ic, i[0] - s / 2, i[1] - s + 2 - 4 - bob, s, s);
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.16 + 0.08 * Math.sin(T * 4 + d.y); ctx.drawImage(sprites.glow, i[0] - 18, i[1] - 24, 36, 36); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  }
  const playerSpecs = new WeakMap(), emptyLook = {};
  function playerSprite(p) {
    const look = p.look || emptyLook;
    let spec = playerSpecs.get(look);
    if (!spec) { spec = DSZ.Fig.playerSpec(look); playerSpecs.set(look, spec); }
    return DSZ.Fig.get(spec, p.ang, p.pose);
  }
  function drawPlayer(S) {
    const p = S.player, s = playerSprite(p), spec = playerSpecs.get(p.look || emptyLook);
    p.sprite = s;
    const i = iso(p.x, p.y);
    // A vault lifts the whole body, but the pose alone cannot move the sprite: it only moves
    // joints inside it. The camera height conversion is ZU px per world unit, and the figure is
    // drawn at CH_SCALE, so the two multiply. The shadow stays on the ground (it is cast from
    // p.x/p.y in the pass above), which is what sells the height.
    const lift = p.pose && p.pose.legs === 'vault'
      ? Math.sin(U.clamp((p.pose.af || 0) / 8, 0, 1) * Math.PI) * DSZ.VAULT_LIFT * ZU * CH_SCALE
      : 0;
    // Held item (hand anchor scaled with the sprite). When the holding hand is on the far side
    // of the body, draw the item first so the torso covers it as the player rotates; the near
    // hand keeps drawing on top. Without this, weapons passed straight through the figure.
    const it = p.heldDef?.type === 'light' || (p.pose.legs === 'vault' && p.heldDef?.type === 'melee') ? null : p.heldDef;
    const light = p.handLight;
    const leftLight = light && DSZ.Fig.lightLeft(p.pose);
    const farLight = light && (leftLight ? s.hand2D : s.handD) < s.bodyD+.012;
    const drawLight = () => {
      const hand = leftLight ? s.hand2 : s.hand;
      drawHeld(light,p,i[0]+hand[0]*CH_SCALE,i[1]-lift+hand[1]*CH_SCALE,S,spec.skin);
    };
    // A left-hand swing is anchored to the left hand for every held melee weapon, not only for
    // the two-handed bat/spear. One-handed weapons used to stay glued to the right hand while
    // the left arm swung, which read as two separate strikes.
    const leftHeld = !!it && !!p.pose && p.pose.arms === 'swingL';
    const heldAnchor = leftHeld ? s.hand2 : s.hand;
    // Normal depth order for every weapon: when the holding hand is nearer the camera, draw the
    // weapon first so the hand sits over the grip; when it is farther, the weapon covers it.
    // SMG: behind the head at rear angles, in front of the off hand at side angles.
    const depthBias = it && it.id === 'smg' ? (Math.cos(p.ang) < -0.2 ? 0.07 : 0.012) : 0.012;
    const farHand = !!it && (leftHeld ? s.hand2D : s.handD) < s.bodyD + depthBias;
    const drawHeldItem = () => {
      if (!it) return;
      const hx = i[0] + heldAnchor[0] * CH_SCALE, hy = i[1] - lift + heldAnchor[1] * CH_SCALE;
      const other = leftHeld ? s.hand : s.hand2;
      const hx2 = i[0] + other[0] * CH_SCALE, hy2 = i[1] - lift + other[1] * CH_SCALE;
      drawHeld(it, p, hx, hy, S, spec.skin, hx2, hy2);
    };
    if (farHand) drawHeldItem();
    if (farLight) drawLight();
    ctx.save(); ctx.translate(i[0], i[1] - lift); ctx.scale(CH_SCALE, CH_SCALE); ctx.drawImage(s.c, -s.ox, -s.oy); ctx.restore();
    if (it && !farHand) drawHeldItem();
    if (light && !farLight) drawLight();
    if (p.flash > 0) { ctx.globalAlpha = p.flash * 0.35; ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(whiteSil(s), i[0] - s.ox, i[1] - lift - s.oy); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; }
    if (p.hurt > 0) { ctx.globalAlpha = Math.min(0.5, p.hurt); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = '#f00'; ctx.drawImage(whiteSil(s), i[0] - s.ox, i[1] - lift - s.oy); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; }
  }
  // Old bolt-action rifle sprite, kept only as a rollback option until the new model is approved.
  const rifleLegacyDraw = W => {
    const { segT, P0, ctx, TOT, col, dark, wood } = W;
    segT(TOT * -0.26, TOT * 0.58, 0, 0, 3.2, wood); // wooden stock
    segT(TOT * 0.58, TOT * 0.92, 0, 0, 2.7, col); // steel action
    segT(TOT * 0.92, TOT * 1.1, 0, 0, 1.5, dark); // barrel
    const g0 = P0(TOT * -0.02, 1.1), g1 = P0(TOT * -0.06, 4.5);
    ctx.strokeStyle = dark; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(g0[0], g0[1]); ctx.lineTo(g1[0], g1[1]); ctx.stroke(); // grip
    ctx.fillStyle = dark; ctx.beginPath(); ctx.arc(P0(TOT * 0.64, -1.9)[0], P0(TOT * 0.64, -1.9)[1], 1.3, 0, 7); ctx.fill(); // bolt handle
  };

  // weapon definition table: each entry holds the displayed length (world units),
  // stroke thickness and a draw function receiving the weapon-space helpers.
  // Adding a weapon = a new entry; visual dims are separate from gameplay range/damage.
  // entries receive (W) = { segT, P0, seg, hl, ctx, TOT, th, col, dark, wood, tipx, tipy, p, it }
  const WEAPON_FIGS = {
    // guns -----------------------------------------------------------------
    // Compact semi-auto pistol. TEST VERSION: grip and sights use screen-vertical offsets so
    // they stay below/above the slide at every heading, with an ejection port, serrations and
    // a pale front post. Gameplay and aim animation are unchanged.
    pistol: { len: 0.2, th: 2.6, grip: 3, muzzleT: 1.02, draw: W => {
      const { segT, P0, seg, hl, ctx, TOT, col, dark } = W;
      const pale = '#b9bec4';
      const V = (t, n) => { const q = P0(t, 0); return [q[0], q[1] + n]; };
      const segV = (t0, t1, n0, n1, w, c) => { const A2 = V(t0, n0), B2 = V(t1, n1); seg(A2[0], A2[1], B2[0], B2[1], w, c); };
      // slide and a slightly darker muzzle face
      const slide = W.kick * 2.3;
      segT(-1.6 - slide, TOT * .92 - slide, 0, 0, 3.2, '#565f69');
      segT(TOT * .91 - slide, TOT * 1.02, 0, 0, 1.6, '#24272b');
      segV(TOT * .28, TOT * .39, 3.1, .9, .8, '#25292d');
      // ejection port and three rear slide serrations, all above the slide
      segT(TOT * 0.3, TOT * 0.43, -0.8, -0.8, 0.8, '#1c1e21');
      for (const t of [0.14, 0.18, 0.22]) segV(TOT * t, TOT * t, -0.9, -2.0, 0.6, 'rgba(255,255,255,0.16)');
      // grip always hangs below the slide, regardless of angle
      const g0 = V(TOT * 0.12, 0.8), g1 = V(TOT * 0.02, 5.2);
      seg(g0[0], g0[1], g1[0], g1[1], 2.6, dark);
      const t0 = V(TOT * 0.06, 1.6), t1 = V(TOT * 0.08, 3.2);
      seg(t0[0], t0[1], t1[0], t1[1], 0.6, 'rgba(255,255,255,0.12)');
      // rear notch and a pale front post above the slide
      const rs = V(-slide, -1.9);
      ctx.fillStyle = dark; ctx.fillRect(rs[0] - 0.9, rs[1] - 1, 1.8, 1.8);
      const fs = V(TOT * 0.94, -1.7);
      ctx.fillStyle = pale; ctx.fillRect(fs[0] - 0.7, fs[1] - 0.8, 1.4, 1.4);
      hl(V(TOT * 0.2, -0.9)[0], V(TOT * 0.2, -0.9)[1], V(TOT * 0.85, -0.9)[0], V(TOT * 0.85, -0.9)[1], 0.8);
    } },
    // Compact SMG with a folding stock and straight magazine.
    smg: { len: 0.42, th: 2.6, grip: 3, muzzleT: 1.02, draw: W => {
      const { segT, P0, seg, hl, ctx, TOT, col, dark } = W;
      const pale = '#b9bec4', steel = '#35393e';
      const V = (t, n) => { const q = P0(t, 0); return [q[0], q[1] + n]; };
      const segV = (t0, t1, n0, n1, w, c) => { const A2 = V(t0, n0), B2 = V(t1, n1); seg(A2[0], A2[1], B2[0], B2[1], w, c); };
      // boxy receiver with an ejection port and three vent slots above it
      segT(TOT * -0.16, TOT * 0.8, 0, 0, 3.2, '#48505a');
      segT(TOT * 0.2, TOT * 0.36, -0.9, -0.9, 0.8, '#1c1e21');
      for (const t of [0.42, 0.52, 0.62]) segV(TOT * t, TOT * t, -1.1, -2.0, 0.6, 'rgba(255,255,255,0.14)');
      // short barrel in a slightly different steel tone
      segT(TOT * 0.8, TOT * 1.02, 0, 0, 1.6, steel);
      // magazine and grip always hang below the receiver
      if (!W.magOut) {
        segV(TOT * .3, TOT * .34, 2.2, 8, 2.5, '#34383d');
        segV(TOT * .28, TOT * .38, 8, 8, 1.7, '#141518');
      }
      segV(TOT * -0.02, TOT * -0.05, 1.5, 2.9, 2.3, dark);
      segT(TOT * -.43, TOT * -.16, 0, 0, 1.5, '#656c70');
      segV(TOT * -.43, TOT * -.43, -1.4, 3.2, 1.9, dark);
      segT(TOT * .94, TOT * 1.02, 0, 0, 2.4, '#292d31');
      // rear notch and a small pale front post above the receiver
      const rs = V(TOT * 0.6, -2);
      ctx.fillStyle = dark; ctx.fillRect(rs[0] - 1, rs[1] - 1, 2, 2);
      const fs = V(TOT * 0.92, -1.8);
      ctx.fillStyle = pale; ctx.fillRect(fs[0] - 0.7, fs[1] - 0.8, 1.4, 1.4);
      hl(V(TOT * 0, -0.9)[0], V(TOT * 0, -0.9)[1], V(TOT * 0.75, -0.9)[0], V(TOT * 0.75, -0.9)[1], 0.9);
    } },
    // Pump shotgun: the ribbed fore-end follows the support hand.
    shotgun: { len: 0.42, th: 3, grip: 0, muzzleT: .84, visualMuzzleT: 1.16, draw: W => {
      const { segT, P0, seg, ctx, TOT, dark, wood, V, segV, muzzleT } = W;
      const pn = 1.9;
      // tapered wooden stock
      const s0 = P0(TOT * -0.44, -2.6), s1 = P0(TOT * -0.12, -1.6);
      const s2 = P0(TOT * -0.12, 1.6), s3 = P0(TOT * -0.44, 2.6);
      ctx.fillStyle = wood; ctx.beginPath(); ctx.moveTo(s0[0], s0[1]);
      for (const q of [s1, s2, s3]) ctx.lineTo(q[0], q[1]);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 1; ctx.stroke();
      // rubber butt pad and a soft wood highlight along the comb
      const bp0 = P0(TOT * -0.45, -2.7), bp1 = P0(TOT * -0.45, 2.7);
      seg(bp0[0], bp0[1], bp1[0], bp1[1], 2.2, '#18181a');
      const c0 = P0(TOT * -0.4, -2.15), c1 = P0(TOT * -0.14, -1.3);
      seg(c0[0], c0[1], c1[0], c1[1], 0.9, 'rgba(220,180,120,0.35)');
      // receiver with a small ejection-port glint
      segT(TOT * -0.14, TOT * 0.18, 0, 0, 3.4, dark);
      segT(TOT * 0.02, TOT * 0.13, -1.1, -1.1, 1, '#757a82');
      const g0 = P0(TOT * -0.06, 1), g1 = P0(TOT * -0.08, 2.2);
      seg(g0[0], g0[1], g1[0], g1[1], 1.6, dark);
      // barrel and magazine in two slightly different steel tones
      segV(TOT*.15,TOT*.82,pn,pn,1.35,'#454950');
      segV(TOT*.79,TOT*.83,pn,pn,1.55,'#25272a');
      segT(TOT*.16,TOT*muzzleT,0,0,1.85,'#41474e');
      ctx.strokeStyle='#909ba4'; ctx.lineWidth=.48;
      ctx.beginPath(); ctx.moveTo(...V(TOT*.19,-.55)); ctx.lineTo(...V(TOT*(muzzleT-.04),-.55)); ctx.stroke();
      // Keep the fore-end under the support hand throughout the pump stroke.
      const center=.395-W.action*.165;
      segV(TOT*(center-.145),TOT*(center+.145),pn,pn,2.95,'#a06334');
      ctx.strokeStyle='#52331f'; ctx.lineWidth=.55;
      for (const offset of [-.125,-.075,-.025,.025,.075,.125]) {
        const t=TOT*(center+offset);
        ctx.beginPath(); ctx.moveTo(...V(t,pn-1)); ctx.lineTo(...V(t,pn+1)); ctx.stroke();
      }
      // brass bead front sight just behind the muzzle
      const bead = V(TOT * (muzzleT-.055), -pn * .82);
      ctx.fillStyle = '#e8c66a'; ctx.beginPath(); ctx.arc(bead[0], bead[1], 0.8, 0, 7); ctx.fill();
    } },
    // Hunting rifle with a moving bolt above the walnut stock.
    rifle: { len: .56, th: 3, grip: 3, muzzleT: .9, visualMuzzleT: .99, draw: W => {
      const { P0, V, ctx, TOT, muzzleT, action } = W;
      const stock=(t,n)=>P0(TOT*t,n), at=(t,n)=>V(TOT*t,n);
      const line=(a,b,w,col)=>{
        ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b);
        ctx.lineWidth=w; ctx.strokeStyle=col; ctx.stroke();
      };
      // Round the comb into the grip and leave room for the cheek above it.
      const walnut=ctx.createLinearGradient(...stock(-.23,-2),...stock(-.23,3));
      walnut.addColorStop(0,'#bb7c48'); walnut.addColorStop(.52,'#884728'); walnut.addColorStop(1,'#532d20');
      ctx.beginPath(); ctx.moveTo(...stock(-.35,-1.7));
      ctx.bezierCurveTo(...stock(-.21,-2.5),...stock(-.18,-.46),...stock(-.045,-.85));
      ctx.lineTo(...stock(.08,-.85)); ctx.lineTo(...stock(.08,1.52));
      ctx.quadraticCurveTo(...stock(-.01,1.38),...stock(-.05,3.3));
      ctx.lineTo(...stock(-.115,3.12));
      ctx.quadraticCurveTo(...stock(-.115,1.38),...stock(-.345,3.02));
      ctx.closePath(); ctx.strokeStyle='#321e17'; ctx.lineWidth=.95; ctx.stroke();
      ctx.fillStyle=walnut; ctx.fill();
      line(stock(-.35,-1.72),stock(-.345,3),1.22,'#1c1c20');
      line(stock(-.31,-1.34),stock(-.18,-.88),.38,'#db9e68');
      // Continuous walnut bedding below the blued barrel.
      line(at(.015,1),at(.58,1.14),3.12,'#40251b');
      line(at(.015,1),at(.58,1.14),2.36,'#975634');
      line(at(.27,1.48),at(.565,1.58),.42,'#cb8854');
      line(at(.17,0),at(muzzleT,0),2.12,'#171b21');
      line(at(.19,-.32),at(muzzleT-.018,-.32),.68,'#687480');
      line(at(-.015,-.36),at(.245,-.36),2.76,'#242a31');
      // The bolt slides along the barrel, with the knob lifting on extraction.
      const bolt=.10-.145*action, knob=at(bolt-.032,1.65-4.9*action);
      line(at(bolt,-.87),at(bolt+.125,-.87),1.06,'#939ea7');
      line(at(bolt,-1.17),at(bolt+.11,-1.17),.34,'#dbe1e3');
      line(at(bolt,-.73),knob,.91,'#191b20');
      ctx.fillStyle='#24282e'; ctx.beginPath(); ctx.arc(...knob,.98,0,7); ctx.fill();
      line([knob[0]-.29,knob[1]-.42],[knob[0]+.12,knob[1]-.42],.35,'#9da6ae');
      line(at(.215,-1.72),at(.255,-1.72),1.08,'#15191d');
      const post=muzzleT-.045;
      line(at(post,-.55),at(post,-2.04),.85,'#171a1f');
      line(at(post,-2.05),at(post,-2.2),.67,'#deb675');
    } },
    // Modern assault rifle: collapsible stock, flat-top rail, vented handguard, muzzle brake,
    // curved magazine, pistol grip and a small reflex sight. Drawn in weapon space like the
    // other guns, so it follows the same aim/animation and iso-camera projection.
    arifle: { len: 0.5, th: 3, grip: 4, muzzleT: 1.07, draw: W => {
      const { segT, P0, seg, hl, ctx, TOT, col, dark, px, py, tipx, tipy, fx, fy, p } = W;
      // Only the parts that hang below / rise above the receiver are switched to screen-
      // vertical offsets so they keep their side at every heading. All existing detail stays.
      const V = (t, n) => { const q = P0(t, 0); return [q[0], q[1] + n]; };
      segT(TOT * -0.36, TOT * -0.14, -0.4, -0.4, 2.2, '#2b2e31'); // collapsible stock
      segT(TOT * -0.38, TOT * -0.345, -2, -2, 3.6, '#191b1d'); // buttplate
      segT(TOT * -0.14, TOT * 0.34, 0, 0, 3.7, '#535e49'); // receiver
      segT(TOT * -0.14, TOT * 0.42, -2.1, -2.1, 1.5, '#222528'); // top rail
      segT(TOT * 0.34, TOT * 0.72, 0, 0, 2.9, '#2f3532'); // handguard
      segT(TOT * 0.34, TOT * 0.72, -2.1, -2.1, 1.3, '#242827'); // handguard rail
      ctx.fillStyle = '#141719';
      for (const t of [0.4, 0.5, 0.6]) { const v = V(TOT * t, -0.8); ctx.fillRect(v[0] - 0.8, v[1] - 0.8, 1.6, 1.6); } // vents
      segT(TOT * 0.72, TOT * 1.0, 0, 0, 1.6, dark); // barrel
      segT(TOT * 0.98, TOT * 1.07, 0, 0, 2.4, '#44494c'); // muzzle brake
      if (!W.magOut) {
        seg(...V(TOT * .2, 2), ...V(TOT * .28, 8.5), 3.2, '#363b39');
        seg(...V(TOT * .28, 8.5), ...V(TOT * .36, 8), 2.6, '#212427');
      }
      const g0 = V(TOT * 0, 1.8), g1 = V(TOT * -0.05, 6.5);
      seg(g0[0], g0[1], g1[0], g1[1], 2.7, dark); // pistol grip
      const t0 = V(TOT * 0.08, 1.6), t1 = V(TOT * 0.16, 4.2), t2 = V(TOT * 0.2, 1.8);
      seg(t0[0], t0[1], t1[0], t1[1], 1.2, '#15171a'); seg(t1[0], t1[1], t2[0], t2[1], 1.2, '#15171a'); // trigger guard
      segT(TOT * 0.1, TOT * 0.22, -4.2, -4.2, 2.2, '#15181a'); // reflex sight
      const dot = V(TOT * 0.16, -4.2); ctx.fillStyle = 'rgba(210,70,50,0.9)'; ctx.fillRect(dot[0] - 0.7, dot[1] - 0.7, 1.4, 1.4);
      const fs = V(TOT * 0.78, -3.1); ctx.fillStyle = '#15171a'; ctx.fillRect(fs[0] - 0.8, fs[1] - 1.6, 1.6, 3.2); // front post
      const ch = V(TOT * 0.28, -2.8); ctx.fillStyle = '#555b5d'; ctx.fillRect(ch[0] - 1.2, ch[1] - 0.8, 2.4, 1.6); // charging handle
      const a0 = V(TOT * -0.12, -1.2), a1 = V(TOT * 0.34, -1.2);
      hl(a0[0], a0[1], a1[0], a1[1], 0.9);
      // Laser sight: a thin red beam from the muzzle, only while aiming. It follows the drawn
      // barrel heading so it always leaves the muzzle at the right angle; damage still uses
      // p.aimAng. It stops at the first solid tile; spread, damage and recoil are unchanged.
      if (p && p.aiming && !W.loading) {
        // The beam is a visual indicator of the drawn barrel, so use the same quantised heading
        // as the sprite. The actual shot still traces p.aimAng for hit detection.
        const nq = DSZ.Fig ? DSZ.Fig.NANG : 16;
        const ba = Math.round(p.ang / (Math.PI * 2) * nq) / nq * Math.PI * 2;
        const maxWorld = 14, ac = Math.cos(ba), as = Math.sin(ba);
        const hit = DSZ.World.raycastSolid(p.x, p.y,
          p.x + ac * maxWorld, p.y + as * maxWorld);
        const span = hit ? Math.max(0.2, hit.t - 0.5) : maxWorld;
        // iso projection of one world unit along the firing direction
        const vx = (ac - as) * 32, vy = (ac + as) * 16, vl = Math.hypot(vx, vy) || 1;
        const len = Math.min(450, span * vl);
        const lm = P0(TOT * (W.muzzleT !== undefined ? W.muzzleT : 0.9), 0);
        const ex = lm[0] + vx / vl * len, ey = lm[1] + vy / vl * len;
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = 'rgba(255,60,45,0.08)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(lm[0], lm[1]); ctx.lineTo(ex, ey); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,80,65,0.38)'; ctx.lineWidth = 0.8;
        ctx.beginPath(); ctx.moveTo(lm[0], lm[1]); ctx.lineTo(ex, ey); ctx.stroke();
        ctx.fillStyle = 'rgba(255,110,90,0.55)'; ctx.beginPath(); ctx.arc(ex, ey, 1.2, 0, 7); ctx.fill();
        ctx.restore();
      }
    } },
    // melee ----------------------------------------------------------------
    knife: { len: 0.34, th: 2.8, draw: W => {
      const { segT, P0, segV, V, hl, ctx, TOT } = W;
      segT(-3.4, 3, 0, 0, 2.5, '#623f29');
      segT(3, 3, -1.7, 1.7, 1, '#ae9b78');
      const tip = V(TOT * 1.08,-1);
      ctx.beginPath(); ctx.moveTo(...V(3,-1.4)); ctx.lineTo(...tip);
      ctx.quadraticCurveTo(...V(TOT*.85,1.9), ...V(3,1.6)); ctx.closePath();
      ctx.fillStyle = '#acbac5'; ctx.fill(); ctx.strokeStyle = '#323940'; ctx.lineWidth = .8; ctx.stroke();
      hl(...V(3,1.7), ...V(TOT*.87,.8), 1.1);
    } },
    machete: { len: 0.55, th: 2.8, draw: W => {
      const { segT, P0, segV, V, hl, ctx, TOT } = W;
      segT(-4, 4, 0, 0, 3, '#513422');
      segT(4,4,-2,2,1.2,'#ac8c56');
      ctx.beginPath(); ctx.moveTo(...V(4,-1.2)); ctx.lineTo(...V(TOT*.83,-2.8));
      ctx.lineTo(...V(TOT*1.07,-1.9)); ctx.quadraticCurveTo(...V(TOT,2.7),...V(TOT*.73,2.5));
      ctx.lineTo(...V(4,1.6)); ctx.closePath(); ctx.fillStyle = '#85929b'; ctx.fill();
      ctx.lineWidth = 1; ctx.strokeStyle = '#303339'; ctx.stroke();
      ctx.strokeStyle = '#e5ece9'; ctx.beginPath(); ctx.moveTo(...V(5,1));
      ctx.quadraticCurveTo(...V(TOT*.95,3),...V(TOT*1.02,-1.5)); ctx.stroke();
    } },
    axe: { len: 0.59, th: 2.6, draw: W => {
      const { segT, P0, seg, hl, ctx, TOT, px, py, V } = W;
      // Shorter haft with a grain highlight, matching the icon's brown shaft.
      segT(-5, TOT * 0.78, 0, 0, 2.8, '#a76b38');
      segT(-5, 3, 0, 0, 3.1, '#493123');
      segT(TOT * -0.06, TOT * 0.44, -0.5, -0.5, 0.5, '#a88354');
      const tip = (t, n) => P0(TOT * .82 + t, n);
      // Single-bit fire-axe head: broad red blade on one side, short poll on the other, with a
      // pale steel cutting edge - the same shape as the inventory icon, not a thin wedge.
      const pts = [tip(4.3, 6.4), tip(2.2, -2), tip(-2.6, -2), tip(-2, 2), tip(-4, 6.4)];
      ctx.fillStyle = '#c84034'; ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 1; ctx.stroke();
      const e0 = tip(4.1, 6.4), e1 = tip(-3.8, 6.4);
      seg(e0[0], e0[1], e1[0], e1[1], 1.4, '#d8d6cf'); // ground cutting edge
      const pick0 = tip(-0.2, -2), pick1 = tip(-0.4, -4.2), pick2 = tip(-0.5, -5.4);
      seg(pick0[0], pick0[1], pick1[0], pick1[1], 1.6, '#8a9096'); // short fire-axe pick
      seg(pick1[0], pick1[1], pick2[0], pick2[1], 0.8, '#b0b6ba');
      const eye0 = tip(1.4, 0), eye1 = tip(-1.4, 0);
      seg(eye0[0], eye0[1], eye1[0], eye1[1], 1.2, '#3d4145'); // head eye around the haft
      hl(V(TOT * 0.05, -0.6)[0], V(TOT * 0.05, -0.6)[1], V(TOT * 0.5, -0.6)[0], V(TOT * 0.5, -0.6)[1], 0.7);
    } },
    crowbar: { len: 0.50, th: 2.8, draw: W => {
      const { segT, P0, seg, V, hl, TOT, col } = W;
      segT(-4.5, TOT * .76, 0, 0, 2.7, col);
      segT(-5.4,-3.6,.6,0,1.7,'#c6cbd1');
      const end = V(TOT * 0.76, 0), a = V(TOT * 0.88, -2.2), b = V(TOT * 0.95, -4.0), tip = V(TOT * 0.88, -5.4);
      seg(end[0], end[1], a[0], a[1], 2.8, col);
      seg(a[0], a[1], b[0], b[1], 2.5, col);
      seg(b[0], b[1], tip[0], tip[1], 2.1, col);
      segT(TOT*.88,TOT*.71,-5.4,-5.5,1.5,'#c4cbd0');
      hl(V(TOT * 0.02, -0.9)[0], V(TOT * 0.02, -0.9)[1], V(TOT * 0.70, -0.9)[0], V(TOT * 0.70, -0.9)[1], 0.8);
    } },
    pipe: { len: 0.62, th: 2.8, draw: W => {
      const { segT, P0, V, hl, TOT, col } = W;
      segT(-4, TOT * 0.86, 0, 0, 3.5, col); // heavy tube
      segT(-3, TOT*.19, 0, 0, 3.7, '#514943');
      segT(TOT*.68,TOT*.73,0,0,4,'#965c39');
      segT(TOT * 0.86, TOT * 1.0, 0, 0, 4.8, '#5c626a'); // wider flange end
      hl(V(TOT * 0.05, -1.1)[0], V(TOT * 0.05, -1.1)[1], V(TOT * 0.82, -1.1)[0], V(TOT * 0.82, -1.1)[1], 1);
    } },
    hammer: { len: 0.35, th: 2.6, draw: W => {
      const { segT, P0, seg, hl, TOT, px, py, V } = W;
      // Short, compact club hammer: a short wooden grip and a plain steel head, no claw.
      segT(-3.5, TOT * 0.74, 0, 0, 2.4, '#ac743f');
      segT(TOT * -0.02, TOT * 0.42, -0.5, -0.5, 0.5, '#b8895a');
      const tip = (t, n) => P0(TOT * .78 + t, n);
      const a = tip(1.7, 3.4), b = tip(1.7, -3.4), d = tip(-1.7, 3.4);
      seg(a[0], a[1], b[0], b[1], 4.2, '#8a9096'); // plain flat head
      seg(...tip(-1,3.8), ...tip(3.8,3.8), 1.8, '#c7ced4');
      seg(...tip(.2,-3.5), ...tip(3.2,-3.5), 1.4, '#515965');
      hl(V(TOT * 0.05, -0.5)[0], V(TOT * 0.05, -0.5)[1], V(TOT * 0.42, -0.5)[0], V(TOT * 0.42, -0.5)[1], 0.6);
    } },
    spear: { len: .78, th: 2.4, draw: W => {
      const { segT, P0, hl, ctx, TOT } = W;
      segT(TOT * -.27, TOT * 0.84, 0, 0, 2.2, '#a07c48'); // long shaft
      segT(TOT*.74,TOT*.84,0,0,2.8,'#533822');
      for (const t of [.75,.8]) segT(TOT*t,TOT*t+.5,-1.1,1.1,.7,'#dbbd85');
      const t0 = P0(TOT * 0.84, -2.2), tm = P0(TOT * 1.08, 0), t1 = P0(TOT * 0.84, 2.2);
      ctx.fillStyle = '#c0c6ca'; ctx.beginPath();
      ctx.moveTo(t0[0], t0[1]); ctx.lineTo(tm[0], tm[1]); ctx.lineTo(t1[0], t1[1]); ctx.closePath(); ctx.fill(); // leaf tip
      ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 0.9; ctx.stroke();
      hl(...P0(TOT*.84,.8), ...tm, 1);
      hl(...P0(0,-.6),...P0(TOT*.78,-.6),.7);
    } },
    bat: { len: 0.58, th: 2.8, draw: W => {
      const { segT, P0, V, hl, TOT, th, col } = W;
      segT(-4, TOT * 0.26, 0, 0, th * 0.85, '#3a2a1c'); // grip
      segT(-4,-4,-1,1,2.1,'#b8834d');
      segT(TOT * 0.22, TOT * 0.68, 0, 0, th * 1.1, col); // taper
      segT(TOT * 0.68, TOT * 1.0, 0, 0, th * 1.45, col); // barrel end
      segT(TOT*.62,TOT*.62,-1.45,1.45,1.1,'#923c2b');
      hl(V(TOT * 0.28, -1)[0], V(TOT * 0.28, -1)[1], V(TOT * 0.95, -1)[0], V(TOT * 0.95, -1)[1], 1);
    } },
    // light ----------------------------------------------------------------
    flashlight: { len: .22, draw: ({segT,P0,TOT,lit,glow}) => {
      segT(-4,TOT*.65,0,0,4,'#34393d');
      segT(1,TOT*.59,0,0,3.8,'#daa135');
      segT(TOT*.58,TOT*.92,0,0,6,'#454e56');
      segT(TOT*.94,TOT,0,0,4.7,lit ? '#ffface' : '#9baab3');
      if (lit) glow(P0(TOT),sprites.beam,19);
    } },
    torch: { len: .12, draw: ({V,segV,ctx,TOT,lit,glow}) => {
      segV(-TOT*.32,TOT,7,-17,2.7,'#91603a');
      segV(TOT*.74,TOT,-12,-18,5.4,'#473329');
      for (let j=0;j<3;j++) segV(TOT*(.76+j*.1),TOT*(.77+j*.1),-13-j*2,-13-j*2,4.2,lit ? '#cf5720' : '#ad9170');
      if (!lit) return;
      const [x,y] = V(TOT,-18), sway = Math.sin(T*13)*2, h = 11+Math.sin(T*19)*2;
      glow([x,y-3],sprites.fire,32);
      ctx.fillStyle='#ff8526'; ctx.beginPath(); ctx.moveTo(x-3,y+1);
      ctx.quadraticCurveTo(x-5,y-3,x+sway,y-h);
      ctx.quadraticCurveTo(x+1,y-4,x+3,y-7);
      ctx.quadraticCurveTo(x+6,y+2,x-3,y+1); ctx.fill();
      ctx.fillStyle='#ffe898'; ctx.beginPath(); ctx.ellipse(x,y-1,2.1,4,sway*.12,0,7); ctx.fill();
    } },
    lantern: { len: .1, draw: ({V,ctx,lit,glow,p}) => {
      const [x,y] = V(0,0);
      ctx.save(); ctx.translate(x,y);
      if (p.moving) ctx.rotate(Math.sin(T*(p.running ? 14 : 10))*(p.running ? .21 : .12));
      ctx.strokeStyle='#262326'; ctx.lineWidth=1.5;
      ctx.beginPath(); ctx.arc(0,5,4,Math.PI,2*Math.PI); ctx.stroke();
      ctx.fillStyle='#30282a'; ctx.fillRect(-5,5,10,13);
      ctx.fillStyle=lit ? '#ffd373' : '#84939a'; ctx.fillRect(-3.5,8,7,7);
      ctx.fillStyle=lit ? '#fffade' : '#c4cccc'; ctx.fillRect(-1,9,2,5);
      ctx.fillStyle='#be7833'; ctx.fillRect(-4,5,8,2); ctx.fillRect(-5,16,10,2);
      ctx.fillStyle='#e7b76b'; ctx.fillRect(-4,16,8,1);
      if (lit) glow([0,11],sprites.fire,26);
      ctx.restore();
    } },
    // Fire extinguisher: an upright red cylinder hanging below the wrist. All offsets are
    // screen-vertical (V), so the canister stays upright at every heading instead of tipping
    // around with the player's facing.
    fireextinguisher: { len: 0.1, th: 6, grip: 0, draw: W => {
      const { V, seg, ctx } = W;
      const P = (dx, n) => { const q = V(0, n); return [q[0] + dx, q[1]]; };
      // canister body, highlight and white label band
      seg(P(0, -3)[0], P(0, -3)[1], P(0, 13)[0], P(0, 13)[1], 7, '#b62c24');
      seg(P(-1.7, -1.5)[0], P(-1.7, -1.5)[1], P(-1.7, 10.5)[0], P(-1.7, 10.5)[1], 1.3, '#e25a4a');
      seg(P(0, 2)[0], P(0, 2)[1], P(0, 7)[0], P(0, 7)[1], 6.6, '#e8e2d4');
      seg(P(0, 3.8)[0], P(0, 3.8)[1], P(0, 5.4)[0], P(0, 5.4)[1], 4, '#9c2a22');
      // brass valve, squeeze lever and small pressure gauge
      seg(P(0, -5.5)[0], P(0, -5.5)[1], P(0, -3)[0], P(0, -3)[1], 4, '#3a3d42');
      seg(P(-0.8, -7)[0], P(-0.8, -7)[1], P(5.2, -7.8)[0], P(5.2, -7.8)[1], 1.8, '#c8ccd0');
      seg(P(-0.8, -5.5)[0], P(-0.8, -5.5)[1], P(4.5, -4.8)[0], P(4.5, -4.8)[1], 1.6, '#23252a');
      ctx.fillStyle = '#d8d4c8'; ctx.beginPath(); ctx.arc(P(-3, -6.3)[0], P(-3, -6.3)[1], 1.6, 0, 7); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = 0.9; ctx.stroke();
      // black discharge hose curving down the right side with a horn nozzle
      const h0 = P(2.2, -6.3), h1 = P(6.8, 1.5), h2 = P(5.3, 11.2);
      ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 2.8; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(h0[0], h0[1]); ctx.quadraticCurveTo(h1[0], h1[1], h2[0], h2[1]); ctx.stroke();
      ctx.strokeStyle = '#222'; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.moveTo(h0[0], h0[1]); ctx.quadraticCurveTo(h1[0], h1[1], h2[0], h2[1]); ctx.stroke();
      seg(P(5.3, 11.2)[0], P(5.3, 11.2)[1], P(5.3, 13.4)[0], P(5.3, 13.4)[1], 2.5, '#2a2c30');
    } },
    // Repair kit: compact red mechanic's toolbox carried in the hand, with lid, carry handle,
    // chrome latches and a small spanner laid across the front. Screen-vertical offsets keep it
    // upright at every heading.
    repairkit: { len: 0.1, th: 6, grip: 0, draw: W => {
      const { V, seg, ctx } = W;
      const P = (dx, n) => { const q = V(0, n); return [q[0] + dx, q[1]]; };
      seg(P(0, 0)[0], P(0, 0)[1], P(0, 10)[0], P(0, 10)[1], 8, '#c4982e');      // steel body
      seg(P(0, -1)[0], P(0, -1)[1], P(0, 2)[0], P(0, 2)[1], 8.6, '#d6a63c');     // lid
      seg(P(-2.5, 4)[0], P(-2.5, 4)[1], P(-2.5, 8)[0], P(-2.5, 8)[1], 1, '#ecc060'); // highlight
      // carry handle
      const hl = V(0, -2), hr = [hl[0] + 5, hl[1]];
      ctx.strokeStyle = '#23252a'; ctx.lineWidth = 1.9; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(hl[0], hl[1]); ctx.lineTo(hl[0], hl[1] - 3);
      ctx.lineTo(hr[0], hr[1] - 3); ctx.lineTo(hr[0], hr[1]); ctx.stroke();
      // chrome latches
      seg(P(-2.2, 1)[0], P(-2.2, 1)[1], P(-2.2, 3)[0], P(-2.2, 3)[1], 1.4, '#c8ccd0');
      seg(P(2.2, 1)[0], P(2.2, 1)[1], P(2.2, 3)[0], P(2.2, 3)[1], 1.4, '#c8ccd0');
      // combination wrench across the front: ring end lower-left, open jaw upper-right
      seg(P(-2.6, 8.6)[0], P(-2.6, 8.6)[1], P(3.2, 2.8)[0], P(3.2, 2.8)[1], 2, '#cfd4d8');
      ctx.fillStyle = '#cfd4d8'; ctx.beginPath(); ctx.arc(P(-2.8, 8.8)[0], P(-2.8, 8.8)[1], 1.9, 0, 7); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = 0.9; ctx.stroke();
      ctx.fillStyle = '#c4982e'; ctx.beginPath(); ctx.arc(P(-2.8, 8.8)[0], P(-2.8, 8.8)[1], 0.8, 0, 7); ctx.fill();
      seg(P(3, 3)[0], P(3, 3)[1], P(4.8, 1.2)[0], P(4.8, 1.2)[1], 2.4, '#cfd4d8');
    } }
  };

  // Only the curled part of the fingers passes in front of the handle.
  // Local X runs along the handle, Y towards the palm behind it.
  function drawGrip(x,y,angle,skin,flip,trigger=0) {
    ctx.save(); ctx.translate(x,y); ctx.rotate(angle); ctx.scale(1,flip);
    const tone=k=>'rgb('+(skin[0]*k|0)+','+(skin[1]*k|0)+','+(skin[2]*k|0)+')';
    const g=ctx.createLinearGradient(0,-1.8,0,1.9);
    g.addColorStop(0,tone(.63)); g.addColorStop(.43,tone(1.08));
    g.addColorStop(1,tone(.91));
    ctx.beginPath(); ctx.moveTo(-1.94,1.28);
    ctx.bezierCurveTo(-2.44,.37,-2.14,-1.25,-1.5,-1.51);
    ctx.quadraticCurveTo(-.38,-1.98,.94,-1.44);
    ctx.quadraticCurveTo(2.15,-1.12,1.9,.45);
    ctx.quadraticCurveTo(1.72,1.86,.48,1.92);
    ctx.lineWidth=.3; ctx.strokeStyle='rgba(47,24,16,.45)'; ctx.stroke();
    ctx.quadraticCurveTo(-1.13,2.1,-1.94,1.28);
    ctx.fillStyle=g; ctx.fill();
    ctx.lineWidth=.16; ctx.strokeStyle='rgba(75,35,18,.38)';
    for (const t of [-.85,.13,1]) {
      ctx.beginPath(); ctx.moveTo(t,-1.4+.22*Math.abs(t));
      ctx.quadraticCurveTo(t-.24,-.77,t-.13,.15); ctx.stroke();
    }
    // The trigger finger extends forward; the supporting thumb lies
    // diagonally along the wood rather than across the entire barrel.
    ctx.beginPath(); ctx.moveTo(-1.45,.82);
    if (trigger) {
      const reach=1.15+.93*trigger;
      ctx.bezierCurveTo(-1.84,.12,-1.92,-reach,-1.04,-reach);
    } else ctx.quadraticCurveTo(-1.13,-.17,.23,-.47);
    ctx.strokeStyle=tone(.74); ctx.lineWidth=1.14; ctx.stroke();
    ctx.strokeStyle=tone(1.04); ctx.lineWidth=.91; ctx.stroke();
    ctx.restore();
  }
  function drawHeld(it, p, hx, hy, S, skin, hx2, hy2, measure = false) {
    // 3D direction from hand along facing, with elevation. No extra offset: in the live game the
    // facing angle turns smoothly, so any weapon bias reads as the barrel bending in the hands.
    // The figure sprite is rendered at 16 quantised headings; use the same angle here or the
    // weapon drifts off the hands by up to 11 degrees between sprite buckets.
    const nq = DSZ.Fig ? DSZ.Fig.NANG : 16;
    const a = Math.round(p.ang / (Math.PI * 2) * nq) / nq * Math.PI * 2;
    const ca = Math.cos(a), sa = Math.sin(a);
    let el = 0, L = 0.5, th = 3.4, col = '#2a2a2e', col2 = '#555';
    const wf = WEAPON_FIGS[it.id];
    const melee = it.type === 'melee' && DSZ.Fig.meleePose(it.id, p.pose.arms, p.pose.af);
    if (wf) {
      L = wf.len; th = wf.th;
      if (it.type === 'gun') { L *= 0.92; th *= 0.9; }
      if (it.type === 'gun') col = it.col || '#333';
      else if (it.type === 'melee') col = it.col || '#aaa';
      else if (it.type === 'light') { col = it.col || '#d8c040'; el = 0; }
    }
    else if (it.type === 'gun') { L = it.w >= 4 ? 0.62 : 0.4; th = it.w >= 4 ? 3 : 2.6; col = it.col || '#333'; el = 0; }
    else if (it.type === 'melee') {
      L = it.range * 0.45; th = 2.8; col = it.col || '#aaa';
    }
    else if (it.type === 'light') { L = 0.2; th = 3.2; col = it.col || '#d8c040'; el = 0; }
    else if (it.id === 'fireextinguisher') { L = wf ? wf.len : 0.1; th = wf ? wf.th : 6; el = 0; }
    else if (it.id === 'repairkit') { L = wf ? wf.len : 0.1; th = wf ? wf.th : 6; el = 0; }
    else return;
    // Scale the model from the grip, including preview bounds and visual effects.
    // The collision ray in muzzleWorld uses the original weapon dimensions.
    const weapon = it.type === 'gun' || it.type === 'melee';
    if (weapon) L *= L < .4 ? 1.12 : L > .9 ? 1.06 : 1.09;
    const axis = melee ? melee.axis : [Math.cos(el), 0, Math.sin(el)];
    const dx = (ca * axis[0] - sa * axis[1]) * L, dy = (sa * axis[0] + ca * axis[1]) * L, dz = axis[2] * L;
    if (!measure) ctx.lineCap = 'round';
    const seg = (x1, y1, x2, y2, w, c) => { ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = w + 1.5; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); };
    const modelSeg = weapon ? (x1,y1,x2,y2,w,c) => seg(x1,y1,x2,y2,w*1.07,c) : seg;
    const hl = (x1, y1, x2, y2, w) => { ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x1, y1 - 0.8); ctx.lineTo(x2, y2 - 0.8); ctx.stroke(); };
    // Include vertical motion in the direction as well as length. For long handles
    // the two projected wrists define the actual shaft even at full arm extension.
    const useHands = melee && melee.spacing && Math.hypot(hx2 - hx, hy2 - hy) > 1;
    const fx = useHands ? hx2 - hx : (dx - dy) * 32;
    const fy = useHands ? hy2 - hy : (dx + dy) * 16 - (melee ? dz * ZU : 0);
    const fl = Math.hypot(fx, fy) || 1, px = fx / fl, py = fy / fl; // unit direction along the weapon
    let nx = -py, ny = px; // unit normal (to the right of the weapon axis on screen)
    // A gun is held with the grip below the slide. The screen-space perpendicular flips to the
    // top side when the weapon points left, which made the grip look like it was rotating around
    // the gun as the player turned. Pick the perpendicular that points down the screen instead.
    if ((it.type === 'gun' || melee) && ny < 0) { nx = -nx; ny = -ny; }
    // The figure's hand anchor is the wrist, while every gun draws its grip a few px below that
    // point. Shift the whole weapon so the grip centre actually sits in the hand instead of
    // floating beside it - the offset is part of the weapon definition, not a global guess.
    const gripN = wf && wf.grip !== undefined ? wf.grip : (it.type === 'gun' ? 3 : 0);
    // Grips hang vertically on the gun models. The wrist already carries recoil
    // and reload motion; moving the weapon separately would detach it.
    const stock = S && it.id === 'rifle' && p.sprite?.stock;
    const ox = stock ? hx + (stock[0] - p.sprite.hand[0]) * CH_SCALE : it.type === 'gun' ? hx : hx - nx * gripN;
    const oy = hy + (stock ? (stock[1] - p.sprite.hand[1]) * CH_SCALE : 0) - (it.type === 'gun' ? gripN : ny * gripN);
    const tipx = ox + (dx - dy) * 32, tipy = oy + (dx + dy) * 16 - dz * ZU;
    const bx = ox - (dx - dy) * 32 * 0.18, by = oy - (dx + dy) * 16 * 0.18 + dz * ZU * 0.18;
    // point at distance t (px) along the axis from the hand, offset n px to the side
    const P0 = (t, n) => [ox + px * t + nx * (n || 0), oy + py * t + ny * (n || 0)];
    const segT = (t0, t1, n0, n1, w, c) => { const A2 = P0(t0, n0), B2 = P0(t1, n1); modelSeg(A2[0], A2[1], B2[0], B2[1], w, c); };
    // Screen-vertical helpers: world-down always projects straight down, so blades, hooks
    // and highlights keep the same side of the shaft at every heading (the perpendicular
    // nx/ny flips with the weapon axis and made melee details rotate around the handle).
    const V = (t, n) => { const q = P0(t, 0); return [q[0], q[1] + n]; };
    const segV = (t0, t1, n0, n1, w, c) => { const A2 = V(t0, n0), B2 = V(t1, n1); modelSeg(A2[0], A2[1], B2[0], B2[1], w, c); };

    // full screen-space length of the weapon (behind-hand part + held part) in px
    const TOT = melee ? Math.max(L * 23, Math.hypot(tipx - ox, tipy - oy) * 1.35)
      : Math.hypot(tipx - bx, tipy - by) / 0.82;
    if (measure && it.type === 'light') {
      if (it.id === 'lantern') return [V(0,0),V(0,11)];
      if (it.id === 'torch') return [V(-TOT*.32,7),V(TOT,-21)];
      return [P0(-4),P0(TOT)];
    }
    // Cosmetic barrel extensions affect preview framing and flashes, not the hit ray.
    const muzzleT=wf?.visualMuzzleT ?? wf?.muzzleT ?? .9;
    if (measure === 'effects') return [P0(TOT * muzzleT, 0), V(TOT * .16, -1)];
    if (measure) return [P0(-Math.max(5, TOT * (melee ? .27 : .46))), P0(TOT * Math.max(1.08,muzzleT))];
    const dark = '#1e1e22';
    if (it.type === 'gun') {
      const wood = '#84512d';
      const af = p.pose.af || 0, loading = af >= 4 && af <= 12;
      const kick = af <= 3 ? af / 3 : 0, action = DSZ.Fig.actionTravel(af);
      const magOut = af >= 6 && af <= 9 && (it.id === 'smg' || it.id === 'arifle' || it.id === 'pistol');
      // SMG finger goes on first so the receiver/grip hides its root — only the tip shows
      // through the trigger guard, like a finger curled onto the trigger from behind.
      if (skin && it.id === 'smg') {
        const c = 'rgb(' + (skin[0] | 0) + ',' + (skin[1] | 0) + ',' + (skin[2] | 0) + ')';
        const f0 = P0(TOT * -0.05, 1.7), f1 = P0(TOT * 0.1, 1.7);
        ctx.strokeStyle = 'rgba(12,8,6,0.38)'; ctx.lineWidth = 3.2;
        ctx.beginPath(); ctx.moveTo(f0[0], f0[1]); ctx.lineTo(f1[0], f1[1]); ctx.stroke();
        ctx.strokeStyle = c; ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.moveTo(f0[0], f0[1]); ctx.lineTo(f1[0], f1[1]); ctx.stroke();
      }
      if (wf) wf.draw({ V, segV, segT, P0, seg: modelSeg, hl, ctx, TOT, th, col, dark, wood, px, py, nx, ny, fx, fy, tipx, tipy, p, it,
        loading, kick, action, magOut,
        muzzleT });
      else { seg(bx, by, tipx, tipy, th, col); hl(bx, by, tipx, tipy, th * 0.3); } // unknown gun fallback
      if (magOut) {
        const length = it.id === 'pistol' ? 3 : 5;
        seg(hx2 - px, hy2 - length, hx2 + px, hy2 + 3, 3.2, '#353b43');
        seg(hx2 - px, hy2 - length, hx2 - px, hy2 - length + 1, 1.9, '#d6a550');
      } else if (loading && af >= 8 && af <= 10) {
        const shell = it.id === 'shotgun';
        seg(hx2 - px * 2, hy2 - py * 2 - 2, hx2 + px * 3, hy2 + py * 3 - 2, shell ? 2.7 : 1.6, shell ? '#bf3926' : '#dfa549');
        seg(hx2 - px * 2, hy2 - py * 2 - 2, hx2 - px, hy2 - py - 2, shell ? 2.6 : 1.4, '#efc168');
      }
      // Every gun now paints its gripping fingers over the weapon. Without this the weapon
      // covered the hands whenever the holding wrist was nearer the camera, so the gun looked
      // glued to the sprite instead of held.
      if (skin) {
        const paired=it.id==='pistol' && Math.hypot(hx2-hx,hy2-hy)<3.6;
        if (!paired) drawGrip(hx2,hy2,Math.atan2(py,px),skin,px<0?-1:1);
        drawGrip(hx,hy,Math.PI/2,skin,px<-.001?-1:1,Math.max(.01,Math.abs(px)));
      }
      if (p.muzzle > 0) {
        // The gun art runs to TOT, not to tipx (tipx is only ~70% of TOT). Put the flash on the
        // real muzzle end of the drawn barrel or it sits in the middle of the gun.
        const mz = P0(TOT * muzzleT, 0);
        const size = (it.pellets ? 29 : it.id === 'pistol' ? 15 : 21) * Math.min(1, p.muzzle / .06);
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        ctx.drawImage(sprites.flare, mz[0] - size, mz[1] - size, size * 2, size * 2);
        ctx.translate(...mz); ctx.rotate(Math.atan2(py, px));
        ctx.fillStyle = '#ffe3a2'; ctx.beginPath(); ctx.moveTo(0,0);
        ctx.lineTo(size*.27,-2); ctx.lineTo(size*.68,0); ctx.lineTo(size*.27,2); ctx.fill();
        ctx.restore();
      }
      return;
    }
    if (it.type === 'melee') {
      if (wf) wf.draw({ V: P0, segV: segT, segT, P0, seg: modelSeg, hl, ctx, TOT, th, col, dark, wood: '#6a4a2a', px, py, nx, ny, fx, fy, tipx, tipy, p, it });
      else { seg(bx, by, tipx, tipy, th, col); hl(bx, by, tipx, tipy, th * 0.3); } // unknown melee fallback
      if (skin && melee) {
        const angle=Math.atan2(py,px);
        drawGrip(hx,hy,angle,skin,1);
        if (melee.spacing) drawGrip(hx2,hy2,angle,skin,-1);
      }
      return;
    }
    if (it.type === 'light') {
      const glow = ([x,y],sprite,size) => {
        ctx.save(); ctx.globalCompositeOperation='lighter';
        ctx.globalAlpha = it.id === 'flashlight' ? .85*(1-(p.lightFlick || 0)) : .68+.1*Math.sin(T*14);
        ctx.drawImage(sprite,x-size/2,y-size/2,size,size); ctx.restore();
      };
      wf.draw({V,segV,segT,P0,ctx,TOT,p,glow,lit:p.lightOn});
      if (skin) seg(hx-1,hy-.5,hx+1,hy+.5,2.9,'rgb('+skin.join(',')+')');
      return;
    }
    if (it.id === 'fireextinguisher' || it.id === 'repairkit') {
      if (wf) wf.draw({ V, segV, segT, P0, seg, hl, ctx, TOT, th, col, dark, wood: '#6a4a2a', px, py, nx, ny, fx, fy, tipx, tipy, p, it });
      // Draw the gripping fingers over the handle so the hand reads as holding it.
      if (skin) {
        const c = 'rgb(' + (skin[0] | 0) + ',' + (skin[1] | 0) + ',' + (skin[2] | 0) + ')';
        const drawKnuckle = (n, reach) => {
          const kn = V(0, n);
          ctx.strokeStyle = 'rgba(12,8,6,0.4)'; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.moveTo(kn[0] - reach, kn[1] - 0.8); ctx.lineTo(kn[0] + reach, kn[1] + 0.8); ctx.stroke();
          ctx.strokeStyle = c; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(kn[0] - reach - 0.4, kn[1] - 1); ctx.lineTo(kn[0] + reach + 0.4, kn[1] + 1); ctx.stroke();
        };
        drawKnuckle(it.id === 'repairkit' ? -2.5 : -5.5, 2);
        // The off hand wraps around the lower cylinder to support its weight.
        if (it.id === 'fireextinguisher') drawKnuckle(6, 2.4);
      }
      return;
    }
    seg(bx, by, tipx, tipy, th, col);
    hl(bx, by, tipx, tipy, th * 0.3);
  }
  // Cosmetic anchors for the current tick, independent of the last rendered frame.
  R.gunEffects = function (p) {
    const s = playerSprite(p), it = p.heldDef;
    const points = drawHeld(it, p, s.hand[0] * CH_SCALE, s.hand[1] * CH_SCALE, null, null,
      s.hand2[0] * CH_SCALE, s.hand2[1] * CH_SCALE, 'effects');
    const z = s.handW[2] * CH_SCALE + WEAPON_FIGS[it.id].grip / ZU;
    return points.map(([x, y]) => {
      const [wx, wy] = U.fromIso(x, y + z * ZU);
      return { x: p.x + wx, y: p.y + wy, z };
    });
  };
  // Preserve the established hit-ray origin, including the original SMG angle.
  R.muzzleWorld = function (p) {
    const s = p && p.sprite, it = p && p.heldDef;
    if (!s || !it || it.type !== 'gun' || !s.handW) return null;
    const nq = DSZ.Fig ? DSZ.Fig.NANG : 16;
    const a = Math.round(p.ang / (Math.PI * 2) * nq) / nq * Math.PI * 2;
    const wf = WEAPON_FIGS[it.id];
    let L = wf ? wf.len : (it.w >= 4 ? 0.62 : 0.4);
    if (wf) L *= 0.92;
    const el = it.id === 'smg' ? -0.3 : 0;
    const ca = Math.cos(a), sa = Math.sin(a), ce = Math.cos(el);
    // Keep the original length and grip projection for collision queries.
    const k = (wf && wf.muzzleT !== undefined ? wf.muzzleT : 0.9) * 1.439;
    const gripN = wf && wf.grip !== undefined ? wf.grip : (it.type === 'gun' ? 3 : 0);
    const fxs = (ca * ce * L - sa * ce * L) * 32, fys = (ca * ce * L + sa * ce * L) * 16;
    const fl = Math.hypot(fxs, fys) || 1;
    let nx = -fys / fl, ny = fxs / fl;
    if (ny < 0) { nx = -nx; ny = -ny; }
    const sx = -nx * gripN, sy = -ny * gripN;
    const gwx = (sx / 32 + sy / 16) / 2, gwy = (sy / 16 - sx / 32) / 2;
    const grip = s.shotGrip || s.handW;
    return { x: p.x + grip[0] * CH_SCALE + ca * ce * L * k + gwx,
             y: p.y + grip[1] * CH_SCALE + sa * ce * L * k + gwy,
             z: grip[2] * CH_SCALE + Math.sin(el) * L };
  };
  R.weaponBounds = (it, ang, pose, s) => {
    const hand = it.type === 'light' && DSZ.Fig.lightLeft(pose) ? s.hand2 : s.hand;
    return drawHeld(it, {ang,pose},s.ox+hand[0],s.oy+hand[1],null,null,s.ox+s.hand2[0],s.oy+s.hand2[1],true);
  };
  R.drawHeldTo = function (target, it, p, hx, hy, skin, hx2, hy2) {
    const old = ctx; ctx = target;
    try { drawHeld(it, p, hx, hy, null, skin, hx2, hy2); } finally { ctx = old; }
  };
  function drawParticle(pt, S) {
    const i = iso(pt.x, pt.y), y = i[1] - pt.z * ZU, t = pt.life / pt.max;
    switch (pt.type) {
      case 'smoke': { const sz = pt.size * (1.4 - t * 0.9); ctx.globalAlpha = Math.min(1, t * 1.4) * pt.a; ctx.drawImage(sprites.smoke, i[0] - sz / 2, y - sz / 2, sz, sz); ctx.globalAlpha = 1; break; }
      case 'fire': { const sz = pt.size * (0.5 + t); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = t * 0.9; ctx.drawImage(sprites.fire, i[0] - sz / 2, y - sz / 2, sz, sz); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; break; }
      case 'blood': ctx.fillStyle = 'rgba(' + (110 + (pt.seed * 40 | 0)) + ',6,6,' + Math.min(1, t * 2 + 0.2) + ')'; ctx.fillRect(i[0] - pt.size / 2, y - pt.size / 2, pt.size, pt.size); break;
      case 'spark': ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(255,' + (150 + (t * 80 | 0)) + ',60,' + t + ')'; ctx.fillRect(i[0] - 1, y - 1, 2, 2); ctx.globalCompositeOperation = 'source-over'; break;
      // TV arc: a blue-white fleck with a short streak behind it, so it reads as electricity
      // rather than a fire ember. Drawn at roughly half the size of a spark and much whiter.
      case 'tvSpark': {
        const a = t;                                    // fade out as it dies
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = 'rgba(190,225,255,' + (a * 0.85) + ')';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(i[0] - pt.vx * 3.2, y - pt.vz * 3.2);
        ctx.lineTo(i[0], y);
        ctx.stroke();
        ctx.fillStyle = 'rgba(240,250,255,' + Math.min(1, a * 1.5) + ')';
        ctx.fillRect(i[0] - 0.9, y - 0.9, 1.8, 1.8);
        ctx.globalCompositeOperation = 'source-over';
        break;
      }
      case 'casing':
        if (pt.shell) { ctx.fillStyle = '#b33a25'; ctx.fillRect(i[0] - 2, y - 1, 4, 2); }
        ctx.fillStyle = '#d8b050'; ctx.fillRect(i[0] - 1, y - .5, pt.shell ? 1 : 2.4, 1.4); break;
      case 'debris': ctx.fillStyle = pt.col || '#7a5a3a'; ctx.fillRect(i[0] - pt.size / 2, y - pt.size / 2, pt.size, pt.size * 0.7); break;
      case 'dust': ctx.globalAlpha = t * 0.35; ctx.drawImage(sprites.smoke, i[0] - pt.size / 2, y - pt.size / 2, pt.size, pt.size); ctx.globalAlpha = 1; break;
      case 'drip': {
        ctx.save(); ctx.beginPath();
        if (pt.landed) {
          const r=1+(1-t)*4;
          ctx.globalAlpha=t; ctx.strokeStyle='#d2f6ff'; ctx.lineWidth=.85;
          ctx.ellipse(i[0],y,r,r*.5,0,0,Math.PI*2); ctx.stroke();
        } else {
          ctx.ellipse(i[0],y,1.18,1.55,0,0,Math.PI*2);
          ctx.fillStyle='#82d9ff'; ctx.fill();
          ctx.strokeStyle='#306e93'; ctx.lineWidth=.55; ctx.stroke();
          ctx.fillStyle='#efffff'; ctx.fillRect(i[0]-.65,y-.93,.85,1.1);
        }
        ctx.restore(); break;
      }
      case 'splash': ctx.strokeStyle = 'rgba(200,220,255,' + (t * 0.5) + ')'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.ellipse(i[0], y, (1 - t) * 5 + 1, (1 - t) * 2.5 + 0.5, 0, 0, 7); ctx.stroke(); break;
      case 'text': ctx.font = 'bold ' + (pt.size || 13) + 'px Rajdhani, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(0,0,0,' + t + ')'; ctx.fillText(pt.text, i[0] + 1, y + 1); ctx.fillStyle = pt.col || 'rgba(255,255,255,1)'; ctx.globalAlpha = Math.min(1, t * 2); ctx.fillText(pt.text, i[0], y); ctx.globalAlpha = 1; break;
    }
  }
  function drawFocus(S) {
    const f = S.focus; if (!f || f.kind === 'none') return;
    ctx.globalCompositeOperation = 'lighter'; const i = iso(f.x, f.y);
    const pul = 0.35 + 0.2 * Math.sin(T * 5);
    ctx.strokeStyle = 'rgba(255,230,160,' + pul + ')'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(i[0], i[1] - 16 + 16 - 16); ctx.ellipse(i[0], i[1], 26, 13, 0, 0, 7); ctx.stroke();
    ctx.globalCompositeOperation = 'source-over';
  }
  function drawBuildGhost(S) {
    const b = S.build; if (!b || !b.active || !b.tile) return;
    const [tx, ty] = b.tile, def = b.def, i = iso(tx + 0.5, ty + 0.5), ok = b.ok;
    ctx.save();
    ctx.globalAlpha = 0.9; ctx.fillStyle = ok ? 'rgba(80,220,120,0.28)' : 'rgba(240,70,60,0.32)'; ctx.strokeStyle = ok ? 'rgba(120,255,160,0.9)' : 'rgba(255,100,90,0.9)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(i[0], i[1] - 16); ctx.lineTo(i[0] + 32, i[1]); ctx.lineTo(i[0], i[1] + 16); ctx.lineTo(i[0] - 32, i[1]); ctx.closePath(); ctx.fill(); ctx.stroke();
    const o = { t: def.obj, f: b.rot | 0, v: 0, mat: null, lit: !!D[def.obj].fire };
    const od = D[def.obj];
    if (od.wall) {
      const mat = def.obj === O.BWALL_M ? 'bmetal' : 'bwood', wh = C.WH, Wl = DSZ.Walls, ex = (tx - ty) * 32, ey = (tx + ty) * 16;
      ctx.globalAlpha = ok ? 0.65 : 0.45; const kind = def.obj === O.BDOOR ? 'door' : (def.obj === O.BWINDOW ? 'boarded' : 'plain');
      // match the world renderer: a door/window face shows on one side only (rotation picks which)
      const useS = ((b.rot | 0) & 1) === 0; const sKind = kind === 'plain' ? kind : (useS ? kind : 'plain'), eKind = kind === 'plain' ? kind : (useS ? 'plain' : kind);
      ctx.drawImage(Wl.get(mat, sKind, 'L', 0), ex - 32, ey + 16 - wh); ctx.drawImage(Wl.get(mat, eKind, 'R', 0), ex, ey + 16 - wh); ctx.drawImage(Wl.top(def.obj === O.BWALL_M ? '#7a8088' : '#8a6a44'), ex - 32, ey - wh);
    } else { const s = DSZ.Props.get(o); ctx.globalAlpha = ok ? 0.7 : 0.45; ctx.drawImage(s.c, i[0] - s.ox, i[1] - s.oy); }
    ctx.restore();
  }

  // ---------------------------------------------------------------- lighting
  function lmPos(wx, wy) { const ls = DSZ.settings.lightRes; return [(((wx - wy) * 32 - camIx) * zsx() + R.VW / 2) * ls, (((wx + wy) * 16 - camIy) * zsy() + R.VH / 2) * ls]; }
  const rays = new Float32Array(260);
  const visibleLights = [];
  const fanCache = new WeakMap();
  const lightMasks = new WeakMap();
  function cachedFan(owner, x, y, r, a0, a1, n) {
    let fan = fanCache.get(owner);
    if (!fan || fan.dist.length !== n) {
      fan = { dist: new Float32Array(n), version: -1 }; fanCache.set(owner, fan);
    }
    if (fan.version !== W.opaqueVersion || fan.x !== x || fan.y !== y || fan.r !== r || fan.a0 !== a0 || fan.a1 !== a1) {
      W.fan(x, y, r, a0, a1, n, fan.dist);
      fan.x = x; fan.y = y; fan.r = r; fan.a0 = a0; fan.a1 = a1; fan.version = W.opaqueVersion;
    }
    return fan.dist;
  }
  // draw one light into the lightmap; a0,a1 = angular limits (null = full circle)
  function castLight(x, y, r, col, inten, a0, a1, nrays, ext, shadowed, owner) {
    const ls = DSZ.settings.lightRes, rx = r * SC * zsx() * ls, ry = r * SC * 0.5 * zsy() * ls;
    const c = lmPos(x, y);
    if (c[0] + rx < 0 || c[0] - rx > LW || c[1] + ry < 0 || c[1] - ry > LH) return;
    const bw = Math.ceil(rx * 2) + 4, bh = Math.ceil(ry * 2) + 4;
    let mask = owner ? lightMasks.get(owner) : null;
    if (mask && mask.x === x && mask.y === y && mask.r === r && mask.rx === rx && mask.ry === ry && mask.a0 === a0 && mask.a1 === a1 && mask.nrays === nrays && mask.ext === ext && mask.shadowed === shadowed && mask.version === W.opaqueVersion && mask.red === col[0] && mask.green === col[1] && mask.blue === col[2]) {
      lctx.globalCompositeOperation = 'lighter'; lctx.globalAlpha = Math.min(1.4, inten);
      lctx.drawImage(mask.c, c[0] - bw / 2, c[1] - bh / 2); lctx.globalAlpha = 1;
      R.stats.lights++; return;
    }
    if (bw > tmp.width || bh > tmp.height) { tmp.width = Math.max(tmp.width, bw); tmp.height = Math.max(tmp.height, bh); tctx = tmp.getContext('2d'); }
    tctx.globalCompositeOperation = 'source-over'; tctx.clearRect(0, 0, bw, bh);
    tctx.globalAlpha = 1; tctx.drawImage(lightSprite(col), 2, 2, rx * 2, ry * 2);
    const ox = c[0] - bw / 2, oy = c[1] - bh / 2, full = a0 === null || a0 === undefined;
    if (shadowed !== false) {
      const n = nrays || 56, s0 = full ? 0 : a0, s1 = full ? Math.PI * 2 : a1;
      const distances = owner ? cachedFan(owner, x, y, r, s0, s1, n + 1) : W.fan(x, y, r, s0, s1, n + 1, rays);
      tctx.globalCompositeOperation = 'destination-in'; tctx.beginPath();
      const tc = [bw / 2, bh / 2], dirs = full ? W.circleDirections(n + 1) : null;
      if (!full) tctx.moveTo(tc[0], tc[1]);
      for (let i = 0; i <= n; i++) {
        const a = s0 + (s1 - s0) * (i / n), d = Math.min(r, distances[i] + (distances[i] < r - 0.01 ? ext : 0));
        const q = lmPos(x + (dirs ? dirs[i * 2] : Math.cos(a)) * d, y + (dirs ? dirs[i * 2 + 1] : Math.sin(a)) * d);
        const px = q[0] - ox, py = q[1] - oy;
        if (i === 0 && full) tctx.moveTo(px, py); else tctx.lineTo(px, py);
      }
      tctx.closePath(); tctx.fillStyle = '#fff'; tctx.fill();
    } else if (!full) {
      tctx.globalCompositeOperation = 'destination-in'; tctx.beginPath(); tctx.moveTo(bw / 2, bh / 2);
      for (let i = 0; i <= 18; i++) { const a = a0 + (a1 - a0) * i / 18, q = lmPos(x + Math.cos(a) * r, y + Math.sin(a) * r); tctx.lineTo(q[0] - ox, q[1] - oy); }
      tctx.closePath(); tctx.fillStyle = '#fff'; tctx.fill();
    }
    let source = tmp;
    if (owner) {
      if (!mask) mask = {};
      if (!mask.c || mask.c.width !== bw || mask.c.height !== bh) [mask.c, mask.ctx] = U.canvas2d(bw, bh);
      else mask.ctx.clearRect(0, 0, bw, bh);
      mask.ctx.drawImage(tmp, 0, 0, bw, bh, 0, 0, bw, bh);
      Object.assign(mask, { x, y, r, rx, ry, a0, a1, nrays, ext, shadowed, version: W.opaqueVersion, red: col[0], green: col[1], blue: col[2] });
      lightMasks.set(owner, mask); source = mask.c;
    }
    lctx.globalCompositeOperation = 'lighter'; lctx.globalAlpha = Math.min(1.4, inten);
    lctx.drawImage(source, 0, 0, bw, bh, ox, oy, bw, bh); lctx.globalAlpha = 1;
    R.stats.lights++;
  }
  function drawLighting(S, amb, dl, pb, tx0, ty0, tx1, ty1) {
    R.stats.lights = 0;
    const p = S.player, rain = S.weather.rain, snow = S.weather.snow || 0, flash = S.weather.flash || 0;
    lctx.setTransform(1, 0, 0, 1, 0, 0); lctx.globalCompositeOperation = 'source-over'; lctx.globalAlpha = 1;
    // rain darkens the ambient, while snow scatters light back and makes the night read a
    // little brighter and bluer. Lightning still owns the brightest flash.
    const k = 1 - rain * 0.22 + snow * 0.08, fl = flash * 120;
    lctx.fillStyle = 'rgb(' + Math.min(255, amb[0] * k + fl + snow * 8 | 0) + ',' + Math.min(255, amb[1] * k + fl + snow * 11 | 0) + ',' + Math.min(255, amb[2] * k + fl * 1.1 + snow * 15 | 0) + ')'; lctx.fillRect(0, 0, LW, LH);
    // Directional sunset colour on the existing light buffer, before indoor
    // masking. Keep daylight() untouched: it also controls zombie behaviour.
    const sunset = Math.max(0,1-Math.abs(S.hour-17.85)/1.65)*(1-Math.max(rain,snow));
    if (sunset>.01) {
      const sky=lctx.createLinearGradient(0,LH,LW,0);
      sky.addColorStop(0,'#726895'); sky.addColorStop(.52,'#ed9162'); sky.addColorStop(1,'#ffde98');
      lctx.globalAlpha=sunset*.26; lctx.fillStyle=sky;
      lctx.fillRect(0,0,LW,LH); lctx.globalAlpha=1;
    }
    // interior ambient: buildings are darker inside than the street
    const ls = DSZ.settings.lightRes;
    const indoor = [Math.min(amb[0], 70 + amb[0] * 0.18), Math.min(amb[1], 66 + amb[1] * 0.18), Math.min(amb[2], 76 + amb[2] * 0.2)];
    for (const b of W.blds) {
      if (!b || b.x > tx1 + 4 || b.y > ty1 + 4 || b.x + b.w < tx0 - 4 || b.y + b.h < ty0 - 4) continue;
      const cs = [lmPos(b.x, b.y), lmPos(b.x + b.w, b.y), lmPos(b.x + b.w, b.y + b.h), lmPos(b.x, b.y + b.h)];
      const wh = C.WH * zsy() * ls;
      lctx.fillStyle = 'rgb(' + indoor[0] * (1 - 0 | 0) + ',' + (indoor[1] | 0) + ',' + (indoor[2] | 0) + ')';
      if (b.split && pb===b && dl>.04) {
        // Reflected daylight from the front and side windows. Blend into
        // the existing weather-dependent ambient instead of adding lamps.
        const light=lctx.createLinearGradient(...cs[0],...cs[2]);
        const blend=dl*(1-.38*Math.max(rain,snow));
        for (const [pos,strength] of [[0,.35],[.48,.21],[1,.54]]) {
          const color=indoor.map((v,i)=>Math.round(v+(amb[i]-v)*strength*blend));
          light.addColorStop(pos,`rgb(${color.join(',')})`);
        }
        lctx.fillStyle=light;
      }
      lctx.beginPath(); lctx.moveTo(cs[0][0], cs[0][1]); for (let i = 1; i < 4; i++) lctx.lineTo(cs[i][0], cs[i][1]); lctx.closePath(); lctx.fill();
      // the roof/wall block above the footprint takes the interior tone too (so roofs & inner wall faces read dark)
      if (b.roofA > 0.5) { lctx.beginPath(); lctx.moveTo(cs[0][0], cs[0][1] - wh); lctx.lineTo(cs[1][0], cs[1][1] - wh); lctx.lineTo(cs[1][0], cs[1][1]); lctx.lineTo(cs[2][0], cs[2][1]); lctx.lineTo(cs[3][0], cs[3][1]); lctx.lineTo(cs[3][0], cs[3][1] - wh); lctx.closePath(); lctx.fillStyle = 'rgb(' + Math.min(255, amb[0] * 0.92 | 0) + ',' + Math.min(255, amb[1] * 0.92 | 0) + ',' + Math.min(255, amb[2] * 0.95 | 0) + ')'; lctx.fill(); if (pb !== b) { lctx.fillStyle = 'rgb(' + Math.min(255, amb[0] * 0.92 | 0) + ',' + Math.min(255, amb[1] * 0.92 | 0) + ',' + Math.min(255, amb[2] * 0.95 | 0) + ')'; lctx.beginPath(); lctx.moveTo(cs[0][0], cs[0][1] - wh); lctx.lineTo(cs[1][0], cs[1][1] - wh); lctx.lineTo(cs[2][0], cs[2][1] - wh); lctx.lineTo(cs[3][0], cs[3][1] - wh); lctx.closePath(); lctx.fill(); } }
    }
    const night = 1 - dl;
    // collect lights
    const L = visibleLights; L.length = 0; const px = p.x, py = p.y;
    for (const l of W.lights) {
      if (l.x < tx0 - 12 || l.x > tx1 + 12 || l.y < ty0 - 12 || l.y > ty1 + 12) continue;
      if (dl > 0.82 && l.kind !== 'fire') continue;
      const lx = (l.x - l.y) * 32 - camIx, ly = (l.x + l.y) * 16 - camIy;
      if (Math.abs(lx) > R.DW / (2 * zoom) + l.r * SC || Math.abs(ly) > R.DH / (2 * zoom) + l.r * SC * .5) continue;
      L.push(l);
    }
    L.sort((a, b) => ((a.x - px) ** 2 + (a.y - py) ** 2) - ((b.x - px) ** 2 + (b.y - py) ** 2));
    let shadowCount = 0;
    for (const l of L) {
      let f = 1;
      if (l.flick === 1) { const n = U.vnoise(T * 7 + l.seed, l.seed, 3); f = n > 0.78 ? 0.25 + 0.3 * Math.sin(T * 60 + l.seed) ** 2 : 1; }
      else if (l.flick === 2) f = 0.82 + 0.14 * Math.sin(T * 17 + l.seed) + 0.1 * Math.sin(T * 29 + l.seed * 2);
      else if (l.flick === 3) f = 0.75 + 0.25 * U.vnoise(T * 5 + l.seed, 2, 4);
      const sh = shadowCount < 14; if (sh) shadowCount++;
      castLight(l.x, l.y, l.r, l.col, l.a * f * (l.kind === 'fire' ? 1.1 : 1), null, null, l.r > 6 ? 56 : 40, 1.0, sh, l);
    }
    for (const g of S.glowLights) { const t = g.t / g.max; castLight(g.x, g.y, g.r * (1 + (1 - t) * 0.2), g.col, g.a * t, null, null, 36, 1, true); }
    // cars: siren bar + headlights + brake/interior
    for (const c of S.cars) {
      if (Math.abs(c.x - px) > 40 || Math.abs(c.y - py) > 40) continue;
      if (c.sirenOn) {
        // the roof bar crossfades red/blue instead of blinking on and off, at the same rate
        // the audio wail sweeps
        const ph = Math.sin(T * 8);
        if (ph > 0) castLight(c.x, c.y, 11, [255, 34, 34], 1.15 * ph, null, null, 36, 1, false);
        else castLight(c.x, c.y, 11, [46, 96, 255], -1.15 * ph, null, null, 36, 1, false);
      }
      if (!c.lightsOn && !c.rev && !c.braking) continue;
      const ca = Math.cos(c.ang), sa = Math.sin(c.ang), front = DSZ.CarArt.reach(c.kind), fx = c.x + ca * front, fy = c.y + sa * front;
      if (!c.dead && p.driving === c && (c.braking || c.rev)) castLight(c.x-ca*front,c.y-sa*front,3.2,c.rev ? [255,255,255] : [255,30,20],.5,null,null,16,1,false);
      if (!c.lightsOn) continue;
      castLight(fx, fy, 15, [255, 244, 210], 1.05, c.ang - 0.42, c.ang + 0.42, 44, 1, true);
      castLight(fx, fy, 6, [255, 240, 200], 0.55, c.ang - 0.95, c.ang + 0.95, 30, 1, true);
    }
    // player lights
    if (!p.driving || true) {
      // personal glow (so the player is never in total black)
      castLight(p.x, p.y, 2.6, [120, 126, 150], 0.34 + night * 0.18, null, null, 28, 1, true, p.pose);
      const lt = p.lightDef;
      if (lt && p.lightOn) {
        const fl = lt.type === 'light' && lt.cone < 6 ? 1 - (p.lightFlick || 0) : 0.85 + 0.15 * Math.sin(T * 14);
        if (lt.cone < 6) {
          const ox = p.x + Math.cos(p.aimAng) * 0.35, oy = p.y + Math.sin(p.aimAng) * 0.35, half = lt.cone / 2;
          castLight(ox, oy, lt.range, [255, 248, 224], 1.2 * fl, p.aimAng - half * 0.55, p.aimAng + half * 0.55, 64, 1.3, true);
          castLight(ox, oy, lt.range * 0.62, [255, 244, 214], 0.6 * fl, p.aimAng - half * 1.3, p.aimAng + half * 1.3, 52, 1.3, true);
          castLight(ox, oy, 4.2, [255, 240, 210], 0.35 * fl, null, null, 28, 1, true);
        } else castLight(p.x, p.y, lt.range, lt.id === 'torch' ? [255, 160, 70] : [255, 190, 100], 0.95 * fl, null, null, 56, 1, true);
      }
    }
    if (S.muzzle > 0) {
      const mz = S.shotLight || R.muzzleWorld(p) || { x: p.x + Math.cos(p.aimAng) * 0.8, y: p.y + Math.sin(p.aimAng) * 0.8 };
      castLight(mz.x, mz.y, 6.5, [255, 210, 130], S.muzzle * 1.6, null, null, 32, 1, true);
    }
    // ---- vision mask (outside the player's line of sight is dark)
    const vr = 26, nR = 150, visionRays = cachedFan(p, p.x, p.y, vr, 0, Math.PI * 2, nR + 1);
    const vis = 0.5 + night * 0.28 + (S.weather.rain * 0.04) + snow * 0.075;
    lctx.globalCompositeOperation = 'source-over'; lctx.globalAlpha = 1;
    lctx.fillStyle = 'rgba(2,3,8,' + vis + ')'; lctx.beginPath(); lctx.rect(-4, -4, LW + 8, LH + 8);
    const dirs = W.circleDirections(nR + 1);
    for (let i = 0; i <= nR; i++) {
      const d = visionRays[i] + (visionRays[i] < vr - 0.01 ? 3.2 : 0), q = lmPos(p.x + dirs[i*2] * d, p.y + dirs[i*2+1] * d);
      i ? lctx.lineTo(q[0], q[1]) : lctx.moveTo(q[0], q[1]);
    }
    lctx.closePath(); lctx.fill('evenodd');
    // vignette is baked into the lightmap (one less full-screen pass, identical result)
    if (R.vigL) { lctx.globalCompositeOperation = 'source-over'; lctx.globalAlpha = 1; lctx.drawImage(R.vigL, 0, 0); }
    // Grade and dither the light buffer instead of reading back two full-screen blends.
    if (night > .01) {
      lctx.globalCompositeOperation = 'soft-light'; lctx.fillStyle = 'rgba(20,40,70,' + (.18 * night) + ')';
      lctx.fillRect(0, 0, LW, LH);
    }
    if (DSZ.settings.grain) {
      if (!R.grainBig) {
        const [gc, gx] = U.canvas2d(LW + 128, LH + 128);
        for (let y = 0; y < gc.height; y += 128) for (let x = 0; x < gc.width; x += 128) gx.drawImage(grain, x, y);
        R.grainBig = gc;
      }
      lctx.globalCompositeOperation = 'overlay'; lctx.globalAlpha = .065;
      lctx.drawImage(R.grainBig, -((Math.random()*128)|0), -((Math.random()*128)|0));
      lctx.globalAlpha = 1;
    }
    lctx.globalCompositeOperation = 'source-over';
    // ---- composite
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'low';
    ctx.globalCompositeOperation = 'multiply'; ctx.drawImage(lm, 0, 0, LW, LH, 0, 0, R.VW, R.VH);
    if (DSZ.settings.bloom && zoom >= 0.8) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.11 + night * 0.05; ctx.drawImage(lm, 0, 0, LW, LH, 0, 0, R.VW, R.VH); ctx.globalAlpha = 1; }
    ctx.globalCompositeOperation = 'source-over';
  }
  function drawFlares(S, dl) {
    if (dl > 0.8) return;
    ctx.globalCompositeOperation = 'lighter';
    const v = R.view, a = (1 - dl);
    // Keep the driver's lamp cores luminous after the night multiply pass.
    const car = S.player.driving;
    if (car && (car.lightsOn || car.braking || car.rev || car.sirenOn)) {
      const s = DSZ.CarArt.get(car.kind,car.color,car.state,car.ang);
      const [cx,cy] = iso(car.x,car.y), y0 = cy-(car.bounce || 0);
      if (car.lightsOn || (!s.front && (car.braking || car.rev))) {
        ctx.globalAlpha = a * (s.front || car.braking || car.rev ? .95 : .45);
        const glow = s.front ? sprites.beam : car.rev ? sprites.glow : sprites.stop;
        for (const [x,y] of s.lamps) ctx.drawImage(glow,cx+x-11,y0+y-11,22,22);
      }
      if (car.sirenOn && s.bar) {
        const ph = Math.sin(T*8), [x,y] = s.bar[ph>0 ? 0 : 1];
        ctx.globalAlpha = Math.abs(ph);
        ctx.drawImage(ph>0 ? sprites.stop : sprites.blue,cx+x-20,y0+y-20,40,40);
      }
    }
    for (const l of W.lights) {
      if (l.kind !== 'lamp' && l.kind !== 'fire' && l.kind !== 'traffic') continue;
      if (l.x < v.tx0 || l.x > v.tx1 || l.y < v.ty0 || l.y > v.ty1) continue;
      const i = iso(l.x, l.y); let f = 1;
      if (l.flick === 1) { const n = U.vnoise(T * 7 + l.seed, l.seed, 3); f = n > 0.78 ? 0.2 : 1; }
      if (l.kind === 'lamp') { const sz = 70 * f; ctx.globalAlpha = 0.55 * a * f; ctx.drawImage(sprites.flare, i[0] + 0.5 * 32 * 0.7 - sz / 2, i[1] - 2.98 * ZU - sz / 2 + 10, sz, sz); }
      else if (l.kind === 'traffic') continue;
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }

  // Snow is a per-frame overlay instead of being baked into ground chunks: cover changes every
  // second, while chunks are shared by the whole town. Only outdoor tiles are painted, so a
  // cutaway house keeps its own floor rather than looking snowed-in. Patches thin out as the
  // cover melts, which reads better than a uniform sheet fading to nothing.
  let snowPatch = null;
  function drawSnowGround(S, tx0, ty0, tx1, ty1) {
    const cover = S.snowCover || 0;
    if (cover < 0.015) return;
    ctx.fillStyle = 'rgba(225,235,246,' + (cover * 0.72).toFixed(3) + ')';
    const density = cover >= .98 ? 1 : Math.round(cover * 64) / 64;
    if (snowPatch && snowPatch.room === W.room && snowPatch.density === density &&
        snowPatch.x0 <= tx0 && snowPatch.y0 <= ty0 && snowPatch.x1 >= tx1 && snowPatch.y1 >= ty1) {
      ctx.fill(snowPatch.path); return;
    }
    const path = new Path2D();
    const x0 = Math.max(0, tx0-4), y0 = Math.max(0, ty0-4), x1 = Math.min(C.W-1,tx1+4), y1 = Math.min(C.H-1,ty1+4);
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
      const i = ty * C.W + tx;
      if (W.room[i]) continue;                                  // building floor
      if (density < 1 && U.hash2(tx, ty, 71) > density) continue;
      const sx = (tx - ty) * 32, sy = (tx + ty + 1) * 16;
      path.moveTo(sx, sy - 16.2); path.lineTo(sx + 32.2, sy); path.lineTo(sx, sy + 16.2); path.lineTo(sx - 32.2, sy);
    }
    snowPatch = { path, room: W.room, density, x0, y0, x1, y1 };
    ctx.fill(path);
  }
  // A footprint is one compressed ellipse in world direction, projected to the isometric
  // ground plane. They sit on top of the snow cover and fade out when the trail gets old.
  function drawTracks(S, tx0, ty0, tx1, ty1) {
    if (!S.tracks || !S.tracks.length) return;
    for (const t of S.tracks) {
      if (t.x < tx0 - 2 || t.x > tx1 + 2 || t.y < ty0 - 2 || t.y > ty1 + 2) continue;
      const i = iso(t.x, t.y);
      const dx = Math.cos(t.ang), dy = Math.sin(t.ang);
      const sa = Math.atan2((dx + dy) * 16, (dx - dy) * 32);
      ctx.save(); ctx.translate(i[0], i[1]); ctx.rotate(sa);
      ctx.fillStyle = 'rgba(62,78,102,' + (0.5 * Math.min(1, t.ttl / 25)).toFixed(3) + ')';
      ctx.beginPath(); ctx.ellipse(0, 0, 5.6, 2.5, 0, 0, 7); ctx.fill();
      ctx.restore();
    }
  }

  // ---------------------------------------------------------------- post
  let dawnMist;
  function drawMist(S) {
    const w=S.weather, strength=Math.max(0,1-Math.abs(S.hour-6.55)/1.85) *
      (1-Math.max(w.rain,w.snow || 0)) * (.19+.1*(w.wetRoad || 0));
    if (strength<.005) return;
    if (!dawnMist) {
      const [c,x]=U.canvas2d(512,256), r=U.mulberry32(673);
      for (let i=0;i<56;i++) {
        x.save(); x.translate(r()*512,r()*256); x.scale(3.2,1);
        const g=x.createRadialGradient(0,0,0,0,0,20+r()*32);
        g.addColorStop(0,'#ced8de99'); g.addColorStop(1,'#d7e3eb00');
        x.fillStyle=g; x.fillRect(-52,-52,104,104); x.restore();
      }
      // Keep the central play area clear, with denser banks at the edges.
      x.globalCompositeOperation='destination-out'; x.scale(2,1);
      const gap=x.createRadialGradient(128,128,12,128,128,96);
      gap.addColorStop(0,'#000e'); gap.addColorStop(1,'#0000');
      x.fillStyle=gap; x.fillRect(0,0,256,256); dawnMist=c;
    }
    ctx.globalAlpha=strength;
    ctx.drawImage(dawnMist,32+22*Math.sin(T*.075+camIx*.001),16+10*Math.sin(T*.055+camIy*.001),
      448,224,0,0,R.VW,R.VH);
    ctx.globalAlpha=1;
  }
  function drawPost(S, dl, insideB) {
    const VW = R.VW, VH = R.VH, p = S.player;
    if (!insideB) drawMist(S);
    // rain: no streaks indoors, and skip streaks falling over an opaque roof
    if (S.weather.rain > 0.05 && !insideB) {
      ctx.strokeStyle = 'rgba(170,190,220,' + (0.16 + S.weather.rain * 0.18) + ')'; ctx.lineWidth = 1; ctx.beginPath();
      const n = (60 + S.weather.rain * 170) | 0;
      const izx = 1 / zsx(), izy = 1 / zsy();
      for (let i = 0; i < n; i++) {
        const px = ((i * 97.13 + T * 400) % (VW + 100)) - 20, py = ((i * 53.7 + T * 1200 + (i % 7) * 31) % (VH + 60)) - 20;
        // roofTileAt works in world iso pixels; streaks here are raw canvas pixels.
        const rx=(px-VW/2)*izx+camIx, ry=(py-VH/2)*izy+camIy;
        if (pitchedCover(rx,ry)) continue;
        const rt = roofTileAt(rx,ry);
        const b = W.inb(rt[0], rt[1]) && W.blds[W.room[rt[1] * C.W + rt[0]]];
        if (b && b.roofA > 0.5) continue; // covered by a visible roof
        ctx.moveTo(px, py); ctx.lineTo(px + 5, py + 14);
      }
      ctx.stroke();
    }
    // snow: slower, larger flakes than rain, drifting with the wind. Like rain, none of it
    // falls inside a building or over an opaque roof.
    const snow = S.weather.snow || 0;
    if (snow > 0.05 && !insideB) {
      const n = (50 + snow * 220) | 0;
      const izx = 1 / zsx(), izy = 1 / zsy();
      ctx.fillStyle = 'rgba(238,245,252,' + (0.35 + snow * 0.32).toFixed(3) + ')';
      for (let i = 0; i < n; i++) {
        const px = ((i * 83.31 + T * (20 + (i % 5) * 7) + Math.sin(T * 0.6 + i) * 14) % (VW + 100)) - 20;
        const py = ((i * 61.73 + T * (70 + (i % 7) * 16)) % (VH + 80)) - 20;
        const rx=(px-VW/2)*izx+camIx, ry=(py-VH/2)*izy+camIy;
        if (pitchedCover(rx,ry)) continue;
        const rt = roofTileAt(rx,ry);
        const b = W.inb(rt[0], rt[1]) && W.blds[W.room[rt[1] * C.W + rt[0]]];
        if (b && b.roofA > 0.5) continue;
        const sz = 1.1 + (i % 4) * 0.55;
        ctx.fillRect(px, py, sz, sz);
      }
      // a faint cold haze, strongest in a blizzard
      ctx.fillStyle = 'rgba(210,223,238,' + (snow * 0.045).toFixed(3) + ')';
      ctx.fillRect(0, 0, VW, VH);
    }
    // vignette is applied inside the lightmap (see drawLighting)
    // low-health / bleeding tint
    if (p.hp < 40) { ctx.fillStyle = 'rgba(120,0,0,' + ((40 - p.hp) / 40 * 0.25 * (0.7 + 0.3 * Math.sin(T * 5))) + ')'; ctx.fillRect(0, 0, VW, VH); }
    if (p.hurt > 0) { ctx.fillStyle = 'rgba(150,0,0,' + Math.min(0.35, p.hurt * 0.5) + ')'; ctx.fillRect(0, 0, VW, VH); }
    // fever tint: a red flush that deepens as the infection climbs, with a slow pulse
    if (!DSZ.settings.godmode && p.infection > 0) {
      const k = Math.min(1, p.infection / 100);
      const pulse = 0.75 + 0.25 * Math.sin(T * (1.5 + k * 1.5));
      ctx.fillStyle = 'rgba(95,12,26,' + ((0.05 + k * 0.13) * pulse).toFixed(3) + ')';
      ctx.fillRect(0, 0, VW, VH);
      const key = VW + 'x' + VH;
      if (infVigKey !== key) {
        infVigKey = key;
        infVig = ctx.createRadialGradient(VW / 2, VH / 2, Math.min(VW, VH) * 0.22, VW / 2, VH / 2, Math.max(VW, VH) * 0.62);
        infVig.addColorStop(0, 'rgba(70,4,14,0)'); infVig.addColorStop(1, 'rgba(70,4,14,1)');
      }
      ctx.globalAlpha = 0.10 + k * 0.22; ctx.fillStyle = infVig; ctx.fillRect(0, 0, VW, VH); ctx.globalAlpha = 1;
    }
    // letterbox bars for the cinematic look in the reference
    const bar = Math.max(0, (S.cinema || 0)) * VH * 0.05; if (bar > 1) { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, VW, bar); ctx.fillRect(0, VH - bar, VW, bar); }
  }
})();

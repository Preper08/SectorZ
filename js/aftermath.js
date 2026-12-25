/* Static traces of the evacuation. Separate from loot, collision and town RNG. */
(function () {
  'use strict';
  const D=window.DSZ, {World:W, Gen, U, C, G, O}=D;
  const A=D.Aftermath={signs:new WeakMap()};
  const ground=new Map(), sprites=new Map();
  let cars;
  function mark(kind,x,y,angle,seed,radius) {
    const m={kind,x,y,angle,seed};
    for (let j=Math.floor((y-radius)/C.CH);j<=Math.floor((y+radius)/C.CH);j++)
      for (let i=Math.floor((x-radius)/C.CH);i<=Math.floor((x+radius)/C.CH);i++) {
        const key=j*1000+i;
        if (!ground.has(key)) ground.set(key,[]);
        ground.get(key).push(m);
      }
  }
  function clear(x,y) {
    return W.inb(x,y) && !W.getObj(x,y) && !W.buildingAt(x,y);
  }
  function camp(x,y) {
    for (let j=y-1;j<=y+1;j++) for (let i=x-1;i<=x+1;i++) {
      const g=W.groundAt(i,j);
      if (!clear(i,j) || (g!==G.GRASS && g!==G.FOREST)) return false;
    }
    // A tree southeast of a clearing can cover the entire tent in projection.
    for (let j=0;j<=4;j++) for (let i=0;i<=4;i++) {
      if (Math.abs(i-j)>2 || i+j>7) continue;
      const o=W.getObj(x+i,y+j);
      if (o && D.OBJDEF[o.t].tree) return false;
    }
    return true;
  }
  A.prepare=function () {
    // Gen replaces this array on each world generation, including a save reload.
    if (cars===Gen.carSpecs) return;
    cars=Gen.carSpecs; ground.clear();
    A.props=new Array(C.W*C.H);
    const rng=U.mulberry32(W.seed^0x7a23df), next=()=>rng()*0x7fffffff|0;
    for (const c of cars) {
      if (c.state==='ok' || !W.roadMask[W.idx(c.x|0,c.y|0)]) continue;
      if (c.state!=='burnt' && rng()>.48) continue;
      mark(c.state==='burnt'?'burn':'crash',c.x,c.y,c.ang,c.seed,5);
    }
    for (const b of Gen.blocks) {
      if (b.type==='park' || b.type==='forest') {
        const sites=[];
        for (let k=0;k<450 && sites.length<2;k++) {
          const x=b.x+2+(rng()*22|0), y=b.y+2+(rng()*22|0);
          if (!camp(x,y) || sites.some(p=>Math.hypot(p.x-x,p.y-y)<10)) continue;
          sites.push({x,y});
          A.props[W.idx(x,y)]=sites.length===1?'tent':'tarp';
          mark('camp',x+.5,y+.5,0,next(),2);
        }
      }
      // Pavement, outside the carriageway and away from driveways.
      for (let side=0;side<4;side++) {
        if (rng()>.57) continue;
        const t=2+(rng()*22|0), x=b.x+[t,26,t,-1][side], y=b.y+[-1,t,26,t][side];
        if (!clear(x,y) || W.groundAt(x,y)!==G.SIDEWALK) continue;
        if (rng()<.55) {
          A.props[W.idx(x,y)]=rng()<.5?'case':'bag';
          mark('clothes',x+.5,y+.5,side*Math.PI/2,next(),2);
        } else mark('trail',x+.5,y+.5,side*Math.PI/2,next(),3);
      }
    }
    // Use real barriers as anchors. No new roadblocks or invisible colliders.
    const posts=[];
    for (let i=0;i<W.obj.length;i++) if (W.obj[i]?.t===O.BARRIER) {
      const x=i%C.W,y=Math.floor(i/C.W);
      if (posts.some(p=>Math.abs(p.x-x)+Math.abs(p.y-y)<7)) continue;
      posts.push({x,y});
      const military=x>150 && y>150;
      A.signs.set(W.obj[i],military?'HALT':'POLICE');
      mark('shells',x+.5,y+.5,rng()*6.28,next(),2);
    }
  };

  function paint(x,m) {
    const r=U.mulberry32(m.seed);
    const box=(c,a,b,w,h)=>{x.fillStyle=c;x.fillRect(a,b,w,h);};
    const oval=(c,a,b,w,h,ang=0)=>{
      x.fillStyle=c; x.beginPath(); x.ellipse(a,b,w,h,ang,0,Math.PI*2); x.fill();
    };
    x.save(); x.translate(m.x,m.y); x.rotate(m.angle);
    if (m.kind==='crash' || m.kind==='burn') {
      const bend=(r()-.5)*1.6;
      for (const side of [-.67,.67]) {
        x.beginPath(); x.moveTo(-4.2,side+bend); x.quadraticCurveTo(-2,side,.15,side);
        x.strokeStyle='#14141777'; x.lineWidth=.16; x.stroke();
        x.strokeStyle='#08080966'; x.lineWidth=.07; x.stroke();
      }
      if (m.kind==='burn') {
        for (let i=0;i<30;i++) oval('#16121145',r()*3.5-1.75,r()*1.8-.9,.2+r()*.8,.15+r()*.5);
      }
      oval('#201d20ac',1.94,.12,.91,.53,.25);
      for (let i=0;i<44;i++) {
        const a=1.9+r()*1.55,b=(r()-.5)*2.85;
        x.fillStyle=['#a1cad6ac','#dde6ded9','#242527cc','#587880bb'][i%4];
        x.beginPath();x.moveTo(a,b);x.lineTo(a+.04+r()*.12,b-.03);x.lineTo(a+.03,b+.1);x.fill();
      }
    } else if (m.kind==='camp') {
      oval('#211d1888',0,0,.95,.79);
      box('#392f22',-.56,.78,1.58,.59); box('#948158',-.54,.79,1.53,.54);
      box('#c1b092',-.5,.82,.29,.48);
      for (let i=0;i<5;i++) box('#47392166',-.13+i*.22,.8,.034,.51);
      oval('#201e1cce',1,-.28,.44,.42);
      for (let i=0;i<10;i++) oval(i%2?'#766d60':'#534b44',1+.38*Math.cos(i*.628),-.28+.36*Math.sin(i*.628),.11,.095);
      oval('#a29a8c',1,-.28,.22,.21);
      for (let i=0;i<4;i++) oval('#332b26',.94+r()*.12,-.32+r()*.12,.22,.055,i*1.1);
    } else if (m.kind==='clothes') {
      oval('#2a22204d',0,0,.52,.33);
      box('#605b55',.53,-.28,.36,.63); box('#413e3a',.68,-.28,.05,.41);
      box('#894736',-.95,-.22,.42,.49); box('#894736',-1.13,-.25,.78,.19);
      box('#412920',-.8,-.25,.14,.08);
      for (let i=0;i<4;i++) {
        const a=r()*1.8-.8,b=r()*.75-.36;
        box('#d7ceb5',a,b,.18,.24); box('#6e644f',a+.02,b+.04,.13,.04);
      }
    } else if (m.kind==='trail') {
      oval('#4d1113b0',-.9,0,.43,.27);
      for (let i=0;i<23;i++) oval('#5b151575',-.9+r()*1.6,r()*.37-.18,.05+r()*.37,.02+r()*.045);
      for (let i=0;i<6;i++) {
        const a=.5+i*.35,b=i%2?.13:-.13;
        x.globalAlpha=1-i*.12;
        oval('#5c1113ce',a,b,.11,.061,b); oval('#461014bd',a-.14,b,.045,.055);
      }
    }
    if (m.kind==='shells' || m.kind==='trail') {
      x.globalAlpha=1;
      for (let i=0;i<12;i++) {
        x.save(); x.translate(r()*1.8-.9,r()*1.8-.9); x.rotate(r()*6.28);
        box('#292318',0,0,.14,.066); box('#d9ab55',0,0,.12,.04); x.restore();
      }
    }
    x.restore();
  }
  A.bake=function (x,cx,cy,ox,oy) {
    const list=ground.get(cy*1000+cx);
    if (!list) return;
    x.save(); x.setTransform(32,16,-32,16,-ox,-oy);
    x.beginPath(); x.rect(cx*C.CH,cy*C.CH,C.CH,C.CH); x.clip();
    for (const m of list) paint(x,m);
    x.restore();
  };

  A.sprite=function (kind) {
    if (sprites.has(kind)) return sprites.get(kind);
    const [c,x]=U.canvas2d(112,100);
    x.translate(56,74);
    const rect=(color,a,b,w,h)=>{x.fillStyle=color;x.fillRect(a,b,w,h);};
    function poly(color,...p) {
      x.fillStyle=color; x.beginPath(); x.moveTo(p[0],p[1]);
      for (let i=2;i<p.length;i+=2) x.lineTo(p[i],p[i+1]);
      x.fill();
    }
    if (kind==='tent' || kind==='tarp') {
      const green=kind==='tent';
      poly('#231f1e88',-48,1,0,-22,50,2,2,25);
      poly(green?'#697046':'#a46239',-44,0,-22,-48,23,-26,1,22);
      poly(green?'#464c32':'#73452f',1,22,23,-26,45,0);
      poly('#211f1a',7,18,23,-22,39,2);
      poly('#141619',15,14,23,-15,34,4);
      poly('#e3ce9166',-22,-48,23,-26,22,-23,-24,-45);
      poly('#211e1b55',-44,-3,1,19,1,22,-44,0);
      for (let i=1;i<4;i++) {
        const a=i*11, b=i*5.5;
        poly('#251f1b33',a-22,b-47,a-44,b,a-42,b+1);
        poly('#f2deb333',a-22,b-47,a-42,b+1,a-40,b+2);
      }
      poly('#211e1b44',-22,-48,-8,-16,-15,-24);
      poly('#dfc69b66',-22,-48,-11,-19,-8,-16);
      for (const a of [-1,1]) {
        x.strokeStyle='#d5c59f';x.lineWidth=1;
        x.beginPath();x.moveTo(23,-26);x.lineTo(23+a*28,10-a*12);x.stroke();
      }
    } else if (kind==='case' || kind==='bag') {
      const red=kind==='case';
      poly('#272020',-16,-9,4,-18,16,-12,16,2,-4,12,-16,6);
      poly(red?'#a56640':'#617786',-15,-9,4,-17,15,-12,-4,-3);
      poly(red?'#774028':'#384b57',-4,-3,15,-12,15,1,-4,10);
      poly(red?'#502c20':'#26333b',-15,-8,-5,-3,-5,10,-15,5);
      for (const a of [-12,0]) {
        const y=-10-a*.5;
        poly('#342822',a,y-5,a+3,y-6,a+14,y,a+11,y+1);
        rect('#c7a86c',a+12,y+1,2,6);
      }
      rect('#312620',-4,-19,9,3);rect('#312620',-4,-17,2,5);rect('#312620',3,-17,2,4);
    }
    sprites.set(kind,c);
    return c;
  };
})();

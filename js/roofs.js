// House roofs: project each plane once, then reuse the complete silhouette.
(function () {
  'use strict';
  const {U,C}=window.DSZ;
  const R=window.DSZ.HouseRoofs={};
  const enabled=new URLSearchParams(location.search).get('roofs')!=='flat';
  const tiles=new Map(), cache=new Map();
  const colors={
    '#3a3836':'#665b53', '#4a3430':'#a35339', '#2f3a33':'#506356',
    '#40434a':'#566579', '#4d4237':'#906245', '#38303a':'#684d50'
  };
  function texture(color) {
    if (tiles.has(color)) return tiles.get(color);
    const [c,x]=U.canvas2d(128,128), r=U.mulberry32(2461);
    x.fillStyle=color; x.fillRect(0,0,128,128);
    for (let j=0;j<8;j++) {
      const y=j*16;
      for (let i=0;i<8;i++) {
        const a=i*16;
        x.fillStyle=r()<.5?'#ffe9ba10':'#150d1621'; x.fillRect(a,y,16,16);
        x.fillStyle='#160f1770'; x.fillRect(a,y,2,16);
        x.fillStyle='#fff0c72c'; x.fillRect(a+2,y,3,16);
        x.fillStyle='#1f171a29'; x.fillRect(a+12,y,4,16);
      }
      x.fillStyle='#160e157d'; x.fillRect(0,y,128,2);
      x.fillStyle='#ffedcd36'; x.fillRect(0,y+2,128,1.5);
    }
    tiles.set(color,c); return c;
  }
  R.active=b=>enabled && b.kind==='house' && !b.flat;
  R.get=function (b,fixture,cover) {
    const snow=Math.round((cover || 0)*10);
    let roof=cache.get(b);
    if (roof && roof.snow===snow) {
      cache.delete(b); cache.set(b,roof);
      return roof;
    }
    // Work along the long axis. Swap world X/Y for houses running north-south.
    const swap=b.h>b.w || (b.h===b.w && b.id%3===0);
    const L=Math.max(b.w,b.h), span=Math.min(b.w,b.h), half=span/2;
    const hip=b.id%2===0, inset=hip ? half*.76 : 0;
    const rise=Math.round(half*(hip ? 16 : 19)), pad=64;
    const [c,x]=U.canvas2d(32*(L+span)+24,16*(L+span)+pad+12);
    const ox=32*b.h+12, oy=pad;
    const point=(u,v,h=0)=>[ox+(swap?v-u:u-v)*32,oy+(u+v)*16-h];
    const A=point(0,0), B=point(L,0), D=point(0,span), E=point(L,span);
    const P=point(inset,half,rise), Q=point(L-inset,half,rise);
    const color=colors[b.roof] || b.roof;
    const pattern=x.createPattern(texture(color),'repeat');
    const top=new Int16Array(c.width).fill(c.height), bottom=new Int16Array(c.width).fill(-1);
    // Precompute the actual ridge outline for character cutaways and precipitation.
    function edge(a,b) {
      if (a[0]>b[0]) [a,b]=[b,a];
      for (let i=Math.ceil(a[0]);i<=b[0];i++) {
        const y=a[1]+(b[1]-a[1])*(i-a[0])/(b[0]-a[0] || 1);
        top[i]=Math.min(top[i],y-3); bottom[i]=Math.max(bottom[i],y+3);
      }
    }
    function path(points) {
      x.beginPath();
      for (const p of points) x.lineTo(...p);
      x.closePath();
    }
    function stroke(a,b,width,col) {
      x.beginPath(); x.moveTo(...a); x.lineTo(...b);
      x.lineWidth=width; x.strokeStyle=col; x.stroke();
    }
    function trim(a,b,ridge) {
      stroke(a,b,ridge?6:5,'#201e20');
      stroke(a,b,ridge?4:3,ridge?color:'#65594c');
      stroke([a[0],a[1]-1],[b[0],b[1]-1],1.3,'#e1ccacaa');
    }
    function plane(a,b,p,q,length,cut,shade) {
      const du=(b[0]-a[0])/length, dv=(b[1]-a[1])/length;
      const points=[a,b,q,p];
      for (let i=0;i<4;i++) edge(points[i],points[(i+1)%4]);
      x.save(); path(points); x.fillStyle=color; x.fill(); x.clip();
      // Remove the along-eave component of the hip before mapping tile courses.
      x.save();
      x.transform(du/64,dv/64,(p[0]-a[0]-du*cut)/(half*64),
        (p[1]-a[1]-dv*cut)/(half*64),a[0],a[1]);
      x.fillStyle=pattern; x.fillRect(-2,-2,length*64+4,half*64+4); x.restore();
      if (snow) {
        x.fillStyle=`rgba(228,237,246,${snow*.08})`;
        x.fillRect(0,0,c.width,c.height);
        const r=U.mulberry32(b.id*51+a[0]);
        x.fillStyle=`rgba(246,250,255,${snow*.032})`;
        for (let i=0;i<36;i++) {
          const t=r(), f=r()*.55;
          const u=a[0]+(b[0]-a[0])*t, v=a[1]+(b[1]-a[1])*t;
          x.beginPath();
          x.ellipse(u+(p[0]+(q[0]-p[0])*t-u)*f,v+(p[1]+(q[1]-p[1])*t-v)*f,
            7+r()*21,2+r()*5,Math.atan2(dv,du),0,Math.PI*2); x.fill();
        }
      }
      x.fillStyle=shade; x.fillRect(0,0,c.width,c.height); x.restore();
    }
    x.lineJoin='round'; x.lineCap='round';
    const light='#ffe9bc1f', dark='#08142462';
    if (!hip) {
      // Visible triangular end wall, with horizontal siding and a louvred vent.
      x.save(); path([B,E,Q]); x.clip();
      x.transform(swap?32:-32,16,0,1,B[0],B[1]);
      x.fillStyle=swap?'#aa9477':'#736451'; x.fillRect(0,-rise,span,rise+1);
      x.fillStyle='#30251c55';
      for (let y=-8;y>-rise;y-=8) x.fillRect(0,y,span,1.6);
      x.fillStyle='#312e2b'; x.fillRect(half-.39,-rise*.53,.78,18);
      x.fillStyle='#bdac8c'; for (let j=0;j<4;j++) x.fillRect(half-.33,-rise*.53+3+j*4,.66,1.5);
      x.restore(); edge(B,E);
    }
    plane(A,B,P,Q,L,inset,'#08101b44');
    if (hip) plane(A,D,P,P,span,half,'#16171c30');
    plane(D,E,P,Q,L,inset,swap?dark:light);
    if (hip) plane(B,E,Q,Q,span,half,swap?light:dark);
    for (const [a,b] of [[A,P],[D,P],[B,Q],[E,Q],[P,Q]]) trim(a,b,true);
    trim(D,E,false); trim(B,E,false);
    if (b.id%4!==0) {
      const u=inset+(L-2*inset)*(b.id%3===0 ? .34 : .67), v=half+.64;
      const [a,d]=point(u,v,rise*(span-v)/half);
      fixture(x,b,a,d);
    }
    roof={c,x:(b.x-b.y)*32-ox,y:(b.x+b.y)*16-C.WH-oy,top,bottom,b,hip,snow,
      depth:b.x+b.y+b.w+b.h-.98};
    cache.set(b,roof);
    if (cache.size>20) cache.delete(cache.keys().next().value);
    return roof;
  };
  R.clear=()=>cache.clear();
})();

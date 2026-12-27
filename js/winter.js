// Paint once at 5x resolution; CSS moves the snow.
(() => {
  const canvas = document.getElementById('winter');
  let c = canvas.getContext('2d');
  canvas.style.imageRendering='auto';
  c.scale(5,5);
  c.translate(-385, -68);
  c.lineJoin=c.lineCap='round';
  function shape(d,fill,stroke,width=.65) {
    const path=new Path2D(d);
    if (fill) { c.fillStyle=fill; c.fill(path); }
    if (stroke) { c.strokeStyle=stroke; c.lineWidth=width; c.stroke(path); }
  }
  function shade(x,y,dx,dy,...colors) {
    const g=c.createLinearGradient(x,y,x+dx,y+dy);
    colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v));
    return g;
  }
  const rand = DSZ.U.mulberry32(251226);
  const rect = (x, y, w, h, color) => {
    c.fillStyle = color;
    c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  };
  function glow(x, y, r, color) {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color); g.addColorStop(1, color.slice(0, 7) + '00');
    c.globalCompositeOperation = 'lighter';
    rect(x - r, y - r, r * 2, r * 2, g);
    c.globalCompositeOperation = 'source-over';
  }
  function disk(x,y,r,color,ry=r) {
    c.beginPath(); c.ellipse(x,y,r,ry,0,0,Math.PI*2);
    c.fillStyle=color; c.fill();
  }
  function sparkle(x, y, r) {
    c.save(); c.translate(x,y);
    for (let i=0;i<5;i++) {
      shape(`M0 0 L-2.6 -3.4 L0 -${r} L2.6 -3.4Z`,'#ffb32f');
      shape(`M0 0 L-2.6 -3.4 L0 -${r}Z`,'#fff8be');
      c.rotate(Math.PI*2/5);
    }
    c.restore(); glow(x,y,6,'#fff6bbc0');
  }
  function pine(x, base, height) {
    const top = base - height;
    rect(x - height * .023, top, height * .046, height, '#172035');
    for (let j = 7; j >= 0; j--) {
      const y = top + height * (.08 + .108 * j), w = height * (.035 + .029 * j);
      c.save(); c.translate(x,y);
      shape(`M0 -15 Q${-w*.45} 3 ${-w} 13 Q0 25 ${w} 13 Q${w*.45} 3 0 -15`,'#081e2a');
      for (let i=10;i>=0;i--) {
        const t=(i%2?-1:1)*Math.ceil(i/2)/5;
        c.save(); c.translate(w*t*.52,Math.abs(t)*5-6+rand()*2);
        c.rotate(-t*(.33+j*.065)); c.scale(.33+j*.11,.72+rand()*.23);
        shape('M0 -6 Q-2 5 -7 11 L-4 10 L-8 17 L-4 15 L-5 21 L-2 19 L0 25 L3 18 L5 21 L5 15 L8 17 L5 10 L7 11 Q2 4 0 -6',
          shade(-5,5,10,16,t<0?'#328471':'#236153','#10463f','#061d2a'));
        for(let k=0;k<8;k++) {
          const a=5+k*1.9, b=(k%2?1:-1)*(3+rand()*3);
          shape(`M0 ${a} q${b*.3} 2 ${b} 4`,null,'#93cead45',.52);
        }
        shape('M-7 11 Q-4 8 -3 4 Q0 -3 3 4 L6 10 Q3 8 2 10 Q0 15 -2 9 Q-5 12 -7 11',
          shade(0,3,1,9,'#ebfaff',t<0?'#8bb7cf':'#6083a4'));
        c.restore();
      }
      c.restore();
    }
  }
  const bulbs = ['#ff453d', '#ffbc38', '#28efad', '#ff7438', '#81c5ff'];
  function bulb(x, y, i) {
    const color = bulbs[i % bulbs.length];
    glow(x, y, 7, color + 'b0'); disk(x,y,1.35,color); disk(x-.2,y-.25,.72,'#fff7bc');
  }
  // Small snowdrift under the presents and boots.
  for (const [x, y, w, h] of [[486, 262, 41, 5], [421, 274, 23, 3]]) {
    disk(x,y,w,shade(x,y-h,0,h*2,'#fff','#c1e0f6','#7090b7'),h);
  }
  // Tree with draped lights, ornaments and wrapped parcels.
  pine(485, 260, 157);
  for (let j = 0; j < 7; j++) {
    const w = 5 + j * 4.7;
    const a=121+j*18;
    shape(`M${485-w} ${a-3.5} Q485 ${a+10} ${485+w} ${a+3.5}`,null,'#c59a53',.55);
    for (let i = 0; i <= j + 2; i++) {
      const t = i / (j + 2);
      const x = 485 + w * (2 * t - 1), y = 121 + j * 18 + Math.sin(t * Math.PI) * 5 + (t - .5) * 7;
      if (i % 2) {
        shape(`M${x} ${y}v5`,null,'#f8cb74');
        disk(x,y+6,2.4,shade(x-1,y+4,2,4,...(j%2?['#ffac72','#f22e36','#820e28']:['#fff6ae','#ffae30','#b45917'])));
        disk(x-.8,y+5,.67,'#fff8cb');
      }
      bulb(x, y, j * 2 + i);
    }
  }
  glow(485, 100, 30, '#ff9d26a0'); glow(485, 100, 13, '#ffca4a'); sparkle(485, 100, 10);
  for (const [x, y, w, color] of [[456, 258, 16, '#ae2531'], [491, 261, 20, '#a22c45'], [478, 265, 13, '#177268'], [510, 264, 10, '#3655a2']]) {
    rect(x, y - w, w, w, color); rect(x - 1, y - w, w + 2, 3, '#ff7350');
    rect(x + w / 2 - 1, y - w, 3, w, '#ffcd64'); rect(x, y - w / 2, w, 2, '#ffcd64');
  }
  // Santa survivor with his sack.
  c.translate(401,205);
  const ink='#301d2b', fur='#fff9ea', blue='#afc8dc';
  const coat=shade(8,33,27,6,'#ff6542','#d5232d','#800e26');
  disk(21,69,18,'#16254680',1.8);
  shape('M27 27 Q34 21 41 22 L37 17 Q42 13 44 18 L50 16 L46 23 C58 36 56 52 41 54 L29 53Z',
    shade(34,23,14,28,'#ffc177','#b66431','#572637'),ink);
  shape('M39 22 Q44 24 47 22 M42 24 L46 32 M44 24 Q50 28 51 35',null,'#663127',1.4);
  shape('M10 50 L12 64 H20 L22 54 L25 64 H33 L34 49Z','#af182c',ink);
  for (const x of [10,24]) {
    c.save(); c.translate(x,60);
    shape('M1 0 H10 L10 8 Q4 10 -4 9 Q-6 5 1 4Z','#252036','#141424');
    shape('M-3 7 Q0 5 2 6',null,'#69667b');
    disk(5,0,5.6,blue,1.8); c.restore();
  }
  shape('M18 23 Q7 27 7 50 Q20 55 37 50 Q37 24 25 23Z',coat,ink);
  shape('M8 50 Q20 53 36 50',null,blue,5);
  shape('M8 49 Q20 52 36 49',null,fur,3);
  shape('M8 43 Q22 46 36 43',null,'#241925',4);
  shape('M15 42 H21 V47 H15Z',null,'#ffc659',1.35);
  shape('M11 28 Q3 32 4 43 L11 44 L15 35 M29 29 Q36 45 43 29 L38 26 L34 32',coat,ink);
  for(const [x,y] of [[7,46],[41,25]]) {
    disk(x,y,3.8,'#272033',4.2); disk(x-3,y,1.7,'#352438',2.4);
    disk(x,y+(x===7?-4:4),4.8,fur,2.3);
  }
  disk(20,19,10,blue,11);
  disk(18,19,8.4,'#f29969',7);
  shape('M10 21 Q6 27 11 30 Q10 34 15 34 Q17 39 22 36 Q28 37 30 28 Q32 20 26 17 Q24 25 19 24Z',
    shade(15,24,7,12,fur,'#eff7ff',blue));
  // Lift the cheeks and whiskers so the smile reads at menu scale.
  for (const x of [12.5,21.5]) {
    disk(x,20.8,2.4,'#ef785d',1.35);
    shape(`M${x-2} 16.8 q2 -1.7 4 0`,null,fur,1.45);
    shape(`M${x-1.6} 19.5 q1.6 -2.8 3.2 0`,null,ink,1.35);
  }
  shape('M12.6 23.7 Q17 25.8 21.6 23.5 C20.7 30.8 13.5 30.8 12.6 23.7Z','#681e2b');
  shape('M14.5 27.1 Q17 25.6 19.7 27 Q17.2 29.8 14.5 27.1Z','#f47d78');
  shape('M17 21 Q13 20 11 22 Q9 23 7.6 21 C8 25 12 26 17 23.6 C22 26 26 25 26.6 20.8 Q25 23 23 22 Q21 20 17 21Z',fur);
  disk(16.6,21,2.9,'#f47855',2); disk(16,20.4,.75,'#ffd7a0');
  shape('M10 13 Q17 -6 30 3 Q36 6 38 14 Q32 9 28 9 L29 14Z',coat,ink);
  shape('M9 14 Q18 10 29 14',null,blue,5.8);
  shape('M9 13 Q18 9 29 13',null,fur,4.7);
  disk(38,14,3.8,fur);

  c = document.getElementById('garland').getContext('2d');
  // Shallow loops of bulbs frame the sky.
  for (let x = 0; x < 560; x++) {
    const y = 10 * Math.abs(Math.sin(x * Math.PI / 112));
    rect(x, y, 1, 2, '#020912');
    if (x % 14 !== 7) continue;
    rect(x - 1, y + 1, 3, 4, '#091520');
    const color = bulbs[((x - 7) / 14) % bulbs.length];
    glow(x, y + 6, 10, color + '80');
    rect(x - 1, y + 4, 3, 4, color);
    rect(x, y + 5, 1, 2, '#fffac2');
  }
})();

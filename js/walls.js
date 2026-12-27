/* Dead SectorZ — procedural wall faces (flat elevation art, sheared into iso faces) */
(function () {
  'use strict';
  const DSZ = window.DSZ, U = DSZ.U, C = DSZ.C;
  const WH = C.WH, AW = 64;
  const Walls = DSZ.Walls = {};
  const cache = new Map();

  const COL = {
    siding_sage: [123,155,148], siding_slate: [97,112,132], siding_clay: [176,121,94],
    stucco_rose: [183,143,124], stucco_ash: [151,155,146],
    siding_w: [186, 184, 176], siding_b: [128, 150, 170], siding_g: [120, 146, 118], siding_y: [190, 172, 118], siding_r: [150, 82, 70],
    brick_r: [128, 66, 52], brick_b: [104, 72, 56], block: [128, 128, 124], stucco: [186, 170, 140], metal: [112, 122, 130], barn: [120, 52, 44],
    bwood: [150, 108, 66], bmetal: [118, 124, 132],
    int_cream: [196, 184, 150], int_green: [134, 156, 128], int_blue: [128, 146, 168], int_tile: [200, 204, 204], int_conc: [120, 120, 118], int_dark: [96, 82, 78]
  };
  Walls.mats = Object.keys(COL);
  const rgb = (c, k) => 'rgb(' + Math.min(255, c[0] * k | 0) + ',' + Math.min(255, c[1] * k | 0) + ',' + Math.min(255, c[2] * k | 0) + ')';

  function weather(x, rng, str, bottomGrime) {
    for (let i = 0; i < 26 * str; i++) { // rain streaks
      const px = rng() * AW, w = 0.6 + rng() * 2, h = 12 + rng() * 60, py = rng() * (WH - h);
      const g = x.createLinearGradient(0, py, 0, py + h);
      g.addColorStop(0, 'rgba(10,8,6,0)'); g.addColorStop(0.3, 'rgba(10,8,6,' + (0.06 + rng() * 0.1) + ')'); g.addColorStop(1, 'rgba(10,8,6,0)');
      x.fillStyle = g; x.fillRect(px, py, w, h);
    }
    for (let i = 0; i < 160 * str; i++) { x.fillStyle = rng() < 0.5 ? 'rgba(0,0,0,' + rng() * 0.12 + ')' : 'rgba(255,255,255,' + rng() * 0.07 + ')'; x.fillRect(rng() * AW, rng() * WH, 1 + rng() * 2, 1 + rng() * 2); }
    if (bottomGrime !== false) {
      const g = x.createLinearGradient(0, WH - 32, 0, WH); g.addColorStop(0, 'rgba(24,18,12,0)'); g.addColorStop(1, 'rgba(24,18,12,0.5)'); x.fillStyle = g; x.fillRect(0, WH - 32, AW, 32);
      for (let i = 0; i < 10; i++) { x.fillStyle = 'rgba(40,60,30,' + (0.1 + rng() * 0.2) + ')'; x.beginPath(); x.ellipse(rng() * AW, WH - rng() * 8, 3 + rng() * 6, 1 + rng() * 4, 0, 0, 7); x.fill(); }
    }
    const g2 = x.createLinearGradient(0, 0, 0, 16); g2.addColorStop(0, 'rgba(0,0,0,0.38)'); g2.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g2; x.fillRect(0, 0, AW, 16);
  }

  function baseArt(x, mat, rng) {
    const c = COL[mat] || COL.block, v = 0.9 + rng() * 0.2;
    x.fillStyle = rgb(c, v); x.fillRect(0, 0, AW, WH);
    if (mat.indexOf('siding') === 0) {
      for (let y = 0; y < WH; y += 8) {
        x.fillStyle = 'rgba(0,0,0,0.28)'; x.fillRect(0, y + 6, AW, 2);
        x.fillStyle = 'rgba(255,255,255,0.12)'; x.fillRect(0, y, AW, 1.5);
        if (rng() < 0.2) { x.fillStyle = 'rgba(' + (rng() < 0.5 ? '0,0,0' : '255,255,255') + ',0.07)'; x.fillRect(0, y + 1, AW, 5); }
      }
      for (let i = 0; i < 5; i++) { x.fillStyle = 'rgba(230,226,214,0.35)'; const px = rng() * 56, py = rng() * (WH - 14); x.beginPath(); x.moveTo(px, py); x.lineTo(px + 4 + rng() * 6, py + rng() * 2); x.lineTo(px + 3 + rng() * 5, py + 4 + rng() * 6); x.lineTo(px, py + 3); x.fill(); } // peeling
    } else if (mat.indexOf('brick') === 0 || mat === 'store_brick') {
      x.fillStyle = 'rgba(40,34,30,0.9)'; x.fillRect(0, 0, AW, WH);
      for (let r = 0, y = 0; y < WH; r++, y += 6) for (let bx = (r & 1) ? -8 : 0; bx < AW; bx += 16) {
        const k = 0.72 + rng() * 0.5; x.fillStyle = rgb(c, k); x.fillRect(bx + 0.5, y + 0.5, 15, 5);
        x.fillStyle = 'rgba(255,255,255,0.08)'; x.fillRect(bx + 0.5, y + 0.5, 15, 1);
        if (rng() < 0.05) { x.fillStyle = 'rgba(0,0,0,0.4)'; x.fillRect(bx + 3, y + 1, 9, 4); }
      }
    } else if (mat === 'block') {
      for (let y = 0; y < WH; y += 12) { x.fillStyle = 'rgba(0,0,0,0.35)'; x.fillRect(0, y, AW, 1.5); for (let bx = (y / 12 & 1) ? 0 : 16; bx < AW; bx += 32) x.fillRect(bx, y, 1.5, 12); }
    } else if (mat === 'metal' || mat === 'bmetal') {
      for (let px = 0; px < AW; px += 4) { x.fillStyle = 'rgba(0,0,0,0.25)'; x.fillRect(px, 0, 1.4, WH); x.fillStyle = 'rgba(255,255,255,0.13)'; x.fillRect(px + 2, 0, 1.2, WH); }
      for (let i = 0; i < 7; i++) { const px = rng() * AW, g = x.createLinearGradient(0, 0, 0, WH); g.addColorStop(0, 'rgba(120,60,24,0)'); g.addColorStop(0.5, 'rgba(120,60,24,0.35)'); g.addColorStop(1, 'rgba(120,60,24,0)'); x.fillStyle = g; x.fillRect(px, 0, 2 + rng() * 5, WH); }
    } else if (mat === 'barn') {
      for (let px = 0; px < AW; px += 10) { x.fillStyle = 'rgba(0,0,0,0.4)'; x.fillRect(px, 0, 1.5, WH); x.fillStyle = 'rgba(255,255,255,0.08)'; x.fillRect(px + 2, 0, 1, WH); }
    } else if (mat === 'bwood') {
      for (let y = 0; y < WH; y += 11) { x.fillStyle = 'rgba(0,0,0,0.4)'; x.fillRect(0, y + 9, AW, 2); x.fillStyle = 'rgba(255,255,255,0.12)'; x.fillRect(0, y, AW, 1); x.fillStyle = rgb(c, 0.85 + rng() * 0.3); x.globalAlpha = 0.4; x.fillRect(0, y + 1, AW, 8); x.globalAlpha = 1; }
      x.fillStyle = 'rgba(40,28,16,0.8)'; for (let y = 4; y < WH; y += 11) { x.fillRect(4, y, 2, 2); x.fillRect(58, y, 2, 2); }
    } else if (mat.startsWith('stucco')) {
      for (let i = 0; i < 400; i++) { x.fillStyle = rng() < 0.5 ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.1)'; x.fillRect(rng() * AW, rng() * WH, 2, 2); }
      if (rng() < 0.6) { x.strokeStyle = 'rgba(30,24,20,0.6)'; x.lineWidth = 1; x.beginPath(); let px = rng() * AW, py = 0; x.moveTo(px, py); while (py < WH * 0.7) { px += (rng() - 0.5) * 6; py += 4 + rng() * 5; x.lineTo(px, py); } x.stroke(); }
    } else if (mat === 'int_tile') {
      x.fillStyle = rgb(c, 1); x.fillRect(0, 0, AW, WH);
      for (let y = 0; y < WH; y += 16) { x.fillStyle = 'rgba(0,0,0,0.18)'; x.fillRect(0, y, AW, 1); } for (let px = 0; px < AW; px += 16) { x.fillStyle = 'rgba(0,0,0,0.18)'; x.fillRect(px, 0, 1, WH); }
    } else if (mat.indexOf('int_') === 0) {
      for (let px = 0; px < AW; px += 8) { x.fillStyle = 'rgba(255,255,255,' + (px % 16 ? 0.05 : 0) + ')'; x.fillRect(px, 0, 8, WH); }
      x.fillStyle = rgb(c, 0.6); x.fillRect(0, WH - 30, AW, 30);            // wainscot
      x.fillStyle = rgb(c, 0.4); x.fillRect(0, WH - 31, AW, 2);
      x.fillStyle = 'rgba(0,0,0,0.5)'; x.fillRect(0, WH - 6, AW, 6);        // baseboard
      x.fillStyle = 'rgba(255,255,255,0.12)'; x.fillRect(0, WH - 6, AW, 1);
    }
    weather(x, rng, mat.indexOf('int_') === 0 ? 0.6 : 1, mat.indexOf('int_') !== 0);
  }

  function glassGrad(x, y0, y1, lit) {
    const g = x.createLinearGradient(0, y0, 0, y1);
    if (lit) { g.addColorStop(0, 'rgb(226,176,90)'); g.addColorStop(1, 'rgb(168,112,52)'); }
    else { g.addColorStop(0, 'rgb(18,26,34)'); g.addColorStop(1, 'rgb(48,62,74)'); }
    return g;
  }
  function windowArt(x, rng, v, trim) {
    const wx = 14, wy = 24, ww = 36, wh = 40;
    x.fillStyle = 'rgba(0,0,0,0.5)'; x.fillRect(wx - 4, wy - 4, ww + 8, wh + 8);
    x.fillStyle = trim; x.fillRect(wx - 3, wy - 3, ww + 6, wh + 6);
    x.fillStyle = glassGrad(x, wy, wy + wh, v === 3); x.fillRect(wx, wy, ww, wh);
    if (v === 2) { x.fillStyle = 'rgba(120,70,70,0.85)'; x.fillRect(wx, wy, 12, wh * 0.8); x.fillRect(wx + ww - 12, wy, 12, wh * 0.8); x.fillStyle = 'rgba(0,0,0,0.25)'; for (let i = 0; i < 4; i++) x.fillRect(wx + i * 3, wy, 1, wh * 0.8); }
    const rg = x.createLinearGradient(wx, wy, wx + ww, wy + wh); rg.addColorStop(0, 'rgba(255,255,255,0.0)'); rg.addColorStop(0.45, 'rgba(255,255,255,0.16)'); rg.addColorStop(0.6, 'rgba(255,255,255,0)'); x.fillStyle = rg; x.fillRect(wx, wy, ww, wh);
    x.fillStyle = trim; x.fillRect(wx + ww / 2 - 1, wy, 2, wh); x.fillRect(wx, wy + wh / 2 - 1, ww, 2);
    if (v === 1) { // broken
      x.fillStyle = 'rgba(0,0,0,0.85)'; x.beginPath(); x.moveTo(wx + 2, wy + 2); x.lineTo(wx + 16, wy + 6); x.lineTo(wx + 10, wy + 18); x.lineTo(wx + 22, wy + 24); x.lineTo(wx + 6, wy + 30); x.lineTo(wx + 2, wy + 20); x.fill();
      x.strokeStyle = 'rgba(255,255,255,0.55)'; x.lineWidth = 0.8; for (let i = 0; i < 9; i++) { x.beginPath(); const px = wx + 8 + rng() * 20, py = wy + 8 + rng() * 20; x.moveTo(px, py); x.lineTo(px + (rng() - 0.5) * 22, py + (rng() - 0.5) * 22); x.stroke(); }
    }
    x.fillStyle = 'rgba(255,255,255,0.35)'; x.fillRect(wx - 5, wy + wh + 1, ww + 10, 3); x.fillStyle = 'rgba(0,0,0,0.5)'; x.fillRect(wx - 5, wy + wh + 4, ww + 10, 2);
  }
  function boardedArt(x, rng, trim) {
    windowArt(x, rng, 0, trim);
    for (let i = 0; i < 3; i++) {
      const y = 28 + i * 13, a = (rng() - 0.5) * 0.18;
      x.save(); x.translate(32, y + 5); x.rotate(a);
      x.fillStyle = 'rgb(' + (110 + rng() * 30 | 0) + ',' + (80 + rng() * 20 | 0) + ',50)'; x.fillRect(-26, -5, 52, 10);
      x.fillStyle = 'rgba(0,0,0,0.4)'; x.fillRect(-26, 4, 52, 1.5); x.fillStyle = 'rgba(30,20,10,0.9)'; x.fillRect(-22, -1, 2, 2); x.fillRect(20, -1, 2, 2); x.restore();
    }
  }
  function doorArt(x, rng, v, open) {
    const dx = 10, dy = 16, dw = 44, dh = WH - 16;
    x.fillStyle = 'rgba(0,0,0,0.55)'; x.fillRect(dx - 4, dy - 4, dw + 8, dh + 4);
    x.fillStyle = v === 1 ? '#c9c6bc' : '#4a3a2a'; x.fillRect(dx - 3, dy - 3, dw + 6, dh + 3);
    if (open) {
      const g = x.createLinearGradient(0, dy, 0, dy + dh); g.addColorStop(0, '#0a0a0c'); g.addColorStop(1, '#1b1814'); x.fillStyle = g; x.fillRect(dx, dy, dw, dh);
      x.fillStyle = '#5a4630'; x.beginPath(); x.moveTo(dx, dy); x.lineTo(dx + 9, dy + 4); x.lineTo(dx + 9, dy + dh - 2); x.lineTo(dx, dy + dh); x.fill();
      return;
    }
    const cols = ['#6b4a2a', '#d7d4c8', '#3f5a3e', '#6a7076'], base = cols[v & 3];
    x.fillStyle = base; x.fillRect(dx, dy, dw, dh);
    x.fillStyle = 'rgba(0,0,0,0.22)'; x.fillRect(dx + 5, dy + 6, 15, 24); x.fillRect(dx + 24, dy + 6, 15, 24); x.fillRect(dx + 5, dy + 36, 15, 28); x.fillRect(dx + 24, dy + 36, 15, 28);
    x.fillStyle = 'rgba(255,255,255,0.14)'; x.fillRect(dx + 5, dy + 6, 15, 1); x.fillRect(dx + 24, dy + 6, 15, 1); x.fillRect(dx + 5, dy + 36, 15, 1); x.fillRect(dx + 24, dy + 36, 15, 1);
    x.fillStyle = '#b8a24a'; x.beginPath(); x.arc(dx + dw - 7, dy + dh * 0.55, 2.4, 0, 7); x.fill();
    x.fillStyle = 'rgba(0,0,0,0.55)'; x.fillRect(dx, dy + dh - 6, dw, 6);
    const g = x.createLinearGradient(dx, 0, dx + dw, 0); g.addColorStop(0, 'rgba(0,0,0,0.25)'); g.addColorStop(0.5, 'rgba(255,255,255,0.06)'); g.addColorStop(1, 'rgba(0,0,0,0.3)'); x.fillStyle = g; x.fillRect(dx, dy, dw, dh);
  }
  function storeArt(x, rng, v) {
    const bands = ['#7a2a2a', '#2a5a7a', '#2a6a44', '#8a6a1c', '#4a3a6a'];
    x.fillStyle = bands[v % bands.length]; x.fillRect(0, 6, AW, 18);
    x.fillStyle = 'rgba(255,255,255,0.3)'; for (let i = 0; i < 3; i++) x.fillRect(8 + i * 18, 12, 12 + rng() * 4, 5);
    x.fillStyle = 'rgba(0,0,0,0.4)'; x.fillRect(0, 22, AW, 3);
    x.fillStyle = 'rgba(0,0,0,0.5)'; x.fillRect(3, 30, 58, 58);
    x.fillStyle = '#26282a'; x.fillRect(4, 31, 56, 56);
    x.fillStyle = glassGrad(x, 34, 84, false); x.fillRect(7, 34, 50, 50);
    const rg = x.createLinearGradient(7, 34, 57, 84); rg.addColorStop(0.25, 'rgba(255,255,255,0)'); rg.addColorStop(0.4, 'rgba(255,255,255,0.15)'); rg.addColorStop(0.5, 'rgba(255,255,255,0)'); x.fillStyle = rg; x.fillRect(7, 34, 50, 50);
    x.fillStyle = '#26282a'; x.fillRect(31, 34, 2, 50);
    if (v & 4) { x.fillStyle = 'rgba(0,0,0,0.9)'; x.beginPath(); x.moveTo(7, 34); x.lineTo(32, 44); x.lineTo(18, 60); x.lineTo(7, 52); x.fill(); x.strokeStyle = 'rgba(255,255,255,0.5)'; x.lineWidth = 0.8; for (let i = 0; i < 8; i++) { const px = 20 + rng() * 30, py = 40 + rng() * 36; x.beginPath(); x.moveTo(px, py); x.lineTo(px + (rng() - 0.5) * 24, py + (rng() - 0.5) * 24); x.stroke(); } }
  }
  function garageArt(x, rng) {
    x.fillStyle = 'rgba(0,0,0,0.5)'; x.fillRect(2, 18, 60, WH - 18);
    x.fillStyle = '#9a9a94'; x.fillRect(4, 20, 56, WH - 20);
    for (let y = 22; y < WH; y += 9) { x.fillStyle = 'rgba(0,0,0,0.35)'; x.fillRect(4, y + 7, 56, 2); x.fillStyle = 'rgba(255,255,255,0.15)'; x.fillRect(4, y, 56, 1); }
  }

  const shops = {
    grocery: ['MARKET','#516e39'], pharmacy: ['+ MED','#197566'],
    guns: ['ARMS','#853f30'], clothing: ['WEAR','#704463'],
    general: ['GOODS','#936030'], electronics: ['TECH','#326482'],
    diner: ['DINER','#aa3933'], gas: ['FUEL','#ad541e']
  };
  // Applied once, before projection. Only perimeter faces receive these details.
  function facade(x, kind, detail, rng, v) {
    const rect = (c,a,b,w,h) => { x.fillStyle=c; x.fillRect(a,b,w,h); };
    const door = kind === 'door' || kind === 'doorOpen';
    const shop = shops[detail];
    if (!door && kind !== 'garage' && kind !== 'store') {
      rect('#24222288',0,WH-12,AW,12);
      rect('#c5b9a569',0,WH-12,AW,2);
      rect('#201e1cb0',0,WH-3,AW,3);
    }
    rect('#191b20aa',0,0,AW,7);
    rect('#c1bba8aa',0,1,AW,2);
    if (shop && (door || kind === 'store')) {
      const [name,color] = shop;
      rect('#151719',0,2,64,door ? 13 : 26);
      rect(color,0,3,64,door ? 11 : 20);
      if (door) {
        x.fillStyle='#ffedc5'; x.font='bold 12px sans-serif'; x.textAlign='center';
        x.fillText(name,32,13,58);
      } else {
        for (let i=0;i<64;i+=16) rect('#f1dab9',i,3,8,20);
        rect('#32251f66',0,16,64,7);
        rect('#ffedc880',0,15,64,2);
        for (const y of [59,78]) {
          for (let j=0;j<7;j++) {
            const h=4+rng()*9;
            rect(rng()<.5?'#bc925466':'#689a9866',9+j*7,y-h,5,h);
          }
          rect('#13191e',7,y,50,3);
        }
      }
    } else if (kind === 'window' || kind === 'boarded') {
      rect('#1f191667',7,70,50,5);
      rect('#e2d5b9',7,65,50,3);
      rect('#19181788',8,18,48,3);
      if (kind === 'window' && v === 1) {
        x.strokeStyle='#c1deebbe'; x.lineWidth=1.2;
        x.beginPath(); x.moveTo(16,26); x.lineTo(30,30); x.lineTo(24,42);
        x.lineTo(36,48); x.lineTo(44,45); x.lineTo(50,38);
        x.moveTo(36,48); x.lineTo(39,55); x.lineTo(36,63); x.stroke();
        for (const a of [15,21,35]) rect('#aac4d1',a,63,4,2);
      }
      if (kind === 'boarded') {
        x.save(); x.translate(32,44); x.rotate(-.74);
        rect('#37251d',-34,-4,68,11); rect('#996842',-34,-5,68,9);
        rect('#d6a467',-34,-5,68,1.5);
        for (const a of [-30,27]) rect('#272326',a,-2,3,3);
        x.restore();
      }
    } else if (['SOS','HELP','KEEP OUT','QUARANTINE','NO FOOD'].includes(detail)) {
      x.save(); x.translate(32,45); x.rotate(rng()*.18-.13);
      const ink=detail==='SOS' || detail==='HELP' ? '#efe3bf' : '#b53324';
      const lines=detail==='QUARANTINE' ? ['QUARAN-','TINE'] : detail.split(' ');
      x.font='italic 900 '+(lines.length===1?26:18)+'px sans-serif'; x.textAlign='center';
      x.strokeStyle='#281716c9'; x.lineWidth=3; x.fillStyle=ink;
      if (lines.length===2) x.translate(0,9);
      lines.forEach((line,i)=>{
        const y=(i+1-lines.length)*18;
        x.strokeText(line,0,y,58); x.fillText(line,0,y,58);
      });
      x.globalAlpha=.78;
      for (let i=0;i<6;i++) x.fillRect(rng()*50-25,-3,1+rng(),4+rng()*11);
      x.rotate(-.05); x.fillRect(-25,5,52,2);
      x.restore();
    } else if (detail === 'drain') {
      rect('#221d1a70',46,4,13,WH-4);
      rect('#353638',43,0,10,WH-5); rect('#858982',44,0,6,WH-6);
      rect('#ced0bf',45,0,2,WH-6);
      for (const y of [8,42,79]) {
        rect('#343331',41,y,14,5); rect('#989387',42,y,12,2);
      }
    } else if (detail === 'ac') {
      rect('#24212088',12,24,46,32); rect('#423f38',8,20,46,30);
      rect('#c1bfac',9,20,44,27); rect('#eee2c9',9,20,44,3);
      rect('#706c5d',15,50,4,WH-50);
      for (let y=26;y<45;y+=4) rect('#54595a',35,y,15,2);
      x.beginPath(); x.arc(22,34,10,0,Math.PI*2); x.fillStyle='#33393a'; x.fill();
      for (let y=28;y<42;y+=3) rect('#959689',14,y,16,1);
      rect('#b1ad96',20,32,4,4);
    } else if (detail === 'crack') {
      x.beginPath(); x.moveTo(24,5);
      let a=24;
      for (let y=11;y<73;y+=7) {
        a+=(rng()-.45)*16; x.lineTo(a,y);
        if (rng()<.35) { x.lineTo(a+12,y+4); x.moveTo(a,y); }
      }
      x.strokeStyle='#241c18aa'; x.lineWidth=2; x.stroke();
    }
  }

  function interior(x, detail, v) {
    if (detail === 'clock') {
      x.save(); x.translate(32,27);
      for (const [r,color] of [[15,'#352820'],[12,'#e1d7b8']]) {
        x.fillStyle=color; x.beginPath(); x.arc(0,0,r,0,Math.PI*2); x.fill();
      }
      x.fillStyle='#322d29';
      for (let i=0;i<12;i++) { x.fillRect(-1,-11,2,2); x.rotate(Math.PI/6); }
      x.rotate(v*.9); x.fillRect(-1,-9,2,10); x.rotate(2.2); x.fillRect(-1,-6,2,7);
      x.restore();
    } else if (detail === 'landscape') {
      x.fillStyle='#231a1977'; x.fillRect(10,21,48,32);
      x.fillStyle='#553720'; x.fillRect(8,18,48,32);
      x.fillStyle='#d9bb89'; x.fillRect(11,21,42,26);
      x.fillStyle=v&1?'#e59e71':'#91b0bb'; x.fillRect(13,23,38,22);
      x.fillStyle='#ffe4a3'; x.beginPath(); x.arc(39,29,4,0,7); x.fill();
      x.fillStyle='#40545b'; x.beginPath(); x.moveTo(13,40); x.lineTo(26,27);
      x.lineTo(36,38); x.lineTo(45,33); x.lineTo(51,39); x.lineTo(51,45); x.lineTo(13,45); x.fill();
      x.fillStyle='#233932'; x.fillRect(13,41,38,4);
    } else if (detail === 'drapeRed' || detail === 'drapeBlue') {
      x.fillStyle='#372920'; x.fillRect(3,14,58,3);
      for (const side of [0,1]) {
        x.save(); if (side) { x.translate(64,0); x.scale(-1,1); }
        x.fillStyle=detail==='drapeRed'?'#934b42':'#476274';
        x.beginPath(); x.moveTo(7,17); x.lineTo(24,17); x.lineTo(16,49);
        x.lineTo(20,73); x.lineTo(6,73); x.fill();
        x.fillStyle='#25191955'; x.fillRect(9,17,3,56);
        x.fillStyle='#d1a96b'; x.fillRect(6,48,11,3); x.restore();
      }
    } else return false;
    return true;
  }
  // Saved base objects may have maxhp set to their remaining HP. Compare
  // against the construction definition so wear survives a reload.
  Walls.damage = o => {
    if (o.hp == null) return 0;
    const fraction = o.hp / DSZ.OBJDEF[o.t].hp;
    return fraction <= .33 ? 2 : fraction <= .67 ? 1 : 0;
  };
  function fortification(x, metal, kind, damage) {
    const rect=(col,a,b,w,h)=>{ x.fillStyle=col; x.fillRect(a,b,w,h); };
    const bolt=(a,b)=>{
      rect('#242222',a-2,b-2,4,4); rect('#d0c7ad',a-1,b-2,2,2);
    };
    const rail=(a,b,w,h)=>{
      rect('#231d19bb',a,b+2,w,h+1);
      rect(metal?'#535c62':'#60432c',a,b,w,h);
      rect(metal?'#b0b3ac':'#c1925e',a,b,w,1.5);
      bolt(a+5,b+h/2); bolt(a+w-5,b+h/2);
    };
    for (const a of [0,57]) {
      rect('#19181999',a,0,7,WH);
      rect(metal?'#444b4c':'#745035',a+1,0,5,WH);
      rect('#ebcd9855',a+1,0,1.5,WH);
    }
    rail(0,2,64,7);
    if (kind==='plain') {
      rail(0,WH-12,64,9);
      if (metal) {
        rail(0,41,64,8);
        for (const a of [4,60]) for (const b of [21,34,59,75]) bolt(a,b);
        rect('#343738',18,54,28,13);
        for (let a=18;a<45;a+=7) {
          x.fillStyle='#bc8b38'; x.beginPath(); x.moveTo(a,66); x.lineTo(a+4,55);
          x.lineTo(a+7,55); x.lineTo(a+3,66); x.fill();
        }
      } else {
        x.save(); x.translate(32,45); x.rotate(-.94); rail(-39,-4,78,8); x.restore();
      }
    } else if (kind==='door') {
      for (const b of [24,68]) {
        rect('#302b29',6,b,24,7); rect('#716965',6,b,24,2);
        bolt(10,b+3); bolt(26,b+3);
      }
      rect('#383333',41,48,13,13); rect('#cba04d',44,52,9,4);
    } else if (kind==='boarded') {
      x.save(); x.translate(32,43); x.rotate(-.67); rail(-31,-4,62,8); x.restore();
    }
    if (!damage) return;
    const r=U.mulberry32(metal?314:719);
    for (let i=0;i<damage*4;i++) {
      const a=8+r()*48,b=14+r()*65;
      if (kind==='doorOpen' && a>17 && a<52) continue;
      x.save(); x.translate(a,b); x.rotate(r()-.5);
      rect(metal?'#91472ccc':'#e0ad7199',-6,-1,14,4);
      rect('#291b18',-5,-2,12,3);
      rect('#221917',-2,-4,5,5); x.restore();
    }
    if (damage===2 && kind!=='doorOpen') {
      x.beginPath(); x.moveTo(20,9);
      for (let b=15;b<84;b+=8) x.lineTo(22+r()*18,b);
      x.strokeStyle='#1e1614'; x.lineWidth=3; x.stroke();
      rect('#1b1716cc',11,58,27,6); rect('#c58954',12,64,21,1);
    }
  }
  Walls.art = function (mat, kind, v, detail) {
    const [c, x] = U.canvas2d(AW, WH);
    const rng = U.mulberry32((mat.length * 7919 + v * 104729 + kind.length * 31337) >>> 0);
    baseArt(x, mat, rng);
    const trim = mat.indexOf('int_') === 0 ? '#554a40' : (v & 1 ? '#d8d4c6' : '#2e2a26');
    if (kind === 'window') windowArt(x, rng, v===2 && detail?.startsWith('drape') ? 0 : v & 3, trim);
    else if (kind === 'boarded') boardedArt(x, rng, trim);
    else if (kind === 'door') doorArt(x, rng, v & 3, false);
    else if (kind === 'doorOpen') doorArt(x, rng, v & 3, true);
    else if (kind === 'store') storeArt(x, rng, v);
    else if (kind === 'garage') garageArt(x, rng);
    if (mat==='bwood' || mat==='bmetal') fortification(x,mat==='bmetal',kind,Number(detail)||0);
    else if (detail && !interior(x,detail,v)) facade(x, kind, detail, rng, v);
    return c;
  };

  // Face sprite (32 x WH+16): side 'L' faces +y, 'R' faces +x
  Walls.get = function (mat, kind, side, v, detail = '') {
    const key = mat + '|' + kind + '|' + side + '|' + v + '|' + detail;
    let f = cache.get(key);
    if (f) return f;
    const art = Walls.art(mat, kind, v, detail);
    const [c, x] = U.canvas2d(32, WH + 16);
    x.imageSmoothingQuality = 'high';
    if (side === 'L') x.setTransform(0.5, 0.25, 0, 1, 0, 0); else x.setTransform(0.5, -0.25, 0, 1, 0, 16);
    x.drawImage(art, 0, 0);
    x.setTransform(1, 0, 0, 1, 0, 0);
    // directional shading
    x.globalCompositeOperation = 'source-atop';
    x.fillStyle = side === 'L' ? 'rgba(10,14,24,0.16)' : 'rgba(6,8,18,0.46)';
    x.fillRect(0, 0, 32, WH + 16);
    const g = x.createLinearGradient(0, 0, 0, WH + 16); g.addColorStop(0, 'rgba(0,0,0,0.2)'); g.addColorStop(0.5, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.25)');
    x.fillStyle = g; x.fillRect(0, 0, 32, WH + 16);
    x.globalCompositeOperation = 'source-over';
    f = c; cache.set(key, f); return f;
  };

  const topCache = new Map();
  Walls.top = function (color) {
    let t = topCache.get(color);
    if (t) return t;
    const [c, x] = U.canvas2d(64, 32);
    x.fillStyle = color; x.beginPath(); x.moveTo(32, 0); x.lineTo(64, 16); x.lineTo(32, 32); x.lineTo(0, 16); x.closePath(); x.fill();
    x.strokeStyle = 'rgba(255,255,255,0.1)'; x.lineWidth = 1; x.stroke();
    if (color==='#8a6a44' || color==='#7a8088') {
      x.clip(); x.setTransform(.5,.25,-.5,.25,32,0);
      const metal=color==='#7a8088';
      for (let y=0;y<64;y+=metal?32:16) {
        x.fillStyle='#211d1c99'; x.fillRect(0,y,64,3);
        x.fillStyle='#e7d8b566'; x.fillRect(0,y+3,64,2);
        x.fillStyle='#292525'; x.fillRect(5,y+7,3,3); x.fillRect(56,y+7,3,3);
      }
    }
    topCache.set(color, c); return c;
  };
  const joined = new Map(), faceIds = new WeakMap();
  let faceId = 0;
  function idFor(face) {
    if (!face) return 0;
    let id = faceIds.get(face);
    if (!id) { id = ++faceId; faceIds.set(face, id); }
    return id;
  }
  // A 60% core with short arms to adjoining tiles. Anchor perimeter walls
  // under the eaves; centre partitions on the original collision grid.
  Walls.slim = function (left,right,color,mask,ax,ay,wallS,wallE) {
    const key=['slim',idFor(left),idFor(right),color,mask,ax,ay,+!!wallS,+!!wallE].join(',');
    if (joined.has(key)) return joined.get(key);
    const [c,x]=U.canvas2d(64,WH+32);
    const l=ax*.2, r=l+.6, t=ay*.2, b=t+.6;
    const west=mask&1, east=mask&2, north=mask&4, south=mask&8;
    const x0=west?0:l, x1=east?1:r, y0=north?0:t, y1=south?1:b;
    // Crop along the sheared face rather than squeezing doors and windows.
    function face(img,from,to,offset,flip) {
      if (!img || to<=from) return;
      const start=flip?1-to:from, width=(to-from)*32;
      const dx=32+(flip?offset-to:from-offset)*32;
      x.drawImage(img,start*32,0,width,WH+16,dx,offset*16,width,WH+16);
    }
    if (!south) face(left,x0,x1,b,false);
    else {
      face(left,x0,l,b,false); face(left,r,x1,b,false);
      if (!wallS) face(left,l,r,1,false);
    }
    if (!east) face(right,y0,y1,r,true);
    else {
      face(right,y0,t,r,true); face(right,b,y1,r,true);
      if (!wallE) face(right,t,b,1,true);
    }
    if (color) {
      x.beginPath();
      for (const [u,v] of [[l,y0],[r,y0],[r,t],[x1,t],[x1,b],[r,b],
        [r,y1],[l,y1],[l,b],[x0,b],[x0,t],[l,t]]) x.lineTo(32+(u-v)*32,(u+v)*16);
      x.closePath(); x.fillStyle=color; x.fill();
      x.lineWidth=1; x.strokeStyle='#ffffff1a'; x.stroke();
    }
    joined.set(key,c);
    return c;
  };
  Walls.join = function (left, right, top) {
    if (!left && !right && !top) return null;
    const key = idFor(left) + ',' + idFor(right) + ',' + idFor(top);
    let c = joined.get(key); if (c) return c;
    const pair = U.canvas2d(64, WH + 32); c = pair[0]; const x = pair[1];
    if (left) x.drawImage(left, 0, 16);
    if (right) x.drawImage(right, 32, 16);
    if (top) x.drawImage(top, 0, 0);
    joined.set(key, c); return c;
  };
})();

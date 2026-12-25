/* Dead SectorZ — procedural item icons (64x64, drawn once and cached) */
(function () {
  'use strict';
  const DSZ = window.DSZ, U = DSZ.U;
  const Icons = DSZ.Icons = {};
  const cache = {};
  const hex = c => c;
  function shade(col, k) { const m = /^#([0-9a-f]{6})$/i.exec(col); if (!m) return col; const n = parseInt(m[1], 16); const r = Math.min(255, (n >> 16 & 255) * k | 0), g = Math.min(255, (n >> 8 & 255) * k | 0), b = Math.min(255, (n & 255) * k | 0); return 'rgb(' + r + ',' + g + ',' + b + ')'; }
  function grad(x, x0, y0, x1, y1, c, a, b) { const g = x.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, shade(c, a)); g.addColorStop(1, shade(c, b)); return g; }
  function rr(x, px, py, w, h, r, fill, stroke) { x.beginPath(); x.moveTo(px + r, py); x.arcTo(px + w, py, px + w, py + h, r); x.arcTo(px + w, py + h, px, py + h, r); x.arcTo(px, py + h, px, py, r); x.closePath(); x.fillStyle = fill; x.fill(); x.strokeStyle = stroke || 'rgba(0,0,0,0.55)'; x.lineWidth = 1.5; x.stroke(); }
  function capsule(x, x0, y0, x1, y1, w, col) { x.lineCap = 'round'; x.strokeStyle = 'rgba(0,0,0,0.6)'; x.lineWidth = w + 2.5; x.beginPath(); x.moveTo(x0, y0); x.lineTo(x1, y1); x.stroke(); x.strokeStyle = shade(col, 0.8); x.lineWidth = w; x.beginPath(); x.moveTo(x0 - 0.8, y0 - 0.8); x.lineTo(x1 - 0.8, y1 - 0.8); x.stroke(); }
  function circ(x, cx, cy, r, fill) { x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fillStyle = fill; x.fill(); x.strokeStyle = 'rgba(0,0,0,0.55)'; x.lineWidth = 1.5; x.stroke(); }
  function poly(x, pts, fill) { x.beginPath(); pts.forEach((p, i) => i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1])); x.closePath(); x.fillStyle = fill; x.fill(); x.strokeStyle = 'rgba(0,0,0,0.55)'; x.lineWidth = 1.5; x.stroke(); }
  function gloss(x, px, py, w, h) { x.fillStyle = 'rgba(255,255,255,0.22)'; x.fillRect(px, py, w, h); }

  function trainer(x, c, running) {
    const trim = running ? '#ed593d' : '#e5ddc8';
    poly(x, [[6,42],[8,22],[19,27],[25,26],[29,17],[42,30],[55,34],[59,40],[56,46],[12,47]], grad(x, 20, 19, 28, 47, c, 1.45, .55));
    poly(x, [[7,34],[9,24],[16,28],[20,42],[8,42]], shade(c,.63));
    poly(x, [[6,40],[22,40],[38,43],[59,39],[58,45],[48,49],[7,48]], '#e6e2d6');
    capsule(x, 9, 48, 24, 48, 2, '#282a2d');
    capsule(x, 39, 49, 55, 46, 2, '#282a2d');
    if (running) poly(x, [[13,32],[25,34],[35,29],[30,35],[41,36],[23,40]], trim);
    else for (const i of [0,5]) capsule(x, 19+i, 31, 24+i, 38, 1.8, trim);
    for (let i=0; i<3; i++) capsule(x, 26+i*4, 25+i*3, 32+i*4, 22+i*3, 1.4, '#ece4cc');
    capsule(x, 45, 37, 52, 36, 1.3, shade(c, 1.5));
  }
  const draw = {
    bat: (x, c) => {
      poly(x, [[10,51],[30,28],[48,8],[54,8],[57,13],[55,18],[35,35],[14,55]], grad(x,28,29,36,36,c,1.4,.58));
      capsule(x, 12,53,23,41,4.5,'#433025');
      capsule(x, 9,51,14,56,3,'#b8834d');
      capsule(x, 32,26,39,33,2,'#923c2b');
      capsule(x, 37,24,49,11,1,'#e1ba76');
    },
    // Wrecking bar: straight shaft, a flat chisel at the grip end and the classic forked claw
    // bent over the far end. The two prongs leave a real V-gap instead of reading as one bent rod.
    crowbar: (x, c) => {
      capsule(x, 15, 51, 44, 21, 4.4, c);          // slender straight shaft
      capsule(x, 44, 21, 51, 14, 4.2, c);          // neck curving up
      capsule(x, 51, 14, 56, 17, 3.6, c);          // bend over the top
      capsule(x, 56, 17, 62, 24, 2.2, c);          // outer claw prong
      capsule(x, 56, 17, 52, 26, 2.2, c);          // inner claw prong, clear V-gap between them
      // flat chisel: a wedge flaring past the grip end instead of a rounded knob
      poly(x, [[16.6, 52.5], [12.4, 59.7], [6.4, 53.9], [13.4, 49.5]], shade(c, 1.1));
      x.strokeStyle = 'rgba(255,255,255,0.35)'; x.lineWidth = 1.1;
      x.beginPath(); x.moveTo(8.4, 54.2); x.lineTo(12.2, 58.6); x.stroke(); // bright chisel edge
      x.strokeStyle = 'rgba(255,255,255,0.3)'; x.lineWidth = 1.2;
      x.beginPath(); x.moveTo(19, 47); x.lineTo(42, 23); x.stroke(); // worn steel highlight
    },
    knife: (x,c) => {
      poly(x, [[22,35],[54,6],[51,19],[32,44]], grad(x,33,23,42,31,c,.68,1.18));
      capsule(x,32,42,50,19,1.6,'#ebf3f5');
      capsule(x,12,54,26,39,6,'#69452c');
      capsule(x,21,35,32,44,2,'#b89f73');
      for (const k of [0,7]) circ(x,15+k,51-k,1.3,'#c7ab7b');
    },
    machete: (x,c) => {
      poly(x, [[18,41],[44,7],[56,4],[58,14],[50,25],[28,49]], grad(x,32,21,44,32,c,.6,1.28));
      capsule(x,29,46,54,18,1.8,'#e0e9ed');
      capsule(x,21,45,10,57,6,'#4e3121');
      capsule(x,18,40,28,49,2.5,'#ae9663');
      circ(x,12,55,1.4,'#d7c08c');
    },
    axe: (x,c) => {
      capsule(x,11,56,44,15,5.5,'#a76b38');
      capsule(x,11,56,21,44,6,'#493123');
      poly(x, [[25,5],[42,10],[55,17],[60,26],[43,39],[39,24],[32,19]], grad(x,40,10,47,32,c,1.36,.63));
      poly(x, [[41,34],[57,21],[60,26],[43,39]], '#d8d6cf');
      poly(x, [[25,5],[37,9],[32,16]], '#929ba3');
      capsule(x,39,19,44,13,2.8,'#3d4145');
    },
    pipe: (x,c) => {
      capsule(x,12,54,52,14,6.5,c);
      capsule(x,12,54,22,44,7,'#514943');
      capsule(x,39,26,41,24,7.5,'#965c39');
      capsule(x,48,18,54,12,9,'#757e89');
      circ(x,54,12,3.8,'#30363b');
    },
    hammer: (x,c) => {
      capsule(x,14,54,42,22,5,c);
      capsule(x,14,54,20,47,5.2,'#533826');
      poly(x, [[31,6],[57,24],[50,34],[25,15]], grad(x,35,11,30,20,'#929da7',1.45,.65));
      capsule(x,50,34,58,24,3,'#d6dbdd');
      capsule(x,25,15,31,6,2.6,'#535964');
    },
    spear: (x,c) => {
      capsule(x,7,57,47,17,3.5,c);
      poly(x, [[41,15],[59,4],[50,24]], '#929ca3');
      poly(x, [[45,20],[59,4],[50,24]], '#dae2e3');
      for (const k of [0,3,6]) capsule(x,35+k,24-k,40+k,29-k,1.7,'#cfb37a');
    },
    pistol: x => {
      rr(x, 43, 19, 14, 7, 1, '#25292e');
      rr(x, 21, 25, 16, 13, 4, '#32373b');
      rr(x, 25, 28, 9, 7, 2, '#111417');
      poly(x, [[14,25],[27,27],[20,52],[8,52]], grad(x,10,31,25,40,'#424347',1.45,.65));
      for (let i=0;i<4;i++) capsule(x, 13-i, 35+i*4, 20-i, 35+i*4, .9, '#565a5e');
      rr(x, 8, 16, 45, 12, 2, grad(x,0,16,0,28,'#616974',1.6,.48));
      rr(x, 26, 17, 11, 5, 1, '#262d34');
      for (const i of [12,15,18]) capsule(x,i,25,i+2,18,.8,'#393e46');
      rr(x, 11, 13, 6, 3, 1, '#282c31'); rr(x,47,13,3,3,1,'#c7c7ae');
      rr(x, 7, 50, 14, 4, 1, '#212528');
    },
    smg: x => {
      capsule(x, 5,25,21,25,3,'#696d72'); capsule(x,4,20,4,33,3,'#31373b');
      poly(x,[[21,30],[29,30],[25,46],[17,46]],'#363c42');
      poly(x,[[32,31],[40,31],[44,50],[35,51]],'#494d50');
      capsule(x,35,51,44,50,2,'#24272a');
      rr(x,45,22,16,6,1,'#393e45');
      rr(x,16,18,35,15,2,grad(x,0,18,0,33,'#525e69',1.6,.55));
      rr(x,19,15,27,4,1,'#23272b'); rr(x,21,21,11,5,1,'#24292f');
      for (const i of [36,41,46]) rr(x,i,22,2,6,1,'#1c2125');
      rr(x,57,20,5,10,1,'#24292f');
    },
    shotgun: x => {
      capsule(x,24,33,60,17,3.8,'#6d767e'); capsule(x,30,36,55,25,2.7,'#3f4245');
      poly(x,[[3,40],[19,33],[27,35],[25,40],[6,53]],grad(x,9,37,15,47,'#98572f',1.55,.65));
      capsule(x,3,40,6,53,2.6,'#242222'); capsule(x,21,36,32,31,6,'#444a4e');
      capsule(x,34,34,47,28,5.5,'#ad6936');
      for (const i of [0,4,8,12]) capsule(x,33+i,32-i*.45,35+i,36-i*.45,.8,'#60341b');
      circ(x,57,15,1.3,'#f1ba55');
    },
    rifle: x => {
      capsule(x,20,35,61,15,2.6,'#71777d');
      poly(x,[[2,39],[17,33],[24,34],[43,24],[46,28],[26,40],[18,40],[5,51]],grad(x,9,34,15,46,'#8e5934',1.5,.65));
      capsule(x,3,39,5,51,2,'#252629'); capsule(x,21,34,34,28,4,'#42474b');
      capsule(x,25,32,30,37,1.6,'#adbac3'); circ(x,30,37,2.5,'#303438');
      capsule(x,34,28,33,24,1.4,'#303438'); capsule(x,57,16,56,13,1.4,'#303438');
      capsule(x,7,40,15,37,1,'#cd8950');
    },
    // Modern assault rifle: collapsible stock, flat-top rail, handguard with vents, long barrel
    // and muzzle brake, curved magazine, pistol grip and a compact reflex sight.
    arifle: (x, c) => {
      const steel = c || '#3a4035';
      poly(x, [[3, 23], [15, 21], [18, 29], [6, 34]], grad(x, 3, 21, 18, 34, '#25282b', 1.35, 0.7));
      rr(x, 14, 25, 11, 5, 2, '#2b2e31');
      rr(x, 19, 19, 27, 13, 2, grad(x, 19, 19, 46, 32, steel, 1.5, 0.65));
      rr(x, 19, 15, 35, 4, 1, '#222527');
      x.fillStyle = '#3d4245';
      for (let i = 0; i < 7; i++) x.fillRect(21 + i * 4, 15, 2, 3);
      rr(x, 45, 20, 13, 10, 2, grad(x, 45, 20, 58, 30, '#2f3532', 1.3, 0.7));
      x.fillStyle = '#141719';
      for (let i = 0; i < 3; i++) x.fillRect(47 + i * 4, 23, 2, 4);
      capsule(x, 56, 24, 62, 24, 3, '#232629');
      rr(x, 58, 21, 5, 6, 1, '#616a70');
      capsule(x, 22, 22, 32, 22, 1.2, '#909780');
      poly(x, [[25, 31], [36, 31], [39, 49], [32, 56], [25, 50]], grad(x, 25, 31, 39, 56, '#282c2d', 1.3, 0.6));
      poly(x, [[19, 31], [27, 31], [24, 46], [17, 44]], '#212426');
      x.strokeStyle = '#1b1e20'; x.lineWidth = 2; x.beginPath(); x.moveTo(19, 34); x.lineTo(24, 34); x.lineTo(26, 40); x.stroke();
      rr(x, 27, 8, 9, 7, 2, '#15181a');
      x.fillStyle = 'rgba(220,70,50,0.8)'; x.fillRect(30, 10, 3, 3);
      x.strokeStyle = 'rgba(255,255,255,0.22)'; x.lineWidth = 1; x.beginPath(); x.moveTo(6, 24); x.lineTo(56, 22); x.stroke();
    },
    ammo9: (x, c) => { for (let i = 0; i < 4; i++) { const px = 12 + i * 11; rr(x, px, 24, 8, 26, 2, grad(x, px, 0, px + 8, 0, '#d0a840', 1.3, 0.7)); poly(x, [[px, 24], [px + 8, 24], [px + 6, 14], [px + 2, 14]], '#b87c38'); } },
    ammo762: (x, c) => { for (let i = 0; i < 3; i++) { const px = 14 + i * 14; rr(x, px, 22, 9, 32, 2, grad(x, px, 0, px + 9, 0, '#c0983c', 1.3, 0.7)); poly(x, [[px, 22], [px + 9, 22], [px + 6.5, 8], [px + 2.5, 8]], '#9c6c34'); } },
    ammo556: (x, c) => { for (let i = 0; i < 3; i++) { const px = 15 + i * 13; rr(x, px, 24, 7, 30, 2, grad(x, px, 0, px + 7, 0, '#b8a048', 1.35, 0.68)); poly(x, [[px, 24], [px + 7, 24], [px + 5, 12], [px + 2, 12]], '#8f8a52'); } },
    shell: (x, c) => { for (let i = 0; i < 3; i++) { const px = 12 + i * 14; rr(x, px, 18, 11, 34, 3, grad(x, px, 0, px + 11, 0, '#d03c30', 1.3, 0.6)); rr(x, px, 44, 11, 8, 2, '#c8a040'); } },
    beans: (x, c) => { rr(x, 16, 16, 32, 40, 3, grad(x, 16, 0, 48, 0, '#aab0b8', 1.3, 0.6)); x.fillStyle = '#c8742c'; x.fillRect(16, 26, 32, 20); x.fillStyle = '#fff'; x.beginPath(); x.ellipse(32, 36, 8, 5, 0, 0, 7); x.fill(); x.fillStyle = 'rgba(0,0,0,0.3)'; x.fillRect(16, 26, 32, 2); },
    soup: (x, c) => { rr(x, 16, 16, 32, 40, 3, grad(x, 16, 0, 48, 0, '#aab0b8', 1.3, 0.6)); x.fillStyle = '#c43c2c'; x.fillRect(16, 26, 32, 20); x.fillStyle = '#e8e0d0'; x.fillRect(22, 30, 20, 3); x.fillRect(22, 36, 14, 3); },
    bread: (x, c) => { poly(x, [[10, 40], [14, 26], [34, 20], [54, 26], [56, 42], [30, 50]], grad(x, 10, 20, 56, 50, '#d8a868', 1.2, 0.7)); x.strokeStyle = 'rgba(100,60,20,0.6)'; x.lineWidth = 2; for (let i = 0; i < 3; i++) { x.beginPath(); x.moveTo(20 + i * 11, 26); x.lineTo(24 + i * 11, 36); x.stroke(); } },
    chips: (x, c) => { poly(x, [[14, 14], [50, 14], [54, 54], [10, 54]], grad(x, 14, 14, 54, 54, '#e0c040', 1.2, 0.7)); x.fillStyle = '#c03030'; x.beginPath(); x.ellipse(32, 34, 10, 8, 0, 0, 7); x.fill(); x.fillStyle = 'rgba(255,255,255,0.25)'; x.fillRect(14, 14, 36, 4); },
    cereal: (x, c) => { rr(x, 16, 8, 32, 50, 2, grad(x, 16, 0, 48, 0, '#e8a030', 1.2, 0.7)); x.fillStyle = '#2a6ac8'; x.beginPath(); x.arc(32, 28, 9, 0, 7); x.fill(); x.fillStyle = '#fff'; x.fillRect(22, 44, 20, 4); },
    candy: (x, c) => { rr(x, 10, 24, 44, 18, 3, '#8a4a2a'); x.fillStyle = '#d83a3a'; x.fillRect(20, 24, 24, 18); x.fillStyle = '#fff'; x.fillRect(24, 30, 16, 4); },
    apple: (x, c) => { circ(x, 32, 36, 16, grad(x, 20, 20, 44, 52, '#c43030', 1.3, 0.6)); capsule(x, 32, 22, 34, 12, 2.2, '#5a3a1a'); poly(x, [[36, 16], [46, 12], [42, 22]], '#4a8a38'); },
    meat: (x, c) => { poly(x, [[10, 34], [18, 18], [42, 14], [56, 30], [48, 50], [22, 52]], grad(x, 10, 14, 56, 52, '#c04a46', 1.2, 0.65)); x.fillStyle = '#e8d8cc'; x.beginPath(); x.ellipse(36, 32, 8, 6, 0.5, 0, 7); x.fill(); },
    cooked: (x, c) => { poly(x, [[10, 34], [18, 18], [42, 14], [56, 30], [48, 50], [22, 52]], grad(x, 10, 14, 56, 52, '#9c5a36', 1.2, 0.55)); x.strokeStyle = 'rgba(40,20,10,0.6)'; x.lineWidth = 2.5; for (let i = 0; i < 3; i++) { x.beginPath(); x.moveTo(20 + i * 10, 22); x.lineTo(28 + i * 10, 44); x.stroke(); } },
    mre: (x, c) => { rr(x, 8, 16, 48, 32, 3, grad(x, 8, 16, 56, 48, '#6a7a46', 1.2, 0.6)); x.fillStyle = '#d8d0a0'; x.fillRect(14, 24, 28, 6); x.fillStyle = 'rgba(0,0,0,0.4)'; x.fillRect(14, 34, 20, 3); },
    water: (x, c) => { rr(x, 22, 14, 20, 42, 6, 'rgba(120,190,230,0.75)'); rr(x, 26, 6, 12, 10, 2, '#3a7ab8'); x.fillStyle = 'rgba(255,255,255,0.4)'; x.fillRect(26, 22, 4, 28); x.fillStyle = 'rgba(40,120,190,0.5)'; x.fillRect(23, 30, 18, 24); },
    dirtywater: (x, c) => { rr(x, 22, 14, 20, 42, 6, 'rgba(140,130,70,0.8)'); rr(x, 26, 6, 12, 10, 2, '#6a6a38'); x.fillStyle = 'rgba(255,255,255,0.3)'; x.fillRect(26, 22, 4, 28); },
    bottle: (x, c) => { rr(x, 22, 14, 20, 42, 6, 'rgba(180,210,225,0.45)'); rr(x, 26, 6, 12, 10, 2, 'rgba(150,180,200,0.6)'); x.fillStyle = 'rgba(255,255,255,0.45)'; x.fillRect(26, 22, 4, 28); },
    soda: (x, c) => { rr(x, 20, 12, 24, 44, 4, grad(x, 20, 0, 44, 0, '#d03040', 1.3, 0.6)); x.fillStyle = '#ddd'; x.fillRect(20, 12, 24, 5); x.fillRect(20, 51, 24, 5); x.fillStyle = '#fff'; x.fillRect(24, 28, 16, 6); },
    juice: (x, c) => { rr(x, 18, 14, 28, 40, 3, grad(x, 18, 0, 46, 0, '#e8883c', 1.3, 0.7)); x.fillStyle = '#fff'; x.beginPath(); x.arc(32, 34, 8, 0, 7); x.fill(); capsule(x, 38, 14, 44, 6, 2, '#ddd'); },
    bandage: (x, c) => { circ(x, 32, 34, 16, '#ece8dc'); circ(x, 32, 34, 7, '#6a5a48'); x.strokeStyle = 'rgba(0,0,0,0.25)'; x.lineWidth = 1; for (let i = 0; i < 3; i++) { x.beginPath(); x.arc(32, 34, 9 + i * 2.5, 0, 7); x.stroke(); } poly(x, [[46, 30], [58, 42], [52, 46], [42, 36]], '#ece8dc'); },
    rags: (x, c) => { for (let i = 0; i < 3; i++) poly(x, [[10 + i * 8, 20 + i * 6], [40 + i * 8, 16 + i * 4], [44 + i * 6, 44 + i * 4], [14 + i * 6, 46 + i * 4]], grad(x, 10, 20, 50, 50, i === 1 ? '#a89478' : '#90805e', 1.2 - i * 0.1, 0.7)); },
    cloth: (x, c) => { poly(x, [[8, 22], [56, 16], [54, 48], [10, 50]], grad(x, 8, 16, 56, 50, '#b0a890', 1.2, 0.7)); x.strokeStyle = 'rgba(0,0,0,0.2)'; x.lineWidth = 1; for (let i = 0; i < 8; i++) { x.beginPath(); x.moveTo(10 + i * 6, 20); x.lineTo(12 + i * 6, 50); x.stroke(); } },
    painkillers: (x, c) => { rr(x, 20, 18, 24, 38, 4, '#e07c2c'); rr(x, 20, 12, 24, 10, 3, '#f0f0f0'); x.fillStyle = '#fff'; x.fillRect(24, 30, 16, 14); x.fillStyle = '#c03030'; x.fillRect(28, 34, 8, 6); },
    antibiotics: (x, c) => { rr(x, 20, 18, 24, 38, 4, '#3a78c0'); rr(x, 20, 12, 24, 10, 3, '#f0f0f0'); x.fillStyle = '#fff'; x.fillRect(24, 30, 16, 14); x.fillStyle = '#2a58a0'; x.fillRect(28, 34, 8, 6); },
    // Red steel fire extinguisher: rounded cylinder, white instruction label, brass valve,
    // squeeze lever, pressure gauge and a black discharge hose with a horn nozzle.
    fireextinguisher: (x, c) => {
      rr(x, 20, 22, 24, 36, 7, grad(x, 20, 22, 44, 58, '#c83228', 1.15, 0.55));
      rr(x, 24, 25, 4, 28, 2, 'rgba(255,255,255,0.24)', 'transparent');
      rr(x, 22, 34, 20, 12, 1, '#e8e4d8');
      x.fillStyle = '#9c2a22'; x.fillRect(25, 37, 14, 2); x.fillRect(25, 41, 10, 2);
      rr(x, 27, 16, 10, 8, 2, '#2a2c30');
      rr(x, 24, 13, 16, 4, 1.5, '#3a3d42');
      capsule(x, 35, 15, 48, 11, 3, '#c8ccd0');
      capsule(x, 35, 17, 46, 20, 2.5, '#23252a');
      circ(x, 25, 15, 3.2, '#d8d4c8'); x.fillStyle = '#c83228'; x.fillRect(24, 14, 1.5, 1.5);
      x.strokeStyle = '#222'; x.lineWidth = 3; x.lineCap = 'round';
      x.beginPath(); x.moveTo(44, 14); x.quadraticCurveTo(54, 20, 50, 36); x.quadraticCurveTo(48, 46, 46, 51); x.stroke();
      rr(x, 43, 50, 6, 5, 1.5, '#2a2c30');
    },
    medkit: (x, c) => { rr(x, 8, 18, 48, 34, 4, grad(x, 8, 18, 56, 52, '#e04040', 1.3, 0.7)); rr(x, 24, 12, 16, 8, 2, '#a02828'); x.fillStyle = '#fff'; x.fillRect(28, 26, 8, 18); x.fillRect(23, 31, 18, 8); },
    splint: (x, c) => { capsule(x, 16, 54, 48, 10, 8, '#b89460'); x.strokeStyle = '#ece8dc'; x.lineWidth = 3; for (let i = 0; i < 3; i++) { x.beginPath(); x.moveTo(22 + i * 8, 46 - i * 10); x.lineTo(30 + i * 8, 40 - i * 10 + 4); x.stroke(); } },
    wood: (x, c) => { poly(x, [[8, 44], [14, 36], [56, 14], [58, 22], [14, 52]], grad(x, 8, 14, 58, 52, '#b88852', 1.25, 0.65)); x.strokeStyle = 'rgba(60,30,10,0.4)'; x.lineWidth = 1; x.beginPath(); x.moveTo(16, 44); x.lineTo(52, 24); x.stroke(); },
    log: (x, c) => { poly(x, [[10, 40], [42, 14], [56, 24], [24, 52]], grad(x, 10, 14, 56, 52, '#8a5a34', 1.2, 0.6)); circ(x, 50, 20, 9, '#c8a068'); x.strokeStyle = 'rgba(90,50,20,0.6)'; x.lineWidth = 1; x.beginPath(); x.arc(50, 20, 5, 0, 7); x.stroke(); },
    stick: (x, c) => { capsule(x, 12, 54, 52, 12, 3.5, '#8a6a3c'); capsule(x, 32, 34, 44, 40, 2, '#8a6a3c'); },
    nails: (x, c) => { for (let i = 0; i < 7; i++) { const px = 12 + (i % 4) * 11 + (i > 3 ? 5 : 0), py = 16 + (i > 3 ? 20 : 0); capsule(x, px, py + 22, px, py + 2, 1.6, '#9a9a9a'); x.fillStyle = '#aaa'; x.fillRect(px - 3.5, py - 1, 7, 3); } },
    scrap: (x, c) => { poly(x, [[8, 30], [24, 12], [40, 20], [30, 44]], grad(x, 8, 12, 40, 44, '#8a8f96', 1.3, 0.6)); poly(x, [[30, 36], [50, 22], [58, 40], [44, 56], [26, 52]], grad(x, 26, 22, 58, 56, '#6a6f76', 1.3, 0.6)); x.fillStyle = 'rgba(160,80,30,0.4)'; x.fillRect(34, 34, 12, 6); },
    metalplate: (x, c) => { poly(x, [[8, 22], [48, 10], [58, 40], [18, 54]], grad(x, 8, 10, 58, 54, '#8a929c', 1.3, 0.55)); for (const p of [[16, 24], [46, 16], [52, 38], [22, 48]]) circ(x, p[0], p[1], 2, '#ccc'); },
    sheetmetal: (x, c) => { poly(x, [[6, 20], [50, 8], [58, 42], [14, 56]], grad(x, 6, 8, 58, 56, '#7c848e', 1.35, 0.55)); x.strokeStyle = 'rgba(0,0,0,0.25)'; x.lineWidth = 1; for (let i = 0; i < 7; i++) { x.beginPath(); x.moveTo(12 + i * 6, 52 - i * 7); x.lineTo(20 + i * 6, 14 + ((i * 3) % 4) - i * 0); x.stroke(); } },
    tape: (x, c) => { circ(x, 32, 34, 18, '#8a8a90'); circ(x, 32, 34, 8, '#2a2a2e'); x.strokeStyle = 'rgba(255,255,255,0.3)'; x.lineWidth = 2; x.beginPath(); x.arc(32, 34, 13, -2.6, -1.2); x.stroke(); },
    wire: (x, c) => { for (let i = 0; i < 4; i++) { x.strokeStyle = i & 1 ? '#c08040' : '#8a5a28'; x.lineWidth = 3; x.beginPath(); x.ellipse(32, 34, 20 - i * 3, 14 - i * 2, 0, 0, 7); x.stroke(); } },
    cement: (x, c) => { rr(x, 8, 18, 48, 36, 5, grad(x, 8, 18, 56, 54, '#a0a09a', 1.3, 0.65)); x.fillStyle = '#d8d0a0'; x.fillRect(16, 28, 32, 14); x.fillStyle = '#444'; x.fillRect(20, 32, 24, 3); },
    battery: (x, c) => { rr(x, 18, 12, 28, 44, 4, grad(x, 18, 0, 46, 0, '#3ca048', 1.2, 0.6)); x.fillStyle = '#d8c040'; x.fillRect(22, 12, 20, 12); x.fillStyle = '#ccc'; x.fillRect(28, 6, 8, 6); x.fillStyle = '#fff'; x.font = 'bold 14px sans-serif'; x.textAlign = 'center'; x.fillText('+', 32, 44); },
    gascan: (x, c) => { rr(x, 12, 18, 40, 40, 4, grad(x, 12, 18, 52, 58, '#d03c30', 1.25, 0.65)); poly(x, [[16, 18], [34, 18], [34, 8], [24, 6], [16, 12]], '#a02a24'); x.fillStyle = '#ddd'; x.fillRect(38, 24, 8, 8); x.fillStyle = 'rgba(0,0,0,0.35)'; x.fillRect(20, 32, 24, 3); },
    lighter: (x, c) => { rr(x, 22, 22, 20, 34, 4, grad(x, 22, 22, 42, 56, '#d8a830', 1.3, 0.6)); x.fillStyle = '#aaa'; x.fillRect(22, 14, 20, 10); x.fillStyle = '#ff8a30'; x.beginPath(); x.ellipse(32, 10, 3, 5, 0, 0, 7); x.fill(); },
    matches: (x, c) => { rr(x, 12, 26, 40, 24, 3, '#c04a30'); x.fillStyle = '#ddd'; x.fillRect(14, 30, 36, 8); for (let i = 0; i < 4; i++) { capsule(x, 18 + i * 8, 24, 18 + i * 8, 12, 2, '#d8c8a0'); circ(x, 18 + i * 8, 11, 2.5, '#c03020'); } },
    rope: (x, c) => { for (let i = 0; i < 4; i++) { x.strokeStyle = shade('#b8a070', 1.1 - i * 0.1); x.lineWidth = 5; x.beginPath(); x.ellipse(32, 34, 20 - i * 3.5, 15 - i * 2.8, 0, 0, 7); x.stroke(); } },
    flashlight: (x, c) => { capsule(x, 18, 46, 40, 24, 11, '#3a3a40'); poly(x, [[38, 14], [58, 28], [48, 40], [30, 26]], grad(x, 30, 14, 58, 40, '#d8c040', 1.25, 0.6)); x.fillStyle = 'rgba(255,255,230,0.9)'; x.beginPath(); x.ellipse(50, 29, 4, 7, 0.9, 0, 7); x.fill(); },
    torch: (x, c) => { capsule(x, 14, 56, 42, 22, 5, '#8a6a3c'); poly(x, [[34, 24], [46, 12], [52, 26], [42, 34]], '#4a3a2a'); x.fillStyle = '#ff9a30'; x.beginPath(); x.ellipse(46, 12, 6, 10, 0.4, 0, 7); x.fill(); x.fillStyle = '#ffe080'; x.beginPath(); x.ellipse(46, 14, 3, 5, 0.4, 0, 7); x.fill(); },
    // campfire: fire barrel / outdoor firepit icon for the build menu
    campfire: (x, c) => { const col = c || '#8b5a2b'; x.fillStyle = shade(col, 0.8); x.beginPath(); x.moveTo(32, 2); x.bezierCurveTo(14, 14, 2, 42, 32, 42); x.lineTo(32, 42); x.closePath(); x.fill(); x.fillStyle = shade(col, 0.5); x.beginPath(); x.ellipse(32, 28, 14, 10, 0, 0, 7); x.fill(); x.fillStyle = '#ffb400'; x.beginPath(); x.ellipse(32, 20, 8, 6, 0, 0, 7); x.fill(); x.fillStyle = 'rgba(255,255,255,0.4)'; x.beginPath(); x.arc(24, 24, 3, 0, 7); x.fill(); x.beginPath(); x.arc(40, 24, 3, 0, 7); x.fill(); },
    // campfire: fire barrel / outdoor firepit icon for the build menu
    campfire: (x, c) => { const col = c || '#8b5a2b'; x.fillStyle = shade(col, 0.8); x.beginPath(); x.moveTo(32, 2); x.bezierCurveTo(14, 14, 2, 42, 32, 42); x.lineTo(32, 42); x.closePath(); x.fill(); x.fillStyle = shade(col, 0.5); x.beginPath(); x.ellipse(32, 28, 14, 10, 0, 0, 7); x.fill(); x.fillStyle = '#ffb400'; x.beginPath(); x.ellipse(32, 20, 8, 6, 0, 0, 7); x.fill(); x.fillStyle = 'rgba(255,255,255,0.4)'; x.beginPath(); x.arc(24, 24, 3, 0, 7); x.fill(); x.beginPath(); x.arc(40, 24, 3, 0, 7); x.fill(); },
    // furnace: gray metal wood stove with chimney, dark firebox and orange flames — matches the 3D prop in props.js
    furnace: (x, c) => {
      const metal = c || '#78726c';                 // [120,114,108] stove body
      const pipe = '#64605c';                        // [100,96,92] chimney
      // chimney pipe rising from the top-right
      x.fillStyle = pipe; x.fillRect(40, 3, 9, 15);
      x.strokeStyle = 'rgba(0,0,0,0.5)'; x.lineWidth = 1; x.strokeRect(40, 3, 9, 15);
      x.fillStyle = shade(pipe, 1.15); x.fillRect(40, 3, 9, 2);
      // stove body
      x.fillStyle = shade(metal, 0.85); x.fillRect(8, 16, 48, 40);
      x.fillStyle = shade(metal, 1.25); x.fillRect(8, 16, 48, 3);   // top highlight
      x.strokeStyle = 'rgba(0,0,0,0.45)'; x.lineWidth = 1.5; x.strokeRect(8, 16, 48, 40);
      // door frame around the firebox opening
      x.strokeStyle = shade(metal, 0.55); x.lineWidth = 2; x.strokeRect(13, 23, 38, 28);
      // dark firebox window
      x.fillStyle = '#100808'; x.fillRect(16, 26, 32, 22);
      // orange flames along the bottom of the opening
      x.fillStyle = 'rgba(255,120,30,0.85)'; x.fillRect(18, 38, 28, 9);
      x.fillStyle = 'rgba(255,170,50,0.9)'; x.fillRect(22, 41, 20, 5);
      x.fillStyle = 'rgba(255,210,90,0.8)'; x.fillRect(27, 43, 10, 3);
      // door handle
      x.fillStyle = pipe; x.fillRect(48, 33, 4, 7);
      // legs
      x.fillStyle = shade(metal, 0.6); x.fillRect(11, 56, 8, 5); x.fillRect(45, 56, 8, 5);
      // grime specks
      x.fillStyle = 'rgba(30,20,15,0.25)'; x.fillRect(11, 21, 6, 2); x.fillRect(36, 20, 8, 2); x.fillRect(12, 48, 5, 3);
    },
    // storage chest: wooden plank box with metal band and central latch — matches the 3D prop in props.js
    storagechest: (x, c) => {
      const wood = c || '#785636';                  // [120,86,54] chest body
      // lid (lighter top)
      x.fillStyle = shade(wood, 1.17); rr(x, 8, 10, 48, 12, 2, shade(wood, 1.17));
      x.fillStyle = 'rgba(0,0,0,0.3)'; x.fillRect(8, 20, 48, 2);
      // plank body
      x.fillStyle = wood; x.fillRect(8, 20, 48, 34);
      // horizontal plank seams with highlights
      x.fillStyle = 'rgba(0,0,0,0.38)';
      for (let i = 1; i < 3; i++) x.fillRect(8, 20 + i * 34 / 3, 48, 1.4);
      x.fillStyle = 'rgba(255,255,255,0.08)';
      for (let i = 0; i < 3; i++) x.fillRect(8, 20 + i * 34 / 3 + 1.6, 48, 1);
      // metal band across the body
      x.fillStyle = 'rgba(180,184,190,0.8)'; x.fillRect(8, 20 + 34 * 0.4, 48, 3);
      // central latch
      x.fillRect(29, 20 + 34 * 0.35, 6, 9);
      x.fillStyle = 'rgba(90,95,100,0.9)'; x.fillRect(30, 20 + 34 * 0.35 + 3, 4, 3);
      // outline
      x.strokeStyle = 'rgba(0,0,0,0.5)'; x.lineWidth = 1.5; x.strokeRect(8, 20, 48, 34);
    },
    // bed: wooden frame with green mattress and a white pillow at the head — matches the 3D prop in props.js
    bed: (x, c) => {
      const wood = c || '#785a3a';                   // [120,90,58] frame
      // wooden frame
      x.fillStyle = shade(wood, 0.85); rr(x, 6, 16, 52, 36, 2, shade(wood, 0.85));
      x.fillStyle = wood; x.fillRect(10, 20, 44, 28);
      x.strokeStyle = 'rgba(0,0,0,0.45)'; x.lineWidth = 1.5; x.strokeRect(10, 20, 44, 28);
      // green mattress
      x.fillStyle = '#526050';                       // [82,96,80] mattress
      rr(x, 12, 22, 40, 24, 2, '#526050');
      x.fillStyle = 'rgba(255,255,255,0.08)'; x.fillRect(12, 22, 40, 2);
      // white pillow at the head (left side)
      x.fillStyle = '#dcdad0';                       // [220,218,208] pillow
      rr(x, 13, 24, 12, 20, 3, '#dcdad0');
      x.fillStyle = 'rgba(0,0,0,0.1)'; x.fillRect(13, 42, 12, 2);
      // blanket fold line
      x.strokeStyle = 'rgba(0,0,0,0.18)'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(29, 24); x.lineTo(29, 46); x.stroke();
    },
    // wood wall: horizontal planks with nail heads — matches 'bwood' wall art in walls.js
    woodwall: (x, c) => {
      const wood = c || '#966c42';                    // [150,108,66] bwood
      x.fillStyle = shade(wood, 0.85); x.fillRect(6, 10, 52, 44);
      for (let y = 10; y < 54; y += 11) {
        x.fillStyle = shade(wood, 0.85 + (y / 11 % 2) * 0.3); x.globalAlpha = 0.4; x.fillRect(6, y + 1, 52, 8); x.globalAlpha = 1;
        x.fillStyle = 'rgba(0,0,0,0.4)'; x.fillRect(6, y + 9, 52, 2);
        x.fillStyle = 'rgba(255,255,255,0.12)'; x.fillRect(6, y, 52, 1);
      }
      x.fillStyle = 'rgba(40,28,16,0.8)';
      for (let y = 14; y < 54; y += 11) { x.fillRect(11, y, 2, 2); x.fillRect(51, y, 2, 2); }
      x.strokeStyle = 'rgba(0,0,0,0.5)'; x.lineWidth = 1.5; x.strokeRect(6, 10, 52, 44);
    },
    // metal wall: corrugated sheets with rust streaks — matches 'bmetal' wall art in walls.js
    metalwall: (x, c) => {
      const metal = c || '#767c84';                   // [118,124,132] bmetal
      x.fillStyle = metal; x.fillRect(6, 10, 52, 44);
      for (let px = 6; px < 58; px += 4) {
        x.fillStyle = 'rgba(0,0,0,0.25)'; x.fillRect(px, 10, 1.4, 44);
        x.fillStyle = 'rgba(255,255,255,0.13)'; x.fillRect(px + 2, 10, 1.2, 44);
      }
      for (const px of [15, 31, 46]) {
        const g = x.createLinearGradient(0, 10, 0, 54);
        g.addColorStop(0, 'rgba(120,60,24,0)'); g.addColorStop(0.5, 'rgba(120,60,24,0.35)'); g.addColorStop(1, 'rgba(120,60,24,0)');
        x.fillStyle = g; x.fillRect(px, 10, 3, 44);
      }
      x.strokeStyle = 'rgba(0,0,0,0.5)'; x.lineWidth = 1.5; x.strokeRect(6, 10, 52, 44);
    },
    // door: wooden panel door with brass knob — matches doorArt in walls.js
    door: (x, c) => {
      const wood = c || '#4a3a2a';
      x.fillStyle = 'rgba(0,0,0,0.55)'; x.fillRect(9, 12, 46, 44);
      x.fillStyle = wood; x.fillRect(12, 14, 40, 40);
      x.fillStyle = 'rgba(0,0,0,0.22)';
      x.fillRect(16, 19, 14, 12); x.fillRect(34, 19, 14, 12); x.fillRect(16, 37, 14, 12); x.fillRect(34, 37, 14, 12);
      x.fillStyle = 'rgba(255,255,255,0.14)';
      x.fillRect(16, 19, 14, 1); x.fillRect(34, 19, 14, 1); x.fillRect(16, 37, 14, 1); x.fillRect(34, 37, 14, 1);
      x.fillStyle = '#b8a24a'; x.beginPath(); x.arc(46, 34, 2.6, 0, 7); x.fill();
      x.fillStyle = 'rgba(0,0,0,0.55)'; x.fillRect(12, 48, 40, 6);
    },
    // boarded window: dark window with three nailed boards — matches boardedArt in walls.js
    boardedwindow: (x, c) => {
      const wood = c || '#6e5032';
      x.fillStyle = 'rgba(0,0,0,0.5)'; x.fillRect(8, 10, 48, 44);
      x.fillStyle = '#3a3a38'; x.fillRect(12, 14, 40, 36);
      const g = x.createLinearGradient(0, 14, 0, 50); g.addColorStop(0, '#121a22'); g.addColorStop(1, '#303e4a');
      x.fillStyle = g; x.fillRect(12, 14, 40, 36);
      x.strokeStyle = 'rgba(255,255,255,0.25)'; x.lineWidth = 1; x.beginPath(); x.moveTo(32, 14); x.lineTo(32, 50); x.moveTo(12, 32); x.lineTo(52, 32); x.stroke();
      for (let i = 0; i < 3; i++) {
        const y = 18 + i * 13;
        x.save(); x.translate(32, y + 5); x.rotate((i - 1) * 0.06);
        x.fillStyle = shade(wood, 0.95 + i * 0.08); x.fillRect(-25, -5, 50, 10);
        x.fillStyle = 'rgba(0,0,0,0.4)'; x.fillRect(-25, 4, 50, 1.5);
        x.fillStyle = 'rgba(30,20,10,0.9)'; x.fillRect(-20, -1, 2, 2); x.fillRect(18, -1, 2, 2);
        x.restore();
      }
    },
    // wood fence: posts, two rails and pointed pickets — matches fenceFaces in props.js
    woodfence: (x, c) => {
      const wood = c || '#8c643e';                    // [140,100,62] built fence
      for (const px of [10, 30, 50]) { x.fillStyle = shade(wood, 0.8); x.fillRect(px - 4, 14, 8, 38); }
      x.fillStyle = wood; x.fillRect(4, 24, 56, 7); x.fillRect(4, 42, 56, 7);
      for (let i = 0; i < 8; i++) {
        const px = 5 + i * 7, top = 16 + (i % 3) * 2;
        x.fillStyle = shade(wood, 0.9 + (i % 2) * 0.15);
        x.beginPath(); x.moveTo(px, 54); x.lineTo(px, top + 4); x.lineTo(px + 3, top); x.lineTo(px + 6, top + 4); x.lineTo(px + 6, 54); x.closePath(); x.fill();
      }
      x.strokeStyle = 'rgba(0,0,0,0.3)'; x.lineWidth = 1; x.strokeRect(4, 24, 56, 7); x.strokeRect(4, 42, 56, 7);
    },
    // gate: wooden gate with an X brace and posts
    gate: (x, c) => {
      const wood = c || '#8c643e';
      x.fillStyle = shade(wood, 0.8); x.fillRect(6, 12, 8, 42); x.fillRect(50, 12, 8, 42);
      x.fillStyle = wood; x.fillRect(12, 18, 40, 28);
      x.fillStyle = shade(wood, 0.8); x.fillRect(12, 18, 40, 5); x.fillRect(12, 41, 40, 5);
      x.strokeStyle = shade(wood, 0.7); x.lineWidth = 4;
      x.beginPath(); x.moveTo(14, 23); x.lineTo(50, 43); x.moveTo(50, 23); x.lineTo(14, 43); x.stroke();
      x.fillStyle = '#b8a24a'; x.beginPath(); x.arc(42, 32, 2.4, 0, 7); x.fill();
      x.strokeStyle = 'rgba(0,0,0,0.4)'; x.lineWidth = 1; x.strokeRect(12, 18, 40, 28);
    },
    // spike barricade: horizontal sharpened wooden beams on a post — matches BBARR in props.js
    spikebarricade: (x, c) => {
      const wood = c || '#826442';                    // [130,100,66]
      x.fillStyle = shade(wood, 0.75); x.fillRect(28, 8, 8, 50);
      for (let i = 0; i < 5; i++) {
        const y = 12 + i * 10;
        x.fillStyle = shade(wood, 0.92 + (i % 2) * 0.14);
        x.beginPath(); x.moveTo(4, y + 4); x.lineTo(12, y); x.lineTo(60, y); x.lineTo(60, y + 7); x.lineTo(12, y + 7); x.closePath(); x.fill();
        x.strokeStyle = 'rgba(0,0,0,0.35)'; x.lineWidth = 1; x.stroke();
      }
    },
    lantern: (x, c) => { rr(x, 18, 18, 28, 34, 4, 'rgba(255,190,90,0.6)'); x.fillStyle = '#3a3a3e'; x.fillRect(16, 14, 32, 6); x.fillRect(16, 50, 32, 6); capsule(x, 20, 14, 32, 4, 2, '#333'); capsule(x, 44, 14, 32, 4, 2, '#333'); x.fillStyle = '#ffc060'; x.beginPath(); x.ellipse(32, 34, 6, 10, 0, 0, 7); x.fill(); },
    map: (x, c) => { poly(x, [[8, 18], [24, 14], [40, 18], [56, 14], [56, 48], [40, 52], [24, 48], [8, 52]], grad(x, 8, 14, 56, 52, '#d4c49a', 1.15, 0.75)); x.strokeStyle = '#6a8a50'; x.lineWidth = 2; x.beginPath(); x.moveTo(14, 38); x.quadraticCurveTo(28, 20, 40, 34); x.quadraticCurveTo(46, 40, 52, 26); x.stroke(); x.fillStyle = '#c03030'; x.beginPath(); x.arc(40, 34, 2.5, 0, 7); x.fill(); },
    radio: (x, c) => { rr(x, 6, 18, 52, 32, 4, grad(x, 6, 18, 58, 50, '#5a5a60', 1.3, 0.6)); circ(x, 22, 34, 9, '#222'); x.fillStyle = '#222'; x.fillRect(36, 24, 16, 8); x.fillStyle = '#4ac860'; x.fillRect(38, 26, 12, 4); capsule(x, 50, 18, 56, 4, 1.5, '#888'); },
    sparkplug: (x, c) => { capsule(x, 32, 12, 32, 50, 7, '#d0d0d0'); x.fillStyle = '#444'; x.fillRect(28, 12, 8, 12); },
    tire: (x, c) => { circ(x, 32, 34, 22, '#1c1c20'); circ(x, 32, 34, 11, '#8a8f96'); circ(x, 32, 34, 4, '#444'); },
    fusebox: (x, c) => { rr(x, 20, 22, 24, 22, 3, '#ddd'); x.fillStyle = '#c8c040'; x.fillRect(24, 28, 16, 10); capsule(x, 20, 33, 12, 33, 2, '#999'); capsule(x, 44, 33, 52, 33, 2, '#999'); },
    // Mechanic's steel toolbox: hinged lid, carry handle, two chrome latches and a combination
    // wrench laid across the front. Reads as vehicle repair gear rather than a generic white cross.
    repairkit: (x, c) => {
      rr(x, 10, 30, 44, 24, 3, grad(x, 10, 30, 54, 54, '#c89828', 1.15, 0.55));
      x.fillStyle = 'rgba(0,0,0,0.22)'; x.fillRect(12, 49, 40, 3);
      rr(x, 8, 23, 48, 9, 2, grad(x, 8, 23, 56, 32, '#d6a838', 1.2, 0.65));
      x.fillStyle = 'rgba(0,0,0,0.35)'; x.fillRect(9, 31, 46, 1.5);
      // folded steel handle
      x.strokeStyle = '#23262a'; x.lineWidth = 4.5; x.lineCap = 'round';
      x.beginPath(); x.moveTo(24, 23); x.lineTo(24, 15); x.quadraticCurveTo(32, 10, 40, 15); x.lineTo(40, 23); x.stroke();
      x.strokeStyle = '#7a8088'; x.lineWidth = 1.5;
      x.beginPath(); x.moveTo(25, 22); x.lineTo(25, 15); x.quadraticCurveTo(32, 11, 39, 15); x.lineTo(39, 22); x.stroke();
      // front latches
      rr(x, 17, 26, 6, 7, 1, '#c8ccd0'); rr(x, 41, 26, 6, 7, 1, '#c8ccd0');
      x.fillStyle = '#6a7076'; x.fillRect(19, 28, 2, 3); x.fillRect(43, 28, 2, 3);
      // combination wrench: ring end lower-left, open jaw upper-right
      capsule(x, 23, 45, 43, 25, 5, '#cfd4d8');
      circ(x, 21, 47, 6.2, '#cfd4d8'); circ(x, 21, 47, 2.6, '#8a6418');
      poly(x, [[39, 26], [44, 19], [51, 21], [47, 26], [44, 24], [42, 28]], '#cfd4d8');
      x.fillStyle = '#9a741c'; x.beginPath(); x.moveTo(45, 20.5); x.lineTo(49, 22); x.lineTo(45, 24.5); x.closePath(); x.fill();
      x.strokeStyle = 'rgba(255,255,255,0.6)'; x.lineWidth = 1.2;
      x.beginPath(); x.moveTo(26, 43); x.lineTo(41, 28); x.stroke();
    },
    chemicals: (x, c) => { poly(x, [[24, 12], [40, 12], [40, 28], [52, 52], [12, 52], [24, 28]], 'rgba(120,230,90,0.7)'); x.fillStyle = 'rgba(255,255,255,0.4)'; x.fillRect(26, 14, 4, 18); },
    // Jacket: long sleeves, folded collar, two chest pockets and a hem band.
    jacket: (x, c) => { const col = c || '#4a5a6a'; poly(x, [[18, 12], [46, 12], [58, 26], [52, 36], [46, 30], [46, 54], [18, 54], [18, 30], [12, 36], [6, 26]], grad(x, 6, 12, 58, 54, col, 1.25, 0.65)); x.strokeStyle = 'rgba(0,0,0,0.4)'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(32, 14); x.lineTo(32, 54); x.stroke(); x.fillStyle = shade(col, 0.62); rr(x, 20, 23, 9, 8, 1.5, shade(col, 0.68)); rr(x, 35, 23, 9, 8, 1.5, shade(col, 0.68)); x.fillStyle = shade(col, 1.3); x.fillRect(20, 23, 9, 2); x.fillRect(35, 23, 9, 2); x.fillRect(18, 50, 28, 2); x.fillStyle = shade(col, 0.8); poly(x, [[26, 10], [32, 17], [38, 10], [34, 8], [30, 8]], shade(col, 0.85)); },
    // Hoodie: deep hood, kangaroo pocket with seam, drawstrings and ribbed hem.
    hoodie: (x, c) => { const col = c || '#6a4a4a'; poly(x, [[18, 14], [46, 14], [58, 28], [52, 38], [46, 32], [46, 54], [18, 54], [18, 32], [12, 38], [6, 28]], grad(x, 6, 12, 58, 54, col, 1.25, 0.65)); x.fillStyle = shade(col, 0.7); x.beginPath(); x.ellipse(32, 14, 11, 7, 0, 0, 7); x.fill(); x.fillStyle = shade(col, 1.15); x.beginPath(); x.ellipse(32, 12, 8, 5, 0, 0, 7); x.fill(); x.fillStyle = shade(col, 0.78); rr(x, 21, 35, 22, 12, 3, shade(col, 0.78)); x.strokeStyle = shade(col, 1.3); x.lineWidth = 1.3; x.beginPath(); x.moveTo(22, 36); x.lineTo(42, 36); x.stroke(); x.strokeStyle = shade(col, 1.4); x.lineWidth = 1.6; x.beginPath(); x.moveTo(29, 19); x.lineTo(29, 32); x.moveTo(35, 19); x.lineTo(35, 32); x.stroke(); x.fillStyle = shade(col, 0.6); x.fillRect(18, 51, 28, 3); },
    // flannel shirt: button placket + a plaid grid and collar
    flannel: (x, c) => { const col = c || '#9c3a34'; poly(x, [[19, 13], [45, 13], [57, 26], [51, 36], [45, 30], [45, 54], [19, 54], [19, 30], [13, 36], [7, 26]], grad(x, 7, 13, 57, 54, col, 1.15, 0.6)); x.save(); x.beginPath(); x.moveTo(19, 13); x.lineTo(45, 13); x.lineTo(45, 54); x.lineTo(19, 54); x.closePath(); x.clip(); x.strokeStyle = 'rgba(0,0,0,0.35)'; x.lineWidth = 2.5; for (let i = 0; i <= 3; i++) { x.beginPath(); x.moveTo(19, 20 + i * 10); x.lineTo(45, 20 + i * 10); x.stroke(); } for (let i = 0; i <= 2; i++) { x.beginPath(); x.moveTo(24 + i * 9, 13); x.lineTo(24 + i * 9, 54); x.stroke(); } x.restore(); x.fillStyle = 'rgba(255,255,255,0.85)'; for (let i = 0; i < 4; i++) circ(x, 32, 20 + i * 9, 1.4, '#eee'); poly(x, [[26, 10], [32, 18], [38, 10], [34, 8], [30, 8]], shade(col, 0.7)); },
    // wool sweater: chunky knit V-neck with ridges and ribbed hem
    // Wool sweater: full-length sleeves with ribbed cuffs, chunky collar and knit ridges.
    // One continuous outline for body AND sleeves, so the icon never reads as two glued pieces.
    sweater: (x, c) => { const col = c || '#b8862e'; poly(x, [[20, 13], [27, 13], [37, 13], [44, 13], [53, 17], [59, 25], [56, 47], [49, 50], [45, 32], [46, 54], [18, 54], [19, 32], [15, 50], [8, 47], [5, 25], [11, 17]], grad(x, 5, 13, 59, 54, col, 1.25, 0.62)); x.strokeStyle = shade(col, 1.32); x.lineWidth = 1.5; for (let i = 0; i < 5; i++) { x.beginPath(); x.moveTo(21, 20 + i * 6.5); x.lineTo(43, 20 + i * 6.5); x.stroke(); } x.fillStyle = 'rgba(0,0,0,0.26)'; x.fillRect(19, 49, 26, 4); rr(x, 8, 45, 8, 5, 2, shade(col, 0.78)); rr(x, 48, 45, 8, 5, 2, shade(col, 0.78)); },
    // leather jacket: shiny dark hide, silver zip + chest zip pockets + collar
    leather: (x, c) => { const col = c || '#3e2e26'; poly(x, [[18, 12], [46, 12], [58, 26], [52, 36], [46, 30], [46, 54], [18, 54], [18, 30], [12, 36], [6, 26]], grad(x, 6, 12, 58, 54, col, 1.6, 0.5)); x.strokeStyle = '#c8ccd2'; x.lineWidth = 1.6; x.beginPath(); x.moveTo(32, 16); x.lineTo(32, 54); x.stroke(); x.beginPath(); x.moveTo(22, 34); x.lineTo(30, 34); x.moveTo(34, 34); x.lineTo(42, 34); x.stroke(); poly(x, [[25, 10], [32, 20], [39, 10], [35, 8], [29, 8]], shade(col, 1.5)); },
    // padded jacket: armoured chest plate + shoulder pads + quilting
    // Padded jacket: full sleeves with elbow pads, armoured chest plate and shoulder pads.
    padded: (x, c) => { const col = c || '#38414e'; const sl = grad(x, 7, 15, 18, 52, col, 1.25, 0.6); poly(x, [[18, 14], [10, 21], [7, 47], [15, 51], [22, 30]], sl); poly(x, [[46, 14], [54, 21], [57, 47], [49, 51], [42, 30]], sl); poly(x, [[18, 12], [46, 12], [58, 26], [52, 38], [46, 32], [46, 54], [18, 54], [18, 32], [12, 38], [6, 26]], grad(x, 6, 12, 58, 54, col, 1.3, 0.55)); rr(x, 22, 18, 20, 30, 4, shade(col, 1.15)); x.strokeStyle = 'rgba(0,0,0,0.4)'; x.lineWidth = 2; for (let i = 0; i < 3; i++) { x.beginPath(); x.moveTo(23, 26 + i * 8); x.lineTo(41, 26 + i * 8); x.stroke(); } rr(x, 8, 21, 11, 13, 3, shade(col, 1.2)); rr(x, 45, 21, 11, 13, 3, shade(col, 1.2)); rr(x, 8, 38, 9, 8, 2, shade(col, 0.8)); rr(x, 47, 38, 9, 8, 2, shade(col, 0.8)); rr(x, 20, 11, 24, 6, 2, shade(col, 1.3)); },
    // winter coat: tall fur collar, double-breasted front, long skirt hem
    // Fitted parka: padded shoulders and a full fur collar, cinched waist, only a small hem flare.
    // Fitted parka: long padded sleeves down to the wrists, fur collar, cinched waist.
    wintercoat: (x, c) => { const col = c || '#a5602c'; const sl = grad(x, 8, 18, 20, 52, col, 1.2, 0.62); poly(x, [[21, 17], [13, 22], [8, 46], [15, 50], [22, 30]], sl); poly(x, [[43, 17], [51, 22], [56, 46], [49, 50], [42, 30]], sl); poly(x, [[20, 14], [44, 14], [52, 24], [45, 38], [48, 58], [16, 58], [19, 38], [12, 24]], grad(x, 12, 14, 52, 58, col, 1.3, 0.62)); const fur = shade(col, 1.5); x.save(); x.beginPath(); x.ellipse(32, 15, 14, 6, 0, 0, 7); x.clip(); x.fillStyle = fur; x.fill(); for (let i = 0; i < 6; i++) { x.fillStyle = i % 2 ? shade(fur, 0.82) : fur; x.fillRect(19 + i * 5, 9, 5, 12); } x.restore(); x.strokeStyle = shade(col, 0.55); x.lineWidth = 1.6; x.beginPath(); x.moveTo(17, 25); x.lineTo(47, 25); x.moveTo(19, 33); x.lineTo(45, 33); x.stroke(); x.strokeStyle = shade(col, 1.35); x.lineWidth = 2; x.beginPath(); x.moveTo(32, 22); x.lineTo(32, 57); x.stroke(); x.fillStyle = 'rgba(255,255,255,0.85)'; for (let i = 0; i < 3; i++) { circ(x, 28, 38 + i * 7, 1.4, '#eee'); circ(x, 36, 38 + i * 7, 1.4, '#eee'); } rr(x, 9, 45, 8, 5, 2, shade(col, 0.7)); rr(x, 47, 45, 8, 5, 2, shade(col, 0.7)); },
    // rain coat: oilskin slicker - high storm collar, front placket, two pocket flaps and a
    // long skirt. Yellow rubberised cloth with a smooth sheen instead of knit or fur texture.
    // Slim slicker: peaked hood, narrow straight body, taped vertical seam and a wet sheen strip.
    // Slim hooded slicker: narrow sleeves down to the wrists, taped seams, wet sheen.
    raincoat: (x, c) => { const col = c || '#c8a828'; const sl = grad(x, 14, 18, 26, 50, col, 1.35, 0.6); poly(x, [[23, 19], [17, 23], [14, 47], [20, 49], [25, 31]], sl); poly(x, [[41, 19], [47, 23], [50, 47], [44, 49], [39, 31]], sl); poly(x, [[24, 17], [32, 6], [40, 17], [36, 21], [28, 21]], shade(col, 1.22)); poly(x, [[22, 18], [42, 18], [44, 36], [43, 58], [21, 58], [20, 36]], grad(x, 20, 18, 44, 58, col, 1.35, 0.6)); x.save(); x.beginPath(); x.moveTo(22, 18); x.lineTo(42, 18); x.lineTo(43, 58); x.lineTo(21, 58); x.closePath(); x.clip(); x.fillStyle = 'rgba(255,255,255,0.22)'; x.fillRect(25, 19, 4, 38); x.restore(); x.strokeStyle = shade(col, 1.45); x.lineWidth = 1.4; x.beginPath(); x.moveTo(32, 22); x.lineTo(32, 56); x.moveTo(24, 30); x.lineTo(40, 30); x.stroke(); x.strokeStyle = shade(col, 0.5); x.lineWidth = 2; x.beginPath(); x.moveTo(21, 40); x.lineTo(43, 40); x.stroke(); rr(x, 25, 44, 6, 5, 1.5, shade(col, 0.7)); rr(x, 33, 44, 6, 5, 1.5, shade(col, 0.7)); rr(x, 15, 46, 6, 4, 1.5, shade(col, 0.62)); rr(x, 43, 46, 6, 4, 1.5, shade(col, 0.62)); },
    // ballistic vest: navy-grey plate carrier, same tone as the rest of the police kit
    vest: (x, c) => { const col = c || '#2c3852'; poly(x, [[18, 10], [28, 14], [36, 14], [46, 10], [52, 22], [48, 54], [16, 54], [12, 22]], grad(x, 12, 10, 52, 54, col, 1.35, 0.6)); x.strokeStyle = 'rgba(255,255,255,0.15)'; x.lineWidth = 2; for (let i = 0; i < 4; i++) { x.beginPath(); x.moveTo(16, 24 + i * 7); x.lineTo(48, 24 + i * 7); x.stroke(); } x.fillStyle = '#d8c040'; x.fillRect(26, 28, 12, 6); },
    // riot helmet: navy shell with a tinted visor and a glass highlight
    helmet: (x, c) => { const col = c || '#203154'; x.beginPath(); x.arc(32, 36, 22, Math.PI, 0); x.lineTo(54, 44); x.lineTo(10, 44); x.closePath(); x.fillStyle = grad(x, 10, 14, 54, 44, col, 1.35, 0.58); x.fill(); x.strokeStyle = 'rgba(0,0,0,0.55)'; x.lineWidth = 1.5; x.stroke(); x.fillStyle = 'rgba(255,255,255,0.18)'; x.fillRect(18, 22, 14, 4); poly(x, [[12, 35], [52, 35], [49, 48], [15, 48]], 'rgba(22,36,58,0.82)'); x.strokeStyle = 'rgba(158,196,226,0.85)'; x.lineWidth = 1.6; x.stroke(); x.strokeStyle = 'rgba(224,242,255,0.6)'; x.lineWidth = 1.2; x.beginPath(); x.moveTo(19, 38); x.lineTo(25, 45); x.stroke(); },
    cap: (x, c) => { const col = c || '#2a3a5a'; x.beginPath(); x.arc(30, 38, 18, Math.PI, 0); x.closePath(); x.fillStyle = grad(x, 12, 20, 48, 38, col, 1.3, 0.6); x.fill(); x.strokeStyle = 'rgba(0,0,0,0.55)'; x.lineWidth = 1.5; x.stroke(); poly(x, [[34, 36], [58, 38], [56, 44], [32, 42]], shade(col, 0.85)); x.strokeStyle = shade(col, 1.3); x.lineWidth = 1.2; for (const px of [24, 30, 36]) { x.beginPath(); x.moveTo(px, 23); x.lineTo(px, 34); x.stroke(); } },
    // Beanie: knitted crown with a folded ribbed cuff, no visor.
    beanie: (x, c) => { const col = c || '#7a4a4a'; x.beginPath(); x.ellipse(31, 34, 17, 20, 0, Math.PI, 2 * Math.PI); x.closePath(); x.fillStyle = grad(x, 14, 14, 48, 52, col, 1.3, 0.62); x.fill(); rr(x, 14, 33, 34, 11, 4, shade(col, 0.78)); x.strokeStyle = shade(col, 1.32); x.lineWidth = 1.4; for (let i = 0; i < 6; i++) { const px = 17 + i * 5.6; x.beginPath(); x.moveTo(px, 18); x.lineTo(px, 31); x.stroke(); x.beginPath(); x.moveTo(px, 35); x.lineTo(px, 42); x.stroke(); } circ(x, 31, 14, 2.6, shade(col, 1.35)); },
    // Bucket hat: soft crown over a wide drooping brim, with stitch rings and a crown band.
    buckethat: (x, c) => { const col = c || '#6a6a52'; x.beginPath(); x.ellipse(32, 40, 26, 9, 0, 0, 7); x.fillStyle = grad(x, 8, 32, 56, 48, col, 1.08, 0.62); x.fill(); x.beginPath(); x.moveTo(16, 36); x.quadraticCurveTo(15, 15, 32, 15); x.quadraticCurveTo(49, 15, 48, 36); x.closePath(); x.fillStyle = grad(x, 16, 14, 48, 38, col, 1.3, 0.68); x.fill(); x.strokeStyle = shade(col, 0.7); x.lineWidth = 2.6; x.beginPath(); x.ellipse(32, 35, 15.5, 4.6, 0, 0, Math.PI); x.stroke(); x.strokeStyle = shade(col, 0.78); x.lineWidth = 1.1; x.beginPath(); x.ellipse(32, 40, 22.5, 7.6, 0, 0.2, Math.PI - 0.2); x.stroke(); x.strokeStyle = shade(col, 1.35); x.lineWidth = 1; x.beginPath(); x.ellipse(32, 18, 7, 2, 0, 0, 7); x.stroke(); },
    // surgical cap: soft surgical green cloth dome with a straight brow edge and a small tie at the back
    surgicalcap: (x, c) => { const col = c || '#3aaf9c'; x.beginPath(); x.moveTo(13, 39); x.quadraticCurveTo(13, 13, 32, 13); x.quadraticCurveTo(51, 13, 51, 39); x.closePath(); x.fillStyle = grad(x, 13, 13, 51, 39, col, 1.22, 0.7); x.fill(); x.strokeStyle = shade(col, 0.68); x.lineWidth = 2; x.beginPath(); x.moveTo(14, 39); x.lineTo(50, 39); x.stroke(); x.strokeStyle = shade(col, 1.3); x.lineWidth = 1.2; x.beginPath(); x.moveTo(23, 23); x.quadraticCurveTo(32, 16, 41, 23); x.stroke(); circ(x, 52, 34, 2.4, shade(col, 0.8)); x.strokeStyle = shade(col, 0.75); x.lineWidth = 1.4; x.beginPath(); x.moveTo(52, 35); x.lineTo(57, 41); x.moveTo(52, 35); x.lineTo(58, 38); x.stroke(); },
    boots: (x, c) => {
      poly(x, [[10,12],[32,11],[35,32],[42,37],[54,39],[58,46],[56,51],[8,51],[8,41],[12,33]], grad(x, 12, 14, 36, 50, c, 1.62, .68));
      rr(x, 8, 9, 26, 8, 3, shade(c,.55));
      poly(x, [[9,37],[17,33],[24,41],[24,49],[9,49]], shade(c,.7));
      for (let i=0; i<4; i++) {
        capsule(x, 23+i, 21+4*i, 33+i, 19+4*i, 1.3, '#d7bc8c');
        circ(x, 23+i, 21+4*i, 1.4, '#cd9b4e');
      }
      capsule(x, 43, 41, 52, 42, 1.4, shade(c, 1.8));
      rr(x, 7, 47, 51, 6, 2, '#282421');
      for (const px of [8,15,22,34,41,48]) rr(x, px, 52, 5, 3, 1, '#201e1c');
    },
    // police duty boots: black shaft with a folded cuff, silver speed laces and a heavy sole
    policeboots: (x, c) => { const col = c || '#141a2b'; poly(x, [[18, 10], [34, 10], [34, 36], [54, 41], [56, 50], [12, 50], [14, 37]], grad(x, 12, 10, 56, 50, col, 1.5, 0.5)); rr(x, 18, 10, 16, 6, 2, shade(col, 0.62)); x.fillStyle = '#080b12'; x.fillRect(12, 46, 44, 6); x.strokeStyle = '#98a6c0'; x.lineWidth = 1.6; for (let i = 0; i < 4; i++) { x.beginPath(); x.moveTo(23, 20 + i * 6); x.lineTo(31, 20 + i * 6); x.stroke(); } },
    // t-shirt: classic tee silhouette - body + short sleeves + neckline
    tshirt: (x, c) => { poly(x, [[20, 14], [26, 10], [38, 10], [44, 14], [54, 22], [50, 34], [44, 30], [44, 54], [20, 54], [20, 30], [14, 34], [10, 22]], grad(x, 10, 12, 50, 54, c || '#5a7a9a', 1.25, 0.65)); x.strokeStyle = 'rgba(0,0,0,0.4)'; x.lineWidth = 1.5; x.beginPath(); x.arc(32, 13, 7, 0.15, Math.PI - 0.15); x.stroke(); x.fillStyle = 'rgba(255,255,255,0.1)'; x.fillRect(24, 18, 4, 32); },
    // shorts: waistband + two short legs with a middle seam
    // shorts: beige/khaki, short thigh-length legs with rolled cuffs
    shorts: (x, c) => { poly(x, [[14, 16], [50, 16], [52, 30], [44, 40], [37, 40], [32, 32], [27, 40], [20, 40], [12, 30]], grad(x, 12, 16, 52, 40, c || '#c8b48a', 1.2, 0.72)); x.fillStyle = 'rgba(0,0,0,0.3)'; x.fillRect(14, 16, 36, 5); x.fillStyle = 'rgba(255,255,255,0.18)'; x.fillRect(14, 34, 36, 5); x.fillRect(14, 39, 36, 2); x.strokeStyle = 'rgba(0,0,0,0.25)'; x.lineWidth = 1; x.beginPath(); x.moveTo(20, 41); x.lineTo(20, 54); x.moveTo(44, 41); x.lineTo(44, 54); x.stroke(); },
    // trousers: grey, slim tapered full-length legs with a pressed crease
    trousers: (x, c) => { poly(x, [[17, 16], [47, 16], [48, 28], [44, 54], [35, 54], [32, 29], [29, 54], [20, 54], [16, 28]], grad(x, 16, 16, 48, 54, c || '#8a8f96', 1.18, 0.7)); x.fillStyle = 'rgba(0,0,0,0.3)'; x.fillRect(17, 16, 30, 4); x.strokeStyle = 'rgba(255,255,255,0.35)'; x.lineWidth = 1; x.beginPath(); x.moveTo(22, 22); x.lineTo(23, 52); x.moveTo(42, 22); x.lineTo(41, 52); x.stroke(); },
    // jeans: denim blue, baggy legs with a rolled cuff and a fly seam
    jeans: (x, c) => {
      poly(x, [[15,9],[49,9],[51,24],[47,55],[36,55],[32,27],[28,55],[17,55],[13,24]], grad(x, 12, 12, 48, 52, c, 1.35, .63));
      rr(x, 14, 8, 36, 6, 1, shade(c,.78));
      circ(x, 32, 11, 1.7, '#c59958');
      for (const s of [-1,1]) {
        x.save(); x.translate(32,0); x.scale(s,1);
        capsule(x, 10, 9, 10, 14, 2, shade(c,1.3));
        x.strokeStyle = '#d6ae77'; x.lineWidth = 1; x.beginPath(); x.moveTo(7,15); x.quadraticCurveTo(8,21,17,22); x.lineTo(14,51); x.stroke();
        x.fillStyle = '#ffffff26'; x.fillRect(7,24,5,16);
        rr(x, 3, 50, 14, 6, 1, shade(c,1.22));
        x.restore();
      }
    },
    // tracksuit pants: slim full-length with a light side stripe
    tracksuit: (x, c) => { poly(x, [[18, 16], [46, 16], [48, 28], [44, 54], [35, 54], [32, 30], [29, 54], [20, 54], [16, 28]], grad(x, 16, 16, 48, 54, c || '#3c5a48', 1.25, 0.65)); x.fillStyle = 'rgba(0,0,0,0.3)'; x.fillRect(18, 16, 28, 4); capsule(x, 20, 22, 26, 52, 2.5, '#e8e8e0'); capsule(x, 44, 22, 38, 52, 2.5, '#e8e8e0'); },
    // cargo pants: full-length + side pocket flaps on both legs
    cargopants: (x, c) => { poly(x, [[16, 16], [48, 16], [50, 28], [46, 54], [35, 54], [32, 30], [29, 54], [18, 54], [14, 28]], grad(x, 14, 16, 50, 54, c || '#5a6248', 1.25, 0.65)); x.fillStyle = 'rgba(0,0,0,0.3)'; x.fillRect(16, 16, 32, 5); rr(x, 8, 30, 12, 14, 2, grad(x, 8, 30, 20, 44, '#4c543c', 1.15, 0.6)); rr(x, 44, 30, 12, 14, 2, grad(x, 44, 30, 56, 44, '#4c543c', 1.15, 0.6)); x.fillStyle = 'rgba(0,0,0,0.3)'; x.fillRect(9, 33, 10, 2); x.fillRect(45, 33, 10, 2); },
    // police duty shirt: navy uniform with a gold badge, radio pocket and shoulder tabs
    policeshirt: (x, c) => { const col = c || '#203154'; poly(x, [[19, 13], [45, 13], [57, 26], [51, 36], [45, 30], [45, 54], [19, 54], [19, 30], [13, 36], [7, 26]], grad(x, 7, 13, 57, 54, col, 1.3, 0.6)); x.fillStyle = 'rgba(0,0,0,0.3)'; x.fillRect(19, 13, 26, 4); x.strokeStyle = shade(col, 0.5); x.lineWidth = 1.5; x.beginPath(); x.moveTo(32, 18); x.lineTo(32, 54); x.stroke(); poly(x, [[26, 10], [32, 18], [38, 10], [34, 8], [30, 8]], shade(col, 0.75)); poly(x, [[22, 23], [28, 23], [28, 28], [25, 31], [22, 28]], '#e2bc56'); rr(x, 37, 23, 8, 9, 1, shade(col, 0.68)); x.fillStyle = shade(col, 1.5); x.fillRect(18, 15, 6, 3); x.fillRect(40, 15, 6, 3); for (let i = 0; i < 4; i++) circ(x, 32, 25 + i * 8, 1.3, '#aebbd2'); },
    // lab coat: open surgical green coat, centre line, two instrument pockets and a small stain
    surgicalcoat: (x, c) => { const col = c || '#3aaf9c'; poly(x, [[19, 12], [45, 12], [57, 26], [51, 36], [45, 30], [46, 56], [18, 56], [19, 30], [13, 36], [7, 26]], grad(x, 7, 12, 57, 56, col, 1.18, 0.72)); poly(x, [[26, 10], [32, 19], [38, 10], [34, 8], [30, 8]], shade(col, 0.78)); x.strokeStyle = shade(col, 0.55); x.lineWidth = 1.5; x.beginPath(); x.moveTo(32, 19); x.lineTo(32, 55); x.stroke(); rr(x, 20, 35, 9, 11, 1.5, shade(col, 0.72)); rr(x, 35, 35, 9, 11, 1.5, shade(col, 0.72)); x.fillStyle = shade(col, 1.45); x.fillRect(20, 35, 9, 2); x.fillRect(35, 35, 9, 2); x.fillStyle = 'rgba(170,50,45,0.45)'; x.fillRect(29, 21, 4, 8); },
    // scrub pants: loose surgical green cloth, elastic waist and two shallow side pockets
    scrubpants: (x, c) => { const col = c || '#3aaf9c'; poly(x, [[17, 16], [47, 16], [48, 28], [44, 54], [35, 54], [32, 29], [29, 54], [20, 54], [16, 28]], grad(x, 16, 16, 48, 54, col, 1.15, 0.72)); x.fillStyle = shade(col, 0.65); x.fillRect(17, 16, 30, 4); x.strokeStyle = shade(col, 0.7); x.lineWidth = 1.2; x.beginPath(); x.moveTo(21, 24); x.lineTo(22, 52); x.moveTo(43, 24); x.lineTo(42, 52); x.stroke(); rr(x, 19, 35, 8, 9, 1.5, shade(col, 0.82)); rr(x, 37, 35, 8, 9, 1.5, shade(col, 0.82)); },
    // police duty trousers: navy, light side stripes, knee panels and deep cargo pockets
    policepants: (x, c) => { const col = c || '#1c2a4a'; poly(x, [[16, 16], [48, 16], [50, 28], [46, 54], [35, 54], [32, 30], [29, 54], [18, 54], [14, 28]], grad(x, 14, 16, 50, 54, col, 1.28, 0.62)); x.fillStyle = 'rgba(0,0,0,0.32)'; x.fillRect(16, 16, 32, 5); capsule(x, 20, 22, 24, 52, 2.4, '#b9c6da'); capsule(x, 44, 22, 40, 52, 2.4, '#b9c6da'); rr(x, 6, 28, 11, 13, 2, shade(col, 0.7)); rr(x, 47, 28, 11, 13, 2, shade(col, 0.7)); rr(x, 19, 43, 11, 9, 2, shade(col, 0.78)); rr(x, 34, 43, 11, 9, 2, shade(col, 0.78)); },
    // prisoner top: bright orange issued jumpsuit top, short sleeves, button placket and a
    // dark stencilled inmate number across the chest.
    prisonertop: (x, c) => { const col = c || '#e4641c'; poly(x, [[20, 14], [26, 10], [38, 10], [44, 14], [54, 22], [50, 34], [44, 30], [44, 54], [20, 54], [20, 30], [14, 34], [10, 22]], grad(x, 10, 12, 54, 54, col, 1.25, 0.62)); poly(x, [[26, 10], [32, 18], [38, 10], [34, 8], [30, 8]], shade(col, 0.7)); x.strokeStyle = shade(col, 0.5); x.lineWidth = 1.5; x.beginPath(); x.moveTo(32, 18); x.lineTo(32, 54); x.stroke(); x.fillStyle = 'rgba(28,24,20,0.85)'; for (let i = 0; i < 4; i++) x.fillRect(22 + i * 5, 24, 3, 9); x.fillStyle = shade(col, 0.8); x.fillRect(10, 25, 9, 5); x.fillRect(45, 25, 9, 5); },
    // prisoner trousers: plain orange cotton with an elastic waist and a small stencilled mark
    prisonerpants: (x, c) => { const col = c || '#d4551a'; poly(x, [[16, 16], [48, 16], [50, 28], [46, 54], [35, 54], [32, 30], [29, 54], [18, 54], [14, 28]], grad(x, 14, 16, 50, 54, col, 1.25, 0.62)); x.fillStyle = shade(col, 0.65); x.fillRect(16, 16, 32, 5); x.strokeStyle = shade(col, 0.7); x.lineWidth = 1.2; x.beginPath(); x.moveTo(21, 24); x.lineTo(22, 52); x.moveTo(43, 24); x.lineTo(42, 52); x.stroke(); x.fillStyle = 'rgba(28,24,20,0.8)'; x.fillRect(23, 31, 12, 5); x.fillRect(23, 39, 8, 4); },
    // sneakers: low shoe with a light sole and lace hints
    sneakers: (x, c) => trainer(x, c, false),
    // casual shoes: plain leather lace-up with eyelets and a thin dark sole; tint picks black/brown
    casualshoes: (x, c) => { const col = c || '#2a2a2e'; poly(x, [[12, 34], [30, 30], [46, 32], [54, 41], [54, 49], [10, 49]], grad(x, 10, 30, 54, 49, col, 1.35, 0.55)); x.fillStyle = shade(col, 0.45); x.fillRect(10, 46, 44, 5); x.strokeStyle = shade(col, 1.7); x.lineWidth = 1.3; for (let i = 0; i < 3; i++) { x.beginPath(); x.moveTo(23 + i * 6, 33 + i); x.lineTo(27 + i * 6, 39 + i); x.stroke(); } x.fillStyle = shade(col, 0.4); for (let i = 0; i < 3; i++) { circ(x, 22 + i * 6, 33 + i, 1.1, shade(col, 0.4)); circ(x, 30 + i * 6, 33 + i, 1.1, shade(col, 0.4)); } },
    // running shoes: slim profile, white sole, side stripe
    runners: (x, c) => trainer(x, c, true),
    backpack: (x, c) => { const col = c || '#5c6a46'; rr(x, 12, 12, 40, 46, 10, grad(x, 12, 12, 52, 58, col, 1.3, 0.6)); rr(x, 18, 36, 28, 16, 3, 'rgba(0,0,0,0.25)'); x.fillStyle = shade(col, 1.9); x.fillRect(30, 40, 4, 4); x.strokeStyle = shade(col, 0.6); x.lineWidth = 3; x.beginPath(); x.arc(32, 14, 8, Math.PI, 0); x.stroke(); },
    bigpack: (x, c) => { rr(x, 10, 8, 44, 52, 10, grad(x, 10, 8, 54, 60, '#8a4a30', 1.3, 0.6)); rr(x, 16, 38, 32, 16, 3, 'rgba(0,0,0,0.25)'); rr(x, 16, 16, 32, 14, 3, 'rgba(0,0,0,0.2)'); },
    // tactical police pack: black/navy duty block, top flap, MOLLE webbing, side pouches
    policepack: (x, c) => { const col = c || '#141c30'; rr(x, 14, 10, 36, 48, 6, grad(x, 14, 10, 50, 58, col, 1.5, 0.5)); rr(x, 18, 15, 28, 17, 3, shade(col, 0.7)); x.strokeStyle = shade(col, 2.4); x.lineWidth = 2; for (let i = 0; i < 3; i++) { x.beginPath(); x.moveTo(18, 38 + i * 7); x.lineTo(46, 38 + i * 7); x.stroke(); } x.strokeStyle = shade(col, 1.9); x.lineWidth = 1.5; for (let i = 0; i < 4; i++) { x.beginPath(); x.moveTo(22 + i * 6, 38); x.lineTo(22 + i * 6, 52); x.stroke(); } rr(x, 8, 28, 8, 14, 2, shade(col, 0.8)); rr(x, 48, 28, 8, 14, 2, shade(col, 0.8)); x.strokeStyle = shade(col, 2.2); x.lineWidth = 3; x.beginPath(); x.arc(32, 12, 7, Math.PI, 0); x.stroke(); x.fillStyle = '#d8c060'; x.fillRect(29, 19, 6, 5); },
    // military set - god mode only: olive drab / multicam / coyote brown
    milpack: (x, c) => { const col = c || '#4a5036', tan = '#968056'; rr(x, 13, 8, 38, 50, 7, grad(x, 13, 8, 51, 58, col, 1.5, 0.5)); rr(x, 17, 13, 30, 16, 4, shade(col, 0.72)); x.fillStyle = tan; x.fillRect(20, 12, 5, 4); x.fillRect(39, 12, 5, 4); rr(x, 8, 26, 9, 16, 2, shade(col, 0.8)); rr(x, 47, 26, 9, 16, 2, shade(col, 0.8)); rr(x, 18, 36, 28, 13, 3, shade(col, 0.65)); x.strokeStyle = tan; x.lineWidth = 2; for (let i = 0; i < 4; i++) { x.beginPath(); x.moveTo(18, 33 + i * 3); x.lineTo(46, 33 + i * 3); x.stroke(); } x.strokeStyle = shade(col, 2.3); x.lineWidth = 2; x.beginPath(); x.moveTo(24, 32); x.lineTo(24, 48); x.moveTo(32, 32); x.lineTo(32, 48); x.moveTo(40, 32); x.lineTo(40, 48); x.stroke(); x.strokeStyle = shade(col, 2); x.lineWidth = 3; x.beginPath(); x.arc(32, 10, 7, Math.PI, 0); x.stroke(); x.fillStyle = '#d8c060'; x.fillRect(28, 18, 8, 4); },
    milhelmet: (x, c) => { const col = c || '#4a5036'; x.beginPath(); x.arc(32, 37, 21, Math.PI, 0); x.lineTo(53, 43); x.lineTo(11, 43); x.closePath(); x.fillStyle = grad(x, 11, 15, 53, 43, col, 1.35, 0.6); x.fill(); x.strokeStyle = shade(col, 0.5); x.lineWidth = 1.5; x.stroke(); x.strokeStyle = shade(col, 0.72); x.lineWidth = 2.4; x.beginPath(); x.moveTo(13, 33); x.lineTo(13, 44); x.moveTo(51, 33); x.lineTo(51, 44); x.stroke(); rr(x, 28, 40, 8, 8, 1, shade(col, 0.8)); x.fillStyle = shade(col, 2); x.fillRect(30, 22, 4, 6); },
    // Hard hat: smooth yellow glossy dome with a centre ridge and a short front peak.
    hardhat: (x, c) => { const col = c || '#e8b418'; x.fillStyle = grad(x, 12, 14, 52, 40, col, 1.4, 0.62); x.beginPath(); x.moveTo(11, 40); x.quadraticCurveTo(11, 13, 32, 13); x.quadraticCurveTo(53, 13, 53, 40); x.closePath(); x.fill(); x.strokeStyle = shade(col, 0.62); x.lineWidth = 1.6; x.stroke(); x.strokeStyle = shade(col, 1.35); x.lineWidth = 2.2; x.beginPath(); x.moveTo(32, 14); x.quadraticCurveTo(33, 26, 32, 39); x.stroke(); x.fillStyle = shade(col, 0.7); rr(x, 9, 39, 46, 5, 2, shade(col, 0.72)); x.fillStyle = shade(col, 1.5); x.fillRect(50, 36, 10, 4); x.fillStyle = 'rgba(255,255,255,0.28)'; x.beginPath(); x.ellipse(23, 25, 4, 2.5, -0.5, 0, 7); x.fill(); },
    miltop: (x, c) => { const col = c || '#6b7048'; poly(x, [[19, 13], [45, 13], [57, 26], [51, 36], [45, 30], [45, 54], [19, 54], [19, 30], [13, 36], [7, 26]], grad(x, 7, 13, 57, 54, col, 1.3, 0.6)); x.fillStyle = shade(col, 0.66); [[22, 20, 7, 6], [34, 18, 6, 5], [40, 28, 6, 6], [20, 36, 8, 5], [28, 44, 6, 6]].forEach(p => x.fillRect(p[0], p[1], p[2], p[3])); x.fillStyle = shade(col, 1.4); [[30, 22, 6, 5], [22, 30, 5, 5], [38, 40, 6, 4]].forEach(p => x.fillRect(p[0], p[1], p[2], p[3])); rr(x, 21, 38, 9, 8, 1, shade(col, 0.7)); rr(x, 37, 38, 9, 8, 1, shade(col, 0.7)); poly(x, [[26, 10], [32, 18], [38, 10], [34, 8], [30, 8]], shade(col, 0.75)); },
    milpants: (x, c) => { const col = c || '#6b7048'; poly(x, [[16, 16], [48, 16], [50, 28], [46, 54], [35, 54], [32, 30], [29, 54], [18, 54], [14, 28]], grad(x, 14, 16, 50, 54, col, 1.3, 0.6)); x.fillStyle = shade(col, 0.65); x.fillRect(16, 16, 32, 5); [[19, 24, 7, 6], [37, 22, 6, 6], [21, 38, 6, 5], [39, 41, 6, 5]].forEach(p => x.fillRect(p[0], p[1], p[2], p[3])); x.fillStyle = shade(col, 1.4); [[28, 26, 5, 5], [31, 38, 6, 5], [24, 45, 5, 5]].forEach(p => x.fillRect(p[0], p[1], p[2], p[3])); rr(x, 7, 28, 11, 13, 2, shade(col, 0.78)); rr(x, 46, 28, 11, 13, 2, shade(col, 0.78)); rr(x, 18, 43, 12, 9, 2, shade(col, 0.7)); rr(x, 34, 43, 12, 9, 2, shade(col, 0.7)); },
    milboots: (x, c) => { const col = c || '#7a6246'; poly(x, [[18, 10], [34, 10], [34, 36], [54, 41], [56, 50], [12, 50], [14, 36]], grad(x, 12, 10, 56, 50, col, 1.4, 0.55)); rr(x, 18, 10, 16, 6, 2, shade(col, 0.7)); x.fillStyle = '#1b1712'; x.fillRect(12, 46, 44, 6); x.strokeStyle = shade(col, 2.4); x.lineWidth = 1.6; for (let i = 0; i < 4; i++) { x.beginPath(); x.moveTo(22, 19 + i * 6); x.lineTo(30, 19 + i * 6); x.stroke(); } },
    milvest: (x, c) => { const col = c || '#4b5136'; poly(x, [[17, 9], [29, 13], [35, 13], [47, 9], [53, 22], [48, 55], [16, 55], [11, 22]], grad(x, 11, 9, 53, 55, col, 1.4, 0.55)); rr(x, 21, 16, 22, 29, 3, shade(col, 0.7)); x.strokeStyle = shade(col, 2.3); x.lineWidth = 1.8; for (let i = 0; i < 3; i++) { x.beginPath(); x.moveTo(18, 24 + i * 8); x.lineTo(46, 24 + i * 8); x.stroke(); } x.fillStyle = '#968056'; [[14, 27, 9, 8], [41, 27, 9, 8], [15, 40, 9, 8], [40, 40, 9, 8]].forEach(p => x.fillRect(p[0], p[1], p[2], p[3])); x.fillStyle = '#d8c060'; x.fillRect(27, 21, 10, 4); },
    fannypack: (x, c) => { const col = c || '#4a4a52'; rr(x, 8, 24, 48, 22, 10, grad(x, 8, 24, 56, 46, col, 1.3, 0.6)); x.strokeStyle = shade(col, 1.9); x.lineWidth = 2; x.beginPath(); x.moveTo(12, 30); x.lineTo(52, 30); x.stroke(); },
    plank_bundle: (x, c) => { for (let i = 0; i < 4; i++) poly(x, [[8, 22 + i * 8], [56, 14 + i * 8], [56, 20 + i * 8], [8, 28 + i * 8]], grad(x, 8, 0, 56, 0, '#b88852', 1.2 - i * 0.08, 0.7)); },
    // Workbench: thick plank tabletop on four legs with a vice clamped to one
    // end and a hammer lying on the top, so it reads as a workbench at a glance, not a crate.
    bbench: (x, c) => {
      const wood = c || '#a87848';
      x.fillStyle = shade(wood, 0.62); x.fillRect(10, 26, 7, 31); x.fillRect(47, 26, 7, 31);
      rr(x, 13, 41, 38, 7, 2, shade(wood, 0.8));
      rr(x, 5, 15, 54, 11, 3, grad(x, 5, 15, 59, 26, wood, 1.4, 0.72));
      x.fillStyle = shade(wood, 1.6); x.fillRect(7, 16, 50, 2);
      x.strokeStyle = 'rgba(50,28,10,0.4)'; x.lineWidth = 1;
      x.beginPath(); x.moveTo(9, 21); x.lineTo(55, 21); x.stroke();
      rr(x, 47, 6, 13, 10, 2, '#565c64');
      x.fillStyle = '#7c848e'; x.fillRect(49, 8, 9, 3);
      x.fillStyle = '#c04040'; x.fillRect(55, 11, 4, 6);
      capsule(x, 12, 12, 26, 9, 3, '#946a3c');
      poly(x, [[24, 4], [33, 6], [32, 12], [23, 10]], '#8a9098');
    },
    // Admin-only Santa outfit: red fur-trimmed coat, trousers, black fur-cuffed boots,
    // drooping hat with pom-pom, and a bulging toy sack.
    santahat: (x, c) => {
      const white = '#f2f0e8';
      x.fillStyle = grad(x, 12, 8, 52, 46, c || '#c83028', 1.15, 0.6);
      x.beginPath(); x.moveTo(10, 44); x.quadraticCurveTo(16, 20, 32, 8);
      x.quadraticCurveTo(46, 20, 54, 44); x.closePath(); x.fill();
      x.strokeStyle = 'rgba(0,0,0,0.5)'; x.lineWidth = 1.5; x.stroke();
      x.strokeStyle = white; x.lineWidth = 7; x.lineCap = 'round';
      x.beginPath(); x.moveTo(10, 45); x.quadraticCurveTo(32, 53, 54, 45); x.stroke();
      circ(x, 32, 8, 6, white);
    },
    santacoat: (x, c) => {
      const col = c || '#c83028', white = '#f2f0e8';
      poly(x, [[18, 12], [46, 12], [58, 26], [52, 36], [46, 30], [46, 54], [18, 54], [18, 30], [12, 36], [6, 26]],
        grad(x, 6, 12, 58, 54, col, 1.2, 0.6));
      rr(x, 20, 10, 24, 7, 3, white); // fur collar
      x.fillStyle = white; x.fillRect(29, 17, 6, 37); // front fur trim
      x.fillStyle = '#202024'; x.fillRect(19, 34, 26, 5); // black belt
      rr(x, 29, 33, 6, 7, 1, '#d8b446'); // gold buckle
      x.fillStyle = white; x.fillRect(18, 51, 28, 4); // fur hem
    },
    santapants: (x, c) => {
      const col = c || '#c83028';
      poly(x, [[18, 12], [46, 12], [48, 54], [34, 54], [32, 32], [30, 54], [16, 54]],
        grad(x, 16, 12, 48, 54, col, 1.2, 0.6));
      x.fillStyle = 'rgba(0,0,0,0.25)'; x.fillRect(18, 12, 28, 4);
    },
    santaboots: (x, c) => {
      rr(x, 12, 16, 18, 32, 4, '#242428'); rr(x, 34, 16, 18, 32, 4, '#242428');
      rr(x, 10, 42, 22, 12, 4, '#1a1a1e'); rr(x, 32, 42, 22, 12, 4, '#1a1a1e');
      rr(x, 11, 14, 20, 8, 3, '#f2f0e8'); rr(x, 33, 14, 20, 8, 3, '#f2f0e8');
      x.fillStyle = '#101014'; x.fillRect(10, 52, 22, 2); x.fillRect(32, 52, 22, 2);
    },
    santasack: (x, c) => {
      const col = c || '#b82c24', white = '#f2f0e8';
      x.fillStyle = grad(x, 10, 20, 54, 56, col, 1.2, 0.55);
      x.beginPath(); x.moveTo(24, 20); x.quadraticCurveTo(4, 34, 12, 52);
      x.quadraticCurveTo(32, 62, 52, 52); x.quadraticCurveTo(60, 34, 40, 20);
      x.closePath(); x.fill();
      x.strokeStyle = 'rgba(0,0,0,0.5)'; x.lineWidth = 1.5; x.stroke();
      x.strokeStyle = '#d8b446'; x.lineWidth = 3;
      x.beginPath(); x.moveTo(24, 21); x.quadraticCurveTo(32, 25, 40, 21); x.stroke();
      rr(x, 24, 14, 16, 8, 3, white); // fur tie
      x.strokeStyle = 'rgba(0,0,0,0.18)'; x.lineWidth = 2;
      x.beginPath(); x.moveTo(18, 36); x.quadraticCurveTo(32, 44, 46, 36); x.stroke();
    }
  };

  Icons.get = function (id, tint) {
    const key = tint ? id + '|' + tint : id;
    let c = cache[key]; if (c) return c;
    const def = DSZ.ITEMS[id]; const [cv, x] = U.canvas2d(64, 64);
    x.lineJoin = 'round'; x.lineCap = 'round';
    const f = draw[id];
    if (f) {
      const col = tint || (def ? def.col : '#aaa');
      if (id === 'jacket' || id === 'leather' || id === 'hoodie') {
        for (const side of [-1, 1]) {
          x.save(); x.translate(32, 0); x.scale(side, 1);
          poly(x, [[15,19],[25,26],[28,47],[19,49],[14,30]], grad(x, 26, 26, 18, 46, col, 1.24, .64));
          rr(x, 19, 46, 9, 5, 1, shade(col, .56));
          x.restore();
        }
      }
      f(x, col);
      if (id === 'leather' || id === 'jacket') {
        for (const s of [-1,1]) {
          poly(x, [[32+s*7,9],[32+s*12,15],[32+s*5,22],[32,19]], shade(col,1.35));
          circ(x, 32+s*7, 16, 1, '#c6b999');
          capsule(x, 32+s*10, 39, 32+s*6, 44, 1.2, '#c6b999');
        }
      } else if (id === 'cap') {
        rr(x, 32, 25, 10, 8, 2, '#e8d9af');
        capsule(x, 35, 29, 39, 29, 1.5, '#a7462b');
        circ(x, 29, 20, 2, shade(col,1.45));
      } else if (id === 'beanie') {
        rr(x, 36, 34, 9, 9, 1, '#c69356');
        capsule(x, 38, 38, 43, 38, 1.3, '#513527');
      } else if (id === 'buckethat') {
        for (const px of [23,41]) circ(x, px, 28, 1.8, '#c1ab79');
      } else if (id === 'tshirt') {
        poly(x, [[34,25],[42,25],[42,33],[38,35],[34,33]], shade(col,.75));
        capsule(x, 35, 26, 41, 26, 1, shade(col,1.12));
      }
    }
    else {
      // generic crate-ish fallback by colour
      rr(x, 12, 14, 40, 40, 6, grad(x, 12, 14, 52, 54, def ? def.col : '#888', 1.3, 0.6));
      x.fillStyle = 'rgba(255,255,255,0.7)'; x.font = 'bold 20px Rajdhani, sans-serif'; x.textAlign = 'center'; x.fillText((def ? def.name : id)[0], 32, 42);
    }
    cache[key] = cv; return cv;
  };
})();

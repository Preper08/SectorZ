// Christmas title illustration. Paint once at pixel-art resolution; CSS moves the snow.
(() => {
  const canvas = document.getElementById('winter');
  let c = canvas.getContext('2d');
  c.translate(-385, -68);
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
  function disk(x, y, r, color) {
    for (let i = -r; i <= r; i++) {
      const w = Math.round(Math.sqrt(r * r - i * i));
      rect(x - w, y + i, 2 * w + 1, 1, color);
    }
  }
  function sparkle(x, y, r) {
    for (let i = -r; i <= r; i++) {
      const w = Math.floor(r / (Math.abs(i) + 1));
      rect(x - w, y + i, w * 2 + 1, 1, '#fffacb');
    }
  }
  function pine(x, base, height) {
    const top = base - height;
    rect(x - height * .023, top, height * .046, height, '#172035');
    for (let j = 0; j < 8; j++) {
      const y = top + height * (.08 + .108 * j), w = height * (.035 + .029 * j);
      for (let i = -Math.ceil(w); i <= w; i++) {
        const d = Math.abs(i / w);
        const b = y + height * (.09 * d + rand() * .035 + .015 * Math.sin(i));
        rect(x + i, b - height * .094, 1, height * (.1 + rand() * .035), '#07182c');
        rect(x + i, b - height * .105, 1, height * .08, '#104039');
        rect(x + i, b - height * .108, 1, height * (.016 + rand() * .026), i < 0 ? '#739bc0' : '#405a81');
        if (rand() > .35) rect(x + i, b - height * .107, 1, height * .012, i < 0 ? '#c1e3f5' : '#7b9dbc');
      }
    }
  }
  const bulbs = ['#ff453d', '#ffbc38', '#28efad', '#ff7438', '#81c5ff'];
  function bulb(x, y, i) {
    const color = bulbs[i % bulbs.length];
    glow(x, y, 7, color + 'b0'); disk(x, y, 1, color); rect(x, y, 1, 1, '#fff7bc');
  }
  // Small snowdrift under the presents and boots.
  for (const [x, y, w, h] of [[482, 262, 56, 10], [445, 271, 50, 8], [421, 275, 32, 6]]) {
    for (let i = -h; i <= h; i++) {
      const span = w * Math.sqrt(1 - (i / h) ** 2);
      rect(x - span, y + i, span * 2, 1, i < 2 ? '#c1e0f6' : '#7090b7');
    }
  }
  // Tree with draped lights, ornaments and wrapped parcels.
  pine(485, 260, 157);
  for (let j = 0; j < 7; j++) {
    const w = 5 + j * 4.7;
    for (let i = 0; i <= j + 2; i++) {
      const t = i / (j + 2);
      const x = 485 + w * (2 * t - 1), y = 121 + j * 18 + Math.sin(t * Math.PI) * 5 + (t - .5) * 7;
      if (i % 2) { disk(x, y + 6, 2, j % 2 ? '#f34a43' : '#ffae30'); rect(x - 1, y + 5, 1, 1, '#ffefaf'); }
      bulb(x, y, j * 2 + i);
    }
  }
  glow(485, 100, 30, '#ff9d26a0'); glow(485, 100, 13, '#ffca4a'); sparkle(485, 100, 10);
  for (const [x, y, w, color] of [[456, 258, 16, '#ae2531'], [491, 261, 20, '#a22c45'], [478, 265, 13, '#177268'], [510, 264, 10, '#3655a2']]) {
    rect(x, y - w, w, w, color); rect(x - 1, y - w, w + 2, 3, '#ff7350');
    rect(x + w / 2 - 1, y - w, 3, w, '#ffcd64'); rect(x, y - w / 2, w, 2, '#ffcd64');
  }
  // Santa survivor with his sack.
  const palette = { k: '#100f21', r: '#ae2335', R: '#f54b41', w: '#e8f2f4', b: '#9ab3cd', s: '#6e392d', S: '#be7042', g: '#f8bf56' };
  const sprite = [
    '      RRRr', '     RRRRrrr', '    RRRRrr rr', '    wwwwwwb ww', '   wwwwbbbb ww',
    '    gskssk', '   wwwwskb  SS', '    wwwwbb SSs', '    wwRRrSSSsss', '   RRwRrSSSSssss',
    '   RRRrrSSSSSsss', '  RRrrkrSSSSSssss', '  RRrrkrSSSSSssss', '  wwbRrrSSSSssss',
    '  kkRkkkssssssss', '   kRRRrrssssss', '   RRRRrrrrrb', '   wwwwwbbbb', '    rrr  rrr',
    '    rrr  rrr', '    kk   kkk', '   kkk   kkk', '  kkkk  kkkk'
  ];
  for (let i = 0; i < 14; i++) rect(405 + rand() * 17, 274 + rand() * 4, 32, 2, '#16254680');
  sprite.forEach((row, y) => [...row].forEach((key, x) => {
    if (palette[key]) rect(401 + x * 3, 206 + y * 3, 3, 3, palette[key]);
  }));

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

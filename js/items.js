/* Dead SectorZ — item definitions, loot tables, crafting recipes, build catalogue */
(function () {
  'use strict';
  const DSZ = window.DSZ, U = DSZ.U, O = DSZ.O;

  // type: tool|melee|gun|ammo|food|drink|med|mat|clothes|misc|bag|light|fuel
  const I = DSZ.ITEMS = {};
  function it(id, name, type, o) { I[id] = Object.assign({ id, name, type, w: 1, h: 1, stack: 1, icon: id, desc: '', col: '#aaa' }, o); }


  // ---- melee
  it('fists', 'Fists', 'melee', { dmg: 8, range: 1.0, rate: 0.45, stam: 4, noise: 4, hidden: true, snd: 'swingFists' });
  it('bat', 'Baseball Bat', 'melee', { w: 1, h: 2, dmg: 26, range: 1.5, rate: 0.62, stam: 9, noise: 7, dur: 60, snd: 'swingBat', desc: 'Solid wood. Reliable.', col: '#b08848' });
  it('crowbar', 'Crowbar', 'melee', { w: 1, h: 2, dmg: 22, range: 1.4, rate: 0.5, stam: 7, noise: 7, dur: 90, pry: true, snd: 'swingCrowbar', desc: 'Great for opening locked doors.', col: '#7a8088' });
  it('knife', 'Kitchen Knife', 'melee', { w: 1, h: 2, dmg: 14, range: 1.1, rate: 0.32, stam: 3, noise: 2, dur: 45, snd: 'swingKnife', desc: 'Fast and quiet.', col: '#c4c8cc' });
  it('machete', 'Machete', 'melee', { w: 1, h: 2, dmg: 34, range: 1.6, rate: 0.55, stam: 8, noise: 4, dur: 80, snd: 'swingMachete', desc: 'Cuts through the dead.', col: '#9aa0a4' });
  it('axe', 'Fire Axe', 'melee', { w: 2, h: 3, dmg: 48, range: 1.5, rate: 0.85, stam: 14, noise: 8, dur: 100, chop: true, pry: true, snd: 'swingAxe', desc: 'Heavy. Chops wood and skulls.', col: '#c43c30' });
  it('pipe', 'Lead Pipe', 'melee', { w: 1, h: 2, dmg: 24, range: 1.4, rate: 0.6, stam: 9, noise: 8, dur: 120, snd: 'swingPipe', desc: 'Heavy and dependable.', col: '#7c828a' });
  it('hammer', 'Hammer', 'melee', { w: 1, h: 2, dmg: 16, range: 1.1, rate: 0.45, stam: 5, noise: 6, dur: 100, tool: true, desc: 'Needed to build.', col: '#946a3c' });
  it('spear', 'Wooden Spear', 'melee', { w: 1, h: 3, dmg: 30, range: 2.0, rate: 0.7, stam: 8, noise: 3, dur: 40, snd: 'swingSpear', desc: 'Long reach.', col: '#a07c48' });
  // ---- guns
  it('pistol', '9mm Pistol', 'gun', { w: 2, h: 2, dmg: 28, range: 18, rate: 0.28, mag: 12, ammo: 'ammo9', spread: 0.05, noise: 22, snd: 'gun_pistol', dur: 150, reload: 1.4, desc: 'Standard sidearm.', col: '#444' });
  it('shotgun', 'Pump Shotgun', 'gun', { w: 4, h: 2, dmg: 14, pellets: 8, range: 11, rate: 0.9, mag: 6, ammo: 'shell', spread: 0.2, noise: 32, snd: 'gun_shotgun', dur: 150, reload: 2.2, desc: 'Devastating up close.', col: '#5a3c22' });
  it('rifle', 'Hunting Rifle', 'gun', { w: 5, h: 2, dmg: 70, range: 30, rate: 0.95, mag: 5, ammo: 'ammo762', spread: 0.015, noise: 36, snd: 'gun_rifle', dur: 200, reload: 2.4, pierce: 2, desc: 'Accurate and powerful.', col: '#4c3820' });
  it('smg', 'SMG', 'gun', { w: 3, h: 2, dmg: 18, range: 16, rate: 0.085, mag: 30, ammo: 'ammo9', spread: 0.1, noise: 24, snd: 'gun_smg', auto: true, dur: 120, reload: 1.8, desc: 'High rate of fire.', col: '#333' });
  // Military-only assault rifle: between the SMG and the hunting rifle. More accurate and
  // longer-ranged than an SMG, far faster than a bolt-action, but rarer ammo and no piercing.
  it('arifle', 'Assault Rifle', 'gun', { w: 4, h: 2, dmg: 32, range: 24, rate: 0.14, mag: 30, ammo: 'ammo556', spread: 0.05, noise: 28, snd: 'gun_arifle', auto: true, dur: 220, reload: 2.1, desc: 'Military-issue rifle. Fast, accurate, fed by 5.56 magazines.', col: '#3a4035' });
  // ---- ammo
  it('ammo9', '9mm Rounds', 'ammo', { stack: 40, col: '#c8a040', desc: 'Pistol / SMG ammunition.' });
  it('shell', 'Shotgun Shells', 'ammo', { stack: 20, col: '#c44030', desc: '12 gauge.' });
  it('ammo762', '7.62 Rounds', 'ammo', { stack: 20, col: '#a08038', desc: 'Rifle ammunition.' });
  it('ammo556', '5.56 Rounds', 'ammo', { stack: 30, col: '#b8a048', desc: 'Assault rifle ammunition. Found at the Military Base.' });
  // ---- food / drink
  it('beans', 'Canned Beans', 'food', { food: 28, water: -2, stack: 1, col: '#c8742c', desc: 'Still good.', eatSnd: 'eat' });
  it('soup', 'Canned Soup', 'food', { food: 22, water: 6, col: '#c43c2c' });
  it('bread', 'Stale Bread', 'food', { food: 18, water: -4, w: 2, h: 1, col: '#c8a060', rot: true });
  it('chips', 'Chips', 'food', { food: 12, water: -3, col: '#e0c040', rot: false });
  it('cereal', 'Cereal Box', 'food', { food: 24, water: -4, w: 1, h: 2, col: '#e8a030' });
  it('candy', 'Candy Bar', 'food', { food: 10, water: 0, col: '#8a4a2a', heal: 1 });
  it('apple', 'Apple', 'food', { food: 8, water: 6, col: '#c43030', rot: true });
  it('meat', 'Raw Meat', 'food', { food: 20, water: 0, sick: 18, col: '#b0403c', rot: true, cook: 'cooked' });
  it('cooked', 'Cooked Meat', 'food', { food: 42, water: 0, col: '#8c4a30', rot: true });
  it('mre', 'Military Ration', 'food', { food: 55, water: 8, w: 2, h: 1, col: '#5a6a3c', desc: 'Calorie dense.' });
  it('water', 'Water Bottle', 'drink', { water: 40, col: '#4a9ac8', dur: 1, desc: 'Clean water.', drinkSnd: 'drink', empty: 'bottle' });
  it('dirtywater', 'Dirty Water', 'drink', { water: 40, sick: 16, col: '#8a8a50', desc: 'Boil it first.', empty: 'bottle' });
  it('soda', 'Soda Can', 'drink', { water: 18, food: 4, col: '#c82838', empty: null });
  it('bottle', 'Empty Bottle', 'misc', { col: '#9ac0d0', desc: 'Fill at a rain collector.' });
  it('juice', 'Juice Box', 'drink', { water: 24, food: 8, col: '#e0883c' });
  // ---- medical
  it('bandage', 'Bandage', 'med', { bleed: true, heal: 6, stack: 8, col: '#e8e4d8', desc: 'Stops bleeding.', snd: 'bandage' });
  it('rags', 'Rags', 'mat', { stack: 8, col: '#a08c70', desc: 'Crafting material.' });
  it('painkillers', 'Painkillers', 'med', { heal: 0, pain: 40, col: '#e8e8f0' });
  it('medkit', 'First Aid Kit', 'med', { w: 2, h: 2, heal: 60, bleed: true, col: '#d83a3a', desc: 'Restores health.', snd: 'bandage' });
  it('fireextinguisher', 'Fire Extinguisher', 'med', { col: '#4a6a8c', desc: 'puts out fires.' });
  it('antibiotics', 'Antibiotics', 'med', { cure: true, col: '#4a8ac8', desc: 'Cures infection.' });
  it('splint', 'Splint', 'med', { fix: true, w: 1, h: 2, col: '#b89460', desc: 'Fixes a broken leg.' });
  // ---- materials
  it('wood', 'Wood Plank', 'mat', { w: 1, h: 3, stack: 6, col: '#a8794a', desc: 'Building material.' });
  it('log', 'Log', 'mat', { w: 2, h: 2, stack: 4, col: '#7a5230', fuel: 90 });
  it('stick', 'Stick', 'mat', { stack: 10, col: '#8a6a3c', fuel: 20 });
  it('nails', 'Nails', 'mat', { stack: 30, col: '#9a9a9a' });
  it('scrap', 'Scrap Metal', 'mat', { stack: 12, col: '#8a8f96' });
  it('metalplate', 'Metal Plate', 'mat', { w: 2, h: 2, stack: 4, col: '#7a828c' });
  it('tape', 'Duct Tape', 'mat', { stack: 3, col: '#8a8a90', desc: 'Fixes everything.' });
  it('cloth', 'Cloth', 'mat', { stack: 8, col: '#b0a890' });
  it('wire', 'Wire', 'mat', { stack: 6, col: '#c08040' });
  it('cement', 'Cement Mix', 'mat', { w: 2, h: 2, stack: 2, col: '#8a8a86' });
  it('battery', 'Battery', 'mat', { stack: 3, col: '#3ca048', desc: 'Powers flashlights.' });
  it('gascan', 'Gas Can', 'fuel', { w: 2, h: 2, fuel: 100, maxfuel: 100, col: '#c4382c', desc: 'Fuel for cars and fires.' });
  it('lighter', 'Lighter', 'tool', { col: '#d8a830', desc: 'Starts fires.' });
  it('matches', 'Matches', 'tool', { col: '#c04a30' });
  it('rope', 'Rope', 'mat', { stack: 2, w: 1, h: 2, col: '#b8a070' });
  it('sheetmetal', 'Sheet Metal', 'mat', { w: 2, h: 3, stack: 3, col: '#707880' });
  it('plank_bundle', 'Plank Bundle', 'mat', { w: 2, h: 3, col: '#a8794a' });
  it('fusebox', 'Fuse', 'mat', { col: '#c8c040' });
  it('repairkit', 'Repair Kit', 'misc', { w: 2, h: 2, col: '#c8a040', desc: 'Restores vehicle hull. Press K near a damaged car.' });
  it('chemicals', 'Chemicals', 'mat', { col: '#6ac84a' });
  it('sparkplug', 'Spark Plug', 'mat', { col: '#d0d0d0' });
  it('tire', 'Tire', 'mat', { w: 2, h: 2, col: '#222' });
  // ---- tools / light
  it('flashlight', 'Flashlight', 'light', { w: 1, h: 2, col: '#d8c040', cone: 0.62, range: 17, bat: 100, desc: 'Equip to light the dark. Uses batteries.' });
  it('torch', 'Torch', 'light', { w: 1, h: 3, col: '#c86a28', cone: 6.28, range: 9, burn: 300, desc: 'Burns for a while.' });
  it('lantern', 'Oil Lantern', 'light', { w: 1, h: 2, col: '#d89038', cone: 6.28, range: 11, burn: 800 });
  it('map', 'Town Map', 'tool', { col: '#c4b48a', desc: 'Press M to open.' });
  it('radio', 'Radio', 'misc', { w: 2, h: 1, col: '#555' });
  // ---- clothing / bags
  // upper body (BODY slot): only ONE at a time; a VEST is a separate slot worn over it.
  // Two sizes and two pocket counts, so the whole group reads as one ladder:
  //
  //   size      items                                  cells  pockets
  //   1x1       t-shirt                                  1      none
  //   2x2       flannel, sweater, hoodie, leather,
  //             rain coat, jacket                        4      2, 2, 4, 4, 4, 6
  //   2x3       padded jacket                            6      6
  //   3x2       winter coat                              6      8
  //
  // Anything worn on the torso is two tiles wide, because it covers the whole chest - a
  // one-wide garment was the odd one out in the bag. Pockets grow with bulk: a light shirt
  // has two chest pockets, a jacket has roomy sides, and only the big coats reach six or
  // eight. The padded jacket is the single 2x3 exception: it is armour, so it is tall rather
  // than wide, and its six pockets are not the reason to wear it.
  // storage (cols/rows) is the item's own pocket grid.
  it('tshirt', 'T-shirt', 'clothes', { slot: 'body', def: 0, col: '#e8e8e8', desc: 'Plain and worn. No pockets.' });
  it('flannel', 'Flannel Shirt', 'clothes', { w: 2, h: 2, slot: 'body', def: 3, warm: 9, cols: 2, rows: 1, col: '#9c3a34', desc: 'Light work shirt. Two chest pockets.' });
  it('sweater', 'Wool Sweater', 'clothes', { w: 2, h: 2, slot: 'body', def: 2, warm: 18, cols: 2, rows: 1, col: '#b8862e', desc: 'Very warm. Two loose pockets.' });
  it('hoodie', 'Hoodie', 'clothes', { w: 2, h: 2, slot: 'body', def: 5, warm: 14, cols: 2, rows: 2, col: '#6a4a4a', desc: 'One big kangaroo pocket and two sides.' });
  it('leather', 'Leather Jacket', 'clothes', { w: 2, h: 2, slot: 'body', def: 12, warm: 6, cols: 2, rows: 2, col: '#3e2e26', desc: 'Tough hide. Four zip pockets.' });
  // The slicker is the only garment with real rain cover: `rain` is the fraction of the
  // wetting rate it blocks, so it holds its warmth in a storm where ordinary cloth soaks.
  it('raincoat', 'Rain Coat', 'clothes', { w: 2, h: 2, slot: 'body', def: 4, warm: 8, rain: 0.8, cols: 2, rows: 2, col: '#c8a828', desc: 'Oilskin slicker. Keeps the rain off.' });
  it('jacket', 'Jacket', 'clothes', { w: 2, h: 2, slot: 'body', def: 8, warm: 10, cols: 3, rows: 2, col: '#4a5a6a', desc: 'Roomy side pockets.' });
  it('padded', 'Padded Jacket', 'clothes', { w: 2, h: 3, slot: 'body', def: 16, warm: 5, cols: 3, rows: 2, col: '#38414e', desc: 'Quilted padding throughout. Roomy pockets. Warm.' });
  it('wintercoat', 'Winter Coat', 'clothes', { w: 3, h: 2, slot: 'body', def: 5, warm: 26, cols: 4, rows: 2, col: '#a5602c', desc: 'Warmest coat. Huge pockets.' });
  // police uniform shirt: same torso footprint as other shirts, but a third chest pocket for the
  // radio. Tougher than a jacket, well below a leather or padded coat; navy like the riot helmet.
  it('policeshirt', 'Police Shirt', 'clothes', { w: 2, h: 2, slot: 'body', def: 9, warm: 9, cols: 3, rows: 1, col: '#203154', desc: 'Navy duty shirt. Badge, radio pocket and shoulder tabs.' });
  // Hospital staff uniform: a surgical green lab coat and matching scrub trousers. Same bag
  // footprint as an ordinary shirt and trousers, with roomy instrument pockets on the coat.
  it('surgicalcoat', 'Lab Coat', 'clothes', { w: 2, h: 2, slot: 'body', def: 7, warm: 8, cols: 3, rows: 2, col: '#3aaf9c', desc: 'Surgical green hospital coat. Roomy instrument pockets.' });
  // vest slot: worn over the BODY clothing, drawn as an overlay layer; more pockets than any body item.
  // Display name only - the id 'vest' is also the equipment slot, so saves stay compatible.
  it('vest', 'Ballistic Vest', 'clothes', { w: 2, h: 2, slot: 'vest', def: 38, warm: 4, cols: 4, rows: 3, col: '#2c3852', desc: 'Reduces bite damage. Many pouches.' });
  it('helmet', 'Riot Helmet', 'clothes', { w: 2, h: 2, slot: 'head', def: 20, warm: 3, col: '#203154' });
  it('cap', 'Cap', 'clothes', { slot: 'head', def: 2, warm: 3, col: '#2a3a5a', desc: 'Classic six-panel cap with a visor. Barely protects.' });
  it('beanie', 'Beanie', 'clothes', { slot: 'head', def: 1, warm: 12, col: '#7a4a4a', desc: 'Knitted wool hat. Warmer than a cap, but minimal protection.' });
  it('buckethat', 'Bucket Hat', 'clothes', { slot: 'head', def: 1, warm: 6, col: '#6a6a52', desc: 'Soft cotton hat with a drooping all-round brim. Keeps the sun and rain off.' });
  // The hospital staff cap: no visor, soft cloth gathered at the back. Matches the lab coat
  // and scrub pants, and is the same headpiece the infected ward staff wear.
  it('surgicalcap', 'Surgical Cap', 'clothes', { slot: 'head', def: 2, warm: 4, col: '#3aaf9c', desc: 'Surgical green scrub cap. No visor.' });
  // Construction hard hat: a glossy yellow safety helmet. Modest protection, but a proper
  // head slot item - the same piece the infected warehouse workers still wear.
  it('hardhat', 'Hard Hat', 'clothes', { slot: 'head', def: 12, warm: 2, col: '#e8b418', desc: 'Yellow safety helmet. Light protection from falling debris.' });
  // legs (LEGS slot): pocket capacity differs per item (cols/rows like bags).
  // The ladder follows how much cloth and how many seams an item has, from nothing but a
  // waistband up to proper cargo trousers: 2, 3, 4, 5, 6. Leg length alone is not the whole
  // story - a tracksuit has no rear pockets and only one side seam - but it must never hold
  // less than a pair of shorts, which is what it used to do at a single cell.
  //
  // Protection follows coverage and material, not pocket count. It used to be 0/0/1/1/2, which
  // made the whole slot pointless: a tracksuit defended exactly as well as bare shins, and
  // jeans as well as thin trousers. Legs now reach the same ceiling as footwear (6) and stay
  // well below the torso, because a bite that lands on the leg goes through one layer of cloth,
  // while the chest has the body clothing plus the vest on top.
  //   shorts     0  bare shins, cloth covers only the thigh
  //   tracksuit  2  thin synthetic, full length - stops scrapes, barely stops teeth
  //   trousers   3  woven cloth, full length
  //   jeans      5  heavy denim; the densest cloth in the game that is still ordinary clothing
  //   cargopants 6  heavy canvas plus reinforced panels
  //
  // Warmth follows coverage first and cloth weight second, so the legs finally matter at night.
  //   shorts 0 | tracksuit 3 | scrubpants 3 | prisonerpants 4 | trousers 5
  //   cargopants 6 | policepants 6 | jeans 7 | milpants 8
  // Denim insulates more than canvas, which is why jeans edge out the heavier cargo pants.
  it('shorts', 'Shorts', 'clothes', { w: 1, h: 2, slot: 'legs', def: 0, cols: 2, rows: 1, col: '#c8b48a', desc: 'Two shallow front pockets.' });
  it('tracksuit', 'Tracksuit Pants', 'clothes', { w: 2, h: 2, slot: 'legs', def: 2, warm: 3, cols: 3, rows: 1, col: '#3c5a48', desc: 'Track pants. Thin, but they cover the whole leg.' });
  it('trousers', 'Trousers', 'clothes', { w: 2, h: 2, slot: 'legs', def: 3, warm: 5, cols: 4, rows: 1, col: '#8a8f96', desc: 'Four pockets. Woven cloth, full length.' });
  it('jeans', 'Jeans', 'clothes', { w: 2, h: 2, slot: 'legs', def: 5, warm: 7, cols: 5, rows: 1, col: '#3a5a8c', desc: 'Sturdy denim. The classic five pockets.' });
  it('cargopants', 'Cargo Pants', 'clothes', { w: 2, h: 2, slot: 'legs', def: 6, warm: 6, cols: 3, rows: 2, col: '#5a6248', desc: 'Six pockets, four of them cargo. Heavy canvas.' });
  // Police trousers match the protection ceiling of cargo pants but carry more duty pockets,
  // at the cost of a taller 2x3 footprint in the bag.
  it('policepants', 'Police Pants', 'clothes', { w: 2, h: 3, slot: 'legs', def: 6, warm: 6, cols: 4, rows: 2, col: '#1c2a4a', desc: 'Navy duty trousers. Reinforced knees and eight pockets.' });
  // Prisoner uniform: a thin orange cotton jumpsuit issued to the station's holding cells.
  // Almost no protection and only modest warmth, but it covers the whole body and is the only
  // clothing in the game that marks the wearer as an inmate.
  it('prisonertop', 'Prisoner Top', 'clothes', { w: 2, h: 2, slot: 'body', def: 3, warm: 7, cols: 2, rows: 1, col: '#e4641c', desc: 'Orange prison jumpsuit top. Stencilled with an inmate number.' });
  it('prisonerpants', 'Prisoner Pants', 'clothes', { w: 2, h: 2, slot: 'legs', def: 2, warm: 4, cols: 3, rows: 1, col: '#d4551a', desc: 'Orange prison trousers. Thin cotton, no belt.' });
  it('scrubpants', 'Scrub Pants', 'clothes', { w: 2, h: 2, slot: 'legs', def: 3, warm: 3, cols: 3, rows: 1, col: '#3aaf9c', desc: 'Loose surgical green scrub trousers. Light and easy to move in.' });
  // feet (FEET slot): sneakers are quieter than boots; running shoes add a small speed bonus.
  // Warmth is a real ladder here too, ordered by how much of the foot is covered and lined:
  //   runners 1 (mesh) < sneakers 2 (canvas) < casual shoes 3 (leather)
  //   < police boots 6 (duty leather) < boots 7 (insulated work boot) < military boots 8
  it('sneakers', 'Sneakers', 'clothes', { w: 1, h: 1, slot: 'feet', def: 1, warm: 2, quiet: 2.5, col: '#8a8a8a', desc: 'Quiet steps.' });
  // Everyday leather lace-ups: quieter than boots, a little tougher than trainers. Spawns in
  // black or brown via CLOTH_TINTS, which is the same colour-way system the civilian clothes use.
  it('casualshoes', 'Casual Shoes', 'clothes', { w: 1, h: 1, slot: 'feet', def: 2, warm: 3, quiet: 2.5, col: '#2a2a2e', desc: 'Plain lace-up shoes. Black or brown.' });
  it('runners', 'Running Shoes', 'clothes', { w: 1, h: 1, slot: 'feet', def: 0, warm: 1, quiet: 3, speed: 0.08, col: '#c8c8d0', desc: 'Light. Faster running.' });
  it('boots', 'Boots', 'clothes', { w: 2, h: 2, slot: 'feet', def: 6, warm: 7, col: '#5a4028' });
  // Police duty boots match ordinary boots in footprint and protection, and are slightly quieter,
  // but their thinner sole and shaft make them a little colder - that is the trade for the step.
  it('policeboots', 'Police Boots', 'clothes', { w: 2, h: 2, slot: 'feet', def: 6, warm: 6, quiet: 3.5, col: '#141a2b', desc: 'Black duty boots. Tough, but not as quiet as trainers.' });
  // Military set - god mode only. These ids are deliberately absent from every table in LOOT:
  // they can be spawned from the admin backpack, and a future Military Area only needs to add
  // them to its own table, with no item or rendering redesign. Total armour is 91: better than
  // the police set (79) and the old maximum (86), but still under the 80% bite reduction cap.
  it('milhelmet', 'Military Combat Helmet', 'clothes', { w: 2, h: 2, slot: 'head', def: 22, warm: 4, col: '#4a5036', desc: 'High-cut helmet with side rails and an NVG mount.' });
  it('miltop', 'Military Combat Top', 'clothes', { w: 2, h: 2, slot: 'body', def: 12, warm: 10, cols: 3, rows: 2, col: '#6b7048', desc: 'Camouflage uniform with reinforced panels and six pockets.' });
  it('milpants', 'Military Combat Pants', 'clothes', { w: 2, h: 3, slot: 'legs', def: 8, warm: 8, cols: 4, rows: 2, col: '#6b7048', desc: 'Matching camo trousers. Reinforced knees, eight pockets.' });
  it('milboots', 'Military Combat Boots', 'clothes', { w: 2, h: 2, slot: 'feet', def: 7, warm: 8, quiet: 4.5, col: '#7a6246', desc: 'Coyote-brown duty boots. Tougher than police boots, but louder.' });
  it('milvest', 'Military Plate Carrier', 'clothes', { w: 2, h: 2, slot: 'vest', def: 42, warm: 3, cols: 4, rows: 3, col: '#4b5136', desc: 'Military ballistic carrier. More protection than a police vest.' });
  // God-mode-only military pack: its own 9x6 pocket grid sits between the police pack (45) and
  // the hiking pack (70), without changing either. Absent from LOOT like the rest of the set.
  it('milpack', 'Military Tactical Backpack', 'bag', { w: 2, h: 3, slot: 'bag', cols: 9, rows: 6, col: '#4a5036', desc: '++ storage · MOLLE, external pockets and a large main compartment.' });
  it('backpack', 'Backpack', 'bag', { w: 2, h: 3, slot: 'bag', cols: 8, rows: 5, col: '#5c6a46', desc: '+ storage' });
  it('bigpack', 'Hiking Pack', 'bag', { w: 3, h: 3, slot: 'bag', cols: 10, rows: 7, col: '#8a4a30', desc: '++ storage' });
  // Tactical police pack: same 2x3 footprint as the ordinary backpack, a little more room, but
  // well short of the hiking pack. The extra capacity is paid for by rarity, not by being best.
  it('policepack', 'Tactical Police Backpack', 'bag', { w: 2, h: 3, slot: 'bag', cols: 9, rows: 5, col: '#141c30', desc: '+ storage · MOLLE webbing' });
  it('fannypack', 'Fanny Pack', 'bag', { slot: 'bag', cols: 5, rows: 2, col: '#4a4a52' });
  // Admin-mode Santa outfit: absent from every LOOT table, equipped automatically when god mode
  // is switched on, and also spawnable from the admin item list. Stats match comparable winter
  // gear so the costume is cosmetic rather than a hidden power-up.
  it('santahat', 'Santa Hat', 'clothes', { slot: 'head', def: 4, warm: 6, col: '#c83028', desc: 'Red felt hat with white fur trim and a pom-pom.' });
  it('santacoat', 'Santa Coat', 'clothes', { w: 2, h: 2, slot: 'body', def: 10, warm: 14, cols: 3, rows: 2, col: '#c83028', desc: 'Red fur-trimmed winter coat with a black belt.' });
  it('santapants', 'Santa Pants', 'clothes', { w: 2, h: 2, slot: 'legs', def: 6, warm: 9, cols: 3, rows: 1, col: '#c83028', desc: 'Matching red trousers.' });
  it('santaboots', 'Santa Boots', 'clothes', { w: 2, h: 2, slot: 'feet', def: 6, warm: 8, quiet: 3, col: '#242428', desc: 'Black winter boots with white fur cuffs.' });
  it('santasack', 'Santa Sack', 'bag', { w: 2, h: 3, slot: 'bag', cols: 9, rows: 5, col: '#b82c24', desc: 'Big red toy sack slung over the back.' });
  // Optional colour ways for common civilian clothes. The chosen tint lives on the item instance,
  // never in the definition, so item ids, stats, loot tables and old saves are all unchanged.
  DSZ.CLOTH_TINTS = {
    jeans: ['#3a5a8c', '#243958', '#6485a2', '#444955'],
    trousers: ['#8a8f96', '#585356', '#776853', '#364352'],
    cargopants: ['#5a6248', '#87724d', '#474c50', '#485b53'],
    leather: ['#3e2e26', '#282831', '#804434', '#614530'],
    raincoat: ['#c8a828', '#bb582b', '#356f76', '#486540'],
    wintercoat: ['#a5602c', '#305467', '#754048', '#576450'],
    boots: ['#5a4028', '#392e2b', '#976640', '#444744'],
    sneakers: ['#8a8a8a', '#974039', '#385574', '#e3d8be', '#30323a'],
    runners: ['#c8c8d0', '#323747', '#427586', '#aa493b'],
    jacket: ['#4a5a6a', '#5a4a6a', '#6a5a4a', '#3a5a54', '#6a3a3a', '#3a4a6a'],
    hoodie: ['#6a4a4a', '#3a5a6a', '#4a6a4a', '#6a5a3a', '#5a3a5a', '#3a3a44', '#8a8a8c'],
    sweater: ['#b8862e', '#8a3a3a', '#3a5a7a', '#4a7a5a', '#6a4a7a', '#8a8a86'],
    padded: ['#38414e', '#3a4a3a', '#5a3a3a', '#4a4a5a', '#6a5a3a'],
    shorts: ['#c8b48a', '#3a4a6a', '#5a4a3a', '#4a5a4a', '#7a5a5a', '#8a8a86'],
    cap: ['#2a2a2e', '#8a8a8c', '#2a3a5a', '#8a3a3a', '#5a6242', '#b8a482'],
    beanie: ['#2a2a2e', '#8a8a8c', '#2a3a5a', '#8a3a3a', '#5a6242', '#b8a482'],
    buckethat: ['#8a7a5a', '#2a2a2e', '#3a4a6a', '#b8a482', '#6a3a3a', '#5a6242'],
    tshirt: ['#e8e8e8', '#c8cbd0', '#5a7a9a', '#9a5a5a', '#5a9a6a', '#c8a040'],
    fannypack: ['#2a2a2e', '#3a4a6a', '#5a6242', '#6a3a3a', '#8a7a5a', '#8a8a8c'],
    backpack: ['#2a2a2e', '#3a4a6a', '#5a6242', '#6a3a3a', '#8a7a5a', '#8a8a8c'],
    flannel: ['#9c3a34', '#3a5a8c', '#4a7a4a', '#8a6a2a', '#6a3a6a', '#8a8a8a'],
    tracksuit: ['#3c5a48', '#3c4a6a', '#6a3c4a', '#4a4a52', '#6a5a3c'],
    casualshoes: ['#2a2a2e', '#5a3c28']
  };
  DSZ.iconColor = (id, c) => c || I[id].col;

  // ----------------------------------------------------------------- loot tables
  // [id, weight, minQty, maxQty]
  const L = DSZ.LOOT = {
    kitchen: { n: [1, 3], t: [['beans', 8], ['soup', 7], ['bread', 5], ['chips', 4], ['cereal', 5], ['water', 5], ['soda', 5], ['knife', 4], ['matches', 3], ['lighter', 1.5], ['rags', 3], ['bottle', 3], ['juice', 3]] },
    fridge: { n: [0, 3], t: [['meat', 5], ['soda', 8], ['juice', 6], ['apple', 6], ['water', 6], ['candy', 4]] },
    bedroom: { n: [0, 2], t: [['rags', 5], ['cloth', 4], ['painkillers', 3], ['candy', 2], ['flashlight', 1.2], ['battery', 3], ['cap', 2], ['beanie', 1.5], ['buckethat', 1.2], ['sneakers', 1.5], ['casualshoes', 1.6], ['bandage', 2], ['radio', 1]] },
    clothes: { n: [1, 3], t: [['jacket', 4], ['hoodie', 4], ['flannel', 5], ['sweater', 3], ['leather', 1.8], ['raincoat', 1.6], ['wintercoat', 0.7], ['cap', 4], ['beanie', 2], ['buckethat', 2.5], ['boots', 3], ['sneakers', 3], ['casualshoes', 3], ['jeans', 5], ['trousers', 3], ['tracksuit', 2], ['cargopants', 1.5], ['policeshirt', 0.25], ['policepants', 0.25], ['cloth', 6], ['rags', 6], ['fannypack', 2], ['backpack', 1.4]] },
    living: { n: [0, 2], t: [['battery', 4], ['rags', 3], ['candy', 3], ['chips', 3], ['soda', 3], ['radio', 1], ['lighter', 2], ['tape', 1]] },
    books: { n: [0, 1], t: [['rags', 3], ['map', 2], ['matches', 3], ['candy', 1]] },
    medical: { n: [0, 3], t: [['bandage', 9], ['painkillers', 6], ['antibiotics', 2.5], ['fireextinguisher', 1], ['splint', 1.5], ['medkit', 1.2], ['rags', 3], ['surgicalcoat', 0.7], ['scrubpants', 1.2], ['surgicalcap', 0.9]] },
    hospital: { n: [1, 4], t: [['bandage', 8], ['painkillers', 6], ['antibiotics', 5], ['fireextinguisher', 2], ['medkit', 4], ['splint', 3], ['water', 3]] },
    pharmacy: { n: [1, 4], t: [['bandage', 8], ['painkillers', 8], ['antibiotics', 4], ['fireextinguisher', 2], ['medkit', 3], ['candy', 3], ['water', 3], ['splint', 1.5]] },
    ward: { n: [0, 2], t: [['bandage', 6], ['painkillers', 3], ['fireextinguisher', 1], ['rags', 3], ['splint', 1]] },
    grocery: { n: [1, 3], t: [['beans', 10], ['soup', 8], ['bread', 5], ['chips', 7], ['cereal', 6], ['water', 8], ['soda', 8], ['juice', 6], ['apple', 4], ['candy', 6], ['mre', 0.6]] },
    store: { n: [1, 3], t: [['beans', 4], ['water', 4], ['soda', 4], ['chips', 4], ['battery', 4], ['flashlight', 2], ['lighter', 2], ['tape', 3], ['rags', 3], ['backpack', 1.2], ['map', 1.5]] },
    hardware: { n: [1, 3], t: [['nails', 8], ['hammer', 3.5], ['crowbar', 3], ['wood', 5], ['scrap', 5], ['tape', 5], ['wire', 5], ['axe', 1.2], ['pipe', 3], ['battery', 3], ['flashlight', 2.5], ['gascan', 2], ['sheetmetal', 2.5], ['rope', 3], ['cement', 1.5], ['metalplate', 1.5], ['sparkplug', 1.2]] },
    clothing: { n: [1, 3], t: [['jacket', 6], ['hoodie', 6], ['flannel', 5], ['sweater', 5], ['leather', 3], ['raincoat', 3], ['padded', 1.5], ['wintercoat', 1.5], ['cap', 5], ['beanie', 3], ['buckethat', 3], ['boots', 5], ['sneakers', 4], ['casualshoes', 3], ['runners', 2.5], ['jeans', 5], ['trousers', 4], ['tracksuit', 3], ['cargopants', 2], ['policeshirt', 0.3], ['policepants', 0.3], ['policeboots', 0.2], ['cloth', 6], ['fannypack', 3], ['backpack', 3], ['bigpack', 0.8]] },
    electronics: { n: [1, 3], t: [['battery', 10], ['flashlight', 5], ['radio', 3], ['wire', 5], ['tape', 3], ['fusebox', 3]] },
    gas: { n: [1, 3], t: [['gascan', 3], ['soda', 6], ['chips', 6], ['candy', 6], ['water', 5], ['map', 3], ['battery', 3], ['lighter', 3], ['repairkit', 1.2], ['tire', 1.2], ['sparkplug', 1], ['wire', 1]] },
    guns: { n: [1, 3], t: [['pistol', 3], ['shotgun', 1.8], ['rifle', 1.2], ['ammo9', 6], ['shell', 4], ['ammo762', 3], ['knife', 3], ['machete', 2], ['vest', 0.8], ['policeshirt', 0.3], ['policepants', 0.3]] },
    police: { n: [1, 3], t: [['pistol', 4], ['ammo9', 8], ['vest', 1.5], ['flashlight', 3], ['bandage', 3], ['radio', 1], ['helmet', 1], ['policeshirt', 0.8], ['policepants', 0.8], ['policeboots', 0.8], ['policepack', 0.6], ['smg', 0.4]] },
    armory: { n: [2, 4], t: [['pistol', 3], ['shotgun', 3], ['rifle', 2], ['smg', 1.4], ['ammo9', 8], ['shell', 6], ['ammo762', 5], ['vest', 2.5], ['helmet', 2.5], ['policeshirt', 0.6], ['policepants', 0.6], ['policeboots', 0.6], ['policepack', 0.4], ['medkit', 1]] },
    // The military compound is the natural source of the camo kit. God mode still gives it for
    // free, but outside admin play these are the items that make the plate carrier worth finding.
    military: { n: [2, 4], t: [['milhelmet', 2.4], ['miltop', 2.2], ['milpants', 2.2], ['milboots', 2.2], ['milvest', 1.6], ['milpack', 1.2], ['ammo762', 5], ['ammo9', 3], ['shell', 2], ['rifle', 1.4], ['smg', 1], ['arifle', 0.45], ['ammo556', 3], ['medkit', 1.5], ['mre', 2.5], ['bandage', 2], ['tape', 2], ['flashlight', 1.5], ['fireextinguisher', 1]] },
    // A holding cell's cot: the prison-issue orange jumpsuit is the one piece of clothing a
    // player is guaranteed to be able to find inside the cell itself, not only on its dead.
    cell: { n: [1, 2], t: [['rags', 4], ['cloth', 3], ['candy', 2], ['prisonertop', 2.5], ['prisonerpants', 2.5]] },
    locker: { n: [0, 2], t: [['jacket', 3], ['flannel', 3], ['leather', 1.5], ['boots', 2], ['flashlight', 3], ['cap', 3], ['buckethat', 2], ['battery', 3], ['bandage', 2], ['crowbar', 2], ['mre', 0.8], ['water', 3], ['policepack', 0.2]] },
    office: { n: [0, 2], t: [['tape', 3], ['battery', 3], ['candy', 3], ['soda', 3], ['painkillers', 2], ['map', 1.5], ['water', 2]] },
    industrial: { n: [1, 3], t: [['scrap', 8], ['metalplate', 3], ['wire', 4], ['nails', 4], ['gascan', 3], ['pipe', 3], ['tape', 3], ['wood', 4], ['sheetmetal', 3], ['chemicals', 2], ['cement', 2], ['tire', 2], ['hardhat', 2], ['repairkit', 1], ['sparkplug', 1]] },
    tools: { n: [1, 3], t: [['hammer', 5], ['nails', 7], ['crowbar', 3], ['wire', 4], ['pipe', 3], ['axe', 1.2], ['battery', 3], ['scrap', 4], ['tape', 3]] },
    storage: { n: [1, 3], t: [['scrap', 4], ['nails', 3], ['wood', 3], ['tape', 3], ['rags', 3], ['beans', 3], ['water', 3], ['battery', 3]] },
    attic: { n: [0, 2], t: [['rags', 5], ['cloth', 5], ['wood', 3], ['rope', 2], ['tape', 2], ['nails', 2], ['lantern', 0.8], ['jacket', 1.5], ['raincoat', 1], ['wintercoat', 1], ['beanie', 1.5], ['buckethat', 1]] },
    trash: { n: [0, 2], t: [['rags', 6], ['scrap', 4], ['bottle', 5], ['soda', 3], ['cloth', 3], ['bread', 2], ['tape', 1], ['nails', 1.5]] },
    mail: { n: [0, 1], t: [['candy', 2], ['map', 1], ] },
    register: { n: [0, 1], t: [['candy', 3], ['lighter', 3], ['map', 1]] },
    church: { n: [0, 2], t: [['candy', 2], ['bread', 3], ['water', 3], ['cloth', 3], ['rags', 3], ['lantern', 1.2], ['medkit', 0.5]] },
    priest: { n: [1, 3], t: [['candy', 1], ['bread', 2], ['water', 2], ['cloth', 4], ['rags', 2], ['medkit', 1.5], ['bible', 1], ['ring', 0.5], ['cassock', 0.3]] },
    zombie: { n: [1, 2], t: [['rags', 5], ['candy', 3], ['cloth', 3], ['lighter', 1], ['bandage', 1.5], ['ammo9', 1], ['water', 1.5], ['beans', 1], ['cap', 1.5], ['beanie', 1], ['buckethat', 1], ['sneakers', 1], ['casualshoes', 1.2], ['boots', 0.8]], none: 0.42 },
    // Corpse loot by zombie type. A walker has whatever was in their pockets when they turned;
    // a runner was fleeing and dropped most of it; a brute still carries the tools and supplies
    // that made them heavy; a crawler lost nearly everything. Weights, not new items, so the
    // loot stays in the existing item set.
    // Warehouse workers still carry their safety gear and a few tools from the floor.
    zombieWorker: { n: [1, 2], t: [['hardhat', 3], ['tape', 3], ['wire', 3], ['nails', 3], ['scrap', 3], ['rags', 3], ['bandage', 1.5], ['water', 2], ['candy', 2], ['boots', 1]], none: 0.32 },
    zombieRunner: { n: [1, 1], t: [['candy', 5], ['water', 4], ['rags', 4], ['lighter', 3], ['bandage', 2], ['soda', 3], ['runners', 1.2]], none: 0.4 },
    zombieBrute: { n: [1, 3], t: [['rags', 4], ['scrap', 5], ['nails', 4], ['pipe', 4], ['tape', 3], ['beans', 3], ['bandage', 2], ['painkillers', 2], ['ammo9', 2], ['hammer', 1.5], ['wire', 3], ['machete', 0.6]], none: 0.2 },
    zombieCrawler: { n: [1, 1], t: [['rags', 6], ['cloth', 4], ['candy', 2], ['bandage', 1.5]], none: 0.45 },
    // One guaranteed roll for a body searched inside a themed building: the place they died in
    // is what they were carrying. Used at 50% so corpses still differ from the shelves.
    zombieMedical: { n: [1, 1], t: [['bandage', 6], ['painkillers', 5], ['antibiotics', 2], ['splint', 2], ['rags', 4], ['surgicalcoat', 0.8], ['scrubpants', 1]] },
    zombieGuns: { n: [1, 1], t: [['ammo9', 6], ['shell', 4], ['ammo762', 3], ['rags', 4], ] },
    zombieFood: { n: [1, 1], t: [['beans', 4], ['water', 4], ['candy', 4], ['chips', 4], ['bread', 3], ['soda', 4]] },
    zombieTools: { n: [1, 1], t: [['nails', 4], ['scrap', 4], ['tape', 3], ['wire', 3], ['crowbar', 1.5], ['hammer', 1.5], ['rags', 3]] },
    zombieClothes: { n: [1, 1], t: [['cloth', 4], ['rags', 4], ['cap', 2], ['beanie', 1.5], ['buckethat', 1.2], ['sneakers', 2], ['casualshoes', 2], ['jeans', 1.5]] },
    // A military corpse is worth the risk of clearing the compound: one or two pieces of the
    // camo kit, plus the ammo and rations they were carrying when they turned.
    zombieMilitary: { n: [1, 2], t: [['milhelmet', 2], ['miltop', 2], ['milpants', 2], ['milboots', 2], ['milvest', 1.4], ['milpack', 1], ['ammo762', 5], ['ammo9', 3], ['shell', 2], ['rifle', 1], ['arifle', 0.4], ['ammo556', 2], ['medkit', 1.2], ['mre', 2], ['bandage', 2]] },
    // The station's dead kept their sidearm and duty gear: a proper uniform drop, not just ammo.
    zombiePolice: { n: [1, 2], t: [['policeshirt', 2.2], ['policepants', 2.2], ['policeboots', 2], ['vest', 1.6], ['helmet', 1.6], ['policepack', 1.1], ['pistol', 1.5], ['smg', 0.7], ['ammo9', 6], ['radio', 2], ['flashlight', 2], ['bandage', 2]] },
    // A prisoner who turned in the holding cell: the orange jumpsuit is the whole drop, plus
    // whatever was smuggled into the cell. No weapons or armour, they were searched on arrival.
    zombiePrisoner: { n: [1, 2], t: [['prisonertop', 3], ['prisonerpants', 3], ['rags', 4], ['cloth', 3], ['bandage', 1.5], ['candy', 1.5], ] },
    // The cell's heavyweight: same orange issue, plus the heavier contraband a big man
    // could keep hidden. Still no firearms or armour - he was searched on arrival.
    zombiePrisonerBrute: { n: [1, 3], t: [['prisonertop', 3], ['prisonerpants', 3], ['rags', 4], ['cloth', 3], ['bandage', 2], ['candy', 1.5], ['scrap', 3], ['nails', 3], ['pipe', 2], ['tape', 2], ['painkillers', 1.5]] },
    // Infected staff still clutching what they took from the ward: the best medical drops in the
    // game outside the hospital shelves themselves.
    zombieDoctor: { n: [1, 2], t: [['bandage', 8], ['painkillers', 7], ['antibiotics', 4.5], ['medkit', 3], ['splint', 2.5], ['rags', 3], ['water', 2], ['flashlight', 1.2], ['surgicalcoat', 1.4], ['scrubpants', 1.8], ['surgicalcap', 1.2]] },
    car: { n: [0, 2], t: [['rags', 3], ['gascan', 2], ['tape', 2], ['battery', 2], ['flashlight', 1.2], ['soda', 2], ['crowbar', 1.2], ['tire', 1.5], ['map', 2], ['sparkplug', 0.8], ['policeboots', 0.25], ['policepack', 0.15]] },
    cartrunk: { n: [0, 3], t: [['scrap', 3], ['tire', 2], ['gascan', 2.5], ['wire', 2], ['rags', 3], ['tape', 2], ['water', 2], ['beans', 2], ['backpack', 0.8], ['crowbar', 1.5], ['sparkplug', 1], ['repairkit', 0.4], ['policeboots', 0.4], ['policepack', 0.35]] }
  };
  // Which corpse table a zombie type rolls. game.js uses this when a body is searched.
  DSZ.ZOMBIE_LOOT = { walker: 'zombie', worker: 'zombieWorker', runner: 'zombieRunner', brute: 'zombieBrute', crawler: 'zombieCrawler', military: 'zombieMilitary', police: 'zombiePolice', doctor: 'zombieDoctor', prisoner: 'zombiePrisoner', prisonerBrute: 'zombiePrisonerBrute', policeBrute: 'zombiePolice', militaryBrute: 'zombieMilitary', doctorBrute: 'zombieDoctor', patientBrut: 'zombieMedical', nurse: 'zombieMedical', priestBrut: 'priest' };
  // One roll of a stackable item. Ammo and nails come by the handful, everything else that
  // stacks by the one-to-three. The item's own stack limit caps it, so a roll can never ask
  // for more than one legal stack no matter what a table lists.
  function rollQty(rng, d) {
    if (d.stack <= 1) return 1;
    const cap = d.type === 'ammo' ? 12 : d.id === 'nails' ? 12 : 3;
    return 1 + ((rng() * Math.min(d.stack, cap)) | 0);
  }
  DSZ.rollLoot = function (rng, table, bonus) {
    const T = L[table]; if (!T) return [];
    const out = [];
    let n = T.n[0] + ((rng() * (T.n[1] - T.n[0] + 1)) | 0) + (bonus || 0);
    // Difficulty scales how much loot a container or corpse holds, and how worn it is:
    //   - the number of rolls is scaled so the EXPECTED count is exactly n*loot (a table
    //     whose n is 1 on Normal still becomes 2 now and then on Easy, and 0 on Hard)
    //   - item condition: durability, fuel and battery charge are multiplied by min(1, loot),
    //     so Hard hands out worn tools and near-empty cans instead of identical fresh ones
    // The empty chance stays the table's own value at every difficulty. Scaling it with loot
    // as well used to cut Hard's expected loot to about a third of Normal instead of 70%:
    // Easy and Hard only change the amount (and condition) found, never how often a container
    // is worth opening. Normal is loot 1.0, which short-circuits, so its output is unchanged.
    const lm = DSZ.DIFFCUR ? DSZ.DIFFCUR.loot : 1;
    const wear = Math.min(1, lm);
    if (lm !== 1) {
      const sc = n * lm, lo = Math.floor(sc);
      n = lo + (rng() < sc - lo ? 1 : 0);
    }
    if (T.none && rng() < T.none) return out;
    for (let i = 0; i < n; i++) {
      const id = U.weighted(rng, T.t), d = I[id];
      const item = { id, q: rollQty(rng, d) };
      if (d.type === 'gun') item.mag = 0;
      if (d.dur) item.dur = Math.max(1, Math.round(d.dur * (0.35 + rng() * 0.65) * wear));
      if (d.id === 'gascan') item.fuel = Math.round(((rng() * 70) | 0) * wear);
      if (d.id === 'flashlight') item.bat = Math.round((20 + ((rng() * 80) | 0)) * wear);
      if (d.id === 'torch' || d.id === 'lantern') item.burn = d.burn;
      if (d.type === 'drink' && id === 'water') item.q = 1;
      out.push(item);
    }
    return out;
  };

  // ----------------------------------------------------------------- crafting (Unturned-style tabs)
  // each: id, tab, out:[id,qty], in:[[id,qty]...], station?:'bench'|'fire'|null, needs?: tool id
  const R = DSZ.RECIPES = [
    // survival
    { id: 'r_bandage', tab: 'Medical', out: ['bandage', 2], in: [['rags', 2]], desc: 'Clean rag bandages.' },
    { id: 'r_splint', tab: 'Medical', out: ['splint', 1], in: [['stick', 2], ['rags', 1]] },
    { id: 'r_medkit', tab: 'Medical', out: ['medkit', 1], in: [['bandage', 3], ['painkillers', 1], ['tape', 1]], station: 'bench' },
    { id: 'r_cooked', tab: 'Survival', out: ['cooked', 1], in: [['meat', 1]], station: 'fire', desc: 'Cook raw meat over a fire.' },
    { id: 'r_boil', tab: 'Survival', out: ['water', 1], in: [['dirtywater', 1]], station: 'fire', desc: 'Boil to purify.' },
    { id: 'r_torch', tab: 'Survival', out: ['torch', 1], in: [['stick', 2], ['rags', 1]], desc: 'Cloth wrapped on a stick.' },
    { id: 'r_stick', tab: 'Survival', out: ['stick', 3], in: [['log', 1]] },
    { id: 'r_wood', tab: 'Survival', out: ['wood', 3], in: [['log', 1]], needs: 'axe', desc: 'Needs an axe in your pack.' },
    { id: 'r_rags', tab: 'Survival', out: ['rags', 2], in: [['cloth', 1]] },
    { id: 'r_lantern', tab: 'Survival', out: ['lantern', 1], in: [['scrap', 2], ['gascan', 0], ['rags', 1]], station: 'bench' },
    { id: 'r_bat', tab: 'Weapons', out: ['bat', 1], in: [['wood', 2], ['tape', 1]], desc: 'Wooden bat wrapped in tape.' },
    { id: 'r_spear', tab: 'Weapons', out: ['spear', 1], in: [['stick', 2], ['knife', 1], ['rope', 1]], desc: 'Knife lashed to a stick.' },
    { id: 'r_pipe', tab: 'Weapons', out: ['pipe', 1], in: [['scrap', 4]], station: 'bench' },
    { id: 'r_machete', tab: 'Weapons', out: ['machete', 1], in: [['scrap', 4], ['tape', 1], ['wood', 1]], station: 'bench' },
    { id: 'r_ammo9', tab: 'Weapons', out: ['ammo9', 8], in: [['scrap', 2], ['chemicals', 1]], station: 'bench' },
    { id: 'r_shell', tab: 'Weapons', out: ['shell', 4], in: [['scrap', 2], ['chemicals', 1]], station: 'bench' },
    { id: 'r_vest', tab: 'Gear', out: ['vest', 1], in: [['cloth', 4], ['metalplate', 2], ['tape', 2]], station: 'bench' },
    { id: 'r_helmet', tab: 'Gear', out: ['helmet', 1], in: [['metalplate', 1], ['cloth', 2], ['tape', 1]], station: 'bench' },
    { id: 'r_backpack', tab: 'Gear', out: ['backpack', 1], in: [['cloth', 6], ['tape', 2], ['rope', 1]] },
    { id: 'r_fanny', tab: 'Gear', out: ['fannypack', 1], in: [['cloth', 2], ['tape', 1]] },
    { id: 'r_raincoat', tab: 'Gear', out: ['raincoat', 1], in: [['cloth', 4], ['tape', 2], ['chemicals', 1]], desc: 'Cloth sealed with tape and tar.' },
    { id: 'r_repairkit', tab: 'Gear', out: ['repairkit', 1], in: [['wire', 1], ['fusebox', 1], ['sparkplug', 1]], station: 'bench', desc: 'Wire, fuse and spark plug at a workbench. Hold K near a car to repair it.' },
    { id: 'r_plank', tab: 'Materials', out: ['wood', 1], in: [['plank_bundle', 1]] },
    { id: 'r_scrap_plate', tab: 'Materials', out: ['metalplate', 1], in: [['scrap', 4]], station: 'bench' },
    { id: 'r_tape', tab: 'Materials', out: ['tape', 1], in: [['cloth', 2], ['chemicals', 1]] },
    { id: 'r_rope', tab: 'Materials', out: ['rope', 1], in: [['cloth', 3]] }
  ];

  // Spare clothing can be torn into rags. One explicit recipe per garment, so the player
  // always chooses which piece is destroyed; the list shows the garment icon and the detail
  // pane shows the yield. Armour and footwear stay out: a ballistic vest is not cloth, and boots
  // are not a rag source. Only carried copies count (Inv.countStored), never worn gear.
  const TEAR = {
    tshirt: 1, cap: 1, shorts: 1, beanie: 1, buckethat: 1,
    flannel: 2, sweater: 2, hoodie: 2, jacket: 2, raincoat: 2, leather: 2, padded: 3, wintercoat: 3,
    jeans: 2, trousers: 2, tracksuit: 2, cargopants: 2,
    // Thin prison cotton: a full jumpsuit tears into the same two rags as ordinary trousers.
    prisonertop: 2, prisonerpants: 2
  };
  for (const id in TEAR) R.push({ id: 'r_tear_' + id, tab: 'Salvage', icon: id, out: ['rags', TEAR[id]], in: [[id, 1]], desc: 'Tear the ' + I[id].name.toLowerCase() + ' into rags.' });

  // The portable Workbench: what a placed workbench becomes when picked up with E, and what is
  // consumed when it is placed again. Shares its id with the build-catalogue entry below.
  it('bbench', 'Workbench', 'misc', { w: 2, h: 2, col: '#a87848', desc: 'Right-click to place it in the world.' });

  // ----------------------------------------------------------------- base-building catalogue
  const B = DSZ.BUILD = [
    { id: 'bwall_w', obj: O.BWALL_W, name: 'Wood Wall', tab: 'Walls', icon: 'woodwall', cost: [['wood', 3], ['nails', 4]], desc: 'Basic barricade.' },
    { id: 'bwall_m', obj: O.BWALL_M, name: 'Metal Wall', tab: 'Walls', icon: 'metalwall', cost: [['sheetmetal', 2], ['nails', 6]], desc: 'Tough as nails.' },
    { id: 'bdoor', obj: O.BDOOR, name: 'Door', tab: 'Walls', icon: 'door', cost: [['wood', 3], ['nails', 4]], desc: 'Lockable door.' },
    { id: 'bwin', obj: O.BWINDOW, name: 'Barricaded Window', tab: 'Walls', icon: 'boardedwindow', cost: [['wood', 2], ['nails', 4]], desc: 'See out, hard to get in.' },
    { id: 'bfence', obj: O.BFENCE, name: 'Wood Fence', tab: 'Defense', icon: 'woodfence', cost: [['wood', 2], ['nails', 2]], desc: 'Slows zombies.' },
    { id: 'bgate', obj: O.BGATE, name: 'Gate', tab: 'Defense', icon: 'gate', cost: [['wood', 3], ['nails', 3]] },
    { id: 'bbarr', obj: O.BBARR, name: 'Spike Barricade', tab: 'Defense', icon: 'spikebarricade', cost: [['wood', 2], ['scrap', 3], ['nails', 3]], desc: 'Hurts zombies that push through.' },
    { id: 'bstore', obj: O.BSTORAGE, name: 'Storage Chest', tab: 'Furniture', icon: 'storagechest', cost: [['wood', 4], ['nails', 6]], desc: 'Large stash.' },
    { id: 'bbed', obj: O.BBED, name: 'Bed', tab: 'Furniture', icon: 'bed', cost: [['wood', 3], ['cloth', 4], ['nails', 3]], desc: 'Sleep to recover energy and pass time.' },
    { id: 'bbench', obj: O.BWORKBENCH, name: 'Workbench', tab: 'Utility', icon: 'bbench', cost: [['wood', 4], ['nails', 8], ['scrap', 4]], desc: 'Unlocks advanced crafting.' },
    { id: 'bfire', obj: O.BFIRE, name: 'Campfire', tab: 'Utility', icon: 'campfire', cost: [['log', 1], ['stick', 3]], desc: 'Light, warmth, cooking.' },
    { id: 'bfurn', obj: O.BFURNACE, name: 'Furnace', tab: 'Utility', icon: 'furnace', cost: [['scrap', 8], ['cement', 1]], desc: 'Hot, bright. Cooks and smelts.' },
    { id: 'blamp', obj: O.BLAMP, name: 'Lantern Post', tab: 'Utility', icon: 'lantern', cost: [['wood', 1], ['scrap', 1], ['rags', 2]], desc: 'Lights the area.' },
    { id: 'brain', obj: O.BRAIN, name: 'Rain Collector', tab: 'Utility', icon: 'bottle', cost: [['scrap', 4], ['tape', 1]], desc: 'Fills bottles when it rains.' }
  ];
})();

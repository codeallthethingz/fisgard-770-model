/** Goods for which no scanned model was found: clothes, linen, shoes, packets, jars. Shapes are in metres; `tinted` ones are coloured in the store. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { covers, packets, rug, wraps } from './labels.mjs';

const { sin, cos, PI } = Math;
const mix = THREE.MathUtils.lerp;

/** A surface through rows of points, each row a ring or a line. `at(u, v)` gives a point. */
function surface(columns, rows, at) {
  const geometry = new THREE.PlaneGeometry(1, 1, columns, rows);
  const { position, uv } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    const [u, v] = [uv.getX(i), 1 - uv.getY(i)];
    position.setXYZ(i, ...at(u, v));
  }
  geometry.computeVertexNormals();
  return geometry;
}
/** Keeps a shape's texture within a part of its square. */
function within(geometry, [x, y, width, height]) {
  const { uv } = geometry.attributes;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, x + uv.getX(i) * width, y + uv.getY(i) * height);
  return geometry;
}
const merged = (...parts) => mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)).map((p) => { for (const name of Object.keys(p.attributes)) if (!['position', 'normal', 'uv'].includes(name)) p.deleteAttribute(name); return p; }));

/** Widths and thicknesses from the shoulders to the hem, as [how far down, half width, half thickness]. */
const along = (stations, v, k) => {
  const i = Math.max(1, stations.findIndex(([at]) => at >= v));
  const [a, b] = [stations[i - 1], stations[i]];
  return mix(a[k], b[k], THREE.MathUtils.smoothstep((v - a[0]) / (b[0] - a[0]), 0, 1));
};
/** The bottom strip of a garment's square is plain, for the hanger. */
const clothArea = [0, 0.06, 1, 0.94];
const hangerArea = [0.02, 0.005, 0.2, 0.03];

/** Clothes on a hanger, seen edge on along the rail. They are thin along x and wide along z. */
function garment(length, stations, { sleeve = 0, sleeveWidth = 0.055, folds = 5, foldDepth = 0.12 } = {}) {
  const body = surface(22, 12, (u, v) => {
    const turn = u * 2 * PI;
    const [w, d] = [along(stations, v, 1), along(stations, v, 2)];
    const fold = 1 + foldDepth * v * (sin(turn * folds + 1.3) + 0.5 * sin(turn * (folds * 2 + 1)));
    const sag = v < 0.12 ? -0.055 * Math.abs(sin(turn)) * (1 - v) : 0;
    return [d * cos(turn) * fold, length * (1 - v) + sag, w * sin(turn) * (1 + 0.35 * (fold - 1))];
  });
  const parts = [within(body, clothArea)];
  if (sleeve) for (const side of [-1, 1]) parts.push(within(surface(8, 6, (u, v) => {
    const turn = u * 2 * PI;
    const r = sleeveWidth * (1 - 0.3 * v) * (1 + 0.1 * sin(turn * 3 + v * 9));
    const z = side * (along(stations, 0.12, 1) - 0.015 + 0.06 * v);
    return [r * 0.6 * cos(turn) + 0.015 * sin(v * 3), length * 0.965 - 0.02 - v * sleeve, z + r * sin(turn) * side];
  }), clothArea));
  const hook = new THREE.TorusGeometry(0.022, 0.0025, 4, 10, PI * 1.35).rotateY(PI / 2).translate(0, length + 0.055, 0);
  const neck = new THREE.CylinderGeometry(0.0025, 0.0025, 0.06, 4).translate(0, length + 0.01, 0);
  return merged(...parts, within(hook, hangerArea), within(neck, hangerArea));
}
/** Trousers and draperies: a cloth folded over a bar. */
const overBar = (length, halfWidth, thickness, pleats) => merged(
  within(surface(26, 8, (u, v) => {
    const turn = u * 2 * PI;
    return [thickness * cos(turn) * (0.7 + 0.5 * v) * (1 + 0.25 * sin(turn * pleats)), length * (1 - v), halfWidth * Math.sign(sin(turn)) * Math.abs(sin(turn)) ** 0.5];
  }), clothArea),
  within(new THREE.TorusGeometry(0.022, 0.0025, 4, 10, PI * 1.35).rotateY(PI / 2).translate(0, length + 0.055, 0), hangerArea),
  within(new THREE.CylinderGeometry(0.0025, 0.0025, 0.06, 4).translate(0, length + 0.01, 0), hangerArea),
);

/** Folded cloth: soft layers on top of each other. */
function folded(width, depth, layers, layerHeight) {
  const parts = [];
  for (let i = 0; i < layers; i++) {
    const shift = (k) => 0.006 * sin(i * 12.9 + k * 7.3);
    parts.push(surface(16, 6, (u, v) => {
      const turn = u * 2 * PI;
      const round = (value) => Math.sign(value) * Math.abs(value) ** 0.28;
      const profile = [0.0, 0.965, 1, 1, 0.965, 0.55, 0][Math.round(v * 6)];
      const y = [0.0, 0.0, 0.25, 0.75, 1, 1.05, 1.06][Math.round(v * 6)];
      // The folded edge at the front bulges; the open edge behind shows the layers.
      return [width / 2 * profile * round(cos(turn)) + shift(1), (i + y) * layerHeight, depth / 2 * profile * round(sin(turn)) + shift(2)];
    }));
  }
  return merged(...parts.map((p) => {
    const flat = p.toNonIndexed();
    const { position, uv } = flat.attributes;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5 + position.getX(i) / width * 0.94, 0.5 + position.getZ(i) / depth * 0.94 + position.getY(i) * 0.12);
    flat.computeVertexNormals();
    return flat;
  }));
}

/** A box whose front and back show the left 70% of the square, and the other faces the strip at the right. */
function packetBox(width, height, depth) {
  const box = new THREE.BoxGeometry(width, height, depth).translate(0, height / 2, 0);
  const { uv, normal } = box.attributes;
  for (let i = 0; i < uv.count; i++) {
    const [u, v] = [uv.getX(i), uv.getY(i)];
    if (Math.abs(normal.getZ(i)) > 0.5) uv.setXY(i, u * 0.7, v);
    else if (Math.abs(normal.getY(i)) > 0.5) uv.setXY(i, 0.72 + v * 0.26, u);
    else uv.setXY(i, 0.72 + u * 0.26, v);
  }
  return box;
}
/** A book: covers, a spine at the left, and pages at the other edges. */
function book(width, height, thick) {
  const box = new THREE.BoxGeometry(width, height, thick).translate(0, height / 2, 0);
  const { uv, normal } = box.attributes;
  for (let i = 0; i < uv.count; i++) {
    const [u, v, x, y] = [uv.getX(i), uv.getY(i), normal.getX(i), normal.getY(i)];
    if (Math.abs(x) < 0.5 && Math.abs(y) < 0.5) uv.setXY(i, u * 0.7, v);
    else if (x < -0.5) uv.setXY(i, 0.71 + u * 0.13, v);
    else uv.setXY(i, 0.87 + u * 0.11, v);
  }
  return box;
}
/** A soft sack: a packet that bulges. */
function sack(width, height, depth) {
  const box = new THREE.BoxGeometry(1, 1, 1, 6, 6, 3);
  const { position, uv, normal } = box.attributes;
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i) * 2, position.getY(i) * 2, position.getZ(i) * 2];
    const full = Math.sqrt(Math.max(0, 1 - 0.75 * y * y));
    const [u, v] = [uv.getX(i), uv.getY(i)];
    if (Math.abs(normal.getZ(i)) > 0.5) uv.setXY(i, u * 0.7, v); else uv.setXY(i, 0.72 + u * 0.26, v);
    position.setXYZ(i, x * width / 2 * (0.86 + 0.14 * full) + 0.004 * sin(y * 20 + z * 9), (y + 1) * height / 2, z * depth / 2 * (0.35 + 0.65 * full * (1 - 0.25 * x * x)));
  }
  box.computeVertexNormals();
  return box;
}
const turned = (profile, segments = 18) => new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), segments);
const handle = (radius, thick, x, y) => within(new THREE.TorusGeometry(radius, thick, 6, 10, PI).rotateZ(-PI / 2).translate(x, y, 0), [0.05, 0.4, 0.1, 0.1]);

/** One shoe along z, its toe forwards. */
function shoe(length, heel, high) {
  const upper = surface(14, 14, (u, v) => {
    const turn = u * 2 * PI;
    const z = (0.5 - v) * -length;
    const width = 0.044 * Math.sqrt(Math.max(0.02, 1 - Math.abs(2 * v - 1.05) ** 3.2)) * (0.82 + 0.3 * v);
    const back = 1 - THREE.MathUtils.smoothstep(v, 0.3, 0.68);
    const top = mix(0.05, high, back) * Math.min(1, 5 * v + 0.55) * Math.min(1, (1 - v) * 6 + 0.35);
    const sole = heel * (1 - THREE.MathUtils.smoothstep(v, 0.25, 0.7)) + 0.008;
    // Open at the ankle: the ring's top drops in.
    const up = sin(turn);
    const dip = back > 0.4 && up > 0.75 ? 0.35 : 1;
    return [width * cos(turn) * (1 - 0.25 * Math.max(0, up)), sole + top * Math.max(0, up) * dip + (up < 0 ? 0.004 * up : 0), z];
  });
  const under = within(new THREE.BoxGeometry(0.066, 0.01, length * 0.94).translate(0, 0.005, 0), hangerArea);
  const block = within(new THREE.BoxGeometry(0.055 - heel * 0.3, heel, 0.055 - heel * 0.25).translate(0, heel / 2, -length * 0.38), hangerArea);
  if (heel > 0.03) under.scale(0.9, 1, 0.45).translate(0, 0, length * 0.24);
  return merged(within(upper, clothArea), under, block);
}
const pair = (one, apart) => merged(one.clone().translate(-apart / 2, 0, 0), one.clone().translate(apart / 2, 0, 0.012));

const placket = (buttons, colour = '#222') => `<rect x="62" width="3" height="240" fill="#000" opacity=".22"/>${Array.from({ length: buttons }, (_, i) => `<circle cx="67" cy="${52 + i * (150 / buttons)}" r="4" fill="${colour}"/>`).join('')}`;
const lapels = '<path d="M64 8 L40 14 L64 104 L88 14Z" fill="#000" opacity=".28"/><path d="M64 14 L52 16 L64 78 L76 16Z" fill="#e9e4d8"/>';
const pockets = '<rect x="28" y="140" width="24" height="5" fill="#000" opacity=".3"/><rect x="78" y="140" width="24" height="5" fill="#000" opacity=".3"/>';
const made = (geometry, cloth, { over = '', square = 256, roughness = null, metalness = 0, tinted = true, scatters = true } = {}) => ({ geometry, cloth, over, square, roughness, metalness, tinted, scatters });
const drawn = (geometry, svg, { square = 256, roughness = 0.6, metalness = 0, tinted = false, scatters = false } = {}) => ({ geometry, svg, square, roughness, metalness, tinted, scatters });

const jar = turned([[0, 0], [0.05, 0], [0.056, 0.01], [0.056, 0.115], [0.046, 0.13], [0.05, 0.134], [0.05, 0.158], [0, 0.162]]);
const bigJar = turned([[0, 0], [0.07, 0], [0.082, 0.02], [0.086, 0.1], [0.07, 0.16], [0.06, 0.17], [0.064, 0.176], [0.064, 0.196], [0.02, 0.21], [0.018, 0.225], [0, 0.23]]);

export const madeGoods = {
  coat: made(garment(1.0, [[0, 0.05, 0.03], [0.08, 0.2, 0.05], [0.4, 0.22, 0.055], [1, 0.29, 0.075]], { sleeve: 0.56, sleeveWidth: 0.07, folds: 3, foldDepth: 0.1 }), 'poly_wool_herringbone', { over: lapels + placket(4) + pockets }),
  suitJacket: made(garment(0.76, [[0, 0.05, 0.03], [0.08, 0.2, 0.05], [0.5, 0.21, 0.055], [1, 0.24, 0.06]], { sleeve: 0.58, sleeveWidth: 0.062, folds: 3, foldDepth: 0.06 }), 'poly_wool_herringbone', { over: lapels + placket(3) + pockets }),
  dress: made(garment(1.02, [[0, 0.05, 0.025], [0.07, 0.17, 0.035], [0.38, 0.13, 0.035], [1, 0.26, 0.09]], { sleeve: 0.2, folds: 6, foldDepth: 0.22 }), 'floral_jacquard', { over: '<rect y="86" width="256" height="9" fill="#000" opacity=".3"/>' }),
  silkBlouse: made(garment(0.66, [[0, 0.05, 0.025], [0.09, 0.18, 0.035], [0.6, 0.18, 0.04], [1, 0.21, 0.055]], { sleeve: 0.5, sleeveWidth: 0.055, folds: 6, foldDepth: 0.16 }), 'crepe_satin', { over: placket(6, '#fff') }),
  shirt: made(garment(0.74, [[0, 0.05, 0.028], [0.09, 0.19, 0.04], [1, 0.2, 0.05]], { sleeve: 0.55, sleeveWidth: 0.058, folds: 4, foldDepth: 0.1 }), 'cotton_jersey', { over: placket(7, '#fff') }),
  checkedShirt: made(garment(0.72, [[0, 0.05, 0.028], [0.09, 0.19, 0.04], [1, 0.2, 0.05]], { sleeve: 0.55, sleeveWidth: 0.058, folds: 4, foldDepth: 0.1 }), 'gingham_check', { over: placket(6, '#fff') }),
  teeShirt: made(garment(0.66, [[0, 0.07, 0.028], [0.1, 0.19, 0.035], [1, 0.2, 0.045]], { sleeve: 0.18, sleeveWidth: 0.075, folds: 4, foldDepth: 0.1 }), 'cotton_jersey', { over: '<rect y="120" width="256" height="16" fill="#fff" opacity=".85"/><rect y="142" width="256" height="8" fill="#fff" opacity=".85"/>' }),
  denimShirt: made(garment(0.72, [[0, 0.05, 0.028], [0.09, 0.19, 0.04], [1, 0.2, 0.05]], { sleeve: 0.55, sleeveWidth: 0.058, folds: 4, foldDepth: 0.09 }), 'denim_fabric', { over: placket(6, '#d8b46a') + pockets }),
  longSkirt: made(garment(0.88, [[0, 0.13, 0.03], [0.1, 0.15, 0.04], [1, 0.27, 0.09]], { folds: 7, foldDepth: 0.24 }), 'velour_velvet', { over: '<rect width="256" height="14" fill="#000" opacity=".35"/>' }),
  jeans: made(overBar(0.62, 0.17, 0.03, 2), 'denim_fabric', { over: '<rect x="60" width="3" height="256" fill="#d8b46a" opacity=".7"/><rect x="190" width="3" height="256" fill="#d8b46a" opacity=".7"/>' }),
  overalls: made(garment(0.95, [[0, 0.09, 0.025], [0.2, 0.13, 0.03], [0.45, 0.16, 0.045], [1, 0.17, 0.05]], { folds: 2, foldDepth: 0.14 }), 'ribbed_corduroy', { over: `<rect x="44" y="26" width="40" height="34" fill="none" stroke="#000" stroke-opacity=".4" stroke-width="3"/>${pockets}` }),
  scarf: made(overBar(0.8, 0.11, 0.022, 4), 'fabric_pattern_05', { over: '<path d="M0 232 h256 v24 h-256z" fill="#000" opacity=".25"/>' }),
  drapery: made(garment(1.72, [[0, 0.24, 0.05], [0.06, 0.25, 0.055], [1, 0.27, 0.075]], { folds: 9, foldDepth: 0.3 }), 'quatrefoil_jacquard_fabric', { square: 512 }),
  sweater: made(folded(0.34, 0.27, 1, 0.075), 'knitted_fleece'),
  foldedShirt: made(folded(0.26, 0.34, 2, 0.028), 'cotton_jersey'),
  towels: made(folded(0.36, 0.26, 3, 0.05), 'terry_cloth', { over: '<rect y="30" width="256" height="12" fill="#fff" opacity=".7"/><rect y="50" width="256" height="5" fill="#fff" opacity=".7"/>' }),
  blankets: made(folded(0.5, 0.36, 2, 0.12), 'poly_wool_herringbone', { over: '<rect x="0" y="20" width="256" height="16" fill="#23402f"/><rect x="0" y="44" width="256" height="16" fill="#a92c2c"/><rect x="0" y="68" width="256" height="16" fill="#e2ac37"/><rect x="0" y="92" width="256" height="16" fill="#24407a"/>' }),
  linen: made(folded(0.3, 0.24, 4, 0.02), 'crepe_satin'),
  pillow: made(folded(0.6, 0.38, 1, 0.16), 'cotton_jersey'),
  oxfords: made(pair(shoe(0.29, 0.024, 0.075), 0.115), 'brown_leather', { roughness: 0.32, over: '<path d="M40 128 h50 M42 140 h46 M44 152 h42" stroke="#111" stroke-width="4"/>' }),
  boots: made(pair(shoe(0.28, 0.028, 0.34), 0.12), 'brown_leather', { roughness: 0.42 }),
  heels: made(pair(shoe(0.24, 0.062, 0.05), 0.095), 'brown_leather', { roughness: 0.22 }),
  rolledRug: made(merged(...[0, 1].map((end) => new THREE.CircleGeometry(0.14, 20).rotateX(end ? -PI / 2 : PI / 2).translate(0, end * 1.7, 0)), turned([[0.14, 0], [0.142, 0.85], [0.14, 1.7]], 22)), 'floral_jacquard', { square: 512 }),
  redRug: drawn(rugShape(), rug('#8c1f2a', '#1f2d4d', '#e4cf9f', '#16324a'), { square: 512, roughness: 0.95, scatters: true }),
  blueRug: drawn(rugShape(), rug('#1f3a5f', '#7d2430', '#e8dcc0', '#c08a3a'), { square: 512, roughness: 0.95, scatters: true }),
  greenRug: drawn(rugShape(), rug('#4a5d3a', '#6b2f22', '#e6d5a8', '#24303c'), { square: 512, roughness: 0.95, scatters: true }),
  linoleum: drawn(turned([[0, 0], [0.16, 0], [0.16, 1.8], [0, 1.8]], 24), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><rect width="256" height="256" fill="#e8dfc8"/>${Array.from({ length: 64 }, (_, i) => ((i + (i >> 3)) % 2 ? `<rect x="${(i % 8) * 32}" y="${(i >> 3) * 32}" width="32" height="32" fill="#5f7f7a"/>` : '')).join('')}</svg>`, { roughness: 0.3 }),
  teaTin: drawn(packetBox(0.1, 0.15, 0.08), packets.teaTin, { roughness: 0.3, metalness: 0.4 }),
  coffeeTin: drawn(packetBox(0.12, 0.17, 0.1), packets.coffeeTin, { roughness: 0.3, metalness: 0.4 }),
  soapBox: drawn(packetBox(0.1, 0.1, 0.05), packets.soapBox),
  perfumedSoap: drawn(packetBox(0.12, 0.13, 0.05), packets.perfumedSoap),
  bathSalts: drawn(packetBox(0.13, 0.2, 0.08), packets.bathSalts),
  hosieryBox: drawn(packetBox(0.2, 0.26, 0.04), packets.hosieryBox),
  gloveBox: drawn(packetBox(0.16, 0.22, 0.05), packets.gloveBox),
  shoeBox: drawn(packetBox(0.2, 0.13, 0.32), packets.shoeBox),
  pantyhose: drawn(packetBox(0.17, 0.22, 0.03), packets.pantyhose, { roughness: 0.25 }),
  filmBox: drawn(packetBox(0.1, 0.12, 0.06), packets.filmBox, { roughness: 0.4 }),
  slideTray: drawn(packetBox(0.22, 0.24, 0.07), packets.slideTray),
  golfBalls: drawn(packetBox(0.18, 0.14, 0.13), packets.golfBalls),
  lightBulbs: drawn(packetBox(0.13, 0.15, 0.13), packets.lightBulbs),
  buttons: drawn(packetBox(0.12, 0.16, 0.012), packets.buttons),
  chocolates: drawn(packetBox(0.24, 0.17, 0.05), packets.chocolates, { roughness: 0.3 }),
  paints: drawn(packetBox(0.24, 0.2, 0.04), packets.paints),
  flour: drawn(sack(0.3, 0.42, 0.18), packets.flour, { roughness: 0.95, scatters: true }),
  sugar: drawn(sack(0.26, 0.36, 0.16), packets.sugar, { roughness: 0.95, scatters: true }),
  novelRed: drawn(book(0.11, 0.18, 0.026), covers.novelRed, { roughness: 0.4 }),
  novelBlue: drawn(book(0.11, 0.18, 0.022), covers.novelBlue, { roughness: 0.4 }),
  novelGreen: drawn(book(0.12, 0.19, 0.03), covers.novelGreen, { roughness: 0.4 }),
  novelYellow: drawn(book(0.11, 0.175, 0.024), covers.novelYellow, { roughness: 0.4 }),
  jujubes: drawn(bigJar, wraps.jujubes, { roughness: 0.12 }),
  mints: drawn(bigJar.clone(), wraps.mints, { roughness: 0.12 }),
  jam: drawn(jar, wraps.jam, { roughness: 0.15 }),
  honey: drawn(jar.clone(), wraps.honey, { roughness: 0.15 }),
  mug: drawn(merged(turned([[0, 0.004], [0.038, 0], [0.041, 0.008], [0.041, 0.095], [0.037, 0.095], [0.036, 0.012], [0, 0.012]], 20), handle(0.028, 0.006, 0.041, 0.05)), wraps.mug, { roughness: 0.2 }),
  saucepan: drawn(merged(turned([[0, 0], [0.085, 0], [0.095, 0.02], [0.095, 0.1], [0.1, 0.104], [0.09, 0.115], [0.03, 0.135], [0.012, 0.14], [0.02, 0.155], [0.018, 0.168], [0, 0.17]], 24), handle(0.03, 0.009, 0.095, 0.06), handle(0.03, 0.009, 0.095, 0.06).rotateY(PI)), wraps.saucepan, { roughness: 0.18 }),
  perfume: drawn(turned([[0, 0], [0.028, 0], [0.032, 0.006], [0.032, 0.06], [0.012, 0.07], [0.012, 0.078], [0.018, 0.08], [0.018, 0.105], [0, 0.11]], 8), wraps.perfume, { roughness: 0.08 }),
  ribbonRoll: drawn(merged(turned([[0.02, 0], [0.055, 0], [0.055, 0.035], [0.02, 0.035]], 20).rotateX(PI / 2).translate(0, 0.055, 0)), wraps.ribbon, { roughness: 0.3, tinted: true, scatters: true }),
  necklace: drawn(merged(within(turned([[0, 0], [0.06, 0], [0.065, 0.01], [0.05, 0.03], [0.075, 0.08], [0.06, 0.13], [0.03, 0.15], [0.026, 0.2], [0, 0.205]], 16).scale(1, 1, 0.7), [0.55, 0.55, 0.4, 0.4]), ...Array.from({ length: 17 }, (_, i) => within(new THREE.SphereGeometry(0.0075, 6, 5).translate(0.056 * sin((i - 8) / 5.4), 0.125 - 0.05 * cos((i - 8) / 5.4), 0.052 * cos((i - 8) / 5.4) + 0.004), [0.05, 0.05, 0.4, 0.4]))), '<rect width="256" height="256" fill="#1d2a3c"/><rect y="128" width="128" height="128" fill="#f7f0e4"/>', { roughness: 0.35, scatters: true }),
};

/** A slab with a pile that is a little uneven. The outermost ring of corners is its edge. */
function rugShape() {
  const inner = (share) => Math.min(1, Math.max(0, (share * 18 - 1) / 16));
  return surface(18, 18, (u, v) => {
    const [x, z] = [inner(u), inner(v)];
    const isEdge = u < 0.01 || u > 0.99 || v < 0.01 || v > 0.99;
    return [(x - 0.5) * 3, isEdge ? 0 : 0.022 + 0.004 * sin(x * 21) * sin(z * 17), (z - 0.5) * 2];
  });
}

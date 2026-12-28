/**
 * Packs everything the store sells into public/goods: one model file, one sheet each for colour, relief and shine, and the
 * sizes that the layout needs. Not part of the build; run it after changing the goods.
 *
 *   npm install --no-save @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer sharp
 *   node scripts/store-goods/pack.mjs <models> <textures>
 *
 * <models> holds Poly Haven's glTF models at 1k, one folder each, and <textures> its fabrics as <name>_diff.jpg,
 * <name>_nor.jpg and <name>_rough.jpg. Both are CC0: https://polyhaven.com/license
 */
import fs from 'node:fs';
import path from 'node:path';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, KHRMeshQuantization } from '@gltf-transform/extensions';
import { quantize } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import * as THREE from 'three';
import { madeGoods } from './made-goods.mjs';
import { scannedGoods } from './scanned-goods.mjs';

const [modelsFolder, texturesFolder] = process.argv.slice(2);
const root = path.join(import.meta.dirname, '../..');
const out = path.join(root, 'public/goods');
const sheet = { width: 4096, height: 4096 };
/** Pixels at a square's edge that repeat its last ones, so that small copies of the sheet do not mix neighbours. */
const margin = 4;
await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);

/** Squares in the sheet, by what fills them. Items with the same picture share one. */
const squares = new Map();
function squareFor(key, size, pictures) {
  if (!squares.has(key)) squares.set(key, { size, pictures });
  return squares.get(key);
}

const plain = (size, [r, g, b, alpha = 255]) => sharp({ create: { width: size, height: size, channels: 4, background: { r, g, b, alpha: alpha / 255 } } }).png().toBuffer();
const flatRelief = [128, 128, 255];

async function materialSquare(model, material, size) {
  const [colour, relief, shine] = [material.getBaseColorTexture(), material.getNormalTexture(), material.getMetallicRoughnessTexture()];
  const [r, g, b] = material.getBaseColorFactor();
  return squareFor(`${model}/${material.getName()}`, size, {
    colour: colour ? Buffer.from(colour.getImage()) : await plain(16, [r, g, b].map((c) => 255 * c ** (1 / 2.2))),
    relief: relief ? Buffer.from(relief.getImage()) : await plain(16, flatRelief),
    shine: shine ? Buffer.from(shine.getImage()) : await plain(16, [255, 255 * material.getRoughnessFactor(), 255 * material.getMetallicFactor()]),
  });
}

function simplify(positions, indices, triangles) {
  const wanted = Math.round(triangles) * 3;
  if (indices.length <= wanted) return indices;
  let [simple] = MeshoptSimplifier.simplify(indices, positions, 3, wanted, 0.08);
  // Shapes with many seams stop early; then the seams may go too.
  if (simple.length > wanted * 1.25) [simple] = MeshoptSimplifier.simplify(indices, positions, 3, wanted, 0.2, ['Permissive', 'Prune']);
  return simple;
}

/** One item: its corners, with the square that each part's picture sits in. */
const items = new Map();

for (const [name, { model, parts, triangles, square, scale = 1, nested = false }] of Object.entries(scannedGoods)) {
  const document = await io.read(path.join(modelsFolder, model, `${model}.gltf`));
  const pieces = [];
  document.getRoot().listScenes()[0].traverse((node) => {
    if (!node.getMesh() || !parts.test(node.getName())) return;
    for (const primitive of node.getMesh().listPrimitives()) {
      // Panes of glass would hide what is behind them in an opaque material.
      if (primitive.getMaterial().getAlphaMode() === 'BLEND') continue;
      pieces.push({ primitive, matrix: new THREE.Matrix4().fromArray(node.getWorldMatrix()) });
    }
  });
  const all = pieces.reduce((sum, { primitive }) => sum + primitive.getIndices().getCount() / 3, 0);
  const made = [];
  for (const { primitive, matrix } of pieces) {
    const array = (semantic) => new Float32Array(primitive.getAttribute(semantic).getArray());
    const [position, normal, uv] = [array('POSITION'), array('NORMAL'), array('TEXCOORD_0')];
    const indices = new Uint32Array(primitive.getIndices().getArray());
    const simple = simplify(position, indices, triangles * Math.max(indices.length / 3 / all, 0.02));
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
    // glTF counts down from the top of a picture, three.js's own shapes count up from the bottom.
    geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geometry.setIndex([...simple]);
    geometry.applyMatrix4(matrix).scale(scale, scale, scale);
    if (nested) {
      // A cup and its saucer stand side by side in the model; here the cup goes on the saucer.
      const { min, max } = new THREE.Box3().setFromBufferAttribute(geometry.attributes.position);
      geometry.translate(-(min.x + max.x) / 2, (max.y - min.y > 0.04 ? 0.006 : 0) - min.y, -(min.z + max.z) / 2);
    }
    made.push({ geometry, square: await materialSquare(model, primitive.getMaterial(), square), flip: false });
  }
  if (!made.length) throw new Error(`${name}: no part of ${model} matches ${parts}`);
  items.set(name, { parts: made });
}

const svg = (body, size) => Buffer.from(body.startsWith('<svg') ? body : `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="${size}" height="${size}">${body}</svg>`);
const photo = (name) => path.join(texturesFolder, name);

for (const [name, { geometry, cloth, over, svg: drawing, square: size, roughness, metalness, tinted, scatters }] of Object.entries(madeGoods)) {
  let pictures;
  if (cloth) {
    // Pale, so that the store can dye it. Patterns keep their contrast.
    const diffuse = fs.existsSync(photo(`${cloth}_diff.jpg`)) ? photo(`${cloth}_diff.jpg`) : await plain(1024, [200, 200, 200]);
    const grey = sharp(diffuse).resize(size, size).greyscale();
    const { channels: [{ mean }] } = await sharp(await grey.toBuffer()).stats();
    const pale = await sharp(await grey.toBuffer()).linear(205 / Math.max(mean, 1), 0).toColourspace('srgb').png().toBuffer();
    const strip = `<rect y="241" width="256" height="15" fill="#6d5a45"/>`;
    pictures = {
      colour: await sharp(pale).composite([{ input: await sharp(svg(over + strip, size)).png().toBuffer() }]).png().toBuffer(),
      relief: photo(`${cloth}_nor.jpg`),
      shine: roughness === null ? await sharp(photo(`${cloth}_rough.jpg`)).resize(size, size).greyscale().toBuffer().then(async (rough) => sharp({ create: { width: size, height: size, channels: 3, background: '#ff0000' } }).composite([{ input: await sharp(rough).toColourspace('srgb').tint('#00ff00').toBuffer(), blend: 'lighten' }]).png().toBuffer()) : await plain(16, [255, 255 * roughness, 255 * metalness]),
    };
  } else pictures = { colour: await sharp(svg(drawing, size), { density: 144 }).resize(size, size).png().toBuffer(), relief: await plain(16, flatRelief), shine: await plain(16, [255, 255 * roughness, 255 * metalness]) };
  items.set(name, { parts: [{ geometry: geometry.index ? geometry : geometry.setIndex([...Array(geometry.attributes.position.count).keys()]), square: squareFor(name, size, pictures), flip: true }], tinted, scatters });
}

// Largest first along a Z-shaped path, so that every square lands on a multiple of its size.
let used = 0;
for (const square of [...squares.values()].sort((a, b) => b.size - a.size)) {
  const step = used / 128 ** 2;
  let [x, y] = [0, 0];
  for (let bit = 0; bit < 10; bit++) {
    x |= ((step >> (2 * bit)) & 1) << bit;
    y |= ((step >> (2 * bit + 1)) & 1) << bit;
  }
  Object.assign(square, { x: x * 128, y: y * 128 });
  used += square.size ** 2;
}
const height = Math.max(...[...squares.values()].map(({ y, size }) => y + size)) > sheet.height / 2 ? sheet.height : sheet.height / 2;
if (used > sheet.width * height) throw new Error('The sheet is full');
console.log(`${items.size} items, ${squares.size} pictures, sheet ${sheet.width} x ${height}, ${Math.round((100 * used) / sheet.width / height)}% full`);

async function writeSheet(kind, divide, quality) {
  const inputs = await Promise.all([...squares.values()].map(async ({ x, y, size, pictures }) => {
    const [side, edge] = [size / divide, margin / divide];
    const inner = sharp(await sharp(pictures[kind]).toColourspace('srgb').png().toBuffer()).ensureAlpha().resize(side - 2 * edge, side - 2 * edge, { fit: 'fill' });
    return { input: await sharp(await inner.png().toBuffer()).extend({ top: edge, bottom: edge, left: edge, right: edge, extendWith: 'copy' }).png().toBuffer(), left: x / divide, top: y / divide };
  }));
  const ground = kind === 'relief' ? '#8080ff' : '#808080';
  const picture = sharp({ create: { width: sheet.width / divide, height: height / divide, channels: 4, background: ground } }).composite(inputs);
  const ready = kind === 'colour' ? picture : sharp(await picture.png().toBuffer()).removeAlpha();
  await ready.webp({ quality, alphaQuality: 60, smartSubsample: true }).toFile(path.join(out, `${kind}.webp`));
}

fs.mkdirSync(out, { recursive: true });
const document = new Document();
document.createExtension(KHRMeshQuantization);
const buffer = document.createBuffer();
const scene = document.createScene();
const sizes = {};
const total = [0, 0];
for (const [name, { parts, tinted, scatters }] of items) {
  const position = [], normal = [], uv = [], index = [];
  const box = new THREE.Box3();
  for (const { geometry } of parts) for (const i of geometry.index.array) box.expandByPoint(new THREE.Vector3().fromBufferAttribute(geometry.attributes.position, i));
  const middle = box.getCenter(new THREE.Vector3());
  for (const { geometry, square, flip } of parts) {
    const place = new Map();
    const { position: p, normal: n, uv: t } = geometry.attributes;
    for (const i of geometry.index.array) {
      if (!place.has(i)) {
        place.set(i, position.length / 3);
        position.push(p.getX(i) - middle.x, p.getY(i) - box.min.y, p.getZ(i) - middle.z);
        const length = Math.hypot(n.getX(i), n.getY(i), n.getZ(i)) || 1;
        normal.push(n.getX(i) / length, n.getY(i) / length, n.getZ(i) / length);
        const inside = (v) => (v < 0 || v > 1 ? v - Math.floor(v) : v);
        const [u, v] = [inside(t.getX(i)), flip ? 1 - inside(t.getY(i)) : inside(t.getY(i))];
        const span = square.size - 2 * margin;
        uv.push((square.x + margin + u * span) / sheet.width, (square.y + margin + v * span) / height);
      }
      index.push(place.get(i));
    }
  }
  const accessor = (type, values) => document.createAccessor().setType(type).setArray(values).setBuffer(buffer);
  const addModel = (model, index) => {
    const place = new Map([...new Set(index)].map((old, i) => [old, i]));
    const kept = (values, count) => new Float32Array([...place.keys()].flatMap((old) => values.slice(old * count, (old + 1) * count)));
    const primitive = document.createPrimitive()
      .setAttribute('POSITION', accessor('VEC3', kept(position, 3)))
      .setAttribute('NORMAL', accessor('VEC3', kept(normal, 3)))
      .setAttribute('TEXCOORD_0', accessor('VEC2', kept(uv, 2)))
      .setIndices(accessor('SCALAR', new Uint16Array([...index].map((old) => place.get(old)))));
    scene.addChild(document.createNode(model).setMesh(document.createMesh(model).addPrimitive(primitive)));
    total[model.endsWith('-far') ? 1 : 0] += index.length / 3;
  };
  addModel(name, index);
  // A plainer one, for when it stands further off.
  const triangles = index.length / 3;
  if (triangles > 60) addModel(`${name}-far`, MeshoptSimplifier.simplify(new Uint32Array(index), new Float32Array(position), 3, Math.max(40, Math.round(triangles * 0.16)) * 3, 0.12, ['Permissive', 'Prune'])[0]);
  const size = box.getSize(new THREE.Vector3());
  sizes[name] = { width: +size.x.toFixed(3), height: +size.y.toFixed(3), depth: +size.z.toFixed(3), ...(tinted && { tinted }), ...(scatters && { scatters }) };
  console.log(name.padEnd(18), String(index.length / 3).padStart(5), 'triangles', size.toArray().map((v) => v.toFixed(2)).join(' x '));
}
console.log('triangles in all, near and far', total);
await document.transform(quantize({ quantizePosition: 14, quantizeNormal: 8, quantizeTexcoord: 16 }));
await io.write(path.join(out, 'goods.glb'), document);
fs.writeFileSync(path.join(root, 'src/bay-store/goods/goods-sizes.json'), `${JSON.stringify(sizes).replaceAll('},', '},\n').replace('{"', '{\n"')}\n`);
await writeSheet('colour', 1, 82);
await writeSheet('relief', 2, 78);
await writeSheet('shine', 2, 75);
for (const file of fs.readdirSync(out)) console.log(file, Math.round(fs.statSync(path.join(out, file)).size / 1024), 'KB');

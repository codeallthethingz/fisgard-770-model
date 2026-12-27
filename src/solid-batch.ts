import * as THREE from 'three';
import type { Point, Rectangle } from './building-dimensions';

const cutFill = new THREE.MeshBasicMaterial({ color: 0x3a4048, side: THREE.BackSide });
const outlineLine = new THREE.LineBasicMaterial({ color: 0x4a4f57, transparent: true, opacity: 0.45 });

/**
 * Collects solids and merges them into one mesh per material.
 * Coordinates are metres: east, elevation, south.
 */
export class SolidBatch {
  private triangles = new Map<THREE.Material, number[]>();
  private fillable: number[] = [];
  private lines: number[] = [];

  box(material: THREE.Material, r: Rectangle, bottom: number, top: number, outlined = true) {
    this.prism(material, [[r.west, r.north], [r.east, r.north], [r.east, r.south], [r.west, r.south]], bottom, top, [], outlined);
  }

  /** An upright solid over any outline, with optional holes. */
  prism(material: THREE.Material, outline: Point[], bottom: number, top: number, holes: Point[][] = [], outlined = true) {
    const clockwise = (points: Point[], wanted: boolean) => (THREE.ShapeUtils.isClockWise(points.map((p) => new THREE.Vector2(...p))) === wanted ? points : [...points].reverse());
    const outer = clockwise(outline, false);
    const inner = holes.map((hole) => clockwise(hole, true));
    const all = [outer, ...inner];
    const flat = all.flat();
    const out: number[] = [];
    const faces = THREE.ShapeUtils.triangulateShape(outer.map((p) => new THREE.Vector2(...p)), inner.map((h) => h.map((p) => new THREE.Vector2(...p))));
    for (const [a, b, c] of faces) {
      for (const i of [a, c, b]) out.push(flat[i][0], top, flat[i][1]);
      for (const i of [a, b, c]) out.push(flat[i][0], bottom, flat[i][1]);
    }
    for (const ring of all) ring.forEach(([e0, s0], i) => {
      const [e1, s1] = ring[(i + 1) % ring.length];
      out.push(e0, bottom, s0, e0, top, s0, e1, top, s1, e0, bottom, s0, e1, top, s1, e1, bottom, s1);
      if (outlined) this.lines.push(e0, bottom, s0, e1, bottom, s1, e0, top, s0, e1, top, s1, e0, bottom, s0, e0, top, s0);
    });
    const collected = this.trianglesFor(material);
    // Thin sheets are never cut through, and their underside would show through the top from far away.
    const extent = (axis: 0 | 1) => Math.max(...outer.map((p) => p[axis])) - Math.min(...outer.map((p) => p[axis]));
    const takesFill = !material.transparent && top - bottom > 0.3 && Math.min(extent(0), extent(1)) > 0.12;
    for (const value of out) {
      collected.push(value);
      if (takesFill) this.fillable.push(value);
    }
  }

  column(material: THREE.Material, [east, south]: Point, radius: number, bottom: number, top: number) {
    const ring = Array.from({ length: 14 }, (_, i): Point => [east + radius * Math.cos((i * Math.PI) / 7), south + radius * Math.sin((i * Math.PI) / 7)]);
    this.prism(material, ring, bottom, top, [], false);
  }

  /** Any closed shape, moved to a position. */
  shape(material: THREE.Material, geometry: THREE.BufferGeometry, east: number, elevation: number, south: number) {
    const loose = geometry.index ? geometry.toNonIndexed() : geometry;
    const p = loose.getAttribute('position');
    const out = this.trianglesFor(material);
    for (let i = 0; i < p.count; i++) out.push(p.getX(i) + east, p.getY(i) + elevation, p.getZ(i) + south);
  }

  build(): THREE.Group {
    const group = new THREE.Group();
    for (const [material, positions] of this.triangles) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geometry.computeVertexNormals();
      const mesh = new THREE.Mesh(geometry, material);
      mesh.castShadow = mesh.receiveShadow = !material.transparent;
      group.add(mesh);
    }
    // Seen through a cut, the inside of a solid is drawn as one flat colour, so walls look filled.
    const fillGeometry = new THREE.BufferGeometry();
    fillGeometry.setAttribute('position', new THREE.Float32BufferAttribute(this.fillable, 3));
    group.add(new THREE.Mesh(fillGeometry, cutFill));
    const lineGeometry = new THREE.BufferGeometry();
    lineGeometry.setAttribute('position', new THREE.Float32BufferAttribute(this.lines, 3));
    group.add(new THREE.LineSegments(lineGeometry, outlineLine));
    return group;
  }

  private trianglesFor(material: THREE.Material): number[] {
    const existing = this.triangles.get(material);
    if (existing) return existing;
    const created: number[] = [];
    this.triangles.set(material, created);
    return created;
  }
}

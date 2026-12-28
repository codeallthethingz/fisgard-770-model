import * as THREE from 'three';
import { mostScorches, setScorches } from './light/surface-shading';

const mostHoles = 260;
/** Metres that the soot of a rocket reaches. */
const scorchReach = 2.1;
const facing = new THREE.Vector3(0, 0, 1);

export interface SavedMarks { /** Place, normal and width of each hole. */ holes: number[][]; scorches: number[][] }
interface Hole { at: THREE.Vector3; normal: THREE.Vector3; width: number }

/** A dark hole with a chipped, pale rim. */
function drawHole() {
  const canvas = Object.assign(document.createElement('canvas'), { width: 64, height: 64 });
  const context = canvas.getContext('2d')!;
  const blot = (radius: number, ragged: number, colour: string) => {
    context.beginPath();
    for (let i = 0; i < 18; i++) {
      const [turn, far] = [(i * Math.PI) / 9, radius * (1 + (Math.random() - 0.5) * ragged)];
      context.lineTo(32 + far * Math.cos(turn), 32 + far * Math.sin(turn));
    }
    context.fillStyle = colour;
    context.fill();
  };
  blot(27, 0.5, 'rgba(60, 50, 42, 0.35)');
  blot(20, 0.45, 'rgba(226, 214, 194, 0.9)');
  blot(14, 0.35, '#3a312b');
  blot(10, 0.2, '#070605');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Bullet holes and soot. They stay until there are too many; then the oldest go. */
export class ShotMarks {
  private holes: Hole[] = [];
  private scorches: THREE.Vector3[] = [];
  private mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: drawHole(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), mostHoles);
  private raycaster = new THREE.Raycaster();

  constructor(private building: THREE.Object3D) {
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    building.add(this.mesh);
  }

  /** Makes a hole in the first surface of `solids` that a bullet meets, and returns it. */
  pierce(from: THREE.Vector3, direction: THREE.Vector3, width: number, solids: THREE.Object3D[], movable: THREE.Object3D[]): Hole | undefined {
    this.raycaster.set(this.building.localToWorld(from.clone()), direction);
    const [struck] = this.raycaster.intersectObjects(solids.filter((s) => s.visible && s instanceof THREE.Mesh && (s.material as THREE.Material).side !== THREE.BackSide), false);
    // A hole in a sliding door would stay behind in the air.
    if (!struck?.face || movable.includes(struck.object)) return undefined;
    this.addHole(this.building.worldToLocal(struck.point), struck.face.normal.clone(), width);
    return this.holes.at(-1);
  }

  addHole(at: THREE.Vector3, normal: THREE.Vector3, width: number) {
    this.holes.push({ at, normal, width });
    this.holes.splice(0, this.holes.length - mostHoles);
    this.placeHoles();
  }

  scorch(at: THREE.Vector3) {
    this.scorches.push(at.clone());
    this.scorches.splice(0, this.scorches.length - mostScorches);
    this.placeScorches();
  }

  /** Takes away the holes in something that has gone. */
  removeWithin(gone: THREE.Box3) {
    this.holes = this.holes.filter(({ at }) => !gone.containsPoint(at));
    this.placeHoles();
  }

  private placeHoles() {
    const mark = new THREE.Object3D();
    this.holes.forEach(({ at, normal, width }, i) => {
      mark.position.copy(at).addScaledVector(normal, 0.004);
      mark.quaternion.setFromUnitVectors(facing, normal);
      mark.rotateZ(at.x * 40 + at.y * 70);
      mark.scale.setScalar(width);
      mark.updateMatrix();
      this.mesh.setMatrixAt(i, mark.matrix);
    });
    this.mesh.count = this.holes.length;
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  private placeScorches() {
    setScorches(this.scorches.map((at) => {
      const { x, y, z } = this.building.localToWorld(at.clone());
      return new THREE.Vector4(x, y, z, scorchReach);
    }));
  }

  save(): SavedMarks {
    const round = (values: number[]) => values.map((v) => Math.round(v * 1000) / 1000);
    return { holes: this.holes.map(({ at, normal, width }) => round([...at.toArray(), ...normal.toArray(), width])), scorches: this.scorches.map((at) => round(at.toArray())) };
  }

  restore({ holes, scorches }: SavedMarks) {
    this.holes = holes.map((h) => ({ at: new THREE.Vector3().fromArray(h), normal: new THREE.Vector3().fromArray(h, 3), width: h[6] }));
    this.scorches = scorches.map((s) => new THREE.Vector3().fromArray(s));
    this.placeHoles();
    this.placeScorches();
  }

  clear() { this.restore({ holes: [], scorches: [] }); }
}

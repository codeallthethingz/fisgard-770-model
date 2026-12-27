import * as THREE from 'three';
import type { Push } from './burst-pieces';
import type { Mannequin } from './mannequin';
import { cannon, caughtInBlast, caughtInSweep } from './plasma-cannon';
import { rocket } from './rocket';
import type { WalkingGrid } from './walking-grid';
import type { Hit } from './weapon-fire';

/** A part of a mannequin that is down, as a rod with round ends. All places are in the building. */
interface FallenPart { mannequin: Mannequin; mesh: THREE.Mesh; middle: THREE.Vector3; ends: [THREE.Vector3, THREE.Vector3]; radius: number }
export interface View { eye: THREE.Vector3; ahead: THREE.Vector3; floorElevation: number; canReach(from: THREE.Vector3, to: THREE.Vector3): boolean }
/** What a shot did: how many parts it threw, and those it shattered. */
export interface Disturbed { thrown: number; shattered: { at: THREE.Vector3; colour: number }[] }

/** Makes thin arms and legs on the floor easier to hit. */
const aimingHelp = 0.06;
/** Machine gun bullets also knock about the parts this near to where they strike. */
const sprayRadius = 0.5;
const cleaverReach = 1.9;
const cleaverHalfAngle = 0.8;

function partsOf(mannequin: Mannequin): FallenPart[] {
  mannequin.figure.updateMatrix();
  return mannequin.limbs.filter((mesh) => mesh.visible).map((mesh) => {
    mesh.updateMatrix();
    const inBuilding = new THREE.Matrix4().multiplyMatrices(mannequin.figure.matrix, mesh.matrix);
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    const { min, max } = mesh.geometry.boundingBox!;
    const radius = (max.x - min.x) / 2;
    const middle = (min.y + max.y) / 2;
    const reach = Math.max(0, (max.y - min.y) / 2 - radius);
    const at = (y: number) => new THREE.Vector3(0, y, 0).applyMatrix4(inBuilding);
    return { mannequin, mesh, middle: at(middle), ends: [at(middle - reach), at(middle + reach)], radius };
  });
}

interface Line { direction: THREE.Vector3; end: THREE.Vector3 }

/** Metres a bullet flies. A shot counts as stopped a little above the floor, but the parts lie on it. */
function shotLength(eye: THREE.Vector3, { direction, end }: Line, floorElevation: number) {
  const stopsAtFloor = direction.y < 0 && end.y < floorElevation + 0.2;
  return stopsAtFloor ? (eye.y - floorElevation) / -direction.y : eye.distanceTo(end);
}

/** The parts that a bullet passes through, nearest first. */
function alongShot(parts: FallenPart[], { eye, floorElevation }: View, line: Line): FallenPart[] {
  const { direction } = line;
  const length = shotLength(eye, line, floorElevation);
  const ray = new THREE.Ray(eye, direction);
  const away = ({ middle }: FallenPart) => middle.distanceTo(eye);
  return parts.filter((part) => away(part) < length + part.radius + 0.3 && Math.sqrt(ray.distanceSqToSegment(...part.ends)) < part.radius + aimingHelp).sort((a, b) => away(a) - away(b));
}

/** The parts around the place where a bullet strikes a part or the floor. */
function aroundImpact(parts: FallenPart[], view: View, line: Line): FallenPart[] {
  const struck = alongShot(parts, view, line)[0]?.middle ?? view.eye.clone().addScaledVector(line.direction, shotLength(view.eye, line, view.floorElevation));
  return parts.filter(({ middle }) => middle.distanceTo(struck) < sprayRadius);
}

function nearestToCleaver(parts: FallenPart[], { eye, ahead }: View): FallenPart[] {
  const level = (to: THREE.Vector3) => to.clone().sub(eye).setY(0);
  const forward = ahead.clone().setY(0);
  const inReach = parts.filter(({ middle }) => level(middle).length() < cleaverReach && level(middle).angleTo(forward) < cleaverHalfAngle);
  return inReach.sort((a, b) => level(a.middle).length() - level(b.middle).length()).slice(0, 1);
}

const between = (least: number, most: number) => least + Math.random() * (most - least);
const sideways = (most: number) => new THREE.Vector3(between(-most, most), 0, between(-most, most));
const thrownAlong = (direction: THREE.Vector3, speed: number, up: number, spread: number, spin: number): Push => ({
  velocity: direction.clone().setY(0).normalize().multiplyScalar(speed).add(sideways(spread)).setY(up),
  spin,
});
/** Out from a blast, faster the nearer it was. */
function thrownFrom(blast: THREE.Vector3, { middle }: FallenPart, reach: number, speed: number, glows: boolean): Push {
  const away = middle.clone().sub(blast).setY(0);
  const nearness = Math.max(0.35, 1 - away.length() / reach);
  if (away.length() < 0.05) away.copy(sideways(1));
  return { velocity: away.normalize().multiplyScalar(speed * nearness * between(0.6, 1.2)).add(sideways(2)).setY(between(3, 7) * Math.sqrt(nearness)), spin: between(8, 22), glows };
}

/**
 * What a shot does to the mannequins that are down. The cleaver chops off the nearest part, the pistol
 * knocks away the one it hits, the machine gun kicks up all around its bullets, the rail gun shatters all in its line, and rockets and plasma throw everything about.
 */
export function strikeFallen({ caught, weapon: { name }, from, line }: Hit<unknown>, fallen: Mannequin[], view: View, grid: WalkingGrid): Disturbed {
  const parts = fallen.flatMap(partsOf);
  const { eye, ahead, canReach } = view;
  const throwAll = (those: FallenPart[], push: (part: FallenPart) => Push): Disturbed => {
    for (const part of those) part.mannequin.throwPart(part.mesh, push(part), grid);
    return { thrown: those.length, shattered: [] };
  };
  if (name === 'rocketLauncher') {
    return throwAll(parts.filter(({ middle }) => Math.hypot(middle.x - from.x, middle.z - from.z) < rocket.blastRadius && canReach(from, middle)), (part) => thrownFrom(from, part, rocket.blastRadius, 9, false));
  }
  if (name === 'bfg') {
    const reached = new Set([...caughtInBlast(from, parts, canReach), ...caughtInSweep(eye, ahead, parts, canReach)]);
    return throwAll([...reached], (part) => thrownFrom(from, part, cannon.arcRadius, 11, true));
  }
  if (name === 'railGun') {
    const struck = alongShot(parts, view, line!);
    for (const { mannequin, mesh } of struck) mannequin.shatterPart(mesh, grid);
    return { thrown: 0, shattered: struck.map(({ middle, mannequin }) => ({ at: middle, colour: mannequin.kind.colour })) };
  }
  // These stop at the first thing they hit, and a mannequin that still stands comes first.
  if (caught.length) return { thrown: 0, shattered: [] };
  if (name === 'cleaver') return throwAll(nearestToCleaver(parts, view), () => thrownAlong(ahead, 0.6, between(1.6, 2.4), 1.3, 7));
  if (name === 'machineGun') return throwAll(aroundImpact(parts, view, line!), () => thrownAlong(ahead, 1.4, between(1.8, 3.4), 1, 18));
  return throwAll(alongShot(parts, view, line!).slice(0, 1), () => thrownAlong(ahead, 3.2, 2.4, 0.4, 16));
}

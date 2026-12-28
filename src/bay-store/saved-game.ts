import type { Point } from '../building-dimensions';
import type { StoreYear } from './departments';
import { floorChallenges } from './floor-challenges';
import type { SavedDisplays } from './goods/floor-displays';
import type { Phase, Practice } from './instructions';
import type { SavedMarks } from './shot-marks';
import type { WeaponName } from './weapons';

export interface SavedMannequin { place: Point; damage: number; awake: boolean; /** How it lies, as a quaternion, once it is down. */ lying: number[] | null; /** Where each part lies, when it was blown up. */ pieces: number[][] | null }
export interface SavedGame {
  version: 1;
  year: StoreYear;
  challenge: number;
  phase: Phase;
  place: Point;
  yaw: number;
  pitch: number;
  health: number;
  energy: number;
  collected: WeaponName[];
  held: WeaponName | null;
  practice: Practice;
  mannequins: SavedMannequin[][];
  boss: { assembledAt: Point; place: Point; damage: number } | null;
  marks?: SavedMarks;
  /** The displays of each floor reached so far. */
  displays?: SavedDisplays[];
}

const gameKey = 'mannequin-game';
const openKey = 'mannequin-game-is-open';

/** Some browsers refuse storage, in private windows for example. The game then runs without saving. */
function attempt<T>(work: () => T): T | null {
  try {
    return work();
  } catch {
    return null;
  }
}

export function readSavedGame(text = attempt(() => localStorage.getItem(gameKey))): SavedGame | null {
  const saved = text ? attempt(() => JSON.parse(text) as SavedGame) : null;
  const usable = saved?.version === 1 && (saved.year === 1921 || saved.year === 1977) && saved.challenge in floorChallenges && saved.health > 0 && saved.mannequins?.length === saved.challenge + 1;
  return usable ? saved : null;
}
export const saveGame = (game: SavedGame) => attempt(() => localStorage.setItem(gameKey, JSON.stringify(game)));
export const forgetGame = () => attempt(() => localStorage.removeItem(gameKey));

/** Remembers for this browser tab that the game was on the screen, so that a reload opens it again. */
export const rememberOpen = (open: boolean) => attempt(() => (open ? sessionStorage.setItem(openKey, 'yes') : sessionStorage.removeItem(openKey)));
export const wasOpen = () => attempt(() => sessionStorage.getItem(openKey)) === 'yes';

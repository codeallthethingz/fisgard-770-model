import { weapons, type Weapon, type WeaponName } from './weapons';
import { usesTouch } from '../screen-kind';
import { instructionFor, type Progress } from './instructions';

const element = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

export const controlsHelp = usesTouch
  ? 'Left thumb: walk, and push further to run. Right thumb: drag to look. Hold Fire, in the middle, to shoot. Tap a weapon to change to it. Jump also presses the button you look at, and is then called Use. There is more to see with the phone held sideways.'
  : 'W A S D or arrow keys to move, Shift to run, mouse to look, click to fire, 1 to 6 to change weapons. The space bar jumps, and presses the button you look at.';

export interface Message { title: string; text: string; button: string; afterwards?: () => void; canStartOver?: boolean; besideDinner?: boolean }
interface Status { floor: string; left: string; health: number; energy: number; armed: boolean; collected: WeaponName[]; held: Weapon | null; /** Whether the player looks at something that the space bar uses. */ canUse: boolean; progress: Progress; /** Clockwise from straight ahead, in radians. */ direction: number | null }

/** The words, bars and buttons over the game. */
export class GameScreen {
  private afterwards: () => void = () => undefined;

  private weaponSlots = weapons.map(({ label }, i) => {
    const slot = document.createElement('li');
    slot.append(Object.assign(document.createElement('kbd'), { textContent: String(i + 1) }), Object.assign(document.createElement('span'), { textContent: label }));
    return slot;
  });

  constructor(private actions: { resume(): void; startOver(): void; leave(): void }) {
    element('game-weapons').append(...this.weaponSlots);
    element('game-resume').addEventListener('click', () => {
      this.afterwards();
      actions.resume();
    });
    element('game-start-over').addEventListener('click', () => {
      this.actions.startOver();
      actions.resume();
    });
    element('game-leave').addEventListener('click', () => actions.leave());
  }

  open(shown: boolean) {
    document.body.classList.toggle('playing', shown);
    element('game').hidden = !shown;
  }

  showMessage({ title, text, button, afterwards = () => undefined, canStartOver = false, besideDinner = false }: Message) {
    this.afterwards = afterwards;
    element('game-title').textContent = title;
    element('game-text').textContent = text;
    element('game-resume').textContent = button;
    element('game-start-over').hidden = !canStartOver;
    element('game-message').classList.toggle('beside-dinner', besideDinner);
    element('game-message').hidden = false;
  }
  /** Presses the first button of the message. */
  pressButton() { element('game-resume').click(); }
  hideMessage() { element('game-message').hidden = true; }

  /** Shows what the elevator operator says, long enough to read. */
  announce(text: string) {
    element('game-announcement').textContent = text;
    element('game-announcement').animate([{ opacity: 0 }, { opacity: 1, offset: 0.04 }, { opacity: 1, offset: 0.93 }, { opacity: 0 }], 9000);
  }

  flashHurt() { element('game-hurt').animate([{ opacity: 0.3 }, { opacity: 0 }], 350); }

  showStatus({ floor, left, health, energy, armed, collected, held, canUse, progress, direction }: Status) {
    element('game-status').hidden = element('game-crosshair').hidden = !armed;
    element('game-floor').textContent = floor;
    element('game-left').textContent = left;
    element<HTMLMeterElement>('game-health').value = health;
    element<HTMLMeterElement>('game-energy').value = energy;
    element('game-weapons').hidden = !armed;
    weapons.forEach((weapon, i) => {
      this.weaponSlots[i].classList.toggle('collected', collected.includes(weapon.name));
      this.weaponSlots[i].classList.toggle('held', weapon === held);
    });
    const instruction = instructionFor(progress, usesTouch);
    element('touch-jump').textContent = canUse ? 'Use' : 'Jump';
    element('touch-fire').hidden = !armed || !held;
    element('touch-stick').hidden = element('touch-jump').hidden = !armed;
    // Written only when it changes, so that screen readers do not repeat it.
    if (element('game-instruction').textContent !== instruction) element('game-instruction').textContent = instruction;
    element('game-instruction').hidden = !instruction;
    element('game-direction').hidden = direction === null;
    if (direction !== null) element('game-direction').style.rotate = `${direction}rad`;
  }
}

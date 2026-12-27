const element = (id: string) => document.getElementById(id)!;

interface Actions { look(right: number, down: number): void; pressFire(): void; releaseFire(): void; pressSpace(): void; chooseWeapon(number: number): void; pause(): void }
/** What one finger does until it is lifted, and where it last was. */
interface Finger { does: 'walk' | 'look' | 'fire'; x: number; y: number }

/** Pixels from the middle of the stick to its rim. */
const stickReach = 48;
/** Pushed this many times further than the rim, the stick makes the player run. */
const runsBeyond = 1.35;

/**
 * Playing with the fingers: the left part of the screen holds a stick that appears under the thumb, and dragging anywhere
 * else looks around. The fire button can be dragged as well, to aim while firing.
 */
export class TouchControls {
  walking = { forward: 0, right: 0, running: false };
  private fingers = new Map<number, Finger>();
  private stickCentre = { x: 0, y: 0 };

  constructor(private actions: Actions) {
    const surface = element('touch-controls');
    // Keeps the browser from selecting text, zooming, and sending mouse clicks after a tap.
    surface.addEventListener('touchstart', (event) => event.preventDefault(), { passive: false });
    surface.addEventListener('pointerdown', (event) => this.touch(event));
    const weaponList = element('game-weapons');
    weaponList.addEventListener('pointerdown', ({ target }) => {
      const weapon = (target as Element).closest('li');
      if (weapon && !surface.hidden) actions.chooseWeapon([...weaponList.children].indexOf(weapon) + 1);
    });
    surface.addEventListener('pointermove', (event) => this.drag(event));
    for (const lifted of ['pointerup', 'pointercancel'] as const) surface.addEventListener(lifted, (event) => this.lift(event.pointerId));
  }

  show(shown: boolean) {
    element('touch-controls').hidden = !shown;
    if (!shown) for (const id of [...this.fingers.keys()]) this.lift(id);
  }

  private touch(event: PointerEvent) {
    const { pointerId, clientX: x, clientY: y } = event;
    const on = (id: string) => (event.target as Element).closest(`#${id}`);
    if (on('touch-pause')) return this.actions.pause();
    if (on('touch-jump')) return this.actions.pressSpace();
    if (on('touch-fire')) {
      this.fingers.set(pointerId, { does: 'fire', x, y });
      this.actions.pressFire();
      return;
    }
    const isWalking = [...this.fingers.values()].some(({ does }) => does === 'walk');
    if (x > innerWidth * 0.45 || isWalking) {
      this.fingers.set(pointerId, { does: 'look', x, y });
      return;
    }
    this.fingers.set(pointerId, { does: 'walk', x, y });
    this.stickCentre = { x, y };
    Object.assign(element('touch-stick').style, { left: `${x}px`, top: `${y}px`, bottom: 'auto' });
    element('touch-stick').classList.add('held');
  }

  private drag({ pointerId, clientX, clientY }: PointerEvent) {
    const finger = this.fingers.get(pointerId);
    if (!finger) return;
    if (finger.does === 'walk') this.pushStick(clientX - this.stickCentre.x, clientY - this.stickCentre.y);
    else this.actions.look(clientX - finger.x, clientY - finger.y);
    Object.assign(finger, { x: clientX, y: clientY });
  }

  private pushStick(right: number, down: number) {
    const pushed = Math.hypot(right, down) / stickReach;
    const share = 1 / (stickReach * Math.max(1, pushed));
    this.walking = { forward: -down * share, right: right * share, running: pushed > runsBeyond };
    element('touch-thumb').style.translate = `${right * share * stickReach}px ${down * share * stickReach}px`;
    element('touch-stick').classList.toggle('running', this.walking.running);
  }

  private lift(pointerId: number) {
    const does = this.fingers.get(pointerId)?.does;
    this.fingers.delete(pointerId);
    if (does === 'fire') this.actions.releaseFire();
    if (does !== 'walk') return;
    this.pushStick(0, 0);
    element('touch-stick').classList.remove('held');
    element('touch-stick').removeAttribute('style');
  }
}

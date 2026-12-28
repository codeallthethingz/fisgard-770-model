import { storeMaterials } from '../fixtures';
import { herringbone } from '../goods/fitting-shapes';
import { shade } from './surface-shading';

/** Lays a wooden floor and gives the walls and columns the unevenness of plaster and paint. */
export function dressRooms() {
  const { floor, wall, cream, linen, steel, oak } = storeMaterials;
  shade(floor, { flooring: { picture: herringbone(), metres: 2.2 } });
  for (const painted of [wall, cream, linen]) shade(painted, { mottled: true });
  for (const plain of [steel, oak]) shade(plain);
}

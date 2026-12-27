import type { StoreFloor, StoreYear } from './departments';

const asSpoken = (name: string) => name.toLowerCase().replace('victorian restaurant', 'the Victorian Restaurant');

/** What the elevator operator calls out: "Third floor: rugs, linoleum, cushions and draperies, and more killer mannequins. Good luck!" */
export function floorAnnouncement({ name, departments }: StoreFloor, year: StoreYear, isLast: boolean): string {
  const mannequins = isLast ? 'the last of the killer mannequins' : 'more killer mannequins';
  const goods = departments[year].slice(0, 4).map((department) => asSpoken(department.name));
  return goods.length ? `${name}: ${goods.join(', ')}, and ${mannequins}. Good luck!` : `${name}: nothing for sale, only ${mannequins}. Good luck!`;
}

/** The recording of that announcement in public/voice. Record it again when the text above or the departments change. */
export const announcementRecording = ({ name }: StoreFloor, year: StoreYear) => `${year}-${name.toLowerCase().replace(' ', '-')}`;

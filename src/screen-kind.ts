/** A window as small as a phone's, held upright or sideways. The same condition is in style.css. */
export const phoneSized = matchMedia('(max-width: 640px), (max-height: 500px)');
/** Whether a finger, not a mouse, is the main way to point. */
export const usesTouch = matchMedia('(pointer: coarse)').matches;

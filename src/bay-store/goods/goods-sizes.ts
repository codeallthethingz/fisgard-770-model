import sizes from './goods-sizes.json';

export type GoodsName = keyof typeof sizes;
/** Metres. `tinted` goods are pale and take any dye; light passes through those that `scatters`. */
export interface GoodsSize { width: number; height: number; depth: number; tinted?: boolean; scatters?: boolean }
export const goodsSizes: Record<GoodsName, GoodsSize> = sizes;

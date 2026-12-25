import type { Kind } from '../engine/types';

const AND = 'M8 3h7a7 7 0 0 1 0 14H8z', OR = 'M7 3c7 0 12.5 1.5 16 7-3.500 5.500-9 7-16 7 3-5 3-9 0-14z', DOT = 'M26.500 10a1.800 1.800 0 1 1-3.600 0a1.800 1.800 0 1 1 3.600 0';
/** Line drawings of all parts in a box of 30 by 20. The gates are the shapes used in circuit diagrams. The same lines are printed on the 3D parts. */
export const SYMBOL: Record<Kind, string> = {
  and: AND, or: OR, not: 'M8 3v14l13-7zM24.700 10a1.800 1.800 0 1 1-3.600 0a1.800 1.800 0 1 1 3.600 0', nand: `${AND}${DOT.replace('M26.500', 'M25.700')}`, nor: `${OR}${DOT.replace('M26.500', 'M26.700')}`, xor: `${OR}M3.500 3c3 5 3 9 0 14`,
  switch: 'M9 13h12v5H9zM15 13l4.500-9.500M19.500 2a1.500 1.500 0 1 0 .01 0', button: 'M7 14h16v4H7zM10.500 14v-3h9v3M15 2.500v5M12.500 5.500L15 8l2.500-2.500', dial: 'M15 3a7 7 0 1 0 .01 0M15 10l3.500-4M6 17l1.500-1.500M24 17l-1.500-1.500',
  clock: 'M4 15h5V5h6v10h6V5h5', lamp: 'M15 4a6 6 0 1 0 .01 0M10.800 5.800l8.400 8.400M19.200 5.800l-8.400 8.400', digit: 'M10 3h10v14H10zM10 10h10',
  split: 'M4 10h8M12 3v14M12 3h13M12 7.700h13M12 12.300h13M12 17h13', join: 'M26 10h-8M18 3v14M18 3H5M18 7.700H5M18 12.300H5M18 17H5', full: 'M6 3h18v14H6zM15 6v8M11 10h8', adder: 'M6 2.500l18 4.500v6L6 17.500V12l3-2-3-2zM16.500 7.500v5M14 10h5', pick: 'M10 2.500l10 4v7l-10 4zM5 6h5M5 14h5M20 10h5M10 6l10 4',
  reg: 'M5 5h20v10H5zM10 5v10M15 5v10M20 5v10', count: 'M5 5h20v10H5zM9 10h4M11 8v4M18 8l1.500-1v6', ram: 'M6 2.500h18v15H6zM6 7.500h18M6 12.500h18M12 2.500v15M18 2.500v15', prog: 'M8 2.500h14v15H8zM11 6h4M18 6h1.500M11 10h1.500M15 10h4.500M11 14h8', dec: 'M7 2.500h10v15H7zM17 5h7M17 8.300h7M17 11.700h7M17 15h7M3 10h4',
};
export const FRAME = [30, 20] as const;

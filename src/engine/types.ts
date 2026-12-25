/** Gates with two inputs that can be exchanged for one another. */
export type Gate2 = 'and' | 'or' | 'nand' | 'nor' | 'xor';
export type Gate = 'not' | Gate2;
export type Kind =
  | 'switch' | 'button' | 'dial' | 'clock' | 'lamp' | 'digit'
  | Gate
  | 'split' | 'join' | 'full' | 'adder' | 'pick'
  | 'reg' | 'count' | 'ram' | 'prog' | 'dec';

/** A part on the board. `x` and `y` are the grid cell of its upper left corner; y points down, as on a page. */
export interface Part {
  id: string; kind: Kind; x: number; y: number;
  /** Letter or number printed beside switches, lamps and some chips. The same in every language. */ name?: string;
  /** Position of a switch (0 or 1) or a dial (0 to 15). */ v?: number;
  /** Belongs to the task and cannot be taken away. */ fixed?: true;
  /** Burnt out: every output stays 0. */ dead?: true;
  /** Program memory only: 16 lines, each `operation * 16 + number`. */ code?: number[];
}
/** A cable from an output to an input, both written as "part.pin". An input holds one cable, an output any number. */
export interface Wire { from: string; to: string }
export interface Board { w: number; h: number; parts: Part[]; wires: Wire[] }

export type Params = Record<string, string | number>;
export type Action =
  | { t: 'add'; kind: Kind; id?: string; x?: number; y?: number }
  | { t: 'remove' | 'fresh'; id: string }
  | { t: 'move'; id: string; x: number; y: number }
  /** The two ends of a cable, in any order. A cable that is already in the input is replaced. */
  | { t: 'wire'; a: string; b: string }
  | { t: 'cut'; to: string }
  | { t: 'swap'; id: string; kind: Gate2 }
  | { t: 'set'; id: string; v: number }
  | { t: 'code'; id: string; code: number[] };
export interface Result { ok: boolean; board: Board; code: string; p: Params }

/** What a player can do to a running board without rebuilding it. */
export type Deed = { d: 'set'; id: string; v: number } | { d: 'push'; id: string } | { d: 'run' };

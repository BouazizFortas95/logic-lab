import type { Gate } from './types';

/**
 * What a gate reads at an input that has no cable. `other` is what arrives at its second input, or null if that one is
 * open too (and always for NOT, which has only one).
 *
 * TODO(human): decide what an open input means. The default is what most simulators do: no cable, no signal, so 0.
 */
export function open(kind: Gate, other: 0 | 1 | null): 0 | 1 {
  void kind; void other;
  return 0;
}

/**
 * Contrat « manette » de la librairie : un instantané compatible `GamepadSnapshot` (API Gamepad standard du
 * navigateur), avec un indice et un id. La manette virtuelle s'expose sous cette forme pour être enregistrée
 * comme manette « extra » dans le registre de l'hôte (ex. `registerExtraGamepad` d'un jeu Phaser), ou lue
 * directement via `VirtualPad.snapshot()`.
 */

/** Indices des boutons du mapping standard utilisés par la manette virtuelle. */
export const STANDARD_BUTTON = {
  A: 0,
  B: 1,
  X: 2,
  Y: 3,
  START: 9,
} as const;

/** Bouton d'une manette, tel que lu par l'API Gamepad. */
export interface GamepadButtonSnapshot {
  readonly pressed: boolean;
  readonly value: number;
}

/**
 * Instantané minimal d'une manette (sous-ensemble de l'API Gamepad standard du navigateur :
 * `navigator.getGamepads()` retourne des objets compatibles avec cette interface).
 */
export interface GamepadSnapshotLike {
  readonly axes: readonly number[];
  readonly buttons: readonly GamepadButtonSnapshot[];
  /** Mapping annoncé : `'standard'` ou `''` (manette non standard). */
  readonly mapping?: string;
}

/** Manette (vraie ou virtuelle) telle que lue par la librairie. */
export interface VirtualGamepad extends GamepadSnapshotLike {
  readonly index: number;
  readonly id: string;
  /** `undefined` est traité comme connectée. */
  readonly connected?: boolean;
}

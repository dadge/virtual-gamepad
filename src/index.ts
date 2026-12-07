/**
 * virtual-gamepad — manette virtuelle tactile pour jeux web.
 *
 * Zéro dépendance, DOM natif, TypeScript strict. La manette virtuelle (stick analogique à gauche, losange
 * A / B / X / Y à droite, pause en haut au centre) s'expose comme une manette STANDARD de l'API Gamepad
 * (indice `VIRTUAL_PAD_INDEX`), enregistrable comme manette « extra » dans le moteur d'entrées de l'hôte
 * (Phaser ou autre), ou lisible directement via `handle.pad.snapshot()`.
 *
 * Usage minimal :
 * ```ts
 * import { installTouchControls } from 'virtual-gamepad';
 * const handle = installTouchControls({
 *   labels: { padName: 'Manette virtuelle', group: 'Contrôles tactiles', stick: 'Stick', a: 'Action', b: 'Retour', x: 'Appeler', y: 'Spécial', pause: 'Pause' },
 *   registerExtraGamepad: (getter) => myGamepadRegistry.register(getter), // optionnel
 * });
 * ```
 */
export { STANDARD_BUTTON, type VirtualGamepad } from './gamepad.js';
export {
  computeMobileUi,
  isPortrait,
  parseTouchParam,
  shouldShowVirtualPad,
  type MobileEnvironment,
  type MobileUiState,
  type TouchParam,
  type VirtualPadVisibilityInput,
} from './device.js';
export { readEnvironment } from './env.js';
export {
  BUTTON_SLIDE_TOLERANCE,
  STICK_DEAD_ZONE,
  VIRTUAL_BUTTONS,
  VIRTUAL_BUTTON_INDEX,
  VIRTUAL_PAD_BUTTON_COUNT,
  VIRTUAL_PAD_INDEX,
  VirtualPad,
  computeStick,
  hasRealGamepad,
  isInsideCircle,
  type StickReading,
  type VirtualButton,
  type VirtualPadOptions,
  type VirtualPadSnapshot,
} from './virtualPad.js';
export {
  installTouchControls,
  setVirtualPadSuspended,
  type TouchControlsHandle,
  type TouchControlsOptions,
  type TouchLabels,
} from './touchControls.js';

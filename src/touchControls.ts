/**
 * Manette virtuelle tactile — couche DOM (mince) de la librairie `virtual-gamepad`.
 *
 * Toute la logique (état des boutons par pointeur, stick → axes, instantané de manette standard) est dans
 * `virtualPad.ts` (pure, testée). Ce fichier ne fait que :
 *  - créer les éléments DOM (stick à gauche ; losange A / B / X / Y à droite ; bouton pause en haut au centre) ;
 *  - brancher les Pointer Events (multi-touch : chaque contrôle suit SON pointerId via `setPointerCapture`) ;
 *  - mettre à jour l'aspect (enfoncé) et décider de l'affichage (tactile + paysage, ou paramètre `?touch=1` ;
 *    masquée dès qu'une vraie manette est connectée ; `?touch=0` la force cachée) avec `shouldShowVirtualPad` ;
 *  - suivre l'élément plein écran (l'overlay y est rattaché, puis revient dans `<body>` à la sortie).
 *
 * Branchement sur le moteur d'entrées de l'hôte, au choix :
 *  - option `registerExtraGamepad` : la manette virtuelle est enregistrée comme manette « extra » (indice
 *    `VIRTUAL_PAD_INDEX`) dans le registre de l'hôte (ex. celui d'un jeu Phaser) : menus, jeu et pause la lisent
 *    comme une vraie manette, sans aucun code supplémentaire ;
 *  - ou lecture directe : `handle.pad.snapshot()` / `handle.pad.asExtraGamepad()`.
 *
 * Libellés (`labels`) fournis par l'hôte ; `handle.setLabels(...)` au changement de langue.
 * Hook optionnel `onVisibilityChange(shown, realGamepadIndices)` quand l'overlay apparaît / disparaît
 * (ex. réattribuer un joueur à une vraie manette apparue).
 *
 * Aucune erreur ne doit jamais empêcher de jouer : tout est protégé (`installTouchControls` retourne null en cas d'échec).
 */
import { computeMobileUi, isPortrait, parseTouchParam, shouldShowVirtualPad, type TouchParam } from './device.js';
import { readEnvironment } from './env.js';
import type { VirtualGamepad } from './gamepad.js';
import {
  BUTTON_SLIDE_TOLERANCE,
  VIRTUAL_PAD_INDEX,
  VirtualPad,
  hasRealGamepad,
  isInsideCircle,
  type VirtualButton,
} from './virtualPad.js';

/** Attribut posé sur `<html>` par `setVirtualPadSuspended(true)` ; relu par le sondage de `installTouchControls`. */
const SUSPEND_ATTR = 'data-vp-suspended';

/**
 * Demande (ou lève la demande de) masquage temporaire de la manette virtuelle (ex. un écran qui affiche un QR code
 * ou la caméra : le stick translucide recouvrirait des modules). Prise en compte au prochain sondage (≤ `POLL_MS`),
 * à `refresh()` ou au redimensionnement. Sans effet hors navigateur.
 */
export function setVirtualPadSuspended(suspended: boolean): void {
  try {
    if (typeof document === 'undefined') return;
    if (suspended) document.documentElement.setAttribute(SUSPEND_ATTR, '');
    else document.documentElement.removeAttribute(SUSPEND_ATTR);
  } catch {
    /* jamais bloquant */
  }
}

/** Période (ms) du sondage léger des vraies manettes (certains navigateurs n'émettent pas `gamepadconnected` sans appui). */
const POLL_MS = 500;
/** Durée (ms) du retour haptique à l'appui d'un bouton. */
const HAPTIC_MS = 10;

const STYLE = `
#touch-controls {
  position: fixed; inset: 0; z-index: 800; pointer-events: none; overflow: hidden;
  --vp-base: clamp(88px, min(30vmin, 28vw), 150px);
  --vp-margin: 16px;
  --vp-rest: 0.45;
  font-family: 'Trebuchet MS', 'Segoe UI', sans-serif;
  touch-action: none; -webkit-user-select: none; user-select: none; -webkit-touch-callout: none;
}
#touch-controls[hidden] { display: none; }
#touch-controls * { box-sizing: border-box; touch-action: none; -webkit-user-select: none; user-select: none; -webkit-tap-highlight-color: transparent; }
#touch-controls .vp-stick {
  position: absolute; pointer-events: auto; width: var(--vp-base); height: var(--vp-base); border-radius: 50%;
  left: calc(env(safe-area-inset-left, 0px) + var(--vp-margin)); bottom: calc(env(safe-area-inset-bottom, 0px) + var(--vp-margin));
  background: rgba(240, 226, 176, 0.14); border: 2px solid rgba(240, 226, 176, 0.75); opacity: var(--vp-rest);
}
#touch-controls .vp-stick::before { content: ''; position: absolute; inset: -30%; border-radius: 50%; }
#touch-controls .vp-knob {
  position: absolute; left: 50%; top: 50%; width: calc(var(--vp-base) * 0.43); height: calc(var(--vp-base) * 0.43);
  margin: calc(var(--vp-base) * -0.215) 0 0 calc(var(--vp-base) * -0.215); border-radius: 50%; pointer-events: none;
  background: rgba(255, 210, 122, 0.6); border: 2px solid rgba(255, 232, 176, 0.95);
  transform: translate(var(--kx, 0px), var(--ky, 0px));
}
#touch-controls .vp-cluster {
  position: absolute; pointer-events: none; width: calc(var(--vp-base) * 1.25); height: calc(var(--vp-base) * 1.25);
  right: calc(env(safe-area-inset-right, 0px) + var(--vp-margin)); bottom: calc(env(safe-area-inset-bottom, 0px) + var(--vp-margin));
}
#touch-controls .vp-btn {
  position: absolute; pointer-events: auto; display: flex; align-items: center; justify-content: center; border-radius: 50%;
  width: var(--s); height: var(--s); left: calc(var(--cx) - var(--s) / 2); top: calc(var(--cy) - var(--s) / 2);
  background: rgba(11, 10, 20, 0.55); border: 2px solid rgba(240, 226, 176, 0.75); color: #f0e2b0;
  font-weight: 700; font-size: calc(var(--s) * 0.5); line-height: 1; opacity: var(--vp-rest);
  transition: transform 60ms ease-out, opacity 60ms ease-out, background-color 60ms ease-out;
}
#touch-controls .vp-btn::before { content: ''; position: absolute; inset: -12%; border-radius: 50%; }
#touch-controls .vp-a { --s: calc(var(--vp-base) * 0.5); --cx: calc(var(--vp-base) * 0.625); --cy: calc(var(--vp-base) * 0.995); border-color: #ffd27a; color: #ffd27a; }
#touch-controls .vp-b { --s: max(44px, calc(var(--vp-base) * 0.4)); --cx: calc(var(--vp-base) * 0.995); --cy: calc(var(--vp-base) * 0.625); }
#touch-controls .vp-y { --s: max(44px, calc(var(--vp-base) * 0.4)); --cx: calc(var(--vp-base) * 0.625); --cy: calc(var(--vp-base) * 0.255); }
#touch-controls .vp-x { --s: max(44px, calc(var(--vp-base) * 0.4)); --cx: calc(var(--vp-base) * 0.255); --cy: calc(var(--vp-base) * 0.625); }
#touch-controls .vp-pause {
  --s: clamp(34px, calc(var(--vp-base) * 0.34), 46px); position: absolute; pointer-events: auto; border-radius: 50%;
  width: var(--s); height: var(--s); top: calc(env(safe-area-inset-top, 0px) + 8px); left: 50%; margin-left: calc(var(--s) / -2);
  display: flex; align-items: center; justify-content: center; opacity: var(--vp-rest);
  background: rgba(11, 10, 20, 0.55); border: 2px solid rgba(240, 226, 176, 0.75);
  transition: transform 60ms ease-out, opacity 60ms ease-out, background-color 60ms ease-out;
}
#touch-controls .vp-pause::before { content: ''; position: absolute; inset: -20%; border-radius: 50%; }
#touch-controls .vp-icon { width: 58%; height: 58%; pointer-events: none; }
#touch-controls .vp-letter { pointer-events: none; }
#touch-controls .vp-btn.vp-down, #touch-controls .vp-pause.vp-down { opacity: 1; transform: scale(1.14); background: rgba(255, 210, 122, 0.45); }
#touch-controls .vp-stick.vp-down { opacity: 0.9; }
@media (prefers-reduced-motion: reduce) { #touch-controls .vp-btn, #touch-controls .vp-pause { transition: none; } }
`;

/** Icône pause (deux barres). */
const PAUSE_ICON = `<svg class="vp-icon" viewBox="0 0 24 24" fill="#f0e2b0" aria-hidden="true" focusable="false"><rect x="6" y="4.5" width="4.2" height="15" rx="1.2"/><rect x="13.8" y="4.5" width="4.2" height="15" rx="1.2"/></svg>`;

/** Libellés (accessibilité) fournis par l'hôte, dans sa langue. */
export interface TouchLabels {
  /** Nom de la manette, exposé comme `id` de l'instantané (ex. « Manette virtuelle »). */
  padName: string;
  /** aria-label du groupe racine. */
  group: string;
  /** aria-label de la base du stick. */
  stick: string;
  a: string;
  b: string;
  x: string;
  y: string;
  pause: string;
}

/** Options d'installation de la manette virtuelle. */
export interface TouchControlsOptions {
  /** Libellés d'accessibilité (aria-label, nom de la manette). */
  labels: TouchLabels;
  /**
   * Enregistre la manette virtuelle comme manette « extra » de l'hôte (ex. `registerExtraGamepad` d'un jeu
   * Phaser) : elle apparaît dans la liste des manettes à l'indice `VIRTUAL_PAD_INDEX`. Retourne le
   * désenregistrement. Optionnel : sans lui, lire `handle.pad.snapshot()` directement.
   */
  registerExtraGamepad?: (getter: () => VirtualGamepad | null) => () => void;
  /**
   * Liste des manettes (vraies) connectées, pour masquer l'overlay quand une vraie manette est branchée.
   * Défaut : `navigator.getGamepads()` (protégé).
   */
  listGamepads?: () => ArrayLike<VirtualGamepad | null | undefined>;
  /**
   * Appelé quand l'overlay apparaît ou disparaît : `(shown, indices des vraies manettes connectées)`.
   * Sert par ex. à réattribuer un joueur à une vraie manette apparue, ou à reprendre la manette virtuelle
   * quand elle disparaît.
   */
  onVisibilityChange?: (shown: boolean, realGamepadIndices: number[]) => void;
  /** Force le paramètre `?touch=` (défaut : lu dans l'URL de la page). */
  touchParam?: TouchParam;
}

export interface TouchControlsHandle {
  /** La manette virtuelle (logique pure) : `snapshot()`, `asExtraGamepad()`, `setConnected(...)`… */
  readonly pad: VirtualPad;
  /** Remplace les libellés (changement de langue de l'hôte). */
  setLabels(labels: TouchLabels): void;
  /** Force un recalcul de la visibilité (manettes, taille, plein écran, suspension). */
  refresh(): void;
  /** Retire l'overlay, déconnecte la manette et retire les écouteurs. */
  destroy(): void;
}

/** Liste des manettes du navigateur, protégée (Node, contexte non sécurisé, API absente). */
function defaultListGamepads(): ArrayLike<VirtualGamepad | null | undefined> {
  try {
    const nav = navigator as Navigator & { getGamepads?: () => ArrayLike<Gamepad | null> };
    return (typeof nav.getGamepads === 'function' ? nav.getGamepads() : []) as unknown as ArrayLike<VirtualGamepad | null | undefined>;
  } catch {
    return [];
  }
}

function haptic(): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(HAPTIC_MS);
  } catch {
    /* vibration non prise en charge / bloquée : sans importance */
  }
}

/**
 * Installe la manette virtuelle (overlay DOM + manette standard). À appeler une fois au démarrage de la page.
 * Ne lève jamais : retourne `null` en cas d'échec (l'hôte peut alors jouer sans tactile).
 */
export function installTouchControls(opts: TouchControlsOptions): TouchControlsHandle | null {
  try {
    return build(opts);
  } catch {
    return null;
  }
}

function build(opts: TouchControlsOptions): TouchControlsHandle {
  const param = opts.touchParam ?? parseTouchParam(typeof window !== 'undefined' ? window.location.search : '');
  const listGamepads = opts.listGamepads ?? defaultListGamepads;
  const pad = new VirtualPad({ label: opts.labels.padName });
  const unregister = opts.registerExtraGamepad?.(() => pad.asExtraGamepad()) ?? null;

  const style = document.createElement('style');
  style.id = 'touch-controls-style';
  style.textContent = STYLE;

  const root = document.createElement('div');
  root.id = 'touch-controls';
  root.hidden = true;
  root.setAttribute('role', 'group');
  for (const type of ['contextmenu', 'dragstart', 'selectstart']) root.addEventListener(type, (e) => e.preventDefault());

  // ───────────── Éléments ─────────────
  const stick = document.createElement('div');
  stick.className = 'vp-stick';
  stick.setAttribute('role', 'group');
  const knob = document.createElement('div');
  knob.className = 'vp-knob';
  stick.append(knob);

  const cluster = document.createElement('div');
  cluster.className = 'vp-cluster';

  interface ButtonView {
    button: VirtualButton;
    el: HTMLElement;
    /** Pointeurs qui ont commencé sur ce bouton (et le suivent par capture). */
    pointers: Set<number>;
  }
  const views: ButtonView[] = [];
  const makeButton = (button: VirtualButton, className: string, content: string | null, html: string | null): ButtonView => {
    const el = document.createElement('div');
    el.className = className;
    el.setAttribute('role', 'button');
    if (content !== null) {
      const letter = document.createElement('span');
      letter.className = 'vp-letter';
      letter.setAttribute('aria-hidden', 'true');
      letter.textContent = content; // lettre du bouton (A B X Y) : identique dans toutes les langues
      el.append(letter);
    } else if (html !== null) {
      el.innerHTML = html; // SVG statique défini dans ce fichier
    }
    const view: ButtonView = { button, el, pointers: new Set() };
    views.push(view);
    return view;
  };
  const a = makeButton('a', 'vp-btn vp-a', 'A', null);
  const b = makeButton('b', 'vp-btn vp-b', 'B', null);
  const y = makeButton('y', 'vp-btn vp-y', 'Y', null);
  const x = makeButton('x', 'vp-btn vp-x', 'X', null); // X = le vrai X de la manette standard
  const pause = makeButton('pause', 'vp-pause', null, PAUSE_ICON);
  cluster.append(y.el, x.el, b.el, a.el);
  root.append(stick, cluster, pause.el);

  let labels = opts.labels;
  const applyLabels = (): void => {
    pad.setLabel(labels.padName);
    root.setAttribute('aria-label', labels.group);
    stick.setAttribute('aria-label', labels.stick);
    a.el.setAttribute('aria-label', labels.a);
    b.el.setAttribute('aria-label', labels.b);
    y.el.setAttribute('aria-label', labels.y);
    x.el.setAttribute('aria-label', labels.x);
    pause.el.setAttribute('aria-label', labels.pause);
  };
  applyLabels();

  // ───────────── Aspect ─────────────
  const setKnob = (kx: number, ky: number): void => {
    knob.style.setProperty('--kx', `${kx.toFixed(1)}px`);
    knob.style.setProperty('--ky', `${ky.toFixed(1)}px`);
  };
  const render = (): void => {
    for (const v of views) {
      const down = pad.isButtonDown(v.button);
      v.el.classList.toggle('vp-down', down);
      v.el.setAttribute('aria-pressed', down ? 'true' : 'false');
    }
    stick.classList.toggle('vp-down', pad.isStickActive());
    if (!pad.isStickActive()) setKnob(0, 0);
  };

  // ───────────── Stick ─────────────
  let stickPointer: number | null = null;
  let stickCx = 0;
  let stickCy = 0;
  let stickRadius = 1;
  /** Fraction du débattement des axes utilisée visuellement : le bouton du stick reste DANS la base (rayon - rayon du bouton). */
  let knobTravel = 1;
  stick.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const rect = stick.getBoundingClientRect();
    stickCx = rect.left + rect.width / 2;
    stickCy = rect.top + rect.height / 2;
    stickRadius = rect.width / 2;
    knobTravel = rect.width > 0 ? Math.max(0, 1 - knob.offsetWidth / rect.width) : 1;
    const r = pad.beginStick(e.pointerId, e.clientX - stickCx, e.clientY - stickCy, stickRadius);
    if (!r) return;
    stickPointer = e.pointerId;
    try {
      stick.setPointerCapture(e.pointerId);
    } catch {
      /* capture impossible (pointeur déjà terminé) */
    }
    setKnob(r.knobX * knobTravel, r.knobY * knobTravel);
    render();
  });
  stick.addEventListener('pointermove', (e) => {
    if (e.pointerId !== stickPointer) return;
    e.preventDefault();
    const r = pad.moveStick(e.pointerId, e.clientX - stickCx, e.clientY - stickCy, stickRadius);
    if (r) setKnob(r.knobX * knobTravel, r.knobY * knobTravel);
  });
  const endStick = (e: PointerEvent): void => {
    if (e.pointerId !== stickPointer) return;
    stickPointer = null;
    pad.releasePointer(e.pointerId);
    render();
  };
  stick.addEventListener('pointerup', endStick);
  stick.addEventListener('pointercancel', endStick);
  stick.addEventListener('lostpointercapture', endStick);

  // ───────────── Boutons ─────────────
  for (const v of views) {
    const { el, button, pointers } = v;
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (!pad.pressButton(e.pointerId, button)) return;
      pointers.add(e.pointerId);
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        /* capture impossible */
      }
      haptic();
      render();
    });
    el.addEventListener('pointermove', (e) => {
      if (!pointers.has(e.pointerId)) return;
      // Sous capture, `pointerleave` ne part pas : on teste la position (glisser hors du bouton le relâche, y revenir le ré-appuie).
      // Le centre vient du rectangle (le `scale` d'appui est centré), le rayon de `offsetWidth` (insensible aux transformations).
      const rect = el.getBoundingClientRect();
      const inside = isInsideCircle(
        e.clientX,
        e.clientY,
        rect.left + rect.width / 2,
        rect.top + rect.height / 2,
        (el.offsetWidth / 2) * BUTTON_SLIDE_TOLERANCE,
      );
      if (inside && !pad.isPointerActive(e.pointerId)) {
        if (pad.pressButton(e.pointerId, button)) {
          haptic();
          render();
        }
      } else if (!inside && pad.isPointerActive(e.pointerId)) {
        pad.releasePointer(e.pointerId);
        render();
      }
    });
    const end = (e: PointerEvent): void => {
      if (!pointers.delete(e.pointerId)) return;
      pad.releasePointer(e.pointerId);
      render();
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('lostpointercapture', end);
  }

  // ───────────── Relâchement général / visibilité ─────────────
  const releaseEverything = (): void => {
    pad.releaseAll();
    stickPointer = null;
    for (const v of views) v.pointers.clear();
    render();
  };

  let visible = false;
  let lastLandscape: boolean | null = null;
  const update = (): void => {
    try {
      const env = readEnvironment();
      const landscape = !isPortrait(env.width, env.height);
      if (lastLandscape !== null && landscape !== lastLandscape) releaseEverything(); // rotation
      lastLandscape = landscape;
      const realGamepad = hasRealGamepad(listGamepads());
      const next = shouldShowVirtualPad({
        touch: computeMobileUi(env).touch,
        landscape,
        param,
        realGamepad,
        suspended: document.documentElement.hasAttribute(SUSPEND_ATTR),
      });
      if (next === visible) return;
      visible = next;
      if (!next) releaseEverything(); // masquée : manette déconnectée ET aucun appui résiduel
      pad.setConnected(next);
      root.hidden = !next;
      try {
        opts.onVisibilityChange?.(next, listGamepads().length ? Array.from(listGamepads()).filter((g): g is VirtualGamepad => !!g && (g.connected ?? true) && g.index < VIRTUAL_PAD_INDEX).map((g) => g.index) : []);
      } catch {
        /* jamais bloquant */
      }
    } catch {
      /* jamais bloquant */
    }
  };

  const onBlur = (): void => releaseEverything();
  const onOrientation = (): void => {
    releaseEverything();
    update();
  };
  const onVisibility = (): void => {
    if (document.visibilityState !== 'visible') releaseEverything();
    update();
  };
  // Écouteurs (retirés par `destroy`)
  const listen = <T extends EventTarget>(target: T | undefined | null, type: string, fn: () => void): void => {
    if (!target) return;
    target.addEventListener(type, fn);
    cleanups.push(() => target.removeEventListener(type, fn));
  };
  const cleanups: Array<() => void> = [];
  listen(window, 'blur', onBlur);
  listen(window, 'pagehide', onBlur);
  listen(window, 'orientationchange', onOrientation);
  listen(document, 'visibilitychange', onVisibility);
  listen(window, 'resize', update);
  listen(window.visualViewport, 'resize', update);
  // Plein écran : seul l'élément plein écran et ses descendants sont rendus ; l'overlay doit donc y être rattaché,
  // puis revenir dans <body> à la sortie. Le déplacement dans le DOM coupe les captures de pointeur : on relâche tout.
  const reparent = (): void => {
    try {
      const doc = document as Document & { webkitFullscreenElement?: Element | null };
      const host = doc.fullscreenElement ?? doc.webkitFullscreenElement ?? document.body;
      if (root.parentNode !== host) {
        releaseEverything();
        host.append(root);
      }
    } catch {
      /* jamais bloquant */
    }
  };
  const onFullscreen = (): void => {
    reparent();
    update();
  };
  listen(document, 'fullscreenchange', onFullscreen);
  listen(document, 'webkitfullscreenchange', onFullscreen);
  listen(window, 'gamepadconnected', update);
  listen(window, 'gamepaddisconnected', update);
  const timer = window.setInterval(update, POLL_MS);

  document.head.append(style);
  document.body.append(root);
  update();

  return {
    pad,
    setLabels(next: TouchLabels): void {
      labels = next;
      applyLabels();
    },
    refresh(): void {
      update();
    },
    destroy(): void {
      window.clearInterval(timer);
      for (const c of cleanups) c();
      unregister?.();
      releaseEverything();
      pad.setConnected(false);
      root.remove();
      style.remove();
    },
  };
}

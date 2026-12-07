// @vitest-environment happy-dom
/**
 * Tests de l'overlay DOM de la manette virtuelle (happy-dom) : installation, libellés, événements pointer
 * simulés sur un bouton et sur le stick, visibilité (forçage `touchParam`, suspension, vraie manette),
 * enregistrement comme manette « extra », destroy propre.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { installTouchControls, setVirtualPadSuspended, type TouchControlsHandle, type TouchLabels } from './touchControls.js';
import { VIRTUAL_PAD_INDEX, type VirtualGamepad } from './index.js';

const LABELS: TouchLabels = {
  padName: 'Manette virtuelle',
  group: 'Contrôles tactiles',
  stick: 'Stick de déplacement',
  a: 'Action',
  b: 'Retour',
  x: 'Appeler',
  y: 'Spécial',
  pause: 'Pause',
};

/** Installe l'overlay, mémorise le handle pour le afterEach, et le retourne non nul (lève si l'installation échoue). */
function install(opts: Parameters<typeof installTouchControls>[0]): TouchControlsHandle {
  const h = installTouchControls(opts);
  handle = h;
  if (!h) throw new Error('installTouchControls a retourné null');
  return h;
}

function firePointer(el: Element, type: string, props: Record<string, unknown> = {}): void {
  const w = el.ownerDocument!.defaultView as (Window & {
    PointerEvent?: new (t: string, init: Record<string, unknown>) => PointerEvent;
    MouseEvent: new (t: string, init: MouseEventInit) => MouseEvent;
  }) | null;
  if (!w) throw new Error('pas de window');
  const base = { bubbles: true, cancelable: true, pointerId: 1, pointerType: 'touch', button: 0, clientX: 0, clientY: 0, ...props };
  if (typeof w.PointerEvent === 'function') {
    el.dispatchEvent(new w.PointerEvent(type, base));
  } else {
    const e = new w.MouseEvent(type, base as MouseEventInit);
    Object.assign(e, base);
    el.dispatchEvent(e);
  }
}

let handle: TouchControlsHandle | null = null;

afterEach(() => {
  handle?.destroy();
  handle = null;
  setVirtualPadSuspended(false);
});

describe('installTouchControls (overlay DOM)', () => {
  it('crée l\'overlay dans le body ; avec touchParam "on" il est affiché et la manette connectée (indice 4, mapping standard)', () => {
    const h = install({ labels: LABELS, touchParam: 'on' });

    const root = document.querySelector('#touch-controls');
    expect(root).not.toBeNull();
    expect((root as HTMLElement).hidden).toBe(false);
    expect(document.querySelector('.vp-stick')).not.toBeNull();
    expect(document.querySelectorAll('.vp-btn')).toHaveLength(4);
    expect(document.querySelector('.vp-pause')).not.toBeNull();
    expect(h.pad.isConnected()).toBe(true);
    const snap = h.pad.snapshot();
    expect(snap.index).toBe(VIRTUAL_PAD_INDEX);
    expect(snap.mapping).toBe('standard');
    expect(snap.buttons).toHaveLength(16);
    expect(snap.id).toBe('Manette virtuelle');
  });

  it('hors appareil tactile, l\'overlay est masqué et la manette déconnectée (snapshot à zéro)', () => {
    const h = install({ labels: LABELS }); // pas de touchParam : happy-dom n'est pas tactile
    const root = document.querySelector('#touch-controls') as HTMLElement;
    expect(root.hidden).toBe(true);
    expect(h.pad.isConnected()).toBe(false);
    const snap = h.pad.snapshot();
    expect(snap.connected).toBe(false);
    expect(snap.axes).toEqual([0, 0, 0, 0]);
  });

  it('libellés appliqués aux aria-label ; setLabels les remplace (changement de langue)', () => {
    const h = install({ labels: LABELS, touchParam: 'on' });
    expect(document.querySelector('#touch-controls')!.getAttribute('aria-label')).toBe('Contrôles tactiles');
    expect(document.querySelector('.vp-a')!.getAttribute('aria-label')).toBe('Action');
    expect(document.querySelector('.vp-pause')!.getAttribute('aria-label')).toBe('Pause');
    h.setLabels({ ...LABELS, a: 'Attaquer', padName: 'Pad virtuel' });
    expect(document.querySelector('.vp-a')!.getAttribute('aria-label')).toBe('Attaquer');
    expect(h.pad.snapshot().id).toBe('Pad virtuel');
  });

  it('pointerdown / pointerup sur le bouton A : la manette standard voit le bouton 0 enfoncé, et l\'aspect suit', () => {
    const h = install({ labels: LABELS, touchParam: 'on' });
    const btnA = document.querySelector('.vp-a')!;
    firePointer(btnA, 'pointerdown', { pointerId: 7 });
    expect(h.pad.isButtonDown('a')).toBe(true);
    expect(h.pad.snapshot().buttons[0].pressed).toBe(true);
    expect(btnA.classList.contains('vp-down')).toBe(true);
    expect(btnA.getAttribute('aria-pressed')).toBe('true');
    firePointer(btnA, 'pointerup', { pointerId: 7 });
    expect(h.pad.isButtonDown('a')).toBe(false);
    expect(h.pad.snapshot().buttons[0].pressed).toBe(false);
    expect(btnA.classList.contains('vp-down')).toBe(false);
  });

  it('stick : pointerdown au bord droit fait monter l\'axe X (stick capturé par pointerId)', () => {
    const h = install({ labels: LABELS, touchParam: 'on' });
    const stick = document.querySelector('.vp-stick') as HTMLElement;
    const rect = { left: 0, top: 0, width: 130, height: 130, right: 130, bottom: 130, x: 0, y: 0, toJSON: () => ({}) } as DOMRect;
    stick.getBoundingClientRect = () => rect;
    firePointer(stick, 'pointerdown', { pointerId: 3, clientX: 65 + 60, clientY: 65 });
    const s = h.pad.getStick();
    expect(s.x).toBeGreaterThan(0.5);
    expect(s.y).toBeCloseTo(0, 5);
    firePointer(stick, 'pointermove', { pointerId: 3, clientX: 65 - 60, clientY: 65 });
    expect(h.pad.getStick().x).toBeLessThan(-0.5);
    firePointer(stick, 'pointerup', { pointerId: 3 });
    expect(h.pad.getStick()).toEqual({ x: 0, y: 0 });
  });

  it('suspension (setVirtualPadSuspended) masque l\'overlay même avec touchParam "on" ; on le relève après', () => {
    const h = install({ labels: LABELS, touchParam: 'on' });
    const root = document.querySelector('#touch-controls') as HTMLElement;
    expect(root.hidden).toBe(false);
    setVirtualPadSuspended(true);
    h.refresh();
    expect(root.hidden).toBe(true);
    expect(h.pad.isConnected()).toBe(false);
    setVirtualPadSuspended(false);
    h.refresh();
    expect(root.hidden).toBe(false);
    expect(h.pad.isConnected()).toBe(true);
  });

  it('une vraie manette connectée masque l\'overlay (listGamepads optionnel)', () => {
    const fakeReal: VirtualGamepad = { index: 0, id: 'Vraie manette', mapping: 'standard', connected: true, axes: [0, 0, 0, 0], buttons: [], timestamp: 0, displayId: 0, hand: '' } as unknown as VirtualGamepad;
    const h = install({ labels: LABELS, touchParam: 'on', listGamepads: () => [fakeReal] });
    const root = document.querySelector('#touch-controls') as HTMLElement;
    expect(root.hidden).toBe(true);
    expect(h.pad.isConnected()).toBe(false);
  });

  it('registerExtraGamepad : la manette est enregistrée, le getter rend le snapshot connectée / null masquée', () => {
    const getters: Array<() => VirtualGamepad | null> = [];
    const h = install({ labels: LABELS, touchParam: 'on', registerExtraGamepad: (g) => { getters.push(g); return () => { /* unregister */ }; } });
    expect(getters).toHaveLength(1);
    const snap = getters[0]!();
    expect(snap).not.toBeNull();
    expect(snap!.index).toBe(VIRTUAL_PAD_INDEX);
    setVirtualPadSuspended(true);
    h.refresh();
    expect(getters[0]!()).toBeNull();
  });

  it('onVisibilityChange est appelé à l\'affichage / au masquage, avec les indices des vraies manettes', () => {
    const calls: Array<{ shown: boolean; indices: number[] }> = [];
    const h = install({ labels: LABELS, touchParam: 'on', onVisibilityChange: (shown, indices) => calls.push({ shown, indices }) });
    expect(calls).toEqual([{ shown: true, indices: [] }]);
    setVirtualPadSuspended(true);
    h.refresh();
    expect(calls).toEqual([{ shown: true, indices: [] }, { shown: false, indices: [] }]);
  });

  it('destroy : overlay et style retirés du DOM, manette déconnectée, getter extra retiré', () => {
    let unregistered = false;
    const h = install({ labels: LABELS, touchParam: 'on', registerExtraGamepad: () => () => { unregistered = true; } });
    expect(document.querySelector('#touch-controls')).not.toBeNull();
    h.destroy();
    expect(document.querySelector('#touch-controls')).toBeNull();
    expect(document.querySelector('#touch-controls-style')).toBeNull();
    expect(h.pad.isConnected()).toBe(false);
    expect(unregistered).toBe(true);
    handle = null; // déjà détruit
  });
});

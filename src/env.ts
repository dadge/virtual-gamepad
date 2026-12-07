/**
 * Lecture de l'environnement navigateur (protégée : ne lève jamais, fonctionne aussi hors navigateur / sous Node).
 */
import type { MobileEnvironment } from './device.js';

/** Lit l'environnement courant (pointeur grossier, taille de fenêtre, plein écran, application installée). */
export function readEnvironment(): MobileEnvironment {
  const media = (q: string): boolean => {
    try {
      return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(q).matches;
    } catch {
      return false;
    }
  };
  try {
    const nav = navigator as Navigator & { standalone?: boolean };
    return {
      coarsePointer: media('(pointer: coarse)'),
      width: window.innerWidth,
      height: window.innerHeight,
      installed: media('(display-mode: standalone)') || media('(display-mode: fullscreen)') || nav.standalone === true,
      fullscreen: document.fullscreenElement !== null && document.fullscreenElement !== undefined,
      fullscreenSupported: document.fullscreenEnabled === true && typeof document.documentElement.requestFullscreen === 'function',
    };
  } catch {
    return { coarsePointer: false, width: 0, height: 0, installed: false, fullscreen: false, fullscreenSupported: false };
  }
}

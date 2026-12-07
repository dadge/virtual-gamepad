# virtual-gamepad

Manette **virtuelle tactile** pour jeux web : un **stick analogique** à gauche, un losange de boutons **A / B / X / Y** à droite et un bouton **pause** en haut au centre, en surimpression du jeu (DOM natif, translucide au repos).

La manette s'expose comme une **vraie manette standard de l'API Gamepad** (indice `4`, mapping `standard`) : enregistrez-la comme manette « extra » dans votre moteur d'entrées (Phaser ou autre) et menus, jeu et pause la lisent sans aucun code supplémentaire — ou lisez directement `handle.pad.snapshot()`.

- **Zéro dépendance runtime** (DOM natif uniquement), ~35 Ko de JS, TypeScript strict, types inclus.
- Fonctionne **avec Phaser ou sans** (le rattachement à l'élément plein écran est automatique).
- **Multi-touch** : chaque doigt pilote un contrôle (stick + plusieurs boutons en même temps), suivi par `pointerId`.
- **Affichage automatique** : appareil tactile (`pointer: coarse`) en paysage → affiché ; portrait, bureau ou vraie manette branchée → masqué. Forçable par l'URL : `?touch=1` (afficher partout, pour tester au PC) / `?touch=0` (masquer).
- Stick avec zone morte réglable, glisser hors d'un bouton le relâche, retour haptique (`vibrate`), `prefers-reduced-motion` respecté, `aria-label`/`aria-pressed` traduisibles.
- Masquage temporaire possible depuis le code (`setVirtualPadSuspended(true)`), ex. quand un QR code ou la caméra occupe l'écran.
- Aucune erreur ne bloque jamais le jeu : l'installation est entièrement protégée.

> English version: [README.en.md](README.en.md)

## Installation

Depuis le dépôt GitHub (aujourd'hui) :

```bash
npm install github:dadge/virtual-gamepad
```

Depuis npm (une fois publié) :

```bash
npm install virtual-gamepad
```

Les deux marchent : le script `prepare` construit `dist/` à l'installation depuis git, et `prepublishOnly` à la publication npm. ESM pur avec types `.d.ts` (Node ≥ 20.19 / ≥ 22.12), pris en charge aussi par les bundlers (Vite, etc.).

## Usage rapide

```ts
import { installTouchControls } from 'virtual-gamepad';

const handle = installTouchControls({
  labels: {
    padName: 'Manette virtuelle', // exposé comme `id` de la manette
    group: 'Contrôles tactiles',
    stick: 'Stick de déplacement',
    a: 'Action', b: 'Retour', x: 'Appeler', y: 'Spécial',
    pause: 'Pause',
  },
});

// Changement de langue :
handle?.setLabels({ ...labels, a: 'Attack', /* ... */ });
```

### Avec un moteur de manettes (ex. Phaser)

Enregistrez la manette virtuelle comme manette « extra » de votre registre de manettes :

```ts
import { installTouchControls, VIRTUAL_PAD_INDEX } from 'virtual-gamepad';

const handle = installTouchControls({
  labels: { /* ... */ },
  registerExtraGamepad: (getter) => myGamepadRegistry.register(getter), // retourne une fonction de désenregistrement
  onVisibilityChange: (shown, realIndices) => {
    // ex. réattribuer le joueur à une vraie manette apparue, ou reprendre la manette virtuelle
  },
});
// La manette virtuelle apparaît alors à l'indice VIRTUAL_PAD_INDEX (4) dans la liste des manettes.
```

Sans `registerExtraGamepad`, lisez l'état directement : `handle.pad.snapshot()` (instantané compatible Gamepad), `handle.pad.getStick()`, `handle.pad.isButtonDown('a')`…

## Options

| Option | Rôle |
|---|---|
| `labels` | Libellés d'accessibilité (obligatoire). `padName` sert aussi d'`id` de la manette. |
| `registerExtraGamepad` | Branche la manette virtuelle dans le registre de manettes « extra » de l'hôte : `registerExtraGamepad?: (getter: () => VirtualGamepad \| null) => () => void`. |
| `listGamepads` | Liste des manettes connectées (détection « vraie manette branchée → overlay masqué »). Défaut : `navigator.getGamepads()` protégé. |
| `onVisibilityChange` | Hook appelé à l'apparition / disparition de l'overlay : `(shown, realGamepadIndices) => void`. |
| `touchParam` | Force le paramètre `?touch=` (`'on' \| 'off' \| null`). Défaut : lu dans l'URL. |

## API du handle

| Membre | Rôle |
|---|---|
| `handle.pad` | La manette virtuelle (logique pure `VirtualPad`) : `snapshot()`, `asExtraGamepad()`, `setConnected()`, `releaseAll()`, `getStick()`, `isButtonDown()`… |
| `handle.setLabels(l)` | Remplace les libellés (changement de langue). |
| `handle.refresh()` | Force un recalcul de la visibilité. |
| `handle.destroy()` | Retire l'overlay, déconnecte la manette, retire les écouteurs. |
| `setVirtualPadSuspended(b)` | Masque / réaffiche temporairement l'overlay (attribut `data-vp-suspended` sur `<html>`). |

## Contrat manette

- Indice : `VIRTUAL_PAD_INDEX = 4` (hors de la plage 0..3 des vraies manettes).
- Mapping `standard` : **A = 0, B = 1, X = 2, Y = 3, pause = Start = 9** ; 16 boutons au total.
- Axes : `[stickX, stickY, 0, 0]`, y négatif = haut.
- Déconnectée (`connected: false`) : axes et boutons à zéro, aucune touche « collée ».

## Développement

```bash
npm install
npm test          # vitest (logique pure sous Node + overlay sous happy-dom)
npm run typecheck # tsc --noEmit
npm run build     # dist/ (ESM + .d.ts)
```

## Origine

Extraite du jeu [vaelorn](https://github.com/dadge/vaelorn) (« Les Fragments de l'Aube », Phaser 3), où elle est utilisée comme manette virtuelle des téléphones.

## Licence

[MIT](LICENSE) — © 2026 dadge.

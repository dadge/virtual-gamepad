# virtual-gamepad

A **virtual touch gamepad** for web games: an **analog stick** on the left, an **A / B / X / Y** button diamond on the right, and a **pause** button at the top center, overlaid on the game (native DOM, translucent at rest).

The pad is exposed as a **standard Gamepad API device** (index `4`, `standard` mapping): register it as an "extra" gamepad in your input engine (Phaser or any other) and menus, gameplay and pause read it like a real gamepad with zero extra code — or read `handle.pad.snapshot()` directly.

- **Zero runtime dependencies** (native DOM only), ~35 KB of JS, strict TypeScript, types included.
- Works **with Phaser or without** (it automatically re-parents into the fullscreen element).
- **Multi-touch**: each finger drives one control (stick + several buttons at once), tracked by `pointerId`.
- **Automatic visibility**: touch device (`pointer: coarse`) in landscape → shown; portrait, desktop, or a real gamepad plugged in → hidden. URL override: `?touch=1` (show everywhere, to test on PC) / `?touch=0` (hide).
- Stick with configurable dead zone, sliding off a button releases it, haptic feedback (`vibrate`), respects `prefers-reduced-motion`, translatable `aria-label` / `aria-pressed`.
- Temporary hide from code (`setVirtualPadSuspended(true)`), e.g. while a QR code or the camera covers the screen.
- Never throws into the host page: installation is fully guarded.

> Version française : [README.fr.md](README.fr.md)

## Install

From the GitHub repository (today):

```bash
npm install github:dadge/virtual-gamepad
```

From npm (once published):

```bash
npm install virtual-gamepad
```

Both work: the `prepare` script builds `dist/` when installing from git, and `prepublishOnly` when publishing to npm. Pure ESM with `.d.ts` types (Node ≥ 20.19 / ≥ 22.12), also bundled fine by Vite and friends.

## Quick start

```ts
import { installTouchControls } from 'virtual-gamepad';

const handle = installTouchControls({
  labels: {
    padName: 'Virtual pad', // also used as the gamepad `id`
    group: 'Touch controls',
    stick: 'Move stick',
    a: 'Action', b: 'Back', x: 'Call', y: 'Special',
    pause: 'Pause',
  },
});

// Language change:
handle?.setLabels({ ...labels, a: 'Attack', /* ... */ });
```

### With a gamepad engine (e.g. Phaser)

Register the virtual pad as an "extra" gamepad in your engine's gamepad registry:

```ts
import { installTouchControls, VIRTUAL_PAD_INDEX } from 'virtual-gamepad';

const handle = installTouchControls({
  labels: { /* ... */ },
  registerExtraGamepad: (getter) => myGamepadRegistry.register(getter), // returns an unregister function
  onVisibilityChange: (shown, realIndices) => {
    // e.g. hand the player over to a newly plugged real gamepad, or back to the virtual pad
  },
});
// The virtual pad now shows up at index VIRTUAL_PAD_INDEX (4) in the gamepad list.
```

Without `registerExtraGamepad`, read the state directly: `handle.pad.snapshot()` (Gamepad-compatible snapshot), `handle.pad.getStick()`, `handle.pad.isButtonDown('a')`…

## Options

| Option | Purpose |
|---|---|
| `labels` | Accessibility labels (required). `padName` is also used as the gamepad `id`. |
| `registerExtraGamepad` | Plugs the virtual pad into the host's extra-gamepad registry: `registerExtraGamepad?: (getter: () => VirtualGamepad \| null) => () => void`. |
| `listGamepads` | Connected gamepads (drives "real gamepad plugged in → overlay hidden"). Default: guarded `navigator.getGamepads()`. |
| `onVisibilityChange` | Hook called when the overlay shows/hides: `(shown, realGamepadIndices) => void`. |
| `touchParam` | Forces the `?touch=` URL parameter (`'on' \| 'off' \| null`). Default: read from the URL. |

## Handle API

| Member | Purpose |
|---|---|
| `handle.pad` | The virtual pad (pure logic, `VirtualPad`): `snapshot()`, `asExtraGamepad()`, `setConnected()`, `releaseAll()`, `getStick()`, `isButtonDown()`… |
| `handle.setLabels(l)` | Replaces the labels (language change). |
| `handle.refresh()` | Forces a visibility recompute. |
| `handle.destroy()` | Removes the overlay, disconnects the pad, removes listeners. |
| `setVirtualPadSuspended(b)` | Temporarily hides / restores the overlay (sets `data-vp-suspended` on `<html>`). |

## Gamepad contract

- Index: `VIRTUAL_PAD_INDEX = 4` (outside the 0..3 range of real gamepads).
- `standard` mapping: **A = 0, B = 1, X = 2, Y = 3, pause = Start = 9**; 16 buttons total.
- Axes: `[stickX, stickY, 0, 0]`, negative y = up.
- Disconnected (`connected: false`): axes and buttons all zero, no stuck keys.

## Development

```bash
npm install
npm test          # vitest (pure logic under Node + overlay under happy-dom)
npm run typecheck # tsc --noEmit
npm run build     # dist/ (ESM + .d.ts)
```

## Origin

Extracted from the game [vaelorn](https://github.com/dadge/vaelorn) ("Les Fragments de l'Aube", Phaser 3), where it is used as the phones' virtual gamepad.

## License

[MIT](LICENSE) — © 2026 dadge.

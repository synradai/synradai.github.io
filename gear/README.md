# Gear register

QR sign-in and sign-out for four registers:

- Electrical tagging
- Rigging and lifting
- Working at heights
- Tool store

Electrical, rigging and lifting, and working-at-heights gear use the Western Australian quarterly colours: red December–February, green March–May, blue June–August, yellow September–November. Dates are read in Australia/Perth. A tagged item can be signed out only when the colour and the tag date both fall in the current quarter. The tool store has no quarterly lock.

This is a separate Vite build with `base: '/gear/'`. Hash routes such as `#/s/:token` mean GitHub Pages can host it without a rewrite. Records stay on the device. Export a JSON copy from Settings before moving the register to another tablet.

## Run

```bash
npm run dev:gear
```

Open `http://localhost:5175/gear/`.

```bash
npm run test:gear
npm run build:gear
npm run preview:gear
```

Preview is `http://localhost:4175/gear/`.

The live app at `/` and the Safe Intelligence beta at `/beta/` are separate builds. The live service worker ignores `/gear/`, and the deploy copies `dist-gear/` into `dist/gear/`.

# Paint by Numbers

Turn any photo into a paint by numbers you can color in on your phone or computer.

## Features

- Photo to puzzle: color reduction in LAB space, small and thin region merging, and smooth vector outlines that stay crisp at any zoom
- Design screen: live Look presets (color cast correction, contrast, vibrance), difficulty levels, and hold to compare with the original
- Painting: pinch, wheel, drag and keyboard zoom/pan, palette progress rings, hints, and a finish celebration
- Autosave: every painting is stored on the device (IndexedDB) and resumes where you left off

All processing runs in the browser. Photos never leave the device, and no accounts or secrets are needed.

## Development

Requires Node.js 22 or newer.

```sh
npm install
npm run dev        # http://localhost:5173
npm run typecheck
npm run build      # outputs dist/
```

## Deployment

Pushing to `main` or `dev` runs `.github/workflows/deploy.yml`, which builds both branches and publishes them as one GitHub Pages site. In the repository settings, Pages must use "GitHub Actions" as its source, and the `github-pages` environment must allow deployments from both `main` and `dev`.

| Branch | URL | Channel |
| --- | --- | --- |
| `main` | https://mickmarch.github.io/paint-by-numbers/ | prod |
| `dev` | https://mickmarch.github.io/paint-by-numbers/dev/ | dev |

Work lands on `dev` first for testing on real devices, then merges into `main`.

Both channels share one browser origin, so the build channel (`APP_CHANNEL=prod|dev`, see `vite.config.ts` and `src/channel.ts`) keeps them apart: separate IndexedDB database, preference keys, service worker caches, app name, theme color and icons (`channels/dev/icons`). The dev build installs as a separate "Paint Dev" app and never touches prod paintings. Build a dev bundle locally with `APP_CHANNEL=dev npm run build`.

## Storage notes

Paintings live in the browser's IndexedDB for the site's origin, so they are per browser and per device. Clearing site data removes them.

# Installation and Running

Ixmiqora Calc is a static, offline-first PWA. The repository archive already contains the application files, compiled CSS and JavaScript, local vendor libraries, icons, and service worker.

## Download and run

1. Download the [personal-projects repository ZIP](https://github.com/kavineksith/personal-projects/archive/refs/heads/main.zip).
2. Extract it and open `personal-projects/Ixmiqora/Calc/`.
3. Start a local web server from that directory:

```bash
python3 -m http.server 3000
```

4. Open `http://localhost:3000` in a modern browser.

A local server is recommended because service workers and WebAssembly require a secure context. Modern browsers treat `localhost` as a secure context.

## Included application files

- `index.html` — application shell.
- `assets/css/` — compiled stylesheets.
- `assets/js/` — application JavaScript.
- `vendor/` — locally stored runtime libraries.
- `icons/` and `brand/` — local visual assets.
- `sw.js` and `manifest.webmanifest` — PWA support.

The checked-in files are ready to use. The build and test scripts are optional maintenance tools, not installation steps.

## Static hosting

The application can be served by any static web server. Preserve the relative directory structure and configure the correct MIME types, especially `application/wasm` for WebAssembly files. The project includes a local server implementation in `tools/serve.mjs` for development and verification.

## Installing as a PWA

Open the application from `localhost` or an HTTPS origin, then use the browser's **Install app** or **Add to Home Screen** action. The service worker caches the application shell so it can work offline after the first successful load.

## Data location

| Data | Where |
| --- | --- |
| Database and user settings | IndexedDB / localStorage |
| App shell and runtime files | Cache Storage |

Clearing the browser's site data removes locally stored application data.

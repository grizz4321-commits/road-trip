# Security and privacy

## How the app is protected

- **No server, no accounts, no secrets.** The app is static files on GitHub Pages. There are no API keys or passwords in this repository.
- **Strict Content Security Policy** (in `index.html`): scripts, styles and fonts load only from this site; network requests can go only to this site and the map services listed in the README; no plugins, no form submissions, no `<base>` changes. `'wasm-unsafe-eval'` is allowed so the built-in voice can run WebAssembly; it does not allow JavaScript `eval`.
- **Little third-party code, all self-hosted.** No analytics, ads or trackers. The only libraries are the ones that run the built-in voice (ONNX Runtime Web and phonemizer.js, see `vendor/NOTICE.md`), copied unchanged and served from this site. The voice model and runtime are checked against SHA-256 hashes before use, and a copy that doesn't match is thrown away. Fonts are self-hosted, so opening the app doesn't contact Google.
- **Outside data is treated as text.** Place names from map services and anything read back from storage are checked (types, coordinate ranges, length limits, allowed icon names) and shown with `textContent`, never inserted as HTML. Map tiles are read by a small built-in decoder with size limits and bounds checks; the tile address is only accepted from OpenFreeMap's own host.
- **Requests send no cookies** (`credentials: 'omit'`), refuse redirects, and send only the site's origin as the referrer.
- **Location only on request.** The app asks for GPS only when a parent plans or starts a trip. Positions during a trip are used on the phone and not sent anywhere.
- **Data stays on the phone.** Recent destinations, the current trip, saved spots, the chosen voice, and what the family likes (kinds of stops kept or dropped, nicknames for stops) are kept in the browser's local storage. The built-in voice's spoken lines for the current trip are kept in the browser's cache storage so a reload mid-trip doesn't remake them. "Erase saved places, spots and trips" removes all of it (the voice itself stays, since it holds nothing personal).
- **Map links only on a tap.** The 📍 next to a stop opens Google Maps at that one spot. Nothing is sent unless a parent taps it.
- **Clickjacking guard.** The app refuses to run inside another site's frame.
- **HTTPS only.** GitHub Pages serves `github.io` over HTTPS.

## Limits of a GitHub Pages site

GitHub Pages doesn't allow custom response headers, so protections that only work as headers (`frame-ancestors`, `Permissions-Policy`, `X-Content-Type-Options`, HSTS preload) aren't set. For the same reason the voice's background worker (`tts-worker.js`) isn't covered by the page's policy; it only loads files from this site and receives only the sentences to say. The meta-tag policy and the frame guard cover the main risks for an app with no logins or secrets.

## Keeping the account safe

Whoever controls the GitHub account controls the app. Use two-factor authentication on GitHub, and give outside tools (including Claude's GitHub app) access to only this repository.

## Reporting a problem

Open an issue on this repository.

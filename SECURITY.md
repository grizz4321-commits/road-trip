# Security and privacy

## How the app is protected

- **No server, no accounts, no secrets.** The app is static files on GitHub Pages. There are no API keys or passwords in this repository.
- **Strict Content Security Policy** (in `index.html`): scripts, styles and fonts load only from this site; network requests can go only to the map services listed in the README; no plugins, no form submissions, no `<base>` changes.
- **No third-party code.** No libraries, analytics, ads or trackers. Fonts are self-hosted, so opening the app doesn't contact Google.
- **Outside data is treated as text.** Place names from map services and anything read back from storage are checked (types, coordinate ranges, length limits, allowed icon names) and shown with `textContent`, never inserted as HTML. Map tiles are read by a small built-in decoder with size limits and bounds checks; the tile address is only accepted from OpenFreeMap's own host.
- **Requests send no cookies** (`credentials: 'omit'`), refuse redirects, and send only the site's origin as the referrer.
- **Location only on request.** The app asks for GPS only when a parent plans or starts a trip. Positions during a trip are used on the phone and not sent anywhere.
- **Data stays on the phone.** Recent destinations, the current trip, saved spots, the chosen voice, and what the family likes (kinds of stops kept or dropped, nicknames for stops) are kept in the browser's local storage. "Erase saved places, spots and trips" removes all of it.
- **Clickjacking guard.** The app refuses to run inside another site's frame.
- **HTTPS only.** GitHub Pages serves `github.io` over HTTPS.

## Limits of a GitHub Pages site

GitHub Pages doesn't allow custom response headers, so protections that only work as headers (`frame-ancestors`, `Permissions-Policy`, `X-Content-Type-Options`, HSTS preload) aren't set. The meta-tag policy and the frame guard cover the main risks for an app with no logins or secrets.

## Keeping the account safe

Whoever controls the GitHub account controls the app. Use two-factor authentication on GitHub, and give outside tools (including Claude's GitHub app) access to only this repository.

## Reporting a problem

Open an issue on this repository.

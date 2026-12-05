# Are We There Yet?

A kids' car-trip screen. A parent picks a destination, the app finds the driving route and a few fun things to spot along the way, and a cartoon driver moves down a winding road as the phone's GPS reports progress.

Live app: https://grizz4321-commits.github.io/road-trip/

## Files

- `index.html`: page structure and the drawings (inline SVG)
- `styles.css`: all styling (no inline styles, so a strict Content Security Policy can block injected code)
- `app.js`: all behavior
- `fonts/`: Fredoka and Nunito, self-hosted (SIL Open Font License, see the `*-OFL.txt` files)
- `manifest.webmanifest`, `icon-*.png`: lets Android add the app to the home screen

## Outside services

| Service | Used for | What it receives |
| --- | --- | --- |
| nominatim.openstreetmap.org | Address search | The search text |
| router.project-osrm.org | Driving route | Start and end coordinates |
| en.wikipedia.org | Things to spot | Points along the route |
| overpass-api.de | Things to spot | Points along the route |

GPS positions during a trip never leave the phone. These are free community services meant for light use, which suits personal use. A public Play Store release should move to services with an account and usage terms that fit (for example Google Maps Platform).

Map data © OpenStreetMap contributors (ODbL). Place descriptions from Wikipedia.

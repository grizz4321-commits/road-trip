# Are We There Yet?

A kids' car-trip screen. A parent picks a destination, the app finds the driving route and a few fun things to spot along the way, and a cartoon driver moves down a winding road as the phone's GPS reports progress.

Live app: https://grizz4321-commits.github.io/road-trip/

## Files

- `index.html`: page structure and the drawings (inline SVG)
- `styles.css`: all styling (no inline styles, so a strict Content Security Policy can block injected code)
- `app.js`: screens, GPS, drawing and the trip itself
- `finder.js`: picks the things to spot (see below)
- `mvt.js`: reads OpenStreetMap vector map tiles
- `geo.js`: shared map math and safe network requests
- `voice.js`, `tts-worker.js`: the built-in Heart voice (downloads once, makes each trip's lines ahead of time, falls back to the phone's voice)
- `voice/`, `vendor/`: the voice model and the code that runs it on the phone (licenses in `vendor/NOTICE.md`)
- `fonts/`: Fredoka and Nunito, self-hosted (SIL Open Font License, see the `*-OFL.txt` files)
- `manifest.webmanifest`, `icon-*.png`: lets Android add the app to the home screen

## Outside services

| Service | Used for | What it receives |
| --- | --- | --- |
| nominatim.openstreetmap.org | Address search | The search text |
| router.project-osrm.org | Driving route | Start and end coordinates |
| tiles.openfreemap.org | Rivers, bridges, towns, shops along the way | Which map squares the route passes through |
| elevation-tiles-prod.s3.amazonaws.com | Hills and flat valleys | Which map squares the route passes through |
| overpass-api.de (backups: maps.mail.ru, overpass.private.coffee) | Water towers and stoplights | Small boxes around the route |
| en.wikipedia.org | How famous a place is | Points along the route, names of rivers crossed |
| nominatim.openstreetmap.org (again) | State lines on long trips | A few points along the route |
| This site (GitHub Pages) | The built-in Heart voice, downloaded once (about 105 MB) and kept on the phone | Nothing: every line is made on the phone |
| google.com/maps (only when the 📍 on a stop is tapped) | Shows that stop on a map | That one stop's location |

GPS positions during a trip never leave the phone. These are free community services meant for light use, which suits personal use. A public Play Store release should move to services with an account and usage terms that fit (for example Google Maps Platform).

## Before a public release

- [ ] **Offline copy.** Keep the app's own files (about 300 KB) on the phone so it opens with no signal; only planning needs internet. On opening, check for a new version and switch to it right away, but only on the planning screen, never during a trip.
- [ ] **Map services.** Move from the free community services above to ones with an account and usage terms that fit a public app.
- [ ] **Relay for shared limits.** Add a small relay (for example a free Cloudflare Worker) between phones and the services whose limits are shared by all users (address search, routing). It keeps everyone combined under the limits, remembers repeat answers, and holds paid-service keys out of sight. Lock it to this app and these services only, and keep no logs.
- [ ] **App Store and Google Play.** Wrap this same app in one thin native shell that builds for both stores (built in the cloud, so no Mac is needed). Add native extras that the web can't do reliably: keeping the screen awake, GPS with the screen off, and better voices. Needs Apple's developer membership (yearly fee) and a Google Play developer account, a privacy policy, store listings and review. List it under Travel, not the Kids category.
- [ ] **Name.** Pick the final app name.
- [ ] **Voice license check.** The built-in voice's pronunciation step (`phonemizer.js`) contains eSpeak NG, which is GPL-3.0. That's fine for this open website; check it before a store release, or swap that step for one with a looser license.
- [ ] **Faster voice.** Making lines uses one phone core. With the offline copy in place it can also turn on "cross-origin isolation", which lets the voice use several cores.

## Possible tickets

Ideas we may pick up later. Not scheduled.

- [ ] **Word filter for place names.** Anyone can edit OpenStreetMap, so a vandalized name could end up on the kids' screen and be read out loud. Check every name that comes from the map or Wikipedia against a list of rude or unsafe words (including common misspellings) before it becomes a stop. A stop with a bad name is dropped and the next-best one takes its place. Names a parent types in are left alone.

## How stops are picked

The finder tries to point out what a parent would: things you drive over, through or right past
(rivers and canals, long bridges, tunnels, train tracks, rivers beside the road), standouts close to the road
(water towers, fire stations, donut and ice cream shops), named crossroads with a stoplight ("Crazy Corner"),
wide flat valley floors ("The Flats", found from road height), towns and state lines. Bigger and more famous
counts more; kinds are mixed; quiet roads get a lower bar so short drives still have a few. Every trip also
gets a stoplight-counting game. Removing, adding or renaming stops teaches it what this family likes, and a
renamed stop keeps its name on later trips. All of that is stored only on the phone.

Every call-out gets to finish before the next one starts. When picking stops, two are never so close that the
first one's sentence (timed on the slow side, using the route's own driving times, so towns count as slower)
would still be going when the second one is due. On the road the app also talks one line at a time: a new line
waits for the current one to end, and one that would come too late is dropped. Stoplight calls are only made
when it's quiet. On the kids' screen, stop dots that would sit on top of each other move off to the side.

With the Safari jeep, the other four drivers hop in at stops spread across the trip (the last one about
four-fifths of the way), and that stop's call-out says who climbed aboard.

Map data © OpenStreetMap contributors (ODbL). Map tiles from OpenFreeMap / OpenMapTiles. Terrain from Mapzen terrain tiles (AWS Open Data). Place descriptions from Wikipedia.

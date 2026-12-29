# UTA Simulator

Walk the University of Texas at Arlington campus in 3D, in your browser. Find your classes before day one.

**[Play it: sxp6664.github.io/uta-sim](https://sxp6664.github.io/uta-sim/)** · works on desktop and phones · no install, no sign-in

![Guided route from the Central Library to the Engineering Research Building](docs/route.png)

The whole campus is rebuilt from OpenStreetMap, with everything a new student needs to find their way around: **968 buildings, 2,939 streets and footpaths**, parking lots, lawns, sports fields and water. On top of that it adds trees, street lamps, about 2,700 parked cars, traffic, 477 benches and around 1,100 students standing, sitting and walking to class. Search any building and an animated route appears on the real sidewalks, with the distance and walking time. Get there on foot or on a bike, e-scooter, golf cart or horse.

## What you can do

- **Find your classes before day one.** Press `K` to add your classes (course, days, time, room such as `ERB 129` or `NH 105`) or import a calendar `.ics` file. A card shows your next class in real Arlington time, with **Guide me** for a walking route. Building codes come from UTA's own lists.
- **My location, like a maps app.** On campus, tap **My location** (or **ME** on a phone): a blue dot shows where you really are, your character follows you as you walk, the route reroutes if you leave it, and it tells you when you arrive. Your compass turns you the way you face. Away from campus, set your spot on the map or try a simulated walk. Your location stays on your device: it is never sent or saved.
- **Find any place.** Press `F` to search 157 places (buildings, residence halls, food and coffee, parking) by name or code. Each result shows distance, walking time and an arrow pointing to it.
- **Guided routes.** Chevrons on the real sidewalks, an arrow that points the way, a beacon over the destination, and rerouting if you wander off.
- **Six ways to travel** with keys `1` to `6`: walk, bike, e-scooter, golf cart, horse (a bay in UTA-blue and orange tack) and a **drone**. You hold the remote while the drone flies, with an altitude gauge, height hold, a drone's-eye camera and a 600 m range.
- **Activities** (`J`): the First-day challenge, **Mav Run** (a timed race through 18 gates around the campus core, also `G`) and seven errands such as "Coffee run" and "Print and submit". Best times are saved.
- **A living campus.** About 1,100 students standing, sitting and walking (caps, backpacks, hoodies, phones, a real walking gait, some walking in pairs), 2,700 parked cars, traffic that stops for you, 477 benches, building name signs with UTA codes, crosswalks, traffic lights, bike racks, drinking fountains and stair railings.
- **Interact** (`E`, `Q` for the next option): sit on a bench, take a drink, grab a bike from a rack, pump your tyres, or read a building's sign to add a class there.
- **A real sky.** The sun moves with the clock and is calculated for Arlington's latitude: about 7:30 AM sunrise and 5:30 PM sunset in winter. Use game time or switch to real Arlington time. At night, windows and street lamps light up. `T` jumps between morning, midday, golden hour and night.
- **Make it yours.** A character creator with 8 skin tones, 5 hairstyles, hair colour, top, bottoms, shoes, backpack, cap and glasses, plus preset outfits, randomise and a turntable preview.
- **Sound**, all synthesised in the browser: footsteps that change between grass and concrete, hooves, the cart motor, the scooter, the drone, birds by day, crickets at night and passing traffic.
- **Camera options**: third person, first person (`C`), drone chase or drone's-eye view.
- **Settings** (`H`): rebind every key, look sensitivity, invert Y, run hold or toggle, walking speed, four graphics levels, view distance, crowd size, traffic, volumes, game or real clock, labels, mini-map, reduced motion, larger text and high-contrast labels.
- **Safety nets**: a pause menu with **Get unstuck**, a controls guide on first play, a bug-report link, and recovery with Low graphics if the browser drops the 3D view.
- **Map** (`M`, click to go there) and **photo mode** (`P`).

| Drone over the Central Library at golden hour | Building sign at ERB at night |
|---|---|
| ![](docs/drone.png) | ![](docs/night.png) |
| **Riding a horse past the University Center** | **Golf cart on a campus street** |
| ![](docs/horse.png) | ![](docs/street.png) |

## How it's built

```
OpenStreetMap (Overpass API)  ->  tools/build_world.py  ->  data/world.json (452 KB, 130 KB gzipped)  ->  three.js in the browser
```

- **Data pipeline** (`tools/build_world.py`). It projects the map to metres around the campus centre and rebuilds multipolygon buildings with their courtyards. It also sets building heights: OSM's floor counts where they exist (Library 6, Nedderman 6, ERB 5, Carlisle 7), otherwise estimates from building type and size.
- **World** (`src/campus.js`, `src/styles.js`). Each named UTA building follows photos of the real one: Pickard Hall's sandstone block with its glass band, Ransom and Preston's cream stone with arched windows, Woolf Hall's white concrete bands, Science and University Hall's overhanging roofs, Nedderman and the Library's strip windows, Hammond and Carlisle's towers and the glass of SEIR, the MAC and Trinity. Other buildings get one of these families, so neighbours differ. Buildings are extruded with windowed facades, flat or gabled roofs, and rooftop units. Each kind of thing is merged into one mesh, so the whole campus draws in a few dozen calls. Ground layers draw in a fixed order with no depth writes, so overlapping roads and lawns never flicker.
- **Navigation** (`src/nav.js`). A walking graph is built from every sidewalk and street, joined where OSM ways share nodes and split into pieces of 6 m or less, then searched with A*. Path stretches that run through a building are left out, and only the largest connected network is kept, so every route can actually be walked.
- **Campus life** (`src/life.js`). Parked cars fill each lot's stalls (two rows back to back, then an aisle). Traffic drives in the right-hand lane of the main roads and stops if you step in front of it. Benches, bins and still figures are instanced, so about 1,100 students cost a few draw calls. A pool of 44 animated walkers keeps reappearing on sidewalks near you, so the campus feels busy wherever you go.
- **Details** (`src/details.js`). Building signs are drawn into one texture atlas and placed on the wall that faces the nearest walk. Crosswalks go where a walk crosses a road at a real angle, and traffic lights where three or more main-road arms meet.
- **Timetable, sky and sound** (`src/timetable.js`, `src/sun.js`, `src/audio.js`). A small iCalendar reader handles SUMMARY, LOCATION, DTSTART and weekly RRULE days. The sun uses the standard low-precision solar position formulas, and all sound comes from Web Audio oscillators and filtered noise.
- **Vehicles** (`src/vehicles.js`). Each ride is built from shapes in code and has its own speed, acceleration, turning and collision size, plus rider poses (pedalling on the bike, standing on the scooter, astride the horse).
- **Location** (`src/locate.js`). GPS fixes are turned into map metres with the same projection as the data pipeline, so the dot lands on the right sidewalk. Brief GPS dropouts keep the last fix instead of stopping.
- **Collisions** (`src/grid.js`). Every wall, tree trunk, lamp post, bench and parked car goes into a uniform grid. The same grid keeps the camera from passing through buildings.
- **No asset files.** Every texture (brick, windows, asphalt, lane markings, parking stalls, grass) is drawn on a canvas at load time, and the people are built from shapes in code.

## Testing

A headless-Chrome bot walks guided routes by steering along the on-screen arrow, with the game clock stepped directly. It also rides Library to ERB (493 m) on the bike, e-scooter, golf cart and horse, steering with the keys like a player would; all four arrive.

| Route | Planned | Result |
|---|---|---|
| Central Library to ERB | 493 m | arrived in 71 s |
| ERB to College Park Center | 672 m | arrived in 97 s |
| College Park Center to Maverick Activities Center | 1,074 m | arrived in 158 s |
| Maverick Activities Center to Kalpana Chawla Hall | 999 m | arrived in 145 s |

These tests caught two real bugs. One was a footpath that OSM maps through a building passage, which left walkers stuck. The other was rerouting that measured distance to route corners instead of the route line, which made the arrow flip backwards on long sidewalks.

## Run it locally

```
python3 -m http.server 8000
```

Then open http://localhost:8000. To refresh the map data, download a new Overpass export (the query is at the top of `tools/build_world.py`) and run `python3 tools/build_world.py raw/uta-osm.json data/world.json`.

## Credits

- Building looks are based on photos in Wikimedia Commons' Campus of the University of Texas at Arlington category (no photos are copied into the game).
- Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under the Open Database License (ODbL).
- Rendering with [three.js](https://threejs.org) (MIT, see `vendor/THREE_LICENSE`).
- An unofficial fan project, not affiliated with or endorsed by The University of Texas at Arlington. Building heights are estimates.

Code: MIT License, © 2026 Shrey Patel.

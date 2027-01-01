# Grand Theft Attendance: SRM

A browser game set on a 3D version of the SRM Kattankulathur campus. Ride a scooty, dodge security, and get your attendance to 75%.

Unofficial fan parody. Not made by, linked to or approved by SRM Institute of Science and Technology or Rockstar Games.

![Clock Tower Sprint on the Kattankulathur campus](docs/screenshots/clock-sprint.jpg)

[More gameplay screenshots](docs/screenshots) · [Editable clock tower and scooty models](blender/models)

## Run it

Needs [Node.js](https://nodejs.org) 22.12 or newer.

```bash
npm install
npm run dev
```

Open the address it prints, usually http://localhost:5173. `npm test` runs the tests and `npm run build` makes the files for a web host in `dist`.

## Controls

| Key | Does |
| --- | --- |
| W A S D, mouse | Move or ride, look around |
| Shift / Space | Run / handbrake |
| F / G | Get on or off / call the scooty |
| E / R | Start mission, buy chai, respray / retry |
| H, L, N | Horn, place names, sound |
| T | Stuck: back to the road |
| Esc | Pause |

Phones get on-screen controls.

Sources and licences are in [CREDITS.md](CREDITS.md).

## Campus handling edition

On a Mac with Node installed, double-click **Play SRM.command** in the extracted project. The first start downloads dependencies. Keep the Terminal window open while playing.

Start at Paari Hostel and press E to begin **75% Attendance**. Follow the pink route. Hold S to brake. From a stop, release and press S again to back up. Space locks the rear wheel. Slow to walking pace and press F inside the Tech Park parking zone. Run to the blue canopy with Shift + W. On phones, use the stick and the Brake, Get off and Run buttons. The horn gives pedestrians a chance to move aside.

The Tech Park lobby, street cart, traffic lettering and hostel signs are interpretations for gameplay. Please check them against campus photographs before treating their appearance or position as accurate. Class rushes and mission timing are fictional.

## A morning at SRM

Open **Campus & weather** in the menu to jump to a location. Travelling during an active mission ends that attempt. Choices work with a tap, click or the displayed number. Click the game to recapture the mouse after a dialog.

- **Abode Valley** — press E at the auto stand. Choose **First Internal** for the scooter commute via Arch Gate. Park at Tech Park, run to the entrance and solve the attendance problems.
- **Auto Anna** — in free roam, take a ₹30 ride between Abode Valley and Arch Gate in either direction. The driver follows the road and slows for turns. Press E to skip to the destination. The ride is scripted and the scooter is delivered at the other end.
- **Java Green** — press E near the counters by the clock tower. Buy one of six items to restore stamina and extend a boost, or start **Lab Viva**. Collect the record by the Chola statue and get to Tech Park for a Python viva.
- **Class** — both missions open a seated classroom scene at the entrance. Answer two of three questions correctly. Leaving early fails the mission. Use R to restart the route or choose it again at its start.

These are original game scenes. The Java stalls, clock tower, shrine, statue, auto stands, classroom, prices, dialogue and schedules are interpretations. The route uses the existing OpenStreetMap road network. The game does not contain satellite tiles or photographs from the reference pages.

## Where to tune things

- Movement, vehicle handling and camera follow live in `src/locomotion.js`, `src/player.js`, `src/chase.js` and `src/physics.js`.
- `src/campusModels.js` builds the campus stops. `src/autoRide.js` builds the driving path from road geometry.
- `src/missions.js` tracks objectives, time and results. Change questions in `src/study.js`, food and fares in `src/campusUI.js`, and room geometry in `src/classroom.js`.
- In a development browser session, run `(await import('/src/bot.dev.js')).run('commute')` or use the mission ID `practical` to exercise the routes. The test driver uses the current save, so use a fresh browser profile for testing.

## Riding the campus loop

Open **Campus & weather → Clock Tower**, press **E** and accelerate with **W** to start **Clock Tower Sprint**. Follow the pink line clockwise around the island, take the hostel road towards Chola, then turn north. Head east towards Tech Park and turn south to finish at the clock. Cross each checkpoint on the scooty. The timer beside the objective is the time remaining to that checkpoint. The lap time keeps running across all four. Your fastest finish is saved in this browser.

The scooty stays on the vehicle network. Both wheels and the body meet kerbs, including in reverse. A shallow approach slides along the kerb. A fast head-on impact can throw you off. Use **F** when stopped to explore on foot. Use **G** to park your scooty on the nearest road. The teal dot shows where it landed. On the divided Paari and Java roads, riding directions take the one-way loop. The distance below the map follows the route when riding.

## Rebuilding assets

The game loads the checked-in meshes and street data directly. These steps are only needed when editing the geometry.

- Run `python scripts/streets.py` with Python 3.12 and Shapely 2.1.2 after updating the map. This derives road polygons, traffic islands, joined pavements and walking loops from the same campus extract. Keep the width and path rules in sync with `src/world.js`. Run `npm test` to check both axles, the Lab Viva route and student behaviour.
- Use Blender 5.3 to regenerate the editable models and GLBs. The clock hands in `src/campusModels.js` follow the game time. The rider's wrists and feet target the scooter in `src/player.js`.

```sh
mkdir -p build/models
blender -b --factory-startup -P blender/clock.py -- "$PWD/build/models"
cp build/models/clock.glb public/clock.glb
blender -b --factory-startup -P blender/vehicles.py -- "$PWD/public/vehicles" "$PWD/build/models" --only scooter --quick --blend
```

The road lines, campus perimeter and many building footprints are mapped. The widths, continuous footpaths, road closures at the edge of the playable area, curb paint, signs and parked vehicles are authored for play. The clock's placement on the eastern island and the temple compound need on-site confirmation. The game is unsuitable for real-world navigation.

# Loop log

Scores are the developer's own judgement from screenshots, out of 10. Frame times are the average of 20 frames,
waiting for the graphics chip after each one, at 945 x 1170 pixels. They are not a live frame-rate reading.

## Physics round (1 January 2027)

| Change | Checked by |
| --- | --- |
| Scooty: tyre grip, slides, suspension, lean, speed breakers that lift it | Unit tests, bot rides, screenshots |
| Cones, drums, crates, bins, chairs and bags fall over and roll | Unit tests, screenshots |
| Hard crashes throw the rider; students and rider fall as jointed bodies, then stand up | Unit tests, screenshots |
| Traffic has weight, slides after a hit, leans in bends | Bot rides only, no close look at a hit |
| Grass near the camera, tyre marks, dust, smoke, spray, skid and wind sounds | Screenshots; sounds not listened to |

Found and fixed on the way: the thrown rider went through walls, speed breakers were hidden under the Vendhar Square paving,
and guards could appear 4 m in front of the player.

Lamps are switched off completely by day. The worst frame at dusk fell from 437 to 69 ms. The same view measured
20 to 31 ms in one session, so no day-time gain is claimed. 60 fps is not confirmed. The game now lowers its sharpness below 50 fps instead of 40.

| Mission, new physics | Last bot runs won | Time left |
| --- | --- | --- |
| 75% Attendance | 1 of 1 | 45 s |
| Chai Run | 1 of 1 | 127 s |
| Hostel Curfew | 1 of 1 | 128 s |
| Road Work Revenge | 3 of 4 | 9 to 33 s |
| Biryani Express | 2 of 2 | 48 to 51 s |
| No ID Card (with enough cash for a respray) | 4 of 4 | 56 to 136 s |

## Round before that

| Place | Before | After | What changed |
| --- | --- | --- | --- |
| Tech Park | 5 | 8 | Framed windows, sun hoods, uneven panes, blinds, lit rooms at night |
| Vendhar Square | 5 | 7 | Wooden screens in the arches, lights no longer burn at noon |
| Guduvanchery Signal, night | 5 | 7 | Moonlight, smaller stars, trees beyond 800 m not drawn |
| Coffee House, evening | 4 | 8 | Sun glow no longer hides the road, stocked shop interiors, respray board |
| Paari Hostel, morning | 6 | 8 | Same sun fix |
| Estancia Apartments | 8 | 8 | Nothing |
| Abode Valley | 7 | 7 | Nothing |
| Arch Gate | 7 | 7 | Nothing |

| Place | Frame time before | After |
| --- | --- | --- |
| Guduvanchery Signal | 40.5 ms | 21 to 25 ms |
| Estancia Apartments | 29.2 ms | 21 to 22 ms |
| Coffee House | 27.7 ms | 17 to 26 ms |
| Arch Gate | 22.0 ms | 19 to 26 ms |

Target is 16.7 ms (60 fps). Not reached at this size; the game lowers its own sharpness when frames run late.

## Bot runs

`(await import('/src/bot.dev.js')).run('chai')` in the console of the dev server.

| Mission | Runs won | Time left |
| --- | --- | --- |
| 75% Attendance | 2 of 2 | 55 to 58 s |
| Chai Run | 4 of 4 | 96 to 117 s |
| Hostel Curfew | 4 of 4 | 61 to 101 s |

An earlier, clumsier bot lost Chai Run and Hostel Curfew three times each by wedging itself between trees. That is why T exists.

## Ten problems a stranger would hit, worst first

1. No clear first objective. Fixed: pink line and distance to the next job from the start.
2. Started on foot with the scooty out of view. Fixed: missions start on the scooty.
3. Low sun hid the road. Fixed.
4. Wedged between trees with no way out. Fixed: T, with a hint after 1.5 s.
5. No way to retry after failing. Fixed: R.
6. Nothing told you what to do after a win. Fixed: next mission is named.
7. Stars were not explained. Fixed: the note says how to lose them.
8. Money had almost no use. Fixed: chai, and a respray that clears stars.
9. Mission text appeared twice and covered the map. Fixed.
10. Only three missions, about ten minutes of play. Fixed: six missions.

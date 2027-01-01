import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { projector } from './osm.js'
import { directions, buildGraph } from './graph.js'
import { createColliders } from './collide.js'
import { streetSpace } from './streetSpace.js'
import { createFootpaths } from './footpaths.js'
import { newBike, rideBike } from './physics.js'

const read = name => JSON.parse(readFileSync(new URL('../public/' + name + '.json', import.meta.url)))
const map = read('campus'), data = read('streets')
const walls = createColliders(), streets = streetSpace(data, walls)
const { bounds: b } = map.elements.find(e => e.id === 35460706)
const metres = projector((b.minlat + b.maxlat) / 2, (b.minlon + b.maxlon) / 2)
const ways = map.elements.filter(e => e.tags?.highway && !['footway', 'steps', 'path'].includes(e.tags.highway))
const roads = buildGraph(ways.map(e => ({ line: e.geometry.map(metres), oneway: e.tags.oneway === 'yes' })))

test('the bundled road edges match the campus snapshot and exclude both traffic islands', () => {
  assert.equal(data.source, map.osm3s.timestamp_osm_base)
  for (const [x, y] of [[45.5, -80.5], [-177, -78], [-90, -78], [9, -60], [-150, -54]]) {
    assert.equal(streets.onRoad(x, y), false)
  }
  for (const [x, y] of [[-125, -84], [7.5, -69.5], [-403, -811], [-334, -62], [84.66, 87.81]]) {
    assert.ok(streets.onRoad(x, y))
  }
})

test('Lab Viva GPS joins the Java carriageway, goes around the clock and returns on the hostel side', () => {
  const path = directions(roads, { x: 7.5, y: -69.5 }, { x: -180, y: -89 })
  assert.ok(Math.abs(path[0][0] - 7.5) < 0.1)
  assert.ok(path.some(([x]) => x > 55))
  for (let i = 1; i < path.length; i++) {
    const [x, y] = path[i - 1], [u, v] = path[i]
    for (let t = 0; t < 1; t += 0.01) assert.ok(streets.onRoad(x + t * (u - x), y + t * (v - y)))
  }
})

test('both axles stay on the road when driving or reversing at a kerb', () => {
  for (let i = 0; i < 24; i++) {
    const h = Math.PI * i / 12, dx = Math.cos(h), dy = Math.sin(h)
    for (const v of [-2, 24]) {
      let p = { x: -110, y: -84.5 }
      for (let frame = 0; frame < 360; frame++) {
        const next = streets.fit(p.x + dx * v / 120, p.y + dy * v / 120, h, p.x, p.y)
        assert.ok(Math.hypot(next.x - p.x, next.y - p.y) < Math.abs(v) / 120 + 0.01, JSON.stringify({i,v,frame,p,next}))
        for (const d of [-0.61, 0, 0.61]) assert.ok(streets.onRoad(next.x + d * dx, next.y + d * dy))
        p = next
      }
    }
  }
})

test('students round blocks, respond to a horn and avoid a post without leaving the paving', () => {
  let state = 1
  const random = () => (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 2 ** 32
  const obstacles = createColliders()
  const walk = createFootpaths(streets, obstacles, random)
  for (const [x, y] of [[-125, -84], [7, -70], [-180, -89], [-403, -811], [84, 88]]) {
    const p = { x, y, riding: true }, crowd = [], points = walk.nearby(p, 3, 70)
    for (let i = 0; i < 8; i++) {
      const w = { speed: 1.4 }
      assert.ok(walk.spawn(w, points, crowd, i % 2 && crowd.at(-1)))
      crowd.push(w)
    }
    const first = crowd[0]
    obstacles.post(first.x + Math.cos(first.angle) * 3, first.y + Math.sin(first.angle) * 3, 0.22)
    let metres = 0
    for (let i = 0; i < 900; i++) for (const w of crowd) {
      const { x, y } = w
      walk.advance(w, w.speed, 1 / 24, p, i % 180 < 15)
      assert.ok(streets.onWalk(w.x, w.y))
      assert.ok(!obstacles.push(w.x, w.y, 0.34).hit)
      metres += Math.hypot(w.x - x, w.y - y)
    }
    assert.ok(metres > 270)
  }
})

test('steering while stopped stays upright and a fast turn settles without a snap', () => {
  const bike = newBike()
  const step = steer => rideBike(bike, { steer, gas: 0 }, { grip: 1.35, drag: 0, top: 23, bump: () => 0 }, 1 / 120)
  for (let i = 0; i < 90; i++) step(1)
  assert.equal(bike.lean, 0)
  bike.vx = 16
  let peak = 0
  for (let i = 0; i < 360; i++) {
    const old = bike.lean
    step(i < 120 ? 1 : 0)
    peak = Math.max(peak, Math.abs(bike.lean))
    assert.ok(Math.abs(bike.lean - old) < 0.02)
  }
  assert.ok(peak > 0.12 && peak < Math.PI / 9)
  assert.ok(Math.abs(bike.lean) < 0.01)
})

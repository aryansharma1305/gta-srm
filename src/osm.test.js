import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { MODELS } from './landmarks.js'
import { BUILDINGS } from './places.js'
import { buildingHeight, polygons, projector } from './osm.js'

const p = (lat, lon) => ({ lat, lon })

test('projects north and east as positive metres', () => {
  const [x, y] = projector(12.8, 80)(p(12.801, 80.001))
  assert.ok(Math.abs(x - 108.55) < 0.1)
  assert.ok(Math.abs(y - 111.32) < 0.01)
})

test('uses tagged heights, ignores impossible ones, and guesses the rest by size', () => {
  const bounds = { minlat: 12.8, minlon: 80, maxlat: 12.8001, maxlon: 80.0001 }
  const block = { ...bounds, maxlat: 12.801 }
  assert.equal(buildingHeight({ tags: { 'building:levels': '15' }, bounds }), 52.5)
  assert.equal(buildingHeight({ tags: { name: 'Hostel', height: '2', 'building:levels': '0' }, bounds }), 14)
  assert.equal(buildingHeight({ tags: {}, bounds }), 7)
  assert.equal(buildingHeight({ tags: {}, bounds: block }), 14)
})

test('joins split rings and gives holes to the outer that contains them', () => {
  const member = (role, ...geometry) => ({ role, geometry })
  const result = polygons({
    type: 'relation',
    members: [
      member('outer', p(0, 0), p(0, 9), p(9, 9)),
      member('outer', p(0, 0), p(9, 0), p(9, 9)),
      member('outer', p(20, 20), p(20, 29), p(29, 29), p(20, 20)),
      member('inner', p(3, 3), p(3, 4), p(4, 4), p(3, 3)),
    ],
  })
  assert.deepEqual(result.map(r => r.holes.length).sort(), [0, 1])
})

test('every campus building produces a shape', () => {
  const { elements } = JSON.parse(readFileSync(new URL('../public/campus.json', import.meta.url)))
  const buildings = elements.filter(e => e.tags?.building)
  assert.ok(buildings.length > 50)
  for (const b of buildings) assert.ok(polygons(b).length, `building ${b.id}`)
})

test('building corrections point at buildings that exist', () => {
  const { elements } = JSON.parse(readFileSync(new URL('../public/campus.json', import.meta.url)))
  const ids = new Set(elements.filter(e => e.tags?.building).map(e => String(e.id)))
  for (const [id, { model }] of Object.entries(BUILDINGS)) {
    assert.ok(ids.has(id), `building ${id}`)
    if (model) assert.ok(MODELS[model], `model ${model}`)
  }
})

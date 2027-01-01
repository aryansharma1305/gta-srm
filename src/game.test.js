import { grade } from './study.js'
import { taxiPath } from './autoRide.js'
import { projector } from './osm.js'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { createColliders } from './collide.js'
import { buildGraph, nearest, route } from './graph.js'
import { MISSIONS, createMissions } from './missions.js'

test('walls push a circle back to its own side', () => {
  const c = createColliders()
  c.wall(0, 0, 100, 0)
  const above = c.push(50, 0.2, 0.5), below = c.push(50, -0.2, 0.5)
  assert.ok(above.hit && Math.abs(above.y - 0.5) < 1e-9)
  assert.ok(below.hit && Math.abs(below.y + 0.5) < 1e-9)
  assert.equal(c.push(50, 3, 0.5).hit, false)
})

test('posts block movement but not the camera, walls block both', () => {
  const c = createColliders()
  c.post(5, 0, 0.5)
  assert.equal(c.sight(0, 0, 10, 0), 1)
  assert.ok(c.push(5.6, 0, 0.4).hit)
  c.wall(8, -5, 8, 5)
  assert.equal(c.sight(0, 0, 10, 0), 0.8)
})

test('GPS takes the shortest connected way and copes with no way', () => {
  const nodes = buildGraph([
    { line: [[0, 0], [10, 0], [10, 10]], width: 6 },
    { line: [[0, 0], [0, 50], [10, 10]], width: 6 },
    { line: [[500, 500], [510, 500]], width: 6 },
  ])
  assert.deepEqual(route(nodes, nearest(nodes, 0, 0), nearest(nodes, 11, 11)), [[0, 0], [10, 0], [10, 10]])
  assert.deepEqual(route(nodes, nearest(nodes, 0, 0), nearest(nodes, 505, 500)), [])
})

test('one-way roads mark the wrong direction', () => {
  const nodes = buildGraph([{ line: [[0, 0], [10, 0]], width: 6, oneway: true }])
  assert.deepEqual([nodes[0].edges[0].wrong, nodes[1].edges[0].wrong], [false, true])
})

test('missions: steps, win, timeout and spilled chai', () => {
  const chai = MISSIONS.find(m => m.id === 'chai')
  const m = createMissions()
  m.begin(chai)
  assert.equal(m.bump(), undefined) // no chai on board yet
  assert.equal(m.update(1, () => false), undefined)
  assert.equal(m.update(1, p => p === 'Coffee House').type, 'step')
  assert.equal(m.update(1, p => p === 'Vendhar Square').type, 'win')
  assert.ok(m.done.has('chai') && !m.active)
  m.begin(chai)
  assert.equal(m.update(999, () => true).type, 'lose')
  m.begin(chai)
  m.update(1, () => true)
  m.bump(); m.bump()
  assert.equal(m.bump().type, 'lose')
})

test('missions: counting cones, escaping and food on board from the start', () => {
  const m = createMissions(), nowhere = () => false
  m.begin(MISSIONS.find(x => x.id === 'cones'))
  assert.equal(m.update(1, nowhere, { knocked: 14 }), undefined)
  assert.equal(m.update(1, nowhere, { knocked: 1 }).type, 'win')
  m.begin(MISSIONS.find(x => x.id === 'idcard'))
  assert.equal(m.update(1, nowhere, { stars: 2 }), undefined)
  assert.equal(m.update(1, nowhere, { stars: 0 }).type, 'step')
  m.begin(MISSIONS.find(x => x.id === 'biryani'))
  m.bump(); m.bump(); m.bump()
  assert.equal(m.bump().type, 'lose')
})

test('attendance requires getting off at the drop-off and reaching the doors on foot', () => {
  const m = createMissions()
  m.begin(MISSIONS.find(x => x.id === 'attendance'))
  const park = (name, range) => name === 'Tech Park' && range === 10
  const door = (name, range) => name === 'Tech Park entrance' && range < 3
  assert.equal(m.update(1, park, { riding: true }), undefined)
  assert.equal(m.update(1, park, { down: true }), undefined)
  assert.equal(m.update(1, park, { riding: false }).type, 'step')
  assert.equal(m.update(1, door, { riding: true }), undefined)
  assert.equal(m.update(1, door, { riding: false }).type, 'win')
})

for (const [id, answers] of [['commute', [1, 0, 2]], ['practical', [1, 2, 0]]]) {
  test(id + ' needs the ride, dismount, entrance and passing grade', () => {
    const m = createMissions(), mission = MISSIONS.find(x => x.id === id)
    const arrive = (place, riding) => m.update(1, name => name === place, { riding })
    m.begin(mission)
    assert.equal(m.submit(true), false)
    assert.equal(arrive(mission.steps[0].to, true).type, 'step')
    assert.equal(arrive('Tech Park', true), undefined)
    assert.equal(arrive('Tech Park', false).type, 'step')
    assert.equal(arrive('Tech Park entrance', false).type, 'lesson')
    assert.equal(m.update(100, () => true), undefined)
    assert.equal(m.done.has(id), false)
    assert.equal(grade(id, answers.slice(0, 2)).passed, false)
    assert.equal(grade(id, [0, 0, 0]).passed, false)
    assert.equal(m.submit(grade(id, answers).passed).type, 'win')
    assert.equal(m.done.has(id), true)
    assert.equal(m.submit(true), false)
  })
}

test('Auto Anna follows the mapped service road in both directions', () => {
  const { elements } = JSON.parse(readFileSync(new URL('../public/campus.json', import.meta.url)))
  const b = elements.find(e => e.id === 35460706).bounds
  const project = projector((b.minlat + b.maxlat) / 2, (b.minlon + b.maxlon) / 2)
  const roads = elements.filter(e => e.tags?.highway).map(e => ({
    line: e.geometry.map(project), kind: ['path', 'footway', 'steps'].includes(e.tags.highway) ? 'path' : 'minor',
  }))
  const home = { x: -403, y: -811 }, gate = { x: -334, y: -62 }
  for (const [start, end] of [[home, gate], [gate, home]]) {
    const path = taxiPath(roads, start, end)
    assert.ok(path.getLength() > 820 && path.getLength() < 845)
    assert.ok(path.getPoint(0).distanceTo(start) < 1)
    assert.ok(path.getPoint(1).distanceTo(end) < 1)
    for (let i = 0; i < 100; i++) assert.ok(path.getPoint(i / 100).distanceTo(path.getPoint((i + 1) / 100)) < 8.5)
  }
})

test('the sprint needs four ridden checkpoints, keeps elapsed time across splits and resets on retry', () => {
  const s = createMissions(), circuit = MISSIONS.find(m => m.id === 'circuit')
  s.begin(circuit)
  const checkpoint = (dt, riding = true, down = false) => s.update(dt, name => name === circuit.steps[s.step].to, { riding, down })
  assert.equal(checkpoint(2, false), undefined)
  assert.equal(checkpoint(1, true, true), undefined)
  assert.equal(checkpoint(20).type, 'step')
  assert.equal(s.elapsed, 23)
  assert.equal(checkpoint(15).type, 'step')
  assert.equal(checkpoint(22).type, 'step')
  assert.equal(checkpoint(16).type, 'win')
  assert.equal(s.elapsed, 76)
  assert.ok(s.done.has('circuit'))
  s.begin(circuit)
  assert.equal(s.elapsed, 0)
  assert.equal(checkpoint(60).type, 'lose')
})

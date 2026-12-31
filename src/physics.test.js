import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { createColliders } from './collide.js'
import { JOINTS, bounce, createBodies, createFall, newBike, rideBike } from './physics.js'

const ROAD = { grip: 1.35, drag: 0, top: 23, bump: () => 0 }, DT = 1 / 120
const drive = (b, input, seconds, road = ROAD) => {
  let landing = 0, slip = 0, air = 0
  for (let i = 0; i < seconds / DT; i++) {
    landing = Math.max(landing, rideBike(b, { gas: 0, steer: 0, handbrake: false, ...input }, road, DT))
    slip = Math.max(slip, b.slip)
    air = Math.max(air, b.air)
  }
  return { landing, slip, air }
}
const flat = { push: (x, y) => ({ x, y, hit: false }), ground: () => 0 }

test('scooter reaches speed, brakes to a stop and does not creep', () => {
  const b = newBike()
  drive(b, { gas: 1 }, 8)
  assert.ok(b.speed > 18 && b.speed < 23, `speed ${b.speed}`)
  const from = b.x
  drive(b, { gas: -1 }, 1.4)
  assert.ok(b.x - from < 25, `braking took ${b.x - from} m`)
  const still = newBike()
  drive(still, {}, 2)
  assert.equal(still.x, 0)
})

test('tyres hold a normal bend, handbrake slides, wet road slides more', () => {
  const at = () => Object.assign(newBike(), { vx: 14 })
  const grip = drive(at(), { steer: 1 }, 1).slip, locked = drive(at(), { steer: 1, handbrake: true }, 1).slip
  assert.ok(grip < 0.6, `slip ${grip}`)
  assert.ok(locked > 3, `slip ${locked}`)
  const wide = grip => { const b = at(); drive(b, { steer: 1 }, 1, { ...ROAD, grip }); return b.y }
  assert.ok(wide(0.8) < wide(1.35))
})

test('steering is the same at 60 and 240 steps a second', () => {
  const run = dt => { const b = Object.assign(newBike(), { vx: 12 }); for (let i = 0; i < 1 / dt; i++) rideBike(b, { gas: 0.5, steer: 0.6, handbrake: false }, ROAD, dt); return b }
  const a = run(1 / 60), b = run(1 / 240)
  assert.ok(Math.hypot(a.x - b.x, a.y - b.y) < 0.6)
})

test('speed breakers: slow stays down, fast takes off and lands', () => {
  const bump = x => (Math.abs(x - 10) < 0.75 ? 0.11 * Math.cos(((x - 10) / 0.75) * Math.PI / 2) ** 2 : 0)
  const over = vx => drive(Object.assign(newBike(), { vx }), { gas: 0.2 }, 1.5 + 10 / vx, { ...ROAD, bump })
  assert.ok(over(3).air < 0.1)
  const fast = over(15)
  assert.ok(fast.air > 0.15 && fast.air < 0.8, `air ${fast.air}`)
  assert.ok(fast.landing > 1 && fast.landing < 5, `landing ${fast.landing}`)
})

test('bounce turns velocity away from a wall and reports the force', () => {
  const b = { vx: 3, vy: -10 }
  assert.equal(bounce(b, 0, 1), 10)
  assert.ok(b.vy > 0 && b.vx < 3 && b.vx > 0)
  assert.equal(bounce(b, 0, 1), 0)
})

test('a struck cone tumbles, then sleeps on the ground', () => {
  const bodies = createBodies(flat), cone = bodies.add({ x: 0, y: 0, half: [0.18, 0.36, 0.18], mass: 3 })
  const [hits, dx] = bodies.strike(-0.5, 0, 0.45, 12, 0, 190)
  assert.equal(hits.length, 1)
  assert.ok(dx < 0 && dx > -1, 'a heavy scooter hardly slows')
  let tilt = 0
  for (let i = 0; i < 60 * 12; i++) {
    bodies.step(1 / 60)
    tilt = Math.max(tilt, 1 - new Vector3(0, 1, 0).applyQuaternion(cone.q).y)
    assert.ok(Number.isFinite(cone.p.x) && cone.p.y > 0.05 && cone.p.y < 4, `height ${cone.p.y}`)
  }
  assert.ok(tilt > 0.5, `tilt ${tilt}`)
  assert.ok(!cone.awake, 'came to rest')
  assert.ok(cone.p.x > 1 && cone.p.x < 30, `went ${cone.p.x} m`)
})

test('a resting object stays where it is', () => {
  const bodies = createBodies(flat), box = bodies.add({ x: 0, y: 0, half: [0.3, 0.45, 0.3], mass: 12 })
  bodies.wake(box)
  for (let i = 0; i < 300; i++) bodies.step(1 / 60)
  assert.ok(!box.awake && box.p.length() < 0.5 && box.q.w > 0.999)
})

test('a falling person keeps their shape and lies down', () => {
  const pose = { Pelvis: [0, 1, 0], Head: [0, 1.65, 0], L_UpperArm: [0, 1.45, -0.18], R_UpperArm: [0, 1.45, 0.18], L_Forearm: [0, 1.15, -0.2], R_Forearm: [0, 1.15, 0.2], L_Hand: [0, 0.9, -0.2], R_Hand: [0, 0.9, 0.2],
    L_Thigh: [0, 0.95, -0.1], R_Thigh: [0, 0.95, 0.1], L_Calf: [0, 0.5, -0.1], R_Calf: [0, 0.5, 0.1], L_Foot: [0, 0.1, -0.1], R_Foot: [0, 0.1, 0.1] }
  const joints = Object.fromEntries(JOINTS.map(n => [n, new Vector3(...pose[n])]))
  const fall = createFall(joints, new Vector3(8, 3, 0), new Vector3(0, 0, -3), flat)
  for (let i = 0; i < 60 * 4; i++) fall.step(1 / 60)
  const { Pelvis, Head, L_Thigh, L_Calf } = fall.points
  assert.ok(Pelvis.now.y < 0.45 && Head.now.y < 0.7, `pelvis ${Pelvis.now.y} head ${Head.now.y}`)
  assert.ok(Math.abs(L_Thigh.now.distanceTo(L_Calf.now) - 0.45) < 0.06)
  assert.ok(Pelvis.now.x > 1.5 && Pelvis.now.x < 15, `slid ${Pelvis.now.x}`)
  assert.ok(fall.speed < 0.6, `still moving at ${fall.speed}`)
})

test('a falling body never goes through a wall', () => {
  const walls = createColliders(), joints = Object.fromEntries(JOINTS.map((n, i) => [n, new Vector3(-0.6 + (i % 3) * 0.05, 0.4 + i * 0.09, (i % 2) * 0.2)]))
  walls.wall(0, -20, 0, 20)
  const fall = createFall(joints, new Vector3(14, 2, 0), new Vector3(0, 0, -4), { push: walls.push, sight: walls.sight, ground: () => 0 })
  for (let i = 0; i < 180; i++) {
    fall.step(1 / 60)
    for (const [name, p] of Object.entries(fall.points)) assert.ok(p.now.x < 0.02, `${name} at ${p.now.x} in frame ${i}`)
  }
})

test('brake holds at rest until a fresh press to back up, including on dirt', () => {
  for (const drag of [0, 1.7]) {
    const road = { ...ROAD, drag }
    const b = Object.assign(newBike(), { vx: 14 })
    drive(b, { gas: -1 }, 3, road)
    assert.ok(Math.abs(b.vx) < 1e-5, `rolled backwards at ${b.vx}`)
    drive(b, {}, 0.1, road)
    drive(b, { gas: -1 }, 3, road)
    assert.ok(b.vx < -1 && b.vx >= -2.01)
    drive(b, {}, 4, road)
    assert.ok(Math.abs(b.vx) < 1e-5)
  }
})

test('throttle and brake build progressively and wet braking takes longer', () => {
  const b = newBike()
  drive(b, { gas: 1 }, 0.05)
  assert.ok(b.vx > 0 && b.vx < 0.2)
  const stop = grip => {
    const bike = Object.assign(newBike(), { vx: 14 })
    drive(bike, { gas: -1 }, 3, { ...ROAD, grip })
    return bike.x
  }
  assert.ok(stop(1.35) > 10 && stop(0.82) > stop(1.35) + 2)
})

test('speed breaker landing forces are consistent across simulation rates', () => {
  const road = { ...ROAD, bump: x => Math.abs(x - 4) < 0.75 ? 0.11 * Math.cos((x - 4) * Math.PI / 1.5) ** 2 : 0 }
  const forces = [120, 144, 165, 240].map(hz => {
    let peak = 0
    const b = Object.assign(newBike(), { vx: 18 })
    for (let i = 0; i < hz; i++) peak = Math.max(peak, rideBike(b, { gas: 0, steer: 0 }, road, 1 / hz))
    return peak
  })
  assert.ok(Math.min(...forces) > 2 && Math.max(...forces) - Math.min(...forces) < 0.2, String(forces))
})

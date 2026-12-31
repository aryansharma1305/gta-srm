import test from 'node:test'
import assert from 'node:assert/strict'
import { createColliders } from './collide.js'
import { moveOnFoot, newWalker } from './locomotion.js'

const walk = (hz, wall = false) => {
  const p = { x: 0, y: 0, heading: 0, yaw: 0, foot: newWalker(), stamina: 1 }
  const world = createColliders()
  if (wall) world.wall(3, -10, 3, 10)
  const run = (ahead, side, seconds) => {
    for (let i = 0; i < Math.round(seconds * hz); i++) moveOnFoot(p, { ahead, side, sprint: true }, world, 1 / hz)
  }
  return { p, run }
}
test('turns carry momentum and a reversal stops before running backwards', () => {
  const { p, run } = walk(60)
  run(1, 0, 1)
  run(-1, 0, 0.1)
  assert.ok(p.foot.vx > 0 && p.foot.vx < 4)
  run(-1, 0, 0.6)
  assert.ok(p.foot.vx < -5)
  run(0, 0, 0.4)
  assert.equal(p.speed, 0)
})
test('walls stop the walk animation but allow sliding along them', () => {
  const { p, run } = walk(30, true)
  run(1, 0, 2)
  assert.ok(p.speed < 0.01 && p.x <= 2.681)
  run(1, 1, 1)
  assert.ok(p.y > 2 && p.x <= 2.681)
})
test('diagonal running has the same speed at 30 and 120 fps', () => {
  const a = walk(30), b = walk(120)
  a.run(1, 1, 2)
  b.run(1, 0, 2)
  assert.ok(Math.abs(Math.hypot(a.p.x, a.p.y) - b.p.x) < 0.1)
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera } from 'three'
import { createChase } from './chase.js'
import { createColliders } from './collide.js'
import { newBike } from './physics.js'

test('camera pulls in at a wall and eases out when the wall ends', () => {
  const camera = new PerspectiveCamera(56), walls = createColliders()
  const step = createChase(camera, walls, false)
  const p = { motion: newBike(), riding: true, speed: 0, sinceLook: 0, pitch: 0.2, yaw: 0, x: 0, y: 0, h: 0.2, shake: 0 }
  step(p, 1 / 60)
  assert.ok(camera.position.x < -5)
  walls.wall(-2, -1, -2, 1)
  step(p, 1 / 60)
  assert.ok(camera.position.x > -2)
  p.y = 2
  step(p, 1 / 60)
  assert.ok(camera.position.x > -2.5)
  for (let i = 0; i < 70; i++) step(p, 1 / 60)
  assert.ok(camera.position.x < -5)
})

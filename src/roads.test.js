import test from 'node:test'
import assert from 'node:assert/strict'
import { along, ribbon, roadIndex } from './roads.js'

const corner = [[0, 0], [10, 0], [10, 10]]

test('ribbon keeps its width through a corner', () => {
  const [start, bend, end] = ribbon(corner, 2)
  assert.deepEqual(start.left, [0, 1])
  assert.ok(Math.hypot(bend.left[0] - 9, bend.left[1] - 1) < 1e-9)
  assert.equal(end.distance, 20)
})

test('ribbon ignores repeated points', () => {
  assert.equal(ribbon([[0, 0], [0, 0], [5, 0]], 2).length, 2)
  assert.equal(ribbon([[0, 0], [0, 0]], 2).length, 0)
})

test('along keeps even spacing across corners', () => {
  const points = along(corner, 4, 0)
  assert.deepEqual(points.map(p => [p.x, p.y]), [[2, 0], [6, 0], [10, 0], [10, 4], [10, 8]].slice(0, points.length))
  assert.equal(points.length, 5)
})

test('clearance is measured from the road edge', () => {
  const clearance = roadIndex([{ line: [[0, 0], [100, 0]], width: 6 }])
  assert.equal(clearance(50, 5), 2)
  assert.equal(clearance(50, 0), -3)
  assert.equal(clearance(50, 500), Infinity)
})

test('tyres follow the top road at crossings and descend over the shoulder', () => {
  const road = roadIndex([{ line: [[0, 0], [100, 0]], width: 6, height: 0.22 },
    { line: [[10, -10], [10, 10]], width: 4, height: 0.32 }])
  assert.equal(road.heightAt(10, 0), 0.32)
  assert.equal(road.heightAt(20, 1), 0.22)
  assert.ok(road.heightAt(20, 3.2) < 0.22 && road.heightAt(20, 3.2) > 0)
  assert.equal(road.heightAt(20, 4), 0)
})

import * as T from 'three'
import { buildGraph, nearest, route } from './graph.js'
import { turnTo } from './locomotion.js'
import { createPerson, HERO, loiter } from './people.js'
import { parked, vehicleLayers } from './vehicles.js'

// Round only the last few metres before each bend. A spline through the
// sparse road nodes alone cuts through the buildings at both right turns.
export function taxiPath(roads, start, end) {
  const graph = buildGraph(roads.filter(r => r.kind !== 'path'))
  const nodes = route(graph, nearest(graph, start.x, start.y), nearest(graph, end.x, end.y))
    .map(([x, y]) => new T.Vector2(x, y))
  const path = new T.CurvePath()
  let from = nodes[0]
  for (let i = 1; i < nodes.length - 1; i++) {
    const corner = nodes[i]
    const offset = p => corner.clone().lerp(p, Math.min(0.38, 4 / corner.distanceTo(p)))
    const a = offset(nodes[i - 1]), b = offset(nodes[i + 1])
    path.add(new T.LineCurve(from, a))
    path.add(new T.QuadraticBezierCurve(a, corner, b))
    from = b
  }
  path.add(new T.LineCurve(from, nodes.at(-1)))
  return path
}

export function createAuto(scene, world, player) {
  const car = parked('auto', '#f2b41b')
  for (const part of vehicleLayers('auto')) {
    if (!part.slots) continue
    const driver = new T.Mesh(part.geometry, part.material)
    driver.scale.y = 0.92
    car.add(driver)
  }
  const passenger = createPerson(HERO)
  passenger.position.set(-0.84, 0.4, 0.2)
  passenger.scale.setScalar(0.85)
  loiter(passenger, 'sit', 9)
  car.add(passenger)
  scene.add(car)
  car.visible = false
  let path, distance, length, speed
  return {
    start(from, to) {
      path = taxiPath(world.roads, world.spots[from], world.spots[to])
      length = path.getLength()
      distance = speed = 0
      if (player.riding) player.mount()
      player.person.visible = player.scooter.visible = false
      car.visible = true
      player.passenger = true
      player.pitch = 0.2
    },
    stop() {
      player.passenger = false
      car.visible = false
      player.person.visible = player.scooter.visible = true
    },
    update(dt) {
      const point = d => path.getPoint(T.MathUtils.clamp(d / length, 0, 1))
      const tangent = d => point(d + 1).sub(point(d - 1)).normalize()
      const direction = tangent(distance)
      const heading = Math.atan2(direction.y, direction.x)
      const corner = Math.max(0, direction.dot(tangent(distance + 10)))
      const target = Math.min(4 + 8 * corner, Math.sqrt(6 * (length - distance)) + 0.5)
      speed += T.MathUtils.clamp(target - speed, -5 * dt, 2.6 * dt)
      const { x, y } = point(distance).addScaledVector(new T.Vector2(-direction.y, direction.x), 1.05)
      const h = world.heightAt(x, y)
      car.position.set(x, h, -y)
      car.rotation.set(0, heading, 0)
      Object.assign(player, { x, y, h, heading, speed, yaw: distance ? turnTo(player.yaw, heading, 1 - Math.exp(-dt * 4)) : heading })
      distance += speed * dt
      return Math.max(0, length - distance)
    },
  }
}

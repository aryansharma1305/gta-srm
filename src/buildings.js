import * as THREE from 'three'
import { tinted } from './batch.js'
import { signMesh } from './landmarks.js'
import { SHOP_COUNT, SHOP_ROOMS } from './textures.js'

// Runs fn once per long wall with its middle, angle (local +z = outward) and length.
function eachWall(points, shortest, fn) {
  const flip = THREE.ShapeUtils.isClockWise(points)
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i], length = a.distanceTo(b)
    if (length < shortest) continue
    fn({ a, b, length, angle: Math.atan2(b.y - a.y, b.x - a.x) + (flip ? Math.PI : 0) })
  }
}

const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z)

export function parapet(points, height, color) {
  const parts = []
  eachWall(points, 0.5, ({ a, b, length, angle }) =>
    parts.push(box(length + 0.25, 1.05, 0.25, 0, height, -0.12).rotateY(angle).translate((a.x + b.x) / 2, 0, -(a.y + b.y) / 2)))
  return parts.length ? tinted([[color, ...parts]]) : null
}

// Every wall is split into whole 4 m bays with one window each. The wall texture uses the same split.
export const bays = length => Math.max(1, Math.round(length / 4))

// Coloured piers between the bays, for flats and hostels.
export function bands(points, height, colors) {
  const rows = [[colors[0]], [colors[1]]]
  eachWall(points, 6, ({ a, b, length, angle }) => {
    const count = bays(length)
    for (let i = 0; i <= count; i += 3) {
      const p = a.clone().lerp(b, Math.min(1, Math.max(0, i / count)))
      rows[(i / 3) % 2].push(box(0.95, height + 1.4, 0.55, 0, 0, 0.18).rotateY(angle).translate(p.x, 0, -p.y))
    }
  })
  return tinted(rows.filter(row => row.length > 1))
}

// Things that stick out of a wall, one entry per window bay: sun hoods, AC units and balconies.
export function wallFittings(points, height, homes, random, out) {
  eachWall(points, 3, ({ a, b, length, angle }) => {
    const count = bays(length)
    for (let i = 0; i < count; i++) {
      const p = a.clone().lerp(b, (i + 0.5) / count), nx = Math.sin(angle), ny = -Math.cos(angle)
      for (let z = 0; z < height - 2; z += 3.5) {
        const at = { x: p.x, y: p.y, z, angle }
        if (homes && i % 3 === 1 && z) out.balconies.push(at)
        else out.hoods.push(at)
        if (random() < (homes ? 0.16 : 0.1)) out.coolers.push({ ...at, x: p.x + Math.cos(angle) * 1.45, y: p.y + Math.sin(angle) * 1.45, out: [nx, ny] })
      }
    }
  })
}
// Window bay is 4 m by 3.5 m; the window top is 2.7 m up.
export const hood = () => tinted([['#d8d2c6', box(2.35, 0.09, 0.62, 0, 2.76, 0.3)]])
export const cooler = () => tinted([
  ['#dcdcd6', box(0.82, 0.56, 0.3, 0, 0.5, 0.24)], ['#4c5054', new THREE.CylinderGeometry(0.21, 0.21, 0.02, 18).rotateX(Math.PI / 2).translate(-0.12, 0.78, 0.4), box(0.05, 0.05, 0.4, -0.3, 0.45, 0.2), box(0.05, 0.05, 0.4, 0.3, 0.45, 0.2)],
])
export const balcony = () => tinted([
  ['#e6e1d6', box(3.1, 0.14, 1.25, 0, -0.02, 0.6), box(0.12, 1.1, 1.2, -1.5, 0.1, 0.6)],
  ['#4b5054', box(3.05, 0.05, 0.05, 0, 1.08, 1.18), box(3.05, 0.03, 0.03, 0, 0.2, 1.18), box(0.04, 0.05, 1.2, 1.5, 1.08, 0.6), ...Array.from({ length: 13 }, (_, i) => box(0.025, 0.9, 0.025, -1.45 + i * 0.242, 0.18, 1.18)), ...[0.2, 0.55, 0.9].map(z => box(0.025, 0.9, 0.025, 1.5, 0.18, z))],
  ['#2a3035', box(1.7, 2.25, 0.05, 0.1, 0.1, 0.02)], ['#b9b4a9', box(0.07, 2.25, 0.08, 0.1, 0.1, 0.03), box(1.85, 0.08, 0.1, 0.1, 2.35, 0.03)],
])

// Rooftop terrace: stair room, water tanks and the open frame seen on the real towers.
export function terrace(points, height) {
  const c = points.reduce((sum, p) => sum.add(p), new THREE.Vector2()).divideScalar(points.length)
  const parts = [box(7, 3.2, 6, c.x, height, -c.y)]
  for (const x of [-8, 0, 8]) for (const z of [-8, 8]) parts.push(box(0.5, 5.4, 0.5, c.x + x, height, -c.y + z))
  for (const z of [-8, 8]) parts.push(box(17, 0.5, 0.6, c.x, height + 5.4, -c.y + z))
  for (let x = -8; x <= 8; x += 2) parts.push(box(0.3, 0.35, 17, c.x + x, height + 5.9, -c.y))
  return tinted([['#f4f2ee', ...parts], ['#26282b', box(2, 1.8, 2, c.x - 5, height, -c.y + 5), box(2, 1.8, 2, c.x + 5, height, -c.y - 5)]])
}

// Name board and green tin awning on the two longest walls.
export function hostelFront(points, sign) {
  const group = new THREE.Group(), walls = []
  eachWall(points, 8, wall => walls.push(wall))
  walls.sort((p, q) => q.length - p.length)
  for (const { a, b, length, angle } of walls.slice(0, 2)) {
    const front = new THREE.Group()
    const w = Math.min(length * 0.8, 26)
    const awning = new THREE.Mesh(tinted([
      ['#3f7f63', new THREE.BoxGeometry(w, 0.08, 4.2).rotateX(0.18).translate(0, 3.5, 2.6)],
      ['#55595c', ...[-0.45, -0.15, 0.15, 0.45].map(x => box(0.1, 3.1, 0.1, x * w, 0, 4.4))],
      ['#1d4a86', box(8, 1.9, 0.15, 0, 5.1, 0.75)],
    ]), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }))
    awning.castShadow = awning.receiveShadow = true
    const name = signMesh(sign, 7.4, 1.5, '#ffffff')
    name.position.set(0, 6.05, 0.84)
    front.add(awning, name)
    front.position.set((a.x + b.x) / 2, 0, -(a.y + b.y) / 2)
    front.rotation.y = angle
    group.add(front)
  }
  return group
}

// Shop units on the wall that faces the road. Returns pieces to merge with everyone else's.
export function shopFront(points, clearance, random) {
  let best
  eachWall(points, 4.5, wall => {
    const distance = clearance((wall.a.x + wall.b.x) / 2, (wall.a.y + wall.b.y) / 2)
    if (!best || distance < best.distance) best = { ...wall, distance }
  })
  if (!best || best.distance > 28) return null
  const signs = [], solid = [], glow = []
  const units = Math.max(1, Math.floor(best.length / 6.5)), w = best.length / units - 0.5
  for (let i = 0; i < units; i++) {
    const p = best.a.clone().lerp(best.b, (i + 0.5) / units)
    const place = g => g.rotateY(best.angle).translate(p.x, 0, -p.y)
    const row = Math.floor(random() * SHOP_COUNT)
    const plane = new THREE.PlaneGeometry(w, 1.15).translate(0, 3.75, 0.56)
    const uv = plane.attributes.uv
    for (let v = 0; v < 4; v++) uv.setY(v, 1 - (row + 1 - uv.getY(v)) / SHOP_COUNT)
    signs.push(place(plane))
    solid.push(
      ['#2a2a2c', place(box(w, 1.25, 0.5, 0, 3.12, 0.28))],
      [['#8b3a2f', '#35618e', '#5a7d4a', '#a8a49c'][row % 4], place(new THREE.BoxGeometry(w, 0.06, 2).rotateX(0.22).translate(0, 2.95, 1.2))],
      ['#6e6a63', place(box(w, 0.9, 0.5, 0, 0, 0.45))])
    if (random() < 0.8) {
      const room = new THREE.PlaneGeometry(w - 0.5, 1.8).translate(0, 1.85, 0.12), at = room.attributes.uv
      for (let v = 0; v < 4; v++) at.setX(v, (row % SHOP_ROOMS + at.getX(v)) / SHOP_ROOMS)
      glow.push(place(room))
    } else solid.push(['#7d8a93', place(box(w - 0.4, 2.8, 0.1, 0, 0, 0.08))])
  }
  return { signs, solid, glow }
}

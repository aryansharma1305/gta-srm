import * as THREE from 'three'
import { createBatch } from './batch.js'
import { parked } from './vehicles.js'

const PINK = '#ecbcb6', WHITE = '#f6efe6', DARK = '#4c4544', YELLOW = '#e2ac2f', FRAME = '#d5d3cb', FLOWER = '#d9367f'

const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z)
const cylinder = (top, bottom, h, x, y, z) =>
  new THREE.CylinderGeometry(top, bottom, h, 16).translate(x, y + h / 2, z)
const extrude = (shape, depth) => new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false })

function windowShape(width, height, arched) {
  const r = width / 2
  const shape = new THREE.Shape().moveTo(-r, 0)
  if (arched) shape.lineTo(-r, height - r).absarc(0, height - r, r, Math.PI, 0, true)
  else shape.lineTo(-r, height).lineTo(r, height)
  return shape.lineTo(r, 0)
}

// Puts rows of windows on every long wall. points = closed outline, x = east, y = north.
export function addFacade(batch, points, height, { rows, spacing, arched, glass }) {
  const outward = THREE.ShapeUtils.isClockWise(points) ? -1 : 1
  const base = 4
  const rowHeight = (height - base) / rows
  const w = arched ? 2 : 2.8, h = rowHeight * (arched ? 0.8 : 0.5)
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i]
    const length = a.distanceTo(b)
    const count = Math.floor(length / spacing)
    if (length < 8) continue
    const angle = Math.atan2(b.y - a.y, b.x - a.x) + (outward < 0 ? Math.PI : 0)
    for (let n = 0; n < count; n++) {
      const at = a.clone().lerp(b, (n + 0.5) / count)
      for (let row = 0; row < rows; row++) {
        const place = g => g.rotateY(angle).translate(at.x, base + row * rowHeight, -at.y)
        batch.add(WHITE, place(extrude(windowShape(w + 0.6, h + 0.3, arched), 0.2).translate(0, -0.15, 0)))
        batch.glass(glass, place(extrude(windowShape(w, h, arched), 0.3)))
      }
    }
  }
}

export function signMesh(text, width, height, color, glowing = false) {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = Math.round((1024 * height) / width)
  const ctx = canvas.getContext('2d')
  ctx.font = `700 ${canvas.height * 0.85}px Georgia, serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = color
  ctx.fillText(text, 512, canvas.height / 2, 1000)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  return new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    glowing
      ? new THREE.MeshBasicMaterial({ map, transparent: true, toneMapped: false })
      : new THREE.MeshStandardMaterial({ map, transparent: true })
  )
}

function paving(width, depth) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#b9a893'
  ctx.fillRect(0, 0, 128, 128)
  // Overlapping fans, drawn from the back row forward.
  for (let row = -1; row <= 3; row++) {
    for (let col = -1; col <= 2; col++) {
      const x = col * 64 + (row % 2 ? 32 : 0), y = row * 32 + 32
      ctx.beginPath(); ctx.arc(x, y, 32, 0, Math.PI * 2)
      ctx.fillStyle = '#cbbba6'; ctx.fill()
      ctx.beginPath(); ctx.arc(x, y, 25, 0, Math.PI * 2)
      ctx.fillStyle = '#85786c'; ctx.fill()
    }
  }
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.repeat.set(width / 6, depth / 6)
  map.anisotropy = 8
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(width, depth).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ map, roughness: 0.95 })
  )
  mesh.receiveShadow = true
  return mesh
}

function statue(batch, color, x, z) {
  batch.add(PINK, box(2.6, 1.6, 2.6, x, 0, z))
  batch.add(color,
    cylinder(0.9, 1.2, 0.7, x, 1.6, z),
    cylinder(0.45, 0.75, 1.5, x, 2.3, z),
    new THREE.SphereGeometry(0.42, 16, 12).translate(x, 4.15, z))
}

// Local axes: +x is right and +z is towards someone facing the gate from the highway.
export function createArchGate() {
  const batch = createBatch()
  const arch = 6.7, radius = 4.6, spring = 5.5, front = 2

  const wall = new THREE.Shape().moveTo(-14, 0)
  for (const x of [-arch, arch]) {
    wall.lineTo(x - radius, 0).lineTo(x - radius, spring)
      .absarc(x, spring, radius, Math.PI, 0, true).lineTo(x + radius, 0)
  }
  wall.lineTo(14, 0).lineTo(14, 14).lineTo(-14, 14)
  batch.add(PINK, extrude(wall, 4).translate(0, 0, -2))
  batch.add(WHITE, box(28, 0.5, 5, 0, 11, 0), box(28.6, 0.6, 5.2, 0, 14, 0), box(28, 0.25, 0.5, 0, 16, front))
  for (let x = -13.5; x <= 13.5; x += 0.9) batch.add(WHITE, cylinder(0.12, 0.2, 1.4, x, 14.6, front))

  for (const x of [-arch, arch]) {
    const trim = new THREE.Shape().absarc(0, 0, radius + 0.7, 0, Math.PI, false)
    trim.absarc(0, 0, radius, Math.PI, 0, true)
    batch.add(WHITE, extrude(trim, 4.6).translate(x, spring, -2.3))
    for (const side of [-1, 1]) {
      const px = x + side * (radius + 0.4)
      batch.add(WHITE, cylinder(0.4, 0.5, spring - 0.6, px, 0, front + 0.3), box(1.3, 0.6, 1.3, px, spring - 0.6, front + 0.3))
    }
  }

  // Plain medallion on purpose: the real one carries the official university emblem.
  batch.add(WHITE, new THREE.CylinderGeometry(1.7, 1.7, 0.4, 32).rotateX(Math.PI / 2).translate(0, 9, front + 0.2))
  batch.add('#c9c4c0', new THREE.CylinderGeometry(1.3, 1.3, 0.5, 32).rotateX(Math.PI / 2).translate(0, 9, front + 0.25))

  for (const x of [-16.5, 16.5]) {
    batch.add(PINK, box(5, 16, 6, x, 0, 0))
    for (const side of [-1, 1]) batch.add(WHITE, box(0.7, 16, 0.4, x + side * 2.2, 0, 3.1))
    batch.add(WHITE, box(6, 0.6, 7, x, 16, 0))
    const pediment = new THREE.Shape().moveTo(-3, 0).lineTo(3, 0).lineTo(0, 2.2)
    batch.add(PINK, extrude(pediment, 7).translate(x, 16.6, -3.5))
    batch.add(WHITE, extrude(windowShape(2.6, 9.4, true), 0.2).translate(x, 4.3, 3))
    batch.add(DARK, extrude(windowShape(2, 9, true), 0.3).translate(x, 4.5, 3))
    batch.add(WHITE, box(3.2, 0.4, 1.4, x, 4, 3.6), box(3.2, 0.2, 0.2, x, 5.4, 4.2))
    for (let i = -1.4; i <= 1.4; i += 0.7) batch.add(WHITE, box(0.15, 1, 0.15, x + i, 4.4, 4.2))
  }

  batch.add('#dddddd', cylinder(0.08, 0.12, 9, 9, 14.6, 0))
  ;['#138808', '#ffffff', '#ff9933'].forEach((c, i) => batch.add(c, box(2.1, 0.47, 0.06, 10.1, 22.1 + i * 0.47, 0)))

  // Navy wheel on the white stripe, visible from either side of the flag.
  for (const z of [-0.035, 0.035]) {
    batch.add('#101c79', new THREE.TorusGeometry(0.2, 0.013, 4, 32).translate(10.1, 22.805, z))
    for (let i = 0; i < 12; i++) batch.add('#101c79', box(0.39, 0.009, 0.004, 0, -0.0045, 0)
      .rotateZ(i * Math.PI / 12).translate(10.1, 22.805, z))
  }
  statue(batch, WHITE, -21, 7)
  statue(batch, WHITE, -15.5, 7)
  statue(batch, '#c9952b', 16, 9)

  for (const [x, z, length] of [[-25, 9, 6], [16, 6.5, 9]]) {
    batch.add(PINK, box(length, 0.9, 1.6, x, 0, z))
    for (let i = -length / 2 + 0.6; i < length / 2; i += 1.1) {
      batch.add('#3f7a35', new THREE.SphereGeometry(0.6, 8, 6).translate(x + i, 1.1, z))
      batch.add(FLOWER, new THREE.SphereGeometry(0.42, 8, 6).translate(x + i + 0.2, 1.6, z + 0.1))
    }
  }

  const booth = [1, 13]
  for (const dx of [-1.1, 1.1]) for (const dz of [-1, 1]) batch.add(YELLOW, box(0.12, 2.6, 0.12, booth[0] + dx, 0, booth[1] + dz))
  batch.add(YELLOW, box(2.3, 0.8, 0.1, booth[0], 0.4, booth[1] + 1))
  batch.add('#d8b271', new THREE.ConeGeometry(2.3, 1.1, 4).rotateY(Math.PI / 4).translate(booth[0], 3.1, booth[1]))

  for (const z of [9, 11.5, 14]) {
    batch.add(YELLOW, box(0.12, 1.3, 2, -9.5, 0, z), box(0.7, 0.1, 0.1, -9.5, 0, z - 0.9), box(0.7, 0.1, 0.1, -9.5, 0, z + 0.9))
  }
  for (const [x, z] of [[-6, 7], [-4, 9], [-6.5, 11], [-2.5, 7]]) {
    batch.add('#d8432b', new THREE.ConeGeometry(0.28, 0.9, 12).translate(x, 0.45, z))
    batch.add('#ffffff', cylinder(0.14, 0.2, 0.16, x, 0.4, z))
  }

  const group = batch.build()
  const sign = signMesh('SRM UNIVERSITY', 16.5, 1.8, '#2b3974')
  sign.position.set(0, 12.75, front + 0.05)
  const floor = paving(54, 20)
  floor.position.set(0, 0.03, 11)
  const campus = signMesh('KATTANKULATHUR', 6.6, 0.53, '#2b3974')
  campus.position.set(0, 11.8, front + 0.05)
  const monogram = signMesh('SRM', 2.04, 0.75, '#233779')
  monogram.position.set(0, 9, front + 0.52)
  group.add(sign, campus, monogram, floor)
  // Faces west, towards GST Road. Raised so the paving covers the road strips.
  group.rotation.y = -Math.PI / 2
  group.position.y = 0.45
  return group
}

// Local axes: +z faces GST Road.
export function createCoffeeHouse() {
  const batch = createBatch()
  const BLACK = '#1d1c1b', BRICK = '#9c5a45', RAIL = '#6d7074', WOOD = '#8a5a33', LAMP = '#ffcf7a'
  const w = 14

  // Open shop: floor, back and side walls, then the upper floor on top.
  batch.add('#a79a88', box(w, 0.2, 12, 0, 0, 2))
  batch.add(BLACK, box(w, 7.4, 0.4, 0, 0, -4), box(0.4, 3.8, 8, -w / 2, 0, 0), box(0.4, 3.8, 8, w / 2, 0, 0))
  batch.add(BLACK, box(w + 0.4, 3.6, 8, 0, 3.8, 0))
  batch.glass('#2c3a44', ...[-4.6, 0, 4.6].map(x => box(3.4, 1.3, 0.1, x, 5.7, 4.02)))
  batch.add(BLACK, box(w + 1, 1.5, 0.5, 0, 3.7, 4.4))
  batch.glow('#f3b51c', box(w + 1, 0.12, 0.55, 0, 3.62, 4.4))
  batch.glow(LAMP, ...[-4.5, -1.5, 1.5, 4.5].flatMap(x => [0, 2.5].map(z => box(0.9, 0.06, 0.25, x, 3.7, z))))
  // Lit shelves with jars, and the counter.
  for (const y of [1.2, 1.9, 2.6]) {
    batch.add(WOOD, box(6, 0.08, 0.6, 1, y, -3.5))
    ;['#c8452f', '#e0a526', '#3f7f4c', '#d9d2c0', '#7b4a2a'].forEach((c, i) =>
      batch.add(c, ...[0, 1, 2].map(n => box(0.24, 0.42, 0.24, -1.7 + i * 0.36 + n * 1.85, y + 0.08, -3.5))))
  }
  batch.glow(LAMP, box(6, 1.9, 0.05, 1, 1.2, -3.78))
  batch.add(WOOD, box(7, 1.05, 0.8, 1, 0.2, -1.9))
  batch.add('#e8e0d0', box(7.2, 0.08, 1, 1, 1.25, -1.9))
  for (const x of [-4.7, -1.6, 1.6, 4.7]) for (const z of [2, 5.6]) {
    batch.add('#d9cfbd', cylinder(0.5, 0.5, 0.06, x, 0.95, z))
    batch.add('#333333', cylinder(0.05, 0.05, 0.75, x, 0.2, z))
    for (const side of [-0.85, 0.85]) batch.add('#7d3b26', box(0.4, 0.08, 0.4, x + side, 0.65, z), box(0.4, 0.45, 0.05, x + side, 0.2, z))
  }
  // Brick terrace wall and railing, with an opening in the middle.
  for (const side of [-1, 1]) {
    batch.add(BRICK, box(5.8, 0.75, 0.3, side * 4.1, 0, 8))
    for (const y of [1.05, 1.35, 1.65]) batch.add(RAIL, box(5.8, 0.05, 0.05, side * 4.1, y, 8))
    for (let x = 1.2; x <= 7; x += 0.72) batch.add(RAIL, box(0.05, 1, 0.05, side * x, 0.7, 8))
  }

  const group = batch.build()
  const sign = signMesh('COFFEE HOUSE', 8.6, 1.05, '#ffd21f', true)
  sign.position.set(1.8, 4.6, 4.68)
  const tamil = signMesh('காபி ஹவுஸ்', 4, 0.75, '#ffd21f', true)
  tamil.position.set(-5, 4.6, 4.68)
  const menu = signMesh('Tea     Juice     Snacks     Sandwich     Burger', 11, 0.32, '#fff3c9', true)
  menu.position.set(0, 3.9, 4.68)
  const car = parked('car', '#f1f1ee')
  car.position.set(3.5, 0.02, 10.2)
  group.add(sign, tamil, menu, car)
  return group
}

export function createSignal() {
  const batch = createBatch()
  batch.add('#55585c', cylinder(0.12, 0.18, 6, 0, 0, 0), box(4, 0.16, 0.16, -2, 5.8, 0))
  for (const [x, y] of [[0, 3.4], [-3.8, 4.8]]) {
    batch.add('#17191b', box(0.9, 2.5, 0.5, x, y, 0.35))
    batch.add('#4d3f16', new THREE.SphereGeometry(0.3, 16, 12).translate(x, y + 1.25, 0.6))
    batch.add('#173f22', new THREE.SphereGeometry(0.3, 16, 12).translate(x, y + 0.5, 0.6))
  }
  const group = batch.build()
  for (const [x, y] of [[0, 3.4], [-3.8, 4.8]]) {
    const red = new THREE.Mesh(new THREE.SphereGeometry(0.33, 16, 12), new THREE.MeshBasicMaterial({ color: '#ff1f1f' }))
    red.position.set(x, y + 2, 0.6)
    group.add(red)
  }
  return group
}

// Windows on a wall facing south (+z): centres spread evenly between x0..x1 and y0..y1.
function windowGrid(z, [x0, x1, cols], [y0, y1, rows], w, h) {
  const out = []
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows; r++) {
      out.push(box(w, h, 0.4, x0 + ((c + 0.5) * (x1 - x0)) / cols, y0 + ((r + 0.5) * (y1 - y0)) / rows - h / 2, z))
    }
  }
  return out
}

// Concrete surround with a sun hood, for the same grid.
const windowFrames = (z, xs, ys, w, h) => [
  ...windowGrid(z, xs, ys, w + 0.3, h + 0.3).map(g => g.translate(0, 0, -0.06)),
  ...windowGrid(z, xs, ys, w + 0.5, 0.09).map(g => g.translate(0, h / 2 + 0.2, 0.32)),
]

// The models below use +x east, +z south, centred on the OSM footprint.
function createTechPark() {
  const batch = createBatch()
  const GLASS = '#1f3f73', RED = '#b3223d', GOLD = '#f2cf1d', PALE = '#eef0ef'
  const height = 54

  batch.add(PALE, box(22.5, height, 41, -26, 0, -2.5), box(38, height, 34, 4, 0, -6), box(16, height, 41, 30.8, 0, -2.5))
  // Glass wings, with the white slats at their feet.
  for (const [x, w] of [[-27, 17], [31.5, 11]]) {
    batch.glass(GLASS, box(w, height - 9, 0.5, x, 1, 18))
    for (let y = 5; y < height - 9; y += 3.5) batch.add('#16305a', box(w, 0.15, 0.6, x, y, 18.05))
    for (let i = -w / 2 + 1; i < w / 2; i += 2) batch.add(WHITE, box(0.25, 15, 0.4, x + i, 1, 18.6))
    batch.add(FRAME, ...windowFrames(18, [x - w / 2, x + w / 2, 4], [height - 7, height - 1, 2], 1.5, 1.5)), batch.glass(GLASS, ...windowGrid(18, [x - w / 2, x + w / 2, 4], [height - 7, height - 1, 2], 1.5, 1.5))
  }
  for (const x of [-16.6, 24.6]) {
    batch.add(RED, box(3, height, 1, x, 0, 18.1))
    batch.add(FRAME, ...windowFrames(18.6, [x - 1.5, x + 1.5, 1], [4, height, 14], 1.2, 1.2)), batch.glass(GLASS, ...windowGrid(18.6, [x - 1.5, x + 1.5, 1], [4, height, 14], 1.2, 1.2))
  }
  // Centre: white strips, yellow frame, dark glass with yellow grid.
  batch.add(GOLD, box(26, height - 1, 1, 4, 0, 11.4))
  batch.glass(GLASS, box(14, height - 18, 0.4, 4, 14, 12))
  for (const y of [22, 30, 38, 45]) batch.add(GOLD, box(14, 0.35, 0.5, 4, y, 12.1))
  for (const x of [-0.7, 8.7]) batch.add(GOLD, box(0.35, height - 18, 0.5, x, 14, 12.1))
  for (const [a, b] of [[-8.6, -3.4], [11.4, 16.6]]) batch.add(FRAME, ...windowFrames(12, [a, b, 2], [3, height - 3, 14], 1.3, 1.3)), batch.glass(GLASS, ...windowGrid(12, [a, b, 2], [3, height - 3, 14], 1.3, 1.3))
  for (const [a, b] of [[-14.6, -9.4], [17.4, 22.6]]) batch.add(FRAME, ...windowFrames(11.1, [a, b, 2], [3, height - 3, 14], 1.2, 1.2)), batch.glass(GLASS, ...windowGrid(11.1, [a, b, 2], [3, height - 3, 14], 1.2, 1.2))
  batch.add(RED, box(40, 1.6, 6, 4, height, 9.5))
  // Entrance portal.
  batch.add('#20262e', box(16, 11, 0.4, 4, 0, 12))
  batch.add(GOLD, box(18, 1.2, 5, 4, 11, 14))
  for (const x of [-4.5, 1.2, 6.8, 12.5]) batch.add(GOLD, box(0.9, 11, 0.9, x, 0, 15.8))
  // Recessed glass lobby, aluminium mullions, door pulls and a shaded drop-off.
  batch.add('#b9b6aa', box(26, 0.31, 8, 4, 0, 15))
  for (let i = 0; i < 12; i++) {
    const x = -3.7 + i * 1.4
    batch.glass(i % 3 ? '#29445a' : '#36556a', box(1.36, 3.6, 0.1, x, 0.34, 12.32))
    batch.add('#c6c6bb', box(0.05, 3.7, 0.15, x - 0.68, 0.31, 12.42))
    batch.add('#ecdfbe', box(1.36, 0.095, 0.04, x, 1.61, 12.4))
    if (i === 5 || i === 6) batch.add(WHITE, cylinder(0.035, 0.035, 0.83, x + (i === 5 ? 0.55 : -0.55), 1.05, 12.52))
  }
  batch.add('#1b3147', box(17.4, 0.74, 5.7, 4, 3.97, 15))
  batch.add('#deaa37', box(17.5, 0.08, 5.75, 4, 4.71, 15))
  for (const x of [-2, 4, 10]) batch.glow('#fff2cb', box(2.8, 0.04, 0.26, x, 3.94, 16.8))
  // Side and back windows.
  for (const [x, angle] of [[-37.3, -Math.PI / 2], [38.9, Math.PI / 2]]) {
    batch.add(FRAME, ...windowFrames(0, [-19, 19, 9], [3, height - 2, 14], 2, 1.5).map(g => g.rotateY(angle).translate(x, 0, -2.5))), batch.glass(GLASS, ...windowGrid(0, [-19, 19, 9], [3, height - 2, 14], 2, 1.5).map(g => g.rotateY(angle).translate(x, 0, -2.5)))
  }
  batch.add(FRAME, ...windowFrames(-23, [-36, 38, 16], [3, height - 2, 14], 2, 1.5)), batch.glass(GLASS, ...windowGrid(-23, [-36, 38, 16], [3, height - 2, 14], 2, 1.5))

  const group = batch.build()
  const sign = signMesh('SRM Tech Park', 11, 1.8, '#ffffff')
  sign.position.set(4, 18.5, 12.3)
  const roofSign = signMesh('SRM TECH PARK', 14, 1.6, '#1fa3b8')
  roofSign.position.set(-27, height + 1, 18)
  const lobby = signMesh('TECH PARK    •    MAIN ENTRANCE', 8.2, 0.48, '#ffffff')
  lobby.position.set(4, 4.34, 17.87)
  group.add(sign, roofSign, lobby)
  return group
}

function createTechPark2() {
  const batch = createBatch()
  const ORANGE = '#e8952c', CREAM = '#f0dfbd', GLASS = '#4a4038'
  const height = 56, w = 35.5, d = 41, front = d / 2

  // Hollow base behind the arch, solid tower above it.
  batch.add('#2b2622', box(w - 2, 15, d - 8, 0, 0, -3))
  batch.add(ORANGE, box(w, height - 15, d - 2, 0, 15, -1))
  for (const x of [-w / 2 + 0.75, w / 2 - 0.75]) batch.add(ORANGE, box(1.5, 15, d - 2, x, 0, -1))
  const wall = new THREE.Shape().moveTo(-w / 2, 0).lineTo(-13, 0)
    .absellipse(0, 0, 13, 12.5, Math.PI, 0, true).lineTo(w / 2, 0).lineTo(w / 2, height).lineTo(-w / 2, height)
  batch.add(ORANGE, extrude(wall, 2).translate(0, 0, front - 2))
  batch.add('#5e4b38', box(20, 34, 0.5, 0, 17, front + 0.1))
  for (let y = 19; y < 51; y += 2) batch.add('#7a6349', box(20, 0.2, 0.6, 0, y, front + 0.15))
  for (const x of [-14, 14]) batch.add(FRAME, ...windowFrames(front, [x - 3.4, x + 3.4, 2], [16, height - 2, 13], 1.5, 1.4)), batch.glass(GLASS, ...windowGrid(front, [x - 3.4, x + 3.4, 2], [16, height - 2, 13], 1.5, 1.4))
  // West side has cream bands with dense windows; the east side is assumed to match.
  for (const [x, angle] of [[-w / 2, -Math.PI / 2], [w / 2, Math.PI / 2]]) {
    const side = g => g.rotateY(angle).translate(x, 0, 0)
    batch.add(CREAM, ...[-12, -4, 4, 12].map(z => side(box(4, height - 6, 0.3, z, 4, 0))))
    batch.add(FRAME, ...windowFrames(0.1, [-19, 19, 9], [4, height - 2, 14], 1.8, 1.4).map(side)), batch.glass(GLASS, ...windowGrid(0.1, [-19, 19, 9], [4, height - 2, 14], 1.8, 1.4).map(side))
  }
  batch.add(FRAME, ...windowFrames(-d / 2, [-17, 17, 8], [4, height - 2, 14], 1.8, 1.4)), batch.glass(GLASS, ...windowGrid(-d / 2, [-17, 17, 8], [4, height - 2, 14], 1.8, 1.4))
  batch.add('#4a2d20', box(w + 6, 1.2, d + 6, 0, height, 0), box(w + 3, 1, d + 3, 0, height + 1.2, 0))
  return batch.build()
}

function createVendharSquare() {
  const batch = createBatch()
  const MARBLE = '#faf8f4', GLOW = '#f59a35', STEP = '#6e4038'
  const half = 5.5, mid = 37, end = 65, top = 14, tier = top / 3

  batch.add(MARBLE, box(half * 2, top, mid * 2, 0, 0, 0))
  for (const side of [-1, 1]) {
    const outward = g => g.rotateY((side * Math.PI) / 2).translate(side * half, 0, 0)
    for (let z = -end + 5; z <= end - 4; z += 4) {
      // Under the stairs only the tiers that fit below the slope get arches.
      const room = Math.abs(z) < mid ? top : top * (1 - (Math.abs(z) + 1.5 - mid) / (end - mid))
      for (let r = 0; r < 3 && (r + 1) * tier <= room + 0.1; r++) {
        batch.glow(GLOW, outward(extrude(windowShape(2.4, tier - 1, true), 0.2).translate(z, r * tier + 0.2, 0)))
        // Carved screen in front of the light.
        const tall = tier - 1
        batch.add('#7c5630', ...[-0.8, -0.4, 0, 0.4, 0.8].map(dx => outward(box(0.07, tall - 0.12 - Math.abs(dx) * 0.55, 0.1, z + dx, r * tier + 0.2, 0.24))),
          ...[0.3, 0.55, 0.78].map(k => outward(box(2.3 - (k > 0.7 ? 0.5 : 0), 0.07, 0.1, z, r * tier + 0.2 + tall * k, 0.24))))
        for (const dx of [-1.7, 1.7]) batch.add(MARBLE, outward(cylinder(0.22, 0.28, tier - 0.5, z + dx, r * tier, 0.4)))
      }
    }
    for (let r = 1; r <= 3; r++) batch.add(MARBLE, box(1.2, 0.4, mid * 2, side * half, r * tier - 0.4, 0))
    batch.add(MARBLE, box(0.3, 0.25, mid * 2, side * half, top + 1.1, 0))
    for (let z = -mid; z <= mid; z += 1.2) batch.add(MARBLE, box(0.25, 1.1, 0.25, side * half, top, z))
  }

  for (const s of [-1, 1]) {
    const run = end - mid
    for (let i = 0; i < run; i++) {
      const h = top * (1 - i / run), z = s * (mid + i + 0.5)
      batch.add(MARBLE, box(half * 2 - 1, h, 1, 0, 0, z))
      batch.add(STEP, box(half * 2 - 2.4, 0.08, 0.7, 0, h, z))
    }
    for (const side of [-1, 1]) {
      const slope = new THREE.Shape().moveTo(-s * mid, 0).lineTo(-s * mid, top + 1.2).lineTo(-s * end, 1.2).lineTo(-s * end, 0)
      batch.add(MARBLE, extrude(slope, 0.9).rotateY(Math.PI / 2).translate(side * (half - 0.45) - 0.45, 0, 0))
      // Seated lions on the balustrade, simplified to body, mane and head.
      for (let i = 2; i < run; i += 5) {
        const x = side * (half - 0.45), z = s * (mid + i), y = top * (1 - i / run) + 0.6
        batch.add(MARBLE, box(1, 1.2, 1, x, y, z), cylinder(0.25, 0.5, 1.1, x, y + 1.2, z),
          new THREE.SphereGeometry(0.42, 10, 8).translate(x, y + 2.4, z),
          new THREE.SphereGeometry(0.26, 10, 8).translate(x, y + 2.4, z + s * 0.35))
      }
    }
    // Rooftop pavilion at the head of each staircase.
    const z = s * (mid - 6)
    for (const dx of [-3.6, 3.6]) for (const dz of [-4, 0, 4]) batch.add(MARBLE, cylinder(0.25, 0.32, 4, dx, top, z + dz))
    batch.add(MARBLE, box(9, 0.6, 10, 0, top + 4, z), box(6.5, 0.8, 7.5, 0, top + 4.6, z),
      new THREE.SphereGeometry(2.3, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, top + 5.4, z))
    batch.glow(GLOW, box(6, 0.15, 7, 0, top + 3.85, z))
  }

  // Name wall, facing the road on the west side.
  const wall = createBatch()
  wall.add(MARBLE, box(12, 5, 1.4, 0, 0, 0), box(13, 0.5, 2.2, 0, 5, 0), box(16, 1.1, 0.4, 0, 0, 2.4))
  wall.add('#d3c8ae', box(8.6, 2.4, 0.2, 0, 1.8, 0.75))
  const name = wall.build()
  const title = signMesh('VENDHAR SQUARE', 8, 0.95, '#6b6250')
  title.position.set(0, 3.3, 0.9)
  const tagline = signMesh('A Place of Joyousness', 6, 0.7, '#2c8a4b')
  tagline.position.set(0, 2.4, 0.9)
  name.add(title, tagline)
  name.rotation.y = -Math.PI / 2
  name.position.set(-8.5, 0, -52)

  // Large standing statue on the roof, simplified.
  batch.add('#b9ae9c', box(5, 1.6, 5, 0, top, 0))
  batch.add('#6d5a35', cylinder(1, 1.4, 5, 0, top + 1.6, 0), cylinder(0.9, 1.1, 2.6, 0, top + 6.6, 0),
    new THREE.SphereGeometry(0.75, 16, 12).translate(0, top + 9.8, 0),
    box(0.6, 3.6, 0.6, 1.3, top + 5.2, 0), box(0.6, 3.6, 0.6, -1.3, top + 5.2, 0))

  // Paved court up to the road on the west side.
  const floor = paving(28, 134)
  floor.position.set(-7, 0.42, 0)
  return batch.build().add(name, floor)
}

export const MODELS = { techPark: createTechPark, techPark2: createTechPark2, vendharSquare: createVendharSquare }

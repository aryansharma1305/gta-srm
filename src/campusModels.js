import { clockModel } from './assets.js'
import * as T from 'three'
import { tinted } from './batch.js'
import { signMesh } from './landmarks.js'
import { createPerson, loiter } from './people.js'
import { parked } from './vehicles.js'

// Local coordinates face +Z. Keep each static assembly in a single draw call.
export function assembly() {
  const group = new T.Group(), parts = []
  const box = (color, w, h, d, x, y, z, angle = 0) => parts.push([color, new T.BoxGeometry(w, h, d).rotateZ(angle).translate(x, y, z)])
  const column = (color, top, bottom, height, x, y, z, n = 24) =>
    parts.push([color, new T.CylinderGeometry(top, bottom, height, n).translate(x, y, z)])
  const oval = (color, w, h, d, x, y, z) => parts.push([color, new T.SphereGeometry(1, 16, 12).scale(w, h, d).translate(x, y, z)])
  const sign = (text, w, h, x, y, z, color = '#fff3d2') => {
    const face = signMesh(text, w, h, color, true)
    face.position.set(x, y, z)
    group.add(face)
    return face
  }
  const build = (metalness = 0) => {
    const mesh = new T.Mesh(tinted(parts), new T.MeshStandardMaterial({ vertexColors: true, metalness, roughness: 0.68 - metalness * 0.4 }))
    mesh.castShadow = mesh.receiveShadow = true
    group.add(mesh)
    return group
  }
  return { group, box, column, oval, sign, build }
}

const ivory = '#fff5df', brass = '#edb649', teak = '#85482c', green = '#175345'
const tableSpots = [[-13, 6.5], [-6, 5], [-4.5, 9.2], [5, 7.8], [14, 5]]
function java() {
  const { group, box, sign, column, oval, build } = assembly()
  // Paved forecourt, shaded standing tables and pitched terracotta roofs.
  box('#ab8971', 43, 0.1, 54, 0, 0.01, -13)
  for (let i = 0; i < 19; i++) box(i % 2 ? '#d8b494' : '#caa084', 42, 0.02, 0.79, 0, 0.063, -1 + i * 0.825)
  box(ivory, 42, 3.4, 35, 0, 1.7, -22)
  for (const x of [-15.4, -7.7, 0, 7.7, 15.4]) {
    for (let row = 0; row < 13; row++) {
      const r = (5.68 - row * 0.38) * Math.SQRT2 / 2
      column(['#a35135', '#c06945', '#b15932'][row % 3], (r - 0.28) * Math.SQRT2, r * Math.SQRT2, 0.21, x, 3.66 + 0.18 * row, -2.2, 4)
    }
  }
  const steel = '#9ea8a7'
  for (const [x, z] of tableSpots) {
    column(steel, 0.74, 0.74, 0.07, x, 1.02, z)
    column(steel, 0.08, 0.09, 0.95, x, 0.56, z)
    column('#4b5155', 0.28, 0.45, 0.1, x, 0.12, z)
    column(ivory, 0.21, 0.17, 0.035, x, 1.065, z)
    for (const dx of [-0.4, 0.45]) column('#ebae45', 0.059, 0.048, 0.14, x + dx, 1.12, z)
    box(teak, 1.38, 0.12, 0.42, x, 0.54, z - 1.06)
    for (const dx of [-0.55, 0.55]) box(steel, 0.1, 0.48, 0.33, x + dx, 0.29, z - 1.06)
  }
  box('#22392e', 41.6, 0.22, 7, 0, 3.48, -1.4)
  for (let i = -20; i <= 20; i++) box('#8d5032', 0.15, 0.32, 7.3, i, 3.6, -1.4)
  box(green, 10.2, 1.24, 0.32, 0, 4.16, 3.54)
  sign('JAVA GREEN', 7, 0.99, 0, 4.18, 3.72)
  for (const [i, name] of ['FRESH JUICE', 'DOSAI', 'FILTER COFFEE', 'ROLLS', 'CHAAT'].entries()) {
    const x = (i - 2) * 7.7
    box('#33271e', 7.5, 3.4, 2, x, 1.7, -3.4)
    box(i % 2 ? '#933f24' : green, 7.54, 0.63, 0.2, x, 2.82, -0.3)
    sign(name, 5.7, 0.45, x, 2.82, -0.18, '#ffd67a')
    box(teak, 7.5, 1, 1.1, x, 0.5, -0.7)
    box(ivory, 7.65, 0.09, 1.23, x, 1.04, -0.7)
    for (const side of [-1, 1]) {
      box(green, 0.22, 3.5, 0.22, x + 3.7 * side, 1.75, 1.55)
      box('#ffdea2', 2.7, 0.08, 0.14, x + side * 1.7, 2.46, -0.45)
    }
    for (let j = 0; j < 8; j++) {
      const px = x - 3 + j * 0.33
      if (i === 2) {
        column(steel, 0.075, 0.055, 0.15, px, 1.16, -0.35)
        if (j % 3 === 0) column(steel, 0.24, 0.24, 0.52, px, 1.35, -0.85)
      } else if (i % 2 === 0) oval(j % 2 ? '#ec8f27' : '#94b62e', 0.16, 0.14, 0.14, px, 1.23, -0.43)
      else column('#eff0d7', 0.15, 0.13, 0.05 * (1 + j % 4), px, 1.12, -0.47)
    }
    box('#252c2f', 1.45, 1.09, 0.1, x + 2.68, 1.8, -1.28)
    sign(['LIME', 'IDLI', 'KAAPI', 'PANEER', 'BHEL'][i], 1.29, 0.24, x + 2.68, 1.99, -1.212)
    sign(['₹35', '₹30', '₹15', '₹55', '₹25'][i], 1.2, 0.31, x + 2.68, 1.59, -1.21, '#ffcd49')
    const server = createPerson(i % 2 ? 'Male_Adult_10' : 'Female_Adult_05')
    server.position.set(x + 1, 0.1, -1.78)
    server.rotation.y = -Math.PI / 2
    group.add(server)
  }
  for (const x of [-10, -8, 6.5, 8.6]) {
    const student = createPerson(x < 0 ? 'Male_Adult_12' : 'Female_Adult_14')
    student.position.set(x, 0.08, 0.8 + Math.abs(x % 2))
    student.rotation.y = x % 2 ? 2.4 : 1.1
    loiter(student, 'drink', 3)
    group.add(student)
  }
  for (const [i, [x, z]] of tableSpots.entries()) {
    const person = createPerson(['Male_Adult_20','Female_Adult_12','Male_Adult_01','Female_Adult_14','Male_Adult_12'][i])
    person.position.set(x + (x > 0 ? 0.99 : -0.99), 0.08, z + 0.35)
    person.rotation.y = x > 0 ? 2.89 : 0.29
    loiter(person, 'drink', 4 + i)
    group.add(person)
  }
  const customers = group.children.filter(child => child.userData.mixer)
  group.userData.animate = dt => customers.forEach((person,i) => loiter(person, i < 5 ? 'idle' : 'drink', dt))
  return build()
}

function clock() {
  const { group, column, oval, build } = assembly()
  const hands = [], enamel = new T.MeshStandardMaterial({ color: '#161c28' })
  group.add(clockModel)
  column('#a77f63', 7, 7, 0.12, 0, 0.055, 0, 64)
  column('#637634', 6.8, 6.8, 0.08, 0, 0.10, 0, 64)
  for (let i = 0; i < 54; i++) {
    const angle = i * Math.PI / 27, x = 5.97 * Math.cos(angle), z = 5.97 * Math.sin(angle)
    oval(i % 2 ? '#45602c' : '#50782f', 0.59, 0.41, 0.59, x, 0.28, z)
    oval(i % 3 ? '#ef9824' : '#dc4742', 0.14, 0.115, 0.14, x, 0.68, z)
  }
  for (let i = 0; i < 4; i++) {
    const dial = new T.Group()
    dial.rotation.y = i * Math.PI / 2
    group.add(dial)
    for (const length of [0.78, 1.11]) {
      const hand = new T.Mesh(new T.BoxGeometry(0.088, length, 0.038).translate(0, length / 2, 0), enamel)
      hand.position.set(0, 10.71, 2.32 + (hands.length % 2) * 0.05)
      dial.add(hand)
      hands.push(hand)
    }
  }
  group.userData.tick = hour => hands.forEach((hand, i) => {
    hand.rotation.z = -hour * Math.PI * (i % 2 ? 2 : 1 / 6)
  })
  return build()
}

function chola() {
  const { group, box, column, sign, build } = assembly()
  const pink = '#f1c1ad'
  column('#ae8770', 7.8, 7.8, 0.18, 0, 0.02, 0, 48)
  box(pink, 2.5, 2.4, 2.25, 0, 1.4, 0)
  for (const h of [0.26, 0.56, 2.52, 2.75]) box(ivory, 3.05, 0.23, 2.85, 0, h, 0)
  for (const x of [-1.1, 1.1]) column(ivory, 0.17, 0.17, 2, x, 1.5, 1.13)
  box('#b98933', 1.2, 1.14, 0.06, 0, 1.34, 1.15)
  sign('RAJA RAJA CHOLAN', 1.75, 0.22, 0, 2.16, 1.18, '#332723')
  for (let i = 0; i < 9; i++) box(teak, 0.93 - i % 3 * 0.09, 0.017, 0.02, 0, 1.73 - i * 0.1, 1.19)
  const s = assembly(), gold = '#aa7327', light = '#e6ae4b', dark = '#926124'
  s.column(gold, 0.76, 0.93, 0.32, 0, 3, 0)
  for (const side of [-1, 1]) {
    const x = 0.23 * side
    s.oval(gold, 0.2, 0.13, 0.37, x, 3.25, 0.1)
    s.column(gold, 0.32, 0.2, 2.2, x, 4.42, 0)
    s.oval(gold, 0.34, 0.24, 0.24, 0.32 * side, 6.37, 0.41)
    s.oval(dark, 0.11, 0.28, 0.18, 0.28 * side, 7.06, -0.07)
    s.oval(dark, 0.094, 0.019, 0.041, 0.13 * side, 7.32, 0.293)
    s.oval(light, 0.081, 0.081, 0.044, 0.39 * side, 7.61, 0.01)
    for (let j = 0; j <= 10; j++) {
      const t = j / 10
      s.oval(light, 0.037, 0.042, 0.041, side * 0.4 * t, 6.1 + 0.54 * t * t, 0.61 - 0.035 * t)
    }
    for (let i = 0; i < 10; i++) s.box(i % 2 ? gold : dark, 0.5, 0.055, 0.1, x, 3.58 + i * 0.19, 0.25, -side * 0.27)
    s.oval(gold, 0.21, 0.52, 0.21, side * 0.72, 6.18, 0)
    s.oval(gold, 0.16, 0.42, 0.19, side * 0.81, side > 0 ? 5.72 : 5.53, 0.16)
    s.oval(light, 0.16, 0.14, 0.2, side * 0.8, side > 0 ? 5.55 : 5.17, 0.31)
    s.column(light, 0.23, 0.23, 0.09, side * 0.72, 6.1, 0)
    s.oval(dark, 0.055, 0.025, 0.032, 0.115 * side, 7.26, 0.304)
    s.oval(light, 0.067, 0.11, 0.08, 0.324 * side, 7.08, 0)
  }
  s.box(gold, 0.15, 2, 0.2, 0, 4.5, 0.42)
  s.column(gold, 0.71, 0.48, 1.19, 0, 6.02, 0)
  s.column(light, 0.55, 0.59, 0.16, 0, 5.48, 0)
  s.column(gold, 0.2, 0.3, 0.44, 0, 6.78, 0)
  s.oval(gold, 0.35, 0.45, 0.33, 0, 7.22, 0)
  s.oval(light, 0.058, 0.092, 0.07, 0, 7.2, 0.325)
  s.oval(dark, 0.126, 0.023, 0.04, 0, 7.09, 0.297)
  for (let i = 0; i < 6; i++) s.column(i % 2 ? light : gold, 0.4 - i * 0.062, 0.43 - i * 0.052, 0.12, 0, 7.52 + i * 0.11, 0)
  s.box(light, 0.13, 1.49, 0.14, -0.11, 6.09, 0.62, 0.6)
  for (let i = 0; i < 5; i++) s.box(i % 2 ? gold : light, 0.08, 1.93, 0.18, 0.7 + i * 0.08, 4.6, 0.42, 0.09)
  group.add(s.build(0.52))
  for (const x of [-2.5, 2.5]) {
    for (const z of [-2, 0, 2]) {
      column(pink, 0.12, 0.21, 1.2, x, 0.66, z)
      column(ivory, 0.07, 0.28, 0.34, x, 1.54, z, 6)
    }
    box(ivory, 0.23, 0.14, 4.4, x, 1.23, 0)
  }
  return build()
}

// Separate compound on the north side of the road, east of the statue.
function temple() {
  const { column, box, sign, build } = assembly()
  box('#ba987d', 13, 0.12, 14, 0, 0.05, -5)
  for (const side of [-1, 1]) {
    for (let i = 0; i < 12; i++) box(i % 2 ? '#b94132' : ivory, 0.34, 1.22, 0.26, side * (2.36 + 0.34 * i), 0.63, 0)
    box('#e5b462', 4.08, 0.15, 0.39, side * 4.23, 1.29, 0)
    box('#bf4432', 0.27, 1.2, 11.7, side * 6.2, 0.6, -5.85)
  }
  for (let i = 0; i < 3; i++) box('#785f53', 4.8, 0.14, 7 - i * 0.48, 0, 0.17 + 0.14 * i, -4.35)
  box('#f6cf7f', 6.7, 3, 4, 0, 1.5, -8.4)
  box(teak, 1.8, 2.53, 0.12, 0, 1.31, -6.34)
  box('#9b422b', 7.2, 0.27, 4.56, 0, 3, -8.4)
  box('#983e2d', 4.66, 0.57, 0.18, 0, 2.77, -2.71)
  sign('OM SHRI SELVA VINAYAGAR', 4.29, 0.32, 0, 2.78, -2.6)

  for (const x of [-1.7, 1.7]) for (const z of [-5.6, -3.3]) column('#bc7742', 0.2, 0.23, 2.8, x, 1.5, z, 8)
  for (let i = 0; i < 5; i++) {
    const w = 4.8 - i * 0.8
    box('#be6843', w, 0.48, w * 0.79, 0, 3.1 + i * 0.6, -4.6)
    box('#2f8678', w + 0.3, 0.15, w * 0.8 + 0.3, 0, 3.4 + i * 0.6, -4.6)
    for (const x of [-1, 0, 1]) column(brass, 0.04, 0.23, 0.48, x * w * 0.42, 3.68 + i * 0.6, -4.6 + w * 0.34, 8)
  }
  return build()
}

export function buildStops(scene, solid, spots, paving) {
  const court = java(), tower = clock(), statue = chola(), shrine = temple()
  court.position.set(9, 0, 53)
  tower.position.set(45.5, 0, 80.5)
  shrine.position.set(-150, 0, 60)
  statue.position.set(-177, 0, 78)
  scene.add(court, tower, statue, shrine)
  solid(court, -21, -40, 21, -0.12)
  for (const x of [-19.1, -11.55, -3.85, 3.85, 11.55, 19.1]) solid(court, x - 0.16, 1.4, x + 0.16, 1.72, false)
  for (const [x, z] of tableSpots) solid(court, x - 0.72, z - 1.25, x + 0.72, z + 0.69, false)
  solid(tower, -3.45, -3.45, 3.45, 3.45)
  solid(statue, -2.6, -2, 2.6, 2)
  solid(shrine, -3.46, -10.46, 3.46, -6.3)
  for (const side of [-1, 1]) {
    solid(shrine, side * 6.2 - 0.15, -11.7, side * 6.2 + 0.15, 0.1)
    solid(shrine, side * 4.23 - 2.04, -0.16, side * 4.23 + 2.04, 0.16)
    for (const z of [-5.6, -3.3]) solid(shrine, side * 1.7 - 0.21, z - 0.21, side * 1.7 + 0.21, z + 0.21)
  }
  spots['Clock Tower'] = { x: 52.5, y: -43, heading: -1.59, pitch: -0.17 }
  spots['Java Green'] = { x: 7.5, y: -69.5, heading: 1.7, pitch: -0.12 }
  spots['Chola statue'] = { x: -180, y: -89, heading: 1.57, pitch: -0.12 }
  spots['Abode Valley'].heading = 1.32
  const friend = createPerson('Female_Adult_12')
  friend.position.set(-174.5, 0.11, 83)
  friend.rotation.y = -2
  scene.add(friend)
  for (const [x, z, yaw, title, sub] of [
    [-405, 800, -0.24, 'ABODE VALLEY', 'AUTO STAND   •   ஆட்டோ'],
    [-384.6, 715, -0.22, 'SRM   →', 'காட்டாங்குளத்தூர்'],
    [-334, 525, 0, 'ARCH GATE   ↑', 'SRM   •   500 m'],
    [-369, 82, 0, 'SRM   →', 'ARCH GATE'],
  ]) {
    const b = assembly()
    b.box('#11544e', 3.9, 1.43, 0.11, 0, 2.58, 0)
    b.box(brass, 3.9, 0.08, 0.13, 0, 1.92, 0)
    for (const side of [-1.55, 1.55]) b.box('#787873', 0.11, 2, 0.11, side, 1, 0)
    b.sign(title, 3.68, 0.46, 0, 2.86, 0.07)
    b.sign(sub, 3.55, 0.33, 0, 2.33, 0.07, '#ffdb7b')
    b.group.position.set(x, 0, z)
    b.group.rotation.y = yaw
    scene.add(b.build())
    solid(b.group, -1.6, -0.1, 1.6, 0.1, false)
  }
  const auto = parked('auto', '#eca71d')
  auto.position.set(-405.9, paving, 805)
  auto.rotation.y = 1.29
  scene.add(auto)
  solid(auto, -1.35, -0.65, 1.35, 0.65, false)
  return (p, hour, dt) => {
    if (Math.hypot(p.x - 9, p.y + 53) < 42) court.userData.animate(dt)
    tower.userData.tick(hour)
    court.visible = Math.hypot(p.x - 9, p.y + 53) < 410
    statue.visible = Math.hypot(p.x + 177, p.y + 78) < 320
    friend.visible = Math.hypot(p.x + 175, p.y + 83) < 65
  }
}

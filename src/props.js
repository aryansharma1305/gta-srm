import * as THREE from 'three'
import { createBatch, tinted } from './batch.js'
import { signMesh } from './landmarks.js'
import { surface } from './assets.js'
import { createAnimal, createPerson, loiter, randomDye, reach, studentLook } from './people.js'

const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z)
const cylinder = (top, bottom, h, x, y, z) => new THREE.CylinderGeometry(top, bottom, h, 14).translate(x, y + h / 2, z)

export const lampMaterial = new THREE.MeshStandardMaterial({ color: '#f5efdc', emissive: '#ffd9a0', emissiveIntensity: 0 })
export const shopGlow = new THREE.MeshStandardMaterial({ color: '#8d8479', emissive: '#ffe2bd', emissiveIntensity: 0.15, roughness: 0.6 })

// Geometry for one highway lamp: pole at the origin, arm reaching towards +z.
export const lampPole = height => tinted([['#8d9296', new THREE.CylinderGeometry(0.06, 0.12, height, 8).translate(0, height / 2, 0),
  box(0.09, 0.09, 2.6, 0, height - 0.1, 1.2)]])
export const lampHead = height => box(0.28, 0.08, 0.8, 0, height - 0.17, 2.3)

export const powerPole = () => tinted([['#8b8379', cylinder(0.1, 0.16, 8.6, 0, 0, 0)], ['#5b5a58', box(0.1, 0.12, 1.9, 0, 7.9, 0)],
  ['#e6e4dd', ...[-0.8, 0, 0.8].map(z => cylinder(0.05, 0.07, 0.2, 0, 8.02, z))]])

const smokePuff = (() => {
  let map
  return () => {
    if (map) return map
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 64
    const ctx = canvas.getContext('2d'), g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
    g.addColorStop(0, '#ffffffb0'); g.addColorStop(1, '#ffffff00')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 64, 64)
    return (map = new THREE.CanvasTexture(canvas))
  }
})()

// Roadside tea stall with regulars taking a tea or smoke break. Faces +z.
export function createTeaStall(random) {
  const batch = createBatch()
  const WOOD = '#6f4a2c', BLUE = '#2f6f9f'
  for (const x of [-1.9, 1.9]) for (const z of [-1.2, 1.3]) batch.add('#5d4630', box(0.09, 2.5, 0.09, x, 0, z))
  // Corrugated roof.
  const roof = new THREE.PlaneGeometry(5, 4, 60, 1).rotateX(-Math.PI / 2)
  const p = roof.attributes.position
  for (let i = 0; i < p.count; i++) p.setY(i, 2.62 - p.getZ(i) * 0.1 + Math.sin(p.getX(i) * 16) * 0.045)
  roof.computeVertexNormals()
  batch.add(BLUE, box(3.9, 2.4, 0.06, 0, 0, -1.25), box(0.06, 1.5, 2.4, -1.95, 0, 0))
  batch.add(WOOD, box(3.8, 0.95, 0.7, 0, 0, 0.7), box(3.4, 0.05, 0.35, 0, 1.55, -1.05), box(3.4, 0.05, 0.35, 0, 1.95, -1.05))
  batch.add('#d9d4c8', box(4, 0.05, 0.85, 0, 0.95, 0.7))
  // Boiler, glasses, snack jars, water can and hanging packets.
  batch.add('#c3c7ca', cylinder(0.2, 0.22, 0.5, -1.3, 1, 0.65), cylinder(0.08, 0.2, 0.14, -1.3, 1.5, 0.65))
  batch.glass('#d9a05a', ...[0, 1, 2, 3].map(i => cylinder(0.035, 0.03, 0.09, -0.8 + i * 0.12, 1, 0.9)))
  ;['#c98b3a', '#a8432e', '#e0c05a', '#6d8b3a', '#d9d2c0'].forEach((c, i) => {
    batch.add(c, cylinder(0.11, 0.11, 0.24, 0.1 + i * 0.32, 1, 0.6))
    batch.add('#b3261e', cylinder(0.115, 0.115, 0.04, 0.1 + i * 0.32, 1.24, 0.6))
    batch.add(c, ...[0, 1, 2].map(n => box(0.12, 0.2, 0.03, -1.5 + i * 0.75, 1.95 - n * 0.24, 1.28)))
  })
  batch.add('#3f86c4', cylinder(0.16, 0.16, 0.5, 1.6, 0, 1.5))
  batch.add(WOOD, box(1.9, 0.07, 0.32, -0.6, 0.44, 2.7), box(0.07, 0.44, 0.3, -1.4, 0, 2.7), box(0.07, 0.44, 0.3, 0.2, 0, 2.7))
  batch.glow('#ffd79a', new THREE.SphereGeometry(0.08, 12, 8).translate(0, 2.2, 0.5))
  const group = batch.build()
  const tin = new THREE.Mesh(roof, new THREE.MeshStandardMaterial({ ...surface('corrugated_iron_02', [2, 1.6]), side: THREE.DoubleSide, metalness: 0.3 }))
  tin.castShadow = tin.receiveShadow = true
  group.add(tin)
  const board = new THREE.Mesh(box(4.2, 0.62, 0.06, 0, 2.55, 1.9), new THREE.MeshStandardMaterial({ color: '#a51f1a', roughness: 0.5 }))
  const text = signMesh('தேநீர் · TEA STALL', 3.9, 0.46, '#ffe39a', true)
  text.position.set(0, 2.86, 1.94)
  group.add(board, text)

  const puffs = [], regulars = [], looks = new Set()
  while (looks.size < 4) looks.add(studentLook(random)) // four different people
  // [x, z, facing, smokes]
  ;[[-1.7, 3.5, -0.5, true], [-0.4, 3.9, -2.4, false], [1.5, 2.5, 2.3, true], [2.5, 3.5, 3.3, false]].forEach(([x, z, turn, smokes], i) => {
    const person = createPerson([...looks][i], randomDye(random))
    person.position.set(x, 0, z)
    person.rotation.y = turn
    group.add(person)
    if (!smokes) {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 2.5, 7.5, 14), new THREE.MeshStandardMaterial({ color: '#f1ece0', roughness: 0.7 }))
      cup.position.set(9, 4, 0) // centimetres along the hand bone
      person.userData.bones.R_Hand.add(cup)
    }
    regulars.push({ person, smokes, offset: i * 2.7 })
    if (!smokes) return
    for (let n = 0; n < 4; n++) {
      const puff = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokePuff(), transparent: true, depthWrite: false }))
      puff.userData = { x: x + Math.cos(turn) * 0.2, z: z - Math.sin(turn) * 0.2, offset: n / 4 + i * 0.13 }
      group.add(puff)
      puffs.push(puff)
    }
  })
  const dog = createAnimal('Dog_Beagle_01')
  dog.position.set(3.4, 0, 1.4)
  dog.rotation.y = random() * 6
  group.add(dog)
  let last = 0
  group.userData.update = time => {
    const dt = Math.min(0.1, time - last), mouth = new THREE.Vector3(), out = new THREE.Vector3()
    last = time
    for (const { person, smokes, offset } of regulars) {
      loiter(person, smokes ? 'idle' : 'drink', dt)
      if (!smokes) continue
      // Hand comes up for a drag every few seconds.
      const t = (time + offset) % 7, up = THREE.MathUtils.smoothstep(t, 0, 0.9) * (1 - THREE.MathUtils.smoothstep(t, 2.4, 3.3))
      if (up < 0.01) continue
      person.updateMatrixWorld(true)
      const { bones } = person.userData
      out.set(1, 0, 0).applyQuaternion(person.getWorldQuaternion(new THREE.Quaternion()))
      bones.Head.getWorldPosition(mouth).addScaledVector(out, 0.17).y -= 0.07
      reach(person, 'R_Arm', bones.R_Hand.getWorldPosition(new THREE.Vector3()).lerp(mouth, up), new THREE.Vector3(0, -1, 0))
    }
    for (const puff of puffs) {
      const { x, z, offset } = puff.userData, t = (time * 0.2 + offset) % 1
      puff.position.set(x + Math.sin(t * 5 + offset * 9) * 0.12, 1.6 + t * 1.2, z + t * 0.2)
      puff.scale.setScalar(0.1 + t * 0.6)
      puff.material.opacity = 0.3 * (1 - t) * Math.min(1, t * 6)
    }
  }
  return group
}

// Overhead signal in the median: central pole, arms over both carriageways, banners. Arms run along z.
export function createGantry() {
  const batch = createBatch()
  batch.add('#c98a1c', cylinder(0.16, 0.22, 7.4, 0, 0, 0), box(0.18, 0.18, 13, 0, 6.9, 0))
  batch.add('#c9c4ba', box(1.2, 0.8, 1.2, 0, 0, 0))
  const red = new THREE.MeshStandardMaterial({ color: '#400', emissive: '#ff1508' })
  const amber = new THREE.MeshStandardMaterial({ color: '#430', emissive: '#ffa200' })
  const green = new THREE.MeshStandardMaterial({ color: '#041', emissive: '#19ff5a' })
  const group = new THREE.Group(), bulb = new THREE.SphereGeometry(0.15, 16, 12)
  for (const side of [-1, 1]) {
    for (const z of [3.2, 6]) {
      batch.add('#15171a', box(0.36, 0.5, 1.5, 0, 6.15, side * z))
      ;[red, amber, green].forEach((material, i) => [-1, 1].forEach(face => {
        const light = new THREE.Mesh(bulb, material)
        light.position.set(face * 0.17, 6.4, side * z + (i - 1) * 0.45)
        group.add(light)
      }))
    }
    batch.add('#e9ecef', box(0.05, 1.1, 2.4, 0, 5.7, side * 1.5))
    for (const face of [-1, 1]) {
      const banner = signMesh('STUDENT DISCOUNT 50%', 2.2, 0.36, '#1c4fa0')
      banner.position.set(face * 0.04, 6.25, side * 1.5)
      banner.rotation.y = (face * Math.PI) / 2
      group.add(banner)
    }
  }
  group.add(batch.build())
  group.userData.show = state => {
    red.emissiveIntensity = state === 'red' ? 5 : 0
    amber.emissiveIntensity = state === 'amber' ? 5 : 0
    green.emissiveIntensity = state === 'green' ? 4 : 0
  }
  return group
}

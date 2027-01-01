import * as THREE from 'three'
import { tinted } from './batch.js'
import { signMesh } from './landmarks.js'
import { parked } from './vehicles.js'

// Modelled street details for the Paari approach. These offsets are art direction
// relative to the existing road, pending reference photographs.
export function addAvenue(scene, origin, colliders, surface) {
  const angle = -0.035
  const group = new THREE.Group()
  group.position.set(origin.x, 0, -origin.y)
  group.rotation.y = angle
  const point = (x, z) => group.localToWorld(new THREE.Vector3(x, 0, z))
  const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z)
  const pieces = []
  // Painted crossing, with a short stop line on the left-hand approach.
  for (let i = -3; i <= 3; i++) {
    const p = point(9, i * 0.76)
    pieces.push([i % 2 ? '#ddd6be' : '#e2dece', box(2.85, 0.006, 0.39, 9, surface(p.x, -p.z) + 0.006, i * 0.76)])
  }
  const line = point(6, -1.42)
  pieces.push(['#ded9c5', box(0.18, 0.007, 2.57, 6, surface(line.x, -line.z) + 0.005, -1.42)])
  // Double-sided direction board. The nearer face is readable from the spawn.
  const x = 11.6, z = 4.5
  pieces.push(['#12385b', box(0.12, 1.18, 2.85, x, 2.35, z)], ['#ecb94b', box(0.15, 0.08, 2.85, x, 1.79, z)])
  for (const side of [-1, 1]) {
    const post = point(x, z + side * 1.03)
    pieces.push(['#4d5352', box(0.09, 1.8, 0.09, x, 0.9, z + side * 1.03)])
    colliders.post(post.x, -post.z, 0.08)
    for (const [title, y] of [['TECH PARK  ' + (side < 0 ? '↑' : '↓'), 2.58], ['PAARI HOSTEL  ' + (side < 0 ? '→' : '←'), 2.13]]) {
      const sign = signMesh(title, 2.45, 0.34, '#faf2d9')
      sign.position.set(x + side * 0.067, y, z)
      sign.rotation.y = side * Math.PI / 2
      group.add(sign)
    }
  }
  const colors = ['#921f27', '#252739', '#e9e6dc', '#203a65', '#252525']
  for (let i = 0; i < 5; i++) {
    const x = 14.4 + i * 1.42, z = 6.65, p = point(x, z)
    if (colliders.push(p.x, -p.z, 0.87).hit) continue
    const bike = parked('bike', colors[i])
    bike.position.set(x, 0.02, z)
    bike.rotation.set(-0.1, 1.04 + (i % 3) * 0.12, 0, 'YXZ')
    group.add(bike)
    colliders.post(p.x, -p.z, 0.6)
  }
  const mesh = new THREE.Mesh(tinted(pieces), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }))
  mesh.castShadow = mesh.receiveShadow = true
  group.add(mesh)
  scene.add(group)
}

// A pushcart at the hostel junction. One batched mesh for the frame, wheels,
// canopy, jars and piles of fruit, with a separate hand-painted fascia.
export function addJuiceCart(scene, origin, colliders) {
  const cart = new THREE.Group(), pieces = []
  const box = (c, w, h, d, x, y, z) => pieces.push([c, new THREE.BoxGeometry(w, h, d).translate(x, y, z)])
  const steel = '#33383b', red = '#af3721', cream = '#fff0c2', wood = '#945734'
  for (let i = -4; i <= 4; i++) box(i % 2 ? '#b18872' : '#aa826c', 0.47, 0.065, 4.1, i * 0.475, -0.032, 0)
  box(wood, 2.45, 0.12, 1.1, 0, 0.9, 0)
  box('#14665b', 2.38, 0.41, 1.04, 0, 0.68, 0)
  for (const side of [-1, 1]) {
    for (const x of [-0.83, 0.83]) {
      pieces.push([steel, new THREE.TorusGeometry(0.36, 0.027, 6, 24).translate(x, 0.39, 0.58 * side)])
      for (let spoke = 0; spoke < 8; spoke++) pieces.push(['#818381', new THREE.BoxGeometry(0.72, 0.009, 0.01)
        .rotateZ(spoke * Math.PI / 8).translate(x, 0.39, 0.58 * side)])
    }
    for (const x of [-1.13, 1.13]) box(steel, 0.045, 1.5, 0.045, x, 1.63, 0.48 * side)
  }
  for (let i = -6; i <= 6; i++) {
    const color = i % 2 ? cream : red
    box(color, 0.216, 0.07, 1.64, i * 0.215, 2.4, 0)
    box(color, 0.216, 0.17, 0.05, i * 0.215, 2.29, 0.8)
  }
  for (let i = 0; i < 3; i++) {
    const x = i * 0.72 - 0.72
    box(wood, 0.68, 0.18, 0.72, x, 1.03, 0.02)
    for (let row = 0; row < 3; row++) for (let k = 0; k < 3 - row; k++) for (let j = 0; j < 3 - row; j++) {
      pieces.push([['#78963e', '#eb902a', '#9aa442'][i], new THREE.IcosahedronGeometry(0.12, 1)
        .translate(x + (k - 1 + row / 2) * 0.21, 1.15 + row * 0.16, (j - 1 + row / 2) * 0.21)])
    }
  }
  const sign = signMesh('பழச்சாறு   •   FRESH JUICE', 2, 0.29, '#ffedab')
  sign.position.set(0, 0.7, 0.53)
  const mesh = new THREE.Mesh(tinted(pieces), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 }))
  mesh.castShadow = mesh.receiveShadow = true
  cart.add(mesh, sign)
  cart.position.set(origin.x + 5.8, 0.01, -origin.y + 6.1)
  cart.rotation.y = -2.56
  for (const x of [-0.78, 0, 0.78]) {
    const at = cart.localToWorld(new THREE.Vector3(x, 0, 0))
    colliders.post(at.x, -at.z, 0.57)
  }
  scene.add(cart)
  return cart
}

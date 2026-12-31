import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { tinted } from './batch.js'
import { signMesh } from './landmarks.js'
import { bakeRider } from './people.js'

// Shapes come from blender/vehicles.py. Everything points towards +x, wheels on y = 0.
export const TRAFFIC = {
  car: { length: 4, speed: 13, colors: ['#f2f2ef', '#b9bdc2', '#2c2e33', '#a51f25', '#26508a', '#6b6f73'] },
  auto: { length: 2.8, speed: 9, colors: ['#f2b90f'], riders: [['Male_Adult_20', { seat: [0.02, 0.36], grips: [0.36, 1.12, 0.3], feet: [0.34, 0.46, 0.13] }]] },
  bus: { length: 10.5, speed: 11, mainOnly: true, colors: ['#f0b51c'] },
  bike: {
    length: 2, speed: 11, colors: ['#1d1f24', '#a3222a', '#224c86', '#d8d8d4', '#3b6b4a'],
    riders: ['Male_Adult_01', 'Male_Adult_10', 'Male_Adult_12'].map(name => [name, { seat: [-0.3, 0.42], grips: [0.24, 1.05, 0.32], feet: [-0.05, 0.42, 0.18] }]),
  },
}

const glass = new THREE.MeshStandardMaterial({ color: '#11181e', roughness: 0.05, metalness: 0.6 })
const paint = new THREE.MeshPhysicalMaterial({ roughness: 0.32, metalness: 0.15, clearcoat: 1, clearcoatRoughness: 0.08 })
const metal = new THREE.MeshStandardMaterial({ color: '#a4a9ad', roughness: 0.22, metalness: 1 })
const detail = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.1 })
export const headMaterial = new THREE.MeshStandardMaterial({ color: '#fff6e0', emissive: '#ffe9bd', emissiveIntensity: 0.3, roughness: 0.15 })
export const tailMaterial = new THREE.MeshStandardMaterial({ color: '#a01010', emissive: '#ff1a10', emissiveIntensity: 0.3, roughness: 0.2 })
const SHARED = { paint, glass, metal, head: headMaterial, tail: tailMaterial }

const shapes = new Map(), layers = {}
export async function loadVehicles() {
  const loader = new GLTFLoader()
  await Promise.all(['scooter', ...Object.keys(TRAFFIC)].map(async type => {
    for (const node of [...(await loader.loadAsync(`/vehicles/${type}.glb`)).scene.children]) shapes.set(node.name, sort(node))
  }))
  for (const [type, { riders = [] }] of Object.entries(TRAFFIC)) {
    layers[type] = shapes.get(type).map(([geometry, material]) => ({ geometry, material }))
    // Bilingual route boards and locally painted rear lettering follow traffic
    // in the same instance batches as the bodywork.
    if (type === 'bus' || type === 'auto') {
      const bus = type === 'bus'
      const legend = bus ? 'தாம்பரம்    •    TAMBARAM' : 'SOUND HORN'
      const plate = signMesh(legend, bus ? 1.91 : 0.84, bus ? 0.23 : 0.103, '#ffde73', true)
      plate.geometry.rotateY(-Math.PI / 2).translate(bus ? -5.32 : -1.35, bus ? 2.21 : 1.1, 0)
      layers[type].push({ geometry: plate.geometry, material: plate.material })
      if (bus) {
        const board = signMesh('காட்டாங்குளத்தூர்   •   KATTANKULATHUR', 1.94, 0.21, '#ffdf8b', true)
        board.geometry.rotateY(Math.PI / 2).translate(5.4, 2.4, 0)
        layers[type].push({ geometry: board.geometry, material: board.material })
      }
    }
    riders.forEach(([name, posture], k) => layers[type].push(...bakeRider(name, posture).map(part => ({ ...part, slot: k, slots: riders.length }))))
  }
}
// One mesh per kind of surface. Small parts share one material and keep their colour in the vertices.
function sort(node) {
  const kinds = new Map()
  node.traverse(o => {
    if (!o.isMesh) return
    const kind = SHARED[o.material.name] ?? detail
    if (!kinds.has(kind)) kinds.set(kind, [])
    kinds.get(kind).push(kind === detail ? tinted([[o.material.color, o.geometry]]) : o.geometry)
  })
  return [...kinds].map(([material, list]) => [mergeGeometries(list), material])
}

// [{ geometry, material, slot?, slots? }]. With slots, only every slots-th vehicle uses the layer.
export const vehicleLayers = type => layers[type]
export const isPaint = material => material === paint

export function parked(type, color, name) {
  const group = new THREE.Group()
  for (const { geometry, material, slots } of layers[type]) {
    if (slots) continue
    const own = material === paint ? paint.clone() : material
    if (own !== material) own.color.set(color)
    const mesh = new THREE.Mesh(geometry, own)
    mesh.castShadow = mesh.receiveShadow = true
    group.add(mesh)
  }
  if (name) for (const side of [-1, 1]) {
    const sign = signMesh(name, 3.4, 0.36, '#1b2f7a')
    sign.position.set(-0.6, 1.0, side * 1.262)
    sign.rotation.y = side > 0 ? 0 : Math.PI
    group.add(sign)
  }
  return group
}

// The player's retro scooter: original and unbranded. Returns the group plus its spinning and steering parts.
export function createScooter() {
  const tail = tailMaterial.clone()
  const teal = Object.assign(paint.clone(), { name: 'respray', color: new THREE.Color('#1a9c94') })
  const part = (name, parent) => {
    const holder = new THREE.Group()
    for (const [geometry, material] of shapes.get(name)) {
      const mesh = new THREE.Mesh(geometry, material === paint ? teal : material === tailMaterial ? tail : material)
      mesh.castShadow = mesh.receiveShadow = true
      holder.add(mesh)
    }
    parent.add(holder)
    return holder
  }
  const group = new THREE.Group(), lean = new THREE.Group(), steer = new THREE.Group()
  group.add(lean)
  lean.add(steer)
  part('lean', lean)
  part('steer', steer)
  const wheels = [part('wheelF', steer), part('wheelR', lean)]
  wheels[0].position.set(0.72, 0.255, 0)
  wheels[1].position.set(-0.72, 0.255, 0)
  // Turn the handlebar around the steering column instead of the scooter's middle.
  for (const child of steer.children) child.position.x -= 0.36
  steer.position.x = 0.36
  return Object.assign(group, { lean, steer, wheels, tail })
}

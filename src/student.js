import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { tinted } from './batch.js'

// A canvas daypack. Fit it once in the idle pose, then let the spine carry it.
const packs = new Map()
const fabric = [['#203248', '#944327'], ['#42232a', '#331721'], ['#254239', '#172c28'], ['#27293a', '#151626']]
function makePack(style) {
  const bag = (w, h, d, x, y, z, r) => new RoundedBoxGeometry(w, h, d, 2, r).translate(x, y, z)
  const loop = (points, radius) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p))), 12, radius, 6, false)
  const [navy, rust] = fabric[style], trim = '#142030'
  const pieces = [
    [navy, bag(0.19, 0.45, 0.33, 0, 0, 0, 0.065)],
    [trim, bag(0.14, 0.443, 0.337, -0.02, -0.005, 0, 0.055),
      loop([[0, 0.2, -0.05], [0, 0.252, 0], [0, 0.2, 0.05]], 0.012)],
    [navy, bag(0.115, 0.395, 0.31, -0.055, 0.01, 0, 0.05)],
    [rust, bag(0.09, 0.16, 0.272, -0.102, -0.104, 0, 0.03)],
    [trim, bag(0.02, 0.009, 0.226, -0.14, -0.056, 0, 0.004)],
    ['#d8b67c', bag(0.01, 0.053, 0.052, -0.114, 0.116, 0, 0.004).rotateX(Math.PI / 4).translate(0, 0.034, -0.082)],
    ['#b1afa6', bag(0.012, 0.032, 0.009, -0.156, -0.069, 0.092, 0.003)],
  ]
  for (const z of [-0.14, 0.14]) {
    pieces.push([navy, loop([[0.05, 0.14, z], [0.19, 0.22, z], [0.32, 0.17, z], [0.32, 0.016, z], [0.08, -0.15, z]], 0.021)])
  }
  const mesh = new THREE.Mesh(tinted(pieces), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94 }))
  mesh.castShadow = mesh.receiveShadow = true
  return mesh
}

function lanyard() {
  const cord = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.08, 0, -0.1), new THREE.Vector3(0.04, -0.01, -0.105),
    new THREE.Vector3(0.09, -0.235, 0), new THREE.Vector3(0.04, -0.01, 0.105), new THREE.Vector3(-0.08, 0, 0.1),
  ]), 20, 0.009, 4)
  const badge = new THREE.BoxGeometry(0.008, 0.104, 0.073).translate(0.091, -0.28, 0)
  return new THREE.Mesh(tinted([['#254cb3', cord, new THREE.BoxGeometry(0.012, 0.02, 0.073).translate(0.091, -0.237, 0)],
    ['#f2ede1', badge], ['#354561', new THREE.BoxGeometry(0.012, 0.037, 0.034).translate(0.091, -0.275, 0)]]),
  new THREE.MeshStandardMaterial({ vertexColors: true }))
}

let idCard
export function addPack(person, style = 0, withID = true) {
  const { bones } = person.userData
  person.updateMatrixWorld(true)
  const shoulder = bones.L_UpperArm.getWorldPosition(new THREE.Vector3()).lerp(bones.R_UpperArm.getWorldPosition(new THREE.Vector3()), 0.5)
  const spine = bones.Spine2 ?? bones.Spine1 ?? bones.Spine
  if (style >= 0) {
    if (!packs.has(style)) packs.set(style, makePack(style))
    const pack = packs.get(style).clone()
    pack.position.copy(shoulder).add(new THREE.Vector3(-0.18, -0.163, 0))
    pack.rotation.z = -0.09
    spine.attach(pack)
  }
  if (withID) {
    idCard ??= lanyard()
    const card = idCard.clone()
    card.position.copy(shoulder).add(new THREE.Vector3(0.067, 0.015, 0))
    spine.attach(card)
  }
}

// Soft contact under feet and tyres, also visible in the shade of large buildings.
export function createContacts(scene, world) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const ctx = canvas.getContext('2d')
  const fade = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
  fade.addColorStop(0, '#100d0ace')
  fade.addColorStop(0.5, '#100d0a66')
  fade.addColorStop(1, '#100d0a00')
  ctx.fillStyle = fade
  ctx.fillRect(0, 0, 64, 64)
  const map = new THREE.CanvasTexture(canvas)
  const plane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
  const patch = () => {
    const mesh = new THREE.Mesh(plane, new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }))
    scene.add(mesh)
    return mesh
  }
  const feet = patch(), tyres = patch()
  return p => {
    feet.visible = !p.riding && !p.down
    if (feet.visible) {
      feet.position.set(p.x, world.heightAt(p.x, p.y) + 0.015, -p.y)
      feet.rotation.y = p.heading
      feet.scale.set(0.82, 1, 0.72)
    }
    const bike = p.bike
    tyres.position.set(bike.x, world.heightAt(bike.x, bike.y) + 0.015, -bike.y)
    tyres.rotation.y = bike.heading
    tyres.scale.set(2.65, 1, 0.86)
    tyres.material.opacity = p.riding ? Math.max(0.2, 1 - 2 * p.motion.z) : 0.9
  }
}

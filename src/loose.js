import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { propParts } from './assets.js'
import { tinted } from './batch.js'
import { createBodies } from './physics.js'

const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z)
const tube = (top, bottom, h, y, sides = 20) => new THREE.CylinderGeometry(top, bottom, h, sides).translate(0, y, 0)
const plastic = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42 })
const chair = colour => tinted([[colour, box(0.44, 0.03, 0.44, 0, 0, 0), box(0.44, 0.05, 0.03, 0, -0.03, 0.21),
  ...[-0.15, -0.05, 0.05, 0.15].map(x => box(0.06, 0.4, 0.02, x, 0.22, -0.21)), box(0.44, 0.09, 0.03, 0, 0.42, -0.215),
  ...[-0.2, 0.2].flatMap(x => [box(0.04, 0.44, 0.03, x, 0.22, -0.21), box(0.04, 0.03, 0.42, x, 0.2, 0), box(0.04, 0.2, 0.04, x, 0.1, 0.19), ...[-0.2, 0.2].map(z => box(0.05, 0.45, 0.05, x, -0.225, z))])]])

// half sizes in metres, mass in kg. Shapes are centred on the middle of the box.
const KINDS = {
  cone: { half: [0.19, 0.36, 0.19], mass: 3, parts: () => [[tinted([['#1b1b1d', box(0.38, 0.05, 0.38, 0, -0.335, 0)], ['#f0561d', tube(0.035, 0.15, 0.68, 0.01)], ['#f4f2ec', tube(0.088, 0.112, 0.14, 0.03), tube(0.056, 0.074, 0.08, 0.2)]]), plastic]] },
  drum: { half: [0.28, 0.44, 0.28], mass: 11, parts: () => [[tinted([['#1f5fae', tube(0.27, 0.27, 0.86, 0, 26), tube(0.285, 0.285, 0.04, 0.15, 26), tube(0.285, 0.285, 0.04, -0.15, 26)], ['#174a8a', tube(0.24, 0.24, 0.03, 0.435, 26)]]), plastic]] },
  chair: { half: [0.22, 0.45, 0.22], mass: 3, parts: () => [[chair('#b3231d'), plastic]] },
  crate: { half: [0.24, 0.15, 0.18], mass: 5, parts: () => [[tinted([['#d8a21a', box(0.48, 0.03, 0.36, 0, -0.135, 0), ...[-0.225, 0.225].map(x => box(0.03, 0.3, 0.36, x, 0, 0)), ...[-0.165, 0.165].flatMap(z => [box(0.48, 0.09, 0.03, 0, 0.105, z), box(0.48, 0.1, 0.03, 0, -0.08, z)])]]), plastic]] },
  bin: { scan: 'metal_trash_can', pick: n => !n.includes('rust'), mass: 13 },
  bag: { scan: 'trashbag', mass: 5 },
}
const SHOWN = 48, RANGE = 85

// Everything on the street that can be knocked over.
export function createLoose(scene, world) {
  const ground = (x, y) => world.heightAt(x, y)
  const push = (x, y, r, kind) => {
    const wall = world.colliders.push(x, y, r)
    if (kind !== 'scooter') return wall
    const edge = world.streets.constrain(wall.x, wall.y, 0.53)
    return edge.hit ? edge : wall
  }
  const bodies = createBodies({ push, ground }), layers = {}
  for (const [kind, spec] of Object.entries(KINDS)) {
    let parts = spec.parts?.()
    if (spec.scan) {
      parts = propParts(spec.scan, spec.pick)
      const bounds = new THREE.Box3()
      for (const [g] of parts) { g.computeBoundingBox(); bounds.union(g.boundingBox) }
      const middle = bounds.getCenter(new THREE.Vector3())
      for (const [g] of parts) g.translate(-middle.x, -middle.y, -middle.z)
      spec.half = bounds.getSize(new THREE.Vector3()).multiplyScalar(0.5).toArray()
    }
    layers[kind] = parts.map(([geometry, material]) => {
      const mesh = new THREE.InstancedMesh(geometry, material, SHOWN)
      mesh.castShadow = mesh.receiveShadow = true
      mesh.frustumCulled = false
      mesh.count = 0
      scene.add(mesh)
      return mesh
    })
  }
  for (const item of world.loose) bodies.add({ ...item, half: KINDS[item.kind].half, mass: KINDS[item.kind].mass })
  const matrix = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1)
  let sort = 0, near = []
  return {
    bodies,
    cones: () => bodies.list.filter(b => b.kind === 'cone'),
    // Things knocked over earlier stand up again once nobody is around.
    update(dt, player) {
      bodies.step(dt)
      if ((sort -= dt) <= 0) {
        sort = 0.4
        const gap = b => Math.hypot(b.p.x - player.x, b.p.z + player.y)
        near = Object.keys(KINDS).map(kind => [kind, bodies.list.filter(b => b.kind === kind && gap(b) < RANGE).sort((a, b) => gap(a) - gap(b)).slice(0, SHOWN)])
        for (const b of bodies.list) if (b.touched && !b.awake && gap(b) > 140 && Math.hypot(b.home.p.x - player.x, b.home.p.z + player.y) > 140) bodies.reset(b)
      }
      for (const [kind, list] of near) for (const mesh of layers[kind]) {
        list.forEach((b, i) => mesh.setMatrixAt(i, matrix.compose(b.p, b.q, one)))
        mesh.count = list.length
        mesh.visible = !!list.length
        mesh.instanceMatrix.needsUpdate = true
      }
    },
    // Marks and counts what was hit. Returns bodies that were standing until now.
    strike(...args) {
      const [hits, dx, dy] = bodies.strike(...args)
      const first = hits.filter(h => h.closing > 1.2 && !h.body.touched)
      for (const { body } of first) body.touched = true
      return { hits, first, dx, dy, loud: Math.max(0, ...hits.map(h => h.closing * Math.min(1, h.body.mass / 10))) }
    },
  }
}

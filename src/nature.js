import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { surface } from './assets.js'
import { createRandom, frondTexture, leafTexture } from './textures.js'

// Leaf cards on a flattened dome. Normals point outward so the canopy shades as one mass.
function canopyGeometry(count = 64, size = 2.9) {
  const random = createRandom(7)
  const cards = []
  const centre = new THREE.Vector3(0, 6.2, 0)
  for (let i = 0; i < count; i++) {
    const card = new THREE.PlaneGeometry(size, size)
      .rotateX(random() * Math.PI).rotateY(random() * Math.PI * 2)
    const a = i * 2.4, up = random() * 1.5 - 0.4, r = Math.sqrt(Math.max(0, 1 - (up / 1.2) ** 2)) * (0.45 + random() * 0.55)
    card.translate(Math.cos(a) * r * 3.8, 6.2 + up * 2.2, Math.sin(a) * r * 3.8)
    const position = card.attributes.position, normal = card.attributes.normal
    const n = new THREE.Vector3()
    for (let v = 0; v < position.count; v++) {
      n.fromBufferAttribute(position, v).sub(centre).normalize()
      n.y += 0.5
      n.normalize()
      normal.setXYZ(v, n.x, n.y, n.z)
    }
    cards.push(card)
  }
  return mergeGeometries(cards)
}

function palmGeometry() {
  return mergeGeometries(Array.from({ length: 13 }, (_, i) => {
    const frond = new THREE.PlaneGeometry(1.5, 4.6, 1, 5).translate(0, 2.3, 0).rotateX(Math.PI / 2 - 0.55 + (i % 3) * 0.25)
    const position = frond.attributes.position
    for (let v = 0; v < position.count; v++) {
      const reach = Math.abs(position.getZ(v))
      position.setY(v, position.getY(v) - reach * reach * 0.14)
    }
    frond.computeVertexNormals()
    return frond.rotateY((i / 13) * Math.PI * 2).translate(0, 9.3, 0)
  }))
}

const CELL = 260

// items: [{ x, y, angle?, scale?, color? }] in map metres. Split into map cells so off-screen copies are skipped.
export function scatter(geometry, material, items, height = 0, cell = CELL) {
  const cells = new Map(), group = new THREE.Group(), dummy = new THREE.Object3D()
  for (const item of items) {
    const key = `${Math.floor(item.x / cell)},${Math.floor(item.y / cell)}`
    if (!cells.has(key)) cells.set(key, [])
    cells.get(key).push(item)
  }
  for (const list of cells.values()) {
    const mesh = new THREE.InstancedMesh(geometry, material, list.length)
    list.forEach(({ x, y, z = height, angle = 0, scale = 1, color }, i) => {
      dummy.position.set(x, z, -y)
      dummy.rotation.y = angle
      dummy.scale.setScalar(scale)
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)
      if (color) mesh.setColorAt(i, color)
    })
    mesh.castShadow = mesh.receiveShadow = true
    mesh.computeBoundingSphere()
    group.add(mesh)
  }
  return group
}

// Trunk that splits into leaning branches inside the crown.
function trunkGeometry() {
  const branch = (r1, r2, length, lean, turn, y) => new THREE.CylinderGeometry(r1, r2, length, 8).translate(0, length / 2, 0).rotateZ(lean).rotateY(turn).translate(0, y, 0)
  return mergeGeometries([branch(0.17, 0.3, 4.2, 0.04, 0, 0), ...[0, 1, 2, 3].map(i => branch(0.05, 0.14, 3.6, 0.5 + (i % 2) * 0.25, i * 1.7, 3.7 + (i % 3) * 0.2))])
}

export function plant(trees, palms) {
  const cards = map => new THREE.MeshStandardMaterial({ map, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.9 })
  const bark = new THREE.MeshStandardMaterial(surface('bark_platanus', [2, 5]))
  // Far trees swap to a light version with fewer, bigger leaf cards.
  const lighter = (group, far) => {
    for (const mesh of group.children) mesh.userData = { close: mesh.geometry, far }
    return group
  }
  return [
    lighter(scatter(trunkGeometry(), bark, trees.map(t => ({ ...t, color: undefined })), 0, 130), new THREE.CylinderGeometry(0.17, 0.3, 5.4, 5, 1, true).translate(0, 2.7, 0)),
    lighter(scatter(canopyGeometry(), cards(leafTexture()), trees, 0, 130), canopyGeometry(20, 4.6)),
    scatter(new THREE.CylinderGeometry(0.16, 0.26, 9.4, 7).translate(0, 4.7, 0), bark, palms),
    scatter(palmGeometry(), cards(frondTexture()), palms),
  ]
}

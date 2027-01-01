import * as T from 'three'
import { surface } from './assets.js'
import { canvasTexture } from './textures.js'
import { assembly } from './campusModels.js'
import { ribbon } from './roads.js'

export const PAVING = 0.365

// Quads along map-space ribbons. Distances run through corners so the paint
// pattern never restarts at an OSM node.
function strips(scene, material) {
  const positions = [], uv = [], index = []
  return {
    span(a, b, c, d, start, end) {
      const n = positions.length / 3
      positions.push(...a, ...b, ...c, ...d)
      uv.push(start, 0, start, 1, end, 0, end, 1)
      index.push(n, n + 1, n + 2, n + 1, n + 3, n + 2)
    },
    finish() {
      const geometry = new T.BufferGeometry()
      geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
      geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
      geometry.setIndex(index)
      geometry.computeVertexNormals()
      material.side = T.DoubleSide
      const mesh = new T.Mesh(geometry, material)
      mesh.receiveShadow = true
      scene.add(mesh)
    },
  }
}

export function addPaving(scene, streets, colliders, at) {
  const { walk, edges, loops, limits } = streets.data
  const vec = ring => ring.slice(0, -1).map(([x, y]) => new T.Vector2(x, y))
  const shapes = walk.map(([outer, ...holes]) => {
    const shape = new T.Shape(vec(outer))
    shape.holes = holes.map(h => new T.Path(vec(h)))
    return shape
  })
  const tiles = new T.Mesh(new T.ShapeGeometry(shapes).rotateX(-Math.PI / 2),
    new T.MeshStandardMaterial({ ...surface('brick_pavement_03', [0.44, 0.44]), color: '#de927b' }))
  tiles.position.y = PAVING
  tiles.receiveShadow = true
  scene.add(tiles)
  const paint = canvasTexture(256, 32, ctx => {
    ctx.fillStyle = '#eee8d9'
    ctx.fillRect(0, 0, 256, 32)
    ctx.fillStyle = '#2a2a2a'
    ctx.fillRect(128, 0, 128, 32)
    ctx.fillStyle = '#564e48'
    for (const x of [0, 128]) ctx.fillRect(x, 0, 2, 32)
  }, { repeat: [0.55, 1] })
  const kerbs = strips(scene, new T.MeshStandardMaterial({ map: paint, roughness: 0.92 }))
  const back = strips(scene, new T.MeshStandardMaterial({ color: '#966752', roughness: 1 }))
  const block = assembly()
  const [west, south, east, north] = limits
  const gate = at['Arch Gate'], square = at['Vendhar Square']
  const top = ([x, y]) => x > gate.x - 21 && x < gate.x && Math.abs(y + gate.z) < 27 ? 0.57 :
    x > square.x - 22 && x < square.x + 8 && Math.abs(y + square.z) < 68 ? 0.51 : PAVING + 0.015
  const vertex = ([x, y], z) => [x, z, -y]
  for (const ring of edges) {
    const strip = ribbon(ring, 0.43)
    for (let i = 1; i < ring.length; i++) {
      const a = ring[i - 1], b = ring[i], h = top(a), k = top(b)
      const u = strip[i - 1].distance, v = strip[i].distance
      kerbs.span(vertex(a, 0), vertex(a, h), vertex(b, 0), vertex(b, k), u, v)
      kerbs.span(vertex(a, h), vertex(strip[i - 1].left, h), vertex(b, k), vertex(strip[i].left, k), u, v)
      if ((a[0] === b[0] && [west, east].includes(a[0])) || (a[1] === b[1] && [south, north].includes(a[1]))) {
        // Mark the actual end of the loaded map on roads that continue beyond it.
        const count = Math.ceil((v - u) / 1.2)
        for (let j = 0; j < count; j++) {
          const t = (j + 0.5) / count, x = a[0] + t * (b[0] - a[0]), z = -a[1] - t * (b[1] - a[1])
          block.box(j % 2 ? '#292826' : '#f4ab19', a[0] === b[0] ? 0.4 : 1.2, 1.05, a[0] === b[0] ? 1.2 : 0.4, x, 0.68, z)
          colliders.post(x, -z, 0.5)
        }
      }
    }
  }
  for (const polygon of walk) for (const ring of polygon) for (let i = 1; i < ring.length; i++) {
    const a = ring[i - 1], b = ring[i]
    if (streets.onRoad((a[0] + b[0]) / 2 + (a[1] - b[1]) * 0.001, (a[1] + b[1]) / 2 - (a[0] - b[0]) * 0.001)) continue
    back.span(vertex(a, 0), vertex(a, PAVING), vertex(b, 0), vertex(b, PAVING), 0, 1)
  }
  kerbs.finish()
  back.finish()
  scene.add(block.build())

  // SRM's accessibility photos locate the red walk and yellow guide near
  // the Chola junction. Continue the guide along the hostel and academic spine.
  const ridges = canvasTexture(64, 64, ctx => {
    ctx.fillStyle = '#bd7918'
    ctx.fillRect(0, 0, 64, 64)
    ctx.fillStyle = '#f7c346'
    for (let y = 1; y < 64; y += 12) ctx.fillRect(2, y, 60, 9)
  }, { repeat: [2.6, 1] })
  const tactile = strips(scene, new T.MeshStandardMaterial({ map: ridges, roughness: 0.96 }))
  for (const line of loops) {
    const strip = ribbon(line, 0.33)
    for (let i = 1; i < strip.length; i++) {
      const [x, y] = line[i]
      if (x < -335 || x > 322 || y < -410 || y > 192) continue
      const a = strip[i - 1], b = strip[i], z = PAVING + 0.008
      tactile.span(vertex(a.left, z), vertex(a.right, z), vertex(b.left, z), vertex(b.right, z), a.distance, b.distance)
    }
  }
  tactile.finish()
  addArches(scene, colliders)
}

function addArches(scene, colliders) {
  const frame = assembly(), white = '#f9f4e8'
  // Photo position 12.822819, 80.042809. Follow the mapped south arm.
  frame.group.position.set(-170.4, PAVING, 97)
  frame.group.rotation.y = -0.061
  const rib = new T.CatmullRomCurve3([[-1.11,0],[-1.11,2.14],[-0.88,2.72],[0,3.06],[0.88,2.72],[1.11,2.14],[1.11,0]].map(([x,y]) => new T.Vector3(x,y,0)))
  const tube = new T.TubeGeometry(rib, 32, 0.055, 8)
  const metal = new T.MeshStandardMaterial({ color: white })
  for (let i = 0; i < 11; i++) {
    const mesh = new T.Mesh(tube, metal)
    mesh.position.z = i * 4
    mesh.castShadow = true
    frame.group.add(mesh)
    for (const x of [-1.11, 1.11]) {
      frame.column('#51575a', 0.09, 0.11, 0.32, x, 0.16, i * 4)
      const p = frame.group.localToWorld(new T.Vector3(x, 0, i * 4))
      colliders.post(p.x, -p.z, 0.08)
    }
  }
  for (const side of [-1, 1]) frame.box(white, 0.046, 0.055, 40, side * 0.86, 2.71, 20)
  for (const end of [0, 40]) {
    frame.box('#b92921', 1.55, 0.34, 0.06, 0, 2.52, end)
    for (const side of [-1, 1]) frame.sign('USE FOOT PATH', 1.42, 0.19, 0, 2.52, end + side * 0.04).rotation.y = side < 0 ? Math.PI : 0
  }
  scene.add(frame.build())
}

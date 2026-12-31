import * as THREE from 'three'
import { glazed, weathered } from './assets.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const FINISHES = {
  matte: color => ({ color, roughness: 0.85 }),
  glass: color => ({ color, roughness: 0.1, metalness: 0.45 }),
  glow: color => ({ color, emissive: color, emissiveIntensity: 0.7 }),
}

// Lit panels. They burn low by day and bright by night.
export const glowing = []

// Collects geometry by colour and finish so each pair costs one draw call.
export function createBatch() {
  const groups = new Map()
  const add = finish => (color, ...geometries) => {
    const key = finish + color
    if (!groups.has(key)) groups.set(key, { finish, color, list: [] })
    groups.get(key).list.push(...geometries.map(g => (g.index ? g.toNonIndexed() : g)))
  }
  return {
    add: add('matte'),
    glass: add('glass'),
    glow: add('glow'),
    build() {
      const group = new THREE.Group()
      for (const { finish, color, list } of groups.values()) {
        if (!list.length) continue
        const material = new THREE.MeshStandardMaterial(FINISHES[finish](color))
        const mesh = new THREE.Mesh(mergeGeometries(list), finish === 'matte' ? weathered(material) : finish === 'glass' ? glazed(material) : material)
        if (finish === 'glow') glowing.push(material)
        mesh.castShadow = mesh.receiveShadow = true
        group.add(mesh)
      }
      return group
    },
  }
}

// Merges [colour, ...geometries] rows into one geometry with vertex colours.
export function tinted(rows) {
  const parts = rows.flatMap(([color, ...geometries]) => {
    const tint = new THREE.Color(color)
    return geometries.map(source => {
      const g = source.index ? source.toNonIndexed() : source
      const count = g.attributes.position.count, colors = new Float32Array(count * 3)
      for (let i = 0; i < count; i++) tint.toArray(colors, i * 3)
      g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
      return g
    })
  })
  return mergeGeometries(parts)
}

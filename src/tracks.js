import * as THREE from 'three'

const MARKS = 500, PUFFS = 160

// Tyre marks on the ground, and dust, tyre smoke and spray in the air.
export function createTracks(scene) {
  const spot = new Float32Array(MARKS * 4 * 3), shade = new Float32Array(MARKS * 4), index = []
  for (let i = 0; i < MARKS; i++) index.push(...[0, 1, 2, 2, 1, 3].map(n => n + i * 4))
  const marks = new THREE.BufferGeometry().setIndex(index)
    .setAttribute('position', new THREE.BufferAttribute(spot, 3)).setAttribute('shade', new THREE.BufferAttribute(shade, 1))
  const rubber = new THREE.Mesh(marks, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    vertexShader: 'attribute float shade; varying float v; void main() { v = shade; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying float v; void main() { gl_FragColor = vec4(0.012, 0.011, 0.01, v); }',
  }))
  rubber.frustumCulled = false

  const at = new Float32Array(PUFFS * 3), look = new Float32Array(PUFFS * 4), size = new Float32Array(PUFFS)
  const cloud = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(at, 3))
    .setAttribute('look', new THREE.BufferAttribute(look, 4)).setAttribute('size', new THREE.BufferAttribute(size, 1))
  const light = { value: 1 }
  const air = new THREE.Points(cloud, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { light, tall: { value: 1 } },
    vertexShader: `attribute vec4 look; attribute float size; varying vec4 v; uniform float tall;
      void main() { v = look; vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; gl_PointSize = min(size * tall / -p.z, 420.0); }`,
    fragmentShader: `varying vec4 v; uniform float light;
      void main() { float d = length(gl_PointCoord - 0.5) * 2.0; float soft = smoothstep(1.0, 0.1, d); gl_FragColor = vec4(v.rgb * light, v.a * soft * soft); }`,
  }))
  air.frustumCulled = false
  scene.add(rubber, air)

  const puffs = Array.from({ length: PUFFS }, () => ({ life: 0, full: 1, p: new THREE.Vector3(), v: new THREE.Vector3(), size: 0.3, grow: 1, fade: 0.3, color: new THREE.Color() }))
  const TINTS = { dust: ['#b08a63', 0.34, 1.5, 2.2], smoke: ['#d5d5d3', 0.3, 1.1, 1.8], spray: ['#c4ccd2', 0.22, 0.5, 1.1], scrape: ['#8f857a', 0.4, 0.9, 1.6] }
  let mark = 0, puff = 0, last, colours = {}
  for (const k in TINTS) colours[k] = new THREE.Color(TINTS[k][0])
  return {
    // One wheel's trail. strength 0 lifts the pen.
    draw(x, h, y, strength) {
      if (strength < 0.03) return void (last = undefined)
      const now = { x, h, y }
      if (!last) return void (last = now)
      const dx = x - last.x, dy = y - last.y, gap = Math.hypot(dx, dy)
      if (gap < 0.12) return
      if (gap < 3) {
        const nx = (-dy / gap) * 0.045, ny = (dx / gap) * 0.045
        ;[[last, 1], [last, -1], [now, 1], [now, -1]].forEach(([p, s], i) => spot.set([p.x + nx * s, p.h + 0.02, -(p.y + ny * s)], (mark * 4 + i) * 3))
        shade.fill(Math.min(0.62, strength), mark * 4, mark * 4 + 4)
        mark = (mark + 1) % MARKS
        marks.attributes.position.needsUpdate = marks.attributes.shade.needsUpdate = true
      }
      last = now
    },
    puff(kind, x, h, y, vx = 0, vy = 0, count = 1) {
      const [, fade, life, grow] = TINTS[kind], spread = n => (Math.random() - 0.5) * n
      for (let i = 0; i < count; i++) {
        const p = puffs[puff = (puff + 1) % PUFFS]
        Object.assign(p, { life: life * (0.7 + Math.random() * 0.6), full: life, size: 0.18 + Math.random() * 0.2, grow, fade })
        p.color.copy(colours[kind])
        p.p.set(x + spread(0.3), h + 0.08, -y + spread(0.3))
        p.v.set(vx * 0.2 + spread(0.9), 0.4 + Math.random() * 0.8, -vy * 0.2 + spread(0.9))
      }
    },
    update(dt, day, tall) {
      light.value = 0.12 + day * 0.88
      air.material.uniforms.tall.value = tall
      puffs.forEach((p, i) => {
        p.life -= dt
        const alive = Math.max(0, p.life / p.full)
        p.p.addScaledVector(p.v, dt)
        p.v.multiplyScalar(1 - 1.4 * dt)
        p.p.toArray(at, i * 3)
        look.set([p.color.r, p.color.g, p.color.b, p.fade * Math.min(1, alive)], i * 4)
        size[i] = alive ? p.size + (1 - alive) * p.grow : 0
      })
      for (const name of ['position', 'look', 'size']) cloud.attributes[name].needsUpdate = true
    },
  }
}

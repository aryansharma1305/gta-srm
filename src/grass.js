import * as THREE from 'three'
import { createRandom } from './textures.js'

const TILE = 5, REACH = 4, PER_TILE = 230 // tiles around the camera, tufts in each
const MOST = (REACH * 2 + 1) ** 2 * PER_TILE

// Blades of grass near the camera, waving in the wind. Tiles are filled in as you move.
export function createGrass(scene, world) {
  const at = [], tone = [], random = createRandom(5)
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + random(), x = Math.cos(a) * (0.03 + (i % 3) * 0.05), z = Math.sin(a) * (0.03 + (i % 3) * 0.05), w = 0.008, tall = 0.07 + random() * 0.1, lean = 0.02 + random() * 0.06
    const side = [Math.sin(a) * w, -Math.cos(a) * w], tip = [x + Math.cos(a) * lean, z + Math.sin(a) * lean]
    at.push(x - side[0], 0, z - side[1], x + side[0], 0, z + side[1], tip[0], tall, tip[1])
    tone.push(0, 0, 1)
  }
  const blade = new THREE.InstancedBufferGeometry()
    .setAttribute('position', new THREE.Float32BufferAttribute(at, 3)).setAttribute('tone', new THREE.Float32BufferAttribute(tone, 1))
    .setAttribute('normal', new THREE.Float32BufferAttribute(at.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3))
  const place = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4).setUsage(THREE.DynamicDrawUsage)
  blade.setAttribute('place', place)
  const wind = { value: 0 }, centre = { value: new THREE.Vector3() }
  const material = new THREE.MeshStandardMaterial({ roughness: 0.95, side: THREE.DoubleSide })
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { wind, centre })
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 place; attribute float tone; uniform float wind; uniform vec3 centre; varying float vTone; varying float vDry;')
      .replace('#include <begin_vertex>', `float c = cos(place.w), s = sin(place.w), far = distance(place.xz, centre.xz);
        float grow = place.y * smoothstep(${((REACH - 0.3) * TILE).toFixed(1)}, ${((REACH - 1.8) * TILE).toFixed(1)}, far);
        vec3 transformed = vec3(position.x * c - position.z * s, position.y, position.x * s + position.z * c) * grow;
        transformed.xz += tone * vec2(sin(wind * 1.7 + place.x * 0.6 + place.z * 0.3), cos(wind * 1.3 + place.z * 0.5)) * 0.03;
        transformed += vec3(place.x, 0.1, place.z);
        vTone = tone; vDry = fract(place.w * 7.3);`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vTone; varying float vDry;')
      .replace('#include <color_fragment>', 'diffuseColor.rgb = mix(vec3(0.1, 0.105, 0.035), mix(vec3(0.2, 0.26, 0.065), vec3(0.4, 0.34, 0.15), vDry * vDry), vTone * 0.8 + 0.1);')
      // Light passes both sides alike, so blades never flicker black.
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
  }
  const mesh = new THREE.Mesh(blade, material)
  mesh.frustumCulled = false
  mesh.receiveShadow = true
  scene.add(mesh)

  const tiles = new Map()
  const tile = (cx, cy) => {
    const key = `${cx},${cy}`
    if (tiles.has(key)) return tiles.get(key)
    if (tiles.size > 600) tiles.clear()
    const dice = createRandom(Math.abs(cx * 7349 + cy * 9151) + 1), out = [], lush = 0.35 + dice() * 0.65
    for (let i = 0; i < PER_TILE; i++) {
      const x = (cx + dice()) * TILE, y = (cy + dice()) * TILE, size = 0.6 + dice() * 0.8, turn = dice() * 6.28
      if (i < PER_TILE * lush && world.plantable(x, y)) out.push(x, size, -y, turn)
    }
    tiles.set(key, out)
    return out
  }
  let seen = ''
  return {
    update(camera, time) {
      wind.value = time
      centre.value.copy(camera.position)
      mesh.visible = camera.position.y < 25
      const cx = Math.floor(camera.position.x / TILE), cy = Math.floor(-camera.position.z / TILE), now = `${cx},${cy}`
      if (now === seen || !mesh.visible) return
      seen = now
      let n = 0
      for (let i = -REACH; i <= REACH; i++) for (let j = -REACH; j <= REACH; j++) {
        const list = tile(cx + i, cy + j)
        place.array.set(list, n)
        n += list.length
      }
      blade.instanceCount = n / 4
      place.needsUpdate = true
    },
  }
}

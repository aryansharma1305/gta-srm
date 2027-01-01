import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

// Downloaded files. Sources and licences are in CREDITS.md.
const SURFACES = ['asphalt_02', 'worn_asphalt', 'plastered_wall_04', 'worn_plaster_wall', 'leafy_grass', 'sparse_grass',
  'brick_pavement_03', 'corrugated_iron_02', 'bark_platanus', 'red_dirt_mud_01', 'painted_metal_shutter']
const PROPS = ['shrub_02', 'fern_02', 'concrete_road_barrier_02', 'covered_car', 'metal_trash_can', 'trashbag']
const images = new Map(), props = new Map()

export let clockModel

export async function loadAssets() {
  const image = async (key, url) => {
    const img = new Image()
    img.src = url
    await img.decode()
    images.set(key, img)
  }
  const gltf = new GLTFLoader()
  await Promise.all([
    gltf.loadAsync('/clock.glb').then(({ scene }) => {
      clockModel = scene
      scene.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true })
    }),
    ...SURFACES.flatMap(name => ['Diffuse', 'nor_gl', 'arm'].map(kind => image(`${name}_${kind}`, `/surfaces/${name}_${kind}.jpg`))),
    image('leaves', '/props/shrub_02/textures/shrub_02_diff_1k.jpg'),
    ...PROPS.map(async name => props.set(name, (await gltf.loadAsync(`/props/${name}/${name}.gltf`)).scene)),
  ])
}

export const photo = key => images.get(key)

const textures = new Map()
export function texture(key, repeat = [1, 1], color = key.endsWith('Diffuse')) {
  const id = `${key} ${repeat}`
  if (!textures.has(id)) {
    const t = new THREE.Texture(photo(key))
    if (color) t.colorSpace = THREE.SRGBColorSpace
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.repeat.set(...repeat)
    t.anisotropy = 8
    t.needsUpdate = true
    textures.set(id, t)
  }
  return textures.get(id)
}
// Material settings for one scanned surface.
export const surface = (name, repeat) => ({
  map: texture(`${name}_Diffuse`, repeat), normalMap: texture(`${name}_nor_gl`, repeat), roughnessMap: texture(`${name}_arm`, repeat), roughness: 1,
})

// [geometry, material] pairs in the prop's own space, ready for instancing. pick filters by node name.
export function propParts(name, pick = () => true) {
  const parts = []
  props.get(name).updateMatrixWorld(true)
  props.get(name).traverse(o => { if (o.isMesh && pick(o.name)) parts.push([o.geometry.clone().applyMatrix4(o.matrixWorld), o.material]) })
  return parts
}

const NOISE = `
  float wHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float wNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(wHash(i), wHash(i + vec2(1, 0)), f.x), mix(wHash(i + vec2(0, 1)), wHash(i + vec2(1, 1)), f.x), f.y); }`
const WORLD_VERTEX = shader => {
  shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;')
    .replace('#include <project_vertex>', `#include <project_vertex>
      vec4 wPlace = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        wPlace = instanceMatrix * wPlace;
      #endif
      vW = (modelMatrix * wPlace).xyz;`)
}

// Gives painted walls real plaster grain, rain streaks and splash dirt near the ground, in world space.
export function weathered(material, extra) {
  const plaster = texture('worn_plaster_wall_Diffuse', [1, 1])
  material.onBeforeCompile = shader => {
    shader.uniforms.plaster = { value: plaster }
    WORLD_VERTEX(shader)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vW; uniform sampler2D plaster;${NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          vec3 face = abs(cross(dFdx(vW), dFdy(vW)));
          face /= max(length(face), 1e-9);
          vec2 at = face.y > 0.6 ? vW.xz : face.x > face.z ? vW.zy : vW.xy;
          vec3 grain = texture2D(plaster, at / 3.1).rgb;
          vec3 broad = texture2D(plaster, at.yx / 17.0 + 0.37).rgb;
          float light = dot(grain, vec3(0.333)) * 0.6 + dot(broad, vec3(0.333)) * 0.4;
          diffuseColor.rgb *= clamp(light / 0.42, 0.55, 1.25);
          if (face.y < 0.6) {
            float along = face.x > face.z ? vW.z : vW.x;
            float streak = smoothstep(0.55, 0.95, wNoise(vec2(along * 2.3, vW.y * 0.13))) * wNoise(vec2(along * 0.22, vW.y * 0.09 + 7.0));
            diffuseColor.rgb *= 1.0 - streak * 0.42;
            float splash = smoothstep(1.5, 0.0, vW.y + wNoise(vec2(along * 1.7, 3.0)) * 0.7);
            diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.62, 0.5, 0.4), splash * 0.75);
          }
        }`)
    extra?.(shader)
  }
  return material
}

// Building glass: aluminium bars, uneven panes, blinds in some, lights on in others after dark.
export const roomGlow = { value: 0 }
export function glazed(material) {
  material.onBeforeCompile = shader => {
    shader.uniforms.roomGlow = roomGlow
    WORLD_VERTEX(shader)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vW; uniform float roomGlow;${NOISE}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        vec3 side = abs(cross(dFdx(vW), dFdy(vW)));
        vec2 pane = vec2(side.x > side.z ? vW.z : vW.x, vW.y) / vec2(1.25, 1.75), cell = floor(pane), at = fract(pane);
        vec2 soft = fwidth(pane);
        vec2 edge = smoothstep(vec2(0.045, 0.03) + soft, vec2(0.045, 0.03), min(at, 1.0 - at));
        float bar = max(edge.x, edge.y) * smoothstep(0.6, 0.15, max(soft.x, soft.y)), dice = wHash(cell + 4.7);
        vec3 grey = vec3(dot(diffuseColor.rgb, vec3(0.333)));
        diffuseColor.rgb = mix(grey, diffuseColor.rgb, 0.4) * (0.4 + 0.6 * dice);
        float blind = step(0.72, dice) * step(at.y, 1.0) * step(wHash(cell + 1.3), at.y);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.55, 0.52, 0.46), blind * 0.6);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.64, 0.65), bar);
        roughnessFactor = mix(roughnessFactor + blind * 0.4, 0.45, bar);`)
      .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance += step(0.66, wHash(cell + 9.1)) * (1.0 - bar) * vec3(1.0, 0.82, 0.55) * roomGlow;`)
  }
  return material
}

// Dry grass broken up by patches of red earth, so the ground never looks tiled.
export function earthMaterial(size) {
  const material = new THREE.MeshStandardMaterial({ ...surface('sparse_grass', [size / 3.4, size / 3.4]) })
  material.onBeforeCompile = shader => {
    shader.uniforms.earth = { value: texture('red_dirt_mud_01_Diffuse', [1, 1]) }
    shader.uniforms.lush = { value: texture('leafy_grass_Diffuse', [1, 1]) }
    WORLD_VERTEX(shader)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vW; uniform sampler2D earth; uniform sampler2D lush;${NOISE}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        {
          vec2 p = vW.xz;
          vec3 soil = texture2D(earth, p / 4.3).rgb, green = texture2D(lush, p / 2.7).rgb;
          float patches = wNoise(p / 23.0) * 0.6 + wNoise(p / 7.0) * 0.3 + wNoise(p / 1.3) * 0.1;
          diffuseColor.rgb = mix(diffuseColor.rgb, green * vec3(0.95, 1.0, 0.8), smoothstep(0.42, 0.3, patches));
          diffuseColor.rgb = mix(diffuseColor.rgb, soil * vec3(1.1, 1.0, 0.92), smoothstep(0.5, 0.64, patches));
          diffuseColor.rgb *= 1.15 + wNoise(p / 61.0) * 0.55;
        }`)
  }
  return material
}

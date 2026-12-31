import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'

const vertexShader = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }'

// Sun shafts: smear bright sky away from the sun, so trees and towers cut beams into the air.
const SHAFTS = {
  uniforms: { tDiffuse: { value: null }, sun: { value: new THREE.Vector2() }, strength: { value: 0 }, floorLevel: { value: 3 } },
  vertexShader,
  fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 sun; uniform float strength; uniform float floorLevel; varying vec2 vUv;
    void main() {
      vec4 base = texture2D(tDiffuse, vUv);
      // One invalid pixel would spread through the bloom and black out the frame.
      if (!(dot(base.rgb, vec3(1.0)) >= 0.0 && dot(base.rgb, vec3(1.0)) < 1e5)) base = vec4(0.0, 0.0, 0.0, 1.0);
      base.rgb = min(base.rgb, 60.0);
      // The bare sun disc is thousands of times brighter than the street; uncapped, its glow hides the whole view.
      base.rgb = min(base.rgb, 14.0);
      if (strength > 0.001) {
        vec2 stepUv = (sun - vUv) / 14.0;
        vec2 p = vUv + stepUv * fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
        vec3 light = vec3(0.0); float decay = 1.0;
        for (int i = 0; i < 14; i++) {
          vec2 q = clamp(p, 0.0, 1.0);
          light += min(max(texture2D(tDiffuse, q).rgb - floorLevel, 0.0), 4.0) * decay * smoothstep(0.55, 0.0, distance(q, sun));
          decay *= 0.89; p += stepUv;
        }
        base.rgb += light / 14.0 * strength;
      }
      gl_FragColor = base;
    }`,
}

// Film look: soft contrast curve, cool shadows with warm highlights, vignette and grain.
const GRADE = {
  uniforms: { tDiffuse: { value: null }, time: { value: 0 }, night: { value: 0 }, hurt: { value: 0 } },
  vertexShader,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float time; uniform float night; uniform float hurt; varying vec2 vUv;
    void main() {
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      c = mix(c, c * c * (3.0 - 2.0 * c), 0.32);
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c += mix(vec3(-0.006, 0.006, 0.014), vec3(0.035, 0.012, -0.028), smoothstep(0.15, 0.8, l));
      c = mix(vec3(l), c, mix(1.14, 1.05, night));
      vec2 d = vUv - 0.5;
      c *= 1.0 - dot(d, d) * mix(0.55, 0.85, night);
      c = mix(c, vec3(0.55, 0.05, 0.04), hurt * dot(d, d) * 1.6);
      c += (fract(sin(dot(gl_FragCoord.xy + time * 61.0, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.022;
      gl_FragColor = vec4(c, 1.0);
    }`,
}

export function createEffects(renderer, scene, camera) {
  const target = new THREE.WebGLRenderTarget(innerWidth, innerHeight, { type: THREE.HalfFloatType, samples: 2 })
  const composer = new EffectComposer(renderer, target)
  const shafts = new ShaderPass(SHAFTS), grade = new ShaderPass(GRADE)
  const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.3, 0.55, 1)
  for (const pass of [new RenderPass(scene, camera), shafts, bloom, new OutputPass(), grade]) composer.addPass(pass)
  composer.setPixelRatio(renderer.getPixelRatio())
  // Glow is blurry anyway, so it runs at half size.
  const resize = () => {
    composer.setSize(innerWidth, innerHeight)
    const half = composer._pixelRatio / 2
    bloom.setSize(innerWidth * half, innerHeight * half)
  }
  resize()
  const p = new THREE.Vector3(), forward = new THREE.Vector3()
  return {
    resize,
    warm() {
      renderer.setRenderTarget(target)
      renderer.compile(scene, camera)
      renderer.setRenderTarget(null)
    },
    setPixelRatio(ratio) {
      composer.setPixelRatio(ratio)
      resize()
    },
    render(dt, climate, hurt) {
      p.copy(climate.sunDirection).multiplyScalar(5000).add(camera.position).project(camera)
      const facing = camera.getWorldDirection(forward).dot(climate.sunDirection)
      shafts.enabled = facing > 0.25 && climate.day > 0.01 && climate.rain < 0.99
      shafts.uniforms.sun.value.set(p.x * 0.5 + 0.5, p.y * 0.5 + 0.5)
      shafts.uniforms.strength.value = Math.max(0, facing - 0.25) * climate.day * (1 - climate.rain) * 0.022
      // Daylight sky is far brighter than any lamp, so only night uses a low bloom threshold.
      bloom.threshold = THREE.MathUtils.lerp(6, 0.85, climate.night)
      bloom.strength = climate.night * 0.3
      bloom.enabled = climate.night > 0.01 // by day it only whitened trees and walls, at full cost
      grade.uniforms.time.value = (grade.uniforms.time.value + dt) % 10
      grade.uniforms.night.value = climate.night
      grade.uniforms.hurt.value = hurt
      composer.render(dt)
    },
  }
}

// Planar mirror for wet roads: draws the scene from below the road, then road shaders sample it.
export function createWetRoads(renderer, scene, camera, materials) {
  const HEIGHT = 0.24
  const target = new THREE.WebGLRenderTarget(960, 600, { type: THREE.HalfFloatType })
  const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1)
  blank.needsUpdate = true
  const uniforms = { mirror: { value: blank }, mirrorMatrix: { value: new THREE.Matrix4() }, wet: { value: 0 } }
  for (const material of materials) {
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, uniforms)
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vRoad; varying vec4 vMirror; uniform mat4 mirrorMatrix;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvRoad = (modelMatrix * vec4(transformed, 1.0)).xyz; vMirror = mirrorMatrix * vec4(vRoad, 1.0);')
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
          varying vec3 vRoad; varying vec4 vMirror; uniform sampler2D mirror; uniform float wet;
          float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          float noise2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
            return mix(mix(hash2(i), hash2(i + vec2(1, 0)), f.x), mix(hash2(i + vec2(0, 1)), hash2(i + vec2(1, 1)), f.x), f.y); }`)
        .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= 1.0 - wet * 0.45;')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.32, wet);')
        .replace('#include <opaque_fragment>', `#include <opaque_fragment>
          if (wet > 0.01) {
            float puddle = smoothstep(0.62 - wet * 0.3, 0.72, noise2(vRoad.xz * 0.28) * 0.7 + noise2(vRoad.xz * 1.1) * 0.3);
            float grazing = pow(1.0 - abs(normalize(cameraPosition - vRoad).y), 3.0);
            vec2 at = vMirror.xy / vMirror.w + (noise2(vRoad.xz * 9.0) - 0.5) * mix(0.03, 0.004, puddle);
            gl_FragColor.rgb = mix(gl_FragColor.rgb, texture2D(mirror, at).rgb, wet * mix(0.12, 0.55, puddle) * (0.08 + 0.92 * grazing));
          }`)
    }
    material.needsUpdate = true
  }
  const below = new THREE.PerspectiveCamera(), look = new THREE.Vector3()
  const bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
  return wet => {
    uniforms.wet.value = wet
    if (wet < 0.02) return
    camera.updateMatrixWorld()
    camera.getWorldDirection(look).add(camera.position)
    below.position.set(camera.position.x, 2 * HEIGHT - camera.position.y, camera.position.z)
    below.up.set(0, -1, 0)
    below.lookAt(look.x, 2 * HEIGHT - look.y, look.z)
    below.updateMatrixWorld()
    below.projectionMatrix.copy(camera.projectionMatrix)
    below.projectionMatrixInverse.copy(camera.projectionMatrixInverse)
    uniforms.mirrorMatrix.value.copy(bias).multiply(below.projectionMatrix).multiply(below.matrixWorldInverse)
    // A texture cannot be read while it is being drawn, so swap it out for this pass.
    uniforms.mirror.value = blank
    const shadows = renderer.shadowMap.autoUpdate
    renderer.shadowMap.autoUpdate = false
    renderer.setRenderTarget(target)
    renderer.clear()
    renderer.render(scene, below)
    renderer.setRenderTarget(null)
    renderer.shadowMap.autoUpdate = shadows
    uniforms.mirror.value = target.texture
  }
}

// Additive cone that is brightest at the lamp and soft at the rim.
export const beamMaterial = color => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  uniforms: { color: { value: new THREE.Color(color) }, strength: { value: 0 } },
  vertexShader: `varying vec3 vN; varying vec3 vView; varying float vAlong;
    void main() {
      vAlong = uv.y;
      mat4 m = modelViewMatrix;
      #ifdef USE_INSTANCING
        m = m * instanceMatrix;
      #endif
      vec4 p = m * vec4(position, 1.0);
      vN = normalize(mat3(m) * normal); vView = normalize(-p.xyz);
      gl_Position = projectionMatrix * p;
    }`,
  fragmentShader: `uniform vec3 color; uniform float strength; varying vec3 vN; varying vec3 vView; varying float vAlong;
    void main() {
      float rim = pow(abs(dot(normalize(vN), normalize(vView))), 1.6);
      gl_FragColor = vec4(color * strength * rim * vAlong * vAlong, 1.0);
    }`,
})

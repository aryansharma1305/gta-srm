import * as THREE from 'three'
import { Sky } from 'three/addons/objects/Sky.js'
import { createRandom } from './textures.js'

const { smoothstep, lerp, clamp } = THREE.MathUtils
const DAY_SECONDS = 24 * 60 // one game day in real seconds
const WEATHER = { clear: [0.35, 0], cloudy: [0.72, 0], rain: [0.95, 1] } // cloud cover, rain
const NEXT = { clear: ['clear', 'cloudy'], cloudy: ['rain', 'clear', 'rain'], rain: ['cloudy', 'clear'] }

function createRain() {
  const count = 5200, random = createRandom(77), position = new Float32Array(count * 6), tip = new Float32Array(count * 2)
  for (let i = 0; i < count; i++) {
    const x = random() * 44, y = random() * 22, z = random() * 44
    position.set([x, y, z, x, y, z], i * 6)
    tip[i * 2 + 1] = 1
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3))
  geometry.setAttribute('tip', new THREE.BufferAttribute(tip, 1))
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { time: { value: 0 }, focus: { value: new THREE.Vector3() }, amount: { value: 0 }, light: { value: 1 } },
    vertexShader: `attribute float tip; uniform float time; uniform vec3 focus; varying float vFade;
      void main() {
        vec3 p = position;
        p.xz = mod(p.xz - focus.xz + 22.0, 44.0) - 22.0 + focus.xz;
        p.y = mod(p.y - time * 19.0, 22.0) + focus.y - 7.0 + tip * 0.75;
        p.x += tip * 0.09;
        vFade = tip;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: `uniform float amount; uniform float light; varying float vFade;
      void main() { gl_FragColor = vec4(vec3(0.75, 0.82, 0.9) * light, amount * 0.42 * (1.0 - vFade * 0.6)); }`,
  })
  const rain = new THREE.LineSegments(geometry, material)
  rain.frustumCulled = false
  return rain
}

export function createClimate(scene, renderer) {
  const sky = new Sky(), u = sky.material.uniforms
  sky.scale.setScalar(10000)
  // The visible sky is far brighter than the street and would clip to white, so it is dimmed and its blue kept.
  // The copy that lights the scene (no sun disc) stays as it is.
  sky.material.fragmentShader = sky.material.fragmentShader.replace('gl_FragColor = vec4( texColor, 1.0 );', `if (showSunDisc > 0.5) {
        float bright = dot(texColor, vec3(0.2126, 0.7152, 0.0722));
        texColor = max(mix(vec3(bright), texColor, 1.4), 0.0) / (1.0 + bright * 0.55);
        texColor += mix(vec3(0.008, 0.01, 0.018), vec3(0.0015, 0.003, 0.009), smoothstep(0.0, 0.5, direction.y)); // city glow, only visible at night
      }
      gl_FragColor = vec4( texColor, 1.0 );`)
  scene.add(sky)
  const sun = new THREE.DirectionalLight('#ffffff', 5)
  sun.castShadow = true
  sun.shadow.mapSize.setScalar(matchMedia('(pointer: coarse)').matches ? 1536 : 3072)
  const hemi = new THREE.HemisphereLight('#9db4d8', '#3d3a33', 0)
  scene.add(sun, sun.target, hemi)
  scene.fog = new THREE.FogExp2('#cfcdc4', 0.0002)

  const random = createRandom(5), starPositions = []
  for (let i = 0; i < 1400; i++) {
    const a = random() * Math.PI * 2, y = random() * 0.95 + 0.05, r = Math.sqrt(1 - y * y)
    starPositions.push(Math.cos(a) * r * 4500, y * 4500, Math.sin(a) * r * 4500)
  }
  const stars = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(starPositions, 3)),
    new THREE.PointsMaterial({ color: '#dfe8ff', size: 1.3, sizeAttenuation: false, transparent: true, fog: false, depthWrite: false }))
  const rain = createRain()
  scene.add(stars, rain)

  const pmrem = new THREE.PMREMGenerator(renderer), skyScene = new THREE.Scene()
  let environment, builtFor = [99, 99], flash = 0
  const state = {
    hour: 16.8, weather: 'clear', cloud: 0.35, rain: 0, wet: 0, night: 0, untilChange: 150, sunDirection: new THREE.Vector3(), day: 1, thunder: false,
    setWeather(name) {
      state.weather = name
      state.untilChange = 120 + Math.random() * 120
    },
    update(dt, focus, reach) {
      state.hour = (state.hour + (dt * 24) / DAY_SECONDS) % 24
      if ((state.untilChange -= dt) < 0) state.setWeather(NEXT[state.weather][Math.floor(Math.random() * NEXT[state.weather].length)])
      const [cloud, wetness] = WEATHER[state.weather], ease = 1 - Math.exp(-dt / 5)
      state.cloud += (cloud - state.cloud) * ease
      state.rain += (wetness - state.rain) * ease
      // Roads soak in seconds and dry slowly.
      state.wet = clamp(state.wet + dt * (state.rain > 0.3 ? 0.08 : -0.012), 0, 1)

      const a = ((state.hour - 6) / 12) * Math.PI
      const direction = state.sunDirection.set(Math.cos(a), Math.sin(a) * 0.95, 0.42).normalize()
      const day = state.day = smoothstep(direction.y, -0.06, 0.22)
      const golden = smoothstep(direction.y, -0.08, 0.06) * (1 - smoothstep(direction.y, 0.12, 0.45))
      state.night = 1 - smoothstep(direction.y, -0.02, 0.16)
      const gloom = smoothstep(state.cloud, 0.5, 0.95)

      u.sunPosition.value.copy(direction)
      u.rayleigh.value = lerp(1.5, 2.8, golden)
      u.mieCoefficient.value = lerp(0.005, 0.012, golden)
      u.cloudCoverage.value = state.cloud
      u.cloudDensity.value = lerp(0.4, 0.85, gloom)
      u.time.value += dt
      stars.material.opacity = state.night * (1 - gloom)

      if (state.rain > 0.6 && Math.random() < dt / 14) {
        flash = 1
        state.thunder = true
      }
      flash = Math.max(0, flash - dt * 4)

      // The same lamp plays sun by day and moon by night.
      const moon = day < 0.03
      const from = moon ? new THREE.Vector3(-0.35, 0.8, 0.4).normalize() : direction
      sun.color.set(moon ? '#8fa8e0' : '#fff1dc').lerp(new THREE.Color('#ff8a3c'), moon ? 0 : golden * 0.75)
      sun.intensity = (moon ? 0.9 : 5.4 * day) * (1 - gloom * 0.88) + flash * 5
      hemi.color.set(moon ? '#9db4d8' : '#f3ead8') // warm bounce by day keeps shade from turning blue
      hemi.intensity = lerp(0.95, 1.5, state.night) + gloom * day * 0.7 + flash * 2
      const spot = focus.clone().divideScalar(4).round().multiplyScalar(4)
      sun.target.position.copy(spot)
      sun.position.copy(spot).addScaledVector(from.y < 0.12 ? from.clone().setY(0.12).normalize() : from, 1500)
      Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 200, far: 3000 })
      sun.shadow.camera.updateProjectionMatrix()
      sun.shadow.normalBias = reach * 0.0007

      scene.fog.color.set('#c8cdd2').lerp(new THREE.Color('#e0a070'), golden * 0.8).lerp(new THREE.Color('#8a9299'), gloom * 0.8)
        .lerp(new THREE.Color('#0a0f1d'), 1 - day)
      scene.fog.density = lerp(0.00022, 0.0011, state.rain) + golden * 0.00012

      rain.visible = state.rain > 0.02
      rain.material.uniforms.amount.value = state.rain
      rain.material.uniforms.time.value += dt
      rain.material.uniforms.light.value = lerp(0.12, 0.7, day) + flash
      rain.material.uniforms.focus.value.copy(focus)

      if (Math.abs(state.hour - builtFor[0]) > 0.2 || Math.abs(state.cloud - builtFor[1]) > 0.12) {
        builtFor = [state.hour, state.cloud]
        u.showSunDisc.value = 0
        skyScene.add(sky)
        const next = pmrem.fromScene(skyScene, 0, 1, 20000)
        scene.add(sky)
        u.showSunDisc.value = 1
        environment?.dispose()
        environment = next
        scene.environment = next.texture
      }
      scene.environmentIntensity = lerp(0.24, 0.3, gloom)
      renderer.toneMappingExposure = lerp(1.25, 0.82, day)
    },
  }
  return state
}

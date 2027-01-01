import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { clone } from 'three/addons/utils/SkeletonUtils.js'

// Rigged people and animals from Microsoft Rocketbox (MIT). Models face +z in centimetres; people here face +x in metres.
export const HERO = 'Male_Adult_04', GUARD = 'Security_Male_01'
const STUDENTS = ['Male_Adult_01', 'Male_Adult_10', 'Male_Adult_12', 'Male_Adult_20', 'Female_Adult_05', 'Female_Adult_12', 'Female_Adult_14']
const ANIMALS = ['Dog_Beagle_01', 'Cow_Brown_01']
const PACE = { walk: 1.41, walkF: 1.3, run: 3.08 } // metres per second of the recorded steps
const models = new Map(), clips = {}

export async function loadPeople() {
  const gltf = new GLTFLoader(), textures = new THREE.TextureLoader()
  const skin = async name => {
    const see = name.includes('opacity'), animal = !/^[mf]\d/.test(name)
    const map = await textures.loadAsync(`/people/${name}_color.${see ? 'png' : 'jpg'}`)
    map.colorSpace = THREE.SRGBColorSpace
    map.anisotropy = 4
    const material = new THREE.MeshStandardMaterial({ map, roughness: name.includes('head') ? 0.62 : 0.85 })
    if (see) Object.assign(material, { alphaTest: 0.45, side: THREE.DoubleSide })
    else if (!animal) material.normalMap = await textures.loadAsync(`/people/${name}_normal.jpg`)
    return material
  }
  const data = await (await fetch('/people/clips.json')).json()
  await Promise.all([HERO, GUARD, ...STUDENTS, ...ANIMALS].map(async name => {
    const { scene } = await gltf.loadAsync(`/people/${name}.glb`), jobs = []
    scene.traverse(o => {
      if (!o.isMesh) return
      o.castShadow = o.receiveShadow = true
      jobs.push(skin(o.material.name).then(m => (o.material = m)))
    })
    await Promise.all(jobs)
    scene.scale.setScalar(0.01)
    scene.updateMatrixWorld(true)
    const hip = scene.getObjectByName('Bip01')?.position.y
    models.set(name, { scene, hip })
  }))
  for (const [name, { duration, times, tracks }] of Object.entries(data)) {
    clips[name] = hip => new THREE.AnimationClip(name, duration, Object.entries(tracks).map(([key, values]) => {
      const move = key.endsWith('position'), size = move ? 3 : 4, still = values.length === size
      // Steps stay on the spot and hips fit each body's leg length.
      const fitted = move ? values.map((v, i) => (i % 3 === 1 ? (v * hip) / 90 : 0)) : values
      return new (move ? THREE.VectorKeyframeTrack : THREE.QuaternionKeyframeTrack)(key, still ? [0] : times, fitted)
    }))
  }
}

export const studentLook = random => STUDENTS[Math.floor(random() * STUDENTS.length)]

const DYES = ['#ffffff', '#b9cdf5', '#ffd2b8', '#c9edc4', '#e6c8f5', '#ffe9a6', '#9fb3b8', '#f5b0b0']
export const randomDye = random => DYES[Math.floor(random() * DYES.length)]

export function createPerson(name, dye = '#ffffff') {
  const { scene, hip } = models.get(name), root = new THREE.Group(), body = clone(scene)
  body.rotation.y = Math.PI / 2
  root.add(body)
  // Same clothes in different dyes, so a crowd does not look cloned.
  if (dye) body.traverse(o => {
    if (!o.isMesh) return
    o.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 90, 0), 140) // covers every pose, in cm
    if (!o.material.map.image.src.includes('_body_')) return
    o.material = o.material.clone()
    o.material.color.set(dye)
  })
  const mixer = new THREE.AnimationMixer(body), female = name.startsWith('Female'), actions = {}
  const names = { idle: female ? 'idleF' : 'idle', walk: female ? 'walkF' : 'walk', run: 'run', sit: 'sit', drink: 'drink' }
  const act = key => {
    if (actions[key]) return actions[key]
    const action = mixer.clipAction(clips[names[key]](hip))
    if (!['walk', 'run'].includes(key)) action.setLoop(THREE.LoopPingPong, Infinity)
    action.play().setEffectiveWeight(0)
    return (actions[key] = action)
  }
  const bones = {}
  body.traverse(o => { if (o.isBone) bones[o.name.replace('Bip01_', '')] = o })
  root.userData = { body, mixer, act, bones, names, weights: {}, late: 0 }
  pose(root, 'idle')
  mixer.update(Math.random() * 8)
  return root
}

// Eases towards one pose; others fade out.
function pose(person, key, dt = 9, rate = 1) {
  const { act, weights } = person.userData
  weights[key] ??= 0
  for (const k of Object.keys(weights)) {
    weights[k] += ((k === key ? 1 : 0) - weights[k]) * (1 - Math.exp(-dt * 9))
    act(k).setEffectiveWeight(weights[k] < 0.01 ? 0 : weights[k])
  }
  act(key).timeScale = rate
}

// detail: 1 = every frame, 3 = every third frame for people far away.
export function walk(person, speed, dt, detail = 1) {
  const d = person.userData
  d.late += dt
  d.turn = ((d.turn ?? 0) + 1) % detail
  if (d.turn) return
  const key = speed < 0.15 ? 'idle' : speed < 2.9 ? 'walk' : 'run'
  pose(person, key, d.late, key === 'idle' ? 1 : speed / PACE[d.names[key]])
  d.mixer.update(d.late)
  d.late = 0
}
export function loiter(person, key, dt) {
  pose(person, key, dt)
  person.userData.mixer.update(dt)
}

const from = new THREE.Vector3(), to = new THREE.Vector3(), mid = new THREE.Vector3(), spin = new THREE.Quaternion(), own = new THREE.Quaternion(), parent = new THREE.Quaternion()
// Turns a bone so that `end` points at a world position.
export function aim(bone, end, target) {
  bone.getWorldPosition(from)
  end.getWorldPosition(to)
  to.sub(from).normalize()
  mid.copy(target).sub(from).normalize()
  spin.setFromUnitVectors(to, mid)
  bone.getWorldQuaternion(own).premultiply(spin)
  bone.parent.getWorldQuaternion(parent).invert()
  bone.quaternion.copy(parent.multiply(own))
  bone.updateMatrixWorld(true)
}
// Two-bone reach: hand or foot lands on target and the elbow or knee bends towards `bend`.
export function reach(person, limb, target, bend) {
  const { bones } = person.userData, side = limb[0]
  const [a, b, c] = (limb.endsWith('Arm') ? ['UpperArm', 'Forearm', 'Hand'] : ['Thigh', 'Calf', 'Foot']).map(n => bones[`${side}_${n}`])
  const A = a.getWorldPosition(new THREE.Vector3()), B = b.getWorldPosition(new THREE.Vector3()), C = c.getWorldPosition(new THREE.Vector3())
  const upper = A.distanceTo(B), lower = B.distanceTo(C), line = target.clone().sub(A), length = Math.min(line.length(), (upper + lower) * 0.995)
  line.normalize()
  const along = (upper * upper - lower * lower + length * length) / (2 * length)
  const side3 = bend.clone().addScaledVector(line, -bend.dot(line)).normalize()
  aim(a, b, A.clone().addScaledVector(line, along).addScaledVector(side3, Math.sqrt(Math.max(0, upper * upper - along * along))))
  aim(b, c, A.clone().addScaledVector(line, length))
}

// Sits on a scooter: grips and feet are world positions.
export function ride(person, dt, grips, feet, forward, pitch = 0, bank) {
  // Switch to the seated clip before fitting the limbs. Blending a standing
  // pelvis into the saddle used to leave visible daylight under the rider.
  const mounted = bank !== undefined
  pose(person, 'sit', mounted ? 9 : dt)
  person.userData.mixer.update(dt)
  person.updateMatrixWorld(true)
  const { bones } = person.userData
  if (mounted) {
    const seat = person.parent
    const pelvis = seat.worldToLocal(bones.Pelvis.getWorldPosition(new THREE.Vector3()))
    person.position.add(new THREE.Vector3(0, 1.023, 0).sub(pelvis))
    person.updateMatrixWorld(true)
  }
  // Lean the upper body forward a little, around the rider's own side axis.
  const axis = new THREE.Vector3(0, 1, 0).cross(forward).normalize()
  bones.Spine.getWorldQuaternion(own).premultiply(spin.setFromAxisAngle(axis, (mounted ? 0.33 : 0.12) - pitch * 1.3))
  if (mounted) own.premultiply(spin.setFromAxisAngle(forward, bank * 0.32))
  bones.Spine.quaternion.copy(bones.Spine.parent.getWorldQuaternion(parent).invert().multiply(own))
  bones.Spine.updateMatrixWorld(true)
  const down = new THREE.Vector3(0, -1, 0)
  ;['L', 'R'].forEach((side, i) => {
    const out = axis.clone().multiplyScalar(i ? -0.8 : 0.8)
    reach(person, `${side}_Leg`, feet[i], forward.clone().add(new THREE.Vector3(0, 0.6, 0)).addScaledVector(out, 0.15))
    reach(person, `${side}_Arm`, grips[i], down.clone().add(out))
  })
}

// A seated person frozen into plain geometry, so a whole street of riders can be instanced.
export function bakeRider(name, { seat, grips, feet }) {
  const person = createPerson(name), side = ([x, y, z]) => [new THREE.Vector3(x, y, -z), new THREE.Vector3(x, y, z)]
  person.position.set(seat[0], seat[1], 0)
  loiter(person, 'sit', 9)
  ride(person, 0, side(grips), side(feet), new THREE.Vector3(1, 0, 0))
  person.updateMatrixWorld(true)
  const parts = [], p = new THREE.Vector3(), n = new THREE.Vector3()
  person.traverse(o => {
    if (!o.isSkinnedMesh) return
    o.skeleton.update()
    const { position, normal, uv } = o.geometry.attributes, at = new Float32Array(position.count * 3), out = at.slice()
    for (let i = 0; i < position.count; i++) {
      n.fromBufferAttribute(position, i).addScaledVector(p.fromBufferAttribute(normal, i), 0.5)
      o.applyBoneTransform(i, n)
      o.applyBoneTransform(i, p.fromBufferAttribute(position, i))
      p.applyMatrix4(o.matrixWorld).toArray(at, i * 3)
      n.applyMatrix4(o.matrixWorld).sub(p).normalize().toArray(out, i * 3)
    }
    const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(at, 3))
      .setAttribute('normal', new THREE.BufferAttribute(out, 3)).setAttribute('uv', uv).setIndex(o.geometry.index)
    parts.push({ geometry, material: o.material })
  })
  return parts
}

export function createAnimal(name) {
  const root = new THREE.Group(), body = clone(models.get(name).scene)
  body.rotation.y = Math.PI / 2
  root.add(body)
  return root
}

import * as THREE from 'three'
import { aim } from './people.js'
import { JOINTS, createFall, trunkTurn } from './physics.js'

const LIMBS = [['L_UpperArm', 'L_Forearm'], ['L_Forearm', 'L_Hand'], ['R_UpperArm', 'R_Forearm'], ['R_Forearm', 'R_Hand'], ['L_Thigh', 'L_Calf'], ['L_Calf', 'L_Foot'], ['R_Thigh', 'R_Calf'], ['R_Calf', 'R_Foot']]
const RISE = 0.7 // seconds from lying to standing
const q = new THREE.Quaternion(), hip = new THREE.Vector3()

// Drives a rigged person with the falling body, then blends back to normal animation.
export function tumble(person, velocity, spin, world) {
  const { bones } = person.userData
  person.updateMatrixWorld(true)
  const joints = Object.fromEntries(JOINTS.map(n => [n, bones[n].getWorldPosition(new THREE.Vector3())]))
  const fall = createFall(joints, velocity, spin, world), get = n => fall.points[n].now
  const start = person.quaternion.clone(), unturn = trunkTurn(n => joints[n]).invert(), offset = person.position.clone().sub(joints.Pelvis)
  let lying, rise = 0
  return {
    fall,
    pelvis: fall.points.Pelvis.now,
    get done() { return rise >= RISE },
    get resting() { return fall.time > 1.5 && fall.speed < 0.7 || fall.time > 3.5 },
    step(dt) {
      fall.step(dt)
      trunkTurn(get, q).multiply(unturn)
      person.position.copy(offset).applyQuaternion(q).add(get('Pelvis'))
      person.quaternion.copy(q).multiply(start)
      person.updateMatrixWorld(true)
      bones.Pelvis.getWorldPosition(hip)
      person.position.add(hip.subVectors(get('Pelvis'), hip))
      person.updateMatrixWorld(true)
      for (const [a, b] of LIMBS) aim(bones[a], bones[b], get(b))
    },
    // Remembers the lying pose just before getting up.
    settle() { lying = { p: person.position.clone(), q: person.quaternion.clone(), bones: Object.values(bones).map(b => [b, b.quaternion.clone()]) } },
    // Call after the normal pose is set: fades the lying pose out of it.
    rise(dt) {
      rise += dt
      const k = THREE.MathUtils.smoothstep(rise, 0, RISE)
      person.position.lerpVectors(lying.p, hip.copy(person.position), k)
      person.quaternion.copy(q.copy(lying.q).slerp(person.quaternion, k))
      for (const [bone, from] of lying.bones) bone.quaternion.copy(q.copy(from).slerp(bone.quaternion, k))
    },
  }
}

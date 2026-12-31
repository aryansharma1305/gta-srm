import * as THREE from 'three'

// Crash effects. Each one has its own switch in the menu.
export const SWITCHES = { shake: 'Shake', bits: 'Flying bits', flash: 'Flash', slow: 'Slow motion' }
const COUNT = 60

export function createJuice(scene, flashElement, on) {
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.09, 0.03, 0.06), new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0.3 }), COUNT)
  mesh.frustumCulled = false
  mesh.castShadow = true
  const colors = ['#25a89e', '#e8e4d8', '#2b2b2d', '#ff5a3c', '#ffd36b'].map(c => new THREE.Color(c))
  const bits = Array.from({ length: COUNT }, (_, i) => {
    mesh.setColorAt(i, colors[i % colors.length])
    return { life: 0, at: new THREE.Vector3(), speed: new THREE.Vector3(), spin: Math.random() * 9 }
  })
  scene.add(mesh)
  const dummy = new THREE.Object3D(), spread = n => (Math.random() - 0.5) * n
  let slow = 0, next = 0
  return {
    crash(force, player) {
      const power = Math.min(1, force / 14)
      if (on.shake) player.shake = Math.max(player.shake, power * power)
      if (on.bits) for (let i = 0; i < power * 40; i++) {
        const bit = bits[next = (next + 1) % COUNT]
        bit.life = 1.6 + Math.random()
        bit.at.set(player.x + spread(0.5), player.h + 0.6 + spread(0.5), -player.y + spread(0.5))
        bit.speed.set(spread(7) - Math.cos(player.heading) * 2, 2 + Math.random() * 4.5 * power, spread(7) + Math.sin(player.heading) * 2)
      }
      if (force < 6) return
      if (on.flash) flashElement.animate([{ opacity: 0.55 }, { opacity: 0 }], { duration: 240, easing: 'ease-out' })
      if (on.slow) slow = 0.3
    },
    // Game speed right now: 1, or slower just after a hard crash. dt is real time.
    pace(dt) {
      slow = Math.max(0, slow - dt)
      return slow ? 0.25 : 1
    },
    update(dt, ground) {
      bits.forEach((bit, i) => {
        bit.life -= dt
        if (bit.life > 0) {
          bit.speed.y -= 9.8 * dt
          bit.at.addScaledVector(bit.speed, dt)
          if (bit.at.y < ground + 0.03) {
            bit.at.y = ground + 0.03
            bit.speed.set(bit.speed.x * 0.55, Math.abs(bit.speed.y) * 0.35, bit.speed.z * 0.55)
          }
        }
        dummy.position.copy(bit.at)
        dummy.rotation.set(bit.life * bit.spin, bit.life * 5, 0)
        dummy.scale.setScalar(Math.max(0, Math.min(1, bit.life * 3)))
        dummy.updateMatrix()
        mesh.setMatrixAt(i, dummy.matrix)
      })
      mesh.instanceMatrix.needsUpdate = true
    },
  }
}

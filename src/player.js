import * as THREE from 'three'
import { beamMaterial } from './effects.js'
import { tumble } from './fall.js'
import { HERO, createPerson, ride, walk } from './people.js'
import { bounce, newBike, rideBike } from './physics.js'
import { createScooter } from './vehicles.js'

const { clamp, lerp } = THREE.MathUtils
const LIMIT = { x: [-1000, 2350], y: [-960, 2620] } // edge of the map data, metres
const TOP_SPEED = 23 // m/s, about 83 km/h
const MASS = 190, THROWN = 8.5 // kg with rider; m/s into something solid that throws the rider off
export const turnTo = (from, to, amount) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * amount

// Angles are map angles: 0 = east, anticlockwise.
export function createPlayer(scene, camera, world, loose) {
  const person = createPerson(HERO), scooter = createScooter()
  const beam = new THREE.Mesh(new THREE.ConeGeometry(2.6, 14, 28, 1, true).translate(0, -7, 0).rotateZ(Math.PI / 2 - 0.05), beamMaterial('#ffe9bd'))
  beam.position.set(0.12, 0.98, 0)
  const lamp = new THREE.SpotLight('#ffe9c4', 0, 60, 0.42, 0.6, 1.4)
  lamp.position.set(0.2, 1, 0)
  lamp.target.position.set(12, -0.6, 0)
  scooter.steer.add(beam, lamp, lamp.target)
  scooter.lean.scale.setScalar(0.88) // real retro scooters are about 1.9 m long
  scene.add(person, scooter)
  const mark = (parent, ...at) => {
    const o = new THREE.Object3D()
    o.position.set(...at)
    parent.add(o)
    return o
  }
  // Left hand and foot first. Points are the wrist and ankle, just behind the grip and above the floor.
  const grips = [-0.32, 0.32].map(z => mark(scooter.steer, -0.2, 1.05, z)), feet = [-0.1, 0.1].map(z => mark(scooter.lean, 0.1, 0.46, z))
  const seat = mark(scooter.lean, -0.42, 0, 0), ahead3 = new THREE.Vector3(), spots = [0, 1, 2, 3].map(() => new THREE.Vector3())

  // The scooter as a loose object, used whenever nobody rides it.
  const HALF = [0.8, 0.48, 0.27], crashed = loose.bodies.add({ x: 1e6, y: 1e6, half: HALF, mass: 105, kind: 'scooter' })
  const physical = { push: world.colliders.push, sight: world.colliders.sight, ground: world.heightAt }, nose = new THREE.Vector3(), b = newBike()
  scooter.rotation.order = 'YXZ'
  const park = (x, y, heading) => {
    Object.assign(p.bike, { x, y, heading })
    crashed.p.set(x, world.heightAt(x, y) + HALF[1], -y)
    crashed.q.setFromAxisAngle(nose.set(0, 1, 0), heading)
    crashed.v.set(0, 0, 0)
    crashed.w.set(0, 0, 0)
    crashed.awake = false
  }

  const p = {
    x: 0, y: 0, h: 0.2, heading: 0, drift: 0, speed: 0, steer: 0, throttle: 0, riding: false, stamina: 1, boost: 0, down: null,
    yaw: 0, pitch: 0.22, lamp, sinceLook: 9, shake: 0, person, scooter, bike: { x: 0, y: 0, heading: 0 }, motion: b, offRoad: false, landed: 0, struck: [],
    look(dx, dy) {
      p.yaw -= dx * 0.0026
      p.pitch = clamp(p.pitch + dy * 0.0022, -0.12, 1.1)
      p.sinceLook = 0
    },
    place(x, y, heading = 0) {
      p.down = null
      Object.assign(p, { x, y, heading, drift: heading, yaw: heading, speed: 0, steer: 0, h: world.heightAt(x, y) })
      Object.assign(b, newBike(), { x, y, heading })
      if (p.riding) Object.assign(p.bike, { x, y, heading })
    },
    // Puts the scooter next to the player.
    callScooter() {
      const side = p.heading + Math.PI / 2, spot = world.colliders.push(p.x + Math.cos(side) * 1.7, p.y + Math.sin(side) * 1.7, 0.6)
      park(spot.x, spot.y, p.heading)
    },
    mount() {
      if (p.down) return
      if (p.riding) {
        const side = p.heading + Math.PI / 2, spot = world.colliders.push(p.x + Math.cos(side) * 0.9, p.y + Math.sin(side) * 0.9, 0.35)
        park(p.x, p.y, p.heading)
        Object.assign(p, { x: spot.x, y: spot.y, riding: false, speed: 0 })
        person.scale.setScalar(1)
        scene.add(person)
      } else if (Math.hypot(p.bike.x - p.x, p.bike.y - p.y) < 3.2) {
        const { x, y, heading } = p.bike
        Object.assign(p, { x, y, heading, drift: heading, speed: 0, riding: true })
        Object.assign(b, newBike(), { x, y, heading })
        crashed.p.set(1e6, 0, 1e6)
        crashed.awake = false
        seat.add(person)
        person.position.set(0, 0.42, 0) // lifts chair height to saddle height
        person.rotation.set(0, 0, 0)
        person.scale.setScalar(1 / 0.88)
      }
    },
    // Sudden change of velocity from someone or something else, in m/s.
    push(dvx, dvy) {
      if (p.down) return
      if (p.riding) { b.vx += dvx; b.vy += dvy } else { p.x += dvx * 0.05; p.y += dvy * 0.05 }
    },
    // Knocks the player off their feet, or off the scooter, with this velocity.
    fall(vx, vy) {
      if (p.down) return
      const speed = Math.hypot(vx, vy)
      if (p.riding) {
        scene.attach(person)
        person.scale.setScalar(1)
        park(p.x, p.y, p.heading)
        crashed.v.set(b.vx * 0.5, 1.2, -b.vy * 0.5)
        crashed.w.set((Math.random() - 0.5) * 3 + Math.cos(p.heading) * 2.5, (Math.random() - 0.5) * 5, -Math.sin(p.heading) * 2.5)
        loose.bodies.wake(crashed)
        p.riding = false
      }
      const away = Math.atan2(vy, vx)
      p.down = tumble(person, new THREE.Vector3(vx, 1.8 + Math.min(3, speed * 0.16), -vy), new THREE.Vector3(-Math.sin(away), 0, -Math.cos(away)).multiplyScalar(Math.min(7, speed * 0.45)), physical)
      p.speed = 0
    },
    // Returns the force of any crash, 0 if none. Also fills p.landed and p.struck.
    update(dt, keys, wet) {
      let ahead = (keys.has('KeyW') || keys.has('ArrowUp')) - (keys.has('KeyS') || keys.has('ArrowDown'))
      const side = (keys.has('KeyA') || keys.has('ArrowLeft')) - (keys.has('KeyD') || keys.has('ArrowRight'))
      p.boost = Math.max(0, p.boost - dt)
      p.sinceLook += dt
      p.landed = 0
      p.struck = []
      p.throttle = 0
      let impact = 0
      const beyond = world.clearance(p.x, p.y), base = world.heightAt(p.x, p.y)
      p.offRoad = beyond > 0.3 && base < 0.4
      if (p.down && !p.down.fall.over) {
        p.down.step(dt)
        p.x = p.down.pelvis.x
        p.y = -p.down.pelvis.z
        p.speed = p.down.fall.speed
        if (p.down.resting) {
          p.down.settle()
          p.down.fall.over = true
          const { Head, Pelvis } = p.down.fall.points
          p.heading = Math.atan2(-(Head.now.z - Pelvis.now.z), Head.now.x - Pelvis.now.x)
          p.speed = 0
        }
      } else if (p.riding) {
        const steps = Math.ceil(dt * 120), handbrake = keys.has('Space')
        p.throttle = Math.max(0, ahead)
        p.steer = lerp(p.steer, side, 1 - Math.exp(-dt * 8))
        const road = {
          grip: p.offRoad ? lerp(0.95, 0.62, wet) : lerp(1.35, 0.82, wet), drag: p.offRoad ? 1.7 : 0,
          top: TOP_SPEED * (p.boost ? 1.15 : 1), bump: world.bumpAt,
        }
        for (let i = 0; i < steps; i++) {
          p.landed = Math.max(p.landed, rideBike(b, { gas: ahead, steer: p.steer, handbrake }, road, dt / steps))
          const hit = world.colliders.push(b.x, b.y, 0.55)
          if (!hit.hit) continue
          b.x = hit.x
          b.y = hit.y
          const vx = b.vx, vy = b.vy, into = bounce(b, hit.nx, hit.ny)
          impact = Math.max(impact, into)
          if (into > 2) b.yaw += (Math.random() - 0.5) * into * 0.25
          if (into > THROWN) {
            p.fall(vx * 0.55 + b.vx * 0.3, vy * 0.55 + b.vy * 0.3)
            break
          }
        }
        // Rough ground shakes the suspension.
        if (p.offRoad) b.sagV += (Math.random() - 0.5) * Math.min(12, Math.abs(b.speed)) * dt * 9
        Object.assign(p, { heading: b.heading, speed: b.speed })
        if (p.riding) Object.assign(p, { x: b.x, y: b.y })
        if (Math.hypot(b.vx, b.vy) > 0.5) p.drift = Math.atan2(b.vy, b.vx) + (b.speed < 0 ? Math.PI : 0)
      } else {
        const wants = Math.hypot(ahead, side) > 0, running = wants && keys.has('ShiftLeft') && p.stamina > 0.02
        p.stamina = clamp(p.stamina + dt * (running ? (p.boost ? -0.03 : -0.1) : 0.12), 0, 1)
        p.speed = lerp(p.speed, wants && !p.down ? (running ? 6.8 : 2.6) : 0, 1 - Math.exp(-dt * 9))
        if (wants && !p.down) p.heading = turnTo(p.heading, p.yaw + Math.atan2(side, ahead), 1 - Math.exp(-dt * 11))
        const next = world.colliders.push(p.x + Math.cos(p.heading) * p.speed * dt, p.y + Math.sin(p.heading) * p.speed * dt, 0.32)
        p.x = next.x
        p.y = next.y
      }
      if (!p.down) {
        const vx = p.riding ? b.vx : Math.cos(p.heading) * p.speed, vy = p.riding ? b.vy : Math.sin(p.heading) * p.speed
        const hit = loose.strike(p.x, p.y, p.riding ? 0.42 : 0.28, vx, vy, p.riding ? MASS : 75)
        p.push(hit.dx, hit.dy)
        p.struck = hit.first
        p.loud = hit.loud
      }
      const x = clamp(p.x, ...LIMIT.x), y = clamp(p.y, ...LIMIT.y)
      if (x !== p.x || y !== p.y) Object.assign(b, { x, y, vx: 0, vy: 0 })
      Object.assign(p, { x, y })
      p.h = lerp(p.h, base, 1 - Math.exp(-dt * 14))
      if (!p.riding && (!p.down || p.down.fall.over)) {
        person.position.set(p.x, p.h, -p.y)
        person.rotation.set(0, p.heading, 0)
        walk(person, p.speed, dt)
        if (p.down) {
          p.down.rise(dt)
          if (p.down.done) p.down = null
        }
      }
      if (p.riding) {
        Object.assign(p.bike, { x: p.x, y: p.y, heading: p.heading })
        scooter.position.set(p.x, p.h + b.z + b.sag, -p.y)
        scooter.rotation.set(0, p.heading, b.pitch)
        scooter.steer.rotation.y = p.steer * 0.42 / (1 + Math.abs(p.speed) * 0.12)
        scooter.lean.rotation.x = -b.lean
        for (const wheel of scooter.wheels) wheel.rotation.z -= (p.speed * dt) / 0.224
        scooter.updateMatrixWorld(true)
        ahead3.set(Math.cos(p.heading), 0, -Math.sin(p.heading))
        const world3 = [...grips, ...feet].map((o, i) => o.getWorldPosition(spots[i]))
        ride(person, dt, world3.slice(0, 2), world3.slice(2), ahead3)
      } else {
        nose.set(1, 0, 0).applyQuaternion(crashed.q)
        Object.assign(p.bike, { x: crashed.p.x, y: -crashed.p.z, heading: Math.atan2(-nose.z, nose.x) })
        scooter.quaternion.copy(crashed.q)
        scooter.position.set(0, -HALF[1], 0).applyQuaternion(crashed.q).add(crashed.p)
        scooter.steer.rotation.y = 0.35
        scooter.lean.rotation.x = 0
      }
      return impact
    },
    light(night) {
      lamp.intensity = p.riding ? night * 260 : 0
      lamp.visible = night > 0.01
      beam.material.uniforms.strength.value = p.riding ? night * 0.05 : 0
      beam.visible = beam.material.uniforms.strength.value > 0.005
    },
    follow(dt) {
      if (p.riding && p.sinceLook > 1.1 && Math.abs(p.speed) > 1) {
        p.yaw = turnTo(p.yaw, p.speed > 0 ? p.drift : p.heading, 1 - Math.exp(-dt * 3))
        p.pitch = lerp(p.pitch, 0.2, 1 - Math.exp(-dt * 1.5))
      }
      const fast = clamp(Math.abs(p.speed) / TOP_SPEED, 0, 1)
      const distance = p.down ? 4.6 : p.riding ? 4.4 + fast * 1.6 : 3.5, eye = p.h + (p.down ? 0.9 : 1.5) + (p.riding ? b.z * 0.5 : 0), flat = Math.cos(p.pitch) * distance
      const cx = p.x - Math.cos(p.yaw) * flat, cy = p.y - Math.sin(p.yaw) * flat
      const free = Math.max(0.12, world.colliders.sight(p.x, p.y, cx, cy) - 0.08)
      camera.position.set(lerp(p.x, cx, free), Math.max(p.h + 0.35, eye + Math.sin(p.pitch) * distance * free), -lerp(p.y, cy, free))
      p.shake = Math.max(0, p.shake - dt * 2.4)
      const jolt = () => (Math.random() - 0.5) * p.shake * 0.35
      camera.position.add(new THREE.Vector3(jolt(), jolt(), jolt()))
      camera.lookAt(p.x + Math.cos(p.yaw) * 1.5, eye - Math.sin(p.pitch) * 0.6, -(p.y + Math.sin(p.yaw) * 1.5))
      if (p.riding) camera.rotateZ(b.lean * 0.13) // tips a little into bends
      const fov = p.riding ? 58 + fast * 14 : 56
      if (Math.abs(camera.fov - fov) > 0.05) {
        camera.fov = lerp(camera.fov, fov, 1 - Math.exp(-dt * 4))
        camera.updateProjectionMatrix()
      }
    },
  }
  return p
}

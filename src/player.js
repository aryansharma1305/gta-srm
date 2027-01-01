import * as THREE from 'three'
import { beamMaterial } from './effects.js'
import { createChase } from './chase.js'
import { moveOnFoot, newWalker } from './locomotion.js'
import { tumble } from './fall.js'
import { HERO, createPerson, ride, walk } from './people.js'
import { bounce, newBike, rideBike } from './physics.js'
import { addPack, createContacts } from './student.js'
import { createScooter } from './vehicles.js'

const { clamp, lerp } = THREE.MathUtils
const LIMIT = { x: [-1000, 2350], y: [-960, 2620] } // edge of the map data, metres
const TOP_SPEED = 23 // m/s, about 83 km/h
const MASS = 190, THROWN = 8.5 // kg with rider; m/s into something solid that throws the rider off
// Angles are map angles: 0 = east, anticlockwise.
export function createPlayer(scene, camera, world, loose) {
  const follow = createChase(camera, world.colliders, matchMedia('(prefers-reduced-motion: reduce)').matches)
  const person = createPerson(HERO), scooter = createScooter()
  const beam = new THREE.Mesh(new THREE.ConeGeometry(2.6, 14, 28, 1, true).translate(0, -7, 0).rotateZ(Math.PI / 2 - 0.05), beamMaterial('#ffe9bd'))
  beam.position.set(0.12, 0.98, 0)
  const lamp = new THREE.SpotLight('#ffe9c4', 0, 60, 0.42, 0.6, 1.4)
  lamp.position.set(0.2, 1, 0)
  lamp.target.position.set(12, -0.6, 0)
  scooter.steer.add(beam, lamp, lamp.target)
  scooter.lean.scale.setScalar(0.88) // real retro scooters are about 1.9 m long
  scene.add(person, scooter)
  addPack(person, 0, false)
  const contacts = createContacts(scene, world)
  const mark = (parent, ...at) => {
    const o = new THREE.Object3D()
    o.position.set(...at)
    parent.add(o)
    return o
  }
  // Left hand and foot first. Points are the wrist and ankle, just behind the grip and above the floor.
  const grips = [-0.32, 0.32].map(z => mark(scooter.steer, -0.2, 1.05, z)), feet = [-0.1, 0.1].map(z => mark(scooter.lean, 0.1, 0.46, z))
  const seat = mark(scooter.lean, -0.34, 0, 0), ahead3 = new THREE.Vector3(), spots = [0, 1, 2, 3].map(() => new THREE.Vector3())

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
    yaw: 0, pitch: 0.22, lamp, sinceLook: 9, shake: 0, person, scooter, bike: { x: 0, y: 0, heading: 0 }, motion: b, foot: newWalker(), offRoad: false, landed: 0, struck: [],
    look(dx, dy) {
      p.yaw -= dx * 0.0026
      p.pitch = clamp(p.pitch + dy * 0.0022, -0.12, 1.1)
      p.sinceLook = 0
    },
    place(x, y, heading = 0) {
      p.down = null
      p.foot = newWalker()
      if (p.riding) ({ x, y } = world.streets.fit(x, y, heading))
      Object.assign(p, { x, y, heading, drift: heading, yaw: heading, speed: 0, steer: 0, h: world.heightAt(x, y) })
      Object.assign(b, newBike(), { x, y, heading })
      if (p.riding) Object.assign(p.bike, { x, y, heading })
    },
    // Puts the scooter next to the player.
    callScooter(heading = p.heading) {
      const side = p.heading - Math.PI / 2
      const spot = world.streets.fit(p.x + Math.cos(side) * 1.52 + Math.cos(p.heading) * 0.7,
        p.y + Math.sin(side) * 1.52 + Math.sin(p.heading) * 0.7, heading)
      park(spot.x, spot.y, heading)
    },
    get canPark() { return Math.hypot(b.vx, b.vy) <= 1.6 && !b.air },
    mount() {
      if (p.down) return
      if (p.riding) {
        if (!p.canPark) return false
        p.foot = newWalker()
        const side = p.heading + Math.PI / 2, spot = world.colliders.push(p.x + Math.cos(side) * 0.9, p.y + Math.sin(side) * 0.9, 0.35)
        park(p.x, p.y, p.heading)
        Object.assign(p, { x: spot.x, y: spot.y, riding: false, speed: 0 })
        person.scale.setScalar(1)
        scene.add(person)
      } else if (Math.hypot(p.bike.x - p.x, p.bike.y - p.y) < 3.2) {
        const { heading } = p.bike
        const { x, y } = world.streets.fit(p.bike.x, p.bike.y, heading)
        Object.assign(p, { x, y, heading, yaw: heading, drift: heading, speed: 0, riding: true })
        Object.assign(b, newBike(), { x, y, heading })
        crashed.p.set(1e6, 0, 1e6)
        crashed.awake = false
        seat.add(person)
        person.position.set(0, 0.36, 0)
        person.rotation.set(0, 0, 0)
        person.scale.setScalar(1 / 0.88)
      }
    },
    // Sudden change of velocity from someone or something else, in m/s.
    push(dvx, dvy) {
      if (p.down) return
      if (p.riding) { b.vx += dvx; b.vy += dvy } else { p.foot.vx += dvx; p.foot.vy += dvy }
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
      p.foot = newWalker()
      const away = Math.atan2(vy, vx)
      p.down = tumble(person, new THREE.Vector3(vx, 1.8 + Math.min(3, speed * 0.16), -vy), new THREE.Vector3(-Math.sin(away), 0, -Math.cos(away)).multiplyScalar(Math.min(7, speed * 0.45)), physical)
      p.speed = 0
    },
    // Returns the force of any crash, 0 if none. Also fills p.landed and p.struck.
    update(dt, keys, wet) {
      const ahead = (keys.has('KeyW') || keys.has('ArrowUp')) - (keys.has('KeyS') || keys.has('ArrowDown'))
      const side = (keys.has('KeyA') || keys.has('ArrowLeft')) - (keys.has('KeyD') || keys.has('ArrowRight'))
      p.boost = Math.max(0, p.boost - dt)
      p.sinceLook += dt
      p.landed = 0
      p.struck = []
      p.throttle = 0
      p.foot.step = false
      p.loud = 0
      let impact = 0
      p.offRoad = world.clearance(p.x, p.y) > 0.3 && world.heightAt(p.x, p.y) < 0.3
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
        const road = {
          grip: p.offRoad ? lerp(0.95, 0.62, wet) : lerp(1.35, 0.82, wet), drag: p.offRoad ? 1.7 : 0,
          top: TOP_SPEED * (p.boost ? 1.15 : 1), bump: world.bumpAt,
        }
        for (let i = 0; i < steps; i++) {
          const oldX = b.x, oldY = b.y
          p.landed = Math.max(p.landed, rideBike(b, { gas: ahead, steer: side, handbrake }, road, dt / steps))
          const hit = world.streets.fit(b.x, b.y, b.heading, oldX, oldY)
          if (!hit.hit) continue
          b.x = hit.x
          b.y = hit.y
          const vx = b.vx, vy = b.vy
          const into = hit.kerb ? bounce(b, hit.nx, hit.ny, 0.035, 0.12) : bounce(b, hit.nx, hit.ny)
          if (hit.kerb) {
            // Glancing contact guides the nose parallel to the kerb. A head-on
            // hit still stops the bike and can throw the rider.
            const across = -Math.sin(b.heading) * hit.nx + Math.cos(b.heading) * hit.ny
            const toward = Math.cos(b.heading) * hit.nx + Math.sin(b.heading) * hit.ny
            b.heading -= across * toward * Math.min(0.35, 12 * dt / steps)
            b.leanV *= 0.82
          }
          b.speed = b.vx * Math.cos(b.heading) + b.vy * Math.sin(b.heading)
          impact = Math.max(impact, into)
          if (!hit.kerb && into > 2) b.yaw += (Math.random() - 0.5) * into * 0.25
          if (into > THROWN) {
            p.fall(vx * 0.55 + b.vx * 0.3, vy * 0.55 + b.vy * 0.3)
            break
          }
        }
        // Rough ground shakes the suspension.
        if (p.offRoad) b.sagV += (Math.random() - 0.5) * Math.min(12, Math.abs(b.speed)) * dt * 9
        if (p.riding) Object.assign(p, { x: b.x, y: b.y, heading: b.heading, speed: b.speed, throttle: b.throttle, steer: b.steer })
        if (Math.hypot(b.vx, b.vy) > 0.5) p.drift = Math.atan2(b.vy, b.vx) + (b.speed < 0 ? Math.PI : 0)
      } else if (!p.down) {
        moveOnFoot(p, { ahead, side, sprint: keys.has('ShiftLeft') || keys.has('ShiftRight') }, world.colliders, dt)
      }
      if (!p.down) {
        const vx = p.riding ? b.vx : p.foot.vx, vy = p.riding ? b.vy : p.foot.vy
        const hit = loose.strike(p.x, p.y, p.riding ? 0.42 : 0.28, vx, vy, p.riding ? MASS : 75)
        p.push(hit.dx, hit.dy)
        p.struck = hit.first
        p.loud = hit.loud
      }
      const x = clamp(p.x, ...LIMIT.x), y = clamp(p.y, ...LIMIT.y)
      if (x !== p.x || y !== p.y) Object.assign(b, { x, y, vx: 0, vy: 0 })
      Object.assign(p, { x, y })
      p.h = lerp(p.h, world.heightAt(x, y), 1 - Math.exp(-dt * 35))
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
        const fork = Math.abs(p.speed) < 2 ? p.steer * 0.5 : Math.atan(1.26 * b.yaw / p.speed)
        scooter.steer.rotation.y = clamp(fork, -0.51, 0.51)
        scooter.lean.rotation.x = -b.lean
        for (const [i, wheel] of scooter.wheels.entries()) {
          // Compensate suspension travel so the tyres stay planted under braking.
          const axle = i ? -0.72 : 0.72
          const drop = b.air ? 0 : b.bump - (i ? b.rear : b.front)
          wheel.position.y = 0.255 - (b.sag + drop) / 0.88 - axle * Math.sin(b.pitch)
          if (!i || !keys.has('Space')) wheel.rotation.z -= (p.speed * dt) / 0.224
        }
        scooter.updateMatrixWorld(true)
        ahead3.set(Math.cos(p.heading), 0, -Math.sin(p.heading))
        const world3 = [...grips, ...feet].map((o, i) => o.getWorldPosition(spots[i]))
        ride(person, dt, world3.slice(0, 2), world3.slice(2), ahead3, b.pitch, b.lean)
      } else {
        nose.set(1, 0, 0).applyQuaternion(crashed.q)
        Object.assign(p.bike, { x: crashed.p.x, y: -crashed.p.z, heading: Math.atan2(-nose.z, nose.x) })
        scooter.quaternion.copy(crashed.q)
        scooter.position.set(0, -HALF[1], 0).applyQuaternion(crashed.q).add(crashed.p)
        scooter.steer.rotation.y = 0.35
        scooter.lean.rotation.x = 0
      }
      contacts(p)
      return impact
    },
    light(night) {
      scooter.tail.emissiveIntensity = 0.3 + night * 2.4 + (p.riding ? b.brake * 5 : 0)
      lamp.intensity = p.riding ? night * 260 : 0
      lamp.visible = night > 0.01
      beam.material.uniforms.strength.value = p.riding ? night * 0.05 : 0
      beam.visible = beam.material.uniforms.strength.value > 0.005
    },
    follow(dt) { follow(p, dt) },
  }
  return p
}

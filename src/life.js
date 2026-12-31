import * as THREE from 'three'
import { GUARD, createPerson, randomDye, studentLook, walk, loiter } from './people.js'
import { addPack } from './student.js'
import { tumble } from './fall.js'
import { turnTo } from './locomotion.js'
import { TRAFFIC, isPaint, vehicleLayers } from './vehicles.js'

const COUNTS = { car: 16, auto: 11, bus: 4, bike: 18 }
const MASS = { bike: 190, auto: 480, car: 1250, bus: 9500 }, SWAY = { bike: 0.05, auto: 0.02, car: 0.011, bus: 0.008 } // kg; radians of lean per m/s² of cornering
const PEOPLE = 32, GUARDS = 6
const far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)

export function createLife(scene, world, loose) {
  const physical = { push: world.colliders.push, sight: world.colliders.sight, ground: world.heightAt }
  const { graph, signal } = world, random = Math.random
  const pick = list => list[Math.floor(random() * list.length)]

  const edgesNear = (player, min, max, accept) => {
    const out = []
    graph.forEach((n, from) => n.edges.forEach(edge => {
      if (edge.length < 4 || !accept(edge)) return
      const d = Math.hypot((n.x + graph[edge.to].x) / 2 - player.x, (n.y + graph[edge.to].y) / 2 - player.y)
      if (d < min || d > max) return
      const entry = { from, edge }
      out.push(entry)
      if (edge.trunk) out.push(...Array(8).fill(entry))
    }))
    return out
  }
  // Moves a thing along road edges and picks a new road at every junction.
  const advance = (thing, distance, accept) => {
    thing.s += distance
    while (thing.s > thing.edge.length) {
      thing.s -= thing.edge.length
      const from = thing.from, here = thing.edge.to
      const options = graph[here].edges.filter(accept), onward = options.filter(e => e.to !== from)
      if (!options.length) return false
      const same = onward.filter(e => e.trunk === thing.edge.trunk && e.kind === thing.edge.kind)
      thing.edge = pick(same.length && random() < 0.8 ? same : onward.length ? onward : options)
      thing.from = here
    }
    const a = graph[thing.from], b = graph[thing.edge.to], angle = Math.atan2(b.y - a.y, b.x - a.x)
    const offset = thing.offset(thing.edge) // metres to the left: traffic keeps left in India
    thing.aim = {
      x: a.x + Math.cos(angle) * thing.s - Math.sin(angle) * offset,
      y: a.y + Math.sin(angle) * thing.s + Math.cos(angle) * offset, angle,
    }
    return true
  }
  const appear = (thing, list, accept) => {
    if (!list.length) return false
    Object.assign(thing, pick(list), { s: 0, stuck: 0, kx: 0, ky: 0, kick: 0, loose: 0, roll: 0, rollV: 0, nod: 0, nodV: 0 })
    if (thing.fall) thing.fall = null
    if (!advance(thing, random() * thing.edge.length * 0.9, accept)) return false
    Object.assign(thing, thing.aim)
    return thing.ready = true
  }

  const drives = spec => e => !e.wrong && e.kind !== 'path' && (!spec.mainOnly || e.kind === 'main')
  const vehicles = Object.entries(COUNTS).flatMap(([type, count]) => {
    const spec = TRAFFIC[type]
    const meshes = vehicleLayers(type).map(({ geometry, material, slot = 0, slots = 1 }) => {
      const mesh = new THREE.InstancedMesh(geometry, material, Math.ceil(count / slots))
      mesh.userData = { slot, slots }
      mesh.castShadow = mesh.receiveShadow = true
      mesh.frustumCulled = false
      if (isPaint(material)) mesh.setColorAt(0, new THREE.Color())
      scene.add(mesh)
      return mesh
    })
    return Array.from({ length: count }, (_, i) => {
      const lane = random()
      return {
        type, spec, meshes, i, paint: new THREE.Color(pick(spec.colors)), matrix: new THREE.Matrix4(), accept: drives(spec), speed: 0, ready: false, cruise: spec.speed * (0.8 + random() * 0.4),
        offset: e => (e.oneway ? (lane - 0.5) * e.width * 0.55 : e.width * 0.24),
      }
    })
  })

  const pedestrian = (look, chases) => {
    const person = createPerson(look, chases ? undefined : randomDye(random))
    person.visible = false
    scene.add(person)
    const side = random() < 0.5 ? 1 : -1, gap = 0.9 + random()
    return { person, chases, speed: 1.1 + random() * 0.5, fall: null, ready: false, offset: e => side * (e.kind === 'path' ? 0.5 : e.width / 2 + gap) }
  }
  const strolls = e => !e.trunk
  const students = Array.from({ length: PEOPLE }, (_, i) => {
    const w = pedestrian(studentLook(random))
    addPack(w.person, i % 5 - 1, i % 4 !== 0)
    return w
  })
  const guards = Array.from({ length: GUARDS }, () => pedestrian(GUARD, true))
  const atCart = [
    ['Male_Adult_12', 0.3, -1.08, -1.5, -1],
    ['Female_Adult_14', -0.72, 1.37, 1.12, 1],
    ['Male_Adult_01', 0.52, 1.26, 2.15, 2],
  ].map(([look, x, z, heading, bag]) => {
    const person = createPerson(look)
    if (bag >= 0) addPack(person, bag)
    person.position.set(x, 0, z)
    person.rotation.y = heading
    world.cart.add(person)
    return person
  })
  const gate = world.at['Arch Gate']
  // Two of the guards are on duty at the Arch Gate.
  const posts = [[-9, 5], [-9, -6]].map(([dx, dy]) => ({ x: gate.x + dx, y: -gate.z + dy }))

  // Copies only the vehicles that can be seen, or can throw a shadow into view, to the graphics card.
  const layers = new Set(vehicles.flatMap(v => v.meshes))
  const draw = player => {
    for (const m of layers) m.count = 0
    const lx = Math.cos(player.yaw), ly = Math.sin(player.yaw)
    for (const v of vehicles) {
      if (!v.ready || (v.x - player.x) * lx + (v.y - player.y) * ly < -20) continue
      for (const m of v.meshes) {
        if (v.i % m.userData.slots !== m.userData.slot) continue
        m.setMatrixAt(m.count, v.matrix)
        if (m.instanceColor) m.setColorAt(m.count, v.paint)
        m.count++
      }
    }
    for (const m of layers) {
      m.instanceMatrix.needsUpdate = true
      if (m.instanceColor) m.instanceColor.needsUpdate = true
    }
  }

  const dummy = new THREE.Object3D()
  dummy.rotation.order = 'YZX'
  let clock = 0, roadsNear = [], walksNear = [], scan = 0
  let honk = 0
  const life = {
    horn() { honk = 1.4 },
    vehicles, students, guards, light: 'green',
    // Everything respawns around the player after fast travel.
    reset() {
      for (const thing of [...vehicles, ...students, ...guards]) thing.ready = false
      scan = 0
    },
    update(dt, player, stars, night, hour, passenger = false) {
      const events = []
      clock += dt
      honk = Math.max(0, honk - dt)
      const open = night < 0.8 && far(player, world.spots['Paari Hostel']) < 65
      for (const person of atCart) {
        person.visible = open
        if (open) loiter(person, 'idle', dt)
      }
      const phase = clock % 34
      life.light = phase < 16 ? 'green' : phase < 19 ? 'amber' : 'red'
      signal.show(life.light)
      if ((scan -= dt) <= 0) {
        scan = 1.5
        roadsNear = edgesNear(player, 50, 260, e => !e.wrong && e.kind !== 'path')
        walksNear = edgesNear(player, 14, 95, strolls)
      }

      for (const v of vehicles) {
        if (v.ready && (far(v, player) > 290 || v.stuck > 14 && far(v, player) > 55)) v.ready = false
        if (!v.ready) {
          const choices = v.spec.mainOnly ? roadsNear.filter(r => r.edge.kind === 'main') : roadsNear
          if (!appear(v, choices, v.accept) || far(v, player) < 35 || vehicles.some(o => o !== v && o.ready && far(o, v) < 9)) {
            v.ready = false
            continue
          }
          v.speed = v.cruise * 0.6
        }
        const ax = Math.cos(v.angle), ay = Math.sin(v.angle)
        let room = 60
        for (const o of vehicles) {
          if (o === v || !o.ready || v.stuck > 8) continue
          const dx = o.x - v.x, dy = o.y - v.y, ahead = dx * ax + dy * ay
          if (ahead < 0 || ahead > 40 || Math.abs(dy * ax - dx * ay) > 1.5) continue
          if (Math.cos(o.angle - v.angle) > 0.2) room = Math.min(room, ahead - (v.spec.length + o.spec.length) / 2 - 1.6)
        }
        const px = player.x - v.x, py = player.y - v.y, playerAhead = px * ax + py * ay
        if (playerAhead > 0 && playerAhead < 30 && Math.abs(py * ax - px * ay) < 1.7) {
          room = Math.min(room, playerAhead - v.spec.length / 2 - 2)
          if (room < 3 && random() < dt * 0.25) events.push({ type: 'horn' })
        }
        if (life.light !== 'green' && v.edge.trunk) {
          const dx = signal.x - v.x, dy = signal.y - v.y, ahead = dx * ax + dy * ay
          if (ahead > 5 && ahead < 45 && Math.abs(dy * ax - dx * ay) < 22) room = Math.min(room, ahead - 6 - v.spec.length / 2)
        }
        const bend = Math.abs(Math.atan2(Math.sin(v.aim.angle - v.angle), Math.cos(v.aim.angle - v.angle)))
        const target = Math.max(0, Math.min(v.cruise * (v.edge.trunk ? 1.15 : v.edge.kind === 'main' ? 0.9 : 0.55), room * 0.9)) / (1 + bend * 2)
        const was = v.speed, facing = v.angle
        v.speed += Math.max(-13 * dt, Math.min(3.2 * dt, target - v.speed))
        v.stuck = v.speed < 0.4 ? v.stuck + dt : 0
        if (!advance(v, v.speed * dt, v.accept)) v.ready = false
        // After a hit it slides freely for a moment, then steers back into its lane.
        v.loose = Math.max(0, v.loose - dt)
        const hold = 1 - Math.min(1, v.loose), ease = 1 - Math.exp(-dt * 7 * hold), knock = Math.hypot(v.kx, v.ky), brake = knock ? Math.max(0, 1 - (7 * dt) / knock) : 0
        v.x += (v.aim.x - v.x) * ease + v.kx * dt
        v.y += (v.aim.y - v.y) * ease + v.ky * dt
        v.kx *= brake
        v.ky *= brake
        v.angle = turnTo(v.angle, v.aim.angle, 1 - Math.exp(-dt * 5 * hold)) + v.kick * dt
        v.kick *= 1 - Math.min(1, dt * 3)
        if (v.speed > 1 && far(v, player) < 70) loose.strike(v.x + ax * (v.spec.length / 2 - 0.7), v.y + ay * (v.spec.length / 2 - 0.7), v.type === 'bike' ? 0.35 : v.type === 'bus' ? 1.2 : 0.8, v.speed * ax, v.speed * ay, MASS[v.type])
        // Bodies lean in bends and dip when braking.
        const bendV = Math.atan2(Math.sin(v.angle - facing), Math.cos(v.angle - facing)) / Math.max(dt, 1e-3), lean = bendV * v.speed * SWAY[v.type]
        v.rollV += ((Math.max(-0.4, Math.min(0.4, v.type === 'bike' ? -lean : lean)) - v.roll) * 60 - v.rollV * 8) * dt
        v.roll += v.rollV * dt
        v.nodV += (((v.speed - was) / Math.max(dt, 1e-3) * (v.type === 'bus' ? 0.002 : 0.0045) - v.nod) * 70 - v.nodV * 8) * dt
        v.nod += v.nodV * dt
        dummy.position.set(v.x, world.heightAt(v.x, v.y), -v.y)
        dummy.rotation.set(v.roll, v.angle, v.nod)
        dummy.updateMatrix()
        v.matrix.copy(dummy.matrix)

        // Bump the player off the vehicle's long axis.
        const half = Math.max(0, v.spec.length / 2 - 0.8), t = Math.max(-half, Math.min(half, px * ax + py * ay))
        const gx = px - ax * t, gy = py - ay * t, gap = Math.hypot(gx, gy), reach = (v.type === 'bike' ? 0.45 : v.type === 'bus' ? 1.3 : 0.9) + 0.45
        if (!passenger && gap < reach && gap > 0.001) {
          const nx = gx / gap, ny = gy / gap
          const pvx = player.riding ? player.motion.vx : player.foot.vx, pvy = player.riding ? player.motion.vy : player.foot.vy
          const closing = (v.speed * ax + v.kx - pvx) * nx + (v.speed * ay + v.ky - pvy) * ny
          if (!player.down) {
            player.x += nx * (reach - gap)
            player.y += ny * (reach - gap)
            if (player.riding) Object.assign(player.motion, { x: player.x, y: player.y })
          }
          if (closing > 0.3 && !player.down) {
            // Both sides get the same push; the lighter one moves more.
            const mine = player.riding ? 190 : 75, push = (closing * 1.25) / (1 / mine + 1 / MASS[v.type])
            if (closing > 2) events.push({ type: 'crash', force: closing })
            if (closing > (player.riding ? 9 : 4)) player.fall(pvx * 0.6 + (nx * push) / mine * 0.8, pvy * 0.6 + (ny * push) / mine * 0.8)
            else player.push((nx * push) / mine, (ny * push) / mine)
            v.kx -= (nx * push) / MASS[v.type]
            v.ky -= (ny * push) / MASS[v.type]
            v.kick += Math.max(-2, Math.min(2, (ax * ny - ay * nx) * -t * push / MASS[v.type] * 0.5))
            v.rollV += Math.max(-3, Math.min(3, (ax * ny - ay * nx) * push / MASS[v.type]))
            v.loose = Math.min(1.6, closing * 0.15)
            v.speed *= Math.max(0.1, 1 - (push / MASS[v.type]) / Math.max(1, v.speed))
          }
        }
      }
      draw(player)

      const show = (w, speed) => {
        if (w.fall && !w.fall.fall.over) {
          w.fall.step(dt)
          w.x = w.fall.pelvis.x
          w.y = -w.fall.pelvis.z
          w.person.visible = true
          if (w.fall.resting) {
            w.fall.settle()
            w.fall.fall.over = true
          }
          return
        }
        w.person.visible = far(w, player) < 130
        const near = far(w, player) < 45
        if (near !== w.near) {
          w.near = near
          w.person.traverse(o => { o.castShadow = near })
        }
        w.person.position.set(w.x, world.heightAt(w.x, w.y), -w.y)
        w.person.rotation.set(0, w.angle, 0)
        if (w.person.visible) walk(w.person, speed, dt, w.fall || far(w, player) <= 40 ? 1 : 3)
        if (w.fall) {
          w.fall.rise(dt)
          if (w.fall.done) w.fall = null
        }
      }
      const rush = (hour >= 8 && hour < 9.5) || (hour >= 16 && hour < 17.5)
      const active = night > 0.8 ? 12 : rush ? PEOPLE : 24
      students.forEach((w, i) => {
        if (i >= active) return void (w.person.visible = w.ready = false)
        if (w.ready && far(w, player) > 125) w.ready = false
        if (!w.ready && w.fall) w.fall = null
        // Friends leave class in pairs, side by side on the same section of pavement.
        if (!w.ready) {
          const friend = i % 4 === 1 && students[i - 1]
          if (friend?.ready && !friend.fall && far(friend, player) > 12) {
            const side = Math.sign(friend.offset(friend.edge))
            Object.assign(w, { from: friend.from, edge: friend.edge, s: Math.max(0, friend.s - 0.38),
              speed: friend.speed, offset: e => friend.offset(e) + side * 0.78 })
            if (advance(w, 0, strolls)) Object.assign(w, w.aim, { ready: true })
          } else if (!appear(w, walksNear, strolls) || far(w, player) < 10) {
            return void (w.ready = w.person.visible = false)
          }
        }
        const gap = far(w, player)
        const pace = rush && i % 6 === 2 ? 3.15 : w.speed
        if (!w.fall) {
          if (!advance(w, pace * dt, strolls)) return void (w.ready = false)
          const ease = 1 - Math.exp(-dt * 4)
          w.x += (w.aim.x - w.x) * ease
          w.y += (w.aim.y - w.y) * ease
          w.angle = turnTo(w.angle, w.aim.angle, 1 - Math.exp(-dt * 6))
          // A horn gives pedestrians time to step aside before the bike arrives.
          const dx = w.x - player.x, dy = w.y - player.y
          const ahead = dx * Math.cos(player.heading) + dy * Math.sin(player.heading)
          const lateral = -dx * Math.sin(player.heading) + dy * Math.cos(player.heading)
          if (honk && player.riding && ahead > 0 && ahead < 16 && Math.abs(lateral) < 2.4) {
            const shift = (lateral < 0 ? -1 : 1) * dt * 3.4
            w.x -= Math.sin(player.heading) * shift
            w.y += Math.cos(player.heading) * shift
            w.angle = turnTo(w.angle, Math.atan2(-dy, -dx), 1 - Math.exp(-dt * 5))
          }
          // Hop out of the way of a scooter.
          if (player.riding && gap > 0 && gap < 5 && player.speed > 3) {
            w.x += ((w.x - player.x) / gap) * dt * 3.4
            w.y += ((w.y - player.y) / gap) * dt * 3.4
          }
          const free = world.colliders.push(w.x, w.y, 0.3)
          w.x = free.x
          w.y = free.y
          if (gap < 0.95 && player.riding && player.speed > 4) {
            const { vx, vy } = player.motion
            w.fall = tumble(w.person, new THREE.Vector3(vx * 0.75, 1.6 + player.speed * 0.12, -vy * 0.75), new THREE.Vector3(vy, 0, vx).multiplyScalar(0.3), physical)
            events.push({ type: 'student', force: player.speed })
            player.push(vx * -0.28, vy * -0.28)
          }
        }
        show(w, w.fall ? 0 : pace)
      })

      const chasing = Math.min(GUARDS, stars * 2)
      let closest = Infinity
      guards.forEach((w, i) => {
        if (i < chasing) {
          if (!w.ready || far(w, player) > 110) {
            if (!appear(w, walksNear.filter(({ from }) => far(graph[from], player) > 30 && (graph[from].x - player.x) * Math.cos(player.heading) + (graph[from].y - player.y) * Math.sin(player.heading) < 0), strolls)) return
            if (far(w, player) < 28) return void (w.ready = false) // never out of thin air next to you
          }
          const gap = far(w, player), wanted = Math.atan2(player.y - w.y, player.x - w.x)
          w.angle = turnTo(w.angle, wanted, 1 - Math.exp(-dt * 6))
          const pace = 5.4 + stars * 0.35
          const next = world.colliders.push(w.x + Math.cos(w.angle) * pace * dt, w.y + Math.sin(w.angle) * pace * dt, 0.32)
          w.x = next.x
          w.y = next.y
          closest = Math.min(closest, gap)
          if (gap < 1.3 && player.speed < 7 && !player.down) events.push({ type: 'caught' })
          show(w, pace)
        } else if (posts[i] && far(posts[i], player) < 130) {
          Object.assign(w, posts[i], { ready: false, angle: Math.atan2(player.y - posts[i].y, player.x - posts[i].x) })
          show(w, 0)
          if (player.riding && player.speed > 13 && far(w, player) < 14) events.push({ type: 'speeding' })
        } else {
          w.ready = false
          w.person.visible = false
        }
      })
      life.closestGuard = closest
      return events
    },
  }
  return life
}

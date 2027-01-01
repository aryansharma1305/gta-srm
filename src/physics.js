// Physics without rendering: scooter handling, loose objects and falling people.
// The scooter uses map metres (x east, y north). Objects and people use scene space (x, up, z = -north).
import { Matrix4, Quaternion, Vector3 } from 'three'

const G = 9.81
const clamp = (v, low, high) => Math.max(low, Math.min(high, v))
const spring = (value, speed, target, stiffness, damping, dt) => {
  speed += ((target - value) * stiffness - speed * damping) * dt
  return [value + speed * dt, speed]
}

export const newBike = () => ({ x: 0, y: 0, vx: 0, vy: 0, heading: 0, yaw: 0, lean: 0, leanV: 0, pitch: 0, pitchV: 0, sag: 0, sagV: 0, z: 0, vz: 0, bump: 0, slip: 0, speed: 0, air: 0, throttle: 0, brake: 0, steer: 0, stopping: false, launch: 0, front: 0, rear: 0 })

// One short step (keep dt under 1/60). gas and steer run -1 to 1; steer is positive to the left.
// road: { grip, drag, top, bump(x, y) } where bump is the height of speed breakers. Returns the landing speed, 0 if none.
export function rideBike(b, { gas, steer, handbrake }, { grip, drag, top, bump }, dt) {
  const hold = grip * G, flying = b.air > 0
  let u = b.vx * Math.cos(b.heading) + b.vy * Math.sin(b.heading), push = 0
  // A new press from rest walks the bike backwards. Holding the brake never selects reverse.
  b.stopping = gas < 0 && (b.stopping || u > 0.08)
  b.throttle += ((handbrake ? 0 : Math.max(0, gas)) - b.throttle) * (1 - Math.exp(-dt * (gas > 0 ? 8 : 22)))
  b.brake += ((b.stopping || handbrake ? 1 : 0) - b.brake) * (1 - Math.exp(-dt * 18))
  b.steer += (steer - b.steer) * (1 - Math.exp(-dt * (steer ? 9 : 13)))
  if (!flying) {
    const resist = force => -Math.sign(u) * Math.min(Math.abs(u) / dt, force + drag)
    if (handbrake) push = resist(hold * 0.52)
    else if (b.stopping) push = resist(Math.min(8.5, hold * 0.78) * b.brake)
    else if (gas < 0) push = clamp((-2 - u) / dt, -3 + drag, 3)
    else if (gas > 0) {
      // Short clutch take-up, then a broad torque band with less pull near top speed.
      const drive = 5.2 * (1 - (Math.max(0, u) / top) ** 2) - drag
      push = u < 0 ? hold * 0.78 : b.throttle * drive
      if (u > top) push = resist(1.5)
    } else push = resist(0.72 + u * u * 0.005)
    // Steering lock at walking pace, limited by tyre grip at speed.
    const speed = Math.abs(u)
    const curvature = Math.tan(0.56 * b.steer) / 1.26
    const maxYaw = Math.min(1.58, hold * 0.79 / Math.max(speed, 1))
    const turn = clamp(u * curvature, -maxYaw * Math.abs(b.steer), maxYaw * Math.abs(b.steer)) * (handbrake ? 2.15 : 1)
    b.yaw += (turn - b.yaw) * (1 - Math.exp(-dt * 10))
  }
  b.heading += b.yaw * dt
  const c = Math.cos(b.heading), s = Math.sin(b.heading)
  u = b.vx * c + b.vy * s
  let side = -b.vx * s + b.vy * c
  b.slip = flying ? 0 : Math.abs(side)
  if (!flying) {
    // Braking and cornering share the same grip, so braking hard in a bend slides.
    const left = Math.sqrt(Math.max(hold * hold - push * push, (hold * 0.3) ** 2)) * (handbrake ? 0.34 : 1)
    side -= clamp(side, -left * dt, left * dt)
    const next = u + push * dt
    u = (handbrake || b.stopping || gas === 0) && next * u <= 0 ? 0 : next
  }
  b.vx = u * c - side * s
  b.vy = u * s + side * c
  b.x += b.vx * dt
  b.y += b.vy * dt
  b.speed = u

  // Speed breakers throw the scooter up; gravity brings it back.
  const before = b.bump
  let landing = 0
  // Sample each axle at its contact patch. The fork rises before the rear wheel.
  b.front = bump(b.x + c * 0.63, b.y + s * 0.63)
  b.rear = bump(b.x - c * 0.63, b.y - s * 0.63)
  b.bump = Math.max(b.front, b.rear)
  // Keep the strongest upward input during compression. At the crest the
  // suspension releases it. A fixed height tolerance made launch depend on fps.
  const rise = (b.bump - before) / dt
  if (!flying && rise > 0) b.launch = Math.max(b.launch, clamp((rise - 1.5) * 0.9, 0, 2.65))
  if (!flying && rise <= 0 && b.launch > 0.35) {
    b.vz = b.launch
    b.launch = 0
  }
  if (flying || b.vz > 0) {
    b.z += b.vz * dt - G * dt * dt / 2
    b.vz -= G * dt
    b.air += dt
    if (b.z <= b.bump) {
      if (b.air > 0.05) landing = Math.max(0, rise * 0.4 - b.vz)
      b.air = b.vz = 0
    }
  }
  if (!b.air) {
    b.z = b.bump
    if (!b.bump) b.launch = 0
    b.sagV -= landing * 0.55 + Math.max(0, rise) * dt * 6
  }
  // A handbrake slide rotates the chassis without generating equal tyre force.
  // Bank only under supported lateral load and stand up as the bike stops.
  const load = clamp(b.yaw * u, -hold, hold) * Math.min(1, Math.abs(u) / 5)
  const roll = flying ? b.lean : 0.355 * Math.tanh(load / 7.6) / (1 + b.slip * 0.16)
  ;[b.lean, b.leanV] = spring(b.lean, b.leanV, roll, 142, 22, dt)
  ;[b.pitch, b.pitchV] = spring(b.pitch, b.pitchV, flying ? -0.025 : push * 0.007 + (b.front - b.rear) / 1.26, 130, 13, dt)
  ;[b.sag, b.sagV] = spring(b.sag, b.sagV, 0, 210, 12, dt)
  b.sag = clamp(b.sag, -0.13, 0.08)
  return landing
}

// Bounces a velocity off a surface with outward normal n. Returns how hard it went in.
export function bounce(b, nx, ny, spring = 0.25, scrape = 0.25) {
  const into = -(b.vx * nx + b.vy * ny)
  if (into <= 0) return 0
  b.vx += nx * into * (1 + spring)
  b.vy += ny * into * (1 + spring)
  const along = -b.vx * ny + b.vy * nx, loss = Math.sign(along) * Math.min(Math.abs(along), into * scrape)
  b.vx += ny * loss
  b.vy -= nx * loss
  return into
}

const r = new Vector3(), at = new Vector3(), j = new Vector3(), t = new Vector3(), turnBack = new Quaternion(), turn = new Quaternion()

// Boxes that rest, get hit, tumble and fall asleep again.
export function createBodies({ push, ground }) {
  const list = []
  // Turning response of a box to an angular push, in scene space.
  const spun = (b, v) => v.applyQuaternion(turnBack.copy(b.q).invert()).multiply(b.ease).applyQuaternion(b.q)
  const hitAt = (b, arm, impulse) => {
    b.v.addScaledVector(impulse, 1 / b.mass)
    b.w.add(spun(b, t.crossVectors(arm, impulse)))
  }
  const corners = [-1, 1].flatMap(x => [-1, 1].flatMap(y => [-1, 1].map(z => new Vector3(x, y, z))))
  const move = (b, dt) => {
    b.v.y -= G * dt
    b.p.addScaledVector(b.v, dt)
    const speed = b.w.length()
    if (speed > 1e-4) b.q.premultiply(turn.setFromAxisAngle(t.copy(b.w).divideScalar(speed), speed * dt)).normalize()
    const floor = ground(b.p.x, -b.p.z)
    let deep = 0
    for (const c of corners) {
      r.copy(c).multiply(b.half).applyQuaternion(b.q)
      const under = floor - (b.p.y + r.y)
      if (under <= 0) continue
      deep = Math.max(deep, under)
      at.crossVectors(b.w, r).add(b.v)
      if (at.y >= 0) continue
      const give = 1 / b.mass + t.crossVectors(spun(b, t.set(-r.z, 0, r.x)), r).y
      const up = (-at.y * (at.y < -1 ? 1.25 : 1)) / give / 1.6
      // Friction: enough to stop the corner, at most 0.6 of the load on it.
      const slide = Math.hypot(at.x, at.z), rub = Math.min(slide * b.mass * 0.3, up * 0.6) / (slide || 1)
      hitAt(b, r, j.set(-at.x * rub, up, -at.z * rub))
    }
    b.p.y += deep
    b.v.multiplyScalar(1 - 0.15 * dt)
    b.w.multiplyScalar(1 - (deep ? 2.2 : 0.2) * dt)
    const clear = push(b.p.x, -b.p.z, b.r, b.kind)
    if (clear.hit) {
      b.p.x = clear.x
      b.p.z = -clear.y
      const into = -(b.v.x * clear.nx - b.v.z * clear.ny)
      if (into > 0) {
        b.v.x += clear.nx * into * 1.35
        b.v.z -= clear.ny * into * 1.35
      }
    }
    b.still = b.v.lengthSq() < 0.05 && b.w.lengthSq() < 0.15 ? b.still + dt : 0
    if (b.still > 0.35) {
      b.awake = false
      b.v.set(0, 0, 0)
      b.w.set(0, 0, 0)
    }
  }
  const bodies = {
    list,
    // half = half sizes in metres; kind and home are for the caller.
    add({ x, y, angle = 0, half, mass, kind, up = 0 }) {
      const [a, b, c] = half, round = k => 3 / (mass * k)
      const body = {
        kind, mass, half: new Vector3(a, b, c), r: Math.max(a, c), ease: new Vector3(round(b * b + c * c), round(a * a + c * c), round(a * a + b * b)),
        p: new Vector3(x, ground(x, y) + b + up, -y), q: new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), angle),
        v: new Vector3(), w: new Vector3(), still: 0, awake: up > 0, touched: false,
      }
      body.home = { p: body.p.clone(), q: body.q.clone() }
      list.push(body)
      return body
    },
    reset(b) {
      b.p.copy(b.home.p)
      b.q.copy(b.home.q)
      b.v.set(0, 0, 0)
      b.w.set(0, 0, 0)
      Object.assign(b, { awake: false, touched: false, still: 0 })
    },
    wake(b) { b.awake = true; b.still = 0 },
    // A moving circle (scooter, car, walker) shoves whatever it overlaps. Returns [touched bodies, dvx, dvy] for the striker.
    strike(x, y, radius, vx, vy, mass, skip) {
      const hits = []
      let dx = 0, dy = 0
      for (const b of list) {
        const ox = b.p.x - x, oy = -b.p.z - y, reach = radius + b.r
        if (Math.abs(ox) > reach || Math.abs(oy) > reach || b === skip || b.p.y > 1.6) continue
        const gap = Math.hypot(ox, oy)
        if (gap >= reach) continue
        const nx = gap ? ox / gap : 1, ny = gap ? oy / gap : 0, closing = (vx - b.v.x) * nx + (vy + b.v.z) * ny
        b.p.x += nx * (reach - gap) * 0.6
        b.p.z -= ny * (reach - gap) * 0.6
        bodies.wake(b)
        if (closing <= 0.05) continue
        const size = (closing * 1.3) / (1 / b.mass + 1 / mass)
        r.set(-nx * b.r, Math.min(0, 0.35 - b.half.y) - b.half.y * 0.25, ny * b.r)
        hitAt(b, r, j.set(nx * size, size * Math.min(0.32, closing * 0.03), -ny * size))
        b.w.clampLength(0, 14)
        dx -= (nx * size) / mass
        dy -= (ny * size) / mass
        hits.push({ body: b, closing })
      }
      return [hits, dx, dy]
    },
    step(dt) {
      const steps = Math.ceil(dt * 120)
      for (const b of list) if (b.awake) for (let i = 0; i < steps && b.awake; i++) move(b, dt / steps)
      // Moving objects knock their neighbours over.
      for (const a of list) {
        if (!a.awake || a.v.lengthSq() < 0.3) continue
        for (const b of list) {
          if (a === b || Math.abs(a.p.x - b.p.x) > 2 || Math.abs(a.p.z - b.p.z) > 2) continue
          t.subVectors(b.p, a.p)
          const gap = t.length(), reach = (a.r + b.r) * 0.95
          if (gap >= reach || gap < 1e-4) continue
          t.divideScalar(gap)
          const closing = j.subVectors(a.v, b.v).dot(t)
          if (closing <= 0) continue
          const size = (closing * 1.2) / (1 / a.mass + 1 / b.mass)
          a.v.addScaledVector(t, -size / a.mass)
          b.v.addScaledVector(t, size / b.mass)
          b.w.x += t.z * closing * 0.8
          b.w.z -= t.x * closing * 0.8
          bodies.wake(b)
        }
      }
    },
  }
  return bodies
}

export const JOINTS = ['Pelvis', 'Head', 'L_UpperArm', 'R_UpperArm', 'L_Forearm', 'R_Forearm', 'L_Hand', 'R_Hand', 'L_Thigh', 'R_Thigh', 'L_Calf', 'R_Calf', 'L_Foot', 'R_Foot']
const LINKS = [
  ['L_UpperArm', 'L_Forearm'], ['L_Forearm', 'L_Hand'], ['R_UpperArm', 'R_Forearm'], ['R_Forearm', 'R_Hand'],
  ['L_Thigh', 'L_Calf'], ['L_Calf', 'L_Foot'], ['R_Thigh', 'R_Calf'], ['R_Calf', 'R_Foot'],
  // Stiff trunk: shoulders, hips and head hold each other.
  ['L_UpperArm', 'R_UpperArm'], ['L_Thigh', 'R_Thigh'], ['L_UpperArm', 'L_Thigh'], ['R_UpperArm', 'R_Thigh'], ['L_UpperArm', 'R_Thigh'], ['R_UpperArm', 'L_Thigh'],
  ['Pelvis', 'L_Thigh'], ['Pelvis', 'R_Thigh'], ['Pelvis', 'L_UpperArm'], ['Pelvis', 'R_UpperArm'], ['Head', 'L_UpperArm'], ['Head', 'R_UpperArm'], ['Head', 'Pelvis'],
]
const THICK = { Pelvis: 0.13, Head: 0.12, L_UpperArm: 0.12, R_UpperArm: 0.12, L_Thigh: 0.11, R_Thigh: 0.11 }

// A person as linked points. joints: name -> scene position. velocity and spin set them flying.
export function createFall(joints, velocity, spin, { push, ground, sight = () => 1 }) {
  const points = Object.fromEntries(JOINTS.map(n => [n, { now: joints[n].clone(), old: new Vector3(), thick: THICK[n] ?? 0.05 }]))
  const hub = points.Pelvis.now.clone(), links = LINKS.map(([a, b]) => [points[a], points[b], joints[a].distanceTo(joints[b])])
  // Knees and elbows never fold flat.
  const folds = ['L', 'R'].flatMap(s => [[`${s}_Thigh`, `${s}_Calf`, `${s}_Foot`], [`${s}_UpperArm`, `${s}_Forearm`, `${s}_Hand`]])
    .map(([a, b, c]) => [points[a], points[c], (joints[a].distanceTo(joints[b]) + joints[b].distanceTo(joints[c])) * 0.55])
  const STEP = 1 / 90
  for (const p of Object.values(points)) {
    const speed = velocity.clone().add(new Vector3().crossVectors(spin, p.now.clone().sub(hub)))
    p.old.copy(p.now).addScaledVector(speed, -STEP)
  }
  const pull = (a, b, length) => {
    t.subVectors(b.now, a.now)
    const gap = t.length() || 1e-6
    t.multiplyScalar((gap - length) / gap / 2)
    a.now.add(t)
    b.now.sub(t)
  }
  let owed = 0
  const fall = {
    points, time: 0, speed: velocity.length(),
    step(dt) {
      fall.time += dt
      for (owed += Math.min(dt, 0.05); owed >= STEP; owed -= STEP) {
        fall.speed = 0
        for (const p of Object.values(points)) {
          at.subVectors(p.now, p.old).multiplyScalar(0.997).clampLength(0, 25 * STEP)
          fall.speed = Math.max(fall.speed, at.length() / STEP)
          p.old.copy(p.now)
          p.now.add(at)
          p.now.y -= G * STEP * STEP
        }
        for (let i = 0; i < 7; i++) {
          for (const [a, b, length] of links) pull(a, b, length)
          for (const [a, b, least] of folds) if (a.now.distanceTo(b.now) < least) pull(a, b, least)
          const floor = ground(points.Pelvis.now.x, -points.Pelvis.now.z)
          for (const p of Object.values(points)) {
            if (p.now.y < floor + p.thick) {
              p.now.y = floor + p.thick
              if (!i) { // ground friction, once per step
                p.old.x += (p.now.x - p.old.x) * 0.075
                p.old.z += (p.now.z - p.old.z) * 0.075
                p.old.y = p.now.y + Math.max(0, p.old.y - p.now.y) * -0.2
              }
            }
          }
        }
        // The hips never cross a wall, and no limb reaches through one.
        const hips = points.Pelvis
        for (const p of Object.values(points)) {
          const from = p === hips ? hips.old : hips.now, free = sight(from.x, -from.z, p.now.x, -p.now.z)
          if (free < 1) {
            p.now.x = from.x + (p.now.x - from.x) * free * 0.8
            p.now.z = from.z + (p.now.z - from.z) * free * 0.8
            p.old.lerp(p.now, 0.7)
          }
          const clear = push(p.now.x, -p.now.z, p === hips ? 0.16 : p.thick)
          if (!clear.hit) continue
          p.now.x = clear.x
          p.now.z = -clear.y
          p.old.lerp(p.now, 0.5)
        }
      }
      return fall
    },
  }
  return fall
}

// Which way the trunk faces: a rotation built from hips and shoulders.
const across = new Vector3(), upward = new Vector3(), front = new Vector3(), basis = new Matrix4()
export function trunkTurn(get, out = new Quaternion()) {
  across.subVectors(get('L_UpperArm'), get('R_UpperArm')).normalize()
  upward.addVectors(get('L_UpperArm'), get('R_UpperArm')).multiplyScalar(0.5).sub(get('Pelvis')).normalize()
  front.crossVectors(across, upward).normalize()
  across.crossVectors(upward, front).normalize()
  return out.setFromRotationMatrix(basis.makeBasis(across, upward, front))
}

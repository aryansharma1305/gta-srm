import { turnTo } from './locomotion.js'

// Routes wrap around joined blocks, with a small second lane for friends.
// Every proposed step is checked against the rendered paving and obstacles.
export function createFootpaths(streets, colliders, random = Math.random) {
  const cells = new Map()
  const key = (x, y) => Math.floor(x / 50) * 4096 + Math.floor(y / 50)
  for (const line of streets.data.loops) {
    const segments = []
    let length = 0
    for (let i = 1; i < line.length; i++) {
      const [x, y] = line[i - 1], [a, b] = line[i], size = Math.hypot(a - x, b - y)
      if (!size) continue
      const edge = { x, y, dx: (a - x) / size, dy: (b - y) / size, from: length, size }
      segments.push(edge)
      length += size
    }
    const loop = { segments, length }
    for (const e of segments) {
      for (let d = 0; d < e.size; d += 6) {
        const x = e.x + e.dx * d, y = e.y + e.dy * d
        const id = key(x, y)
        if (!cells.has(id)) cells.set(id, [])
        cells.get(id).push({ x, y, loop, distance: e.from + d })
      }
    }
  }
  const clear = (x, y) => streets.onWalk(x, y) && !colliders.push(x, y, 0.34).hit
  const position = (loop, distance, lane) => {
    const { segments, length } = loop
    const d = (distance % length + length) % length
    let lo = 0, hi = segments.length
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1
      if (segments[mid].from <= d) lo = mid
      else hi = mid
    }
    const e = segments[lo]
    return { x: e.x + e.dx * (d - e.from) - lane * e.dy, y: e.y + e.dy * (d - e.from) + lane * e.dx,
      angle: Math.atan2(e.dy, e.dx) }
  }
  function nearby(p, min, max) {
    const points = []
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
      for (const at of cells.get(key(p.x + i * 50, p.y + j * 50)) ?? []) {
        const gap = Math.hypot(at.x - p.x, at.y - p.y)
        if (gap >= min && gap <= max) points.push(at)
      }
    }
    return points
  }
  function spawn(w, points, crowd, friend) {
    if (!points.length) return false
    for (let i = 0; i < 7; i++) {
      const pair = !i && friend
      const at = pair || points[Math.floor(random() * points.length)]
      const dir = pair ? friend.dir : (random() < 0.5 ? 1 : -1)
      const lane = pair ? -friend.lane : dir * 0.39
      const distance = at.distance + (pair ? -dir * 0.32 : random() * 4)
      const p = position(at.loop, distance, lane)
      if (!clear(p.x, p.y) || crowd.some(other => other.ready && Math.hypot(other.x - p.x, other.y - p.y) < 0.71)) continue
      Object.assign(w, p, { distance, loop: at.loop, lane, preferredLane: lane, dir, ready: true, wait: 0, angle: p.angle + (dir < 0 ? Math.PI : 0) })
      if (pair) w.speed = friend.speed
      return true
    }
    return false
  }
  function advance(w, pace, dt, player, honk) {
    if ((w.wait -= dt) > 0) return 0
    const distance = w.distance + w.dir * pace * dt
    const centre = position(w.loop, distance, 0)
    const dx = player.x - w.x, dy = player.y - w.y
    const alerted = player.riding && honk && dx * dx + dy * dy < 90
    const target = alerted ? -0.63 : w.preferredLane
    for (const side of [target, 0, -0.64, 0.64]) {
      const lane = w.lane + Math.max(-dt, Math.min(dt, side - w.lane))
      const p = position(w.loop, distance, lane)
      const next = (x, end) => x + (end - x) * (1 - Math.exp(-dt * 14))
      const x = next(w.x, p.x), y = next(w.y, p.y)
      if (!clear(x, y)) continue
      const angle = alerted ? Math.atan2(dy, dx) : centre.angle + (w.dir < 0 ? Math.PI : 0)
      Object.assign(w, { x, y, distance, lane, angle: turnTo(w.angle, angle, 1 - Math.exp(-dt * 8)) })
      return pace
    }
    // An occupied shopfront or parked vehicle ends this stretch of pavement.
    // Pause, turn around and retrace the approach instead of cutting over grass.
    w.dir *= -1
    w.preferredLane *= -1
    w.wait = 0.4 + random() * 1.2
    return 0
  }
  return { nearby, spawn, advance }
}

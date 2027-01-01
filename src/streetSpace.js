// All polygons are in map metres. Even/odd inclusion preserves islands (e.g.
// both roundabouts), while a local grid makes wheel contact cheap at 120 Hz.
export function region(rings) {
  const rows = new Map(), grid = new Map(), all = []
  const cell = n => Math.floor(n / 16)
  const add = (map, key, s) => {
    if (!map.has(key)) map.set(key, [])
    map.get(key).push(s)
  }
  for (const points of rings) for (let i = 1; i < points.length; i++) {
    const [x, y] = points[i - 1], [u, v] = points[i]
    if (x === u && y === v) continue
    const segment = { x, y, u, v, dx: u - x, dy: v - y, length2: (u - x) ** 2 + (v - y) ** 2 }
    all.push(segment)
    for (let j = cell(Math.min(y, v)); j <= cell(Math.max(y, v)); j++) add(rows, j, segment)
    for (let j = cell(Math.min(y, v) - 4); j <= cell(Math.max(y, v) + 4); j++) {
      for (let k = cell(Math.min(x, u) - 4); k <= cell(Math.max(x, u) + 4); k++) add(grid, j * 4096 + k, segment)
    }
  }
  function contains(x, y) {
    let inside = false
    for (const s of rows.get(cell(y)) ?? []) {
      if ((s.y > y) !== (s.v > y) && x < s.x + s.dx * (y - s.y) / s.dy) inside = !inside
    }
    return inside
  }
  function boundary(x, y, global = false) {
    const edges = global ? all : grid.get(cell(y) * 4096 + cell(x))
    let distance = Infinity, edge, a, b
    for (const s of edges ?? []) {
      const t = Math.min(1, Math.max(0, ((x - s.x) * s.dx + (y - s.y) * s.dy) / s.length2))
      const px = s.x + t * s.dx, py = s.y + t * s.dy
      const d = (px - x) ** 2 + (py - y) ** 2
      if (d < distance) { distance = d; edge = s; a = px; b = py }
    }
    return { distance: Math.sqrt(distance), edge, a, b }
  }
  return { contains, boundary }
}

export function streetSpace(data, colliders) {
  const lane = region(data.edges), paving = region(data.walk.flat())
  const onRoad = lane.contains
  // When exactly on an edge, the clockwise exterior has tarmac on its right.
  function constrain(x, y, radius) {
    const inside = onRoad(x, y)
    let edge = lane.boundary(x, y)
    if (inside && edge.distance >= radius) return { x, y, hit: false }
    if (edge.distance > 4) edge = lane.boundary(x, y, true)
    const { distance, a, b, edge: s } = edge
    const direction = inside ? 1 : -1
    const nx = distance > 1e-7 ? direction * (x - a) / distance : s.dy / Math.sqrt(s.length2)
    const ny = distance > 1e-7 ? direction * (y - b) / distance : -s.dx / Math.sqrt(s.length2)
    return { x: a + nx * (radius + 0.001), y: b + ny * (radius + 0.001), hit: true, kerb: true, nx, ny }
  }
  // Fit a short capsule around both contact patches, including when reversing.
  function fit(x, y, heading, oldX, oldY) {
    const travel = oldX === undefined ? Infinity : Math.hypot(x - oldX, y - oldY)
    const c = Math.cos(heading), s = Math.sin(heading)
    let hit
    for (let i = 0; i < 3; i++) {
      let changed = false
      for (const d of [0, 0.61, -0.61]) {
        const px = x + c * d, py = y + s * d
        const obstacle = colliders.push(px, py, d ? 0.29 : 0.43)
        const edge = constrain(obstacle.x, obstacle.y, d ? 0.31 : 0.43)
        if (!edge.hit && !obstacle.hit) continue
        hit = edge.hit ? edge : obstacle
        x += edge.x - px
        y += edge.y - py
        changed = true
      }
      if (!changed) break
    }
    if (!hit) return { x, y, hit: false }
    if (Number.isFinite(travel)) {
      // Rounding a sharp kerb can overcorrect both wheels in succession.
      // Collision resolution must never give the rider extra forward travel.
      const moved = Math.hypot(x - oldX, y - oldY)
      if (moved > travel + 0.008) {
        const scale = (travel + 0.008) / moved
        x = oldX + (x - oldX) * scale
        y = oldY + (y - oldY) * scale
      }
      if (!onRoad(x, y) || !onRoad(x + c * 0.61, y + s * 0.61) || !onRoad(x - c * 0.61, y - s * 0.61)) {
        x = oldX
        y = oldY
      }
    }
    return { ...hit, x, y }
  }
  return { onRoad, onWalk: paving.contains, fit, constrain, data }
}

// Road maths in flat map metres: x = east, y = north. No rendering here.

// Edge points and running distance for a strip that follows the line, with mitred corners.
export function ribbon(line, width) {
  const points = line.filter((p, i) => !i || p[0] !== line[i - 1][0] || p[1] !== line[i - 1][1])
  const direction = (a, b) => {
    const length = Math.hypot(b[0] - a[0], b[1] - a[1])
    return [(b[0] - a[0]) / length, (b[1] - a[1]) / length]
  }
  let distance = 0
  return points.length < 2 ? [] : points.map((p, i) => {
    const before = i ? direction(points[i - 1], p) : direction(p, points[1])
    const after = i < points.length - 1 ? direction(p, points[i + 1]) : before
    const nx = -(before[1] + after[1]), ny = before[0] + after[0]
    const length = Math.hypot(nx, ny) || 1
    // Sharp corners would shoot the mitre far out, so cap it.
    const cos = Math.max(0.5, (nx * -before[1] + ny * before[0]) / length)
    const ox = ((nx / length) * width) / 2 / cos, oy = ((ny / length) * width) / 2 / cos
    if (i) distance += Math.hypot(p[0] - points[i - 1][0], p[1] - points[i - 1][1])
    return { left: [p[0] + ox, p[1] + oy], right: [p[0] - ox, p[1] - oy], distance }
  })
}

// Points every `spacing` metres, `offset` metres to the left of the line (negative = right).
export function along(line, spacing, offset) {
  const out = []
  let next = spacing / 2
  for (let i = 1; i < line.length; i++) {
    const [x1, y1] = line[i - 1], [x2, y2] = line[i]
    const length = Math.hypot(x2 - x1, y2 - y1)
    if (!length) continue
    const dx = (x2 - x1) / length, dy = (y2 - y1) / length
    for (; next < length; next += spacing) {
      out.push({ x: x1 + dx * next - dy * offset, y: y1 + dy * next + dx * offset, angle: Math.atan2(dy, dx) })
    }
    next -= length
  }
  return out
}

const CELL = 50, REACH = 20

// Returns clearance(x, y): metres to the nearest road edge, negative on a road, Infinity beyond REACH.
export function roadIndex(roads) {
  const cells = new Map()
  for (const { line, width, height = 0 } of roads) {
    for (let i = 1; i < line.length; i++) {
      const segment = [...line[i - 1], ...line[i], width / 2, height]
      const [x1, y1, x2, y2] = segment
      const cell = v => Math.floor(v / CELL)
      for (let cx = cell(Math.min(x1, x2) - REACH); cx <= cell(Math.max(x1, x2) + REACH); cx++) {
        for (let cy = cell(Math.min(y1, y2) - REACH); cy <= cell(Math.max(y1, y2) + REACH); cy++) {
          const key = `${cx},${cy}`
          if (!cells.has(key)) cells.set(key, [])
          cells.get(key).push(segment)
        }
      }
    }
  }
  const sample = (x, y, elevation) => {
    let best = elevation ? 0 : Infinity
    for (const [x1, y1, x2, y2, half, height] of cells.get(`${Math.floor(x / CELL)},${Math.floor(y / CELL)}`) ?? []) {
      const dx = x2 - x1, dy = y2 - y1
      const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy || 1)))
      const gap = Math.hypot(x - x1 - t * dx, y - y1 - t * dy) - half
      best = elevation ? Math.max(best, height * Math.max(0, Math.min(1, 1 - gap / 0.55))) : Math.min(best, gap)
    }
    return best
  }
  const clearance = (x, y) => sample(x, y, false)
  clearance.heightAt = (x, y) => sample(x, y, true)
  return clearance
}

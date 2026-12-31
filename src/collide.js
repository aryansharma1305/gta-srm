// Flat collision world: wall segments and round posts, x = east, y = north, metres.
const CELL = 20

export function createColliders() {
  const cells = new Map()
  const file = (x1, y1, x2, y2, item) => {
    const cell = v => Math.floor(v / CELL)
    for (let cx = cell(Math.min(x1, x2)); cx <= cell(Math.max(x1, x2)); cx++) {
      for (let cy = cell(Math.min(y1, y2)); cy <= cell(Math.max(y1, y2)); cy++) {
        const key = `${cx},${cy}`
        if (!cells.has(key)) cells.set(key, [])
        cells.get(key).push(item)
      }
    }
  }
  const near = (x1, y1, x2, y2) => {
    const found = new Set()
    for (let cx = Math.floor(Math.min(x1, x2) / CELL); cx <= Math.floor(Math.max(x1, x2) / CELL); cx++) {
      for (let cy = Math.floor(Math.min(y1, y2) / CELL); cy <= Math.floor(Math.max(y1, y2) / CELL); cy++) {
        for (const item of cells.get(`${cx},${cy}`) ?? []) found.add(item)
      }
    }
    return found
  }

  const world = {
    // tall walls also stop the camera
    wall(x1, y1, x2, y2, tall = true) {
      file(x1, y1, x2, y2, { x1, y1, x2, y2, r: 0, tall })
    },
    outline(points, tall) {
      points.forEach(([x, y], i) => {
        const [nx, ny] = points[(i + 1) % points.length]
        if (x !== nx || y !== ny) world.wall(x, y, nx, ny, tall)
      })
    },
    post(x, y, r) {
      file(x - r, y - r, x + r, y + r, { x1: x, y1: y, x2: x, y2: y, r, tall: false })
    },
    // Moves a circle out of anything it overlaps. nx, ny is the last push direction.
    push(x, y, radius) {
      let hit = false, nx = 0, ny = 0
      for (let pass = 0; pass < 3; pass++) {
        let moved = false
        for (const s of near(x - radius - 1, y - radius - 1, x + radius + 1, y + radius + 1)) {
          const dx = s.x2 - s.x1, dy = s.y2 - s.y1
          const t = Math.max(0, Math.min(1, ((x - s.x1) * dx + (y - s.y1) * dy) / (dx * dx + dy * dy || 1)))
          const px = x - s.x1 - t * dx, py = y - s.y1 - t * dy
          const distance = Math.hypot(px, py), gap = radius + s.r - distance
          if (gap <= 1e-6) continue
          nx = distance ? px / distance : 1
          ny = distance ? py / distance : 0
          x += nx * gap
          y += ny * gap
          hit = moved = true
        }
        if (!moved) break
      }
      return { x, y, hit, nx, ny }
    },
    // How far along the line the first tall wall is, 0 to 1. 1 = clear view.
    sight(x1, y1, x2, y2) {
      let best = 1
      const rx = x2 - x1, ry = y2 - y1
      for (const s of near(x1, y1, x2, y2)) {
        if (!s.tall) continue
        const sx = s.x2 - s.x1, sy = s.y2 - s.y1
        const cross = rx * sy - ry * sx
        if (!cross) continue
        const t = ((s.x1 - x1) * sy - (s.y1 - y1) * sx) / cross
        const u = ((s.x1 - x1) * ry - (s.y1 - y1) * rx) / cross
        if (t >= 0 && t < best && u >= 0 && u <= 1) best = t
      }
      return best
    },
  }
  return world
}

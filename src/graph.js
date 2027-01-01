// Road network for traffic, pedestrians and GPS. Roads that share a point are connected.
export function buildGraph(roads) {
  const nodes = [], ids = new Map()
  const node = ([x, y]) => {
    const key = `${x.toFixed(2)},${y.toFixed(2)}`
    if (!ids.has(key)) {
      ids.set(key, nodes.length)
      nodes.push({ x, y, edges: [] })
    }
    return ids.get(key)
  }
  for (const { line, width, kind, oneway, trunk } of roads) {
    for (let i = 1; i < line.length; i++) {
      const a = node(line[i - 1]), b = node(line[i])
      if (a === b) continue
      const length = Math.hypot(nodes[b].x - nodes[a].x, nodes[b].y - nodes[a].y)
      const shared = { length, width, kind, oneway: !!oneway, trunk: !!trunk }
      nodes[a].edges.push({ ...shared, to: b, wrong: false })
      nodes[b].edges.push({ ...shared, to: a, wrong: !!oneway })
    }
  }
  return nodes
}

export function nearest(nodes, x, y, accept = () => true) {
  let best = -1, distance = Infinity
  nodes.forEach((n, i) => {
    const d = Math.hypot(n.x - x, n.y - y)
    if (d < distance && accept(n)) {
      best = i
      distance = d
    }
  })
  return best
}

// Shortest way between two nodes as [x, y] points. Pedestrians may walk either way.
export function route(nodes, from, to, driving = false) {
  const cost = new Map([[from, 0]]), previous = new Map(), heap = [[0, from]]
  const swap = (a, b) => ([heap[a], heap[b]] = [heap[b], heap[a]])
  while (heap.length) {
    const [distance, current] = heap[0]
    const last = heap.pop()
    if (heap.length) {
      heap[0] = last
      for (let i = 0; ;) {
        let least = i
        for (const c of [2 * i + 1, 2 * i + 2]) if (c < heap.length && heap[c][0] < heap[least][0]) least = c
        if (least === i) break
        swap(i, least)
        i = least
      }
    }
    if (current === to) break
    if (distance > cost.get(current)) continue
    for (const { to: next, length, wrong } of nodes[current].edges) {
      if (driving && wrong) continue
      const total = distance + length
      if (total >= (cost.get(next) ?? Infinity)) continue
      cost.set(next, total)
      previous.set(next, current)
      heap.push([total, next])
      for (let i = heap.length - 1; i && heap[i][0] < heap[(i - 1) >> 1][0]; i = (i - 1) >> 1) swap(i, (i - 1) >> 1)
    }
  }
  if (!cost.has(to)) return []
  const path = []
  for (let n = to; n !== undefined; n = previous.get(n)) path.unshift([nodes[n].x, nodes[n].y])
  return path
}

// A long stretch of road may have no OSM node for hundreds of metres.
// Connect a temporary start and finish to the actual segments under them.
export function directions(graph, from, to, driving = true) {
  function project(point) {
    let best = Infinity, match
    graph.forEach((a, i) => {
      for (const edge of a.edges) {
        if (edge.wrong || (!edge.oneway && edge.to < i)) continue
        const b = graph[edge.to], dx = b.x - a.x, dy = b.y - a.y
        const t = Math.min(1, Math.max(0, ((point.x - a.x) * dx + (point.y - a.y) * dy) / edge.length ** 2))
        const x = a.x + t * dx, y = a.y + t * dy
        const d = (point.x - x) ** 2 + (point.y - y) ** 2
        if (d < best) {
          best = d
          match = { x, y, i, j: edge.to, t, length: edge.length, one: driving && edge.oneway, edges: [] }
        }
      }
    })
    return match
  }
  const a = project(from), b = project(to)
  if (!a || !b) return []
  const start = graph.length, end = start + 1, nodes = [...graph, a, b]
  if (a.i === b.i && a.j === b.j && (!a.one || b.t >= a.t)) return [[a.x, a.y], [b.x, b.y]]
  a.edges.push({ to: a.j, length: (1 - a.t) * a.length })
  if (!a.one || a.t === 0) a.edges.push({ to: a.i, length: a.t * a.length })
  function exit(i, length) {
    nodes[i] = { ...nodes[i], edges: [...nodes[i].edges, { to: end, length }] }
  }
  exit(b.i, b.t * b.length)
  if (!b.one || b.t === 1) exit(b.j, (1 - b.t) * b.length)
  const points = route(nodes, start, end, driving)
  return points.length || !driving ? points : directions(graph, from, to, false)
}

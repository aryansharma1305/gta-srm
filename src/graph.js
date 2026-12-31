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

// Shortest way between two nodes as [x, y] points. Ignores one-way rules, like students do.
export function route(nodes, from, to) {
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
    for (const { to: next, length } of nodes[current].edges) {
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

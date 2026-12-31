// Test driver, loaded by hand from the browser console: (await import('/src/bot.dev.js')).run('chai')
import { nearest, route } from './graph.js'
import { lessons } from './study.js'
import { MISSIONS } from './missions.js'

const wrap = a => Math.atan2(Math.sin(a), Math.cos(a))
export async function run(id, limit = 900) {
  const g = window.__game, { player: p, world, missions: m, keys, life } = g, graph = world.graph
  const mission = MISSIONS.find(x => x.id === id), dt = 1 / 30, log = []
  m.active = null
  m.done.delete(id)
  g.stars = 0
  g.travel(mission.start)
  g.act()
  const choices = () => [...document.querySelectorAll('#campus-panel[open] div button')]
  choices().find(b => b.textContent.includes(mission.title))?.click()
  let falls = 0, hops = 0, t = 0, wedged = 0, way = [], goal = '', fallen = false, back = 0
  while (m.active && t < limit) {
    if (m.inClass) {
      for (const [, , answer] of lessons[id]) choices()[answer].click()
      choices()[0].click()
      break
    }
    const goalStep = m.active.steps[m.step], cone = goalStep.knock && g.loose.cones().filter(c => !c.touched).reduce((a, c) => (Math.hypot(c.p.x - p.x, c.p.z + p.y) < Math.hypot(a.p.x - p.x, a.p.z + p.y) ? c : a))
    const end = cone ? { x: cone.p.x, y: -cone.p.z } : goalStep.to ? world.spots[goalStep.to] : g.cash >= 200 ? g.spray : world.spots['Estancia Apartments'], to = `${end.x},${end.y}`
    if (p.down) { falls += !fallen; fallen = true; keys.clear(); g.step(dt, t); t += dt; continue }
    fallen = false
    const distance = Math.hypot(end.x - p.x, end.y - p.y)
    if (goalStep.foot || (goalStep.park && distance < goalStep.radius - 1 && Math.abs(p.speed) < 1.5)) {
      keys.clear()
      if (p.riding) p.mount()
      if (goalStep.foot) {
        p.yaw = Math.atan2(end.y - p.y, end.x - p.x)
        keys.add('KeyW')
        keys.add('ShiftLeft')
      }
      g.step(dt, t)
      t += dt
      continue
    }
    if (!p.riding) { p.callScooter(); p.mount() }
    if (goalStep.escape && Math.hypot(end.x - p.x, end.y - p.y) < 4) g.act()
    const plan = () => { way = [...route(graph, nearest(graph, p.x, p.y, n => n.edges.length), nearest(graph, end.x, end.y, n => n.edges.length)), [end.x, end.y]] }
    if (goal !== to) { goal = to; plan() }
    let best = [1e9, 0, 0]
    way.slice(1).forEach(([bx, by], i) => {
      const [ax, ay] = way[i], L = (bx - ax) ** 2 + (by - ay) ** 2 || 1, u = Math.max(0, Math.min(1, ((p.x - ax) * (bx - ax) + (p.y - ay) * (by - ay)) / L))
      const d = Math.hypot(p.x - ax - u * (bx - ax), p.y - ay - u * (by - ay))
      if (d < best[0]) best = [d, i, u]
    })
    if (best[0] > 12) { plan(); best = [0, 0, 0] }
    // Pulls out to the right past slow traffic when nothing comes the other way.
    const fx = Math.cos(p.heading), fy = Math.sin(p.heading), seen = life.vehicles.filter(o => o.ready).map(o => [(o.x - p.x) * fx + (o.y - p.y) * fy, -(o.x - p.x) * fy + (o.y - p.y) * fx, Math.cos(o.angle - p.heading), o.speed])
    const pass = seen.some(([d, s, c, v]) => c > 0.5 && d > -4 && d < 22 && s > -0.5 && s < 3.5 && v < 11) && !seen.some(([d, , c]) => c < -0.5 && d > 0 && d < 55)
    // Point `ahead` metres down the route, kept to the left lane.
    const at = ahead => {
      for (let i = best[1], u = best[2]; i < way.length - 1; i++, u = 0) {
        const [ax, ay] = way[i], [bx, by] = way[i + 1], L = Math.hypot(bx - ax, by - ay), rest = L * (1 - u)
        if (rest > ahead) {
          const v = u + ahead / L, a = Math.atan2(by - ay, bx - ax), lane = Math.hypot(end.x - p.x, end.y - p.y) < 25 ? 0 : pass ? -1.6 : 1.2
          return [ax + (bx - ax) * v - Math.sin(a) * lane, ay + (by - ay) * v + Math.cos(a) * lane]
        }
        ahead -= rest
      }
      return way.at(-1)
    }
    const error = ([x, y]) => wrap(Math.atan2(y - p.y, x - p.x) - p.heading)
    const close = cone && Math.hypot(end.x - p.x, end.y - p.y) < 22 && error([end.x, end.y])
    // Too close and beside it: drive off first, then come back straight.
    if (close && Math.abs(close) > 0.5 && Math.hypot(end.x - p.x, end.y - p.y) < 6) back = 2.5
    back -= dt
    const e = back > 0 ? 0 : close || error(at(4 + p.speed * 0.45)), bend = Math.max(...[8, 16, 26, 38].filter(d => d < 10 + p.speed * 1.7).map(d => Math.abs(error(at(d)))))
    let want = bend > 0.9 ? 4.5 : bend > 0.45 ? 7.5 : bend > 0.2 ? 11 : 17, dodge = 0
    if (back > 0) want = 4
    else if (close && Math.abs(close) > 0.6) want = 3.5
    if (m.active.fragile) for (const q of world.breakers) if (Math.hypot(q.x - p.x, q.y - p.y) < 4 + p.speed * 0.9) want = Math.min(want, 6)
    if (cone && Math.hypot(end.x - p.x, end.y - p.y) < 12) want = Math.min(want, 7)
    const hx = Math.cos(p.heading), hy = Math.sin(p.heading)
    for (const o of [...life.vehicles, ...life.students]) {
      if (!o.ready) continue
      const ahead = (o.x - p.x) * hx + (o.y - p.y) * hy, side = -(o.x - p.x) * hy + (o.y - p.y) * hx
      if (ahead > 0 && ahead < 9 + p.speed * 1.1 && Math.abs(side) < 1.4) { want = Math.min(want, Math.max(3, ahead * 0.5)); dodge = side > 0 ? -1 : 1 }
    }
    keys.clear()
    if (goalStep.park) want = Math.min(want, Math.sqrt(10 * Math.max(0, distance - 5)))
    if (p.speed < want) keys.add('KeyW')
    else if (p.speed > want + 1) keys.add('KeyS')
    const s = e + dodge * 0.15
    if (Math.abs(s) > 0.05) keys.add(s > 0 ? 'KeyA' : 'KeyD')
    wedged = Math.abs(p.speed) < 0.6 ? wedged + dt : 0
    if (wedged > 3) { log.push([Math.round(t), Math.round(p.x), Math.round(p.y), Math.round(best[0])]); g.press.KeyT(); wedged = 0; plan() }
    g.step(dt, t)
    hops += p.landed > 0.8
    t += dt
  }
  keys.clear()
  return { id, won: m.done.has(id), seconds: Math.round(t), left: Math.round(m.left), spills: m.bumps, count: m.count, falls, hops, unstuck: log }
}

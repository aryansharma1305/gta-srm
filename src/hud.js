import { directions } from './graph.js'

const $ = id => document.getElementById(id)
const SCALE = 0.6 // map pixels per metre
const VIEW = { x: -1070, y: 2700, width: 3470, height: 3720 } // north-west corner and size, metres

export function createHud(world) {
  const map = document.createElement('canvas')
  map.width = VIEW.width * SCALE
  map.height = VIEW.height * SCALE
  const px = x => (x - VIEW.x) * SCALE, py = y => (VIEW.y - y) * SCALE
  const pen = map.getContext('2d')
  const trace = (ctx, line) => line.forEach(([x, y], i) => (i ? ctx.lineTo(px(x), py(y)) : ctx.moveTo(px(x), py(y))))
  const fill = (shapes, color) => {
    pen.fillStyle = color
    for (const shape of shapes) {
      pen.beginPath()
      trace(pen, shape)
      pen.fill()
    }
  }
  pen.fillStyle = '#2b3129'
  pen.fillRect(0, 0, map.width, map.height)
  fill(world.shapes.parks, '#3f5a35')
  fill(world.shapes.water, '#2f5f7c')
  pen.lineCap = pen.lineJoin = 'round'
  for (const kind of ['path', 'minor', 'main']) for (const road of world.roads.filter(r => r.kind === kind)) {
    pen.strokeStyle = { path: '#5d6259', minor: '#9a9d98', main: '#e3dfd2' }[kind]
    pen.lineWidth = Math.max(1, road.width * SCALE * 0.9)
    pen.beginPath()
    trace(pen, road.line)
    pen.stroke()
  }
  fill(world.shapes.buildings, '#59605c')

  const run = document.querySelector('[data-hold]')
  const call = document.querySelector('[data-press=KeyG]')
  const mount = document.querySelector('[data-press=KeyF]')
  const mini = $('map').getContext('2d'), size = $('map').width
  let previousTarget, wasRiding, lastX, lastY, way = [], metres = 0, sinceRoute = 9, bannerTimer, noteTimer, place
  const STAR = '<svg viewBox="0 0 24 24"><path d="m12 2 3 6.6 7.2.8-5.4 4.8 1.6 7.1L12 17.6l-6.4 3.7 1.6-7.1L1.8 9.4l7.2-.8z"/></svg>'
  $('stars').innerHTML = STAR.repeat(3)
  const put = (element, text) => { if (element.textContent !== text) element.textContent = text }
  const hud = {
    // Refresh more often while riding so the route follows tight corners.
    drawMap(dt, player, target, dots) {
      if (wasRiding !== player.riding || previousTarget?.x !== target?.x || previousTarget?.y !== target?.y) sinceRoute = 9
      // Fast travel can keep the same job while moving to another road.
      if (Math.hypot(lastX - player.x, lastY - player.y) > 5) sinceRoute = 9
      lastX = player.x
      lastY = player.y
      previousTarget = target
      wasRiding = player.riding
      if (target && (sinceRoute += dt) > (player.riding ? 0.45 : 1)) {
        sinceRoute = 0
        const g = player.riding ? world.driving : world.graph
        way = directions(g, player, target, player.riding)
        if (!way.length || (!player.riding && Math.hypot(target.x - player.x, target.y - player.y) < 35)) way = [[player.x, player.y]]
        way.push([target.x, target.y])
        metres = way.reduce((sum, [x, y], i) =>
          i ? sum + Math.hypot(x - way[i - 1][0], y - way[i - 1][1]) : sum, 0)
      }
      if (!target) { way = []; sinceRoute = 9 }
      const zoom = player.riding ? 1.2 : 1.8
      mini.save()
      mini.fillStyle = '#2b3129'
      mini.fillRect(0, 0, size, size)
      mini.translate(size / 2, size * 0.62)
      mini.rotate(player.yaw - Math.PI / 2)
      mini.scale(zoom / SCALE, zoom / SCALE)
      mini.translate(-px(player.x), -py(player.y))
      mini.drawImage(map, 0, 0)
      if (way.length) {
        mini.strokeStyle = '#ff4fc3'
        mini.lineWidth = (7 * SCALE) / zoom
        mini.beginPath()
        mini.moveTo(px(player.x), py(player.y))
        for (const [x, y] of way) mini.lineTo(px(x), py(y))
        mini.stroke()
        // Space the direction marks by road distance across short segments,
        // so the entry and exit of a roundabout are easy to distinguish.
        if (player.riding) {
          mini.strokeStyle = '#fff6ed'
          mini.lineWidth = 2.7 * SCALE / zoom
          mini.lineCap = 'round'
          let next = 22
          for (let i = 1, covered = 0; i < way.length && next < 155; i++) {
            const [x, y] = way[i - 1], dx = way[i][0] - x, dy = way[i][1] - y
            const size = Math.hypot(dx, dy)
            for (; next < covered + size; next += 32) {
              const t = (next - covered) / size
              mini.save()
              mini.translate(px(x + t * dx), py(y + t * dy))
              mini.rotate(Math.atan2(-dy, dx))
              mini.beginPath()
              mini.moveTo(-2.1, -1.8)
              mini.lineTo(0, 0)
              mini.lineTo(-2.1, 1.8)
              mini.stroke()
              mini.restore()
            }
            covered += size
          }
        }
      }
      mini.restore()
      const c = Math.cos(player.yaw - Math.PI / 2), s = Math.sin(player.yaw - Math.PI / 2)
      for (const { x, y, color, letter, keep } of dots) {
        const dx = (x - player.x) * zoom, dy = -(y - player.y) * zoom
        let mx = size / 2 + dx * c - dy * s, my = size * 0.62 + dx * s + dy * c
        if (keep) {
          const centre = size / 2
          const ratio = Math.max(1, Math.hypot(mx - centre, my - centre) / (centre - 21))
          mx = centre + (mx - centre) / ratio
          my = centre + (my - centre) / ratio
        }
        if (mx < 0 || my < 0 || mx > size || my > size) continue
        mini.fillStyle = color
        mini.beginPath()
        mini.arc(mx, my, letter ? 16 : 9, 0, 7)
        mini.fill()
        if (!letter) continue
        mini.fillStyle = '#111'
        mini.font = '800 21px system-ui'
        mini.textAlign = 'center'
        mini.fillText(letter, mx, my + 7)
      }
      // The player always sits in the same spot; the arrow shows which way they face.
      mini.save()
      mini.translate(size / 2, size * 0.62)
      mini.rotate(player.yaw - player.heading)
      mini.fillStyle = '#fff'
      mini.strokeStyle = '#111'
      mini.beginPath()
      mini.moveTo(0, -15); mini.lineTo(11, 12); mini.lineTo(0, 6); mini.lineTo(-11, 12)
      mini.closePath()
      mini.fill()
      mini.stroke()
      mini.restore()
    },
    stats({ hour, weather, cash, stars, player, mission, away, next }) {
      const minutes = String(Math.floor((hour % 1) * 60)).padStart(2, '0')
      put($('clock'), `${String(Math.floor(hour)).padStart(2, '0')}:${minutes} · ${weather}`)
      put($('cash'), `₹${cash}`)
      ;[...$('stars').children].forEach((star, i) => star.classList.toggle('on', i < stars))
      $('stars').setAttribute('aria-label', `Security alert: ${stars} of 3`)
      const kmh = Math.round(Math.abs(player.speed) * 3.6)
      put(run, player.riding ? 'Brake' : 'Run')
      put(mount, player.riding ? 'Get off' : 'Ride')
      call.hidden = player.riding
      $('dial').hidden = !player.riding
      $('dial').classList.toggle('boost', player.boost > 0)
      put($('speed').firstElementChild, (player.speed < -0.25 ? 'R ' : '') + kmh)
      $('needle').style.strokeDasharray = `${Math.min(75, (kmh / 100) * 75)} 100`
      put($('next'), mission.active?.steps[mission.step].to?.replace('Tech Park entrance', 'Entrance') || (away < 6 ? 'You’re here' : next))
      if (player.riding && away > 12 && way.length) away = metres
      put($('away'), !(away > 12) ? '' : away > 950 ? `${(away / 1000).toFixed(1)} km` : `${Math.round(away / 10) * 10} m`)
      $('stamina').value = player.stamina
      const active = mission.active, goal = $('goal')
      goal.hidden = !active
      if (!active) return
      const left = Math.ceil(mission.left), [title, line, time] = goal.children
      put(title, active.timed ? `LAP   ${mission.elapsed.toFixed(1)} s    ·    ${mission.step + 1}/${active.steps.length}` : active.title)
      put(line, active.steps[mission.step].text + (active.fragile && (mission.step || active.loaded) ? ` · spills ${mission.bumps} of ${active.fragile}` : '') + (active.steps[mission.step].knock ? ` · ${mission.count} down` : ''))
      put(time, `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`)
      goal.classList.toggle('late', left <= 15)
    },
    // key is shown as a key cap, as in "E start mission".
    prompt(key, text) {
      if ($('prompt').dataset.now === key + text) return
      $('prompt').dataset.now = key + text
      $('prompt').replaceChildren(...(text ? [Object.assign(document.createElement('kbd'), { textContent: key }), text] : []))
    },
    jobs(missions, done, bestLap) {
      put($('passed'), missions.filter(m => done.has(m.id)).length + ' / ' + missions.length)
      $('jobs').replaceChildren(...missions.map((m, i) => {
        const row = document.createElement('li'), ticked = done.has(m.id)
        row.className = ticked ? 'done' : ''
        const badge = Object.assign(document.createElement('i'), { textContent: ticked ? '✓' : i + 1 }), text = document.createElement('div')
        text.append(Object.assign(document.createElement('b'), { textContent: m.title }), Object.assign(document.createElement('span'), { textContent: `Starts at ${m.start}` }))
        row.append(badge, text, Object.assign(document.createElement('output'), { textContent: m.timed && bestLap ? bestLap.toFixed(1) + ' s' : ticked ? 'Passed' : `₹${m.reward}` }))
        return row
      }))
    },
    note(text, seconds = 5) {
      $('note').textContent = text
      clearTimeout(noteTimer)
      noteTimer = setTimeout(() => ($('note').textContent = ''), seconds * 1000)
    },
    banner(title, line, tone) {
      $('banner').className = `on ${tone}`
      $('banner').querySelector('strong').textContent = title
      $('banner').querySelector('span').textContent = line
      clearTimeout(bannerTimer)
      bannerTimer = setTimeout(() => ($('banner').className = ''), 4500)
    },
    place(name) {
      if (name === place) return
      place = name
      $('place').textContent = name ?? ''
      $('place').classList.remove('on')
      void $('place').offsetWidth // restarts the fade
      if (name) $('place').classList.add('on')
    },
  }
  return hud
}

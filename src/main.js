import { createAuto } from './autoRide.js'
import { createCampusUI } from './campusUI.js'
import * as THREE from 'three'
import { earthMaterial, loadAssets, roomGlow } from './assets.js'
import { createAudio } from './audio.js'
import { beamMaterial, createEffects, createWetRoads } from './effects.js'
import { SWITCHES, createJuice } from './juice.js'
import { nearest, route } from './graph.js'
import { signMesh } from './landmarks.js'
import { glowing } from './batch.js'
import { createHud } from './hud.js'
import { createLife } from './life.js'
import { MISSIONS, createMissions } from './missions.js'
import { scatter } from './nature.js'
import { createGrass } from './grass.js'
import { createLoose } from './loose.js'
import { loadPeople } from './people.js'
import { PLACES } from './places.js'
import { createPlayer } from './player.js'
import { lampMaterial, shopGlow } from './props.js'
import { createClimate } from './sky.js'
import { createTracks } from './tracks.js'
import { createTouch } from './touch.js'
import { canvasTexture, facadeGlow } from './textures.js'
import { headMaterial, loadVehicles, tailMaterial } from './vehicles.js'
import { buildWorld } from './world.js'

const { lerp } = THREE.MathUtils
const $ = id => document.getElementById(id)
const renderer = new THREE.WebGLRenderer({ powerPreference: 'high-performance' })
const phone = matchMedia('(pointer: coarse)').matches
const SHARPEST = Math.min(devicePixelRatio, phone ? 1.2 : 1.5)
let sharpness = SHARPEST
renderer.setPixelRatio(sharpness)
renderer.setSize(innerWidth, innerHeight)
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.shadowMap.enabled = true
renderer.shadowMap.autoUpdate = false // redrawn every second frame, see frame()
renderer.info.autoReset = false
document.body.prepend(renderer.domElement)
const canvas = renderer.domElement

const scene = new THREE.Scene()
const camera = new THREE.PerspectiveCamera(56, innerWidth / innerHeight, 0.15, 12000)

function start(elements, streetData) {
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(16000, 16000).rotateX(-Math.PI / 2), earthMaterial(16000))
  ground.receiveShadow = true
  scene.add(ground)
  const world = buildWorld(scene, elements, streetData)
  const climate = createClimate(scene, renderer), effects = createEffects(renderer, scene, camera)
  const mirrorRoads = createWetRoads(renderer, scene, camera, world.roadMaterials)
  const loose = createLoose(scene, world), tracks = createTracks(scene), grass = createGrass(scene, world)
  const player = createPlayer(scene, camera, world, loose), life = createLife(scene, world, loose)
  const hud = createHud(world), missions = createMissions(), audio = createAudio()
  const keys = new Set(), focus = new THREE.Vector3()

  const campus = createCampusUI(keys, audio)
  const taxi = createAuto(scene, world, player)
  let journey
  const stopNames = ['Abode Valley', 'Arch Gate', 'Java Green']
  const localStop = () => !missions.active && starts.find(s => stopNames.includes(s.mission.start) &&
    (s.mission.start === 'Java Green' ? Math.abs(player.x - 9) < 20 && player.y >= -75 && player.y < -52 : near(s, 10)))
  let saved = {}
  try { saved = JSON.parse(localStorage.getItem('gta-srm')) ?? {} } catch { /* damaged save: start fresh */ }
  let cash = Number.isFinite(saved.cash) ? saved.cash : 100, stars = 0, calm = 0, playing = false, showLabels = false, hurt = 0, immune = 0, retry
  let bestLap = Number.isFinite(saved.bestLap) && saved.bestLap > 0 ? saved.bestLap : 0
  if (Array.isArray(saved.done)) saved.done.forEach(id => missions.done.add(id))
  hud.jobs(MISSIONS, missions.done, bestLap)
  const save = () => localStorage.setItem('gta-srm', JSON.stringify({ cash, done: [...missions.done], juice, coat, bestLap }))

  // Strong effects start switched off for people who ask their system for less motion.
  const calmly = matchMedia('(prefers-reduced-motion: reduce)').matches
  const juice = Object.fromEntries(Object.keys(SWITCHES).map(key => [key, typeof saved.juice?.[key] === 'boolean' ? saved.juice[key] : !calmly || key === 'bits']))
  const effectsOnCrash = createJuice(scene, $('flash'), juice)
  for (const [key, text] of Object.entries(SWITCHES)) {
    const label = document.createElement('label'), box = Object.assign(document.createElement('input'), { type: 'checkbox', checked: juice[key] })
    box.onchange = () => { juice[key] = box.checked; save() }
    label.append(box, text)
    $('juice').append(label)
  }

  // Lamp beams for every street light, real light only from the closest few.
  const lampBeam = beamMaterial('#ffcf8a'), beams = new THREE.Group()
  for (const height of [9, 6.5, 7.5]) {
    beams.add(scatter(new THREE.ConeGeometry(height * 0.42, height - 0.4, 20, 1, true).translate(0, (height - 0.4) / 2 + 0.2, 2.3), lampBeam,
      world.lamps.filter(l => l.height === height)))
  }
  beams.traverse(o => { o.castShadow = o.receiveShadow = false })
  scene.add(beams)
  const pool = Array.from({ length: 6 }, () => scene.add(new THREE.PointLight('#ffc27a', 0, 30, 1.6)).children.at(-1))

  // Glow that fades out towards the top.
  const fade = canvasTexture(4, 64, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h)
    g.addColorStop(0, '#000')
    g.addColorStop(1, '#fff')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, w, h)
  })
  const marker = color => {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(2, 2, 2.2, 36, 1, true).translate(0, 1.1, 0), new THREE.MeshBasicMaterial({
      color, map: fade, transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    }))
    scene.add(mesh)
    return mesh
  }
  const starts = MISSIONS.map(mission => ({ mission, mesh: marker('#ffc400'), ...world.spots[mission.start] }))
  for (const s of starts) s.mesh.position.set(s.x, 0.3, -s.y)
  const goal = marker('#ff4fc3')

  const near = (spot, range) => Math.hypot(spot.x - player.x, spot.y - player.y) < range
  // Faces along the road, so nobody starts by staring at a wall.
  const roadHeading = ({ x, y }) => {
    const n = world.graph.find(n => n.x === x && n.y === y), e = n.edges.reduce((a, b) => (b.length > a.length ? b : a))
    return Math.atan2(world.graph[e.to].y - y, world.graph[e.to].x - x)
  }
  // Respray shop: on the way home from Guduvanchery, just past the Coffee House.
  const coats = ['#1a9c94', '#c2182b', '#e3a008', '#5b2a86', '#e8e4da', '#20242a'], RESPRAY = 200
  let coat = Number.isInteger(saved.coat) && coats[saved.coat] ? saved.coat : 0
  const repaint = () => player.scooter.traverse(o => { if (o.material?.name === 'respray') o.material.color.set(coats[coat]) })
  repaint()
  const node = name => nearest(world.graph, world.spots[name].x, world.spots[name].y, n => n.edges.length)
  const spray = (([x, y]) => ({ x, y }))(route(world.graph, node('Coffee House'), node('Paari Hostel'))
    .find(([x, y]) => Math.hypot(x - world.spots['Coffee House'].x, y - world.spots['Coffee House'].y) > 45))
  const sprayGlow = marker('#28d7ff'), board = new THREE.Group()
  sprayGlow.position.set(spray.x, 0.3, -spray.y)
  {
    // Hung over the marker and readable from both ways along the road.
    const angle = roadHeading(spray)
    for (const turn of [0, Math.PI]) {
      const sign = signMesh('PAINT & SPRAY  ₹200', 5.6, 0.8, '#28d7ff', true)
      sign.rotation.y = angle - Math.PI / 2 + turn
      sign.translateZ(0.09)
      board.add(sign)
    }
    // Solid board on two posts, so the letters read against a bright sky.
    const dark = new THREE.MeshStandardMaterial({ color: '#10202a', roughness: 0.6 })
    for (const [w, h, x, y] of [[6.2, 1.2, 0, 0], [0.14, 5.2, -3, -2], [0.14, 5.2, 3, -2]]) {
      const part = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.12).translate(x, y, 0), dark)
      part.rotation.y = angle - Math.PI / 2
      part.castShadow = true
      board.add(part)
    }
    board.position.set(spray.x, 4.6, -spray.y)
  }
  scene.add(board)

  const travel = name => {
    const spot = world.spots[name]
    hurt = 0
    // At Paari look east along the avenue towards the first turn.
    const heading = player.riding && name === 'Java Green' ? 0 :
      player.riding && name === 'Paari Hostel' ? Math.PI - 0.035 : spot.heading
    player.place(spot.x, spot.y, heading ?? (name === 'Paari Hostel' ? -0.035 : roadHeading(spot)))
    player.pitch = spot.pitch ?? 0.16
    if (!player.riding) player.callScooter(name === 'Paari Hostel' ? Math.PI - 0.035 : name === 'Java Green' ? 0 : spot.heading)
    life.reset()
  }
  const finish = event => {
    if (!event) return
    if (event.type === 'lesson') {
      return campus.lesson(event.mission, passed => finish(missions.submit(passed)))
    }
    if (event.type === 'step') {
      audio.good()
      const next = event.mission.steps[missions.step]
      if (next.foot) {
        const spot = world.spots[next.to]
        player.yaw = Math.atan2(spot.y - player.y, spot.x - player.x)
        player.pitch = 0.13
        return hud.note(phone ? 'Hold Run and push forward.' : 'Hold Shift + W to run.', 2.5)
      }
      return hud.note(event.mission.timed ? `${missions.elapsed.toFixed(1)} s · ${next.text}` : next.text)
    }
    const won = event.type === 'win'
    if (won) cash += event.mission.reward
    let result = event.mission.win
    if (won && event.mission.timed) {
      const record = !bestLap || missions.elapsed < bestLap
      if (record) bestLap = missions.elapsed
      result = `${missions.elapsed.toFixed(1)} s · ${record ? 'Personal best' : 'Best ' + bestLap.toFixed(1) + ' s'}`
    }
    hud.banner(won ? 'MISSION PASSED' : 'MISSION FAILED', won ? `${result} +₹${event.mission.reward}` : event.mission.lose, won ? 'good' : 'bad')
    won ? audio.good() : audio.bad()
    retry = won ? undefined : event.mission
    save()
    hud.jobs(MISSIONS, missions.done, bestLap)
    const following = MISSIONS.find(m => !missions.done.has(m.id))
    setTimeout(() => {
      if (missions.active) return
      if (retry) hud.note(phone ? 'Tap E to try again.' : 'Press R to try again.', 8)
      else hud.note(following ? `Next: ${following.title}. Follow the pink line to ${following.start}.` : 'All missions done. The campus is yours.', 8)
    }, 4600)
  }
  const alarm = reason => {
    if (immune > 0) return
    immune = 4
    stars = Math.min(3, stars + 1)
    calm = 0
    audio.whistle()
    hud.note(`${reason} Get 45 m away from the guards to lose them.`, 7)
  }

  const begin = mission => {
    retry = undefined
    missions.begin(mission)
    for (const c of loose.cones()) if (c.touched) loose.bodies.reset(c)
    climate.hour = mission.hour
    climate.setWeather(mission.id === 'curfew' ? 'rain' : 'clear')
    stars = Math.max(stars, mission.stars ?? 0)
    if (mission.start === 'Java Green' || mission.start === 'Paari Hostel') {
      // Leave each side of the divided avenue in its signed direction.
      const stop = world.spots[mission.start]
      player.place(stop.x, stop.y, mission.start === 'Java Green' ? 0 : Math.PI - 0.035)
    }
    if (!player.riding) {
      player.callScooter()
      player.mount()
    }
    hud.note(mission.timed && bestLap ? `Beat your best lap of ${bestLap.toFixed(1)} s` : mission.intro, 4)
  }
  const again = () => {
    if (!retry || missions.active) return
    stars = 0
    travel(retry.start)
    begin(retry)
  }
  // Back to the closest road, facing along it, for anyone wedged between trees.
  const unstick = () => {
    const spot = world.graph[nearest(world.graph, player.x, player.y, n => n.edges.some(e => e.kind !== 'path'))]
    player.place(spot.x, spot.y, roadHeading(spot))
    if (!player.riding) player.callScooter()
  }
  const atStop = ({ mission }) => {
    if (player.down || (player.riding && !player.canPark)) return hud.note('Stop at the kerb first.')
    const ride = (to, price) => {
      if (stars) return hud.note('Lose security before catching an auto.')
      cash -= price
      save()
      taxi.start(mission.start, to)
      journey = campus.journey(to, () => {
        journey = undefined
        taxi.stop()
        travel(to)
        hud.note('“Here you go, thambi.”  −₹' + price)
      })
    }
    const eat = (name, price, duration) => {
      cash -= price
      player.stamina = 1
      player.boost = Math.max(duration, player.boost)
      audio.good()
      hud.note(name + '  −₹' + price + '  ·  Full stamina and ' + Math.ceil(player.boost) + 's of boost')
      save()
    }
    campus.atStop(mission, cash, () => begin(mission), ride, eat)
  }
  const act = () => {
    const stop = localStop()
    if (stop) return atStop(stop)
    const here = starts.find(s => near(s, 5))
    const stall = world.stalls.find(s => near(s, 4))
    if (here && !missions.active) {
      begin(here.mission)
    } else if (player.riding && near(spray, 5)) {
      if (cash < RESPRAY) return hud.note(`A respray costs ₹${RESPRAY}. Pass a mission first.`)
      cash -= RESPRAY
      coat = (coat + 1) % coats.length
      repaint()
      hud.note(stars ? 'Fresh paint. Security is looking for a different scooty now.' : 'Fresh paint. Looks faster already.')
      stars = 0
      audio.good()
      save()
    } else if (stall && !player.riding) {
      if (cash < 10) return hud.note('No cash. The anna writes it in his notebook, but no chai.')
      cash -= 10
      player.stamina = 1
      player.boost = 60
      hud.note('Cutting chai, ₹10. More stamina and a faster scooty for a minute.')
      save()
    } else if (phone) again()
  }
  const labels = () => {
    showLabels = !showLabels
    if (!showLabels) for (const { sprite } of world.labels) sprite.visible = false
  }
  const press = {
    KeyF: () => {
      if (!player.riding && !near(player.bike, 3.2)) hud.note('Your scooty is not here. Press G to call it.')
      if (player.mount() === false) hud.note('Slow down before getting off.', 2)
    },
    KeyG: () => {
      if (player.riding) return
      player.callScooter()
      const gap = Math.hypot(player.bike.x - player.x, player.bike.y - player.y)
      if (gap >= 3.2) hud.note(`Scooty at the nearest kerb · ${Math.ceil(gap)} m away`, 3)
    },
    KeyE: act,
    KeyR: again,
    KeyT: unstick,
    KeyH: () => { audio.horn(); life.horn() },
    KeyL: labels,
    KeyN: () => hud.note(audio.toggle() ? 'Sound off' : 'Sound on', 2),
    KeyP: () => pause(),
  }
  const pause = () => {
    playing = false
    keys.clear()
    document.body.classList.remove('playing')
    $('menu').hidden = false
    $('play').textContent = 'Resume'
    $('story').textContent = missions.active ? missions.active.steps[missions.step].text : 'Free roam · SRM Kattankulathur'
    $('play').focus()
    $('menu').scrollTop = 0
    if (document.pointerLockElement) document.exitPointerLock()
    audio.update(false, 0, 0, 0)
  }
  const play = () => {
    playing = true
    document.body.classList.add('playing')
    $('menu').hidden = true
    $('play').blur()
    audio.start()
    // Some embedded browsers refuse mouse lock. Dragging still works there.
    if (!phone) canvas.requestPointerLock?.()?.catch?.(() => {})
  }
  if (phone) createTouch($('touch'), keys, press, player)
  $('play').onclick = play
  addEventListener('keydown', event => {
    if (!playing || campus.open) return
    if (event.metaKey || event.ctrlKey) return
    if (event.code === 'Escape') return pause()
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) event.preventDefault()
    if (!event.repeat) press[event.code]?.()
    if (!campus.open) keys.add(event.code)
  })
  addEventListener('keyup', event => keys.delete(event.code))
  addEventListener('blur', () => keys.clear())
  document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && playing && !campus.open) pause() })
  canvas.addEventListener('mousedown', () => { if (playing && !phone && !document.pointerLockElement) canvas.requestPointerLock()?.catch?.(() => {}) })
  addEventListener('mousemove', event => {
    if (playing && !campus.open && !phone && (document.pointerLockElement || event.buttons)) player.look(event.movementX, event.movementY)
  })
  const resize = () => {
    camera.aspect = innerWidth / innerHeight
    camera.updateProjectionMatrix()
    renderer.setSize(innerWidth, innerHeight)
    effects.resize()
  }
  addEventListener('resize', resize)

  const [placesNav, climateNav] = document.querySelectorAll('nav')
  const button = (nav, text, onclick) => nav.append(Object.assign(document.createElement('button'), { textContent: text, onclick }))
  for (const { name } of PLACES) button(placesNav, name, () => {
    // Travelling mid-mission would skip the ride.
    if (missions.active) finish(missions.fail())
    travel(name)
    play()
  })
  for (const [text, hour] of [['Morning', 7], ['Noon', 12], ['Sunset', 17.6], ['Night', 21]]) button(climateNav, text, () => { climate.hour = hour })
  for (const weather of ['clear', 'cloudy', 'rain']) button(climateNav, weather[0].toUpperCase() + weather.slice(1), () => {
    climate.setWeather(weather)
    climate.wet = weather === 'rain' ? 1 : 0
  })

  // Where the pink line goes: a place, the closest standing cone, or the respray shop.
  const aimOf = goal => {
    if (goal.to) return world.spots[goal.to]
    if (goal.escape) return cash >= RESPRAY ? spray : world.spots['Estancia Apartments']
    const cone = loose.cones().filter(c => !c.touched).reduce((a, c) => (Math.hypot(c.p.x - player.x, c.p.z + player.y) < Math.hypot(a.p.x - player.x, a.p.z + player.y) ? c : a))
    return { x: cone.p.x, y: -cone.p.z }
  }
  // Marks, dust, spray and sounds of the scooter moving.
  let quiet = 0
  const feel = dt => {
    const b = player.motion, fast = Math.hypot(b.vx, b.vy), locked = player.riding && fast > 3 && !b.air && (keys.has('Space') || b.slip > 1.4)
    const back = [player.x - Math.cos(player.heading) * 0.63, player.y - Math.sin(player.heading) * 0.63]
    const sliding = locked ? Math.min(3, b.slip * 0.5 + 0.8) : 0
    tracks.draw(back[0], player.h, back[1], player.offRoad || climate.wet > 0.5 ? 0 : sliding * 0.3)
    if (player.riding && !b.air) {
      const chance = n => Math.random() < dt * n
      if (player.offRoad && climate.wet < 0.4 && fast > 3 && chance(fast * 2.2 + sliding * 20)) tracks.puff('dust', back[0], player.h, back[1], b.vx, b.vy)
      if (climate.wet > 0.4 && fast > 5 && chance(fast * 2.5)) tracks.puff('spray', back[0], player.h, back[1], b.vx, b.vy)
      if (!player.offRoad && climate.wet < 0.4 && sliding > 1.3 && chance(34)) tracks.puff('smoke', back[0], player.h, back[1], b.vx, b.vy)
    }
    if (player.landed > 0.8) {
      audio.thud(player.landed)
      tracks.puff('dust', player.x, player.h, player.y, 0, 0, Math.min(6, Math.round(player.landed * 2)))
      player.shake = Math.max(player.shake, juice.shake ? Math.min(0.5, player.landed * 0.09) : 0)
    }
    if (player.down && !player.down.fall.over && player.speed > 2 && Math.random() < dt * 25) tracks.puff('scrape', player.x, player.h, player.y)
    quiet -= dt
    if (player.loud > 0.8 && quiet < 0) {
      quiet = 0.07
      audio.knock(player.loud)
      if (player.loud > 4) player.shake = Math.max(player.shake, juice.shake ? 0.12 : 0)
    }
    player.skid = player.offRoad ? sliding * 0.2 : sliding * (1 - climate.wet * 0.6)
  }

  let wedged = 0
  function step(dt, time) {
    immune = Math.max(0, immune - dt)
    const bumped = player.update(dt, keys, climate.wet)
    feel(dt)
    if (player.foot.step) audio.footstep(player.speed, player.offRoad)
    // Pushing the throttle but going nowhere: offer the way out.
    wedged = player.riding && player.throttle && Math.abs(player.speed) < 0.8 ? wedged + dt : 0
    if (wedged > 1.5) {
      wedged = -6
      hud.note(phone ? 'Stuck? Tap Road to get back on the road.' : 'Stuck? Press T to get back on the road.')
    }
    const events = life.update(dt, player, stars, climate.night, climate.hour)
    loose.update(dt, player)
    if (bumped > 3) events.push({ type: 'crash', force: bumped })
    for (const event of events) {
      if (event.type === 'horn') audio.horn()
      if (event.type === 'speeding') alarm('Security: “Slow down! ID card!”')
      if (event.type === 'student') alarm('You knocked a student over. They are fine. Security is not.')
      if (event.type === 'crash') {
        audio.crash(event.force)
        effectsOnCrash.crash(event.force, player)
        hurt = Math.min(1, event.force / 12)
        if (event.force > 5) finish(missions.bump())
      }
      if (event.type === 'caught' && stars) {
        stars = 0
        const fine = Math.min(cash, 100)
        cash -= fine
        finish(missions.fail())
        travel('Arch Gate')
        hud.banner('DEBARRED', `Security took your ID card and ₹${fine}.`, 'bad')
        audio.bad()
        save()
        break
      }
    }
    // Lose security by staying away from them.
    calm = life.closestGuard > 45 ? calm + dt : 0
    if (stars && calm > 14) {
      stars--
      calm = 0
      if (!stars) hud.note('Security lost you.')
    }
    // Hopping over a speed breaker shakes the food too.
    if (player.landed > 2.4) finish(missions.bump())
    finish(missions.update(dt, (name, radius) => near(world.spots[name], radius), { riding: player.riding, down: !!player.down, knocked: player.struck.filter(h => h.body.kind === 'cone').length, stars }))
    const target = missions.active && aimOf(missions.active.steps[missions.step])
    goal.visible = !!target
    // With no mission running, the pink line leads to the next one.
    const following = !target && starts.find(s => !missions.done.has(s.mission.id)), guide = target || following
    // Fades as you step in, so the glow never fills the camera.
    const glow = spot => Math.min(1, Math.max(0.04, (Math.hypot(spot.x - player.x, spot.y - player.y) - 4) / 14)) * (0.8 + Math.sin(time * 3) * 0.15)
    if (target) {
      const task = missions.active.steps[missions.step]
      goal.position.set(target.x, world.heightAt(target.x, target.y) + 0.02, -target.y)
      goal.scale.setScalar(task.park ? 1.5 : 1)
      goal.material.opacity = glow(target)
    }
    sprayGlow.material.opacity = glow(spray)
    for (const s of starts) {
      s.mesh.visible = !missions.active
      s.mesh.material.opacity = glow(s) * (missions.done.has(s.mission.id) ? 0.4 : 1)
    }
    const stop = localStop()
    const here = !missions.active && starts.find(s => near(s, 5))
    const stall = !player.riding && world.stalls.some(s => near(s, 4))
    const task = missions.active?.steps[missions.step]
    const brakeDistance = player.speed ** 2 / (climate.wet > 0.5 ? 11 : 15)
    if (task?.park && player.riding && !player.canPark && near(target, task.radius + brakeDistance + 4)) {
      hud.prompt(phone ? 'Brake' : 'S', 'Slow down to park')
    } else if (player.riding && (task?.foot || (task?.park && near(target, task.radius)))) {
      hud.prompt(phone ? 'Ride' : 'F', 'Get off the scooty')
    } else if (stop) {
      hud.prompt('E', stop.mission.start === 'Java Green' ? 'Order food or start Lab Viva' : 'Auto Anna or start mission')
    } else if (here) hud.prompt('E', 'Start ' + here.mission.title)
    else if (player.riding && near(spray, 5)) hud.prompt('E', `Respray scooty, ₹${RESPRAY}${stars ? ', lose your stars' : ''}`)
    else if (stall) hud.prompt('E', 'Buy chai, ₹10')
    else if (!task?.foot && !player.riding && !player.down && near(player.bike, 3.2)) hud.prompt('F', 'Ride scooty')
    else hud.prompt('', '')
    hud.drawMap(dt, player, guide, [
      ...world.stalls.map(s => ({ ...s, color: '#c98b3a' })),
      { ...spray, color: '#28d7ff', keep: stars > 0 },
      ...(player.riding ? [] : [{ ...player.bike, color: '#25c4ba', keep: true }]),
      ...life.guards.filter((g, i) => i < stars * 2 && g.ready).map(g => ({ ...g, color: '#ff4a3d' })),
      ...(missions.active ? [{ ...target, color: '#ff4fc3', keep: true }] : starts.map(s => ({ ...s, color: '#ffc400', letter: String(MISSIONS.indexOf(s.mission) + 1), keep: true }))),
    ])
    hud.stats({ hour: climate.hour, weather: climate.weather, cash, stars, player, mission: missions, next: target ? 'Goal' : following ? 'Next job' : 'Free ride', away: guide && Math.hypot(guide.x - player.x, guide.y - player.y) })
    const area = PLACES.filter(({ name }) => near(world.spots[name], 70))
      .sort((a, b) => Math.hypot(world.spots[a.name].x - player.x, world.spots[a.name].y - player.y) - Math.hypot(world.spots[b.name].x - player.x, world.spots[b.name].y - player.y))[0]
    hud.place(area?.name)
    audio.update(player.riding, Math.abs(player.speed), player.throttle, climate.rain, player.riding ? player.skid : 0)
  }

  let lampClock = 0
  function dress(dt, time) {
    focus.set(player.x, player.h, -player.y)
    // Centre the shadow map on the menu landmark as well as on the rider.
    if (!playing && $('play').textContent !== 'Resume') focus.copy(world.at['Arch Gate'])
    climate.update(dt, focus, 90)
    world.updateStops(player, climate.hour, dt)
    if (climate.thunder) {
      climate.thunder = false
      if (playing) audio.thunder()
    }
    const dark = Math.max(climate.night, climate.rain * 0.35)
    lampMaterial.emissiveIntensity = dark * 7
    lampBeam.uniforms.strength.value = dark * lerp(0.03, 0.06, climate.rain)
    beams.visible = dark > 0.02
    facadeGlow.value = dark * 0.95
    roomGlow.value = dark * 0.7
    for (const material of glowing) material.emissiveIntensity = 0.12 + dark * 0.9
    world.signMaterial.emissiveIntensity = 0.05 + dark * 1.1
    shopGlow.emissiveIntensity = 0.15 + dark * 0.95
    headMaterial.emissiveIntensity = 0.3 + dark * 3.2
    tailMaterial.emissiveIntensity = 0.3 + dark * 3.5
    if ((lampClock -= dt) <= 0) {
      lampClock = 0.25
      for (const mesh of world.foliage) {
        const gap = mesh.boundingSphere.center.distanceTo(camera.position) - mesh.boundingSphere.radius
        mesh.visible = gap < 800
        mesh.geometry = gap < 45 ? mesh.userData.close : mesh.userData.far
      }
      for (const mesh of world.closeUps) mesh.visible = mesh.boundingSphere.center.distanceTo(camera.position) - mesh.boundingSphere.radius < (mesh.userData.range ?? 60)
      const closest = world.lamps.map(l => [Math.hypot(l.x - player.x, l.y - player.y), l]).sort((a, b) => a[0] - b[0])
      pool.forEach((light, i) => {
        const l = closest[i][1]
        light.position.set(l.x + Math.sin(l.angle) * 2.3, l.height - 0.5, -l.y + Math.cos(l.angle) * 2.3)
      })
    }
    for (const light of pool) {
      light.intensity = dark * 95
      light.visible = dark > 0.01 // unlit lamps still cost time on every pixel
    }
    player.light(dark)
    for (const s of world.stalls) {
      s.group.visible = Math.hypot(s.x - focus.x, s.y + focus.z) < 170
      if (s.group.visible) s.group.userData.update(time)
    }
    hurt = Math.max(0, hurt - dt * 1.5)
    if (showLabels) for (const { sprite, far } of world.labels) {
      const distance = sprite.position.distanceTo(camera.position), size = Math.min(12, distance * 0.032)
      sprite.scale.set(size * sprite.userData.aspect, size, 1)
      sprite.visible = distance > 25 && distance < far
    }
  }

  // Drops the drawing resolution when the machine cannot keep up, and raises it again when it can.
  // A level that proved too slow is not tried again for a minute, so it does not flicker between two.
  let slow = 0, quick = 0, roof = SHARPEST, rest = 0
  const tune = dt => {
    if (dt > 0.2) return
    slow = slow * 0.97 + (dt > 1 / 50) * 0.03
    quick = quick * 0.995 + (dt < 1 / 55) * 0.005
    if ((rest -= dt) < 0) roof = SHARPEST
    const next = slow > 0.6 ? sharpness - 0.2 : quick > 0.95 ? sharpness + 0.1 : sharpness
    if (next === sharpness || next < 0.7 || next > roof + 0.01) return
    if (next < sharpness) [roof, rest] = [next, 60]
    sharpness = next
    slow = quick = 0
    renderer.setPixelRatio(sharpness)
    effects.setPixelRatio(sharpness)
  }

  for (const { sprite } of world.labels) sprite.visible = false
  if (missions.done.has('attendance')) $('story').textContent = 'Attendance secured. Where to next?'
  travel('Paari Hostel')
  goal.visible = false
  let last = performance.now(), odd = false
  const frame = (dt, time) => {
    if (journey) {
      const left = taxi.update(dt)
      if (!left) return campus.arrive()
      journey(left)
      life.update(dt, player, 0, climate.night, climate.hour, true)
      audio.update(true, player.speed, player.speed / 14, climate.rain)
      player.follow(dt)
    } else if (campus.open) {
      if (campus.render(renderer, dt, time)) return
      dt = 0 // freeze play, keep drawing the scene across orientation changes
    } else if (playing) {
      dt *= effectsOnCrash.pace(dt)
      effectsOnCrash.update(dt, player.h)
      step(dt, time)
      player.follow(dt)
    } else {
      // Slow orbit of the Arch Gate behind the title, or of the player when paused.
      const paused = $('play').textContent === 'Resume', centre = paused ? focus : world.at['Arch Gate'], r = paused ? 9 : 44, a = Math.PI + Math.sin(time * 0.06) * 0.23
      camera.position.set(centre.x + Math.cos(a) * r, paused ? 4 : 9, centre.z + Math.sin(a) * r)
      camera.lookAt(centre.x, paused ? 1 : 9, centre.z + (paused || innerWidth < 680 ? 0 : -13))
    }
    dress(playing ? dt : dt * 0.2, time)
    tracks.update(playing ? dt : 0, climate.day, innerHeight * sharpness)
    grass.update(camera, time)
    renderer.info.reset()
    mirrorRoads(climate.wet)
    if ((odd = !odd)) renderer.shadowMap.needsUpdate = true
    effects.render(dt, climate, hurt)
  }
  frame(0.001, 0) // sets the sky light, which shaders depend on
  // Prepares the day and the night version of every material now, so dusk does not stutter.
  for (const lit of [true, false]) {
    for (const light of pool) light.visible = lit
    player.lamp.visible = lit
    effects.warm()
  }
  renderer.setAnimationLoop(now => {
    const real = (now - last) / 1000
    last = now
    tune(real)
    frame(Math.min(real, 0.05), now / 1000)
  })
  $('play').disabled = false
  $('play').textContent = 'Play'
  $('play').focus({ focusVisible: false })
  if (import.meta.env.DEV) window.__game = { spray, loose, player, life, climate, missions, world, keys, travel, play, pause, step, frame, renderer, camera, act, press, get sharpness() { return sharpness }, get stars() { return stars }, set stars(v) { stars = v }, get cash() { return cash } }
}

// Fills the Play button while files arrive.
THREE.DefaultLoadingManager.onProgress = (url, done, all) => { $('play').style.setProperty('--loaded', `${Math.round((done / Math.max(all, 90)) * 100)}%`) }

try {
  const [response, streetFile] = await Promise.all([fetch('/campus.json'), fetch('/streets.json'), loadAssets(), loadPeople().then(loadVehicles)])
  for (const file of [response, streetFile]) if (!file.ok) throw new Error(`${file.url} HTTP ${file.status}`)
  const map = await response.json(), streetData = await streetFile.json()
  if (streetData.source !== map.osm3s.timestamp_osm_base) throw new Error('Rebuild the street mesh with scripts/streets.py')
  start(map.elements, streetData)
} catch (error) {
  console.error(error)
  $('play').textContent = 'Not loaded'
  $('error').textContent = 'The campus failed to load. Refresh to try again.'
}

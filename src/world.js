import { buildStops } from './campusModels.js'
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { createBatch, tinted } from './batch.js'
import { propParts, surface, texture, weathered } from './assets.js'
import { balcony, bands, bays, cooler, hood, hostelFront, parapet, shopFront, terrace, wallFittings } from './buildings.js'
import { createColliders } from './collide.js'
import { buildGraph, nearest } from './graph.js'
import { MODELS, addFacade, createArchGate, createCoffeeHouse } from './landmarks.js'
import { plant, scatter } from './nature.js'
import { createAnimal } from './people.js'
import { buildingHeight, contains, polygons, projector } from './osm.js'
import { BUILDINGS, PLACES, TEA_SPOTS } from './places.js'
import { createGantry, createTeaStall, lampHead, lampMaterial, lampPole, powerPole, shopGlow } from './props.js'
import { along, ribbon, roadIndex } from './roads.js'
import { createRandom, facadeShader, facadeTextures, grainNormal, railingTexture, roadTexture, shopRooms, shopSigns } from './textures.js'
import { addAvenue, addJuiceCart } from './avenue.js'
import { parked } from './vehicles.js'

const CAMPUS_BOUNDARY = 35460706 // OSM way: SRM Institute of Science and Technology
const FOOTPATHS = ['footway', 'path', 'steps']
const ROAD_WIDTHS = { trunk: 11, secondary: 9, tertiary: 8, trunk_link: 7, service: 6, residential: 6 }
const WALL_COLORS = ['#f3e6cf', '#efd9c3', '#f1cfc4', '#dfe6e3', '#d5e0ea', '#f4efe4', '#e9ddb9', '#e2d3c8']
const TOWN_COLORS = ['#e8c9a0', '#7fb2d9', '#e79a6b', '#f0dfae', '#9cc7a4', '#e4a7a0', '#c9b6d8', '#efe9dc', '#5f9fc4', '#d9775a']
const LABEL_RANGE = 450 // metres

function addLabel(scene, text, x, y, z) {
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  const font = '600 40px system-ui, sans-serif'
  ctx.font = font
  canvas.width = Math.ceil(ctx.measureText(text).width) + 32
  canvas.height = 64
  ctx.font = font
  ctx.fillStyle = '#000a'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.fillStyle = '#fff'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, 16, 34)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  const label = new THREE.Sprite(new THREE.SpriteMaterial({ map }))
  label.userData.aspect = canvas.width / canvas.height
  label.position.set(x, y, z)
  scene.add(label)
  return label
}

export function buildWorld(scene, elements) {
  const labels = [], colliders = createColliders()
  // Turns a box in an object's own space into a solid outline.
  const solid = (object, x1, z1, x2, z2, tall = true) => {
    object.updateMatrixWorld()
    colliders.outline([[x1, z1], [x2, z1], [x2, z2], [x1, z2]].map(([x, z]) => {
      const p = object.localToWorld(new THREE.Vector3(x, 0, z))
      return [p.x, -p.z]
    }), tall)
  }
  const { bounds } = elements.find(e => e.id === CAMPUS_BOUNDARY)
  const lat0 = (bounds.minlat + bounds.maxlat) / 2, lon0 = (bounds.minlon + bounds.maxlon) / 2
  const toMetres = projector(lat0, lon0)
  const [perLon] = toMetres({ lat: lat0, lon: lon0 + 1 })
  // Some mapped buildings poke into the road by a metre or two. Pull those corners back to the kerb.
  const streetEdge = roadIndex(elements.filter(e => e.tags?.highway && !FOOTPATHS.includes(e.tags.highway))
    .map(e => ({ line: e.geometry.map(toMetres), width: ROAD_WIDTHS[e.tags.highway] ?? 5 })))
  const corners = ring => {
    const line = ring.map(toMetres), cx = line.reduce((n, p) => n + p[0], 0) / line.length, cy = line.reduce((n, p) => n + p[1], 0) / line.length
    return line.map(([x, y]) => {
      for (let i = 0; i < 12 && streetEdge(x, y) < 0.8; i++) {
        const d = Math.hypot(cx - x, cy - y) || 1
        if (d < 3) break
        x += ((cx - x) / d) * 0.5
        y += ((cy - y) / d) * 0.5
      }
      return [x, y]
    })
  }
  const points = ring => ring.map(p => new THREE.Vector2(...toMetres(p)))
  const footprint = ring => corners(ring).map(p => new THREE.Vector2(...p))

  const extrude = (element, depth, points = footprint) => polygons(element).map(({ outer, holes }) => {
    const shape = new THREE.Shape(points(outer))
    shape.holes = holes.map(hole => new THREE.Path(points(hole)))
    return new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false }).rotateX(-Math.PI / 2)
  })

  const batch = createBatch()
  const tagged = key => elements.filter(e => e.tags?.[key])
  const isFootpath = e => FOOTPATHS.includes(e.tags.highway)
  const buildings = tagged('building').filter(b => b.tags.building !== 'no')

  const roofs = [], walls = [], tanks = [], fittings = { hoods: [], coolers: [], balconies: [] }, fitRandom = createRandom(77)
  // Six corners per wall. Stretches the texture a little so each wall holds whole window bays.
  const wholeBays = ({ attributes: { position: p, uv } }) => {
    for (let i = 0; i < p.count; i += 6) {
      let far = i
      for (let k = i; k < i + 6; k++) if (Math.hypot(p.getX(k) - p.getX(i), p.getZ(k) - p.getZ(i)) > 0.01) far = k
      const length = Math.hypot(p.getX(far) - p.getX(i), p.getZ(far) - p.getZ(i)), start = Math.round(Math.abs(p.getX(i) * 7 + p.getZ(i) * 3)) * 4
      for (let k = i; k < i + 6; k++) {
        const t = Math.hypot(p.getX(k) - p.getX(i), p.getZ(k) - p.getZ(i)) / (length || 1)
        uv.setX(k, start + (length < 3 ? t * 0.8 : t * bays(length) * 4)) // short walls stay blank
      }
    }
  }
  // Extruded shapes hold the flat caps in group 0 and the sides in group 1.
  const addPlainBuilding = (shape, color) => {
    const tint = new THREE.Color(color)
    for (const { start, count, materialIndex } of shape.groups) {
      const part = new THREE.BufferGeometry()
      for (const [name, { array, itemSize }] of Object.entries(shape.attributes)) {
        part.setAttribute(name, new THREE.BufferAttribute(array.slice(start * itemSize, (start + count) * itemSize), itemSize))
      }
      const colors = new Float32Array(count * 3)
      for (let i = 0; i < count; i++) tint.toArray(colors, i * 3)
      part.setAttribute('color', new THREE.BufferAttribute(colors, 3))
      if (materialIndex) wholeBays(part)
      ;(materialIndex ? walls : roofs).push(part)
    }
  }

  let entrance
  const extras = [], signs = [], shopSolid = [], shopLights = []
  const roadLines = tagged('highway').filter(e => !isFootpath(e)).map(e => ({ line: e.geometry.map(toMetres), width: 6, type: e.tags.highway }))
  const shoppingStreet = roadIndex(roadLines.filter(r => ['trunk', 'tertiary', 'secondary'].includes(r.type)))
  const shopRandom = createRandom(31)
  for (const b of buildings) {
    if (b.id === 188582617) continue // Java has an open shop front and its own collision outline.
    const fix = BUILDINGS[b.id] ?? {}
    const height = fix.height ?? buildingHeight(b)
    const [x, y] = toMetres({
      lat: (b.bounds.minlat + b.bounds.maxlat) / 2,
      lon: (b.bounds.minlon + b.bounds.maxlon) / 2,
    })
    if (fix.model) {
      const model = MODELS[fix.model]()
      model.position.set(x, 0, -y)
      if (fix.model === 'techPark') {
        // Front portal is south of the footprint centre. Share its location with the GPS.
        entrance = { x: x + 4, y: y - 17.6 }
        for (const column of [-4.5, 1.2, 6.8, 12.5]) colliders.post(x + column, y - 15.8, 0.52)
        solid(model, -4, 11.8, 12, 12.2)
      }
      scene.add(model)
    } else {
      const shapes = extrude(b, height)
      if (fix.facade) {
        batch.add(fix.color, ...shapes)
        for (const { outer } of polygons(b)) addFacade(batch, footprint(outer), height, fix.facade)
      } else {
        const palette = x > 420 || y > 520 || x < -330 ? TOWN_COLORS : WALL_COLORS
        const color = fix.color ?? palette[b.id % palette.length]
        for (const shape of shapes) addPlainBuilding(shape, color)
        for (const { outer } of polygons(b)) {
          const ring = footprint(outer)
          wallFittings(ring, height, !!fix.bands, fitRandom, fittings)
          const top = parapet(ring, height, color)
          if (top) extras.push(top)
          if (fix.bands) extras.push(bands(ring, height, fix.bands))
          if (fix.terrace) extras.push(terrace(ring.slice(1), height))
          if (fix.sign) scene.add(hostelFront(ring, fix.sign))
          const shop = !fix.bands && height <= 14 && shoppingStreet(x, y) < 34 && shopFront(ring, shoppingStreet, shopRandom)
          if (shop) {
            signs.push(...shop.signs)
            shopSolid.push(...shop.solid)
            shopLights.push(...shop.glow)
          }
        }
      }
      if (height === 7) tanks.push({ x: x + 1, y: y + 1, angle: b.id })
    }
    for (const { outer, holes } of polygons(b)) for (const ring of [outer, ...holes]) colliders.outline(corners(ring), true)
    if (b.tags.name) labels.push({ sprite: addLabel(scene, b.tags.name, x, height + 12, -y), far: LABEL_RANGE })
  }

  const addMesh = (geometries, material, casts = false) => {
    const mesh = new THREE.Mesh(mergeGeometries(geometries), material)
    mesh.castShadow = casts
    mesh.receiveShadow = true
    scene.add(mesh)
  }
  const wallMaterial = weathered(new THREE.MeshStandardMaterial({ ...facadeTextures(), vertexColors: true }), facadeShader)
  const tintedMaterial = weathered(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }))
  addMesh(walls, wallMaterial, true)
  addMesh(extras, tintedMaterial, true)
  addMesh([tinted(shopSolid)], tintedMaterial, true)
  // Sun hoods, AC units and balconies, drawn only within sight.
  const closeUps = []
  for (const [geometry, items, range] of [[hood(), fittings.hoods, 150], [cooler(), fittings.coolers, 110], [balcony(), fittings.balconies, 420]]) {
    const group = scatter(geometry, tintedMaterial, items, 0, 130)
    for (const mesh of group.children) mesh.userData.range = range
    closeUps.push(...group.children)
    scene.add(group)
  }
  const signMaterial = new THREE.MeshStandardMaterial({ map: shopSigns(), emissive: '#ffffff', emissiveIntensity: 0, roughness: 0.5 })
  signMaterial.emissiveMap = signMaterial.map
  addMesh(signs, signMaterial)
  shopGlow.map = shopGlow.emissiveMap = shopRooms()
  addMesh(shopLights, shopGlow)
  addMesh(roofs, weathered(new THREE.MeshStandardMaterial({ vertexColors: true, color: '#b5aea4', roughness: 0.95 })), true)
  scene.add(scatter(
    new THREE.CylinderGeometry(0.6, 0.65, 1.4, 12).translate(0, 0.7, 0),
    new THREE.MeshStandardMaterial({ color: '#1c1d20', roughness: 0.6 }), tanks, 7
  ))

  addMesh(tagged('leisure').flatMap(e => extrude(e, 0.12, points)), new THREE.MeshStandardMaterial({ ...surface('leafy_grass', [1 / 2.6, 1 / 2.6]), color: '#dfe8b8' }))
  addMesh(tagged('natural').flatMap(e => extrude(e, 0.1, points)),
    new THREE.MeshStandardMaterial({ color: '#2f5a5e', roughness: 0.06, metalness: 0.55 }))

  const roads = tagged('highway').map(({ geometry, tags }) => ({
    line: geometry.map(toMetres),
    width: isFootpath({ tags }) ? 2 : ROAD_WIDTHS[tags.highway] ?? 6,
    oneway: tags.oneway === 'yes', trunk: tags.highway === 'trunk', service: tags.name === 'NH service road',
    kind: isFootpath({ tags }) ? 'path' : ['trunk', 'secondary', 'tertiary'].includes(tags.highway) ? 'main' : 'minor',
  }))
  const inCampus = ({ x, y }) => {
    const [west, south] = toMetres({ lat: bounds.minlat, lon: bounds.minlon })
    return x > west + 180 && x < -west && y > south && y < -south
  }
  // Tiny height steps stop overlapping roads from flickering at junctions.
  const strip = (list, base) => list.flatMap((road, index) => {
    const { line, width } = road
    const edges = ribbon(line, width)
    if (!edges.length) return []
    const height = base + (index % 12) * 0.006
    road.height = height
    const position = [], uv = [], faces = []
    edges.forEach(({ left, right, distance }, i) => {
      position.push(left[0], height, -left[1], right[0], height, -right[1])
      uv.push(0, distance / 12, 1, distance / 12)
      if (i) faces.push(2 * i - 2, 2 * i - 1, 2 * i + 1, 2 * i - 2, 2 * i + 1, 2 * i)
    })
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    g.setIndex(faces)
    g.computeVertexNormals()
    return [g]
  })
  const kind = k => roads.filter(road => road.kind === k)
  const roadMaterials = []
  const asphalt = marked => {
    const material = new THREE.MeshStandardMaterial({ map: roadTexture(marked), roughness: 0.95, normalMap: texture(marked ? 'asphalt_02_nor_gl' : 'worn_asphalt_nor_gl', [2, 4]) })
    roadMaterials.push(material)
    return material
  }
  addMesh(strip(kind('path'), 0.14), new THREE.MeshStandardMaterial(surface('brick_pavement_03', [1, 6])))
  const campusRoad = road => road.line.some(([x, y]) => inCampus({ x, y }))
  addMesh(strip(kind('minor').filter(r => !campusRoad(r)), 0.16), asphalt(false))
  addMesh(strip(kind('minor').filter(campusRoad), 0.2), asphalt(true))
  addMesh(strip(kind('main'), 0.28), asphalt(true))

  const rails = tagged('railway').map(e => ({ line: e.geometry.map(toMetres), width: 3 }))
  addMesh(strip(rails, 0.2), new THREE.MeshStandardMaterial({ ...surface('red_dirt_mud_01', [1, 4]), color: '#a89c90' }))
  addMesh(rails.flatMap(({ line }) => [-0.8, 0.8].flatMap(side => {
    const offset = ribbon(line, Math.abs(side) * 2).map(e => (side > 0 ? e.left : e.right))
    return strip([{ line: offset, width: 0.14 }], 0.36)
  })), new THREE.MeshStandardMaterial({ color: '#8d8f92', roughness: 0.35, metalness: 0.9 }))
  scene.add(batch.build())

  const at = Object.fromEntries(PLACES.map(place => {
    const [x, y] = toMetres(place)
    return [place.name, new THREE.Vector3(x, 0, -y)]
  }))
  const gate = createArchGate()
  gate.position.add(at['Arch Gate'])
  for (const [x1, z1, x2, z2] of [[-19, -3, -11.3, 3], [-2.1, -2, 2.1, 2], [11.3, -3, 19, 3], [-28, 8.2, -22, 9.8], [11.5, 5.7, 20.5, 7.3], [-0.3, 11.8, 2.3, 14.2]]) solid(gate, x1, z1, x2, z2)
  const signal = createGantry()
  const junction = at['Guduvanchery Signal']
  // The map pin sits on the service road; the shop stands beside it, facing GST Road.
  const cafe = createCoffeeHouse()
  cafe.position.copy(at['Coffee House']).add(new THREE.Vector3(11.5, 0, 12))
  cafe.rotation.y = Math.atan2(-0.69, -0.72)
  for (const [x1, z1, x2, z2] of [[-7, -4.2, 7, -3.8], [-7.2, -4, -6.8, 4], [6.8, -4, 7.2, 4], [-7, 7.8, -1.2, 8.2], [1.2, 7.8, 7, 8.2], [-2.5, -2.4, 4.5, -1.4]]) solid(cafe, x1, z1, x2, z2, z2 < 5)
  scene.add(gate, signal, cafe)
  for (const [color, east, south, turn] of [['#efae1a', -13, -11, 0.5], ['#f8bf2a', -14, 15, 1.4], ['#e9a619', -14, 19, 1.32]]) {
    const car = parked('auto', color)
    car.position.copy(at['Arch Gate']).add(new THREE.Vector3(east, 0.45, south))
    car.rotation.y = turn
    solid(car, -1.35, -0.65, 1.35, 0.65, false)
    scene.add(car)
  }

  // Trees, kerbs and hedges keep off roads, buildings and these open areas: [x, y, half width, half depth].
  const open = [
    [at['Arch Gate'], 32, 34], [at['Vendhar Square'], 26, 75], [at['Tech Park'], 60, 32],
    [at['Java Green'], 26, 35], [at['Chola statue'], 11, 11], [at['Abode Valley'], 30, 40],
    [cafe.position, 20, 20], [junction, 25, 25],
  ].map(([p, w, d]) => [p.x - w, -p.z - d, p.x + w, -p.z + d])
  const isOpen = ({ x, y }) => open.some(([x1, y1, x2, y2]) => x > x1 && x < x2 && y > y1 && y < y2)
  const boxes = buildings.map(({ bounds: b }) => [
    ...toMetres({ lat: b.minlat, lon: b.minlon }), ...toMetres({ lat: b.maxlat, lon: b.maxlon }),
  ])
  const inWater = tagged('natural').flatMap(polygons).map(({ outer }) => outer)
  const wet = ({ x, y }) => {
    const p = { lon: lon0 + x / perLon, lat: lat0 + y / 111320 }
    return inWater.some(ring => contains(ring, p))
  }
  const clearance = roadIndex([...roads, ...rails])
  const random = createRandom(11)
  const inBuilding = (p, margin) => boxes.some(([x1, y1, x2, y2]) => p.x > x1 - margin && p.x < x2 + margin && p.y > y1 - margin && p.y < y2 + margin)
  const streetRoads = roads.filter(road => road.kind !== 'path' && !road.trunk)

  // Tea stalls: closest free roadside to each wanted spot, counter towards the road.
  const stalls = []
  for (const [lat, lon] of TEA_SPOTS) {
    const [wx, wy] = toMetres({ lat, lon })
    let best
    for (const road of streetRoads) for (const side of [-1, 1]) for (const p of along(road.line, 4, side * (road.width / 2 + 5.2))) {
      const distance = Math.hypot(p.x - wx, p.y - wy)
      if (distance > 160 || (best && distance >= best.distance)) continue
      if (clearance(p.x, p.y) < 4.4 || inBuilding(p, 3.5) || wet(p) || isOpen(p)) continue
      if (stalls.some(s => Math.hypot(s.x - p.x, s.y - p.y) < 40)) continue
      best = { ...p, distance, facing: p.angle + (side > 0 ? 0 : Math.PI) }
    }
    if (!best) continue
    const stall = createTeaStall(random)
    stall.position.set(best.x, 0.05, -best.y)
    stall.rotation.y = best.facing
    solid(stall, -2, -1.3, 2, 1.1, false)
    scene.add(stall)
    stalls.push({ group: stall, x: best.x + Math.sin(best.facing) * 2.6, y: best.y - Math.cos(best.facing) * 2.6 })
    open.push([best.x - 6, best.y - 6, best.x + 6, best.y + 6])
  }

  // Yellow college buses parked on the service road, as in Street View.
  const [busX, busY] = toMetres({ lat: 12.8225597, lon: 80.0388562 })
  const busLane = roads.filter(road => road.service).flatMap(road => along(road.line, 13, -(road.width / 2 + 1.6)))
    .filter(p => Math.hypot(p.x - busX, p.y - busY) < 90 && clearance(p.x, p.y) > 0.2 && !inBuilding(p, 2)).slice(0, 4)
  for (const p of busLane) {
    const bus = parked('bus', '#f0b51c', 'SRM   •   CAMPUS SHUTTLE')
    bus.position.set(p.x, 0.1, -p.y)
    bus.rotation.y = p.angle
    solid(bus, -5.2, -1.25, 5.2, 1.25)
    scene.add(bus)
    open.push([p.x - 7, p.y - 7, p.x + 7, p.y + 7])
  }
  const graph = buildGraph(roads)
  // Every named place gets a reachable point on a walkable road.
  const placeSpots = Object.fromEntries(PLACES.map(({ name }) => {
    const aim = name === 'Tech Park' ? { x: entrance.x - 12, y: entrance.y - 5 } : { x: at[name].x, y: -at[name].z }
    const n = graph[nearest(graph, aim.x, aim.y, n => n.edges.some(e => !e.trunk && e.kind !== 'path') && (name === 'Tech Park' ? !colliders.push(n.x, n.y, 1).hit : !inBuilding(n, 1.5)))]
    return [name, { x: n.x, y: n.y }]
  }))
  placeSpots['Tech Park entrance'] = entrance
  const updateStops = buildStops(scene, solid, placeSpots)
  const cart = addJuiceCart(scene, placeSpots['Paari Hostel'], colliders)
  const canPlant = p => clearance(p.x, p.y) > 1.2 && !isOpen(p) && !wet(p) &&
    !boxes.some(([x1, y1, x2, y2]) => p.x > x1 - 2.5 && p.x < x2 + 2.5 && p.y > y1 - 2.5 && p.y < y2 + 2.5)
  const vary = p => ({
    ...p, x: p.x + random() * 2 - 1, y: p.y + random() * 2 - 1, angle: random() * 6.3, scale: 0.8 + random() * 0.55,
    color: new THREE.Color().setHSL(0.22 + random() * 0.08, 0.35, 0.72 + random() * 0.2),
  })
  const drivable = roads.filter(road => road.kind !== 'path')
  const verge = drivable.flatMap(road => {
    const campus = campusRoad(road)
    return [-1, 1].flatMap(side => along(road.line, campus ? 7.5 : 26, side * (road.width / 2 + 3.4)))
      .filter(p => inCampus(p) ? random() < 0.9 : random() < 0.55)
  })
  const lawnEdge = tagged('leisure').flatMap(polygons).flatMap(({ outer }) => along(outer.map(toMetres), 9, 2))
  // Keep the roadside cart and its customers clear of procedural tree trunks.
  const spots = [...verge, ...lawnEdge].map(vary).filter(canPlant)
    .filter(p => Math.abs(p.x - cart.position.x) > 2.6 || Math.abs(p.y + cart.position.z) > 2.6)
  for (const [x, y] of [[-6,-61], [1,-64], [23,-59], [28,-62]]) {
    spots.push({ x, y, scale: 0.98, angle: x, color: new THREE.Color('#a5bc8a'), shade: true })
  }
  const isPalm = (p, i) => !p.shade && i % 9 === 0
  const planted = plant(spots.filter((p, i) => !isPalm(p, i)), spots.filter(isPalm))
  scene.add(...planted)

  // Black and white kerbs, with a hedge behind one side, as on the campus avenues.
  const kerbs = [], hedges = []
  for (const road of roads.filter(r => r.kind === 'minor' && campusRoad(r))) {
    for (const side of [-1, 1]) {
      along(road.line, 1, side * (road.width / 2 + 0.15)).forEach((p, i) => {
        if (!inCampus(p) || isOpen(p) || clearance(p.x, p.y) < 0.1) return
        kerbs.push({ ...p, color: new THREE.Color(i % 2 ? '#f2f0ea' : '#1f1f20') })
        if (side < 0 && i % 2 === 0) hedges.push(p)
      })
    }
  }
  const stone = weathered(new THREE.MeshStandardMaterial({ roughness: 0.9 }))
  scene.add(scatter(new THREE.BoxGeometry(1, 0.42, 0.3).translate(0, 0.21, 0), stone, kerbs))
  const hedgeSpots = hedges.map(p => ({ ...p, x: p.x + Math.sin(p.angle), y: p.y - Math.cos(p.angle) }))
    .filter(p => clearance(p.x, p.y) > 0.6 && !boxes.some(([x1, y1, x2, y2]) => p.x > x1 && p.x < x2 && p.y > y1 && p.y < y2))
  scene.add(scatter(new THREE.BoxGeometry(2.05, 0.9, 0.9).translate(0, 0.45, 0),
    new THREE.MeshStandardMaterial({ ...surface('leafy_grass', [1.6, 0.8]), color: '#c3d493' }), hedgeSpots))

  for (const t of spots) colliders.post(t.x, t.y, 0.3)

  // Scanned undergrowth below the trees, and the clutter found on every Indian roadside.
  // Detailed scans are only drawn close up.
  const props = (name, items, pick) => {
    for (const [g, m] of propParts(name, pick)) {
      const group = scatter(g, m, items, 0.1, 50)
      closeUps.push(...group.children)
      scene.add(group)
    }
  }
  const beside = (p, d) => ({ ...p, x: p.x + Math.cos(p.angle) * d, y: p.y + Math.sin(p.angle) * d, color: undefined })
  const under = spots.filter((_, i) => i % 5 === 0).map(p => ({ ...beside(p, 1.3), scale: 0.7 + random() * 0.6 })).filter(p => clearance(p.x, p.y) > 0.7)
  props('fern_02', under.filter((_, i) => i % 2), n => n.endsWith('_c'))
  props('shrub_02', under.filter((_, i) => i % 6 === 0), n => n.endsWith('_d'))
  const kerbside = streetRoads.flatMap(road => along(road.line, 46, road.width / 2 + 1.3))
    .filter(p => clearance(p.x, p.y) > 0.9 && !inBuilding(p, 0.6) && !isOpen(p) && !wet(p))
  // Things that can be knocked over; loose.js draws and moves them.
  const loose = kerbside.flatMap((p, i) => {
    const near = (d, side = 0) => ({ x: p.x + Math.cos(p.angle) * d - Math.sin(p.angle) * side, y: p.y + Math.sin(p.angle) * d + Math.cos(p.angle) * side, angle: random() * 6 })
    if (i % 5 === 1) return [{ ...near(0), kind: 'bag' }, ...(i % 2 ? [{ ...near(0.8, 0.2), kind: 'bag' }] : [])]
    if (i % 5 === 3) return inCampus(p) ? [{ ...near(0), kind: 'bin' }] : [{ ...near(0), kind: 'drum' }, { ...near(0.75), kind: 'drum' }]
    if (i % 5 === 0 && !inCampus(p)) return [0, 1, 2].map(n => ({ ...near(0), up: n * 0.3, kind: 'crate' })).slice(0, 1 + (i % 3))
    return []
  })
  for (const { group } of stalls) for (const [x, z, turn] of [[-2.6, 2.6, 0.4], [1.2, 3.9, 2.8], [2.9, 4.3, 3.6], [-3.1, 3.7, 1]]) {
    const spot = group.localToWorld(new THREE.Vector3(x, 0, z))
    if (clearance(spot.x, -spot.z) > 0.4) loose.push({ x: spot.x, y: -spot.z, angle: turn + group.rotation.y, kind: 'chair' })
  }
  const cars = streetRoads.filter(r => r.kind === 'minor').flatMap(road => along(road.line, 120, road.width / 2 + 1.9))
    .filter(p => clearance(p.x, p.y) > 1.4 && !inBuilding(p, 1.6) && !isOpen(p) && !wet(p)).filter((_, i) => i % 11 === 0)
    .map(p => ({ ...p, angle: p.angle + Math.PI / 2 }))
  props('covered_car', cars)
  for (const p of cars) colliders.post(p.x, p.y, 1.3)
  // Campus boundary: low wall with iron railing, open wherever a road passes.
  const boundary = elements.find(e => e.id === CAMPUS_BOUNDARY).geometry.map(toMetres)
  const fence = along(boundary, 3, 0).filter(p => clearance(p.x, p.y) > 1.6 && !inBuilding(p, 0) && !isOpen(p) && !wet(p))
  scene.add(scatter(new THREE.BoxGeometry(3.02, 0.9, 0.3).translate(0, 0.45, 0),
    weathered(new THREE.MeshStandardMaterial({ color: '#c9bba9', roughness: 1 })), fence))
  scene.add(scatter(new THREE.PlaneGeometry(3.02, 1.5).translate(0, 1.6, 0),
    new THREE.MeshStandardMaterial({ map: railingTexture(), alphaTest: 0.5, side: THREE.DoubleSide, metalness: 0.4, roughness: 0.6 }), fence))
  for (const p of fence) {
    const dx = Math.cos(p.angle) * 1.5, dy = Math.sin(p.angle) * 1.5
    colliders.wall(p.x - dx, p.y - dy, p.x + dx, p.y + dy, false)
  }

  // Lamps in the highway median and along campus roads. angle: arm points over the road.
  const lamps = []
  const addLamps = (list, spacing, side, height) => {
    for (const road of list) for (const p of along(road.line, spacing, side * (road.width / 2 + 0.7))) {
      if (clearance(p.x, p.y) < 0.35 || inBuilding(p, 0.5) || isOpen(p)) continue
      if (lamps.some(l => Math.hypot(l.x - p.x, l.y - p.y) < spacing * 0.6)) continue
      lamps.push({ x: p.x, y: p.y, angle: p.angle + (side > 0 ? 0 : Math.PI), height })
    }
  }
  addLamps(roads.filter(road => road.trunk), 36, -1, 9)
  addLamps(roads.filter(road => road.kind === 'minor' && campusRoad(road)), 30, 1, 6.5)
  addLamps(roads.filter(road => road.kind === 'main' && !road.trunk && !road.service), 42, 1, 7.5)
  for (const height of [9, 6.5, 7.5]) {
    const group = lamps.filter(l => l.height === height)
    scene.add(scatter(lampPole(height), tintedMaterial, group), scatter(lampHead(height), lampMaterial, group))
  }
  for (const l of lamps) colliders.post(l.x, l.y, 0.12)

  // Power lines beside the service roads.
  const wires = [], poles = []
  for (const road of roads.filter(road => road.service)) {
    let last
    for (const p of along(road.line, 34, road.width / 2 + 1.6)) {
      if (clearance(p.x, p.y) < 0.5 || inBuilding(p, 0.3) || isOpen(p)) { last = undefined; continue }
      poles.push(p)
      if (last) for (const offset of [-0.8, 0, 0.8]) {
        const end = q => new THREE.Vector3(q.x - Math.sin(q.angle) * offset, 8.2, -(q.y + Math.cos(q.angle) * offset))
        const a = end(last), b = end(p)
        for (let i = 0; i < 6; i++) for (const t of [i / 6, (i + 1) / 6]) {
          const v = a.clone().lerp(b, t)
          wires.push(v.x, v.y - Math.sin(t * Math.PI) * 0.9, v.z)
        }
      }
      last = p
    }
  }
  scene.add(scatter(powerPole(), tintedMaterial, poles))
  for (const p of poles) colliders.post(p.x, p.y, 0.16)
  const wire = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(wires, 3))
  scene.add(new THREE.LineSegments(wire, new THREE.LineBasicMaterial({ color: '#17181a' })))

  // Signal pole goes in the median: halfway between this carriageway and the closest opposite one.
  const here = nearest(graph, junction.x, -junction.z, n => n.edges.some(e => e.trunk && !e.wrong))
  const flow = Math.atan2(graph[graph[here].edges.find(e => e.trunk && !e.wrong).to].y - graph[here].y,
    graph[graph[here].edges.find(e => e.trunk && !e.wrong).to].x - graph[here].x)
  signal.position.set(graph[here].x + Math.sin(flow) * 7, 0, -(graph[here].y - Math.cos(flow) * 7))
  signal.rotation.y = flow
  colliders.post(signal.position.x, -signal.position.z, 0.7)
  // Concrete barriers up the median on both sides of the signal.
  const barriers = [-1, 1].flatMap(way => Array.from({ length: 9 }, (_, i) => ({
    x: signal.position.x + Math.cos(flow) * way * (9 + i * 3), y: -signal.position.z + Math.sin(flow) * way * (9 + i * 3), angle: flow,
  }))).filter(p => clearance(p.x, p.y) > 0.3)
  for (const [g, m] of propParts('concrete_road_barrier_02')) {
    g.computeBoundingBox()
    const size = g.boundingBox.getSize(new THREE.Vector3())
    scene.add(scatter(size.z > size.x ? g.rotateY(Math.PI / 2) : g, m, barriers, 0.1))
  }
  for (const p of barriers) colliders.post(p.x, p.y, 0.6)
  // Cows own the roadside.
  for (const p of along(streetRoads.find(r => r.service).line, 90, -5).filter(p => clearance(p.x, p.y) > 1.5 && !inBuilding(p, 1.5)).slice(0, 6)) {
    const cow = createAnimal('Cow_Brown_01')
    cow.position.set(p.x, 0.1, -p.y)
    cow.rotation.y = random() * 6.3
    colliders.post(p.x, p.y, 0.8)
    scene.add(cow)
  }

  // Speed breakers on the smaller roads, away from junctions.
  const HUMP = 0.75, breakers = streetRoads.filter(r => r.kind === 'minor').flatMap(road => along(road.line, 85, 0).map(p => ({ ...p, width: road.width })))
    .filter((p, i) => i % 2 && clearance(p.x, p.y) < -1.5 && !isOpen(p) && !graph.some(n => Math.hypot(n.x - p.x, n.y - p.y) < 13 && n.edges.length !== 2))
  const humps = new Map(), HUMP_CELL = 16, humpKey = (x, y) => `${Math.floor(x / HUMP_CELL)},${Math.floor(y / HUMP_CELL)}`
  const rise = d => 0.11 * Math.cos((d / HUMP) * Math.PI / 2) ** 2
  const humpShapes = breakers.map(p => {
    for (const dx of [-8, 0, 8]) for (const dy of [-8, 0, 8]) {
      const key = humpKey(p.x + dx, p.y + dy)
      if (!humps.has(key)) humps.set(key, new Set())
      humps.get(key).add(p)
    }
    const strip = new THREE.PlaneGeometry(HUMP * 2, p.width, 12, Math.max(4, Math.round(p.width / 0.5))).rotateX(-Math.PI / 2).toNonIndexed(), at = strip.attributes.position, tint = []
    for (let i = 0; i < at.count; i += 3) {
      const row = Math.floor((at.getZ(i) + at.getZ(i + 1) + at.getZ(i + 2)) / 3 / 0.5)
      for (let v = 0; v < 3; v++) tint.push(...(row % 2 ? [0.85, 0.6, 0.05] : [0.045, 0.045, 0.05]))
    }
    for (let i = 0; i < at.count; i++) at.setY(i, rise(at.getX(i)))
    strip.setAttribute('color', new THREE.Float32BufferAttribute(tint, 3))
    strip.computeVertexNormals()
    return strip.rotateY(p.angle).translate(p.x, clearance.heightAt(p.x, p.y) + 0.004, -p.y)
  })
  if (humpShapes.length) {
    const strip = new THREE.Mesh(mergeGeometries(humpShapes), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 }))
    strip.receiveShadow = true
    scene.add(strip)
  }
  const bumpAt = (x, y) => {
    let high = 0
    for (const p of humps.get(humpKey(x, y)) ?? []) {
      const dx = x - p.x, dy = y - p.y, d = Math.abs(dx * Math.cos(p.angle) + dy * Math.sin(p.angle))
      if (d < HUMP && Math.abs(-dx * Math.sin(p.angle) + dy * Math.cos(p.angle)) < p.width / 2) high = Math.max(high, rise(d))
    }
    return high
  }

  // Road works: a line of cones along one edge, with drums at the ends.
  const works = []
  for (const name of ['Arch Gate', 'Tech Park', 'Paari Hostel', 'Vendhar Square', 'Estancia Apartments', 'Abode Valley', 'Coffee House', 'Guduvanchery Signal']) {
    const options = streetRoads.filter(r => r.width > 4.5).flatMap(road => along(road.line, 6, -(road.width / 2 - 0.35)).map((p, i, all) => ({ ...p, row: all.slice(i, i + 4) })))
      .filter(p => p.row.length === 4 && p.row.every(q => Math.abs(clearance(q.x, q.y) + 0.35) < 0.2 && !isOpen(q) && Math.abs(Math.sin(q.angle - p.angle)) < 0.15))
      .filter(p => works.every(w => Math.hypot(w.x - p.x, w.y - p.y) > 45))
    const place = at[name], gap = p => Math.abs(Math.hypot(p.x - place.x, p.y + place.z) - 45)
    const best = options.sort((a, b) => gap(a) - gap(b))[0]
    if (!best) continue
    works.push(best)
    for (let i = 0; i < 9; i++) loose.push({ x: best.x + Math.cos(best.angle) * i * 2.1, y: best.y + Math.sin(best.angle) * i * 2.1, kind: 'cone' })
    loose.push({ x: best.x - Math.cos(best.angle) * 1.6, y: best.y - Math.sin(best.angle) * 1.6, kind: 'drum' })
  }

  addAvenue(scene, placeSpots['Paari Hostel'], colliders, clearance.heightAt)
  const [west, south] = toMetres({ lat: bounds.minlat, lon: bounds.minlon })

  return {
    labels, loose, breakers, bumpAt, cart, plantable: (x, y) => clearance(x, y) > 0.25 && !inBuilding({ x, y }, 0.3) && !isOpen({ x, y }) && !wet({ x, y }),
    colliders, closeUps, foliage: planted.slice(0, 2).flatMap(group => group.children), graph, clearance, inCampus, roads, stalls, lamps, at, signMaterial, roadMaterials,
    spots: placeSpots, updateStops, signal: { x: signal.position.x, y: -signal.position.z, flow, show: signal.userData.show },
    bounds: { west, south }, buildings: boxes,
    shapes: {
      buildings: buildings.flatMap(polygons).map(({ outer }) => outer.map(toMetres)),
      water: tagged('natural').flatMap(polygons).map(({ outer }) => outer.map(toMetres)),
      parks: tagged('leisure').flatMap(polygons).map(({ outer }) => outer.map(toMetres)),
    },
    // Feet height: raised paving at the gate and Vendhar Square, road crown, or bare ground.
    heightAt(x, y) {
      if (x > -12 && x < 30 && y > -67 && y < -53) return 0.075
      if (Math.hypot(x + 177, y + 78) < 7.8) return 0.11
      const g = at['Arch Gate'], v = at['Vendhar Square']
      if (x > g.x - 21 && x < g.x - 1 && Math.abs(y + g.z) < 27) return 0.48
      if (x > v.x - 21 && x < v.x + 7 && Math.abs(y + v.z) < 67) return 0.42
      if (Math.abs(x - entrance.x) < 13 && y > entrance.y - 1.4 && y < entrance.y + 6.6) return 0.31
      return clearance.heightAt(x, y)
    },
  }
}

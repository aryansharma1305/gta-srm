import * as THREE from 'three'
import { photo } from './assets.js'

// Seeded so the campus looks the same on every load.
export function createRandom(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function canvasTexture(width, height, draw, { color = true, repeat } = {}) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  draw(canvas.getContext('2d'), width, height)
  const map = new THREE.CanvasTexture(canvas)
  if (color) map.colorSpace = THREE.SRGBColorSpace
  if (repeat) {
    map.wrapS = map.wrapT = THREE.RepeatWrapping
    map.repeat.set(...repeat)
  }
  map.anisotropy = 8
  return map
}

function speckle(ctx, w, h, colors, count, size, random) {
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = colors[Math.floor(random() * colors.length)]
    ctx.fillRect(random() * w, random() * h, 1 + random() * size, 1 + random() * size)
  }
}

// One tile is the full road width by 12 m: scanned asphalt with worn paint on top.
export const roadTexture = marked => canvasTexture(512, 1024, (ctx, w, h) => {
  const random = createRandom(2), scan = photo(marked ? 'asphalt_02_Diffuse' : 'worn_asphalt_Diffuse')
  for (let y = 0; y < h; y += 256) for (let x = 0; x < w; x += 256) ctx.drawImage(scan, x, y, 256, 256)
  // Oil line in each lane, dust at both edges, old repair patches.
  for (const [x, color, width] of [[0.27, '#00000030', 0.1], [0.73, '#00000030', 0.1], [0, '#a58a6680', 0.09], [1, '#a58a6680', 0.09]]) {
    const g = ctx.createLinearGradient((x - width) * w, 0, (x + width) * w, 0)
    g.addColorStop(0, color.slice(0, 7) + '00')
    g.addColorStop(0.5, color)
    g.addColorStop(1, color.slice(0, 7) + '00')
    ctx.fillStyle = g
    ctx.fillRect((x - width) * w, 0, width * 2 * w, h)
  }
  ctx.fillStyle = '#1a1a1c4a'
  for (let i = 0; i < 3; i++) ctx.fillRect((0.1 + random() * 0.65) * w, random() * h * 0.8, w * (0.08 + random() * 0.14), h * (0.05 + random() * 0.12))
  if (!marked) return
  const paint = document.createElement('canvas')
  paint.width = w
  paint.height = h
  const p = paint.getContext('2d')
  p.fillStyle = '#d9d5c8'
  p.fillRect(w * 0.035, 0, w * 0.016, h)
  p.fillRect(w * 0.949, 0, w * 0.016, h)
  p.fillRect(w * 0.491, 0, w * 0.018, h * 0.4)
  // Tyres have rubbed parts of the paint away.
  p.globalCompositeOperation = 'destination-out'
  speckle(p, w, h, ['#000', '#0008', '#0004'], 9000, 4, random)
  ctx.globalAlpha = 0.85
  ctx.drawImage(paint, 0, 0)
}, { repeat: [1, 1] })

// Four kinds of 4 m by 3.5 m bay side by side: plain window, window with AC box, grille with washing line, bathroom louvre.
// The wall shader picks one per bay, so no two walls repeat the same grid.
const BAY_W = 512, BAY_H = 448
export function facadeTextures() {
  const bays = (draw, options) => canvasTexture(BAY_W * 4, BAY_H, ctx => {
    for (let i = 0; i < 4; i++) {
      ctx.save()
      ctx.translate(i * BAY_W, 0)
      ctx.beginPath()
      ctx.rect(0, 0, BAY_W, BAY_H)
      ctx.clip()
      draw(ctx, i)
      ctx.restore()
    }
  }, options)
  const [x, y, w, h] = [132, 106, 248, 214] // window hole
  const map = bays((ctx, i) => {
    ctx.fillStyle = '#efece5'
    ctx.fillRect(0, 0, BAY_W, BAY_H)
    ctx.fillStyle = '#b8b0a3' // floor slab line
    ctx.fillRect(0, BAY_H - 12, BAY_W, 12)
    ctx.fillStyle = '#00000026'
    ctx.fillRect(0, BAY_H - 15, BAY_W, 3)
    if (i === 3) {
      ctx.fillStyle = '#6d6a64'
      ctx.fillRect(206, 120, 100, 92)
      for (let n = 0; n < 7; n++) {
        ctx.fillStyle = n % 2 ? '#a9b4b8' : '#7f8d93'
        ctx.fillRect(212, 126 + n * 12, 88, 9)
      }
      ctx.fillStyle = '#8d8a83' // drain pipe
      ctx.fillRect(404, 0, 15, BAY_H)
      ctx.fillStyle = '#00000040'
      ctx.fillRect(419, 0, 6, BAY_H)
      return
    }
    ctx.fillStyle = '#00000055' // shade under the concrete sun hood
    ctx.fillRect(x - 6, y - 4, w + 12, 40)
    ctx.fillStyle = '#d9d4ca'
    ctx.fillRect(x - 20, y - 28, w + 40, 24)
    ctx.fillStyle = '#c4beb2'
    ctx.fillRect(x - 14, y + h, w + 28, 13)
    ctx.fillStyle = ['#e9e8e4', '#6b5140', '#3c4145'][i]
    ctx.fillRect(x, y, w, h)
    for (const half of [0, 1]) {
      const gx = x + 10 + half * (w / 2 - 3), gw = w / 2 - 17
      const glass = ctx.createLinearGradient(gx, y, gx + gw, y + h)
      glass.addColorStop(0, '#20282d')
      glass.addColorStop(0.5, '#3f4e55')
      glass.addColorStop(1, '#161c20')
      ctx.fillStyle = glass
      ctx.fillRect(gx, y + 10, gw, h - 20)
      if ((i + half) % 2 === 0) { // half-drawn curtain behind the glass
        ctx.fillStyle = ['#a78e6c88', '#5d7c9288', '#97605888'][i]
        for (let c = 0; c < 5; c++) ctx.fillRect(gx + c * 13, y + 10, 9, h - 20)
      }
    }
    ctx.fillStyle = '#26282a'
    if (i !== 1) for (let n = 1; n < 12; n++) ctx.fillRect(x + (n * w) / 12, y + 6, 3, h - 12) // safety grille
    if (i !== 1) for (const n of [0.33, 0.66]) ctx.fillRect(x + 4, y + h * n, w - 8, 3)
    if (i === 1) {
      ctx.fillStyle = '#d5d5d0' // outdoor AC unit
      ctx.fillRect(x + 128, y + h + 22, 108, 66)
      ctx.fillStyle = '#55585a'
      ctx.beginPath()
      ctx.arc(x + 170, y + h + 55, 26, 0, 7)
      ctx.fill()
      ctx.fillStyle = '#00000050'
      ctx.fillRect(x + 128, y + h + 88, 108, 9)
    }
    if (i === 2) ['#b8433a', '#e8e4d8', '#3f6b96', '#d8a23c'].forEach((color, n) => {
      ctx.fillStyle = color
      ctx.fillRect(x + 6 + n * 60, y + h + 14, 46, 44 + (n % 2) * 18)
    })
    // Rain has washed dirt off the sill.
    const drip = ctx.createLinearGradient(0, y + h, 0, BAY_H)
    drip.addColorStop(0, '#5a4c3a48')
    drip.addColorStop(1, '#5a4c3a00')
    ctx.fillStyle = drip
    for (const [dx, dw] of [[-12, 13], [30, 8], [w - 40, 9], [w - 2, 14]]) ctx.fillRect(x + dx, y + h + 12, dw, BAY_H - y - h)
  })
  const holes = (ctx, i) => {
    if (i === 3) return ctx.fillRect(206, 120, 100, 92)
    ctx.fillRect(x + 10, y + 10, w / 2 - 17, h - 20)
    ctx.fillRect(x + w / 2 + 7, y + 10, w / 2 - 17, h - 20)
  }
  const roughnessMap = bays((ctx, i) => {
    ctx.fillStyle = '#eeeeee'
    ctx.fillRect(0, 0, BAY_W, BAY_H)
    ctx.fillStyle = '#1c1c1c'
    holes(ctx, i)
  }, { color: false })
  const normalMap = normalTexture(BAY_W * 4, BAY_H, ctx => {
    for (let i = 0; i < 4; i++) {
      ctx.save()
      ctx.translate(i * BAY_W, 0)
      ctx.fillStyle = '#909090'
      ctx.fillRect(0, 0, BAY_W, BAY_H)
      ctx.fillStyle = '#b8b8b8'
      ctx.fillRect(0, BAY_H - 12, BAY_W, 12)
      if (i < 3) {
        ctx.fillStyle = '#f0f0f0'
        ctx.fillRect(x - 20, y - 28, w + 40, 24)
        ctx.fillRect(x - 14, y + h, w + 28, 13)
        ctx.fillStyle = '#505050'
        ctx.fillRect(x, y, w, h)
      }
      ctx.fillStyle = '#181818'
      holes(ctx, i)
      ctx.restore()
    }
  }, 2.4)
  for (const t of [map, roughnessMap, normalMap]) t.wrapT = THREE.ClampToEdgeWrapping
  return { map, roughnessMap, normalMap }
}

// Swaps plain texture lookups for a per-bay pick. Wall uv is in metres with v = 1 - height.
export function facadeShader(shader) {
  shader.uniforms.glowing = facadeGlow
  shader.fragmentShader = shader.fragmentShader
    .replace('void main() {', `uniform float glowing;
      vec2 bayCell; vec2 bayAt; vec2 bayDx; vec2 bayDy; float bayDice;
      vec4 bay(sampler2D t) { return textureGrad(t, bayAt, bayDx, bayDy); }
      void main() {
        vec2 wall = vec2(vMapUv.x / 4.0, (1.0 - vMapUv.y) / 3.5);
        bayCell = floor(wall);
        bayDice = wHash(bayCell + 17.3);
        float kind = bayDice < 0.44 ? 0.0 : bayDice < 0.66 ? 1.0 : bayDice < 0.86 ? 2.0 : 3.0;
        bayAt = vec2((clamp(fract(wall.x), 0.003, 0.997) + kind) / 4.0, clamp(fract(wall.y), 0.003, 0.997));
        bayDx = dFdx(wall) * vec2(0.25, 1.0); bayDy = dFdy(wall) * vec2(0.25, 1.0);`)
    .replace('#include <map_fragment>', 'diffuseColor *= bay(map);')
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * bay(roughnessMap).g;')
    .replace('#include <normal_fragment_maps>', `vec3 mapN = bay(normalMap).xyz * 2.0 - 1.0; mapN.xy *= normalScale; vec3 bumped = tbn * mapN; if (dot(bumped, bumped) > 1e-6) normal = normalize(bumped);`)
    .replace('#include <emissivemap_fragment>', `
      float litRoom = step(0.62, wHash(bayCell * 1.7 + 3.1)) * step(roughnessFactor, 0.35);
      vec3 lampTint = mix(vec3(1.0, 0.66, 0.33), vec3(0.85, 0.93, 1.0), step(0.7, bayDice));
      totalEmissiveRadiance = litRoom * lampTint * glowing * (0.45 + 0.55 * wHash(bayCell + 9.0));`)
}
export const facadeGlow = { value: 0 }

// Leaf clusters cut from a photo-scanned plant.
export const leafTexture = () => canvasTexture(1024, 1024, (ctx, w, h) => {
  const random = createRandom(4), scan = photo('leaves'), k = scan.width / 500
  const cuts = [[88, 145, 66, 282], [260, 156, 46, 270]].map(([sx, sy, sw, sh]) => {
    const leaf = document.createElement('canvas')
    leaf.width = sw * 2
    leaf.height = sh * 2
    const c = leaf.getContext('2d')
    c.beginPath()
    c.moveTo(sw, 0)
    c.bezierCurveTo(sw * 2.1, sh * 0.7, sw * 1.9, sh * 1.6, sw, sh * 2)
    c.bezierCurveTo(sw * 0.1, sh * 1.6, -sw * 0.1, sh * 0.7, sw, 0)
    c.clip()
    c.filter = 'brightness(1.25) saturate(1.7)'
    c.drawImage(scan, sx * k, sy * k, sw * k, sh * k, 0, 0, sw * 2, sh * 2)
    return leaf
  })
  for (let i = 0; i < 620; i++) {
    const r = Math.sqrt(random()) * 420, a = random() * 6.283, long = 74 + random() * 46
    ctx.save()
    ctx.translate(w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r)
    ctx.rotate(a + Math.PI / 2 + (random() - 0.5) * 2)
    const wide = long * 0.34
    ctx.drawImage(cuts[i % 2], -wide / 2, -long / 2, wide, long)
    // Leaves drawn early sit deeper in the crown.
    ctx.globalCompositeOperation = 'source-atop'
    ctx.globalAlpha = 0.45 * (1 - i / 620)
    ctx.fillStyle = '#0c1606'
    ctx.fillRect(-wide / 2, -long / 2, wide, long)
    ctx.restore()
  }
})

// Palm frond: thin leaflets with sky between them.
export const frondTexture = () => canvasTexture(256, 1024, (ctx, w, h) => {
  const random = createRandom(6)
  ctx.lineCap = 'round'
  for (let y = 20; y < h - 20; y += 7) {
    const reach = 118 * Math.sin((Math.PI * (y + 150)) / (h + 190))
    for (const side of [-1, 1]) {
      ctx.strokeStyle = `hsl(${78 + random() * 26} ${34 + random() * 16}% ${17 + random() * 17}%)`
      ctx.lineWidth = 4 + random() * 2.5
      ctx.beginPath()
      ctx.moveTo(w / 2, y)
      ctx.quadraticCurveTo(w / 2 + side * reach * 0.6, y - 18, w / 2 + side * reach * (0.85 + random() * 0.15), y - 46 - random() * 26)
      ctx.stroke()
    }
  }
  ctx.strokeStyle = '#7c7a48'
  ctx.lineWidth = 7
  ctx.beginPath()
  ctx.moveTo(w / 2, 0)
  ctx.lineTo(w / 2, h)
  ctx.stroke()
})

// Turns a painted height map (white = high) into a tangent-space normal map.
export function normalTexture(width, height, draw, strength, options) {
  return canvasTexture(width, height, (ctx, w, h) => {
    draw(ctx, w, h)
    const { data } = ctx.getImageData(0, 0, w, h)
    const at = (x, y) => data[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255
    const out = ctx.createImageData(w, h)
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const dx = (at(x - 1, y) - at(x + 1, y)) * strength, dy = (at(x, y + 1) - at(x, y - 1)) * strength
        const length = Math.hypot(dx, dy, 1), i = (y * w + x) * 4
        out.data[i] = ((dx / length) * 0.5 + 0.5) * 255
        out.data[i + 1] = ((dy / length) * 0.5 + 0.5) * 255
        out.data[i + 2] = (0.5 / length + 0.5) * 255
        out.data[i + 3] = 255
      }
    }
    ctx.putImageData(out, 0, 0)
  }, { ...options, color: false })
}

export const grainNormal = (repeat, strength = 1.2, cracks = 0) => normalTexture(256, 256, (ctx, w, h) => {
  const random = createRandom(9)
  ctx.fillStyle = '#808080'
  ctx.fillRect(0, 0, w, h)
  speckle(ctx, w, h, ['#ffffff40', '#00000040', '#a0a0a060'], 14000, 2, random)
  ctx.strokeStyle = '#101010'
  for (let i = 0; i < cracks; i++) {
    let x = random() * w, y = random() * h
    ctx.beginPath()
    ctx.moveTo(x, y)
    for (let n = 0; n < 9; n++) ctx.lineTo((x += random() * 26 - 13), (y += random() * 20 - 4))
    ctx.stroke()
  }
}, strength, { repeat })

export const railingTexture = () => canvasTexture(128, 128, (ctx, w, h) => {
  ctx.fillStyle = '#4a3b33'
  for (let x = 4; x < w; x += 16) {
    ctx.fillRect(x, 10, 6, h - 10)
    ctx.beginPath(); ctx.moveTo(x - 1, 12); ctx.lineTo(x + 3, 0); ctx.lineTo(x + 7, 12); ctx.fill()
  }
  ctx.fillRect(0, 24, w, 6)
  ctx.fillRect(0, h - 22, w, 6)
})

const SHOPS = [
  ['டீ  •  TEA & BAJJI', '#b3261e', '#ffe9a8'], ['AMBUR BIRYANI', '#0d5c2f', '#ffd84d'], ['XEROX • RECORD BINDING', '#14489c', '#ffffff'],
  ['MOBILE WORLD', '#e65a00', '#ffffff'], ['MEDICALS', '#ffffff', '#0b7a3b'], ['FRESH LIME • SODA', '#f0b400', '#7a1020'],
  ['இட்லி  •  IDLI DOSA', '#7a1020', '#ffe9a8'], ['BAKERY', '#5a2d14', '#ffd9a0'], ['SALON', '#111111', '#f5f5f5'],
  ['FANCY STORE', '#a01870', '#ffffff'], ['மெஸ்  •  STUDENT MESS', '#0a6e78', '#ffffff'], ['PUNCTURE • BIKE SERVICE', '#1b1b1b', '#ffcc00'],
  ['STATIONERY', '#ffffff', '#1a3fa0'], ['PARCEL POINT', '#c21f1f', '#ffffff'], ['FRUIT SHOP', '#2c7d1f', '#ffffff'],
  ['PG & HOSTEL', '#ffcf1f', '#141414'],
]
export const SHOP_COUNT = SHOPS.length
// Four shop interiors side by side: back wall, stocked shelves, tube light, counter.
export const SHOP_ROOMS = 4
export const shopRooms = () => canvasTexture(2048, 256, (ctx, _, h) => {
  const random = createRandom(77), w = 512
  const goods = [['#b8402c', '#d99a2b', '#3e7a49', '#e6dcc4', '#7a4b2b'], ['#d8d8d2', '#4f7fa8', '#e8e2d2', '#a83a3a'], ['#c9772f', '#8b2f24', '#d9b45a', '#5a3a22'], ['#2f5f8f', '#c23b52', '#e0c23a', '#3f8f6a', '#efefef']]
  for (let room = 0; room < SHOP_ROOMS; room++) {
    const left = room * w, wall = ctx.createRadialGradient(left + w / 2, 30, 10, left + w / 2, 60, 330)
    wall.addColorStop(0, ['#f3dcae', '#e3ebe6', '#eec99a', '#e6e2d6'][room])
    wall.addColorStop(1, ['#6b4a2c', '#59645f', '#5e3b22', '#5d5a50'][room])
    ctx.fillStyle = wall
    ctx.fillRect(left, 0, w, h)
    for (let shelf = 0; shelf < 3; shelf++) {
      const y = 82 + shelf * 48
      for (let x = left + 14; x < left + w - 20;) {
        const wide = 7 + random() * 17, tall = 14 + random() * 22
        ctx.fillStyle = goods[room][Math.floor(random() * goods[room].length)]
        ctx.globalAlpha = 0.6 + random() * 0.4
        if (random() < 0.88) ctx.fillRect(x, y - tall, wide, tall)
        ctx.globalAlpha = 1
        x += wide + 2
      }
      ctx.fillStyle = '#4a3422'
      ctx.fillRect(left + 8, y, w - 16, 5)
    }
    // Shopkeeper behind the counter.
    const x = left + 120 + random() * 270
    ctx.fillStyle = '#6b4530'
    ctx.beginPath(); ctx.arc(x, 118, 15, 0, 7); ctx.fill()
    ctx.fillStyle = '#17130f'
    ctx.beginPath(); ctx.arc(x, 112, 15, Math.PI, 0); ctx.fill()
    ctx.fillStyle = ['#35506e', '#d9d4c6', '#7c2f2a', '#3f5a3c'][room]
    ctx.beginPath(); ctx.roundRect(x - 30, 134, 60, 90, 16); ctx.fill()
    ctx.fillStyle = '#5b3d26'
    ctx.fillRect(left, 208, w, 48)
    ctx.fillStyle = '#c9bfa9'
    ctx.fillRect(left, 202, w, 8)
    ctx.fillStyle = '#fffdf2'
    ctx.fillRect(left + w * 0.3, 14, w * 0.4, 7)
    ctx.fillStyle = '#241c15'
    ctx.fillRect(left, 0, 6, h)
    ctx.fillRect(left + w - 6, 0, 6, h)
  }
})
export const shopSigns = () => canvasTexture(1024, 128 * SHOPS.length, (ctx, w) => {
  SHOPS.forEach(([name, back, front], i) => {
    ctx.fillStyle = back
    ctx.fillRect(0, i * 128, w, 128)
    ctx.strokeStyle = front
    ctx.lineWidth = 5
    ctx.strokeRect(10, i * 128 + 10, w - 20, 108)
    ctx.fillStyle = front
    ctx.font = '800 84px "Arial Narrow", Arial, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(name, w / 2, i * 128 + 68, w - 60)
  })
})

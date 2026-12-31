// Flat map coordinates in metres: x = east, y = north.
export const projector = (lat0, lon0) => ({ lat, lon }) => [
  (lon - lon0) * 111320 * Math.cos((lat0 * Math.PI) / 180),
  (lat - lat0) * 111320,
]

export function buildingHeight({ tags, bounds }) {
  const height = parseFloat(tags.height) || parseFloat(tags['building:levels']) * 3.5
  // Some campus buildings are tagged with 0 levels or a 2 m height, which is bad data.
  if (height >= 3) return height
  // Without data: small unnamed buildings are mostly houses, the rest are blocks.
  const [east, north] = projector(bounds.minlat, bounds.minlon)({ lat: bounds.maxlat, lon: bounds.maxlon })
  return !tags.name && east * north < 400 ? 7 : 14
}

const same = (a, b) => a.lat === b.lat && a.lon === b.lon

// OSM may split one ring across several ways, in either direction.
function joinRings(lines) {
  const rest = lines.map(line => [...line])
  const rings = []
  while (rest.length) {
    const ring = rest.pop()
    while (!same(ring[0], ring.at(-1))) {
      const end = ring.at(-1)
      const i = rest.findIndex(line => same(line[0], end) || same(line.at(-1), end))
      if (i < 0) break
      const [next] = rest.splice(i, 1)
      if (!same(next[0], end)) next.reverse()
      ring.push(...next.slice(1))
    }
    if (ring.length > 3 && same(ring[0], ring.at(-1))) rings.push(ring)
  }
  return rings
}

export function contains(ring, { lat, lon }) {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i], b = ring[j]
    if (a.lat > lat !== b.lat > lat &&
        lon < ((b.lon - a.lon) * (lat - a.lat)) / (b.lat - a.lat) + a.lon) inside = !inside
  }
  return inside
}

// Returns [{ outer, holes }] for a closed way or a multipolygon relation.
export function polygons(element) {
  if (element.type === 'way') return joinRings([element.geometry]).map(outer => ({ outer, holes: [] }))
  const rings = role => joinRings(
    element.members.filter(m => m.role === role && m.geometry).map(m => m.geometry)
  )
  const inners = rings('inner')
  return rings('outer').map(outer => ({
    outer,
    holes: inners.filter(inner => contains(outer, inner[0])),
  }))
}

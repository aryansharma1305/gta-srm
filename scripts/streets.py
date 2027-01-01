"""Bake joined road edges and walking loops from the bundled OpenStreetMap extract.
Run with Python 3.12 and shapely==2.1.2. No network calls or runtime Python required.
"""
from math import cos, radians
from pathlib import Path
import json

from shapely import LineString, box, union_all, get_parts, set_precision

public = Path(__file__).resolve().parents[1] / 'public'
snapshot = json.loads((public / 'campus.json').read_text())
elements = snapshot['elements']
bounds = next(e['bounds'] for e in elements if e['id'] == 35460706)
lat = (bounds['minlat'] + bounds['maxlat']) / 2
lon = (bounds['minlon'] + bounds['maxlon']) / 2
widths = {'trunk': 11, 'secondary': 9, 'tertiary': 8, 'trunk_link': 7}
limits = [-1000, -960, 2350, 2620]
extent = box(*limits)
roads = []

for element in elements:
    kind = element.get('tags', {}).get('highway')
    if not kind or kind in ('footway', 'path', 'steps'):
        continue
    line = LineString([((p['lon'] - lon) * 111320 * cos(radians(lat)), (p['lat'] - lat) * 111320)
                       for p in element['geometry']])
    roads.append(line.buffer(widths.get(kind, 6) / 2, quad_segs=4))

# The existing driveable extent ends inside several mapped streets. End those
# at signed barricades. Union before offsetting so a junction never has a lip.
street = union_all(roads).intersection(extent)
def clean(area):
    return set_precision(area.simplify(0.065), 0.01)

street = clean(street)
apron = clean(street.buffer(2.55, quad_segs=3))
walk = clean(apron.difference(street))
# A loop per block, not one per road segment. Students round the block rather
# than leaping sideways between unrelated road normals at junctions.
loops = clean(street.buffer(1.34, quad_segs=3)).boundary
def pairs(coords):
    return [[round(x, 2), round(y, 2)] for x, y in coords]

def rings(poly):
    return [pairs(r.coords) for r in [poly.exterior, *poly.interiors]]

data = {
    'limits': limits,
    'edges': [ring for p in get_parts(street) for ring in rings(p)],
    'walk': [rings(p) for p in get_parts(walk) if p.area > 0.01],
    'loops': [pairs(r.coords) for r in get_parts(loops) if r.length > 24],
    'source': snapshot['osm3s']['timestamp_osm_base'],
}
(public / 'streets.json').write_text(json.dumps(data, separators=(',', ':')) + '\n')
print({key: len(value) for key, value in data.items()})

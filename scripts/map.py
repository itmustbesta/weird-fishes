from pathlib import Path
import json
root = Path(__file__).resolve().parents[1] / 'data'
geo = json.loads((root / 'world-land.geojson').read_text(encoding='utf-8'))
path = []
for feature in geo['features']:
    group = feature['geometry']
    polygons = group['coordinates'] if group['type'] == 'MultiPolygon' else [group['coordinates']]
    for polygon in polygons:
        for ring in polygon:
            path.append('M' + ' '.join(f'{lon+180:.2f},{90-lat:.2f}' for lon, lat in ring) + 'z')
(root / 'world.json').write_text(json.dumps(''.join(path)), encoding='utf-8')

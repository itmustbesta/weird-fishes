import argparse
import concurrent.futures as cf
from functools import partial
import html
import json
from pathlib import Path
import re
import subprocess
import sys
import urllib.parse as url

ROOT = Path(__file__).resolve().parents[1]
UA = 'WeirdFishes/1.0 (independent static fish catalogue; Commons attribution preserved)'

def fetch(address, **params):
    if params:
        address += '?' + url.urlencode(params, doseq=True)
    content = subprocess.check_output(['curl.exe' if sys.platform == 'win32' else 'curl', '-fsSL', '--retry', '1', '--max-time', '20', '-A', UA, address])
    return json.loads(content)

def wiki(host, **params):
    return fetch(f'https://{host}/w/api.php', action='query', format='json', formatversion=2, **params)['query']

def plain(value):
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', value))).strip()

def matching_file(info):
    meta = info['extmetadata']
    get = lambda key: meta.get(key, {}).get('value', '')
    licence = get('LicenseShortName')
    if not re.fullmatch(r'CC BY(?:-SA)? [1-4]\.\d|CC0|Public domain', licence, re.I):
        return None
    author = plain(get('Artist') or get('Credit'))
    if not author and licence.lower() not in ('public domain', 'cc0'):
        return None
    return {'author': author or 'See the original file record', 'license': licence, 'licenseUrl': get('LicenseUrl') or 'https://creativecommons.org/publicdomain/mark/1.0/', 'source': info['descriptionurl'], 'description': plain(get('ImageDescription'))[:600], 'original': info['url'], 'download': info.get('thumburl', info['url']), 'width': info['width'], 'height': info['height']}

def candidates(scientific, article, overrides):
    lead = wiki('en.wikipedia.org', prop='pageimages', piprop='name', redirects=1, titles=article)['pages'][0].get('pageimage')
    search = wiki('commons.wikimedia.org', list='search', srnamespace=6, srlimit=9, srsearch=f'"{scientific}" filetype:bitmap').get('search', [])
    titles = dict.fromkeys([f'File:{name}' for name in [*overrides, lead] if name] + [item['title'] for item in search])
    pages = wiki('commons.wikimedia.org', prop='imageinfo', iiprop='url|extmetadata|size', iiurlwidth=1280, iiextmetadatalanguage='en', titles='|'.join(titles))['pages']
    pages = {page['title']: page for page in pages}
    return [dict(media, title=title) for title in titles if (info := pages.get(title, {}).get('imageinfo')) and (media := matching_file(info[0]))]

def gather(row, refresh=False):
    number, raw = row
    scientific, article, *overrides = raw.split('|')
    cache = ROOT / 'data' / f'.candidate-{number}.json'
    previous = json.loads(cache.read_text(encoding='utf-8')) if cache.exists() else {}
    result = {'scientific': scientific} if refresh else {**previous, 'scientific': scientific}
    try:
        if 'media' not in result:
            result['media'] = candidates(scientific, article, overrides)
    except Exception as error:
        print(scientific, 'Commons:', error, flush=True)
    try:
        if 'gbif' not in result:
            match = fetch('https://api.gbif.org/v1/species/match', name=scientific, strict='true')
            if match.get('matchType') == 'EXACT' and match.get('rank') == 'SPECIES':
                result['gbif'] = match
    except Exception as error:
        print(scientific, 'GBIF:', error, flush=True)
    try:
        if result.get('gbif') and not result.get('observationsChecked'):
            key = result['gbif']['usageKey']
            endpoint = 'https://api.gbif.org/v1/occurrence/search'
            records = fetch(endpoint, taxonKey=key, basisOfRecord='HUMAN_OBSERVATION', hasCoordinate='true', hasGeospatialIssue='false', occurrenceStatus='PRESENT', license=['CC0_1_0', 'CC_BY_4_0'], limit=80)['results']
            cells = {}
            for record in records:
                if record.get('license', '').removesuffix('/legalcode').rstrip('/').endswith(('/by/4.0', '/publicdomain/zero/1.0')) and (record.get('coordinateUncertaintyInMeters') or 0) <= 50000:
                    x, y = record['decimalLongitude'], record['decimalLatitude']
                    cells.setdefault((int(x // 2), int(y // 2)), {'lon': round(x, 4), 'lat': round(y, 4), 'id': record['key'], 'license': record['license'], 'dataset': record['datasetKey']})
            result['observations'] = list(cells.values())[:28]
            result['observationsChecked'] = True
    except Exception as error:
        print(scientific, 'observations:', error, flush=True)
    result = {**previous, **result}
    temporary = cache.with_suffix('.json.new')
    temporary.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding='utf-8')
    temporary.replace(cache)
    print(f'{number} {scientific}: {len(result.get("media", []))} images, {len(result.get("observations", []))} observations', flush=True)
    return result

def main():
    parser = argparse.ArgumentParser(description='Collect Commons candidates and openly licensed GBIF sightings.')
    parser.add_argument('--species', help='Collect data for one catalogue number')
    parser.add_argument('--refresh', action='store_true', help='Make fresh source requests even when candidates are cached')
    args = parser.parse_args()
    rows = (ROOT / 'data/review-input.txt').read_text(encoding='utf-8-sig').splitlines()
    entries = [line.split('|', 1) for line in rows if line.strip()]
    if args.species:
        entries = [row for row in entries if row[0] == args.species]
        if not entries:
            parser.error('Catalogue number not found in data/review-input.txt.')
    with cf.ThreadPoolExecutor(max_workers=4) as pool:
        list(pool.map(partial(gather, refresh=args.refresh), entries))

if __name__ == '__main__':
    main()

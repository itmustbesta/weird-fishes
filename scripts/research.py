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

def fetch_text(address):
    return subprocess.check_output([
        'curl.exe' if sys.platform == 'win32' else 'curl', '-fsSL',
        '--retry', '1', '--max-time', '20', '-A', UA, address,
    ]).decode('utf-8', errors='replace')

def fetch(address, **params):
    if params:
        address += '?' + url.urlencode(params, doseq=True)
    return json.loads(fetch_text(address))

def wiki(host, **params):
    return fetch(f'https://{host}/w/api.php', action='query', format='json', formatversion=2, **params)['query']

def plain(value):
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', value))).strip()

def fishbase_evidence(scientific):
    address = 'https://www.fishbase.de/summary/' + url.quote(scientific.replace(' ', '-')) + '.html'
    page = fetch_text(address)
    title = re.search(r'<title>([^<]+)', page, re.I)
    if not title or scientific not in plain(title[1]):
        raise ValueError('FishBase did not return the requested taxon')
    evidence = {'source': address}
    length = re.search(r'Max length\s*:\s*([0-9.,]+) cm (TL|SL|FL|WD|OT)', page)
    if length:
        evidence['maximumLength'] = {'cm': float(length[1].replace(',', '')), 'metric': length[2]}
    depth = re.search(r'depth range (\d+)\s*-\s*(\d+) m', page)
    if depth:
        evidence['depthMetres'] = [int(depth[1]), int(depth[2])]
    return evidence

def matching_file(info):
    meta = info['extmetadata']
    get = lambda key: meta.get(key, {}).get('value', '')
    licence = get('LicenseShortName')
    if not re.fullmatch(r'CC BY(?:-SA)? [1-4]\.\d|CC0|Public domain', licence, re.I):
        return None
    author = plain(get('Artist') or get('Credit'))
    if not author and licence.lower() not in ('public domain', 'cc0'):
        return None
    license_url = get('LicenseUrl')
    if not license_url:
        if licence.lower() == 'public domain':
            license_url = 'https://creativecommons.org/publicdomain/mark/1.0/'
        elif licence.lower() == 'cc0':
            license_url = 'https://creativecommons.org/publicdomain/zero/1.0/'
        else:
            return None
    return {'author': author or 'See the original file record', 'license': licence, 'licenseUrl': license_url, 'source': info['descriptionurl'], 'description': plain(get('ImageDescription'))[:600], 'original': info['url'], 'download': info.get('thumburl', info['url']), 'width': info['width'], 'height': info['height']}

def page_evidence(page):
    return {
        'lead': page.get('pageimage'),
        'englishSummary': page.get('extract', '').strip(),
        'russianArticle': next((link['title'] for link in page.get('langlinks', [])), None),
        'article': page['title'],
    }

def articles_evidence(articles):
    query = wiki('en.wikipedia.org', prop='pageimages|langlinks|extracts',
                 piprop='name', lllang='ru', exintro=1, explaintext=1,
                 redirects=1, titles='|'.join(articles), exlimit=len(articles))
    aliases = {record['from']: record['to'] for kind in ('normalized', 'redirects')
               for record in query.get(kind, [])}
    pages = {page['title']: page_evidence(page) for page in query['pages'] if not page.get('missing')}
    result = {}
    for article in articles:
        title = article
        while title in aliases and aliases[title] != title:
            title = aliases[title]
        if title in pages:
            result[article] = pages[title]
    return result

def article_evidence(article):
    return articles_evidence([article])[article]

def morphology_evidence(summary):
    indicators = {
        'Transparent': r'\b(transparent|translucent|see-through)\b',
        'Ribbon-like': r'\b(ribbon-like|ribbon-shaped)\b',
        'Wing-like fins': r'\b(wing-like|winglike|wing-shaped)\b',
        'Striped': r'\b(stripes|striped)\b',
        'Spotted': r'\b(spots|spotted)\b',
    }
    return {
        trait: match.group(0)
        for trait, pattern in indicators.items()
        if (match := re.search(pattern, summary, flags=re.I))
    }

def candidates(scientific, lead, overrides):
    search = wiki('commons.wikimedia.org', list='search', srnamespace=6, srlimit=9, srsearch=f'"{scientific}" filetype:bitmap').get('search', [])
    titles = dict.fromkeys([f'File:{name}' for name in [*overrides, lead] if name] + [item['title'] for item in search])
    if not titles:
        return []
    pages = wiki('commons.wikimedia.org', prop='imageinfo', iiprop='url|extmetadata|size', iiurlwidth=1280, iiextmetadatalanguage='en', titles='|'.join(titles))['pages']
    pages = {page['title']: page for page in pages}
    return [dict(media, title=title) for title in titles if (info := pages.get(title, {}).get('imageinfo')) and (media := matching_file(info[0]))]

def gather(row, refresh=False, fishbase=False):
    number, raw = row
    scientific, article, *overrides = raw.split('|')
    cache = ROOT / 'data' / f'.candidate-{number}.json'
    previous = json.loads(cache.read_text(encoding='utf-8')) if cache.exists() else {}
    if previous.get('scientific') != scientific:
        previous = {}
    result = {'scientific': scientific} if refresh else {**previous, 'scientific': scientific}
    try:
        if 'articleEvidence' not in result:
            result['articleEvidence'] = article_evidence(article)
        result['morphologyEvidence'] = morphology_evidence(result['articleEvidence']['englishSummary'])
    except Exception as error:
        print(scientific, 'Wikipedia:', error, flush=True)
    try:
        if 'media' not in result:
            result['media'] = candidates(scientific, result.get('articleEvidence', {}).get('lead'), overrides)
    except Exception as error:
        print(scientific, 'Commons:', error, flush=True)
    try:
        if 'gbif' not in result:
            match = fetch('https://api.gbif.org/v1/species/match', name=scientific, strict='true')
            if match.get('matchType') == 'EXACT' and match.get('rank') == 'SPECIES':
                result['gbif'] = match
            else:
                print(scientific, 'GBIF: manual taxon review required', flush=True)
    except Exception as error:
        print(scientific, 'GBIF:', error, flush=True)
    try:
        if result.get('gbif') and not result.get('observationsChecked'):
            key = result['gbif'].get('acceptedUsageKey') or result['gbif']['usageKey']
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
    if fishbase and not result.get('fishbase'):
        try:
            result['fishbase'] = fishbase_evidence(scientific)
        except (ValueError, subprocess.SubprocessError) as error:
            print(scientific, 'FishBase:', error, flush=True)
    saved = {**previous, **result}
    write_candidate(cache, saved)
    print(f'{number} {scientific}: {len(result.get("media", []))} images, {len(result.get("observations", []))} observations', flush=True)
    return result

def prefill_leads(entries):
    pending = []
    for number, row in entries:
        scientific, article, *_ = row.split('|')
        cache = ROOT / 'data' / f'.candidate-{number}.json'
        data = json.loads(cache.read_text(encoding='utf-8')) if cache.exists() else {}
        if data.get('scientific') != scientific:
            data = {'scientific': scientific}
        if 'articleEvidence' not in data and len(row.split('|')) == 2:
            pending.append((cache, article, data))
    if not pending:
        return

    evidence = articles_evidence([article for _, article, _ in pending])
    filenames = {f"File:{record['lead'].replace('_', ' ')}"
                 for record in evidence.values() if record['lead']}
    pages = wiki('commons.wikimedia.org', prop='imageinfo',
                 iiprop='url|extmetadata|size', iiurlwidth=1280,
                 iiextmetadatalanguage='en', titles='|'.join(sorted(filenames)))['pages'] if filenames else []
    media = {}
    for page in pages:
        if page.get('imageinfo') and (matched := matching_file(page['imageinfo'][0])):
            media[page['title']] = dict(matched, title=page['title'])

    for cache, article, data in pending:
        if article not in evidence:
            continue
        data['articleEvidence'] = evidence[article]
        lead = (evidence[article]['lead'] or '').replace('_', ' ')
        if f'File:{lead}' in media:
            data['media'] = [media[f'File:{lead}']]
        write_candidate(cache, data)

def write_candidate(path, data):
    temporary = path.with_suffix('.json.new')
    temporary.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding='utf-8')
    temporary.replace(path)

def main():
    parser = argparse.ArgumentParser(description='Collect Commons candidates and openly licensed GBIF sightings.')
    parser.add_argument('--species', help='Collect data for one catalogue number')
    parser.add_argument('--from', dest='first', type=int, help='First catalogue number in a batch')
    parser.add_argument('--to', dest='last', type=int, help='Last catalogue number in a batch')
    parser.add_argument('--plan', action='store_true', help='Research unpublished candidates from the expansion plan')
    parser.add_argument('--fishbase', action='store_true', help='Collect measurement and depth evidence from FishBase')
    parser.add_argument('--lead-only', action='store_true', help='Batch article evidence and lead-photo candidates before individual lookups')
    parser.add_argument('--refresh', action='store_true', help='Make fresh source requests even when candidates are cached')
    args = parser.parse_args()
    filename = 'expansion-plan.txt' if args.plan else 'review-input.txt'
    rows = (ROOT / 'data' / filename).read_text(encoding='utf-8-sig').splitlines()
    entries = [line.split('|', 1) for line in rows if line.strip()]
    if args.first is not None and args.last is not None and args.first > args.last:
        parser.error('--from must be at most --to')
    entries = [
        row for row in entries
        if (not args.species or row[0] == args.species)
        and (args.first is None or int(row[0]) >= args.first)
        and (args.last is None or int(row[0]) <= args.last)
    ]
    if not entries:
        parser.error(f'No matching catalogue numbers in data/{filename}.')
    if args.lead_only and args.refresh:
        parser.error('--lead-only uses the local evidence cache and cannot be combined with --refresh')
    if args.lead_only:
        for index in range(0, len(entries), 15):
            prefill_leads(entries[index:index + 15])
    with cf.ThreadPoolExecutor(max_workers=4) as pool:
        results = list(pool.map(partial(gather, refresh=args.refresh, fishbase=args.fishbase), entries))
    incomplete = [
        number for (number, _), result in zip(entries, results)
        if not result.get('media') or not result.get('gbif') or
        not result.get('articleEvidence', {}).get('englishSummary')
    ]
    if incomplete:
        raise SystemExit('Missing research evidence for: ' + ', '.join(incomplete))

if __name__ == '__main__':
    main()

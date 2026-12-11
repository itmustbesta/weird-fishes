"""Download explicitly reviewed Commons files and build the public catalogue."""
import argparse
import concurrent.futures as cf
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path
import subprocess
import sys
import urllib.parse as url

from research import ROOT, UA, wiki, matching_file

DATA = ROOT / 'data'
ASSETS = ROOT / 'assets' / 'fish'

def read_json(path):
    return json.loads(path.read_text(encoding='utf-8-sig'))

def write_json(path, value):
    temporary = path.with_suffix(path.suffix + '.new')
    temporary.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    temporary.replace(path)

def retrieve(media):
    from PIL import Image

    thumb = media['download']
    alternatives = [thumb]
    original_path = url.urlsplit(media['original']).path
    filename = original_path.rsplit('/', 1)[-1]
    thumb_path = original_path.replace('/wikipedia/commons/', '/wikipedia/commons/thumb/')
    for width in (960, 1024, 800, 640, 500, 330, 250):
        if width < media['width']:
            alternatives.append(f'https://thumb.wikimedia.org{thumb_path}/{width}px-{filename}')
            alternatives.append(f'https://commons.wikimedia.org/wiki/Special:FilePath/{filename}?width={width}')
    alternatives.extend([thumb.replace('thumb.wikimedia.org', 'upload.wikimedia.org').split('?')[0], media['original']])
    for address in dict.fromkeys(alternatives):
        result = subprocess.run(['curl.exe' if sys.platform == 'win32' else 'curl', '-fsSL', '--max-time', '22', '-A', UA, address], check=False, capture_output=True)
        if result.returncode == 0:
            return Image.open(BytesIO(result.stdout))
    raise RuntimeError(f'Could not download {media["title"]}')

def download(row, previous, illustrations):
    from PIL import Image, ImageOps

    number, titles = row
    cache = DATA / f'.candidate-{number}.json'
    records = {item['title']: item for item in read_json(cache).get('media', [])} if cache.exists() else {}
    result = []
    for index, title in enumerate(titles, 1):
        old = previous[index - 1] if index <= len(previous) else {}
        if old.get('title') == title:
            full, small = ROOT / old['path'], ROOT / old['preview']
        else:
            suffix = sha256(title.encode()).hexdigest()[:10]
            full = ASSETS / f'{number}-{index}-{suffix}.webp'
            small = full.with_name(full.stem + '-480.webp')
        if title not in records:
            pages = wiki('commons.wikimedia.org', prop='imageinfo', iiprop='url|extmetadata|size', iiurlwidth=1280, iiextmetadatalanguage='en', titles=title)['pages']
            info = pages[0]['imageinfo'][0]
            media = matching_file(info)
            if not media:
                raise ValueError(f'No eligible attribution and license for {title}')
            records[title] = dict(media, title=title)
        media = records[title]
        if not full.exists() or not small.exists():
            image = ImageOps.exif_transpose(retrieve(media)).convert('RGBA')
            background = Image.new('RGBA', image.size, 'white')
            background.alpha_composite(image)
            image = background.convert('RGB')
            image.thumbnail((1450, 1100))
            image.save(full, 'WEBP', quality=84, method=5)
            image.thumbnail((480, 420))
            image.save(small, 'WEBP', quality=80, method=5)
        with Image.open(full) as local:
            width, height = local.size
        with Image.open(small) as local:
            preview_width = local.width
        illustration = title in illustrations
        result.append(dict({key: media[key] for key in ('author', 'license', 'licenseUrl', 'source', 'title')}, path=f'assets/fish/{full.name}', preview=f'assets/fish/{small.name}', width=width, height=height, previewWidth=preview_width, kind='Illustration' if illustration else 'Photograph'))
    print(number, len(result), flush=True)
    return number, result

def editorial_rows(path):
    rows = {}
    for line in path.read_text(encoding='utf-8-sig').splitlines():
        if not line.strip():
            continue
        number, raw = line.split('|', 1)
        if not number.isascii() or not number.isdecimal() or len(number) < 3 or number in rows:
            raise ValueError(f'{path.name}: invalid or duplicate catalogue number {number}')
        rows[number] = raw.split('|')
    return rows

def assemble(assets, reviewed):
    taxa = editorial_rows(DATA / 'review-input.txt')
    rows = editorial_rows(DATA / 'editorial.txt')
    russian = editorial_rows(DATA / 'editorial-ru.txt')
    if not rows.keys() == russian.keys() == taxa.keys() == assets.keys():
        raise ValueError('The two editorial files, taxon list and image credits must have the same IDs')
    editorial_taxa = read_json(DATA / 'taxon-editorial.json')
    primary_colours = read_json(DATA / "primary-colours.json")
    catalog = []
    taxon_ids = set()
    for number in sorted(rows, key=int):
        name, habitat, geography, cm, measure, depth, colours, traits, headline, description, *facts, groups = rows[number]
        ru_name, ru_geography, ru_headline, ru_description, *ru_facts, ru_depth = russian[number]
        scientific, article, *_ = taxa[number]
        review = reviewed.get(number, {})
        match = review.get('gbif', {})
        if (len(ru_facts) != len(facts) or len(facts) < 2 or
                not all(russian[number][:-1]) or bool(depth) != bool(ru_depth)):
            raise ValueError(f'{number}: incomplete Russian editorial copy')
        if not assets[number] or not match.get('family') or not match.get('genus'):
            raise ValueError(f'{number}: missing media or taxonomic data')
        taxonomy = {rank: match[rank] for rank in ('kingdom', 'phylum', 'order', 'family', 'genus') if match.get(rank)}
        taxon = match.get('acceptedUsageKey') or match.get('usageKey')
        if taxon in taxon_ids:
            raise ValueError(f'{number}: duplicate GBIF taxon {taxon}')
        if taxon:
            taxon_ids.add(taxon)
        sources = [{'label': 'FishBase — species summary', 'url': 'https://www.fishbase.de/summary/' + scientific.replace(' ', '-') + '.html'}, {'label': 'Species account and references', 'url': 'https://en.wikipedia.org/wiki/' + url.quote(article.replace(' ', '_'))}]
        if taxon:
            sources.append({'label': 'GBIF — taxonomy and occurrences', 'url': f'https://www.gbif.org/species/{taxon}'})
        details = editorial_taxa.get(number, {})
        shown_name = details.get('scientific', scientific)
        aliases = [scientific] if shown_name != scientific else []
        sources.extend(details.get('sources', []))
        ru = dict(name=ru_name, geography=ru_geography, headline=ru_headline, description=ru_description, facts=ru_facts, depth=ru_depth or None)
        catalog.append(dict(id=number, number=number, name=name, scientific=shown_name, aliases=aliases, taxonomy=taxonomy, habitat=habitat, geography=geography, size={'cm':float(cm), 'measure':measure}, depth=depth or None, colors=colours.split(','), primaryColors=primary_colours.get(number, []), traits=traits.split(','), headline=headline, description=description, facts=facts, collections=groups.split(',') if groups else [], sources=sources, observations=review.get('observations', []), images=assets[number], ru=ru))
    return catalog

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--offline', action='store_true', help='Rebuild JSON from saved media metadata and research cache')
    parser.add_argument('--species', help='Refresh media for one catalogue number')
    parser.add_argument('--from', dest='first', type=int, help='First catalogue number for a media batch')
    parser.add_argument('--to', dest='last', type=int, help='Last catalogue number for a media batch')
    args = parser.parse_args()
    if args.offline and (args.species or args.first is not None or args.last is not None):
        parser.error('Media selection requires an online build')
    if args.first is not None and args.last is not None and args.first > args.last:
        parser.error('--from must be at most --to')
    registry = DATA / 'image-credits.json'
    assets = read_json(registry) if registry.exists() else {}
    taxonomy_file = DATA / 'taxonomy-observations.json'
    reviewed = read_json(taxonomy_file) if taxonomy_file.exists() else {}
    if not args.offline:
        media = read_json(DATA / 'photos.json')
        media = {
            number: titles for number, titles in media.items()
            if (not args.species or number == args.species)
            and (args.first is None or int(number) >= args.first)
            and (args.last is None or int(number) <= args.last)
        }
        if not media:
            parser.error('No media match the requested catalogue numbers')
        illustrations = set(read_json(DATA / 'illustrations.json'))
        ASSETS.mkdir(parents=True, exist_ok=True)
        with cf.ThreadPoolExecutor(max_workers=4) as pool:
            tasks = {pool.submit(download, row, assets.get(row[0], []), illustrations): row[0] for row in media.items()}
            errors = []
            for task in cf.as_completed(tasks):
                try:
                    number, images = task.result()
                    assets[number] = images
                except Exception as error:
                    errors.append(tasks[task])
                    print(tasks[task], error, file=sys.stderr, flush=True)
        if errors:
            raise SystemExit('Download failed for: ' + ', '.join(sorted(errors)))
        taxa = editorial_rows(DATA / 'review-input.txt')
        for number in media:
            cache = DATA / f'.candidate-{number}.json'
            if cache.exists():
                candidate = read_json(cache)
                expected = taxa[number][0]
                if candidate.get('scientific') != expected:
                    raise ValueError(f'{number}: research cache belongs to another taxon')
                review = reviewed.setdefault(number, {})
                review.update({key: candidate[key] for key in ('gbif', 'observations') if key in candidate})
        assets = dict(sorted(assets.items()))
    catalog = assemble(assets, reviewed)
    if not args.offline:
        write_json(registry, assets)
        write_json(taxonomy_file, reviewed)
    write_json(DATA / 'catalog.json', catalog)

if __name__ == '__main__':
    main()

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
            records[title] = dict(matching_file(info), title=title)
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

def assemble(assets):
    taxa = dict(line.split('|', 1) for line in (DATA / 'review-input.txt').read_text(encoding='utf-8-sig').splitlines() if line.strip())
    rows = (DATA / 'editorial.txt').read_text(encoding='utf-8-sig').splitlines()
    taxonomy_file = DATA / 'taxonomy-observations.json'
    reviewed = read_json(taxonomy_file) if taxonomy_file.exists() else {}
    editorial_taxa = read_json(DATA / 'taxon-editorial.json')
    catalog = []
    for row in sorted(filter(str.strip, rows), key=lambda row: int(row.split('|', 1)[0])):
        number, name, habitat, geography, cm, measure, depth, colours, traits, headline, description, *facts, groups = row.split('|')
        scientific, article, *_ = taxa[number].split('|')
        cache = DATA / f'.candidate-{number}.json'
        if cache.exists():
            cached = read_json(cache)
            reviewed[number] = {key: cached[key] for key in ('gbif', 'observations') if key in cached}
        review = reviewed.get(number, {})
        match = review.get('gbif', {})
        taxonomy = {rank: match[rank] for rank in ('kingdom', 'phylum', 'order', 'family', 'genus') if match.get(rank)}
        taxon = match.get('acceptedUsageKey') or match.get('usageKey')
        sources = [{'label': 'FishBase — species summary', 'url': 'https://www.fishbase.se/summary/' + scientific.replace(' ', '-') + '.html'}, {'label': 'Species account and references', 'url': 'https://en.wikipedia.org/wiki/' + url.quote(article.replace(' ', '_'))}]
        if taxon:
            sources.append({'label': 'GBIF — taxonomy and occurrences', 'url': f'https://www.gbif.org/species/{taxon}'})
        details = editorial_taxa.get(number, {})
        shown_name = details.get('scientific', scientific)
        aliases = [scientific] if shown_name != scientific else []
        sources.extend(details.get('sources', []))
        catalog.append(dict(id=number, number=number, name=name, scientific=shown_name, aliases=aliases, taxonomy=taxonomy, habitat=habitat, geography=geography, size={'cm':float(cm), 'measure':measure}, depth=depth or None, colors=colours.split(','), traits=traits.split(','), headline=headline, description=description, facts=facts, collections=groups.split(',') if groups else [], sources=sources, observations=review.get('observations', []), images=assets.get(number, [])))
    write_json(taxonomy_file, reviewed)
    write_json(DATA / 'catalog.json', catalog)

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--offline', action='store_true', help='Rebuild JSON from saved media metadata and research cache')
    parser.add_argument('--species', help='Refresh media for one catalogue number')
    args = parser.parse_args()
    registry = DATA / 'image-credits.json'
    assets = read_json(registry) if registry.exists() else {}
    if not args.offline:
        media = read_json(DATA / 'photos.json')
        if args.species:
            media = {args.species: media[args.species]}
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
        assets = dict(sorted(assets.items()))
        write_json(registry, assets)
    assemble(assets)
    if not args.offline and errors:
        raise SystemExit('Download failed for: ' + ', '.join(errors))

if __name__ == '__main__':
    main()

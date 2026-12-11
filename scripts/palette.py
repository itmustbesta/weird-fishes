"""Extract colour samples from a polygon traced around a fish in a local image."""
import argparse
from collections import Counter

from PIL import Image, ImageDraw, ImageOps


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('image')
    parser.add_argument('points', nargs='+', help='Polygon vertices in image pixels, as x,y')
    args = parser.parse_args()
    try:
        points = [tuple(map(int, point.split(','))) for point in args.points]
    except ValueError:
        parser.error('Each vertex must be an x,y pair of integers')
    if len(points) < 3 or any(len(point) != 2 for point in points):
        parser.error('At least three x,y vertices are required')

    with Image.open(args.image) as original:
        image = ImageOps.exif_transpose(original).convert('RGB')
    if any(not (0 <= x < image.width and 0 <= y < image.height) for x, y in points):
        parser.error(f'Vertices must fit within the {image.width} × {image.height} image')
    mask = Image.new('1', image.size)
    ImageDraw.Draw(mask).polygon(points, fill=1)
    pixels = [
        pixel for pixel, included in zip(image.get_flattened_data(), mask.get_flattened_data())
        if included
    ]
    if not pixels:
        parser.error('The polygon contains no samples')

    sample = Image.new('RGB', (len(pixels), 1))
    sample.putdata(pixels)
    colours = sample.quantize(colors=6, method=Image.Quantize.MEDIANCUT)
    palette = colours.getpalette()
    for index, count in Counter(colours.get_flattened_data()).most_common():
        rgb = palette[index * 3:index * 3 + 3]
        print('#' + ''.join(f'{channel:02x}' for channel in rgb), f'{count / len(pixels):.1%}')


if __name__ == '__main__':
    main()

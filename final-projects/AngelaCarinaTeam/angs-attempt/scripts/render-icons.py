"""Extract transparent item icons from sheets drawn by the verified 26.3 client."""
import json
from pathlib import Path
import sys

from PIL import Image, ImageChops

root = Path(__file__).resolve().parents[1]
capture = Path(sys.argv[1])
source = json.loads((root / 'data/trainer.json').read_text())
assert source['version'] == '26.3'
columns, rows, width, height = map(int, (capture / 'layout.txt').read_text().split())
ids = (capture / 'icons.txt').read_text().splitlines()
manifest = {}
rendered = {}
missing = {}
sheet = None
for index, item in enumerate(ids):
    offset = index % (columns * rows)
    if offset == 0:
        if sheet:
            sheet.close()
        sheet = Image.open(capture / f'sheet-{index // (columns * rows)}.png').convert('RGB')
        scale = sheet.width // width
        assert scale == sheet.height // height
    size = 20 * scale
    x, y = offset % columns * size, offset // columns * size
    dx = columns * size
    black = sheet.crop((x, y, x + size, y + size))
    white = sheet.crop((x + dx, y, x + dx + size, y + size))
    # The same frame contains both backgrounds. Their difference is the background contribution.
    difference = ImageChops.subtract(white, black).convert('L')
    alpha = ImageChops.invert(difference)
    if not alpha.getbbox():
        missing[item] = 'The game renderer drew an empty icon'
        continue
    rgba = Image.new('RGBA', black.size)
    rgba.putdata([
        tuple(min(255, round(channel * 255 / opacity)) for channel in rgb) + (opacity,)
        if opacity > 1 else (0, 0, 0, 0)
        for rgb, opacity in zip(black.get_flattened_data(), alpha.get_flattened_data())
    ])
    image = rgba.resize((64, 64), Image.Resampling.NEAREST)
    output = 'icons/' + item.replace('#', '__') + '.png'
    image.save(root / 'public/assets' / output)
    manifest[item] = output
    rendered[item] = {'kind': 'game-renderer', 'size': [64, 64], 'bounds': image.getbbox()}

tabs = {}
for line in (capture / 'tabs.tsv').read_text().splitlines():
    tab, item = line.split('\t')
    tabs.setdefault(tab, []).append(item)
variants = {}
for line in (capture / 'variants.tsv').read_text().splitlines():
    item, key, name, potion = line.split('\t', 3)
    variants[item] = {'key': key, 'name': name}
    if potion:
        variants[item]['potion'] = potion

creative_path = root / 'data/creative.json'
creative = json.loads(creative_path.read_text())
creative.update(tabs=tabs, variants=variants)
creative_path.write_text(json.dumps(creative, ensure_ascii=False, separators=(',', ':')) + '\n')
(root / 'data/textures.json').write_text(json.dumps(manifest, sort_keys=True) + '\n')
(root / 'data/icon-audit.json').write_text(json.dumps({
    'version': source['version'], 'sha1': source['source']['sha1'],
    'rendered': rendered, 'fallbacks': missing,
}, indent=2) + '\n')
print(f'{len(manifest)} icons drawn by Minecraft Java {source["version"]}; {len(missing)} missing.')

"""Import crafting data from a local, hash-verified Java Edition 26.3 installation."""
import hashlib
import json
import pathlib
import re
import sys
import zipfile

root = pathlib.Path(__file__).resolve().parents[1]
install = pathlib.Path(sys.argv[1])
version = install / 'versions/26.3'
client = version / '26.3.jar'
metadata = json.loads((version / '26.3.json').read_text())
source = metadata['downloads']['client']
assert hashlib.sha1(client.read_bytes()).hexdigest() == source['sha1'] == 'e877b6a07acd633fb3bb475002175cec036e7b87'

def save(name, data):
    (root / 'data' / name).write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')) + '\n')

with zipfile.ZipFile(client) as archive:
    en = json.loads(archive.read('assets/minecraft/lang/en_us.json'))
    index = json.loads((install / 'assets/indexes' / (metadata['assetIndex']['id'] + '.json')).read_text())
    digest = index['objects']['minecraft/lang/no_no.json']['hash']
    norwegian = (install / 'assets/objects' / digest[:2] / digest).read_bytes()
    assert hashlib.sha1(norwegian).hexdigest() == digest
    languages = {lang: {key: value for key, value in entries.items() if key.startswith(
        ('block.minecraft.', 'item.minecraft.', 'itemGroup.')
    )} for lang, entries in [('en', en), ('no', json.loads(norwegian))]}
    recipes = {}
    tags = {}
    for path in sorted(archive.namelist()):
        if path.startswith('data/minecraft/recipe/') and path.endswith('.json'):
            recipe = json.loads(archive.read(path))
            if recipe['type'].startswith('minecraft:crafting_'):
                recipes[path.removeprefix('data/minecraft/recipe/')[:-5]] = recipe
        if path.startswith('data/minecraft/tags/item/') and path.endswith('.json'):
            tags[path.removeprefix('data/minecraft/tags/item/')[:-5]] = json.loads(archive.read(path))['values']

save('trainer.json', dict(version='26.3', recipes=recipes, tags=tags, languages=languages, source=source))
tabs = {}
items = {}
for line in pathlib.Path(sys.argv[2]).read_text().splitlines():
    match = re.search(r'(TAB|ITEM)\t(.+)$', line)
    if not match:
        continue
    kind, values = match.groups()
    key, *fields = values.split('\t')
    if kind == 'TAB':
        tabs.setdefault(key, []).append(fields[0])
    else:
        items[key] = [int(field) for field in fields]
assert tabs and items
save('creative.json', dict(tabs=tabs, items=items))

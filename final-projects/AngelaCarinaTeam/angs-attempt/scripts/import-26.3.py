"""Import crafting data from a local, hash-verified Java Edition 26.3 installation."""
import hashlib
import json
import pathlib
import sys
import zipfile

root = pathlib.Path(__file__).resolve().parents[1]
install = pathlib.Path(sys.argv[1])
version = install / 'versions/26.3'
client = version / '26.3.jar'
metadata_bytes = (version / '26.3.json').read_bytes()
assert hashlib.sha1(metadata_bytes).hexdigest() == '1b9e8c024b5f63994b6fe842d1adec0ea25bc264'
metadata = json.loads(metadata_bytes)
source = metadata['downloads']['client']
assert hashlib.sha1(client.read_bytes()).hexdigest() == source['sha1'] == 'e877b6a07acd633fb3bb475002175cec036e7b87'

def save(name, data):
    (root / 'data' / name).write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')) + '\n')

with zipfile.ZipFile(client) as archive:
    en = json.loads(archive.read('assets/minecraft/lang/en_us.json'))
    index_bytes = (install / 'assets/indexes' / (metadata['assetIndex']['id'] + '.json')).read_bytes()
    assert hashlib.sha1(index_bytes).hexdigest() == metadata['assetIndex']['sha1']
    index = json.loads(index_bytes)
    digest = index['objects']['minecraft/lang/no_no.json']['hash']
    norwegian = (install / 'assets/objects' / digest[:2] / digest).read_bytes()
    assert hashlib.sha1(norwegian).hexdigest() == digest
    languages = {lang: {key: value for key, value in entries.items() if key.startswith(
        ('block.minecraft.', 'item.minecraft.', 'itemGroup.')
    )} for lang, entries in [('en', en), ('no', json.loads(norwegian))]}
    recipes = {}
    stations = {}
    tags = {}
    for path in sorted(archive.namelist()):
        if path.startswith('data/minecraft/recipe/') and path.endswith('.json'):
            recipe = json.loads(archive.read(path))
            if recipe['type'].startswith('minecraft:crafting_'):
                recipes[path.removeprefix('data/minecraft/recipe/')[:-5]] = recipe
            else:
                stations[path.removeprefix('data/minecraft/recipe/')[:-5]] = recipe
        if path.startswith('data/minecraft/tags/item/') and path.endswith('.json'):
            tags[path.removeprefix('data/minecraft/tags/item/')[:-5]] = json.loads(archive.read(path))['values']

save('trainer.json', dict(version='26.3', recipes=recipes, tags=tags, languages=languages, source=source))
save('stations.json', stations)

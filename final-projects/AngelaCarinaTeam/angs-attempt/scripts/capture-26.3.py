"""Run the local 26.3 game renderer with a separate profile and capture its item grid."""
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import sys

install = Path(sys.argv[1]).expanduser().resolve()
output = Path(sys.argv[2]).resolve()
output.mkdir(parents=True, exist_ok=True)
scripts = Path(__file__).resolve().parent
version = install / 'versions/26.3'
client = version / '26.3.jar'
metadata = json.loads((version / '26.3.json').read_text())
assert hashlib.sha1(client.read_bytes()).hexdigest() == metadata['downloads']['client']['sha1'] == 'e877b6a07acd633fb3bb475002175cec036e7b87'

jdk = next((install / 'runtime/java-runtime-epsilon').rglob('bin/java')).parent
libraries = []
for library in metadata['libraries']:
    rules = library.get('rules', [])
    if rules:
        allowed = False
        for rule in rules:
            target = rule.get('os', {})
            if target.get('name', 'osx') == 'osx' and target.get('arch', 'arm64') in ('arm64', 'aarch64'):
                allowed = rule['action'] == 'allow'
        if not allowed:
            continue
    path = install / 'libraries' / library['downloads']['artifact']['path']
    if not path.exists() and '-mojang-2.15.0' in path.name:
        # The launcher can cache the same LWJGL FreeType release without the custom build suffix.
        path = path.parent.parent / '3.4.3' / path.name.replace('-mojang-2.15.0', '')
    if not path.exists():
        raise FileNotFoundError(path)
    libraries.append(path)

asm = install / 'libraries/org/ow2/asm/asm/9.10.1/asm-9.10.1.jar'
classpath = ':'.join(map(str, [*libraries, asm, client]))
sources = ['CaptureAgent.java', 'CaptureScreen.java', 'CreativeInventory.java']
for name in sources:
    shutil.copyfile(scripts / name, output / name)

def run(*args):
    subprocess.run(args, check=True, cwd=output)

run(jdk / 'javac', '-cp', classpath, *sources)
(output / 'manifest').write_text('Premain-Class: CaptureAgent\n')
run(jdk / 'jar', 'cfm', 'agent.jar', 'manifest', *(p.name for p in output.glob('*.class')))
(output / 'options.txt').write_text('guiScale:3\nrealmsNotifications:false\npauseOnLostFocus:false\n')
run(jdk / 'java', '-XstartOnFirstThread', '--enable-native-access=ALL-UNNAMED',
    '--add-exports', 'java.base/jdk.internal.misc=ALL-UNNAMED',
    '-Dorg.lwjgl.system.SharedLibraryExtractPath=' + str(output / 'lwjgl'),
    '-javaagent:agent.jar', '-cp', classpath + ':agent.jar', metadata['mainClass'],
    '--username', 'IconCapture', '--version', '26.3', '--gameDir', str(output),
    '--assetsDir', str(install / 'assets'), '--assetIndex', metadata['assetIndex']['id'],
    '--accessToken', '0', '--uuid', '00000000-0000-4000-8000-000000000000',
    '--width', '900', '--height', '600')

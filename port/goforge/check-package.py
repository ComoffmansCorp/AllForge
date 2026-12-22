"""Fail before distribution when metadata, architecture or packaging drift."""
import json
from pathlib import Path
import plistlib
import subprocess
import sys

repo = Path(__file__).resolve().parents[2]
bundle = Path(sys.argv[1]).resolve() / 'Contents'
app = bundle / 'Resources/app'
source = json.loads((repo / 'port/product.json').read_text())
product = json.loads((app / 'product.json').read_text())
plist = plistlib.loads((bundle / 'Info.plist').read_bytes())
version = source['goforgeVersion']

def require(ok, message):
    if not ok:
        raise SystemExit(message)

require(plist['AllForgeVersion'] == product['goforgeVersion'] == version, 'Inconsistent product version')
require(plist['CFBundleShortVersionString'] == version.split('-')[0], 'Wrong macOS version')
require(plist['CFBundleVersion'] == str(source['goforgeBuild']), 'Wrong macOS build number')
require(plist['CFBundleIdentifier'] == 'dev.goforge.ide', 'Wrong bundle identity')
require(product['version'] == '1.150.0', 'Extension API version changed')
require(product['dataFolderName'] == '.goforge', 'Wrong user profile')
require(product['enableTelemetry'] is False and not product['updateUrl'], 'Distribution defaults changed')
require([s['url'] for s in product['extensionStores']] == ['https://open-vsx.org/vscode/gallery'], 'Unexpected store')
require(product['commit'] == subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=repo, text=True).strip(), 'Source revision differs')
for f in ['extensions/ms-ceintl.vscode-language-pack-ru/translations/main.i18n.json', 'licenses/vscode-loc.md', 'NOTICE.txt', 'ThirdPartyNotices.txt', 'PRIVACY.md', 'LICENSE.txt', 'JetBrainsMono-OFL.txt',
          'extensions/golang.go/LICENSE.txt', 'licenses/Go.txt', 'licenses/pprof.txt', 'licenses/telemetry.txt']:
    require((app/f).stat().st_size > 100, 'Missing notice: '+f)
require(plist['CFBundleExecutable'] == product['applicationName'] == 'allforge', 'Wrong executable')
for name in ['goforge-languages', 'goforge-agents', 'typescript-language-features', 'python', 'rust', 'cpp', 'java']:
    require((app/'extensions'/name/'package.json').is_file(), 'Missing extension: '+name)
for name in ['xterm.js', 'addon-fit.js', 'xterm.css', 'xterm-LICENSE.txt', 'addon-fit-LICENSE.txt']:
    require((app/'extensions/goforge-agents/vendor'/name).stat().st_size > 100, 'Missing terminal asset: '+name)
for executable in [bundle/'MacOS/allforge',bundle/'MacOS/bun',app/'extensions/golang.go/bin/vscgo']:
    subprocess.run(['lipo', str(executable), '-verify_arch', 'arm64'], check=True)
    require(str(Path.home()).encode()+b'/' not in executable.read_bytes(), 'Build home found in '+executable.name)
for f in app.rglob('*'):
    if f.is_symlink():
        require(f.resolve().is_relative_to(bundle), 'External link: '+str(f))
    require(f.name not in {'.git','.env','.npmrc','.DS_Store','.netrc','id_rsa','id_ed25519'}, 'Unexpected file: '+str(f))
print('Checked AllForge', version, 'for macOS arm64')

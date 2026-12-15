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

require(plist['GoForgeVersion'] == product['goforgeVersion'] == version, 'Inconsistent product version')
require(plist['CFBundleShortVersionString'] == version.split('-')[0], 'Wrong macOS version')
require(plist['CFBundleVersion'] == str(source['goforgeBuild']), 'Wrong macOS build number')
require(plist['CFBundleIdentifier'] == 'dev.goforge.ide', 'Wrong bundle identity')
require(product['version'] == '1.150.0', 'Extension API version changed')
require(product['dataFolderName'] == '.goforge', 'Wrong user profile')
require(product['enableTelemetry'] is False and not product['updateUrl'], 'Distribution defaults changed')
require([s['url'] for s in product['extensionStores']] == ['https://open-vsx.org/vscode/gallery'], 'Unexpected store')
require(product['commit'] == subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=repo, text=True).strip(), 'Source revision differs')
for f in ['NOTICE.txt', 'ThirdPartyNotices.txt', 'PRIVACY.md', 'LICENSE.txt', 'JetBrainsMono-OFL.txt',
          'extensions/golang.go/LICENSE.txt', 'licenses/Go.txt', 'licenses/pprof.txt', 'licenses/telemetry.txt']:
    require((app/f).stat().st_size > 100, 'Missing notice: '+f)
for executable in [bundle/'MacOS/goforge',bundle/'MacOS/bun',app/'extensions/golang.go/bin/vscgo']:
    subprocess.run(['lipo', '-verify_arch', 'arm64', str(executable)], check=True)
    require(str(Path.home()).encode()+b'/' not in executable.read_bytes(), 'Build home found in '+executable.name)
for f in app.rglob('*'):
    if f.is_symlink():
        require(f.resolve().is_relative_to(bundle), 'External link: '+str(f))
    require(f.name not in {'.git','.env','.npmrc','.DS_Store','.netrc','id_rsa','id_ed25519'}, 'Unexpected file: '+str(f))
print('Checked GoForge', version, 'for macOS arm64')

from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
from base64 import b64encode
import json
import os
import shutil

base = Path(__file__).resolve().parent
source = base / 'overlay'
dist = base / 'dist'
version = json.loads((source / 'manifest.json').read_text(encoding='utf-8'))['version']
stage = Path(os.environ.get('LETUAL_BUILD_STAGE', dist / 'letual-mvp'))
stage.mkdir(parents=True, exist_ok=True)
engine = (source / 'engine.js').read_text(encoding='utf-8')
panel = (source / 'panel.js').read_text(encoding='utf-8').replace('/*__ENGINE__*/', engine)
panel = panel.replace('/*__LIVE_CATALOG__*/', (source / 'live_catalog.js').read_text(encoding='utf-8'))
panel = panel.replace('/*__CATALOG_VIEW__*/', (source / 'catalog_view.js').read_text(encoding='utf-8'))
panel = panel.replace('/*__GIFT_EXTRAS__*/', (source / 'gift_extras.js').read_text(encoding='utf-8'))
panel = panel.replace('/*__GIFT_STYLES__*/', (source / 'gift_styles.js').read_text(encoding='utf-8'))
styles = '\n'.join((source / name).read_text(encoding='utf-8') for name in ('panel.css', 'gift_polish.css'))
panel = panel.replace('/*__STYLE__*/', json.dumps(styles))

def webp_data(asset):
    return 'data:image/webp;base64,' + b64encode(asset.read_bytes()).decode('ascii') if asset.exists() else ''

panel = panel.replace('/*__LOADING_ART__*/', json.dumps(webp_data(source / 'assets' / 'search-loading.webp')))
style_art = {asset.stem.removeprefix('gift-style-'): webp_data(asset)
             for asset in sorted((source / 'assets').glob('gift-style-*.webp'))}
panel = panel.replace('/*__GIFT_STYLES_ART__*/', json.dumps(style_art))
(stage / 'overlay.js').write_text(panel, encoding='utf-8')
files = ('manifest.json','worker.js','КАК_ЗАПУСТИТЬ.txt')
for name in files:
    shutil.copyfile(source / name, stage / name)
output = Path(os.environ.get('LETUAL_BUILD_ARCHIVE', dist / f'letual-finder-{version}.zip'))
output.parent.mkdir(parents=True, exist_ok=True)
with ZipFile(output, 'w', ZIP_DEFLATED) as archive:
    for name in sorted((*files, 'overlay.js')):
        archive.write(stage / name, Path('letual-mvp') / name)
with ZipFile(output) as archive:
    assert archive.testzip() is None
    assert archive.namelist() == [
        'letual-mvp/manifest.json','letual-mvp/overlay.js','letual-mvp/worker.js','letual-mvp/КАК_ЗАПУСТИТЬ.txt'
    ]
print(output.resolve())

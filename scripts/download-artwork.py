"""Download official PokéAPI artwork into the website. Safe to rerun."""
import concurrent.futures, json, pathlib, time, urllib.request
ROOT = pathlib.Path(__file__).resolve().parents[1]
DATA = ROOT / 'dist/pokemon.json'
DEST = ROOT / 'dist/assets/pokemon'
DEST.mkdir(parents=True, exist_ok=True)
pokemon = json.loads(DATA.read_text())
def download(p):
    target = DEST / f"{p['id']}.png"
    if target.exists() and target.read_bytes().startswith(b'\x89PNG\r\n\x1a\n'):
        return None
    url = f"https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/{p['id']}.png"
    for attempt in range(3):
        try:
            with urllib.request.urlopen(url, timeout=30) as response:
                content = response.read()
            if not content.startswith(b'\x89PNG\r\n\x1a\n'):
                raise ValueError('Response was not a PNG')
            temporary = target.with_suffix('.tmp')
            temporary.write_bytes(content)
            temporary.replace(target)
            return None
        except Exception as error:
            if attempt == 2:
                return f"{p['id']}: {error}"
            time.sleep(attempt + 1)
errors = []
with concurrent.futures.ThreadPoolExecutor(max_workers=8) as executor:
    for index, result in enumerate(executor.map(download, pokemon), 1):
        if result: errors.append(result)
        if index % 100 == 0: print(f'Processed {index}/{len(pokemon)} images', flush=True)
if errors:
    print('\n'.join(errors))
    raise SystemExit('Some artwork failed. Rerun to retry missing files.')
for p in pokemon: p['artwork'] = f"./assets/pokemon/{p['id']}.png"
DATA.write_text(json.dumps(pokemon, separators=(',', ':')))
print(f"Ready: {len(pokemon)} local images, {sum(p.stat().st_size for p in DEST.glob('*.png')) / 1024**2:.1f} MiB", flush=True)

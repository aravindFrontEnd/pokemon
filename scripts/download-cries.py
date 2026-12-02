"""Download PokéAPI game cries and convert to local AAC/M4A. Requires ffmpeg."""
import argparse, concurrent.futures, json, pathlib, shutil, subprocess, tarfile, tempfile, time, urllib.request
ROOT=pathlib.Path(__file__).resolve().parents[1]
DATA=ROOT/'dist/pokemon.json'
DEST=ROOT/'dist/assets/cries'
DEST.mkdir(parents=True,exist_ok=True)
pokemon=json.loads(DATA.read_text())
parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--archive',type=pathlib.Path);args=parser.parse_args()
sources={}
if args.archive:
    with tarfile.open(args.archive) as archive:
        for member in archive.getmembers():
            if '/cries/pokemon/latest/' in member.name and member.name.endswith('.ogg') and member.isfile():
                sources[pathlib.PurePosixPath(member.name).stem]=archive.extractfile(member).read()
if not shutil.which('ffmpeg'): raise SystemExit('Install ffmpeg before running this downloader.')
def download(p):
    target=DEST/f"{p['id']}.m4a"
    if target.exists() and target.read_bytes()[4:8]==b'ftyp': return None
    url=f"https://raw.githubusercontent.com/PokeAPI/cries/main/cries/pokemon/latest/{p['id']}.ogg"
    for attempt in range(3):
        try:
            if args.archive:
                content=sources[str(p['id'])]
            else:
                with urllib.request.urlopen(url,timeout=30) as response: content=response.read()
            # Some upstream .ogg files contain MP3 data; ffmpeg detects the actual codec.
            if not (content.startswith((b'OggS',b'ID3')) or content[:2] in (b'\xff\xfb',b'\xff\xf3',b'\xff\xf2')): raise ValueError('Unrecognized audio file')
            with tempfile.TemporaryDirectory(prefix='pokemon-cry-') as folder:
                source=pathlib.Path(folder)/'cry.ogg';source.write_bytes(content)
                temporary=target.with_suffix('.tmp.m4a')
                subprocess.run(['ffmpeg','-loglevel','error','-y','-i',str(source),'-threads','1','-c:a','aac','-b:a','64k','-movflags','+faststart',str(temporary)],check=True,capture_output=True)
                if temporary.read_bytes()[4:8]!=b'ftyp': raise ValueError('Invalid converted audio')
                temporary.replace(target)
            return None
        except Exception as error:
            if attempt==2:return f"{p['id']}: {error}"
            time.sleep(attempt+1)
errors=[]
with concurrent.futures.ThreadPoolExecutor(max_workers=6) as executor:
    for index,result in enumerate(executor.map(download,pokemon),1):
        if result:errors.append(result)
        if index%100==0:print(f'Processed {index}/{len(pokemon)} cries',flush=True)
if errors:
    print('\n'.join(errors));raise SystemExit('Some cries failed. Rerun to retry missing files.')
# Preserve metadata written by other asset tools while downloads were running.
pokemon=json.loads(DATA.read_text())
for p in pokemon:p['cry']=f"./assets/cries/{p['id']}.m4a"
DATA.write_text(json.dumps(pokemon,separators=(',',':')))
print(f"Ready: {len(pokemon)} cries, {sum(p.stat().st_size for p in DEST.glob('*.m4a'))/1024**2:.1f} MiB",flush=True)

import {readFileSync,statSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const root=new URL('../dist/',import.meta.url);
const data=JSON.parse(readFileSync(new URL('pokemon.json',root),'utf8'));
for(const pokemon of data){const expected=`./assets/pokemon/${pokemon.id}.png`;if(pokemon.artwork!==expected)throw Error(`Missing local artwork path for ${pokemon.name}`);const file=new URL(expected,root);if(statSync(file).size<8||readFileSync(file).subarray(0,8).toString('hex')!=='89504e470d0a1a0a')throw Error(`Invalid image: ${fileURLToPath(file)}`)}
for(const pokemon of data){const expected=`./assets/cries/${pokemon.id}.m4a`;if(pokemon.cry!==expected)throw Error(`Missing cry path for ${pokemon.name}`);if(readFileSync(new URL(expected,root)).subarray(4,8).toString()!=='ftyp')throw Error(`Invalid cry for ${pokemon.name}`)}
const app=readFileSync(new URL('app.js',root),'utf8');if(app.includes('raw.githubusercontent.com')||app.includes('pokeapi.co/api'))throw Error('Cards must use bundled artwork and data.');
console.log(`Verified ${data.length} local Pokémon records, PNG artwork files, and M4A cries.`);

// Refresh a factual snapshot from Taco Bell's public Los Angeles directory.
import fs from 'node:fs/promises';
import {validPlace} from '../web/navigation.js';
const source='https://locations.tacobell.com/ca/los-angeles.html';
const html=process.argv[2] ? await fs.readFile(process.argv[2],'utf8') : await (await fetch(source)).text();
let directory;
for(const match of html.matchAll(/%7B[^\s<>"\x27]+/g)) {
  try { const doc=JSON.parse(decodeURIComponent(match[0])).document; if(doc?.dm_directoryChildren) directory=doc; } catch {}
}
if(!directory) throw new Error('Directory format changed; no data overwritten.');
const places=directory.dm_directoryChildren.map(p=>({name:p.name+' — '+p.address.line1,address:p.address.line1+', '+p.address.city+', '+p.address.region+' '+p.address.postalCode,lat:p.yextDisplayCoordinate?.latitude,lon:p.yextDisplayCoordinate?.longitude,source:'https://locations.tacobell.com/'+p.slug+'.html'}));
if(places.length!==Number(directory.dm_baseEntityCount) || places.length<10 || !places.every(validPlace)) throw new Error('Location completeness or coordinate validation failed.');
if(!places.some(p=>p.address.includes('2722 S. Figueroa')) || !places.some(p=>p.address.includes('3629 South Vermont'))) throw new Error('Expected USC-area locations missing; review the directory.');
await fs.writeFile(new URL('../web/los-angeles.json',import.meta.url),JSON.stringify(places,null,2)+'\n');
console.log('Imported '+places.length+' Los Angeles directory entries, including Figueroa and Vermont near USC.');

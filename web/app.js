import {labels, normalize, distance, bearing, ledFor, validPlace} from './navigation.js';
import {config} from './config.js';
import {createRelay} from './relay.js';
import {nearestThree, nextSelection, mapUrls} from './destinations.js';
import {googleMapsEmbedKey} from './maps-config.js';
const $ = id => document.getElementById(id);
let relay=null, busy=false, retryAt=0, mode='stopped', manual=0;
let position=null, heading=null, headingAt=0, target=null, arrived=false, places=[], watch=null, wake=null;
let candidates=[], selected=0, selectionCount=null, selectionBusy=false, selectionRetryAt=0, navigationRun=0;
const leds=[];
for(let i=0;i<9;i++) { const el=document.createElement('div'); el.className='led'+(i===8?' center':''); el.textContent=i===8?'HERE':labels[i]; const angle=i*Math.PI/4; el.style.left=(i===8?120:120+94*Math.sin(angle))+'px'; el.style.top=(i===8?120:120-94*Math.cos(angle))+'px'; $('ring').append(el); leds.push(el); }
function preview(c) { leds.forEach((el,i)=>el.classList.toggle('on',c.active && (c.arrived ? i===8 : i===c.led))); }
function off(message) { $('reading').textContent=message; return {active:false,led:0,arrived:false}; }
function chooseDestination(index) {
  selected = index;
  const next = candidates[index];
  if (target === next) return;
  target = next;
  arrived = false;
  const {google, embed} = mapUrls(target, googleMapsEmbedKey);
  $('destinationMap').src = embed.href;
  $('destinationMap').title = 'Map of ' + target.name;
  $('googleMaps').href = google.href;
  $('selectedDestination').textContent = (index + 1) + ' of ' + candidates.length + ' · ' + target.name;
  Array.from($('destinationList').children).forEach((button, i) => {
    button.setAttribute('aria-pressed', String(i === index));
  });
}
function showDestinations(list) {
  candidates = list;
  $('destinationList').replaceChildren(...candidates.map((place, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = (index + 1) + '. ' + place.name;
    button.onclick = () => { chooseDestination(index); tick(); };
    return button;
  }));
  $('destinationPanel').hidden = false;
  chooseDestination(0);
}
async function pollSelector() {
  if (!relay || mode !== 'navigation' || !candidates.length || $('useManual').checked || document.hidden ||
      selectionBusy || Date.now() < selectionRetryAt) return;
  const run = navigationRun;
  selectionBusy = true;
  try {
    const count = await relay.readSelection();
    if (run !== navigationRun || mode !== 'navigation' || $('useManual').checked || document.hidden) return;
    if (selectionCount !== null && candidates.length && count > selectionCount) {
      chooseDestination(nextSelection(selected, count - selectionCount, candidates.length));
    }
    selectionCount = count;
    $('selectorStatus').textContent = 'Press the spare board’s button to advance.';
  } catch {
    if (run !== navigationRun || mode !== 'navigation') return;
    selectionRetryAt = Date.now() + 5000;
    $('selectorStatus').textContent = 'Selector unavailable. You can still pick a destination here.';
  } finally {
    selectionBusy = false;
  }
}
function command() {
  if(document.hidden) return off('Paused — return to this tab.');
  if(mode==='stopped') return off('Stopped — lights off.');
  if(mode==='manual') { $('reading').textContent=manual===8?'Manual test: flashing green':'Manual test: '+labels[manual]; return {active:true,led:manual%8,arrived:manual===8}; }
  if(!position || Date.now()-position.at>10000) return off('Waiting for a fresh GPS fix…');
  if(position.accuracy>50) return off('GPS accuracy is poor. Move to an open area.');
  if(!target) {
    showDestinations($('useManual').checked
      ? [{name:$('destinationName').value.trim(),lat:Number($('lat').value),lon:Number($('lon').value)}]
      : nearestThree(position, places));
  }
  if(!Number.isFinite(heading) || Date.now()-headingAt>3000) return off('Waiting for compass readings…');
  const meters=distance(position,target);
  if(meters>45 || position.accuracy>25) arrived=false;
  else if(meters<=30) arrived=true;
  const correction=Number($('offset').value)||0;
  const led=ledFor(bearing(position,target),normalize(heading+correction));
  $('reading').textContent=arrived?'Arrived — '+target.name:target.name+' · '+Math.round(meters)+' m · '+labels[led];
  $('sensor').textContent='GPS ±'+Math.round(position.accuracy)+' m · heading '+Math.round(heading)+'°';
  return {active:true,led,arrived};
}
async function jsonFetch(url, options={}) { const r=await fetch(url,{...options,signal:AbortSignal.timeout(8000)}); const data=await r.json(); if(!r.ok) throw new Error(data.error?.message || data.error || 'Request failed ('+r.status+')'); return data; }
async function tick() {
  preview(command());
  if(!relay || busy || Date.now()<retryAt) return;
  busy=true;
  try { await relay.send(command()); $('relay').textContent='Instructions sent · '+new Date().toLocaleTimeString(); }
  catch(e) { retryAt=Date.now()+10000; $('relay').textContent=e.message+' Lights switch off if the connection is lost.'; }
  finally { busy=false; }
}
async function connectAutomatically() {
  const setup = new URLSearchParams(location.hash.slice(1)).get('setup');
  if(setup) history.replaceState(null,'',location.pathname+location.search);
  busy=true;
  try {
    if(!isSecureContext) throw new Error('Open the published HTTPS tracker.');
    relay=createRelay(config,localStorage);
    await relay.connect(setup || undefined);
    $('relay').textContent='Connected. Ready to track.';
  } catch(e) { retryAt=Date.now()+10000; $('relay').textContent=e.message; }
  finally { busy=false; }
}
connectAutomatically();
labels.forEach((name,i)=>{const button=document.createElement('button');button.textContent=name;button.onclick=()=>{mode='manual';manual=i;tick();};$('manual').append(button);});
$('arrival').onclick=()=>{mode='manual';manual=8;tick();};
$('stop').onclick=()=>{mode='stopped'; if(watch!==null){navigator.geolocation.clearWatch(watch);watch=null;} wake?.release(); tick();};
function orientation(e) { let value=null; if(Number.isFinite(e.webkitCompassHeading) && (!Number.isFinite(e.webkitCompassAccuracy) || (e.webkitCompassAccuracy>=0 && e.webkitCompassAccuracy<=30))) value=e.webkitCompassHeading; else if(e.absolute===true && Number.isFinite(e.alpha)) value=normalize(360-e.alpha); if(value!==null){heading=value;headingAt=Date.now();} }
window.addEventListener('deviceorientation',orientation);
window.addEventListener('deviceorientationabsolute',orientation);
$('navigate').onclick=async()=>{
  try {
    if(!isSecureContext) throw new Error('Open this site over HTTPS to use phone sensors.');
    if(!$('useManual').checked && !places.length) throw new Error('Wait for the location list, upload a list, or choose a manual destination.');
    if($('useManual').checked && (!$('lat').value.trim() || !$('lon').value.trim() || !validPlace({name:$('destinationName').value.trim(),lat:Number($('lat').value),lon:Number($('lon').value)}))) throw new Error('Enter a name and valid destination coordinates first.');
    if(!window.DeviceOrientationEvent || !navigator.geolocation) throw new Error('This browser does not expose the required sensors.');
    if(typeof DeviceOrientationEvent.requestPermission==='function' && await DeviceOrientationEvent.requestPermission()!=='granted') throw new Error('Compass permission was not granted.');
    if(watch!==null) navigator.geolocation.clearWatch(watch);
    position=null;target=null;arrived=false;mode='navigation';
    navigationRun++;
    candidates=[];selectionCount=null;selectionRetryAt=0;
    $('destinationPanel').hidden=true;
    $('selectorStatus').textContent=$('useManual').checked ? '' : 'Waiting for a GPS fix to rank destinations…';
    watch=navigator.geolocation.watchPosition(p=>{position={lat:p.coords.latitude,lon:p.coords.longitude,accuracy:p.coords.accuracy,at:p.timestamp};},e=>{position=null;$('sensor').textContent='Location error: '+e.message;},{enableHighAccuracy:true,maximumAge:0,timeout:15000});
    try{wake=await navigator.wakeLock?.request('screen');}catch{} tick();
  }catch(e){mode='stopped';$('sensor').textContent=e.message;tick();}
};
$('places').onchange=async()=>{try{const file=$('places').files[0];if(!file)return; if(file.size>1000000)throw new Error('Use a list smaller than 1 MB.');const data=JSON.parse(await file.text());if(!Array.isArray(data)||!data.length||!data.every(validPlace))throw new Error('Expected a nonempty array of {name, lat, lon}.');places=data;mode='stopped';target=null;$('useManual').checked=false;$('catalog').textContent='Using uploaded list: '+data.length+' destinations.';$('sensor').textContent='Tap start to select the nearest.';tick();}catch(e){$('sensor').textContent=e.message;}};
$('useManual').onchange=()=>{mode='stopped';target=null;tick();};
jsonFetch('los-angeles.json').then(data=>{if(!Array.isArray(data)||!data.length||!data.every(validPlace))throw new Error('Invalid location list');if(!places.length){places=data;$('catalog').textContent=data.length+' Los Angeles locations ready, including near USC.';}}).catch(e=>{$('catalog').textContent='Could not load LA locations: '+e.message;});
document.addEventListener('visibilitychange',()=>{if(document.hidden){mode='stopped';wake?.release();} tick();});
setInterval(tick,1000);
setInterval(pollSelector,1000);
preview(command());

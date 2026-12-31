if('serviceWorker'in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{})
privacy.begin(function startWeather(){
const $=id=>document.getElementById(id),dialog=document.querySelector('dialog'),body=document.body
const paths={pin:'M20 10Q20 15 12 22Q4 15 4 10A8 8 0 1 1 20 10 M15 10a3 3 0 1 0-6 0a3 3 0 1 0 6 0',down:'M6 9l6 6 6-6',off:'M3 9h4l6-5v16l-6-5H3Z M17 10l5 5m0-5-5 5',on:'M3 9h4l6-5v16l-6-5H3Z M16 8q4 4 0 8m3-11q7 7 0 14',gear:'M10 2h4l1 3 3-1 3 4-2 3v2l2 3-3 4-3-1-1 3h-4l-1-3-3 1-3-4 2-3v-2L3 8l3-4 3 1Z M16 12a4 4 0 1 0-8 0a4 4 0 1 0 8 0',clock:'M21 12a9 9 0 1 1-18 0a9 9 0 1 1 18 0 M12 6v6l4 2',refresh:'M21 10a9 9 0 1 0-1 7M21 4v6h-6',calendar:'M3 5h18v16H3Z M3 10h18M8 3v4m8-4v4',bars:'M4 20v-6m8 6V4m8 16V9',wind:'M2 9h12a3 3 0 1 0-3-3M2 13h17a2 2 0 1 0-2-2M4 17h8a2 2 0 1 1-2 2',drop:'M12 2Q5 11 5 15a7 7 0 1 0 14 0Q19 11 12 2Z',sun:'M17 12a5 5 0 1 0-10 0a5 5 0 1 0 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1'}
const icon=k=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"><path d="'+paths[k]+'"/></svg>'
const names=['Iron Man','Thor','Captain America','Spider-Man','Forest Breeze','Doctor Strange','Doctor Doom'],colors=['#ff805e','#7ccfff','#95baff','#ff525d','#a7daa2','#ffbf47','#78dfff'],base={cities:[{name:'Kolkata',latitude:22.57,longitude:88.36}],unit:'°C',mode:'Dark',quality:'Balanced',theme:-1,entrance:true,powers:true,sky:true,reduce:false,wide:false}
const opts={unit:['°C','°F'],mode:['Dark','Light','Auto'],quality:['Battery Saver','Balanced','High','Ultra Cinematic']},tog={entrance:'Hero entrance',powers:'Hero effects',sky:'Weather animation',wide:'Cinematic mode',reduce:'Reduce motion'}
// Normalise lookup text without dropping non-Latin place names or accents.
function cityQuery(value){
  if(typeof value!=='string'||value.length>100)return ''
  const q=value.normalize('NFC').trim().replace(/ +/g,' ')
  return /^[\p{L}\p{M}\p{N} .,()'’‘&/·‐–-]+$/u.test(q)?q:''
}
const validCity=c=>c&&typeof c.name==='string'&&c.name.trim().length>0&&c.name.length<100&&!/[<>\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/.test(c.name)&&Number.isFinite(c.latitude)&&Math.abs(c.latitude)<=90&&Number.isFinite(c.longitude)&&Math.abs(c.longitude)<=180
function countryInfo(code){return typeof code==='string'&&/^[A-Z]{2}$/.test(code)?{countryCode:code}:{}}
function preferences(a){
  if(!a||!Array.isArray(a.cities)||!a.cities.length||a.cities.length>20||!a.cities.every(validCity)||!Number.isInteger(a.theme)||a.theme< -1||a.theme>6||Object.keys(opts).some(k=>!opts[k].includes(a[k]))||Object.keys(tog).some(k=>typeof a[k]!=='boolean'))return null
  const prefs=Object.fromEntries(Object.keys(base).map(k=>[k,a[k]]))
  prefs.cities=a.cities.map(({name,latitude,longitude,countryCode})=>({name:name.trim(),latitude,longitude,...countryInfo(countryCode)}))
  return prefs
}
const {read,write}=privacy
let p=preferences(read('prefs'))||structuredClone(base),hero,preview=-1,day,stop,data,statusText='',rain=false,count=7,n=0,ctxAudio,loading=false
const save=()=>write('prefs',p),city=()=>p.cities[0],fmt=(d,o)=>new Date(d).toLocaleString('en-US',o),two=v=>String(v).padStart(2,'0'),date=d=>d.getFullYear()+'-'+two(d.getMonth()+1)+'-'+two(d.getDate()),temp=v=>Number.isFinite(v)?Math.round(p.unit==='°C'?v:v*1.8+32)+'°':'—',hour=t=>(+t.slice(11,13)%12||12)+(+t.slice(11,13)<12?' AM':' PM')
function localDay(){return (new Date().getDay())}
// Keep the current artwork visible while the next image decodes. Each new
// selection supersedes an unfinished request, including rapid arrow taps.
const scenes=['iron','thor','captain','web','forest','spell','sky'].map(id=>$(id+'Scene'))
const stage=document.querySelector('section'),picker=$('picker'),forecastPanel=document.querySelector('main')
let switchTimer=0,requestId=0,pendingHero=null,departing=null,transitionEffects=[],warmup=0
const selectedHero=()=>preview>=0?preview:p.theme>=0?p.theme:(localDay()+6)%7
function finishSwitch(){
  clearTimeout(switchTimer)
  for(const a of transitionEffects)a.cancel()
  transitionEffects=[]
  if(departing){
    departing.classList.remove('departing')
    departing.removeAttribute('aria-hidden')
    departing.hidden=true
    departing=null
  }
}
function warmNeighbours(){
  clearTimeout(warmup)
  if(stop||navigator.connection?.saveData||navigator.deviceMemory<=2)return
  warmup=setTimeout(()=>{
    if(document.hidden||!visible||pendingHero!==null)return
    for(const i of [(hero+1)%7,(hero+6)%7]){
      const img=scenes[i].querySelector('img')
      if(!img.complete){img.fetchPriority='low';img.loading='eager'}
      img.decode().catch(()=>{})
    }
  },650)
}
async function appearance(enter=true){
  const ticket=++requestId,target=selectedHero()
  const motion=enter&&p.entrance&&!p.reduce&&p.quality!=='Battery Saver'&&!matchMedia('(prefers-reduced-motion: reduce)').matches
  const switching=hero!==undefined&&hero!==target
  pendingHero=target
  if(switching){
    if(frameId){cancelAnimationFrame(frameId);frameId=0}
    const img=scenes[target].querySelector('img')
    if(!img.complete){
      img.fetchPriority='high'
      img.loading='eager'
      try{await img.decode()}catch{}
    }else await Promise.resolve()
    if(ticket!==requestId)return
  }
  pendingHero=null
  const fade=motion&&switching&&visible&&!document.hidden&&stage.animate
  const prev=scenes[hero]
  const before=fade?forecastPanel.getBoundingClientRect().top:0
  const pickerY=fade?picker.getBoundingClientRect().top:0
  finishSwitch()
  applyAppearance(enter&&!fade)
  if(fade){
    // Keep the outgoing scene out of grid sizing. Only its opacity changes.
    departing=prev
    prev.classList.add('departing')
    prev.setAttribute('aria-hidden','true')
    prev.hidden=false
    const after=forecastPanel.getBoundingClientRect().top
    const offset=pickerY-picker.getBoundingClientRect().top
    const timing={duration:340,easing:'cubic-bezier(.25,.65,.25,1)'}
    const blend=prev.animate([{opacity:1},{opacity:0}],{...timing,fill:'forwards'})
    transitionEffects.push(blend,$('summary').animate([{opacity:.15},{opacity:1}],timing))
    if(Math.abs(before-after)>1){
      // Move the details as one layer instead of resizing the page every frame.
      transitionEffects.push(forecastPanel.animate([{transform:'translate3d(0,'+(before-after)+'px,0)'},{transform:'translate3d(0,0,0)'}],timing))
    }
    if(Math.abs(offset)>1)transitionEffects.push(picker.animate([{transform:'translateY('+offset+'px)'},{transform:'translateY(0px)'}],{...timing,composite:'add'}))
    const settled=()=>{
      if(transitionEffects[0]!==blend)return
      finishSwitch()
      syncFrames()
    }
    blend.onfinish=settled
    // Some browsers delay finish events while the device is busy.
    switchTimer=setTimeout(settled,timing.duration+100)
  }
  syncFrames()
  warmNeighbours()
}
function applyAppearance(enter){
day=localDay();hero=selectedHero()
if(canvas.width>1){canvas.width=1;canvas.height=1}
body.classList.toggle('light',p.mode==='Light'||p.mode==='Auto'&&matchMedia('(prefers-color-scheme: light)').matches)
body.classList.toggle('wide',p.wide);body.style.setProperty('--accent',colors[hero]);$('hero').textContent=names[hero]
stop=p.reduce||matchMedia('(prefers-reduced-motion: reduce)').matches||p.quality==='Battery Saver'
body.classList.toggle('stop',stop)
body.classList.toggle("noSky",!p.sky);body.dataset.hero=hero;
$('forestScene').hidden=hero!==4
$('forestAir').hidden=$('locks').hidden=hero!==4||stop||!p.powers
$('skyScene').hidden=hero!==6
$('skyRays').hidden=hero!==6||stop||!p.powers
$('captainScene').hidden=hero!==2
$('captainMotion').hidden=stop||!p.powers||hero!==2
$('thorScene').hidden=hero!==1
$('stormLight').hidden=stop||!p.powers||hero!==1
$('ironScene').hidden=hero!==0
$('ironScene').classList.toggle('live',hero===0&&p.powers&&!stop)
$('ironScene').getAnimations().forEach(a=>a.cancel())

$('spellScene').hidden=hero!==5;if(hero===5){light.clearRect(0,0,1200,710);if(enter&&!stop&&p.powers&&p.entrance)$('spellScene').animate([{opacity:.24},{opacity:1}],{duration:740,easing:'ease-out'})}
$('webScene').hidden=hero!==3
$('webLight').hidden=hero!==3||stop||!p.powers
}
function kind(c){return c===0?'Clear':c<3?'Partly cloudy':c===3?'Overcast':c<50?'Fog':c>=95?'Thunderstorm':c>=71&&c<=77||c>=85?'Snow':c<60?'Drizzle':'Rain'}
function weather(c,day=1){
let k=kind(c),wet=['Drizzle','Rain','Thunderstorm'].includes(k),y=c?13:19,x=c?14:20
return '<svg class="weather" viewBox="0 0 40 40" role="img" aria-label="'+(day&&!c?'Sunny':k)+'">'+(c<3?(day?'<g transform="translate('+x+' '+y+')"><circle r="9" fill="#ffc142"/>'+Array.from({length:8},(_,i)=>'<path transform="rotate('+45*i+')" d="M0 -12v-3" stroke="#ffbd37" stroke-width="2.6" stroke-linecap="round"/>').join('')+'</g>':'<path fill="#ffdb83" transform="translate('+x+' '+y+')" d="M0-12A12 12 0 1 0 12 1Q-3 3 0-12"/>'):'')+(c?'<path fill="#e1ecfa" d="M9 29a7 7 0 0 1 0-14 11 11 0 0 1 21 1 6.6 6.6 0 1 1 1 13Z"/><path fill="#b5cce4" d="M4 26Q20 29 37 23Q36 29 30 29H10Q6 29 4 26"/>':'')+(c>=95?'<path fill="gold" d="M20 21h7l-6 8h5L14 40l4-9h-5Z"/>':wet?'<path stroke="#51bbff" stroke-width="3" stroke-linecap="round" d="M12 32l-2 4m11-4-2 5m11-5-2 4"/>':k==='Snow'?'<text x="7" y="39" fill="#aedfff">***</text>':k==='Fog'?'<path stroke="#aec4dc" d="M5 33h30M9 37h23"/>':'')+'</svg>'
}
const current='temperature_2m,apparent_temperature,is_day,weather_code,relative_humidity_2m,wind_speed_10m,wind_direction_10m,surface_pressure',hourly='temperature_2m,weather_code,precipitation_probability,visibility,uv_index,is_day',daily='temperature_2m_min,temperature_2m_max,weather_code,precipitation_probability_max,sunrise,sunset'
function sample(){
let d=new Date(),h=Array.from({length:48},(_,i)=>(d.getHours()+i)%24),days=h.slice(0,14).map((_,i)=>date(new Date(+d+i*86400000))),temps=h.map(i=>Math.round(23+5*Math.cos((i-14)*Math.PI/12)))
return {current:{time:days[0]+'T'+two(h[0])+':00',temperature_2m:temps[0],apparent_temperature:temps[0]+1,is_day:h[0]>5&&h[0]<18,weather_code:2},hourly:{time:h.map(i=>'0000-00-00T'+two(i)),temperature_2m:temps,is_day:h.map(i=>i>5&&i<18),weather_code:h.map(i=>[2,1,0,0,1,2,3,61][i%8]),precipitation_probability:h.map(i=>i%8*7)},daily:{time:days,temperature_2m_min:days.map((_,i)=>17+i%4),temperature_2m_max:days.map((_,i)=>27+i%3),weather_code:[2,0,1,61,3,2,1,0,1,2,61,2,3,0],precipitation_probability_max:days.map((_,i)=>i%4*15),sunrise:[],sunset:[]}}
}
const endpoints=new Set(['https://api.open-meteo.com/v1/forecast','https://air-quality-api.open-meteo.com/v1/air-quality','https://geocoding-api.open-meteo.com/v1/search','https://api.weather.gov/alerts'])
const retryAfter=new Map()
async function get(url){
  const u=new URL(url)
  if(u.protocol!=='https:'||!endpoints.has(u.origin+u.pathname)||u.username||u.password||u.hash)throw Error()
  if(Date.now()<(retryAfter.get(u.origin)||0))throw Error('Rate limited')
  const r=await fetch(u,{credentials:'omit',redirect:'error',cache:'no-store',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(10000)})
  if(r.status===429){
    const seconds=Number(r.headers.get('Retry-After'))
    retryAfter.set(u.origin,Date.now()+1000*Math.max(60,Math.min(86400,seconds||60)))
  }
  if(!r.ok||Number(r.headers.get('content-length'))>2000000)throw Error()
  const raw=await r.text()
  if(raw.length>2000000)throw Error()
  return JSON.parse(raw)
}
function valid(d){
  if(!d||typeof d.timezone!=='string'||d.timezone.length>80)return false
  try{new Intl.DateTimeFormat('en-US',{timeZone:d.timezone})}catch{return false}
  if(d.aqi!=null&&(!Number.isFinite(d.aqi)||d.aqi<0||d.aqi>10000))return false
  return [current,hourly,daily].every((list,i)=>{
    const t=d[['current','hourly','daily'][i]]
    if(!t||i&&(!Array.isArray(t.time)||t.time.length<(i===1?48:14)||t.time.length>(i===1?400:16)))return false
    return ('time,'+list).split(',').every(k=>{
      const ok=v=>{
        if(v===null)return i>0&&k!=='time'
        if(['time','sunrise','sunset'].includes(k)){
          return typeof v==='string'&&(i===2&&k==='time'?/^\d{4}-\d\d-\d\d$/:/^\d{4}-\d\d-\d\dT\d\d:\d\d$/).test(v)&&Number.isFinite(Date.parse(v))
        }
        return Number.isFinite(v)&&Math.abs(v)<1e7
      }
      return i?Array.isArray(t[k])&&t[k].length===t.time.length&&t[k].every(ok):ok(t[k])
    })
  })
}
// Skip requests to NWS outside the approximate coverage areas. Country
// metadata, when available from search, further narrows the selection.
function usAlertArea(c){
  if(c.countryCode&&!['US','PR','VI','GU','AS','MP'].includes(c.countryCode))return false
  const {latitude:y,longitude:x}=c
  return [[24,50,-125,-66],[51,72,-180,-129],[51,55,170,180],[18,23,-161,-154],[17,19,-68,-64],[13,21,144,147],[-15,-10,-172,-168]].some(([s,n,w,e])=>y>=s&&y<=n&&x>=w&&x<=e)
}
async function load(){
let id=++n,c=city(),q='latitude='+c.latitude+'&longitude='+c.longitude,key='forecast'+q,cached=read(key),old=valid(cached)&&Number.isSafeInteger(cached.saved)&&cached.saved>0&&cached.saved<Date.now()+300000?cached:null;loading=true;data=old||sample();statusText=old?'Cached':'Sample';$('alert').textContent='';render()
try{let d=await get('https://api.open-meteo.com/v1/forecast?'+q+'&timezone=auto&forecast_days=14&current='+current+'&hourly='+hourly+'&daily='+daily)
if(id!==n)return;if(!valid(d))throw Error();delete d.aqi;d.saved=Date.now();data=d;statusText='Updated';write(key,d)
get('https://air-quality-api.open-meteo.com/v1/air-quality?'+q+'&current=us_aqi').then(a=>{if(id===n&&Number.isFinite(a.current.us_aqi)&&a.current.us_aqi>=0&&a.current.us_aqi<=10000){d.aqi=a.current.us_aqi;write(key,d);render('stats')}}).catch(()=>{})
if(usAlertArea(c))get('https://api.weather.gov/alerts?active=true&point='+c.latitude.toFixed(4)+','+c.longitude.toFixed(4)).then(a=>{if(id===n&&Array.isArray(a.features))$('alert').textContent=a.features.map(f=>f?.properties?.headline).filter(v=>typeof v==='string').join(' · ')}).catch(()=>{})
}catch{if(id!==n)return}loading=false;render()
}
function updateClock(){
  if(!$('spellClock'))return
  const now=new Date(),timeZone=data.timezone||(city().name==='Kolkata'?'Asia/Kolkata':undefined)
  $('spellDate').textContent=fmt(now,{timeZone,weekday:innerWidth<761?'short':'long',month:innerWidth<761?'short':'long',day:'numeric'})
  $('spellClock').textContent=fmt(now,{timeZone,hour:'numeric',minute:'2-digit'})
}
// Forecast views are local to the dashboard. The popup never initialises them.
const forecastUI=(()=>{
  const rail=$('hours').parentElement,hours=$('hours'),days=$('days')
  const seen=new WeakSet(), motion=()=>!stop&&!document.hidden
  let weekTimer,hourlyKey,dailyKey,statsKey,lastGraph,selectedLocation,expanded=null
  const viewport=new IntersectionObserver(entries=>{
    for(const {target,isIntersecting} of entries){
      target.classList.toggle('inView',isIntersecting)
      if(isIntersecting)enter(target)
    }
  },{threshold:0})
  function enter(card){
    if(!card.classList.contains('inView')||seen.has(card)||!data||(!data.saved&&loading))return
    seen.add(card)
    if(!motion())return
    card.classList.add('arrive')
    setTimeout(()=>card.classList.remove('arrive'),840)
  }
  const iconWatch=new IntersectionObserver(entries=>{
    for(const entry of entries)entry.target.classList.toggle('lit',entry.isIntersecting)
  })
  function ease(el,frames,duration=290){
    if(motion()&&el.animate)el.animate(frames,{duration,easing:'cubic-bezier(.22,.75,.28,1)'})
  }
  function init(){
    document.querySelectorAll('main article').forEach(el=>viewport.observe(el))
    $('metric').setAttribute('aria-controls','hours')
    $('range').setAttribute('aria-controls','moreWeek')
    const arrow=(id,txt,sign)=>{
      const b=document.createElement('button')
      b.type='button';b.id=id;b.className='railArrow';b.setAttribute('aria-label',txt);b.innerHTML=icon('down')
      b.onclick=()=>rail.scrollBy({left:sign*rail.clientWidth*.82,behavior:motion()?'smooth':'instant'})
      $('metric').before(b)
    }
    arrow('earlier','Earlier hours',-1);arrow('later','Later hours',1)
    rail.addEventListener('scroll',edges,{passive:true})
    new ResizeObserver(edges).observe(rail)
    rail.addEventListener('keydown',e=>{
      if(e.key==='Home'||e.key==='End'){
        e.preventDefault()
        rail.scrollTo({left:e.key==='Home'?0:rail.scrollWidth,behavior:motion()?'smooth':'instant'})
      }
    })
    days.addEventListener('click',event=>{
      const b=event.target.closest('.dayButton')
      if(!b)return
      const old=days.querySelector('[aria-expanded="true"]')
      if(old)toggle(old,false)
      if(old!==b)toggle(b,true)
    })
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden)document.querySelectorAll('main article.arrive').forEach(el=>el.classList.remove('arrive'))
    })
  }
  function edges(){
    $('earlier').disabled=rail.scrollLeft<2
    $('later').disabled=rail.scrollLeft+rail.clientWidth>=rail.scrollWidth-2
  }
  function toggle(b,open){
    b.setAttribute('aria-expanded',open)
    b.nextElementSibling.setAttribute('aria-hidden',!open)
    expanded=open?b.dataset.date:null
  }
  function glyph(code,day=1){
    if(!Number.isFinite(code))return '<span class="weather unknown" aria-label="Unavailable">—</span>'
    const sky=day?'sun':'moon',k=kind(code)
    const cloud=code?'<g class="cloud"><path fill="#ecf5ff" d="M9 29a7 7 0 0 1 0-14 11 11 0 0 1 21 1 6.6 6.6 0 1 1 1 13Z"/><path fill="#b2cbe6" d="M4 26Q20 29 37 23Q36 29 30 29H10Q6 29 4 26"/></g>':''
    const orb=code>=3?'':'<g transform="translate('+(code?'14 14':'20 20')+')">'+(sky==='sun'?
      '<g class="sun"><circle r="9" fill="#ffc547"/>'+Array.from({length:8},(_,n)=>'<path transform="rotate('+45*n+')" d="M0 -12v-3" stroke="#ffc547" stroke-width="2.5" stroke-linecap="round"/>').join('')+'</g>':
      '<path fill="#ffda88" d="M0-12A12 12 0 1 0 12 1Q-3 3 0-12"/><path class="stars" fill="#ffefb5" d="M8-13l1 3 3 1-3 1-1 3-1-3-3-1 3-1z M14-5l.8 1.8 1.8.7-1.8.7L14 0l-.8-1.8-1.8-.7 1.8-.7z"/>')+'</g>'
    const drops=k==='Thunderstorm'?'<path class="bolt" fill="#ffce45" d="M20 21h7l-6 8h5L14 40l4-9h-5Z"/>':
      k==='Rain'||k==='Drizzle'?'<path class="drops" d="M12 30l-2 4m11-4-2 5m11-5-2 4" stroke="#62baff" stroke-width="3" stroke-linecap="round"/>':
      k==='Snow'?'<path class="flakes" d="M11 32h.1m8 1h.1m8-1h.1" stroke="#b9e8ff" stroke-width="4" stroke-linecap="round"/>':
      k==='Fog'?'<path class="mist" d="M6 33h27M11 37h19" stroke="#b5cce4" stroke-width="2.6" stroke-linecap="round"/>':''
    return '<svg class="weather" viewBox="0 0 40 40" role="img" aria-label="'+(code===0&&day?'Sunny':k)+'">'+orb+cloud+drops+'</svg>'
  }
  function plot(values,percent){
    const usable=values.filter(Number.isFinite)
    const low=percent?0:Math.min(...usable),high=percent?100:Math.max(...usable)
    const coords=values.map((value,j)=>Number.isFinite(value)?
      [50+100*j,high===low?27:+(45-(value-low)*36/(high-low)).toFixed(2)]:null)
    let line='',fill='',segment='',previous
    coords.concat(null).forEach(point=>{
      if(!point){
        if(previous){line+=segment;fill+=segment+'V55H'+segment.slice(1).split(' ')[0]+'Z'}
        previous=null;return
      }
      const [x,y]=point
      if(!previous)segment='M'+x+' '+y
      else segment+='C'+(x-50)+' '+previous[1]+' '+(x-50)+' '+y+' '+x+' '+y
      previous=point
    })
    return {line,fill,coords}
  }
  function hourly(h,i,change){
    const items=h.time.slice(i,i+24).map((t,j)=>[t,h.weather_code[i+j],h.is_day[i+j],h[rain?'precipitation_probability':'temperature_2m'][i+j]])
    const key=JSON.stringify([rain,p.unit,items])
    if(key===hourlyKey)return
    hourlyKey=key
    const next=plot(items.map(a=>a[3]),rain)
    $('hourTitle').innerHTML=icon('clock')+'Hourly forecast'
    $('metric').innerHTML=(rain?'Rain chance':'Temperature')+icon('refresh')
    $('metric').title=rain?'Show temperature':'Show rain chance'
    rail.ariaLabel='Hourly '+(rain?'rain chance':'temperature')+', scroll for later hours'
    if(hours.childElementCount!==items.length+1){
      hours.querySelectorAll('.hour').forEach(el=>iconWatch.unobserve(el))
      hours.innerHTML=items.map(()=>'<div class="hour"><span></span><div class="symbol"></div><b></b></div>').join('')+
        '<svg id="chart" aria-hidden="true" preserveAspectRatio="none"><defs><linearGradient id="g" x2="0" y2="1"><stop stop-color="var(--ink)" stop-opacity=".32"/><stop offset="1" stop-color="var(--ink)" stop-opacity="0"/></linearGradient></defs><path fill="url(#g)"/><path stroke="var(--ink)" stroke-width="2.2" vector-effect="non-scaling-stroke" fill="none"/>'+
        items.map(()=>'<ellipse rx="4" ry="3.5" fill="var(--ink)"/>').join('')+'</svg>'
      $('chart').setAttribute('viewBox','0 0 '+items.length*100+' 56')
      hours.style.setProperty('--slots',items.length)
      hours.querySelectorAll('.hour').forEach(el=>iconWatch.observe(el))
      lastGraph=null
    }
    items.forEach(([t,code,day,value],j)=>{
      const slot=hours.children[j],number=slot.lastElementChild
      slot.firstElementChild.textContent=j?hour(t):'Now'
      const symbol=slot.children[1],id=code+'/'+day
      if(symbol.dataset.key!==id){symbol.dataset.key=id;symbol.innerHTML=glyph(code,day)}
      number.textContent=!Number.isFinite(value)?'—':rain?value+'%':temp(value)
      if(change&&slot.classList.contains('lit'))ease(number,[{opacity:.15,transform:'translateY(4px)'},{opacity:1,transform:'none'}])
    })
    const morph=change&&motion()&&CSS.supports('d','path("M0 0")')&&lastGraph&&next.coords.every((p,j)=>p&&lastGraph.coords[j])
    const chart=$('chart')
    chart.querySelectorAll('path').forEach((path,j)=>{
      const k=j?'line':'fill'
      path.getAnimations().forEach(a=>a.cancel())
      path.setAttribute('d',next[k])
      if(morph)ease(path,[{d:'path("'+lastGraph[k]+'")'},{d:'path("'+next[k]+'")'}],390)
    })
    chart.querySelectorAll('ellipse').forEach((point,j)=>{
      const pos=next.coords[j]
      point.style.display=pos?'':'none'
      if(!pos)return
      point.setAttribute('cx',pos[0]);point.setAttribute('cy',pos[1])
      if(morph)ease(point,[{transform:'translateY('+(lastGraph.coords[j][1]-pos[1])+'px)'},{transform:'none'}],390)
    })
    if(change&&!morph)ease(chart,[{opacity:.3},{opacity:1}])
    lastGraph=next
    edges()
  }
  function rangePositions(d){
    const lo=d.temperature_2m_min,hi=d.temperature_2m_max
    const low=Math.min(...lo.filter(Number.isFinite)),high=Math.max(...hi.filter(Number.isFinite))
    return lo.map((a,j)=>{
      const b=hi[j]
      if(!Number.isFinite(a)||!Number.isFinite(b)||b<a)return null
      if(high===low)return [48,4]
      const start=(a-low)*100/(high-low),length=Math.max(3,(b-a)*100/(high-low))
      return [Math.min(start,100-length),length]
    })
  }
  function showRange(){
    $('week').innerHTML=icon('calendar')+count+'-day forecast'
    $('range').textContent=(21-count)+' days'
    $('range').setAttribute('aria-expanded',count===14)
    const more=$('moreWeek')
    more.inert=count!==14
    more.setAttribute('aria-hidden',count!==14)
    days.classList.toggle('fortnight',count===14)
  }
  function daily(d,time,change){
    const key=JSON.stringify([p.unit,d])
    if(key===dailyKey){
      if(change){
        showRange()
        clearTimeout(weekTimer)
        days.classList.toggle('weekIn',count===14&&motion())
        weekTimer=setTimeout(()=>days.classList.remove('weekIn'),840)
      }
      return
    }
    dailyKey=key
    const focused=document.activeElement?.closest('.dayButton')?.dataset.date
    const positions=rangePositions(d)
    const labels=d.time.slice(0,14).map((t,j)=>{
      const code=d.weather_code[j],chance=d.precipitation_probability_max[j]
      const label=code==null?'Unavailable':code===0?'Sunny':kind(code)
      const short=j?fmt(t+'T12:00',{weekday:'short'}):'Today'
      const stamp=fmt(t+'T12:00',{weekday:'long',month:'short',day:'numeric'})
      const detail='dayInfo'+j,opening=expanded===t
      return '<div class="forecastDay"><button type="button" class="dayButton" data-date="'+t+'" aria-expanded="'+opening+'" aria-controls="'+detail+'">'+
        '<span class="dateCell">'+short+(j?'<small>'+fmt(t+'T12:00',{day:'numeric'})+'</small>':'')+'</span>'+glyph(code)+
        '<span class="chance">'+(chance==null?'—':chance+'%')+'</span><span class="low">'+temp(d.temperature_2m_min[j])+'</span>'+
        '<span class="track"><i></i></span><span class="high">'+temp(d.temperature_2m_max[j])+'</span>'+icon('down')+'</button>'+
        '<div class="dayInfo" id="'+detail+'" aria-hidden="'+!opening+'"><div><div class="dayBody">'+
        '<strong>'+stamp+' · '+label+'</strong><span>Sunrise <b>'+time(d.sunrise[j])+'</b></span><span>Sunset <b>'+time(d.sunset[j])+'</b></span>'+
        '</div></div></div></div>'
    })
    days.querySelectorAll('.dayButton').forEach(el=>iconWatch.unobserve(el))
    days.innerHTML=labels.slice(0,7).join('')+'<div id="moreWeek"><div>'+labels.slice(7).join('')+'</div></div>'
    days.querySelectorAll('.dayButton').forEach((el,j)=>{
      const bar=el.querySelector('.track i'),bounds=positions[j]
      el.parentElement.style.setProperty('--lag',(j%7)*38+'ms')
      if(bounds){bar.style.left=bounds[0]+'%';bar.style.width=bounds[1]+'%'}else bar.hidden=true
      iconWatch.observe(el)
      if(el.dataset.date===focused)el.focus({preventScroll:true})
    })
    showRange()
  }
  function update(part,h,d,index,time){
    const place=city().latitude+','+city().longitude
    if(selectedLocation!==place){
      selectedLocation=place;expanded=null;dailyKey=null;rail.scrollLeft=0
    }
    if(part==='hours'||part==='all')hourly(h,index,part==='hours')
    if(part==='days'||part==='all')daily(d,time,part==='days')
    document.querySelectorAll('main article.inView').forEach(enter)
  }
  function stats(html){
    if(statsKey===html)return
    statsKey=html
    $('stats').innerHTML=html
  }
  return {init,update,stats}
})()

forecastUI.init()
function render(part='all'){
let {current:c,hourly:h,daily:d}=data,i=Math.max(0,h.time.findIndex(t=>t.slice(0,13)===c.time.slice(0,13))),time=t=>t?hour(t).replace(' ',':'+t.slice(14,16)+' '):'—'
if(part==='all'){
$('city').innerHTML=icon('pin')+'<span></span>'+icon('down')
$('city').querySelector('span').textContent=city().name
$('summary').innerHTML='<span id=spellDate></span><time id=spellClock></time><span class=regularDate>'+fmt(c.time,{weekday:'long',month:'long',day:'numeric'})+'</span><br><b>'+temp(c.temperature_2m)+'</b><h1>'+weather(c.weather_code,c.is_day)+(c.is_day&&!c.weather_code?'Sunny':kind(c.weather_code))+'</h1><span class=hiLo>H: '+temp(d.temperature_2m_max[0])+' &nbsp; L: '+temp(d.temperature_2m_min[0])+'<span class=divider> &nbsp; | &nbsp; </span><span class=feels>Feels like '+temp(c.apparent_temperature)+'</span></span><button id=refresh>'+icon('refresh')+statusText+(data.saved?' '+fmt(data.saved,{hour:'numeric',minute:'2-digit',month:'short',day:'numeric',timeZone:data.timezone}):' forecast')+(loading?' · Connecting…':statusText==='Updated'?'':' · Retry')+'</button>'
updateClock();$('refresh').onclick=load
}
forecastUI.update(part,h,d,i,time)
if(part!=='all'&&part!=='stats')return
if(!$('details').firstChild)$('details').innerHTML=icon('bars')+'Current conditions'
forecastUI.stats([['wind','Wind',c.wind_speed_10m,' km/h '+['N','NE','E','SE','S','SW','W','NW'][Math.round(c.wind_direction_10m/45)%8]],['drop','Humidity',c.relative_humidity_2m,'%'],['sun','UV index',h.uv_index?.[i]],['wind','Air quality (US AQI)',data.aqi],['drop','Chance of rain',h.precipitation_probability[i],'%'],['bars','Pressure',c.surface_pressure,' hPa'],['sun','Sunrise',time(d.sunrise[0])],['sun','Sunset',time(d.sunset[0])],['pin','Visibility',Number.isFinite(h.visibility?.[i])?(h.visibility[i]/1000).toFixed(1):null,' km']].map(([k,l,a,u])=>'<div>'+icon(k)+l+'<b>'+(a==null?'—':a+(u||''))+'</b></div>').join(''))
}
function panel(title,html){$('panel').innerHTML='<h2></h2>'+html;$('panel').firstElementChild.textContent=title;dialog.showModal()}
$('close').onclick=()=>dialog.close()
$('metric').onclick=()=>{rain=!rain;render('hours')}
$('range').onclick=()=>{count=21-count;render('days')}
$('prev').onclick=()=>{preview=((pendingHero??hero)+6)%7;appearance()}
$('next').onclick=()=>{preview=((pendingHero??hero)+1)%7;appearance()}
$('hero').onclick=()=>{
panel('Daily heroes',['Automatic rotation',...names].map((s,i)=>'<button class="'+(p.theme===i-1?'active':'')+'">'+(i?['Mon','Tue','Wed','Thu','Fri','Sat','Sun'][i-1]+' · ':'')+s+'</button>').join(''))
$('panel').querySelectorAll('button').forEach((b,i)=>b.onclick=()=>{p.theme=i-1;preview=-1;save();appearance();dialog.close()})}
function choose(c){if(!validCity(c))return;p.cities=[c,...p.cities.filter(x=>x.latitude!==c.latitude||x.longitude!==c.longitude)].slice(0,20);save();dialog.close();load()}
$('city').onclick=()=>{
panel('Locations','<input type=search id=query maxlength=100 autocomplete=off spellcheck=false placeholder="Search cities" aria-label="Search cities"><button id=gps>Use current location</button><div id=found></div><h3>Saved cities</h3><div id=saved></div>')
function list(id,arr){let el=$(id);el.replaceChildren();arr.forEach((c,i)=>{let line=document.createElement('div'),b=document.createElement('button');line.className='row';b.textContent=[c.name,c.admin1,c.country].filter(v=>typeof v==='string'&&v.length&&v.length<=120).join(', ');b.onclick=()=>choose({name:c.name,latitude:c.latitude,longitude:c.longitude,...countryInfo(c.country_code||c.countryCode)});line.append(b);if(i&&id==='saved'){let del=document.createElement('button');del.textContent='×';del.style.width='42px';del.ariaLabel='Remove '+c.name;del.onclick=()=>{p.cities.splice(i,1);save();list(id,p.cities)};line.append(del)}el.append(line)})}
list('saved',p.cities)
const gps=$('gps');gps.onclick=()=>navigator.geolocation.getCurrentPosition(({coords:c})=>gps.isConnected&&dialog.open&&choose({name:'My location',latitude:+c.latitude.toFixed(2),longitude:+c.longitude.toFixed(2)}),()=>{if(gps.isConnected)$('found').textContent='Location unavailable. Search for your city.'},{timeout:10000})
let timer;const query=$('query');$('query').focus();$('query').oninput=e=>{clearTimeout(timer);let q=cityQuery(e.target.value),el=$('found');el.textContent='';if(!q&&query.value.trim()){el.textContent='Enter a city name.';return}if(q.length<2)return;timer=setTimeout(async()=>{if(!query.isConnected||!dialog.open)return;try{let a=await get('https://geocoding-api.open-meteo.com/v1/search?count=6&name='+encodeURIComponent(q));if($('query')===query&&cityQuery(query.value)===q)Array.isArray(a.results)&&a.results.some(validCity)?list('found',a.results.filter(validCity).slice(0,6)):el.textContent='No matches'}catch{if(query.isConnected&&cityQuery(query.value)===q)el.textContent='Search unavailable. Try again online.'}},350)}
}

$('settings').innerHTML=icon('gear');$('settings').onclick=()=>{
panel('Settings','<button id=security>Privacy &amp; security <small>'+(privacy.enabled()?'Lock on':'Lock off')+'</small></button>'+Object.entries(opts).map(([k,v])=>'<label>'+({unit:'Temperature',mode:'Appearance',quality:'Quality'})[k]+'<select id='+k+'>'+v.map(a=>'<option '+(p[k]===a?'selected':'')+'>'+a+'</option>').join('')+'</select></label>').join('')+Object.keys(tog).map(k=>'<label>'+tog[k]+'<input id='+k+' type=checkbox '+(p[k]?'checked':'')+'></label>').join('')+'<button id=export>Export encrypted backup</button><button id=import>Import settings</button><input hidden type=file accept=".json" id=file><p id=msg></p><small>Saved cities include coordinates. Weather data is requested from Open-Meteo. Official alerts cover the US only.</small>')
for(let k of Object.keys({...opts,...tog}))$(k).onchange=e=>{p[k]=tog[k]?e.target.checked:e.target.value;save();appearance(false);render()}
$('security').onclick=securityPanel
$('export').onclick=exportSettings
$('import').onclick=()=>$('file').click()
$('file').onchange=importSettings
}
function passphrase(title,info,create,action){
  panel(title,'<form id="keyForm" class="keyForm"><p id="keyInfo"></p><label>Passphrase<input type="password" id="firstKey" required maxlength="256" autocomplete="'+(create?'new-password':'current-password')+'"></label>'+
    (create?'<label>Confirm passphrase<input id="secondKey" type="password" required maxlength="256" autocomplete="new-password"></label>':'')+
    '<p id="privacyMessage" role="status"></p><button class="primary" type="submit">Continue</button><button id="back" type="button">Cancel</button></form>')
  $('keyInfo').textContent=info
  $('back').onclick=()=>$('settings').click()
  const form=$('keyForm'),status=$('privacyMessage'),submit=form.querySelector('button')
  $('firstKey').focus()
  form.onsubmit=async e=>{
    e.preventDefault()
    if(submit.disabled)return
    const secret=$('firstKey').value
    if(create&&(secret.trim().length<12||secret!==$('secondKey').value)){
      status.textContent='Enter at least 12 characters and match both entries.'
      return
    }
    submit.disabled=true
    $('back').disabled=true
    status.textContent='Working…'
    form.reset()
    try{await action(secret,()=>dialog.open&&form.isConnected)}
    catch{status.textContent=create?'Could not save. Check available storage and use HTTPS.':'Unable to open backup. Check the file and passphrase.'}
    finally{submit.disabled=false;form.querySelector('#back').disabled=false}
  }
}
dialog.addEventListener('close',()=>{$('panel').replaceChildren()})
function securityPanel(){
  const enabled=privacy.enabled()
  panel('Privacy & security','<p>'+(enabled?'App lock is on. Saved cities, preferences and cached forecasts are encrypted on this device. The app locks after 5 minutes of inactivity.':'App lock is off. Anyone with access to this browser profile can see your saved cities and forecasts.')+'</p>'+
    '<button id="secureAction">'+(enabled?'Lock now':'Enable app lock')+'</button>'+
    '<p>Open-Meteo receives your city search or selected coordinates. US alerts may send coordinates to weather.gov. Saved lists and settings stay on this device unless you export them. Device location is optional and rounded to two decimal places. Use city search to keep your GPS location private.</p>'+
    '<p>New backups require a separate passphrase. Older downloads may still contain readable coordinates.</p><button id="settingsBack">Back to settings</button>')
  $('settingsBack').onclick=()=>$('settings').click()
  $('secureAction').onclick=enabled?privacy.protect:()=>passphrase('Enable app lock','Use a unique passphrase of 12 or more characters. Keep it in a password manager. It cannot be recovered. Close older tabs first. This protects data in this browser only.',true,async(secret,currentForm)=>{
    await privacy.enable(secret,p)
    if(currentForm())securityPanel()
  })
}
function exportSettings(){
  passphrase('Encrypted backup','Choose a backup passphrase of at least 12 characters. You will need it to restore your settings and saved city coordinates.',true,async(secret,currentForm)=>{
    const content=await privacy.backup(p,secret)
    if(!currentForm())return
    const a=document.createElement('a')
    a.href=URL.createObjectURL(new Blob([content],{type:'application/json'}))
    a.download='weather-encrypted.json'
    a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),30000)
    dialog.close()
  })
}
async function importSettings(e){
  const field=e.target,file=field.files[0]
  if(!file)return
  field.value=''
  function review(value){
    const next=preferences(value)
    if(!next)throw Error()
    panel('Restore settings','<p id="review"></p><button id="restore">Replace settings and cities</button><button id="cancelRestore">Cancel</button>')
    $('review').textContent='Restore '+next.cities.length+' saved location(s), starting with '+next.cities[0].name+'? This replaces your settings and sends the first location to the weather provider. Your app lock stays unchanged.'
    $('cancelRestore').onclick=()=>$('settings').click()
    $('restore').onclick=()=>{p=next;save();preview=-1;appearance();dialog.close();load()}
  }
  try{
    if(file.size>50000)throw Error()
    const box=JSON.parse(await file.text())
    if(!field.isConnected)return
    if(box?.kind==='weather.backup.v1'){
      passphrase('Open backup','Enter the passphrase used to export this file.',false,async(secret,currentForm)=>{
        const value=await privacy.restore(box,secret)
        if(currentForm())review(value)
      })
    }else review(box)
  }catch{if(field.isConnected)$('msg').textContent='Invalid settings file. Nothing was changed.'}
}
$('sound').innerHTML=icon('off');$('sound').onclick=()=>{
if(ctxAudio){ctxAudio.close();ctxAudio=null;$('sound').innerHTML=icon('off');return}
let a=ctxAudio=new AudioContext(),b=a.createBuffer(1,a.sampleRate*5,a.sampleRate),v=b.getChannelData(0),s=a.createBufferSource(),f=a.createBiquadFilter(),g=a.createGain()
for(let i=0;i<v.length;i++)v[i]=Math.random()*2-1
f.frequency.value=400;g.gain.value=.14;s.buffer=b;s.loop=true;s.connect(f).connect(g).connect(a.destination);s.start();$('sound').innerHTML=icon('on')}
let canvas=document.querySelector('canvas'),x=canvas.getContext('2d'),visible=true,last=0
function fitSky(){if(hero!==5||stop||!p.sky)return;const w=canvas.clientWidth,h=canvas.clientHeight;if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}}
new ResizeObserver(()=>{if(!departing)fitSky()}).observe(canvas)
new IntersectionObserver(a=>{visible=a[0].isIntersecting;syncFrames()}).observe(stage)
// Coordinates in the original 1200 × 710 painting. Sample by length for steady speed.
const spellCanvas=$('spellLight'),light=spellCanvas.getContext('2d')
function makeTrail(points){
  const steps=[]
  for(let i=1;i<points.length;i++){
    const [x,y]=points[i-1],dx=points[i][0]-x,dy=points[i][1]-y
    const count=Math.ceil(Math.hypot(dx,dy)/2)
    for(let j=0;j<count;j++)steps.push([x+dx*j/count,y+dy*j/count])
  }
  return steps
}
const trails=[
  makeTrail([[821,161],[814,195],[798,216],[762,231],[725,241],[691,244],[677,251],[659,270],[637,281],[621,306],[606,323],[580,342],[551,351],[528,351],[505,363],[493,358],[488,330],[476,304],[455,277],[432,264],[392,261],[375,266],[369,282],[374,305],[392,335],[422,365],[449,392],[453,405],[438,430],[418,454],[402,458],[368,448],[331,428],[301,398],[277,368],[251,351],[209,338],[166,327],[136,330],[146,354],[133,375],[107,405],[87,419],[70,408]]),
  makeTrail([[789,321],[813,336],[845,336],[869,335],[900,346],[919,338],[930,319],[921,292],[925,269],[942,249],[967,243],[999,243],[1020,249],[1042,267],[1061,299],[1071,342],[1074,389],[1073,424],[1068,441],[1054,444],[1033,431],[1001,409],[970,390],[954,387],[943,407],[920,440],[918,464],[938,507],[956,545],[965,580],[961,594],[945,598],[907,580],[878,561],[848,547],[830,536],[845,500],[844,488],[825,493],[811,507],[774,575],[752,588],[733,591],[719,606]])
]
const glow=document.createElement('canvas')
glow.width=glow.height=128
const gc=glow.getContext('2d'),falloff=gc.createRadialGradient(64,64,0,64,64,64)
for(const [at,color] of [[0,'#fffde2'],[.09,'#ffef9e'],[.27,'#ffb820bb'],[.58,'#ff790938'],[1,'#ff670000']])falloff.addColorStop(at,color)
gc.fillStyle=falloff;gc.fillRect(0,0,128,128)
function flare(a,b,r,alpha){
  light.globalAlpha=alpha;light.drawImage(glow,a-r,b-r,2*r,2*r)
}
function castSpell(ms){
  const t=ms/1000,cycle=2*Math.PI
  light.clearRect(0,0,1200,710)
  if(!p.powers||stop)return
  light.globalCompositeOperation='lighter'
  for(const [i,path] of trails.entries()){
    const phase=(t/4.8+i*.48)%1,beat=.5+.5*Math.cos(cycle*phase)
    const [a,b]=i?[797,325]:[815,199]
    flare(a,b,50+34*beat,.4+.4*beat)
    flare(a,b,17+13*beat,.95)
    // Two glints run out from each wrist, fading at the ends of the painted light.
    for(const offset of [0,.5]){
      const f=(phase+offset)%1,head=Math.floor(f*path.length)
      for(let j=0;j<64&&j<=head;j+=2){
        const [xx,yy]=path[head-j]
        flare(xx,yy,j===0?29:10,(1-j/64)*Math.min(1,8*(1-f))*(offset?.47:.87))
      }
    }
    for(let j=0;j<(p.quality==='Balanced'?20:35);j++){
      const u=(t*.46+j*.618+i*.37)%1,angle=j*2.4+t*.3
      const r=12+u*84
      flare(a+r*Math.cos(angle),b+r*Math.sin(angle)-u*39,1.4+3*(1-u),Math.sin(u*Math.PI)*.83)
    }
  }
  // Tilted halo follows the elliptical spell around the forward wrist.
  light.save();light.translate(823,319);light.rotate(.32)
  for(let j=0;j<3;j++){
    const start=t*(j%2?-1.18:1.1)+j*2.09
    light.beginPath();light.ellipse(0,0,43-j*4,64-j*6,0,start,start+1.1)
    light.globalAlpha=.75;light.lineWidth=1.6;light.strokeStyle='#ffe779';light.stroke()
    flare(Math.cos(start)* (43-j*4),Math.sin(start)*(64-j*6),15,.8)
  }
  light.restore();light.globalAlpha=1
}

// Monday: isolate highlights from the original artwork once. No synthetic particles.
const paintIronMotion=(()=>{
  const photo=document.querySelector('#ironScene img'),screen=$('ironMotion')
  const frame=screen.getContext('2d'),W=1920,H=1080
  const layers=[]
  let plate
  const clamp=v=>Math.max(0,Math.min(1,v))
  function surface(w,h){
    const c=document.createElement('canvas')
    c.width=w;c.height=h
    return c
  }
  function prepare(){
    plate=surface(W,H)
    const ctx=plate.getContext('2d',{willReadFrequently:true})
    ctx.drawImage(photo,0,0,W,H)
    const image=ctx.getImageData(0,0,W,H),src=image.data
    // Local background is estimated along the normal to each existing streak.
    // Move only the excess light, leaving the diffuse beam and suit untouched.
    function separate(x0,y0,w,h,weights,props){
      const sprite=surface(w,h),g=sprite.getContext('2d'),tile=g.createImageData(w,h)
      for(let j=0;j<h;j++)for(let i=0;i<w;i++){
        const x=x0+i,y=y0+j,k=(y*W+x)*4,n=(j*w+i)*4
        const sample=weights(x,y,k)
        if(!sample)continue
        const [f,a,b,mix]=sample
        for(let ch=0;ch<3;ch++){
          const bg=src[a+ch]*(1-mix)+src[b+ch]*mix
          const delta=Math.round(Math.max(0,src[k+ch]-bg)*f)
          tile.data[n+ch]=delta
          src[k+ch]-=delta
        }
        tile.data[n+3]=255
      }
      g.putImageData(tile,0,0)
      layers.push({sprite,x:x0,y:y0,...props})
    }
    // Endpoints on the photograph, half-width, forward travel and period.
    const streaks=[
      [490,87,647,63,9,308,1.85],[508,94,657,74,5,213,1.65],
      [536,58,678,39,7,298,2.28],[447,161,574,146,7,242,1.62],
      [243,70,345,64,4,220,1.72],[194,135,263,129,4,184,1.82],
      [907,97,1070,69,10,209,2.45],[397,479,533,509,6,218,2.1],
      [578,546,741,590,10,302,2.07],[409,547,568,595,12,224,2.35],
      [461,613,571,650,9,178,2.21],[171,545,289,575,8,157,2.48],
      [204,430,327,450,5,184,1.53],[117,439,223,446,6,169,1.66],
      [100,485,160,494,4,148,1.7],[516,462,631,490,9,275,1.9],
      [584,445,743,483,9,216,2.18],[478,250,589,241,6,196,1.87]
    ]
    streaks.forEach(([a,b,c,d,r,travel,period],index)=>{
      const slope=(d-b)/(c-a)
      separate(a,Math.min(b,d)-r,c-a,Math.abs(d-b)+2*r+1,(x,y,k)=>{
        const center=b+(x-a)*slope,v=(y-center)/r
        if(Math.abs(v)>=1)return
        const f=clamp((x-a)/13)*clamp((c-x)/13)*clamp((1-Math.abs(v))*3)
        return [f,(Math.round(center-r)*W+x)*4,(Math.round(center+r)*W+x)*4,(v+1)/2]
      },{dx:-travel,dy:-travel*slope,period,phase:(index*.618)%1,ray:true})
    })
    // Bounds follow the gaps beside the shin plates. Small areas are individually
    // sampled so the larger chips retain their original shape and warm highlights.
    const chips=[[751,820,14],[634,812,10],[762,912,12],[678,942,9],[663,958,10],
      [545,983,9],[421,941,14],[461,879,8],[309,894,10],[740,1012,8],[851,1015,9],
      [871,1057,9],[1035,900,8],[1089,907,10],[1220,890,13],[1398,945,9],
      [1534,989,11],[1450,1026,8],[1261,1056,10],[808,933,7],[593,764,7]]
    chips.forEach(([cx,cy,r],i)=>{
      separate(cx-r,cy-r,r*2+1,r*2+1,(x,y,k)=>{
        const f=clamp((r-Math.hypot(x-cx,y-cy))/3)
        if(!f)return
        return [f,((cy-r)*W+x)*4,((cy+r)*W+x)*4,(y-cy+r)/(2*r)]
      },{dx:(cx>1300?1:-1)*(30+i%4*10),dy:-32-(i%5)*9,period:3.4+(i%6)*.47,phase:i*.381%1})
    })
    // Fine dust texture between and outside the legs, excluding armor contours.
    const zones=[[450,795,212,245],[662,779,230,271],[895,652,108,134],[1003,524,155,141],[1060,906,260,162],[1305,949,103,125],[1120,862,213,44]]
    zones.forEach(([a,b,w,h],i)=>{
      separate(a,b,w,h,(x,y,k)=>{
        if((x>1010&&x<1160&&y>651-(x-1150)*.51&&y<800)||
           (x>=895&&x<1003&&y>760-(x-1003)*.41)||
           (x>=1120&&y<903-(x-1120)*.33))return
        const edge=clamp(Math.min(x-a,y-b,a+w-x,b+h-y)/17)
        const diff=src[k+1]-(src[k-8*W+1]+src[k+8*W+1])/2
        if(diff<8)return
        return [edge*clamp((diff-8)/22),k-8*W,k+8*W,.5]
      },{dx:i===6?8:-14-i%3*5,dy:-17-i%4*6,period:4.7+i*.27,phase:i*.618%1})
    })
    ctx.putImageData(image,0,0)
  }
  return function(t){
    if(!photo.complete||!photo.naturalWidth||!screen.clientWidth)return
    if(!plate)prepare()
    const scale=Math.min(1,Math.ceil(screen.clientWidth*Math.min(devicePixelRatio,2)/16)*16/W)
    if(screen.width!==Math.round(W*scale)){screen.width=Math.round(W*scale);screen.height=Math.round(H*scale)}
    frame.setTransform(scale,0,0,scale,0,0)
    frame.globalAlpha=1;frame.globalCompositeOperation='source-over'
    frame.drawImage(plate,0,0)
    frame.globalCompositeOperation='lighter'
    for(const s of layers){
      const u=(t*.001/s.period+s.phase)%1
      const fade=clamp(Math.min(u,1-u)*(s.ray?6:5))
      frame.globalAlpha=fade*fade*(3-2*fade)
      const offset=u-(s.ray?.28:.5)
      const sway=s.ray?0:Math.sin(u*6.28)*4
      frame.drawImage(s.sprite,s.x+s.dx*offset+sway,s.y+s.dy*offset)
    }
  }
})()
// Tuesday: leave the 2048 x 1152 photo at native detail. The canvas only
// modulates existing blue and emerald highlights, never the base image.
const lightThor=(()=>{
 const img=document.querySelector('#thorScene img'),canvas=$('stormLight')
 const brush=canvas.getContext('2d'),mask=document.createElement('canvas')
 const clip=v=>Math.min(1,Math.max(0,v))
 const ease=x=>x*x*(3-2*x)
 let resolution=0
 function prepare(width){
   const h=width*9/16
   canvas.width=mask.width=width
   canvas.height=mask.height=h
   const c=mask.getContext('2d',{willReadFrequently:true})
   c.drawImage(img,0,0,width,h)
   const texture=c.getImageData(0,0,width,h),d=texture.data
   for(let y=0;y<h;y++)for(let x=0;x<width;x++){
     const k=(y*width+x)*4,r=d[k],g=d[k+1],b=d[k+2]
     const u=x/width,v=y/h
     const luminous=ease(clip((Math.max(g,b)-115)/111))
     const chroma=ease(clip((Math.max(g,b)-r-24)/74))
     const white=ease(clip((Math.min(g,b)-159)/85))
     const gate=1-ease(clip((u-.72)/.06))
     // Preserve bright bolt cores and allow a softer glow in the coloured aura.
     const side=ease(clip(.5+(g-b)/95+(u-.50)*4))
     d[k]=30+white*135
     d[k+1]=155+100*side+white*61
     d[k+2]=255-143*side+white*93
     d[k+3]=255*gate*Math.max(luminous*chroma,white*.96)
   }
   c.putImageData(texture,0,0)
   resolution=width
 }
 // These are paths of moving light, not lines drawn over the illustration.
 const routes=[
  [[12,35],[92,66],[173,140],[258,148],[325,164],[350,209]],
  [[840,0],[861,81],[897,165],[883,226],[943,311],[930,362],[972,432],[1010,537]],
  [[1186,0],[1160,57],[1168,118],[1149,184],[1085,267],[1094,340],[1090,395],[1010,537]],
  [[536,382],[609,413],[702,446],[810,482],[939,528],[1010,537]],
  [[1449,659],[1396,646],[1346,615],[1238,588],[1181,558],[1104,550],[1010,537]],
  [[1010,537],[918,664],[901,778],[870,866],[844,915],[813,968]],
  [[1010,537],[1085,655],[1187,772],[1211,850],[1269,904],[1337,1017]],
  [[1010,537],[873,507],[704,415],[566,331]],
  [[1010,537],[1123,561],[1230,582],[1344,615],[1410,650]]
 ]
 function glowAt(x,y,r,power){
   const glow=brush.createRadialGradient(x,y,0,x,y,r)
   glow.addColorStop(0,'rgba(255,255,255,'+power+')')
   glow.addColorStop(.38,'rgba(255,255,255,'+(power*.66)+')')
   glow.addColorStop(1,'rgba(255,255,255,0)')
   brush.fillStyle=glow
   brush.fillRect(x-r,y-r,r*2,r*2)
 }
 function travel(i,f,r,amplitude){
   if(f<0||f>1)return
   const path=routes[i],n=(path.length-1)*f,index=Math.min(path.length-2,Math.floor(n))
   const [a,b]=path[index],[c,d]=path[index+1],k=n-index
   glowAt(a+(c-a)*k,b+(d-b)*k,r,amplitude*Math.min(1,f*8,(1-f)*8))
 }
 return function(ms){
   if(!img.complete||!img.naturalWidth||!canvas.clientWidth)return
   const limit=p.quality==='Balanced'?1152:p.quality==='High'?1536:2048
   const width=Math.min(limit,Math.ceil(canvas.clientWidth*devicePixelRatio/128)*128)
   if(resolution!==width)prepare(width)
   const t=ms/1000,cycle=t%3.6
   brush.setTransform(width/2048,0,0,width/2048,0,0)
   brush.globalCompositeOperation='source-over'
   brush.clearRect(0,0,2048,1152)
   // Stagger the two sources, then line up their peaks at the impact point.
   travel(0,(cycle-.02)/.82,110,.85)
   travel(1,cycle/1.64,165,.99)
   travel(2,(cycle-.21)/1.43,138,.98)
   travel(3,(cycle-.57)/1.07,141,.93)
   travel(4,(cycle-.69)/.95,132,1)
   travel(1,(cycle-1.48)/1.43,104,.68)
   travel(2,(cycle-1.61)/1.35,99,.76)
   travel(5,(cycle-1.57)/1.3,155,1)
   travel(6,(cycle-1.57)/1.47,138,1)
   travel(7,(cycle-2.82)/.75,96,.77)
   travel(8,(cycle-2.82)/.75,98,.78)
   const impact=Math.exp(-(((cycle-1.62)/.29)**2))+.68*Math.exp(-(((cycle-2.91)/.19)**2))
   glowAt(1010,537,230+impact*103,.09+impact*.84)
   glowAt(1410,650,148,.32+.28*Math.cos(t*3.49-2.2))
   glowAt(594,410,119,.28+.23*Math.sin(t*3.49))
   brush.globalCompositeOperation='source-in'
   brush.drawImage(mask,0,0,2048,1152)
 }
})()
// Wednesday. Each moving patch samples the supplied painting at its original
// coordinates. Solid centers cover the original details, feathered edges blend
// gently into the surrounding sky. No extra particles or lightning are drawn.
const animateCaptain=(()=>{
 const image=document.querySelector('#captainScene img'),layer=$('captainMotion')
 const ctx=layer.getContext('2d')
 let patches=null
 function patch(x,y,rx,ry,solid,filter='none'){
   const tile=document.createElement('canvas')
   tile.width=rx*2;tile.height=ry*2
   const g=tile.getContext('2d')
   g.filter=filter
   g.drawImage(image,rx-x,ry-y)
   g.filter='none'
   g.globalCompositeOperation='destination-in'
   g.scale(rx,ry)
   const falloff=g.createRadialGradient(1,1,0,1,1,1)
   falloff.addColorStop(0,'black');falloff.addColorStop(solid,'black')
   falloff.addColorStop(1,'transparent')
   g.fillStyle=falloff;g.fillRect(0,0,2,2)
   return {tile,x,y,rx,ry}
 }
 function prepare(){
   // Limit the drifting cloud banks to either side of the silhouette.
   const clouds=[[320,407,409,280],[644,498,237,188],[375,693,358,211],
     [1580,526,260,226],[1821,674,363,261],[1468,794,187,151],[1815,235,254,169]]
     .map(a=>patch(...a,.46))
   const rocks=[[246,553,31],[739,616,28],[785,595,20],[795,660,23],[842,741,55],
     [1598,408,37],[1610,590,25],[1699,582,23],[1393,758,29],[1729,664,33],
     [1855,671,22],[1931,675,22],[1544,185,37],[113,809,28],[74,917,26],
     [1273,888,24],[1350,910,23],[1647,908,26],[1673,927,20],[731,811,17],
     [694,755,19],[1612,1010,19],[2027,737,20],[865,450,14],[470,864,15]]
     .map(([x,y,r])=>patch(x,y,r,r,.67))
   // Remove the fragment pixels from the cloud layers before they drift.
   for(const bank of clouds){
     const g=bank.tile.getContext('2d')
     g.setTransform(1,0,0,1,bank.rx-bank.x,bank.ry-bank.y)
     g.globalCompositeOperation='destination-out'
     for(const {x,y,rx:r} of rocks){
       if(Math.abs(x-bank.x)>bank.rx+r || Math.abs(y-bank.y)>bank.ry+r)continue
       const mask=g.createRadialGradient(x,y,0,x,y,r)
       mask.addColorStop(0,'black');mask.addColorStop(.78,'black')
       mask.addColorStop(1,'transparent')
       g.fillStyle=mask;g.fillRect(x-r,y-r,r*2,r*2)
     }
   }
   const hammer=patch(902,137,169,134,.27,'brightness(1.54) saturate(1.18)')
   const metal=patch(1217,606,104,185,.84)
   return {clouds,rocks,hammer,metal}
 }
 function drawPatch(p,dx,dy,angle=0,opacity=1){
   ctx.save()
   ctx.translate(p.x+dx,p.y+dy);ctx.rotate(angle)
   ctx.globalAlpha=opacity
   ctx.drawImage(p.tile,-p.rx,-p.ry)
   ctx.restore()
 }
 return function(ms){
   if(!image.complete||!image.naturalWidth||!layer.clientWidth)return
   if(!patches)patches=prepare()
   const w=Math.min(2048,Math.ceil(layer.clientWidth*devicePixelRatio/32)*32)
   if(layer.width!==w){layer.width=w;layer.height=w*9/16}
   const t=ms/1000,{clouds,rocks,hammer,metal}=patches
   const charge=.5-.5*Math.cos(t*1.46)
   ctx.setTransform(w/2048,0,0,w/2048,0,0)
   ctx.clearRect(0,0,2048,1152)
   const wind=i=>[Math.sin(t*.36+i*.59)*(i===1?12:21),Math.sin(t*.48+i*.89)*5]
   clouds.forEach((cloud,i)=>drawPatch(cloud,...wind(i)))
   rocks.forEach((rock,i)=>{
     const u=t*(.86+i%5*.113)+i*2.4
     const range=Math.min(rock.rx*.31,12)
     drawPatch(rock,Math.sin(u*.72)*range*.36,Math.cos(u)*range,Math.sin(u*.8)*.085)
   })
   // The moving shield stays attached to the hand. Its reflection follows
   // the existing rim and star, varying with the light from the hammer.
   ctx.save()
   ctx.translate(1217-2.4*charge,606-5.2*charge)
   ctx.rotate(.016*charge)
   ctx.drawImage(metal.tile,-104,-185)
   ctx.beginPath();ctx.ellipse(0,0,79,163,.056,0,Math.PI*2);ctx.clip()
   const band=charge*355-182
   const sheen=ctx.createLinearGradient(-55,band-79,55,band+79)
   sheen.addColorStop(0,'rgba(255,196,173,0)')
   sheen.addColorStop(.51,'rgba(255,206,190,'+(.08+.2*charge)+')')
   sheen.addColorStop(1,'rgba(255,215,196,0)')
   ctx.globalCompositeOperation='screen'
   ctx.fillStyle=sheen;ctx.fillRect(-91,-169,182,338)
   ctx.restore()
   drawPatch(hammer,0,0,0,Math.pow(charge,1.7)*.92)
 }
})()

// Thursday. Follow the photographed silk in 2048 × 813 image coordinates.
// Each strand has its own length, so light travels evenly around the bends.
const lightWeb=(()=>{
 const layer=$('webLight'),ctx=layer.getContext('2d')
 const paths=[
   // Hand to skyline
   [[1163,573],[1197,550],[1264,500],[1324,450],[1378,400],[1422,350],
    [1456,300],[1483,250],[1497,200],[1502,150],[1501,100],[1491,50],[1477,20],[1459,0]],
   // Large loop from the boot, along the bottom and up the glass facade
   [[962,656],[945,685],[928,711],[896,741],[864,764],[816,785],[768,800],
    [723,805],[676,800],[640,788],[608,770],[576,744],[546,704],[527,656],
    [521,592],[525,544],[538,480],[558,432],[587,384],[626,336],[671,288],
    [729,239],[779,192],[824,144],[866,96],[901,48],[929,0]],
   // Fine return strand and the distant curl
   [[962,656],[980,618],[998,565],[1017,490],[1032,432],[1049,368],[1063,327],[1076,280],[1101,206],[1118,171]],
   [[263,316],[265,335],[277,343],[292,346],[308,344],[340,330],[365,308],[384,285],
    [398,260],[412,226],[425,180],[431,150]]
 ]
 // Smooth the measured points once, recording distance and normal at each sample.
 function sample(points){
   const samples=[]
   let length=0
   for(let i=0;i<points.length-1;i++){
     const a=points[i-1]||points[i],b=points[i],c=points[i+1],d=points[i+2]||c
     const n=Math.ceil(Math.hypot(c[0]-b[0],c[1]-b[1])/8)
     for(let j=i?1:0;j<=n;j++){
       const t=j/n
       const axis=k=>b[k]+.5*t*(c[k]-a[k]+t*(2*a[k]-5*b[k]+4*c[k]-d[k]+t*(3*(b[k]-c[k])+d[k]-a[k])))
       const x=axis(0),y=axis(1),prev=samples.at(-1)
       const dx=prev?x-prev.x:1,dy=prev?y-prev.y:0,step=Math.hypot(dx,dy)
       if(prev)length+=step
       samples.push({x,y,s:length,nx:-dy/step,ny:dx/step})
     }
   }
   for(const point of samples)point.weight=Math.sin(Math.PI*point.s/length)
   return samples
 }
 const silk=paths.map(sample)
 const widths=[1,.8,.57,.66],intensity=[1,.74,.34,.49]
 return ms=>{
   const w=layer.clientWidth
   if(!w)return
   const scale=Math.min(1.4,Math.max(.5,Math.ceil(w*devicePixelRatio/64)*64/1320))
   if(layer.width!==Math.round(1320*scale)){
     layer.width=Math.round(1320*scale);layer.height=Math.round(813*scale)
   }
   ctx.setTransform(layer.width/1320,0,0,layer.height/813,-224*layer.width/1320,0)
   ctx.clearRect(224,0,1320,813)
   ctx.lineJoin=ctx.lineCap='round'
   const size=Math.max(1,Math.min(2.5,540/w)),time=ms*.001
   silk.forEach((strand,i)=>{
     const path=new Path2D(),speed=[306,327,236,170][i],period=[342,470,326,235][i]
     const offset=time*speed+i*113,thickness=size*widths[i]
     const breath=.5+.5*Math.sin(time*3.1-i*.9)
     for(const p of strand){
       // Taper the tiny tension wave to zero at the hand and at each end.
       const shift=p.weight*thickness*1.65*Math.sin((p.s-offset)*Math.PI*2/period)
       path.lineTo(p.x+p.nx*shift,p.y+p.ny*shift)
     }
     const stroke=(width,alpha,color)=>{
       ctx.strokeStyle=color;ctx.lineWidth=width*thickness
       ctx.globalAlpha=intensity[i]*alpha;ctx.stroke(path)
     }
     // The entire length remains visible between traveling reflections.
     ctx.setLineDash([])
     stroke(12,.055+.065*breath,'#bce4ff')
     stroke(5.7,.15+.19*breath,'#d9f1ff')
     stroke(2.9,.46+.34*breath,'#ffffff')
     // Overlap rounded strokes to feather each highlight along the silk.
     for(let j=0;j<9;j++){
       const span=period*(.72-j*.081)
       ctx.setLineDash([span,period-span])
       ctx.lineDashOffset=span*.5-offset
       stroke(6.5-j*.42,.095+.028*j,'#ffffff')
       if(j%2===0)stroke(27-j*1.22,.065+j*.013,'#bceaff')
     }
   })
   ctx.globalAlpha=1;ctx.setLineDash([])
 }
})()

// Only one Sunday frame can be in flight. There is no worker timer and
// there are no queued frames when the user changes scenes or tabs.
const lightSky=(()=>{
  const layer=$('skyRays'),image=scenes[6].querySelector('img')
  const brush=layer.getContext('2d')
  let worker,local,busy=false,idleTimer
  let supported=!!(window.Worker&&window.OffscreenCanvas&&window.createImageBitmap&&
    OffscreenCanvas.prototype.transferToImageBitmap&&location.protocol!=='file:')
  function release(){
    worker?.terminate()
    worker=null
    busy=false
  }
  function fallback(){
    supported=false
    release()
  }
  function start(){
    busy=true
    try{
      const active=worker=new Worker('./sky.js')
      active.onerror=()=>{if(active===worker)fallback()}
      active.onmessageerror=active.onerror
      active.onmessage=({data:bitmap})=>{
        if(active===worker){
          busy=false
          if(visible&&hero===6&&!document.hidden&&!stop&&p.powers&&!departing){
            if(layer.width!==bitmap.width){layer.width=bitmap.width;layer.height=bitmap.height}
            brush.clearRect(0,0,layer.width,layer.height)
            brush.drawImage(bitmap,0,0)
          }
        }
        bitmap.close()
      }
      createImageBitmap(image).then(source=>{
        if(active!==worker){source.close();return}
        active.postMessage({source},[source])
        busy=false
      }).catch(()=>{if(active===worker)fallback()})
    }catch{fallback()}
  }
  function drawSky(ms){
    const displayWidth=layer.clientWidth
    if(!displayWidth||!image.complete||!image.naturalWidth||busy)return
    const cap=p.quality==='Balanced'?1440:2048
    const width=Math.min(cap,Math.ceil(displayWidth*devicePixelRatio/32)*32)
    if(!supported){
      if(!local)local=createSkyRenderer(layer,image)
      local(ms,displayWidth,width)
    }else if(!worker)start()
    else{
      busy=true
      worker.postMessage({ms,displayWidth,width})
    }
  }
  drawSky.scheduleRelease=run=>{
    clearTimeout(idleTimer)
    if(worker&&!run)idleTimer=setTimeout(release,10000)
  }
  return drawSky
})()

// Friday. All positions refer to the user's uncut 2048 × 1152 illustration.
const forestBreeze=(()=>{
 const image=document.querySelector('#forestScene img')
 const locks=$('locks'),hair=locks.getContext('2d'),air=$('forestAir'),ctx=air.getContext('2d')
 let moveHair,leaves
 const clamp=v=>Math.max(0,Math.min(1,v))
 const smooth=v=>{v=clamp(v);return v*v*(3-2*v)}
 function prepareHair(){
   // Same coordinate system as the image so the matte stays registered
   // even at fractional display scales. Only the small tile is repainted.
   const W=416,H=320,left=1456,top=224
   locks.width=2048;locks.height=1152
   hair.drawImage(image,0,0)
   const source=hair.getImageData(left,top,W,H).data
   const plate=source.slice(),frame=hair.createImageData(W,H)
   const strands=[]
   // Each knot gives y, left edge and right edge in the original artwork.
   // Remove only dark hair coverage inside the narrow hand-traced contours.
   // Save the underlying colour once. It is never translated with the hair.
   function strand(knots,amplitude,phase,ink){
     const rows=[],root=knots[0][0],tip=knots[knots.length-1][0]
     for(let k=1;k<knots.length;k++){
       const [y0,l0,r0]=knots[k-1],[y1,l1,r1]=knots[k]
       for(let y=y0;y<y1;y++){
         const t=(y-y0)/(y1-y0),u=(y-root)/(tip-root)
         const l=l0+(l1-l0)*t,r=r0+(r1-r0)*t
         const a=Math.floor(l)-1,b=Math.ceil(r)+1
         const index=x=>((y-top)*W+x-left)*4
         const A=index(a),B=index(b),points=[]
         for(let x=a+1;x<b;x++){
           const i=index(x),f=(x-a)/(b-a)
           const green=source[A+1]*(1-f)+source[B+1]*f
           const diff=green-source[i+1]
           const mask=smooth((diff-5)/23)*smooth(Math.min(x-l+1,r-x+1))
           if(mask<=0)continue
           const opacity=clamp(diff/Math.max(25,green-ink))*mask
           for(let c=0;c<3;c++){
             const bg=source[A+c]*(1-f)+source[B+c]*f
             plate[i+c]=source[i+c]+mask*(bg-source[i+c])
           }
           points.push({i,opacity})
         }
         rows.push({points,gain:u*u*(1.65-.65*u),delay:u*.94})
       }
     }
     strands.push({rows,amplitude,phase})
   }
   // The root of the face-framing lock starts below the eye fringe.
   strand([[338,1630,1642],[350,1629,1640],[360,1628,1638],
     [370,1626,1634],[380,1623,1630],[390,1621,1626],[400,1617,1621],
     [406,1614,1618],[411,1610,1614],[415,1608,1612]],5.7,.23,58)
   // Long loose strand by the jaw, and the two wisps beside the fringe.
   strand([[426,1530,1538],[440,1531,1538],[452,1533,1539],
     [466,1535,1541],[478,1538,1542],[490,1542,1546],
     [500,1546,1550],[508,1550,1555],[512,1554,1560]],8.6,.59,70)
   strand([[322,1486,1492],[346,1484,1491],[365,1485,1492],
     [378,1487,1494],[389,1491,1496],[399,1495,1499]],4.5,.76,93)
   // The trailing lock curls in toward the braid, clear of the tree trunk.
   strand([[395,1796,1803],[409,1795,1803],[424,1794,1801],
     [436,1792,1799],[445,1790,1796],[455,1787,1793],
     [465,1782,1788],[473,1777,1784],[480,1772,1776]],9.2,-.16,68)
   // Composite just the premultiplied strands against the stationary plate.
   // Fractional coverage keeps fine tips smooth at subpixel displacements.
   const out=frame.data,delta=new Float32Array(3*32)
   return t=>{
     out.set(plate)
     for(const {rows,phase,amplitude} of strands){
       for(const {points,gain,delay} of rows){
         const angle=t*1.78+phase-delay
         const dx=gain*amplitude*(.68*Math.sin(angle)+.18*Math.sin(2.1*angle+.3)+.14*Math.sin(.73*t-delay))
         if(!points.length)continue
         const d=Math.floor(dx),f=dx-d,start=points[0].i,last=points[points.length-1].i+4
         for(const {i,opacity} of points){
           const j=i+4*d,m=(i-start)*.75
           for(let c=0;c<3;c++){
             const col=source[i+c]-(1-opacity)*plate[i+c]
             delta[m+c]+=(1-f)*(col-opacity*plate[j+c])
             delta[m+3+c]+=f*(col-opacity*plate[j+4+c])
           }
         }
         let m=0
         for(let i=start+4*d;i<=last+4*d;i+=4){
           for(let c=0;c<3;c++){
             out[i+c]=plate[i+c]+delta[m];delta[m++]=0
           }
         }
       }
     }
     hair.putImageData(frame,left,top)
   }
 }
 // Taper each beam from an existing opening in the canopy. The trees and
 // the figure remain still while passing foliage changes the light.
 function shaft(x,y,reach,width,lean,phase,t){
   const flicker=.5+.5*Math.sin(t*1.13+phase+.45*Math.sin(.67*t))
   const light=.15+.32*flicker+.06*Math.sin(t*2.15+phase)
   ctx.save()
   ctx.translate(x+6*Math.sin(t*.54+phase),y)
   ctx.transform(1,0,-lean+.032*Math.sin(t*.71+phase),1,0,0)
   ctx.globalAlpha=light
   ctx.scale(width*(.86+.19*flicker),reach)
   const sun=ctx.createRadialGradient(0,0,0,0,0,1)
   sun.addColorStop(0,'#fffcea');sun.addColorStop(.37,'#fffde9c9')
   sun.addColorStop(.73,'#fffbdc55');sun.addColorStop(1,'#fffbdc00')
   ctx.fillStyle=sun;ctx.fillRect(-1,-.25,2,1.25)
   ctx.restore()
 }
 const rays=[[238,0,525,115,.72,0],[763,0,686,89,.67,2],[819,0,525,33,.67,2.7],
  [1068,0,688,158,.64,3.3],[1139,0,592,48,.66,4.2],[1392,0,748,84,.76,5.6],
  [1440,0,561,29,.76,5.3],[1954,0,263,43,.69,1.1]]
 // Draw both sides of a curved leaf with a pale central vein. Restrict fall
 // corridors to the trees left and right of the character.
 function makeLeaves(){
   const colours=[['#668a4f','#a7ca6f'],['#83ac56','#c5d983'],['#507a53','#8cb467'],['#97b873','#dae991']]
   return colours.map(([shadow,light])=>{
     const tile=document.createElement('canvas')
     tile.width=60;tile.height=32
     const g=tile.getContext('2d')
     g.translate(30,16)
     g.fillStyle=light;g.beginPath();g.moveTo(-24,3);g.quadraticCurveTo(-7,-18,24,-3);g.quadraticCurveTo(0,-5,-24,3);g.fill()
     g.fillStyle=shadow;g.beginPath();g.moveTo(-24,3);g.quadraticCurveTo(-6,19,24,-3);g.quadraticCurveTo(0,-6,-24,3);g.fill()
     g.strokeStyle='#618645';g.lineWidth=1.4;g.beginPath();g.moveTo(-29,6);g.quadraticCurveTo(-16,0,9,-3);g.stroke()
     return tile
   })
 }
 const starts=[[517,60],[760,183],[1104,23],[1285,81],[609,295],[975,156],[1318,347],[1936,56],[338,196],[838,344],[1211,195],[696,49],[1964,281],[1024,440],[450,124],[1263,48],[803,270],[554,376]]
 function scatter(t){
   const count=p.quality==='Balanced'?13:starts.length,leafScale=Math.min(1.65,Math.max(1,660/air.clientWidth))
   for(let i=0;i<count;i++){
     const [origin,top]=starts[i],phase=i*2.39996,age=(t/(8.5+(i*3.7)%6)+i*.618034)%1
     const swaying=t*(1.25+i%4*.18)+phase
     const distance=origin>1800?30:50+13*(i%4)
     const x=origin+distance*(.68*Math.sin(swaying)+.32*Math.sin(t*.72+phase))+age*(origin>1800?13:34)
     const y=top+age*(1190-top)+9*Math.sin(swaying*1.7)
     const span=(.48+.11*(i%4))*leafScale
     ctx.save();ctx.translate(x,y)
     ctx.rotate(.74*Math.cos(swaying)+phase+.42*t)
     ctx.scale(span,span*(.21+.79*Math.abs(Math.sin(phase+t*2.35))))
     ctx.globalAlpha=(.64+.1*(i%3))*smooth(age*12)*smooth((1-age)*10)
     ctx.drawImage(leaves[i%4],-30,-16);ctx.restore()
   }
 }
 return ms=>{
   if(!image.complete||!image.naturalWidth||!air.clientWidth)return
   if(!moveHair){moveHair=prepareHair();leaves=makeLeaves()}
   const t=ms*.001
   moveHair(t)
   const w=Math.min(p.quality==='Balanced'?1440:2048,Math.ceil(air.clientWidth*devicePixelRatio/32)*32)
   if(air.width!==w){air.width=w;air.height=w*9/16}
   ctx.setTransform(w/2048,0,0,w/2048,0,0)
   ctx.clearRect(0,0,2048,1152)
   for(const ray of rays)shaft(...ray,t)
   scatter(t)
 }
})()

// Stop scheduling frames altogether when no animation can be seen.
// Start expensive per-scene setup after the compositor finishes fading.
let frameId=0
function syncFrames(){
  const run=pendingHero===null&&visible&&!document.hidden&&!stop&&!departing&&(p.powers||hero===5&&p.sky)
  lightSky.scheduleRelease(run&&hero===6)
  if(!run){
    if(frameId)cancelAnimationFrame(frameId)
    frameId=0
    return
  }
  fitSky()
  if(!frameId){last=0;frameId=requestAnimationFrame(draw)}
}
function draw(t){
  frameId=requestAnimationFrame(draw)
  if(p.quality==='Balanced'&&t-last<30)return
  last=t
  if(hero===4)return forestBreeze(t)
  if(hero===6)return lightSky(t)
  if(hero===0)return paintIronMotion(t)
  if(hero===1)return lightThor(t)
  if(hero===2)return animateCaptain(t)
  if(hero===3)return lightWeb(t)
  if(p.powers)castSpell(t)
  if(!p.sky||!data)return
let w=canvas.width,h=canvas.height,c=data.current,k=kind(c.weather_code),wet=['Rain','Thunderstorm','Drizzle'].includes(k),m=(p.quality==='Balanced'||navigator.hardwareConcurrency<=4?32:p.quality==='High'?65:110)
x.clearRect(0,0,w,h)
if(p.sky){
if(!c.is_day){x.fillStyle='#06134a55';x.fillRect(0,0,w,h);x.fillStyle='#fffbd3';x.beginPath();x.arc(w*.36,42,11,0,7);x.fill()}
let solar=data.daily.sunset.concat(data.daily.sunrise).some(a=>Math.abs(Date.parse(a)-Date.parse(c.time))<2400000)
if(solar||!c.weather_code){let g=x.createRadialGradient(w*.5,h*.5,0,w*.5,h*.5,w*.45);g.addColorStop(0,solar?'#ff86364d':c.is_day?'#ffeaad38':'#8bbaff19');g.addColorStop(1,'transparent');x.fillStyle=g;x.fillRect(0,0,w,h)}
if(c.weather_code)for(let j=0;j<4;j++){let a=(t*.012+j*w*.39)%(w*1.6)-w*.3,b=h*(.3+j*.18),r=w*.34,g=x.createRadialGradient(a,b,0,a,b,r);g.addColorStop(0,k==='Fog'?'#ebefff80':'#dae6ff20');g.addColorStop(1,'transparent');x.fillStyle=g;x.fillRect(a-r,b-r,2*r,2*r)}
for(let j=0;j<m*2;j++){let a=(j*139.13+t*.008)%w,b=(j*83.4+t*(wet?.42:k==='Snow'?.04:0))%h;x.fillStyle='#ffffffe0';if(wet){x.strokeStyle='#def5ff80';x.beginPath();x.moveTo(a,b);x.lineTo(a-4,b+18);x.stroke()}else if(k==='Snow'||!c.is_day)x.fillRect(a,b,k==='Snow'?4:1,2)}
if(!c.is_day&&t%12000<850){let a=w*.7-t%12000*.45;x.strokeStyle='#fff8';x.beginPath();x.moveTo(a,14+t%12000*.15);x.lineTo(a+38,t%12000*.15);x.stroke()}}
if(p.sky&&k==='Thunderstorm'&&t%4100<340){x.strokeStyle='#bfeaff';x.beginPath();for(let i=0;i<13;i++)x.lineTo(w*.48+Math.sin(i*83)*18-i*4,i*h/22);x.stroke()}}
appearance();load()
function minuteTick(){if(!document.hidden)updateClock();setTimeout(minuteTick,60020-Date.now()%60000)}
minuteTick();matchMedia('(max-width:760px)').addEventListener('change',updateClock)
function check(){updateClock();if(day!==localDay()){preview=-1;appearance()}if(!loading&&Date.now()-(data.saved||0)>900000)load()}
matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change',()=>appearance(false))
document.onvisibilitychange=()=>{syncFrames();body.classList.toggle('backgrounded',document.hidden);if(document.hidden)ctxAudio?.suspend();else{ctxAudio?.resume();check()}}
setInterval(()=>{if(!document.hidden)check()},60000);window.ononline=load


})

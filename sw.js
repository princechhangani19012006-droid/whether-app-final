// Only the application shell belongs in Cache Storage. Never cache external
// forecasts, search queries, account redirects or arbitrary local requests.
const version='universe-36'
const assets=['./','./index.html','./style.css','./app.js','./privacy.js','./sky.js','./manifest.json','./icon.png','./small.png',...Array.from({length:7},(_,i)=>'./h'+i+'.webp')]
const allowed=new Set(assets.map(path=>new URL(path,self.registration.scope).href))
self.oninstall=e=>e.waitUntil((async()=>{
  const cache=await caches.open(version)
  await Promise.all(assets.map(async path=>{
    const req=new Request(new URL(path,self.registration.scope),{cache:'reload',redirect:'error'})
    const res=await fetch(req)
    if(!res.ok||res.redirected||(!path.endsWith('/')&&!path.endsWith('.html')&&res.headers.get('content-type')?.includes('text/html')))throw Error('Asset unavailable')
    if((path==='./'||path.endsWith('.html'))&&!(await res.clone().text()).includes('id=unlockForm'))throw Error('Unexpected shell')
    await cache.put(req,res)
  }))
  await self.skipWaiting()
})())
self.onactivate=e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('universe-')&&k!==version).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))
self.onfetch=e=>{
  if(e.request.method==='GET'&&allowed.has(e.request.url))
    e.respondWith(caches.open(version).then(c=>c.match(e.request)).then(r=>r||fetch(e.request)))
}

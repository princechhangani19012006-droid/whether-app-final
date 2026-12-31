// App data is kept separate from the service worker's static asset cache.
const privacy=(()=>{
  const slot='weather.private.v1',utf8=new TextEncoder(),decoder=new TextDecoder()
  const random=n=>crypto.getRandomValues(new Uint8Array(n))
  const plainKey=k=>k==='prefs'||/^forecastlatitude=-?[\d.e+-]+&longitude=-?[\d.e+-]+$/.test(k)
  const forecastKey=c=>'forecastlatitude='+c.latitude+'&longitude='+c.longitude
  const keys=()=>Object.keys(localStorage).filter(plainKey)
  const encode=bytes=>{
    let s=''
    for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192))
    return btoa(s)
  }
  const decode=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0))
  const derive=(secret,salt)=>crypto.subtle.importKey('raw',utf8.encode(secret),'PBKDF2',false,['deriveKey'])
    .then(key=>crypto.subtle.deriveKey({name:'PBKDF2',salt,hash:'SHA-256',iterations:600000},key,
      {name:'AES-GCM',length:256},false,['encrypt','decrypt']))
  async function seal(kind,plain,key,salt){
    const iv=random(12)
    const bytes=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:utf8.encode(kind)},key,utf8.encode(plain))
    return JSON.stringify({kind,salt:encode(salt),iv:encode(iv),data:encode(new Uint8Array(bytes))})
  }
  async function open(kind,box,secret){
    if(box?.kind!==kind||typeof box.salt!=='string'||typeof box.iv!=='string'||typeof box.data!=='string')throw Error()
    const salt=decode(box.salt),iv=decode(box.iv)
    if(salt.length!==16||iv.length!==12)throw Error()
    const key=await derive(secret,salt)
    const bytes=await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:utf8.encode(kind)},key,decode(box.data))
    return {key,salt,value:JSON.parse(decoder.decode(bytes))}
  }
  let state=Object.create(null),active=null,stored=null,queue=Promise.resolve(),closing=false,deadline=0,timer
  const notice=message=>{const el=document.getElementById('saveNotice');el.hidden=false;el.textContent=message}
  const read=k=>state[k]
  function prune(){
    const keep=new Set(state.prefs.cities.map(forecastKey))
    for(const k of Object.keys(state))if(k!=='prefs'&&!keep.has(k))delete state[k]
  }
  function clean(){
    for(const k of keys())localStorage.removeItem(k)
  }
  function protect(){
    if(closing)return
    closing=true
    document.documentElement.classList.add('sealed')
    document.querySelector('dialog').close()
    clearTimeout(timer)
    queue.finally(()=>location.reload())
  }
  function touch(){
    if(!active||closing)return
    if(deadline&&Date.now()>=deadline)return protect()
    deadline=Date.now()+300000
    clearTimeout(timer)
    timer=setTimeout(protect,300000)
  }
  function write(k,value){
    if(closing||!plainKey(k))return
    state[k]=value
    if(k==='prefs')prune()
    if(active){
      queue=queue.then(async()=>{
        const box=await seal(slot,JSON.stringify(state),active.key,active.salt)
        if(localStorage.getItem(slot)!==stored){protect();return}
        localStorage.setItem(slot,box)
        stored=box
      }).catch(()=>notice('Could not save the encrypted update. Check available browser storage.'))
    }else{
      try{
        if(localStorage.getItem(slot)!==null){protect();return}
        localStorage.setItem(k,JSON.stringify(value))
        if(k==='prefs')for(const key of keys())if(!(key in state))localStorage.removeItem(key)
      }catch{notice('Could not save changes on this device. Check browser storage.')}
    }
  }
  async function enable(secret,prefs){
    if(active||closing)throw Error()
    const salt=random(16),key=await derive(secret,salt)
    state.prefs=prefs
    prune()
    const plain=JSON.stringify(state)
    const box=await seal(slot,plain,key,salt)
    if(localStorage.getItem(slot)!==null||closing)throw Error()
    localStorage.setItem(slot,box)
    stored=box
    active={key,salt}
    touch()
    try{clean()}catch{notice('App lock is on. Could not clear earlier unencrypted data.')}
    if(plain!==JSON.stringify(state))write('prefs',prefs)
  }
  function begin(start){
    const gate=document.getElementById('gate'),form=document.getElementById('unlockForm')
    const message=document.getElementById('gateMessage')
    function launch(){
      form.reset()
      gate.hidden=true
      document.documentElement.classList.remove('sealed')
      touch()
      start()
    }
    addEventListener('storage',e=>{
      if((e.key===slot||e.key===null)&&localStorage.getItem(slot)!==stored)protect()
      if(active&&plainKey(e.key)&&e.newValue!==null)clean()
    })
    for(const event of ['pointerdown','keydown','wheel','touchstart'])addEventListener(event,touch,{passive:true,capture:true})
    document.addEventListener('visibilitychange',()=>{
      if(!active)return
      if(document.hidden){document.documentElement.classList.add('sealed');if(document.querySelector('dialog').open)document.querySelector('dialog').close()}
      else if(Date.now()>=deadline)protect()
      else if(!closing)document.documentElement.classList.remove('sealed')
    })
    addEventListener('pagehide',()=>{if(active)document.documentElement.classList.add('sealed')})
    addEventListener('pageshow',e=>{if(e.persisted&&active)protect()})
    try{stored=localStorage.getItem(slot)}
    catch{notice('Browser storage unavailable. Changes are temporary.');launch();return}
    if(stored===null){
      for(const k of keys()){
        try{
          const str=localStorage.getItem(k)
          if(str.length<=150000)state[k]=JSON.parse(str)
        }catch{}
      }
      launch()
      return
    }
    gate.hidden=false
    form.onsubmit=async e=>{
      e.preventDefault()
      if(form.submitKey.disabled)return
      form.submitKey.disabled=true
      message.textContent='Unlocking…'
      let result
      try{
        result=await open(slot,JSON.parse(stored),form.secret.value)
        if(!result.value.prefs||stored!==localStorage.getItem(slot))throw Error()
      }catch{
        form.reset()
        message.textContent='Unable to unlock. Check your passphrase.'
        form.submitKey.disabled=false
        form.secret.focus()
        return
      }
      state=Object.assign(Object.create(null),result.value)
      active={key:result.key,salt:result.salt}
      try{clean()}catch{notice('Earlier browser records could not be cleared.')}
      launch()
    }
  }
  async function backup(value,secret){
    const salt=random(16)
    return seal('weather.backup.v1',JSON.stringify(value),await derive(secret,salt),salt)
  }
  return {begin,read,write,enable,protect,backup,enabled:()=>!!active,
    restore:async(box,secret)=>(await open('weather.backup.v1',box,secret)).value}
})()

async function saveLanguage(language){
 const r=await fetch('/api/profile',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({language}),signal:AbortSignal.timeout(10000)})
 if(!r.ok)throw Error()
 try{localStorage.setItem('greensLanguage',language)}catch{}
}
async function connectOrderAlerts(){
 const api=async body=>{
  const r=await fetch('/api/alerts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(10000)})
  if(!r.ok)throw Error()
  return r.json()
 }
 const reg=await navigator.serviceWorker.register('/alerts.js',{scope:'/customer-alerts/'})
 if(!reg.active){
  const worker=reg.installing||reg.waiting
  if(!worker)return
  await new Promise((resolve,reject)=>{
   const timeout=setTimeout(reject,12000)
   function check(){
    if(worker.state==='activated'){clearTimeout(timeout);resolve()}
    if(worker.state==='redundant'){clearTimeout(timeout);reject()}
   }
   worker.addEventListener('statechange',check)
   check()
  })
 }
 let sub=await reg.pushManager.getSubscription()
 if(!sub){
  const {key}=await api({op:'buyerKey'})
  sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:Uint8Array.from(atob(key.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0))})
 }
 await api({op:'buyerOn',endpoint:sub.endpoint})
}
async function firstVisit(me){
 const get=id=>document.getElementById(id)
 const supported='Notification' in window&&'serviceWorker' in navigator&&'PushManager' in window
 const intro=get('firstVisit')
 const show=id=>{
  intro.hidden=false
  get('askAlerts').hidden=id!=='askAlerts'
  get('askLanguage').hidden=id!=='askLanguage'
  get(id).querySelector('h2').focus()
 }
 let asked=false
 try{asked=localStorage.getItem('greensAskedAlerts')==='1'}catch{}
 if(supported&&!asked&&Notification.permission==='default'){
  show('askAlerts')
  await new Promise(resolve=>{
   const done=()=>{
    try{localStorage.setItem('greensAskedAlerts','1')}catch{}
    resolve()
   }
   get('skipAlerts').onclick=done
   get('enableAlerts').onclick=async()=>{
    get('enableAlerts').disabled=true
    try{await Notification.requestPermission()}catch{}finally{done()}
   }
  })
 }
 if(!me.language){
  show('askLanguage')
  const choices=get('askLanguage').querySelectorAll('[data-choice]')
  me.language=await new Promise(resolve=>{
   for(const btn of choices)btn.onclick=async()=>{
    for(const option of choices)option.disabled=true
    try{
     await saveLanguage(btn.dataset.choice)
     resolve(btn.dataset.choice)
    }catch{
     get('languageStatus').textContent='भाषा सेव नहीं हुई। फिर कोशिश करें। / Please try again.'
     for(const option of choices)option.disabled=false
    }
   }
  })
 }
 if(me.language!==document.documentElement.lang){
  try{
   localStorage.setItem('greensLanguage',me.language)
   if(localStorage.getItem('greensLanguage')===me.language){location.reload();return false}
  }catch{}
  applyStoreLanguage(me.language)
 }
 intro.hidden=true
 if(supported&&Notification.permission==='granted')connectOrderAlerts().catch(()=>{})
 if(new URLSearchParams(location.search).has('afterOrders')){location.replace('/orders');return false}
 return true
}
;(async()=>{
 const el=id=>document.getElementById(id)
 const welcome=el('welcome'),msg=el('loginMsg')
 const show=()=>{welcome.hidden=false}
 const error=text=>{
  show();msg.textContent=text;el('again').hidden=false
 }
 el('again').onclick=()=>location.reload()
 window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
 try{
  const r=await fetch('/api/me?login=1',{cache:'no-store',signal:AbortSignal.timeout(11000)})
  if(!r.ok)throw Error()
  const me=await r.json()
  if(me.signed||!me.google){
   if(me.signed&&!await firstVisit(me))return
   window.shopCustomer=me
   const js=document.createElement('script')
   js.src='/app.js'
   js.onload=()=>{el('top').hidden=false}
   js.onerror=()=>error(tr('दुकान नहीं खुली। इंटरनेट जाँचें।'))
   document.head.append(js)
   return
  }
  show()
  const styles=document.createElement('link')
  styles.rel='stylesheet'
  styles.href='https://accounts.google.com/gsi/style'
  document.head.append(styles)
  const googleScript=document.createElement('script')
  googleScript.src='https://accounts.google.com/gsi/client?hl='+(english?'en':'hi')
  googleScript.onerror=()=>error(tr('Google नहीं खुला। इंटरनेट जाँचें।'))
  googleScript.onload=()=>{
   try{
    google.accounts.id.initialize({client_id:me.google,nonce:me.nonce,callback:async({credential})=>{
     msg.textContent=tr('खाता जाँच रहे हैं…')
     try{
      const result=await fetch('/api/google',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({credential}),signal:AbortSignal.timeout(15000)})
      if(!result.ok&&result.status!==409)throw Error()
      location.replace('/')
     }catch{error(tr('लॉगिन नहीं हुआ। पेज फिर खोलकर कोशिश करें।'))}
    }})
    google.accounts.id.renderButton(el('signButton'),{type:'standard',theme:'outline',size:'large',text:'continue_with',shape:'pill',locale:english?'en':'hi',width:Math.min(320,el('signButton').clientWidth)})
    msg.textContent=''
   }catch{error(tr('Google लॉगिन नहीं खुला।'))}
  }
  document.head.append(googleScript)
 }catch{error(tr('खाता नहीं जाँच पाए। इंटरनेट जाँचें।'))}
})()

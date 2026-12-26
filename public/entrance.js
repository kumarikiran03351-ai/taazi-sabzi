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
   const js=document.createElement('script')
   js.src='/app.js'
   js.onload=()=>{el('top').hidden=false}
   js.onerror=()=>error('दुकान नहीं खुली। इंटरनेट जाँचें।')
   document.head.append(js)
   return
  }
  show()
  const styles=document.createElement('link')
  styles.rel='stylesheet'
  styles.href='https://accounts.google.com/gsi/style'
  document.head.append(styles)
  const googleScript=document.createElement('script')
  googleScript.src='https://accounts.google.com/gsi/client?hl=hi'
  googleScript.onerror=()=>error('Google नहीं खुला। इंटरनेट जाँचें।')
  googleScript.onload=()=>{
   try{
    google.accounts.id.initialize({client_id:me.google,nonce:me.nonce,callback:async({credential})=>{
     msg.textContent='खाता जाँच रहे हैं…'
     try{
      const result=await fetch('/api/google',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({credential}),signal:AbortSignal.timeout(15000)})
      if(!result.ok&&result.status!==409)throw Error()
      location.replace('/')
     }catch{error('लॉगिन नहीं हुआ। पेज फिर खोलकर कोशिश करें।')}
    }})
    google.accounts.id.renderButton(el('signButton'),{type:'standard',theme:'outline',size:'large',text:'continue_with',shape:'pill',locale:'hi',width:Math.min(320,el('signButton').clientWidth)})
    msg.textContent=''
   }catch{error('Google लॉगिन नहीं खुला।')}
  }
  document.head.append(googleScript)
 }catch{error('खाता नहीं जाँच पाए। इंटरनेट जाँचें।')}
})()

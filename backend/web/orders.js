const by=id=>document.getElementById(id),params=new URLSearchParams(location.search)
const all=params.has('all'),manage=params.has('manage'),states=['दुकान की पुष्टि बाकी है','ऑर्डर पक्का है','डिलीवरी हो गई','रद्द हुआ']
let cursor='',me
const say=s=>by('notice').textContent=s
const post=(path,data)=>fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),signal:AbortSignal.timeout(15000)})
function element(parent,type,text){
 const node=document.createElement(type);node.textContent=text;parent.append(node);return node
}
async function show(){
 const next=by('next')
 next.disabled=true
 try{
 const r=await fetch('/api/history?'+(all?'all=1&':'')+'before='+cursor)
 if(!r.ok)throw Error()
 const orders=await r.json()
 if(!cursor&&!orders.length){
 say(all?'अभी कोई ऑर्डर नहीं आया है।':'आपकी पहली खरीदारी के बाद यहाँ सामान और दाम दिखेंगे।')
 if(!all){const link=element(by('history'),'a','सब्ज़ियाँ चुनें');link.href='/';link.className='primary'}
 }
 for(const {id,ref,created,detail,state} of orders){
  cursor=id
  const card=element(by('history'),'section','')
  element(card,'h2','ऑर्डर #'+ref)
  element(card,'p',new Date(created).toLocaleString('hi-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'}))
  const badge=element(card,'b',states[state])
  const lines=detail.rows.map(p=>p.name+' · '+p.unit+' × '+p.qty+' = ₹'+p.amount)
  lines.forEach(line=>element(card,'p',line))
  const fee=detail.near?'1 किमी तक फ्री डिलीवरी':'डिलीवरी का खर्च अलग से पूछें'
  element(card,'strong','सब्ज़ियों का कुल ₹'+detail.total)
  element(card,'p',fee)
  if(all&&state===0)element(card,'p','WhatsApp पर ऑर्डर नंबर और पता मिलाकर ही पक्का करें।')
  if(all){
   let previous=state
   const select=element(card,'select','')
   select.setAttribute('aria-label','ऑर्डर '+ref+' की स्थिति')
   states.forEach((s,i)=>select.add(new Option(s,i)))
   select.value=state
   select.onchange=async()=>{
    select.disabled=true
    const value=Number(select.value)
    try{
     const res=await post('/api/status',{ref,state:value,previous})
     if(!res.ok)throw Error()
     previous=value;badge.textContent=states[value]
    }catch{select.value=previous;alert('बदलाव सेव नहीं हुआ। पेज फिर खोलें।')}
    finally{select.disabled=false}
   }
  }else if(state===0){
   element(card,'p','अगर अभी तक मैसेज नहीं भेजा है, तो नाम और पता जोड़कर भेजें।')
   const link=element(card,'a','WhatsApp पर भेजें')
   link.href='https://wa.me/919236537415?text='+encodeURIComponent(['नमस्ते, मेरा ऑर्डर #'+ref,...lines,'कुल ₹'+detail.total,fee,'कृपया समय और कुल रकम बताएँ।\nनाम और पता – '].join('\n'))
   link.target='_blank';link.rel='noopener noreferrer'
  }
 }
 next.hidden=orders.length<25
 }catch{say('ऑर्डर नहीं दिख पाए। पेज फिर खोलें।')}
 finally{next.disabled=false}
}
async function init(){
 const res=await fetch('/api/me')
 if(!res.ok)throw Error()
 me=await res.json()
 by('panel').hidden=!me.admin
 by('title').textContent=all?'सभी ऑर्डर':manage?'दुकान संभालें':'मेरे ऑर्डर'
 by('who').textContent=me.signed?me.email:all&&me.admin?'दुकान के ऑर्डर':manage||all?'दुकान के मालिक का खाता चुनें।':'यहाँ इसी ब्राउज़र से किए गए ऑर्डर दिखते हैं।'
 say('')
 if(me.signed){
  by('exit').hidden=false
  by('exit').onclick=async()=>{try{if(!(await post('/api/signout',{})).ok)throw Error();location.replace('/')}catch{say('लॉग आउट नहीं हुआ। फिर कोशिश करें।')}}
  if(params.has('logout'))by('exit').focus()
 }else if(me.google){
  const script=document.createElement('script')
  script.src='https://accounts.google.com/gsi/client?hl=hi'
  script.onerror=()=>say('Google नहीं खुला। फिर कोशिश करें।')
  script.onload=()=>{
   google.accounts.id.initialize({client_id:me.google,nonce:me.nonce,callback:async({credential})=>{
    try{
     const result=await post('/api/google',{credential})
     if(!result.ok)throw Error()
     location.replace(manage?'/admin':all?'/orders?all=1':'/orders')
    }catch{say('लॉग इन नहीं हुआ। पेज फिर खोलें।')}
   }})
   google.accounts.id.renderButton(by('google'),{type:'standard',size:'large',locale:'hi'})
  }
  document.head.append(script)
 }
 if((manage||all)&&!me.admin){if(me.signed)say('इस खाते को दुकान संभालने की अनुमति नहीं है।');return}
 if(!manage)await show()
}
by('next').onclick=show
window.onpageshow=e=>{if(e.persisted)location.reload()}
init().catch(()=>say('पेज नहीं खुला। इंटरनेट जाँचें और फिर कोशिश करें।'))

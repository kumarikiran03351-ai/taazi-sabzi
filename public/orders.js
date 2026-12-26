const by=id=>document.getElementById(id),params=new URLSearchParams(location.search)
const embedded=!!by('inbox')
const all=embedded||params.has('all'),manage=params.has('manage'),states=[tr('दुकान की पुष्टि बाकी है'),tr('ऑर्डर पक्का है'),tr('डिलीवरी हो गई'),tr('रद्द हुआ'),tr('पैक हो गया'),tr('डिलीवरी के लिए निकल गया')]
let me
const trackingRef=!all&&!manage&&/^[A-F0-9]{12}$/.test(params.get('ref')||'')?params.get('ref'):''
const say=s=>by('notice').textContent=s
const post=(path,data)=>fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),signal:AbortSignal.timeout(15000)})
function element(parent,type,text){
 const node=document.createElement(type);node.textContent=text;parent.append(node);return node
}
const steps=[0,1,4,5,2],action={0:tr('ऑर्डर पक्का करें'),1:tr('पैक हो गया'),4:tr('डिलीवरी के लिए भेजें'),5:tr('डिलीवरी हो गई')}
let active=all,pages=1,saving=false,last=null,latest=null,timer
function paymentText(payment){
 if(payment?.method==='cod')return tr('डिलीवरी पर नकद')
 if(payment?.method==='upi')return payment.status==='paid'?tr('UPI · भुगतान मिला'):tr('UPI · पुष्टि बाकी है')
 return ''
}
async function confirmPayment(ref,total){
 if(saving||!confirm('#'+ref+' · ₹'+total+' — '+tr('बैंक में यह रकम मिल गई है?')))return
 saving=true;generation++
 let result
 try{
  const r=await post('/api/status',{op:'paid',ref,total})
  result=r.ok?tr('UPI · भुगतान मिला'):tr('बदलाव नहीं हुआ। फिर कोशिश करें।')
 }catch{result=tr('नेटवर्क में समस्या है। स्थिति फिर जाँचें।')}
 saving=false;last=null
 await show();say(result)
}
function render({ref,created,detail,state,customer}){
 const card=element(by('history'),'section','')
 const head=element(card,'div','');head.className='pair'
 element(head,'h2','#'+ref)
 element(head,'strong','₹'+detail.total)
 element(card,'small',new Date(created).toLocaleString(english?'en-IN':'hi-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'}))
 if(all){
  const contact=element(card,'div','')
  contact.className='buyer'
  element(contact,'span',customer?.name||tr('नाम उपलब्ध नहीं'))
  if(/^\+?[0-9]{7,15}$/.test(customer?.phone||'')){
   const dial=element(contact,'a',customer.phone)
   dial.href='tel:'+(customer.phone.length===10?'+91':'')+customer.phone
   dial.setAttribute('aria-label',tr('कॉल करें')+' '+customer.phone)
  }else element(contact,'small',tr('नंबर उपलब्ध नहीं'))
 }
 if(detail.payment){
  const box=element(card,'div','')
  box.className='paymentLine'
  element(box,'span',paymentText(detail.payment))
  if(all&&detail.payment.method==='upi'&&detail.payment.status==='pending'&&state!==3){
   const button=element(box,'button',tr('भुगतान मिला'))
   button.onclick=()=>confirmPayment(ref,detail.total)
  }
 }
 const track=element(card,'div','');track.className='track'
 if(state!==3)for(const s of steps)element(track,'i','').className=steps.indexOf(s)<=steps.indexOf(state)?'done':''
 const badge=element(card,'b',states[state]);badge.className='stage'+state
 const lines=[]
 for(const p of detail.rows){
  const line=element(card,'div','');line.className='pair product'
  element(line,'span',tr(p.name)+' · '+tr(p.unit)+' × '+p.qty)
  element(line,'span','₹'+p.amount)
  lines.push(tr(p.name)+' · '+tr(p.unit)+' × '+p.qty+' = ₹'+p.amount)
 }
 if(detail.freeSamosas===2){
  element(card,'div',tr('2 समोसे मुफ़्त')).className='giftLine'
  lines.push(tr('2 समोसे मुफ़्त'))
 }
 if(detail.payment)lines.push(detail.payment.method==='cod'?tr('डिलीवरी पर नकद'):tr('ऑनलाइन UPI'))
 const priced=Number.isInteger(detail.deliveryFee)
 if(priced){
  const subtotal=tr('सब्ज़ियों का कुल ₹')+detail.subtotal
  element(card,'p',subtotal)
  lines.push(subtotal)
 }
 const fee=priced?tr('डिलीवरी – ')+(detail.deliveryFee?'₹'+detail.deliveryFee:tr('मुफ़्त')):detail.near?tr('1 किमी तक फ्री डिलीवरी'):tr('डिलीवरी का खर्च अलग से पूछें')
 element(card,'p',fee)
 if(!all)element(card,'a',tr('ऑर्डर की स्थिति देखें')).href='/orders?ref='+encodeURIComponent(ref)
 if(all&&state===0)element(card,'p',tr('WhatsApp पर ऑर्डर नंबर और पता मिलाकर ही पक्का करें।'))
 if(all&&action[state]){
  const row=element(card,'div','');row.className='controls'
  const go=element(row,'button',action[state]);go.className='go'
  const stop=element(row,'button',tr('रद्द करें'))
  go.onclick=()=>change(ref,state,steps[steps.indexOf(state)+1],card)
  stop.onclick=()=>change(ref,state,3,card)
 }else if(!all&&state===0){
  element(card,'p',tr('अगर आपने पता नहीं भेजा है तो WhatsApp पर नाम और पता भेजें।'))
  const link=element(card,'a',tr('WhatsApp पर भेजें'))
  link.href='https://wa.me/919236537415?text='+encodeURIComponent([tr('नमस्ते, मेरा ऑर्डर #')+ref,...lines,fee,tr('कुल ₹')+detail.total,tr('कृपया समय और कुल रकम बताएँ।\nनाम और पता – ')].join('\n'))
  link.target='_blank';link.rel='noopener noreferrer'
 }
}
let generation=0
async function change(ref,previous,state,card){
 if(saving)return
 if(!confirm('#'+ref+' · '+(state===3?tr('ऑर्डर रद्द करें'):action[previous])+'?'))return
 saving=true;generation++
 const message=element(card,'p',tr('सेव हो रहा है…'))
 let result
 try{
  const r=await post('/api/status',{ref,previous,state})
  result=r.ok?'#'+ref+' · '+states[state]:r.status===409?tr('स्थिति पहले ही बदल चुकी है।'):tr('बदलाव नहीं हुआ। फिर कोशिश करें।')
 }catch{result=tr('नेटवर्क में समस्या है। स्थिति फिर जाँचें।')}
 saving=false;last=null
 await show();message.textContent=result;say(result)
}
async function show(){
 clearTimeout(timer)
 if(saving)return
 const run=++generation
 by('refresh').disabled=by('next').disabled=true
 try{
  const orders=[]
  let more=false
  for(let i=0;i<pages;i++){
   const r=await fetch('/api/history?'+(all?'all=1&':'')+(active?'active=1&':'')+'before='+(orders.at(-1)?.id||''),{cache:'no-store',signal:AbortSignal.timeout(10000)})
   if(run!==generation)return
   if(r.status===403){by('history').replaceChildren();last=null;if(embedded){location.replace('/orders?manage=1');return}by('desk').hidden=true;by('stamp').textContent=tr('लॉग इन करें');say(tr('अनुमति नहीं मिली। दुकान के खाते से फिर लॉग इन करें।'));return}
   if(!r.ok)throw Error()
   const batch=await r.json()
   if(run!==generation)return
   orders.push(...batch);more=batch.length===25
   if(!more)break
  }
  const signature=JSON.stringify(orders.map(o=>[o.id,o.state,o.customer,o.detail?.payment?.status]))
  if(signature!==last){
   const incoming=all&&latest!==null&&orders[0]?.id>latest
   latest=Math.max(latest,orders[0]?.id||0)
   const list=by('history')
   list.replaceChildren()
   orders.forEach(render)
   if(!orders.length){
    element(list,'h2',active?tr('फिलहाल कोई चालू ऑर्डर नहीं है।'):tr('अभी कोई ऑर्डर नहीं है।'))
    if(!all)element(list,'a',tr('सब्ज़ियाँ चुनें')).href='/'
   }
   say(incoming?tr('नया ऑर्डर आया है · #')+orders[0].ref:!all&&last!==null?tr('ऑर्डर अपडेट हुआ है।'):'')
   if(incoming)navigator.vibrate?.([180,100,180])
   last=signature
  }
  by('next').hidden=!more
  by('live').hidden=!all
  by('stamp').textContent=all?tr('● लाइव · ')+new Date().toLocaleTimeString(english?'en-IN':'hi-IN'):''
 }catch{
  if(run===generation){
   by('live').hidden=false
   by('stamp').textContent=tr('कनेक्शन टूटा · फिर कोशिश जारी है')
  }
 }
 finally{
  if(run===generation){
   by('refresh').disabled=by('next').disabled=false
   if(!document.hidden&&by('stamp').textContent!==tr('लॉग इन करें'))timer=setTimeout(show,5000)
  }
 }
}
async function alertApi(data){
 const r=await post('/api/alerts',data)
 if(!r.ok)throw Error()
 return r.json()
}
async function setupBell(){
 const button=by('bell'),hint=s=>by('hint').textContent=s
 if(!('Notification' in window&&'serviceWorker' in navigator&&'PushManager' in window)){
  button.hidden=true;hint(tr('इस ब्राउज़र में फ़ोन की सूचना उपलब्ध नहीं है। लाइव सूची खुली रखें।'));return
 }
 try{
  await navigator.serviceWorker.register('/alerts.js',{scope:'/'})
  const reg=await navigator.serviceWorker.ready
  let sub=await reg.pushManager.getSubscription()
  let on=sub&&(await alertApi({op:'check',endpoint:sub.endpoint})).enabled
  function paint(){
   button.disabled=false
   button.textContent=on?tr('सूचना बंद करें'):tr('फ़ोन पर सूचना चालू करें')
   hint(on?tr('इस फ़ोन पर नए ऑर्डर की सूचना चालू है।'):tr('चालू करने पर पहले एक जाँच सूचना आएगी।'))
  }
  paint()
  button.onclick=async()=>{
   button.disabled=true
   try{
    if(on){
     await alertApi({op:'off',endpoint:sub.endpoint})
     on=false;await sub.unsubscribe();sub=null
    }else{
     if(await Notification.requestPermission()!=='granted'){hint(tr('ब्राउज़र की सेटिंग में सूचनाओं की अनुमति दें।'));return}
     hint(tr('फ़ोन को जोड़ रहे हैं…'))
     const {key}=await alertApi({op:'key'})
     if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:Uint8Array.from(atob(key.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0))})
     await alertApi({op:'on',endpoint:sub.endpoint});on=true
    }
    paint()
   }catch{hint(tr('सूचना की सेटिंग सेव नहीं हुई। फिर कोशिश करें। लाइव सूची खुली रखें।'))}
   finally{button.disabled=false}
  }
 }catch{button.hidden=true;hint(tr('फ़ोन की सूचना नहीं जुड़ी। पेज फिर खोलें।'))}
}
function start(){
 by('live').hidden=!all
 if(all){
  by('desk').hidden=false
  setupBell()
  for(const id of ['active','everything'])by(id).onclick=()=>{
   if(saving)return
   active=id==='active';pages=1;last=null;by('history').replaceChildren()
   by('active').setAttribute('aria-pressed',active)
   by('everything').setAttribute('aria-pressed',!active)
   show()
  }
  by('active').setAttribute('aria-pressed','true')
 }
 by('refresh').onclick=show
 by('next').onclick=()=>{pages++;show()}
 document.addEventListener('visibilitychange',()=>document.hidden?clearTimeout(timer):show())
 window.addEventListener('online',show)
 show()
}
function trackReceipt(ref){
 const page=by('trackingPage'),message=by('trackingMessage')
 by('orderList').hidden=true
 page.hidden=false
 document.title=tr('ऑर्डर की स्थिति')+' · #'+ref
 let first=true,previous=-1,finished=false,checking=false,receiptTimer
 const placed=location.hash==='#placed'
 if(placed)history.replaceState(null,'',location.pathname+location.search)
 function fillBill({detail,created,phone}){
  by('receiptCode').textContent=tr('ऑर्डर #')+ref
  by('receiptDate').textContent=new Date(created).toLocaleString(english?'en-IN':'hi-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'})
  const lines=[tr('नमस्ते, मेरा ऑर्डर #')+ref]
  for(const item of detail.rows){
   const row=element(by('receiptLines'),'div','')
   row.className='pair'
   const description=tr(item.name)+' · '+tr(item.unit)+' × '+item.qty
   element(row,'span',description)
   element(row,'strong','₹'+item.amount)
   lines.push(description+' = ₹'+item.amount)
  }
  by('receiptGift').hidden=detail.freeSamosas!==2
  if(detail.freeSamosas===2)lines.push(tr('2 समोसे मुफ़्त'))
  const sum=detail.subtotal??detail.total
  const fee=Number.isInteger(detail.deliveryFee)?(detail.deliveryFee?'₹'+detail.deliveryFee:tr('मुफ़्त')):detail.near?tr('मुफ़्त'):tr('खर्च दुकान से पूछें')
  by('receiptSum').textContent='₹'+sum
  by('receiptFee').textContent=fee
  by('receiptTotal').textContent='₹'+detail.total
  if(phone){
   by('receiptContact').hidden=false
   by('receiptContact').textContent=tr('फ़ोन नंबर')+' · '+phone
  }
  if(detail.payment)lines.push(detail.payment.method==='cod'?tr('डिलीवरी पर नकद'):tr('ऑनलाइन UPI'))
  lines.push(tr('सब्ज़ियों का कुल ₹')+sum,tr('डिलीवरी – ')+fee,tr('कुल ₹')+detail.total,tr('कृपया समय और कुल रकम बताएँ।\nनाम और पता – '))
  const text=lines.join('\n')
  by('sendAddress').href='https://wa.me/919236537415?text='+encodeURIComponent(text)
  by('copyReceipt').onclick=async()=>{
   try{await navigator.clipboard.writeText(text);by('copyResult').textContent=tr('कॉपी हो गया। WhatsApp में पेस्ट करें।')}
   catch{
    const box=by('manualCopy')
    box.hidden=false;box.value=text;box.select()
    by('copyResult').textContent=tr('चुने हुए टेक्स्ट को कॉपी करें।')
   }
  }
 }
 function showPayment({detail,state}){
  const payment=detail.payment
  if(!payment)return
  by('paymentHint').textContent=paymentText(payment)
  const upi=payment.method==='upi'&&state!==3
  by('upiPanel').hidden=!upi
  if(!upi)return
  by('upiTitle').textContent=paymentText(payment)
  const due=payment.status==='pending'&&state!==2
  by('upiActions').hidden=!due
  if(!due){by('payNow').removeAttribute('href');return}
  const amount=detail.total
  const fields={pa:payment.vpa,pn:'Shri Radhe Greens',tr:ref,tn:'Order '+ref,am:amount.toFixed(2),cu:'INR'}
  by('payNow').href='upi://pay?'+Object.entries(fields).map(([k,v])=>k+'='+encodeURIComponent(v)).join('&')
  by('payNow').textContent=tr('UPI ऐप खोलें')+' · ₹'+amount
  by('payee').textContent=payment.vpa
  by('copyVpa').onclick=async()=>{
   try{await navigator.clipboard.writeText(payment.vpa);by('copyVpa').textContent=tr('कॉपी हो गया')}
   catch{by('copyVpa').textContent=tr('ID चुनकर कॉपी करें')}
  }
 }
 function paint(item){
  const state=item.state
  if(first){
   fillBill(item)
   by('trackingBody').hidden=false
   if(placed&&state!==3)by('receiptMark').classList.add('celebrate')
   first=false
  }
  showPayment(item)
  finished=state===2||state===3
  if(state!==previous){
   by('receiptMark').hidden=state===3
   by('receiptHeadline').textContent=state===0?tr('ऑर्डर मिल गया'):states[state]
   by('addressPrompt').hidden=state!==0
   by('paymentHint').hidden=finished
   by('orderSteps').hidden=state===3
   const stage=steps.indexOf(state)
   Array.from(by('milestones').children).forEach((li,index)=>{
    const current=index===stage
    li.className=current?'here':index<stage?'past':''
    if(current)li.setAttribute('aria-current','step')
    else li.removeAttribute('aria-current')
   })
   previous=state
  }
  by('freshness').textContent=finished?'':new Date().toLocaleTimeString(english?'en-IN':'hi-IN',{hour:'2-digit',minute:'2-digit',second:'2-digit'})
 }
 async function refresh(){
  clearTimeout(receiptTimer)
  if(document.hidden||finished||checking)return
  checking=true
  try{
   const r=await fetch('/api/history?ref='+ref,{cache:'no-store',signal:AbortSignal.timeout(10000)})
   if([403,404].includes(r.status)){finished=true;by('trackingBody').hidden=true;message.textContent=tr('इस खाते में यह ऑर्डर नहीं मिला।');return}
   if(!r.ok)throw Error()
   const item=await r.json()
   if(item.ref!==ref)throw Error()
   paint(item)
   message.textContent=''
  }catch{message.textContent=tr('स्थिति नहीं मिली। फिर कोशिश जारी है।')}
  finally{checking=false;if(!finished&&!document.hidden)receiptTimer=setTimeout(refresh,5000)}
 }
 window.addEventListener('online',refresh)
 document.addEventListener('visibilitychange',refresh)
 refresh()
}

async function init(){
 if(trackingRef){by('orderList').hidden=true;by('trackingPage').hidden=false}
 const res=await fetch('/api/me?login=1',{cache:'no-store'})
 if(!res.ok)throw Error()
 me=await res.json()
 if(embedded){
  if(!me.admin){location.replace('/orders?manage=1');return}
  say('');start();return
 }
 if(all&&me.admin){location.replace('/admin');return}
 if(me.signed&&!all&&!manage&&!me.language){location.replace('/?afterOrders=1');return}
 if(me.signed&&!all&&!manage&&me.language!==document.documentElement.lang){
  try{
   localStorage.setItem('greensLanguage',me.language)
   if(localStorage.getItem('greensLanguage')===me.language){location.reload();return}
  }catch{}
  applyStoreLanguage(me.language)
 }
 if(trackingRef&&(me.signed||!me.google)){trackReceipt(trackingRef);return}
 if(trackingRef){by('trackingPage').hidden=true;by('orderList').hidden=false}
 by('panel').hidden=!me.admin
 by('liveLink').hidden=all||!me.admin
 if(manage&&me.admin){location.replace('/admin');return}
 by('title').textContent=all?tr('लाइव ऑर्डर'):manage?tr('दुकान संभालें'):tr('मेरे ऑर्डर')
 by('who').textContent=me.signed?me.email:all&&me.admin?tr('दुकान के ऑर्डर'):manage||all?tr('दुकान के मालिक का खाता चुनें।'):tr('यहाँ इसी ब्राउज़र से किए गए ऑर्डर दिखते हैं।')
 say('')
 if(me.signed){
  by('exit').hidden=!(me.admin&&(all||params.has('logout')))
  by('exit').onclick=async()=>{try{if(!(await post('/api/signout',{})).ok)throw Error();location.replace('/')}catch{say(tr('लॉग आउट नहीं हुआ। फिर कोशिश करें।'))}}
  if(!by('exit').hidden&&params.has('logout'))by('exit').focus()
 }else if(me.google){
  by('signin').hidden=false
  if(all||manage){
   by('prompt').textContent=tr('एडमिन लॉगिन')
   by('reason').textContent=tr('दुकान के लिए मंज़ूर किए गए Google खाते से लॉग इन करें।')
  }
  const authError=s=>by('authError').textContent=s
  const styles=document.createElement('link')
  styles.rel='stylesheet'
  styles.href='https://accounts.google.com/gsi/style'
  document.head.append(styles)
  const script=document.createElement('script')
  script.src='https://accounts.google.com/gsi/client?hl='+(english?'en':'hi')
  script.onerror=()=>authError(tr('Google नहीं खुला। फिर कोशिश करें।'))
  script.onload=()=>{
   try{
   google.accounts.id.initialize({client_id:me.google,nonce:me.nonce,callback:async({credential})=>{
    try{
     authError(tr('खाता जाँच रहे हैं…'));const result=await post('/api/google',{credential})
     if(!result.ok)throw Error()
     location.replace(manage||all?'/admin':trackingRef?'/orders?ref='+trackingRef:params.has('login')?'/':'/orders')
    }catch{authError(tr('लॉग इन नहीं हुआ। पेज फिर खोलें और दोबारा कोशिश करें।'))}
   }})
   google.accounts.id.renderButton(by('google'),{type:'standard',size:'large',locale:english?'en':'hi',shape:'pill',width:Math.min(320,by('google').clientWidth)})
   }catch{authError(tr('Google लॉगिन नहीं खुला। पेज फिर खोलें।'))}
  }
  document.head.append(script)
 }
 if((manage||all)&&!me.admin){
  if(me.signed)say(tr('इस खाते को एडमिन की अनुमति नहीं है। लॉग आउट करके दुकान वाला खाता चुनें।'))
  else if(!me.google){const a=element(by('history'),'a',tr('दुकान में लॉग इन करें'));a.href='/admin'}
  return
 }
 if(!manage)start()
}

window.onpageshow=e=>{if(e.persisted)location.reload()}
init().catch(()=>{
 const error=tr('पेज नहीं खुला। इंटरनेट जाँचें और फिर कोशिश करें।')
 if(trackingRef)by('trackingMessage').textContent=error
 else say(error)
})

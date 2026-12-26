const data=[["आलू","1 किलो",30,"aloo alu potato"],["प्याज़","1 किलो",40,"pyaj pyaz onion"],["टमाटर","1 किलो",35,"tamatar tomato"],["फूलगोभी","1 नग",40,"phool gobhi gobi cauliflower"],["भिंडी","500 ग्राम",30,"bhindi okra"],["बैंगन","500 ग्राम",20,"baingan brinjal"],["लौकी","1 किलो",30,"lauki bottle gourd"],["खीरा","500 ग्राम",20,"kheera khira cucumber"],["गाजर","500 ग्राम",25,"gajar carrot"],["मटर","500 ग्राम",40,"matar peas"],["शिमला मिर्च","250 ग्राम",25,"shimla mirch capsicum"],["पालक","1 गड्डी",15,"palak spinach"],["धनिया","1 गड्डी",10,"dhania dhaniya coriander"],["हरी मिर्च","100 ग्राम",10,"hari mirch chilli"],["अदरक","100 ग्राम",15,"adrak ginger"],["लहसुन","100 ग्राम",20,"lahsun garlic"]]
const [search,list,cart,sheet,items,sum]=['search','list','cart','sheet','items','sum'].map(id=>document.getElementById(id))
let q=data.map(()=>0)
try{let a=JSON.parse(localStorage.sabzi1);if(Array.isArray(a)&&a.length===q.length&&a.every(n=>Number.isInteger(n)&&n>=0&&n<=99))q=a}catch{}
const norm=s=>s.toLowerCase().normalize('NFD').replace(/़/g,'').trim()
let complete=false,submitting=false
let offers
let revision=-1,stock=data.map(()=>false),loading=false
function applyCatalog(result){
 if(complete||submitting||result.revision<=revision)return
 const updated=revision!==-1
 offers=result.offers
 revision=result.revision
 let removed=[]
 result.items.forEach((p,i)=>{
  data[i][2]=p.rate
  stock[i]=p.stock
  if(!p.stock&&q[i]){removed.push(tr(p.name));q[i]=0}
 })
 if(updated&&sheet.open)edit()
 save()
 const note=removed.length?removed.join(', ')+tr(' स्टॉक में नहीं है। टोकरी से हटा दिया गया।'):updated?tr('रेट या स्टॉक बदला है। टोकरी फिर जाँचें।'):''
 $('info').textContent=note
 if(sheet.open)$('error').textContent=note
}
async function sync(){
 if(complete||submitting||loading||document.hidden||$('check').disabled)return
 loading=true
 try{
 const r=await fetch('/api/catalog',{cache:'no-store',signal:AbortSignal.timeout(12000)})
 if(!r.ok)throw Error()
 applyCatalog(await r.json())
 $('offline').hidden=true
 }catch{$('offline').hidden=false}
 finally{loading=false}
}
function row(i,inCart=false){
 const [name,unit,rate]=data[i],n=q[i]
 return `<div class="row">${`<div class="photo v${i}" ></div>`}<b class="name">${tr(name)}<small>${tr(unit)}${inCart?' × '+n:''}</small></b><b class="price">${stock[i]?'₹'+rate*(inCart?n:1):''}</b>${!stock[i]?'<span class="sold">'+tr('खत्म')+'</span>':n?`<div class="qty"><button aria-label="${tr(name)} ${tr('घटाएँ')}" data-i="${i}" data-d="-1">−</button>${n}<button aria-label="${tr(name)} ${tr('बढ़ाएँ')}" data-i="${i}" ${n===99?'disabled':''}>+</button></div>`:`<button class="qty add" data-i="${i}" aria-label="${tr(name)} ${tr('जोड़ें')}">${tr('जोड़ें')} <span>+</span></button>`}</div>`
}
let category=0
const categories=[null,[0,1,2,3,5,7,8],[4,6,7,9,10,11,12,13],[12,13,14,15]]
const $=id=>document.getElementById(id)
const filters=[...document.querySelectorAll('nav button')]
function selectCategory(index){
 category=index
 filters.forEach((b,i)=>b.setAttribute('aria-pressed',index===i))
 document.querySelector('.head h2').textContent=index?filters[index].textContent:tr('सभी सब्ज़ियाँ')
 draw()
}
filters.forEach((b,i)=>b.onclick=()=>{
 search.value=''
 selectCategory(i)
 if(document.querySelector('.tools').getBoundingClientRect().top<=0)document.querySelector('.tools').scrollIntoView()
})
function draw(){
 if(revision<0)return
 const match=i=>(!category||categories[category].includes(i))&&norm(data[i][0]+' '+tr(data[i][0])+' '+data[i][3]).includes(norm(search.value))
 const matches=data.map((_,i)=>i).filter(match)
 const available=matches.filter(i=>stock[i])
 const ordered=available.concat(matches.filter(i=>!stock[i]))
 $('available').textContent=available.length+tr(' उपलब्ध')
 list.innerHTML=ordered.map(i=>row(i)).join('')||'<p class="empty">'+tr('कोई सब्ज़ी नहीं मिली। दूसरा नाम खोजें।')+'</p>'
 const count=q.reduce((a,b)=>a+b,0),total=q.reduce((a,b,i)=>a+b*data[i][2],0)
 cart.hidden=!count
 if(!count){items.replaceChildren();if(sheet.open&&!complete)sheet.close();return}
 const fee=total<offers.freeAt?offers.fee:0
 const target=fee?offers.freeAt:offers.giftAt
 const left=target-total
 $('cartFee').textContent=fee?'₹'+fee:tr('मुफ़्त')
 $('cartTotal').textContent='₹'+(total+fee)
 $('offerHint').textContent=left<=0?tr('2 समोसे मुफ़्त'):(
  fee?tr('₹X और जोड़ें और डिलीवरी मुफ़्त पाएँ'):tr('₹X और जोड़ें और 2 समोसे मुफ़्त पाएँ')
 ).replace('₹X','₹'+left)
 $('offerMeter').max=target
 $('offerMeter').value=Math.min(total,target)
 $('offerMeter').setAttribute('aria-label',$('offerHint').textContent)
 cart.innerHTML=`<span><i>${count}</i> ₹${total+fee}</span><span>${tr('टोकरी देखें')}</span>`
 items.innerHTML=q.map((n,i)=>n?row(i,true):'').join('')
 sum.textContent='₹'+total
}
let active,actionId=0
function edit(){
 complete=false
 unlock()
 active?.abort()
 actionId++
 $('title').textContent=tr('आपकी टोकरी')
 $('edit').hidden=false
 $('review').hidden=true
 $('check').disabled=false
 $('check').textContent=tr('ऑर्डर जाँचें')
 $('error').textContent=''
 $('confirm').hidden=true
 $('sent').textContent=''
 sheet.scrollTop=0
 if(sheet.open)$('title').focus()
}
function save(){
 try{if(q.some(Boolean))localStorage.sabzi1=JSON.stringify(q);else localStorage.removeItem('sabzi1')}catch{}
 draw()
}
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-i]')
 if(!b||$('check').disabled)return
 const i=+b.dataset.i
 q[i]=Math.max(0,Math.min(99,q[i]+Number(b.dataset.d||1)))
 $('confirm').hidden=true
 $('error').textContent=''
 save()
 if(!e.detail)(sheet.open?items:list).querySelector('[data-i="'+i+'"]')?.focus({preventScroll:true})
})
cart.onclick=()=>{edit();sheet.showModal()}
$('close').onclick=$('more').onclick=()=>sheet.close()
$('clear').onclick=()=>{$('confirm').hidden=false}
$('yes').onclick=()=>{q.fill(0);save()}
$('no').onclick=()=>{$('confirm').hidden=true}
$('back').onclick=edit
sheet.onclose=()=>{
 edit()
}
search.oninput=()=>{selectCategory(0);document.querySelector('.tools').scrollIntoView()}
let pending
function paymentLabel(){
 const online=$('online').checked&&!$('online').disabled
 $('payHelp').textContent=$('online').disabled?tr('ऑनलाइन भुगतान अभी उपलब्ध नहीं है।'):online?tr('ऑर्डर के बाद UPI ऐप खोलें। दुकान भुगतान की पुष्टि करेगी।'):tr('सामान मिलने पर नकद दें।')
 $('place').textContent=(online?tr('ऑर्डर करें और UPI से दें'):tr('ऑर्डर करें'))+' · ₹'+pending.expectedTotal
}
$('paymentChoice').onchange=paymentLabel
function review({rows,subtotal,deliveryFee,total,freeSamosas,upiEnabled}){
 const profile=window.shopCustomer?.profile
 $('buyerName').value=profile?.name||''
 $('buyerPhone').value=profile?.phone||''
 pending={q:[...q],revision,expectedTotal:total,key:crypto.randomUUID()}
 $('sent').textContent=''
 $('online').disabled=!upiEnabled
 if(!upiEnabled)$('cash').checked=true
 paymentLabel()
 $('reviewSubtotal').textContent='₹'+subtotal
 $('summary').replaceChildren()
 for(const {name,unit,qty,amount} of rows){
  const row=document.createElement('div'),label=document.createElement('span'),cost=document.createElement('b')
  row.className='billItem'
  const image=document.createElement('div'),measure=document.createElement('small')
  image.className='photo v'+data.findIndex(product=>product[0]===name)
  label.textContent=tr(name)
  measure.textContent=tr(unit)+' × '+qty
  label.append(measure)
  cost.textContent='₹'+amount
  row.append(image,label,cost)
  $('summary').append(row)
 }
 $('fee').textContent=deliveryFee?'₹'+deliveryFee:tr('मुफ़्त')
 $('total').textContent='₹'+total
 $('note').hidden=!freeSamosas
 $('title').textContent=tr('अपना ऑर्डर जाँचें')
 $('edit').hidden=true
 $('review').hidden=false
 sheet.scrollTop=0
 $('title').focus()
}
$('check').onclick=async()=>{
 if(!q.some(Boolean)||$('check').disabled)return
 const id=++actionId
 active=new AbortController()
 const timer=setTimeout(()=>active.abort(),10000)
 $('error').textContent=''
 $('check').disabled=true
 $('check').textContent=tr('भाव जाँच रहे हैं…')
 items.inert=true
 $('clear').disabled=$('yes').disabled=true
 try{
  const response=await fetch('/api/quote',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(q),signal:active.signal})
  if(response.status===409){applyCatalog(await response.json());return}
  if(!response.ok)throw Error()
  const quote=await response.json()
  if(id!==actionId)return
  if(quote.rows.some(row=>data.find(p=>p[0]===row.name)?.[2]!==row.rate)||quote.subtotal!==q.reduce((s,n,i)=>s+n*data[i][2],0)){
   applyCatalog(await (await fetch('/api/catalog')).json())
   $('error').textContent=tr('भाव बदल गए हैं। टोकरी फिर जाँचें।')
   return
  }
  review(quote)
 }catch{
  if(id===actionId)$('error').textContent=tr('भाव जाँचे नहीं जा सके। इंटरनेट जाँचें और फिर कोशिश करें। टोकरी में सामान है।')
 }finally{
  clearTimeout(timer)
  if(id===actionId){
   $('check').disabled=false
   $('check').textContent=tr('ऑर्डर जाँचें')
   unlock()
  }
 }
}
function unlock(){
 items.inert=false
 $('clear').disabled=$('yes').disabled=false
}
sheet.addEventListener('close',unlock)
$('place').onclick=async()=>{
 if(submitting||complete)return
 const name=$('buyerName').value.trim()
 const phone=$('buyerPhone').value.replace(/[ ()-]/g,'').replace(/^\+91(?=\d{10}$)/,'')
 if(!name||name.length>60||!/[\p{L}]/u.test(name)||/[\p{Cc}<>\u202a-\u202e\u2066-\u2069]/u.test(name)){
  $('sent').textContent=tr('सही नाम लिखें।');$('buyerName').focus();return
 }
 if(!/^[6-9]\d{9}$/.test(phone)){
  $('sent').textContent=tr('सही 10 अंकों का मोबाइल नंबर लिखें।');$('buyerPhone').focus();return
 }
 pending.customer={name,phone}
 pending.paymentMethod=$('online').checked&&!$('online').disabled?'upi':'cod'
 $('paymentChoice').disabled=true
 $('sent').textContent=''
 $('orderContact').inert=true
 submitting=true
 $('close').disabled=true
 const b=$('place'),id=actionId
 b.textContent=tr('सेव हो रहा है…')
 b.disabled=true
 $('back').disabled=true
 try{
  const me=await fetch('/api/me',{signal:AbortSignal.timeout(10000)})
  if(!me.ok)throw Error()
  if(id!==actionId)return
  const r=await fetch('/api/orders',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(pending),signal:AbortSignal.timeout(12000)})
  if(id!==actionId)return
  if(r.status===409){submitting=false;edit();await sync();$('error').textContent=tr('दाम या स्टॉक बदल गया है। फिर से जाँचें।');return}
  if(r.status===503&&pending.paymentMethod==='upi'){$('sent').textContent=tr('ऑनलाइन भुगतान अभी उपलब्ध नहीं है।');return}
  if(r.status===429){$('sent').textContent=tr('एक मिनट बाद फिर कोशिश करें।');return}
  if(!r.ok)throw Error()
  const saved=await r.json()
  if(id!==actionId)return
  if(!/^[A-F0-9]{12}$/.test(saved.ref))throw Error()
  complete=true
  q.fill(0)
  save()
  if(window.shopCustomer?.profile)window.shopCustomer.profile.phone=saved.customer?.phone||phone
  sheet.close()
  location.assign('/orders?ref='+saved.ref+'#placed')
 }catch{if(id===actionId)$('sent').textContent=tr('सेव नहीं हो पाया। इंटरनेट और कुकी की सेटिंग जाँचें और फिर कोशिश करें।')}
 finally{$('orderContact').inert=false;submitting=false;$('close').disabled=false;$('paymentChoice').disabled=false;paymentLabel();b.disabled=false;$('back').disabled=false}
}
sheet.oncancel=e=>{if(submitting)e.preventDefault()}

sync()
setInterval(sync,20000)
document.addEventListener('visibilitychange',sync)
window.addEventListener('online',sync)
$('retry').onclick=sync

// Only the signed-in buyer's open orders can supply a tracking shortcut.
async function refreshShortcut(){
 const shortcut=$('returnOrder')
 if(document.hidden||!shortcut||!window.shopCustomer?.signed)return
 try{
  const r=await fetch('/api/history?active=1',{cache:'no-store',signal:AbortSignal.timeout(9000)})
  if(!r.ok)throw Error()
  const [latest]=await r.json()
  shortcut.hidden=!latest
  if(latest)shortcut.href='/orders?ref='+encodeURIComponent(latest.ref)
 }catch{ /* Keep the last working shortcut while reconnecting. */ }
}
refreshShortcut()
setInterval(()=>{if(!$('returnOrder').hidden)refreshShortcut()},15000)
document.addEventListener('visibilitychange',refreshShortcut)
window.addEventListener('online',refreshShortcut)

function setupProfile(me){
 if(!me?.signed)return
 const dialog=$('settings'),title=$('settingsTitle'),msg=$('settingMsg'),field=$('displayName')
 const profile=me.profile||{}
 $('adminAccess').hidden=!me.admin
 $('avatar').hidden=false
 $('userLabel').textContent=profile.name||me.email
 $('currentLang').textContent=english?'English':tr('हिन्दी')
 const phoneField=$('userPhone')
 function page(id='choices',heading=tr('सेटिंग्स')){
  for(const section of dialog.querySelectorAll(':scope > section'))section.hidden=section.id!==id
  $('upLevel').hidden=id==='choices'
  msg.textContent=''
  title.textContent=heading
  if(id==='profileView'){field.value=profile.name||'';phoneField.value=profile.phone||''}
  if(dialog.open)title.focus()
  dialog.scrollTop=0
 }
 $('avatar').onclick=()=>{page();dialog.showModal();title.focus()}
 $('dismiss').onclick=()=>dialog.close()
 $('upLevel').onclick=()=>page()
 dialog.addEventListener('cancel',e=>{if(!$('choices').hidden){e.preventDefault();page()}})
 dialog.onclick=e=>{
  if(e.target!==dialog)return
  const r=dialog.getBoundingClientRect()
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()
 }
 for(const btn of dialog.querySelectorAll('[data-view]'))btn.onclick=()=>page(btn.dataset.view,btn.querySelector('span').textContent)
 for(const btn of dialog.querySelectorAll('[data-lang]')){
  btn.setAttribute('aria-pressed',String(btn.dataset.lang===document.documentElement.lang))
  btn.onclick=async()=>{
   try{await saveLanguage(btn.dataset.lang);location.reload()}
   catch{msg.textContent=tr('भाषा सेव नहीं हुई।')}
  }
 }
 async function send(route,body){
  return fetch('/api/'+route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(12000)})
 }
 $('nameForm').onsubmit=async e=>{
  e.preventDefault()
  const name=field.value.trim()
  if(!name){msg.textContent=tr('अपना नाम लिखें');return}
  const payload={name}
  if(phoneField.value!==(profile.phone||'')){
   payload.phone=phoneField.value.replace(/[ ()-]/g,'').replace(/^\+91(?=\d{10}$)/,'')
   if(payload.phone&&!/^[6-9]\d{9}$/.test(payload.phone)){
    msg.textContent=tr('सही 10 अंकों का मोबाइल नंबर लिखें।')
    phoneField.focus()
    return
   }
  }
  $('saveName').disabled=true
  try{
   const r=await send('profile',payload)
   if(r.status===422){msg.textContent=tr('सही नाम लिखें।');return}
   if(!r.ok)throw Error()
   Object.assign(profile,await r.json())
   phoneField.value=profile.phone||''
   field.value=$('userLabel').textContent=profile.name
   msg.textContent=tr('प्रोफ़ाइल सेव हो गई।')
  }catch{msg.textContent=tr('प्रोफ़ाइल सेव नहीं हुई। फिर कोशिश करें।')}
  finally{$('saveName').disabled=false}
 }
 $('logout').onclick=async()=>{
  $('logout').disabled=true
  try{
   if(!(await send('signout',{})).ok)throw Error()
   try{localStorage.removeItem('sabzi1')}catch{}
   location.replace('/')
  }catch{msg.textContent=tr('लॉग आउट नहीं हुआ। फिर कोशिश करें।');$('logout').disabled=false}
 }
}
setupProfile(window.shopCustomer)

function setupOffers(){
 const root=$('promos')
 if(!root)return
 const buttons=[...root.querySelectorAll('button[aria-controls]')]
 let current=0,timer,origin
 function showOffer(i){
  current=i
  root.classList.toggle('second',i===1)
  buttons.forEach((button,n)=>{
   button.setAttribute('aria-pressed',String(n===i))
   $(button.getAttribute('aria-controls')).setAttribute('aria-hidden',String(n!==i))
  })
 }
 function rotate(){
  clearInterval(timer)
  timer=setInterval(()=>{
   if(!document.hidden&&!sheet.open&&!$('settings').open)showOffer(1-current)
  },3000)
 }
 buttons.forEach((button,i)=>button.onclick=()=>{showOffer(i);rotate()})
 root.addEventListener('touchstart',event=>{origin=event.touches.length===1?event.touches[0]:null},{passive:true})
 root.addEventListener('touchend',event=>{
  if(!origin)return
  const touch=event.changedTouches[0],dx=touch.clientX-origin.clientX,dy=touch.clientY-origin.clientY
  origin=null
  if(Math.abs(dx)>35&&Math.abs(dx)>Math.abs(dy)){showOffer(1-current);rotate()}
 },{passive:true})
 rotate()
}
setupOffers()

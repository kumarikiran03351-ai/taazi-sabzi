const data=[["आलू","1 किलो",30,"aloo alu potato"],["प्याज़","1 किलो",40,"pyaj pyaz onion"],["टमाटर","1 किलो",35,"tamatar tomato"],["फूलगोभी","1 नग",40,"phool gobhi gobi cauliflower"],["भिंडी","500 ग्राम",30,"bhindi okra"],["बैंगन","500 ग्राम",20,"baingan brinjal"],["लौकी","1 किलो",30,"lauki bottle gourd"],["खीरा","500 ग्राम",20,"kheera khira cucumber"],["गाजर","500 ग्राम",25,"gajar carrot"],["मटर","500 ग्राम",40,"matar peas"],["शिमला मिर्च","250 ग्राम",25,"shimla mirch capsicum"],["पालक","1 गड्डी",15,"palak spinach"],["धनिया","1 गड्डी",10,"dhania dhaniya coriander"],["हरी मिर्च","100 ग्राम",10,"hari mirch chilli"],["अदरक","100 ग्राम",15,"adrak ginger"],["लहसुन","100 ग्राम",20,"lahsun garlic"]]
const [search,list,cart,sheet,items,sum,order]=['search','list','cart','sheet','items','sum','order'].map(id=>document.getElementById(id))
let q=data.map(()=>0)
try{let a=JSON.parse(localStorage.sabzi1);if(Array.isArray(a)&&a.length===q.length&&a.every(n=>Number.isInteger(n)&&n>=0&&n<=99))q=a}catch{}
const norm=s=>s.toLowerCase().normalize('NFD').replace(/़/g,'').trim()
let complete=false,submitting=false
let revision=-1,stock=data.map(()=>false),loading=false
function applyCatalog(result){
 if(complete||submitting||result.revision<=revision)return
 const updated=revision!==-1
 revision=result.revision
 let removed=[]
 result.items.forEach((p,i)=>{
  data[i][2]=p.rate
  stock[i]=p.stock
  if(!p.stock&&q[i]){removed.push(p.name);q[i]=0}
 })
 if(updated&&sheet.open)edit()
 save()
 const note=removed.length?removed.join(', ')+' स्टॉक में नहीं है। टोकरी से हटा दिया गया।':updated?'रेट या स्टॉक बदला है। टोकरी फिर जाँचें।':''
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
 return `<div class="row">${`<div class="photo v${i}" ></div>`}<b class="name">${name}<small>${unit}${inCart?' × '+n:''}</small></b><b class="price">${stock[i]?'₹'+rate*(inCart?n:1):''}</b>${!stock[i]?'<span class="sold">खत्म</span>':n?`<div class="qty"><button aria-label="${name} घटाएँ" data-i="${i}" data-d="-1">−</button>${n}<button aria-label="${name} बढ़ाएँ" data-i="${i}" ${n===99?'disabled':''}>+</button></div>`:`<button class="qty add" data-i="${i}" aria-label="${name} जोड़ें">जोड़ें <span>+</span></button>`}</div>`
}
let category=0
const categories=[null,[0,1,2,3,5,7,8],[4,6,7,9,10,11,12,13],[12,13,14,15]]
const $=id=>document.getElementById(id)
const filters=[...document.querySelectorAll('nav button')]
function selectCategory(index){
 category=index
 filters.forEach((b,i)=>b.setAttribute('aria-pressed',index===i))
 document.querySelector('.head h2').textContent=index?filters[index].textContent:'सभी सब्ज़ियाँ'
 draw()
}
filters.forEach((b,i)=>b.onclick=()=>{
 search.value=''
 selectCategory(i)
 if(document.querySelector('.tools').getBoundingClientRect().top<=0)document.querySelector('.tools').scrollIntoView()
})
function draw(){
 if(revision<0)return
 const match=i=>(!category||categories[category].includes(i))&&norm(data[i][0]+' '+data[i][3]).includes(norm(search.value))
 $('available').textContent=stock.filter((ok,i)=>ok&&match(i)).length+' उपलब्ध'
 list.innerHTML=data.map(([name,,,alias],i)=>(!category||categories[category].includes(i))&&norm(name+' '+alias).includes(norm(search.value))?row(i):'').join('')||'<p class="empty">कोई सब्ज़ी नहीं मिली। दूसरा नाम खोजें।</p>'
 const count=q.reduce((a,b)=>a+b,0),total=q.reduce((a,b,i)=>a+b*data[i][2],0)
 cart.hidden=!count
 if(!count){items.replaceChildren();if(sheet.open&&!complete)sheet.close();return}
 cart.innerHTML=`<span><i>${count}</i> ₹${total}</span><span>टोकरी देखें</span>`
 items.innerHTML=q.map((n,i)=>n?row(i,true):'').join('')
 sum.textContent='₹'+total
}
let active, draft='', actionId=0
function edit(){
 complete=false
 unlock()
 active?.abort()
 actionId++
 $('title').textContent='आपकी टोकरी'
 $('edit').hidden=false
 $('review').hidden=true
 $('check').disabled=false
 $('check').textContent='ऑर्डर जाँचें'
 $('error').textContent=''
 $('confirm').hidden=true
 $('manual').hidden=true
 $('sent').textContent=$('copied').textContent=''
 order.removeAttribute('href')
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
 document.querySelector('[value=ask]').checked=true
}
search.oninput=()=>{selectCategory(0);document.querySelector('.tools').scrollIntoView()}
let pending
function review({rows,total,ref},near){
 const saved=ref.length===12
 complete=saved
 $('back').hidden=saved
 $('step').textContent=saved?'WhatsApp पर भेजें · 9236537415':'सामान मिलने पर भुगतान'
 $('how').textContent=saved?'मैसेज में अपना नाम और पूरा पता जोड़कर भेजें। दुकान से जवाब मिलने पर ऑर्डर पक्का होगा।':'नकद या UPI से पैसे दें। ऑर्डर सेव करने के बाद WhatsApp पर अपनी सूची और पता भेजें।'
 if(saved){q.fill(0);save()}
 if(!saved)pending={q:[...q],revision,near,key:crypto.randomUUID()}
 $('place').hidden=saved
 order.hidden=!saved
 document.getElementById("track").hidden=!saved
 watchOrder(saved?ref:"")
 $('copy').hidden=!saved
 $('ref').hidden=!saved
 $('sent').textContent=''
 const fee=near?'1 किमी तक फ्री':'खर्च दुकान से पूछें'
 $('ref').textContent='ऑर्डर #'+ref
 $('summary').replaceChildren()
 const lines=rows.map(({name,unit,qty,amount})=>{
  const row=document.createElement('div'),label=document.createElement('span'),cost=document.createElement('b')
  row.className='flex'
  label.textContent=name+' · '+unit+' × '+qty
  cost.textContent='₹'+amount
  row.append(label,cost)
  $('summary').append(row)
  return label.textContent+' = '+cost.textContent
 })
 $('fee').textContent=fee
 $('total').textContent='₹'+total
 $('note').textContent=near?'डिलीवरी का कोई अलग खर्च नहीं।':'डिलीवरी का खर्च इसमें शामिल नहीं है। दुकान से पहले पूछ लें।'
 draft=['नमस्ते, मेरा ऑर्डर #'+ref,...lines,'सब्ज़ियों का कुल ₹'+total,'डिलीवरी – '+fee,'कृपया डिलीवरी का समय और कुल रकम बताएँ।\nनाम और पता – '].join('\n')
 if(saved)order.href='https://wa.me/919236537415?text='+encodeURIComponent(draft)
 $('title').textContent=saved?'ऑर्डर सेव हो गया':'अपना ऑर्डर जाँचें'
 $('edit').hidden=true
 $('review').hidden=false
 sheet.scrollTop=0
 $('title').focus()
}
$('check').onclick=async()=>{
 if(!q.some(Boolean)||$('check').disabled)return
 const id=++actionId
 const near=document.querySelector('input[name=zone]:checked').value==='near'
 active=new AbortController()
 const timer=setTimeout(()=>active.abort(),10000)
 $('error').textContent=''
 $('check').disabled=true
 $('check').textContent='भाव जाँच रहे हैं…'
 items.inert=true
 document.querySelector('fieldset').disabled=true
 $('clear').disabled=$('yes').disabled=true
 try{
  const response=await fetch('/api/quote',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(q),signal:active.signal})
  if(response.status===409){applyCatalog(await response.json());return}
  if(!response.ok)throw Error()
  const quote=await response.json()
  if(id!==actionId)return
  if(quote.rows.some(row=>data.find(p=>p[0]===row.name)?.[2]!==row.rate)||quote.total!==q.reduce((s,n,i)=>s+n*data[i][2],0)){
   applyCatalog(await (await fetch('/api/catalog')).json())
   $('error').textContent='भाव बदल गए हैं। टोकरी फिर जाँचें।'
   return
  }
  review(quote,near)
 }catch{
  if(id===actionId)$('error').textContent='भाव जाँचे नहीं जा सके। इंटरनेट जाँचें और फिर कोशिश करें। टोकरी में सामान है।'
 }finally{
  clearTimeout(timer)
  if(id===actionId){
   $('check').disabled=false
   $('check').textContent='ऑर्डर जाँचें'
   unlock()
  }
 }
}
function unlock(){
 items.inert=false
 document.querySelector('fieldset').disabled=false
 $('clear').disabled=$('yes').disabled=false
}
sheet.addEventListener('close',unlock)
$('place').onclick=async()=>{
 if(submitting||complete)return
 submitting=true
 $('close').disabled=true
 const b=$('place'),id=actionId
 b.textContent='सेव हो रहा है…'
 b.disabled=true
 $('back').disabled=true
 try{
  const me=await fetch('/api/me',{signal:AbortSignal.timeout(10000)})
  if(!me.ok)throw Error()
  if(id!==actionId)return
  const r=await fetch('/api/orders',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(pending),signal:AbortSignal.timeout(12000)})
  if(id!==actionId)return
  if(r.status===409){submitting=false;edit();await sync();$('error').textContent='दाम या स्टॉक बदल गया है। फिर से जाँचें।';return}
  if(r.status===429){$('sent').textContent='एक मिनट बाद फिर कोशिश करें।';return}
  if(!r.ok)throw Error()
  const saved=await r.json()
  if(id===actionId)review(saved,saved.near)
 }catch{if(id===actionId)$('sent').textContent='सेव नहीं हो पाया। इंटरनेट और कुकी की सेटिंग जाँचें और फिर कोशिश करें।'}
 finally{submitting=false;$('close').disabled=false;b.textContent='ऑर्डर सेव करें';b.disabled=false;$('back').disabled=false}
}
sheet.oncancel=e=>{if(submitting)e.preventDefault()}
order.onclick=e=>{
 if(!navigator.onLine){e.preventDefault();$('sent').textContent='इंटरनेट कनेक्शन जाँचें।';return}
 $('sent').textContent='भेजने से पहले WhatsApp चैट जाँचें। दोबारा भेजने पर वही ऑर्डर नंबर इस्तेमाल करें।'
}
async function copy(text,status,area){
 try{await navigator.clipboard.writeText(text);status.textContent='कॉपी हो गया। WhatsApp में पेस्ट करें।'}
 catch{area.hidden=false;area.value=text;area.focus();area.select();status.textContent='चुने हुए टेक्स्ट को कॉपी करें।'}
}
$('copy').onclick=()=>copy(draft,$('copied'),$('manual'))
sync()
setInterval(sync,20000)
document.addEventListener('visibilitychange',sync)
window.addEventListener('online',sync)
$('retry').onclick=sync

let watching='',pollStatus
function watchOrder(ref){
 clearTimeout(pollStatus)
 watching=ref
 $('progress').hidden=!ref
 $('progress').textContent=ref?'दुकान की पुष्टि बाकी है':''
 if(!ref)return
 async function refreshOrder(){
  if(watching!==ref)return
  if(!document.hidden){
   try{
    const r=await fetch('/api/history',{cache:'no-store',signal:AbortSignal.timeout(9000)})
    if(!r.ok)throw Error()
    const item=(await r.json()).find(o=>o.ref===ref)
    if(watching!==ref)return
    if(!item)throw Error()
    const labels=['दुकान की पुष्टि बाकी है','ऑर्डर पक्का है','डिलीवरी हो गई','ऑर्डर रद्द हुआ','पैक हो गया','डिलीवरी के लिए निकल गया']
    $('progress').textContent=labels[item.state]
    if(item.state!==0){
     $('step').textContent='ऑर्डर #'+ref
     $('how').textContent='पुराने ऑर्डर और जानकारी के लिए मेरे ऑर्डर खोलें।'
     order.hidden=true
     $('copy').hidden=true
     $('sent').textContent=''
    }
    if([2,3].includes(item.state))return
   }catch{if(watching===ref)$('progress').textContent='स्थिति नहीं मिली। फिर कोशिश जारी है।'}
  }
  if(watching===ref)pollStatus=setTimeout(refreshOrder,5000)
 }
 pollStatus=setTimeout(refreshOrder,5000)
}
sheet.addEventListener('close',()=>watchOrder(''))

async function displayAccount(){
 const link=$('accountLink')
 try{
  const r=await fetch('/api/me',{cache:'no-store'})
  if(!r.ok)return
  const me=await r.json()
  link.hidden=!me.google
  link.textContent=me.signed?(me.admin?'एडमिन पैनल':'मेरा खाता'):'Google से लॉग इन करें'
  link.href=me.signed?(me.admin?'/admin':'/orders'):'/orders?login=1'
 }catch{link.hidden=true}
}
displayAccount()

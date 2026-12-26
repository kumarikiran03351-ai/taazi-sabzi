;(()=>{
const $=id=>document.getElementById(id)
let revision,items=[],draft=[],busy=false,dirty=false,stale=false
const changed=i=>items[i].rate!==Number(draft[i][0])||items[i].stock!==draft[i][1]
function refresh(filter=false){
 const n=items.filter((_,i)=>changed(i)).length,stock=draft.filter(x=>x[1]).length
 dirty=n>0
 $('counts').textContent=items.length+' सब्ज़ियाँ · '+stock+' उपलब्ध · '+(items.length-stock)+' खत्म'
 $('save').disabled=!dirty||busy||stale
 $('msg').textContent=n?n+' बदलाव · सेव करने पर दुकान में दिखेंगे':'सही यूनिट के लिए ₹1 से ₹9999 तक पूरा अंक भरें।'
 const term=$('find').value.trim().normalize('NFD').replace(/़/g,'')
 const kind=$('filter').value
 for(const [i,row] of [...$('rows').children].entries()){
  row.classList.toggle('changed',changed(i))
  if(filter)row.hidden=!items[i].name.normalize('NFD').replace(/़/g,'').includes(term)||!(kind==='all'||(kind==='changed'?changed(i):draft[i][1]===(kind==='yes')))
 }
 $('empty').hidden=!!$('rows').querySelector('article:not([hidden])')
 if(stale)$('msg').textContent='दूसरी जगह बदलाव हुए हैं। नई सूची लोड करें और बदलाव फिर भरें।'
}
function render(){
 $('rows').replaceChildren()
 draft=items.map(p=>[p.rate,p.stock])
 items.forEach(({name,unit,rate,stock},i)=>{
  const row=document.createElement('article')
  row.innerHTML='<b></b><input type="text" inputmode="numeric" maxlength="4" required pattern="[1-9][0-9]{0,3}"><button role="switch"></button>'
  const [label,input,button]=row.children
  label.textContent=name
  const small=document.createElement('small');small.textContent=unit;label.append(small)
  input.value=rate;input.setAttribute('aria-label',name+' रेट')
  input.oninput=()=>{draft[i][0]=input.value;refresh()}
  button.setAttribute('aria-label',name+' स्टॉक')
  function toggle(v){draft[i][1]=v;button.setAttribute('aria-checked',v);button.textContent=v?'उपलब्ध':'खत्म'}
  toggle(stock);button.onclick=()=>{toggle(!draft[i][1]);refresh()}
  $('rows').append(row)
 })
 refresh(true)
}
async function load(){
 try{
 const r=await fetch('/api/catalog',{cache:'no-store',signal:AbortSignal.timeout(12000)})
 if(!r.ok)throw Error()
 const result=await r.json();revision=result.revision;items=result.items;stale=false;render()
 }catch{$('msg').textContent='सूची नहीं खुली। दोबारा लोड करें।'}
}
$('save').onclick=async()=>{
 if(!dirty||busy||stale)return
 const bad=$('rows').querySelector(':invalid')
 if(bad){$('find').value='';$('filter').value='all';refresh(true);bad.focus();$('msg').textContent='₹1 से ₹9999 तक पूरा अंक भरें।';return}
 const values=draft.map(([v,b])=>[Number(v),b])
 busy=true;$('rows').inert=true;$('reset').disabled=true;$('save').disabled=true;$('msg').textContent='सेव हो रहा है…'
 try{
 const r=await fetch('/api/admin',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({revision,values}),signal:AbortSignal.timeout(12000)})
 if(r.status===409){stale=true;refresh();return}
 if(r.status===403){$('msg').textContent='सेशन खत्म हुआ। पेज दोबारा खोलकर लॉग इन करें।';return}
 if(!r.ok)throw Error()
 revision=(await r.json()).revision
 items.forEach((p,i)=>{[p.rate,p.stock]=values[i]})
 refresh(true);$('msg').textContent='✓ रेट और स्टॉक सेव हो गए।'
 }catch{$('msg').textContent='सेव की पुष्टि नहीं हुई। इंटरनेट जाँचकर फिर कोशिश करें।'}
 finally{busy=false;$('rows').inert=false;$('reset').disabled=false;$('save').disabled=!dirty||stale}
}
$('reset').onclick=()=>{if(!dirty||confirm('बिना सेव किए बदलाव हटाकर नई सूची लोड करें?')){dirty=false;location.reload()}}
$('filter').onchange=$('find').oninput=()=>refresh(true)
window.onbeforeunload=e=>{if(dirty){e.preventDefault();e.returnValue=''}}
window.onpageshow=e=>{if(e.persisted)location.reload()}
load()
let teamBusy=false
async function manageTeam(op,email){
 if(teamBusy)return
 const status=$('teamStatus')
 if(op==='add'&&!/^[a-z0-9]+(?:\.[a-z0-9]+)*@gmail\.com$/.test(email)){
  status.textContent='सही Gmail लिखें।';$('mail').focus();return
 }
 if(op&&!confirm(email+(op==='add'?' को एडमिन बनाएँ? यह खाता दाम, स्टॉक और सभी ऑर्डर संभाल सकेगा।':' को एडमिन से हटाएँ?')))return
 teamBusy=true;$('addMember').disabled=true;$('mail').disabled=true
 status.textContent='एक पल रुकें…'
 try{
  const res=await fetch('/api/team',{...(op?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op,email})}:{}),signal:AbortSignal.timeout(12000)})
  if(res.status===409){status.textContent='यह खाता पहले से एडमिन है।';return}
  if(res.status===403){$('team').hidden=true;return}
  if(!res.ok)throw Error()
  const data=await res.json()
  $('members').replaceChildren()
  for(const member of [data.main,...data.members]){
   const row=document.createElement('div'),label=document.createElement('span')
   label.textContent=member
   row.append(label)
   if(member===data.main){
    const badge=document.createElement('small');badge.textContent='मुख्य एडमिन';row.append(badge)
   }else{
    const remove=document.createElement('button');remove.textContent='हटाएँ'
    remove.onclick=()=>manageTeam('remove',member);row.append(remove)
   }
   $('members').append(row)
  }
  if(op==='add')$('mail').value=''
  status.textContent=op?(op==='add'?'एडमिन जोड़ दिया गया।':'एडमिन हटा दिया गया।'):''
 }catch{status.textContent='सूची नहीं मिली। दोबारा कोशिश करें।'}
 finally{teamBusy=false;$('addMember').disabled=false;$('mail').disabled=false}
}
$('addMember').onclick=()=>manageTeam('add',$('mail').value.trim().toLowerCase())
$('mail').onkeydown=e=>{if(e.key==='Enter')$('addMember').click()}
function selectPanel(){
 const id=['#rates','#preferences'].includes(location.hash)?location.hash.slice(1):'inbox'
 for(const tab of document.querySelectorAll('.dock a')){
  const selected=tab.hash==='#'+id
  $(tab.hash.slice(1)).hidden=!selected
  if(selected)tab.setAttribute('aria-current','page')
  else tab.removeAttribute('aria-current')
 }
 window.scrollTo(0,0)
}
window.addEventListener('hashchange',selectPanel)
selectPanel()
fetch('/api/me').then(r=>r.json()).then(me=>{
 if(!me.admin){location.replace('/orders?manage=1');return}
 $('adminEmail').textContent=me.email||'एडमिन'
 if(me.google){
  $('logout').href='/orders?logout=1'
  $('logout').onclick=async e=>{
   e.preventDefault()
   if(dirty&&!confirm('बिना सेव किए लॉग आउट करें?'))return
   try{
    const r=await fetch('/api/signout',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})
    if(!r.ok)throw Error()
    dirty=false;location.replace('/')
   }catch{alert('लॉग आउट नहीं हुआ। फिर कोशिश करें।')}
  }
 }
 if(me.lead){$('team').hidden=false;$('team').ontoggle=()=>{if($('team').open)manageTeam()}}
})

})()

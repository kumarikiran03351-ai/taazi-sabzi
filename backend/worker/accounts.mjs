const cookie=(req,key)=>req.headers.get('Cookie')?.split(/;\s*/).find(x=>x.startsWith(key+'='))?.slice(key.length+1)||''
const setCookie=(key,value,age)=>key+'='+value+'; Path=/; Max-Age='+age+'; HttpOnly; SameSite=Lax; Secure'
const opaque=()=>crypto.randomUUID()+crypto.randomUUID()
async function digest(s){
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))
 return btoa(String.fromCharCode(...new Uint8Array(bytes)))
}
async function account(req,env){
 const token=cookie(req,'__Host-shop')
 if(!token||!env.GOOGLE_CLIENT_ID)return null
 return env.DB.prepare('SELECT subject,email FROM shop_sessions WHERE digest=? AND expires>?').bind(await digest(token),Date.now()).first()
}
const primary=env=>(env.SHOP_PRIMARY_EMAIL||env.SHOP_OWNER_EMAIL||'').trim().toLowerCase()
function actor(req,env,user){
 return (env.GOOGLE_CLIENT_ID?user?.email:req.headers.get('oai-authenticated-user-id')&&req.headers.get('oai-authenticated-user-email'))?.toLowerCase()||''
}
function isLead(req,env,user){
 const email=actor(req,env,user)
 return !!email&&(email===primary(env)||(!env.GOOGLE_CLIENT_ID&&owner(req,env)))
}
async function isManager(req,env,user){
 if(isLead(req,env,user))return true
 const email=actor(req,env,user)
 if(!email.endsWith('@gmail.com'))return false
 return !!await env.DB.prepare('SELECT email FROM shop_team WHERE email=?').bind(email).first()
}
async function team(env,input){
 const main=primary(env)
 if(input){
  const email=typeof input.email==='string'?input.email.trim().toLowerCase():''
  if(!/^[a-z0-9]+(?:\.[a-z0-9]+)*@gmail\.com$/.test(email)||email.length>74||!['add','remove'].includes(input.op))return fail(422)
  if(email===main||(!env.GOOGLE_CLIENT_ID&&email===env.SHOP_OWNER_EMAIL?.toLowerCase()))return fail(409)
  if(input.op==='add'){
   const result=await env.DB.prepare('INSERT OR IGNORE INTO shop_team(email,added_at) VALUES(?,?)').bind(email,Date.now()).run()
   if(!result.meta.changes)return fail(409)
  }else await env.DB.prepare('DELETE FROM shop_team WHERE email=?').bind(email).run()
 }
 const rows=await env.DB.prepare('SELECT email FROM shop_team ORDER BY added_at DESC').all()
 return json({main,members:rows.results.map(r=>r.email).filter(e=>e!==main)})
}

const decode=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0))
async function nonceHash(raw){
 const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw))
 return Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('')
}
// Use only Google identities verified by Supabase Auth, never editable profile metadata.
async function verifyGoogle(token,env,nonce){
 if(!env.GOOGLE_CLIENT_ID||!env.SUPABASE_PUBLISHABLE_KEY||!env.SUPABASE_URL||nonce.length!==72||typeof token!=='string')return null
 const parts=token.split('.')
 if(parts.length!==3)return null
 let claims
 try{claims=JSON.parse(new TextDecoder().decode(decode(parts[1])))}catch{return null}
 if(!claims||claims.aud!==env.GOOGLE_CLIENT_ID||claims.nonce!==await nonceHash(nonce)||!claims.sub||claims.email_verified!==true||typeof claims.email!=='string'||!['accounts.google.com','https://accounts.google.com'].includes(claims.iss))return null
 const r=await fetch(env.SUPABASE_URL+'/auth/v1/token?grant_type=id_token',{
  method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),
  headers:{apikey:env.SUPABASE_PUBLISHABLE_KEY,'Content-Type':'application/json'},
  body:JSON.stringify({provider:'google',id_token:token,nonce})
 })
 if(!r.ok)return null
 const {user,access_token}=await r.json()
 if(!access_token||!user?.email_confirmed_at||user.email?.toLowerCase()!==claims.email.toLowerCase()||
 !user.identities?.some(i=>i.provider==='google'&&i.id===claims.sub))return null
 const name=typeof claims.name==='string'?claims.name.trim().slice(0,60):''
 const phone=user.phone_confirmed_at&&/^\+?[0-9]{7,15}$/.test(user.phone||'')?user.phone:''
 return {sub:user.id,email:user.email,name,phone}
}
async function body(req,max){
 const reader=req.body?.getReader()
 if(!reader)return null
 let raw=''
 while(true){
  const {value,done}=await reader.read()
  if(done)break
  if(raw.length+value.length>max){reader.cancel();return null}
  raw+=new TextDecoder().decode(value)
 }
 try{return JSON.parse(raw)}catch{return null}
}
async function shop(req,url,env,user,ctx){
 const path=url.pathname,admin=await isManager(req,env,user),lead=isLead(req,env,user)
 if(path==='/api/team'&&!lead)return fail(403)
 if(path==='/api/team'&&req.method==='GET')return team(env)
 const guest=cookie(req,'__Host-guest')
 const buyer=user?'g:'+user.subject:guest.length===72?'b:'+await digest(guest):null
 if(req.method==='GET'){
  if(path==='/api/me'){
   const challenge=cookie(req,'__Host-google')
   const nonce=challenge.length===72?challenge:opaque()
   const profile=user?await env.DB.prepare(`SELECT display_name AS name,COALESCE(contact_phone,
    (SELECT json_extract(detail,'$.customer.phone') FROM shop_orders WHERE buyer=? ORDER BY id DESC LIMIT 1),
    verified_phone) AS phone,language FROM shop_profiles WHERE subject=?`).bind(buyer,user.subject).first():null
   const language=profile?.language||''
   if(profile)delete profile.language
   const res=json({language,profile,google:env.GOOGLE_CLIENT_ID||'',nonce:await nonceHash(nonce),signed:!!user,admin,lead,email:user?.email||''})
   if(!user&&(!guest||guest.length!==72))res.headers.append('Set-Cookie',setCookie('__Host-guest',opaque(),15552000))
   if(env.GOOGLE_CLIENT_ID&&!user&&url.searchParams.has('login'))res.headers.append('Set-Cookie',setCookie('__Host-google',nonce,600))
   return res
  }
  if(path!=='/api/history')return fail(405)
  const all=url.searchParams.has('all')
  if(all&&!admin)return fail(403)
  if(!all&&!buyer)return url.searchParams.has('ref')?fail(403):json([])
  const ref=url.searchParams.get('ref')
  if(ref!==null){
   if(all||!/^[A-F0-9]{12}$/.test(ref))return fail(400)
   const row=await env.DB.prepare('SELECT ref,created,detail,state FROM shop_orders WHERE buyer=? AND ref=?').bind(buyer,ref).first()
   if(!row)return fail(404)
   const {customer,...detail}=JSON.parse(row.detail)
   return json({...row,detail,phone:customer?.phone||''})
  }
  const cursor=Number(url.searchParams.get('before'))||Number.MAX_SAFE_INTEGER
  const active=url.searchParams.has('active')
  const source=all?`SELECT id,ref,created,detail,state,p.display_name AS savedName,COALESCE(p.contact_phone,p.verified_phone) AS savedPhone
    FROM shop_orders o LEFT JOIN shop_profiles p ON p.subject=substr(o.buyer,3) AND substr(o.buyer,1,2)='g:' WHERE `
    :'SELECT id,ref,created,detail,state FROM shop_orders WHERE '
  const sql=source+(active?'state NOT IN (2,3) AND ':'')+(all?'':'buyer=? AND ')+'id<? ORDER BY id DESC LIMIT 25'
  const r=await env.DB.prepare(sql).bind(...(all?[cursor]:[buyer,cursor])).all()
  return json(r.results.map(({savedName,savedPhone,...row})=>{
   const {customer,...detail}=JSON.parse(row.detail)
   const result={...row,detail}
   if(all)result.customer=customer||{name:savedName||'',phone:savedPhone||''}
   return result
  }))
 }
 if(req.method!=='POST')return fail(405)
 if(req.headers.get('Origin')!==url.origin||req.headers.get('content-type')!=='application/json'||!['same-origin',null].includes(req.headers.get('Sec-Fetch-Site')))return fail(403)
 const input=await body(req,path==='/api/google'?8192:path==='/api/alerts'?2048:1024)
 if(!input)return fail(400)
 if(path==='/api/alerts'&&user&&['buyerKey','buyerOn'].includes(input.op))return customerAlerts(req,env,input)
 if(path==='/api/alerts')return admin?subscribe(env,actor(req,env,user),input,url.origin):fail(403)
 if(path==='/api/team')return team(env,input)
 if(path==='/api/profile'){
  if(!user)return fail(403)
  if(Object.keys(input).length===1&&['hi','en'].includes(input.language)){
   await env.DB.prepare('INSERT INTO shop_profiles(subject,language) VALUES(?,?) ON CONFLICT(subject) DO UPDATE SET language=excluded.language').bind(user.subject,input.language).run()
   return json({language:input.language})
  }
  if(Object.keys(input).some(k=>!['name','phone'].includes(k))||typeof input.name!=='string')return fail(422)
  const name=input.name.normalize('NFC').trim()
  if(!name||name.length>60||!/[\p{L}]/u.test(name)||/[\p{Cc}<>\u202a-\u202e\u2066-\u2069]/u.test(name))return fail(422)
  // A customer contact number never grants access or overrides verified identity.
  let phone=null
  if(Object.hasOwn(input,'phone')){
   if(typeof input.phone!=='string')return fail(422)
   phone=input.phone.replace(/[ ()-]/g,'').replace(/^\+91(?=\d{10}$)/,'')
   if(phone&&!/^[6-9]\d{9}$/.test(phone))return json({error:'phone'},422)
  }
  await env.DB.prepare(`INSERT INTO shop_profiles(subject,display_name,contact_phone) VALUES(?,?,?)
   ON CONFLICT(subject) DO UPDATE SET display_name=excluded.display_name,contact_phone=COALESCE(excluded.contact_phone,shop_profiles.contact_phone)`).bind(user.subject,name,phone).run()
  return json(phone===null?{name}:{name,phone})
 }
 if(path==='/api/signout'){
  await env.DB.prepare('DELETE FROM shop_sessions WHERE digest=? OR expires<=?').bind(await digest(cookie(req,'__Host-shop')),Date.now()).run()
  const r=json({ok:true})
  for(const name of ['__Host-shop','__Host-guest','__Host-google'])r.headers.append('Set-Cookie',setCookie(name,'',0))
  return r
 }
 if(path==='/api/google'){
  if(user)return fail(409)
  const id=await verifyGoogle(input.credential,env,cookie(req,'__Host-google')).catch(()=>null)
  if(!id)return fail(403)
  await env.DB.prepare(`INSERT INTO shop_profiles(subject,display_name,verified_phone) VALUES(?,?,?)
   ON CONFLICT(subject) DO UPDATE SET display_name=COALESCE(NULLIF(shop_profiles.display_name,''),excluded.display_name),verified_phone=excluded.verified_phone`).bind(id.sub,id.name,id.phone).run()
  const staff=await isManager(req,env,{email:id.email})
  const token=opaque(),ttl=(staff?7:30)*86400
  if(buyer?.startsWith('b:'))await env.DB.prepare('UPDATE OR IGNORE shop_orders SET buyer=? WHERE buyer=?').bind('g:'+id.sub,buyer).run()
  await env.DB.prepare('DELETE FROM shop_sessions WHERE expires<=?').bind(Date.now()).run()
  await env.DB.prepare('INSERT INTO shop_sessions VALUES (?,?,?,?)').bind(await digest(token),id.sub,id.email.toLowerCase(),Date.now()+ttl*1000).run()
  const r=json({ok:true})
  r.headers.append('Set-Cookie',setCookie('__Host-shop',token,ttl))
  r.headers.append('Set-Cookie',setCookie('__Host-guest','',0))
  r.headers.append('Set-Cookie',setCookie('__Host-google','',0))
  return r
 }
 if(path==='/api/status'&&input.op==='paid'){
  if(!admin)return fail(403)
  if(!/^[A-F0-9]{12}$/.test(input.ref)||!Number.isSafeInteger(input.total))return fail(422)
  const paid=await env.DB.prepare(`UPDATE shop_orders SET detail=json_set(detail,'$.payment.status','paid','$.payment.confirmedAt',?)
   WHERE ref=? AND state<>3 AND json_extract(detail,'$.total')=?
   AND json_extract(detail,'$.payment.method')='upi' AND json_extract(detail,'$.payment.status')='pending'`).bind(Date.now(),input.ref,input.total).run()
  return paid.meta.changes?json({ok:true}):fail(409)
 }
 if(path==='/api/status'){
  if(!admin)return fail(403)
  if(!Number.isInteger(input.previous)||!({0:[1,3],1:[4,3],4:[5,3],5:[2,3]}[input.previous]?.includes(input.state))||typeof input.ref!=='string')return fail(422)
  const result=await env.DB.prepare('UPDATE shop_orders SET state=? WHERE ref=? AND state=?').bind(input.state,input.ref,input.previous).run()
  if(!result.meta.changes)return fail(409)
  const update=notifyBuyer(env,url.origin,input.ref).catch(()=>{})
  if(ctx?.waitUntil)ctx.waitUntil(update);else await update
  return json({ok:true})
 }
 if(path!=='/api/orders'||!buyer)return fail(403)
 const {key,q,revision}=input
 if(typeof key!=='string'||!/^[a-f0-9-]{36}$/.test(key)||!Array.isArray(q)||q.length!==products.length||!q.some(Boolean)||q.some(n=>!Number.isInteger(n)||n<0||n>99))return fail(422)
 const existing=()=>env.DB.prepare('SELECT ref,detail FROM shop_orders WHERE buyer=? AND request_key=?').bind(buyer,key).first()
 const prior=await existing()
 if(prior)return json({ref:prior.ref,...JSON.parse(prior.detail)})
 let customer
 if(input.customer!==undefined){
  const name=typeof input.customer?.name==='string'?input.customer.name.normalize('NFC').trim():''
  const phone=typeof input.customer?.phone==='string'?input.customer.phone:''
  if(!name||name.length>60||!/[\p{L}]/u.test(name)||/[\p{Cc}<>\u202a-\u202e\u2066-\u2069]/u.test(name)||!/^[6-9]\d{9}$/.test(phone))return fail(422)
  customer={name,phone}
 }else if(user){
  const profile=await env.DB.prepare('SELECT display_name AS name,COALESCE(contact_phone,verified_phone) AS phone FROM shop_profiles WHERE subject=?').bind(user.subject).first()
  if(!profile?.name||!profile?.phone)return fail(422)
  customer=profile
 }
 const current=await catalog(env)
 if(revision!==current.revision||current.items.some((p,i)=>q[i]&&!p.stock))return fail(409)
 const rows=current.items.flatMap(({name,unit,rate},i)=>q[i]?[{name,unit,qty:q[i],amount:rate*q[i]}]:[])
 const method=input.paymentMethod===undefined?'cod':input.paymentMethod
 if(method!=='cod'&&method!=='upi')return fail(422)
 if(method==='upi'&&!shopVpa(env))return fail(503)
 const payment=method==='upi'?{method,status:'pending',vpa:shopVpa(env)}:{method}
 const detail={rows,customer,payment,...priceOrder(rows)}
 if(input.expectedTotal!==undefined&&input.expectedTotal!==detail.total)return fail(409)
 const ref=crypto.randomUUID().slice(0,13).replace('-','').toUpperCase()
 const now=Date.now()
 const insert=env.DB.prepare('INSERT OR IGNORE INTO shop_orders (ref,buyer,request_key,created,detail) SELECT ?,?,?,?,? WHERE (SELECT count(*) FROM shop_orders WHERE buyer=? AND created>?)<10 AND COALESCE((SELECT revision FROM inventory WHERE id=1),0)=?').bind(ref,buyer,key,now,JSON.stringify(detail),buyer,now-60000,revision)
 // Both writes commit together. A rejected order or replay must not change the saved phone.
 let result
 if(user&&input.customer){
  const remember=env.DB.prepare(`UPDATE shop_profiles SET contact_phone=? WHERE subject=?
   AND EXISTS(SELECT 1 FROM shop_orders WHERE ref=? AND buyer=? AND request_key=?)`).bind(customer.phone,user.subject,ref,buyer,key)
  ;[result]=await env.DB.batch([insert,remember])
 }else result=await insert.run()
 if(result.meta.changes){const task=broadcast(env,url.origin).catch(()=>{});if(ctx?.waitUntil)ctx.waitUntil(task);else await task;return json({ref,...detail})}
 const saved=await existing()
 return saved?json({ref:saved.ref,...JSON.parse(saved.detail)}):fail(429)
}

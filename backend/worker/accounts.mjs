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
let cachedKeys=[],expiry=0
async function verifyGoogle(token,client,nonce){
 if(!nonce||!client||typeof token!=='string')return null
 const parts=token.split('.')
 if(parts.length!==3)return null
 const [h,p,s]=parts
 const parse=x=>JSON.parse(new TextDecoder().decode(decode(x)))
 const header=parse(h),payload=parse(p),now=Date.now()/1000
 if(header.alg!=='RS256'||!header.kid||!['https://accounts.google.com','accounts.google.com'].includes(payload.iss)||payload.aud!==client||payload.nonce!==nonce||!Number.isFinite(payload.exp)||payload.exp<=now||!Number.isFinite(payload.iat)||payload.iat>now+60||!payload.sub||!payload.email||payload.email_verified!==true)return null
 if(Date.now()>expiry){
  const r=await fetch('https://www.googleapis.com/oauth2/v3/certs')
  if(!r.ok)return null
  cachedKeys=(await r.json()).keys
  expiry=Date.now()+1000*Math.min(3600,Number(r.headers.get('cache-control')?.match(/max-age=(\d+)/)?.[1]||300))
 }
 const jwk=cachedKeys.find(k=>k.kid===header.kid&&k.alg==='RS256')
 if(!jwk)return null
 const key=await crypto.subtle.importKey('jwk',jwk,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify'])
 return await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,decode(s),new TextEncoder().encode(h+'.'+p))?payload:null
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
   const nonce=opaque()
   const res=json({google:env.GOOGLE_CLIENT_ID||'',nonce,signed:!!user,admin,lead,email:user?.email||''})
   if(!guest||guest.length!==72)res.headers.append('Set-Cookie',setCookie('__Host-guest',opaque(),15552000))
   if(env.GOOGLE_CLIENT_ID&&!user)res.headers.append('Set-Cookie',setCookie('__Host-google',nonce,600))
   return res
  }
  if(path!=='/api/history')return fail(405)
  const all=url.searchParams.has('all')
  if(all&&!admin)return fail(403)
  if(!all&&!buyer)return json([])
  const cursor=Number(url.searchParams.get('before'))||Number.MAX_SAFE_INTEGER
  const active=url.searchParams.has('active')
  const sql='SELECT id,ref,created,detail,state FROM shop_orders WHERE '+(active?'state NOT IN (2,3) AND ':'')+(all?'':'buyer=? AND ')+'id<? ORDER BY id DESC LIMIT 25'
  const r=await env.DB.prepare(sql).bind(...(all?[cursor]:[buyer,cursor])).all()
  return json(r.results.map(row=>({...row,detail:JSON.parse(row.detail)})))
 }
 if(req.method!=='POST')return fail(405)
 if(req.headers.get('Origin')!==url.origin||req.headers.get('content-type')!=='application/json'||!['same-origin',null].includes(req.headers.get('Sec-Fetch-Site')))return fail(403)
 const input=await body(req,path==='/api/google'?8192:path==='/api/alerts'?2048:1024)
 if(!input)return fail(400)
 if(path==='/api/alerts')return admin?subscribe(env,actor(req,env,user),input,url.origin):fail(403)
 if(path==='/api/team')return team(env,input)
 if(path==='/api/signout'){
  await env.DB.prepare('DELETE FROM shop_sessions WHERE digest=? OR expires<=?').bind(await digest(cookie(req,'__Host-shop')),Date.now()).run()
  const r=json({ok:true})
  for(const name of ['__Host-shop','__Host-guest','__Host-google'])r.headers.append('Set-Cookie',setCookie(name,'',0))
  return r
 }
 if(path==='/api/google'){
  const id=await verifyGoogle(input.credential,env.GOOGLE_CLIENT_ID,cookie(req,'__Host-google')).catch(()=>null)
  if(!id)return fail(403)
  const token=opaque(),ttl=7*86400
  await env.DB.prepare('DELETE FROM shop_sessions WHERE expires<=?').bind(Date.now()).run()
  await env.DB.prepare('INSERT INTO shop_sessions VALUES (?,?,?,?)').bind(await digest(token),id.sub,id.email.toLowerCase(),Date.now()+ttl*1000).run()
  const r=json({ok:true})
  r.headers.append('Set-Cookie',setCookie('__Host-shop',token,ttl))
  r.headers.append('Set-Cookie',setCookie('__Host-google','',0))
  return r
 }
 if(path==='/api/status'){
  if(!admin)return fail(403)
  if(!Number.isInteger(input.previous)||!({0:[1,3],1:[4,3],4:[5,3],5:[2,3]}[input.previous]?.includes(input.state))||typeof input.ref!=='string')return fail(422)
  const result=await env.DB.prepare('UPDATE shop_orders SET state=? WHERE ref=? AND state=?').bind(input.state,input.ref,input.previous).run()
  return result.meta.changes?json({ok:true}):fail(409)
 }
 if(path!=='/api/orders'||!buyer)return fail(403)
 const {key,q,revision,near}=input
 if(typeof key!=='string'||!/^[a-f0-9-]{36}$/.test(key)||typeof near!=='boolean'||!Array.isArray(q)||q.length!==products.length||!q.some(Boolean)||q.some(n=>!Number.isInteger(n)||n<0||n>99))return fail(422)
 const existing=()=>env.DB.prepare('SELECT ref,detail FROM shop_orders WHERE buyer=? AND request_key=?').bind(buyer,key).first()
 const prior=await existing()
 if(prior)return json({ref:prior.ref,...JSON.parse(prior.detail)})
 const current=await catalog(env)
 if(revision!==current.revision||current.items.some((p,i)=>q[i]&&!p.stock))return fail(409)
 const rows=current.items.flatMap(({name,unit,rate},i)=>q[i]?[{name,unit,qty:q[i],amount:rate*q[i]}]:[])
 const detail={rows,total:rows.reduce((s,r)=>s+r.amount,0),near}
 const ref=crypto.randomUUID().slice(0,13).replace('-','').toUpperCase()
 const now=Date.now()
 const result=await env.DB.prepare('INSERT OR IGNORE INTO shop_orders (ref,buyer,request_key,created,detail) SELECT ?,?,?,?,? WHERE (SELECT count(*) FROM shop_orders WHERE buyer=? AND created>?)<10 AND COALESCE((SELECT revision FROM inventory WHERE id=1),0)=?').bind(ref,buyer,key,now,JSON.stringify(detail),buyer,now-60000,revision).run()
 if(result.meta.changes){const task=broadcast(env,url.origin).catch(()=>{});if(ctx?.waitUntil)ctx.waitUntil(task);else await task;return json({ref,...detail})}
 const saved=await existing()
 return saved?json({ref:saved.ref,...JSON.parse(saved.detail)}):fail(429)
}

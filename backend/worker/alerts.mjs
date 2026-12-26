// Standard Web Push, empty payload. No customer data leaves the shop.
const b64u=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll('+','-').replaceAll('/','_').replaceAll('=','')
const publicPart=k=>b64u([4,...decode(k.x),...decode(k.y)])
const algorithm={name:'ECDSA',namedCurve:'P-256'}
async function keys(db){
 const read=()=>db.prepare('SELECT jwk FROM alert_key WHERE id=1').first()
 let row=await read()
 if(!row){
  const pair=await crypto.subtle.generateKey(algorithm,true,['sign','verify'])
  const key=await crypto.subtle.exportKey('jwk',pair.privateKey)
  await db.prepare('INSERT OR IGNORE INTO alert_key(id,jwk) VALUES(1,?)').bind(JSON.stringify(key)).run()
  row=await read()
 }
 return JSON.parse(row.jwk)
}
function provider(endpoint){
 if(typeof endpoint!=='string'||endpoint.length>1600)return null
 try{
  const u=new URL(endpoint)
  if(u.protocol!=='https:'||u.username||u.password||u.port||u.hash||u.search)return null
  if((u.hostname==='fcm.googleapis.com'&&/^\/(fcm|wp)\/send\//.test(u.pathname))||
     (u.hostname==='updates.push.services.mozilla.com'&&u.pathname.startsWith('/wpush/'))||
     (u.hostname==='web.push.apple.com'&&u.pathname.startsWith('/Q')))return u.origin
 }catch{}
 return null
}
async function notify(db,endpoint,origin){
 const aud=provider(endpoint)
 if(!aud)return false
 const jwk=await keys(db)
 const key=await crypto.subtle.importKey('jwk',jwk,algorithm,false,['sign'])
 const enc=s=>new TextEncoder().encode(s)
 const part=x=>b64u(enc(JSON.stringify(x)))
 const msg=part({typ:'JWT',alg:'ES256'})+'.'+part({aud,exp:Math.floor(Date.now()/1000)+3600,sub:origin+'/admin'})
 const signature=await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},key,enc(msg))
 const r=await fetch(endpoint,{method:'POST',redirect:'error',body:new Uint8Array(0),signal:AbortSignal.timeout(6500),headers:{
  TTL:'900',Urgency:'high',Authorization:'vapid t='+msg+'.'+b64u(signature)+', k='+publicPart(jwk)
 }})
 if([404,410].includes(r.status)){
  await db.prepare('DELETE FROM alert_devices WHERE endpoint=?').bind(endpoint).run()
  await db.prepare('DELETE FROM customer_alerts WHERE endpoint=?').bind(endpoint).run()
 }
 return r.ok
}
async function subscribe(env,email,input,origin){
 const db=env.DB,{endpoint,op}=input
 if(op==='key')return json({key:publicPart(await keys(db))})
 if(!provider(endpoint))return fail(422)
 if(op==='off'){
  await db.prepare('DELETE FROM alert_devices WHERE endpoint=? AND manager=?').bind(endpoint,email).run()
  return json({ok:true})
 }
 if(op==='check')return json({enabled:!!await db.prepare('SELECT registered FROM alert_devices WHERE endpoint=? AND manager=?').bind(endpoint,email).first()})
 if(op!=='on')return fail(422)
 if(!await notify(db,endpoint,origin))return fail(502)
 await db.prepare('INSERT OR REPLACE INTO alert_devices VALUES(?,?,?)').bind(endpoint,email,Date.now()).run()
 return json({ok:true})
}
async function broadcast(env,origin){
 const rows=await env.DB.prepare('SELECT endpoint FROM alert_devices WHERE manager IN (?,?) OR manager IN (SELECT email FROM shop_team) ORDER BY registered DESC LIMIT 30').bind(primary(env),env.GOOGLE_CLIENT_ID?'':env.SHOP_OWNER_EMAIL?.toLowerCase()||'').all()
 await Promise.allSettled(rows.results.map(r=>notify(env.DB,r.endpoint,origin)))
}

// Delivery updates are scoped to one active login, separate from the shop's alerts.
async function customerAlerts(req,env,input){
 const {op,endpoint}=input
 if(op==='buyerKey')return json({key:publicPart(await keys(env.DB))})
 if(op!=='buyerOn'||!provider(endpoint))return fail(422)
 const session=await digest(cookie(req,'__Host-shop'))
 await env.DB.prepare('INSERT OR REPLACE INTO customer_alerts(session_digest,endpoint) VALUES(?,?)').bind(session,endpoint).run()
 return json({ok:true})
}
async function notifyBuyer(env,origin,ref){
 const devices=await env.DB.prepare(`SELECT a.endpoint FROM shop_orders o
  JOIN shop_sessions s ON o.buyer='g:'||s.subject
  JOIN customer_alerts a ON s.digest=a.session_digest
  WHERE o.ref=? AND s.expires>? ORDER BY s.expires DESC LIMIT 10`).bind(ref,Date.now()).all()
 await Promise.allSettled(devices.results.map(row=>notify(env.DB,row.endpoint,origin)))
}

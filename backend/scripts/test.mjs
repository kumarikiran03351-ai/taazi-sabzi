import {env} from './mock.mjs'
import assert from 'node:assert/strict'
import worker from '../dist/server/index.js'
const origin='https://example.test'
const q=Array(16).fill(0)
const send=(input,override={})=>worker.fetch(new Request(origin+'/api/quote',{method:'POST',headers:{origin,'content-type':'application/json',...override},body:JSON.stringify(input)}),env)
for(let bad of [q,[],null,{},[1],{rate:1},...[-1,1.2,'2',null,100,true].map(x=>[x,...q.slice(1)])])assert.equal((await send(bad)).status,422)
q[0]=2;q[12]=1
assert.equal((await send(q,{origin:'https://other.example'})).status,403)
assert.equal((await send(q,{'content-type':'text/plain'})).status,415)
assert.equal((await send('x'.repeat(513))).status,413)
const quote=await (await send(q)).json()
assert.equal(quote.total,70);assert.equal(quote.rows.length,2)
for(const path of ['/','/app.js','/ride.svg','/mobile.css','/veg.webp','/qr.png','/api/quote','/unknown']){
 const res=await worker.fetch(new Request(origin+path))
 assert.equal(res.status,path==='/unknown'?404:path==='/api/quote'?405:200)
 assert.ok(res.headers.get('content-security-policy').includes("frame-ancestors 'none'"))
}
console.log('Passed quote, request validation, assets and headers')
const auth={'oai-authenticated-user-id':'local','oai-authenticated-user-email':'test@example.test'}
env.SHOP_OWNER_EMAIL=auth['oai-authenticated-user-email']
const values=Array.from({length:16},()=>[32,true])
const admin=(revision,headers=auth)=>worker.fetch(new Request(origin+'/api/admin',{method:'POST',headers:{origin,'content-type':'application/json',...headers},body:JSON.stringify({revision,values})}),env)
assert.equal((await admin(0,{})).status,403)
assert.equal((await admin(0,{...auth,'oai-authenticated-user-email':'other@example.test'})).status,403)
assert.equal((await admin(0,{...auth,origin:'https://other.test'})).status,403)
values[0][0]=0
assert.equal((await admin(0)).status,422)
values[0]=[22,false]
assert.equal((await admin(0)).status,200)
assert.equal((await admin(0)).status,409)
assert.equal((await send(q)).status,409)
values[0][1]=true
assert.equal((await admin(1)).status,200)
assert.equal((await (await send(q)).json()).total,76)
assert.equal((await (await worker.fetch(new Request(origin+'/api/catalog'),env)).json()).items[0].rate,22)
assert.ok((await (await worker.fetch(new Request(origin+'/admin',{headers:auth}),env)).text()).includes('id="save"'))
assert.ok(!(await (await worker.fetch(new Request(origin+'/admin.html'),env)).text()).includes('id="save"'))
console.log('Verified permissions, rate edits, conflicts, out-of-stock rejection and restock')
const get=async(path,headers={})=>worker.fetch(new Request(origin+path,{headers}),env)
const post=async(path,headers,data)=>worker.fetch(new Request(origin+path,{method:'POST',headers:{origin,'content-type':'application/json',...headers},body:JSON.stringify(data)}),env)
const guest={cookie:(await get('/api/me')).headers.get('set-cookie').split(';')[0]}
const input={key:crypto.randomUUID(),q,near:true,revision:2}
const first=await (await post('/api/orders',guest,input)).json()
assert.equal(first.total,76)
assert.equal((await (await post('/api/orders',guest,input)).json()).ref,first.ref)
assert.equal((await (await get('/api/history',guest)).json()).length,1)
assert.equal((await (await get('/api/history')).json()).length,0)
assert.equal((await get('/api/history?all=1',guest)).status,403)
const status={ref:first.ref,state:1,previous:0}
assert.equal((await post('/api/status',guest,status)).status,403)
assert.equal((await post('/api/status',auth,status)).status,200)
assert.equal((await (await get('/api/history',guest)).json())[0].state,1)
env.GOOGLE_CLIENT_ID='test'
assert.equal((await get('/api/history?all=1',auth)).status,403)
assert.equal((await post('/api/google',guest,{credential:'bad'})).status,403)
console.log('Order creation, duplicate request, isolation, access control and status tests passed')
delete env.GOOGLE_CLIENT_ID
env.SHOP_PRIMARY_EMAIL='boss@gmail.com'
const lead={...auth,'oai-authenticated-user-email':env.SHOP_PRIMARY_EMAIL}
const member={...auth,'oai-authenticated-user-email':'assistant@gmail.com'}
const change=(op,email,headers=lead)=>post('/api/team',headers,{op,email})
assert.equal((await get('/api/team',guest)).status,403)
assert.equal((await change('add','assistant@gmail.com')).status,200)
assert.equal((await get('/api/history?all=1',member)).status,200)
assert.equal((await change('add','assistant@gmail.com')).status,409)
assert.equal((await change('remove','boss@gmail.com')).status,409)
assert.equal((await change('add','test@bad.com')).status,422)
assert.equal((await change('add','b@gmail.com',member)).status,403)
assert.equal((await get('/api/team',member)).status,403)
assert.equal((await change('remove','assistant@gmail.com')).status,200)
assert.equal((await get('/api/history?all=1',member)).status,403)
env.GOOGLE_CLIENT_ID='test'
const token=crypto.randomUUID()
const hash=btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token)))))
await env.DB.prepare('INSERT INTO shop_sessions VALUES (?,?,?,?)').bind(hash,'test-user',env.SHOP_PRIMARY_EMAIL,Date.now()+60000).run()
assert.equal((await get('/api/team',auth)).status,403)
assert.equal((await get('/api/team',{cookie:'__Host-shop='+token})).status,200)
console.log('Team permission and revocation tests passed')
for(const file of ['/','/app.js','/orders.js','/orders']){
 const text=await (await get(file)).text()
 assert.doesNotMatch(text,/टेस्ट|सैंपल|उदाहरण|wa\.me\/918808461046/)
 if(file!='/orders')assert.match(text,/wa\.me\/919236537415/)
}
console.log('Live copy and WhatsApp links passed')
delete env.GOOGLE_CLIENT_ID
const advance=(previous,state)=>post('/api/status',auth,{ref:first.ref,previous,state})
assert.equal((await advance(1,2)).status,422)
for(const [before,after] of [[1,4],[4,5],[5,2]]){
 assert.equal((await advance(before,after)).status,200)
 assert.equal((await advance(before,after)).status,409)
 assert.equal((await (await get('/api/history',guest)).json())[0].state,after)
}
assert.equal((await advance(2,3)).status,422)
assert.deepEqual(await (await get('/api/history?all&active',auth)).json(),[])
assert.equal((await get('/alerts.js')).status,200)
const alerts=(op,h=auth,endpoint='https://fcm.googleapis.com/fcm/send/mock')=>post('/api/alerts',h,{op,endpoint})
assert.equal((await alerts('key',guest)).status,403)
assert.equal((await alerts('on',auth,'https://example.test')).status,422)
const pub=await (await alerts('key')).json()
assert.equal(pub.key.length,87)
const original=globalThis.fetch
let count=0
globalThis.fetch=async(u,opt)=>{
 assert.equal(opt.body.byteLength,0)
 assert.ok(opt.headers.Authorization.endsWith('k='+pub.key))
 count++
 return new Response('',{status:201})
}
assert.equal((await alerts('on')).status,200)
assert.equal((await (await alerts('check')).json()).enabled,true)
const tasks=[]
const order2={...input,key:crypto.randomUUID()}
const place=()=>worker.fetch(new Request(origin+'/api/orders',{method:'POST',headers:{origin,'content-type':'application/json',...guest},body:JSON.stringify(order2)}),env,{waitUntil:p=>tasks.push(p)})
const saved=await (await place()).json()
await place()
await Promise.all(tasks)
assert.equal(count,2)
assert.equal((await (await get('/api/history?all&active',auth)).json())[0].ref,saved.ref)
assert.equal((await post('/api/status',auth,{ref:saved.ref,previous:0,state:3})).status,200)
assert.equal((await alerts('off')).status,200)
assert.equal((await (await alerts('check')).json()).enabled,false)
globalThis.fetch=original
console.log('Order progression, stale updates, cancellation, alert permissions, mock push and deduplication passed')
env.GOOGLE_CLIENT_ID='test-client'
env.SUPABASE_URL='https://auth.example.test'
env.SUPABASE_PUBLISHABLE_KEY='test-public'
const signIn=async(email,sub,h={})=>{
 const challenge=await get('/api/me?login=1',h)
 const {nonce}=await challenge.json()
 const raw=challenge.headers.getSetCookie().find(x=>x.startsWith('__Host-google=')).split(';')[0]
 const header={cookie:[h.cookie,raw].filter(Boolean).join('; ')}
 const claims={email,sub,aud:env.GOOGLE_CLIENT_ID,email_verified:true,nonce,iss:'https://accounts.google.com'}
 const credential='a.'+Buffer.from(JSON.stringify(claims)).toString('base64url')+'.x'
 assert.equal((await post('/api/google',{}, {credential})).status,403)
 globalThis.fetch=async()=>new Response('{}',{status:400})
 assert.equal((await post('/api/google',header,{credential})).status,403)
 globalThis.fetch=async(url,options)=>{
  assert.equal(url,env.SUPABASE_URL+'/auth/v1/token?grant_type=id_token')
  assert.equal(JSON.parse(options.body).nonce,raw.split('=')[1])
  return Response.json({access_token:'mock',user:{email,id:'user-'+sub,email_confirmed_at:'now',identities:[{provider:'google',id:sub}]}})
 }
 const result=await post('/api/google',header,{credential})
 globalThis.fetch=original
 assert.equal(result.status,200)
 return {cookie:result.headers.getSetCookie()[0].split(';')[0]}
}
const firstTab=await get('/api/me?login=1')
const secondTab=await get('/api/me?login=1',{cookie:firstTab.headers.getSetCookie().map(x=>x.split(';')[0]).join('; ')})
assert.equal((await firstTab.json()).nonce,(await secondTab.json()).nonce)
const shopper=await signIn('buyer@example.test','1',guest)
assert.equal((await (await get('/api/history',shopper)).json()).length,2)
assert.equal((await (await get('/api/history',guest)).json()).length,0)
assert.equal((await get('/api/history?all=1',shopper)).status,403)
assert.equal((await get('/admin',shopper)).status,302)
const boss=await signIn(env.SHOP_PRIMARY_EMAIL,'2')
assert.equal((await get('/api/history?all=1',boss)).status,200)
assert.equal((await get('/api/team',boss)).status,200)
assert.equal((await get('/admin',boss)).status,200)
assert.equal((await post('/api/signout',boss,{})).status,200)
assert.equal((await get('/api/team',boss)).status,403)
console.log('Mock Google ID-token exchange, guest history, account isolation, admin access and logout passed')

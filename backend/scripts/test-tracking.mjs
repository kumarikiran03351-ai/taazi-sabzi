import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
const load=f=>import(pathToFileURL(process.cwd()+'/'+f))
const {env}=await load('scripts/mock.mjs')
const {default:worker}=await load('dist/server/index.js')
Object.assign(env,{GOOGLE_CLIENT_ID:'mock',SUPABASE_PUBLISHABLE_KEY:'mock',SUPABASE_URL:'https://example.invalid'})
let cookies={},uid='a'
globalThis.fetch=async()=>Response.json({access_token:'stub',user:{id:uid,email:uid+'@example.com',email_confirmed_at:1,phone:uid==='a'?'+911234567890':'',phone_confirmed_at:uid==='a'?1:null,identities:[{provider:'google',id:uid}]}})
async function req(route,data,status=200){
 const origin='https://test.invalid'
 const r=await worker.fetch(new Request(origin+'/api/'+route,{method:data?'POST':'GET',body:JSON.stringify(data),headers:{origin,'content-type':'application/json',cookie:Object.values(cookies).join('; ')}}),env)
 assert.equal(r.status,status,route)
 for(const c of r.headers.getSetCookie())cookies[c.split('=')[0]]=c.split(';')[0]
 return r.json()
}
async function login(){
 const {nonce}=await req('me?login=1')
 const claims={nonce,aud:'mock',sub:uid,email:uid+'@example.com',email_verified:true,iss:'accounts.google.com',name:'Test '+uid}
 await req('google',{credential:'x.'+Buffer.from(JSON.stringify(claims)).toString('base64url')+'.x'})
 return (await req('me')).profile
}
await login()
const q=Array(16).fill(0);q[0]=2
const {revision}=await req('catalog')
const cart={key:crypto.randomUUID(),q,revision}
await req('orders',{...cart,customer:{name:'अनु',phone:'not numeric'}},422)
const customer={name:'अनु',phone:'9123456780'}
const order=await req('orders',{...cart,customer})

assert.equal((await req('me')).profile.phone,customer.phone)
const original=await req('history?ref='+order.ref)
assert.equal(original.phone,customer.phone)
assert.equal(original.state,0)
const other={name:'Anu',phone:'9876543210'}
await req('orders',{...cart,revision:888,key:crypto.randomUUID(),customer:other},409)
assert.equal((await req('me')).profile.phone,customer.phone)
const next=await req('orders',{...cart,key:crypto.randomUUID(),customer:other})
assert.equal((await req('me')).profile.phone,other.phone)
assert.equal((await req('history?ref='+order.ref)).phone,customer.phone)
assert.equal((await req('orders',{...cart,customer})).ref,order.ref)
assert.equal((await req('me')).profile.phone,other.phone)
assert.equal((await req('history?active=1'))[0].ref,next.ref)
await req('signout',{})
uid='other'
await login()
await req('history?ref='+order.ref,undefined,404)
await req('history?ref=bad',undefined,400)
assert.equal((await req('history?active=1')).length,0)
await req('signout',{})
uid='admin'
env.SHOP_PRIMARY_EMAIL='admin@example.com'
await login()
await req('history?ref='+order.ref,undefined,404)
await req('status',{ref:next.ref,previous:0,state:3})
for (const [previous,state] of [[0,1],[1,4],[4,5],[5,2]])await req('status',{ref:order.ref,previous,state})
await req('signout',{})
uid='a'
assert.equal((await login()).phone,other.phone)
assert.equal((await req('history?active=1')).length,0)
assert.equal((await req('history?ref='+order.ref)).state,2)
assert.equal((await req('history?ref='+next.ref)).state,3)
console.log('PASS contact edit, retry, account isolation, active orders, completion and cancellation')

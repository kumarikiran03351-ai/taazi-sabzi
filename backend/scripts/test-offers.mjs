// Run from backend after npm run build. Uses only the in-memory store.
import assert from 'node:assert/strict'
import {env} from './mock.mjs'
import worker from '../dist/server/index.js'
const origin='https://shop.invalid'
let cookie=''
async function request(route,data,status=200){
 const response=await worker.fetch(new Request(origin+'/api/'+route,{
  method:data?'POST':'GET',headers:{origin,cookie,'Content-Type':'application/json'},body:JSON.stringify(data)
 }),env)
 assert.equal(response.status,status,route)
 if(response.headers.has('set-cookie'))cookie=response.headers.get('set-cookie').split(';')[0]
 return response.json()
}
await request('me')
const {items}=await request('catalog')
const values=items.map(p=>[p.rate,true])
const q=items.map((_,i)=>Number(i===0))
for(const [subtotal,deliveryFee,freeSamosas] of [[25,15,0],[78,15,0],[79,0,0],[199,0,0],[200,0,2],[400,0,2]]){
 values[0][0]=subtotal
 env.DB.prepare('INSERT OR REPLACE INTO inventory(id,revision,payload) VALUES(1,?,?)').bind(subtotal,JSON.stringify(values)).run()
 const quote=await request('quote',q)
 const total=subtotal+deliveryFee
 const input={key:crypto.randomUUID(),q,revision:subtotal,expectedTotal:total,deliveryFee:0,freeSamosas:99}
 await request('orders',{...input,expectedTotal:total-1},409)
 const order=await request('orders',input)
 assert.equal((await request('orders',input)).ref,order.ref)
 for(const row of [quote,order,(await request('history'))[0].detail]){
  assert.deepEqual([row.subtotal,row.deliveryFee,row.total,row.freeSamosas],[subtotal,deliveryFee,total,freeSamosas])
 }
 console.log('PASS',subtotal,deliveryFee,total,freeSamosas)
}
assert.equal((await request('history')).length,6)

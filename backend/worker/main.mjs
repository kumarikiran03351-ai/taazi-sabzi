const policy={
 'Content-Security-Policy':"default-src 'none'; font-src 'self'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
 'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY',
 'Permissions-Policy':'camera=(), microphone=(), geolocation=(), payment=()',
 'Cross-Origin-Resource-Policy':'same-origin','Cache-Control':'no-store',
 'X-Robots-Tag':'noindex, nofollow'
}
const json=(data,status=200)=>Response.json(data,{status,headers:policy})
const fail=status=>json({error:status},status)
const offers={freeAt:79,fee:15,giftAt:200}
function shopVpa(env){
 const id=(env.SHOP_UPI_ID||'').trim()
 return /^[a-z0-9][a-z0-9._-]{1,127}@[a-z0-9][a-z0-9.-]{1,63}$/i.test(id)?id:''
}
function priceOrder(rows){
 const subtotal=rows.reduce((sum,row)=>sum+row.amount,0)
 const deliveryFee=subtotal<offers.freeAt?offers.fee:0
 return {subtotal,deliveryFee,total:subtotal+deliveryFee,freeSamosas:subtotal>=offers.giftAt?2:0}
}
async function catalog(env){
 const row=await env.DB.prepare('SELECT revision,payload FROM inventory WHERE id=1').first()
 const values=row?JSON.parse(row.payload):products.map(p=>[p[2],true])
 return {offers,revision:row?.revision||0,items:products.map(([name,unit],i)=>({name,unit,rate:values[i][0],stock:values[i][1]}))}
}
function owner(req,env){
 const email=req.headers.get('oai-authenticated-user-email')
 return Boolean(env.SHOP_OWNER_EMAIL&&req.headers.get('oai-authenticated-user-id')&&email&&email.toLowerCase()===env.SHOP_OWNER_EMAIL.toLowerCase())
}
async function update(env,input){
 const {revision,values}=input||{}
 if(!Number.isSafeInteger(revision)||revision<0||!Array.isArray(values)||values.length!==products.length||
 !values.every(a=>Array.isArray(a)&&a.length===2&&Number.isInteger(a[0])&&a[0]>=1&&a[0]<=9999&&typeof a[1]==='boolean'))return fail(422)
 const payload=JSON.stringify(values)
 const stmt=revision===0?env.DB.prepare('INSERT OR IGNORE INTO inventory(id,revision,payload) VALUES(1,1,?)').bind(payload):
 env.DB.prepare('UPDATE inventory SET revision=revision+1,payload=? WHERE id=1 AND revision=?').bind(payload,revision)
 const result=await stmt.run()
 return result.meta.changes===1?json({revision:revision+1}):fail(409)
}
async function quote(req,url,env,admin=false){
 if(req.method!=='POST')return fail(405)
 if(req.headers.get('Origin')!==url.origin||!['same-origin',null].includes(req.headers.get('Sec-Fetch-Site')))return fail(403)
 if(req.headers.get('content-type')?.split(';')[0]!=='application/json')return fail(415)
 if(+req.headers.get('content-length')>512)return fail(413)
 if(!req.body)return fail(400)
 const reader=req.body.getReader()
 let raw=''
 while(true){
  const {value,done}=await reader.read()
  if(done)break
  if(raw.length+value.length>512){reader.cancel();return fail(413)}
  raw+=new TextDecoder().decode(value)
 }
 let quantities
 try{quantities=JSON.parse(raw)}catch{return fail(400)}
 if(admin)return update(env,quantities)
 if(!Array.isArray(quantities)||quantities.length!==products.length||!quantities.some(Boolean)||!quantities.every(n=>Number.isInteger(n)&&n>=0&&n<=99))return fail(422)
 const current=await catalog(env)
 if(current.items.some((p,i)=>quantities[i]&&!p.stock))return json(current,409)
 const rows=current.items.flatMap(({name,unit,rate},i)=>quantities[i]?[{name,unit,rate,qty:quantities[i],amount:rate*quantities[i]}]:[])
 return json({rows,...priceOrder(rows),upiEnabled:!!shopVpa(env),ref:crypto.randomUUID().slice(0,8).toUpperCase()})
}
export default {async fetch(req,env={},ctx){
 const url=new URL(req.url)
 const admin=url.pathname==='/api/admin'
 const isPanel=['/admin','/admin/','/admin.html'].includes(url.pathname)
 let user=null,manager=false
 if(admin||isPanel||['/api/team','/api/me','/api/history','/api/signout','/api/google','/api/orders','/api/status','/api/alerts','/api/profile'].includes(url.pathname)){
  try{
   user=await account(req,env)
   if(admin||isPanel)manager=await isManager(req,env,user)
   if(!admin&&!isPanel)return await shop(req,url,env,user,ctx)
  }catch{return fail(503)}
 }
 if(admin&&!manager)return fail(403)
 try{
  if(admin||url.pathname==='/api/quote')return await quote(req,url,env,admin)
  if(url.pathname==='/api/catalog'&&req.method==='GET')return json(await catalog(env))
 }catch{return fail(503)}
 if(!['HEAD','GET'].includes(req.method))return fail(405)
 if(['/admin','/admin/','/admin.html'].includes(url.pathname)){
   if(!manager){
    if(env.GOOGLE_CLIENT_ID)return Response.redirect(url.origin+'/orders?manage=1',302)
    const signed=req.headers.has('oai-authenticated-user-id')
    const action=signed?'/signout-with-chatgpt?return_to=%2Fadmin':'/signin-with-chatgpt?return_to=%2Fadmin'
    return new Response('<!doctype html><html lang="hi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/admin.css"><main class="login"><span>ताज़ी सब्ज़ियाँ</span><h1>दुकान प्रबंधन</h1><p>'+(signed?'इस खाते को अनुमति नहीं है।':'दुकान के मालिक वाले ChatGPT खाते से लॉग इन करें।')+'</p><a class="primary" target="_top" href="'+action+'">'+(signed?'खाता बदलें':'ChatGPT से लॉग इन करें')+'</a><a href="/">दुकान पर वापस जाएँ</a></main>',{status:signed?403:200,headers:{...policy,'Content-Type':'text/html; charset=utf-8'}})
   }
   url.pathname='/admin.html'
 }
 if(url.pathname==='/orders')url.pathname='/orders.html'
 const path=url.pathname==='/'?'/index.html':url.pathname
 const asset=assets[path]
 if(!asset)return fail(404)
 const [type,encoded]=asset
 const headers={...policy,'Content-Type':type}
 if(['/orders.html','/index.html'].includes(path)&&env.GOOGLE_CLIENT_ID){
  headers['Content-Security-Policy']="default-src 'none'; font-src 'self'; script-src 'self' https://accounts.google.com/gsi/client; frame-src https://accounts.google.com/gsi/; connect-src 'self' https://accounts.google.com/gsi/; style-src 'self' https://accounts.google.com/gsi/style; img-src 'self' https://*.googleusercontent.com; base-uri 'none'; frame-ancestors 'none'"
  headers['Referrer-Policy']='strict-origin-when-cross-origin'
  headers['Cross-Origin-Opener-Policy']='same-origin-allow-popups'
 }
 if(type.startsWith('image/'))headers['Cache-Control']='public, max-age=3600'
 return new Response(req.method==='HEAD'?null:Uint8Array.from(atob(encoded),c=>c.charCodeAt(0)),{headers})
}}

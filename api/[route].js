const origin='https://taazi-sabzi-kalyanpur.botanicalfeast.chatgpt.site'
const methods=new Map([['catalog','GET'],['quote','POST'],['orders','POST'],['history','GET'],['me','GET']])
export default async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store')
 const fail=status=>res.status(status).json({error:status})
 try{
  const url=new URL(req.url,'https://localhost')
  const key=url.pathname.slice(5)
  if(!methods.has(key))return fail(404)
  if(methods.get(key)!==req.method)return fail(405)
  const headers={Accept:'application/json'}
  const session=req.headers.cookie?.match(/(?:^|;\s*)__Host-guest=([a-f0-9-]{72})(?:;|$)/)
  if(session)headers.Cookie='__Host-guest='+session[1]
  const target=new URL('/api/'+key,origin)
  if(key==='history'){
   const before=url.searchParams.get('before')
   if(before&&/^\d{1,16}$/.test(before))target.searchParams.set('before',before)
  }
  const options={method:req.method,headers,redirect:'error',signal:AbortSignal.timeout(8500)}
  if(req.method==='POST'){
   if(req.headers.origin!=='https://'+req.headers.host||!['same-origin',undefined].includes(req.headers['sec-fetch-site']))return fail(403)
   if(req.headers['content-type']?.split(';')[0]!=='application/json')return fail(415)
   if(!req.body||typeof req.body!=='object')return fail(400)
   options.body=JSON.stringify(req.body)
   if(options.body.length>1024)return fail(413)
   headers.Origin=origin
   headers['Content-Type']='application/json'
  }
  const r=await fetch(target,options)
  if(!r.headers.get('content-type')?.includes('application/json'))return fail(502)
  let result=await r.json()
  if(key==='me'&&r.ok){
   const value=r.headers.getSetCookie().find(v=>v.startsWith('__Host-guest='))?.match(/^__Host-guest=([a-f0-9-]{72});/)
   if(value)res.setHeader('Set-Cookie','__Host-guest='+value[1]+'; Path=/; Max-Age=15552000; HttpOnly; SameSite=Lax; Secure')
   if(!value&&!session)return fail(502)
   result={admin:false,lead:false,signed:false,google:'',email:''}
  }
  return res.status(r.status).json(result)
 }catch{return fail(502)}
}

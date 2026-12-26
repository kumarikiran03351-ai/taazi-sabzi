const origin='https://taazi-sabzi-kalyanpur.botanicalfeast.chatgpt.site'
const read=new Set(['catalog','me','history','team','panel'])
const write=new Set(['orders','quote','google','signout','team','admin','status','alerts','profile'])
export default async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store')
 const fail=status=>res.status(status).json({error:status})
 try{
  const url=new URL(req.url,'https://localhost')
  const key=url.pathname==='/admin'?'panel':url.pathname.slice(5)
  if(req.method==='GET'?!read.has(key):req.method!=='POST'||!write.has(key))return fail(404)
  const headers={Accept:key==='panel'?'text/html':'application/json'}
  const cookies=(req.headers.cookie||'').split(/;\s*/).filter(v=>/^__Host-(guest|shop|google)=[a-f0-9-]{72}$/.test(v))
  if(cookies.length)headers.Cookie=cookies.join('; ')
  const target=new URL(key==='panel'?'/admin':'/api/'+key,origin)
  if(key==='me'&&url.searchParams.has('login'))target.searchParams.set('login','1')
  if(key==='history'){
   const ref=url.searchParams.get('ref')
   if(ref!==null){
    if(!/^[A-F0-9]{12}$/.test(ref))return fail(400)
    target.searchParams.set('ref',ref)
   }
   const before=url.searchParams.get('before')
   if(before&&/^\d{1,16}$/.test(before))target.searchParams.set('before',before)
   for(const name of ['all','active'])if(url.searchParams.has(name))target.searchParams.set(name,'1')
  }
  const options={method:req.method,headers,redirect:'manual',signal:AbortSignal.timeout(12000)}
  if(req.method==='POST'){
   if(req.headers.origin!=='https://'+req.headers.host||!['same-origin',undefined].includes(req.headers['sec-fetch-site']))return fail(403)
   if(req.headers['content-type']?.split(';')[0]!=='application/json')return fail(415)
   if(!req.body||typeof req.body!=='object')return fail(400)
   options.body=JSON.stringify(req.body)
   if(options.body.length>(key==='google'?8192:key==='alerts'?2048:1024))return fail(413)
   headers.Origin=origin
   headers['Content-Type']='application/json'
  }
  const r=await fetch(target,options)
  if(key==='panel'){
   if(r.status===302||r.status===403)return res.redirect(302,'/orders?manage=1')
   if(!r.ok||!r.headers.get('content-type')?.includes('text/html'))return fail(502)
   res.setHeader('Content-Type','text/html; charset=utf-8')
   return res.status(200).send(await r.text())
  }
  if(!r.headers.get('content-type')?.includes('application/json'))return fail(502)
  const set=r.headers.getSetCookie().filter(s=>/^__Host-(guest|shop|google)=/.test(s))
  if(set.length)res.setHeader('Set-Cookie',set.length===1?set[0]:set)
  return res.status(r.status).json(await r.json())
 }catch{return fail(502)}
}

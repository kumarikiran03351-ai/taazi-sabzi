import {env} from './mock.mjs'
import {createServer} from 'node:http'
import worker from '../dist/server/index.js'
const arg=(key,defaultValue)=>process.argv.includes(key)?process.argv[process.argv.indexOf(key)+1]:defaultValue
createServer(async (req,res)=>{
 try{
 const init={method:req.method,headers:req.headers}
 if(req.method==='POST')Object.assign(init,{body:req,duplex:'half'})
 const r=await worker.fetch(new Request('http://'+req.headers.host+req.url,init),env)
 res.writeHead(r.status,Object.fromEntries(r.headers))
 res.end(Buffer.from(await r.arrayBuffer()))
 }catch{res.writeHead(500);res.end()}
}).listen(+arg('--port',process.env.PORT||4173),arg('--host','127.0.0.1'))

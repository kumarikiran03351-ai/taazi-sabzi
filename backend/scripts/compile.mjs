import {readFileSync as read,writeFileSync} from 'node:fs'
const assets={}
for(const [file,type] of Object.entries({'eczar-bold.woff':'font/woff','eczar-license.txt':'text/plain; charset=utf-8','radhe.webp':'image/webp','basket.webp':'image/webp','language.js':'text/javascript; charset=utf-8','entrance.js':'text/javascript; charset=utf-8','alerts.js':'text/javascript; charset=utf-8','orders.html':'text/html; charset=utf-8','orders.js':'text/javascript; charset=utf-8','admin.html':'text/html; charset=utf-8','admin.js':'text/javascript; charset=utf-8','admin.css':'text/css','index.html':'text/html; charset=utf-8','app.js':'text/javascript; charset=utf-8','mobile.css':'text/css','ride.svg':'image/svg+xml','veg.webp':'image/webp','qr.png':'image/png'})){
 assets['/'+file]=[type,file==='app.js'?Buffer.from(read('web/app.js','utf8').replace('/*CATALOG*/[]',read('products.json','utf8'))).toString('base64'):read('web/'+file,'base64')]
}
writeFileSync('worker/index.js','const assets='+JSON.stringify(assets)+';\nconst products='+read('products.json','utf8')+';\n'+read('worker/accounts.mjs','utf8')+'\n'+read('worker/alerts.mjs','utf8')+'\n'+read('worker/main.mjs','utf8'))

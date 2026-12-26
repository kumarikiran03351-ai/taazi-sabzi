const customer=new URL(self.registration.scope).pathname==='/customer-alerts/'
self.addEventListener('push',event=>event.waitUntil((async()=>{
 let english=false
 if(customer){
  try{
   const me=await (await fetch('/api/me',{cache:'no-store'})).json()
   if(!me.signed)return
   english=me.language==='en'
  }catch{}
 }
 await self.registration.showNotification(english?'Shri Radhe Greens':'श्री राधे ग्रीन्स • ऑर्डर अलर्ट',{
  body:customer?(english?'Your order has been updated. Tap to check.':'आपका ऑर्डर अपडेट हुआ है। स्थिति देखने के लिए दबाएँ।'):'नए ऑर्डर देखने के लिए यहाँ दबाएँ।',
  vibrate:[200,100,200],icon:'/radhe.webp',badge:'/ride.svg'
 })
})()))
self.addEventListener('notificationclick',event=>{
 event.notification.close()
 event.waitUntil((async()=>{
  const url=new URL(customer?'/orders':'/orders?all=1',self.location.origin).href
  for(const tab of await clients.matchAll({type:'window',includeUncontrolled:true}))if(tab.url===url)return tab.focus()
  return clients.openWindow(url)
 })())
})

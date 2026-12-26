self.addEventListener('push',event=>event.waitUntil(self.registration.showNotification('श्री राधे ग्रीन्स • ऑर्डर अलर्ट',{
 body:'नए ऑर्डर देखने के लिए यहाँ दबाएँ।',vibrate:[200,100,200],badge:'/ride.svg'
})))
self.addEventListener('notificationclick',event=>{
 event.notification.close()
 event.waitUntil((async()=>{
  const url=new URL('/orders?all=1',self.location.origin).href
  for(const tab of await clients.matchAll({type:'window',includeUncontrolled:true}))if(tab.url===url)return tab.focus()
  return clients.openWindow(url)
 })())
})

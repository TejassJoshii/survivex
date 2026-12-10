import {readdirSync,readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
const list=dir=>readdirSync(dir,{withFileTypes:true}).flatMap(f=>f.isDirectory()?list(dir+'/'+f.name):[dir+'/'+f.name])
const files=list('dist').filter(p=>!p.endsWith('/sw.js')).sort()
const hash=createHash('sha256');for(const f of files)hash.update(readFileSync(f))
const cache='aegis-ui-'+hash.digest('hex').slice(0,14)
const urls=files.map(p=>p.slice(4))
writeFileSync('dist/sw.js',`const CACHE=${JSON.stringify(cache)},FILES=${JSON.stringify(urls)};
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(FILES)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('aegis-ui-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{const url=new URL(event.request.url);if(event.request.method!=='GET'||url.origin!==self.location.origin)return;
if(event.request.mode==='navigate'){event.respondWith(caches.open(CACHE).then(cache=>cache.match('/index.html')).then(hit=>hit||fetch(event.request)));return}
if(FILES.includes(url.pathname))event.respondWith(caches.open(CACHE).then(c=>c.match(url.pathname)).then(hit=>hit||fetch(event.request)))});
self.addEventListener('notificationclick',event=>{event.notification.close();event.waitUntil(clients.openWindow('/citizen'))});`)
console.log('Precached '+urls.length+' public application assets in '+cache)
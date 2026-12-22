'use strict';
// Only the C7c test page and its public static assets. No API response or business data caching.
const CACHE='samuwan-c7a-static-v102',base=new URL('./',self.location.href);
const paths=['index.html','offline.css?v=102','offline.js?v=102','../register/register-config.js'].map(x=>new URL(x,base).href);
self.addEventListener('install',e=>e.waitUntil((async()=>{const c=await caches.open(CACHE);await c.addAll(paths.map(x=>new Request(x,{cache:'reload',credentials:'omit'})));await self.skipWaiting()})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const k of await caches.keys())if(k.startsWith('samuwan-c7a-static-')&&k!==CACHE)await caches.delete(k);await self.clients.claim()})()));
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==base.origin)return;
 const page=e.request.mode==='navigate'&&(u.pathname===base.pathname||u.pathname===new URL('index.html',base).pathname);
 if(page){e.respondWith((async()=>{const c=await caches.open(CACHE);try{return await fetch(e.request)}catch(_){return await c.match(paths[0])||Response.error()}})());return}
 if(paths.includes(u.href)&&u.href!==paths[0])e.respondWith((async()=>{const c=await caches.open(CACHE);try{return await fetch(e.request)}catch(_){return await c.match(u.href)||Response.error()}})());
});

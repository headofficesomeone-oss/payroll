'use strict';
// Render a public link only. No authentication, API, local storage or tracking.
(() => {
  const raw=window.REGISTER_PUBLIC_CONFIG?.lineFriendUrl;
  if(typeof raw!=='string'||!raw||raw!==raw.trim())return;
  try {
    const url=new URL(raw);
    // Only known HTTPS LINE friend-add URL formats. No query/fragment or credentials.
    if(url.protocol!=='https:'||url.username||url.password||url.port||url.search||url.hash)return;
    const valid=(url.hostname==='lin.ee'&&/^\/[A-Za-z0-9_-]+\/?$/.test(url.pathname))
      ||(url.hostname==='line.me'&&/^\/R\/ti\/p\/(?:@|%40)?[A-Za-z0-9._-]+\/?$/.test(url.pathname));
    if(!valid)return;
    const link=document.getElementById('lineLink');
    link.href=url.href;
    link.hidden=false;
    document.getElementById('lineUnavailable').hidden=true;
  } catch (_) { /* Leave the link unavailable. */ }
})();

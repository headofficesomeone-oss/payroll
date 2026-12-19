'use strict';
window.C3A=Object.freeze({
  config(){
    const c=window.REGISTER_PUBLIC_CONFIG||{};
    return /^\d{6,20}$/.test(c.lineChannelId||'')&&/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(c.gasUrl||'')?c:null;
  },
  random(){return Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');},
  valid(value){return typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);}
});

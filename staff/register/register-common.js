'use strict';
window.C3A=Object.freeze({
  callback:'https://headofficesomeone-oss.github.io/payroll/staff/register/line-callback.html',
  transaction:'poodle-c3a-transaction-v300',
  config(){
    const c=window.REGISTER_PUBLIC_CONFIG||{};
    return /^\d{6,20}$/.test(c.lineChannelId||'')&&/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(c.gasUrl||'')?c:null;
  },
  encode(bytes){return btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');},
  random(){return this.encode(crypto.getRandomValues(new Uint8Array(32)));},
  valid(value){return typeof value==='string'&&/^[A-Za-z0-9_-]{43}$/.test(value);}
});

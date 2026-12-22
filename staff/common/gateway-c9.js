'use strict';
// C9 trial connector. Not a production authorization token or a real business API.
(()=>{
 const apps=Object.freeze(Object.fromEntries(Object.entries({PORTAL:['OPEN'],TRAINING:['VIEW','SUBMIT','ASSIGN','APPROVE','ISSUE'],KINTAI:['CLOCK','VIEW','EDIT','APPROVE'],ACTION:['SUBMIT','VIEW','EDIT','APPROVE'],SHIFT:['VIEW','MANAGE'],SERVICE_RECORD:['SUBMIT','VIEW','EDIT','REVIEW'],EXPENSE:['SUBMIT','VIEW','EDIT','APPROVE'],VEHICLE:['SUBMIT','VIEW','EDIT'],PAYROLL:['VIEW','EDIT','APPROVE','ISSUE'],MASTER:['VIEW','EDIT']}).map(([k,v])=>[k,Object.freeze(v)])));
 const gas=window.REGISTER_PUBLIC_CONFIG?.gasUrl,storage='samuwan_c5a_trial_display_v101';
 const bytes=s=>new TextEncoder().encode(s),hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join(''),random=()=>hex(crypto.getRandomValues(new Uint8Array(32)).buffer),valid=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x),staff=x=>typeof x==='string'&&/^TEST[0-9]{3,6}$/.test(x),b64=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
 const digest=async s=>hex(await crypto.subtle.digest('SHA-256',bytes(s)));
 function cached(){let v;try{v=JSON.parse(localStorage.getItem(storage))}catch(_){}if(!v||v.v!==1||v.gas!==gas||!valid(v.ref)||!valid(v.fp)||!staff(v.staffId)||!Number.isSafeInteger(v.expires)||Date.now()>=v.expires)throw Error('先に同じブラウザーで自動認証試験を実行してください。');return v}
 function getDisplay(){const v=cached();return Object.freeze({staffId:v.staffId,expires:v.expires})}
 function same(v){const x=cached();if(x.ref!==v.ref||x.fp!==v.fp||x.staffId!==v.staffId)throw Error('認証表示が変更されました。再照合してください。')}
 const read=()=>new Promise((resolve,reject)=>{const r=indexedDB.open('samuwan_c4b_device_register_v100',1);r.onupgradeneeded=()=>r.transaction.abort();r.onerror=r.onblocked=()=>reject(Error('端末鍵を読み込めません。'));r.onsuccess=()=>{const db=r.result;try{const t=db.transaction('trial_keys','readonly'),q=t.objectStore('trial_keys').get('current');t.oncomplete=()=>{db.close();resolve(q.result)};t.onerror=t.onabort=()=>{db.close();reject(Error('端末鍵を読み込めません。'))}}catch(e){db.close();reject(e)}}});
 async function request(op,data){
  if(!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(gas||''))throw Error('GAS接続設定を確認してください。');
  const rid=random(),ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),30000);
  try{const r=await fetch(gas,{method:'POST',body:new URLSearchParams({mode:'c6a_'+op+'_json',requestId:rid,...data}),mode:'cors',credentials:'omit',redirect:'follow',referrerPolicy:'no-referrer',signal:ctl.signal});
   if(!r.ok||!/^application\/json(?:\s*;|$)/i.test(r.headers.get('content-type')||''))throw Error('応答を確認できません。');
   const x=await r.json();if(!x||x.requestId!==rid||x.operation!==op||x.version!=='1.0.0')throw Error('応答を確認できません。');return x;
  }catch(e){throw Error('通信・応答を確認できません。再照合してください。')}finally{clearTimeout(timer)}
 }
 let busy=false;
 async function checkTrial({app,action,target}={}){
  if(busy)throw Error('照合中です。');
  if(typeof app!=='string'||!Object.prototype.hasOwnProperty.call(apps,app)||!apps[app].includes(action)||!staff(target))throw Error('試験対象を確認してください。');
  if(navigator.onLine===false)throw Error('オフラインです。業務接続試験には通信が必要です。');
  busy=true;
  try{
   const v=cached(),key=await read();
   if(!key||!key.privateKey||key.privateKey.extractable!==false||key.privateKey.type!=='private'||typeof key.n!=='string')throw Error('登録済み端末鍵を確認できません。');
   const fp=await digest('C4A_RSA2048_E65537:'+key.n);if(fp!==v.fp)throw Error('認証した端末鍵が一致しません。');
   const resource='DEMO-'+app+'-'+target,nonce=random(),business=JSON.stringify({op:'APP_TRIAL',resource,nonce});
   same(v);const p=await request('start',{modulus:key.n,ref:v.ref,app,action,target,business});
   if(p.code!=='CHALLENGE'||!valid(p.tx)||!valid(p.challenge)||p.fingerprint!==fp||!Number.isSafeInteger(p.expires)||p.expires<=Date.now())throw Error('照合開始できません。');
   same(v);
   const msg='C9_SIGN_V1|'+await digest(['C9_APP_PROOF_V1',p.tx,p.challenge,fp,v.ref,app,action,target,await digest(business)].join('|'));
   const r=await request('verify',{tx:p.tx,signature:b64(await crypto.subtle.sign('RSASSA-PKCS1-v1_5',key.privateKey,bytes(msg)))});
   same(v);
   if(r.code==='SESSION_DENIED')throw Error('現在の認証・端末登録状態では利用できません。自動認証を確認してください。');
   if(r.code==='APP_RESOURCE_DENIED'||r.code==='PERMISSION_DENIED'&&r.reason==='UNKNOWN_TARGET')return Object.freeze({allowed:false,reason:'RESOURCE_UNAVAILABLE',businessWrite:false});
   const allowed=r.code==='APP_TRIAL_OK',reasons=allowed?['EXPLICIT_ALLOW','DEV_TRIAL','TEMP_ALLOW']:['SELF_APPROVAL','EXPLICIT_DENY','OWN_SCOPE_ONLY','TEMP_EXPIRED','DEFAULT_DENY'];
   if(!['APP_TRIAL_OK','APP_TRIAL_DENIED'].includes(r.code)||r.staffId!==v.staffId||r.app!==app||r.action!==action||r.target!==target||r.resource!==resource||r.nonce!==nonce||r.businessWrite!==false||r.simulation!==(allowed?'SUCCESS':'BLOCKED')||!reasons.includes(r.reason)||!['DEVELOPMENT','PRODUCTION'].includes(r.mode))throw Error('照合結果を確認できません。');
   return Object.freeze({allowed,reason:r.reason,staffId:v.staffId,app,action,target,mode:r.mode,businessWrite:false});
  }finally{busy=false}
 }
 window.SamuwanGatewayC9=Object.freeze({apps,getDisplay,checkTrial});
})();

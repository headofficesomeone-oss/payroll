'use strict';
(()=>{
 const $=s=>document.getElementById(s),DB='samuwan_c4b_device_register_v100',STORE='trial_keys',ID='current';
 const ALGO={name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'};
 const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
 const random=()=>hex(crypto.getRandomValues(new Uint8Array(32)).buffer);
 const valid=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
 const bytes=s=>new TextEncoder().encode(s),hash=async s=>hex(await crypto.subtle.digest('SHA-256',bytes(s)));
 const fp=n=>hash('C4A_RSA2048_E65537:'+n);
 const signed=(key,s)=>crypto.subtle.sign('RSASSA-PKCS1-v1_5',key,bytes(s));
 const b64=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
 let current=null,token='',last=null,busy=false,sessionRef='',view=null,deviceFp='',expiryTimer=null;
 const CACHE='samuwan_c5a_trial_display_v101',TTL=300000;
 const cfg=()=>{const c=window.REGISTER_PUBLIC_CONFIG||{};return /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(c.gasUrl||'')?c.gasUrl:null};
 const msg=(t,bad=false)=>{$('status').textContent=t;$('status').className=bad?'bad':'ok'};
 const put=(id,t)=>{$(id).textContent=t};
 const buttons=()=>{for(const id of ['login','check','logout','replay','foreign'])$(id).disabled=busy||!current||!cfg()||(id==='replay'?!last:id!=='login'&&(!sessionRef||(id==='check'||id==='foreign')&&!view))};
 const labels={DEVICE_DENIED:'端末が未承認・解除済み、または職員利用条件を満たしていません。管理者へ連絡してください。',SESSION_EXPIRED:'セッションの有効期限が切れました。',SESSION_DENIED:'セッションは無効です。',CONFIG_DISABLED:'試験設定が無効です。',LIMIT:'試験の通信上限です。2分ほど待ってください。',BAD_SIGNATURE:'署名を拒否しました。',USED:'同じ署名の再使用を拒否しました。',EXPIRED:'通信確認の期限切れです。',DENIED:'認証条件を満たしていません。',SERVER_ERROR:'処理結果を確認できません。'};
 function dropCache(expected){try{if(expected){const raw=window.localStorage.getItem(CACHE);if(raw&&JSON.parse(raw).ref!==expected)return}window.localStorage.removeItem(CACHE)}catch(_){}}
 function clear(){const old=sessionRef;token='';sessionRef='';view=null;clearTimeout(expiryTimer);expiryTimer=null;dropCache(old);put('staff','—');put('device','—');put('until','—');put('verified','—')}
 function validView(v){return v&&v.v===1&&v.gas===cfg()&&v.fp===deviceFp&&valid(v.ref)&&/^TEST[0-9]{3,6}$/.test(v.staffId)&&
  typeof v.deviceName==='string'&&v.deviceName.length<=50&&typeof v.primary==='boolean'&&Number.isSafeInteger(v.expires)&&Number.isSafeInteger(v.verifiedAt)&&v.expires>v.verifiedAt&&v.expires-v.verifiedAt<=TTL+30000&&v.verifiedAt<=Date.now()+30000}
 const fmt=t=>new Date(t).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'});
 function display(v){put('staff',v.staffId);put('device',v.deviceName+' ／ '+(v.primary?'主端末':'追加端末'));put('until',fmt(v.expires));put('verified',fmt(v.verifiedAt))}
 function expire(){if(!view||Date.now()<view.expires)return false;dropCache(view.ref);msg('表示上の有効期限が切れました。必要な場合は自動認証してください。',true);return true}
 function schedule(){clearTimeout(expiryTimer);if(view)expiryTimer=setTimeout(()=>{if(!expire())schedule()},Math.max(1,view.expires-Date.now()))}
 function cacheView(){try{window.localStorage.setItem(CACHE,JSON.stringify(view))}catch(_){put('cacheNote','端末内の表示保存を利用できません。再読み込み時は自動認証します。')}}
 function restore(){try{const raw=window.localStorage.getItem(CACHE);if(!raw)return false;const v=JSON.parse(raw);
  if(!validView(v)||v.expires<=Date.now()){dropCache();return false}
  view=v;sessionRef=v.ref;display(v);put('elapsed','0 ms（GAS通信 0回）');msg('前回の認証結果を表示中（端末内保存・現在の状態は未照合）');schedule();return true
 }catch(_){dropCache();return false}}
 function resumeView(){if(busy||!view)return;if(expire())return;display(view);put('elapsed','0 ms（GAS通信 0回）');msg('前回の認証結果を表示中（端末内保存・現在の状態は未照合）')}

  function openDb(){return new Promise((res,rej)=>{
    const r=indexedDB.open(DB,1);
    r.onupgradeneeded=()=>{r.transaction.abort()};
    r.onsuccess=()=>res(r.result);r.onerror=()=>rej(Error('DB_OPEN'));r.onblocked=()=>rej(Error('DB_BLOCKED'));
  });}
  async function read(){
    const db=await openDb();
    try{return await new Promise((res,rej)=>{
      const t=db.transaction(STORE,'readonly'),r=t.objectStore(STORE).get(ID);
      t.oncomplete=()=>res(r.result||null);t.onabort=t.onerror=()=>rej(Error('DB_READ'));
    });}finally{db.close();}
  }
  async function verifyLocal(row){
    if(!row||typeof row.n!=='string'||!/^[A-Za-z0-9_-]{342}$/.test(row.n)||!row.privateKey||!row.publicKey||
      row.privateKey.type!=='private'||row.privateKey.extractable!==false||row.privateKey.algorithm.name!==ALGO.name||
      row.privateKey.algorithm.modulusLength!==2048||row.privateKey.algorithm.hash.name!=='SHA-256'||
      !row.privateKey.usages.includes('sign')||row.publicKey.type!=='public'||!row.publicKey.usages.includes('verify'))throw Error('KEY_SHAPE');
    const pub=await crypto.subtle.exportKey('jwk',row.publicKey);
    if(pub.kty!=='RSA'||pub.e!=='AQAB'||pub.n!==row.n)throw Error('KEY_MATCH');
    // Verify restored CryptoKey, without retrieving the private material.
    let refused=false;
    try{await crypto.subtle.exportKey('pkcs8',row.privateKey);}catch(e){refused=e&&e.name==='InvalidAccessError'}
    if(!refused)throw Error('EXPORT_GUARD');
    const sample='C4B_LOCAL_TEST|'+random();
    if(!await crypto.subtle.verify('RSASSA-PKCS1-v1_5',row.publicKey,await signed(row.privateKey,sample),bytes(sample)))throw Error('LOCAL_PROOF');
    return row;
  }

 async function request(op,data){
  const gas=cfg();if(!gas)throw Error('GAS接続設定を確認してください。');
  const rid=random(),controller=new AbortController(),timer=setTimeout(()=>controller.abort(),30000);
  try{const r=await fetch(gas,{method:'POST',body:new URLSearchParams({mode:'c5a_'+op+'_json',requestId:rid,...data}),credentials:'omit',mode:'cors',redirect:'follow',referrerPolicy:'no-referrer',signal:controller.signal});
   if(!r.ok||!/^application\/json(?:\s*;|$)/i.test(r.headers.get('content-type')||''))throw Error('通信応答が不正です。');
   const x=await r.json();if(!x||x.version!=='1.0.0'||x.operation!==op||x.requestId!==rid||typeof x.code!=='string')throw Error('応答・バージョン不一致です。');return x;
  }catch(e){if(e.name==='AbortError')throw Error('30秒以内に応答がありません。');throw e}finally{clearTimeout(timer)}
 }
 async function proof(purpose,secret,row){
  const r=await request('start',{purpose,modulus:row.n,token:secret});
  if(r.code!=='CHALLENGE')return {r,packet:null};
  const expected=await fp(row.n);
  if(!valid(r.tx)||!valid(r.challenge)||r.fingerprint!==expected||!Number.isSafeInteger(r.expires))throw Error('署名要求が不正です。');
  const th=purpose==='login'?'-':purpose.endsWith('_ref')?secret:await hash('C5A_TOKEN_V1:'+secret);
  const s='C5A_SESSION_PROOF_V1|'+purpose+'|'+r.tx+'|'+r.challenge+'|'+expected+'|'+th;
  const packet={tx:r.tx,signature:b64(await signed(row.privateKey,s))};
  return {r:await request('verify',packet),packet};
 }
 function handle(r,purpose){
  if(r.code==='AUTH_OK'&&purpose==='login'||r.code==='SESSION_OK'&&purpose.startsWith('check')){
   if(!/^TEST[0-9]{3,6}$/.test(r.staffId)||typeof r.deviceName!=='string'||r.deviceName.length>50||typeof r.primary!=='boolean'||!Number.isSafeInteger(r.expires)||!valid(r.sessionRef)||purpose==='login'&&!valid(r.token))throw Error('認証結果が不正です。最新GASをデプロイしたか確認してください。');
   if(purpose==='login')token=r.token;else if(r.sessionRef!==sessionRef||!view||r.expires!==view.expires)throw Error('セッション参照が一致しません。');
   sessionRef=r.sessionRef;view={v:1,gas:cfg(),fp:deviceFp,ref:sessionRef,staffId:r.staffId,deviceName:r.deviceName,primary:r.primary,expires:r.expires,verifiedAt:Date.now()};
   if(!validView(view)){clear();throw Error('有効時刻を確認できません。端末の日付・時刻を確認してください。')}
   display(view);cacheView();schedule();msg(purpose==='login'?'自動認証成功（試験専用）':'セッション有効（試験専用）');return;
  }
  if(r.code==='LOGOUT_OK'&&purpose.startsWith('logout')){clear();msg('試験セッションを終了しました。');return;}
  if(['SESSION_DENIED','SESSION_EXPIRED','DEVICE_DENIED','CONFIG_DISABLED'].includes(r.code)||purpose==='login')clear();
  msg(labels[r.code]||'処理結果：'+r.code,true);
 }
 async function run(purpose){if(purpose==='login'){clear();last=null;put('replayResult','未試験');put('foreignResult','未試験')}
  const actual=purpose==='login'?'login':token?purpose:purpose+'_ref';
  if(purpose==='logout'){dropCache(sessionRef);clearTimeout(expiryTimer);view=null;put('staff','—');put('device','—');put('until','—');put('verified','—')}
  const begin=performance.now(),{r,packet}=await proof(actual,actual==='login'?'-':token||sessionRef,current);
  if(['AUTH_OK','SESSION_OK','LOGOUT_OK'].includes(r.code))last=packet;
  put('elapsed',(performance.now()-begin).toFixed(1)+' ms（2通信）');handle(r,actual);
 }
 async function work(fn){if(busy)return;busy=true;buttons();try{await fn()}catch(e){msg(e.message||'処理結果を確認できません。',true)}finally{busy=false;buttons()}}
 $('login').onclick=()=>work(()=>run('login'));$('check').onclick=()=>work(()=>run('check'));$('logout').onclick=()=>work(()=>run('logout'));
 $('replay').onclick=()=>work(async()=>{const r=await request('verify',last);put('replayResult',r.code==='USED'?'OK：同じ署名の再使用を拒否':r.code==='EXPIRED'?'期限切れ：再認証後すぐ試してください。':'NG：期待と異なる結果 '+r.code)});
 $('foreign').onclick=()=>work(async()=>{const k=await crypto.subtle.generateKey(ALGO,false,['sign','verify']),pub=await crypto.subtle.exportKey('jwk',k.publicKey);
  const {r}=await proof(token?'check':'check_ref',token||sessionRef,{n:pub.n,privateKey:k.privateKey});put('foreignResult',r.code==='SESSION_DENIED'?'OK：別の端末鍵による使用を拒否':'結果：'+r.code+'（期待値 SESSION_DENIED）')});
 window.addEventListener('pageshow',e=>{if(e.persisted)resumeView()});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)resumeView()});
 if(!window.isSecureContext||!window.crypto||!crypto.subtle||!window.indexedDB){msg('HTTPS対応の通常のChrome/Safariで開いてください。',true);return}
 work(async()=>{const t=performance.now();let row;try{row=await read();current=row?await verifyLocal(row):null}catch(_){current=null}
  put('local',(performance.now()-t).toFixed(1)+' ms');
  if(!current){dropCache();msg('登録済みC4bの鍵を確認できません。同じブラウザーで端末登録試験を確認してください。',true);return}
  deviceFp=await fp(current.n);put('fingerprint',deviceFp.slice(0,16));if(!cfg()){msg('GAS接続設定を確認してください。',true);return}if(!restore())await run('login');
 });
})();

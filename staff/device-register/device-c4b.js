'use strict';
(()=>{
  const $=s=>document.getElementById(s), DB='samuwan_c4b_device_register_v100', STORE='trial_keys', ID='current';
  const ALGO={name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'};
  const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
  const random=()=>hex(crypto.getRandomValues(new Uint8Array(32)).buffer);
  const valid=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
  const b64=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
  const bytes=s=>new TextEncoder().encode(s);
  const hash=async s=>hex(await crypto.subtle.digest('SHA-256',bytes(s)));
  const fp=n=>hash('C4A_RSA2048_E65537:'+n);
  const signed=(key,s)=>crypto.subtle.sign('RSASSA-PKCS1-v1_5',key,bytes(s));
  const message=(purpose,tx,challenge,f)=>'C4B_DEVICE_V1|'+purpose+'|'+tx+'|'+challenge+'|'+f;
  let current=null,busy=false,canReplace=false;
  // Trial-only, explicitly opted in. Never use for production credentials.
  // Explicit trial opt-in: browser-local draft only. Never store production secrets.
  // Expiry is fixed, not extended by editing or reload.
  const DRAFT='samuwan_c4b_trial_draft_v102', TTL=30*60*1000;
  const fields={testKey:128,invite:69,name:50};
  let draftUntil=0,draftTimer=null;
  const draftNote=t=>{$('draftStatus').textContent=t};
  function dropStored(){try{window.localStorage.removeItem(DRAFT);return true}catch(_){return false}}
  function forgetDraft(clearInputs=true,note='入力内容を消去しました。'){
    clearTimeout(draftTimer);draftTimer=null;draftUntil=0;
    $('keepDraft').checked=false;
    if(clearInputs)Object.keys(fields).forEach(id=>{$(id).value=''});
    draftNote(dropStored()?note:'一時保存の消去を確認できません。ブラウザーのサイトデータを消去してください。');
  }
  function validDraft(d,now){
    return d&&d.v===1&&Number.isSafeInteger(d.until)&&d.until>now&&d.until<=now+TTL&&
      d.fields&&Object.keys(fields).every(id=>typeof d.fields[id]==='string'&&d.fields[id].length<=fields[id]);
  }
  function scheduleDraft(){
    clearTimeout(draftTimer);draftTimer=setTimeout(expireDraft,Math.max(0,draftUntil-Date.now()));
  }
  function expireDraft(){
    if(draftUntil&&Date.now()>=draftUntil){forgetDraft(true,'30分の保持期限が終了したため消去しました。');return true}
    return false;
  }
  function saveDraft(){
    if(!$('keepDraft').checked)return;
    if(expireDraft())return;
    if(!draftUntil)draftUntil=Date.now()+TTL;
    try{
      const values=Object.fromEntries(Object.keys(fields).map(id=>[id,$(id).value.slice(0,fields[id])]));
      window.localStorage.setItem(DRAFT,JSON.stringify({v:1,until:draftUntil,fields:values}));
      scheduleDraft();
      draftNote('このブラウザーで一時保持中（開始から最大30分）。');
    }catch(_){forgetDraft(false,'一時保持できません。この画面を開いたまま入力してください。')}
  }
  function restoreDraft(){
    try{
      const raw=window.localStorage.getItem(DRAFT);
      if(!raw)return;
      const d=JSON.parse(raw);
      if(!validDraft(d,Date.now())){forgetDraft(true,'保持期限切れ、または保存内容が無効のため消去しました。');return}
      draftUntil=d.until;$('keepDraft').checked=true;
      Object.keys(fields).forEach(id=>{$(id).value=d.fields[id]});
      scheduleDraft();draftNote('前回の入力を復元しました（開始から最大30分）。');
    }catch(_){forgetDraft(false,'一時保持を利用できません。')}
  }
  $('keepDraft').onchange=()=>{$('keepDraft').checked?saveDraft():forgetDraft(false,'一時保持を停止しました。')};
  for(const id of Object.keys(fields)){$(id).addEventListener('input',saveDraft);$(id).addEventListener('change',saveDraft)}
  $('clearDraft').onclick=()=>forgetDraft();
  // Return links may be used during the trial; retain explicitly opted-in draft.
  // Do not transfer previous tab-only consent to browser-wide storage.
  try{window.sessionStorage.removeItem('samuwan_c4b_trial_draft_v101')}catch(_){}
  window.addEventListener('storage',e=>{if(e.key===DRAFT||e.key===null){
    if(e.newValue===null){clearTimeout(draftTimer);draftTimer=null;draftUntil=0;$('keepDraft').checked=false;Object.keys(fields).forEach(id=>{$(id).value=''});draftNote('別の画面で一時保持が消去されました。')}
    else restoreDraft();
  }});
  window.addEventListener('pageshow',expireDraft);
  window.addEventListener('focus',expireDraft);
  document.addEventListener('visibilitychange',expireDraft);
  restoreDraft();
  function clearSentInvite(){
    $('invite').value='';
    if($('keepDraft').checked)saveDraft();
    else { $('testKey').value=''; $('name').value=''; }
  }
  function rejectTesterKey(e){
    if(e.message===messages.KEY_INVALID){$('testKey').value='';saveDraft()}
  }
  function status(text,bad=false){$('status').textContent=text;$('status').className=bad?'bad':'';}
  function item(id,text,ok){$(id).textContent=text;$(id).className=ok===undefined?'':ok?'ok':'bad';}
  const cfg=()=>{const c=window.REGISTER_PUBLIC_CONFIG||{};return /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(c.gasUrl||'')?c.gasUrl:null};
  function buttons(){
    $('prepare').disabled=busy||!!current;
    $('reload').disabled=busy;
    $('testKey').disabled=busy;
    $('register').disabled=busy||!current||!cfg();
    $('check').disabled=busy||!current||!cfg();
    $('invite').disabled=busy;$('name').disabled=busy;$('keepDraft').disabled=busy;$('clearDraft').disabled=busy;$('replace').disabled=busy||!current||!canReplace;
  }
  function openDb(){return new Promise((res,rej)=>{
    const r=indexedDB.open(DB,1);
    r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains(STORE))r.result.createObjectStore(STORE)};
    r.onsuccess=()=>res(r.result);r.onerror=()=>rej(Error('DB_OPEN'));r.onblocked=()=>rej(Error('DB_BLOCKED'));
  });}
  async function read(){
    const db=await openDb();
    try{return await new Promise((res,rej)=>{
      const t=db.transaction(STORE,'readonly'),r=t.objectStore(STORE).get(ID);
      t.oncomplete=()=>res(r.result||null);t.onabort=t.onerror=()=>rej(Error('DB_READ'));
    });}finally{db.close();}
  }
  async function add(v){
    const db=await openDb();
    try{await new Promise((res,rej)=>{
      const t=db.transaction(STORE,'readwrite');t.objectStore(STORE).add(v,ID);
      t.oncomplete=res;t.onabort=t.onerror=()=>rej(Error('DB_ADD'));
    });}finally{db.close();}
  }
  async function deleteRevoked(n){
    const db=await openDb();
    try{await new Promise((res,rej)=>{
      const t=db.transaction(STORE,'readwrite'),store=t.objectStore(STORE),r=store.get(ID);
      r.onsuccess=()=>{if(!r.result||r.result.n!==n)t.abort();else store.delete(ID)};
      t.oncomplete=res;t.onabort=t.onerror=()=>rej(Error('KEY_DELETE'));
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
  async function generate(){
    const keys=await crypto.subtle.generateKey(ALGO,false,['sign','verify']);
    const pub=await crypto.subtle.exportKey('jwk',keys.publicKey);
    if(pub.e!=='AQAB'||pub.kty!=='RSA')throw Error('KEY_ALGO');
    return {n:pub.n,privateKey:keys.privateKey,publicKey:keys.publicKey};
  }
  async function showLocal(){
    canReplace=false;const begin=performance.now(),row=await read();
    current=row?await verifyLocal(row):null;
    item('elapsed',(performance.now()-begin).toFixed(1)+' ms');
    if(!current){item('localStatus','このブラウザーには端末登録用の鍵がありません。');item('fingerprint','—');item('extract','—');status('鍵の準備が必要です。');return}
    item('localStatus','端末内の鍵を読み込み、署名を確認しました。',true);
    item('fingerprint',(await fp(current.n)).slice(0,16));
    item('extract','取出し不可を確認',true);
    status(cfg()?'端末登録キーを入力して申請するか、状態を確認してください。':'登録入口のGAS接続設定を確認してください。',!cfg());
  }
  async function request(operation,params,key){
    const gas=cfg();if(!gas)throw Error('CONFIG');
    const requestId=random(),controller=new AbortController(),timer=setTimeout(()=>controller.abort(),30000);
    try{
      const r=await fetch(gas,{method:'POST',body:new URLSearchParams({mode:'c4b_'+operation+'_json',requestId,testKey:key,...params}),credentials:'omit',redirect:'follow',mode:'cors',referrerPolicy:'no-referrer',signal:controller.signal});
      if(!r.ok||!/^application\/json(?:\s*;|$)/i.test(r.headers.get('content-type')||''))throw Error('通信応答が不正です');
      const x=await r.json();
      if(!x||x.version!=='1.0.0'||x.operation!==operation||x.requestId!==requestId||typeof x.code!=='string'||!/^[A-Z_]{1,24}$/.test(x.code))throw Error('応答・バージョンが不一致です');
      return x;
    }catch(e){if(e.name==='AbortError')throw Error('30秒以内に応答がありません。再申請前に状態を確認してください。');throw e}
    finally{clearTimeout(timer)}
  }
  const messages={KEY_INVALID:'試験担当者専用キーが一致しません。',CONFIG_DISABLED:'試験停止中、またはGAS設定未完了です。',LIMIT:'通信上限です。3分ほど待ってください。',BUSY:'処理中です。少し待って状態を確認してください。',DENIED:'試験条件を確認してください。',EXPIRED:'通信の期限切れです。再度状態を確認してください。',BAD_SIGNATURE:'端末の署名が一致しません。',NOT_AVAILABLE:'登録キーが無効・使用済み・期限切れ、または本人確認条件を満たしていません。状態を確認してください。',SERVER_ERROR:'処理結果不明です。再申請の前に状態を確認してください。'};
  async function start(key,purpose,params){
    const r=await request(purpose,{modulus:current.n,...params},key);
    if(r.code!=='CHALLENGE')throw Error(messages[r.code]||'通信結果：'+r.code);
    if(!valid(r.tx)||!valid(r.challenge)||!valid(r.fingerprint)||r.fingerprint!==await fp(current.n)||
       !Number.isSafeInteger(r.expires)||r.expires<=Date.now()-60000||r.expires>Date.now()+300000)throw Error('チャレンジの内容が不正です');
    return r;
  }
  async function finish(key,purpose,r){
    const signature=b64(await signed(current.privateKey,message(purpose,r.tx,r.challenge,r.fingerprint)));
    return request('verify',{tx:r.tx,signature},key);
  }
  async function withBusy(fn){
    if(busy)return;busy=true;buttons();
    try{await fn();}catch(e){status(e.message||'処理に失敗しました。',true)}
    finally{busy=false;buttons()}
  }
  function localFail(){current=null;item('localStatus','端末内の鍵を確認できません。再読込または別ブラウザーで試してください。',false);item('fingerprint','—');item('extract','—');status('端末内保存を確認できませんでした。',true)}
  $('prepare').onclick=()=>withBusy(async()=>{
    status('試験用の鍵を作成中…');item('localStatus','鍵を作成し、端末に保存しています…');
    try{
      if(!await read()){
        const row=await generate();
        try{await add(row)}catch(e){if(!await read())throw e}
      }
      await showLocal();
    }catch(_){localFail()}
  });
  $('reload').onclick=()=>withBusy(async()=>{try{await showLocal()}catch(_){localFail()}});
  function takeKey(){if(expireDraft())throw Error('保持期限が終了しました。キーを入力し直してください。');const key=$('testKey').value.trim();if(!/^[A-Za-z0-9_-]{32,128}$/.test(key))throw Error('試験担当者専用キーを入力してください。');return key}
  function showState(code){
    const labels={PENDING:'承認待ち（試験申請を受け付けました）',APPROVED:'承認済み（試験専用・業務利用不可）',REVOKED:'解除済み（再登録には管理者への連絡が必要）',NOT_REGISTERED:'このブラウザーは未登録です。'};
    if(!Object.prototype.hasOwnProperty.call(labels,code))throw Error(messages[code]||'処理結果：'+code);
    canReplace=code==='REVOKED';item('result',labels[code],code==='PENDING'||code==='APPROVED');status(labels[code],code==='REVOKED');
  }
  $('register').onclick=()=>withBusy(async()=>{
    canReplace=false;const key=takeKey(),invite=$('invite').value.trim(),name=$('name').value.trim();
    if(!/^C4BT-[a-f0-9]{64}$/.test(invite)||!name||name.length>50||/^[=+@-]/.test(name)||/[\x00-\x1f\x7f]/.test(name))throw Error('端末登録キーと端末名を確認してください。');
    // The invitation is single-use: never retain it once transmission begins.
    clearSentInvite();
    item('result','処理中…');status('端末登録の確認中…');
    try{const r=await start(key,'register',{invite,name});showState((await finish(key,'register',r)).code)}
    catch(e){rejectTesterKey(e);item('result','結果未確認',false);throw e}
  });
  $('check').onclick=()=>withBusy(async()=>{
    canReplace=false;const key=takeKey();if(!$('keepDraft').checked)$('testKey').value='';item('result','確認中…');status('端末鍵で登録状況を確認中…');
    try{const r=await start(key,'status',{});const code=(await finish(key,'status',r)).code;showState(code);if(code!=='NOT_REGISTERED')clearSentInvite()}
    catch(e){rejectTesterKey(e);item('result','結果未確認',false);throw e}
  });
  $('replace').onclick=()=>withBusy(async()=>{
    if(!canReplace||!current||!confirm('解除済みのC4b試験鍵だけを削除しますか？ 新しい登録キーが必要です。'))return;
    await deleteRevoked(current.n);canReplace=false;current=null;item('result','未確認');await showLocal();
  });
  if(!window.isSecureContext||!window.crypto||!crypto.subtle||!window.indexedDB){item('localStatus','HTTPSの通常のChromeまたはSafariで開いてください。',false);status('この環境は試験非対応です。',true);return}
  withBusy(async()=>{try{await showLocal()}catch(_){localFail()}});
})();

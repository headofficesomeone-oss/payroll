'use strict';
(()=>{
  const $=s=>document.getElementById(s), DB='samuwan_c4a_device_test_v100', STORE='trial_keys', ID='current';
  const ALGO={name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'};
  const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
  const random=()=>hex(crypto.getRandomValues(new Uint8Array(32)).buffer);
  const valid=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
  const b64=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
  const bytes=s=>new TextEncoder().encode(s);
  const hash=async s=>hex(await crypto.subtle.digest('SHA-256',bytes(s)));
  const fp=n=>hash('C4A_RSA2048_E65537:'+n);
  const signed=(key,s)=>crypto.subtle.sign('RSASSA-PKCS1-v1_5',key,bytes(s));
  const message=(tx,challenge,f)=>'C4A_DEVICE_PROOF_V1|'+tx+'|'+challenge+'|'+f;
  let current=null,busy=false;
  function status(text,bad=false){$('status').textContent=text;$('status').className=bad?'bad':'';}
  function item(id,text,ok){$(id).textContent=text;$(id).className=ok===undefined?'':ok?'ok':'bad';}
  const cfg=()=>{const c=window.REGISTER_PUBLIC_CONFIG||{};return /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(c.gasUrl||'')?c.gasUrl:null};
  function buttons(){
    $('prepare').disabled=busy||!!current;
    $('reload').disabled=busy;
    $('testKey').disabled=busy;
    $('proof').disabled=busy||!current||!cfg();
    $('other').disabled=busy||!current||!cfg();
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
    const sample='C4A_LOCAL_TEST|'+random();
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
    const begin=performance.now(),row=await read();
    current=row?await verifyLocal(row):null;
    item('elapsed',(performance.now()-begin).toFixed(1)+' ms');
    if(!current){item('localStatus','このブラウザーには試験用の鍵がありません。');item('fingerprint','—');item('extract','—');status('鍵の準備が必要です。');return}
    item('localStatus','端末内の鍵を読み込み、署名を確認しました。',true);
    item('fingerprint',(await fp(current.n)).slice(0,16));
    item('extract','取出し不可を確認',true);
    status(cfg()?'試験担当者専用キーを入力して通信試験を実行してください。':'登録入口のGAS接続設定を確認してください。',!cfg());
  }
  async function request(operation,params,key){
    const gas=cfg();if(!gas)throw Error('CONFIG');
    const requestId=random(),controller=new AbortController(),timer=setTimeout(()=>controller.abort(),30000);
    try{
      const r=await fetch(gas,{method:'POST',body:new URLSearchParams({mode:'c4a_'+operation+'_json',requestId,testKey:key,...params}),credentials:'omit',redirect:'follow',mode:'cors',referrerPolicy:'no-referrer',signal:controller.signal});
      if(!r.ok||!/^application\/json(?:\s*;|$)/i.test(r.headers.get('content-type')||''))throw Error('通信応答が不正です');
      const x=await r.json();
      if(!x||x.version!=='1.0.0'||x.operation!==operation||x.requestId!==requestId||typeof x.code!=='string'||!/^[A-Z_]{1,24}$/.test(x.code))throw Error('応答・バージョンが不一致です');
      return x;
    }catch(e){if(e.name==='AbortError')throw Error('通信が30秒以内に完了しませんでした。');throw e}
    finally{clearTimeout(timer)}
  }
  const messages={KEY_INVALID:'試験担当者専用キーが一致しません。',CONFIG_DISABLED:'試験が停止中、またはGAS設定未完了です。',LIMIT:'通信試験の上限です。3分ほど待って再試験してください。',BUSY:'処理中です。少し待って再試験してください。',DENIED:'試験条件を確認してください。',EXPIRED:'チャレンジの期限が切れました。',BAD_SIGNATURE:'署名が一致しませんでした。'};
  function expect(x,code){if(x.code!==code)throw Error(messages[x.code]||'試験結果：'+x.code)}
  async function start(key){
    const r=await request('start',{modulus:current.n},key);
    expect(r,'CHALLENGE');
    if(!valid(r.tx)||!valid(r.challenge)||!valid(r.fingerprint)||r.fingerprint!==await fp(current.n)||
       !Number.isSafeInteger(r.expires)||r.expires<=Date.now()-60000||r.expires>Date.now()+300000)throw Error('チャレンジの内容が不正です');
    return r;
  }
  async function submit(pair,r,key){
    const signature=b64(await signed(pair.privateKey,message(r.tx,r.challenge,r.fingerprint)));
    return {signature,result:await request('verify',{tx:r.tx,signature},key)};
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
  function takeKey(){const key=$('testKey').value.trim();$('testKey').value='';if(!/^[A-Za-z0-9_-]{32,128}$/.test(key))throw Error('試験担当者専用キーを入力してください。');return key}
  $('proof').onclick=()=>withBusy(async()=>{
    const key=takeKey(),begin=performance.now();item('proofResult','確認中');item('replayResult','未試験');item('network','—');
    try{
      status('サーバーからチャレンジを取得中…');const r=await start(key);
      status('端末鍵で署名し、サーバーで確認中…');const x=await submit(current,r,key);expect(x.result,'PROOF_OK');item('proofResult','OK（署名が一致）',true);
      status('同じ署名の再利用を確認中…');const replay=await request('verify',{tx:r.tx,signature:x.signature},key);expect(replay,'USED');item('replayResult','OK（再使用を拒否）',true);status('署名・再使用拒否の試験が完了しました。');
    }catch(e){if($('proofResult').textContent==='確認中')item('proofResult','確認できません',false);else item('replayResult','確認できません',false);throw e}
    finally{item('network',(performance.now()-begin).toFixed(1)+' ms')}
  });
  $('other').onclick=()=>withBusy(async()=>{
    const key=takeKey(),begin=performance.now();item('otherResult','確認中');
    try{
      status('別の試験鍵を一時的に生成中…');const foreign=await generate();
      // Do not save the second key. Challenge is tied to the stored public key.
      status('別の秘密鍵からの署名を確認中…');const r=await start(key);
      const x=await submit(foreign,r,key);expect(x.result,'BAD_SIGNATURE');
      const replay=await request('verify',{tx:r.tx,signature:x.signature},key);expect(replay,'USED');
      item('otherResult','OK（別鍵を拒否）',true);status('別の鍵による応答を拒否しました。');
    }catch(e){item('otherResult','確認できません',false);throw e}
    finally{item('network',(performance.now()-begin).toFixed(1)+' ms')}
  });
  if(!window.isSecureContext||!window.crypto||!crypto.subtle||!window.indexedDB){item('localStatus','HTTPSの通常のChromeまたはSafariで開いてください。',false);status('この環境は試験非対応です。',true);return}
  withBusy(async()=>{try{await showLocal()}catch(_){localFail()}});
})();

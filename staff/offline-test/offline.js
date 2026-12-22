'use strict';
(()=>{
 const $=id=>document.getElementById(id),gas=window.REGISTER_PUBLIC_CONFIG?.gasUrl;
 const actions={KINTAI:'CLOCK',ACTION:'SUBMIT'},kinds={KINTAI:{CLOCK_IN:'出勤開始',BREAK_START:'休憩開始',CLOCK_OUT:'退勤'},ACTION:{MOVE:'移動開始',SUPPORT:'支援開始',OFFICE:'事務開始'}};
 const bytes=s=>new TextEncoder().encode(s),hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join(''),digest=async s=>hex(await crypto.subtle.digest('SHA-256',bytes(s))),random=()=>hex(crypto.getRandomValues(new Uint8Array(32)).buffer),valid=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x),b64=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
 const time=t=>new Date(t).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'});
 let db=null,busy=false,records=[],grants={};
 function message(id,t,bad=false){$(id).textContent=t;$(id).className=bad?'bad':'ok'}
 function cached(requireActive=true){let v;try{v=JSON.parse(localStorage.getItem('samuwan_c5a_trial_display_v101'))}catch(_){}
  if(!v||v.v!==1||v.gas!==gas||!valid(v.ref)||!valid(v.fp)||!/^TEST[0-9]{3,6}$/.test(v.staffId)||!Number.isSafeInteger(v.expires)||requireActive&&Date.now()>=v.expires)throw Error('同じブラウザーで自動認証試験を行ってください。');return v;
 }
 const readKey=()=>new Promise((resolve,reject)=>{const r=indexedDB.open('samuwan_c4b_device_register_v100',1);r.onupgradeneeded=()=>r.transaction.abort();r.onerror=r.onblocked=()=>reject(Error('端末鍵を読み込めません。'));r.onsuccess=()=>{const d=r.result;try{const t=d.transaction('trial_keys','readonly'),q=t.objectStore('trial_keys').get('current');t.oncomplete=()=>{d.close();resolve(q.result)};t.onerror=t.onabort=()=>{d.close();reject(Error('端末鍵を読み込めません。'))}}catch(e){d.close();reject(e)}}});
 function open(){return new Promise((resolve,reject)=>{const r=indexedDB.open('samuwan_c7a_trial_v100',1);r.onupgradeneeded=()=>r.result.createObjectStore('items',{keyPath:'id'});r.onsuccess=()=>resolve(r.result);r.onerror=r.onblocked=()=>reject(Error('端末内ストレージを開けません。'))})}
 function getAll(){return new Promise((resolve,reject)=>{const t=db.transaction('items','readonly'),q=t.objectStore('items').getAll();t.oncomplete=()=>resolve(q.result);t.onerror=t.onabort=()=>reject(Error('読取に失敗しました。'))})}
 function put(v,add=false){return new Promise((resolve,reject)=>{const t=db.transaction('items','readwrite'),s=t.objectStore('items');if(add)s.add(v);else s.put(v);t.oncomplete=()=>resolve();t.onerror=t.onabort=()=>reject(Error('端末保存に失敗しました。記録を再確認してください。'))})}
 function deleteRecord(id){return new Promise((resolve,reject)=>{const t=db.transaction('items','readwrite');const store=t.objectStore('items'),q=store.get(id);q.onsuccess=()=>{const x=q.result;if(!x||x.attempted||x.uploadState){t.abort();return}store.delete(id)};t.oncomplete=()=>resolve();t.onerror=t.onabort=()=>reject(Error('削除結果を確認できません。'))})}
 function authDisplay(){try{const v=cached(false);$('authState').textContent='前回の認証表示：'+v.staffId+' ／ '+(Date.now()<v.expires?'照合期限内（現在の状態は未確認）':'期限切れ')}catch(_){$('authState').textContent='認証情報なし（未照合記録のみ）'}}
 function net(){$('network').textContent=navigator.onLine?'ネットワーク接続あり（サーバー未確認）':'オフライン';authDisplay();showGrant()}
 function validGrant(g,app){return g&&g.type==='grant'&&g.app===app&&typeof g.grant==='string'&&g.grant.length<=1500&&Number.isSafeInteger(g.issued)&&Number.isSafeInteger(g.expires)&&g.expires>g.issued&&/^TEST[0-9]{3,6}$/.test(g.staffId)&&valid(g.fp)}
 function showGrant(){const app=$('app').value,g=grants[app];if(!validGrant(g,app)){ $('grant').textContent='前回確認情報なし';return}
  $('grant').textContent=(g.expires>Date.now()&&Date.now()>=g.issued?'確認期限内（現在の状態は未照合）':'確認期限切れ／時刻不一致')+' ／ '+time(g.expires)+' まで';
 }
 function setKinds(){const app=$('app').value;$('kind').replaceChildren();for(const [k,v] of Object.entries(kinds[app])){const o=document.createElement('option');o.value=k;o.textContent=v;$('kind').append(o)}showGrant()}
 function lock(b){busy=b;for(const id of ['issue','app','kind','save','provisional','final'])$(id).disabled=b||!db;for(const x of $('records').querySelectorAll('button'))x.disabled=b||x.dataset.noDelete==='true'}
 function render(){const host=$('records');host.replaceChildren();$('count').textContent=records.length+'件（端末内）';for(const r of records){const box=document.createElement('div');box.className='entry';const name=document.createElement('strong');name.textContent=kinds[r.app]?.[r.kind]||'不明な試験コード';const at=document.createElement('p');at.textContent=time(r.at)+' ／ '+(r.source==='PREVIOUS_CHECK'?'前回確認あり・未照合':'未認証／未照合');const status=document.createElement('p');status.textContent=r.uploadState==='FINAL'?'本保存済み・端末保持（本アップロードで再確認）':r.uploadState==='PROVISIONAL'?'仮保存済み・端末保持':r.attempted?'送信結果未確認（再送可能）':'未送信';const del=document.createElement('button');del.className='secondary';del.textContent='試験記録の削除';del.dataset.noDelete=String(!!r.attempted||!!r.uploadState);del.onclick=()=>remove(r);box.append(name,at,status,del);host.append(box)}lock(busy)}
 async function reload(){const all=await getAll();records=all.filter(x=>x.type==='draft').sort((a,b)=>b.at-a.at);grants={};for(const x of all)if(x.type==='grant'&&validGrant(x,x.app))grants[x.app]=x;render();showGrant()}
 async function request(op,data){if(!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(gas||''))throw Error('GAS接続設定を確認してください。');const rid=random(),ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),30000);try{const r=await fetch(gas,{method:'POST',body:new URLSearchParams({mode:'c6a_'+op+'_json',requestId:rid,...data}),mode:'cors',credentials:'omit',redirect:'follow',referrerPolicy:'no-referrer',signal:ctl.signal});if(!r.ok||!/^application\/json(?:\s*;|$)/i.test(r.headers.get('content-type')||''))throw Error('応答不正');const x=await r.json();if(x.requestId!==rid||x.operation!==op||x.version!=='1.0.0')throw Error('応答不正');return x}finally{clearTimeout(timer)}}
 async function signed(app,q,expected){
  if(!navigator.onLine)throw Error('通信できません。記録は端末に保持します。');const v=cached();if(expected&&(v.staffId!==expected.staffId||v.fp!==expected.fp))throw Error('認証情報が変わりました。');const key=await readKey();
  if(!key||!key.privateKey||key.privateKey.extractable!==false||key.privateKey.type!=='private'||typeof key.n!=='string')throw Error('登録済み端末鍵がありません。');
  const fp=await digest('C4A_RSA2048_E65537:'+key.n);if(fp!==v.fp)throw Error('端末鍵が一致しません。');
  const action=actions[app],target=v.staffId,offline=JSON.stringify(q);
  const p=await request('start',{modulus:key.n,ref:v.ref,app,action,target,offline});if(p.code!=='CHALLENGE'||!valid(p.tx)||!valid(p.challenge)||p.fingerprint!==fp)throw Error('照合開始失敗：'+p.code);
  const m=['C7A_OFFLINE_V1',p.tx,p.challenge,fp,v.ref,app,action,target,await digest(offline)].join('|');
  const r=await request('verify',{tx:p.tx,signature:b64(await crypto.subtle.sign('RSASSA-PKCS1-v1_5',key.privateKey,bytes('C7A_SIGN_V1|'+await digest(m))))});
  if(!['OFFLINE_GRANT_OK','OFFLINE_REVIEW_OK','OFFLINE_REVIEW_REQUIRED','SYNC_OK'].includes(r.code))throw Error(r.code==='SESSION_DENIED'?'自動認証をやり直してください。':r.code==='OFFLINE_DENIED'?'現在の認証・業務権限では照合できません。':r.code==='SYNC_CONFLICT'?'重複または内容不一致です。記録を残して管理者に確認してください。':r.code==='SYNC_STATE'?'記録時刻・日付・送信期間を確認してください。':'照合できません：'+r.code);
  if(r.staffId!==target||r.app!==app||r.action!==action)throw Error('応答不一致');return {r,v,fp};
 }
 async function issue(){if(busy||!db)return;lock(true);message('message','通信確認中…');const app=$('app').value;try{const {r,v,fp}=await signed(app,{op:'ISSUE'});const g={id:'grant-'+app,type:'grant',app,staffId:v.staffId,fp,issued:r.issued,expires:r.expires,grant:r.grant};if(r.code!=='OFFLINE_GRANT_OK'||!validGrant(g,app))throw Error('確認情報不正');await put(g);await reload();message('message','確認情報を端末に保存しました。')}catch(e){message('message',e.message,true)}finally{lock(false)}}
 async function save(){if(busy||!db)return;lock(true);const app=$('app').value,kind=$('kind').value,at=Date.now();try{
  if(!kinds[app]?.[kind])throw Error('記録種類を選択してください。');if(records.length>=100)throw Error('試験記録の上限100件です。');
  let hint=null;try{hint=cached(false)}catch(_){}
  const g=grants[app],match=validGrant(g,app)&&hint&&g.staffId===hint.staffId&&g.fp===hint.fp&&at>=g.issued;
  const r={id:random(),type:'draft',app,kind,at,source:match&&at<g.expires?'PREVIOUS_CHECK':'UNVERIFIED',owner:hint?.staffId||'',fp:hint?.fp||'',grant:match?g.grant:''};
  await put(r,true);await reload();message('message','端末内に保存しました（未送信）。'+(kind==='CLOCK_IN'?' 前日以前の記録は本アップロードで確定してください。':['BREAK_START','CLOCK_OUT'].includes(kind)?' 仮アップロードを実行できます。':''));
 }catch(e){message('message',e.message,true)}finally{lock(false)}}

 const day=t=>Math.floor((t+9*3600000)/86400000);
 function same(a,b){return a&&b&&a.id===b.id&&a.type==='draft'&&a.app===b.app&&a.kind===b.kind&&a.at===b.at;}
 // Bind local records to the current actor BEFORE the first send. A timeout or concurrent tab
 // cannot silently reassign a pending record to a different employee or device.
 function claimBatch(batch,v){return new Promise((resolve,reject)=>{
  const t=db.transaction('items','readwrite'),store=t.objectStore('items');let invalid=false;
  for(const r of batch){const req=store.get(r.id);req.onsuccess=()=>{const x=req.result;if(!same(x,r)||x.owner&&x.owner!==v.staffId||x.fp&&x.fp!==v.fp){invalid=true;t.abort();return}store.put({...x,owner:v.staffId,fp:v.fp,attempted:true})}}
  t.oncomplete=()=>resolve();t.onabort=t.onerror=()=>reject(Error(invalid?'他の画面で記録が変わりました。更新して確認してください。':'端末保存結果を確認できません。送信を中止しました。'));
 })}
 function applyAck(batch,v,phase,results){return new Promise((resolve,reject)=>{
  const t=db.transaction('items','readwrite'),store=t.objectStore('items');let count=0;
  for(const r of batch){const req=store.get(r.id);req.onsuccess=()=>{const x=req.result;if(!same(x,r)||x.owner!==v.staffId||x.fp!==v.fp){t.abort();return}const ack=results.get(r.id);
   if(phase==='FINAL'&&ack.state==='FINAL'){store.delete(r.id);count++}else store.put({...x,uploadState:ack.state==='FINAL'?'FINAL':'PROVISIONAL',attempted:true});
  }}
  t.oncomplete=()=>resolve(count);t.onabort=t.onerror=()=>reject(Error('サーバー保存後の端末更新結果が不明です。再送で確認してください。'));
 })}
 async function sync(phase){
  if(busy||!db)return;let v;
  try{if(!navigator.onLine)throw Error('通信できません。端末の記録は保持します。');v=cached()}catch(e){message('syncStatus',e.message,true);return}
  lock(true);let saved=0,removed=0;
  try{
   await reload();const now=Date.now(),eligible=records.filter(r=>phase==='FINAL'?day(r.at)<day(now):!r.uploadState);
   const mine=eligible.filter(r=>(!r.owner||r.owner===v.staffId)&&(!r.fp||r.fp===v.fp));
   if(!mine.length){message('syncStatus',eligible.length?'認証情報が異なる記録があります。管理者に確認してください。':'対象の記録がありません。');return}
   const groups=Object.keys(actions).map(app=>mine.filter(r=>r.app===app).slice(0,10)).filter(x=>x.length);
   const batchCount=groups.reduce((n,g)=>n+g.length,0);
   const detail=groups.flat().map(r=>kinds[r.app]?.[r.kind]+' '+time(r.at)).join('\n');
   if(!confirm((phase==='FINAL'?'本アップロード':'仮アップロード')+'：'+batchCount+'件を '+v.staffId+' 本人分として確認し、試験DBに送信しますか？\n'+detail))return;
   // All records, including unverified drafts, need this explicit review in the trial.
   for(const batch of groups){
    if(batch.some(r=>!valid(r.id)||!kinds[r.app]?.[r.kind]||!Number.isSafeInteger(r.at)))throw Error('不正な試験記録があります。');
    const current=cached();if(current.staffId!==v.staffId||current.fp!==v.fp)throw Error('認証情報が変わりました。操作を中止します。');
    await claimBatch(batch,v);const app=batch[0].app,q={op:'SYNC',phase,confirmed:true,records:batch.map(r=>({id:r.id,kind:r.kind,at:r.at}))};
    message('syncStatus','送信中… '+saved+'件確認済み');
    const {r:x,v:actual}=await signed(app,q,v);if(actual.staffId!==v.staffId||actual.fp!==v.fp||x.code!=='SYNC_OK'||x.phase!==phase||x.batchDigest!==await digest(JSON.stringify(q))||!Array.isArray(x.records)||x.records.length!==batch.length)throw Error('応答不一致。記録は保持します。');
    const results=new Map();for(const ack of x.records){if(!batch.some(z=>z.id===ack.id)||results.has(ack.id)||!valid(ack.digest)||!['PROVISIONAL','FINAL'].includes(ack.state)||phase==='FINAL'&&ack.state!=='FINAL')throw Error('保存結果不正。記録は保持します。');results.set(ack.id,ack)}
    removed+=await applyAck(batch,v,phase,results);saved+=batch.length;
   }
   await reload();message('syncStatus',saved+'件の'+(phase==='FINAL'?'本保存を確認、端末から'+removed+'件削除しました。':'仮保存を確認しました。端末の記録は保持します。')+(mine.length>batchCount?' 残りは再度実行してください。':'')+(eligible.length>mine.length?' 認証の異なる記録は送信していません。':''));
  }catch(e){try{await reload()}catch(_){}message('syncStatus',saved+'件確認済み。'+e.message+' 未確認の記録は保持します。',true)}finally{lock(false)}
 }
 async function remove(r){if(busy||!db||r.attempted||r.uploadState||!confirm('この試験記録を端末から削除しますか？'))return;lock(true);try{await deleteRecord(r.id);await reload();message('reviewStatus','試験記録を削除しました。')}catch(e){message('reviewStatus',e.message,true)}finally{lock(false)}}
 $('app').onchange=setKinds;$('issue').onclick=issue;$('save').onclick=save;$('provisional').onclick=()=>sync('PROVISIONAL');$('final').onclick=()=>sync('FINAL');setKinds();net();window.addEventListener('online',net);window.addEventListener('offline',net);document.addEventListener('visibilitychange',()=>{if(!document.hidden)net()});
 lock(true);open().then(async d=>{db=d;await reload();lock(false)}).catch(e=>{message('message',e.message,true);lock(true)});
 if('serviceWorker'in navigator){if(navigator.serviceWorker.controller)$('cacheState').textContent='オフライン起動準備済み（試験）';navigator.serviceWorker.register('./sw.js?v=101',{scope:'./'}).then(()=>navigator.serviceWorker.ready).then(()=>{$('cacheState').textContent=navigator.serviceWorker.controller?'オフライン起動準備済み（試験）':'準備完了。オンラインで一度開き直してください。'}).catch(()=>{if(!navigator.serviceWorker.controller)$('cacheState').textContent='オフライン起動の準備ができません。開いた画面内の端末保存のみ試してください。'});navigator.serviceWorker.addEventListener('controllerchange',()=>{$('cacheState').textContent='オフライン起動準備済み（試験）'})}else $('cacheState').textContent='このブラウザーではオフライン再起動に対応していません。';
})();

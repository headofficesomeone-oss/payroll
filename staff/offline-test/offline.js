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
 function deleteRecord(id){return new Promise((resolve,reject)=>{const t=db.transaction('items','readwrite');t.objectStore('items').delete(id);t.oncomplete=()=>resolve();t.onerror=t.onabort=()=>reject(Error('削除結果を確認できません。'))})}
 function authDisplay(){try{const v=cached(false);$('authState').textContent='前回の認証表示：'+v.staffId+' ／ '+(Date.now()<v.expires?'照合期限内（現在の状態は未確認）':'期限切れ')}catch(_){$('authState').textContent='認証情報なし（未照合記録のみ）'}}
 function net(){$('network').textContent=navigator.onLine?'ネットワーク接続あり（サーバー未確認）':'オフライン';authDisplay();showGrant()}
 function validGrant(g,app){return g&&g.type==='grant'&&g.app===app&&typeof g.grant==='string'&&g.grant.length<=1500&&Number.isSafeInteger(g.issued)&&Number.isSafeInteger(g.expires)&&g.expires>g.issued&&/^TEST[0-9]{3,6}$/.test(g.staffId)&&valid(g.fp)}
 function showGrant(){const app=$('app').value,g=grants[app];if(!validGrant(g,app)){ $('grant').textContent='前回確認情報なし';return}
  $('grant').textContent=(g.expires>Date.now()&&Date.now()>=g.issued?'確認期限内（現在の状態は未照合）':'確認期限切れ／時刻不一致')+' ／ '+time(g.expires)+' まで';
 }
 function setKinds(){const app=$('app').value;$('kind').replaceChildren();for(const [k,v] of Object.entries(kinds[app])){const o=document.createElement('option');o.value=k;o.textContent=v;$('kind').append(o)}showGrant()}
 function lock(b){busy=b;for(const id of ['issue','app','kind','save'])$(id).disabled=b||!db;for(const x of $('records').querySelectorAll('button'))x.disabled=b}
 function render(){const host=$('records');host.replaceChildren();$('count').textContent=records.length+'件（端末内のみ）';for(const r of records){const box=document.createElement('div');box.className='entry';const name=document.createElement('strong');name.textContent=kinds[r.app]?.[r.kind]||'不明な試験コード';const at=document.createElement('p');at.textContent=time(r.at)+' ／ '+(r.source==='PREVIOUS_CHECK'?'前回確認あり・未照合':'未認証／未照合');const status=document.createElement('p');status.textContent=r.review?'前回照合：'+r.review+'（未送信）':'未送信';const b=document.createElement('button');b.textContent='内容確認・サーバー照合';b.onclick=()=>review(r);const del=document.createElement('button');del.className='secondary';del.textContent='試験記録の削除';del.onclick=()=>remove(r);box.append(name,at,status,b,del);host.append(box)}lock(busy)}
 async function reload(){const all=await getAll();records=all.filter(x=>x.type==='draft').sort((a,b)=>b.at-a.at);grants={};for(const x of all)if(x.type==='grant'&&validGrant(x,x.app))grants[x.app]=x;render();showGrant()}
 async function request(op,data){if(!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(gas||''))throw Error('GAS接続設定を確認してください。');const rid=random(),ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),30000);try{const r=await fetch(gas,{method:'POST',body:new URLSearchParams({mode:'c6a_'+op+'_json',requestId:rid,...data}),mode:'cors',credentials:'omit',redirect:'follow',referrerPolicy:'no-referrer',signal:ctl.signal});if(!r.ok||!/^application\/json(?:\s*;|$)/i.test(r.headers.get('content-type')||''))throw Error('応答不正');const x=await r.json();if(x.requestId!==rid||x.operation!==op||x.version!=='1.0.0')throw Error('応答不正');return x}finally{clearTimeout(timer)}}
 async function signed(app,q){
  if(!navigator.onLine)throw Error('通信できません。記録は端末に保持します。');const v=cached(),key=await readKey();
  if(!key||!key.privateKey||key.privateKey.extractable!==false||key.privateKey.type!=='private'||typeof key.n!=='string')throw Error('登録済み端末鍵がありません。');
  const fp=await digest('C4A_RSA2048_E65537:'+key.n);if(fp!==v.fp)throw Error('端末鍵が一致しません。');
  const action=actions[app],target=v.staffId,offline=JSON.stringify(q);
  const p=await request('start',{modulus:key.n,ref:v.ref,app,action,target,offline});if(p.code!=='CHALLENGE'||!valid(p.tx)||!valid(p.challenge)||p.fingerprint!==fp)throw Error('照合開始失敗：'+p.code);
  const m=['C7A_OFFLINE_V1',p.tx,p.challenge,fp,v.ref,app,action,target,await digest(offline)].join('|');
  const r=await request('verify',{tx:p.tx,signature:b64(await crypto.subtle.sign('RSASSA-PKCS1-v1_5',key.privateKey,bytes('C7A_SIGN_V1|'+await digest(m))))});
  if(!['OFFLINE_GRANT_OK','OFFLINE_REVIEW_OK','OFFLINE_REVIEW_REQUIRED'].includes(r.code))throw Error(r.code==='SESSION_DENIED'?'自動認証をやり直してください。':r.code==='OFFLINE_DENIED'?'現在の認証・業務権限では照合できません。':'照合できません：'+r.code);
  if(r.staffId!==target||r.app!==app||r.action!==action)throw Error('応答不一致');return {r,v,fp};
 }
 async function issue(){if(busy||!db)return;lock(true);message('message','通信確認中…');const app=$('app').value;try{const {r,v,fp}=await signed(app,{op:'ISSUE'});const g={id:'grant-'+app,type:'grant',app,staffId:v.staffId,fp,issued:r.issued,expires:r.expires,grant:r.grant};if(r.code!=='OFFLINE_GRANT_OK'||!validGrant(g,app))throw Error('確認情報不正');await put(g);await reload();message('message','確認情報を端末に保存しました。')}catch(e){message('message',e.message,true)}finally{lock(false)}}
 async function save(){if(busy||!db)return;lock(true);const app=$('app').value,kind=$('kind').value,at=Date.now();try{
  if(!kinds[app]?.[kind])throw Error('記録種類を選択してください。');if(records.length>=100)throw Error('試験記録の上限100件です。');
  let hint=null;try{hint=cached(false)}catch(_){}
  const g=grants[app],match=validGrant(g,app)&&hint&&g.staffId===hint.staffId&&g.fp===hint.fp&&at>=g.issued;
  const r={id:random(),type:'draft',app,kind,at,source:match&&at<g.expires?'PREVIOUS_CHECK':'UNVERIFIED',owner:hint?.staffId||'',fp:hint?.fp||'',grant:match?g.grant:''};
  await put(r,true);await reload();message('message','端末内に保存しました（サーバーへ未送信）。');
 }catch(e){message('message',e.message,true)}finally{lock(false)}}
 async function review(r){if(busy||!db)return;const app=r.app;
  if(!actions[app]||!kinds[app]?.[r.kind]||!valid(r.id)||!Number.isSafeInteger(r.at)){message('reviewStatus','試験記録の形式が不正です。',true);return}
  let v;try{v=cached();if(r.owner&&r.owner!==v.staffId||r.fp&&r.fp!==v.fp)throw Error('記録時と現在の認証情報が異なります。管理者に確認してください。')}catch(e){message('reviewStatus',e.message,true);return}
  if(!confirm(kinds[app][r.kind]+' ／ '+time(r.at)+' の試験記録を照合しますか？（送信・登録はしません）'))return;
  lock(true);message('reviewStatus','サーバー照合中…');try{const d=await digest(JSON.stringify([r.id,app,r.kind,r.at,r.source,r.owner,r.fp]));const {r:x}=await signed(app,{op:'CHECK',grant:r.grant||'',digest:d});if(x.digest!==d||!['OFFLINE_REVIEW_OK','OFFLINE_REVIEW_REQUIRED'].includes(x.code))throw Error('照合結果不正。');await put({...r,review:x.code==='OFFLINE_REVIEW_OK'?'確認情報一致':'期限切れ・未確認等のため再確認対象'});await reload();message('reviewStatus','現在の認証・権限を確認しました。'+(x.code==='OFFLINE_REVIEW_OK'?'前回情報と一致。':'未認証・期限切れ等の記録として再確認が必要です。')+' 業務記録は未送信です。');}catch(e){message('reviewStatus',e.message+' 記録は削除しません。',true)}finally{lock(false)}}
 async function remove(r){if(busy||!db||!confirm('この試験記録を端末から削除しますか？'))return;lock(true);try{await deleteRecord(r.id);await reload();message('reviewStatus','試験記録を削除しました。')}catch(e){message('reviewStatus',e.message,true)}finally{lock(false)}}
 $('app').onchange=setKinds;$('issue').onclick=issue;$('save').onclick=save;setKinds();net();window.addEventListener('online',net);window.addEventListener('offline',net);document.addEventListener('visibilitychange',()=>{if(!document.hidden)net()});
 lock(true);open().then(async d=>{db=d;await reload();lock(false)}).catch(e=>{message('message',e.message,true);lock(true)});
 if('serviceWorker'in navigator){if(navigator.serviceWorker.controller)$('cacheState').textContent='オフライン起動準備済み（試験）';navigator.serviceWorker.register('./sw.js?v=100',{scope:'./'}).then(()=>navigator.serviceWorker.ready).then(()=>{$('cacheState').textContent=navigator.serviceWorker.controller?'オフライン起動準備済み（試験）':'準備完了。オンラインで一度開き直してください。'}).catch(()=>{if(!navigator.serviceWorker.controller)$('cacheState').textContent='オフライン起動の準備ができません。開いた画面内の端末保存のみ試してください。'});navigator.serviceWorker.addEventListener('controllerchange',()=>{$('cacheState').textContent='オフライン起動準備済み（試験）'})}else $('cacheState').textContent='このブラウザーではオフライン再起動に対応していません。';
})();

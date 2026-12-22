'use strict';
(()=>{
 const $=id=>document.getElementById(id),gas=window.REGISTER_PUBLIC_CONFIG?.gasUrl;
 const actions={KINTAI:'CLOCK',ACTION:'SUBMIT'},kinds={KINTAI:{CLOCK_IN:'出勤開始',BREAK_START:'休憩開始',CLOCK_OUT:'退勤'},ACTION:{MOVE:'移動開始',SUPPORT:'支援開始',OFFICE:'事務開始'}};
 const bytes=s=>new TextEncoder().encode(s),hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join(''),digest=async s=>hex(await crypto.subtle.digest('SHA-256',bytes(s))),random=()=>hex(crypto.getRandomValues(new Uint8Array(32)).buffer),valid=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x),b64=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
 const time=t=>new Date(t).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'});
 let db=null,busy=false,records=[],grants={},snapshot=null;
 function message(id,t,bad=false){$(id).textContent=t;$(id).className=bad?'bad':'ok'}
 function cached(requireActive=true){let v;try{v=JSON.parse(localStorage.getItem('samuwan_c5a_trial_display_v101'))}catch(_){}
  if(!v||v.v!==1||v.gas!==gas||!valid(v.ref)||!valid(v.fp)||!/^TEST[0-9]{3,6}$/.test(v.staffId)||!Number.isSafeInteger(v.expires)||requireActive&&Date.now()>=v.expires)throw Error('同じブラウザーで自動認証試験を行ってください。');return v;
 }
 const readKey=()=>new Promise((resolve,reject)=>{const r=indexedDB.open('samuwan_c4b_device_register_v100',1);r.onupgradeneeded=()=>r.transaction.abort();r.onerror=r.onblocked=()=>reject(Error('端末鍵を読み込めません。'));r.onsuccess=()=>{const d=r.result;try{const t=d.transaction('trial_keys','readonly'),q=t.objectStore('trial_keys').get('current');t.oncomplete=()=>{d.close();resolve(q.result)};t.onerror=t.onabort=()=>{d.close();reject(Error('端末鍵を読み込めません。'))}}catch(e){d.close();reject(e)}}});
 function open(){return new Promise((resolve,reject)=>{const r=indexedDB.open('samuwan_c7a_trial_v100',1);r.onupgradeneeded=()=>r.result.createObjectStore('items',{keyPath:'id'});r.onsuccess=()=>resolve(r.result);r.onerror=r.onblocked=()=>reject(Error('端末内ストレージを開けません。'))})}
 function getAll(){return new Promise((resolve,reject)=>{const t=db.transaction('items','readonly'),q=t.objectStore('items').getAll();t.oncomplete=()=>resolve(q.result);t.onerror=t.onabort=()=>reject(Error('読取に失敗しました。'))})}
 function put(v,add=false){return new Promise((resolve,reject)=>{const t=db.transaction('items','readwrite'),s=t.objectStore('items');if(add)s.add(v);else s.put(v);t.oncomplete=()=>resolve();t.onerror=t.onabort=()=>reject(Error('端末保存に失敗しました。記録を再確認してください。'))})}
 function deleteRecord(id){return new Promise((resolve,reject)=>{const t=db.transaction('items','readwrite');const store=t.objectStore('items'),q=store.get(id);q.onsuccess=()=>{const x=q.result;if(!x||x.attempted||x.uploadState){t.abort();return}store.delete(id);if(x.kind==='CLOCK_IN'){const duty=store.get('c8-duty');duty.onsuccess=()=>{if(duty.result?.generation===id)store.delete('c8-duty')}}};t.oncomplete=()=>resolve();t.onerror=t.onabort=()=>reject(Error('削除結果を確認できません。'))})}
 function authDisplay(){try{const v=cached(false);$('authState').textContent='前回の認証表示：'+v.staffId+' ／ '+(Date.now()<v.expires?'照合期限内（現在の状態は未確認）':'期限切れ')}catch(_){$('authState').textContent='認証情報なし（未照合記録のみ）'}}
 function net(){$('network').textContent=navigator.onLine?'ネットワーク接続あり（サーバー未確認）':'オフライン';authDisplay();showGrant()}
 function validGrant(g,app){return g&&g.type==='grant'&&g.app===app&&typeof g.grant==='string'&&g.grant.length<=1500&&Number.isSafeInteger(g.issued)&&Number.isSafeInteger(g.expires)&&g.expires>g.issued&&/^TEST[0-9]{3,6}$/.test(g.staffId)&&valid(g.fp)}
 function showGrant(){const app=$('app').value,g=grants[app];if(!validGrant(g,app)){ $('grant').textContent='前回確認情報なし';return}
  $('grant').textContent=(g.expires>Date.now()&&Date.now()>=g.issued?'確認期限内（現在の状態は未照合）':'確認期限切れ／時刻不一致')+' ／ '+time(g.expires)+' まで';
 }
 function setKinds(){const app=$('app').value;$('kind').replaceChildren();for(const [k,v] of Object.entries(kinds[app])){const o=document.createElement('option');o.value=k;o.textContent=v;$('kind').append(o)}showGrant()}
 function lock(b){busy=b;for(const id of ['issue','app','kind','save','provisional','final','mergeApp','mergeDate','syncList'])$(id).disabled=b||!db;for(const x of $('records').querySelectorAll('button'))x.disabled=b||x.dataset.noDelete==='true';mergeButton();if(b)$('masterFetch').disabled=true;if(db&&!b)void c8Render()}
 function render(){const host=$('records');host.replaceChildren();$('count').textContent=records.length+'件（端末内）';for(const r of records){const box=document.createElement('div');box.className='entry';const name=document.createElement('strong');name.textContent=kinds[r.app]?.[r.kind]||'不明な試験コード';const at=document.createElement('p');at.textContent=time(r.at)+' ／ '+(r.source==='PREVIOUS_CHECK'?'前回確認あり・未照合':'未認証／未照合');const status=document.createElement('p');status.textContent=r.uploadState==='VOID'?'重複除外済み・端末保持（本アップロードで再確認）':r.uploadState==='FINAL'?'本保存済み・端末保持（本アップロードで再確認）':r.uploadState==='PROVISIONAL'?'仮保存済み・端末保持':r.attempted?'送信結果未確認（再送可能）':'未送信';const del=document.createElement('button');del.className='secondary';del.textContent='試験記録の削除';del.dataset.noDelete=String(!!r.attempted||!!r.uploadState);del.onclick=()=>remove(r);box.append(name,at,status,del);host.append(box)}lock(busy)}
 async function reload(){const all=await getAll();records=all.filter(x=>x.type==='draft').sort((a,b)=>b.at-a.at);grants={};for(const x of all)if(x.type==='grant'&&validGrant(x,x.app))grants[x.app]=x;render();showGrant();await c8Render()}
 async function request(op,data){if(!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(gas||''))throw Error('GAS接続設定を確認してください。');const rid=random(),ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),30000);try{const r=await fetch(gas,{method:'POST',body:new URLSearchParams({mode:'c6a_'+op+'_json',requestId:rid,...data}),mode:'cors',credentials:'omit',redirect:'follow',referrerPolicy:'no-referrer',signal:ctl.signal});if(!r.ok||!/^application\/json(?:\s*;|$)/i.test(r.headers.get('content-type')||''))throw Error('応答不正');const x=await r.json();if(x.requestId!==rid||x.operation!==op||x.version!=='1.0.0')throw Error('応答不正');return x}finally{clearTimeout(timer)}}
 async function signed(app,q,expected){
  if(!navigator.onLine)throw Error('通信できません。記録は端末に保持します。');const v=cached();if(expected&&(v.staffId!==expected.staffId||v.fp!==expected.fp))throw Error('認証情報が変わりました。');const key=await readKey();
  if(!key||!key.privateKey||key.privateKey.extractable!==false||key.privateKey.type!=='private'||typeof key.n!=='string')throw Error('登録済み端末鍵がありません。');
  const fp=await digest('C4A_RSA2048_E65537:'+key.n);if(fp!==v.fp)throw Error('端末鍵が一致しません。');
  const action=actions[app],target=v.staffId,offline=JSON.stringify(q);
  const p=await request('start',{modulus:key.n,ref:v.ref,app,action,target,offline});if(p.code!=='CHALLENGE'||!valid(p.tx)||!valid(p.challenge)||p.fingerprint!==fp)throw Error('照合開始失敗：'+p.code);
  const m=['C7A_OFFLINE_V1',p.tx,p.challenge,fp,v.ref,app,action,target,await digest(offline)].join('|');
  const r=await request('verify',{tx:p.tx,signature:b64(await crypto.subtle.sign('RSASSA-PKCS1-v1_5',key.privateKey,bytes('C7A_SIGN_V1|'+await digest(m))))});
  if(!['OFFLINE_GRANT_OK','OFFLINE_REVIEW_OK','OFFLINE_REVIEW_REQUIRED','SYNC_OK','SYNC_LIST_OK','MERGE_OK','RESOLVE_OK','MASTER_OK'].includes(r.code))throw Error(r.code==='SESSION_DENIED'?'自動認証をやり直してください。':r.code==='OFFLINE_DENIED'?'現在の認証・業務権限では照合できません。':r.code==='SYNC_CONFLICT'?'重複または内容不一致です。記録を残して管理者に確認してください。':r.code==='SYNC_REVIEW'?'別端末との重複疑いがあります。未送信なら仮アップロードし、主端末で照合してください。':r.code==='SYNC_STALE'?'記録が変わりました。再照合してください。':r.code==='MASTER_DENIED'?'勤務候補を取得する権限または日付を確認してください。':r.code==='SYNC_DENIED'?'閲覧権限または主端末の登録を確認してください。':r.code==='SYNC_STATE'?'記録時刻・日付・送信期間を確認してください。':'照合できません：'+r.code);
  if(r.staffId!==target||r.app!==app||r.action!==action)throw Error('応答不一致');return {r,v,fp};
 }
 async function issue(){if(busy||!db)return;lock(true);message('message','通信確認中…');const app=$('app').value;try{const {r,v,fp}=await signed(app,{op:'ISSUE'});const g={id:'grant-'+app,type:'grant',app,staffId:v.staffId,fp,issued:r.issued,expires:r.expires,grant:r.grant};if(r.code!=='OFFLINE_GRANT_OK'||!validGrant(g,app))throw Error('確認情報不正');await put(g);await reload();message('message','確認情報を端末に保存しました。')}catch(e){message('message',e.message,true)}finally{lock(false)}}
 async function save(){if(busy||!db)return;lock(true);const app=$('app').value,kind=$('kind').value,at=Date.now();try{
  if(!kinds[app]?.[kind])throw Error('記録種類を選択してください。');if(records.length>=100)throw Error('試験記録の上限100件です。');
  let hint=null;try{hint=cached(false)}catch(_){}
  const g=grants[app],match=validGrant(g,app)&&hint&&g.staffId===hint.staffId&&g.fp===hint.fp&&at>=g.issued;
  const r={id:random(),type:'draft',app,kind,at,source:match&&at<g.expires?'PREVIOUS_CHECK':'UNVERIFIED',owner:hint?.staffId||'',fp:hint?.fp||'',grant:match?g.grant:''};
  if(app==='KINTAI'&&['CLOCK_IN','CLOCK_OUT'].includes(kind)){await c8SaveClock(r);c8Notify();}else await put(r,true);await reload();message('message','端末内に保存しました（未送信）。'+(kind==='CLOCK_IN'?' 前日以前の記録は本アップロードで確定してください。':['BREAK_START','CLOCK_OUT'].includes(kind)?' 仮アップロードを実行できます。':''));
  if(kind==='CLOCK_IN')void c8Fetch(false);else if(kind==='CLOCK_OUT')message('masterMessage','退勤記録と固有名詞の削除を端末に保存しました。');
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
   if(phase==='FINAL'&&['FINAL','VOID'].includes(ack.state)){store.delete(r.id);count++}else store.put({...x,uploadState:ack.state,attempted:true});
  }}
  t.oncomplete=()=>resolve(count);t.onabort=t.onerror=()=>reject(Error('サーバー保存後の端末更新結果が不明です。再送で確認してください。'));
 })}
 async function sync(phase){
  clearList();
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
    const results=new Map();for(const ack of x.records){if(!batch.some(z=>z.id===ack.id)||results.has(ack.id)||!valid(ack.digest)||!['PROVISIONAL','FINAL','VOID'].includes(ack.state)||phase==='FINAL'&&!['FINAL','VOID'].includes(ack.state))throw Error('保存結果不正。記録は保持します。');results.set(ack.id,ack)}
    removed+=await applyAck(batch,v,phase,results);saved+=batch.length;
   }
   await reload();message('syncStatus',saved+'件の'+(phase==='FINAL'?'本保存・重複除外を確認、端末から'+removed+'件削除しました。':'仮保存を確認しました。端末の記録は保持します。')+(mine.length>batchCount?' 残りは再度実行してください。':'')+(eligible.length>mine.length?' 認証の異なる記録は送信していません。':''));
  }catch(e){try{await reload()}catch(_){}message('syncStatus',saved+'件確認済み。'+e.message+' 未確認の記録は保持します。',true)}finally{lock(false)}
 }
 async function remove(r){if(busy||!db||r.attempted||r.uploadState||!confirm('この試験記録を端末から削除しますか？'))return;lock(true);try{await deleteRecord(r.id);c8Notify();await reload();message('reviewStatus','試験記録を削除しました。')}catch(e){message('reviewStatus',e.message,true)}finally{lock(false)}}

 function mergeButton(){const checked=$('serverRecords').querySelectorAll('input:checked');$('merge').disabled=busy||!db||!snapshot||!snapshot.primary||!checked.length||checked.length>10;for(const x of $('serverRecords').querySelectorAll('input'))x.disabled=busy;for(const x of $('pairRecords').querySelectorAll('button'))x.disabled=busy;}
 function clearList(){snapshot=null;$('serverRecords').replaceChildren();$('pairRecords').replaceChildren();$('listStatus').textContent='';mergeButton()}
 function selectedDay(){const str=$('mergeDate').value;if(!/^\d{4}-\d{2}-\d{2}$/.test(str))throw Error('日付を指定してください。');const d=Date.parse(str+'T00:00:00+09:00');if(!Number.isFinite(d))throw Error('日付が不正です。');return day(d)}
 async function loadList(){
  if(busy||!db)return;clearList();lock(true);const app=$('mergeApp').value;
  try{const d=selectedDay();message('listStatus','照合中…');const {r,v}=await signed(app,{op:'LIST',day:d});
   if(document.hidden||!navigator.onLine)throw Error('画面を開いて再照合してください。');
   if(r.code!=='SYNC_LIST_OK'||r.day!==d||typeof r.primary!=='boolean'||!valid(r.revision)||!Array.isArray(r.records)||r.records.length>900||!Array.isArray(r.pairs)||r.pairs.length>50||typeof r.morePairs!=='boolean'||!r.primary&&r.pairs.length)throw Error('照合応答不正');
   const itemOk=x=>x&&valid(x.id)&&valid(x.digest)&&kinds[app]?.[x.kind]&&Number.isSafeInteger(x.at)&&['PROVISIONAL','FINAL','VOID'].includes(x.state)&&['SELF','OTHER'].includes(x.source)&&typeof x.review==='boolean'&&typeof x.canFinalize==='boolean'&&(!x.canFinalize||!x.review&&x.state==='PROVISIONAL');
   const seen=new Set();for(const x of r.records){if(!itemOk(x)||seen.has(x.id)||day(x.at)!==d||!r.primary&&(x.source!=='SELF'||x.canFinalize))throw Error('照合応答不正');seen.add(x.id)}
   for(const p of r.pairs){const l=p.left,rr=p.right;if(!itemOk(l)||!itemOk(rr)||l.id===rr.id||l.kind!==rr.kind||l.state==='VOID'||rr.state==='VOID'||!l.review||!rr.review||Math.abs(l.at-rr.at)>120000||![day(l.at),day(rr.at)].includes(d)||![p.canExcludeLeft,p.canExcludeRight,p.canDistinct].every(x=>typeof x==='boolean')||p.canExcludeLeft&&l.state!=='PROVISIONAL'||p.canExcludeRight&&rr.state!=='PROVISIONAL'||p.canDistinct&&(l.at===rr.at||l.state!=='PROVISIONAL'&&rr.state!=='PROVISIONAL'))throw Error('重複照合応答不正')}
   const current=cached();if(current.fp!==v.fp||current.staffId!==v.staffId)throw Error('認証情報が変わりました。');
   snapshot={v,app,day:d,revision:r.revision,primary:r.primary,records:r.records,pairs:r.pairs};message('listStatus',(r.primary?'主端末：本人の全端末':'追加端末：この端末のみ')+' ／ '+r.records.length+'件');
   for(const x of r.records){const box=document.createElement('div');box.className='entry';const label=document.createElement('label');if(x.canFinalize){const check=document.createElement('input');check.type='checkbox';check.value=x.id;check.onchange=mergeButton;label.append(check)}const title=document.createElement('strong');title.textContent=kinds[app][x.kind]+' ／ '+time(x.at);label.append(title);const info=document.createElement('p');info.textContent=(x.source==='SELF'?'この端末':'別端末')+' ／ '+(x.state==='FINAL'?'本保存':x.state==='VOID'?'重複除外（履歴保持）':'仮保存')+(x.review?' ／ 重複疑い・要確認':'');if(x.review)info.className='bad';box.append(label,info);$('serverRecords').append(box)}
   const host=$('pairRecords');
   if(!r.pairs.length){const p=document.createElement('p');p.textContent=r.primary?'比較対象はありません。':'主端末で確認してください。';host.append(p)}
   for(const p of r.pairs){
    const box=document.createElement('div');box.className='entry pair';const text=document.createElement('strong');text.textContent=kinds[app][p.left.kind];box.append(text);
    for(const [i,x] of [[1,p.left],[2,p.right]]){const t=document.createElement('p');t.textContent=i+'：'+time(x.at)+' ／ '+(x.source==='SELF'?'この端末':'別端末')+' ／ '+(x.state==='FINAL'?'本保存':'仮保存');box.append(t)}
    const add=(name,decision,subject,other)=>{const b=document.createElement('button');b.className='secondary';b.textContent=name;b.onclick=()=>resolvePair(decision,subject,other);box.append(b)};
    if(p.canExcludeRight)add('①を残す・②を重複除外','VOID',p.right,p.left);
    if(p.canExcludeLeft)add('②を残す・①を重複除外','VOID',p.left,p.right);
    if(p.canDistinct)add('異なる行動：両方を残す','DISTINCT',p.left.state==='PROVISIONAL'?p.left:p.right,p.left.state==='PROVISIONAL'?p.right:p.left);
    if(!p.canExcludeLeft&&!p.canExcludeRight&&!p.canDistinct){const t=document.createElement('p');t.className='muted';t.textContent='訂正権限または記録状態により操作できません。管理者に確認してください。';box.append(t)}
    host.append(box);
   }
   if(r.morePairs){const t=document.createElement('p');t.textContent='ほかにも比較対象があります。処理後に再照合してください。';host.append(t)}
  }catch(e){clearList();message('listStatus',e.message,true)}finally{lock(false)}
 }
 async function resolvePair(decision,subject,other){
  if(busy||!snapshot||!snapshot.primary)return;const s=snapshot;
  if(!confirm((decision==='VOID'?'以下の記録を重複除外します。元の履歴は残ります。':'2件を異なる行動として扱います。')+'\n対象：'+time(subject.at)+'\n比較：'+time(other.at)+'\nよろしいですか？'))return;
  lock(true);
  try{const q={op:'RESOLVE',day:s.day,revision:s.revision,confirmed:true,decision,subject:{id:subject.id,digest:subject.digest},other:{id:other.id,digest:other.digest}};message('listStatus','訂正を保存中…');
   const {r}=await signed(s.app,q,s.v);if(r.code!=='RESOLVE_OK'||r.day!==s.day||r.primary!==true||r.decision!==decision||r.batchDigest!==await digest(JSON.stringify(q)))throw Error('訂正結果を確認できません。再照合してください。');
   clearList();message('listStatus',(decision==='VOID'?'重複除外':'別記録確認')+'を保存しました。再照合してください。');
  }catch(e){clearList();message('listStatus',e.message,true)}finally{lock(false)}
 }
 async function merge(){
  if(busy||!snapshot||!snapshot.primary)return;const s=snapshot,ids=[...$('serverRecords').querySelectorAll('input:checked')].map(x=>x.value),items=s.records.filter(x=>x.canFinalize&&ids.includes(x.id));
  if(!items.length||items.length!==ids.length||items.length>10)return;
  if(!confirm('選択した'+items.length+'件を本保存しますか？ 元の端末の記録は直接削除しません。\n'+items.map(x=>kinds[s.app][x.kind]+' '+time(x.at)).join('\n')))return;
  lock(true);
  try{const q={op:'MERGE',day:s.day,confirmed:true,revision:s.revision,records:items.map(x=>({id:x.id,digest:x.digest}))};message('listStatus','確定処理中…');
   const {r}=await signed(s.app,q,s.v);if(r.code!=='MERGE_OK'||r.day!==s.day||r.primary!==true||r.count!==items.length||r.batchDigest!==await digest(JSON.stringify(q)))throw Error('確定結果を確認できません。再照合してください。');
   clearList();message('listStatus',r.count+'件の本保存を確認しました。再照合して確認できます。');
  }catch(e){clearList();message('listStatus',e.message,true)}finally{lock(false)}
 }

 // C8 demo names are stored separately from immutable code-only drafts.
 // Clock save and the duty/cache lifecycle are one IndexedDB transaction.
 const C8_KEY='c8-duty',C8_PING='samuwan_c8_duty_changed';
 let c8Busy=false,c8Epoch=0;
 function c8SaveClock(r){return new Promise((resolve,reject)=>{
  const t=db.transaction('items','readwrite'),store=t.objectStore('items');
  store.add(r);
  if(r.kind==='CLOCK_IN')store.put({id:C8_KEY,type:'c8-duty',generation:r.id,day:day(r.at),started:r.at,owner:r.owner,fp:r.fp,fetchId:'',master:null});
  else store.delete(C8_KEY);
  t.oncomplete=resolve;t.onabort=t.onerror=()=>reject(Error('打刻とマスター状態の保存に失敗しました。再確認してください。'));
 })}
 function c8Change(fn){return new Promise((resolve,reject)=>{
  const t=db.transaction('items','readwrite'),store=t.objectStore('items'),q=store.get(C8_KEY);let value;
  q.onsuccess=()=>{try{const prev=q.result,valueNext=fn(prev);value=valueNext;if(valueNext!==prev){if(valueNext)store.put(valueNext);else store.delete(C8_KEY)}}catch(e){t.abort()}};
  t.oncomplete=()=>resolve(value);t.onabort=t.onerror=()=>reject(Error('マスター状態を確認できません。'));
 })}
 function c8Notify(){try{localStorage.setItem(C8_PING,random())}catch(_){}}
 function c8Hint(){try{return cached(false)}catch(_){return null}}
 function c8DutyOk(x,now){return x&&x.id===C8_KEY&&x.type==='c8-duty'&&valid(x.generation)&&Number.isSafeInteger(x.started)&&x.started<=now&&day(x.started)===day(now)&&x.day===day(now)}
 function c8Owner(x,v){return !!x&&!!v&&x.owner===v.staffId&&x.fp===v.fp}
 function c8MasterOk(m,x,now){
  return m&&m.version==='C8-DEMO-1'&&m.staffId===x.owner&&m.fp===x.fp&&m.day===x.day&&m.duty===x.generation&&Number.isSafeInteger(m.issued)&&m.issued<=now&&Number.isSafeInteger(m.expires)&&m.expires>now&&m.expires<=(x.day+1)*86400000-9*3600000&&Array.isArray(m.candidates)&&m.candidates.length===2&&m.candidates.every((z,i)=>z&&z.id==='TC-'+x.owner+'-0'+(i+1)&&z.shift==='TS-'+x.owner+'-'+x.day+'-0'+(i+1)&&z.label==='試験利用者'+(i===0?'A':'B'));
 }
 function c8Clean(x,v,now){
  if(!c8DutyOk(x,now))return undefined;
  if((x.master||x.fetchId)&&(!c8Owner(x,v)||x.master&&!c8MasterOk(x.master,x,now)))return {...x,fetchId:'',master:null};
  return x;
 }
 function c8Install(x,chosen,m,v,now){
  if(!c8DutyOk(x,now)||x.generation!==chosen.generation||x.fetchId!==chosen.fetchId||!c8Owner(x,v)||!c8MasterOk(m,x,now))throw Error('勤務状態変更');
  return {...x,fetchId:'',master:m};
 }
 function c8Hide(){c8Epoch++;$('masterCandidates').replaceChildren();$('masterFetch').disabled=true}
 async function c8Render(){
  c8Hide();const epoch=c8Epoch;if(!db||document.hidden)return;
  try{const now=Date.now(),v=c8Hint(),x=await c8Change(prev=>c8Clean(prev,v,now));if(epoch!==c8Epoch||document.hidden)return;
   if(!x){$('masterState').textContent='勤務外：固有名詞のマスターなし';return}
   const sameOwner=c8Owner(x,c8Hint()),unbound=!x.owner&&!x.fp;
   if(!sameOwner&&!unbound){$('masterState').textContent='認証が異なるため表示できません。';return}
   $('masterFetch').disabled=c8Busy||busy||!navigator.onLine;
   if(!sameOwner||!c8MasterOk(x.master,x,Date.now())){$('masterState').textContent='勤務中：候補未取得（コード・時刻の記録は可能）';return}
   $('masterState').textContent='勤務中：試験候補 '+x.master.candidates.length+'件 ／ '+time(x.master.expires)+' まで（現在の権限は未照合）';
   for(const z of x.master.candidates){const line=document.createElement('p');line.textContent=z.label+' ／ '+z.id;$('masterCandidates').append(line)}
  }catch(e){if(epoch===c8Epoch)$('masterState').textContent='マスターの状態を確認できません。表示を停止しました。'}
 }
 async function c8Fetch(manual=true){
  if(!db||c8Busy)return;c8Busy=true;c8Hide();let chosen=null;
  try{
   if(!navigator.onLine)throw Error('オフラインのため取得できません。打刻は保存済みです。');
   const v=cached(),now=Date.now(),duty=await c8Change(x=>c8Clean(x,c8Hint(),now));
   if(!c8DutyOk(duty,now))throw Error('先に出勤開始を記録してください。');
   if(!c8Owner(duty,v)&&(!manual||duty.owner||duty.fp||!confirm('未認証時の出勤記録に、現在の試験職員を紐付けて候補を取得しますか？')))throw Error('本人確認後、勤務中の候補を再確認してください。');
   const fetchId=random();
   chosen=await c8Change(x=>{
    if(!c8DutyOk(x,Date.now())||x.generation!==duty.generation||x.owner!==duty.owner||x.fp!==duty.fp)throw Error('勤務状態変更');
    return {...x,owner:v.staffId,fp:v.fp,fetchId,master:null};
   });c8Notify();message('masterMessage','試験候補を取得中…');
   const q={op:'MASTER_GET',day:chosen.day,duty:chosen.generation},{r}=await signed('KINTAI',q,v);
   const m={version:r.masterVersion,staffId:r.staffId,fp:r.fp,day:r.day,duty:r.duty,issued:r.issued,expires:r.expires,candidates:r.candidates};
   if(r.code!=='MASTER_OK'||!c8Owner(chosen,c8Hint())||!c8MasterOk(m,chosen,Date.now()))throw Error('候補取得結果が一致しません。');
   await c8Change(x=>c8Install(x,chosen,m,c8Hint(),Date.now()));c8Notify();message('masterMessage','試験候補の取得処理が終了しました。現在の勤務状態は上部に表示します。');
  }catch(e){if(chosen)try{await c8Change(x=>x?.generation===chosen.generation&&x.fetchId===chosen.fetchId?{...x,fetchId:'',master:null}:x);c8Notify()}catch(_){}message('masterMessage',e.message||'候補を取得できません。',true)}
  finally{c8Busy=false;await c8Render()}
 }
 $('app').onchange=setKinds;$('issue').onclick=issue;$('save').onclick=save;$('provisional').onclick=()=>sync('PROVISIONAL');$('final').onclick=()=>sync('FINAL');$('mergeDate').value=new Date(Date.now()+9*3600000).toISOString().slice(0,10);$('mergeApp').onchange=clearList;$('mergeDate').onchange=clearList;$('syncList').onclick=loadList;$('merge').onclick=merge;$('masterFetch').onclick=()=>c8Fetch();setKinds();net();window.addEventListener('online',()=>{net();void c8Render()});window.addEventListener('offline',()=>{clearList();net();void c8Render()});window.addEventListener('storage',e=>{if(e.key==='samuwan_c5a_trial_display_v101'){clearList();void c8Render()}if(e.key===C8_PING)void c8Render()});document.addEventListener('visibilitychange',()=>{clearList();c8Hide();if(!document.hidden){net();void c8Render()}});setInterval(()=>{if(!document.hidden&&db)void c8Render()},30000);
 lock(true);open().then(async d=>{db=d;await reload();lock(false)}).catch(e=>{message('message',e.message,true);lock(true)});
 if('serviceWorker'in navigator){if(navigator.serviceWorker.controller)$('cacheState').textContent='オフライン起動準備済み（試験）';navigator.serviceWorker.register('./sw.js?v=104',{scope:'./'}).then(()=>navigator.serviceWorker.ready).then(()=>{$('cacheState').textContent=navigator.serviceWorker.controller?'オフライン起動準備済み（試験）':'準備完了。オンラインで一度開き直してください。'}).catch(()=>{if(!navigator.serviceWorker.controller)$('cacheState').textContent='オフライン起動の準備ができません。開いた画面内の端末保存のみ試してください。'});navigator.serviceWorker.addEventListener('controllerchange',()=>{$('cacheState').textContent='オフライン起動準備済み（試験）'})}else $('cacheState').textContent='このブラウザーではオフライン再起動に対応していません。';
})();

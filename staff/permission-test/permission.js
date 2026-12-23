'use strict';
(()=>{
 const $=id=>document.getElementById(id),apps={PORTAL:['OPEN'],TRAINING:['VIEW','SUBMIT','ASSIGN','APPROVE','ISSUE'],KINTAI:['CLOCK','VIEW','EDIT','APPROVE'],ACTION:['SUBMIT','VIEW','EDIT','APPROVE'],SHIFT:['VIEW','MANAGE'],SERVICE_RECORD:['SUBMIT','VIEW','EDIT','REVIEW'],EXPENSE:['SUBMIT','VIEW','EDIT','APPROVE'],VEHICLE:['SUBMIT','VIEW','EDIT'],PAYROLL:['VIEW','EDIT','APPROVE','ISSUE'],MASTER:['VIEW','EDIT']};
 const labels={PORTAL:'ポータル',TRAINING:'研修・任命',KINTAI:'勤怠',ACTION:'行動記録',SHIFT:'シフト',SERVICE_RECORD:'支援記録',EXPENSE:'経費',VEHICLE:'車両',PAYROLL:'給与',MASTER:'マスター',OPEN:'起動',VIEW:'閲覧',SUBMIT:'入力・提出',EDIT:'修正',APPROVE:'承認',ISSUE:'発行',ASSIGN:'依頼',CLOCK:'打刻',MANAGE:'管理',REVIEW:'確認'};
 const reasons={TEMP_ALLOW:'期限付き権限による許可',TEMP_EXPIRED:'期限付き権限の有効期限が切れました',DEFAULT_DENY:'この操作の利用権限がありません（許可未設定）',OWN_SCOPE_ONLY:'認証職員IDと対象職員IDが異なります。本人の情報のみ利用できます',EXPLICIT_DENY:'この操作は管理者の設定により制限されています（明示拒否）',SELF_APPROVAL:'自分自身の申請は承認・確認できません（自己承認・自己確認禁止）',EXPLICIT_ALLOW:'明示許可',DEV_TRIAL:'開発者試験全権',UNKNOWN_TARGET:'対象不明'};
 const bytes=s=>new TextEncoder().encode(s),hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join(''),random=()=>hex(crypto.getRandomValues(new Uint8Array(32)).buffer),valid=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x),b64=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
 const gas=window.REGISTER_PUBLIC_CONFIG?.gasUrl;
 const read=()=>new Promise((resolve,reject)=>{const r=indexedDB.open('samuwan_c4b_device_register_v100',1);r.onupgradeneeded=()=>r.transaction.abort();r.onerror=r.onblocked=()=>reject(Error('端末鍵を読み込めません。'));r.onsuccess=()=>{const db=r.result;try{const t=db.transaction('trial_keys','readonly'),q=t.objectStore('trial_keys').get('current');t.oncomplete=()=>{db.close();resolve(q.result)};t.onerror=t.onabort=()=>{db.close();reject(Error('端末鍵を読み込めません。'))}}catch(e){db.close();reject(e)}}});
 function options(id,values){const n=$(id);n.replaceChildren();for(const v of values){const o=document.createElement('option');o.value=v;o.textContent=labels[v]||v;n.append(o)}}
 // C6c Ver1.0.1: form restoration can change a select without a change event.
 // Keep the action list derived from the actual app selection, not an old event.
 let lastSelection=null;
 const clear=()=>{resetDelegation();$('result').textContent='';$('detail').textContent=''};
 const selection=()=>({app:$('app').value,action:$('action').value,target:$('target').value.trim().toUpperCase()});
 const selectionKey=x=>JSON.stringify([x.app,x.action,x.target]);
 function syncSelection(){
  const ae=$('app'),oe=$('action');let repaired=false;
  if(!Object.prototype.hasOwnProperty.call(apps,ae.value)){ae.value='PORTAL';repaired=true;}
  const allowed=apps[ae.value],previous=oe.value,actual=Array.from(oe.options,o=>o.value);
  if(actual.length!==allowed.length||actual.some((v,i)=>v!==allowed[i])){
   options('action',allowed);oe.value=allowed.includes(previous)?previous:allowed[0];repaired=true;
  }else if(!allowed.includes(oe.value)){oe.value=allowed[0];repaired=true;}
  const current=selection(),key=selectionKey(current),changed=lastSelection!==null&&lastSelection!==key;
  if(repaired||changed)clear();
  lastSelection=key;
  return {current,repaired,changed};
 }
 const recheck=()=>{refreshAuth();syncSelection()};
 const recheckAfterRestore=()=>{recheck();requestAnimationFrame(recheck);setTimeout(recheck,0)};
 function sameSelection(current){return selectionKey(selection())===selectionKey(current)}
 function promptRecheck(){ $('result').textContent='業務アプリに合わせて操作候補を更新しました。操作を確認して、もう一度照合してください。';$('result').className='bad'; }
 function cached(){let v;try{v=JSON.parse(localStorage.getItem(cacheName))}catch(_){}if(!v||v.v!==1||v.gas!==gas||!valid(v.ref)||!valid(v.fp)||!/^TEST[0-9]{3,6}$/.test(v.staffId)||!Number.isSafeInteger(v.expires)||Date.now()>=v.expires)throw Error('先に同じブラウザーで自動認証試験を実行してください。');return v}
 // C6c Ver1.0.2: returning from the authentication page may restore old DOM.
 // Refresh only local session display on lifecycle events; server checks remain mandatory.
 const cacheName='samuwan_c5a_trial_display_v101';
 let auth=null,lastStaff='',busy=false;
 const authKey=v=>v?JSON.stringify([v.staffId,v.fp,v.ref,v.expires]):'';
 function sameAuth(v){try{return authKey(cached())===authKey(v)}catch(_){return false}}
 function refreshAuth(){
  let next=null,status;
  try{next=cached();status='前回の認証表示：'+next.staffId+'（現在の状態は照合時に確認）';}
  catch(e){status=e.message;}
  if(authKey(auth)!==authKey(next)){
   clear();
   if(next&&next.staffId!==lastStaff){$('target').value=next.staffId;lastStaff=next.staffId;}
  }
  auth=next;if($('status').textContent!==status)$('status').textContent=status;
  updateControls();
  return auth;
 }
 function assertCurrent(current,v){
  if(!sameSelection(current))throw Error('選択内容が変わりました。もう一度実行してください。');
  if(!sameAuth(v))throw Error('認証状態が変わりました。もう一度照合・管理状態の確認をしてください。');
 }
 async function request(op,data){if(!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(gas||''))throw Error('GAS接続設定を確認してください。');const rid=random(),ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),30000);try{const r=await fetch(gas,{method:'POST',body:new URLSearchParams({mode:'c6a_'+op+'_json',requestId:rid,...data}),mode:'cors',credentials:'omit',redirect:'follow',referrerPolicy:'no-referrer',signal:ctl.signal});if(!r.ok||!/^application\/json(?:\s*;|$)/i.test(r.headers.get('content-type')||''))throw Error('応答不正');const x=await r.json();if(x.requestId!==rid||x.operation!==op||x.version!=='1.0.0')throw Error('応答不正');return x}finally{clearTimeout(timer)}}
 async function signed(delegate,current){const {app,action,target}=current;if(!apps[app]?.includes(action)||!sameSelection(current))throw Error('業務アプリ・操作を確認して、もう一度実行してください。');const v=cached(),key=await read();assertCurrent(current,v);if(!/^TEST[0-9]{3,6}$/.test(target))throw Error('試験職員IDを入力してください。');if(!key||!key.privateKey||key.privateKey.extractable!==false||key.privateKey.type!=='private'||typeof key.n!=='string')throw Error('端末鍵を確認できません。');const fp=hex(await crypto.subtle.digest('SHA-256',bytes('C4A_RSA2048_E65537:'+key.n)));if(fp!==v.fp)throw Error('認証した端末鍵が一致しません。');assertCurrent(current,v);const p=await request('start',{modulus:key.n,ref:v.ref,app,action,target,...(delegate!==undefined?{delegate}:{})});if(p.code!=='CHALLENGE'||!valid(p.tx)||!valid(p.challenge)||p.fingerprint!==fp)throw Error('照合開始失敗：'+p.code);const m=[delegate===undefined?'C6A_PERMISSION_PROOF_V1':'C6C_DELEGATION_V1',p.tx,p.challenge,fp,v.ref,app,action,target,...(delegate===undefined?[]:[hex(await crypto.subtle.digest('SHA-256',bytes(delegate)))])].join('|');const signature=b64(await crypto.subtle.sign('RSASSA-PKCS1-v1_5',key.privateKey,bytes((delegate===undefined?'C6A_SIGN_V1|':'C6C_SIGN_V1|')+hex(await crypto.subtle.digest('SHA-256',bytes(m))))));assertCurrent(current,v);const r=await request('verify',{tx:p.tx,signature});return {r,v,app,action,target}}
 async function check(current){const {r,v,app,action,target}=await signed(undefined,current);assertCurrent(current,v);if(['PERMISSION_ALLOWED','PERMISSION_DENIED'].includes(r.code)){if(r.reason==='UNKNOWN_TARGET'){ $('result').textContent='拒否：対象不明';$('result').className='bad';return }if(r.app!==app||r.action!==action||r.target!==target||r.staffId!==v.staffId)throw Error('照合結果不一致');$('result').textContent=r.code==='PERMISSION_ALLOWED'?'許可（試験）':'拒否（試験）';$('result').className=r.code==='PERMISSION_ALLOWED'?'ok':'bad';$('detail').textContent=(reasons[r.reason]||r.reason)+' ／ '+(r.mode==='DEVELOPMENT'?'開発':'本番相当')+' ／ '+r.staffId+' → '+target+(r.reason==='TEMP_ALLOW'&&Number.isSafeInteger(r.expiresAt)?' ／ '+new Date(r.expiresAt).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'})+' まで（日本時間）':'');return}throw Error(r.code==='SESSION_DENIED'?'現在の認証・端末登録状態では利用できません。自動認証試験を確認し、必要に応じて管理者へ連絡してください。':r.code==='EXPIRED'?'照合の有効期限が切れました。もう一度照合してください。':'照合できません：'+r.code+'。自動認証試験を確認してください。')}

 let inspected=null;
 function resetDelegation(){inspected=null;$('delegateEditor').hidden=true;$('delegationStatus').textContent='';for(const id of ['issue','change','revoke'])$(id).disabled=true;}
 function msg(t,bad=false){$('delegationStatus').textContent=t;$('delegationStatus').className=bad?'bad':'ok'}
 function calc(){const now=Date.now(),day=Math.floor((now+9*3600000)/86400000)*86400000-9*3600000,p=$('preset').value;return p==='TODAY'?day+86400000-1000:p==='TOMORROW'?day+2*86400000-1000:now+({'1H':3600000,'4H':14400000,'7D':7*86400000-60000}[p]||0)}
 const jst=t=>new Date(t+9*3600000).toISOString().slice(0,19);
 $('preset').onchange=()=>{if($('preset').value!=='CUSTOM')$('until').value=jst(calc())};$('until').oninput=()=>{$('preset').value='CUSTOM'};
 const controls=['check','inspect','app','action','target','scope','preset','until','why','issue','change','revoke'];
 function updateControls(){
  for(const id of controls)$(id).disabled=busy;
  $('check').disabled=$('inspect').disabled=busy||!auth;
  for(const [id,op] of [['issue','ISSUE'],['change','CHANGE'],['revoke','REVOKE']])$(id).disabled=busy||!auth||inspected?.allowed?.[op]!==true;
 }
 function toggle(b){busy=b;refreshAuth();}
 async function delegateAct(op){
  if(busy||!refreshAuth())return;
  const {current,repaired,changed}=syncSelection();
  if(repaired||changed){msg('業務アプリ・操作・対象を確認して、もう一度「管理できる権限を確認」を押してください。',true);return;}
  const old=inspected;
  if(op!=='INSPECT'&&(!old||old.allowed[op]!==true||old.app!==current.app||old.action!==current.action||old.target!==current.target))return;
  let q={op,scope:'NONE',expiresAt:0,revision:old?.revision||'INITIAL',reason:op==='INSPECT'?'照会':$('why').value.trim()};
  if(op!=='INSPECT'){if(!q.reason){msg('操作理由を入力してください。',true);return}
   if(op!=='REVOKE'){q.scope=$('scope').value;q.expiresAt=Date.parse($('until').value+'+09:00');if(!Number.isSafeInteger(q.expiresAt)||q.expiresAt<=Date.now()||q.expiresAt-Date.now()>7*86400000){msg('終了日時を現在より後、7日以内で指定してください。',true);return}}
   if(!confirm('対象職員 '+$('target').value+' の期限付き権限を変更しますか？（試験）'))return;
  }
  resetDelegation();toggle(true);msg('サーバーで確認中…');
  try{const {r,v,app,action,target}=await signed(JSON.stringify(q),current);
   assertCurrent(current,v);
   if(!['DELEGATION_INFO','DELEGATION_OK'].includes(r.code))throw Error(({DELEGATION_DENIED:'この管理操作は許可されていません。',STALE:'設定が変わりました。再確認してください。',STATE:'有効期限を確認してください。',SESSION_DENIED:'自動認証試験を確認してください。'})[r.code]||'処理結果を確認できません。再操作前に管理状態を確認してください。');
   if(r.staffId!==v.staffId||r.app!==app||r.action!==action||r.target!==target)throw Error('応答不一致');
   if(op==='INSPECT'&&r.code==='DELEGATION_INFO'){if(typeof r.revision!=='string'||!r.allowed)throw Error('応答不正');inspected=r;const can=['ISSUE','CHANGE','REVOKE'].some(k=>r.allowed[k]===true);
    msg(r.ownerProtected?'所有者が設定した期限付き権限のため変更・解除できません。':(r.active?'有効：'+(r.scope==='ALL'?'全員分':'本人のみ')+' ／ '+new Date(r.expiresAt).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'})+' まで':'有効な期限付き権限なし')+(can?'':' ／ 操作できません。'));
    if(can){$('delegateEditor').hidden=false;$('scope').value=r.active?r.scope:'OWN';$('preset').value=r.active?'CUSTOM':'TODAY';$('until').value=jst(r.active?r.expiresAt:calc());$('why').value='';}
   }else if(op!=='INSPECT'&&r.code==='DELEGATION_OK'){msg('変更しました。続ける場合は管理できる権限を再確認してください。');}
   else throw Error('応答不正');
  }catch(e){refreshAuth();msg(e.message,true)}finally{toggle(false)}
 }
 $('inspect').onclick=()=>delegateAct('INSPECT');$('issue').onclick=()=>delegateAct('ISSUE');$('change').onclick=()=>delegateAct('CHANGE');$('revoke').onclick=()=>delegateAct('REVOKE');
 $('check').onclick=async()=>{if(busy||!refreshAuth())return;const {current,repaired,changed}=syncSelection();if(repaired||changed){promptRecheck();return;}clear();toggle(true);try{await check(current)}catch(e){refreshAuth();$('result').textContent=e.message;$('result').className='bad'}finally{toggle(false)}};
 // Initialise after all event handlers/state exist, then resynchronise on restoration and use.
 options('app',Object.keys(apps));
 recheck();
 for(const id of ['app','action']){for(const evt of ['input','change','focus','pointerdown'])$(id).addEventListener(evt,recheck);}
 $('target').addEventListener('input',recheck);
 window.addEventListener('pageshow',recheckAfterRestore);
 window.addEventListener('focus',recheck);
 window.addEventListener('storage',e=>{if(e.key===cacheName||e.key===null)recheck();});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)recheck();});
})();

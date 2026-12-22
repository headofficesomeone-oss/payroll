'use strict';
(()=>{
 const $=id=>document.getElementById(id),g=window.SamuwanGatewayC9;
 const labels={PORTAL:'ポータル',TRAINING:'研修・任命',KINTAI:'勤怠',ACTION:'行動記録',SHIFT:'シフト',SERVICE_RECORD:'支援記録',EXPENSE:'経費',VEHICLE:'車両',PAYROLL:'給与',MASTER:'マスター',OPEN:'起動',VIEW:'閲覧',SUBMIT:'入力・提出',EDIT:'修正',APPROVE:'承認',ISSUE:'発行',ASSIGN:'依頼',CLOCK:'打刻',MANAGE:'管理',REVIEW:'確認'};
 const reasons={DEFAULT_DENY:'利用権限がありません（許可未設定）',OWN_SCOPE_ONLY:'対象職員IDが認証職員IDと異なります（本人のみ）',EXPLICIT_DENY:'管理者設定による明示拒否',SELF_APPROVAL:'自己承認・自己確認は禁止です',EXPLICIT_ALLOW:'明示許可',DEV_TRIAL:'開発者試験全権',TEMP_ALLOW:'期限付き許可',TEMP_EXPIRED:'期限付き権限の期限切れ',RESOURCE_UNAVAILABLE:'試験対象を確認できません'};
 let generation=0,running=false;
 function clear(){generation++;$('result').textContent='';$('detail').textContent=''}
 function options(id,values){const n=$(id);n.replaceChildren();for(const v of values){const o=document.createElement('option');o.value=v;o.textContent=labels[v];n.append(o)}}
 function display(){try{const v=g.getDisplay();$('status').textContent='前回の認証表示：'+v.staffId+'（現在の状態は接続時に確認）';if(!$('target').value)$('target').value=v.staffId;$('check').disabled=running}catch(e){$('status').textContent=e.message;$('check').disabled=true}}
 options('app',Object.keys(g.apps));options('action',g.apps[$('app').value]);
 $('app').onchange=()=>{options('action',g.apps[$('app').value]);clear()};$('action').onchange=clear;$('target').oninput=clear;
 window.addEventListener('storage',()=>{clear();display()});document.addEventListener('visibilitychange',()=>{clear();if(!document.hidden)display()});
 $('check').onclick=async()=>{clear();const epoch=generation;running=true;for(const id of ['check','app','action','target'])$(id).disabled=true;$('result').textContent='サーバーと照合中…';
  try{const x=await g.checkTrial({app:$('app').value,action:$('action').value,target:$('target').value.trim().toUpperCase()});if(epoch!==generation)return;$('result').textContent=x.allowed?'接続許可・試験処理OK':'接続拒否・試験処理なし';$('result').className=x.allowed?'ok':'bad';$('detail').textContent=reasons[x.reason]+' ／ 実際の業務データへの書込なし';}catch(e){if(epoch===generation){$('result').textContent=e.message;$('result').className='bad'}}finally{running=false;for(const id of ['app','action','target'])$(id).disabled=false;display()}};
 display();
})();

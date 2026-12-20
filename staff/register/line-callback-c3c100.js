'use strict';
(()=>{
  const $=id=>document.getElementById(id);
  const status=$('status'),diag=$('diagnostic'),verifyForm=$('verifyForm'),verifyButton=$('verifyButton'),legacyButton=$('legacyButton'),inputKey=$('testKey'),staffForm=$('staffForm'),staffButton=$('staffButton'),manual=$('manualRetry');
  const googleForm=$('googleStartForm'),googleButton=$('googleStart'),google=window.C3C;
  let state='',code='',proof='',testKey='',busy=false,finished=false,phase='verify',expiryTimer;
  const fixed=(tag,message)=>{diag.textContent=tag;status.textContent=message;};
  function clearSecrets(){state='';code='';proof='';testKey='';inputKey.value='';staffForm.reset();googleForm.reset();clearTimeout(expiryTimer);}
  function stop(tag,message,allowManual=true){
    finished=true;clearSecrets();verifyForm.hidden=true;staffForm.hidden=true;googleForm.hidden=true;googleButton.disabled=true;
    verifyButton.disabled=legacyButton.disabled=staffButton.disabled=true;manual.hidden=!allowManual;
    fixed(tag,message);
  }
  const fail='認証を確認できません。登録入口から新しく開始してください。';
  const verifyCodes=new Set(['FRIEND_OK','FRIEND_NOT_ADDED','FRIEND_LOOKUP_FAILED','CONFIG_DISABLED','BAD_REQUEST','KEY_INVALID','TX_MISSING','TX_EXPIRED','TX_USED','TX_BUSY','TX_INVALID','TOKEN_FAILED','IDENTITY_FAILED','SERVER_ERROR','BUSY','PROOF_INVALID']);
  const submitCodes=new Set(['PENDING','CONFIG_DISABLED','BAD_REQUEST','KEY_INVALID','PROOF_INVALID','MATCH_FAILED','LINE_CONFLICT','ATTEMPTS_EXHAUSTED','SERVER_ERROR','BUSY']);
  const messages={CONFIG_DISABLED:'C3b試験が停止中または設定未完了です。管理者に確認してください。',PROOF_INVALID:'職員情報確認の期限切れ・使用済みです。LINE認証から新しく開始してください。',MATCH_FAILED:'職員番号・氏名・招待キーを確認してください。利用対象外や申請済みの場合もこの表示になります。',LINE_CONFLICT:'LINEの登録情報と照合できません。管理者に確認してください。',ATTEMPTS_EXHAUSTED:'照合試験の回数上限に達しました。LINE認証から新しく開始してください。',BUSY:'処理中です。少し待ってから確認してください。',SERVER_ERROR:'処理結果を確認できませんでした。再申請の前に管理者に仮保存状況を確認してください。'};
  const auth=window.C3A;
  async function c3bRequest(operation,fields){
    const cfg=auth.config();if(!cfg)throw Error('CONFIG');
    const rid=auth.random(),controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),30000);
    try{
      const r=await fetch(cfg.gasUrl,{method:'POST',body:new URLSearchParams({...fields,mode:'c3b_'+operation+'_json',requestId:rid}),credentials:'omit',mode:'cors',redirect:'follow',referrerPolicy:'no-referrer',signal:controller.signal});
      if(!r.ok||r.type==='opaque'||r.type==='opaqueredirect'||!/^application\/json(?:\s*;|$)/i.test(r.headers.get('content-type')||''))throw Error('TYPE');
      const x=await r.json();
      if(!x||x.version!=='1.0.0'||x.operation!==operation||x.requestId!==rid||!(operation==='verify'?verifyCodes:submitCodes).has(x.code))throw Error('MATCH');
      return x.code;
    }finally{clearTimeout(timer);}
  }
  function showLine(r){
    $('identity').textContent='OK';$('userId').textContent='取得OK（非表示）';
    $('friend').textContent=r==='FRIEND_OK'?'友だち登録済み（ブロックなし）':r==='FRIEND_NOT_ADDED'?'未追加またはブロック中':'取得失敗（未確認）';
    $('result').hidden=false;
  }
  async function verify(event){
    event.preventDefault();if(finished||busy||phase!=='verify')return;
    if(!auth.validKey(inputKey.value)){fixed('CB-10','試験キーの形式を確認してください。');return;}
    const legacy=event.submitter===legacyButton;
    busy=true;verifyButton.disabled=legacyButton.disabled=true;
    testKey=inputKey.value;inputKey.value='';proof=legacy?'':auth.random();fixed('CB-09','LINE認証・友だち状態を確認しています。');
    try{
      const r=legacy?(await auth.request('verify',{testKey,state,authCode:code})).code:await c3bRequest('verify',{testKey,state,authCode:code,proof});
      if(finished)return;
      if(r==='KEY_INVALID'){testKey='';proof='';fixed('CB-10',auth.message(r));return;}
      if(r==='FRIEND_OK'){
        showLine(r);state='';code='';verifyForm.hidden=true;
        if(legacy){stop('CB-11','LINE認証・友だち確認 OK（C3aのみ）',false);return;}
        phase='staff';staffForm.hidden=false;staffButton.disabled=false;googleForm.hidden=false;googleButton.disabled=false;
        fixed('CB-11','LINE認証・友だち確認 OK。登録済み申請のGoogle認証、または新規の職員情報確認へ進んでください。');
        expiryTimer=setTimeout(()=>stop('C3B-04','職員情報確認の期限が切れました。LINE認証からやり直してください。',false),10*60*1000);
        return;
      }
      if(['FRIEND_NOT_ADDED','FRIEND_LOOKUP_FAILED'].includes(r)){
        showLine(r);stop('CB-12',r==='FRIEND_NOT_ADDED'?'公式LINEを友だち追加するかブロックを解除し、新しく認証してください。':'公式LINEの友だち状態を確認できません。',false);return;
      }
      stop('CB-12',messages[r]||auth.message(r));
    }catch(_){if(!finished)stop('CB-13','通信またはサーバー応答の確認に失敗しました。登録入口からやり直してください。');}
    finally{busy=false;if(!finished&&phase==='verify')verifyButton.disabled=legacyButton.disabled=false;}
  }
  async function submitStaff(event){
    event.preventDefault();if(busy||finished||phase!=='staff')return;
    const staffId=$('staffId').value.trim().toUpperCase(),name=$('name').value.trim(),inviteKey=$('inviteKey').value.trim(),consent=$('consent').checked;
    if(!/^TEST[0-9]{3,6}$/.test(staffId)||!name||name.length>100||!/^C2T-[a-f0-9]{64}$/.test(inviteKey)||!consent){fixed('C3B-01','テスト職員番号・氏名・招待キー・同意を確認してください。');return;}
    busy=true;staffButton.disabled=true;googleButton.disabled=true;fixed('C3B-02','職員情報と招待キーを確認しています。');
    try{
      const r=await c3bRequest('submit',{testKey,proof,staffId,name,inviteKey,consent:'1'});
      if(finished)return;
      if(r==='PENDING'){stop('C3B-OK','登録申請の仮保存が完了しました（未承認）',false);$('done').hidden=false;return;}
      if(['MATCH_FAILED','LINE_CONFLICT','BAD_REQUEST','BUSY'].includes(r)){fixed('C3B-03',messages[r]||auth.message(r));return;}
      stop('C3B-04',messages[r]||auth.message(r),false);
    }catch(_){if(!finished)stop('C3B-05','通信が中断されました。申請結果は未確定です。管理者に仮保存状況を確認してください。',false);}
    finally{busy=false;if(!finished&&phase==='staff')staffButton.disabled=googleButton.disabled=false;}
  }
  async function startGoogle(event){
    event.preventDefault();if(finished||busy||phase!=='staff')return;
    if(!$('googleConsent').checked){fixed('C3C-01','試験への同意を確認してください。');return;}
    busy=true;googleButton.disabled=staffButton.disabled=true;fixed('C3C-02','Google認証を準備しています。');
    try{
      google.clearReturn();
      const nextState=auth.random(),verifier=auth.random(),nonce=auth.random();
      const challenge=await google.challenge(verifier);
      if(finished)return;
      // Verify same-tab storage is available before consuming the LINE proof.
      google.saveReturn(nextState,verifier);
      const fields={testKey,proof,state:nextState,nonce,challenge,consent:'1'};
      const r=await google.request('start',fields);
      if(finished){google.clearReturn();return;}
      if(r.code!=='START_OK'){
        google.clearReturn();
        if(r.code==='PENDING_NOT_FOUND'||r.code==='CONFIG_DISABLED'){fixed('C3C-03',google.message(r.code));return;}
        stop('C3C-04',google.message(r.code),false);return;
      }
      const url=google.authorizeUrl(r.authorizationUrl,fields);
      stop('C3C-START','Googleのアカウント選択画面に移動します。',false);
      window.location.assign(url);
    }catch(_){google.clearReturn();if(!finished)stop('C3C-05','Google認証の準備または通信に失敗しました。通常のChromeまたはSafariで、登録入口からやり直してください。',false);else fixed('C3C-05','Google認証画面へ移動できませんでした。登録入口からやり直してください。');}
    finally{busy=false;if(!finished&&phase==='staff')staffButton.disabled=googleButton.disabled=false;}
  }
  try{
    const q=new URLSearchParams(window.location.search);
    try{window.history.replaceState(null,'',window.location.pathname);if(window.location.search||window.location.hash)throw Error('SCRUB');}
    catch(_){stop('CB-02',fail,false);return;}
    if(!google||google.version!=='1.0.0'||!auth||auth.version!=='1.0.2b'||typeof auth.config!=='function'||!auth.config()){stop('CB-03','共通プログラムまたは試験設定を確認してください。',false);return;}
    if(q.has('error')){stop('CB-05','LINE認証がキャンセル・中断されました。');return;}
    state=q.get('state');code=q.get('code');
    if(q.getAll('state').length!==1||!auth.valid(state)){stop('CB-06','認証の復帰情報がありません。登録入口から開始してください。');return;}
    if(q.getAll('code').length!==1||!code||code.length>2048||/[\x00-\x20\x7f]/.test(code)){stop('CB-07',fail);return;}
    verifyForm.addEventListener('submit',verify);staffForm.addEventListener('submit',submitStaff);googleForm.addEventListener('submit',startGoogle);
    window.addEventListener('pageshow',e=>{if(e.persisted&&!finished)stop('CB-14',fail,false);});
    window.addEventListener('pagehide',()=>{if(!finished)stop('CB-14',fail,false);});
    verifyForm.hidden=false;verifyButton.disabled=legacyButton.disabled=false;
    fixed('CB-08','LINEから戻りました。試験担当者専用キーを再入力してください。');
  }catch(_){stop('CB-99',fail,false);}
})();

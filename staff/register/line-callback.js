'use strict';
(()=>{
  const $=id=>document.getElementById(id),status=$('status'),form=$('verifyForm'),submit=$('verifyButton'),key=$('testKey'),result=$('result'),manual=$('manualRetry');
  let state='',code='',busy=false,finished=false;
  function stop(text,allowManual=true){finished=true;state='';code='';key.value='';form.hidden=true;status.textContent=text;manual.hidden=!allowManual;}
  try{
    const q=new URLSearchParams(location.search);
    history.replaceState(null,'',location.pathname);
    if(!C3A.config()){stop('試験設定が確認できません。登録入口からやり直してください。',false);return;}
    if(q.has('error')){stop('LINE認証がキャンセルされたか、中断されました。');return;}
    state=q.get('state');code=q.get('code');
    if(q.getAll('state').length!==1||!C3A.valid(state)||q.getAll('code').length!==1||!code||code.length>2048||/[\x00-\x20\x7f]/.test(code)){
      stop('認証の復帰情報が確認できません。自動ログインを使わずに再試行してください。');return;
    }
    form.hidden=false;submit.disabled=false;
    status.textContent='LINEから戻りました。試験キーを再入力して認証結果を確認してください。';
    form.addEventListener('submit',async e=>{
      e.preventDefault();if(busy||finished)return;
      if(!C3A.validKey(key.value)){status.textContent='試験キーの形式を確認してください。';return;}
      busy=true;submit.disabled=true;status.textContent='LINE認証結果と公式LINEの友だち状態を確認しています。';
      try{
        const pending=C3A.request('verify',{testKey:key.value,state,authCode:code});
        key.value='';
        const r=await pending;
        if(r.code==='KEY_INVALID'){status.textContent=C3A.message(r.code);return;}
        if(['FRIEND_OK','FRIEND_NOT_ADDED','FRIEND_LOOKUP_FAILED'].includes(r.code)){
          const friendOk=r.code==='FRIEND_OK',friendUnknown=r.code==='FRIEND_LOOKUP_FAILED';
          stop(friendOk?'LINE認証・友だち確認 OK':friendUnknown?'LINE認証 OK・友だち確認に失敗':'LINE認証 OK・友だち未確認',false);
          $('identity').textContent='OK';
          $('userId').textContent='取得OK（非表示）';
          $('friend').textContent=friendOk?'友だち登録済み（ブロックなし）':friendUnknown?'取得失敗（未確認）':'未追加またはブロック中';
          $('nextInfo').textContent=friendOk?'試験成功です。職員登録や業務利用はまだ開始されません。':friendUnknown?'公式アカウントの連携・権限を確認してください。':'公式LINEを友だち追加するか、ブロックを解除してから登録入口で新しく開始してください。';
          result.hidden=false;
          return;
        }
        stop(C3A.message(r.code));
      }catch(err){stop(C3A.requestError(err));}
      finally{busy=false;submit.disabled=finished;}
    });
    window.addEventListener('pageshow',e=>{if(e.persisted&&!finished)stop('この認証画面は終了しました。登録入口からやり直してください。');});
  }catch(_){stop('認証の復帰情報を確認できません。登録入口からやり直してください。');}
})();

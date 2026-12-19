'use strict';
(()=>{
  const status=document.getElementById('status'),form=document.getElementById('verifyForm'),submit=document.getElementById('verifyButton');
  try{
    const q=new URLSearchParams(location.search);
    // Remove OAuth parameters before showing UI; never persist them in browser storage.
    history.replaceState(null,'',location.pathname);
    const cfg=C3A.config();
    if(!cfg){status.textContent='試験設定が確認できません。登録入口からやり直してください。';return;}
    if(q.has('error')){status.textContent='LINE認証がキャンセルされたか、中断されました。必要に応じて手動ログインで再試行してください。';return;}
    const state=q.get('state'),code=q.get('code');
    if(q.getAll('state').length!==1||!C3A.valid(state)||q.getAll('code').length!==1||!code||code.length>2048||/[\x00-\x20\x7f]/.test(code)){
      status.textContent='認証の復帰情報が確認できません。自動ログインを使わずに再試行してください。';return;
    }
    // No trust in the returned parameters: GAS matches the pending transaction and validates PKCE and nonce.
    form.action=cfg.gasUrl;
    form.elements.authCode.value=code;
    form.elements.state.value=state;
    form.hidden=false;
    status.textContent='LINEから戻りました。試験担当者専用キーを再入力し、認証結果を確認してください。';
    form.addEventListener('submit',event=>{
      if(submit.disabled){event.preventDefault();return;}
      submit.disabled=true;
      status.textContent='LINE認証結果と友だち状態を確認しています。';
    });
    window.addEventListener('pageshow',e=>{
      if(e.persisted){form.reset();form.hidden=true;status.textContent='この認証画面は終了しました。登録入口からやり直してください。';}
    });
  }catch(_){status.textContent='認証の復帰情報を確認できません。登録入口からやり直してください。';}
})();

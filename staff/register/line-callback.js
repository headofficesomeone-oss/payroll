'use strict';
(()=>{
  const status=document.getElementById('status'),form=document.getElementById('verifyForm'),submit=document.getElementById('verifyButton');
  try{
    const q=new URLSearchParams(location.search);
    history.replaceState(null,'',location.pathname);
    const raw=sessionStorage.getItem(C3A.transaction);
    sessionStorage.removeItem(C3A.transaction);
    const tx=JSON.parse(raw||'null'),cfg=C3A.config();
    if(!cfg||!tx||!C3A.valid(tx.state)||!C3A.valid(tx.nonce)||!C3A.valid(tx.verifier)||!Number.isFinite(tx.expires)||tx.expires<Date.now()||q.getAll('state').length!==1||q.get('state')!==tx.state){
      status.textContent='認証の開始情報が確認できません。元のブラウザで、登録入口からやり直してください。';return;
    }
    if(q.has('error')){status.textContent='LINE認証がキャンセルされたか、中断されました。登録入口からやり直せます。';return;}
    const code=q.get('code');
    if(q.getAll('code').length!==1||!code||code.length>2048){status.textContent='認証コードがありません。登録入口からやり直してください。';return;}
    form.action=cfg.gasUrl;
    form.elements.authCode.value=code;
    form.elements.codeVerifier.value=tx.verifier;
    form.elements.nonce.value=tx.nonce;
    form.hidden=false;
    status.textContent='LINEから戻りました。試験担当者専用キーを入力し、サーバーで認証結果と友だち状態を確認します。';
    form.addEventListener('submit',(event)=>{
      if(submit.disabled){event.preventDefault();return;}
      submit.disabled=true;
      status.textContent='LINEの認証結果を確認しています。進まない場合は登録入口からやり直してください。';
      // Do not clear fields before browser has submitted the form.
    });
    window.addEventListener('pagehide',()=>{form.reset();form.hidden=true;});
    window.addEventListener('pageshow',e=>{if(e.persisted){form.reset();form.hidden=true;status.textContent='この認証は終了しました。登録入口からやり直してください。';}});
  }catch(_){status.textContent='認証を確認できませんでした。登録入口からやり直してください。';}
})();

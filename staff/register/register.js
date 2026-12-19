'use strict';
(()=>{
  const form=document.getElementById('startForm'),button=document.getElementById('lineStart'),status=document.getElementById('status');
  const cfg=C3A.config();
  const manual=new URLSearchParams(location.search).get('manual')==='1';
  if(!cfg){status.textContent='現在は試験設定中です。会社の案内をお待ちください。';return;}
  form.action=cfg.gasUrl;
  form.hidden=false;
  button.disabled=false;
  if(manual)button.textContent='手動でLINE認証を始める';
  status.textContent=manual?'自動ログインを使用しない再試験です。':'試験キーを入力して開始してください。';
  form.addEventListener('submit',event=>{
    if(button.disabled){event.preventDefault();return;}
    try{
      form.elements.state.value=C3A.random();
      form.elements.nonce.value=C3A.random();
      form.elements.codeVerifier.value=C3A.random();
      form.elements.manual.value=manual?'1':'0';
      button.disabled=true;
      status.textContent='試験の準備をしています。';
    }catch(_){
      event.preventDefault();button.disabled=false;
      status.textContent='認証を開始できません。通常のChromeまたはSafariで開き直してください。';
    }
  });
  window.addEventListener('pageshow',e=>{
    if(e.persisted){form.reset();button.disabled=false;status.textContent='新しく認証を開始できます。';}
  });
})();

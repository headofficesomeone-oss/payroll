'use strict';
(()=>{
  const button=document.getElementById('lineStart'),status=document.getElementById('status');
  const cfg=C3A.config();
  if(!cfg){status.textContent='現在は試験設定中です。会社の案内をお待ちください。';return;}
  button.disabled=false;
  button.addEventListener('click',async()=>{
    button.disabled=true;
    status.textContent='LINE認証を開きます。画面が進まない場合は、ブラウザの戻る操作をしてください。';
    try{
      const state=C3A.random(),nonce=C3A.random(),verifier=C3A.random();
      const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier));
      sessionStorage.setItem(C3A.transaction,JSON.stringify({state,nonce,verifier,expires:Date.now()+600000}));
      const url=new URL('https://access.line.me/oauth2/v2.1/authorize');
      url.search=new URLSearchParams({response_type:'code',client_id:cfg.lineChannelId,redirect_uri:C3A.callback,state,scope:'openid profile',nonce,code_challenge:C3A.encode(new Uint8Array(hash)),code_challenge_method:'S256',bot_prompt:'aggressive'}).toString();
      location.assign(url.href);
    }catch(_){status.textContent='LINE認証を開始できません。通常のChromeまたはSafariで開き直してください。';button.disabled=false;}
  });
  window.addEventListener('pageshow',()=>{button.disabled=false;status.textContent='LINE認証を開始できます。';});
})();

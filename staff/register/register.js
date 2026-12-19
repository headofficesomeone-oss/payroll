'use strict';
(()=>{
  const $=id=>document.getElementById(id),form=$('startForm'),button=$('lineStart'),status=$('status'),link=$('authorizeLink'),key=$('testKey');
  const cfg=C3A.config(),manual=new URLSearchParams(location.search).get('manual')==='1';
  if(!cfg){status.textContent='現在は試験設定中です。会社の案内をお待ちください。';return;}
  let busy=false;
  form.hidden=false;button.disabled=false;
  if(manual)button.textContent='手動でLINE認証を始める';
  status.textContent=manual?'自動ログインを使わない再試験です。':'試験キーを入力して開始してください。';
  function clearLink(){link.hidden=true;link.removeAttribute('href');}
  form.addEventListener('submit',async e=>{
    e.preventDefault();if(busy)return;
    if(!C3A.validKey(key.value)){status.textContent='試験キーの形式を確認してください。';return;}
    busy=true;button.disabled=true;clearLink();
    status.textContent='LINE認証を準備しています。';
    try{
      const fields={testKey:key.value,state:C3A.random(),nonce:C3A.random(),codeVerifier:C3A.random(),manual:manual?'1':'0'};
      key.value='';
      const result=await C3A.request('start',fields);
      if(result.code!=='START_OK'){status.textContent=C3A.message(result.code);return;}
      link.href=await C3A.authorizeUrl(result.authorizationUrl,fields,cfg);
      form.hidden=true;link.hidden=false;
      status.textContent='準備ができました。LINE認証へ進んでください。10分以内に結果を確認します。';
    }catch(err){status.textContent=C3A.requestError(err);}
    finally{busy=false;button.disabled=false;}
  });
  window.addEventListener('pageshow',e=>{
    if(e.persisted){form.reset();form.hidden=false;button.disabled=false;clearLink();status.textContent='新しく認証を開始できます。';}
  });
})();

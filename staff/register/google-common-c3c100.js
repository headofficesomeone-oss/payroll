'use strict';
(()=>{
  const auth=window.C3A;
  const version='1.0.0',callback='https://headofficesomeone-oss.github.io/payroll/staff/register/google-callback.html',storageKey='C3C_V100_RETURN';
  const messages={
    CONFIG_DISABLED:'Google認証試験が停止中、または設定未完了です。管理者に確認してください。',
    KEY_INVALID:'試験担当者専用キーが一致しません。',
    BAD_REQUEST:'認証情報が不正です。登録入口からやり直してください。',
    PROOF_INVALID:'LINE認証の有効期限切れ、または使用済みです。登録入口からやり直してください。',
    PENDING_NOT_FOUND:'今回のLINEアカウントに対応する未承認のC3b申請を確認できません。登録申請の保存状況を管理者に確認してください。',
    DUPLICATE:'開始情報が重複しています。登録入口からやり直してください。',
    TX_INVALID:'復帰情報の期限切れ、使用済み、または設定不一致です。登録入口からやり直してください。',
    TOKEN_FAILED:'Google認証コードの確認に失敗しました。クライアント設定・有効期限を確認してください。',
    IDENTITY_FAILED:'Googleアカウントまたは確認済みメールアドレスを確認できませんでした。',
    GOOGLE_CONFLICT:'Googleアカウントが既存の登録と一致しない、または他の申請で使用されています。管理者に確認してください。',
    BUSY:'処理中です。登録入口から再試行してください。',
    SERVER_ERROR:'処理結果を確認できません。再試行する前に管理者にテストDBを確認してもらってください。'
  };
  const codes={
    start:new Set(['START_OK','CONFIG_DISABLED','KEY_INVALID','BAD_REQUEST','PROOF_INVALID','PENDING_NOT_FOUND','DUPLICATE','BUSY','SERVER_ERROR']),
    verify:new Set(['GOOGLE_PENDING','ALREADY_VERIFIED','CONFIG_DISABLED','KEY_INVALID','BAD_REQUEST','TX_INVALID','TOKEN_FAILED','IDENTITY_FAILED','PENDING_NOT_FOUND','GOOGLE_CONFLICT','BUSY','SERVER_ERROR'])
  };
  async function request(op,fields){
    const cfg=auth.config();if(!cfg||!codes[op])throw Error('CONFIG');
    const rid=auth.random(),controller=new AbortController(),timer=setTimeout(()=>controller.abort(),30000);
    try{
      const r=await fetch(cfg.gasUrl,{method:'POST',body:new URLSearchParams({...fields,mode:'c3c_'+op+'_json',requestId:rid}),
        credentials:'omit',mode:'cors',redirect:'follow',referrerPolicy:'no-referrer',signal:controller.signal});
      if(!r.ok||r.type==='opaque'||r.type==='opaqueredirect'||!/^application\/json(?:\s*;|$)/i.test(r.headers.get('content-type')||''))throw Error('TYPE');
      const x=await r.json();
      if(!x||x.version!==version||x.operation!==op||x.requestId!==rid||!codes[op].has(x.code))throw Error('MATCH');
      return x;
    }finally{clearTimeout(timer);}
  }
  async function challenge(verifier){
    const d=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier));
    return btoa(String.fromCharCode(...new Uint8Array(d))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
  }
  function authorizeUrl(raw,fields){
    const url=new URL(raw);
    if(url.origin!=='https://accounts.google.com'||url.pathname!=='/o/oauth2/v2/auth'||url.username||url.password||url.hash)throw Error('URL');
    const client=url.searchParams.get('client_id');
    if(!/^[0-9]+-[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$/.test(client||''))throw Error('URL');
    const expected={client_id:client,redirect_uri:callback,response_type:'code',scope:'openid email',state:fields.state,
      nonce:fields.nonce,code_challenge:fields.challenge,code_challenge_method:'S256',access_type:'online',prompt:'select_account'};
    if([...url.searchParams.keys()].length!==Object.keys(expected).length||!Object.entries(expected).every(([k,v])=>url.searchParams.getAll(k).length===1&&url.searchParams.get(k)===v))throw Error('URL');
    return url.href;
  }
  function clearReturn(){try{window.sessionStorage.removeItem(storageKey);}catch(_){}}
  function saveReturn(state,verifier){
    const v=JSON.stringify({state,verifier,expires:Date.now()+10*60*1000});
    window.sessionStorage.setItem(storageKey,v);
    if(window.sessionStorage.getItem(storageKey)!==v)throw Error('STORAGE');
  }
  function takeReturn(state){
    let x;try{const raw=window.sessionStorage.getItem(storageKey);window.sessionStorage.removeItem(storageKey);x=JSON.parse(raw||'null');}catch(_){return null;}
    return x&&x.state===state&&auth.valid(x.verifier)&&x.state!==x.verifier&&Number.isFinite(x.expires)&&x.expires>Date.now()?x:null;
  }
  window.C3C=Object.freeze({version,request,challenge,authorizeUrl,clearReturn,saveReturn,takeReturn,message:code=>messages[code]||'認証を確認できませんでした。'});
})();

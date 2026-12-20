'use strict';
(() => {
  const version='1.0.2b';
  const callback='https://headofficesomeone-oss.github.io/payroll/staff/register/line-callback.html';
  const random=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
  const valid=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
  const validKey=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{32,128}$/.test(v);
  const config=()=>{
    const c=window.REGISTER_PUBLIC_CONFIG||{};
    return /^\d{6,20}$/.test(c.lineChannelId||'')&&/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(c.gasUrl||'')?c:null;
  };
  const codes={
    start:new Set(['START_OK','CONFIG_DISABLED','BAD_REQUEST','KEY_INVALID','START_BUSY','START_DUPLICATE','START_LIMIT','SERVER_ERROR']),
    verify:new Set(['FRIEND_OK','FRIEND_NOT_ADDED','FRIEND_LOOKUP_FAILED','CONFIG_DISABLED','BAD_REQUEST','KEY_INVALID','TX_MISSING','TX_EXPIRED','TX_USED','TX_BUSY','TX_INVALID','TOKEN_FAILED','IDENTITY_FAILED','SERVER_ERROR'])
  };
  const messages={
    CONFIG_DISABLED:'試験は停止しています。管理者にお問い合わせください。',
    BAD_REQUEST:'認証情報が不正です。登録入口からやり直してください。',
    KEY_INVALID:'試験専用キーが一致しません。',
    START_BUSY:'処理中です。少し待ってから新しく開始してください。',
    START_DUPLICATE:'開始情報が重複しています。新しく開始してください。',
    START_LIMIT:'本日の試験開始回数の上限（20回）です。',
    TX_MISSING:'認証の開始情報が見つかりません。登録入口からやり直してください。',
    TX_EXPIRED:'認証開始から10分が経過しました。登録入口からやり直してください。',
    TX_USED:'この認証情報は使用済みです。登録入口からやり直してください。',
    TX_BUSY:'認証処理中です。新しい認証を開始してください。',
    TX_INVALID:'認証開始時の設定と一致しません。新しく開始してください。',
    TOKEN_FAILED:'LINE認証コードを確認できませんでした。必要に応じて手動ログインで再試行してください。',
    IDENTITY_FAILED:'LINEアカウントを確認できませんでした。新しく開始してください。',
    SERVER_ERROR:'認証試験の処理に失敗しました。管理者にご確認ください。'
  };
  async function request(operation,fields){
    const cfg=config();
    if(!cfg||!codes[operation])throw new Error('CONFIG');
    const requestId=random();
    const controller=new AbortController();
    let timedOut=false;
    const timer=setTimeout(()=>{timedOut=true;controller.abort();},operation==='start'?20000:30000);
    try{
      const response=await fetch(cfg.gasUrl,{
        method:'POST',body:new URLSearchParams({...fields,mode:operation+'_json',requestId}),
        mode:'cors',credentials:'omit',redirect:'follow',referrerPolicy:'no-referrer',signal:controller.signal
      });
      if(!response.ok||response.type==='opaque'||response.type==='opaqueredirect')throw new Error('HTTP');
      if(!/^application\/json(?:\s*;|$)/i.test(response.headers.get('content-type')||''))throw new Error('TYPE');
      const result=await response.json();
      if(!result||result.version!==version||result.operation!==operation||result.requestId!==requestId||!codes[operation].has(result.code))throw new Error('MATCH');
      return result;
    }catch(e){if(timedOut)throw new Error('TIMEOUT');throw e;}
    finally{clearTimeout(timer);}
  }
  async function authorizeUrl(raw,fields,cfg){
    const url=new URL(raw);
    if(url.origin!=='https://access.line.me'||url.pathname!=='/oauth2/v2.1/authorize'||url.username||url.password||url.hash)throw new Error('URL');
    const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(fields.codeVerifier));
    const challenge=btoa(String.fromCharCode(...new Uint8Array(digest))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
    const expected={response_type:'code',client_id:cfg.lineChannelId,redirect_uri:callback,state:fields.state,scope:'openid profile',nonce:fields.nonce,code_challenge:challenge,code_challenge_method:'S256',bot_prompt:'aggressive'};
    if(fields.manual==='1')expected.disable_auto_login='true';
    if([...url.searchParams.keys()].length!==Object.keys(expected).length||!Object.entries(expected).every(([k,v])=>url.searchParams.getAll(k).length===1&&url.searchParams.get(k)===v))throw new Error('URL');
    return url.href;
  }
  function requestError(error){
    if(error?.message==='TIMEOUT')return '応答を時間内に確認できませんでした。結果は未確定です。認証入口から新しく開始してください。';
    if(['TYPE','MATCH'].includes(error?.message))return '認証サーバーの応答形式が一致しません。GASの更新デプロイをご確認ください。';
    return '通信または認証準備を確認できませんでした。登録入口から新しく開始してください。';
  }
  window.C3A=Object.freeze({version,callback,random,valid,validKey,config,request,authorizeUrl,message:code=>messages[code]||'認証を確認できませんでした。',requestError});
})();

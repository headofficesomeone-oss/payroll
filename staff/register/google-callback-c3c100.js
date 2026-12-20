'use strict';
(()=>{
  const $=id=>document.getElementById(id),auth=window.C3A,google=window.C3C;
  const form=$('verifyForm'),input=$('testKey'),button=$('verifyButton'),status=$('status'),diag=$('diagnostic');
  let state='',verifier='',code='',busy=false,finished=false,expiryTimer;
  const fixed=(tag,msg)=>{diag.textContent=tag;status.textContent=msg;};
  const stop=(tag,msg)=>{finished=true;state=verifier=code=input.value='';clearTimeout(expiryTimer);form.hidden=true;button.disabled=true;fixed(tag,msg);};
  async function verify(e){
    e.preventDefault();if(busy||finished)return;
    if(!auth.validKey(input.value)){fixed('C3C-10','試験キーの形式を確認してください。');return;}
    const testKey=input.value;input.value='';busy=true;button.disabled=true;
    fixed('C3C-11','Googleアカウントと未承認申請を確認しています。');
    try{
      const r=await google.request('verify',{testKey,state,verifier,authCode:code});
      if(finished)return;
      if(r.code==='KEY_INVALID'){fixed('C3C-10',google.message(r.code));return;}
      if(r.code==='GOOGLE_PENDING'||r.code==='ALREADY_VERIFIED'){
        stop('C3C-OK',r.code==='GOOGLE_PENDING'?'Google認証情報の仮保存が完了しました。':'以前の申請と同じGoogleアカウントであることを確認しました。新しい行は作成していません。');
        $('done').hidden=false;return;
      }
      stop('C3C-12',google.message(r.code));
    }catch(_){if(!finished)stop('C3C-13','通信または応答確認に失敗しました。再試行前に管理者へ仮保存状況を確認してください。');}
    finally{busy=false;if(!finished)button.disabled=false;}
  }
  try{
    const q=new URLSearchParams(window.location.search);
    try{window.history.replaceState(null,'',window.location.pathname);if(window.location.search||window.location.hash)throw Error('SCRUB');}
    catch(_){google?.clearReturn();stop('C3C-06','復帰情報を安全に処理できませんでした。登録入口からやり直してください。');return;}
    if(!auth||!google||google.version!=='1.0.0'||!auth.config()){google?.clearReturn();stop('C3C-06','試験設定を確認してください。');return;}
    if(q.has('error')){google.clearReturn();stop('C3C-07','Google認証を中断しました。登録入口からやり直してください。');return;}
    state=q.get('state');code=q.get('code');
    if(q.getAll('state').length!==1||!auth.valid(state)||q.getAll('code').length!==1||!code||code.length>2048||/[\x00-\x20\x7f]/.test(code)){
      google.clearReturn();stop('C3C-08','復帰情報がありません。登録入口から始めてください。');return;
    }
    const pending=google.takeReturn(state);
    if(!pending){stop('C3C-08','開始時と同じブラウザ・タブであることを確認できません。ChromeまたはSafariで登録入口から新しく開始してください。');return;}
    verifier=pending.verifier;
    expiryTimer=setTimeout(()=>stop('C3C-08','認証の期限が切れました。登録入口からやり直してください。'),Math.max(0,pending.expires-Date.now()));
    form.addEventListener('submit',verify);
    window.addEventListener('pagehide',()=>{if(!finished)stop('C3C-08','登録入口から新しく開始してください。');});
    window.addEventListener('pageshow',e=>{if(e.persisted&&!finished)stop('C3C-08','登録入口から新しく開始してください。');});
    form.hidden=false;button.disabled=false;
    fixed('C3C-09','Googleから戻りました。試験担当者専用キーを入力して認証結果を確認してください。');
  }catch(_){google?.clearReturn();stop('C3C-99','認証を確認できません。登録入口からやり直してください。');}
})();

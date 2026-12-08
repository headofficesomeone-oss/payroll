'use strict';
const $=id=>document.getElementById(id);let token='',busy=false,remember=false;
const valid=t=>typeof t==='string'&&/^[a-f0-9]{64}$/.test(t);
const storageKey=()=> 'poodle.staff.test.v1:'+window.GATEWAY_URL;
function status(s){$('msg').textContent=s}
function saved(){try{return localStorage.getItem(storageKey())||''}catch(e){return ''}}
function store(t){try{localStorage.setItem(storageKey(),t);return localStorage.getItem(storageKey())===t}catch(e){return false}}
function erase(){try{localStorage.removeItem(storageKey());return !localStorage.getItem(storageKey())}catch(e){return false}}
async function request(op,fields={}){
 const url=window.GATEWAY_URL;
 if(!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(url)||url.includes('REPLACE_WITH'))throw Error('config.js の接続先を設定してください');
 const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),25000);
 try{const r=await fetch(url,{method:'POST',mode:'cors',credentials:'omit',redirect:'follow',cache:'no-store',referrerPolicy:'no-referrer',headers:{'Content-Type':'text/plain;charset=UTF-8'},body:JSON.stringify({api:'staff-test-v1',op,...fields}),signal:ctrl.signal});if(!r.ok)throw Error('HTTP');const v=await r.json();if(!v||typeof v.ok!=='boolean')throw Error('応答形式不正');return v}finally{clearTimeout(timer)}
}
function view(v){for(const n of ['login','home','resume'])$(n).hidden=n!==v;if(v!=='home'){$('who').textContent='';$('menus').replaceChildren()}}
async function run(f){if(busy)return;busy=true;document.querySelectorAll('button').forEach(x=>x.disabled=true);status('通信中…');try{await f()}catch(e){view(token?'resume':'login');status('通信結果を確認できません。自動再試行はしません。登録・無効化の結果が不明な場合は管理者に確認してください。')}finally{busy=false;document.querySelectorAll('button').forEach(x=>x.disabled=false)}}
function show(r){if(!r.ok){view(token?'resume':'login');status(r.error||'認証不可');return false}if(!r.user||!Array.isArray(r.menus))throw Error('応答形式不正');$('who').textContent=r.user.name+' さん';$('menus').replaceChildren();for(const x of r.menus){const p=document.createElement('p');p.textContent=x.system+'：'+x.actions.join(' / ');$('menus').append(p)}if(!r.menus.length)$('menus').textContent='許可されたメニューなし';view('home');status('認証成功（TEST）');return true}
async function verify(){view('resume');show(await request('session',{token}))}
$('ping').onclick=()=>run(async()=>{const r=await request('ping');status(r.ok&&r.api==='staff-test-v1'?'通信成功':'通信失敗：設定を確認')});
$('reg').onclick=()=>run(async()=>{const key=$('key').value.trim(),label=$('label').value.trim();if(!valid(key)||!label){status('登録キー・端末名を確認してください');return}const r=await request('register',{key,label});$('key').value='';$('inviteInfo').hidden=true;if(!r.ok){show(r);return}if(!valid(r.token))throw Error('応答不正');token=r.token;remember=$('remember').checked;const persisted=remember&&store(token);show(r);if(remember&&!persisted)status('認証成功。ただし認証情報を保存できませんでした。画面を閉じる前にログアウトしてください。');if(!remember)status('認証成功。保存していないため画面を閉じる前にログアウトしてください。')});
$('refresh').onclick=$('retry').onclick=()=>run(verify);
async function logout(){view('resume');const r=await request('logout',{token});if(!r.ok){status('無効化を確認できません。管理者に確認してください。');return}const cleared=erase();token='';remember=false;view('login');status(cleared?'ログアウトしました（端末無効化済み）':'端末は無効化済みですがブラウザ保存情報を消去できませんでした。ブラウザのサイトデータを削除してください。')}
$('logout').onclick=$('forget').onclick=()=>run(logout);
// 表示中の端末情報を別タブのログアウト後も残さない。
window.addEventListener('storage',e=>{if(e.key===storageKey()&&remember&&e.newValue!==token){token='';remember=false;view('login');status('別の画面で認証情報が変更されました。')}});
window.addEventListener('pageshow',e=>{if(e.persisted&&token)run(verify)});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'&&token)view('resume');else if(document.visibilityState==='visible'&&token)run(verify)});
// Read invitation only from the fragment; remove it before any network call.
const fragment=location.hash;
if(fragment.startsWith('#invite=')){
 const key=fragment.slice(8);
 history.replaceState(null,'',location.pathname+location.search);
 if(valid(key)){
  if(valid(saved())){status('登録済み端末です。新しい登録リンクは使用しません。');}
  else{$('key').value=key;$('inviteInfo').hidden=false;}
 }else{status('登録リンクが不正です。管理者に再発行を依頼してください。');}
}
const t=saved();if(valid(t)){token=t;remember=true;view('resume');run(verify)}else{view('login')}

'use strict';
const $=id=>document.getElementById(id);let token='',busy=false;
function status(s){$('msg').textContent=s}
async function request(op,fields={}){
 const url=window.GATEWAY_URL;
 if(!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(url)||url.includes('REPLACE_WITH'))throw Error('config.js の接続先を設定してください');
 const r=await fetch(url,{method:'POST',mode:'cors',credentials:'omit',redirect:'follow',cache:'no-store',referrerPolicy:'no-referrer',headers:{'Content-Type':'text/plain;charset=UTF-8'},body:JSON.stringify({api:'staff-test-v1',op,...fields})});
 if(!r.ok)throw Error('HTTP応答エラー');const v=await r.json();if(!v||typeof v.ok!=='boolean')throw Error('応答形式不正');return v;
}
async function run(f){if(busy)return;busy=true;document.querySelectorAll('button').forEach(x=>x.disabled=true);status('通信中…');try{await f()}catch(e){status('通信結果を確認できません。自動再試行はしません。端末登録の場合は管理者に登録状態を確認してください。接続先・公開範囲・CORSも確認してください。')}finally{busy=false;document.querySelectorAll('button').forEach(x=>x.disabled=false)}}
function clear(){token='';$('home').hidden=true;$('login').hidden=false;$('who').textContent='';$('menus').replaceChildren()}
function show(r){if(!r.ok){$('menus').replaceChildren();status(r.error||'認証不可');return false}if(!r.user||!Array.isArray(r.menus))throw Error('応答形式不正');$('who').textContent=r.user.name+' さん';$('menus').replaceChildren();for(const x of r.menus){const p=document.createElement('p');p.textContent=x.system+'：'+x.actions.join(' / ');$('menus').append(p)}if(!r.menus.length)$('menus').textContent='許可されたメニューなし';$('login').hidden=true;$('home').hidden=false;status('認証成功（TEST）');return true}
$('ping').onclick=()=>run(async()=>{const r=await request('ping');status(r.ok&&r.api==='staff-test-v1'?'通信成功：Googleログイン不要の接続を確認':'通信失敗：設定を確認')});
$('reg').onclick=()=>run(async()=>{const key=$('key').value.trim(),label=$('label').value.trim();if(!/^[a-f0-9]{64}$/.test(key)||!label){status('登録キー・端末名を確認してください');return}const r=await request('register',{key,label});$('key').value='';if(r.ok){if(!/^[a-f0-9]{64}$/.test(r.token))throw Error('応答不正');token=r.token}show(r)});
$('refresh').onclick=()=>run(async()=>{const r=await request('session',{token});show(r)});
$('logout').onclick=()=>run(async()=>{const r=await request('logout',{token});if(r.ok){clear();status('ログアウトしました')}else status(r.error||'無効化できません。管理者に確認してください')});

// JSON via simple POST; no credentials in URL, no localStorage, no automatic retries.
async function expenseApi(action,id,key,args){
 const u=typeof EXPENSE_APP_URL==='string'?EXPENSE_APP_URL.trim():'';
 if(!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(u))throw Error('config.js に経費APIの /exec URL を設定してください');
 let res;
 try{res=await fetch(u,{method:'POST',mode:'cors',credentials:'omit',redirect:'follow',headers:{'Content-Type':'text/plain;charset=UTF-8'},body:JSON.stringify({action,id,key,args})});}
 catch(e){throw Error('API通信に失敗しました。デプロイ設定・URL・通信状況を確認してください。登録操作の場合は履歴を確認してから再試行してください。');}
 if(!res.ok)throw Error('API応答エラー '+res.status+'。登録済みか履歴を確認してください。');
 let p;try{p=await res.json();}catch(e){throw Error('APIからJSONが返りません。GAS②のURLとデプロイ設定を確認してください。');}
 if(!p||p.ok!==true)throw Error(p?.error||'API処理に失敗しました');
 return p.data;
}

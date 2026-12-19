'use strict';
(()=>{
  const $=id=>document.getElementById(id),button=$('run'),status=$('status'),details=$('details');
  const cfg=window.REGISTER_PUBLIC_CONFIG||{};
  const url=cfg.gasUrl;
  if(typeof url!=='string'||!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(url)){
    status.textContent='GASの接続設定が確認できません。register-config.jsを確認してください。';return;
  }
  let busy=false;
  button.disabled=false;
  status.textContent='テストを開始できます。';
  button.addEventListener('click',async()=>{
    if(busy)return;
    busy=true;button.disabled=true;details.hidden=true;
    for(const k of ['http','match','version','elapsed'])$(k).textContent='—';
    status.textContent='通信中です。最大20秒で結果を表示します。';
    const t=performance.now();
    let controller,timer,timedOut=false;
    try{
      controller=new AbortController();
      timer=setTimeout(()=>{timedOut=true;controller.abort();},20000);
      const challenge=Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
      const res=await fetch(url,{
        method:'POST',
        body:new URLSearchParams({mode:'transport_probe',challenge}),
        mode:'cors',credentials:'omit',redirect:'follow',referrerPolicy:'no-referrer',
        signal:controller.signal
      });
      // A readable response, not merely completion of an opaque/no-cors request, is required.
      details.hidden=false;
      $('http').textContent='HTTP '+res.status;
      if(!res.ok||res.type==='opaque'||res.type==='opaqueredirect')throw new Error('HTTP');
      if(!/^application\/json(?:\s*;|$)/i.test(res.headers.get('content-type')||''))throw new Error('TYPE');
      const data=await res.json();
      if(!data||data.ok!==true||data.version!=='1.0.2a'||data.operation!=='transport_probe'||data.challenge!==challenge){
        $('match').textContent='NG';
        throw new Error('MATCH');
      }
      $('match').textContent='OK';
      $('version').textContent=data.version;
      status.textContent='通信テスト OK：GASを画面表示せず、応答データを正常に取得・照合できました。';
    }catch(err){
      details.hidden=false;
      if(timedOut)status.textContent='通信テスト NG：20秒以内に応答を確認できませんでした。';
      else if(err&&err.message==='HTTP')status.textContent='通信テスト NG：HTTP応答が正常ではありません。';
      else if(err&&err.message==='TYPE')status.textContent='通信テスト NG：JSONではない応答です。GASの更新デプロイを確認してください。';
      else if(err&&err.message==='MATCH')status.textContent='通信テスト NG：応答データが一致しません。GASの更新デプロイを確認してください。';
      else status.textContent='通信テスト NG：ブラウザの通信制限、デプロイ設定、ネットワーク等の可能性があります。';
    }finally{
      if(timer!==undefined)clearTimeout(timer);
      $('elapsed').textContent=Math.round(performance.now()-t)+' ms';
      busy=false;button.disabled=false;details.hidden=false;
    }
  });
})();

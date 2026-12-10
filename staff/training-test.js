'use strict';
const el=id=>document.getElementById(id),msg=s=>el('msg').textContent=s;
const url=window.GATEWAY_URL,storageKey='poodle.staff.test.v1:'+url,draftKey='poodle.training.v05b.draft:'+url;
let generation=0,busy=false,active=null,pdfUrls=[],draftFingerprint='';
const make=(tag,text,cls)=>{const x=document.createElement(tag);if(text!==undefined)x.textContent=text;if(cls)x.className=cls;return x;};
function button(text,handler,cls){const b=make('button',text,cls);b.type='button';b.onclick=handler;return b;}
function token(){try{return localStorage.getItem(storageKey)||''}catch(e){return ''}}
function clearDrafts(){try{sessionStorage.removeItem(draftKey);}catch(e){}draftFingerprint='';}
function readDrafts(){try{const o=JSON.parse(sessionStorage.getItem(draftKey)||'null');if(!o)return {};if(o.fingerprint!==draftFingerprint||Date.now()>o.expires){sessionStorage.removeItem(draftKey);return {};}return o.data||{};}catch(e){return {};}}
function saveDraft(id,value){try{if(!draftFingerprint)return false;const d=readDrafts();if(value===null)delete d[id];else d[id]=value;sessionStorage.setItem(draftKey,JSON.stringify({fingerprint:draftFingerprint,expires:Date.now()+86400000,data:d}));return true;}catch(e){return false;}}
async function fingerprint(t){const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(t));return Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');}
function revokePdf(){const old=pdfUrls;pdfUrls=[];for(const u of old)setTimeout(()=>URL.revokeObjectURL(u),30000);}
function clear(){generation++;active=null;el('rows').replaceChildren();el('detail').replaceChildren();el('detail').hidden=true;revokePdf();}
function busySet(v){busy=v;document.querySelectorAll('button').forEach(b=>b.disabled=v);if(!v&&active)active.refresh?.();}
async function api(op,fields={}){
 const t=token();if(!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(url||'')||! /^[a-f0-9]{64}$/.test(t))throw Error('従業員ポータルで端末登録・認証情報の保存を確認してください。');
 const g=generation,c=new AbortController(),timer=setTimeout(()=>c.abort(),60000);
 try{const r=await fetch(url,{method:'POST',mode:'cors',credentials:'omit',redirect:'follow',cache:'no-store',referrerPolicy:'no-referrer',headers:{'Content-Type':'text/plain;charset=UTF-8'},body:JSON.stringify({api:'staff-test-v1',op,token:t,...fields}),signal:c.signal});if(!r.ok)throw Error('HTTP通信エラー');const v=await r.json();if(g!==generation||token()!==t||document.hidden)throw Error('STALE');if(!v.ok)throw Error(v.error||'処理に失敗しました。');return v;}catch(e){if(e.name==='AbortError')throw Error('60秒以内に応答がありません。再取得してください。');throw e;}finally{clearTimeout(timer);}
}
function error(e){if(e.message!=='STALE')msg(e.message||'通信に失敗しました。');}
async function load(){if(busy)return;clear();const g=generation;busySet(true);msg('取得中…');try{const t=token(),fp=await fingerprint(t);if(g!==generation||token()!==t)return;draftFingerprint=fp;const v=await api('training_list');if(v.user?.id!=='TEST001'||!Array.isArray(v.rows))throw Error('テスト職員の情報を取得できません。');msg(v.user.name+' さん：'+v.rows.length+'件');if(!v.rows.length)el('rows').append(make('p','依頼がありません。'));for(const row of v.rows){const a=make('article');a.append(make('strong',row.title),make('p','期限：'+row.due,'muted'),make('p','状態：'+row.state),button('内容を確認・回答',()=>detail(row.id)));el('rows').append(a);}}catch(e){if(g===generation)error(e);}finally{busySet(false);}}
async function detail(id){if(busy)return;const g=generation;busySet(true);msg('依頼内容を取得中…');try{const v=await api('training_detail',{id});render(v.detail);msg('依頼内容を取得しました。');}catch(e){if(g===generation)error(e);}finally{busySet(false);}}
function render(d){
 revokePdf();const panel=el('detail');panel.replaceChildren();panel.hidden=false;active=null;
 panel.append(make('h2',d.title),make('p','版：'+d.version+'　期限：'+d.due,'muted'),make('p','状態：'+d.status));
 const actions=make('div',undefined,'actions');panel.append(actions);if(d.hasPdf)actions.append(button('資料・依頼書PDFを取得',()=>pdf(d.id,'blank',pdfArea)));if(d.hasIssued)actions.append(button('発行済み任命書PDFを取得',()=>pdf(d.id,'issued',pdfArea)));const pdfArea=make('div');panel.append(pdfArea);
 if(d.appointment){const dl=make('dl');for(const [k,v] of [['役割',d.appointment.role],['任命予定日',d.appointment.start],['任期終了日',d.appointment.end||'定めなし'],['担当業務',d.appointment.duties],['依頼者',d.appointment.issuer]])dl.append(make('dt',k),make('dd',v||''));panel.append(dl);}
 if(d.score)panel.append(make('p','前回の得点：'+d.score.score+'／'+d.score.total+'　'+(d.score.passed?'全問正解':'再確認が必要'),d.score.passed?'ok':'warning'));
 if(d.answer)panel.append(make('p','本人回答：'+(d.answer==='はい'?'承諾':'辞退')));
 const old=readDrafts()[d.id];if(!d.canSubmit){saveDraft(d.id,null);panel.append(make('p','現在は回答を提出できません。','muted'));panel.scrollIntoView({block:'start'});return;}
 const restored=old&&old.attempt===d.attempt?old:null;
 const state={attempt:d.attempt,confirmed:restored?.confirmed===true,answers:Array.isArray(restored?.answers)?restored.answers.slice(0,d.items.length):Array(d.items.length).fill(''),answer:restored?.answer||'',comment:restored?.comment||'',submissionId:restored?.submissionId||'',signature:restored?.signature||''};
 while(state.answers.length<d.items.length)state.answers.push('');
 const form=make('form'),note=make('p',restored?'一時保存した回答を復元しました。':'入力中は通信不要です。','muted');panel.append(form,note);
 const store=()=>{const ok=saveDraft(d.id,state);note.textContent=ok?'このタブに一時保存済み（未提出）':'端末への一時保存ができません。画面を閉じずに提出してください。';};
 const change=()=>{state.submissionId='';state.signature='';store();refresh();};
 if(d.kind==='READ'){const lab=make('label',undefined,'choice'),x=make('input');x.type='checkbox';x.checked=state.confirmed;x.onchange=()=>{state.confirmed=x.checked;change();};lab.append(x,document.createTextNode('資料を確認しました'));form.append(lab);}
 const radio=(legend,opts,name,current,onChange)=>{const f=make('fieldset'),l=make('legend',legend);f.append(l);for(const opt of opts){const lab=make('label',undefined,'choice'),x=make('input');x.type='radio';x.name=name;x.value=opt.value;x.checked=current===opt.value;x.onchange=()=>{onChange(opt.value);change();};lab.append(x,document.createTextNode(opt.label));f.append(lab);}form.append(f);};
 if(d.kind==='SELF'||d.kind==='QUIZ')d.items.forEach((q,i)=>radio((i+1)+'. '+q,(d.kind==='SELF'?['できている','課題あり','該当なし']:['○','×']).map(v=>({label:v,value:v})),'q'+i,state.answers[i],v=>state.answers[i]=v));
 if(d.kind==='APPOINT')radio('任命のお願いについて',[{value:'はい',label:'はい（承諾します）'},{value:'いいえ',label:'いいえ（辞退します）'}],'appointment',state.answer,v=>state.answer=v);
 const lab=make('label','コメント（任意）'),ta=make('textarea');ta.maxLength=1500;ta.value=state.comment;ta.oninput=()=>{state.comment=ta.value;change();};lab.append(ta);form.append(lab);
 const submit=button('回答を提出する',()=>{},'submit');submit.type='submit';form.append(submit);
 const result=make('div');panel.append(result);
 function refresh(){submit.disabled=busy||!(d.kind==='READ'?state.confirmed:d.kind==='APPOINT'?['はい','いいえ'].includes(state.answer):state.answers.length===d.items.length&&state.answers.every(v=>(d.kind==='SELF'?['できている','課題あり','該当なし']:['○','×']).includes(v)));}
 active={refresh};refresh();
 form.onsubmit=async e=>{e.preventDefault();if(busy||submit.disabled)return;if(!confirm('この内容で正式に提出しますか？'))return;
  const payload={id:d.id,expectedAttempt:d.attempt,comment:state.comment,confirmed:state.confirmed,answers:state.answers,answer:state.answer};const sig=JSON.stringify(payload);if(state.signature!==sig||!state.submissionId){state.submissionId=crypto.randomUUID();state.signature=sig;}store();
  const g=generation;busySet(true);form.querySelectorAll('input,textarea').forEach(x=>x.disabled=true);msg('回答を提出中…');try{const v=await api('training_submit',{...payload,submissionId:state.submissionId});saveDraft(d.id,null);form.remove();note.remove();active=null;result.replaceChildren(make('p',v.receipt.replayed?'提出済みの記録を確認しました。':'回答の提出が完了しました。','ok'));if(v.receipt.kind==='QUIZ')result.append(make('p','得点：'+v.receipt.score+'／'+v.receipt.total+'　'+(v.receipt.passed?'全問正解':'再確認が必要です。'),v.receipt.passed?'ok':'warning'));if(v.receipt.kind==='APPOINT')result.append(make('p',v.receipt.answer==='はい'?'承諾を保存しました。正式な任命は承認後です。':'辞退を保存しました。'));result.append(button('依頼一覧を更新',load));msg('提出完了');}catch(e){if(g===generation){error(e);result.replaceChildren(make('p','提出結果が確認できない場合は、内容を変更せず再提出するか、一覧を再取得してください。','warning'));}}finally{busySet(false);if(form.isConnected)form.querySelectorAll('input,textarea').forEach(x=>x.disabled=false);}};
 panel.scrollIntoView({block:'start'});
}
async function pdf(id,pdfType,area){if(busy)return;const g=generation;busySet(true);msg('PDF取得中…');try{const v=await api('training_pdf',{id,pdfType});if(typeof v.pdf?.data!=='string'||v.pdf.data.length>12*1024*1024)throw Error('PDFデータ不正');const raw=atob(v.pdf.data),bytes=Uint8Array.from(raw,c=>c.charCodeAt(0));const u=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));pdfUrls.push(u);const a=make('a','PDFを開く','pdfLink');a.href=u;a.target='_blank';a.rel='noopener noreferrer';area.replaceChildren(make('p',v.pdf.name,'muted'),a,make('p','PDFを閉じた後、必要に応じて依頼を再取得してください。','muted'));msg('PDFを取得しました。');}catch(e){if(g===generation)error(e);}finally{busySet(false);}}
el('load').onclick=load;window.addEventListener('storage',e=>{if(e.key===storageKey||e.key===null){clearDrafts();clear();msg('認証情報が変更されました。再取得してください。');}});document.addEventListener('visibilitychange',()=>{if(document.hidden){clear();msg('再表示時は取得ボタンを押してください。');}});window.addEventListener('pagehide',clear);

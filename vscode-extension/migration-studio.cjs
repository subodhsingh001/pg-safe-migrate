'use strict';
const {randomBytes}=require('node:crypto');
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const p=v=>`<p>${esc(v)}</p>`;
const pre=v=>`<pre>${esc(v)}</pre>`;
const list=values=>`<ul>${values.map(v=>`<li>${esc(v)}</li>`).join('')}</ul>`;
function table(headers,rows){return `<div class="scroll"><table><thead><tr>${headers.map(h=>`<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map(v=>`<td>${esc(v??'Unknown')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;}
function studioHtml(plan,metadata={},nonce=randomBytes(24).toString('hex')){
 if(plan?.schemaVersion!==1||plan.status!=='review-required'||!Array.isArray(plan.operations)||!Array.isArray(plan.limitations))throw Error('Invalid migration plan.');
 const ops=plan.operations, title=o=>`<h2>Statement ${esc(o.statement)}: ${esc(o.kind)}</h2>`;
 const sections={
 Overview:list(plan.limitations)+p(metadata.provenance||'No live metadata provenance available.')+(plan.framework?p(`Framework: ${plan.framework.name} (${plan.framework.selection})`)+p(plan.framework.directory)+list(plan.framework.guidance):'')+ops.map(o=>title(o)+o.steps.map(s=>`<article><h3>${esc(s.phase)}</h3>${p(s.instruction)}</article>`).join('')+list((o.frameworkSteps||[]).map(s=>`${s.phase} (${s.execution}): ${s.instruction}`))).join(''),
 SQL:p('Review only. Never execute the entire report as a migration.')+ops.map(o=>title(o)+o.steps.map(s=>`<article><h3>${esc(s.phase)}</h3>${p(s.instruction)}${s.sql?pre(s.sql):p('Manual stage; no SQL generated.')}</article>`).join('')).join(''),
 Schema:metadata.comparison?p(`Source: ${metadata.comparison.source}; ${metadata.comparison.partial?'partial discovery':'reported complete'}; unknown is not drift.`)+p(`Primary key: ${metadata.comparison.primaryKey}`)+table(['Column','Local','Live','Type status','Nullability'],metadata.comparison.rows.map(r=>[r.name,r.local,r.live,r.type,r.nullability])):p('No unambiguous static comparison available.'),
 Dependencies:metadata.impact?p('Direct catalog evidence only. Application and indirect dependencies require separate review.')+(metadata.impact.partial?p('Catalog results truncated; review omitted objects.'): '')+table(['Category','Object','Scope'],metadata.impact.rows.map(r=>[r.category,r.name,r.scope])):p('No live dependency inspection available; absence of evidence is not safety.'),
 Validation:p('Not executed. No readiness approval inferred.')+ops.map(o=>title(o)+(o.validation?.checks||[]).map(c=>`<article><h3>${esc(c.phase)}</h3>${p(c.expectation)}${pre(c.sql)}</article>`).join('')+list(o.validation?.manual||[])).join(''),
 Recovery:ops.map(o=>title(o)+p(o.rollback)+list((o.recovery||[]).map(r=>`${r.stage}: ${r.action}`))).join('')
 };
 const names=Object.keys(sections);
 return `<!doctype html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'"><style nonce="${nonce}">body{font-family:var(--vscode-font-family);color:var(--vscode-foreground);padding:24px;max-width:1100px;margin:auto}nav{display:flex;flex-wrap:wrap;gap:6px;margin:20px 0}button{background:var(--vscode-button-secondaryBackground);color:var(--vscode-button-secondaryForeground);border:1px solid var(--vscode-panel-border);padding:8px 12px;cursor:pointer}button[aria-pressed=true]{background:var(--vscode-button-background);color:var(--vscode-button-foreground)}article{border:1px solid var(--vscode-panel-border);padding:12px;margin:12px 0}pre{white-space:pre-wrap;overflow-wrap:anywhere;background:var(--vscode-textCodeBlock-background);padding:12px}table{border-collapse:collapse;width:100%}th,td{text-align:left;padding:8px;border-bottom:1px solid var(--vscode-panel-border);overflow-wrap:anywhere} .scroll{overflow-x:auto}h3{margin-top:0}p,li{line-height:1.5}</style></head><body><h1>PGSAFE Migration Studio</h1><p>Review required | ${ops.length} statement(s) | No SQL executed</p><button id="markdown">Open Markdown report</button><nav aria-label="Studio sections">${names.map((n,i)=>`<button data-tab="${i}" aria-pressed="${i===0}">${n}</button>`).join('')}</nav>${names.map((n,i)=>`<section id="section${i}"${i?' hidden':''}><h2>${n}</h2>${sections[n]}</section>`).join('')}<script nonce="${nonce}">const api=acquireVsCodeApi();const buttons=[...document.querySelectorAll('[data-tab]')];buttons.forEach((b,i)=>b.addEventListener('click',()=>buttons.forEach((x,j)=>{x.setAttribute('aria-pressed',String(i===j));document.getElementById('section'+j).hidden=i!==j;})));document.getElementById('markdown').onclick=()=>api.postMessage({kind:'markdown'});</script></body></html>`;
}
function openStudio(vscode,plan,metadata,markdown){
 const html=studioHtml(plan,metadata);
 const panel=vscode.window.createWebviewPanel('pgsafeStudio','PGSAFE: Migration Studio',vscode.ViewColumn.Beside,{enableScripts:true,localResourceRoots:[]});
 const listener=panel.webview.onDidReceiveMessage(async msg=>{if(msg?.kind!=='markdown'||vscode.workspace.isTrusted!==true)return;try{const doc=await vscode.workspace.openTextDocument({language:'markdown',content:markdown});await vscode.window.showTextDocument(doc,{preview:true});}catch{vscode.window.showErrorMessage('PGSAFE: Could not open Markdown report.');}});
 panel.onDidDispose(()=>listener.dispose());panel.webview.html=html;return panel;
}
module.exports={studioHtml,openStudio};

'use strict';
// Direct catalog evidence only; absence is not proof of safety.
function analyze(live,column){
 const data=live?.intelligence;if(!data)return null;
 const rows=[];const add=(category,name,scope)=>rows.push({category,name,scope});
 for(const c of data.constraints?.rows||[]){const category=c.kind==='f'?(c.outgoing?'Outgoing foreign key':'Incoming foreign key'):({p:'Primary key',u:'Unique constraint',c:'Check constraint',x:'Exclusion constraint'}[c.kind]||'Constraint');add(category,c.name,'Table review');}
 for(const i of data.indexes?.rows||[])add('Index',i.name,'Table review');
 for(const t of data.triggers?.rows||[])add('Trigger',t.name,'Table review');
 for(const d of data.dependencies?.rows||[]){const scope=d.column_name===column?'Selected column':d.column_number===0?'Table level':d.column_name?'Other column':'Column unknown';add(({v:'View',m:'Materialized view'}[d.view_kind]||({i:'Internal dependency',a:'Automatic dependency',n:'Normal dependency'}[d.kind]||'Catalog dependency')),d.view_name||d.dependent,scope);}
 return {partial:Object.values(data).some(s=>s.truncated),rows};
}
function format(report){if(!report)return '';return ['Migration impact — direct catalog evidence only',...(report.partial?['Catalog results truncated; review omitted objects.']:[]),...report.rows.map(r=>`${r.category}: ${r.name} | ${r.scope}`),'Review application writers, dynamic SQL and indirect dependencies separately. No safety approval inferred.'].join('\n');}
module.exports={analyze,format};

'use strict';
const fs=require('node:fs/promises');
const path=require('node:path');
const profiles={raw:'Use your reviewed SQL runner; record each stage separately.',prisma:'Review schema.prisma and client compatibility; create migrations using Prisma tooling. Verify explicit transaction statements.',drizzle:'Use Drizzle tooling to maintain snapshots and journal; verify driver transaction behavior.',flyway:'Use reviewed versioned migrations and verify per-script transaction configuration.', 'node-pg-migrate':'Create migrations using node-pg-migrate tooling; verify transaction settings and isolate concurrent indexes.'};
const frameworks=Object.keys(profiles);
function applyProvenance(plan,provenance){
 if(provenance) plan.limitations=plan.limitations.map(v=>v.replace(/^Schema context is operator supplied and not verified against a live database\./,provenance));
 return plan;
}
function buildExport(plan,framework,markdown){
 if(!frameworks.includes(framework)||plan?.schemaVersion!==1||plan.status!=='review-required'||!Array.isArray(plan.operations))throw Error('Invalid export options.');
 const files=new Map();const entries=[];
 files.set('readme.md',`# PGSAFE review bundle\n\nFramework: ${framework}\n\n${profiles[framework]}\n\nReview only. SQL is stored as text, not runnable migration files. No execution or migration history changes. Never run all stages together. Backfill requires synchronized writers and one short transaction per batch. Concurrent indexes require execution outside a transaction. Contract requires separate approval.\n`);
 files.set('migration-plan.md',markdown);
 for(const [i,op] of plan.operations.entries()){
  for(const [j,s] of op.steps.entries()){
   const name=`statement-${i+1}-stage-${j+1}.md`;
   files.set(name,`# ${s.phase}\n\n${s.instruction}\n\n${s.sql?'Review-only SQL:\n\n'+s.sql:'Manual stage; no SQL supplied.'}\n`);
   entries.push({file:name,statement:i+1,phase:s.phase,sqlPresent:typeof s.sql==='string',execution:op.frameworkSteps?.[j]?.execution??'review-required'});
  }
  files.set(`statement-${i+1}-validation.md`,(op.validation?.checks??[]).map(c=>`${c.phase}: ${c.expectation}\n${c.sql}`).join('\n\n')+'\n\nNot executed.\n');
  files.set(`statement-${i+1}-recovery.md`,[op.rollback,...(op.recovery??[]).map(r=>`${r.stage}: ${r.action}`)].join('\n\n'));
 }
 files.set('migration-manifest.json',JSON.stringify({schemaVersion:1,status:'review-required',framework,originalFramework:plan.framework?.name??null,limitations:plan.limitations,entries},null,2));
 return files;
}
// Native candidates remain deliberately outside migration runner directories.
function buildNative(plan,framework,markdown){
 const files=buildExport(plan,framework,markdown);
 const manifest=JSON.parse(files.get('migration-manifest.json'));
 manifest.format='native-candidates';manifest.candidates=[];
 for(const [i,op] of plan.operations.entries())for(const [j,step] of op.steps.entries()){
  if(typeof step.sql!=='string'||!step.sql.trim()||step.phase==='contract')continue;
  const base=`statement-${i+1}-stage-${j+1}`;
  const manual=['backfill','validate','validate-constraint'].includes(step.phase)||op.kind==='create-index';
  let name=base+'-review.sql';let content='-- PGSAFE REVIEW CANDIDATE: do not run automatically.\n'+step.sql+'\n';
  if(!manual&&framework==='prisma')name=base+'/migration.sql';
  if(!manual&&framework==='flyway')name=`V${i+1}_${j+1}__pgsafe_candidate.sql`;
  if(!manual&&framework==='drizzle')name=base+'-candidate.sql';
  if(!manual&&framework==='node-pg-migrate'){
   name=base+'-candidate.cjs';
   content="// PGSAFE review candidate. Remove the guard only after review.\nexports.up = pgm => {\n  throw new Error('PGSAFE review required');\n  pgm.sql("+JSON.stringify(step.sql)+");\n};\nexports.down = () => { throw new Error('Manual recovery required'); };\n";
  }
  files.set(name,content);manifest.candidates.push({file:name,statement:i+1,phase:step.phase,manual,execution:op.kind==='create-index'?'outside-transaction':step.phase==='backfill'?'one-short-transaction-per-batch':step.phase==='validate'?'read-only-review':'separately-reviewed'});
 }
 files.set('migration-manifest.json',JSON.stringify(manifest,null,2));
 files.set('readme.md',`# PGSAFE native review candidates\n\n${profiles[framework]}\n\nDo not point a migration runner at this directory. Candidate SQL is not an approved migration. Backfill and validation are manual; concurrent indexes require a separate nontransactional procedure. Review each stage independently. No migration history is modified. Rename Flyway candidate versions to unused project versions. Node candidates intentionally throw until reviewed.\n`);
 return files;
}
function checkDestination(parent){
 const parts=path.resolve(parent).split(path.sep).map(part=>part.replace(/[. ]+$/g,''));
 if(parts.some(part=>/^pgsafe-(review|native)-/i.test(part)||/^(migrations|migration|drizzle)$/i.test(part))){
  throw Error('Choose a dedicated export folder outside existing bundles and migration directories.');
 }
}

function validateFiles(files,native){
 const seen=new Set();
 for(const [name,content] of files){
  const valid=/^(?:statement-[0-9]+-stage-[0-9]+\/)?[a-zA-Z0-9_-]+\.(md|json|sql|cjs)$/.test(name);
  const device=/(?:^|\/)(?:con|prn|aux|nul|com[0-9]|lpt[0-9])\./i.test(name);
  if(!valid||device||seen.has(name.toLowerCase())||(!native&&!/\.(md|json)$/.test(name))){
   throw Error('Invalid export filename.');
  }
  if(typeof content!=='string')throw Error('Invalid export contents.');
  seen.add(name.toLowerCase());
 }
}

async function writeExport(parent,files,native=false,assertTrusted=()=>{}){
 validateFiles(files,native);
 checkDestination(parent);
 parent=await fs.realpath(parent);
 checkDestination(parent);
 assertTrusted();
 const dir=await fs.mkdtemp(path.join(parent,native?'pgsafe-native-':'pgsafe-review-'));
 const directories=new Set([dir]);
 try{
  for(const [name,content] of files){
   assertTrusted();
   const target=path.join(dir,name);
   const folder=path.dirname(target);
   if(!directories.has(folder)){
    await fs.mkdir(folder,{mode:0o700});
    directories.add(folder);
   }
   assertTrusted();
   await fs.writeFile(target,content,{flag:'wx',mode:0o600});
  }
  assertTrusted();
  return dir;
 }catch(error){
  try{await fs.rm(dir,{recursive:true,force:true});}
  catch(cleanupError){throw new AggregateError([error,cleanupError],'Export failed and its incomplete bundle could not be removed.');}
  throw error;
 }
}
async function exportReview(vscode,plan,markdown){
 const framework=await vscode.window.showQuickPick(frameworks,{placeHolder:'Choose export framework'});if(!framework)return;
 const mode=await vscode.window.showQuickPick(['Review bundle','Native migration candidates'],{placeHolder:'Choose export format'});if(!mode)return;
 const native=mode==='Native migration candidates';
 const root=vscode.workspace.workspaceFolders?.[0]?.uri;
 const choice=await vscode.window.showQuickPick(root?.scheme==='file'?['Default: pgsafe-exports','Choose folder']:['Choose folder'],{placeHolder:'Choose export destination'});if(!choice)return;
 if(vscode.workspace.isTrusted!==true)return;
 const assertTrusted=()=>{if(vscode.workspace.isTrusted!==true)throw Error('Workspace trust changed during export.');};
 const files=native?buildNative(plan,framework,markdown):buildExport(plan,framework,markdown);
 let parent;
 if(choice==='Default: pgsafe-exports'){
  checkDestination(root.fsPath);
  parent=path.join(await fs.realpath(root.fsPath),'pgsafe-exports');
  checkDestination(parent);
  assertTrusted();
  try{await fs.mkdir(parent,{mode:0o700});}
  catch(error){if(error.code!=='EEXIST')throw error;}
  if(!(await fs.lstat(parent)).isDirectory()){
   throw Error('Choose a dedicated export folder. The default location must be a local directory.');
  }
 }
 else {const selected=await vscode.window.showOpenDialog({canSelectFolders:true,canSelectFiles:false,canSelectMany:false,openLabel:'Export here'});if(!selected?.length||selected[0].scheme!=='file')return;parent=selected[0].fsPath;}
 if(vscode.workspace.isTrusted!==true)return;
 checkDestination(parent);
 const dir=await vscode.window.withProgress({location:vscode.ProgressLocation.Notification,title:'PGSAFE: Exporting review files'},()=>writeExport(parent,files,native,assertTrusted));
 void Promise.resolve(vscode.window.showInformationMessage(`PGSAFE: Exported ${files.size} files to ${dir}`,'Open Export Folder','View Manifest','Copy Path')).then(async action=>{
 if(action==='Open Export Folder')await vscode.commands.executeCommand('revealFileInOS',vscode.Uri.file(dir));
 if(action==='View Manifest')await vscode.window.showTextDocument(await vscode.workspace.openTextDocument(vscode.Uri.file(path.join(dir,'migration-manifest.json'))));
 if(action==='Copy Path')await vscode.env.clipboard.writeText(dir);
 }).catch(()=>vscode.window.showErrorMessage('PGSAFE: Export saved, but the requested action failed.'));
 return dir;
}
module.exports={applyProvenance,buildExport,buildNative,writeExport,exportReview,checkDestination};

// Opt-in integration test. Never connects to an existing database.
const {execFile}=require('node:child_process');
const {promisify}=require('node:util');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const run=promisify(execFile);
const opts={timeout:90000,maxBuffer:1024*1024,windowsHide:true};
const root=path.resolve(__dirname,'..');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function main(){
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'pgsafe-concurrent-')); let id;
 try{
 const file=path.join(tmp,'migration.sql'), context=path.join(tmp,'context.json');
 fs.writeFileSync(file,'ALTER TABLE public.orders RENAME COLUMN email TO email_address;');
 fs.writeFileSync(context,JSON.stringify({schemaVersion:1,tables:[{schema:'public',table:'orders',columns:[{name:'tenant_id',type:'bigint'},{name:'order_id',type:'bigint'},{name:'email',type:'text'}],backfill:{primaryKey:['tenant_id','order_id'],batchSize:100,stableKey:true,dualWritesReady:true}}]}));
 const {stdout}=await run(process.execPath,[path.join(root,'bin/cli.js'),'generate',file,'--schema-context',context,'--format','json'],opts);
 const op=JSON.parse(stdout).operations[0];
 const sql=phase=>{const s=op.steps.find(x=>x.phase===phase)?.sql;assert.ok(s,phase);return s;};
 const batch=sql('backfill'), validate=sql('validate');
 id=(await run('docker',['run','-d','--rm','--network','none','-e','POSTGRES_HOST_AUTH_METHOD=trust','postgres:16'],opts)).stdout.trim();
 assert.match(id,/^[a-f0-9]{64}$/);
 const query=async s=>(await run('docker',['exec',id,'psql','-X','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1','-Atq','-c',"SET statement_timeout='15s'; SET lock_timeout='2s'; "+s],opts)).stdout.trim();
 let ready=false;for(let i=0;i<60;i++){try{await run('docker',['exec',id,'pg_isready','-h','127.0.0.1','-U','postgres'],opts);ready=true;break;}catch{await sleep(1000);}}assert.ok(ready);
 await query('CREATE TABLE public.orders(tenant_id bigint,order_id bigint,email text,PRIMARY KEY(tenant_id,order_id)); INSERT INTO public.orders SELECT t,o,CASE WHEN o%5=0 THEN NULL ELSE t::text||\'-\'||o::text END FROM generate_series(1,5)t CROSS JOIN generate_series(1,500)o;');
 await query(sql('expand')); assert.equal(await query(validate),'2000');
 await query('BEGIN; '+batch+' ROLLBACK;'); assert.equal(await query(validate),'2000'); console.log('PASS: rollback preserves pending work');
 // Hold a known mismatched row until the worker has completed a batch.
 const lock=query("BEGIN; SELECT 1 FROM public.orders WHERE tenant_id=1 AND order_id=1 FOR UPDATE; SELECT pg_sleep(8); COMMIT;");
 try{
 let held=false;for(let i=0;i<30;i++){if(Number(await query("SELECT count(*) FROM pg_stat_activity WHERE pid<>pg_backend_pid() AND wait_event='PgSleep' AND query LIKE '%FOR UPDATE%'"))>0){held=true;break;}await sleep(100);}assert.ok(held,'lock holder not observed');
 await query(batch);assert.equal(await query('SELECT (email_address IS DISTINCT FROM email)::int FROM public.orders WHERE tenant_id=1 AND order_id=1;'),'1');assert.equal(await query(validate),'1900');console.log('PASS: locked row skipped, other rows updated');
 }finally{await lock;}
 // Two independent workers, with a third session performing synchronized writes.
 const worker=async()=>{for(let i=0;i<30;i++){await query('BEGIN ISOLATION LEVEL READ COMMITTED; '+batch+' COMMIT;');}};
 const writer=async()=>{for(let i=1;i<=10;i++){await query(`BEGIN; UPDATE public.orders SET email='changed-${i}',email_address='changed-${i}' WHERE tenant_id=1 AND order_id=${i}; INSERT INTO public.orders VALUES(6,${i},'new-${i}','new-${i}'); COMMIT;`);}};
 const results=await Promise.allSettled([worker(),worker(),writer()]);for(const r of results)if(r.status==='rejected')throw r.reason;
 // A final reconciliation after workers and writers stop is independent of SKIP LOCKED.
 for(let i=0;i<25&&Number(await query(validate))>0;i++)await query(batch);
 assert.equal(await query(validate),'0');
 assert.equal(await query('SELECT count(*) FROM public.orders;'),'2510');
 assert.equal(await query('SELECT count(*) FROM public.orders WHERE email IS NULL AND email_address IS NULL;'),'498');
 assert.equal(await query("SELECT count(*) FROM public.orders WHERE tenant_id=1 AND order_id BETWEEN 1 AND 10 AND email='changed-'||order_id::text AND email_address=email;"),'10');
 assert.equal(await query("SELECT count(*) FROM public.orders WHERE tenant_id=6 AND email='new-'||order_id::text AND email_address=email;"),'10');
 await query(batch);assert.equal(await query(validate),'0');console.log('PASS: concurrent sessions, composite keys, dual writes, NULLs, reconciliation and repeatability');
 }finally{try{if(id&&/^[a-f0-9]{64}$/.test(id))await run('docker',['rm','-f',id],opts);}finally{fs.rmSync(tmp,{recursive:true,force:true});}}
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});

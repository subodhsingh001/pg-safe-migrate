// Run only against a container created by this script. No external URL accepted.
const {execFileSync}=require('node:child_process');
const {randomBytes}=require('node:crypto');
const path=require('node:path');
const fs=require('node:fs/promises');
const os=require('node:os');
const assert=require('node:assert/strict');
const run=(cmd,args,options={})=>execFileSync(cmd,args,{encoding:'utf8',timeout:180000,maxBuffer:2*1024*1024,windowsHide:true,...options})?.trim();
const password=randomBytes(24).toString('hex');
const name='pgsafe-orm-'+randomBytes(8).toString('hex');
let id;
async function main(){
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'pgsafe-acceptance-'));
 try{
 id=run('docker',['run','-d','--rm','--name',name,'-e','POSTGRES_PASSWORD='+password,'-p','127.0.0.1::5432','postgres:16']);
 assert.match(id,/^[a-f0-9]{64}$/);
 let ready=false;for(let i=0;i<60;i++){try{run('docker',['exec',id,'pg_isready','-h','127.0.0.1','-U','postgres'],{stdio:'pipe'});ready=true;break;}catch{await new Promise(r=>setTimeout(r,1000));}}assert.ok(ready,'Database not ready');
 const port=run('docker',['port',id,'5432/tcp']).match(/^127\.0\.0\.1:(\d+)$/)?.[1];assert.ok(port,'Unexpected port binding');
 const query=sql=>run('docker',['exec',id,'psql','-X','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1','-Atq','-c',sql]);
 const url=`postgresql://postgres:${password}@127.0.0.1:${port}/postgres`;
 if(process.argv[2]==='--native-runners'){
   const {verifyNativeRunners}=await import('./verify-native-runners.mjs');
   return await verifyNativeRunners({root,url,query,id,run,password});
 }
 if(process.argv[2]==='--recovery'){
   const {verifyRecovery}=await import('./verify-recovery.mjs');
   return await verifyRecovery({root,url});
 }
 if(process.argv[2]==='--connection-security'){
   const {verifyConnectionSecurity}=await import('./verify-connection-security.mjs');
   return await verifyConnectionSecurity({root,url,id,run,query});
 }
 assert.equal(process.argv.length,2,'Unknown verification option');
 const {exportCandidates}=await import('./native-candidates.mjs');
 for(const framework of ['prisma','drizzle','flyway','node-pg-migrate']) {
   await exportCandidates(root,framework,'public','pgsafe_runner');
 }
 const raw=await exportCandidates(root,'raw','public','pgsafe_runner');
 query('CREATE TABLE public.pgsafe_runner(id bigint PRIMARY KEY,email text);');
 query("INSERT INTO public.pgsafe_runner VALUES (1, 'old@example.test');");
 query(await fs.readFile(raw.expand,'utf8'));
 const validate=await fs.readFile(raw.validate,'utf8');
 assert.equal(query(validate),'1');
 const backfill=await fs.readFile(raw.backfill,'utf8');
 query(backfill);
 assert.equal(query(validate),'0');
 query(backfill);
 assert.equal(query(validate),'0');
 query(await fs.readFile(raw.index,'utf8'));
 assert.equal(query("SELECT indisvalid FROM pg_index WHERE indexrelid='pgsafe_native_email_idx'::regclass"),'t');
 assert.equal(query("SELECT count(*) FROM information_schema.columns WHERE table_schema='public' AND table_name='pgsafe_runner' AND column_name='email_address'"),'1');
 console.log('PASS: raw PostgreSQL native export candidate');
 const {verify}=await import('./verify.mjs');
 await verify(url);
 }finally{
  try{if(id&&/^[a-f0-9]{64}$/.test(id))run('docker',['rm','-f',id]);}
  finally{await fs.rm(root,{recursive:true,force:true});}
 }
}
main().catch(error=>{
 console.error('ORM verification failed:',String(error.message).replaceAll(password,'[redacted]'));
 process.exitCode=1;
});

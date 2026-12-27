'use strict';
const assert=require('node:assert/strict'),http=require('node:http'),seed=require('../data/seed.json');
const {createHandler}=require('../lib/api'),{serverConfig}=require('../lib/supabase');
const adminId='8af7b26d-9eb6-4f4e-8ff1-6dcd7533e384';
let state=structuredClone(seed),files=new Set(),tokenStore=new Set(),token='header.test.signature',counter=0;
const fake=()=>({
 async signIn(email,password){if(email!=='admin@example.test'||password!=='strong-test-password')return null;tokenStore.add(token);return{accessToken:token,expiresIn:3600,user:{id:adminId}}},
 async getUser(t){return tokenStore.has(t)?{id:adminId}:null},
 async signOut(t){tokenStore.delete(t)},
 async read(){return structuredClone(state)},
 async write(value,user){assert.equal(user.id,adminId);state=structuredClone(value);counter++;return value},
 async signUpload(name){return{signedUrl:'https://test-project.supabase.co/storage/v1/object/upload/sign/portfolio-media/'+name+'?token=test',publicKey:'sb_publishable_test'}},
 async exists(name){return files.has(name)},
 publicUrl(name,download){return 'https://test-project.supabase.co/storage/v1/object/public/portfolio-media/'+name+(download?'?download=SOMASRIABISHEK-B-Resume.pdf':'')}
});
let server,base;
async function start(){const handle=createHandler(fake);server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');const m=u.pathname.match(/^\/api\/(.+)$/);return handle(req,res,m?m[1]:'media',m?undefined:u.pathname.slice(9))});await new Promise(ok=>server.listen(0,'127.0.0.1',ok));base='http://127.0.0.1:'+server.address().port}
async function stop(){if(server)await new Promise(ok=>server.close(ok))}
async function req(p,method='GET',body,session,extra={}){
 return fetch(base+p,{method,headers:{...(body===undefined?{}:{'Content-Type':'application/json'}),...(session?{cookie:session}:{}),...extra},body:body===undefined?undefined:JSON.stringify(body),redirect:'manual'})
}
(async()=>{try{
 assert.throws(()=>serverConfig({}),/not configured/);
 assert.equal(serverConfig({SUPABASE_URL:'https://demo.supabase.co',SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test',SUPABASE_SECRET_KEY:'sb_secret_test',ADMIN_USER_ID:adminId}).adminId,adminId);
 assert.throws(()=>serverConfig({SUPABASE_URL:'https://demo.supabase.co',SUPABASE_PUBLISHABLE_KEY:'sb_secret_test',SUPABASE_SECRET_KEY:'sb_secret_other',ADMIN_USER_ID:adminId}),/Never interchange/);
 await start();
 let res=await req('/api/content');assert.equal(res.status,200);const initial=await res.json();assert.equal(initial.profile.name,'SOMASRIABISHEK B');assert.equal(initial.profile.phone,'');
 assert.equal((await req('/api/content','PUT',{})).status,401);
 assert.equal((await req('/api/upload','POST',{type:'image/jpeg',size:23,kind:'image'})).status,401);
 assert.equal((await req('/api/login','POST',{email:'admin@example.test',password:'wrong'})).status,401);
 assert.equal((await req('/api/login','POST',{email:'admin@example.test',password:'strong-test-password'},undefined,{origin:'https://evil.example'})).status,403);
 res=await req('/api/login','POST',{email:'admin@example.test',password:'strong-test-password'},undefined,{'x-forwarded-proto':'https'});assert.equal(res.status,200);
 const setCookie=res.headers.get('set-cookie');assert.ok(setCookie.includes('HttpOnly')&&setCookie.includes('SameSite=Strict')&&setCookie.includes('Secure'));const cookie=setCookie.split(';')[0];assert.equal((await(await req('/api/auth','GET',undefined,cookie)).json()).authenticated,true);
 const data=await(await req('/api/content','GET',undefined,cookie)).json();assert.ok(data.profile.phone);
 assert.equal((await req('/api/upload','POST',{type:'text/html',size:20,kind:'image'},cookie)).status,400);
 assert.equal((await req('/api/upload','POST',{type:'image/webp',size:9*1024*1024,kind:'image'},cookie)).status,400);
 for(const [type,size,kind] of [['image/webp',200,'image'],['application/pdf',500,'pdf']]){
  res=await req('/api/upload','POST',{type,size,kind},cookie);assert.equal(res.status,200);const upload=await res.json();assert.match(upload.path,/^\/uploads\/[a-f0-9-]{36}\.(webp|pdf)$/);assert.ok(upload.signedUrl.includes(upload.path.slice(9)));
  if(kind==='image')data.scenes[0].character=upload.path;else data.profile.resume=upload.path;
 }
 res=await req('/api/content','PUT',data,cookie);assert.equal(res.status,400,'Unuploaded paths must be rejected');
 files.add(data.profile.resume.slice(9));files.add(data.scenes[0].character.slice(9));data.profile.tagline='Verified cloud edit';
 res=await req('/api/content','PUT',data,cookie);if(res.status!==200)throw Error(await res.text());assert.equal(counter,1);
 assert.equal((await req('/api/content','PUT',data,cookie,{'sec-fetch-site':'cross-site'})).status,403);
 let media=await req(data.profile.resume+'?download=1');assert.equal(media.status,302);assert.ok(media.headers.get('location').includes('?download='));
 assert.equal((await req('/api/media?name=..%2Fsecret')).status,404);
 const publicResponse=await(await req('/api/content')).json();assert.equal(publicResponse.profile.phone,'');assert.equal(publicResponse.profile.tagline,'Verified cloud edit');assert.equal(publicResponse.profile.resume,data.profile.resume);
 await stop();await start();assert.equal((await(await req('/api/content')).json()).profile.tagline,'Verified cloud edit');
 res=await req('/api/logout','POST',{},cookie);assert.equal(res.status,200);assert.ok(res.headers.get('set-cookie').includes('Max-Age=0'));
 assert.equal((await req('/api/content','PUT',data,cookie)).status,401);
 console.log('PASS: mock cloud data read/write and restart persistence; admin identity, session cookie, CSRF, upload signing, media validation, public phone masking, resume redirects.');
}catch(err){console.error(err);process.exitCode=1}finally{await stop()}})();

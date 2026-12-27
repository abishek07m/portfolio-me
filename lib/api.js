'use strict';
const crypto=require('node:crypto');
const {normalize,UPLOAD_RE}=require('./validate');
const {makeAdapter}=require('./supabase');
const MAX_UPLOAD=8*1024*1024;
const TYPES={'image/png':'png','image/jpeg':'jpg','image/webp':'webp','application/pdf':'pdf'};
const COOKIE='city_admin';
const noStore='private, no-store, max-age=0';
function respond(res,status,payload){
  res.statusCode=status;
  res.setHeader('Content-Type','application/json; charset=utf-8');
  res.setHeader('Cache-Control',noStore);
  res.end(JSON.stringify(payload));
}
function headers(res){
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Referrer-Policy','same-origin');
  res.setHeader('Cache-Control',noStore);
}
function sameOrigin(req){
  if(req.headers['sec-fetch-site']&&!['same-origin','none'].includes(req.headers['sec-fetch-site']))return false;
  const origin=req.headers.origin;if(!origin)return true;try{return new URL(origin).host===req.headers.host}catch{return false}
}
function tokenFrom(req){
  const token=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(COOKIE+'='))?.slice(COOKIE.length+1);
  return token&&token.length<6000&&/^[A-Za-z0-9._-]+$/.test(token)?token:'';
}
function cookie(res,token,expiresIn,req){
  const secure=process.env.VERCEL==='1'||process.env.SECURE_COOKIES==='true'||req.headers['x-forwarded-proto']==='https';
  res.setHeader('Set-Cookie',COOKIE+'='+token+'; HttpOnly; SameSite=Strict; Path=/; Max-Age='+Math.max(0,Math.min(86400,Math.floor(expiresIn)))+(secure?'; Secure':''));
}
async function readJson(req,max=1024*1024){
  if(!String(req.headers['content-type']||'').toLowerCase().startsWith('application/json'))throw Object.assign(Error('Expected a JSON request.'),{status:415});
  if(req.body!==undefined){
    const b=typeof req.body==='string'||Buffer.isBuffer(req.body)?req.body:JSON.stringify(req.body);
    if(Buffer.byteLength(b)>max)throw Object.assign(Error('Request is too large.'),{status:413});
    try{return JSON.parse(Buffer.isBuffer(b)?b.toString():b)}catch{throw Error('Invalid JSON')}
  }
  let chunks=[],size=0;
  for await(const chunk of req){size+=chunk.length;if(size>max)throw Object.assign(Error('Request is too large.'),{status:413});chunks.push(chunk)}
  try{return JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{throw Error('Invalid JSON')}
}
function publicContent(content,authorized){
  const out=structuredClone(content);
  if(!authorized&&!out.profile.showPhone)out.profile.phone='';
  return out;
}
function mediaReferences(value,out=new Set()){
  if(typeof value==='string'&&UPLOAD_RE.test(value))out.add(UPLOAD_RE.exec(value)[1]);
  else if(value&&typeof value==='object')for(const child of Object.values(value))mediaReferences(child,out);
  return out;
}
function createHandler(adapterFactory=makeAdapter){
  return async function handle(req,res,action,mediaName){
    headers(res);
    try{
      const method=req.method||'GET';
      if(['POST','PUT','PATCH','DELETE'].includes(method)&&!sameOrigin(req))return respond(res,403,{error:'Cross-site requests are not allowed.'});
      const a=adapterFactory();
      const token=tokenFrom(req);
      const user=async()=>token?await a.getUser(token):null;
      if(action==='auth'&&method==='GET')return respond(res,200,{authenticated:!!(await user())});
      if(action==='login'&&method==='POST'){
        const body=await readJson(req,10000);
        const email=typeof body.email==='string'?body.email.trim():'';const pass=typeof body.password==='string'?body.password:'';
        if(!email||email.length>254||!pass||pass.length>512)return respond(res,400,{error:'Enter your email and password.'});
        const result=await a.signIn(email,pass);
        if(!result)return respond(res,401,{error:'Incorrect credentials or account not authorized.'});
        cookie(res,result.accessToken,result.expiresIn,req);
        return respond(res,200,{ok:true});
      }
      if(action==='logout'&&method==='POST'){
        if(token)await a.signOut(token);
        cookie(res,'',0,req);return respond(res,200,{ok:true});
      }
      if(action==='content'&&method==='GET'){
        const authenticated=!!(await user());const content=await a.read();
        return respond(res,200,publicContent(content,authenticated));
      }
      if(action==='content'&&method==='PUT'){
        const admin=await user();if(!admin)return respond(res,401,{error:'Sign in as the admin first. If your session expired, sign in again.'});
        const body=await readJson(req);
        const updated=normalize(body);
        // Verify every referenced uploaded file exists in our fixed bucket.
        const references=[...mediaReferences(updated)];
        const checks=await Promise.all(references.map(async name=>await a.exists(name)));
        if(!checks.every(Boolean))return respond(res,400,{error:'One or more uploaded files are missing. Upload them again before saving.'});
        const saved=await a.write(updated,admin);
        return respond(res,200,{ok:true,content:saved});
      }
      if(action==='upload'&&method==='POST'){
        const admin=await user();if(!admin)return respond(res,401,{error:'Sign in as the admin first.'});
        const body=await readJson(req,10000), type=body.type, size=body.size, kind=body.kind;
        if(!Object.hasOwn(TYPES,type)||!Number.isSafeInteger(size)||size<1||size>MAX_UPLOAD||!['image','pdf'].includes(kind)||((kind==='pdf')!==(type==='application/pdf')))return respond(res,400,{error:'Select a JPEG, PNG, WebP image or PDF, maximum 8 MB.'});
        const name=crypto.randomUUID()+'.'+TYPES[type];
        const signed=await a.signUpload(name);
        return respond(res,200,{path:'/uploads/'+name,...signed});
      }
      if(action==='media'&&['GET','HEAD'].includes(method)){
        const u=new URL(req.url,'http://localhost');const name=mediaName||u.searchParams.get('name')||(typeof req.query?.name==='string'?req.query.name:'');
        if(!name||!UPLOAD_RE.test('/uploads/'+name))return respond(res,404,{error:'Not found'});
        const download=name.endsWith('.pdf')&&(u.searchParams.get('download')==='1'||req.query?.download==='1');
        const url=a.publicUrl(name,download);
        res.statusCode=302;
        res.setHeader('Location',url);res.setHeader('Cache-Control','public, max-age=3600');
        return res.end();
      }
      return respond(res,405,{error:'Method not allowed.'});
    }catch(error){
      const status=error.status||400;
      return respond(res,status,{error:status>=500?(error.status===503?error.message:'Service unavailable.'):error.message||'Request failed.'});
    }
  };
}
const handle=createHandler();
module.exports={handle,createHandler};

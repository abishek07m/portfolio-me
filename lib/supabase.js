'use strict';
const {createClient} = require('@supabase/supabase-js');
const seed = require('../data/seed.json');
const BUCKET = 'portfolio-media';
function legacyRole(key){try{return JSON.parse(Buffer.from(key.split('.')[1],'base64url').toString('utf8')).role}catch{return ''}}
function serverConfig(env=process.env) {
  const url=env.SUPABASE_URL?.trim(), publishable=env.SUPABASE_PUBLISHABLE_KEY?.trim()||env.SUPABASE_ANON_KEY?.trim(), secret=env.SUPABASE_SECRET_KEY?.trim()||env.SUPABASE_SERVICE_ROLE_KEY?.trim(), adminId=env.ADMIN_USER_ID?.trim();
  if(!url||!publishable||!secret||!adminId) throw Object.assign(new Error('Supabase is not configured. Set the four environment variables in the setup guide.'),{status:503});
  let parsed;try{parsed=new URL(url)}catch{throw Object.assign(new Error('Invalid SUPABASE_URL.'),{status:503})}
  if(parsed.protocol!=='https:'||!parsed.hostname.endsWith('.supabase.co')||parsed.pathname!=='/'||parsed.search||parsed.hash||parsed.username||parsed.password)throw Object.assign(new Error('Use the Supabase project HTTPS URL from its Dashboard.'),{status:503});
  if(publishable===secret||(!publishable.startsWith('sb_publishable_')&&legacyRole(publishable)!=='anon')||(!secret.startsWith('sb_secret_')&&legacyRole(secret)!=='service_role'))throw Object.assign(new Error('Check that the public key is publishable/anon and the private key is secret/service_role. Never interchange them.'),{status:503});
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(adminId))throw Object.assign(new Error('ADMIN_USER_ID must be the admin user UUID from Supabase Auth.'),{status:503});
  return {url:parsed.origin,publishable,secret,adminId:adminId.toLowerCase()};
}
function makeAdapter(env=process.env){
  const cfg=serverConfig(env), options={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
  const admin=createClient(cfg.url,cfg.secret,options), auth=createClient(cfg.url,cfg.publishable,options);
  const bucket=admin.storage.from(BUCKET);
  const isAdmin=user=>typeof user?.id==='string'&&user.id.toLowerCase()===cfg.adminId;
  function checked(result, fallback='Database or storage unavailable. Check the Supabase setup.'){
    if(result.error){
      // Vendor error details are never exposed to the browser (they may contain internals).
      console.error('Supabase operation failed:',result.error.code||result.error.name||'unknown');
      throw Object.assign(new Error(fallback),{status:503});
    }return result.data;
  }
  async function read() {
    const row=checked(await admin.from('portfolio_state').select('content').eq('id','main').maybeSingle());
    if(row?.content) return row.content;
    // First-run bootstrap: concurrent requests must not overwrite an already edited document.
    checked(await admin.from('portfolio_state').upsert({id:'main',content:seed},{onConflict:'id',ignoreDuplicates:true}));
    const initial=checked(await admin.from('portfolio_state').select('content').eq('id','main').single());
    return initial.content;
  }
  return {
    async signIn(email,password) {
      const {data,error}=await auth.auth.signInWithPassword({email,password});
      if(error||!isAdmin(data?.user)||!data?.session?.access_token)return null;
      return {accessToken:data.session.access_token,expiresIn:data.session.expires_in||3600,user:data.user};
    },
    async getUser(token) {
      const {data,error}=await auth.auth.getUser(token);
      if(error||!isAdmin(data?.user))return null;
      return data.user;
    },
    async signOut(token){try{await auth.auth.admin.signOut(token,'local')}catch{}},
    read,
    async write(content,user){
      checked(await admin.from('portfolio_state').upsert({id:'main',content,updated_at:new Date().toISOString(),updated_by:user.id},{onConflict:'id'}));
      return content;
    },
    async signUpload(fileName){
      const data=checked(await bucket.createSignedUploadUrl(fileName,{upsert:false}),'Unable to authorize file upload. Check the portfolio-media bucket.');
      if(typeof data?.signedUrl!=='string')throw Object.assign(Error('Upload authorization failed.'),{status:503});
      return {signedUrl:data.signedUrl,publicKey:cfg.publishable};
    },
    async exists(fileName){
      // Metadata check avoids downloading images or PDFs through a function.
      try{const result=await bucket.exists(fileName);return result.data===true;}catch{throw Object.assign(Error('Unable to verify uploaded media.'),{status:503});}
    },
    publicUrl(fileName,download=false) {
      return bucket.getPublicUrl(fileName, download?{download:'SOMASRIABISHEK-B-Resume.pdf'}:undefined).data.publicUrl;
    }
  };
}
module.exports={makeAdapter,serverConfig,BUCKET};

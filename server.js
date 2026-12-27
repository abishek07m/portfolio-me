'use strict';
// Local preview and real Supabase-backed development. Vercel uses api/*.js instead.
const http=require('node:http'),path=require('node:path'),fs=require('node:fs');
if(typeof process.loadEnvFile==='function'&&fs.existsSync(path.join(__dirname,'.env.local')))process.loadEnvFile(path.join(__dirname,'.env.local'));
const {handle}=require('./lib/api');
const publicDir=path.join(__dirname,'public'), PORT=Number(process.env.PORT||3000),HOST=process.env.HOST||'127.0.0.1';
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'application/javascript; charset=utf-8','.json':'application/json','.webp':'image/webp','.jpg':'image/jpeg','.jpeg':'image/jpeg','.png':'image/png','.pdf':'application/pdf','.ttf':'font/ttf','.txt':'text/plain; charset=utf-8','.ico':'image/x-icon'};
const securityHeaders=require('./vercel.json').headers[0].headers;
const server=http.createServer(async(req,res)=>{
  for(const item of securityHeaders)res.setHeader(item.key,item.value);
  try{
    const url=new URL(req.url,'http://localhost'),page=url.pathname;
    const route=page.match(/^\/api\/(auth|login|logout|content|upload|media)$/);
    if(route)return await handle(req,res,route[1]);
    if(page.startsWith('/uploads/'))return await handle(req,res,'media',page.slice(9));
    if(!['GET','HEAD'].includes(req.method)){res.statusCode=405;return res.end('Method not allowed')}
    const rel=page==='/'?'index.html':page==='/admin'?'admin.html':decodeURIComponent(page).replace(/^\/+/,''),file=path.resolve(publicDir,rel);
    if(!file.startsWith(publicDir+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.statusCode=404;return res.end('Not found')}
    res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');
    res.setHeader('Content-Length',fs.statSync(file).size);
    if(req.method==='HEAD')return res.end();
    fs.createReadStream(file).pipe(res);
  }catch{res.statusCode=500;res.end('Service unavailable')}
});
server.listen(PORT,HOST,()=>{console.log('City of Code: http://'+HOST+':'+PORT);console.log('Admin: http://'+HOST+':'+PORT+'/admin');if(!process.env.SUPABASE_URL)console.log('Supabase is not configured. Public preview uses bundled content. Set .env.local to enable editing.');});

const fs=require('node:fs'),path=require('node:path');
for(const f of ['public/index.html','public/admin.html','public/styles.css','public/app.js','public/admin.js','public/seed.js','api/content.js','api/login.js','api/upload.js','supabase/setup.sql'])if(!fs.existsSync(f))throw Error('Missing '+f);
const seed=require('../data/seed.json');
for(const ref of [seed.profile.portrait,seed.profile.resume,...seed.scenes.flatMap(s=>[s.image,s.character]),...seed.projects.map(p=>p.image)].filter(Boolean)){
 if(!fs.existsSync(path.join('public',ref)))throw Error('Missing asset '+ref);
}
console.log('Portfolio static output validated in public/.');

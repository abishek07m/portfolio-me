'use strict';
const SEED = require('../data/seed.json');
const str=(v,max=300)=>{if(typeof v!=='string'||v.length>max)throw Error('Invalid or oversized text');return v.trim()};
const array=(v,max=60)=>{if(!Array.isArray(v)||v.length>max)throw Error('Invalid or oversized list');return v};
const url=v=>{v=str(v,1000);if(!v)return'';let u;try{u=new URL(v)}catch{throw Error('Links must use a full http:// or https:// URL')};if(!['http:','https:'].includes(u.protocol)||u.username||u.password)throw Error('Use a valid HTTP or HTTPS link');return u.href};
const bundledAssets = new Set([
  'assets/character-white.webp', 'assets/character-black.webp',
  'assets/neon-boulevard-v3.webp', 'assets/skyline-district-v3.webp',
  'assets/resume.pdf'
]);
const UPLOAD_RE = /^\/uploads\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(?:png|jpg|webp|pdf))$/;
const asset = (v, allowEmpty=false, kind='image') => {
  v=str(v,220);
  if(!v && allowEmpty) return '';
  if(!bundledAssets.has(v) && !UPLOAD_RE.test(v)) throw Error('Invalid media reference');
  const isPdf=v.endsWith('.pdf');
  if(kind==='pdf' ? !isPdf : isPdf) throw Error(kind==='pdf'?'Please select a PDF':'Please select an image');
  return v;
};
const color=v=>{v=str(v,7);if(!/^#[0-9a-f]{6}$/i.test(v))throw Error('Invalid theme color');return v};
const fields=(obj,defs)=>{if(!obj||typeof obj!=='object')throw Error('Missing section');const result={};for(const [k,fn] of Object.entries(defs))result[k]=fn(obj[k]);return result};
const short=v=>str(v,180),long=v=>str(v,3500),list=v=>array(v,60).map(short).filter(Boolean);
function normalize(input){const profile=fields(input.profile,{name:short,shortName:short,role:short,location:short,headline:v=>str(v,70),tagline:short,bio:long,email:v=>str(v,254),phone:v=>str(v,45),showPhone:v=>!!v,linkedin:url,github:url,availability:short,portrait:v=>asset(v),resume:v=>asset(v,true,'pdf')});
if(!profile.name||!profile.shortName||!profile.headline)throw Error('Name, display name and headline are required');if(profile.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profile.email))throw Error('Enter a valid email address');
const theme=fields(input.theme,{accent:color,secondary:color,displayFont:v=>v==='barlow'?'barlow':'bebas',motion:v=>v==='reduced'?'reduced':'full',sceneInterval:v=>{let n=Number(v);if(!Number.isInteger(n)||n<4||n>60)throw Error('Scene interval must be 4–60 seconds');return n}});
const scenes=array(input.scenes,12).map(o=>fields({...o,character:o.character||''},{title:short,subtitle:short,image:v=>asset(v),character:v=>asset(v,true)}));if(!scenes.length)throw Error('Add at least one hero scene');
const copy=fields(input.copy,Object.fromEntries(Object.keys(SEED.copy).map(k=>[k,k==='contactMessage'?long:short])));
return {profile,theme,copy,scenes,projects:array(input.projects,40).map(o=>fields(o,{title:short,type:short,status:short,description:long,details:long,tags:list,link:url,image:v=>asset(v,true),style:v=>['media','ai','resume','music','city'].includes(v)?v:'ai'})),experience:array(input.experience,40).map(o=>fields(o,{role:short,company:short,date:short,location:short,description:long})),education:array(input.education,40).map(o=>fields(o,{degree:short,school:short,date:short,location:short,description:long})),skills:array(input.skills,40).map(o=>fields(o,{category:short,items:list})),certifications:array(input.certifications,60).map(o=>fields(o,{title:short,issuer:short,link:url}))}
}

module.exports={normalize,UPLOAD_RE};

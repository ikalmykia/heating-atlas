import { mkdir, cp, writeFile, rm } from 'node:fs/promises';
import {cloudConfig} from '../src/config.js';
const override = Boolean(process.env.SUPABASE_URL || process.env.SUPABASE_PUBLISHABLE_KEY);
const url = (override ? process.env.SUPABASE_URL || '' : cloudConfig.url).trim();
const key = (override ? process.env.SUPABASE_PUBLISHABLE_KEY || '' : cloudConfig.key).trim();
if (Boolean(url) !== Boolean(key)) throw new Error('Set both Supabase variables, or neither.');
if (url) {
  const parsed = new URL(url);
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.search || parsed.hash || parsed.pathname !== '/') throw new Error('Expected HTTPS Supabase project origin.');
  if (!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) throw new Error('Use an sb_publishable_ key only. Never use a secret or service_role key.');
}
await rm('public', {recursive:true,force:true});
await mkdir('public');
for (const path of ['index.html','style.css','src']) await cp(path, `public/${path}`, {recursive:true});
await writeFile('public/src/config.js', `// Generated for deployment. Public credentials only.\nexport const cloudConfig=${JSON.stringify({url,key})};\n`);
await mkdir('public/src/vendor',{recursive:true});await cp('node_modules/exceljs/dist/exceljs.min.js','public/src/vendor/exceljs.min.js');
await writeFile('public/.nojekyll','');
console.log(`Pages build ready (${url ? 'Supabase configured' : 'local-first guest mode'}).`);

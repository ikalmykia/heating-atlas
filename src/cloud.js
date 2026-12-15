import {cloudConfig} from './config.js';
export async function connect(){if(!cloudConfig.url||!cloudConfig.key)return null;const {createClient}=await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm');return createClient(cloudConfig.url,cloudConfig.key)}
export async function pull(client,uid){let all=[],from=0;while(true){const {data,error}=await client.from('atlas_records').select('id,payload').eq('owner_id',uid).order('id').range(from,from+499);if(error)throw error;all.push(...data.map(x=>x.payload));if(data.length<500)return all;from+=500}}
export async function push(client,uid,records){for(let i=0;i<records.length;i+=100){const {error}=await client.rpc('atlas_merge',{items:records.slice(i,i+100).map(x=>({id:x.id,payload:x}))});if(error)throw error}}

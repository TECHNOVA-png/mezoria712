import fs from 'node:fs';
import path from 'node:path';
const root=path.resolve(process.cwd(),'../supabase/migrations');
const files=fs.readdirSync(root).filter(name=>name.endsWith('.sql')).sort();
const versions=new Map();
for(const name of files){
 const match=/^(\d{14})_(.+)\.sql$/.exec(name);
 if(!match)throw new Error('Invalid Supabase migration filename: '+name);
 const list=versions.get(match[1])||[];
 list.push(name);versions.set(match[1],list);
}
const duplicates=[...versions.entries()].filter(([,names])=>names.length>1);
if(duplicates.length)throw new Error('Duplicate Supabase migration versions:\n'+duplicates.map(([v,n])=>v+': '+n.join(', ')).join('\n'));
console.log('Supabase migration version audit passed: '+files.length+' uniquely versioned migrations.');

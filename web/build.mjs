import {readFile, writeFile} from 'node:fs/promises';
const host=process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL;
if(process.env.VERCEL && host && /^[a-z0-9.-]+$/i.test(host)){
  const page=new URL('./public/index.html',import.meta.url);
  const html=await readFile(page,'utf8');
  await writeFile(page,html.replace('content="/review-whisperer.png"','content="https://'+host+'/review-whisperer.png"'));
}

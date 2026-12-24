// Public settings for live rooms (Supabase Realtime). Connect Supabase to the
// Vercel project, or add SUPABASE_URL and SUPABASE_ANON_KEY. Only the public
// browser key is ever returned. Secret and service keys are never read.
const pick=(...names)=>{
  for(const name of names){
    const key=Object.keys(process.env).find(k=>k===name||k.endsWith('_'+name))
    if(key&&process.env[key])return process.env[key]
  }
}
export default function handler(req,res){
  res.setHeader('Cache-Control','no-store')
  const url=pick('SUPABASE_URL'),key=pick('SUPABASE_PUBLISHABLE_KEY','SUPABASE_ANON_KEY')
  if(!url||!key||!/^https:\/\//.test(url)){res.status(503).json({error:'not_configured'});return}
  res.status(200).json({url,key})
}

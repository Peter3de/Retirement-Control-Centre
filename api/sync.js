const json=(r,s,d)=>r.status(s).json(d);
module.exports=async function(req,res){
  const u=process.env.UPSTASH_REDIS_REST_URL||process.env.KV_REST_API_URL;
  const t=process.env.UPSTASH_REDIS_REST_TOKEN||process.env.KV_REST_API_TOKEN;
  if(!u||!t)return json(res,503,{error:'Cloud storage variables were not found in Vercel.'});
  const h={Authorization:'Bearer '+t,'Content-Type':'application/json'};
  try{
    if(req.method==='GET'){
      const k=String(req.query.key||'');
      if(!/^[a-f0-9]{64}$/.test(k))return json(res,400,{error:'Invalid sync key.'});
      const q=await fetch(u+'/get/rcc:'+k,{headers:h}),d=await q.json();
      if(!d.result)return json(res,404,{error:'No cloud data found.'});
      return json(res,200,JSON.parse(d.result));
    }
    if(req.method==='PUT'){
      const b=typeof req.body==='string'?JSON.parse(req.body):req.body||{},k=String(b.syncKey||'');
      if(!/^[a-f0-9]{64}$/.test(k)||!b.payload)return json(res,400,{error:'Invalid encrypted payload.'});
      const updatedAt=new Date().toISOString(),v=JSON.stringify({payload:b.payload,updatedAt});
      if(Buffer.byteLength(v)>150000)return json(res,413,{error:'Sync data is too large.'});
      const q=await fetch(u+'/set/rcc:'+k,{method:'POST',headers:h,body:v}),d=await q.json();
      if(d.error)throw Error(d.error);
      return json(res,200,{ok:true,updatedAt});
    }
    return json(res,405,{error:'Method not allowed.'});
  }catch(e){return json(res,500,{error:'Cloud sync failed.'})}
};

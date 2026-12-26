// A stand-in for the hosted API, for local tests only: POST /rest/v1/rpc/<function> with a JSON body runs
// public.<function>(named arguments) in the local test database as the role the site's public key gets (anon).
const http=require('http'),{execFileSync}=require('child_process');
const DB=process.env.PGDB||'shiurim_test';
function rpc(fn,args,role){
  if(!/^[a-z_]{2,40}$/.test(fn))throw new Error('bad function name');
  const v=[],parts=[];let i=0;
  for(const k of Object.keys(args||{})){
    if(!/^[a-z_]{1,30}$/.test(k))throw new Error('bad argument name');
    const x=args[k];
    if(x===null||x===undefined){parts.push(k+' => NULL');continue}
    v.push('-v','a'+i+'='+(typeof x==='object'?JSON.stringify(x):String(x)));parts.push(k+" => :'a"+i+"'");i++;
  }
  const sql='set role '+(role||'anon')+';\nselect public.'+fn+'('+parts.join(', ')+');\n';
  const out=execFileSync('psql',['-X','-q','-At','-v','ON_ERROR_STOP=1','-d',DB,...v,'-f','-'],{input:sql,stdio:['pipe','pipe','pipe']}).toString().trim();
  return JSON.parse(out);
}
function sql(text,role){
  return execFileSync('psql',['-X','-q','-At','-v','ON_ERROR_STOP=1','-d',DB,'-f','-'],{input:(role?'set role '+role+';\n':'')+text+'\n',stdio:['pipe','pipe','pipe']}).toString().trim();
}
function serve(port){
  const s=http.createServer((req,res)=>{
    const m=/^\/rest\/v1\/rpc\/([a-z_]+)$/.exec(req.url||'');let body='';
    res.setHeader('Access-Control-Allow-Origin','*');res.setHeader('Access-Control-Allow-Headers','*');
    if(req.method==='OPTIONS'){res.writeHead(204);return res.end()}
    if(req.method!=='POST'||!m||!req.headers.apikey){res.writeHead(404);return res.end('{}')}
    req.on('data',c=>body+=c);
    req.on('end',()=>{
      try{const r=rpc(m[1],JSON.parse(body||'{}'));res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify(r))}
      catch(e){res.writeHead(400,{'Content-Type':'application/json'});res.end(JSON.stringify({message:String(e.stderr||e.message).slice(0,300)}))}
    });
  });
  return new Promise(r=>s.listen(port,'127.0.0.1',()=>r(s)));
}
module.exports={rpc,sql,serve};
if(require.main===module)serve(+process.argv[2]||54321).then(()=>console.log('listening'));

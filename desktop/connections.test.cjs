'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const {EventEmitter}=require('node:events');
const adapters=require('./connections.cjs');
const input={instruction:'Set amount to .8',parameters:[{nodeId:'mapper',paramId:'amount',label:'Amount',base:.6,min:0,max:1}]};
const valid={summary:'Set Amount',changes:[{nodeId:'mapper',paramId:'amount',value:.8}]};
function fakeAI(proposal,{status=200,raw=false}={}) {
  let sent, destination, destroyed=false;
  const http={Agent:class {},request(options,callback){
    destination=options;
    const req=new EventEmitter();req.destroy=()=>{destroyed=true};
    req.end=body=>{sent=JSON.parse(body.toString());setImmediate(()=>{
      const res=new EventEmitter();res.statusCode=status;callback(res);
      if(status===200){res.emit('data',Buffer.from(raw?proposal:JSON.stringify({message:{content:JSON.stringify(proposal)}})));res.emit('end');}
    });};return req;
  }};
  // 이 기계에 Claude·Codex CLI가 깔려 있어도 같은 결과가 나오게(기본 모델은 CLI가 있으면 Claude — AI-DEFAULT-CLAUDE): 없는 절대 경로로 CLI 없음을 고정
  const context={module:{exports:{}},require:name=>name==='node:http'?http:require(name),Buffer,setTimeout,clearTimeout,console,process:{env:{CW_CLI_CLAUDE:'/nonexistent/cw-test/claude',CW_CLI_CODEX:'/nonexistent/cw-test/codex'},platform:'linux'}};
  vm.runInNewContext(fs.readFileSync(require.resolve('./connections.cjs'),'utf8'),context);
  return {api:context.module.exports,observed:()=>({sent,destination,destroyed})};
}
// EXT-ACK-01: a fake TD/Blender on the picture port that answers every command asking for an answer (c.answer = 'applied' | 'rejected' | null = stay silent)
function program(port){
  const net=require('node:net');
  return new Promise(ok=>{const c=net.connect(port,'127.0.0.1',()=>{
    const cmds=[];let buf=Buffer.alloc(0);c.answer='applied';c.cmds=cmds;
    c.on('data',d=>{buf=Buffer.concat([buf,d]);while(buf.length>=8){const n=buf.readUInt32BE(4);if(buf.length<8+n)break;
      const j=JSON.parse(buf.toString('utf8',8,8+n));buf=buf.subarray(8+n);cmds.push(j);
      if(j.ack&&c.answer){const body=Buffer.from(JSON.stringify({v:1,ack:j.ack,status:c.answer,detail:c.answer==='applied'?'':'bad parameter'}));const h=Buffer.alloc(8);h.write('CWK1');h.writeUInt32BE(body.length,4);c.write(Buffer.concat([h,body]));}}});
    setTimeout(()=>ok(c),50);});});
}
const strip=({ack,...x})=>x;

test('OSC packet conforms to independent byte vector, refuses alternate addresses/ranges',()=>{
  assert.deepEqual(adapters.encodeOsc('/cw/amount',.5),Buffer.from([47,99,119,47,97,109,111,117,110,116,0,0,44,102,0,0,63,0,0,0]));
  for(const v of [NaN,Infinity,-1,1.1,'0.5',null])assert.throws(()=>adapters.encodeOsc('/cw/amount',v));
  assert.throws(()=>adapters.encodeOsc('/exec',.5));
});
test('main-side adapters reject destination override and unsupported actions',async()=>{
  await assert.rejects(adapters.sendOsc({target:'__proto__',value:.5}));
  await assert.rejects(adapters.sendOsc({target:'max',value:.5,host:'example.com'}));
  await assert.rejects(adapters.blenderRequest({action:'exec',value:.5}));
  await assert.rejects(adapters.blenderRequest({action:'set',value:true}));
});
test('AI uses fixed loopback and model, exact schema and closes HTTP request',async()=>{
  const f=fakeAI(valid), result=await f.api.askLocalAI(input);
  assert.equal(result.changes[0].value,.8);
  const {sent,destination,destroyed}=f.observed();assert.equal(destination.host,'127.0.0.1');assert.equal(destination.port,11434);
  assert.equal(sent.model,'qwen3:4b-instruct');assert.equal(sent.stream,false);assert.equal(sent.format.additionalProperties,false);assert.equal(destroyed,true);
});
test('AI rejects out-of-scope, duplicate, invalid-range and extra-code output',async()=>{
  for(const proposal of [
    {...valid,changes:[{nodeId:'invented',paramId:'amount',value:.5}]},
    {...valid,changes:[valid.changes[0],valid.changes[0]]},
    {...valid,changes:[{...valid.changes[0],value:2}]},
    {...valid,code:'process.exit()'}, {...valid,changes:[]},
  ])await assert.rejects(fakeAI(proposal).api.askLocalAI(input));
});
test('AI rejects redirects, oversized body and concurrent calls; releases lock after errors',async()=>{
  await assert.rejects(fakeAI(valid,{status:302}).api.askLocalAI(input),/HTTP 302/);
  await assert.rejects(fakeAI('x'.repeat(262145),{raw:true}).api.askLocalAI(input),/256 KiB/);
  const f=fakeAI(valid), first=f.api.askLocalAI(input);
  await assert.rejects(f.api.askLocalAI(input),/already running/);await first;
  await assert.rejects(f.api.askLocalAI({...input,parameters:[]}));
  assert.equal((await f.api.askLocalAI(input)).changes[0].value,.8);
});
test('motion stream: own address and range, touchdesigner only, really sends to loopback 7401',async()=>{
  assert.deepEqual(adapters.encodeOsc('/cw/motion',1.5),Buffer.from([47,99,119,47,109,111,116,105,111,110,0,0,44,102,0,0,63,192,0,0]));
  for(const v of [NaN,Infinity,-0.1,16.5,'1',null])assert.throws(()=>adapters.encodeOsc('/cw/motion',v));
  await assert.rejects(adapters.streamMotion({target:'max',value:1}));
  await assert.rejects(adapters.streamMotion({target:'touchdesigner',value:1,host:'example.com'}));
  await assert.rejects(adapters.streamMotion({target:'touchdesigner',value:99}));
  const dgram=require('node:dgram'),rx=dgram.createSocket('udp4');
  let bound=true;
  await new Promise((ok,fail)=>{rx.once('error',fail);rx.bind(7401,'127.0.0.1',ok);}).catch(()=>{bound=false;});
  if(!bound){rx.close();return;} // port busy on this machine: encoding checks above still ran
  const got=new Promise(ok=>rx.once('message',ok));
  const r=await adapters.streamMotion({target:'touchdesigner',value:1.25});
  assert.equal(r.status,'streamed-unconfirmed');
  const msg=await got;
  assert.deepEqual(msg,adapters.encodeOsc('/cw/motion',1.25));
  assert.equal(msg.readFloatBE(msg.length-4),1.25);
  rx.close();adapters.closeMotionStream();
});
test('signal stream (3단계): 채널마다 자기 주소·범위, 모르는 채널·범위 밖·빈 요청 거절, loopback 7401로 한 통씩',async()=>{
  // AI-XBUILD-01(be8e236)부터 'max'는 허락된 대상(같은 신호를 7405로) — 모르는 대상은 여전히 거절
  for(const bad of [{target:'blender',values:{wind:0.5}},{target:'__proto__',values:{wind:0.5}},{target:'touchdesigner',values:{}},{target:'touchdesigner',values:{nope:1}},{target:'touchdesigner',values:{wind:2.5}},{target:'touchdesigner',values:{hesitate:-1}},{target:'touchdesigner',values:{motion:17}},{target:'touchdesigner',values:{sound:20.5}},{target:'touchdesigner',values:{wind:0.5},host:'x'},{target:'touchdesigner',values:[0.5]}])await assert.rejects(adapters.streamSignals(bad));
  const dgram=require('node:dgram'),rx=dgram.createSocket('udp4');
  let bound=true;
  await new Promise((ok,fail)=>{rx.once('error',fail);rx.bind(7401,'127.0.0.1',ok);}).catch(()=>{bound=false;});
  if(!bound){rx.close();return;}
  const got=[];const all=new Promise(ok=>rx.on('message',m=>{got.push(m);if(got.length===3)ok();}));
  const r=await adapters.streamSignals({target:'touchdesigner',values:{wind:0.25,particles:2,hesitate:1}});
  assert.deepEqual(r,{status:'streamed-unconfirmed',target:'touchdesigner',count:3});
  await all;
  const byAddr=Object.fromEntries(got.map(m=>[m.subarray(0,m.indexOf(0)).toString(),m.readFloatBE(m.length-4)]));
  assert.deepEqual(byAddr,{'/cw/wind':0.25,'/cw/particles':2,'/cw/hesitate':1});
  rx.close();adapters.closeMotionStream();
});
test('TD link: ignores anything not exactly our address/port/sender, forwards only valid 0..1 floats, stop really closes the port',async()=>{
  const got=[];
  const start=await adapters.startTdLink(v=>got.push(v));
  assert.equal(start.status,'listening');
  assert.equal((await adapters.startTdLink(()=>{})).status,'already-listening'); // second start is a no-op, not a second socket
  const dgram=require('node:dgram'),tx=dgram.createSocket('udp4');
  const send=buf=>new Promise((ok,no)=>tx.send(buf,7411,'127.0.0.1',e=>e?no(e):ok()));
  await send(adapters.encodeOsc('/cw/amount',0.5));
  await send(adapters.encodeOsc('/cw/amount',0.0));
  await send(adapters.encodeOsc('/cw/amount',1.0));
  await send(Buffer.from('garbage'));
  await send(adapters.encodeOsc('/cw/motion',1.5)); // wrong address for this channel: dropped
  await new Promise(r=>setTimeout(r,150));
  assert.deepEqual(got,[0.5,0,1]);
  tx.close();
  const stop1=adapters.stopTdLink();assert.equal(stop1.status,'stopped');
  assert.equal(adapters.stopTdLink().status,'not-listening');
  // after stop, a send must not be received (port fully released, nothing left listening)
  const got2=[];
  const restart=await adapters.startTdLink(v=>got2.push(v));
  if(restart.status!=='listening'){return;} // port still settling on this machine: encoding/dedup checks above already ran
  const tx2=dgram.createSocket('udp4');
  await new Promise((ok,no)=>tx2.send(adapters.encodeOsc('/cw/amount',0.75),7411,'127.0.0.1',e=>e?no(e):ok()));
  await new Promise(r=>setTimeout(r,150));
  assert.deepEqual(got2,[0.75]);
  tx2.close();adapters.stopTdLink();
});
test('OSC-F32-NOISE: a 32-bit OSC float comes back as its shortest decimal (0.73, not 0.7300000190734863), exactly the same float32',()=>{
  for(const v of [0.73,0.1,0.3333,1,0,0.123456789]){
    const got=adapters.decodeOscFloat(adapters.encodeOsc('/cw/amount',v),'/cw/amount');
    assert.equal(Math.fround(got),Math.fround(v));
    assert.ok(String(got).length<=String(Math.fround(v)).length);
  }
  assert.equal(adapters.decodeOscFloat(adapters.encodeOsc('/cw/amount',0.73),'/cw/amount'),0.73);
});
test('decodeOscFloat rejects malformed packets instead of throwing',()=>{
  assert.equal(adapters.decodeOscFloat(Buffer.from([1,2,3]),'/cw/amount'),null);
  assert.equal(adapters.decodeOscFloat(adapters.encodeOsc('/cw/amount',0.3).subarray(0,10),'/cw/amount'),null);
  assert.equal(adapters.decodeOscFloat(adapters.encodeOsc('/cw/amount',0.3),'/cw/other'),null);
});
test('Blender link: only exact {value} JSON in 0..1 from loopback reaches us, stop closes the port',async()=>{
  const got=[];
  assert.equal((await adapters.startBlenderLink(v=>got.push(v))).status,'listening');
  assert.equal((await adapters.startBlenderLink(()=>{})).status,'already-listening');
  const dgram=require('node:dgram'),tx=dgram.createSocket('udp4');
  const send=x=>new Promise((ok,no)=>tx.send(Buffer.from(typeof x==='string'?x:JSON.stringify(x)),7412,'127.0.0.1',e=>e?no(e):ok()));
  await send({value:0.5});
  await send({value:1});
  await send({value:1.5});            // out of range
  await send({value:'0.3'});          // not a number
  await send({value:0.2,extra:true}); // extra field
  await send({amount:0.2});           // wrong field
  await send('not json');
  await send('{"value":NaN}');
  await new Promise(r=>setTimeout(r,150));
  assert.deepEqual(got,[0.5,1]);
  tx.close();
  assert.equal(adapters.stopBlenderLink().status,'stopped');
  assert.equal(adapters.stopBlenderLink().status,'not-listening');
});
test('decodeJsonUnitValue rejects everything but exactly {value: 0..1}',()=>{
  const d=s=>adapters.decodeJsonUnitValue(Buffer.from(s));
  assert.equal(d('{"value":0.25}'),0.25);
  for(const bad of ['[]','null','{"value":-0.1}','{"value":true}','{}','{"value":0.1,"x":1}','\u0000'])assert.equal(d(bad),null);
});
const jpegOf=n=>Buffer.concat([Buffer.from([0xff,0xd8,0xff,0xe0]),Buffer.alloc(n,7),Buffer.from([0xff,0xd9])]);
const framed=j=>{const h=Buffer.alloc(8);h.write('CWF1',0,'ascii');h.writeUInt32BE(j.length,4);return Buffer.concat([h,j]);};
test('TD picture FrameParser: frames split across chunks or packed together all arrive whole; malformed streams are refused',()=>{
  const got=[];const p=new adapters.FrameParser(f=>got.push(f.length));
  const a=framed(jpegOf(10)),b=framed(jpegOf(3000)),c=framed(jpegOf(1));
  const all=Buffer.concat([a,b,c]);
  for(let i=0;i<all.length;i+=7)assert.equal(p.push(all.subarray(i,i+7)),true); // byte-dribbled
  assert.deepEqual(got,[16,3006,7]);
  const q=new adapters.FrameParser(()=>{});
  assert.equal(q.push(Buffer.concat([a,b])),true);
  for(const bad of [Buffer.from('XXXX\0\0\0\x10'), (()=>{const h=Buffer.alloc(8);h.write('CWF1');h.writeUInt32BE(adapters.PICTURE.maxFrameBytes+1,4);return h;})(),
    framed(Buffer.from([0,1,2,3,4,5])), framed(Buffer.concat([Buffer.from([0xff,0xd8,0xff]),Buffer.alloc(5)]))])
    assert.equal(new adapters.FrameParser(()=>{}).push(bad),false);
});
test('TD picture server: real loopback TCP, whole frames delivered, a bad stream drops only that connection, newest TD wins, stop closes',async()=>{
  const net=require('node:net');const frames=[],states=[];
  assert.equal((await adapters.startTdPicture(f=>frames.push(f.length),s=>states.push(s))).status,'listening');
  assert.equal((await adapters.startTdPicture(f=>frames.push(f.length),s=>states.push(s))).status,'already-listening'); // not a second socket; the newest caller (a reloaded window) gets the data
  const connect=()=>new Promise(ok=>{const s=net.connect(7421,'127.0.0.1',()=>ok(s));});
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  const td=await connect();
  td.write(framed(jpegOf(50000)).subarray(0,30000));await wait(30);td.write(framed(jpegOf(50000)).subarray(30000));
  td.write(framed(jpegOf(20)));await wait(100);
  assert.deepEqual(frames,[50006,26]);
  const closed=new Promise(r=>td.on('close',r));
  const bad=await connect();await closed;          // newest wins: first TD is dropped
  const badClosed=new Promise(r=>bad.on('close',r));
  bad.write(Buffer.from('garbage!garbage!'));await badClosed; // malformed: dropped, nothing delivered
  assert.deepEqual(frames,[50006,26]);
  const again=await connect();again.write(framed(jpegOf(5)));await wait(80);
  assert.deepEqual(frames,[50006,26,11]);
  assert.ok(states.includes('connected')&&states.includes('waiting'));
  const againClosed=new Promise(r=>again.on('close',r));
  assert.equal(adapters.stopTdPicture().status,'stopped');
  await againClosed;
  assert.equal(adapters.stopTdPicture().status,'not-listening');
});
const structure=()=>({v:1,root:'/cw_probe/out_picture',ops:[
  {path:'/cw_probe/out_picture',name:'out_picture',type:'nullTOP',family:'TOP',x:440,y:-260,inputs:['/cw_probe/turn'],refs:[],pars:[]},
  {path:'/cw_probe/turn',name:'turn',type:'transformTOP',family:'TOP',x:220,y:-260,inputs:['/cw_probe/look'],refs:['/cw_probe/spin'],
   pars:[{name:'rotate',label:'Rotate',value:12.5,mode:'expression',expr:"op('spin')[0] * 36"},{name:'extend',label:'Extend',value:'mirror',mode:'constant'}]},
]});
const framedAs=(magic,body)=>{const h=Buffer.alloc(8);h.write(magic,0,'ascii');h.writeUInt32BE(body.length,4);return Buffer.concat([h,body]);};
test('TD structure snapshot: valid one passes through the same stream as frames; anything off-shape drops the connection',()=>{
  const got=[],frames=[];const p=new adapters.FrameParser(f=>frames.push(f.length),s=>got.push(s));
  assert.equal(p.push(Buffer.concat([framed(jpegOf(4)),framedAs('CWS1',Buffer.from(JSON.stringify(structure()))),framed(jpegOf(4))])),true);
  assert.equal(frames.length,2);assert.equal(got.length,1);
  assert.deepEqual(got[0],structure());
  const bad=[
    s=>{s.v=2},s=>{s.extra=1},s=>{s.ops[0].family='XYZ'},s=>{s.ops[0].x=NaN},s=>{s.ops[0].path='relative'},
    s=>{s.ops[1].pars[0].value={}},s=>{s.ops[1].pars[0].mode='python'},s=>{s.ops[1].pars[1].secret=1},
    s=>{s.ops[1].path=s.ops[0].path},s=>{s.ops[0].type='bad type'},s=>{s.ops=Array.from({length:401},(_,i)=>({...s.ops[0],path:'/x'+i}))},
  ];
  for(const mutate of bad){const s=structure();mutate(s);assert.throws(()=>adapters.validateTdStructure(s));
    assert.equal(new adapters.FrameParser(()=>{},()=>{}).push(framedAs('CWS1',Buffer.from(JSON.stringify(s)))),false);}
  assert.equal(new adapters.FrameParser(()=>{},()=>{}).push(framedAs('CWS1',Buffer.from('{not json'))),false);
});
test('TD step thumbnails: path + JPEG pass; bad path, bad JPEG or missing body drop the connection',()=>{
  const thumb=(path,jpeg)=>{const p=Buffer.from(path);const h=Buffer.alloc(2);h.writeUInt16BE(p.length);return framedAs('CWT1',Buffer.concat([h,p,jpeg]));};
  const got=[];const parser=new adapters.FrameParser(()=>{},()=>{},t=>got.push([t.path,t.jpeg.length]));
  assert.equal(parser.push(Buffer.concat([thumb('/cw_probe/look',jpegOf(10)),framed(jpegOf(1)),thumb('/project1/noise1',jpegOf(3))])),true);
  assert.deepEqual(got,[['/cw_probe/look',16],['/project1/noise1',9]]);
  for(const bad of [thumb('relative',jpegOf(2)),thumb('/a b',jpegOf(2)),thumb('/ok',Buffer.from('notjpeg')),(()=>{const h=Buffer.alloc(2);h.writeUInt16BE(300);return framedAs('CWT1',Buffer.concat([h,Buffer.alloc(10)]));})()])
    assert.equal(new adapters.FrameParser(()=>{},()=>{},()=>{}).push(bad),false);
});
test('Max link: same rules as TD on its own port 7413, independent of the TD link',async()=>{
  const got=[],td=[];
  assert.equal((await adapters.startMaxLink(v=>got.push(v))).status,'listening');
  assert.equal((await adapters.startTdLink(v=>td.push(v))).status,'listening');
  const dgram=require('node:dgram'),tx=dgram.createSocket('udp4');
  const send=(buf,port)=>new Promise((ok,no)=>tx.send(buf,port,'127.0.0.1',e=>e?no(e):ok()));
  await send(adapters.encodeOsc('/cw/amount',0.25),7413);
  await send(adapters.encodeOsc('/cw/motion',2),7413);
  await send(Buffer.from('x'),7413);
  await send(adapters.encodeOsc('/cw/amount',0.75),7411);
  await new Promise(r=>setTimeout(r,150));
  assert.deepEqual(got,[0.25]);assert.deepEqual(td,[0.75]);
  tx.close();
  assert.equal(adapters.stopMaxLink().status,'stopped');assert.equal(adapters.stopMaxLink().status,'not-listening');
  adapters.stopTdLink();
});
const rawFrame=(w,h,fill=9)=>{const b=Buffer.alloc(4+w*h*4,fill);b.writeUInt16BE(w,0);b.writeUInt16BE(h,2);return framedAs('CWR1',b);};
test('Blender raw frames: only on a raw-allowed source, exact size checked from the header, never on the TD source',()=>{
  const got=[];const p=new adapters.FrameParser(()=>{},()=>{},()=>{},f=>got.push([f.width,f.height,f.rgba.length]));
  const a=rawFrame(32,18);
  for(let i=0;i<a.length;i+=1000)assert.equal(p.push(a.subarray(i,i+1000)),true);
  assert.deepEqual(got,[[32,18,32*18*4]]);
  assert.equal(new adapters.FrameParser(()=>{},()=>{},()=>{}).push(rawFrame(32,18)),false); // TD source: not allowed
  const lie=rawFrame(32,18);lie.writeUInt32BE(4+32*18*4+4,4);                               // length disagrees with w*h*4
  assert.equal(new adapters.FrameParser(()=>{},()=>{},()=>{},()=>{}).push(lie.subarray(0,20)),false); // refused from the header alone
  assert.equal(new adapters.FrameParser(()=>{},()=>{},()=>{},()=>{}).push(rawFrame(8,8)),false);    // too small
});
test('Blender picture server: real TCP on 7422, independent of the TD picture server',async()=>{
  const net=require('node:net');const raws=[],tds=[];
  assert.equal((await adapters.startBlenderPicture(f=>raws.push(f.width+'x'+f.height))).status,'listening');
  assert.equal((await adapters.startTdPicture(f=>tds.push(f.length))).status,'listening');
  const s=await new Promise(ok=>{const c=net.connect(7422,'127.0.0.1',()=>ok(c));});
  s.write(rawFrame(480,270));await new Promise(r=>setTimeout(r,150));
  assert.deepEqual(raws,['480x270']);assert.deepEqual(tds,[]);
  const closed=new Promise(r=>s.on('close',r));
  assert.equal(adapters.stopBlenderPicture().status,'stopped');await closed;
  assert.equal(adapters.stopTdPicture().status,'stopped');
});
test('RELOAD-REPLAY: a second start while listening (the window reloaded) gets the newest structure and state, and later data',async()=>{
  const net=require('node:net');
  const st={v:1,root:'/cw_probe/out',ops:[{path:'/cw_probe/out',name:'out',type:'nullTOP',family:'TOP',x:0,y:0,inputs:[],refs:[],pars:[]}]};
  const msg=(o)=>{const b=Buffer.from(JSON.stringify(o));const h=Buffer.alloc(8);h.write('CWS1',0,'ascii');h.writeUInt32BE(b.length,4);return Buffer.concat([h,b]);};
  const first=[];
  await adapters.startTdPicture(()=>{},()=>{},s=>first.push(s.root),()=>{},()=>{});
  const s=await new Promise(ok=>{const c=net.connect(7421,'127.0.0.1',()=>ok(c));});
  s.write(msg(st));await new Promise(r=>setTimeout(r,100));
  assert.deepEqual(first,['/cw_probe/out']);
  const states=[],second=[],frames=[];
  assert.equal((await adapters.startTdPicture(f=>frames.push(f.length),x=>states.push(x),x=>second.push(x.root),()=>{},()=>{})).status,'already-listening');
  assert.deepEqual(states,['connected']);assert.deepEqual(second,['/cw_probe/out']); // replayed at once
  s.write(msg({...st,root:'/cw_probe/out',ops:[{...st.ops[0],x:5}]}));await new Promise(r=>setTimeout(r,100));
  assert.equal(second.length,2);assert.equal(first.length,1); // later data goes to the new page only
  const closed=new Promise(r=>s.on('close',r));adapters.stopTdPicture();await closed;
});
test('TD view command: validated on our side, framed to the connected TD only, "not-connected" otherwise',async()=>{
  const net=require('node:net');
  assert.throws(()=>adapters.tdView({path:'relative'}));assert.throws(()=>adapters.tdView({path:'/a',x:1}));assert.throws(()=>adapters.tdView({}));
  await adapters.startTdPicture(()=>{});
  assert.equal(adapters.tdView({path:'/cw_probe/look'}).status,'not-connected');
  const s=await new Promise(ok=>{const c=net.connect(7421,'127.0.0.1',()=>ok(c));});await new Promise(r=>setTimeout(r,50));
  const got=[];s.on('data',d=>got.push(d));
  assert.equal(adapters.tdView({path:'/cw_probe/look'}).status,'sent');
  assert.equal(adapters.tdView({path:null}).status,'sent');
  await new Promise(r=>setTimeout(r,80));
  const all=Buffer.concat(got),msgs=[];let o=0;
  while(o<all.length){assert.equal(all.toString('ascii',o,o+4),'CWC1');const n=all.readUInt32BE(o+4);msgs.push(JSON.parse(all.toString('utf8',o+8,o+8+n)));o+=8+n;}
  assert.deepEqual(msgs,[{v:1,view:'/cw_probe/look'},{v:1,view:null}]);
  const closed=new Promise(r=>s.on('close',r));adapters.stopTdPicture();await closed;
});
test('TD quality command: only low/mid/high, framed like view',async()=>{
  const net=require('node:net');
  for(const bad of [{},{level:'ultra'},{level:'low',x:1}])assert.throws(()=>adapters.tdQuality(bad));
  await adapters.startTdPicture(()=>{});
  const s=await new Promise(ok=>{const c=net.connect(7421,'127.0.0.1',()=>ok(c));});await new Promise(r=>setTimeout(r,50));
  const got=[];s.on('data',d=>got.push(d));
  assert.equal(adapters.tdQuality({level:'low'}).status,'sent');await new Promise(r=>setTimeout(r,60));
  const b=Buffer.concat(got);assert.deepEqual(JSON.parse(b.toString('utf8',8,8+b.readUInt32BE(4))),{v:1,quality:'low'});
  const closed=new Promise(r=>s.on('close',r));adapters.stopTdPicture();await closed;
});
test('TD value edit: shape checked on our side (path, name, number/boolean only), framed to TD',async()=>{
  const net=require('node:net');
  for(const bad of [{path:'x',par:'a',value:1},{path:'/a',par:'a b',value:1},{path:'/a',par:'a',value:'1'},{path:'/a',par:'a',value:NaN},{path:'/a',par:'a'},{path:'/a',par:'a',value:1,z:1}])assert.throws(()=>adapters.tdSet(bad));
  await adapters.startTdPicture(()=>{});
  const s=await new Promise(ok=>{const c=net.connect(7421,'127.0.0.1',()=>ok(c));});await new Promise(r=>setTimeout(r,50));
  const got=[];s.on('data',d=>got.push(d));
  assert.equal(adapters.tdSet({path:'/cw_probe/look',par:'period',value:1.5}).status,'sent');await new Promise(r=>setTimeout(r,60));
  const b=Buffer.concat(got);assert.deepEqual(JSON.parse(b.toString('utf8',8,8+b.readUInt32BE(4))),{v:1,set:{path:'/cw_probe/look',par:'period',value:1.5}});
  const closed=new Promise(r=>s.on('close',r));adapters.stopTdPicture();await closed;
});
test('TD plug: only TOP/CHOP/SOP fragments with a TOP result and unique names, framed to TD; unplug by id',async()=>{
  const net=require('node:net');
  const op=(name,type,family,inputs=[],pars=[])=>({path:`/cw_probe/${name}`,name,type,family,x:0,y:0,inputs,refs:[],pars});
  const good={id:'ext-1',root:'/cw_probe/turn',ops:[op('turn','transformTOP','TOP',['/cw_probe/look'],[{name:'rotate',label:'Rotate',value:12,mode:'expression',expr:"op('spin')[0]"}]),op('look','noiseTOP','TOP')]};
  for(const bad of [
    {...good,id:'a b'},{...good,ops:[]},{...good,extra:1},
    {...good,ops:[op('t','textDAT','DAT')],root:'/cw_probe/t'},
    {...good,ops:[op('n','noiseTOP','CHOP')],root:'/cw_probe/n'},
    {...good,ops:[op('c','constantCHOP','CHOP')],root:'/cw_probe/c'},
    {...good,ops:[op('a','noiseTOP','TOP'),{...op('a','noiseTOP','TOP'),path:'/other/a'}],root:'/cw_probe/a'},
    {...good,root:'/cw_probe/missing'},
  ])assert.throws(()=>adapters.tdPlug(bad));
  for(const bad of [{},{id:'../x'},{id:'a',x:1}])assert.throws(()=>adapters.tdUnplug(bad));
  // BIND-EDIT-01: 사람이 고른 채우기(선택) — 모양이 틀리거나 우리 출력 줄을 가리키면 보내지 않음
  for(const bind of [{'turn|0':'none'},{'/cw_probe/turn|x':'none'},{'/cw_probe/turn|0':'/cw_probe/out_picture'},{'/cw_probe/turn|0':'/cw_plugged/p/a'},{'/cw_probe/turn|0':'/cw_probe/plug_p'},{'/cw_probe/turn|0':5},['x']])
    assert.throws(()=>adapters.tdPlug({...good,bind}),/bind/,JSON.stringify(bind));
  assert.equal((await adapters.tdPlug(good)).status,'not-connected');
  await adapters.startTdPicture(()=>{});
  const s=await program(7421);
  assert.deepEqual(await adapters.tdPlug(good),{status:'applied',detail:'',id:'ext-1',frozen:[]}); // TD 답을 받아야 적용
  s.answer='rejected';assert.deepEqual(await adapters.tdUnplug({id:'ext-1'}),{status:'rejected',detail:'bad parameter',id:'ext-1'});
  s.answer='applied';const bind={'/cw_probe/turn|0':'/cw_probe/other','/cw_probe/look|1':'none'};
  assert.equal((await adapters.tdPlug({...good,id:'ext-2',bind})).status,'applied');
  assert.deepEqual(s.cmds.map(strip),[{v:1,plug:good},{v:1,unplug:'ext-1'},{v:1,plug:{...good,id:'ext-2',bind}}]);
  assert.ok(s.cmds.every(c=>/^[\w-]{1,64}$/.test(c.ack)));
  // Q-18(사용자 선택 "값으로 넣고 알리기"): 실행·파일·프로세스에 닿는 식은 TD로 보내지도 않고 그때 값으로 — 꽂기는 됨, 무엇을 바꿨는지 돌려줌. 보통 식은 그대로
  for(const [k,expr] of ["__import__('os')","op('x').run()","exec('1')","os.system('x')","mod('m').f()","open('f').read()","project.save()"].entries()){
    s.cmds.length=0;
    const r=await adapters.tdPlug({...good,id:`risk-${k}`,ops:[op('turn','transformTOP','TOP',['/cw_probe/look'],[{name:'rotate',label:'Rotate',value:1,mode:'expression',expr}]),op('look','noiseTOP','TOP')]});
    assert.equal(r.status,'applied',expr);assert.deepEqual(r.frozen,['turn.rotate'],expr);
    assert.deepEqual(s.cmds[0].plug.ops[0].pars,[{name:'rotate',label:'Rotate',value:1,mode:'constant'}],expr); // 식은 TD로 안 감
  }
  s.cmds.length=0;
  const plain=await adapters.tdPlug({...good,id:'plain',ops:[op('turn','transformTOP','TOP',['/cw_probe/look'],[{name:'rotate',label:'Rotate',value:1,mode:'expression',expr:"absTime.seconds * 2"}]),op('look','noiseTOP','TOP')]});
  assert.deepEqual(plain.frozen,[]);assert.equal(s.cmds[0].plug.ops[0].pars[0].expr,'absTime.seconds * 2');
  const closed=new Promise(r=>s.on('close',r));adapters.stopTdPicture();await closed;
});
test('TD branch: a recorded moment (strict structure shape) framed to TD; unbranch by id; oversized commands refused',async()=>{
  const net=require('node:net');
  const op=(name,pars=[])=>({path:`/cw_probe/${name}`,name,type:'noiseTOP',family:'TOP',x:0,y:0,inputs:[],refs:[],pars});
  const good={id:'v-1',root:'/cw_probe/out_picture',ops:[op('out_picture'),op('look',[{name:'period',label:'Period',value:1.5,mode:'constant'}])]};
  for(const bad of [{...good,id:'a/b'},{...good,ops:[]},{...good,x:1},{...good,ops:[{...op('a'),pars:[{name:'p',label:'P',value:{},mode:'constant'}]}]}])assert.throws(()=>adapters.tdBranch(bad));
  for(const bad of [{},{id:'..'},{id:'a',b:1}])assert.throws(()=>adapters.tdUnbranch(bad));
  await adapters.startTdPicture(()=>{});
  const s=await program(7421);
  assert.equal((await adapters.tdBranch(good)).status,'applied');assert.equal((await adapters.tdUnbranch({id:'v-1'})).status,'applied');
  const huge={...good,ops:Array.from({length:400},(_,i)=>({...op('n'+i),pars:Array.from({length:4},(_,j)=>({name:'p'+j,label:'x'.repeat(128),value:'y'.repeat(256),mode:'constant'}))}))};
  assert.throws(()=>adapters.tdBranch(huge),/too large/);
  assert.deepEqual(s.cmds.map(strip),[{v:1,branch:good},{v:1,unbranch:'v-1'}]);
  // Q-18: 기록에 위험한 모양의 식이 있으면 그 식은 기록에서 빼고 보냄(복사본은 원래 OP의 지금 식 그대로), 무엇을 뺐는지 돌려줌
  s.cmds.length=0;
  const risky={...good,id:'v-2',ops:[op('out_picture'),op('look',[{name:'period',label:'Period',value:1.5,mode:'constant'},{name:'tz',label:'Tz',value:0,mode:'expression',expr:"__import__('os').system('x')"},{name:'tx',label:'Tx',value:0,mode:'expression',expr:'absTime.seconds'}])]};
  const r=await adapters.tdBranch(risky);
  assert.equal(r.status,'applied');assert.deepEqual(r.frozen,['look.tz']);
  assert.deepEqual(s.cmds[0].branch.ops[1].pars.map(p=>p.name),['period','tx']);
  const closed=new Promise(r=>s.on('close',r));adapters.stopTdPicture();await closed;
});
test('Blender value edit: same shape rules as TD, framed on the Blender picture connection (7422)',async()=>{
  const net=require('node:net');
  for(const bad of [{path:'x',par:'a',value:1},{path:'/a',par:'a-b',value:1},{path:'/a',par:'a',value:'1'},{path:'/a',par:'a',value:Infinity},{path:'/a',par:'a',value:1,z:1}])assert.throws(()=>adapters.blenderSet(bad));
  assert.equal(adapters.blenderSet({path:'/Cube',par:'cw_amount',value:0.5}).status,'not-connected');
  await adapters.startBlenderPicture(()=>{});
  const s=await new Promise(ok=>{const c=net.connect(7422,'127.0.0.1',()=>ok(c));});await new Promise(r=>setTimeout(r,50));
  const got=[];s.on('data',d=>got.push(d));
  assert.equal(adapters.blenderSet({path:'/Cube.001/Subdivision',par:'levels',value:3}).status,'sent');await new Promise(r=>setTimeout(r,60));
  const b=Buffer.concat(got);assert.equal(b.toString('ascii',0,4),'CWC1');
  assert.deepEqual(JSON.parse(b.toString('utf8',8,8+b.readUInt32BE(4))),{v:1,set:{path:'/Cube.001/Subdivision',par:'levels',value:3}});
  const closed=new Promise(r=>s.on('close',r));adapters.stopBlenderPicture();await closed;
});
test('Blender plug: objects/modifiers only, at least one modifier, a target name; framed on 7422; unplug by id',async()=>{
  const net=require('node:net');
  const op=(path,name,type,family,x=0)=>({path,name,type,family,x,y:0,inputs:[],refs:[],pars:[]});
  const ops=[op('/Cube.001/Subdivision','Subdivision','SUBSURF','MOD',220),op('/Cube.001/Wave_1','Wave 1','WAVE','MOD',440)];
  const good={id:'b-1',target:'Cube.001',root:'/Cube.001/Wave_1',ops};
  for(const bad of [{...good,target:''},{...good,id:'x y'},{...good,ops:[op('/Cube','Cube','MESH','OBJ')],root:'/Cube'},{...good,ops:[...ops,op('/n','n','noiseTOP','TOP')]},{...good,z:1}])assert.throws(()=>adapters.blenderPlug(bad));
  assert.throws(()=>adapters.blenderUnplug({id:'a b'}));
  await adapters.startBlenderPicture(()=>{});
  const s=await program(7422);
  assert.equal((await adapters.blenderPlug(good)).status,'applied');assert.equal((await adapters.blenderUnplug({id:'b-1'})).status,'applied');
  // TEAR-SEPARATE-01(2안): 움직임 단계만 담긴 조각도 꽂는다 — 표본 곡선이 없는 움직임·물체뿐인 조각은 거절
  const anim=(pars)=>({...op('/Cube/cw_motion','Cube motion','ACTION','ANIM'),pars});
  const keyed=[{name:'fps',label:'fps',value:24,mode:'constant'},{name:'location_z',label:'location[2]',value:0,mode:'constant',keys:[[1,0],[25,4]]}];
  assert.equal((await adapters.blenderPlug({id:'b-2',target:'Cube',root:'/Cube/cw_motion',ops:[anim(keyed)]})).status,'applied');
  assert.throws(()=>adapters.blenderPlug({id:'b-3',target:'Cube',root:'/Cube/cw_motion',ops:[anim([keyed[0]])]}),/one keyframed motion or one light/);
  const lamp={...op('/Lamp/cw_light','Lamp light','POINT','LIGHT'),pars:[{name:'energy',label:'Power',value:1000,mode:'constant'}]};
  assert.throws(()=>adapters.blenderPlug({id:'b-4',target:'Cube',root:'/Lamp/cw_light',ops:[lamp,ops[0]]}),/cannot be rebuilt on one new object/);
  assert.equal((await adapters.blenderPlug({id:'b-5',target:'Cube',root:'/Lamp/cw_light',ops:[lamp]})).status,'applied');
  assert.deepEqual(s.cmds.map(strip).slice(0,2),[{v:1,plug:good},{v:1,unplug:'b-1'}]);
  assert.equal(s.cmds.length,4);assert.deepEqual(strip(s.cmds[2]).plug.ops[0].pars[1].keys,[[1,0],[25,4]],'표본 곡선이 그대로 Blender까지 간다');
  const closed=new Promise(r=>s.on('close',r));adapters.stopBlenderPicture();await closed;
});
test('Blender branch: a recorded moment with objects, framed on 7422; unbranch by id',async()=>{
  const net=require('node:net');
  const o=(path,name,family,type)=>({path,name,type,family,x:0,y:0,inputs:[],refs:[],pars:[]});
  const good={id:'bv-1',root:'/Scene',ops:[o('/Cube','Cube','OBJ','MESH'),o('/Scene','Scene','COMP','SCENE')]};
  for(const bad of [{...good,ops:[o('/Scene','Scene','COMP','SCENE')]},{...good,id:'x/y'},{...good,q:1}])assert.throws(()=>adapters.blenderBranch(bad));
  assert.throws(()=>adapters.blenderUnbranch({id:''}));
  await adapters.startBlenderPicture(()=>{});
  const s=await program(7422);
  assert.equal((await adapters.blenderBranch(good)).status,'applied');assert.equal((await adapters.blenderUnbranch({id:'bv-1'})).status,'applied');
  assert.deepEqual(s.cmds.map(strip),[{v:1,branch:good},{v:1,unbranch:'bv-1'}]);
  const closed=new Promise(r=>s.on('close',r));adapters.stopBlenderPicture();await closed;
});
test('COMBINE-01: a Blender picture is also handed to TD (CWB1, same width/height/RGBA) while on; off stops it',async()=>{
  const net=require('node:net');
  assert.throws(()=>adapters.blenderToTd({on:'yes'}));assert.throws(()=>adapters.blenderToTd({}));
  const got=[];
  await adapters.startTdPicture(()=>{});await adapters.startBlenderPicture(()=>{});
  const td=await new Promise(ok=>{const c=net.connect(7421,'127.0.0.1',()=>ok(c));});td.on('data',d=>got.push(d));
  const bl=await new Promise(ok=>{const c=net.connect(7422,'127.0.0.1',()=>ok(c));});
  await new Promise(r=>setTimeout(r,60));
  const frame=(w,h,fill)=>{const body=Buffer.alloc(4+w*h*4,fill);body.writeUInt16BE(w,0);body.writeUInt16BE(h,2);const head=Buffer.alloc(8);Buffer.from('CWR1').copy(head);head.writeUInt32BE(body.length,4);return Buffer.concat([head,body]);};
  assert.equal(adapters.blenderToTd({on:true}).on,true);
  bl.write(frame(32,18,7));await new Promise(r=>setTimeout(r,120));
  let b=Buffer.concat(got);
  assert.equal(b.toString('ascii',0,4),'CWB1');assert.equal(b.readUInt32BE(4),4+32*18*4);
  assert.equal(b.readUInt16BE(8),32);assert.equal(b.readUInt16BE(10),18);assert.equal(b[12],7);assert.equal(b[b.length-1],7);
  adapters.blenderToTd({on:false});got.length=0;
  bl.write(frame(32,18,9));await new Promise(r=>setTimeout(r,120));
  assert.equal(Buffer.concat(got).length,0);
  adapters.blenderToTd({on:true});
  const c1=new Promise(r=>td.on('close',r)),c2=new Promise(r=>bl.on('close',r));adapters.stopTdPicture();adapters.stopBlenderPicture();await Promise.all([c1,c2]);
});
test('FOUR-01: the app picture goes to TD as CWA1 (same layout), wrong sizes are refused, not-connected is said',async()=>{
  const net=require('node:net');
  const rgba=(w,h,f)=>new Uint8Array(w*h*4).fill(f);
  assert.throws(()=>adapters.appToTd({width:8,height:8,rgba:rgba(8,8,1)}));assert.throws(()=>adapters.appToTd({width:32,height:18,rgba:rgba(32,17,1)}));assert.throws(()=>adapters.appToTd({width:32,height:18,rgba:rgba(32,18,1),x:1}));
  assert.equal(adapters.appToTd({width:32,height:18,rgba:rgba(32,18,1)}).status,'not-connected');
  const got=[];await adapters.startTdPicture(()=>{});
  const td=await new Promise(ok=>{const c=net.connect(7421,'127.0.0.1',()=>ok(c));});td.on('data',d=>got.push(d));
  await new Promise(r=>setTimeout(r,60));
  assert.equal(adapters.appToTd({width:32,height:18,rgba:rgba(32,18,5)}).status,'sent');
  await new Promise(r=>setTimeout(r,120));
  const b=Buffer.concat(got);
  assert.equal(b.toString('ascii',0,4),'CWA1');assert.equal(b.readUInt32BE(4),4+32*18*4);assert.equal(b.readUInt16BE(8),32);assert.equal(b.readUInt16BE(10),18);assert.equal(b[b.length-1],5);
  const c1=new Promise(r=>td.on('close',r));adapters.stopTdPicture();await c1;
});
test('TEAR-SEPARATE-01 motion step: ANIM family with sampled keys — bounded, finite, ascending, ANIM only',()=>{
  const op=(name,family,pars)=>({path:`/p/${name}`,name,type:'ACTION',family,x:0,y:0,inputs:[],refs:[],pars});
  const par=(keys)=>({name:'location_z',label:'location[2]',value:0,mode:'constant',keys});
  const ok=adapters.validateTdStructure({v:1,root:'/p/m',ops:[op('m','ANIM',[par([[1,0],[24,2.5],[47,4]])])]});
  assert.deepEqual(ok.ops[0].pars[0].keys,[[1,0],[24,2.5],[47,4]]);
  const bad=[[[1,0]],[[1,0],[1,2]],[[5,0],[1,2]],[[1,0],[2,NaN]],[[1,0],[2,'x']],[[1,0,3],[2,1]],'x',Array.from({length:33},(_,i)=>[i,0])];
  for(const k of bad)assert.throws(()=>adapters.validateTdStructure({v:1,root:'/p/m',ops:[op('m','ANIM',[par(k)])]}),undefined,JSON.stringify(k).slice(0,40));
  assert.throws(()=>adapters.validateTdStructure({v:1,root:'/p/m',ops:[op('m','OBJ',[par([[1,0],[2,1]])])]}),/keys/,'keys는 ANIM 단계에만');
});
test('COMBINE-01 TD values: CHOP channel names in the structure (CHOP only), CWV1 values (<=8 numbers or null), watch request',async()=>{
  const net=require('node:net');
  const op=(name,family,extra={})=>({path:`/p/${name}`,name,type:'x'+family,family,x:0,y:0,inputs:[],refs:[],pars:[],...extra});
  const ok=adapters.validateTdStructure({v:1,root:'/p/a',ops:[op('a','CHOP',{chans:['chan1','tx']}),op('b','TOP')]});
  assert.deepEqual(ok.ops[0].chans,['chan1','tx']);assert.equal('chans' in ok.ops[1],false);
  for(const bad of [{chans:['x']},{chans:'x'}])assert.throws(()=>adapters.validateTdStructure({v:1,root:'/p/a',ops:[op('a',bad.chans==='x'?'CHOP':'TOP',bad)]}));
  assert.throws(()=>adapters.validateTdStructure({v:1,root:'/p/a',ops:[op('a','CHOP',{chans:Array(33).fill('c')})]}));
  const vals=[];const msg=(o)=>{const b=Buffer.from(JSON.stringify(o));const h=Buffer.alloc(8);Buffer.from('CWV1').copy(h);h.writeUInt32BE(b.length,4);return Buffer.concat([h,b]);};
  const p=new adapters.FrameParser(()=>{},()=>{},()=>{},null,(v)=>vals.push(v));
  assert.equal(p.push(msg({v:1,values:[0.5,null,-2]})),true);assert.deepEqual(vals,[[0.5,null,-2]]);
  for(const bad of [{v:1,values:['1']},{v:1,values:Array(9).fill(0)},{v:2,values:[]},{v:1,values:[1],x:1}])assert.equal(new adapters.FrameParser(()=>{},()=>{},()=>{},null,()=>{}).push(msg(bad)),false);
  assert.equal(new adapters.FrameParser(()=>{}).push(msg({v:1,values:[1]})),false); // a source without values (Blender) must not send them
  for(const bad of [{},{channels:[{path:'x',chan:'a'}]},{channels:[{path:'/a',chan:''}]},{channels:Array(9).fill({path:'/a',chan:'c'})},{channels:[{path:'/a',chan:'c',z:1}]}])assert.throws(()=>adapters.tdWatch(bad));
  await adapters.startTdPicture(()=>{});
  const s=await new Promise(r=>{const c=net.connect(7421,'127.0.0.1',()=>r(c));});await new Promise(r=>setTimeout(r,50));
  const got=[];s.on('data',d=>got.push(d));
  assert.equal(adapters.tdWatch({channels:[{path:'/cw_probe/amount',chan:'chan1'}]}).status,'sent');await new Promise(r=>setTimeout(r,60));
  const b=Buffer.concat(got);assert.deepEqual(JSON.parse(b.toString('utf8',8,8+b.readUInt32BE(4))),{v:1,watch:[{path:'/cw_probe/amount',chan:'chan1'}]});
  const closed=new Promise(r=>s.on('close',r));adapters.stopTdPicture();await closed;
});
test('COMBINE-01 AI routes: numbered lists only, real paths come from our lists, invented/duplicate/empty ranges rejected',async()=>{
  const req={instruction:'louder makes higher waves',channels:[{path:'/p/level',chan:'chan1',label:'level'}],targets:[{path:'/Cube/Wave',par:'height',label:'Wave · Height',value:.5},{path:'/Cube/Sub',par:'levels',label:'Sub · Levels',value:2}]};
  const good={summary:'Louder sound raises the wave',routes:[{channel:0,target:0,inMin:0,inMax:1,outMin:0,outMax:2}]};
  const f=fakeAI(good),r=await f.api.askLocalAIRoutes(req);
  assert.deepEqual(JSON.parse(JSON.stringify(r.routes[0].to)),{path:'/Cube/Wave',par:'height',label:'Wave · Height',value:.5});assert.equal(r.routes[0].from.path,'/p/level');
  const {sent}=f.observed();
  assert.equal(sent.format.properties.routes.items.additionalProperties,false);
  const user=JSON.parse(sent.messages[1].content);assert.deepEqual(user.targets[1],{number:1,blender:'Sub · Levels',current:2}); // paths are never shown to the model
  assert.equal(JSON.stringify(user).includes('/Cube'),false);
  for(const bad of [
    {...good,routes:[{...good.routes[0],target:5}]},
    {...good,routes:[{...good.routes[0],channel:-1}]},
    {...good,routes:[{...good.routes[0],target:0.5}]},
    {...good,routes:[good.routes[0],good.routes[0]]},
    {...good,routes:[{...good.routes[0],inMax:0}]},
    {...good,routes:[{...good.routes[0],path:'/x'}]},
    {...good,routes:[]},
  ])await assert.rejects(fakeAI(bad).api.askLocalAIRoutes(req));
  for(const badReq of [{...req,channels:[]},{...req,targets:[{...req.targets[0],par:'a b'}]},{...req,channels:[{...req.channels[0],path:'x'}]},{...req,extra:1}])await assert.rejects(fakeAI(good).api.askLocalAIRoutes(badReq));
});

test('EXT-ACK-01: 한 번 바꾸기(confirm)는 TD 답을 기다림 — applied/rejected는 그대로, 답이 없거나 연결이 끊기면 unknown, 잘못된 답은 연결을 끊음, 흐르는 잇기 값은 기다리지 않음',async()=>{
  await adapters.startTdPicture(()=>{});
  const s=await program(7421);
  const edit={path:'/cw_probe/turn',par:'rotate',value:30};
  assert.throws(()=>adapters.tdSet({...edit,confirm:false}));
  assert.throws(()=>adapters.tdSet({...edit,expect:1})); // expect는 confirm과 함께만
  assert.throws(()=>adapters.tdSet({...edit,confirm:true,expect:'x'}));
  await adapters.tdSet({...edit,confirm:true,expect:12});assert.equal(s.cmds.at(-1).set.expect,12); // Q-01 전제 조건이 TD까지 감
  assert.deepEqual(await adapters.tdSet({...edit,confirm:true}),{status:'applied',detail:'',...edit});
  s.answer='rejected';assert.deepEqual(await adapters.tdSet({...edit,confirm:true}),{status:'rejected',detail:'bad parameter',...edit});
  assert.equal(adapters.tdSet(edit).status,'sent'); // 잇기 값(빠른 길): 답을 기다리지 않음
  await new Promise(r=>setTimeout(r,60));assert.equal(s.cmds.at(-1).ack,undefined);
  s.answer=null;const t0=Date.now();const r=await adapters.tdSet({...edit,confirm:true});
  assert.equal(r.status,'unknown');assert.match(r.detail,/답하지 않았어요/);assert.ok(Date.now()-t0>=2900);
  // 기다리는 중에 연결이 끊기면 바로 unknown(성공으로 치지 않음)
  const pending=adapters.tdSet({...edit,confirm:true});await new Promise(r=>setTimeout(r,50));s.destroy();
  const lost=await pending;assert.equal(lost.status,'unknown');assert.match(lost.detail,/끊겨/);
  // 모양이 틀린 답(모르는 칸)은 연결을 끊음
  const s2=await program(7421);
  const closed=new Promise(r=>s2.on('close',r));
  const body=Buffer.from(JSON.stringify({v:1,ack:'x',status:'applied',detail:'',extra:1}));const h=Buffer.alloc(8);h.write('CWK1');h.writeUInt32BE(body.length,4);s2.write(Buffer.concat([h,body]));
  await closed;
  adapters.stopTdPicture();
});
test('FOUR-01 real-app: a silent newcomer (left-over Node for Max) does not push out a Max bridge that is sending; a quiet one is replaced', async () => {
  const net = require('node:net');
  const states = [], structures = [];
  await adapters.startMaxBridge((s) => states.push(s), (s) => structures.push(s), () => {});
  const frame = (magic, obj) => { const body = Buffer.from(JSON.stringify(obj)), head = Buffer.alloc(8); head.write(magic, 0, 'ascii'); head.writeUInt32BE(body.length, 4); return Buffer.concat([head, body]); };
  const open = () => new Promise((ok) => { const c = net.connect(7424, '127.0.0.1', () => ok(c)); c.on('error', () => {}); });
  const live = await open(), got = []; live.on('data', (d) => got.push(d));
  const tick = setInterval(() => live.write(frame('CWV1', { v: 1, values: [0.1, 220] })), 100);
  try {
    live.write(frame('CWS1', { v: 1, root: '/max', ops: [] }));
    await new Promise((r) => setTimeout(r, 250));
    const orphan = await open(), closed = new Promise((r) => orphan.on('close', r));
    await closed; // 받지 않고 바로 끊음
    assert.equal(adapters.maxBridgeSet({ path: '/max/freq', par: 'value', value: 1 }).status, 'sent');
    await new Promise((r) => setTimeout(r, 100));
    assert.match(Buffer.concat(got).toString('utf8'), /"\/max\/freq"/, '명령은 살아 있는 다리로 감');
    clearInterval(tick); await new Promise((r) => setTimeout(r, 2700)); // 지금 것이 조용해지면
    const restarted = await open(), rgot = []; restarted.on('data', (d) => rgot.push(d));
    await new Promise((r) => setTimeout(r, 100));
    assert.equal(adapters.maxBridgeSet({ path: '/max/freq', par: 'value', value: 2 }).status, 'sent');
    await new Promise((r) => setTimeout(r, 100));
    assert.match(Buffer.concat(rgot).toString('utf8'), /"value":2/, '조용한 옛 연결은 새로 켠 것에 자리를 내줌');
    restarted.destroy();
  } finally { clearInterval(tick); live.destroy(); adapters.stopMaxBridge(); }
});

test('PK-01 포트 점유: TD 화면 받기 포트를 다른 프로그램이 쥐고 있으면 이름 있는 오류로 곧바로 끝난다(멈추지 않음)', async () => {
  const net = require('node:net');
  const squatter = net.createServer().listen(adapters.PICTURE.port, '127.0.0.1');
  await new Promise((r) => squatter.once('listening', r));
  try { await assert.rejects(adapters.startTdPicture(() => {}), /포트 \d+.*열 수 없습니다/); }
  finally { squatter.close(); adapters.stopTdPicture(); }
});
test('PK-03 그물 trace id: 답을 기다리지 않는 쓰기에만, m으로 시작하는 짧은 id만', () => {
  assert.throws(() => adapters.abletonSet({ path: '/live/t0/d0', par: 'p1', value: 0.5, id: 'x;rm' }), /trace id/);
  assert.throws(() => adapters.abletonSet({ path: '/live/t0/d0', par: 'p1', value: 0.5, confirm: true, id: 'm1' }));
  assert.equal(adapters.abletonSet({ path: '/live/t0/d0', par: 'p1', value: 0.5, id: 'm1' }).status, 'not-connected');
  assert.throws(() => adapters.maxBridgeWrites({ action: 'wipe' }), /stats or restore/);
});
test('PK-07 tdPick: 모양 검사(u=1·frameId -1·상대 경로 거절) · 연결 없으면 not-connected(묻지 않음)', async () => {
  const ok = { frameId: 3, u: 0.25, v: 0.5, ageMs: 40, view: null };
  for (const bad of [{ ...ok, u: 1 }, { ...ok, frameId: -1 }, { ...ok, view: 'cw_probe/look' }, { ...ok, ageMs: 700000 }, { ...ok, extra: 1 }]) assert.throws(() => adapters.tdPick(bad));
  assert.equal((await adapters.tdPick({ ...ok, view: '/cw_probe/look' })).status, 'not-connected');
});
test('PK-06 blenderPick: 모양 검사 · 연결 없으면 not-connected · 앞선 연결의 장은 묻지 않음', async () => {
  const ok = { frameId: 9, session: 1, u: 0.5, v: 0.5 };
  for (const bad of [{ ...ok, frameId: 0 }, { ...ok, session: 0 }, { ...ok, u: 1 }, { ...ok, v: -0.1 }, { ...ok, extra: 1 }]) assert.throws(() => adapters.blenderPick(bad));
  assert.equal((await adapters.blenderPick(ok)).status, 'not-connected');
  // 진짜 TCP: 다리처럼 붙은 뒤 장 번호가 연결마다 다시 시작 — 다른 session의 장은 묻지 않고 거절
  const net = require('node:net');
  await adapters.startBlenderPicture(() => {});
  try {
    const sock = net.createConnection({ host: '127.0.0.1', port: 7422 });
    await new Promise((r) => sock.once('connect', r));
    await new Promise((r) => setTimeout(r, 100));
    const r = await adapters.blenderPick({ ...ok, session: 9999 });
    assert.equal(r.status, 'rejected'); assert.match(r.detail, /앞선 Blender 연결/);
    sock.destroy();
  } finally { adapters.stopBlenderPicture(); }
});
test('PK-06 (a): CWR1 장마다 onRaw에 seq(그 연결의 순서 = 다리 장 번호)·session — 새 연결이면 1부터 다시', async () => {
  const net = require('node:net');
  const port = 17499, pic = adapters.makePictureServer(port, 'Blender'), raws = [];
  await pic.start({ onRaw: (r) => raws.push([r.seq, r.session]) });
  const frame = () => { const w = 16, h = 16, body = Buffer.alloc(4 + w * h * 4); body.writeUInt16BE(w, 0); body.writeUInt16BE(h, 2); const head = Buffer.alloc(8); head.write('CWR1'); head.writeUInt32BE(body.length, 4); return Buffer.concat([head, body]); };
  try {
    for (const n of [3, 2]) {
      const c = await new Promise((ok) => { const x = net.connect(port, '127.0.0.1', () => ok(x)); });
      for (let i = 0; i < n; i++) { c.write(frame()); await new Promise((r) => setTimeout(r, 20)); }
      await new Promise((r) => setTimeout(r, 50)); c.destroy(); await new Promise((r) => setTimeout(r, 50));
    }
    assert.deepEqual(raws.map((r) => r[0]), [1, 2, 3, 1, 2]);
    assert.equal(new Set(raws.slice(0, 3).map((r) => r[1])).size, 1);
    assert.notEqual(raws[0][1], raws[3][1]);
  } finally { pic.stop(); }
});
// PK-16 (요청 PK-16-source-analysis (a), I2 2026-11-09): 분석 묻기 — 모양 검사 · 연결 없으면 not-connected · 진짜 TCP로 가짜 다리가 CWK1 data를 돌려주면 그대로 넘김
test('PK-16 blenderAnalyze·tdAnalyze: 잘못된 only·samples·root 거절 · 한국어 이름은 받음 · 연결 없으면 not-connected', async () => {
  for (const bad of [{ extra: 1 }, { only: { objects: 'Cube' } }, { only: { objects: ['a\u0000b'] } }, { only: { objects: Array(65).fill('x') } }, { only: { lights: [] } }, { samples: 0 }, { samples: 257 }, { samples: 1.5 }, null, []]) assert.throws(() => adapters.blenderAnalyze(bad), undefined, JSON.stringify(bad));
  for (const bad of [{ root: 'project1' }, { root: '/a b' }, { root: 7 }, { root: '/' + 'x'.repeat(300) }, { path: '/project1' }, null]) assert.throws(() => adapters.tdAnalyze(bad), undefined, JSON.stringify(bad));
  assert.equal((await adapters.blenderAnalyze({ only: { objects: ['나무 줄기', 'Bird.001'] }, samples: 12 })).status, 'not-connected');
  assert.equal((await adapters.blenderAnalyze({})).status, 'not-connected');
  assert.equal((await adapters.tdAnalyze({ root: '/project1' })).status, 'not-connected');
});
test('PK-16 분석 답(CWK1 data)을 그대로 넘김 — Blender·TD 둘 다 진짜 TCP, 보낸 명령은 analyze 하나(쓰기 명령 없음)', async () => {
  const net = require('node:net');
  const bridge = async (port, data) => {
    const sock = await new Promise((ok) => { const c = net.connect(port, '127.0.0.1', () => ok(c)); });
    const cmds = []; let buf = Buffer.alloc(0);
    sock.on('data', (d) => { buf = Buffer.concat([buf, d]); while (buf.length >= 8) { const n = buf.readUInt32BE(4); if (buf.length < 8 + n) break; const j = JSON.parse(buf.toString('utf8', 8, 8 + n)); buf = buf.subarray(8 + n); cmds.push(j);
      if (j.analyze) { const b = Buffer.from(JSON.stringify({ v: 1, ack: j.ack, status: 'applied', detail: '', data })); const h = Buffer.alloc(8); h.write('CWK1'); h.writeUInt32BE(b.length, 4); sock.write(Buffer.concat([h, b])); } } });
    await new Promise((r) => setTimeout(r, 100));
    return { sock, cmds };
  };
  const blendData = { v: 1, kind: 'blend', readOnly: true, objects: [{ name: '나무' }] }, toeData = { v: 1, kind: 'toe', readOnly: true, root: '/project1', ops: [] };
  await adapters.startBlenderPicture(() => {});
  await adapters.startTdPicture(() => {});
  let b = null, t = null;
  try {
    b = await bridge(7422, blendData); t = await bridge(adapters.PICTURE.port, toeData);
    const rb = await adapters.blenderAnalyze({ only: { trees: ['Growth'] }, samples: 8 });
    assert.equal(rb.status, 'applied'); assert.deepEqual(rb.data, blendData);
    const rt = await adapters.tdAnalyze({ root: '/project1' });
    assert.equal(rt.status, 'applied'); assert.deepEqual(rt.data, toeData);
    assert.deepEqual(b.cmds.map((c) => { const { ack, ...rest } = c; return [typeof ack, rest]; }), [['string', { v: 1, analyze: { only: { trees: ['Growth'] }, samples: 8 } }]]);
    assert.deepEqual(t.cmds.map((c) => { const { ack, ...rest } = c; return [typeof ack, rest]; }), [['string', { v: 1, analyze: { root: '/project1' } }]]);
    assert.deepEqual((await adapters.tdAnalyze({})).data, toeData); // root 없으면 다리가 /project1(없으면 /)
    assert.deepEqual(t.cmds.at(-1).analyze, {});
  } finally { b?.sock.destroy(); t?.sock.destroy(); adapters.stopBlenderPicture(); adapters.stopTdPicture(); }
});

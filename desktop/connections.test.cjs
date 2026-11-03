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
  const context={module:{exports:{}},require:name=>name==='node:http'?http:require(name),Buffer,setTimeout,clearTimeout,console};
  vm.runInNewContext(fs.readFileSync(require.resolve('./connections.cjs'),'utf8'),context);
  return {api:context.module.exports,observed:()=>({sent,destination,destroyed})};
}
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

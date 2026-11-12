const {test}=require('node:test');
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const {pathToFileURL}=require('node:url');
const opener={fn:null}; // 우리 식 → 새 Max 패치: main이 운영체제 열기(shell.openPath)를 넣는지
function shell(){
 const handlers={},ipc={},calls=[];
 const app={commandLine:{hasSwitch:()=>false},on:(name,fn)=>handlers[name]=fn,requestSingleInstanceLock:()=>true,whenReady:()=>({then:()=>{}}),getPath:()=>fs.mkdtempSync(path.join(require('node:os').tmpdir(),'cw-shell-'))}; // LIB-STORE: 라이브러리 IPC가 문서 폴더를 물음
 const connections={blenderPick:x=>calls.push(x),blenderAnalyze:x=>calls.push(x),tdAnalyze:x=>calls.push(x),tdPick:x=>calls.push(x),askLocalAI:x=>calls.push(x),askLocalAIRoutes:x=>calls.push(x),askLocalAIPlan:x=>calls.push(x),sendOsc:x=>calls.push(x),streamMotion:x=>calls.push(x),streamSignals:x=>calls.push(x),closeMotionStream:()=>{},startTdLink:x=>calls.push(x),stopTdLink:()=>calls.push('stop'),startMaxLink:x=>calls.push(x),stopMaxLink:()=>calls.push('stop'),startBlenderLink:x=>calls.push(x),stopBlenderLink:()=>calls.push('stop'),startTdPicture:x=>calls.push(x),stopTdPicture:()=>calls.push('stop'),startBlenderPicture:x=>calls.push(x),stopBlenderPicture:()=>calls.push('stop'),blenderRequest:x=>calls.push(x),tdView:x=>calls.push(x),tdWatch:x=>calls.push(x),tdQuality:x=>calls.push(x),tdSet:x=>calls.push(x),tdPlug:x=>calls.push(x),tdUnplug:x=>calls.push(x),tdBranch:x=>calls.push(x),tdUnbranch:x=>calls.push(x),blenderSet:x=>calls.push(x),blenderPlug:x=>calls.push(x),blenderUnplug:x=>calls.push(x),blenderBranch:x=>calls.push(x),blenderUnbranch:x=>calls.push(x),blenderToTd:x=>calls.push(x),appToTd:x=>calls.push(x),abletonSet:x=>calls.push(x),localModels:x=>calls.push(x),setLocalModel:x=>calls.push(x),abletonClip:x=>calls.push(x),abletonReadClip:x=>calls.push(x),abletonWatch:x=>calls.push(x),saveRender:x=>calls.push(x),abletonAudioClip:x=>calls.push(x),abletonArrangementClip:x=>calls.push(x),abletonNote:x=>calls.push(x),abletonLiveWrites:x=>calls.push(x),maxBridgeWrites:x=>calls.push(x),blenderPictureStatus:x=>calls.push(x),maxBridgeSet:x=>calls.push(x),maxNewPatch:x=>calls.push(x),setMaxOpener:f=>{opener.fn=f},startAbleton:x=>calls.push(x),stopAbleton:()=>calls.push('stop'),startMaxBridge:x=>calls.push(x),stopMaxBridge:()=>calls.push('stop'),mcpBuild:x=>calls.push(x),mcpUndo:x=>calls.push(x),mcpStatus:x=>calls.push(x),stopMcp:()=>{}};
 const electron={app,ipcMain:{handle:(name,fn)=>ipc[name]=fn},shell:{openPath:(f)=>{calls.push(['openPath',f]);return Promise.resolve('')}}};
 const context=vm.createContext({setTimeout,clearTimeout,Date,require:n=>n==='electron'?electron:n==='./connections.cjs'?connections:require(n),__dirname,URL,process:{platform:'win32'}});
 vm.runInContext(fs.readFileSync(path.join(__dirname,'main.cjs'),'utf8'),context);
 const frame={url:pathToFileURL(path.join(__dirname,'ui/index.html')).href};const sender={mainFrame:frame};
 context.testWindow={webContents:sender};vm.runInContext('mainWindow=testWindow',context);
 return {ipc,frame,sender,calls,context};
}
test('IPC rejects other windows, subframes, navigated frames and null frames',()=>{
 const {ipc,frame,sender,calls}=shell();
 for(const handle of Object.values(ipc)){
  for(const event of [{sender:{},senderFrame:frame},{sender,senderFrame:{...frame}},{sender,senderFrame:null}])assert.throws(()=>handle(event,{}));
  frame.url='file:///outside.html';assert.throws(()=>handle({sender,senderFrame:frame},{}));
  frame.url=pathToFileURL(path.join(__dirname,'ui/index.html')).href;
  handle({sender,senderFrame:frame},{test:true});
 }
 assert.equal(calls.length,58); // + PK-16 blenderAnalyze·tdAnalyze(읽기만) + PK-06 blenderPick · PK-07 tdPick · PK-03 abletonLiveWrites·maxBridgeWrites · PK-02 blenderPictureStatus // + BACKGROUND-BUILD-01 mcpBuild·mcpStatus · + Ableton·Max(2026-11-07): set 2 · clip · note · start 2 · stop 2 · PD-08A S1 readClip · FOUR-01 appToTd
});
test('renderer cannot fetch external, localhost or outside UI files',()=>{
 const {context}=shell();
 for(const url of ['http://127.0.0.1:11434','https://example.com','file:///private.txt']){context.url=url;assert.equal(vm.runInContext('isAllowedUrl(url)',context),false);}
});
test('우리 식 → 새 Max 패치: main이 앱이 쓴 .maxpat을 운영체제로 열게 넣음(shell.openPath)',async()=>{
 const {calls}=shell();
 assert.equal(typeof opener.fn,'function');
 assert.equal(await opener.fn('C:/x/rule.maxpat'),'');
 assert.deepEqual(calls.at(-1),['openPath','C:/x/rule.maxpat']);
});
test('PD-12 GAP-025 · MIC-INPUT-01 권한: MIDI(sysex 없음)와 소리만(마이크 — 요청한 맨 위 프레임이 우리 UI일 때)만 허락, 카메라·화면 캡처·sysex·바깥 화면·안에 든 프레임은 거절',()=>{
 const {context}=shell();
 const ui=pathToFileURL(path.join(__dirname,'ui/index.html')).href;
 context.ui=ui;
 assert.equal(vm.runInContext("allowPermission('midi',ui)",context),true);
 for(const p of ['media','midiSysex','geolocation','notifications','display-capture','clipboard-read'])assert.equal(vm.runInContext(`allowPermission(${JSON.stringify(p)},ui)`,context),false,p);
 for(const u of ['https://example.com','file:///outside.html','http://127.0.0.1:1'])assert.equal(vm.runInContext(`allowPermission('midi',${JSON.stringify(u)})`,context),false,u);
 // MIC-INPUT-01: 소리만(마이크) 허락 — 요청한 쪽을 직접 확인(주소·맨 위 프레임·출처), 카메라가 섞이거나 화면 밖이면 거절
 const uiUrl=vm.runInContext('ui',context);
 const media=(d,top='ui')=>vm.runInContext(`allowPermission('media',${top},${JSON.stringify(d)})`,context);
 const ok={requestingUrl:uiUrl,isMainFrame:true};
 assert.equal(media({...ok,mediaTypes:['audio']}),true);assert.equal(media({...ok,mediaType:'audio',securityOrigin:'file:///'}),true);
 for(const d of [{...ok,mediaTypes:['video']},{...ok,mediaTypes:['audio','video']},{...ok,mediaTypes:[]},{...ok,mediaType:'video'},{...ok,mediaType:'unknown'},{...ok},{...ok,mediaTypes:['audio'],mediaType:'video'}])assert.equal(media(d),false,JSON.stringify(d));
 // 독립 검토 #1: 요청한 주소가 없거나 다른 곳·안에 든 프레임·다른 출처면 맨 위 창이 우리 화면이어도 거절
 for(const d of [{mediaTypes:['audio']},{mediaTypes:['audio'],isMainFrame:true},{requestingUrl:uiUrl,mediaTypes:['audio']},{...ok,isMainFrame:false,mediaTypes:['audio']},{requestingUrl:'https://example.com/',isMainFrame:true,mediaTypes:['audio']},{requestingUrl:'file:///outside.html',isMainFrame:true,mediaTypes:['audio']},{...ok,mediaType:'audio',securityOrigin:'https://example.com'},{...ok,mediaType:'audio',embeddingOrigin:'https://example.com'},{...ok,mediaType:'audio',securityOrigin:null}])assert.equal(media(d),false,JSON.stringify(d));
 for(const u of ['https://example.com','file:///outside.html'])assert.equal(media({...ok,mediaTypes:['audio']},JSON.stringify(u)),false,u);
 // 처리기째로(독립 검토 2차 #1): 확인 처리기는 출처 칸이 없을 때만 origin으로 채운다 — null·빈 글자·다른 출처는 거절
 context.h={};vm.runInContext("hardenSession(new Proxy({},{get:(_,k)=>k==='setPermissionRequestHandler'?(f)=>{h.req=f}:k==='setPermissionCheckHandler'?(f)=>{h.chk=f}:new Proxy(function(){},{get:()=>()=>undefined,apply:()=>undefined})}))",context);
 const chk=(origin,d)=>context.h.chk({getURL:()=>uiUrl},'media',origin,d);
 assert.equal(chk('file://',{...ok,mediaType:'audio'}),true);
 assert.equal(chk('https://example.com',{...ok,mediaType:'audio'}),false);
 assert.equal(chk('file://',{...ok,mediaType:'audio',securityOrigin:null}),false);
 assert.equal(chk('file://',{...ok,mediaType:'audio',securityOrigin:''}),false);
 assert.equal(chk('file://',{isMainFrame:true,mediaType:'audio'}),false,'요청한 주소가 없으면 창 주소로 채우지 않는다');
 assert.equal(chk('file://',{...ok,mediaType:'video'}),false);
 let got=null;context.h.req({getURL:()=>uiUrl},'media',(v)=>{got=v},{...ok,mediaTypes:['audio']});assert.equal(got,true);
 context.h.req({getURL:()=>uiUrl},'media',(v)=>{got=v},{mediaTypes:['audio']});assert.equal(got,false);
 context.h.req({getURL:()=>uiUrl},'media',(v)=>{got=v},{...ok,mediaTypes:['audio','video']});assert.equal(got,false);
});
test('PK-16 (b) 분석 사본 IPC: 렌더러는 경로를 정하지 못함(열기 창만) · 기록에 없는 id는 읽지 않음 · 앱이 파일을 운영체제로 열지 않음',async()=>{
 const {ipc,frame,sender,calls}=shell();const ev={sender,senderFrame:frame};
 for(const ch of ['cw:source-intake-pick','cw:source-intake-list','cw:source-intake-check','cw:source-intake-read-maxpat'])assert.equal(typeof ipc[ch],'function',ch);
 assert.equal((await ipc['cw:source-intake-pick'](ev,{path:'/etc/passwd'})).status,'rejected');
 assert.deepEqual(await ipc['cw:source-intake-list'](ev),{status:'ok',intakes:[]});
 assert.equal((await ipc['cw:source-intake-check'](ev,{id:'nope',openPath:'/etc/passwd'})).status,'unknown-id');
 assert.equal((await ipc['cw:source-intake-read-maxpat'](ev,{id:'nope',want:['../x.maxpat']})).status,'unknown-id');
 assert.equal((await ipc['cw:source-intake-pick'](ev,{app:'maya'})).status,'rejected');
 assert.equal(calls.some((c)=>Array.isArray(c)&&c[0]==='openPath'),false,'PK16-Q1: 앱은 사본을 열지 않음');
});

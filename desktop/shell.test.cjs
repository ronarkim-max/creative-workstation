const {test}=require('node:test');
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const {pathToFileURL}=require('node:url');
const opener={fn:null}; // 우리 식 → 새 Max 패치: main이 운영체제 열기(shell.openPath)를 넣는지
// APP-RUN-01: cw:app-run-* 은 app-runner.cjs가 처리(외부 앱 실행·연결 지키기 — app-runner.test.cjs가 따로 시험)
// AI-MODELS-02: cw:ai-model* 은 ai-models.cjs가 처리(찾기는 비동기로 connections.localModels·layaHealth를 부름 — ai-models.test.cjs가 따로 시험)
// DEVICE-KIT-01: cw:device-note 는 device-log.cjs에 씀(CW_DEVICE_LOG가 없으면 아무것도 안 함 — device-log.test.cjs가 따로 시험)
// WIN-KIT-01: cw:win-kit-bulk 는 win-kit.cjs가 시험 라이브러리 폴더에만 씀(시험 기록이 꺼져 있으면 { status: 'off' } — win-kit.test.cjs가 따로 시험)
// AI-ATTACH-01: cw:attach-* 은 ai-attach.cjs가 처리(첨부 사본 — ai-attach.test.cjs가 따로 시험)
// SOAK-01: cw:soak-* 는 soak-log.cjs가 처리(CW_SOAK가 없으면 null·{ logged: false } — soak-log.test.cjs가 따로 시험)
// TD-BACK-01: cw:td-back-listen 은 td-back.cjs가 처리(TD 되돌림 값 받기 소켓 — td-back.test.cjs가 따로 시험)
const QUIET_CHANNELS=['cw:ai-model-role-set','cw:ai-models-status','cw:app-auto-get','cw:app-auto-set','cw:app-run-start','cw:app-run-status','cw:app-run-stop','cw:app-work-answer','cw:attach-derived','cw:attach-pick','cw:attach-read','cw:autosave-disk','cw:autosave-flush','cw:blend-adopt-file','cw:blend-analyze','cw:blend-import','cw:blend-mesh-gc','cw:blend-near','cw:blend-render-image','cw:blend-request','cw:blend-reset','cw:blend-status','cw:bus-put','cw:bus-start','cw:bus-status','cw:cm-adopt','cw:code-mode-set','cw:crash-note','cw:device-note','cw:example-list','cw:example-open','cw:library-read','cw:library-write','cw:pd-answer','cw:pd-port-maxpat','cw:rt-debug','cw:sample','cw:save-download','cw:soak-config','cw:soak-write','cw:source-intake-check','cw:source-intake-list','cw:source-intake-pick','cw:source-intake-read-maxpat','cw:td-back-listen','cw:win-kit-bulk'];
// 모양 검사를 main 안에서 하는 채널은 믿는 화면의 한 번 부름에 맞는 모양을 줌(모양이 틀리면 그 채널이 거절하는 게 맞음)
const TRUSTED_INPUT={'cw:code-mode-set':{on:false},'cw:pd-port-maxpat':{maxpat:'{}'},'cw:pd-answer':{id:1},'cw:td-back-listen':{on:false},'cw:app-work-answer':{id:1}}; // 묻지 않은 번호 → 버림({status:'ignored'})
function shell(){
 const handlers={},ipc={},calls=[];
 const app={commandLine:{hasSwitch:()=>false},on:(name,fn)=>handlers[name]=fn,requestSingleInstanceLock:()=>true,whenReady:()=>({then:()=>{}}),getPath:()=>fs.mkdtempSync(path.join(require('node:os').tmpdir(),'cw-shell-'))}; // LIB-STORE: 라이브러리 IPC가 문서 폴더를 물음
 // IPC-PARITY-01(2026-11-11): 가짜 connections는 **진짜 connections.cjs가 내보내는 이름만** 받는다(손으로 적은 목록 대신) —
 // main.cjs가 없는 이름을 부르면 여기서 TypeError로 드러나고, 새 IPC를 더할 때 이 줄을 고칠 필요가 없다.
 const real=require('./connections.cjs'),special={closeMotionStream:()=>{},stopMcp:()=>{},setMaxOpener:f=>{opener.fn=f}};
 const connections=new Proxy({},{get:(_t,name)=>{if(typeof name!=='string')return undefined;if(special[name])return special[name];if(typeof real[name]!=='function')throw new TypeError(`connections.cjs에 없는 이름: ${name}`);return x=>calls.push(x===undefined?'stop':x);}});
 const electron={app,ipcMain:{handle:(name,fn)=>ipc[name]=fn},shell:{openPath:(f)=>{calls.push(['openPath',f]);return Promise.resolve('')}}};
 const context=vm.createContext({setTimeout,clearTimeout,Date,require:n=>n==='electron'?electron:n==='./connections.cjs'?connections:require(n),__dirname,URL,process:{platform:'win32'}});
 vm.runInContext(fs.readFileSync(path.join(__dirname,'main.cjs'),'utf8'),context);
 const frame={url:pathToFileURL(path.join(__dirname,'ui/index.html')).href};const sender={mainFrame:frame};
 context.testWindow={webContents:sender};vm.runInContext('mainWindow=testWindow',context);
 return {ipc,frame,sender,calls,context};
}
test('IPC rejects other windows, subframes, navigated frames and null frames',()=>{
 const {ipc,frame,sender,calls}=shell();
 const quiet=[]; // 믿는 화면에서 불렀을 때 connections.cjs를 부르지 않은 채널
 for(const [channel,handle] of Object.entries(ipc)){
  const untouched=calls.length; // 믿지 못할 화면의 네 시도 앞 — 거절은 connections.cjs에 닿기 **전에** 나야 한다
  for(const event of [{sender:{},senderFrame:frame},{sender,senderFrame:{...frame}},{sender,senderFrame:null}])assert.throws(()=>handle(event,{}),channel);
  frame.url='file:///outside.html';assert.throws(()=>handle({sender,senderFrame:frame},{}),channel);
  assert.equal(calls.length,untouched,`${channel}: 거절된 화면인데 assertTrustedFrame 앞에서 connections.cjs를 부름`);
  frame.url=pathToFileURL(path.join(__dirname,'ui/index.html')).href;
  const before=calls.length;handle({sender,senderFrame:frame},TRUSTED_INPUT[channel]??{test:true});
  // 믿는 화면의 한 번 부름 = connections.cjs 정확히 1번(QUIET_CHANNELS는 0번). 지금 예외는 없다 — 정말 여러 번 불러야 하는 채널이 생기면
  // 이 검사를 느슨하게 하지 말고 채널별 정확한 수를 이유와 함께 표로 적는다.
  const added=calls.length-before,want=QUIET_CHANNELS.includes(channel)?0:1;
  if(added===0)quiet.push(channel);
  assert.equal(added,want,`${channel}: 믿는 화면에서 connections.cjs 호출 ${added}번(기대 ${want}번)`);
 }
 // IPC-PARITY-01: 손으로 세던 수(58) 대신 — 모든 채널은 믿는 화면에서만 connections.cjs에 닿고, 닿지 않는 채널은 아래 것뿐
 // (라이브러리 파일 · 분석 사본 · 내장 Blender 실행기는 제 모듈이 처리 — library-store.test · source-intake.test · blender-sidecar.test가 따로 시험 · cw:rt-debug = 환경 변수 글만 — rt-debug.test · cw:crash-note·cw:autosave-flush = 화면 죽음 복구 — renderer-crash.test · cw:autosave-disk = 자동 저장 파일 — autosave-disk.test · cw:pd-port-maxpat = Max 패치 변환기(파이썬 따로 프로세스 · 앱 안 Pd에 안 넣음) — pd-port-mcp.test·semport-port-ui-real e2e · cw:save-download = 화면 내려받기를 메인이 저장 창으로 묻고 씀(SAVE-WIN-01) — save-download.test). 새 IPC는 이 목록을 고칠 필요가 없다;
 // cw:code-mode-set = CM-08 코드 모드 켬/끔(메모리만) — cm-setting.cjs가 처리(믿는 화면 확인 뒤 · 모양 {on:boolean} 아니면 거절 · 끔으로 부름 = 기본값 그대로) · cm-setting.test가 따로 시험
 // cw:blend-mesh-gc = 메시 체크포인트 수명주기(D8-CKPT-LIFE — 상태·격리·되돌리기·기한 지난 것 지우기) — blend-mesh-gc.cjs가 처리(믿는 화면 확인 뒤) · blend-mesh-gc.test가 따로 시험
 // cw:sample = 가져온 샘플의 앱 관리 사본(FX-05 · W1-music) — sample-store.cjs가 처리(믿는 화면 확인 뒤) · sample-store.test가 따로 시험
 // cw:bus-start·bus-put·bus-status = CW-BUS-01 값 버스 — cw-bus-main.cjs가 처리(믿는 화면 확인 뒤) · cw-bus.test가 따로 시험
 // connections.cjs를 거치지 않는 새 채널을 만들 때만 여기에 이유와 함께 더한다.
 assert.deepEqual(quiet.sort(),QUIET_CHANNELS);
 assert.ok(Object.keys(ipc).length>=60,`IPC 채널을 못 읽음: ${Object.keys(ipc).length}`);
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

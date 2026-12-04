(() => {
"use strict";
const canvas=document.querySelector("#game"), ctx=canvas.getContext("2d");
const W=560,H=1040,MP=45,MW=32,MH=40, images={};
for(const key of ["monkey","monkey_wall_left","monkey_wall_right","banana","crab","frozen_ice"]){
 const im=new Image(); im.src="assets/"+key+".png";images[key]=im;
}
// 各スキンは専用のPNGを読み込む（Canvasでの色フィルターは使用しない）
for(const variant of ["blue","green","gold","purple","silver","rainbow"]){
 for(const pose of ["monkey","monkey_wall_left","monkey_wall_right"]){
  const key=pose+"_"+variant, im=new Image(); im.src="assets/"+key+".png";images[key]=im;
 }
}
// オリジナルBGMとWeb Audio効果音。最初の操作後に再生開始（ブラウザの自動再生制限に対応）。
const AUDIO_SETTINGS_KEY="monkeyclimber_audio_v1";
let audioSettings={bgm:0.40,sfx:0.65};
try{audioSettings={...audioSettings,...JSON.parse(localStorage.getItem(AUDIO_SETTINGS_KEY)||"{}")};}catch(e){}
let audioContext=null, currentTrack="", currentMusic=null, audioUnlocked=false;
const tracks={menu:"menu",adventure:"adventure",space:"space",danger:"danger",result:"result"};
function unlockAudio(){
 if(!audioContext){try{audioContext=new (window.AudioContext||window.webkitAudioContext)();}catch(e){}}
 if(audioContext&&audioContext.state==="suspended")audioContext.resume().catch(()=>{});
 audioUnlocked=true;syncMusic(true);
}
function sound(kind){
 if(!audioUnlocked||!audioContext||audioSettings.sfx<=0)return;
 const patterns={jump:[[490,.10,"sine"],[720,.09,"sine"]],double:[[640,.08,"sine"],[940,.13,"triangle"]],wall:[[320,.06,"triangle"],[510,.10,"sine"]],banana:[[800,.07,"sine"],[1040,.11,"sine"]],heal:[[660,.10,"sine"],[880,.10,"sine"],[1180,.18,"sine"]],hurt:[[180,.18,"sawtooth"]],crab:[[290,.08,"square"],[170,.13,"triangle"]],freeze:[[1100,.12,"triangle"],[600,.20,"sine"]],thaw:[[460,.08,"triangle"],[760,.12,"sine"],[1080,.16,"sine"]],death:[[410,.13,"triangle"],[310,.18,"triangle"],[185,.30,"sine"]],unlock:[[523,.10,"sine"],[659,.10,"sine"],[784,.12,"sine"],[1046,.26,"sine"]],click:[[580,.07,"sine"]],warning:[[720,.10,"square"],[540,.10,"square"]]};
 let at=audioContext.currentTime;
 for(const [freq,duration,type] of (patterns[kind]||patterns.click)){
  const osc=audioContext.createOscillator(),gain=audioContext.createGain();osc.type=type;osc.frequency.value=freq;
  gain.gain.setValueAtTime(.0001,at);gain.gain.exponentialRampToValueAtTime(Math.max(.0001,audioSettings.sfx*.10),at+.012);
  gain.gain.exponentialRampToValueAtTime(.0001,at+duration);
  osc.connect(gain);gain.connect(audioContext.destination);osc.start(at);osc.stop(at+duration+.01);at+=duration*.80;
 }
}
function musicForScreen(){
 if(state.screen==="playing"||state.screen==="paused"||state.screen==="dying"){
  if(state.mode==="poison"||state.mode==="time")return "danger";
  if(typeof highest!=="undefined"&&highest>=1400&&highest<1500)return "danger";
  if(typeof highest!=="undefined"&&highest>=500)return "space";
  if(typeof highest!=="undefined"&&highest>=400)return "danger";
  return "adventure";
 }
 if(state.screen==="over"||state.screen==="clear")return "result";
 return "menu";
}
function syncMusic(force=false){
 if(!audioUnlocked)return;
 const next=musicForScreen();if(!force&&currentTrack===next)return;
 if(currentMusic){currentMusic.pause();currentMusic=null;}
 currentTrack=next;
 const a=new Audio("assets/audio/"+tracks[next]+".wav");a.loop=true;a.volume=Math.max(0,Math.min(1,audioSettings.bgm));currentMusic=a;
 if(a.volume>0)a.play().catch(()=>{});
}
function saveAudioSettings(){try{localStorage.setItem(AUDIO_SETTINGS_KEY,JSON.stringify(audioSettings));}catch(e){}syncMusic(true);}
function setupAudioUI(){
 const wrap=document.querySelector(".game-wrap");const panel=document.createElement("div");panel.id="audioPanel";
 panel.innerHTML='<button id="soundToggle" type="button" aria-label="サウンド設定">♫</button><div id="soundOptions" hidden><label>BGM <input id="bgmVolume" type="range" min="0" max="100"></label><label>効果音 <input id="sfxVolume" type="range" min="0" max="100"></label><button id="soundClose" type="button">閉じる</button></div>';
 wrap.appendChild(panel);
 const options=panel.querySelector("#soundOptions");
 panel.querySelector("#soundToggle").addEventListener("click",()=>{unlockAudio();options.hidden=!options.hidden;sound("click");});
 panel.querySelector("#soundClose").addEventListener("click",()=>{options.hidden=true;sound("click");});
 for(const [id,key] of [["bgmVolume","bgm"],["sfxVolume","sfx"]]){
  const input=panel.querySelector("#"+id);input.value=Math.round(audioSettings[key]*100);
  input.addEventListener("input",()=>{audioSettings[key]=Number(input.value)/100;saveAudioSettings();});
 }
}
setupAudioUI();
window.addEventListener("pointerdown",unlockAudio,{once:true});window.addEventListener("keydown",unlockAudio,{once:true});
const rand=(a,b)=>a+Math.random()*(b-a), clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const rectHit=(a,b)=>a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y;
const STORAGE_KEY="monkeyclimber_progress_v2";
const skins=[
 {name:"いつものサル",color:null,unlock:null},
 {name:"緑のサル",color:"#69d477",unlock:"normal200",variant:"green"},
 {name:"青いサル",color:"#56b9ff",unlock:"normal400",variant:"blue"},
 {name:"紫のサル",color:"#b69aff",unlock:"normal500",variant:"purple"},
 {name:"銀色のサル",color:"#d6e3ed",unlock:"hard200",variant:"silver"},
 {name:"金色のサル",color:"#f8d35b",unlock:"hard400",variant:"gold"},
 {name:"虹色のサル",color:"#ff88ba",unlock:"hard500",variant:"rainbow"}
];
// スキン別能力：通常=標準、緑=バナナ補助、青=跳躍、紫=被ダメージ無敵延長、銀=毒耐性、金=回復ストック、虹=複合
const abilities=["標準性能","バナナ8本で回復","ジャンプ+15%・移動速度+5%","最大HP+1・無敵時間+50%","毒沼速度-20%・ジャンプ+10%","最大HP+2・開始ストック+2","最強：ジャンプ+25%・移動+15%・毒沼-35%・最大HP+3・ストック+3・バナナ5本回復"];
function maxHP(){return 3+(state.skin===3?1:state.skin===5?2:state.skin===6?3:0);}
function bananaThreshold(){return state.skin===1?8:state.skin===6?5:10;}
function moveFactor(){return state.skin===2?1.05:state.skin===6?1.15:1;}
const achievements=[
 {id:"height100",name:"はじめの一歩",desc:"いずれかのモードで100mに到達"},
 {id:"height200",name:"壁登り見習い",desc:"いずれかのモードで200mに到達"},
 {id:"height400",name:"高みを目指す者",desc:"いずれかのモードで400mに到達"},
 {id:"height500",name:"宇宙への挑戦",desc:"いずれかのモードで500mに到達"},
 {id:"height800",name:"地球の旅人",desc:"いずれかのモードで800mに到達"},
 {id:"height1000",name:"天空の挑戦者",desc:"いずれかのモードで1000mに到達"},
 {id:"height1500",name:"銀河の入口",desc:"いずれかのモードで1500mに到達"},
 {id:"height2000",name:"銀河の探検家",desc:"いずれかのモードで2000mに到達"},
 {id:"height3000",name:"宇宙の果てへ",desc:"いずれかのモードで3000mに到達"},
 {id:"crab1",name:"カニ踏み名人",desc:"カニを1匹踏む"},
 {id:"crab10",name:"カニハンター",desc:"累計10匹のカニを踏む"},
 {id:"crab30",name:"カニ退治の達人",desc:"累計30匹のカニを踏む"},
 {id:"crab100",name:"カニの天敵",desc:"累計100匹のカニを踏む"},
 {id:"hp500",name:"無傷の頂へ",desc:"ハートが最大の状態で500mに到達"},
 {id:"alive500",name:"不屈の登山者",desc:"ハートを1個以上残して500mに到達"},
 {id:"hp1000",name:"鉄壁の登山者",desc:"ハートが最大の状態で1000mに到達"},
 {id:"alive1000",name:"千メートルの生還者",desc:"ハートを1個以上残して1000mに到達"},
 {id:"time100",name:"スピードクライマー",desc:"タイムアタック100mをクリア"},
 {id:"time60",name:"疾風の登山者",desc:"100mタイムアタックを60秒以内にクリア"},
 {id:"time30",name:"電光石火",desc:"100mタイムアタックを30秒以内にクリア"},
 {id:"poison200",name:"毒沼からの生還",desc:"毒沼モードで200mに到達"},
 {id:"poison500",name:"毒沼の逃走者",desc:"毒沼モードで500mに到達"},
 {id:"poison1000",name:"毒沼の達人",desc:"毒沼モードで1000mに到達"},
 {id:"poisonClear",name:"毒沼完全制覇",desc:"毒沼モードで1500mのゴールに到達"},
 {id:"hard200",name:"ハードへの第一歩",desc:"ハードモードで200mに到達"},
 {id:"hard500",name:"ハードの覇者",desc:"ハードモードで500mに到達"},
 {id:"thaw1",name:"氷砕き",desc:"凍結からジャンプ5回で脱出"},
 {id:"thaw10",name:"解凍の達人",desc:"凍結から累計10回脱出"},
 {id:"banana100",name:"バナナ大好き",desc:"累計100本のバナナを獲得"},
 {id:"skinsAll",name:"七色のコレクター",desc:"すべてのサルのスキンを解放"}
];
function loadProgress(){try{return JSON.parse(localStorage.getItem(STORAGE_KEY)||"{}")}catch(e){return {}}}
const progress=loadProgress();
const state={screen:"home",mode:"normal",unlocked:!!progress.unlocked,best:progress.best||0,bests:{normal:progress.bests?.normal??progress.best??0,hard:progress.bests?.hard??0,poison:progress.bests?.poison??0},frame:0,acc:0,notice:"",noticeTime:0,
 skins:new Set(Array.isArray(progress.skins)?progress.skins:[]),skin:Math.max(0,Math.min(6,progress.skin||0)),bestTime:progress.bestTime||null,achievements:new Set(Array.isArray(progress.achievements)?progress.achievements:[]),crabStomps:progress.crabStomps||0,thawCount:progress.thawCount||0,totalBananas:progress.totalBananas||0,achievementPage:0,tutorialSeen:!!progress.tutorialSeen};
if(progress.skinVariant){const i=skins.findIndex(x=>x.variant===progress.skinVariant);if(i>=0)state.skin=i;}
else if(progress.skin){const oldVariants=[null,"blue","green","gold","purple","silver","rainbow"];const i=skins.findIndex(x=>x.variant===oldVariants[progress.skin]);if(i>=0)state.skin=i;}
if(state.skin>0&&!state.skins.has(skins[state.skin].unlock))state.skin=0;
function saveProgress(){try{localStorage.setItem(STORAGE_KEY,JSON.stringify({unlocked:state.unlocked,best:state.best,bests:state.bests,skins:[...state.skins],skin:state.skin,skinVariant:skins[state.skin].variant||null,bestTime:state.bestTime,achievements:[...state.achievements],crabStomps:state.crabStomps,thawCount:state.thawCount,totalBananas:state.totalBananas,tutorialSeen:state.tutorialSeen}))}catch(e){}}
function unlockSkins(){
 for(const target of [200,400,500]){
  const id=state.mode+target;
  if(highest>=target&&!state.skins.has(id)){
   state.skins.add(id);state.notice="新しいスキン解放！ "+skins.find(v=>v.unlock===id).name;
   state.noticeTime=170;saveProgress();
  }
 }
}
function checkMilestones(){
 for(const m of [100,200,400,500,800,1000,1500,2000,3000])if(highest>=m)award("height"+m);
 if(highest>=1000&&player.hp>0)award("alive1000");
 if(highest>=1000&&player.hp===maxHP())award("hp1000");
 if(state.mode==="poison"){for(const m of [200,500,1000])if(highest>=m)award("poison"+m);}
 if(state.mode==="hard"){for(const m of [200,500])if(highest>=m)award("hard"+m);}
 if(skins.slice(1).every(sk=>state.skins.has(sk.unlock)))award("skinsAll");
}
function award(id){if(state.achievements.has(id))return;const a=achievements.find(x=>x.id===id);if(!a)return;state.achievements.add(id);sound("unlock");state.notice="称号獲得！ "+a.name;state.noticeTime=210;saveProgress();}
function jumpFactor(){return state.skin===2?1.15:state.skin===4?1.10:state.skin===6?1.25:1;}
let player,cam,generated,seg,lastCrab,spikes,blocks,crabs,bananas,persimmons,fx,highest,bananaCount,healStock,runSeconds,poisonY,finishSeconds;
const SUN_START=1400,SUN_END=1500,SUN_LIMIT=30;
let sunRemaining=SUN_LIMIT,sunEntered=false,sunBurnTicks=0,deathFrames=0,deathReason="",deathFallY=0,deathFallV=0;
let hurtEyes=0;
let planetZone="",planetTicks=0,planetFrozen=false,thawJumps=0,heatLeft=0;
const PLANET_EFFECTS={
 "水星":{kind:"heat",limit:30,info:"灼熱の水星：30秒以内に脱出！"},
 "金星":{kind:"heat",limit:30,info:"超高温の金星：30秒以内に脱出！"},
 "火星":{kind:"cold",info:"火星：10秒ごとの凍結！"},
 "土星":{kind:"cold",info:"土星：10秒ごとの凍結！"},
 "天王星":{kind:"cold",info:"天王星：10秒ごとの凍結！"},
 "海王星":{kind:"cold",info:"海王星：10秒ごとの凍結！"}
};
function planetNameAt(m){if(m<600||m>=1400)return "";return planets[Math.floor((m-600)/100)]?.name||"";}
function planetTick(){
 if(state.screen!=="playing"||state.mode==="time")return;
 const m=(40-player.y)/MP,name=planetNameAt(m),rule=PLANET_EFFECTS[name];
 if(name!==planetZone){planetZone=name;planetTicks=0;planetFrozen=false;thawJumps=0;heatLeft=rule?.limit||0;
  if(rule){state.notice=rule.info;state.noticeTime=150;}}
 if(godMode){planetFrozen=false;planetTicks=0;thawJumps=0;heatLeft=rule?.limit||0;return;}
 if(!rule)return;
 planetTicks++;
 if(rule.kind==="heat"){
  heatLeft=Math.max(0,heatLeft-1/60);
  if(heatLeft===0){beginDeath("惑星の高熱で炭になった！");return;}
 }
 if(rule.kind==="cold"&&!planetFrozen&&planetTicks>=600){planetTicks=0;planetFrozen=true;thawJumps=0;player.vx=0;player.vy=0;player.cling=0;player.block=null;player.blockSide=0;player.ground=false;state.notice="凍結！ ジャンプを5回押して脱出！";state.noticeTime=150;}

}
function updateModeBest(meters){
 if(!["normal","hard","poison"].includes(state.mode))return;
 if(meters>(state.bests[state.mode]||0)){state.bests[state.mode]=meters;if(meters%10===0)saveProgress();}
}

// Iキーで無敵切替。Fキーで飛行切替。
let godMode=false,flightMode=false,solidFlight=false;
const movementKeys=new Set();
function toggleFlight(solid=false){
 if(state.screen!=="playing")return;
 const next=!(flightMode&&solidFlight===solid);flightMode=next;solidFlight=next&&solid;player.vx=0;player.vy=0;player.cling=0;player.block=null;player.blockSide=0;
 player.ground=false;player.double=true;
 state.notice=flightMode?(solidFlight?"壁を貫通しない飛行 ON（G）":"自由飛行 ON（F）"):"飛行モード OFF";state.noticeTime=120;
}
function flightStep(){
 const left=movementKeys.has("KeyA")||movementKeys.has("ArrowLeft");
 const right=movementKeys.has("KeyD")||movementKeys.has("ArrowRight");
 const up=movementKeys.has("KeyW")||movementKeys.has("ArrowUp");
 const down=movementKeys.has("KeyS")||movementKeys.has("ArrowDown");
 const dx=Number(right)-Number(left),dy=Number(down)-Number(up);
 const factor=dx&&dy?Math.SQRT1_2:1,speed=9*(movementKeys.has("ShiftLeft")||movementKeys.has("ShiftRight")?5:1);
 const oldX=player.x,oldY=player.y;
 const targetY=Math.min(40-MH,oldY+dy*speed*factor);
 const targetX=clamp(oldX+dx*speed*factor,0,W-MW);
 if(solidFlight){
  // 全身の高さで左右の壁を検査。壁の外側へ出られない。
  const bounds=y=>{const ys=[y+1,y+MH*.25,y+MH*.5,y+MH*.75,y+MH-1];return {l:Math.max(...ys.map(yy=>edge(yy,true))),r:Math.min(...ys.map(yy=>edge(yy,false)))-MW};};
  const steps=Math.max(1,Math.ceil(Math.max(Math.abs(targetX-oldX),Math.abs(targetY-oldY))/3));
  for(let i=1;i<=steps;i++){
   const sy=(targetY-oldY)/steps,sx=(targetX-oldX)/steps;
   const y=player.y+sy,b=bounds(y);
   const nx=clamp(player.x,b.l,Math.max(b.l,b.r));
   const blocked=(x,y)=>blocks.some(o=>rectHit({x,y,w:MW,h:MH},o));
   if(!blocked(nx,y)){player.y=y;player.x=nx;}
   const limits=bounds(player.y),x=clamp(player.x+sx,limits.l,Math.max(limits.l,limits.r));
   if(!blocked(x,player.y))player.x=x;
  }
 }else{player.x=targetX;player.y=targetY;}
 // 飛行中も無敵キーを押していない限り、棘・カニ・柿でダメージを受ける。
 const pr={x:player.x,y:player.y,w:MW,h:MH};
 if(!godMode){
  for(const s of spikes){if(s.y>player.y+MH||s.y+s.h<player.y)continue;
   for(let i=0;i<6;i++){const ty=s.y+(i+.5)*s.h/6,wx=edge(ty,s.left),tip={x:(s.left?wx+18:wx-18)-3.5,y:ty-3.5,w:7,h:7};
    if(rectHit(pr,tip)){damage("飛行中にトゲに当たった！");break;}}
  }
 }
 for(let i=crabs.length-1;i>=0;i--){const c=crabs[i];if(!rectHit(pr,c))continue;
  if(godMode){crabs.splice(i,1);burst(c.x+c.w/2,c.y+c.h/2,"#ffe16a",25,5);}else damage("飛行中にカニに当たった！");
 }
 for(let i=persimmons.length-1;i>=0;i--){const q=persimmons[i];if(Math.hypot(q.x-player.x-16,q.y-player.y-20)<22){if(!godMode)damage("飛行中に柿が当たった！");persimmons.splice(i,1);}}
 for(let i=bananas.length-1;i>=0;i--){const b=bananas[i];if(Math.abs(player.x+16-b.x)<26&&Math.abs(player.y+20-b.y)<28){bananas.splice(i,1);bananaCount++;sound("banana");state.totalBananas++;if(state.totalBananas>=100)award("banana100");if(state.totalBananas%10===0)saveProgress();burst(b.x,b.y,"#ffdc41",12,3);if(bananaCount%bananaThreshold()===0){if(player.hp<maxHP())player.hp++;else healStock++;sound("heal");}}}
 
 if(dx)player.face=dx>0?1:-1;
 const meters=Math.max(0,Math.floor((40-player.y)/MP));
 highest=Math.max(highest,meters);updateModeBest(highest);
 if(highest>state.best){state.best=highest;if(highest%10===0)saveProgress();}
 if(state.mode==="normal"||state.mode==="hard")unlockSkins();
 checkMilestones();
 if(highest>=500&&player.hp>0)award("alive500");
 if(highest>=500&&player.hp===maxHP())award("hp500");
 
 if(state.mode==="time"&&player.y<=40-100*MP){finishTimeAttack();return;}
 if(state.mode==="poison"&&player.y<=40-POISON_GOAL*MP){finishPoison();return;}
 if(highest>=500&&!state.unlocked&&state.mode==="normal"){state.unlocked=true;saveProgress();}
 cam+=(player.y-H*.55-cam)*.15;
 generate(cam-H-400);
}

const timeLabel=t=>`${Math.floor(t/60).toString().padStart(2,"0")}:${(t%60).toFixed(2).padStart(5,"0")}`;
function chamber(m,start,up,hold,down,amt){if(m<start||m>=start+up+hold+down)return 0;
 if(m<start+up)return amt*(m-start)/up;
 if(m<start+up+hold)return amt;
 return amt*(1-(m-start-up-hold)/down);
}
function wall(m,left){
 m=((m%180)+180)%180;
 let shift=0,pinch=0,exL=0,exR=0;
 if(m>=28&&m<31)shift=90*(m-28)/3;
 else if(m>=31&&m<37)shift=90;
 else if(m>=37&&m<40)shift=90*(40-m)/3;
 else if(m>=96&&m<99)shift=-90*(m-96)/3;
 else if(m>=99&&m<105)shift=-90;
 else if(m>=105&&m<108)shift=-90*(108-m)/3;
 if(m>=120&&m<123)pinch=80*(m-120)/3;
 else if(m>=123&&m<129)pinch=80;
 else if(m>=129&&m<132)pinch=80*(132-m)/3;
 if(m>=143&&m<146)exL=85*(m-143)/3;
 else if(m>=146&&m<153)exL=85;
 else if(m>=153&&m<156)exL=85*(156-m)/3;
 if(m>=149&&m<152)exR=-75*(m-149)/3;
 else if(m>=152&&m<159)exR=-75;
 else if(m>=159&&m<162)exR=-75*(162-m)/3;
 const out=Math.max(chamber(m,55,3,4,3,35),chamber(m,70,4,8,4,65));
 let l=clamp(75+shift+pinch+exL-out,12,W-12);
 let r=clamp(485+shift-pinch+exR+out,12,W-12);
 if(r-l<100){const mid=(l+r)/2;l=clamp(mid-50,12,W-112);r=l+100;}
 return left?l:r;
}
function edge(y,left){return wall((40-y)/MP,left);}
function reset(){
 player={x:(W-MW)/2,y:0,vx:0,vy:0,face:1,hp:maxHP(),inv:0,ground:true,cling:0,double:false,cool:0,block:null,blockSide:0};
 hurtEyes=0;runSeconds=0;sunRemaining=SUN_LIMIT;sunEntered=false;sunBurnTicks=0;deathFrames=0;deathReason="";planetZone="";planetTicks=0;planetFrozen=false;thawJumps=0;heatLeft=0;poisonY=40+450;finishSeconds=0;cam=player.y-H*.65;generated=40;seg=0;lastCrab=0;highest=0;bananaCount=0;healStock=state.skin===5?2:state.skin===6?3:0;
 spikes=[];blocks=[];crabs=[];bananas=[];persimmons=[];fx=[];flightMode=false;solidFlight=false;movementKeys.clear();state.frame=0;state.acc=0;state.notice="";state.noticeTime=0;
 generate(cam-H-400);
}
function generate(target){
 while(generated>target){
  const y=generated-10,m=(40-y)/MP,l=edge(y,true),r=edge(y,false),lb=edge(generated,true),rb=edge(generated,false);
  const width=Math.min(r-l,rb-lb),movement=Math.abs(l-lb)+Math.abs(r-rb),safe=width>=330&&movement<=1.5;
  seg++;
  const tier=m>=400?2:m>=200?1:0, spEvery=[27,27,14][tier],blEvery=[42,44,22][tier],crEvery=[60,60,30][tier],baEvery=[40,30,23][tier];
  if(safe){
   // 同じ高さの帯にはカニ・トゲ・ブロックを同時配置しない。
   // 画像の高さ・当たり判定に加え、視覚的な余白も確保する。
   const sy=y+2,by=y-44,cy=y-105;
   const reserved=(yy,h,margin=18)=>
    spikes.some(o=>yy<o.y+o.h+margin&&yy+h>o.y-margin)||
    blocks.some(o=>yy<o.y+o.h+margin&&yy+h>o.y-margin)||
    crabs.some(o=>yy<o.y+o.h+margin&&yy+h>o.y-margin);
   // 候補の発生頻度を約2倍にし、配置不可なら次の候補を試す。
   // 優先度は候補の発生周期ごとに自然に変わる。
   // トゲ全体（高さ72px）の上下と前後の壁が直線的な垂直壁かを検査。
   // 10px刻みの一部だけが平らでも、途中に斜面があれば設置しない。
   const spikeWallIsVertical=(leftSide)=>{
    const reference=edge(sy,leftSide);
    for(let checkY=sy-12;checkY<=sy+72+12;checkY+=3){
     if(Math.abs(edge(checkY,leftSide)-reference)>0.5)return false;
    }
    return true;
   };
   if(seg%spEvery===0&&!reserved(sy,72)){
    const left=Math.floor(seg/spEvery)%2===0;
    // 0～10mの右壁は安全地帯
    if(spikeWallIsVertical(left) &&
       (left||((40-sy)/MP<0||(40-(sy+72))/MP>10)))
     spikes.push({x:left?edge(sy,true)-2:edge(sy,false)-12,y:sy,w:20,h:72,left});
   }
   if(seg%blEvery===0&&!reserved(by,54)){
    const cx=(l+r)/2;
    blocks.push({x:cx-27,y:by,w:54,h:54,min:l+40,max:r-40-54,v:Math.floor(seg/210)%2===0?1.5:-1.5,dx:0,prevX:cx-27});
   }
   if(seg%baEvery===0)bananas.push({x:(l+r)/2,y:y-28});
   if(seg%crEvery===0&&!reserved(cy,32)&&Math.abs(y-lastCrab)>100){
    let cl=-Infinity,cr=Infinity,minW=Infinity;
    for(let yy=cy;yy<=cy+32;yy+=6){cl=Math.max(cl,edge(yy,true));cr=Math.min(cr,edge(yy,false));}
    for(let yy=cy-80;yy<=cy+104;yy+=8)minW=Math.min(minW,edge(yy,false)-edge(yy,true));
    const min=cl+88,max=cr-88-44;
    if(minW>=330&&max>min+32){
     crabs.push({x:(min+max)/2,y:cy,w:44,h:32,min,max,v:1.3,drop:rand(80,160),warn:0});
     lastCrab=y;
    }
   }
  }
  generated=y;
 }
}
function burst(x,y,color,n=15,power=4){
 for(let i=0;i<n;i++)fx.push({x,y,vx:rand(-power,power),vy:rand(-power,power),life:rand(12,30),max:30,color,r:rand(2,5)});
}
function beginDeath(reason){
 if(godMode||state.screen==="dying"||state.screen==="over")return;
 deathReason=reason;player.hp=0;player.inv=0;
 // すべての死亡原因で1秒間GAME OVER演出を表示する。
 // 黒焦げになるのは太陽・高温による死亡時だけ。
 deathFrames=60;
 deathFallY=player.y;deathFallV=-2.5;
 state.screen="dying";sound("death");
 state.notice=reason;
}
function damage(reason,knockX=0){
 if(godMode||player.inv>0||state.screen!=="playing")return;
 player.hp--;hurtEyes=55;
 if(healStock>0&&player.hp<maxHP()){healStock--;player.hp++;state.notice="回復ストックを1個使用！";state.noticeTime=90;burst(player.x+16,player.y+18,"#75f4aa",25,5);}
 player.inv=state.skin===3?83:state.skin===6?100:55;player.vy=-5;player.vx=knockX;player.cling=0;player.ground=false;player.block=null;player.blockSide=0;
 burst(player.x+16,player.y+20,"#ff716d",30,6);sound("hurt");
 if(player.hp<=0)beginDeath(reason);
}
function jump(){
 if(state.screen==="tutorial"){completeTutorial();return;}
 if(state.screen==="home"){homeStart();return;}
 if(state.screen==="title"){start("normal");return;}
 if(state.screen==="over"){start(state.mode);return;}
 if(state.screen==="paused"){state.screen="playing";return;}
 if(state.screen!=="playing")return;
 if(planetFrozen){thawJumps++;state.notice=`凍結解除まで あと${Math.max(0,5-thawJumps)}回`;state.noticeTime=55;
  if(thawJumps>=5){sound("thaw");planetFrozen=false;planetTicks=0;state.thawCount++;award("thaw1");if(state.thawCount>=10)award("thaw10");saveProgress();player.inv=Math.max(player.inv,40);state.notice="氷が溶けた！";state.noticeTime=85;burst(player.x+16,player.y+20,"#9beeff",35,5);}return;}
 if(player.ground){
  player.vy=-11.8*jumpFactor();player.vx=player.face*9.8*moveFactor();player.ground=false;player.double=true;player.block=null;player.blockSide=0;
  burst(player.x+16,player.y+MH,"#f6c85a",26,5);sound("jump");
 }else if(player.cling&&player.cool<=0){
  player.face=player.cling===-1?1:-1;
  player.vy=-12*jumpFactor();player.vx=player.face*9.8*moveFactor();player.cling=0;player.cool=6;player.double=true;player.block=null;player.blockSide=0;
  burst(player.x+16,player.y+20,"#ffdd7e",30,7);sound("wall");
 }else if(player.double&&!player.cling){
  player.vy=-11.6*jumpFactor();player.vx=player.face*9.8*moveFactor();player.double=false;player.block=null;player.blockSide=0;
  burst(player.x+16,player.y+20,"#91f3ff",40,7);sound("double");
 }
}
function homeStart(){state.screen=state.tutorialSeen?"title":"tutorial";}
function completeTutorial(){state.tutorialSeen=true;saveProgress();start("normal");}
function start(mode){if(mode==="hard"&&!state.unlocked)return;if(mode==="time"&&state.bests.normal<200)return;if(mode==="poison"&&state.bests.normal<400)return;state.mode=mode;reset();state.screen="playing";}
function finishPoison(){
 award("poisonClear");
 finishSeconds=runSeconds;state.screen="clear";state.notice="太陽ステージ突破！ 毒沼から脱出成功！";
 burst(player.x+16,player.y,"#ffdc5e",90,10);saveProgress();
}
function finishTimeAttack(){award("time100");finishSeconds=runSeconds;if(finishSeconds<=60)award("time60");if(finishSeconds<=30)award("time30");state.screen="clear";state.notice="100m ゴール！";if(!state.bestTime||finishSeconds<state.bestTime){state.bestTime=finishSeconds;saveProgress();}burst(player.x+16,player.y,"#ffda55",70,8);}
function onStartGround(){return player.y+MH>=40-1&&player.y<40&&player.block===null;}
// 凍結・飛行中もステージのギミックは停止させない。
// プレイヤーの通常物理処理とは独立して移動させる。
function tickWorldDuringSpecialMode(){
 for(const b of blocks){
  const old=b.x;b.prevX=old;b.x+=b.v;
  if(b.x<b.min||b.x>b.max){b.x=clamp(b.x,b.min,b.max);b.v*=-1;}
  b.dx=b.x-old;
  // 凍結中も移動ブロックとの衝突を解決する。氷は解除しない。
  if((planetFrozen||(flightMode&&solidFlight))&&rectHit({x:player.x,y:player.y,w:MW,h:MH},b)){
   const ys=[player.y+1,player.y+MH/2,player.y+MH-1];
   const l=Math.max(...ys.map(y=>edge(y,true))),r=Math.min(...ys.map(y=>edge(y,false)))-MW;
   const preferred=b.dx>=0?b.x+b.w:b.x-MW;
   const opposite=b.dx>=0?b.x-MW:b.x+b.w;
   if(preferred>=l&&preferred<=r)player.x=preferred;
   else if(opposite>=l&&opposite<=r)player.x=opposite;
   else{
    // 壁との間に入れない場合は上下の近い面へ退避する。
    player.y=Math.abs(player.y+MH-b.y)<=Math.abs(player.y-b.y-b.h)?b.y-MH:b.y+b.h;
    const samples=[player.y+1,player.y+MH/2,player.y+MH-1];
    player.x=clamp(player.x,Math.max(...samples.map(y=>edge(y,true))),Math.min(...samples.map(y=>edge(y,false)))-MW);
   }
   player.vx=0;player.vy=0;player.block=null;player.blockSide=0;player.cling=0;
  }
 }
 for(const c of crabs){
  c.x+=c.v;
  if(c.x<c.min||c.x>c.max){c.x=clamp(c.x,c.min,c.max);c.v*=-1;}
  let cl=-Infinity,cr=Infinity;
  for(let yy=c.y;yy<=c.y+c.h;yy+=6){cl=Math.max(cl,edge(yy,true));cr=Math.min(cr,edge(yy,false));}
  const min=Math.max(c.min,cl+88),max=Math.min(c.max,cr-88-44);
  if(min<=max){c.x=clamp(c.x,min,max);if(c.x<=min)c.v=Math.abs(c.v);if(c.x>=max)c.v=-Math.abs(c.v);}
  if(c.warn>0){c.warn--;if(c.warn===0&&!onStartGround()){
   persimmons.push({x:c.x+16,y:c.y+22,vx:rand(-.6,.6),vy:1,r:0});
   burst(c.x+c.w/2,c.y+c.h/2,"#ffa53d",24,6);
  }}else if(--c.drop<=0){
   const meters=Math.max(0,Math.floor((40-player.y)/MP));
   if(!onStartGround()&&Math.abs(c.x-(player.x+16))<140&&player.y>c.y&&player.y-c.y<480){c.warn=45;}
   c.drop=rand(meters>=400?35:meters>=200?50:70,meters>=400?65:meters>=200?85:115);
  }
 }
 for(let i=persimmons.length-1;i>=0;i--){
  const q=persimmons[i];q.x+=q.vx;q.y+=q.vy;q.vy+=.3;q.r+=.1;
  if(q.y>=40||q.y>cam+H+100){persimmons.splice(i,1);continue;}
  if(planetFrozen&&rectHit({x:player.x-13,y:player.y-14,w:58,h:66},{x:q.x-10,y:q.y-10,w:20,h:20})){
   damage("凍結中に柿が当たった！");persimmons.splice(i,1);
  }
 }
 if(planetFrozen){
  const pr={x:player.x-13,y:player.y-14,w:58,h:66};
  if(!godMode){
   for(const s of spikes){if(s.y>player.y+MH||s.y+s.h<player.y)continue;
    for(let i=0;i<6;i++){const ty=s.y+(i+.5)*s.h/6,wx=edge(ty,s.left);
     if(rectHit(pr,{x:(s.left?wx+18:wx-18)-3.5,y:ty-3.5,w:7,h:7}))damage("凍結中にトゲに当たった！");
    }
   }
  }
  for(let i=crabs.length-1;i>=0;i--){const c=crabs[i];if(!rectHit(pr,c))continue;
   if(godMode){crabs.splice(i,1);burst(c.x+c.w/2,c.y+c.h/2,"#ffd85c",20,5);}
   else damage("凍結中にカニに当たった！");
  }
 }
 for(let i=fx.length-1;i>=0;i--){const f=fx[i];f.x+=f.vx;f.y+=f.vy;f.vy+=.1;f.life--;if(f.life<=0)fx.splice(i,1);}
}
function update(){
 state.frame++;
 if(state.mode==="poison"){
  // 毒沼の基本速度は変更しない。画面外に大きく置いていかれた時だけ追いつき加速。
  // cam は画面上端のワールド座標。毒沼が画面下端より下にあり、
  // サルとの距離も画面1枚分以上なら加速し、画面内に戻ると通常速度に戻る。
  const basePoisonSpeed=4.5*(state.skin===4?.80:state.skin===6?.65:1);
  const poisonOffscreenBelow=poisonY>cam+H;
  const farFromMonkey=poisonY-(player.y+MH)>H;
  const poisonCatchupMultiplier=(poisonOffscreenBelow&&farFromMonkey)?2.5:1;
  poisonY-=basePoisonSpeed*poisonCatchupMultiplier;
  if(!godMode&&player.y+MH>=poisonY){beginDeath("毒の沼に飲み込まれた！");return;}
 }
 if(state.noticeTime>0)state.noticeTime--;
 if(player.inv>0)player.inv--;
 if(hurtEyes>0)hurtEyes--;
 if(player.cool>0)player.cool--;
 if(planetFrozen){player.vx=0;player.vy=0;tickWorldDuringSpecialMode();return;}
 if(flightMode){tickWorldDuringSpecialMode();flightStep();return;}
 // ブロックの移動量を毎フレーム計算し、つかまったサルも同じだけ動かす
 for(const b of blocks){
  const old=b.x;b.prevX=old;b.x+=b.v;
  if(b.x<b.min||b.x>b.max){b.x=clamp(b.x,b.min,b.max);b.v*=-1;}
  b.dx=b.x-old;
 }
 const riding=player.block,grabbing=player.blockSide!==0&&riding!==null;
 if(riding){
  player.x+=riding.dx;
  if(grabbing){
   player.x=player.blockSide<0?riding.x-MW:riding.x+riding.w;
   player.y=clamp(player.y,riding.y-MH+6,riding.y+riding.h-6);
  }else{
   player.y=riding.y-MH;
  }
 }
 const oldX=player.x,oldY=player.y;
 if(player.cling){player.vx=0;player.vy=0;}
 else if(riding){player.vx=0;player.vy=0;}
 else player.vy=Math.min(12,player.vy+.44);
 player.x+=player.vx;player.y+=player.vy;
 player.ground=!!(riding&&!grabbing);
 // 斜面の壁は中心点だけでなく、サルの上・中央・下を含めた全身で判定する。
 // 下向きに落ちている間も、斜面がサルに接触した瞬間に壁つかまりへ移行する。
 // 壁キック直後だけは再吸着を抑止し、壁から離れるジャンプを保証する。
 function wallBounds(y){
  const samples=[y+2,y+MH*.25,y+MH*.5,y+MH*.75,y+MH-2];
  return {l:Math.max(...samples.map(yy=>edge(yy,true))),
          r:Math.min(...samples.map(yy=>edge(yy,false)))};
 }
 if(!riding){
  const before=wallBounds(oldY), after=wallBounds(player.y);
  // 移動前後の壁形状をまとめて検査し、長い斜面でも壁を飛び越えない。
  const l=Math.max(before.l,after.l),r=Math.min(before.r,after.r);
  const leftHit=player.x<=l+1;
  const rightHit=player.x+MW>=r-1;
  let side=0;
  if(leftHit&&rightHit){
   // 非常に狭い通路では、接近している側を優先する。
   side=Math.abs(player.x-l)<Math.abs(player.x+MW-r)?-1:1;
  }else if(leftHit)side=-1;
  else if(rightHit)side=1;
  if(side!==0){
   const wallX=side<0?after.l:after.r-MW;
   player.x=wallX;
   // 壁キックの離脱中は衝突補正だけ行い、再度つかまらない。
   const movingAway=side<0?player.vx>0:player.vx<0;
   if(player.cool<=0&&!movingAway){
    const newlyClung=player.cling!==side;
    player.cling=side;player.vx=0;player.vy=0;player.double=true;
    player.ground=false;
    if(newlyClung)burst(side<0?player.x:player.x+MW,player.y+MH/2,"#d8f9f5",7,2);
   }else if((side<0&&player.vx<0)||(side>0&&player.vx>0))player.vx=0;
  }else if(player.cling){
   // 壁から本当に離れたときのみつかまり解除。
   player.cling=0;
  }
  // 壁に吸着している間は毎フレーム、現在の斜面に位置を合わせる。
  if(player.cling===-1)player.x=wallBounds(player.y).l;
  else if(player.cling===1)player.x=wallBounds(player.y).r-MW;
 }
 if(!riding){
  // 連続衝突判定: 上面・下面・左右面のうち最初に横切った面で停止する。
  // 下から飛び込んだ際にブロックを通り抜ける問題を防ぐ。
  const hits=[];
  const nowX=player.x,nowY=player.y;
  const dx=nowX-oldX,dy=nowY-oldY;
  for(const b of blocks){
   const bx0=b.prevX??b.x, bx1=b.x;
   const bdx=bx1-bx0;
   const relDx=dx-bdx;
   const overlapXAt=t=>{
    const px=oldX+dx*t, bx=bx0+bdx*t;
    return px+MW>bx+2&&px<bx+b.w-2;
   };
   const overlapYAt=t=>{
    const py=oldY+dy*t;
    return py+MH>b.y+2&&py<b.y+b.h-2;
   };
   // 上面: 下向きに通過した場合
   if(dy>0&&oldY+MH<=b.y+1&&nowY+MH>=b.y){
    const t=(b.y-(oldY+MH))/dy;
    if(t>=0&&t<=1&&overlapXAt(t))hits.push({t,b,side:'top'});
   }
   // 下面: 上向きに通過した場合
   if(dy<0&&oldY>=b.y+b.h-1&&nowY<=b.y+b.h){
    const t=(b.y+b.h-oldY)/dy;
    if(t>=0&&t<=1&&overlapXAt(t))hits.push({t,b,side:'bottom'});
   }
   // 横面: ブロック自身の移動も考慮した相対速度
   if(relDx>0&&oldX+MW<=bx0+2&&nowX+MW>=bx1){
    const t=(bx0-(oldX+MW))/relDx;
    if(t>=0&&t<=1&&overlapYAt(t))hits.push({t,b,side:'left'});
   }
   if(relDx<0&&oldX>=bx0+b.w-2&&nowX<=bx1+b.w){
    const t=(bx0+b.w-oldX)/relDx;
    if(t>=0&&t<=1&&overlapYAt(t))hits.push({t,b,side:'right'});
   }
  }
  hits.sort((a,b)=>a.t-b.t);
  if(hits.length){
   const {b,side}=hits[0];
   if(side==='top'){
    player.y=b.y-MH;player.vy=0;player.vx=0;player.ground=true;
    player.block=b;player.blockSide=0;player.cling=0;player.double=true;
   }else if(side==='bottom'){
    player.y=b.y+b.h;player.vy=Math.max(0,player.vy);
    player.cling=0;
    burst(player.x+MW/2,b.y+b.h,'#b7e5f7',8,2);
   }else{
    player.block=b;player.blockSide=side==='left'?-1:1;
    player.x=side==='left'?b.x-MW:b.x+b.w;
    player.cling=side==='left'?1:-1;
    player.vx=0;player.vy=0;player.double=true;
   }
  }
 }
 // ブロックがサルに食い込んだ場合の補正。高速移動・斜面補正・
 // ブロック自身の移動によるすり抜けを防ぐ。
 if(!player.block){
  for(const b of blocks){
   const px=player.x,py=player.y;
   if(!rectHit({x:px,y:py,w:MW,h:MH},b))continue;
   const prevBX=b.prevX??b.x;
   const fromTop=oldY+MH<=b.y+5&&player.vy>=0;
   const fromBottom=oldY>=b.y+b.h-5&&player.vy<=0;
   const fromLeft=oldX+MW<=prevBX+5;
   const fromRight=oldX>=prevBX+b.w-5;
   if(fromTop){
    player.y=b.y-MH;player.vy=0;player.vx=0;player.ground=true;
    player.block=b;player.blockSide=0;player.cling=0;player.double=true;
   }else if(fromBottom){
    player.y=b.y+b.h;player.vy=Math.max(0,player.vy);player.cling=0;
    // 天井に当たっても未使用の2段ジャンプは保持する
   }else if(fromLeft||fromRight){
    const side=fromLeft?-1:1;
    player.x=side<0?b.x-MW:b.x+b.w;
    player.block=b;player.blockSide=side;player.cling=side<0?1:-1;
    player.vx=0;player.vy=0;player.double=true;
   }else{
    // 既に重なった状態から始まっても最短距離で押し出す
    const exits=[
     {d:Math.abs(py+MH-b.y),side:"top"},
     {d:Math.abs(py-(b.y+b.h)),side:"bottom"},
     {d:Math.abs(px+MW-b.x),side:"left"},
     {d:Math.abs(px-(b.x+b.w)),side:"right"}
    ].sort((a,b)=>a.d-b.d);
    const side=exits[0].side;
    if(side==="top"){player.y=b.y-MH;player.vy=0;player.ground=true;player.block=b;player.blockSide=0;player.double=true;}
    else if(side==="bottom"){player.y=b.y+b.h;player.vy=Math.max(0,player.vy);}
    else{player.x=side==="left"?b.x-MW:b.x+b.w;player.block=b;player.blockSide=side==="left"?-1:1;player.cling=side==="left"?1:-1;player.vx=0;player.vy=0;player.double=true;}
   }
   break;
  }
 }
 if(!player.block&&player.y+MH>=40&&oldY+MH<=50&&player.vy>=0){
  player.y=40-MH;player.vx=0;player.vy=0;player.ground=true;player.cling=0;player.double=true;
 }
 const pr={x:player.x,y:player.y,w:MW,h:MH};
 for(const s of spikes){
  if(godMode)break;
  if(s.y>player.y+MH||s.y+s.h<player.y)continue;
  const away=player.vy<0&&((s.left&&player.vx>0)||(!s.left&&player.vx<0));
  if(away)continue;
  for(let i=0;i<6;i++){
   const ty=s.y+(i+.5)*s.h/6;
   const wallX=edge(ty,s.left);
   const tip={x:(s.left?wallX+18:wallX-18)-3.5,y:ty-3.5,w:7,h:7};
   if(rectHit(pr,tip)){damage("鉄のトゲに当たった！",s.left?7.5:-7.5);break;}
  }
 }
 const meters=Math.max(0,Math.floor((40-player.y)/MP));
 highest=Math.max(highest,meters);updateModeBest(highest);if(highest>state.best){state.best=highest;if(highest%10===0)saveProgress();}
 if(state.mode==="normal"||state.mode==="hard")unlockSkins();
 checkMilestones();
 if(highest>=500&&player.hp>0)award("alive500");
 if(highest>=500&&player.hp===maxHP())award("hp500");
 
 if(state.mode==="time"&&player.y<=40-100*MP){finishTimeAttack();return;}
 if(state.mode==="poison"&&player.y<=40-POISON_GOAL*MP){finishPoison();return;}
 if(meters>=200&&meters<201&&state.noticeTime===0){state.notice="200m 突破！";state.noticeTime=75;}
 if(meters>=400&&meters<401&&state.noticeTime===0){state.notice="400m 突破！";state.noticeTime=75;}
 if(highest>=500&&!state.unlocked&&state.mode==="normal"){state.unlocked=true;saveProgress();state.notice="ハードモード解放！";state.noticeTime=180;burst(player.x,player.y,"#ffe45d",80,9);}
 cam+=(player.y-H*.55-cam)*.15;
 generate(cam-H-400);
 for(let i=bananas.length-1;i>=0;i--){
  const b=bananas[i];if(Math.abs(player.x+16-b.x)<26&&Math.abs(player.y+20-b.y)<28){
   bananas.splice(i,1);bananaCount++;sound("banana");state.totalBananas++;if(state.totalBananas>=100)award("banana100");if(state.totalBananas%10===0)saveProgress();burst(b.x,b.y,"#ffdc41",14,4);
   if(bananaCount%bananaThreshold()===0){
    if(player.hp<maxHP()){player.hp++;state.notice="🍌 回復でハート +1";}
    else{healStock++;state.notice="🍌 回復ストック +1";}
    state.noticeTime=85;
   }
  }
 }
 for(let i=crabs.length-1;i>=0;i--){
  const c=crabs[i];
  c.x+=c.v;if(c.x<c.min||c.x>c.max){c.x=clamp(c.x,c.min,c.max);c.v*=-1;}
  let cl=-Infinity,cr=Infinity;
  for(let yy=c.y;yy<=c.y+c.h;yy+=6){cl=Math.max(cl,edge(yy,true));cr=Math.min(cr,edge(yy,false));}
  const min=Math.max(c.min,cl+88),max=Math.min(c.max,cr-88-44);
  if(min<=max){c.x=clamp(c.x,min,max);if(c.x<=min)c.v=Math.abs(c.v);if(c.x>=max)c.v=-Math.abs(c.v);}
  if(rectHit(pr,{x:c.x,y:c.y,w:c.w,h:c.h})&&(godMode||player.inv<=0)){
   if(godMode){crabs.splice(i,1);burst(c.x+c.w/2,c.y+c.h/2,"#ffd85c",34,7);state.notice="無敵：カニを撃破！";state.noticeTime=65;continue;}
   if(player.vy>.5&&player.y+MH-12<c.y+c.h*.5){player.vy=-11.2;player.double=true;player.hp=Math.min(maxHP(),player.hp+1);sound("crab");state.crabStomps++;award("crab1");if(state.crabStomps>=10)award("crab10");if(state.crabStomps>=30)award("crab30");if(state.crabStomps>=100)award("crab100");saveProgress();crabs.splice(i,1);state.notice="カニを踏んでハート +1";state.noticeTime=85;burst(c.x+c.w/2,c.y+c.h/2,"#ff995c",30,6);continue;}
   damage("カニに挟まれた！",player.x<c.x?-7:7);
  }
  if(c.warn>0){c.warn--;if(c.warn===0&&!onStartGround()){persimmons.push({x:c.x+16,y:c.y+22,vx:rand(-.6,.6),vy:1,r:0});burst(c.x+c.w/2,c.y+c.h/2,"#ffa53d",24,6);}}
  else if(--c.drop<=0){
   if(!onStartGround()&&Math.abs(c.x-(player.x+16))<140&&player.y>c.y&&player.y-c.y<480){c.warn=45;burst(c.x+c.w/2,c.y,"#ffe33b",18,4);}
   c.drop=rand(meters>=400?35:meters>=200?50:70,meters>=400?65:meters>=200?85:115);
  }
 }
 for(let i=persimmons.length-1;i>=0;i--){
  const p=persimmons[i];p.x+=p.vx;p.y+=p.vy;p.vy+=.3;p.r+=.1;
  if(!onStartGround()&&Math.hypot(p.x-player.x-16,p.y-player.y-20)<22){damage("柿が当たった！",player.x<p.x?-3:3);persimmons.splice(i,1);burst(p.x,p.y,"#ff7b29",15,5);continue;}
  if(p.y>=40||p.y>cam+H+100)persimmons.splice(i,1);
 }
 for(let i=fx.length-1;i>=0;i--){const p=fx[i];p.x+=p.vx;p.y+=p.vy;p.vy+=.1;p.life--;if(p.life<=0)fx.splice(i,1);}
 const bottom=cam+H+500;
 spikes=spikes.filter(s=>s.y<bottom);blocks=blocks.filter(b=>b.y<bottom);
 crabs=crabs.filter(c=>c.y<bottom);bananas=bananas.filter(b=>b.y<bottom);
 if(player.y>cam+H+60){beginDeath("奈落に落ちた！");}
}
function img(key,x,y,w,h,flip=false){
 const variant=skins[state.skin].variant||null;
 const selected=variant&&key.startsWith("monkey")?images[key+"_"+variant]:null;
 const sprite=selected&&selected.complete&&selected.naturalWidth?selected:images[key];
 if(!sprite||!sprite.complete||!sprite.naturalWidth)return;
 ctx.save();if(flip){ctx.translate(x+w,0);ctx.scale(-1,1);ctx.drawImage(sprite,0,y,w,h);}
 else ctx.drawImage(sprite,x,y,w,h);ctx.restore();
}
function monkeyEyes(key,x,y,w,h,flip=false,black=false){
 if(!hurtEyes&&state.screen!=="dying")return;
 ctx.save();ctx.translate(x+(flip?w:0),y);ctx.scale(flip?-w:w,h);
 const ey=key==="monkey"?.397:.418;
 for(const ex of [.337,.658]){
  if(!black){ctx.fillStyle="#fff0d0";ctx.beginPath();ctx.ellipse(ex,ey,.047,.047,0,0,Math.PI*2);ctx.fill();}
  ctx.strokeStyle=black?"#ff7777":"#40231c";ctx.lineWidth=.037;ctx.lineCap="round";
  ctx.beginPath();ctx.moveTo(ex-.043,ey-.04);ctx.lineTo(ex+.043,ey+.04);ctx.moveTo(ex+.043,ey-.04);ctx.lineTo(ex-.043,ey+.04);ctx.stroke();
 }
 ctx.restore();
}
function drawCrab(c){
 ctx.save();ctx.translate(c.x+c.w/2,c.y+c.h/2);ctx.scale(c.w/44,c.h/32);
 ctx.lineCap="round";ctx.lineJoin="round";ctx.strokeStyle="#74311f";ctx.lineWidth=2.6;
 // 左右の足
 for(const dir of [-1,1]){
  for(let i=0;i<3;i++){const yy=-4+i*6;ctx.beginPath();ctx.moveTo(dir*12,yy);ctx.lineTo(dir*(19+i*2),yy+4);ctx.lineTo(dir*(22+i*2),yy+10);ctx.stroke();}
  ctx.beginPath();ctx.moveTo(dir*12,-7);ctx.quadraticCurveTo(dir*22,-17,dir*23,-8);ctx.lineTo(dir*19,-1);ctx.stroke();
  ctx.fillStyle="#f06439";ctx.beginPath();ctx.ellipse(dir*21,-10,7,8,dir*.4,0,Math.PI*2);ctx.fill();ctx.stroke();
  ctx.fillStyle="#ffd49b";ctx.beginPath();ctx.ellipse(dir*20,-12,2.4,2.7,0,0,Math.PI*2);ctx.fill();
 }
 ctx.fillStyle="#ec633b";ctx.beginPath();ctx.ellipse(0,2,16,12,0,0,Math.PI*2);ctx.fill();ctx.stroke();
 ctx.fillStyle="#ffab74";ctx.beginPath();ctx.ellipse(-4,-3,9,4,-.1,0,Math.PI*2);ctx.fill();
 for(const xx of [-6,6]){ctx.fillStyle="#fff7dc";ctx.beginPath();ctx.arc(xx,-1,3.5,0,Math.PI*2);ctx.fill();ctx.fillStyle="#29232a";ctx.beginPath();ctx.arc(xx+1,-1,1.6,0,Math.PI*2);ctx.fill();}
 ctx.strokeStyle="#7b3322";ctx.lineWidth=1.8;ctx.beginPath();ctx.arc(0,5,4,0,Math.PI);ctx.stroke();ctx.restore();
}
function text(t,x,y,size=20,color="#fff",align="center"){
 ctx.save();ctx.textAlign=align;ctx.font=`bold ${size}px "Yu Gothic",sans-serif`;
 ctx.lineWidth=4;ctx.strokeStyle="#23303a";ctx.strokeText(t,x,y);ctx.fillStyle=color;ctx.fillText(t,x,y);ctx.restore();
}
// 高度ごとに背景の時間帯と壁材が変わる。ゾーン制ではなく循環する景観。
const planets=[
 {name:"水星",bg:["#10111f","#252438"],wall:"#746c6b",line:"#47434a",accent:"#c1aaa1",planet:"#aaa19b",size:35,pattern:0},
 {name:"金星",bg:["#21142d","#6a3c3d"],wall:"#946044",line:"#5d382d",accent:"#f2b46e",planet:"#f5c681",size:50,pattern:9},
 {name:"地球",bg:["#081c3b","#15477b"],wall:"#427b92",line:"#234b67",accent:"#8cdbb4",planet:"#378bd4",size:57,pattern:3},
 {name:"火星",bg:["#241223","#60323a"],wall:"#9b4e3a",line:"#602e2a",accent:"#ee9a67",planet:"#d46d4b",size:42,pattern:0},
 {name:"木星",bg:["#1d1528","#473348"],wall:"#b68c70",line:"#6e514a",accent:"#f0c9a1",planet:"#d9ad8c",size:88,pattern:9},
 {name:"土星",bg:["#161b35","#363b5a"],wall:"#9e956f",line:"#5b5c50",accent:"#f4e4a7",planet:"#e0cb8b",size:70,pattern:5},
 {name:"天王星",bg:["#0c253a","#23506a"],wall:"#4b9da5",line:"#2c697a",accent:"#a1f8ef",planet:"#8edfe0",size:65,pattern:6},
 {name:"海王星",bg:["#071334","#15295c"],wall:"#2a438f",line:"#1b2d61",accent:"#66a5ff",planet:"#396dd8",size:63,pattern:6},
 {name:"太陽",bg:["#30112b","#7c2b23"],wall:"#a74924",line:"#6e281c",accent:"#ffcc50",planet:"#ffbb35",size:90,pattern:9}
];
function spaceIndex(m){return Math.max(0,Math.min(planets.length-1,Math.floor((m-600)/100)));}
const GALAXY_START=1500;
const POISON_GOAL=1500;
function palette(m){
 if(m>=GALAXY_START){return {name:"銀河系",bg:["#07091f","#26124c"],wall:"#35265b",line:"#1b143c",accent:"#c76dff",planet:"#9a65e8",size:80,pattern:7,time:"galaxy",space:true,galaxy:true};}
 if(m>=600){const p=planets[spaceIndex(m)];return {...p,time:"space",space:true};}
 if(m>=500){return {name:"宇宙空間",bg:["#050b1d","#111d3c"],wall:"#334663",line:"#1b2945",accent:"#7c9bc4",pattern:7,time:"space",space:true,emptySpace:true};}
 if(m>=400){return {name:"大気圏",bg:["#143e74","#70bce2"],wall:"#547e9b",line:"#31566e",accent:"#c3e6f4",pattern:6,time:"atmosphere",atmosphere:true};}
 const sets=[
  {bg:["#c6d7c5","#e4d7b1"],wall:"#765941",line:"#463e33",accent:"#c0a07c",time:"day"},
  {bg:["#a3c5b1","#d4e1b7"],wall:"#416b55",line:"#2a4c43",accent:"#8ab98d",time:"day"},
  {bg:["#ed9c7e","#f4d4a1"],wall:"#80615b",line:"#593c42",accent:"#e3a68b",time:"sunset"},
  {bg:["#101b3f","#30446a"],wall:"#4b526c",line:"#252b47",accent:"#91a4d0",time:"night"},
  {bg:["#0c1531","#26365b"],wall:"#4c476c",line:"#2e2948",accent:"#9b8ec7",time:"night"},
  {bg:["#778da8","#d0dce1"],wall:"#697c8a",line:"#465562",accent:"#b3c9d4",time:"dawn"},
  {bg:["#9bc9df","#e2f0eb"],wall:"#647f79",line:"#3d5754",accent:"#b2d2b4",time:"day"},
  {bg:["#d5b6a0","#ebd6b3"],wall:"#856a51",line:"#554331",accent:"#c3a57b",time:"sunset"},
  {bg:["#16213b","#394b68"],wall:"#55576a",line:"#34384c",accent:"#a7b5c8",time:"night"},
  {bg:["#9ca9bc","#d8d7d3"],wall:"#66737b",line:"#45545c",accent:"#c3cdd5",time:"dawn"}
 ];
 return sets[Math.floor(Math.max(0,m)/85)%sets.length];
}
function drawSkyDecor(p,meters){
 if(p.space){
  // 500mから宇宙空間、600mから8惑星、1400m太陽、1500m以降は銀河系。
  for(let i=0;i<135;i++){const x=(i*173.71+31)%W,y=(i*97.31+11)%H;
   ctx.globalAlpha=.25+(i%7)*.095;ctx.fillStyle=i%9===0?"#91d9ff":"#ffffff";ctx.fillRect(x,y,i%13===0?3:1,i%13===0?3:1);}
  ctx.globalAlpha=1;
  if(p.galaxy){
   ctx.save();ctx.translate(410,195);ctx.rotate(-.35);
   for(let i=0;i<5;i++){ctx.strokeStyle=["#b887ff77","#7ed7ff88","#f7a4f888"][i%3];ctx.lineWidth=18-i*2;ctx.beginPath();ctx.ellipse(0,0,110-i*16,40-i*5,0,0,Math.PI*2);ctx.stroke();}
   const core=ctx.createRadialGradient(0,0,3,0,0,75);core.addColorStop(0,"#fff7d9");core.addColorStop(.2,"#dc9effaa");core.addColorStop(1,"#9c53ff00");ctx.fillStyle=core;ctx.fillRect(-80,-80,160,160);ctx.restore();
   ctx.fillStyle="#fff";ctx.font="bold 20px sans-serif";ctx.textAlign="center";ctx.fillText("銀河系エリア",W/2,165);return;
  }
  if(p.emptySpace){ctx.fillStyle="#b7d9ff";ctx.font="bold 22px sans-serif";ctx.textAlign="center";ctx.fillText("宇宙空間",W/2,165);return;}
  const x=424,y=153,r=p.size;
  const halo=ctx.createRadialGradient(x,y,r*.4,x,y,r*1.6);halo.addColorStop(0,p.planet+"99");halo.addColorStop(1,"#ffffff00");ctx.fillStyle=halo;ctx.beginPath();ctx.arc(x,y,r*1.6,0,Math.PI*2);ctx.fill();
  ctx.fillStyle=p.planet;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
  ctx.save();ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.clip();
  ctx.fillStyle="#ffffff25";for(let i=0;i<5;i++){ctx.beginPath();ctx.ellipse(x+(i%2?10:-8),y-r+i*r*.46,r*.95,4+(i%3)*3,-.16,0,Math.PI*2);ctx.fill();}
  ctx.restore();
  if(p.name!=="太陽"){ctx.fillStyle="#080b1c75";ctx.beginPath();ctx.arc(x+r*.22,y-r*.15,r*.95,-Math.PI/2,Math.PI/2);ctx.fill();}
  else {ctx.save();ctx.strokeStyle="#ffdc58";ctx.shadowColor="#ff8b16";ctx.shadowBlur=28;ctx.lineWidth=5;for(let a=0;a<12;a++){const t=a*Math.PI/6;ctx.beginPath();ctx.moveTo(x+Math.cos(t)*(r+5),y+Math.sin(t)*(r+5));ctx.lineTo(x+Math.cos(t)*(r+22),y+Math.sin(t)*(r+22));ctx.stroke();}ctx.restore();}
  if(p.name==="土星"||p.name==="天王星"){ctx.save();ctx.translate(x,y);ctx.rotate(-.28);ctx.strokeStyle=p.name==="土星"?"#e7c999":"#a5e8ed";ctx.lineWidth=p.name==="土星"?12:5;ctx.beginPath();ctx.ellipse(0,0,r*1.6,r*.43,0,0,Math.PI*2);ctx.stroke();ctx.restore();}
  ctx.fillStyle="#ffffff";ctx.font="bold 19px sans-serif";ctx.textAlign="center";ctx.fillText(p.name+"エリア",W/2,165);
  return;
 }
 if(p.atmosphere){
  ctx.save();ctx.globalAlpha=.4;ctx.strokeStyle="#c9f3ff";
  for(let i=0;i<6;i++){ctx.lineWidth=4+i%3;ctx.beginPath();ctx.ellipse(W/2,H+120+i*28,W*.85+i*30,220+i*20,0,Math.PI,Math.PI*2);ctx.stroke();}
  ctx.restore();
  ctx.fillStyle="#ffffff";ctx.font="bold 22px sans-serif";ctx.textAlign="center";ctx.fillText("大気圏",W/2,165);return;
 }
 const night=p.time==="night",dawn=p.time==="dawn",sunset=p.time==="sunset";
 // 星の配置は決定的に計算し、毎フレームちらつかないようにする。
 if(night||dawn){
  for(let i=0;i<90;i++){
   const x=(i*137.51+17)%W,y=(i*79.31+23)%H;
   const size=i%9===0?2:1;
   ctx.globalAlpha=night?.35+(i%5)*.12:.2+(i%4)*.08;
   ctx.fillStyle=i%7===0?"#b5d6ff":"#ffffff";
   ctx.fillRect(x,y,size,size);
  }
  ctx.globalAlpha=1;
  const moonX=440,moonY=110;
  ctx.fillStyle=night?"#f7f0cf":"#f2e6d7";
  ctx.beginPath();ctx.arc(moonX,moonY,night?27:19,0,Math.PI*2);ctx.fill();
  if(night){ctx.fillStyle=p.bg[0];ctx.beginPath();ctx.arc(moonX+11,moonY-7,25,0,Math.PI*2);ctx.fill();}
 }else{
  ctx.globalAlpha=.72;ctx.fillStyle=sunset?"#ffe6a4":"#fff6cc";
  ctx.beginPath();ctx.arc(440,125,26,0,Math.PI*2);ctx.fill();ctx.globalAlpha=1;
 }
 // 雲と霞は奥の背景に固定し、プレイヤーやギミックの当たり判定に影響しない。
 ctx.fillStyle=night?"#7081a32b":sunset?"#fff1d059":"#ffffff55";
 for(let i=0;i<7;i++){
  const x=(i*163+39)%W,y=(i*117+120)%H;
  ctx.beginPath();ctx.ellipse(x,y,58,13,0,0,Math.PI*2);ctx.ellipse(x+24,y-7,31,15,0,0,Math.PI*2);ctx.fill();
 }
}
function drawWallTexture(pattern,l,r,y,style){
 // 壁の内側だけをクリップして、空中へ模様がはみ出さないようにする。
 ctx.save();ctx.beginPath();ctx.rect(0,y,Math.max(0,l-2),11);ctx.rect(r+2,y,Math.max(0,W-r-2),11);ctx.clip();
 ctx.strokeStyle=style.accent;ctx.fillStyle=style.accent;ctx.globalAlpha=.55;ctx.lineWidth=1.4;
 const k=Math.floor(y/10),slots=[8,25,43,60,W-60,W-43,W-25,W-8];
 if(pattern===0){ // 岩の割れ目
  if(k%4===0)for(const x of slots){ctx.beginPath();ctx.moveTo(x-5,y+1);ctx.lineTo(x+2,y+6);ctx.lineTo(x-1,y+10);ctx.stroke();}
 }else if(pattern===1){ // レンガの目地
  if(k%3===0){ctx.beginPath();ctx.moveTo(0,y+2);ctx.lineTo(W,y+2);ctx.stroke();}
  if(k%3===1)for(const x of slots){ctx.beginPath();ctx.moveTo(x+(k%2)*6,y);ctx.lineTo(x+(k%2)*6,y+10);ctx.stroke();}
 }else if(pattern===2){ // 石のモザイク
  if(k%2===0)for(const x of slots){ctx.beginPath();ctx.ellipse(x,y+5,7,4,0,0,Math.PI*2);ctx.stroke();}
 }else if(pattern===3){ // ツタと葉
  for(const x of [14,42,W-14,W-42]){ctx.beginPath();ctx.moveTo(x,y);ctx.quadraticCurveTo(x+4,y+5,x,y+11);ctx.stroke();if(k%3===0){ctx.beginPath();ctx.ellipse(x+5,y+5,5,2,-.5,0,Math.PI*2);ctx.fill();}}
 }else if(pattern===4){ // 金属パネル
  if(k%5===0){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(W,y);ctx.stroke();}if(k%3===0)for(const x of slots){ctx.fillRect(x,y+3,3,3);}
 }else if(pattern===5){ // 結晶の筋
  if(k%3===0)for(const x of slots){ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+5,y+5);ctx.lineTo(x,y+10);ctx.stroke();}
 }else if(pattern===6){ // サイバーパンク：ネオン回路と発光ノード
  ctx.strokeStyle=k%2===0?"#00f4ff":"#ff4fe6";ctx.fillStyle="#7afaff";ctx.globalAlpha=.95;ctx.lineWidth=2;
  for(const x of slots){if(k%3===0){ctx.beginPath();ctx.moveTo(x-5,y+1);ctx.lineTo(x+2,y+1);ctx.lineTo(x+2,y+9);ctx.stroke();ctx.fillRect(x,y+5,4,4);}}
 }else if(pattern===7){ // 格子
  if(k%3===0){ctx.beginPath();ctx.moveTo(0,y+4);ctx.lineTo(W,y+4);ctx.stroke();}for(const x of slots){ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x,y+10);ctx.stroke();}
 }else if(pattern===8){ // 斑点
  if(k%2===0)for(const x of slots){ctx.beginPath();ctx.arc(x+(k%3)*2,y+5,2.4,0,Math.PI*2);ctx.fill();}
 }else{ // 斜めの地層
  if(k%2===0)for(const x of slots){ctx.beginPath();ctx.moveTo(x-8,y+10);ctx.lineTo(x+8,y);ctx.stroke();}
 }
 ctx.restore();
}
// 数字を7セグメントで描く（端末のデジタル時計風）。外部フォント不要。
function sevenDigit(ch,x,y,w,h,color){
 const segs={"0":"abcdef","1":"bc","2":"abged","3":"abgcd","4":"fgbc","5":"afgcd","6":"afgecd","7":"abc","8":"abcdefg","9":"abfgcd"};
 const t=Math.max(3,w*.16), half=h/2;
 const bars={a:[t,0,w-2*t,t],g:[t,half-t/2,w-2*t,t],d:[t,h-t,w-2*t,t],f:[0,t,t,half-t],b:[w-t,t,t,half-t],e:[0,half,t,half-t],c:[w-t,half,t,half-t]};
 ctx.fillStyle=color;
 for(const k of segs[ch]||""){const [bx,by,bw,bh]=bars[k];ctx.beginPath();ctx.roundRect(x+bx,y+by,bw,bh,Math.min(3,t/3));ctx.fill();}
}
function digitalTimer(seconds,x,y,digitH,large=false){
 const display=String(Math.max(0,Math.ceil(seconds))).padStart(2,"0");
 const dw=digitH*.58,gap=digitH*.12,total=dw*2+gap;
 ctx.save();ctx.shadowColor=seconds<=10?"#ff3434":"#58ffe4";ctx.shadowBlur=large?30:10;
 const color=seconds<=10?"#ff5555":"#8effdc";
 sevenDigit(display[0],x-total/2,y,dw,digitH,color);
 sevenDigit(display[1],x-total/2+dw+gap,y,dw,digitH,color);
 ctx.restore();
}
function drawSunCountdown(){
 if(godMode||!sunEntered||state.mode==="time"||!(state.screen==="playing"||state.screen==="dying"))return;
 const urgent=sunRemaining<=10;
 ctx.save();
 if(urgent){
  // 薄い赤いフィルターのみ。ゲームの視界を遮る大きな文字や帯は描かない。
  const pulse=.12+(.5+.5*Math.sin(state.frame*.25))*.07;
  ctx.fillStyle=`rgba(220,20,25,${pulse})`;
  ctx.fillRect(0,0,W,H);
 }
 // 残り10秒からは数字だけを画面上部に大きく表示。
 const boxW=urgent?154:182,boxH=urgent?91:87;
 ctx.fillStyle=urgent?"#26070bbb":"#06101fe5";
 ctx.beginPath();ctx.roundRect(W/2-boxW/2,12,boxW,boxH,12);ctx.fill();
 if(!urgent){
  ctx.textAlign="center";ctx.font="bold 15px sans-serif";ctx.fillStyle="#e5ffe7";
  ctx.fillText("太陽エリア 残り時間",W/2,34);
 }
 digitalTimer(sunRemaining,W/2,urgent?22:42,urgent?72:49,urgent);
 ctx.restore();
}
function render(){
 document.querySelector(".game-wrap").classList.toggle("playing",state.screen==="playing");
 const audioPanel=document.querySelector("#audioPanel");
 const hideAudio=["paused","over","dying","clear"].includes(state.screen);
 audioPanel.hidden=hideAudio;
 if(hideAudio)audioPanel.querySelector("#soundOptions").hidden=true;
 ctx.clearRect(0,0,W,H);
 const p=palette((40-(cam+H*.5))/MP);
 const bg=ctx.createLinearGradient(0,0,0,H);
 bg.addColorStop(0,p.bg[0]);bg.addColorStop(1,p.bg[1]);
 ctx.fillStyle=bg;ctx.fillRect(0,0,W,H);
 drawSkyDecor(p,(40-(cam+H*.5))/MP);
 ctx.save();ctx.translate(0,-cam);
 const top=cam-20,bottom=cam+H+20;
 // 地面は見えている画面の下端よりさらに下まで塗る
 ctx.fillStyle="#73583b";ctx.fillRect(0,40,W,Math.max(H+2000,bottom-40+2000));
 
 // 壁の形状はVB版と同じ GetWallInnerX を10pxごとにサンプリング
 ctx.save();ctx.beginPath();ctx.rect(0,top,W,Math.max(0,40-top));ctx.clip();
 for(let y=Math.floor(top/10)*10;y<Math.min(bottom,40);y+=10){
  const l1=edge(y,true),l2=edge(y+10,true),r1=edge(y,false),r2=edge(y+10,false),m=(40-y)/MP;
  const style=palette(m);
  ctx.fillStyle=style.wall;ctx.strokeStyle=style.line;ctx.lineWidth=1.1;
  ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(l1,y);ctx.lineTo(l2,y+10);ctx.lineTo(0,y+10);ctx.closePath();ctx.fill();ctx.stroke();
  ctx.beginPath();ctx.moveTo(r1,y);ctx.lineTo(W,y);ctx.lineTo(W,y+10);ctx.lineTo(r2,y+10);ctx.closePath();ctx.fill();ctx.stroke();
  // 木目を使わず、サイバー回路を含む10種類の模様を高度85mごとに切り替える
  const pattern=m>=500?palette(m).pattern:Math.floor(Math.max(0,m)/85)%10;
  drawWallTexture(pattern,l1,r1,y,style);
  ctx.strokeStyle=style.accent;ctx.lineWidth=1.2;ctx.beginPath();ctx.moveTo(l1,y);ctx.lineTo(l2,y+10);ctx.moveTo(r1,y);ctx.lineTo(r2,y+10);ctx.stroke();
 }
 ctx.restore();
 // 地面の表面を壁の下端に合わせて描画する。
 ctx.fillStyle="#568750";ctx.fillRect(0,40,W,6);
 // 毒沼モードは太陽エリアを登り切った1500mでゴール
 if(state.mode==="poison"){
  const fy=40-POISON_GOAL*MP;
  if(fy>top-40&&fy<bottom+40){ctx.save();ctx.strokeStyle="#ffb525";ctx.lineWidth=9;ctx.shadowColor="#ff5b21";ctx.shadowBlur=18;ctx.beginPath();ctx.moveTo(edge(fy,true),fy);ctx.lineTo(edge(fy,false),fy);ctx.stroke();text("SUN GOAL 1500m",W/2,fy-15,22,"#ffdf68");ctx.restore();}
 }
 // タイムアタックの100mゴールライン
 if(state.mode==="time"){
  const fy=40-100*MP;
  if(fy>top-40&&fy<bottom+40){
   ctx.save();ctx.strokeStyle="#ff3131";ctx.lineWidth=9;ctx.shadowColor="#ff5555";ctx.shadowBlur=16;
   ctx.beginPath();ctx.moveTo(edge(fy,true),fy);ctx.lineTo(edge(fy,false),fy);ctx.stroke();
   text("GOAL 100m",W/2,fy-15,25,"#ff4949");ctx.restore();
  }
 }
 // 毒沼は地面から上へ迫り、現在の位置より下を塗る
 if(state.mode==="poison"){
  const surface=poisonY;
  if(surface<bottom){
   ctx.fillStyle="#50b72dcc";ctx.fillRect(0,Math.max(surface,top),W,bottom-Math.max(surface,top));
   ctx.strokeStyle="#bcff59";ctx.lineWidth=5;ctx.beginPath();
   for(let x=0;x<=W;x+=8){const y=surface+Math.sin(x*.035+state.frame*.09)*5;if(x===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);}ctx.stroke();
  }
 }
 // 地面の上端はすでに描画済み。下端の水平線は描画しない.
 for(const s of spikes){if(s.y>bottom||s.y+s.h<top)continue;
  for(let i=0;i<6;i++){const y=s.y+i*12,midY=y+6;
   // 斜面の壁の境界を各トゲごとに取得して根元を壁に埋め込む
   const rootTop=edge(y,s.left),rootMid=edge(midY,s.left),rootBot=edge(y+10,s.left);
   ctx.beginPath();
   if(s.left){ctx.moveTo(rootTop-3,y);ctx.lineTo(rootMid+20,midY);ctx.lineTo(rootBot-3,y+12);}
   else{ctx.moveTo(rootTop+3,y);ctx.lineTo(rootMid-20,midY);ctx.lineTo(rootBot+3,y+12);}
   ctx.closePath();ctx.fillStyle="#d3e8ee";ctx.fill();ctx.strokeStyle="#456476";ctx.stroke();}
 }
 for(const b of blocks){if(b.y>bottom||b.y+b.h<top)continue;
  ctx.fillStyle="#6e91b4";ctx.fillRect(b.x,b.y,b.w,b.h);ctx.strokeStyle="#e1f5ff";ctx.lineWidth=3;ctx.strokeRect(b.x+2,b.y+2,b.w-4,b.h-4);
  ctx.fillStyle="#a9d8f1";ctx.fillRect(b.x+9,b.y+9,b.w-18,b.h-18);
 }
 for(const b of bananas){if(b.y>bottom||b.y<top)continue;img("banana",b.x-15,b.y-15,30,30);}
 for(const c of crabs){if(c.y>bottom||c.y<top-30)continue;img("crab",c.x-7,c.y-7,c.w+14,c.h+14,c.v<0);
  if(c.warn>0){ctx.strokeStyle=c.warn%10<5?"#ffeb6b":"#ff812e";ctx.lineWidth=3;ctx.beginPath();ctx.arc(c.x+c.w/2,c.y+12,27+(45-c.warn)%12,0,Math.PI*2);ctx.stroke();}
 }
 for(const p of persimmons){ctx.save();ctx.translate(p.x,p.y);ctx.rotate(p.r);ctx.fillStyle="#ec7b2b";ctx.beginPath();ctx.arc(0,0,10,0,Math.PI*2);ctx.fill();ctx.fillStyle="#43884b";ctx.fillRect(-3,-12,6,5);ctx.restore();}
 for(const p of fx){ctx.globalAlpha=clamp(p.life/p.max,0,1);ctx.fillStyle=p.color;ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,Math.PI*2);ctx.fill();}ctx.globalAlpha=1;
 const burning=(sunEntered&&sunRemaining<=0||planetZone&&PLANET_EFFECTS[planetZone]?.kind==="heat"&&heatLeft<=5)&&state.screen==="playing";
 const blackened=state.screen==="dying"&&(["太陽の熱で燃え尽きた！","惑星の高熱で炭になった！"].includes(deathReason));
 if(burning){
  ctx.save();
  for(let i=0;i<9;i++){
   const phase=state.frame*.19+i*1.73;
   const x=player.x+MW/2+Math.sin(phase)*20;
   const y=player.y+MH-6-(i%4)*11-Math.abs(Math.sin(phase*.9))*17;
   const size=7+(i%3)*4;
   ctx.globalAlpha=.65+.25*Math.sin(phase)*Math.sin(phase);
   ctx.fillStyle=i%3===0?"#ffe55c":i%3===1?"#ff9b20":"#f04113";
   ctx.beginPath();ctx.moveTo(x,y-size*2.1);ctx.quadraticCurveTo(x+size,y-size*.4,x+size*.7,y+size);
   ctx.quadraticCurveTo(x,y+size*1.3,x-size*.7,y+size);ctx.quadraticCurveTo(x-size,y-size*.2,x,y-size*2.1);ctx.fill();
  }
  ctx.restore();
 }
 if(blackened||planetFrozen||hurtEyes>0||player.inv===0||Math.floor(player.inv/4)%2===0){
  let key="monkey";if(player.cling===-1)key="monkey_wall_left";else if(player.cling===1)key="monkey_wall_right";
  if(blackened){ctx.save();ctx.filter="brightness(0)";}
  if(state.screen==="dying"){
   // 死亡したサルは仰向けに倒れ、重力で下へ落ちる。
   // 高温による死亡時のみ、同じ落下演出に黒焦げの見た目を追加する。
   const elapsed=(60-deathFrames)/60;
   const angle=-Math.PI/2*Math.min(1,elapsed*5);
   ctx.save();
   ctx.translate(player.x+MW/2,deathFallY+MH/2);
   ctx.rotate(angle);
   img("monkey",-23,-25,46,50,player.face<0);
   if(blackened)ctx.filter="none";
   monkeyEyes("monkey",-23,-25,46,50,player.face<0,blackened);
   if(planetFrozen)img("frozen_ice",-29,-34,58,66);
   ctx.restore();
  }else{
   img(key,player.x-7,player.y-5,46,50,player.cling===0&&player.face<0);
   monkeyEyes(key,player.x-7,player.y-5,46,50,player.cling===0&&player.face<0);
  }
  if(blackened)ctx.restore();
  if(planetFrozen&&!blackened&&state.screen!=="dying"){img("frozen_ice",player.x-13,player.y-14,58,66);}
  if(state.screen!=="dying"&&!blackened&&!planetFrozen&&["silver","gold","rainbow"].includes(skins[state.skin].variant)){
   const gold=skins[state.skin].variant==="gold",rainbow=skins[state.skin].variant==="rainbow",cx=player.x+16,cy=player.y+19;
   ctx.save();ctx.globalCompositeOperation="screen";
   ctx.shadowColor=rainbow?`hsl(${(state.frame*4)%360} 100% 65%)`:gold?"#ffdb49":"#c9efff";ctx.shadowBlur=rainbow?28:gold?22:18;
   ctx.strokeStyle=rainbow?`hsl(${(state.frame*4)%360} 100% 70%)`:gold?"#ffd85b":"#dff7ff";ctx.lineWidth=1.8;
   ctx.beginPath();ctx.ellipse(cx,cy,24,29,0,0,Math.PI*2);ctx.stroke();
   for(let i=0;i<4;i++){const a=state.frame*.055+i*Math.PI/2;const x=cx+Math.cos(a)*25,y=cy+Math.sin(a)*30;
    ctx.fillStyle=rainbow?`hsl(${(state.frame*4+i*90)%360} 100% 75%)`:i%2?"#ffffff":gold?"#ffe78c":"#b9f3ff";
    ctx.beginPath();ctx.moveTo(x-4,y);ctx.lineTo(x,y-4);ctx.lineTo(x+4,y);ctx.lineTo(x,y+4);ctx.closePath();ctx.fill();}
   ctx.restore();
  }

 }
 ctx.restore();
 ctx.fillStyle="#172838dc";ctx.beginPath();ctx.roundRect(98,12,215,79,12);ctx.fill();
 text("❤️".repeat(Math.max(0,player.hp))+"♡".repeat(Math.max(0,maxHP()-player.hp)),110,40,21,"#ff8b98","left");
 text("🍌 "+(bananaCount%bananaThreshold())+"/"+bananaThreshold()+"  回復ストック "+healStock,109,69,14,"#ffe56a","left");
 ctx.fillStyle="#142436c9";ctx.beginPath();ctx.roundRect(368,10,182,100,12);ctx.fill();
 text(({normal:"ノーマルモード",hard:"ハードモード",time:"タイムアタック",poison:"毒沼モード"})[state.mode]||state.mode,540,33,16,"#e9faff","right");
 text(highest+"m",540,73,34,"#ffffff","right");
 text(state.mode==="time"?"TIME "+timeLabel(runSeconds):"BEST "+(state.bests[state.mode]??state.best)+"m",540,98,13,"#b6f2ff","right");
 if(planetZone&&PLANET_EFFECTS[planetZone]){
  const rule=PLANET_EFFECTS[planetZone];
  ctx.fillStyle="#102339d9";ctx.fillRect(120,92,320,33);
  text(rule.kind==="heat"?`${planetZone} 高温 残り ${Math.ceil(heatLeft)}秒`:planetFrozen?`❄ 凍結！ ジャンプあと${5-thawJumps}回`:`${planetZone} 凍結まで ${Math.max(0,Math.ceil((600-planetTicks)/60))}秒`,W/2,115,18,rule.kind==="heat"?"#ffad72":"#b9f2ff");
 }
 if(godMode||flightMode){
  ctx.fillStyle="#18223de8";ctx.fillRect(160,95,240,28);
  text((godMode?"無敵 ON  ":"")+(flightMode?(solidFlight?"壁あり飛行 ON":"自由飛行 ON"):""),W/2,115,16,"#f9e56e");
 }
 drawSunCountdown();
 if(!godMode&&planetZone&&PLANET_EFFECTS[planetZone]?.kind==="heat"&&(state.screen==="playing"||state.screen==="dying")){
  const urgent=heatLeft<=10;
  ctx.save();
  if(urgent){const pulse=.12+(.5+.5*Math.sin(state.frame*.25))*.07;ctx.fillStyle=`rgba(220,20,25,${pulse})`;ctx.fillRect(0,0,W,H);}
  const bw=urgent?154:182,bh=urgent?91:87;
  ctx.fillStyle=urgent?"#26070bbb":"#06101fe5";
  ctx.beginPath();ctx.roundRect(W/2-bw/2,12,bw,bh,12);ctx.fill();
  if(!urgent){ctx.textAlign="center";ctx.font="bold 15px sans-serif";ctx.fillStyle="#e5ffe7";ctx.fillText(planetZone+" 高温 残り時間",W/2,34);}
  digitalTimer(heatLeft,W/2,urgent?22:42,urgent?72:49,urgent);
  ctx.restore();
 }
 if(state.noticeTime>0)text(state.notice,W/2,150,20,"#ffdf65");
 if(state.screen==="dying")drawDeathSplash();
 if(state.screen!=="playing"&&state.screen!=="dying")overlay();
}
function altitudeRank(m){
 if(m>=500)return "S";
 if(m>=400)return "A";
 if(m>=300)return "B";
 if(m>=200)return "C";
 if(m>=100)return "D";
 return "E";
}
// 死亡後1秒間、参考画像の雰囲気でゲーム画面に重ねる演出。
function drawDeathSplash(){
 ctx.save();
 ctx.fillStyle="rgba(8,18,35,.30)";ctx.fillRect(0,0,W,H);
 ctx.textAlign="center";ctx.textBaseline="middle";ctx.lineJoin="round";
 ctx.font='1000 76px "Arial Black",sans-serif';ctx.lineWidth=12;ctx.strokeStyle="#081527";
 ctx.strokeText("GAME OVER",W/2,H*.30,530);ctx.fillStyle="#e5f6ff";ctx.fillText("GAME OVER",W/2,H*.30,530);
 const cx=player.x+16,cy=player.y+20-cam;
 ctx.translate(cx,cy);ctx.rotate(-.15);
 ctx.shadowColor="transparent";ctx.shadowBlur=0;
 ctx.lineWidth=7;ctx.strokeStyle="#e41e37";
 ctx.beginPath();ctx.moveTo(-18,-18);ctx.lineTo(18,18);ctx.moveTo(18,-18);ctx.lineTo(-18,18);ctx.stroke();
 ctx.restore();
}
// ホームページのURLを後から設定してください（例: "https://example.com/"）
const HOME_PAGE_URL = "";
function returnToWebsite(){
 if(HOME_PAGE_URL.trim()){
  window.location.href = HOME_PAGE_URL.trim();
 }else{
  state.notice = "ホームページのURLはまだ設定されていません";
  state.noticeTime = 210;
 }
}
function overlay(){
 ctx.fillStyle="#0c1924c9";ctx.fillRect(0,0,W,H);
 if(state.screen==="home"){
  // 参考画像の青い空・金網・大きなタイトルを使ったトップ画面
  drawHomeBackdrop();
  ctx.save();ctx.textAlign="center";ctx.textBaseline="middle";
  ctx.font='1000 65px "Yu Gothic",Meiryo,sans-serif';ctx.letterSpacing="1px";
  ctx.lineJoin="round";ctx.lineWidth=15;ctx.strokeStyle="#ffffff";ctx.strokeText("さるかに合戦！",W/2+10,260,510);
  ctx.lineWidth=10;ctx.strokeStyle="#121725";ctx.strokeText("さるかに合戦！",W/2+10,260,510);
  const tg=ctx.createLinearGradient(0,208,0,305);tg.addColorStop(0,"#ffffff");tg.addColorStop(.55,"#b9edff");tg.addColorStop(1,"#3c9fe5");
  ctx.fillStyle=tg;ctx.fillText("さるかに合戦！",W/2+10,260,510);
  ctx.restore();
  outlinedText("MONKEY CLIMBER",W/2+18,330,27,"#ffffff","#153750",5);
  drawHomeMonkey();
  menuAction(725,"▶  スタート",homeStart,false,true,84,"#ffe759");
  menuMiniAction(38,862,146,"？ ヘルプ",()=>state.screen="help",false);
  menuMiniAction(208,862,146,"サルのスキン",()=>state.screen="skins",false);
  menuMiniAction(378,862,146,"★ 称号",()=>state.screen="achievements",false);
  menuMiniAction(317,936,207,"⌂ ホームページへ",returnToWebsite,false);
 }else if(state.screen==="tutorial"){
  drawTutorialScreen();
 }else if(state.screen==="title"){
  drawMenuBackdrop();
  menuPanel("モード選択",128,782);
  menuInfo("どこまで登れるか挑戦しよう！",225);
  modeTile(260,"ノーマルモード","最高 "+state.bests.normal+"m",()=>start("normal"),"blue");
  modeTile(393,state.unlocked?"ハードモード":"ハードモード 🔒","最高 "+state.bests.hard+"m  /  ノーマル500mで解放",()=>start("hard"),"red",!state.unlocked);
  menuInfo("タイムアタックに挑戦しよう！",556);
  modeTile(584,state.bests.normal>=200?"⏱ タイムアタック":"⏱ タイムアタック 🔒",state.bests.normal>=200?(state.bestTime?"最速 "+timeLabel(state.bestTime):"100mゴールを目指そう"):"ノーマル200mで解放",()=>start("time"),"green",state.bests.normal<200);
  modeTile(716,state.bests.normal>=400?"☠ 毒沼チャレンジ":"☠ 毒沼チャレンジ 🔒",state.bests.normal>=400?"最高 "+state.bests.poison+"m":"ノーマル400mで解放",()=>start("poison"),"purple",state.bests.normal<400);
  menuAction(931,"⌂ トップにもどる",()=>state.screen="home",false,false,62);
 }else if(state.screen==="help"){
  drawMenuBackdrop();menuPanel("遊び方",135,760);
  menuInfo("SPACE / ↑ / JUMP：ジャンプ・壁キック",278);
  menuInfo("ESC：一時停止   I：無敵モード",352);
  menuInfo("F：自由飛行   G：壁あり飛行",426);
  menuInfo("飛行中 WASD / 矢印キーで移動",500);
  menuInfo("飛行中 Shift 長押しで5倍速",574);
  menuInfo("凍結したらジャンプを5回押して脱出！",648);
  menuAction(780,"トップにもどる",()=>state.screen="home",false,false);
 }else if(state.screen==="skins"){
  menuPanel("サルのスキン",72,897);
  menuInfo("未解放のスキンも獲得条件を確認できるよ",183);
  skins.forEach((sk,i)=>{
   const y=224+i*70,enabled=i===0||state.skins.has(sk.unlock),selected=state.skin===i;
   const condition=i===0?"初期から使用可能":(sk.unlock.startsWith("normal")?"ノーマル "+sk.unlock.slice(6)+"m 到達":"ハード "+sk.unlock.slice(4)+"m 到達");
   menuListItem(56,y,448,59,enabled?(selected?"✓ ":"")+sk.name:"？？？","解放条件："+condition,enabled,selected,()=>{state.skin=i;saveProgress();});
  });
  menuInfo("能力："+abilities[state.skin],756);
  menuAction(821,"トップにもどる",()=>state.screen="home",false,false);
 }else if(state.screen==="achievements"){
  menuPanel("称号一覧",48,958);
  menuInfo("獲得済み "+state.achievements.size+" / "+achievements.length,160);
  menuInfo("未獲得でも獲得条件を表示",186);
  const perPage=10,totalPages=Math.ceil(achievements.length/perPage);
  state.achievementPage=clamp(state.achievementPage,0,totalPages-1);
  achievements.slice(state.achievementPage*perPage,(state.achievementPage+1)*perPage).forEach((a,i)=>{
   const y=211+i*64,got=state.achievements.has(a.id);
   menuListItem(42,y,476,57,got?a.name:"？？？","獲得条件："+a.desc,got,false,null);
  });
  menuInfo(`${state.achievementPage+1} / ${totalPages} ページ`,879);
  menuMiniAction(43,901,225,"◀ 前のページ",()=>state.achievementPage--,state.achievementPage===0);
  menuMiniAction(292,901,225,"次のページ ▶",()=>state.achievementPage++,state.achievementPage>=totalPages-1);
  menuAction(967,"トップにもどる",()=>state.screen="home",false,false,52);
 }else if(state.screen==="paused"){
  // 操作中の一時停止は、ゲーム画面を見せたまま簡潔な3ボタン式にする。
  ctx.save();ctx.fillStyle="#07182a66";ctx.fillRect(0,0,W,H);
  ctx.shadowColor="#0008";ctx.shadowBlur=14;ctx.fillStyle="#f5faefee";
  ctx.beginPath();ctx.roundRect(16,24,528,80,14);ctx.fill();
  ctx.shadowColor="transparent";ctx.lineWidth=4;ctx.strokeStyle="#c4c8ac";ctx.stroke();
  ctx.restore();
  ctx.save();ctx.font='900 42px "Yu Gothic",Meiryo,sans-serif';ctx.textAlign="center";ctx.textBaseline="middle";
  ctx.lineWidth=7;ctx.strokeStyle="#41290e";ctx.strokeText("ポーズ",W/2,64);
  ctx.fillStyle="#ffd33d";ctx.fillText("ポーズ",W/2,64);ctx.restore();
  pauseAction(555,"▶  ゲームにもどる",()=>state.screen="playing",true);
  pauseAction(662,"↻  リスタートする",()=>start(state.mode),false);
  pauseAction(769,"☰  モードにもどる",()=>{saveProgress();state.screen="title";},false);
 }else if(state.screen==="clear"){
  menuPanel("ステージクリア！",220,660);
  text(state.mode==="poison"?"毒沼から脱出成功！":"100m GOAL!",W/2,401,28,"#503119");
  text(state.mode==="poison"?"1500m到達  "+timeLabel(finishSeconds):"クリアタイム  "+timeLabel(finishSeconds),W/2,481,27,"#c34f9b");
  menuInfo(state.mode==="poison"?"太陽ステージ突破！":"自己ベスト  "+timeLabel(state.bestTime||finishSeconds),541);
  menuAction(616,"もう一度挑戦",()=>start(state.mode));
  menuAction(715,"モード選択にもどる",()=>{saveProgress();state.screen="title";},false,false);
 }else if(state.screen==="over"){
  // 参考画像のように文字を大きく、行ごとに分離した横長リザルトカード
  const rank=altitudeRank(highest);
  const modeName=({normal:"ノーマルモード",hard:"ハードモード",time:"タイムアタック",poison:"毒沼モード"})[state.mode];
  ctx.save();ctx.fillStyle="#06182983";ctx.fillRect(0,0,W,H);
  const px=18,py=198,pw=524,ph=400;
  ctx.shadowColor="#0009";ctx.shadowBlur=16;ctx.shadowOffsetY=7;
  ctx.fillStyle="#f2f7ee";ctx.beginPath();ctx.roundRect(px,py,pw,ph,20);ctx.fill();
  ctx.shadowColor="transparent";ctx.lineWidth=4;ctx.strokeStyle="#a6b2a3";ctx.stroke();
  ctx.fillStyle="#ffce47";ctx.beginPath();ctx.roundRect(157,py-35,246,68,14);ctx.fill();
  ctx.lineWidth=4;ctx.strokeStyle="#694728";ctx.stroke();
  function resultText(label,x,y,size,fill,stroke="#241c18",sw=5){
   ctx.save();ctx.textAlign="center";ctx.textBaseline="middle";
   ctx.font=`900 ${size}px "Yu Gothic",Meiryo,"Arial Black",sans-serif`;
   ctx.lineJoin="round";ctx.lineWidth=sw;ctx.strokeStyle=stroke;ctx.strokeText(label,x,y);
   ctx.fillStyle=fill;ctx.fillText(label,x,y);ctx.restore();
  }
  resultText("結果",W/2,py-1,43,"#ffce37","#57300f",7);
  resultText(modeName,W/2,py+65,24,"#f7fcff","#18324a",6);
  ctx.fillStyle="#bfc9c7";ctx.beginPath();ctx.roundRect(px+20,py+103,pw-40,177,12);ctx.fill();
  ctx.fillStyle="#d9e0dc";ctx.fillRect(px+20,py+188,pw-40,2);
  resultText("ランク",px+85,py+141,23,"#ffffff","#24394a",5);
  resultText(rank,px+179,py+145,64,rank==="S"?"#ffe354":"#f65e8d","#202431",7);
  resultText(Math.floor(highest)+"m",px+355,py+146,49,"#ffffff","#111b28",7);
  resultText("到達高度",px+354,py+107,17,"#ffffff","#344b59",4);
  resultText("ベスト",px+82,py+231,21,"#ffffff","#344b59",5);
  resultText(String(state.bests[state.mode]??state.best)+"m",px+352,py+231,34,"#ffffff","#152638",6);
  resultText("GAME OVER",W/2,py+326,34,"#f15e82","#1f2833",6);
  ctx.restore();
  pauseAction(653,"↻  リスタートする",()=>start(state.mode),true);
  pauseAction(763,"☰  モードにもどる",()=>{saveProgress();state.screen="title";},false);

 }
}
// 参考画像を元にしたオリジナルの背景・金網・キャラクターシルエット
function drawMenuBackdrop(){
 const bg=ctx.createLinearGradient(0,0,0,H);bg.addColorStop(0,"#1666ed");bg.addColorStop(.55,"#65b9ff");bg.addColorStop(1,"#d0f6ff");
 ctx.fillStyle=bg;ctx.fillRect(0,0,W,H);
 ctx.save();ctx.globalAlpha=.13;
 for(let i=0;i<23;i++){ctx.strokeStyle=i%2?"#ffffff":"#0e49b7";ctx.lineWidth=8+i%4;
 ctx.beginPath();ctx.moveTo(-100,i*61-140);ctx.bezierCurveTo(200,i*45-100,310,i*58-20,700,i*43-80);ctx.stroke();}
 ctx.restore();
 ctx.fillStyle="#ffffff23";ctx.beginPath();ctx.moveTo(0,850);ctx.lineTo(180,910);ctx.lineTo(290,860);ctx.lineTo(560,960);ctx.lineTo(560,H);ctx.lineTo(0,H);ctx.fill();
}
// タイトル：ゲーム内と同じ青空・山並み・雲・左右の壁をモチーフにする
function drawHomeBackdrop(){
 // ノーマル0m付近と同じ色・雲・壁模様を使ったタイトル背景。
 const p=palette(0),bg=ctx.createLinearGradient(0,0,0,H);
 bg.addColorStop(0,p.bg[0]);bg.addColorStop(1,p.bg[1]);ctx.fillStyle=bg;ctx.fillRect(0,0,W,H);
 drawSkyDecor(p,0);
 ctx.save();
 for(const [x,w] of [[0,105],[455,105]]){
  ctx.fillStyle=p.wall||"#8d8b76";ctx.fillRect(x,0,w,H);
  ctx.beginPath();ctx.rect(x,0,w,H);ctx.clip();
  // タイトルの壁には金網・格子模様を描かない。
  ctx.restore();ctx.save();ctx.fillStyle="#d6e6e8";ctx.fillRect(x===0?x+w-7:x,0,7,H);
 }
 ctx.restore();
}
function drawHomeMonkey(){
 ctx.save();ctx.translate(282,515);ctx.rotate(-.16);
 ctx.shadowColor="#173a6888";ctx.shadowBlur=18;ctx.shadowOffsetY=10;
 const monkey=images["monkey"];
 if(monkey?.complete&&monkey.naturalWidth){ctx.drawImage(monkey,-92,-116,184,232);}else{ctx.fillStyle="#8e5538";ctx.beginPath();ctx.ellipse(0,0,58,80,0,0,Math.PI*2);ctx.fill();ctx.beginPath();ctx.arc(0,-70,54,0,Math.PI*2);ctx.fill();}
 ctx.restore();
}
function drawTutorialScreen(){
 drawMenuBackdrop();
 // 説明を一枚のカードにまとめ、行間を広めに取る
 ctx.save();ctx.shadowColor="#0005";ctx.shadowBlur=14;ctx.fillStyle="#f8fbef";ctx.beginPath();ctx.roundRect(20,70,520,820,18);ctx.fill();ctx.shadowBlur=0;ctx.strokeStyle="#cbd6b7";ctx.lineWidth=5;ctx.stroke();ctx.restore();
 ctx.save();ctx.font='900 40px "Yu Gothic",Meiryo,sans-serif';ctx.textAlign="center";ctx.lineWidth=6;ctx.strokeStyle="#633915";ctx.strokeText("遊び方",W/2,134);ctx.fillStyle="#ffbf31";ctx.fillText("遊び方",W/2,134);ctx.restore();
 ctx.fillStyle="#e5e9d9";ctx.fillRect(44,170,472,3);
 ctx.save();ctx.textAlign="center";ctx.font='bold 21px "Yu Gothic",Meiryo,sans-serif';ctx.fillStyle="#5a3d20";ctx.fillText("壁を蹴って、どこまで登れるか挑戦しよう！",W/2,210);ctx.restore();
 const lines=["● SPACE / ↑ / JUMP：ジャンプ・壁キック","● 空中でもう一度押すと2段ジャンプ","● 壁に近づくとつかまることができる","● トゲやカニ、柿に当たるとダメージ","● 凍ったらジャンプ5回で脱出！","● ESC：ポーズして休憩できる"];
 ctx.save();ctx.restore();lines.forEach((line,i)=>{ctx.save();ctx.textAlign="left";ctx.textBaseline="middle";ctx.font='bold 19px "Yu Gothic",Meiryo,sans-serif';ctx.fillStyle="#25313e";ctx.fillText(line,48,261+i*38,472);ctx.restore();});
 // チュートリアル用のゲーム画面イメージ
 ctx.save();ctx.beginPath();ctx.roundRect(43,500,474,300,17);ctx.clip();const bg=ctx.createLinearGradient(0,500,0,800);bg.addColorStop(0,"#1596ef");bg.addColorStop(1,"#b2eafa");ctx.fillStyle=bg;ctx.fillRect(43,500,474,300);
 ctx.fillStyle="#667e99";ctx.fillRect(43,500,64,300);ctx.fillRect(453,500,64,300);ctx.strokeStyle="#304f78";ctx.lineWidth=4;for(let y=490;y<820;y+=26){ctx.beginPath();ctx.moveTo(43,y);ctx.lineTo(107,y+52);ctx.moveTo(107,y);ctx.lineTo(43,y+52);ctx.moveTo(453,y);ctx.lineTo(517,y+52);ctx.moveTo(517,y);ctx.lineTo(453,y+52);ctx.stroke();}
 ctx.fillStyle="#f5f5f5";for(let i=0;i<5;i++){ctx.beginPath();ctx.moveTo(453,570+i*22);ctx.lineTo(426,581+i*22);ctx.lineTo(453,592+i*22);ctx.fill();}
 const monkey=images["monkey"+(skins[state.skin].variant?"_"+skins[state.skin].variant:"")];if(monkey?.complete&&monkey.naturalWidth)ctx.drawImage(monkey,242,600,77,91);
 ctx.fillStyle="#ffb33e";ctx.font='bold 19px "Yu Gothic",Meiryo,sans-serif';ctx.textAlign="center";ctx.fillText("2段ジャンプ！",226,582);ctx.fillStyle="#eafaff";ctx.fillText("トゲに注意！",373,737);
 ctx.restore();ctx.strokeStyle="#243a4e";ctx.lineWidth=5;ctx.beginPath();ctx.roundRect(43,500,474,300,17);ctx.stroke();
 menuAction(915,"▶  スタート",completeTutorial,false,true,76);
}
function modeTile(y,title,record,fn,tone,disabled=false){
 const x=84,w=392,h=108;
 const colors={blue:["#9ee8ff","#4caff5","#1b6cbd"],red:["#ffa9a1","#f65a52","#c32d32"],green:["#bcff8d","#70d94c","#2d9b30"],purple:["#dcb6ff","#a779ef","#6346ae"]};
 const c=colors[tone]||colors.blue;
 ctx.save();ctx.fillStyle="#a8a99b";ctx.beginPath();ctx.roundRect(x-14,y-9,w+28,h+20,17);ctx.fill();
 ctx.shadowColor="#0007";ctx.shadowBlur=7;ctx.shadowOffsetY=5;
 ctx.fillStyle="#553a26";ctx.beginPath();ctx.roundRect(x,y,w,76,14);ctx.fill();
 const g=ctx.createLinearGradient(0,y,0,y+72);g.addColorStop(0,disabled?"#b5b9bc":c[0]);g.addColorStop(.3,disabled?"#a5a9ac":c[1]);g.addColorStop(1,disabled?"#797f86":c[2]);
 ctx.fillStyle=g;ctx.beginPath();ctx.roundRect(x+5,y+5,w-10,65,10);ctx.fill();
 ctx.shadowColor="transparent";ctx.lineWidth=3;ctx.strokeStyle="#5e4434";ctx.stroke();
 outlinedText(title,W/2,y+37,30,"#ffffff","#523828",6,w-24);
 ctx.fillStyle="#f9f9f4";ctx.beginPath();ctx.roundRect(x+160,y+82,w-174,22,7);ctx.fill();
 ctx.restore();outlinedText(record,x+270,y+93,18,"#ffffff","#293849",3,w-185);
 buttons.push({x,y,w,h,fn,disabled});
}
let buttons=[];
// ポーズ画面と同じ白・金・ピンクのリザルト風デザインを全メニューに使用
function outlinedText(label,x,y,size,fill="#ffffff",stroke="#273647",width=4,maxWidth=510){
 ctx.save();ctx.textAlign="center";ctx.textBaseline="middle";
 ctx.font=`900 ${size}px "Yu Gothic",Meiryo,"Arial Black",sans-serif`;
 ctx.lineJoin="round";ctx.lineWidth=width;ctx.strokeStyle=stroke;
 ctx.strokeText(String(label),x,y,maxWidth);ctx.fillStyle=fill;
 ctx.fillText(String(label),x,y,maxWidth);ctx.restore();
}
function menuPanel(title,y,h){
 ctx.save();ctx.shadowColor="#0009";ctx.shadowBlur=22;ctx.shadowOffsetY=8;
 const g=ctx.createLinearGradient(0,y,0,y+h);g.addColorStop(0,"#ffffff");g.addColorStop(1,"#dce5ed");
 ctx.fillStyle=g;ctx.beginPath();ctx.roundRect(20,y,520,h,21);ctx.fill();
 ctx.shadowColor="transparent";ctx.lineWidth=5;ctx.strokeStyle="#98774e";ctx.stroke();
 ctx.fillStyle="#f8d15b";ctx.beginPath();ctx.roundRect(105,y-31,350,68,15);ctx.fill();
 ctx.strokeStyle="#684725";ctx.lineWidth=4;ctx.stroke();
 outlinedText(title,W/2,y+14,36,"#ffcc32","#4b2d16",6);ctx.restore();
}
function menuInfo(label,y){outlinedText(label,W/2,y,19,"#ffffff","#293f50",4);}
function menuAction(y,label,fn,disabled=false,yellow=true,h=72,accent=null){
 const x=73,w=414;ctx.save();ctx.shadowColor="#0008";ctx.shadowBlur=7;ctx.shadowOffsetY=5;
 ctx.fillStyle="#60442c";ctx.beginPath();ctx.roundRect(x-4,y-4,w+8,h+8,14);ctx.fill();
 const g=ctx.createLinearGradient(0,y,0,y+h);
 if(disabled){g.addColorStop(0,"#b6bcc4");g.addColorStop(1,"#78838e");}
 else if(yellow){g.addColorStop(0,"#fff7a6");g.addColorStop(.55,accent||"#ffe45a");g.addColorStop(1,"#e8a72c");}
 else{g.addColorStop(0,"#ffffff");g.addColorStop(1,"#d7e1eb");}
 ctx.fillStyle=g;ctx.beginPath();ctx.roundRect(x,y,w,h,12);ctx.fill();
 ctx.shadowColor="transparent";ctx.strokeStyle=disabled?"#79828a":yellow?"#c18b35":"#aab8c5";ctx.lineWidth=3;ctx.stroke();
 ctx.font='900 23px "Yu Gothic",Meiryo,sans-serif';ctx.letterSpacing="2px";ctx.textAlign="center";ctx.textBaseline="middle";
 ctx.restore();outlinedText(label,W/2,y+h/2,28,disabled?"#d7dce0":"#ffffff","#573b27",5,w-20);
 buttons.push({x,y,w,h,fn,disabled});
}
function menuListItem(x,y,w,h,title,desc,enabled,selected,fn){
 ctx.save();const g=ctx.createLinearGradient(0,y,0,y+h);
 if(selected){g.addColorStop(0,"#fff7ad");g.addColorStop(1,"#eec45e");}
 else if(enabled){g.addColorStop(0,"#ffffff");g.addColorStop(1,"#e2edf6");}
 else{g.addColorStop(0,"#e0e2e5");g.addColorStop(1,"#bfc7ce");}
 ctx.fillStyle=g;ctx.beginPath();ctx.roundRect(x,y,w,h,10);ctx.fill();
 ctx.lineWidth=2;ctx.strokeStyle=selected?"#bd8c38":"#aab7c2";ctx.stroke();
 ctx.restore();outlinedText(title,x+w/2,y+23,21,enabled?"#ffffff":"#eef0f4",enabled?"#553921":"#6a7786",4,w-18);outlinedText(desc,x+w/2,y+45,15,"#ffffff","#3b4d5e",3,w-16);
 if(fn)buttons.push({x,y,w,h,fn,disabled:!enabled});
}
function menuMiniAction(x,y,w,label,fn,disabled){
 ctx.save();const g=ctx.createLinearGradient(0,y,0,y+49);
 g.addColorStop(0,disabled?"#b6bdc5":"#fff5a0");g.addColorStop(1,disabled?"#858d97":"#e8b23c");
 ctx.fillStyle=g;ctx.beginPath();ctx.roundRect(x,y,w,49,10);ctx.fill();
 ctx.strokeStyle="#977342";ctx.lineWidth=3;ctx.stroke();
 ctx.restore();outlinedText(label,x+w/2,y+24,20,disabled?"#e3e5e9":"#ffffff","#533c29",4,w-10);
 buttons.push({x,y,w,h:49,fn,disabled});
}
function pauseAction(y,label,fn,yellow){
 const x=82,w=396,h=79;
 ctx.save();ctx.shadowColor="#0009";ctx.shadowBlur=9;ctx.shadowOffsetY=6;
 ctx.fillStyle="#513d2a";ctx.beginPath();ctx.roundRect(x-4,y-4,w+8,h+8,16);ctx.fill();
 const grad=ctx.createLinearGradient(0,y,0,y+h);
 if(yellow){grad.addColorStop(0,"#fff79d");grad.addColorStop(.5,"#ffe04c");grad.addColorStop(1,"#f4a929");}
 else{grad.addColorStop(0,"#ffffff");grad.addColorStop(1,"#d8e2eb");}
 ctx.fillStyle=grad;ctx.beginPath();ctx.roundRect(x,y,w,h,12);ctx.fill();
 ctx.shadowColor="transparent";ctx.lineWidth=3;ctx.strokeStyle=yellow?"#c38725":"#a6b6c4";ctx.stroke();
 ctx.restore();outlinedText(label,W/2,y+h/2,29,"#ffffff","#5c3b23",5,w-20);
 buttons.push({x,y,w,h,fn,disabled:false});
}
function smallButton(x,y,w,label,fn,disabled=false){
 const h=52;ctx.fillStyle=disabled?"#465462":"#f8cf62";ctx.beginPath();ctx.roundRect(x,y,w,h,10);ctx.fill();
 ctx.save();ctx.fillStyle=disabled?"#d2d9e0":"#19222c";ctx.font="bold 18px sans-serif";ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillText(label,x+w/2,y+h/2);ctx.restore();
 buttons.push({x,y,w,h,fn,disabled});
}
function button(y,label,fn,disabled=false){
 const x=95,w=370,h=57;
 ctx.fillStyle=disabled?"#465462":"#f8cf62";
 ctx.beginPath();ctx.roundRect(x,y,w,h,12);ctx.fill();
 ctx.strokeStyle=disabled?"#83919e":"#fff0aa";ctx.lineWidth=disabled?1:2;ctx.stroke();
 ctx.save();ctx.textAlign="center";ctx.textBaseline="middle";
 ctx.font=`bold ${disabled?17:23}px "Yu Gothic", "Meiryo", sans-serif`;
 ctx.fillStyle=disabled?"#e1e6ed":"#19222c";
 ctx.fillText(label,W/2,y+h/2+1);ctx.restore();
 buttons.push({x,y,w,h,fn,disabled});
}
function clickAt(e){
 const rect=canvas.getBoundingClientRect(),x=(e.clientX-rect.left)*W/rect.width,y=(e.clientY-rect.top)*H/rect.height;
 if(state.screen!=="playing"){const b=buttons.find(b=>x>=b.x&&x<=b.x+b.w&&y>=b.y&&y<=b.y+b.h);if(b&&!b.disabled){b.fn();return;}}
}
function pause(){if(state.screen==="playing")state.screen="paused";else if(state.screen==="paused")state.screen="playing";}
canvas.addEventListener("pointerdown",e=>{e.preventDefault();canvas.focus();clickAt(e);});
const jumpBtn=document.querySelector("#jumpBtn");
jumpBtn.addEventListener("pointerdown",e=>{
 if(!e.isPrimary||e.button!==0)return;
 e.preventDefault();
 if(state.screen==="playing"&&(!flightMode||planetFrozen))jump();
});
// キーボード等によるボタンの起動のみ許可し、ポインターの二重入力を防止。
jumpBtn.addEventListener("click",e=>{if(e.detail===0&&state.screen==="playing"&&(!flightMode||planetFrozen))jump();});
document.querySelector("#pauseBtn").addEventListener("click",pause);
let held=false;
window.addEventListener("keydown",e=>{
 if(["Space","ArrowUp","ArrowDown","ArrowLeft","ArrowRight"].includes(e.code))e.preventDefault();
 if(e.code==="Escape"){if(!e.repeat)pause();return;}
 // 凍結中は飛行モード・通常ジャンプのキー状態より優先し、押下1回につき1カウント。
 if(planetFrozen&&state.screen==="playing"&&(e.code==="Space"||e.code==="ArrowUp")){
  if(!e.repeat)jump();
  return;
 }
 if(e.code==="KeyI"&&!e.repeat&&state.screen==="playing"){
  godMode=!godMode;if(godMode){planetFrozen=false;thawJumps=0;planetTicks=0;heatLeft=PLANET_EFFECTS[planetZone]?.limit||0;sunRemaining=SUN_LIMIT;sunBurnTicks=0;}state.notice=godMode?"無敵モード ON（Iで解除）":"無敵モード OFF";state.noticeTime=130;return;
 }
 if(e.code==="KeyF"&&!e.repeat&&state.screen==="playing"){toggleFlight(false);return;}
 if(e.code==="KeyG"&&!e.repeat&&state.screen==="playing"){toggleFlight(true);return;}
 if(["KeyW","KeyA","KeyS","KeyD","ArrowUp","ArrowDown","ArrowLeft","ArrowRight","ShiftLeft","ShiftRight"].includes(e.code))movementKeys.add(e.code);
 if(e.code==="Space"){
  if(!e.repeat){
   held=true;
   if(!flightMode&&state.screen!=="skins")jump();
  }
  return;
 }
 if(e.code==="ArrowUp"&&!flightMode&&!e.repeat){held=true;if(state.screen!=="skins")jump();}
});
window.addEventListener("keyup",e=>{
 movementKeys.delete(e.code);
 if(e.code==="Space"||e.code==="ArrowUp")held=false;
});
window.addEventListener("beforeunload",saveProgress);
window.addEventListener("blur",()=>{held=false;movementKeys.clear();if(state.screen==="playing")state.screen="paused";});
let last=0,acc=0;
function loop(t){
 const dt=Math.min(100,t-last||16.67);last=t;acc+=dt;
 let count=0;while(acc>=1000/60&&count++<6){acc-=1000/60;
  if(state.screen==="dying"){
   // 演出中もサルだけは落下する（ほかの物理処理は停止）。
   deathFallV=Math.min(deathFallV+0.42,14);
   deathFallY+=deathFallV;
   deathFrames--;
   if(deathFrames<=0){state.screen="over";state.notice=deathReason;}
  }
  if(state.screen==="playing"){
   // 1シミュレーション刻み = 1/60秒。ポーズ中は進まない。
   runSeconds+=1/60;
   planetTick();
   if(state.screen!=="playing")continue;
   const altitude=(40-player.y)/MP;
   const insideSun=altitude>=SUN_START&&altitude<SUN_END;
   if(insideSun&&!sunEntered){sunEntered=true;sunRemaining=SUN_LIMIT;sunBurnTicks=0;state.notice="太陽エリア！ 30秒以内に脱出せよ！";state.noticeTime=150;}
   if(!insideSun&&sunEntered){
    sunEntered=false;sunRemaining=SUN_LIMIT;sunBurnTicks=0;
    if(altitude>=SUN_END){state.notice="太陽エリア脱出成功！ 制限時間解除";state.noticeTime=140;}
   }
   if(sunEntered&&godMode){sunRemaining=SUN_LIMIT;sunBurnTicks=0;}
   if(sunEntered&&!godMode){
    sunRemaining=Math.max(0,sunRemaining-1/60);
    // 30秒経過後は毎秒、回復ストックを優先して1個消費し、ストックがなければハートを1個失う。
    if(sunRemaining<=0){
     sunBurnTicks++;
     if(sunBurnTicks>=60){
      sunBurnTicks-=60;
      if(healStock>0){
       healStock--;
      }else{
       player.hp=Math.max(0,player.hp-1);hurtEyes=55;
      }
      burst(player.x+MW/2,player.y+MH/2,"#ff8a19",18,4);
      if(player.hp<=0)beginDeath("太陽の熱で燃え尽きた！");
     }
    }
   }
   if(state.screen==="playing"){
    state.acc+=state.mode==="hard"?1.8:.9;
    while(state.acc>=1&&state.screen==="playing"){update();state.acc--;}
   }
  }
 }
 syncMusic();buttons=[];render();requestAnimationFrame(loop);
}
reset();requestAnimationFrame(loop);
})();
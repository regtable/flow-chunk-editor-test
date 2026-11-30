// Deterministic simulation, independent of renderer. Metres and seconds, Y up.
export const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
export const smooth=t=>{t=clamp(t);return t*t*(3-2*t);};
export const mix=(a,b,t)=>a+(b-a)*t;
export function rng(seed=7319){let x=seed>>>0;return ()=>{x=(1664525*x+1013904223)>>>0;return x/4294967296;};}
export const DEFAULT_ROOFS=[
 {id:'hotel',x:-61,z:-59,w:68,d:23,h:12},
 {id:'firehouse',x:-24,z:-13,w:28,d:20,h:12},
 {id:'music-shop',x:25,z:-60,w:28,d:24,h:9},
 {id:'cinema',x:27,z:22,w:30,d:28,h:10},
 {id:'hospital',x:-61,z:22,w:38,d:28,h:13},
];
export function surfaceAt(x,z,roofs=DEFAULT_ROOFS){let y=0;for(const r of roofs)if(Math.abs(x-r.x)<=r.w/2&&Math.abs(z-r.z)<=r.d/2)y=Math.max(y,r.h);return y;}
export function makeBalloonFlight(options={}){
 const random=options.random||rng(options.seed??7319),roofs=options.roofs||DEFAULT_ROOFS;
 const launch={x:-7,y:0,z:37,...options.launch},center={x:-20,z:-15,...options.center};
 const radii={x:91,z:72,...options.radii},cruiseHeight=options.cruiseHeight??36;
 const durations={inflate:18,ascend:12,lap:58,fall:9,extinguish:7,reset:5,...options.durations};
 let disposed=false,sequence=0,events=[],clock=0,phaseTime=0,burn=0,rider=false,parachute=null,crash=null,unmannedDeadline=Infinity,manualFire=false,lap=0;
 const pose={...launch,yaw:0,roll:0,pitch:0},from={...launch};let phase='collapsed',inflation=0;
 const emit=(type,data={})=>events.push({type,sequence:sequence++,...data});
 function enter(next){phase=next;phaseTime=0;emit(next);}
 function target(){
  const useRoof=random()<.55;
  if(useRoof){const r=roofs[Math.floor(random()*roofs.length)];return {x:r.x+(random()-.5)*Math.max(0,r.w-12),y:r.h,z:r.z+(random()-.5)*Math.max(0,r.d-12),roof:r.id};}
  const vertical=random()<.5;return {x:vertical?-7:-80+random()*110,y:0,z:vertical?-75+random()*105:-32.5,roof:null};
 }
 function fire(){if(!['ascending','circling'].includes(phase))return false;crash=target();Object.assign(from,pose);burn=.04;enter('burning');emit('mayday',{target:{...crash},rider});return true;}
 function detach(){if(!rider)return false;rider=false;parachute={x:pose.x+2.1,y:pose.y+2,z:pose.z+1,vx:0,vz:0,vy:0,age:0,landed:false};unmannedDeadline=clock+8+random()*10;emit('parachute');return true;}
 function reset({clearParachute=false}={}){if(rider)detach();if(clearParachute)parachute=null;Object.assign(pose,launch,{yaw:0,roll:0,pitch:0});burn=0;inflation=0;crash=null;manualFire=false;unmannedDeadline=Infinity;lap=0;enter('collapsed');}
 return {
  pose,launch,roofs,durations,
  get state(){return {phase,phaseTime,inflation,burn,rider,lap,crash:crash&&{...crash},parachute:parachute&&{...parachute},clock};},
  drainEvents(){const result=events;events=[];return result;},
  board(player){if(disposed||rider||!['collapsed','inflating'].includes(phase)||Math.hypot(player.x-pose.x,player.z-pose.z)>4||Math.abs(player.y-pose.y)>3)return false;rider=true;parachute=null;emit('board');return true;},
  launch(){if(disposed||phase!=='collapsed')return false;enter('inflating');return true;},
  parachute:detach,
  ignite(){manualFire=true;return fire();},
  truckArrived(){if(phase!=='wreck')return false;enter('extinguishing');return true;},
  reset,
  update(dt,input={}){
   if(disposed||!Number.isFinite(dt)||dt<=0)return;
   // Bound simulation work after backgrounding; host can pause rather than teleport.
   dt=Math.min(dt,.1);clock+=dt;phaseTime+=dt;
   if(parachute&&!parachute.landed){
    const p=parachute;p.age+=dt;const open=smooth((p.age-.25)/.8);
    p.vy=Math.max(mix(-24,-3.8,open),p.vy-9.81*dt);p.vx=mix(p.vx,(input.x||0)*5+.7,Math.min(1,dt*2));p.vz=mix(p.vz,(input.z||0)*5,Math.min(1,dt*2));p.x+=p.vx*dt;p.z+=p.vz*dt;p.y+=p.vy*dt;
    const surface=surfaceAt(p.x,p.z,roofs)+1.7;if(p.y<=surface){p.y=surface;p.vy=0;p.landed=true;emit('landed',{position:{x:p.x,y:p.y,z:p.z}});}
   }
   if(phase==='inflating'){
    inflation=smooth(phaseTime/durations.inflate);
    if(phaseTime>=durations.inflate){Object.assign(from,pose);enter('ascending');}
   }else if(phase==='ascending'){
    const t=smooth(phaseTime/durations.ascend);pose.x=mix(from.x,center.x+radii.x,t);pose.z=mix(from.z,center.z,t);pose.y=mix(launch.y,cruiseHeight,t);pose.yaw=mix(0,-Math.PI/2,t);pose.roll=Math.sin(clock)*.018;
    if(phaseTime>=durations.ascend){enter('circling');lap=0;if(!rider)unmannedDeadline=clock+12+random()*18;}
   }else if(phase==='circling'){
    const a=phaseTime/durations.lap*Math.PI*2;pose.x=center.x+Math.cos(a)*radii.x;pose.z=center.z+Math.sin(a)*radii.z;pose.y=cruiseHeight+Math.sin(a*2)*2;pose.yaw=Math.atan2(-Math.sin(a)*radii.x,Math.cos(a)*radii.z);pose.roll=-.035;pose.pitch=Math.sin(clock*.7)*.02;
    const nextLap=Math.floor(phaseTime/durations.lap);if(nextLap>lap){lap=nextLap;emit('lap',{lap});if(rider&&random()<(options.riderFireChancePerLap??.12))fire();}
    if(clock>=unmannedDeadline||manualFire)fire();
   }else if(phase==='burning'){
    burn=clamp(phaseTime/(durations.fall+14),.04,.75);const t=clamp(phaseTime/durations.fall),s=smooth(t);
    pose.x=mix(from.x,crash.x,s);pose.z=mix(from.z,crash.z,s);pose.y=mix(from.y,crash.y,t*t);pose.roll=Math.sin(clock*2.2)*t*.4;pose.pitch=t*.4;
    if(t>=1){if(rider)detach();pose.y=crash.y;pose.roll=0;pose.pitch=0;enter('wreck');emit('dispatch',{target:{...crash},style:random()<.5?'collapse':'fragment'});}
   }else if(phase==='wreck')burn=clamp(burn+dt*.016,0,.92);
   else if(phase==='extinguishing'){
    burn=Math.max(0,burn-dt*.14);
    if(phaseTime>=durations.extinguish){enter('resetting');emit('fire-out');}
   }else if(phase==='resetting'&&phaseTime>=durations.reset)reset();
  },
  dispose(){disposed=true;rider=false;parachute=null;events=[];}
 };
}

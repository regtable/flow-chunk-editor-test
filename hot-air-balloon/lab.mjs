import {createBalloon,createBalloonResponder} from './balloon.mjs';
import {DEFAULT_ROOFS,clamp,surfaceAt} from './flight.mjs';

export async function createBalloonLab({container,THREE,GLTFLoader,assetBase}){
 let disposed=false,raf=0,balloon=null,responder=null,paused=false,speed=1,auto=true,idleAge=0,mode='orbit',follow=true,azimuth=.64,elevation=.30,distance=38,yaw=0,pitch=0,down=null,lastTime=0,gesture=false,truckPending=false;
 const resources=new Set(),keys=new Set(),input={x:0,z:0},world=new THREE.Scene();world.background=new THREE.Color(0x9dbbc6);world.fog=new THREE.Fog(0x9dbbc6,160,360);
 const camera=new THREE.PerspectiveCamera(55,1,.1,600),renderer=new THREE.WebGLRenderer({antialias:true});renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.5));renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.shadowMap.enabled=false;container.appendChild(renderer.domElement);
 const ui=document.createElement('div');ui.style.cssText='position:absolute;inset:0;pointer-events:none;color:#f4e8cd;font:13px system-ui;';
 ui.innerHTML=`<style>.blpanel{pointer-events:auto;background:#15212ce8;border:1px solid #cfad63;border-radius:12px;padding:12px;box-shadow:0 4px 20px #0004}.blbuttons{display:flex;gap:6px;flex-wrap:wrap;margin-top:9px}.blpanel button{background:#294454;color:#fff1d2;border:1px solid #bda16a;border-radius:7px;padding:9px 11px;cursor:pointer;touch-action:none;font:inherit}.blpanel button:disabled{opacity:.4}.blpanel small{display:block;line-height:1.5;color:#ccd6d8}.bltop{position:absolute;top:10px;left:10px;width:min(420px,calc(100% - 46px));}.bllook{position:absolute;bottom:12px;right:12px;display:flex;gap:5px}.blmove{position:absolute;bottom:12px;left:12px;display:grid;grid-template-columns:repeat(3,42px);gap:4px}.blmove button{padding:12px 4px}@media(max-width:600px){.bltop{font-size:12px}.blpanel{padding:9px}.blpanel button{padding:8px}.bldetail{display:none}}</style>
 <div class="blpanel bltop"><b>UP, UP &amp; OH NO · BALLOON LAB</b><div data-state style="margin-top:6px">Loading balloon and fire engine…</div><small data-info></small><div class="blbuttons"><button data-action="launch">Inflate &amp; launch</button><button data-action="board">Board basket</button><button data-action="chute">Parachute</button><button data-action="fire">Test fire</button></div><div class="blbuttons"><button data-action="view">View: balloon</button><button data-action="walk">Walk</button><button data-action="speed">Speed: 1×</button><button data-action="auto">Auto: on</button><button data-action="pause">Pause</button><button data-action="reset">Reset test</button></div><small class="bldetail">Drag to look/orbit · wheel/pinch to zoom · WASD to walk/steer parachute · B board · P parachute. The town below is a test layout; production buildings are unchanged.</small><small data-log style="margin-top:5px"></small></div>
 <div class="blpanel blmove"><span></span><button data-key="w">▲</button><span></span><button data-key="a">◀</button><button data-key="s">▼</button><button data-key="d">▶</button></div><div class="blpanel bllook"><button data-look="-1">Look ◀</button><button data-look="1">Look ▶</button></div>`;
 container.appendChild(ui);const label=ui.querySelector('[data-state]'),info=ui.querySelector('[data-info]'),log=ui.querySelector('[data-log]');
 const player=new THREE.Vector3(-7,1.7,40),focus=new THREE.Vector3(-7,5,37),v=new THREE.Vector3();
 world.add(new THREE.HemisphereLight(0xd3edff,0x63513c,2.4));const sun=new THREE.DirectionalLight(0xffe4b9,3);sun.position.set(-70,100,40);world.add(sun);
 function material(color,roughness=.8){const m=new THREE.MeshStandardMaterial({color,roughness});resources.add(m);return m;}
 function box(name,x,y,z,w,h,d,m){const g=new THREE.BoxGeometry(w,h,d);resources.add(g);const o=new THREE.Mesh(g,m);o.name=name;o.position.set(x,y,z);world.add(o);return o;}
 const grass=material(0x738675),road=material(0x41484a),line=material(0xd6bd83),wall=material(0x856552),roof=material(0x424b51),glass=material(0x203641),trim=material(0xb99751);
 box('Ground',-20,-.17,-15,230,.3,190,grass);
 for(const x of [-94,-7,53])box('Road',x,.005,-15,8,.025,170,road);
 for(const z of [-91,-32.5,46])box('Road',-20,.007,z,160,.025,8,road);
 for(const x of [-94,-7,53])for(let z=-94;z<70;z+=8)box('Road marking',x,.03,z,.13,.012,3,line);
 for(const r of DEFAULT_ROOFS){box(r.id,r.x,r.h/2,r.z,r.w,r.h,r.d,wall);box('Roof '+r.id,r.x,r.h+.1,r.z,r.w+.3,.2,r.d+.3,roof);for(let x=r.x-r.w/2+3;x<r.x+r.w/2-1;x+=5)for(let y=2;y<r.h-1;y+=3){box('Window',x,y,r.z+r.d/2+.03,1.8,1.7,.05,glass);box('Window trim',x,y-.9,r.z+r.d/2+.08,2,.1,.1,trim);}}
 box('Launch pad',-7,.02,37,6,.06,6,trim);
 // Lightweight parachute rendered independently of the balloon; no jump required.
 const chute=new THREE.Group();world.add(chute);const chuteGeo=new THREE.SphereGeometry(2.6,24,10,0,Math.PI*2,0,Math.PI/2),chuteMat=new THREE.MeshStandardMaterial({color:0xc47a2e,side:THREE.DoubleSide,roughness:.75});resources.add(chuteGeo);resources.add(chuteMat);const canopy=new THREE.Mesh(chuteGeo,chuteMat);canopy.position.y=2.5;chute.add(canopy);
 const cordPoints=[];for(let i=0;i<12;i++){const a=i/12*Math.PI*2;cordPoints.push(new THREE.Vector3(Math.cos(a)*2.5,2.5,Math.sin(a)*2.5),new THREE.Vector3(0,-1.4,0));}const cordGeo=new THREE.BufferGeometry().setFromPoints(cordPoints),cordMat=new THREE.LineBasicMaterial({color:0xe9debc});resources.add(cordGeo);resources.add(cordMat);chute.add(new THREE.LineSegments(cordGeo,cordMat));chute.visible=false;
 const tracker=new THREE.Group();tracker.name='Rider silhouette';const bodyGeo=new THREE.CapsuleGeometry(.23,.7,3,6),bodyMat=material(0x19333b);resources.add(bodyGeo);const body=new THREE.Mesh(bodyGeo,bodyMat);body.position.y=-.6;tracker.add(body);world.add(tracker);tracker.visible=false;
 const logEvents=[];function event(e){logEvents.unshift(e.type==='dispatch'?`Crash on ${e.target.roof||'road'} · ${e.style} · engine dispatched`:e.type.replaceAll('-',' '));log.textContent=logEvents.slice(0,2).join(' · ');if(e.type==='dispatch'){truckPending=true;responder?.dispatch(e.target);}if(e.type==='fire-out')responder?.release();if(e.type==='landed'){player.set(e.position.x,e.position.y,e.position.z);mode='walk';follow=false;}if(e.type==='board'){mode='ride';follow=false;}if(e.type==='parachute'){mode='chute';follow=false;}if(e.type==='collapsed'){idleAge=0;truckPending=false;}}
 try{
  [balloon,responder]=await Promise.all([createBalloon({THREE,GLTFLoader,scene:world,assetBase,options:{mobile:matchMedia('(pointer:coarse)').matches},onEvent:event}),createBalloonResponder({THREE,GLTFLoader,scene:world,assetBase,onArrive:()=>balloon?.truckArrived()})]);
 }catch(e){label.textContent='Asset load failed: '+e.message;throw e;}
 if(disposed){balloon.dispose();responder.dispose();return {dispose(){}};}
 function button(a){return ui.querySelector(`[data-action="${a}"]`);}
 const actions={
  launch(){balloon.launch();},board(){if(balloon.board(player)){yaw=0;pitch=.05;}else log.textContent='Walk beside the basket before boarding; boarding is available before takeoff.';},
  chute(){if(balloon.parachute()){yaw=balloon.flight.pose.yaw;pitch=-.15;}},fire(){if(!balloon.ignite())log.textContent='Fire test is available after takeoff.';},
  view(){follow=!follow;mode='orbit';distance=follow?38:170;button('view').textContent=follow?'View: balloon':'View: town';},
  walk(){if(balloon.state.rider){actions.chute();return;}if(balloon.state.parachute&&!balloon.state.parachute.landed)return;mode=mode==='walk'?'orbit':'walk';follow=mode==='orbit';button('walk').textContent=mode==='walk'?'Orbit':'Walk';},
  speed(){speed=speed===1?3:1;button('speed').textContent=`Speed: ${speed}×`;},auto(){auto=!auto;button('auto').textContent='Auto: '+(auto?'on':'off');},
  pause(){paused=!paused;button('pause').textContent=paused?'Resume':'Pause';},
  reset(){balloon.reset();responder.reset();idleAge=0;mode='orbit';follow=true;player.set(-7,1.7,40);chute.visible=false;}
 };
 const handlers=[];function listen(target,type,fn,opts){target.addEventListener(type,fn,opts);handlers.push(()=>target.removeEventListener(type,fn,opts));}
 for(const [name,fn]of Object.entries(actions))listen(button(name),'click',fn);
 for(const b of ui.querySelectorAll('[data-key]')){listen(b,'pointerdown',e=>{e.preventDefault();b.setPointerCapture(e.pointerId);keys.add(b.dataset.key);});for(const type of ['pointerup','pointercancel','lostpointercapture'])listen(b,type,()=>keys.delete(b.dataset.key));}
 let lookHeld=0;for(const b of ui.querySelectorAll('[data-look]')){listen(b,'pointerdown',e=>{e.preventDefault();b.setPointerCapture(e.pointerId);lookHeld=Number(b.dataset.look);});for(const type of ['pointerup','pointercancel','lostpointercapture'])listen(b,type,()=>lookHeld=0);}
 listen(window,'keydown',e=>{if(/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)||e.ctrlKey||e.metaKey||e.altKey)return;const k=e.key.toLowerCase();if('wasdbp'.includes(k)){e.preventDefault();keys.add(k);}if(!e.repeat&&k==='b')actions.board();if(!e.repeat&&k==='p')actions.chute();});listen(window,'keyup',e=>keys.delete(e.key.toLowerCase()));listen(window,'blur',()=>{keys.clear();lookHeld=0;down=null;});
 listen(renderer.domElement,'pointerdown',e=>{gesture=true;down={x:e.clientX,y:e.clientY,id:e.pointerId};renderer.domElement.setPointerCapture(e.pointerId);});listen(renderer.domElement,'pointermove',e=>{if(!down||down.id!==e.pointerId)return;const dx=e.clientX-down.x,dy=e.clientY-down.y;down.x=e.clientX;down.y=e.clientY;if(mode==='orbit'){azimuth-=dx*.006;elevation=clamp(elevation+dy*.006,-.1,1.3);}else{yaw-=dx*.004;pitch=clamp(pitch-dy*.004,-1.3,1.3);}});for(const type of ['pointerup','pointercancel'])listen(renderer.domElement,type,()=>down=null);listen(renderer.domElement,'wheel',e=>{e.preventDefault();distance=clamp(distance*Math.exp(e.deltaY*.001),8,250);},{passive:false});
 const observer=new ResizeObserver(()=>{const w=Math.max(1,container.clientWidth),h=Math.max(1,container.clientHeight);renderer.setSize(w,h);camera.aspect=w/h;camera.updateProjectionMatrix();});observer.observe(container);
 function render(ms){
  if(disposed)return;raf=requestAnimationFrame(render);const realDt=lastTime?Math.min((ms-lastTime)/1000,.05):0;lastTime=ms;if(document.hidden)return;
  input.x=(keys.has('d')?1:0)-(keys.has('a')?1:0);input.z=(keys.has('s')?1:0)-(keys.has('w')?1:0);
  if(!paused){
   let remaining=realDt*speed;
   while(remaining>0){const dt=Math.min(.05,remaining);remaining-=dt;
    responder.update(dt);if(truckPending&&responder.phase==='idle'&&balloon.state.phase==='wreck')responder.dispatch(balloon.state.crash);
    balloon.update(dt,{input,hose:responder.hose});
    if(balloon.state.phase==='collapsed'){idleAge+=dt;if(auto&&idleAge>=14&&responder.phase==='idle')balloon.launch();}
   }
  }
  const s=balloon.state,p=balloon.flight.pose;
  if(s.rider){mode='ride';player.set(p.x,p.y+1.7,p.z);camera.position.copy(player);}
  else if(s.parachute&&!s.parachute.landed){mode='chute';player.set(s.parachute.x,s.parachute.y,s.parachute.z);camera.position.copy(player);}
  else if(mode==='walk'){
   const forward=(keys.has('w')?1:0)-(keys.has('s')?1:0),strafe=(keys.has('d')?1:0)-(keys.has('a')?1:0),d=realDt*5.5;const nx=player.x+(-Math.sin(yaw)*forward+Math.cos(yaw)*strafe)*d,nz=player.z+(-Math.cos(yaw)*forward-Math.sin(yaw)*strafe)*d;const oldFloor=surfaceAt(player.x,player.z),nextFloor=surfaceAt(nx,nz);if(nextFloor<=oldFloor+.35){player.x=nx;player.z=nz;}player.y=surfaceAt(player.x,player.z)+1.7;camera.position.copy(player);
  }
  if(mode==='orbit'){
   azimuth+=lookHeld*realDt;if(follow)focus.set(p.x+4*(1-s.inflation),p.y+(s.phase==='collapsed'?2:8),p.z);else focus.set(-20,0,-15);
   camera.position.set(focus.x+Math.sin(azimuth)*Math.cos(elevation)*distance,focus.y+Math.sin(elevation)*distance,focus.z+Math.cos(azimuth)*Math.cos(elevation)*distance);camera.lookAt(focus);
  }else{yaw+=lookHeld*realDt*1.4;camera.rotation.set(pitch,yaw,0,'YXZ');}
  chute.visible=!!s.parachute&&!s.parachute.landed;tracker.visible=chute.visible&&mode==='orbit';if(chute.visible){chute.position.set(s.parachute.x,s.parachute.y,s.parachute.z);const open=clamp((s.parachute.age-.25)/.8);chute.scale.setScalar(Math.max(.01,open));tracker.position.copy(chute.position);}
  button('launch').disabled=s.phase!=='collapsed';button('board').disabled=s.rider||!['collapsed','inflating'].includes(s.phase);button('chute').disabled=!s.rider;button('fire').disabled=!['ascending','circling'].includes(s.phase);
  label.textContent=`${s.phase.toUpperCase()} · ${Math.round(p.y)} m · ${s.rider?'rider aboard':chute.visible?'parachuting':'unoccupied'} · engine ${responder.phase}`;
  info.textContent=s.phase==='collapsed'?`Auto launch ${auto?'in '+Math.max(0,Math.ceil(14-idleAge))+'s':'disabled'} · approach basket to board`:s.rider?'Circling until you parachute; fire can occur. P or Parachute to exit.':s.phase==='circling'?'Unoccupied balloon will develop a fault and crash on a road or roof.':s.phase==='extinguishing'?'Water is extinguishing the wreck; balloon resets after the fire is out.':'';
  renderer.render(world,camera);
 }
 raf=requestAnimationFrame(render);
 return {
  balloon,responder,renderer,scene:world,camera,
  dispose(){if(disposed)return;disposed=true;cancelAnimationFrame(raf);observer.disconnect();handlers.forEach(fn=>fn());balloon?.dispose();responder?.dispose();for(const r of resources)r.dispose();renderer.dispose();renderer.domElement.remove();ui.remove();keys.clear();}
 };
}

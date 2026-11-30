import {makeBalloonFlight,clamp,smooth,mix,surfaceAt} from './flight.mjs';
import {makeEffects} from './effects.mjs';

export async function createBalloon({THREE,GLTFLoader,scene,assetBase,options={},onEvent=()=>{}}){
 const flight=makeBalloonFlight(options),loader=new GLTFLoader(),gltf=await loader.loadAsync(assetBase+'balloon.glb');
 const root=gltf.scene;scene.add(root);root.name='HotAirBalloon';
 let disposed=false,age=0,clothFrame=0,wreckStyle='collapse';const envelopes=[],materials=new Set(),allResources=new Set(),pieces=new Map(),burnUniform={value:0};
 const effects=makeEffects(THREE,scene,{mobile:options.mobile});
 root.traverse(o=>{
  if(o.geometry)allResources.add(o.geometry);
  if(o.material){allResources.add(o.material);o.material=o.material.clone();materials.add(o.material);if(o.material.map)allResources.add(o.material.map);}
  if(/^Envelope_(Gore|Tape)_/.test(o.name)){
   envelopes.push(o);o.material.side=THREE.DoubleSide;
   o.material.onBeforeCompile=shader=>{shader.uniforms.uBurn=burnUniform;shader.vertexShader='varying vec3 vFabric;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvFabric=position;');shader.fragmentShader='uniform float uBurn;varying vec3 vFabric;\n'+shader.fragmentShader.replace('#include <clipping_planes_fragment>',`#include <clipping_planes_fragment>
float grain=fract(sin(dot(floor(vFabric*7.),vec3(12.9898,78.233,37.719)))*43758.5453);
if(uBurn>.01 && grain<uBurn*.88)discard;
`).replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.rgb*=mix(1.,.12,uBurn);');};
   const index=Number(o.name.match(/(\d+)$/)?.[1]||0);if(!pieces.has(index))pieces.set(index,{index,position:new THREE.Vector3(),velocity:new THREE.Vector3(),rotation:new THREE.Vector3(),spin:new THREE.Vector3()});
   o.userData.piece=pieces.get(index);o.userData.restPosition=o.position.clone();o.userData.restRotation=o.rotation.clone();
  }
 });
 const fan=root.getObjectByName('Inflation_Fan_Base'),fanRotor=root.getObjectByName('Fan_Rotor');if(fan){scene.attach(fan);fan.position.add(new THREE.Vector3(flight.launch.x,flight.launch.y,flight.launch.z));}
 const ropeGeo=new THREE.BufferGeometry(),ropeData=new Float32Array(8*3);ropeGeo.setAttribute('position',new THREE.BufferAttribute(ropeData,3));const ropeMat=new THREE.LineBasicMaterial({color:0x9b8054});const ropes=new THREE.LineSegments(ropeGeo,ropeMat);root.add(ropes);
 const glow=new THREE.PointLight(0xffa83d,0,14,2);root.add(glow);glow.position.set(0,3.4,0);
 const v=new THREE.Vector3();
 function resetPieces(){for(const p of pieces.values()){p.position.set(0,0,0);p.rotation.set(0,0,0);p.velocity.set(0,0,0);p.spin.set(0,0,0);}for(const o of envelopes){o.position.copy(o.userData.restPosition);o.rotation.copy(o.userData.restRotation);}burnUniform.value=0;effects.clear();}
 function fracture(style){wreckStyle=style;for(const p of pieces.values()){const a=p.index/24*Math.PI*2;p.velocity.set(Math.cos(a)*(style==='fragment'?3.3:.5),style==='fragment'?3+Math.random()*3:0,Math.sin(a)*(style==='fragment'?3.3:.5));p.spin.set((Math.random()-.5)*.8,(Math.random()-.5)*.8,(Math.random()-.5)*.8);}}
 function ropeUpdate(inflation,fallen){
  let k=0;
  for(const [x,z]of [[-.78,-.55],[.78,-.55],[.78,.55],[-.78,.55]]){
   ropeData[k++]=x;ropeData[k++]=2.85;ropeData[k++]=z;
   ropeData[k++]=fallen?x*2:mix(1.3,x*.9,inflation);ropeData[k++]=fallen?.3:mix(.4,3.75,inflation);ropeData[k++]=z*.9;
  }ropeGeo.attributes.position.needsUpdate=true;ropeGeo.computeBoundingSphere();
 }
 return {
  flight,root,
  get state(){return flight.state;},
  board:position=>flight.board(position),launch:()=>flight.launch(),parachute:()=>flight.parachute(),ignite:()=>flight.ignite(),truckArrived:()=>flight.truckArrived(),reset:()=>flight.reset({clearParachute:true}),
  update(dt,{input={},hose=null}={}){
   if(disposed)return;dt=Math.min(.1,Math.max(0,dt));flight.update(dt,input);age+=dt;
   for(const e of flight.drainEvents()){if(e.type==='dispatch')fracture(e.style);if(e.type==='collapsed')resetPieces();onEvent(e);}
   const s=flight.state,p=flight.pose;root.position.set(p.x,p.y,p.z);root.rotation.set(p.pitch,p.yaw,p.roll,'YXZ');
   if(fanRotor&&s.phase==='inflating')fanRotor.rotation.x+=dt*36;
   const crashed=['wreck','extinguishing','resetting'].includes(s.phase),burning=['burning','wreck','extinguishing'].includes(s.phase);
   let collapsed=0,side=0;
   if(s.phase==='collapsed')collapsed=1;
   else if(s.phase==='inflating'){
    const pressure=clamp(s.phaseTime/flight.durations.inflate);
    if(pressure<.64){side=smooth(pressure/.64);collapsed=1-side;}else side=1-smooth((pressure-.64)/.36);
   }else if(crashed)collapsed=smooth(s.phaseTime/3);
   burnUniform.value=burning?Math.min(.96,s.burn+(crashed?s.phaseTime*.025:0)):s.phase==='resetting'?.97:0;
   const fade=s.phase==='resetting'?1-smooth(s.phaseTime/flight.durations.reset):1;
   root.visible=fade>.01;
   for(const o of envelopes){
    if(o.morphTargetInfluences){o.morphTargetInfluences[o.morphTargetDictionary.Collapsed]=collapsed;o.morphTargetInfluences[o.morphTargetDictionary.SideInflated]=side;}
    const piece=o.userData.piece;
    if(crashed){
     // Integrate once per gore; load tape shares that gore's rigid fragment pose.
     if(piece.frame!==clothFrame){piece.frame=clothFrame;piece.velocity.y-=9.81*dt;piece.position.addScaledVector(piece.velocity,dt);const floor=-.08;if(piece.position.y<floor){piece.position.y=floor;piece.velocity.y=Math.abs(piece.velocity.y)*.16;piece.velocity.x*=.96;piece.velocity.z*=.96;}piece.rotation.addScaledVector(piece.spin,dt);}
     o.position.copy(o.userData.restPosition).add(piece.position);o.rotation.set(o.userData.restRotation.x+piece.rotation.x,o.userData.restRotation.y+piece.rotation.y,o.userData.restRotation.z+piece.rotation.z);
    }else if(s.phase!=='collapsed'){
     o.position.copy(o.userData.restPosition);o.position.x+=Math.sin(age*2+piece.index*.8)*.025*(1-collapsed);o.position.z+=Math.cos(age*1.7+piece.index)*.025*(1-collapsed);
    }
    o.material.transparent=fade<1;o.material.opacity=fade;
   }clothFrame++;
   ropeUpdate(s.inflation,crashed);ropes.visible=!crashed;
   const burnerOn=['inflating','ascending','circling'].includes(s.phase)&&(s.phase!=='circling'||Math.sin(age*1.4)>.15);
   glow.intensity=burnerOn?8+Math.sin(age*39)*2:0;
   const burner=burnerOn?root.localToWorld(v.set(0,3.05,0)).clone():null;
   const firePosition=burning?{x:p.x,y:p.y+(s.phase==='burning'?10:0),z:p.z,radius:s.phase==='burning'?5.7:3,height:s.phase==='burning'?6:0}:null;
   const heat=burning?(s.phase==='extinguishing'?1-smooth(s.phaseTime/flight.durations.extinguish):.85):0;
   effects.update(dt,{time:age,burner,firePosition,heat,hose});
  },
  dispose(){if(disposed)return;disposed=true;flight.dispose();effects.dispose();scene.remove(root);if(fan)scene.remove(fan);for(const r of allResources)r.dispose();for(const m of materials)m.dispose();ropeGeo.dispose();ropeMat.dispose();glow.dispose?.();}
 };
}

// Test-lab responder. Production integration can supply its own incident adapter.
export async function createBalloonResponder({THREE,GLTFLoader,scene,assetBase,onArrive=()=>{},onHome=()=>{}}){
 const {scene:model}=await new GLTFLoader().loadAsync(assetBase+'pump.glb');scene.add(model);const home=new THREE.Vector3(-24,0,-13.5);model.position.copy(home);
 const beacons=[],wheels=[];model.traverse(o=>{if(/^Beacon_/.test(o.name)&&o.material){o.material=o.material.clone();beacons.push(o);}if(/^Wheel_/.test(o.name))wheels.push(o);});
 let phase='idle',path=[],point=0,target=null,age=0,disposed=false;
 function incidentRoute(t){
  const choices=[{x:-7,z:clamp(t.z,-82,42)},{x:clamp(t.x,-87,45),z:-32.5},{x:clamp(t.x,-87,45),z:46}];choices.sort((a,b)=>Math.hypot(t.x-a.x,t.z-a.z)-Math.hypot(t.x-b.x,t.z-b.z));const stop=choices[0];
  const nodes=[{x:-24,z:-32.5}];if(stop.z===-32.5)nodes.push(stop);else nodes.push({x:-7,z:-32.5},{x:-7,z:stop.z},stop);return nodes;
 }
 return {
  model,get phase(){return phase;},get target(){return target;},
  dispatch(t){if(disposed||phase!=='idle')return false;target={...t};path=incidentRoute(t);point=0;phase='responding';return true;},
  release(){if(phase!=='spraying')return;path=incidentRoute(target).reverse();path.push({x:home.x,z:home.z});point=0;phase='returning';},
  get hose(){return phase==='spraying'?{from:{x:model.position.x,y:3,z:model.position.z},to:{x:target.x,y:target.y+1,z:target.z}}:null;},
  update(dt){
   if(disposed)return;dt=Math.min(.1,Math.max(0,dt));age+=dt;
   if(['responding','returning'].includes(phase)){
    let budget=dt*6;while(budget>0&&point<path.length){const t=path[point],dx=t.x-model.position.x,dz=t.z-model.position.z,d=Math.hypot(dx,dz),step=Math.min(d,budget);if(d>.001){model.position.x+=dx/d*step;model.position.z+=dz/d*step;const targetYaw=Math.atan2(-dx,-dz);let diff=targetYaw-model.rotation.y;diff=Math.atan2(Math.sin(diff),Math.cos(diff));model.rotation.y+=clamp(diff,-dt*2.8,dt*2.8);wheels.forEach(w=>w.rotation.x-=step/.45);}budget-=step;if(d<=step+.001)point++;}
    if(point>=path.length){if(phase==='responding'){phase='spraying';onArrive();}else{phase='idle';target=null;model.position.copy(home);model.rotation.y=0;onHome();}}
   }
   beacons.forEach((b,i)=>{if(b.material.emissive){b.material.emissive.setHex(0x197aff);b.material.emissiveIntensity=phase!=='idle'&&(Math.floor(age*7)+i)%2?4:0;}});
  },
  reset(){phase='idle';target=null;path=[];model.position.copy(home);model.rotation.y=0;},
  dispose(){if(disposed)return;disposed=true;scene.remove(model);const resources=new Set();model.traverse(o=>{if(o.geometry)resources.add(o.geometry);for(const m of [].concat(o.material||[])){resources.add(m);for(const v of Object.values(m))if(v?.isTexture)resources.add(v);}});resources.forEach(r=>r.dispose());}
 };
}

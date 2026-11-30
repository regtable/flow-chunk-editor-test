import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import * as THREE from '../zen_swaps/test-deps/node_modules/three/build/three.module.js';
import {GLTFLoader} from '../zen_swaps/test-deps/node_modules/three/examples/jsm/loaders/GLTFLoader.js';
import {makeBalloonFlight,DEFAULT_ROOFS,surfaceAt} from './flight.mjs';
import {createBalloon,createBalloonResponder} from './balloon.mjs';
globalThis.self=globalThis;globalThis.ProgressEvent=class{};
function steps(f,seconds,dt=.02){for(let t=0;t<seconds;t+=dt)f.update(dt);}
const durations={inflate:1,ascend:1,lap:2,fall:1,extinguish:1,reset:1};
const rider=makeBalloonFlight({durations,riderFireChancePerLap:0});
assert(!rider.board({x:99,y:0,z:99}));assert(rider.board({x:-7,y:1.7,z:40}));assert(rider.launch());steps(rider,20);assert.equal(rider.state.phase,'circling');assert(rider.state.rider);assert(rider.state.lap>=8);
assert(rider.parachute());let events=[];
for(let i=0;i<3000;i++){rider.update(.02,{x:.3});events.push(...rider.drainEvents());if(rider.state.phase==='wreck')break;}
assert.equal(rider.state.phase,'wreck');assert(events.some(e=>e.type==='dispatch'));assert.equal(rider.state.rider,false);assert(rider.state.crash);assert.equal(rider.state.crash.y,surfaceAt(rider.state.crash.x,rider.state.crash.z));
assert(rider.truckArrived());steps(rider,2.1);assert.equal(rider.state.phase,'collapsed');assert.equal(rider.state.burn,0);assert(!rider.state.rider);
const unattended=makeBalloonFlight({durations});unattended.launch();steps(unattended,45);assert.equal(unattended.state.phase,'wreck');assert(!unattended.state.rider);assert.equal(unattended.state.inflation,1);
const emergency=makeBalloonFlight({durations});emergency.board({x:-7,y:1.7,z:40});emergency.launch();steps(emergency,2.1);emergency.ignite();steps(emergency,1.2);assert.equal(emergency.state.phase,'wreck');assert(emergency.state.parachute,'Impact releases rider rather than leaving camera stuck in wreck');steps(emergency,30);assert(emergency.state.parachute.landed);assert(Number.isFinite(emergency.state.parachute.y));
for(let seed=0;seed<120;seed++){
 const f=makeBalloonFlight({seed,durations,riderFireChancePerLap:0});f.launch();steps(f,2.1);f.ignite();steps(f,1.2);const c=f.state.crash;assert(c);assert.equal(c.y,surfaceAt(c.x,c.z));assert(Number.isFinite(f.pose.x+f.pose.y+f.pose.z));
}
const bytes=await fs.readFile(new URL('./balloon.glb',import.meta.url));const model=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');let meshes=0,gores=0,tapes=0,triangles=0;
model.scene.traverse(o=>{if(o.isMesh){meshes++;triangles+=(o.geometry.index?.count||o.geometry.attributes.position.count)/3;const pos=o.geometry.attributes.position;for(let i=0;i<pos.count;i++)assert(Number.isFinite(pos.getX(i)+pos.getY(i)+pos.getZ(i)));}if(o.name.startsWith('Envelope_Gore_')){gores++;assert('Collapsed'in o.morphTargetDictionary);assert('SideInflated'in o.morphTargetDictionary);}if(o.name.startsWith('Envelope_Tape_'))tapes++;});assert.equal(gores,24);assert.equal(tapes,24);
class LocalLoader{async loadAsync(url){const name=url.split('/').at(-1);const b=await fs.readFile(new URL('./'+name,import.meta.url));return new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');}}
const scene=new THREE.Scene();let balloon,dispatch=0,arrived=0;const response=await createBalloonResponder({THREE,GLTFLoader:LocalLoader,scene,assetBase:'local/',onArrive:()=>{arrived++;balloon.truckArrived();}});
balloon=await createBalloon({THREE,GLTFLoader:LocalLoader,scene,assetBase:'local/',options:{durations,riderFireChancePerLap:0},onEvent:e=>{if(e.type==='dispatch'){dispatch++;response.dispatch(e.target);}if(e.type==='fire-out')response.release();}});balloon.launch();
let resetSeen=false;for(let i=0;i<25000;i++){response.update(.02);balloon.update(.02,{hose:response.hose});if(dispatch&&balloon.state.phase==='collapsed'){resetSeen=true;break;}}
assert(resetSeen);assert.equal(arrived,1);assert.equal(dispatch,1);for(let i=0;i<10000&&response.phase!=='idle';i++)response.update(.02);assert.equal(response.phase,'idle');balloon.dispose();response.dispose();assert.equal(scene.children.length,0);
console.log(JSON.stringify({result:'PASS',meshes,gores,tapes,triangles,balloonBytes:bytes.length,checks:['occupied flight loops','unoccupied procedural crash','parachute landing','120 crash surfaces','real GLB morphs','fire-engine response / water / reset / return','resource disposal']},null,2));

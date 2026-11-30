export function makeEffects(THREE,scene,{mobile=false}={}){
 const pools=[];let disposed=false;
 function pool(count,kind){
  const positions=new Float32Array(count*3),sizes=new Float32Array(count),alpha=new Float32Array(count),life=new Float32Array(count),velocity=new Float32Array(count*3);
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(positions,3));geo.setAttribute('aSize',new THREE.BufferAttribute(sizes,1));geo.setAttribute('aAlpha',new THREE.BufferAttribute(alpha,1));
  const mat=new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:kind==='fire'?THREE.AdditiveBlending:THREE.NormalBlending,uniforms:{uKind:{value:kind==='fire'?0:kind==='smoke'?1:2}},vertexShader:`attribute float aSize;attribute float aAlpha;varying float vAlpha;void main(){vAlpha=aAlpha;vec4 mv=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mv;gl_PointSize=clamp(aSize*600./max(1.,-mv.z),1.,180.);}`,fragmentShader:`uniform float uKind;varying float vAlpha;void main(){vec2 p=gl_PointCoord*2.-1.;float r=length(p);if(r>1.)discard;float a=pow(1.-r,1.6)*vAlpha;vec3 c=uKind<.5?mix(vec3(1.,.13,.005),vec3(1.,.87,.32),pow(1.-r,2.)):uKind<1.5?vec3(.18,.20,.22):vec3(.65,.85,1.);gl_FragColor=vec4(c,a);}`});
  const points=new THREE.Points(geo,mat);points.frustumCulled=false;points.renderOrder=9;scene.add(points);const result={count,kind,positions,sizes,alpha,life,velocity,geo,mat,points,cursor:0};pools.push(result);return result;
 }
 const fire=pool(mobile?90:160,'fire'),smoke=pool(mobile?70:140,'smoke'),water=pool(mobile?65:120,'water');let accum=0;
 function spawn(p,x,y,z,vx,vy,vz,size,seconds){const i=p.cursor++%p.count,k=i*3;p.positions[k]=x;p.positions[k+1]=y;p.positions[k+2]=z;p.velocity[k]=vx;p.velocity[k+1]=vy;p.velocity[k+2]=vz;p.sizes[i]=size;p.life[i]=seconds;p.alpha[i]=1;}
 return {
  update(dt,{time=0,burner=null,firePosition=null,heat=0,hose=null}={}){
   if(disposed)return;dt=Math.min(.1,dt);accum+=dt;const steps=Math.min(6,Math.floor(accum*45));accum-=steps/45;
   for(let n=0;n<steps;n++){
    if(burner)for(let j=0;j<3;j++)spawn(fire,burner.x+(Math.random()-.5)*.32,burner.y,burner.z+(Math.random()-.5)*.32,0,3+Math.random()*3,0,.45+Math.random()*.4,.35+Math.random()*.25);
    if(firePosition&&heat>0){for(let j=0;j<Math.ceil(heat*5);j++){const angle=Math.random()*Math.PI*2,r=(firePosition.radius||3)*(.75+Math.random()*.35);spawn(fire,firePosition.x+Math.cos(angle)*r,firePosition.y+.5+(Math.random()-.5)*(firePosition.height||0),firePosition.z+Math.sin(angle)*r,(Math.random()-.5)*.6,2+Math.random()*4,0,1+Math.random(),.6+Math.random()*.8);}spawn(smoke,firePosition.x+(Math.random()-.5)*2,firePosition.y+2+(firePosition.height||0)*.5,firePosition.z+(Math.random()-.5)*2,.7,1.8+Math.random(),.15,2+Math.random()*2,3+Math.random()*2);}
    if(hose){const a=hose.from,b=hose.to,flight=1.1;spawn(water,a.x,a.y,a.z,(b.x-a.x)/flight+(Math.random()-.5)*.5,(b.y-a.y+4.905*flight*flight)/flight,(b.z-a.z)/flight,.13,flight+.08);}
   }
   for(const p of pools){for(let i=0;i<p.count;i++){if(p.life[i]<=0){p.alpha[i]=0;continue;}p.life[i]-=dt;const k=i*3;p.positions[k]+=p.velocity[k]*dt;p.positions[k+1]+=p.velocity[k+1]*dt;p.positions[k+2]+=p.velocity[k+2]*dt;if(p.kind==='water')p.velocity[k+1]-=9.81*dt;else if(p.kind==='smoke')p.sizes[i]+=dt*.7;p.alpha[i]=Math.min(1,Math.max(0,p.life[i])*(p.kind==='smoke'?.2:2));}p.geo.attributes.position.needsUpdate=true;p.geo.attributes.aSize.needsUpdate=true;p.geo.attributes.aAlpha.needsUpdate=true;}
  },
  clear(){for(const p of pools){p.life.fill(0);p.alpha.fill(0);p.geo.attributes.aAlpha.needsUpdate=true;}},
  dispose(){if(disposed)return;disposed=true;for(const p of pools){scene.remove(p.points);p.geo.dispose();p.mat.dispose();}}
 };
}

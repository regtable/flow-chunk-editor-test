// External source visibility probe. Do not copy this implementation into Flow.
export const SOURCE_PROOF = 'copper-otter-7391';
export function createChunk({ THREE, textureBase }) {
  const group = new THREE.Group(); group.name = 'External_Test_Room';
  const texture = new THREE.TextureLoader().load(textureBase + 'floor.png');
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping; texture.repeat.set(4,4);
  const materials = [new THREE.MeshStandardMaterial({map:texture}),new THREE.MeshStandardMaterial({color:0x536575}),new THREE.MeshStandardMaterial({color:0xd69c42})];
  function box(name,size,position,material) { const mesh=new THREE.Mesh(new THREE.BoxGeometry(...size),materials[material]);mesh.name=name;mesh.position.set(...position);group.add(mesh);return mesh; }
  box('Floor',[6,0.2,6],[0,-0.1,0],0);
  box('BackWall',[6,3,0.15],[0,1.5,-3],1);
  box('LeftWall',[0.15,3,6],[-3,1.5,0],1);
  const pedestal=box('AmberPedestal',[0.8,1,0.8],[0,0.5,0],2);
  return {group,update(){},dispose(){group.traverse(o=>{if(o.isMesh)o.geometry.dispose();});materials.forEach(m=>m.dispose());texture.dispose();}};
}

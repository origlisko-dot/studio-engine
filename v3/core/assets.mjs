import * as T from 'three';
export const finishes={
 ceramic:{color:0xdcded3,metalness:.03,roughness:.33,clearcoat:.25},
 titanium:{color:0xa4a9b0,metalness:.87,roughness:.28,clearcoat:.15},
 obsidian:{color:0x242a31,metalness:.35,roughness:.17,clearcoat:.55},
 cobalt:{color:0x2854bd,metalness:.38,roughness:.23,clearcoat:.6}
};
export function makeAsset(kind='vessel',finish='ceramic'){
 if(!Object.hasOwn(finishes,finish)||!['vessel','ring','capsule'].includes(kind))throw Error('Unknown asset or finish');
 const group=new T.Group();group.name='FORM-'+kind;const mat=new T.MeshPhysicalMaterial(finishes[finish]);const metal=new T.MeshStandardMaterial({color:0x8a9197,metalness:.8,roughness:.28});
 function add(g,m,x=0,y=0,z=0){const o=new T.Mesh(g,m);o.position.set(x,y,z);group.add(o);return o}
 if(kind==='vessel'){
 const profile=[[0,-1.1],[.49,-1.1],[.65,-1.02],[.71,-.84],[.71,.54],[.66,.74],[.5,.92],[.2,1.02],[0,1.02]];
 add(new T.LatheGeometry(profile.map(([x,y])=>new T.Vector2(x,y)),64),mat);
 add(new T.CylinderGeometry(.17,.17,.2,32),metal,0,1.09);add(new T.CylinderGeometry(.32,.32,.08,32),metal,0,1.24);
 const band=add(new T.TorusGeometry(.71,.018,12,64),metal,0,-.6);band.rotation.x=Math.PI/2;
 }else if(kind==='ring'){const ring=add(new T.TorusKnotGeometry(.7,.24,128,24),mat);ring.rotation.x=.3}
 else{add(new T.CapsuleGeometry(.64,1.0,12,48),mat);const b=add(new T.TorusGeometry(.643,.022,12,64),metal,0,0);b.rotation.x=Math.PI/2}
 return group;
}
export function disposeAsset(g){const m=new Set();g.traverse(o=>{o.geometry?.dispose();if(o.material)m.add(o.material)});for(const x of m)x.dispose()}
export function stats(g){let triangles=0,meshes=0;g.traverse(o=>{if(o.isMesh){meshes++;triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3}});return {triangles,meshes}}

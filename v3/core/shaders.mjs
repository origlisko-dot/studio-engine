import * as T from 'three';
// Original procedural backdrop. Not a copied shader; no textures or third-party assets.
export function makeBackdrop(){
 return new T.ShaderMaterial({depthTest:false,depthWrite:false,uniforms:{uProgress:{value:0},uStyle:{value:0}},vertexShader:`
 varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.999,1.0);}
 `,fragmentShader:`
 varying vec2 vUv;uniform float uProgress;uniform float uStyle;
 void main(){vec2 p=vUv-.5;float r=length(p*vec2(1.0,1.2));float a=atan(p.y,p.x);
 float waves=.5+.5*sin(28.0*r-4.0*a-8.0*uProgress);
 float beam=exp(-4.0*abs(p.x+.35*sin(p.y*4.0+uProgress*3.0)));
 float grid=pow(max(0.0,sin(vUv.x*80.0)*sin(vUv.y*80.0)),20.0);
 vec3 base=vec3(.045,.06,.075);vec3 glow=mix(vec3(.13,.29,.48),vec3(.37,.19,.12),step(.5,uStyle));
 float light=mix(beam*(.65+.35*waves),grid*.20+exp(-3.0*r),step(1.5,uStyle));
 gl_FragColor=vec4(base+glow*light*(1.0-smoothstep(.2,.78,r)),1.0);}
 `});
}

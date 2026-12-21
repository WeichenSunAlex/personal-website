import * as T from 'three';
import {smokePreset} from './smoke-volume.js';

// Orthographic entry/exit depth gives a per-pixel path length without compiling
// a triangle traversal into every ray. All passes finish in one displayed frame.
export async function createLuminousVolume(renderer, progress) {
  const start=performance.now();
  const response=await fetch(new URL('./assets/smoke-volume/density.bin',import.meta.url));
  if(!response.ok)throw Error('Missing crystal density field');
  const density=new T.Data3DTexture(new Uint8Array(await response.arrayBuffer()),96,96,96);
  density.format=T.RedFormat; density.type=T.UnsignedByteType;
  density.minFilter=density.magFilter=T.LinearFilter;
  density.wrapS=density.wrapT=density.wrapR=T.RepeatWrapping; density.needsUpdate=true;
  progress(64,'PREPARING LIGHT');
  const settings={...smokePreset}, dim=new T.Vector2(), model=new T.Vector2();
  const depth=new T.DepthTexture(2,2,T.UnsignedIntType);
  const back=new T.WebGLRenderTarget(2,2,{depthTexture:depth});
  const exit=new T.MeshBasicMaterial({side:T.BackSide,colorWrite:false});
  const uniforms={density:{value:density},backFace:{value:depth},sizePx:{value:dim},
    anchor:{value:model},glow:{value:0},splay:{value:0},span:{value:60}};
  for(const [k,v] of Object.entries(settings))uniforms[k]={value:v};
  const crystal=new T.ShaderMaterial({uniforms,vertexShader:`
    attribute float fracture;varying float chip;varying vec3 p,local;
    void main(){local=position;chip=fracture;vec4 v=modelViewMatrix*vec4(position,1.);p=v.xyz;gl_Position=projectionMatrix*v;}`,
    fragmentShader:`
    precision highp sampler3D;
    uniform sampler3D density;uniform sampler2D backFace;
    uniform float glow,span,absorption,cloudScale,haze,scatter,exposure,roughness,ior,fractureDark,multipleScatter,lightSize,ggxMix;
    uniform int steps;uniform vec2 sizePx;varying vec3 p,local;varying float chip;
    float cloud(vec3 q){return texture(density,q*cloudScale).r;}
    void main(){
      vec3 N=normalize(cross(dFdx(p),dFdy(p)));
      vec3 d=refract(vec3(0,0,-1),N,1./ior);
      float thick=clamp((texture2D(backFace,gl_FragCoord.xy/sizePx).r-gl_FragCoord.z)*span,.012,.63);
      float top=smoothstep(.45,.95,N.y), side=clamp(.5+N.x*.65,0.,1.);
      float fr=pow(1.-max(N.z,0.),3.);
      vec3 q=local*.77+vec3(.19,.7,.13);
      float mist=0.,light=1.,dt=thick/float(steps);
      for(int i=0;i<64;i++){if(i>=steps)break;
        vec3 v=q+d*(float(i)+.5)*dt;
        float w=cloud(v);float den=smoothstep(.44,.79,w+.24*(cloud(v*3.1)-.5));
        mist+=light*den*den*dt*scatter*8.;
        light*=exp(-dt*(absorption*.68+scatter*den));
      }
      float fog=cloud(q*1.3), grain=cloud(q*11.);
      float vein=1.-smoothstep(.008,.065,abs(cloud(q*2.7+fog*.27)+grain*.065-.55));
      float glint=pow(smoothstep(.48,.86,fog*.72+grain*.28),2.);
      vec3 base=mix(vec3(.16,.225,.32),vec3(.075,.11,.20),side);
      vec3 c=mix(base,vec3(.39,.46,.59),top);
      c+=vec3(.20,.225,.275)*(light*.85+fr*.9+mist*(.25+multipleScatter*.26));
      c+=vec3(.63,.73,.88)*(glint*(.16+.20*top)+vein*(.03+.105*mist));
      c+=(fog-.44)*.14+(grain-.5)*.044;
      float stripe=pow(max(0.,cos(dot(p,vec3(2.8,1.5,.45))+fog*.88)),mix(11.,4.,lightSize));
      c+=vec3(.19,.21,.25)*stripe*(.2+top*.8)*(1.-roughness*.65+ggxMix*.15);
      float broken=smoothstep(.11,.75,chip);
      c=mix(c,vec3(.07,.105,.17)+(.10+.19*grain)*max(0.,dot(N,normalize(vec3(-.65,.8,.28)))),broken*fractureDark);
      c+=glow*vec3(.20,.32,.39)*smoothstep(.35,.84,fog);
      c=mix(c,vec3(.43,.53,.72),haze*.27);
      gl_FragColor=vec4(min(c*exposure,vec3(.91,.95,.99)),1.);
    }`});
  const sky=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({uniforms,depthWrite:false,depthTest:false,
    vertexShader:'void main(){gl_Position=vec4(position.xy,1.,1.);}',
    fragmentShader:`
    precision highp sampler3D;
    uniform sampler3D density;uniform vec2 anchor,sizePx;uniform float splay,causticStrength;
    void main(){vec2 uv=gl_FragCoord.xy/sizePx;
      vec2 p=(uv-anchor)*vec2(sizePx.x/sizePx.y,1.);
      float a=texture(density,vec3(p*.28,.19)).r;
      float b=texture(density,vec3(p*.62+a*.15,.73)).r;
      float band=p.y-p.x*.44+(a-.5)*.27;
      float veil=exp(-band*band*10.)*(.28+.55*a+.30*b);
      float fog=exp(-dot(p,p)*3.35);
      vec3 c=vec3(.038,.055,.093)+vec3(.128,.187,.257)*fog+vec3(.068,.083,.135)*veil;
      c+=vec3(.11,.096,.14)*exp(-dot(p-vec2(.09,.19),p-vec2(.09,.19))*7.)*(a+b);
      c+=vec3(.04,.09,.12)*exp(-pow((p.y+.25)*6.,2.))*fog*b;
      c*=1.-.44*exp(-pow(p.x*3.9,2.)-pow((p.y+.31)*17.,2.))*(1.-splay);
      c+=vec3(.028,.044,.06)*causticStrength*exp(-pow((p.y+.33)*30.,2.)-p.x*p.x*10.)*a*(1.-splay);
      c+=.012*(fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005838))))-.5);
      gl_FragColor=vec4(c,1.);
    }`}));
  sky.frustumCulled=false;sky.renderOrder=-999;
  const backScene=new T.Scene(),copies=[];
  let count=0,elapsed=0;
  const projected=new T.Vector3();
  function draw({objects,scene,cam,progress:t,glow,hidePlanes}){
    renderer.getDrawingBufferSize(dim);
    if(back.width!==dim.x||back.height!==dim.y)back.setSize(dim.x,dim.y);
    cam.updateMatrixWorld();projected.set(0,.9,0).project(cam);model.set(.5+.5*projected.x,.5+.5*projected.y);
    uniforms.span.value=cam.far-cam.near;uniforms.glow.value=glow;uniforms.splay.value=t;
    const bg=scene.background,shadow=renderer.shadowMap.enabled,planes=hidePlanes.map(o=>o.visible);
    const original=objects.map(g=>g.mesh.material);
    try{
      renderer.shadowMap.enabled=false;scene.background=null;scene.add(sky);hidePlanes.forEach(o=>o.visible=false);
      objects.forEach(({mesh},i)=>{
        if(!copies[i]){const m=new T.Mesh(mesh.geometry,exit);m.matrixAutoUpdate=false;copies.push(m);backScene.add(m);}
        const m=copies[i];m.matrix.copy(mesh.matrix);m.matrixWorldNeedsUpdate=true;m.visible=mesh.visible;mesh.material=crystal;
      });
      renderer.setRenderTarget(back);renderer.render(backScene,cam);renderer.setRenderTarget(null);
      renderer.render(scene,cam); count++;if(count===1)elapsed=Math.round(performance.now()-start);
    }finally{renderer.setRenderTarget(null);scene.remove(sky);scene.background=bg;renderer.shadowMap.enabled=shadow;
      hidePlanes.forEach((o,i)=>o.visible=planes[i]);objects.forEach((g,i)=>g.mesh.material=original[i]);}
  }
  return {draw,settings,busy:()=>false,needsFrame:()=>!count,set(p){for(const [k,v] of Object.entries(p))if(k in settings&&Number.isFinite(v)){settings[k]=k==='steps'?Math.max(8,Math.min(64,Math.round(v))):v;uniforms[k].value=settings[k];}},
    state:()=>({settings:{...settings},samples:count?1:0,rendered:!!count,count,performance:{mode:'single frame',renderSize:dim.toArray(),steps:settings.steps,firstDrawMs:elapsed}})};
}

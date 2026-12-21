import * as THREE from 'three';

// Architectural linework uses the original, undeformed letter solids, before
// the fracture detail pass. Creases, rear edges and surface grids are separate.
export function prepareDrawing(g,pixel) {
  const shape=new THREE.BufferGeometry();
  shape.setAttribute('position',new THREE.Float32BufferAttribute(g.m.p,3));
  shape.setAttribute('normal',new THREE.Float32BufferAttribute(g.m.n,3));
  const outline=new THREE.EdgesGeometry(shape,30);
  const front=new THREE.LineSegments(outline,new THREE.LineBasicMaterial({
    color:pixel?0xffbe80:0xbceeff,transparent:true,opacity:.92,depthWrite:false,toneMapped:false
  }));
  const back=new THREE.LineSegments(outline,new THREE.LineDashedMaterial({
    color:0x9fbfff,transparent:true,opacity:.155,depthWrite:false,depthFunc:THREE.GreaterDepth,
    dashSize:.014,gapSize:.012,toneMapped:false
  }));
  back.computeLineDistances();front.renderOrder=3;back.renderOrder=1;
  back.visible=!pixel;
  g.mesh.add(front,back);
  g.mesh.geometry=g.fx.geometry=shape;
  const surface=new THREE.ShaderMaterial({
    defines:pixel?{PIXEL_ART:1}:{},
    uniforms:{emphasis:{value:0},fade:{value:1}},
    polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1,
    vertexShader:`
      varying vec3 local,normalLocal,viewN,viewP;
      void main(){
        local=position;normalLocal=normal;viewN=normalMatrix*normal;
        vec4 v=modelViewMatrix*vec4(position,1.);viewP=v.xyz;
        gl_Position=projectionMatrix*v;
      }`,
    fragmentShader:`
      varying vec3 local,normalLocal,viewN,viewP;
      uniform float emphasis,fade;
      float lineGrid(vec2 q){
        vec2 grad=max(fwidth(q),vec2(.0001));
        vec2 dist=abs(fract(q+.5)-.5)/grad;
        vec2 line=(1.-smoothstep(vec2(.08),vec2(.85),dist))*(1.-smoothstep(vec2(.28),vec2(.6),grad));
        return max(line.x,line.y);
      }
      void main(){
        vec3 n=normalize(viewN),a=abs(normalLocal);
        #ifdef PIXEL_ART
        // Four ordered thresholds keep the limited palette stable during rotation.
        float depth=smoothstep(-13.6,-10.45,viewP.z);
        float light=clamp(.20+.35*depth+.41*n.y-.20*n.x+.08*viewP.y+emphasis*.18,0.,1.);
        vec2 pix=mod(floor(gl_FragCoord.xy),2.);
        float t=(2.*mod(pix.x+pix.y,2.)+pix.y+.5)/4.;
        float shade=floor(light*7.+t);
        vec3 c=vec3(.105,.075,.10);
        if(shade>0.) c=vec3(.22,.115,.13);
        if(shade>1.) c=vec3(.39,.16,.14);
        if(shade>2.) c=vec3(.66,.21,.085);
        if(shade>3.) c=vec3(.94,.29,.05);
        if(shade>4.) c=vec3(1.,.445,.12);
        if(shade>5.) c=vec3(1.,.66,.33);
        if(shade>6.) c=vec3(1.,.86,.62);
        #else
        vec2 uv=a.y>.96?local.xz:(a.x>.96?local.zy:local.xy);

        vec2 cells=uv*16.;
        float grid=lineGrid(cells)*step(.96,max(a.x,max(a.y,a.z)));
        float depth=smoothstep(-13.4,-10.6,viewP.z);
        float light=smoothstep(-.9,1.1,viewP.y-.44*viewP.x);
        vec3 blue=mix(vec3(.068,.082,.205),vec3(.10,.25,.45),depth);
        vec3 violet=mix(vec3(.20,.14,.34),vec3(.09,.128,.265),light);
        vec3 c=mix(blue,violet,smoothstep(-.35,.5,n.x));
        c=mix(c,mix(vec3(.235,.32,.63),vec3(.18,.55,.71),light),max(n.y,0.));
        vec3 ink=mix(vec3(.67,.49,1.),vec3(.38,.95,1.),light);
        c+=ink*(grid*(.19+.09*depth+.2*emphasis)+.13*emphasis);
        vec2 d=abs(fract(cells/4.+.5)-.5)/max(fwidth(cells/4.),vec2(.0001));
        c+=ink*.47*(1.-smoothstep(.5,1.45,max(d.x,d.y)));
        #endif
        gl_FragColor=vec4(c,fade);
      }`
  });
  g.mesh.material.dispose();g.mesh.material=surface;
  g.drawing={surface,front,back,pixel};
}
export function updateDrawing(g,hover){
  const {surface,front,back,pixel}=g.drawing;
  const hot=hover===g.m.g||g.fx.material.uniforms.uHover.value>.25;
  surface.uniforms.emphasis.value=hot?1:0;
  surface.uniforms.fade.value=g.fade;
  front.material.opacity=(hot?1:(pixel ? .45 : .87))*g.fade;
  back.material.opacity=(hot ? .22 : .094)*g.fade;
}

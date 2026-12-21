import * as THREE from 'three';

// Sample the actual low-resolution scene only during brief signal breaks.
export function createSignal(){
  let start=-Infinity;
  const burst=()=>{start=performance.now()/1000};
  document.addEventListener('archive:signal',burst);
  document.querySelector('#discover')?.addEventListener('click',burst);
  const target=new THREE.WebGLRenderTarget(1,1,{minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter});
  target.texture.colorSpace=THREE.SRGBColorSpace;
  const camera=new THREE.OrthographicCamera(-1,1,1,-1,0,2);
  const material=new THREE.ShaderMaterial({
    depthWrite:false,depthTest:false,
    uniforms:{source:{value:target.texture},beat:{value:0}},
    vertexShader:`varying vec2 coords;
    void main(){coords=uv; gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`varying vec2 coords; uniform sampler2D source;uniform float beat;
    float rnd(float n){return fract(sin(n*29.23)*4281.77);}
    void main(){
      float row=floor(coords.y*94.),seed=row+floor(beat*21.)*17.;
      float shift=step(.89,rnd(seed))*(rnd(seed+9.)-.5)*.061;
      vec2 p=coords+vec2(shift,0.);
      vec4 col=texture2D(source,p);
      if(abs(shift)>.0005){
        vec4 offset=texture2D(source,coords-vec2(shift*.55,0.));
        col.gb=mix(col.gb,offset.gb,.78);
        col.a=max(col.a,offset.a*.68);
      }
      gl_FragColor=col;
      #include <colorspace_fragment>
    }`
  });
  const plane=new THREE.Mesh(new THREE.PlaneGeometry(2,2),material);
  plane.frustumCulled=false;
  return {draw(renderer,scene,view,time,progress){
    const age=time-start;
    if(age<0||age>.19||progress>.15)return false;
    target.setSize(renderer.domElement.width,renderer.domElement.height);
    material.uniforms.beat.value=age;
    renderer.setRenderTarget(target);
    renderer.render(scene,view);
    renderer.setRenderTarget(null);
    renderer.render(plane,camera);
    return true;
  }};
}

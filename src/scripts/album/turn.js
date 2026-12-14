// Roll a sheet around a moving, tilted cylinder. Length is conserved through
// the arc and the straight part on the reverse. Z buffering resolves the fold.
const vert = `
precision highp float;
attribute vec2 coord;
uniform float aspect,move,front;
varying vec2 uv;
varying vec3 profile;
void main(){
  uv=coord;
  vec2 p=(coord-.5)*vec2(1.,aspect);
  float a=.22*(1.-move)*cos(2.1*move)+.018;
  vec2 normal=vec2(cos(a),sin(a));
  float corner=dot(abs(normal),vec2(.5,.5*aspect));
  float radius=.066+.072*sin(3.14159*move);
  float hinge=mix(corner+.015,-corner-radius-.04,move);
  float reach=dot(p,normal)-hinge, height=0.,angle=0.;
  if(front>.5&&reach>0.){
    angle=min(3.077,reach/radius);
    float endLength=max(0.,reach-angle*radius);
    float along=radius*sin(angle)+endLength*cos(angle);
    height=radius*(1.-cos(angle))+endLength*sin(angle);
    p+=normal*(along-reach);
  }
  profile=vec3(reach,radius,angle);
  float w=1.-height*.24;
  gl_Position=vec4(p*vec2(2.,-2./aspect),front>.5?-height-.07:.15,w);
}`
const frag = `
precision highp float;
uniform sampler2D face,reversePrint,leaves;
uniform float front,clock,move,castShade;
varying vec2 uv;
varying vec3 profile;
void main(){
  float d=profile.x,r=profile.y,a=profile.z;
  float fold=cos(a);
  vec3 rgb;
  if(fold<0.){
    rgb=texture2D(reversePrint,uv).rgb;
    rgb*=.84+.16*abs(fold);
    rgb+=.06*pow(sin(a),6.);
  }else{
    rgb=texture2D(face,uv).rgb;
    {
      vec2 glade=vec2(.034,.02)+uv*vec2(.928,.95)+vec2(.019*cos(clock*.58+uv.y*8.),.012*sin(clock*.43+uv.x*8.));
      float shadow=texture2D(leaves,glade).r;
      rgb*=1.-vec3(.102,.094,.09)*shadow;
      rgb*=1.-.047*exp(-uv.x*149.)-.013*exp(-uv.x*30.);
    }
    if(front>.5){
      rgb*=1.-.18*sin(a)*sin(a);
      rgb+=.059*pow(max(0.,sin(a*2.44)),4.);
    }else if(castShade>.5){
      float amount=smoothstep(0.,.15,move)*(1.-smoothstep(.79,1.,move));
      float shade=(.47*exp(-max(0.,d-r)*12.)+.15*exp(-max(0.,d-r)*65.));
      rgb*=1.-amount*vec3(.88,.96,1.)*shade;
    }
  }
  gl_FragColor=vec4(rgb,1.);
}`

// Keep the mesh on the same GL context as the finale. Only the folding sheet
// needs a depth buffer, and its reverse is shared by all three turns.
export function pageTurn(gl, build, bind) {
  const u = build(vert, frag, 'face reversePrint leaves aspect move front clock castShade')
  gl.useProgram(u.program)
  gl.uniform1i(u.face, 0)
  gl.uniform1i(u.reversePrint, 1)
  gl.uniform1i(u.leaves, 4)
  const buf = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buf)
  const coords = [0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1],
    nx = 112,
    ny = 44
  for (let y = 0; y < ny; y++)
    for (let x = 0; x < nx; x++) {
      const l = x / nx,
        r = (x + 1) / nx,
        t = y / ny,
        b = (y + 1) / ny
      coords.push(l, t, r, t, r, b, l, t, r, b, l, b)
    }
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(coords), gl.STATIC_DRAW)
  const foldedVertexCount = coords.length / 2 - 6
  const id = gl.getAttribLocation(u.program, 'coord')
  return (items, i, t, clock) => {
    gl.useProgram(u.program)
    gl.bindBuffer(gl.ARRAY_BUFFER, buf)
    gl.enableVertexAttribArray(id)
    gl.vertexAttribPointer(id, 2, gl.FLOAT, false, 0, 0)
    gl.uniform1f(u.clock, clock)
    gl.uniform1f(u.move, t)
    gl.uniform1f(u.aspect, gl.drawingBufferHeight / gl.drawingBufferWidth)
    const turning = t > 0.0001 && t < 0.9999
    if (turning) {
      gl.enable(gl.DEPTH_TEST)
      gl.clear(gl.DEPTH_BUFFER_BIT)
    }
    gl.uniform1f(u.castShade, turning ? 1 : 0)
    bind(1, items[0].src) // Common reverse
    bind(0, items[t > 0.0001 ? i + 1 : i].src)
    gl.uniform1f(u.front, 0)
    gl.drawArrays(gl.TRIANGLES, 0, 6)
    if (turning) {
      bind(0, items[i].src)
      gl.uniform1f(u.front, 1)
      gl.drawArrays(gl.TRIANGLES, 6, foldedVertexCount)
      gl.disable(gl.DEPTH_TEST)
    }
    gl.disableVertexAttribArray(id)
  }
}

import { ease, lerp, limit, seed, smooth } from './math.js'
import { pageTurn } from './turn.js'
import { flat } from './flat.js'

// The paper remains stationary. Each photograph has a seeded pigment field,
// shared by the mask on the paper and the airborne particles in WebGL.
const mw = 384,
  mh = 832
function clouds() {
  const random = seed(87355),
    out = new Float32Array(mw * mh)
  for (const [scale, amplitude] of [
    [97, 0.116],
    [43, 0.115],
    [19, 0.082],
    [9, 0.056],
    [4, 0.043],
    [2, 0.034],
    [1, 0.052],
  ]) {
    const n = Math.ceil(mw / scale) + 2,
      m = Math.ceil(mh / scale) + 2
    const grid = Float32Array.from({ length: n * m }, () => amplitude * (random() - 0.5))
    for (let y = 0; y < mh; y++) {
      const j = Math.floor(y / scale),
        fy = smooth(y / scale - j)
      for (let x = 0; x < mw; x++) {
        const i = Math.floor(x / scale),
          fx = smooth(x / scale - i),
          k = j * n + i
        out[y * mw + x] += lerp(lerp(grid[k], grid[k + 1], fx), lerp(grid[k + n], grid[k + n + 1], fx), fy)
      }
    }
  }
  return out
}
let washNoise
function pigmentField(sheetData, index) {
  if (!washNoise) washNoise = clouds()
  const { canvas, hits, width } = sheetData,
    aspect = canvas.height / canvas.width
  const map = new Uint8Array(mw * mh * 4)
  const regions = hits.map((m) => ({ ...m, c: Math.cos(m.roll), s: Math.sin(m.roll) }))
  const night = index === 4
  const rand = seed(47219 + 147 * index),
    wind = index % 2 ? 1 : -1
  const noiseOffset = ((index * 181) % mh) * mw
  for (let y = 0; y < mh; y++) {
    const v = (y + 0.5) / mh,
      py = v * width * aspect
    for (let x = 0; x < mw; x++) {
      const u = (x + 0.5) / mw,
        addr = y * mw + x,
        k = addr * 4
      let dist = 5,
        localX = 0,
        localY = 0
      if (night) {
        localX = (u - 0.5) * 2
        localY = (v - 0.49) * 1.93
        dist = Math.min(1, Math.sqrt(0.59 * localX * localX + 0.64 * localY * localY))
      } else {
        for (const rect of regions) {
          const dx = u * width - rect.x,
            dy = py - rect.y
          const a = (2 * (rect.c * dx + rect.s * dy)) / rect.w,
            b = (2 * (rect.c * dy - rect.s * dx)) / rect.h
          const edge = Math.max(Math.abs(a), Math.abs(b))
          if (edge < dist) {
            dist = edge
            localX = a
            localY = b
          }
        }
      }
      // Smooth whole-line fades outside the photographs prevent broken glyphs.
      const photograph = night ? 1 : 1 - ease(dist, 1.005, 1.095)
      const radial = Math.sqrt(0.53 * localX * localX + 0.65 * localY * localY)
      const intact = 1 - limit(0.63 * radial + 0.37 * dist)
      const noise = washNoise[(addr + noiseOffset) % washNoise.length]
      const eddy = Math.sin(7.7 * v + u * 3.1 + index * 0.8) * 0.017
      const rim = night ? 0 : 0.088 * ease(dist, 0.79, 1.03)
      const delay =
        0.185 +
        0.224 * intact +
        0.062 * wind * localX -
        0.045 * localY +
        eddy +
        noise * (night ? 0.83 : 1.12) -
        rim
      const calm = night ? 1 - ease(v, 0.54, 0.76) : ease(radial, 0.26, 0.76)
      map[k] = Math.round(255 * limit((Math.min(0.452, Math.max(0.115, delay)) - 0.08) / 0.4))
      map[k + 1] = Math.round(photograph * 255)
      map[k + 2] = Math.round(calm * 255)
      map[k + 3] = Math.floor(rand() * 256)
    }
  }
  // Stratified samples are fixed to image coordinates. No fresh randomness is
  // introduced per frame, so a backward swipe gathers the exact same flecks.
  const points = []
  const density = night ? 1.11 : 1
  const nx = Math.round(195 * density),
    ny = Math.round(nx * aspect)
  for (let y = 0; y < ny; y++) {
    for (let x = 0; x < nx; x++) {
      const u = (x + rand()) / nx,
        v = (y + rand()) / ny
      const k = (Math.floor(v * mh) * mw + Math.floor(u * mw)) * 4
      if (map[k + 1] < 230 || (night && (v > 0.68 || v < 0.03))) continue
      const time = 0.08 + (0.4 * map[k]) / 255
      const angle = rand() * 2 * Math.PI
      const grain = rand()
      points.push(u, v, time, grain, Math.cos(angle), Math.sin(angle), rand(), rand())
    }
  }
  return { map, points: new Float32Array(points) }
}
const screenVertex = `
precision highp float;
attribute vec2 a;
varying vec2 uv;
void main(){
  uv=a;
  gl_Position=vec4(a*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
}`
const fadeFragment = `
precision highp float;
varying vec2 uv;
uniform sampler2D art;
uniform float opacity;
void main(){
  vec3 paper=vec3(255.,253.,248.)/255.;
  gl_FragColor=vec4(mix(paper,texture2D(art,uv).rgb,opacity),1.);
}`
const screenFragment = `
precision highp float;
varying vec2 uv;
uniform sampler2D art0,art1,delay0,delay1,leaves;
uniform float phase,clock,night0,night1;
uniform vec3 tint0,tint1;
float hash(vec2 p){return fract(sin(dot(p,vec2(23.327,17.47)))*2255.85);}
vec3 illuminate(vec3 rgb,float night){
  if(night>.0){
    vec2 b=uv*vec2(30.,62.);
    float f=hash(floor(b));
    float line=1.-smoothstep(.04,.132,abs(abs(uv.x-.5)-(.48-uv.y*.903)));
    float star=(1.-smoothstep(.0,.147,length(fract(b)-.5)))*step(.58,f);
    rgb+=vec3(1.,.88,.65)*max(0.,sin(clock*2.+31.*f))*star*line*.80*(1.-smoothstep(.39,.47,uv.y))*night;
  }
  if(night<1.){
    vec2 p=vec2(.034,.02)+uv*vec2(.928,.95)+vec2(.019*cos(clock*.58+uv.y*8.),.012*sin(clock*.43+uv.x*8.));
    float shadow=texture2D(leaves,p).r;
    rgb*=1.-vec3(.102,.094,.09)*shadow*(1.-night);
    rgb*=1.-(.047*exp(-uv.x*149.)+.013*exp(-uv.x*30.))*(1.-night);
  }
  return rgb;
}
// A thin wash of colour lingers after the more granular coat has lifted.
float pigment(vec4 field,float t){
  float edge=.08+.4*field.r;
  float spread=mix(.125,.062,field.b);
  float fine=field.a-.5;
  float grains=1.-smoothstep(-spread,spread,t-edge-.079*fine);
  float wash=1.-smoothstep(-.135,.226,t-edge);
  float silhouette=1.-smoothstep(.16,.485,t);
  float ink=(grains*.70+wash*.30)*(.57+.43*silhouette);
  float type=1.-smoothstep(.032,.337,t);
  return mix(type,ink,field.g);
}
void main(){
  vec3 rgb;
  float n=night0;
  if(phase<=.0001){
    rgb=texture2D(art0,uv).rgb;
  }else if(phase>=.9999){
    rgb=texture2D(art1,uv).rgb;n=night1;
  }else{
    vec4 m=texture2D(delay0,uv),v=texture2D(delay1,uv);
    float f=pigment(m,phase),g=pigment(v,1.-phase);
    float stock=smoothstep(.17,.85,phase);
    if(night1>.5){
      // The aisle emerges from indigo dusk. Keep luminous points soft as
      // the underlying paper goes dark. The ceremony text resolves last.
      stock=smoothstep(.385,.838,phase);
      float lights=1.-smoothstep(.515,.693,uv.y);
      g=mix(smoothstep(.71,.95,phase),g,lights);
    }
    n=mix(night0,night1,stock);
    vec3 paper=mix(tint0,tint1,stock);
    vec3 first=texture2D(art0,uv).rgb,second=texture2D(art1,uv).rgb;
    rgb=mix(mix(paper,first,f),second,g);
  }
  gl_FragColor=vec4(illuminate(rgb,n),1.);
}`
// Each point detaches at its own local pigment threshold and travels in 3D.
// The larger few roll like translucent paper slivers, the rest diffuse as dust.
const dustVertex = `
precision highp float;
attribute vec4 home;
attribute vec4 seed4;
uniform sampler2D source;
uniform float age,aspect,direction,width,channel,isNight;
varying vec4 colour;
varying vec3 shape;
void main(){
  vec2 uv=home.xy;
  float offset=home.z;
  float grain=home.w;
  float life=.22+.197*seed4.z;
  float f=(age-offset+.054+grain*.036)/life;
  if(f<0.||f>=1.){
    gl_Position=vec4(2.,2.,0.,1.);
    gl_PointSize=1.;colour=vec4(0.);shape=vec3(0.);return;
  }
  float t=f*f*(2.-f);
  float phi=uv.x*4.3+uv.y*7.8+channel*2.8;
  float river=sin(phi+f*1.8);
  vec2 flow=vec2(.064+.152*river+.13*seed4.x,-.26+.117*cos(phi+uv.y*4.)+seed4.y*.103);
  vec2 wobble=vec2(cos(phi*2.+f*4.+seed4.z),sin(phi*1.2+f*4.+seed4.w));
  vec2 point=(uv-.5)*vec2(1.,aspect);
  float drift=t*(.41+1.38*seed4.w);
  point+=(direction*flow+.054*wobble)*drift+.024*seed4.xy*f;
  float z=(seed4.z-.26)*.58*t;
  float w=1.-z*.54;
  gl_Position=vec4(point*vec2(2.,-2./aspect),-z,w);
  float chunk=smoothstep(.73,1.,grain);
  float fleck=.78+1.63*grain+chunk*1.46;
  float glow=smoothstep(.945,.998,seed4.z)*chunk*t;
  gl_PointSize=max(1.,(width/390.)*(fleck*(1.-.33*f)+13.*glow)/w);
  vec3 pigment=texture2D(source,uv).rgb;
  float lift=clamp(.062+.48*t+.14*seed4.z,0.,1.);
  vec3 ember=vec3(.93,.737,.415);
  float glint=smoothstep(.89,.995,seed4.w);
  vec3 col=mix(pigment,vec3(.994,.963,.868),lift);
  col=mix(col,ember,glint*.55);
  if(isNight>.5)col=mix(col,mix(ember,vec3(1.,.967,.816),seed4.z),.65);
  float alpha=smoothstep(.0,.19,f)*(1.-smoothstep(.31,1.,f));
  alpha*=mix(.80,.35,glow)*(.62+.38*grain);
  colour=vec4(col,alpha);
  shape=vec3(phi+seed4.x*5.+f*(2.1+seed4.w*5.),.59+.38*abs(cos(seed4.y*5.+f*3.)),glow);
}`
const dustFragment = `
precision mediump float;
varying vec4 colour;
varying vec3 shape;
void main(){
  vec2 q=gl_PointCoord*2.-1.;
  float c=cos(shape.x),s=sin(shape.x);
  vec2 p=mat2(c,s,-s,c)*q;
  p.y/=mix(shape.y,1.,shape.z);
  float d=length(p)+.14*p.x*p.y;
  float alpha=(1.-smoothstep(.37,.995,d));
  alpha=mix(alpha,exp(-3.4*d*d),shape.z);
  gl_FragColor=vec4(colour.rgb,colour.a*alpha);
}`
export function createRenderer(el, minimal = false) {
  const opts = { alpha: false, antialias: true, depth: true, stencil: false, powerPreference: 'low-power' }
  const v2 = el.getContext('webgl2', opts),
    gl = v2 || el.getContext('webgl', opts)
  if (!gl) return flat(el, minimal)
  if (!gl.getParameter(gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS)) throw Error('No vertex texture samplers')
  const use = (p) => gl.useProgram(p.program)
  function build(v, f, names) {
    const program = gl.createProgram()
    for (let [type, src] of [
      [gl.VERTEX_SHADER, v],
      [gl.FRAGMENT_SHADER, f],
    ]) {
      if (v2)
        src =
          '#version 300 es\n' +
          (type === gl.VERTEX_SHADER
            ? src.replaceAll('attribute', 'in').replaceAll('varying', 'out')
            : 'out highp vec4 outColor;\n' +
              src.replaceAll('varying', 'in').replace('gl_FragColor', 'outColor'))
      if (v2) src = src.replaceAll('texture2D', 'texture')
      const shader = gl.createShader(type)
      gl.shaderSource(shader, src)
      gl.compileShader(shader)
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader))
      gl.attachShader(program, shader)
      gl.deleteShader(shader)
    }
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program))
    const result = { program }
    for (const name of names.split(' ')) result[name] = gl.getUniformLocation(program, name)
    return result
  }
  const base = build(
    screenVertex,
    screenFragment,
    'art0 art1 delay0 delay1 leaves phase night0 night1 clock tint0 tint1',
  )
  const dust = build(dustVertex, dustFragment, 'age aspect direction width channel source isNight')
  const bind = (i, t) => {
    gl.activeTexture(gl.TEXTURE0 + i)
    gl.bindTexture(gl.TEXTURE_2D, t)
  }
  const fold = minimal ? null : pageTurn(gl, build, bind)
  const fade = minimal ? build(screenVertex, fadeFragment, 'art opacity') : null
  if (fade) {
    use(fade)
    gl.uniform1i(fade.art, 0)
    fade.position = gl.getAttribLocation(fade.program, 'a')
  }
  use(base)
  ;['art0', 'art1', 'delay0', 'delay1', 'leaves'].forEach((key, index) => gl.uniform1i(base[key], index))
  use(dust)
  gl.uniform1i(dust.source, 0)
  const screen = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, screen)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW)
  const a = gl.getAttribLocation(base.program, 'a'),
    home = gl.getAttribLocation(dust.program, 'home'),
    seeds = gl.getAttribLocation(dust.program, 'seed4')
  function texture(src, typed = false, mips = false) {
    const tex = gl.createTexture()
    bind(0, tex)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, v2 && mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR)
    if (typed) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, mw, mh, 0, gl.RGBA, gl.UNSIGNED_BYTE, src)
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src)
    if (v2 && mips) gl.generateMipmap(gl.TEXTURE_2D)
    return tex
  }
  let items = [],
    shade
  function setPages(pages, light) {
    for (const d of items) {
      gl.deleteTexture(d.src)
      if (d.field) {
        gl.deleteTexture(d.field)
        gl.deleteBuffer(d.vbo)
      }
    }
    if (!shade) shade = texture(light)
    items = pages.map((page, i) => {
      // Only the flower path and the hall need particle data.
      const src = texture(page.canvas, false, !minimal && i < 3)
      if (i < 3) return { src }
      const { map, points } = pigmentField(page, i)
      const vbo = gl.createBuffer()
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo)
      gl.bufferData(gl.ARRAY_BUFFER, points, gl.STATIC_DRAW)
      const rgb = page.stock.match(/[0-9a-f]{2}/gi).map((v) => parseInt(v, 16) / 255)
      return { src, field: texture(map, true), tint: rgb, vbo, count: points.length / 8 }
    })
    bind(4, shade)
  }
  function scatter(i, t, dir) {
    if (t < 0.015 || t > 0.84) return
    const d = items[i]
    bind(0, d.src)
    gl.bindBuffer(gl.ARRAY_BUFFER, d.vbo)
    gl.vertexAttribPointer(home, 4, gl.FLOAT, false, 32, 0)
    gl.vertexAttribPointer(seeds, 4, gl.FLOAT, false, 32, 16)
    gl.uniform1f(dust.age, t)
    gl.uniform1f(dust.channel, i)
    gl.uniform1f(dust.isNight, +(i === 4))
    gl.uniform1f(dust.direction, dir)
    gl.drawArrays(gl.POINTS, 0, d.count)
  }
  function drawScreen(position) {
    gl.bindBuffer(gl.ARRAY_BUFFER, screen)
    gl.enableVertexAttribArray(position)
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    gl.disableVertexAttribArray(position)
  }
  function render(i, t, clock) {
    const j = Math.min(4, i + 1),
      left = items[i],
      right = items[j]
    gl.viewport(0, 0, el.width, el.height)
    if (i < 3) {
      if (fold) return fold(items, i, t, clock)
      // Switch prints at zero opacity. Only the midpoint is bare paper.
      use(fade)
      bind(0, t < 0.5 ? left.src : right.src)
      gl.uniform1f(fade.opacity, Math.abs(2 * t - 1))
      return drawScreen(fade.position)
    }
    use(base)
    gl.uniform1f(base.clock, clock)
    gl.uniform1f(base.phase, t)
    gl.uniform1f(base.night0, +(i === 4))
    gl.uniform1f(base.night1, +(j === 4))
    gl.uniform3fv(base.tint0, left.tint)
    gl.uniform3fv(base.tint1, right.tint)
    bind(0, left.src)
    bind(1, right.src)
    bind(2, left.field)
    bind(3, right.field)
    drawScreen(a)
    if (t > 0 && t < 1 && i !== 4) {
      use(dust)
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
      gl.enableVertexAttribArray(home)
      gl.enableVertexAttribArray(seeds)
      gl.uniform1f(dust.aspect, el.height / el.width)
      gl.uniform1f(dust.width, el.width)
      scatter(i, t, 1)
      scatter(j, 1 - t, -1)
      gl.disableVertexAttribArray(home)
      gl.disableVertexAttribArray(seeds)
      gl.disable(gl.BLEND)
    }
  }
  el.dataset.mode = v2 ? 'WebGL 2' : 'WebGL'
  return { render, setPages }
}

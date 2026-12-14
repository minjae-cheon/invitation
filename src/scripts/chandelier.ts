// The painting and caption are ordinary HTML. Only the brief glints above the
// aisle use WebGL. Each point has a distance, a side, a phase and a brightness.
const vertex = `
  attribute vec4 light;
  uniform vec2 crop;
  uniform float wide, offset, seconds, size;
  varying float brightness;
  void main() {
    float p = light.x;
    float phase = light.z;
    float edge = (1.0 - .9*p) * light.y;
    float x = mix(.044 + .404*p, .459*p, wide);
    float y = mix(.526*p, .030 + .549*p, wide);
    x += edge * mix(.17, .084, wide);
    if (light.w > 0.) x = 1.0 - x - .015*p*(1.0-wide);
    vec2 pos = (vec2(x,1.0-y) * 2.0 - 1.0) * crop;
    pos.y += offset;
    gl_Position = vec4(pos, 0., 1.);

    float front = seconds * .83 - .25;
    float wave = exp(-85.0 * (p-front) * (p-front));
    float twinkle = pow(.5+.5*sin(phase + seconds*(2.1+abs(light.w))), 6.);
    brightness = smoothstep(p-.15,p,front) * (.05+.76*twinkle+.82*wave)
      * (1.-smoothstep(10.,12.,seconds));
    gl_PointSize = max(1.,size * (.02+.09*abs(light.w)) * (1.-.68*p) * (1.+wave));
  }
`
const fragment = `
  precision mediump float;
  varying float brightness;
  void main() {
    vec2 q = abs(gl_PointCoord*2.0-1.0);
    float r = length(q);
    float falloff = max(0.,1.-r);
    float rays = exp(-min(q.x,q.y)*48.)*falloff*falloff;
    float alpha = min(1., (pow(falloff,3.)*.98+rays)*brightness);
    vec3 tint = mix(vec3(1.,.73,.35),vec3(1.,1.,.97),1.-smoothstep(.04,.48,r));
    gl_FragColor = vec4(tint*alpha, alpha);
  }
`

function renderer(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl', { antialias: false, depth: false, powerPreference: 'low-power' })
  if (!gl) return null
  const program = gl.createProgram()
  if (!program) return null
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(type)
    if (!shader) return null
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program)
    return null
  }
  gl.useProgram(program)
  const data = new Float32Array(340 * 4)
  for (let i = 0; i < data.length; i += 4) {
    data[i] = Math.random()
    data[i+1] = Math.random() - .5
    data[i+2] = Math.random() * Math.PI * 2
    data[i+3] = (i % 8 ? 1 : -1) * Math.random()
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW)
  const a = gl.getAttribLocation(program, 'light')
  gl.vertexAttribPointer(a, 4, gl.FLOAT, false, 0, 0)
  gl.enableVertexAttribArray(a)
  gl.enable(gl.BLEND)
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
  const crop = gl.getUniformLocation(program, 'crop')
  const wide = gl.getUniformLocation(program, 'wide')
  const offset = gl.getUniformLocation(program, 'offset')
  const seconds = gl.getUniformLocation(program, 'seconds')
  const size = gl.getUniformLocation(program, 'size')
  const landscape = matchMedia('(min-aspect-ratio: 1/1)')
  return (t: number) => {
    // Match the object-fit crop of the two paintings without reading the image.
    const aspect = canvas.clientWidth / canvas.clientHeight
    const ratio = (landscape.matches ? 1672/941 : 941/1672) / aspect
    const scale = Math.min(devicePixelRatio, 2, 1500/Math.max(canvas.clientWidth, canvas.clientHeight))
    const w = Math.round(canvas.clientWidth * scale)
    const h = Math.round(canvas.clientHeight * scale)
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w
      canvas.height = h
      gl.viewport(0, 0, w, h)
    }
    gl.uniform1f(size, Math.min(w,h))
    gl.uniform2f(crop, Math.max(1,ratio), Math.max(1,1/ratio))
    gl.uniform1f(wide, Number(landscape.matches))
    gl.uniform1f(offset, aspect >= 2 ? .36*(1/ratio-1) : 0)
    gl.uniform1f(seconds, t)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.drawArrays(gl.POINTS, 0, data.length / 4)
  }
}

export function chandelier(canvas: HTMLCanvasElement) {
  let draw: ReturnType<typeof renderer> | undefined
  let running = false
  let request = 0
  let start = 0
  let last = 0

  function frame(now: number) {
    if (!running || !draw) return
    const seconds = (now - start) / 1000
    if (now-last >= 1000/30 || seconds >= 12) {
      draw(seconds)
      last = now
    }
    if (seconds < 12) request = requestAnimationFrame(frame)
  }
  function show(visible: boolean) {
    if (running === visible) return
    running = visible
    cancelAnimationFrame(request)
    if (!visible) return
    if (draw === undefined) draw = renderer(canvas)
    if (draw) {
      start = performance.now()
      request = requestAnimationFrame(frame)
    }
  }
  return { show }
}

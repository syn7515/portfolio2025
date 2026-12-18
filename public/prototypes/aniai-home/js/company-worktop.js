const stage = document.querySelector('html[data-tone][data-wide] .company-worktop');
if (stage) {
  // 2026-12-16: the same bytes as media/hand-pose.bin, base64 in JSON (the artifact host serves no .bin)
  fetch('media/hand-pose.json?v=d9058942')
    .then(response => {
      if (!response.ok) throw new Error(response.statusText);
      return response.json();
    })
    .then(data => Uint8Array.from(atob(data.b64), c => c.charCodeAt(0)).buffer)
    .then(mesh => mountWorktop(stage, mesh))
    .catch(error => console.warn('Worktop fallback', error));
}

function mountWorktop(stage, mesh) {
  const canvas = stage.querySelector('canvas');
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false });
  if (!gl) return;

  const vertex = `#version 300 es
    void main() {
      vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
      gl_Position = vec4(p * 2. - 1., 0., 1.);
    }`;
  const fragment = `#version 300 es
    precision highp float;
    uniform vec2 resolution;
    uniform float time;
    uniform sampler2D handShadow, font;
    uniform vec2 cell; // glyph cell in canvas pixels; 0 = the plain shaded picture
    out vec4 color;

    // The camera sees the worktop at z=0. Trace rays toward the light through the hand and tooling above it.
    const vec3 light = normalize(vec3(-.33, .22, 1.));
    float capsule(vec3 point, vec3 a, vec3 b, float r0, float r1, float edgeScale) {
      vec3 axis = b - a, offset = point - a;
      float alongLight = dot(axis, light);
      float joint = clamp((dot(axis, offset) - alongLight * dot(offset, light))
        / max(.001, dot(axis, axis) - alongLight * alongLight), 0., 1.);
      vec3 toAxis = offset - joint * axis;
      float depth = max(0., -dot(toAxis, light));
      float distance = length(toAxis + light * depth);
      float edge = (.015 + depth * .078) * edgeScale;
      float radius = mix(r0, r1, joint);
      return 1. - smoothstep(radius - edge, radius + edge, distance);
    }

    float toolBlock(vec3 point, vec3 center, vec3 halfSize, float turn, float edgeScale) {
      vec3 offset = point - center;
      mat2 rotation = mat2(cos(turn), -sin(turn), sin(turn), cos(turn));
      offset.xy = rotation * offset.xy;
      vec3 ray = vec3(rotation * light.xy, light.z);
      // Round the penumbra around the projection of the front and rear faces of the solid block.
      vec2 atFront = offset.xy + ray.xy * ((halfSize.z - offset.z) / ray.z);
      vec2 atBack = offset.xy + ray.xy * ((-halfSize.z - offset.z) / ray.z);
      vec2 span = atFront - atBack;
      vec2 closest = atBack - span * clamp(dot(atBack, span) / max(dot(span, span), .001) * -1., 0., 1.);
      vec2 edge = abs(closest) - halfSize.xy + .035;
      float distance = length(max(edge, 0.)) + min(max(edge.x, edge.y), 0.) - .035;
      float blur = (.023 + center.z * .074) * edgeScale;
      return 1. - smoothstep(-blur, blur, distance);
    }

    float hand(vec2 point) {
      vec2 uv = (point + vec2(4., 1.)) / vec2(4.5, 2.25);
      float softness = mix(1.9, 3.6, smoothstep(.1, 2.4, -point.x));
      return textureLod(handShadow, uv, softness).r;
    }

    float robot(vec3 p, float response) {
      // The gripper follows the hand with a slight delay and opens around the same point.
      p.xy += vec2(.31 + .14 * response, -.15);
      float jaw = .035 * response;
      float shadow = toolBlock(p, vec3(2.86,.61,1.05), vec3(1.36,.16,.16), .43, 1.);
      shadow = max(shadow, toolBlock(p, vec3(1.51,.05,.82), vec3(.37,.31,.20), .18, 1.));
      shadow = max(shadow, toolBlock(p, vec3(1.12,-.04,.73), vec3(.24,.26,.14), .05, 1.));
      shadow = max(shadow, capsule(p, vec3(.99,.075+jaw,.66), vec3(.63,.08+jaw,.59), .094,.078,.62));
      shadow = max(shadow, capsule(p, vec3(.63,.08+jaw,.59), vec3(.365,-.035+jaw,.51), .078,.045,.62));
      shadow = max(shadow, capsule(p, vec3(.99,-.24-jaw,.66), vec3(.63,-.25-jaw,.59), .094,.078,.62));
      return max(shadow, capsule(p, vec3(.63,-.25-jaw,.59), vec3(.365,-.195-jaw,.51), .078,.045,.62));
    }

    float grain(vec2 p) {
      return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453);
    }

    // light on the worktop at one point of the canvas, without the per-pixel finish (the lettering samples it per glyph cell)
    float levelAt(vec2 frag) {
      vec2 uv = frag / resolution; // lettering: the box is taller, so the picture sits a little below its middle, clear of the copy
      vec2 p = (uv - vec2(.5, cell.x > 0. ? .40 : .48)) * 8.0 * vec2(1., resolution.y / resolution.x);
      float phase = time * .84;
      float response = smoothstep(-.95, .82, cos(phase - .32));
      float occlusion = max(hand(p), robot(vec3(p, 0.), response));
      float strip = p.y + .22 * p.x + .085;
      float reflection = exp(-strip * strip * 2.25 - p.x * p.x * .082);
      return reflection * mix(1.27, .13, occlusion);
    }

    void main() {
      if (cell.x > 0.) {
        // Lettering, as on the home hero (home-kitchen.js asciiPass): a screen-aligned grid of monospace glyphs,
        // the glyph picked by the light in its cell, edges inside a cell pushed a step brighter. Same glyph ramp, weights and red.
        vec2 g = gl_FragCoord.xy / cell, c = (floor(g) + .5) * cell, r = .24 * cell;
        vec4 v = vec4(levelAt(c + r), levelAt(c - r), levelAt(c + vec2(r.x, -r.y)), levelAt(c + vec2(-r.x, r.y))) / 1.27;
        float edge = max(max(v.x, v.y), max(v.z, v.w)) - min(min(v.x, v.y), min(v.z, v.w));
        float light = min(1., dot(v, vec4(.25)) + .38 * edge);
        float id = floor(light * 10. + .5);
        vec2 local = (fract(g) - .5) * vec2(.64, -1.) + .5;
        float ink = texture(font, vec2((id + local.x) / 11., local.y)).a;
        float tone = light * .08 + ink * (.14 + .43 * light);
        color = vec4(vec3(.9, .46, .4) * tone /* 2026-12-16 lighter, same hue: was .88,.37,.3 */ /* 2026-12-16 a little less saturated, as on the home hero: was 1,.34,.25 */, 1.);
        return;
      }
      float brushing = grain(vec2(floor(gl_FragCoord.x / 19.), gl_FragCoord.y));
      float finish = .90 + .07 * brushing + .09 * grain(gl_FragCoord.xy);
      color = vec4(vec3(.70,.31,.21) * levelAt(gl_FragCoord.xy) * finish, 1.);
    }`;
  function link(vs, fs) {
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    return program;
  }

  // Godot XR Tools hand_l.gltf by Miodrag Sejic (CC0, revision 6fc5361).
  // Two joint poses baked into interleaved XYZ pairs, followed by the original triangle indices.
  const program = link(vertex, fragment);
  const caster = link(`#version 300 es
    layout(location=0) in vec3 reach;
    layout(location=1) in vec3 rest;
    uniform float time;
    void main() {
      float approach = smoothstep(-.95, .82, cos(time * .84));
      vec3 position = mix(rest, reach, approach);
      vec2 projected = position.xy - position.z * vec2(-.33,.22);
      vec2 uv = (projected + vec2(4.,1.)) / vec2(4.5,2.25);
      gl_Position = vec4(uv * 2. - 1., 0., 1.);
    }`, `#version 300 es
    precision mediump float;
    out vec4 mask;
    void main() { mask = vec4(1.); }`);
  const poseTime = gl.getUniformLocation(caster, 'time');
  const geometry = gl.createVertexArray();
  gl.bindVertexArray(geometry);
  const count = new DataView(mesh).getUint32(0, true);
  const indices = new Uint16Array(mesh, 4 + count * 24);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mesh, 4, count * 6), gl.STATIC_DRAW);
  for (const location of [0, 1]) {
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, 3, gl.FLOAT, false, 24, location * 12);
  }
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
  gl.bindVertexArray(null);

  const shadow = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, shadow);
  gl.texStorage2D(gl.TEXTURE_2D, 5, gl.R8, 1024, 512);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const target = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, target);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, shadow, 0);
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) return;
  gl.useProgram(program);
  gl.uniform1i(gl.getUniformLocation(program, 'handShadow'), 0);
  // Lettering (2026-12-16): the picture resolved into glyphs like the home hero. ASCII = false brings the shaded picture back.
  const ASCII = true, cell = gl.getUniformLocation(program, 'cell');
  if (ASCII) {
    const glyphs = ' .:-=+ox%#@', tile = 32, atlas = document.createElement('canvas');
    atlas.width = glyphs.length * tile; atlas.height = tile;
    const ctx = atlas.getContext('2d');
    ctx.fillStyle = 'white'; ctx.font = 'bold 29px monospace'; ctx.textAlign = 'center';
    [...glyphs].forEach((c, i) => ctx.fillText(c, (i + .5) * tile, 25));
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas);
    gl.activeTexture(gl.TEXTURE0); // the hand's shadow map stays bound on unit 0
    gl.uniform1i(gl.getUniformLocation(program, 'font'), 1);
    stage.classList.add('is-ascii');
  }
  const resolution = gl.getUniformLocation(program, 'resolution');
  const time = gl.getUniformLocation(program, 'time');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let raf = 0, visible = false, lost = false, drawnAt = 0;

  const draw = (seconds = 0) => {
    if (lost) return;
    gl.bindFramebuffer(gl.FRAMEBUFFER, target);
    gl.viewport(0, 0, 1024, 512);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(caster);
    gl.uniform1f(poseTime, seconds);
    gl.bindVertexArray(geometry);
    gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_SHORT, 0);
    gl.bindVertexArray(null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.useProgram(program);
    gl.uniform1f(time, seconds);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  const resize = () => {
    if (lost) return;
    const { width, height } = stage.getBoundingClientRect();
    if (!width || !height) return;
    const pixelRatio = Math.min(devicePixelRatio || 1, 1.5, 1200 / width);
    const w = Math.round(width * pixelRatio), h = Math.round(height * pixelRatio);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w; canvas.height = h;
    }
    gl.uniform2f(resolution, w, h);
    if (ASCII) { // the home hero's cell: clamp(viewport width / 205, 4.5, 8) CSS px wide, 1.52 times as tall
      const size = Math.min(8, Math.max(4.5, innerWidth / 205)) * w / width;
      gl.uniform2f(cell, size, size * 1.52);
    }
    draw(motion.matches ? 0 : performance.now() / 1000);
    stage.classList.add('is-live');
  };
  const tick = now => {
    if (now - drawnAt >= 1000 / 30) {
      draw(now / 1000);
      drawnAt = now;
    }
    raf = requestAnimationFrame(tick);
  };
  const update = () => {
    cancelAnimationFrame(raf);
    raf = 0;
    if (visible && !lost && !document.hidden && !motion.matches) raf = requestAnimationFrame(tick);
  };
  new ResizeObserver(resize).observe(stage);
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; update(); }).observe(stage);
  document.addEventListener('visibilitychange', update);
  motion.addEventListener('change', () => { if (motion.matches) draw(); update(); });
  canvas.addEventListener('webglcontextlost', () => {
    lost = true;
    stage.classList.remove('is-live');
    update();
  });
  resize();
}

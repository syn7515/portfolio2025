/* Bento films drawn as ASCII (2026-12-17, home bento mockup — see CLAUDE.md "홈 벤토 영상 목업").
   Each cell gets a canvas over its film. A shader reads the film, and per glyph cell picks a mark from the site's ramp
   (' .:-=+ox%#@', the loading cover / home hero / company text) by brightness: ink on the page colour. A sweep blends that into the real
   film from the top down, like the product hero's reveal.
     mode 'reveal' — every cell starts as ASCII and resolves into the film once, a step apart, when it scrolls in; then the canvas goes away.
     mode 'turn'   — one cell at a time is the real film, the rest stay ASCII (still moving). The turn moves every few seconds; pointing at a
                     cell (fine pointers) takes the turn. Leaving cells sweep back to ASCII from the bottom up.
   One WebGL1 context per cell; cells off screen are not drawn. */
(function () {
  var RAMP = ' .:-=+ox%#@', NG = RAMP.length;
  var VS = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
  var FS = [
    'precision mediump float;',
    'uniform sampler2D uVid,uAtlas;uniform vec2 uRes,uCell,uCover;uniform float uP,uSoft,uNG,uHas,uDir,uDis,uT;uniform vec3 uBg,uInk;',
    'vec3 vid(vec2 uv){return texture2D(uVid,(uv-.5)*uCover+.5).rgb;}',
    'void main(){',
    ' vec2 fc=gl_FragCoord.xy,uv=fc/uRes;',
    ' vec2 cell=floor(fc/uCell),cc=(cell+.5)*uCell/uRes;',
    ' vec3 cv=uHas>.5?vid(cc):vec3(0.);float l=smoothstep(.12,.92,dot(cv,vec3(.299,.587,.114)));/* spread the mid-greys so the forms read, not a uniform mesh */',
    ' float gi=floor(clamp(l,0.,.999)*uNG);vec2 ic=fract(fc/uCell);',
    ' float g=texture2D(uAtlas,vec2((gi+ic.x)/uNG,ic.y)).a;',
    ' vec3 asc=mix(uBg,uInk,g*(.45+.55*l));',
    // sweep: top down when revealing (uDir 1), bottom up when going back (uDir -1, same shape mirrored)
    ' float ty=uDir>0.?1.-uv.y:uv.y;float k=clamp((uP*(1.+uSoft)-ty)/uSoft,0.,1.);k=k*k*(3.-2.*k);',
    // (2026-12-17 "위에서 스와이프 별로") dissolve: each glyph cell switches on its own at a random moment, flickering through the ramp just
    // before it turns into film - the loading cover's decode, cell by cell
    // (2026-12-17 "디졸브 별로, 덜 눈에 띄게") fade: the whole cell cross-fades, glyphs thinning out as the film comes up - no edge, no flicker
    ' if(uDis>1.5){k=uP*uP*(3.-2.*uP);}',
    ' else if(uDis>.5){float r=fract(sin(dot(cell,vec2(12.9898,78.233)))*43758.5453);k=clamp((uP*1.25-r)/.25,0.,1.);',
    '  if(k>0.&&k<1.){float fl=fract(sin(dot(cell+floor(uT*22.),vec2(39.3468,11.135)))*24634.6345);gi=floor(fl*uNG);',
    '   g=texture2D(uAtlas,vec2((gi+ic.x)/uNG,ic.y)).a;asc=mix(uBg,min(uInk*1.25,vec3(1.)),g);k=k>.7?1.:0.;}}',
    ' vec3 col=uHas>.5?mix(asc,vid(uv),k):uBg;',
    ' gl_FragColor=vec4(col,1.);}'
  ].join('\n');

  function atlas() {
    var c = document.createElement('canvas'), w = 24, h = 36; c.width = w * NG; c.height = h;
    var x = c.getContext('2d'); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = '600 26px ui-monospace, SFMono-Regular, Menlo, monospace';
    for (var i = 0; i < NG; i++) x.fillText(RAMP[i], i * w + w / 2, h / 2 + 1);
    return c;
  }
  function rgb(s) { var m = (s || '').match(/[\d.]+/g) || [0, 0, 0]; return [m[0] / 255, m[1] / 255, m[2] / 255]; }

  window.__bentoAscii = function (ul, mode) {
    var RV = new URLSearchParams(location.search).get('reveal'), DIS = RV === 'sweep' ? 0 : RV === 'dissolve' ? 1 : 2; // fade by default; ?reveal=dissolve / sweep // dissolve by default, ?reveal=sweep for the top-down band
    var lis = [].slice.call(ul.children), A = atlas(), bg = rgb(getComputedStyle(document.body).backgroundColor), ink = [.67, .55, .56];
    var cells = lis.map(function (li, i) {
      var v = li.querySelector('video'), cv = document.createElement('canvas'); cv.className = 'asc'; cv.setAttribute('aria-hidden', 'true'); li.appendChild(cv);
      var gl = cv.getContext('webgl', { antialias: false, alpha: false, premultipliedAlpha: false }); if (!gl) return null;
      function sh(t, s) { var o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw gl.getShaderInfoLog(o); return o; }
      var pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr); gl.useProgram(pr);
      var b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      var loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      function tex(unit) { var t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
        [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach(function (w) { gl.texParameteri(gl.TEXTURE_2D, w, gl.CLAMP_TO_EDGE) });
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); return t; }
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      var tv = tex(0), ta = tex(1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, A);
      var U = {}; ['uDis', 'uT', 'uVid', 'uAtlas', 'uRes', 'uCell', 'uCover', 'uP', 'uSoft', 'uNG', 'uHas', 'uDir', 'uBg', 'uInk'].forEach(function (n) { U[n] = gl.getUniformLocation(pr, n) });
      gl.uniform1i(U.uVid, 0); gl.uniform1i(U.uAtlas, 1); gl.uniform1f(U.uNG, NG); gl.uniform1f(U.uSoft, .35);
      gl.uniform3fv(U.uBg, bg); gl.uniform3fv(U.uInk, ink);
      return { li: li, v: v, cv: cv, gl: gl, U: U, tv: tv, i: i, p: 0, from: 0, to: 0, t0: 0, dur: 1, dir: 1, done: false, start: 0 };
    }).filter(Boolean);

    function size(c) {
      var r = c.li.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1), w = Math.max(1, Math.round(r.width * d)), h = Math.max(1, Math.round(r.height * d));
      if (c.cv.width !== w || c.cv.height !== h) { c.cv.width = w; c.cv.height = h; }
      var gl = c.gl; gl.viewport(0, 0, w, h); gl.uniform2f(c.U.uRes, w, h);
      var cw = Math.round(7 * d), ch = Math.round(11 * d); gl.uniform2f(c.U.uCell, cw, ch);
      var va = (c.v.videoWidth || 16) / (c.v.videoHeight || 9), ca = w / h; gl.uniform2f(c.U.uCover, ca > va ? 1 : ca / va, ca > va ? va / ca : 1);
    }
    function draw(c) {
      var gl = c.gl, has = c.v.readyState >= 2; size(c);
      if (has) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, c.tv); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c.v); }
      gl.uniform1f(c.U.uHas, has ? 1 : 0); gl.uniform1f(c.U.uDis, DIS); gl.uniform1f(c.U.uT, performance.now() / 1000); gl.uniform1f(c.U.uP, c.p); gl.uniform1f(c.U.uDir, c.dir);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    function ease(q) { return q * q * q * (q * (q * 6 - 15) + 10); }
    function go(c, to, now, dur) { if (c.to === to) return; c.from = c.p; c.to = to; c.t0 = now; c.dur = dur; c.dir = 1; /* going back, p runs down: the real film's lower edge rises, so the cell returns to ASCII from the bottom up */ }
    function seen(li) { var r = li.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; }

    // turn mode: whose turn it is
    var cur = 0, lastTurn = 0, HOLD = 4200, hoverI = -1, fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
    if (mode === 'turn') ul.classList.add('ctl'); /* the page script leaves play/pause to us */
    if (mode === 'turn') cells.forEach(function (c) { c.v.preload = 'auto'; if (c.v.readyState < 2) c.v.load(); }); // a resting cell still needs its first frame to draw
    if (mode === 'turn') cells.forEach(function (c, k) {
      c.li.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') hoverI = k; });
      c.li.addEventListener('pointerleave', function () { if (hoverI === k) { hoverI = -1; cur = k; lastTurn = performance.now(); } });
    });

    function frame(now) {
      var any = false;
      if (mode === 'turn') {
        var gridOn = seen(ul);
        // (2026-12-17 "호버하는 것만 플레이") with a mouse nothing runs on its own: only the cell under the pointer resolves and plays, the
        // rest rest as still ASCII. Touch screens (no hover) keep the timed turn
        if (gridOn && hoverI < 0 && now - lastTurn > HOLD) { cur = (cur + 1) % cells.length; lastTurn = now; }
        var act = hoverI >= 0 ? hoverI : cur; // (2026-12-17 "호버 아닐 때는 순차적으로 플레이") nothing hovered: the turn goes round; hovering takes it, and the round carries on from the cell you left
        cells.forEach(function (c, k) { var on = k === act && gridOn; go(c, on ? 1 : 0, now, on ? .9 : .7);
          if (on) { if (c.v.paused) { var pl = c.v.play(); if (pl && pl.catch) pl.catch(function () {}); } } else if (!c.v.paused && c.p <= .001) c.v.pause(); });
      } else {
        cells.forEach(function (c) { if (!c.start && c.li.classList.contains('in')) { c.start = now + 350 + c.i * 140; } if (c.start && now >= c.start && c.to === 0 && !c.done) go(c, 1, c.start, .95); });
      }
      cells.forEach(function (c) {
        if (c.done) return;
        if (c.t0) { var q = Math.min(1, Math.max(0, (now - c.t0) / (c.dur * 1000))); c.p = c.from + (c.to - c.from) * ease(q); }
        if (!seen(c.li)) return;
        any = true; draw(c);
        if (mode !== 'turn' && c.to === 1 && c.p >= 1) { c.done = true; c.cv.style.opacity = '0'; }
      });
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  };
})();

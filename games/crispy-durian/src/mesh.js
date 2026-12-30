// 持久塑性面团位移场 + 高度场（极简原生 WebGL 着色器 + Canvas 2D 自动兜底）
// 按下留坑、拖动犁沟、受压体积向四周挤出堆起、松手不回弹；脆皮与内芯共享同一变形场。
var DoughMesh = (function () {
  var N = 28; // 28x28 顶点网格（784 顶点，移动端 60fps 极轻）
  var TEX = 420;

  var VS = [
    'attribute vec2 a_pos;',
    'attribute vec2 a_uv;',
    'attribute float a_depth;',
    'attribute vec2 a_grad;',
    'varying vec2 v_uv;',
    'varying float v_depth;',
    'varying vec2 v_grad;',
    'void main() {',
    '  v_uv = a_uv;',
    '  v_depth = a_depth;',
    '  v_grad = a_grad;',
    '  gl_Position = vec4(a_pos.x * 2.0 - 1.0, 1.0 - a_pos.y * 2.0, 0.0, 1.0);',
    '}'
  ].join('\n');

  var FS = [
    'precision mediump float;',
    'uniform sampler2D u_bare;',
    'uniform sampler2D u_shell;',
    'uniform float u_showShell;',
    'uniform float u_sparkle;',
    'uniform float u_time;',
    'varying vec2 v_uv;',
    'varying float v_depth;',
    'varying vec2 v_grad;',
    'void main() {',
    '  vec4 bare = texture2D(u_bare, v_uv);',
    '  vec4 shell = u_showShell > 0.5 ? texture2D(u_shell, v_uv) : vec4(0.0);',
    '  // 脆皮贴附在内芯上方，随同一张网格一起凹陷变形',
    '  float sa = shell.a;',
    '  float ba = bare.a;',
    '  float outA = sa + ba * (1.0 - sa);',
    '  if (outA < 0.01) discard;',
    '  vec3 col = (shell.rgb * sa + bare.rgb * ba * (1.0 - sa)) / outA;',
    '  // 由高度场梯度实时计算 3D 法线，叠加指印凹坑暗部阴影与坑沿隆起高光',
    '  vec3 n = normalize(vec3(-v_grad.x * 4.8, -v_grad.y * 4.8, 1.0));',
    '  vec3 lightDir = normalize(vec3(-0.55, -0.65, 0.72));',
    '  float ndl = dot(n, lightDir);',
    '  float pitShade = 1.0 - clamp(v_depth * 0.36, 0.0, 0.42);',
    '  float rimBoost = clamp((ndl - 0.52) * 0.9, -0.22, 0.32);',
    '  col = col * pitShade + vec3(1.0, 0.97, 0.9) * rimBoost * (0.28 + v_depth * 0.55);',
    '  // 脆皮镜面高光与极光/碎钻流光',
    '  if (sa > 0.08) {',
    '    vec3 halfV = normalize(lightDir + vec3(0.0, 0.0, 1.0));',
    '    float spec = pow(max(dot(n, halfV), 0.0), 22.0);',
    '    col += vec3(1.0, 0.99, 0.94) * spec * (0.34 + u_sparkle * 0.35);',
    '    if (u_sparkle > 0.5) {',
    '      float wave = sin(v_uv.x * 22.0 + v_uv.y * 18.0 + u_time * 3.5) * 0.5 + 0.5;',
    '      vec3 iri = mix(vec3(0.55, 0.85, 1.0), vec3(1.0, 0.62, 0.95), wave);',
    '      col = mix(col, col + iri * 0.24, sa * 0.55);',
    '    }',
    '  }',
    '  gl_FragColor = vec4(col, outA);',
    '}'
  ].join('\n');

  function compile(gl, type, src) {
    var sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      gl.deleteShader(sh);
      return null;
    }
    return sh;
  }

  function createGLRenderer() {
    var canvas = document.createElement('canvas');
    canvas.width = TEX;
    canvas.height = TEX;
    var gl = null;
    try {
      gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: false, preserveDrawingBuffer: true }) ||
           canvas.getContext('experimental-webgl', { alpha: true, premultipliedAlpha: false, preserveDrawingBuffer: true });
    } catch (e) { gl = null; }
    if (!gl) return null;

    var vs = compile(gl, gl.VERTEX_SHADER, VS);
    var fs = compile(gl, gl.FRAGMENT_SHADER, FS);
    if (!vs || !fs) return null;
    var prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;

    // 构建静态索引缓冲
    var idx = [];
    for (var r = 0; r < N; r++) {
      for (var c = 0; c < N; c++) {
        var i0 = r * (N + 1) + c;
        var i1 = i0 + 1;
        var i2 = i0 + (N + 1);
        var i3 = i2 + 1;
        idx.push(i0, i1, i2, i1, i3, i2);
      }
    }
    var ibo = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);

    var vbo = gl.createBuffer();

    function makeTex() {
      var tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      return tex;
    }

    return {
      canvas: canvas,
      gl: gl,
      prog: prog,
      vbo: vbo,
      ibo: ibo,
      count: idx.length,
      texBare: makeTex(),
      texShell: makeTex(),
      aPos: gl.getAttribLocation(prog, 'a_pos'),
      aUv: gl.getAttribLocation(prog, 'a_uv'),
      aDepth: gl.getAttribLocation(prog, 'a_depth'),
      aGrad: gl.getAttribLocation(prog, 'a_grad'),
      uBare: gl.getUniformLocation(prog, 'u_bare'),
      uShell: gl.getUniformLocation(prog, 'u_shell'),
      uShowShell: gl.getUniformLocation(prog, 'u_showShell'),
      uSparkle: gl.getUniformLocation(prog, 'u_sparkle'),
      uTime: gl.getUniformLocation(prog, 'u_time')
    };
  }

  function Field() {
    var total = (N + 1) * (N + 1);
    this.ux = new Float32Array(total);
    this.uy = new Float32Array(total);
    this.depth = new Float32Array(total);
    this.verts = new Float32Array(total * 7); // pos(2), uv(2), depth(1), grad(2)
    this.dirty = true;
    this.shellDirty = true;
    this.bareUploaded = false;
    this.glr = createGLRenderer();
    this.fallback = document.createElement('canvas');
    this.fallback.width = TEX;
    this.fallback.height = TEX;
  }

  Field.prototype.reset = function () {
    this.ux.fill(0);
    this.uy.fill(0);
    this.depth.fill(0);
    this.dirty = true;
    this.shellDirty = true;
  };

  Field.prototype.markShellDirty = function () {
    this.shellDirty = true;
  };

  // 按下留坑 + 受压体积向四周挤出堆起（松手不回弹）
  Field.prototype.press = function (nx, ny, radius, strength) {
    var rad = radius || 0.22;
    var str = strength || 0.24;
    var rad2 = rad * rad;
    for (var r = 0; r <= N; r++) {
      var by = r / N;
      for (var c = 0; c <= N; c++) {
        var bx = c / N;
        var i = r * (N + 1) + c;
        var px = bx + this.ux[i];
        var py = by + this.uy[i];
        var dx = px - nx;
        var dy = py - ny;
        var d2 = dx * dx + dy * dy;
        if (d2 > rad2 * 3.2) continue;
        var d = Math.sqrt(d2) + 0.0001;
        // 中心留深坑
        var pit = Math.exp(-d2 / (rad2 * 0.45));
        this.depth[i] = Math.min(1, this.depth[i] + pit * str * 0.72);
        // 体积守恒：受压面团向周围径向挤出、摊宽
        var ring = Math.exp(-d2 / (rad2 * 1.35)) * (1 - Math.exp(-d2 / (rad2 * 0.12)));
        var push = ring * str * 0.16;
        this.ux[i] = Math.max(-0.24, Math.min(0.24, this.ux[i] + (dx / d) * push));
        this.uy[i] = Math.max(-0.24, Math.min(0.24, this.uy[i] + (dy / d) * push));
      }
    }
    this.dirty = true;
  };

  // 拖动犁出软泥沟壑，并把前方与两侧面团推开堆起
  Field.prototype.drag = function (nx, ny, vx, vy, radius) {
    var rad = radius || 0.21;
    var rad2 = rad * rad;
    var spd = Math.hypot(vx, vy);
    if (spd < 0.001) return;
    var cap = Math.min(0.065, spd * 0.55);
    var dvx = (vx / spd) * cap;
    var dvy = (vy / spd) * cap;
    for (var r = 0; r <= N; r++) {
      var by = r / N;
      for (var c = 0; c <= N; c++) {
        var bx = c / N;
        var i = r * (N + 1) + c;
        var dx = bx + this.ux[i] - nx;
        var dy = by + this.uy[i] - ny;
        var d2 = dx * dx + dy * dy;
        if (d2 > rad2 * 2.5) continue;
        var w = Math.exp(-d2 / (rad2 * 0.65));
        this.depth[i] = Math.min(1, this.depth[i] + w * 0.16);
        this.ux[i] = Math.max(-0.25, Math.min(0.25, this.ux[i] + dvx * w * 0.95));
        this.uy[i] = Math.max(-0.25, Math.min(0.25, this.uy[i] + dvy * w * 0.95));
      }
    }
    this.dirty = true;
  };

  // 双指/双手向中间捏合：两指落点各压出对称深坑，两指夹缝之间的面团沿垂直方向向外顶鼓
  Field.prototype.pinch = function (nx1, ny1, nx2, ny2, strength) {
    var str = strength || 0.22;
    this.press(nx1, ny1, 0.21, str * 0.9);
    this.press(nx2, ny2, 0.21, str * 0.9);
    var mx = (nx1 + nx2) * 0.5;
    var my = (ny1 + ny2) * 0.5;
    var ax = nx2 - nx1;
    var ay = ny2 - ny1;
    var span = Math.hypot(ax, ay) + 0.0001;
    // 连线单位向量与垂直鼓包方向
    var tx = ax / span;
    var ty = ay / span;
    var px = -ty;
    var py = tx;
    var rad = Math.max(0.24, Math.min(0.42, span * 0.72));
    var rad2 = rad * rad;
    for (var r = 0; r <= N; r++) {
      var by = r / N;
      for (var c = 0; c <= N; c++) {
        var bx = c / N;
        var i = r * (N + 1) + c;
        var dx = bx + this.ux[i] - mx;
        var dy = by + this.uy[i] - my;
        var d2 = dx * dx + dy * dy;
        if (d2 > rad2 * 2.2) continue;
        var w = Math.exp(-d2 / (rad2 * 0.7));
        // 沿连线方向向中心夹紧，沿垂直方向向外顶鼓
        var projT = dx * tx + dy * ty;
        var projP = dx * px + dy * py;
        var squeezeIn = -projT * w * str * 0.22;
        var bulgeOut = (projP >= 0 ? 1 : -1) * w * str * 0.085;
        this.ux[i] = Math.max(-0.26, Math.min(0.26, this.ux[i] + tx * squeezeIn + px * bulgeOut));
        this.uy[i] = Math.max(-0.26, Math.min(0.26, this.uy[i] + ty * squeezeIn + py * bulgeOut));
        // 中央夹缝微隆起（减小中心 depth 让两指之间像鼓包一样顶出来）
        this.depth[i] = Math.max(0, this.depth[i] - w * str * 0.14);
      }
    }
    this.dirty = true;
  };

  Field.prototype.hasDeform = function () {
    for (var i = 0; i < this.depth.length; i++) {
      if (this.depth[i] > 0.008) return true;
    }
    return false;
  };

  Field.prototype.rebuildVerts = function () {
    var v = this.verts;
    var stride = N + 1;
    var p = 0;
    for (var r = 0; r <= N; r++) {
      var by = r / N;
      for (var c = 0; c <= N; c++) {
        var bx = c / N;
        var i = r * stride + c;
        var dL = c > 0 ? this.depth[i - 1] : this.depth[i];
        var dR = c < N ? this.depth[i + 1] : this.depth[i];
        var dU = r > 0 ? this.depth[i - stride] : this.depth[i];
        var dD = r < N ? this.depth[i + stride] : this.depth[i];
        // 顶点位置映射（稍微留出 10% 边距防止摊扁时被裁切）
        v[p++] = 0.08 + (bx + this.ux[i]) * 0.84;
        v[p++] = 0.08 + (by + this.uy[i]) * 0.84;
        v[p++] = bx;
        v[p++] = by;
        v[p++] = this.depth[i];
        v[p++] = (dR - dL) * 0.5;
        v[p++] = (dD - dU) * 0.5;
      }
    }
    this.dirty = false;
  };

  Field.prototype.renderToCanvas = function (bareCanvas, shellCanvas, showShell, sparkle, time) {
    if (this.glr) {
      var r = this.glr;
      var gl = r.gl;
      if (this.dirty) this.rebuildVerts();

      if (!this.bareUploaded && bareCanvas) {
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, r.texBare);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bareCanvas);
        this.bareUploaded = true;
      }
      if (this.shellDirty && shellCanvas) {
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, r.texShell);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, shellCanvas);
        this.shellDirty = false;
      }

      gl.viewport(0, 0, TEX, TEX);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

      gl.useProgram(r.prog);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, r.texBare);
      gl.uniform1i(r.uBare, 0);

      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, r.texShell);
      gl.uniform1i(r.uShell, 1);

      gl.uniform1f(r.uShowShell, showShell ? 1.0 : 0.0);
      gl.uniform1f(r.uSparkle, sparkle ? 1.0 : 0.0);
      gl.uniform1f(r.uTime, time || 0);

      gl.bindBuffer(gl.ARRAY_BUFFER, r.vbo);
      gl.bufferData(gl.ARRAY_BUFFER, this.verts, gl.DYNAMIC_DRAW);
      var bytes = 7 * 4;
      gl.enableVertexAttribArray(r.aPos);
      gl.vertexAttribPointer(r.aPos, 2, gl.FLOAT, false, bytes, 0);
      gl.enableVertexAttribArray(r.aUv);
      gl.vertexAttribPointer(r.aUv, 2, gl.FLOAT, false, bytes, 8);
      gl.enableVertexAttribArray(r.aDepth);
      gl.vertexAttribPointer(r.aDepth, 1, gl.FLOAT, false, bytes, 16);
      gl.enableVertexAttribArray(r.aGrad);
      gl.vertexAttribPointer(r.aGrad, 2, gl.FLOAT, false, bytes, 20);

      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, r.ibo);
      gl.drawElements(gl.TRIANGLES, r.count, gl.UNSIGNED_SHORT, 0);
      return r.canvas;
    }

    // Canvas 2D 自动降级兜底（无 WebGL 环境也能保留持久凹陷压痕与摊扁效果）
    var ctx = this.fallback.getContext('2d');
    ctx.clearRect(0, 0, TEX, TEX);
    var pad = TEX * 0.08;
    var span = TEX * 0.84;
    if (bareCanvas) ctx.drawImage(bareCanvas, pad, pad, span, span);
    if (showShell && shellCanvas) ctx.drawImage(shellCanvas, pad, pad, span, span);
    ctx.save();
    ctx.globalCompositeOperation = 'source-atop';
    for (var rr = 0; rr <= N; rr += 2) {
      for (var cc = 0; cc <= N; cc += 2) {
        var d = this.depth[rr * (N + 1) + cc];
        if (d < 0.05) continue;
        var px = pad + (cc / N) * span;
        var py = pad + (rr / N) * span;
        var g = ctx.createRadialGradient(px, py, 1, px, py, 26);
        g.addColorStop(0, 'rgba(62, 22, 4, ' + (d * 0.42).toFixed(2) + ')');
        g.addColorStop(1, 'rgba(62, 22, 4, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(px, py, 26, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
    return this.fallback;
  };

  return {
    Field: Field
  };
})();

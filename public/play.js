/* MUIR Tech play area: electronic parts you can grab, toss and stack (12-05-2026) */
(function () {
  "use strict";
  var host = document.getElementById("mtPlay");
  if (!host) return;
  var cv = host.querySelector("canvas"), ctx = cv.getContext("2d");
  var GOLD = "#C3AF75", INK = "#EEF3F5", CYAN = "#5FD3EE";
  var S = 1.45, started = false, M, engine, parts = [], mouse, W = 0, H = 0, walls = [];

  function light() { var t = document.querySelector('#theme option[value="light"]'); return !!(t && t.selected); }

  function rr(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }

  var KINDS = [
    { n: "resistor", w: 74, h: 18, draw: function (w, h) {
        ctx.strokeStyle = "#9aa4ad"; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-w / 2, 0); ctx.lineTo(w / 2, 0); ctx.stroke();
        rr(-w * 0.3, -h / 2, w * 0.6, h, 8); ctx.fillStyle = "#d9c08f"; ctx.fill();
        [["#7a4b2a", -0.18], ["#111", -0.07], ["#d33", 0.04], [GOLD, 0.18]].forEach(function (b) { ctx.fillStyle = b[0]; ctx.fillRect(w * b[1] - 3, -h / 2 + 1, 6, h - 2); });
      } },
    { n: "capacitor", w: 30, h: 44, draw: function (w, h) {
        rr(-w / 2, -h / 2, w, h, 7); var g = ctx.createLinearGradient(-w / 2, 0, w / 2, 0); g.addColorStop(0, "#1b3d73"); g.addColorStop(0.5, "#3d6fc4"); g.addColorStop(1, "#1b3d73"); ctx.fillStyle = g; ctx.fill();
        ctx.fillStyle = "#c9d3e0"; ctx.fillRect(w / 2 - 9, -h / 2 + 3, 5, h - 6);
        ctx.fillStyle = "#cfd6dd"; ctx.fillRect(-w / 2 + 2, -h / 2, w - 4, 4);
      } },
    { n: "chip", w: 70, h: 44, draw: function (w, h) {
        ctx.fillStyle = "#b9c0c7"; for (var i = 0; i < 6; i++) { var x = -w / 2 + 9 + i * (w - 18) / 5 - 2; ctx.fillRect(x, -h / 2 - 5, 4, 6); ctx.fillRect(x, h / 2 - 1, 4, 6); }
        rr(-w / 2, -h / 2, w, h, 4); ctx.fillStyle = "#15191e"; ctx.fill(); ctx.strokeStyle = "rgba(255,255,255,.18)"; ctx.lineWidth = 1; ctx.stroke();
        ctx.beginPath(); ctx.arc(-w / 2 + 9, -h / 2 + 9, 3, 0, 7); ctx.fillStyle = "#555"; ctx.fill();
        ctx.fillStyle = GOLD; ctx.font = "bold 10px ui-monospace,Menlo,monospace"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("MUIR", 0, -6); ctx.font = "bold 7px ui-monospace,Menlo,monospace"; ctx.fillStyle = "#9aa4ad"; ctx.fillText("OP-AMP", 0, 7);
      } },
    { n: "cpu", w: 58, h: 58, draw: function (w, h) {
        rr(-w / 2, -h / 2, w, h, 6); ctx.fillStyle = "#0f4f3c"; ctx.fill();
        ctx.strokeStyle = GOLD; ctx.lineWidth = 1; for (var i = -3; i <= 3; i++) { ctx.beginPath(); ctx.moveTo(i * 7, -h / 2 + 2); ctx.lineTo(i * 7, -h / 2 + 8); ctx.moveTo(i * 7, h / 2 - 2); ctx.lineTo(i * 7, h / 2 - 8); ctx.stroke(); }
        rr(-17, -17, 34, 34, 3); var g = ctx.createLinearGradient(-17, -17, 17, 17); g.addColorStop(0, "#d7dde2"); g.addColorStop(1, "#8d969e"); ctx.fillStyle = g; ctx.fill();
        ctx.fillStyle = "#333"; ctx.font = "bold 8px ui-monospace,Menlo,monospace"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("CPU", 0, 0);
      } },
    { n: "tube", w: 40, h: 78, draw: function (w, h, t, b) {
        ctx.fillStyle = "#1b1d20"; rr(-w / 2 + 3, h / 2 - 16, w - 6, 16, 3); ctx.fill();
        ctx.fillStyle = "#b9c0c7"; for (var i = -2; i <= 2; i++) ctx.fillRect(i * 6 - 1, h / 2 - 2, 2, 4);
        ctx.beginPath(); ctx.moveTo(-w / 2 + 4, h / 2 - 16); ctx.lineTo(-w / 2 + 4, -h / 2 + w / 2); ctx.arc(0, -h / 2 + w / 2, w / 2 - 4, Math.PI, 0); ctx.lineTo(w / 2 - 4, h / 2 - 16); ctx.closePath();
        ctx.fillStyle = "rgba(190,215,230,.18)"; ctx.fill(); ctx.strokeStyle = "rgba(220,235,245,.7)"; ctx.lineWidth = 1.5; ctx.stroke();
        var gl = 0.65 + 0.35 * Math.sin(t / 420 + b.id); ctx.shadowColor = "#ff8a2a"; ctx.shadowBlur = 14 * gl;
        ctx.strokeStyle = "rgba(255," + Math.round(120 + 60 * gl) + ",40," + (0.7 + 0.3 * gl) + ")"; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(-6, h / 2 - 20); ctx.lineTo(-6, -6); ctx.lineTo(0, -12); ctx.lineTo(6, -6); ctx.lineTo(6, h / 2 - 20); ctx.stroke(); ctx.shadowBlur = 0;
        ctx.fillStyle = "#6f7780"; ctx.fillRect(-10, -h / 2 + 22, 20, 18); ctx.strokeStyle = "rgba(255,255,255,.5)"; ctx.lineWidth = 1; ctx.strokeRect(-10, -h / 2 + 22, 20, 18);
      } },
    { n: "diode", w: 66, h: 14, draw: function (w, h) {
        ctx.strokeStyle = "#9aa4ad"; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(-w / 2, 0); ctx.lineTo(w / 2, 0); ctx.stroke();
        rr(-w * 0.22, -h / 2, w * 0.44, h, 5); ctx.fillStyle = "#16181b"; ctx.fill(); ctx.strokeStyle = "rgba(255,255,255,.3)"; ctx.lineWidth = 1; ctx.stroke();
        ctx.fillStyle = "#cfd6dd"; ctx.fillRect(w * 0.12, -h / 2, 5, h);
      } },
    { n: "coil", w: 58, h: 30, draw: function (w, h) {
        ctx.strokeStyle = "#9aa4ad"; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(-w / 2, 0); ctx.lineTo(w / 2, 0); ctx.stroke();
        rr(-w * 0.32, -h / 2 + 4, w * 0.64, h - 8, 4); ctx.fillStyle = "#3b2a1a"; ctx.fill();
        for (var i = 0; i < 9; i++) { var x = -w * 0.3 + i * (w * 0.6 / 8); var g = ctx.createLinearGradient(x - 2, 0, x + 2, 0); g.addColorStop(0, "#8a4a1c"); g.addColorStop(0.5, "#f0a35e"); g.addColorStop(1, "#8a4a1c"); ctx.fillStyle = g; rr(x - 2.4, -h / 2, 4.8, h, 2.4); ctx.fill(); }
      } },
    { n: "crystal", w: 40, h: 20, draw: function (w, h) {
        ctx.fillStyle = "#b9c0c7"; ctx.fillRect(-9, h / 2 - 1, 2, 8); ctx.fillRect(7, h / 2 - 1, 2, 8);
        rr(-w / 2, -h / 2, w, h, h / 2); var g = ctx.createLinearGradient(0, -h / 2, 0, h / 2); g.addColorStop(0, "#f2f5f7"); g.addColorStop(0.5, "#9da6ae"); g.addColorStop(1, "#e3e8ec"); ctx.fillStyle = g; ctx.fill();
        ctx.fillStyle = "#333"; ctx.font = "bold 7px ui-monospace,Menlo,monospace"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("16MHz", 0, 0.5);
      } },
    { n: "disc", w: 30, h: 30, draw: function (w, h) {
        ctx.fillStyle = "#b9c0c7"; ctx.fillRect(-5, h / 2 - 6, 2, 9); ctx.fillRect(3, h / 2 - 6, 2, 9);
        ctx.beginPath(); ctx.ellipse(0, -3, w / 2, h / 2 - 4, 0, 0, 7); ctx.fillStyle = "#e08a2c"; ctx.fill(); ctx.strokeStyle = "rgba(0,0,0,.3)"; ctx.stroke();
        ctx.fillStyle = "#3a2410"; ctx.font = "bold 8px ui-monospace,Menlo,monospace"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("104", 0, -3);
      } },
    { n: "ram", w: 96, h: 26, draw: function (w, h) {
        rr(-w / 2, -h / 2, w, h, 3); ctx.fillStyle = "#13643f"; ctx.fill();
        ctx.fillStyle = "#111"; for (var i = 0; i < 4; i++) ctx.fillRect(-w / 2 + 8 + i * 21, -h / 2 + 4, 16, 12);
        ctx.fillStyle = GOLD; for (var j = 0; j < 14; j++) ctx.fillRect(-w / 2 + 4 + j * 6.6, h / 2 - 5, 4, 5);
      } }
  ];
  var LEDC = ["#ff4d4d", "#4dff88", "#4dc3ff", "#ffd84d"];

  function size() {
    var r = host.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1);
    W = Math.max(280, r.width); S = W < 700 ? 1.05 : 1.45; H = Math.max(260, Math.min(420, Math.round(W * 0.34)));
    cv.width = W * d; cv.height = H * d; cv.style.height = H + "px"; ctx.setTransform(d, 0, 0, d, 0, 0);
    if (engine) {
      M.Composite.remove(engine.world, walls);
      walls = [M.Bodies.rectangle(W / 2, H + 30, W * 2, 60, { isStatic: true }), M.Bodies.rectangle(-30, H / 2, 60, H * 4, { isStatic: true }), M.Bodies.rectangle(W + 30, H / 2, 60, H * 4, { isStatic: true })];
      M.Composite.add(engine.world, walls);
    }
  }

  function drop(n) {
    for (var i = 0; i < n; i++) {
      var k = KINDS[Math.floor(Math.random() * KINDS.length)];
      var b = M.Bodies.rectangle(60 + Math.random() * (W - 120), -80 - Math.random() * 500, k.w * S, k.h * S, { restitution: 0.25, friction: 0.5, chamfer: { radius: 4 }, angle: Math.random() * 6 });
      b.kind = k; b.col = LEDC[i % LEDC.length]; parts.push(b); M.Composite.add(engine.world, b);
    }
    while (parts.length > 70) M.Composite.remove(engine.world, parts.shift());
  }

  function render(t) {
    ctx.clearRect(0, 0, W, H);
    var lt = light();
    ctx.strokeStyle = lt ? "rgba(0,0,0,.06)" : "rgba(195,175,117,.07)"; ctx.lineWidth = 1;
    for (var x = 0; x < W; x += 28) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    for (var y = 0; y < H; y += 28) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
    parts.forEach(function (b) {
      ctx.save(); ctx.translate(b.position.x, b.position.y); ctx.rotate(b.angle); ctx.scale(S, S);
      ctx.shadowColor = "rgba(0,0,0,.45)"; ctx.shadowBlur = 8; ctx.shadowOffsetY = 3;
      b.kind.draw(b.kind.w, b.kind.h, t, b); ctx.restore();
    });
  }

  function start() {
    if (started) return; started = true;
    var s = document.createElement("script");
    s.src = "/assets/matter.min.js";
    s.onload = function () {
      M = window.Matter; engine = M.Engine.create(); engine.gravity.y = 1;
      size();
      mouse = M.Mouse.create(cv); mouse.pixelRatio = Math.min(2, devicePixelRatio || 1);
      var mc = M.MouseConstraint.create(engine, { mouse: mouse, constraint: { stiffness: 0.2, render: { visible: false } } });
      M.Composite.add(engine.world, mc);
      cv.removeEventListener("wheel", mouse.mousewheel); cv.removeEventListener("mousewheel", mouse.mousewheel); cv.removeEventListener("DOMMouseScroll", mouse.mousewheel);
      // let the page scroll on phones unless a part is grabbed
      cv.addEventListener("touchmove", function (e) { if (!mc.body) e.stopImmediatePropagation(); }, { capture: true, passive: true });
      drop(W < 700 ? 18 : 26);
      var last = performance.now();
      (function loop(t) { var dt = Math.min(33, t - last); last = t; M.Engine.update(engine, dt); render(t); requestAnimationFrame(loop); })(last);
      addEventListener("resize", size);
    };
    document.head.appendChild(s);
  }

  var btn = host.querySelector(".pdrop");
  if (btn) btn.addEventListener("click", function () { if (engine) drop(10); });
  var sh = host.querySelector(".pshake");
  if (sh) sh.addEventListener("click", function () { if (!engine) return; parts.forEach(function (b) { M.Body.setVelocity(b, { x: (Math.random() - 0.5) * 18, y: -10 - Math.random() * 12 }); M.Body.setAngularVelocity(b, (Math.random() - 0.5) * 0.6); }); });

  if ("IntersectionObserver" in window) new IntersectionObserver(function (e) { if (e[0].isIntersecting) start(); }, { rootMargin: "200px" }).observe(host);
  else start();
})();

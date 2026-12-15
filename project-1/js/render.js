/* Fury Birds — canvas renderer: sky, parallax scenery, structures, characters,
   slingshot, trajectory guides and particle effects. */
(function (global) {
  'use strict';

  var FB = (global.FB = global.FB || {});
  var TAU = Math.PI * 2;

  var BIRD_PALETTE = {
    red: { light: '#ff8a8a', base: '#e63946', dark: '#9e1b2a', belly: '#ffd9d2', beak: '#ffb703', beakDark: '#d97b00', brow: '#4a1116' },
    yellow: { light: '#fff2a8', base: '#ffd23f', dark: '#c99400', belly: '#fff6c9', beak: '#ff9f1c', beakDark: '#d97b00', brow: '#5a3d00' },
    blue: { light: '#a9dcff', base: '#4aa8ff', dark: '#2465ad', belly: '#e2f4ff', beak: '#ffb703', beakDark: '#d97b00', brow: '#123a66' },
    black: { light: '#565d69', base: '#23262d', dark: '#0a0c10', belly: '#4a4f59', beak: '#ff9f1c', beakDark: '#c76f00', brow: '#000000' },
    white: { light: '#ffffff', base: '#f3f2e8', dark: '#c4c2b2', belly: '#ffffff', beak: '#ffb703', beakDark: '#d97b00', brow: '#6b675a' }
  };

  var CLOUDS = [
    { x: 0.06, y: 0.14, s: 1.0, v: 5 },
    { x: 0.36, y: 0.09, s: 0.72, v: 3.4 },
    { x: 0.62, y: 0.2, s: 1.18, v: 6.2 },
    { x: 0.86, y: 0.1, s: 0.66, v: 2.8 },
    { x: 0.22, y: 0.28, s: 0.52, v: 4.2 },
    { x: 0.74, y: 0.32, s: 0.48, v: 5.2 }
  ];

  function roundRect(ctx, x, y, w, h, r) {
    r = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function starPath(ctx, outer, inner, points) {
    ctx.beginPath();
    for (var i = 0; i < points * 2; i++) {
      var a = -Math.PI / 2 + (i * Math.PI) / points;
      var rad = i % 2 === 0 ? outer : inner;
      var px = Math.cos(a) * rad;
      var py = Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  /* ------------------------------------------------------------------ */
  /* Sky & scenery                                                       */
  /* ------------------------------------------------------------------ */

  function drawSky(ctx, theme, time, camX, worldWidth) {
    var V = FB.VIEW;
    var sky = ctx.createLinearGradient(0, 0, 0, V.h);
    sky.addColorStop(0, theme.skyTop);
    sky.addColorStop(0.55, theme.skyMid);
    sky.addColorStop(1, theme.skyBottom);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, V.w, V.h);

    if (theme.stars) {
      for (var i = 0; i < 74; i++) {
        var sx = FB.rand(3.1, i) * V.w;
        var sy = FB.rand(7.7, i) * V.h * 0.55;
        var tw = 0.45 + 0.45 * Math.sin(time * 0.0018 + i * 1.7);
        var sr = 1 + FB.rand(11.3, i) * 1.6;
        ctx.globalAlpha = 0.35 + tw * 0.55;
        ctx.fillStyle = i % 7 === 0 ? '#ffe9b0' : '#dfeeff';
        ctx.beginPath();
        ctx.arc(sx, sy, sr, 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    // sun / moon glow
    var sun = theme.sun;
    var glow = ctx.createRadialGradient(sun.x, sun.y, sun.r * 0.4, sun.x, sun.y, sun.r * 4.6);
    glow.addColorStop(0, sun.glow);
    glow.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sun.x - sun.r * 5, sun.y - sun.r * 5, sun.r * 10, sun.r * 10);
    ctx.fillStyle = sun.color;
    ctx.beginPath();
    ctx.arc(sun.x, sun.y, sun.r, 0, TAU);
    ctx.fill();
    if (theme.stars) {
      // subtle craters turn the sun disc into a moon
      ctx.fillStyle = 'rgba(180, 180, 150, 0.22)';
      ctx.beginPath(); ctx.arc(sun.x - sun.r * 0.3, sun.y - sun.r * 0.2, sun.r * 0.22, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(sun.x + sun.r * 0.28, sun.y + sun.r * 0.25, sun.r * 0.16, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(sun.x + sun.r * 0.05, sun.y - sun.r * 0.42, sun.r * 0.1, 0, TAU); ctx.fill();
    }

    // clouds drift slowly and parallax with the camera
    var span = worldWidth + 1400;
    for (var c = 0; c < CLOUDS.length; c++) {
      var cl = CLOUDS[c];
      var cx = cl.x * span + time * 0.001 * cl.v * 22 - camX * 0.16;
      cx = ((cx % span) + span) % span - 240;
      var cy = cl.y * V.h;
      drawCloud(ctx, cx, cy, 76 * cl.s, theme.cloud, theme.cloudShade);
    }

    // far and near hills
    drawHills(ctx, theme.hillsFar, V.h * 0.66, 78, 0.0026, 0.8, 0.2, camX);
    drawHills(ctx, theme.hillsNear, V.h * 0.78, 58, 0.0038, 2.4, 0.42, camX);

    // haze band near the horizon
    var haze = ctx.createLinearGradient(0, V.h * 0.55, 0, FB.GROUND_Y);
    haze.addColorStop(0, 'rgba(255,255,255,0)');
    haze.addColorStop(1, theme.haze);
    ctx.fillStyle = haze;
    ctx.fillRect(0, V.h * 0.55, V.w, FB.GROUND_Y - V.h * 0.55);
  }

  function drawCloud(ctx, x, y, s, color, shade) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = shade;
    ctx.beginPath();
    ctx.ellipse(0, s * 0.34, s * 1.65, s * 0.42, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(-s * 0.85, s * 0.12, s * 0.46, 0, TAU);
    ctx.arc(-s * 0.22, -s * 0.12, s * 0.62, 0, TAU);
    ctx.arc(s * 0.48, s * 0.02, s * 0.52, 0, TAU);
    ctx.arc(s * 1.0, s * 0.22, s * 0.34, 0, TAU);
    ctx.rect(-s * 1.25, s * 0.1, s * 2.5, s * 0.36);
    ctx.fill();
    ctx.restore();
  }

  function drawHills(ctx, color, baseY, amp, freq, phase, parallax, camX) {
    var V = FB.VIEW;
    ctx.beginPath();
    ctx.moveTo(-30, V.h);
    for (var x = -30; x <= V.w + 30; x += 22) {
      var wx = x + camX * parallax;
      var y = baseY
        - amp * (0.55 * Math.sin(wx * freq + phase) + 0.3 * Math.sin(wx * freq * 2.3 + phase * 1.7) + 0.15 * Math.sin(wx * freq * 4.7 + phase * 0.6))
        - amp * 0.4;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(V.w + 30, V.h);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  }

  function drawTree(ctx, x, groundY, scale, theme, seed, night) {
    ctx.save();
    ctx.translate(x, groundY);
    ctx.scale(scale, scale);
    // trunk
    var trunk = ctx.createLinearGradient(-12, 0, 12, 0);
    trunk.addColorStop(0, theme.treeDark);
    trunk.addColorStop(0.55, '#7b4e2a');
    trunk.addColorStop(1, '#5c3720');
    ctx.fillStyle = trunk;
    ctx.beginPath();
    ctx.moveTo(-10, 0);
    ctx.quadraticCurveTo(-4, -50, -6, -110);
    ctx.lineTo(6, -110);
    ctx.quadraticCurveTo(4, -50, 10, 0);
    ctx.closePath();
    ctx.fill();
    // canopy blobs
    var blobs = [
      [0, -150, 46], [-34, -122, 32], [34, -120, 34], [-14, -176, 30], [18, -170, 27]
    ];
    for (var i = 0; i < blobs.length; i++) {
      var b = blobs[i];
      var jitter = (FB.rand(seed, i) - 0.5) * 10;
      ctx.fillStyle = i % 2 === 0 ? theme.tree : theme.treeDark;
      ctx.beginPath();
      ctx.arc(b[0] + jitter, b[1], b[2], 0, TAU);
      ctx.fill();
    }
    // leaf highlights
    ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.beginPath();
    ctx.arc(-18, -160, 16, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  function drawBush(ctx, x, groundY, scale, theme, seed, night) {
    ctx.save();
    ctx.translate(x, groundY);
    ctx.scale(scale, scale);
    var colors = [theme.tree, theme.treeDark, theme.tree];
    for (var i = 0; i < 3; i++) {
      ctx.fillStyle = colors[i];
      ctx.beginPath();
      ctx.arc(-26 + i * 26 + (FB.rand(seed, i) - 0.5) * 10, -14 - (i === 1 ? 10 : 0), 24 - i * 2, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawGround(ctx, game, theme) {
    var G = FB.GROUND_Y;
    var x0 = game.camera.x - 400;
    var x1 = game.camera.x + FB.VIEW.w + 400;
    var w = x1 - x0;

    // soil
    var soil = ctx.createLinearGradient(0, G, 0, G + 140);
    soil.addColorStop(0, theme.soil);
    soil.addColorStop(1, theme.soilDark);
    ctx.fillStyle = soil;
    ctx.fillRect(x0, G + 10, w, FB.VIEW.h - G + 40);

    // soil strata
    ctx.strokeStyle = theme.soilLine;
    ctx.lineWidth = 2;
    for (var row = 0; row < 4; row++) {
      var y = G + 46 + row * 28;
      ctx.beginPath();
      for (var x = Math.floor(x0 / 120) * 120; x < x1; x += 120) {
        var j = (FB.rand(row + 1, Math.floor(x / 120)) - 0.5) * 8;
        ctx.moveTo(x, y + j);
        ctx.quadraticCurveTo(x + 30, y + j + 5, x + 62, y + j - 2);
      }
      ctx.stroke();
    }
    // pebbles
    for (var k = 0; k < 26; k++) {
      var sx = Math.floor(x0 / 90) * 90 + k * 90 + FB.rand(k * 3.7, 2) * 50;
      if (sx < x0 || sx > x1) continue;
      var sy = G + 34 + FB.rand(k * 1.9, 5) * 80;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.12)';
      ctx.beginPath();
      ctx.ellipse(sx, sy, 5 + FB.rand(k, 8) * 5, 3 + FB.rand(k, 9) * 2, 0, 0, TAU);
      ctx.fill();
    }

    // grass / sand cap
    ctx.fillStyle = theme.grass;
    ctx.beginPath();
    ctx.moveTo(x0, G + 12);
    ctx.lineTo(x0, G + 2);
    for (var gx = x0; gx <= x1; gx += 40) {
      var bump = (FB.rand(5.5, Math.floor(gx / 40)) - 0.5) * 4;
      ctx.lineTo(gx, G + bump);
    }
    ctx.lineTo(x1, G + 14);
    ctx.lineTo(x1, G + 12);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = theme.groundEdge;
    ctx.fillRect(x0, G + 11, w, 5);

    // grass tufts & tiny flowers
    for (var gx2 = Math.floor(x0 / 46) * 46; gx2 < x1; gx2 += 46) {
      var idx = Math.round(gx2 / 46);
      if (FB.rand(9.1, idx) < 0.3) continue;
      var h = 7 + FB.rand(4.2, idx) * 10;
      var ox = (FB.rand(6.6, idx) - 0.5) * 16;
      ctx.fillStyle = theme.groundTop;
      ctx.beginPath();
      ctx.moveTo(gx2 + ox - 6, G + 2);
      ctx.lineTo(gx2 + ox - 2, G - h * 0.7);
      ctx.lineTo(gx2 + ox + 1, G);
      ctx.lineTo(gx2 + ox + 4, G - h);
      ctx.lineTo(gx2 + ox + 8, G + 2);
      ctx.closePath();
      ctx.fill();
      if (FB.rand(13.7, idx) > 0.86) {
        ctx.fillStyle = idx % 3 === 0 ? '#ffe066' : '#ffffff';
        ctx.beginPath();
        ctx.arc(gx2 + ox + 2, G - h - 3, 3, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#ffb703';
        ctx.beginPath();
        ctx.arc(gx2 + ox + 2, G - h - 3, 1.3, 0, TAU);
        ctx.fill();
      }
    }
  }

  function drawScenery(ctx, game, theme) {
    // Background trees & bushes, drawn in world space behind the structures.
    var night = theme.stars;
    var worldW = game.worldWidth;
    var spots = [
      { x: 330, type: 'tree', s: 1.15 },
      { x: 560, type: 'bush', s: 1.1 },
      { x: 690, type: 'tree', s: 0.8 },
      { x: 870, type: 'bush', s: 0.9 },
      { x: 1440, type: 'tree', s: 1.05 },
      { x: 1520, type: 'bush', s: 1.2 }
    ];
    for (var i = 0; i < spots.length; i++) {
      var sp = spots[i];
      if (sp.x > worldW + 160) continue;
      if (sp.type === 'tree') drawTree(ctx, sp.x, FB.GROUND_Y + 1, sp.s, theme, i * 3.3 + 1, night);
      else drawBush(ctx, sp.x, FB.GROUND_Y + 2, sp.s, theme, i * 2.1 + 5, night);
    }
  }

  /* ------------------------------------------------------------------ */
  /* Slingshot                                                           */
  /* ------------------------------------------------------------------ */

  function drawSlingshot(ctx) {
    var S = FB.SLING;
    var G = FB.GROUND_Y;
    // post
    var grad = ctx.createLinearGradient(S.x - 12, 0, S.x + 12, 0);
    grad.addColorStop(0, '#5f3117');
    grad.addColorStop(0.45, '#a2612f');
    grad.addColorStop(1, '#6a3a1b');
    ctx.fillStyle = grad;
    roundRect(ctx, S.x - 11, S.postTop, 22, G - S.postTop + 6, 7);
    ctx.fill();
    ctx.strokeStyle = '#3f2110';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    // grain
    ctx.strokeStyle = 'rgba(60, 30, 10, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(S.x - 4, S.postTop + 18);
    ctx.quadraticCurveTo(S.x - 1, S.postTop + 70, S.x - 4, G - 14);
    ctx.moveTo(S.x + 5, S.postTop + 34);
    ctx.quadraticCurveTo(S.x + 2, S.postTop + 82, S.x + 5, G - 24);
    ctx.stroke();

    // fork arms
    function arm(tip) {
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#3f2110';
      ctx.lineWidth = 20;
      ctx.beginPath();
      ctx.moveTo(S.x, S.postTop + 12);
      ctx.lineTo(tip.x, tip.y);
      ctx.stroke();
      ctx.strokeStyle = '#9a5a2c';
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.moveTo(S.x, S.postTop + 12);
      ctx.lineTo(tip.x, tip.y);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 220, 170, 0.35)';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(S.x - 2, S.postTop + 14);
      ctx.lineTo(tip.x - 3, tip.y + 5);
      ctx.stroke();
      // band knot
      ctx.fillStyle = '#4a2412';
      ctx.beginPath();
      ctx.arc(tip.x, tip.y, 8, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#2f1609';
      ctx.beginPath();
      ctx.arc(tip.x, tip.y, 4.5, 0, TAU);
      ctx.fill();
    }
    arm(S.forkLeft);
    arm(S.forkRight);
    // base wrap
    ctx.fillStyle = '#3f2110';
    roundRect(ctx, S.x - 15, G - 26, 30, 14, 5);
    ctx.fill();
    ctx.fillStyle = '#7a4420';
    roundRect(ctx, S.x - 13, G - 24, 26, 9, 4);
    ctx.fill();
  }

  function drawBand(ctx, x1, y1, x2, y2, front) {
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#3b1d0d';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.strokeStyle = front ? '#7a3d1d' : '#5d2d15';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 200, 150, 0.25)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x1, y1 - 1.5);
    ctx.lineTo(x2, y2 - 1.5);
    ctx.stroke();
  }

  function drawBands(ctx, game, front) {
    var S = FB.SLING;
    var b = game.currentBird;
    var held = b && !b.game.dead && (game.phase === 'aiming' || game.phase === 'dragging');
    if (!held) {
      if (!front) {
        // relaxed rubber band dangling between the forks
        ctx.lineCap = 'round';
        ctx.strokeStyle = '#3b1d0d';
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.moveTo(S.forkLeft.x, S.forkLeft.y);
        ctx.quadraticCurveTo(S.x, S.forkLeft.y + 34, S.forkRight.x, S.forkRight.y);
        ctx.stroke();
        ctx.strokeStyle = '#6b3418';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(S.forkLeft.x, S.forkLeft.y);
        ctx.quadraticCurveTo(S.x, S.forkLeft.y + 34, S.forkRight.x, S.forkRight.y);
        ctx.stroke();
      }
      return;
    }
    var tip = front ? S.forkRight : S.forkLeft;
    var bx = b.position.x;
    var by = b.position.y;
    var r = b.game.radius;
    var dx = tip.x - bx;
    var dy = tip.y - by;
    var len = Math.hypot(dx, dy) || 1;
    var edgeX = bx + (dx / len) * r * 0.55;
    var edgeY = by + (dy / len) * r * 0.55;
    drawBand(ctx, tip.x, tip.y, edgeX, edgeY, front);
  }

  /* ------------------------------------------------------------------ */
  /* Birds                                                               */
  /* ------------------------------------------------------------------ */

  function drawBirdShape(ctx, type, r, time, opts) {
    opts = opts || {};
    var pal = BIRD_PALETTE[type] || BIRD_PALETTE.red;

    // tail feathers (behind the body)
    ctx.save();
    ctx.translate(-r * 0.88, r * 0.05);
    for (var t = -1; t <= 1; t++) {
      ctx.save();
      ctx.rotate(t * 0.42);
      ctx.fillStyle = pal.dark;
      ctx.beginPath();
      ctx.ellipse(-r * 0.42, 0, r * 0.46, r * 0.16, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    // crest / tuft above the head
    if (type === 'black') {
      ctx.save();
      ctx.strokeStyle = '#b9834f';
      ctx.lineWidth = Math.max(2.5, r * 0.13);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.94);
      ctx.quadraticCurveTo(r * 0.08, -r * 1.2, r * 0.2, -r * 1.34);
      ctx.stroke();
      var flick = 0.85 + 0.3 * Math.sin(time * 0.02);
      ctx.fillStyle = '#ffd23f';
      ctx.save();
      ctx.translate(r * 0.2, -r * 1.34);
      starPath(ctx, r * 0.32 * flick, r * 0.14 * flick, 5);
      ctx.fill();
      ctx.fillStyle = '#ff8a2a';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.1, 0, TAU);
      ctx.fill();
      ctx.restore();
      ctx.restore();
    } else if (type === 'red') {
      ctx.fillStyle = pal.dark;
      ctx.beginPath();
      ctx.moveTo(-r * 0.3, -r * 0.88);
      ctx.quadraticCurveTo(-r * 0.42, -r * 1.28, -r * 0.08, -r * 1.2);
      ctx.quadraticCurveTo(-r * 0.05, -r * 1.02, r * 0.04, -r * 0.9);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(r * 0.08, -r * 0.9);
      ctx.quadraticCurveTo(r * 0.22, -r * 1.2, r * 0.36, -r * 1.04);
      ctx.quadraticCurveTo(r * 0.26, -r * 0.94, r * 0.26, -r * 0.82);
      ctx.closePath();
      ctx.fill();
    } else if (type === 'yellow') {
      ctx.fillStyle = pal.dark;
      ctx.beginPath();
      ctx.moveTo(-r * 0.18, -r * 0.9);
      ctx.lineTo(-r * 0.04, -r * 1.36);
      ctx.lineTo(r * 0.1, -r * 0.9);
      ctx.lineTo(r * 0.24, -r * 1.22);
      ctx.lineTo(r * 0.3, -r * 0.82);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillStyle = pal.dark;
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.96, r * 0.16, r * 0.26, 0.3, 0, TAU);
      ctx.fill();
    }

    // body
    var body = ctx.createRadialGradient(-r * 0.32, -r * 0.36, r * 0.1, 0, 0, r * 1.25);
    body.addColorStop(0, pal.light);
    body.addColorStop(0.55, pal.base);
    body.addColorStop(1, pal.dark);
    ctx.fillStyle = body;
    ctx.beginPath();
    if (type === 'white') {
      ctx.ellipse(0, 0, r * 0.96, r * 1.06, 0, 0, TAU);
    } else {
      ctx.arc(0, 0, r, 0, TAU);
    }
    ctx.fill();
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.22)';
    ctx.lineWidth = Math.max(1.5, r * 0.08);
    ctx.stroke();

    // belly
    ctx.fillStyle = pal.belly;
    ctx.globalAlpha = type === 'white' ? 0.9 : 0.55;
    ctx.beginPath();
    ctx.ellipse(r * 0.12, r * 0.42, r * 0.6, r * 0.42, 0, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;

    // cheeks for the white bird
    if (type === 'white') {
      ctx.fillStyle = 'rgba(255, 150, 160, 0.65)';
      ctx.beginPath();
      ctx.ellipse(-r * 0.42, r * 0.2, r * 0.16, r * 0.11, 0, 0, TAU);
      ctx.ellipse(r * 0.52, r * 0.2, r * 0.14, r * 0.1, 0, 0, TAU);
      ctx.fill();
    }

    // eyes
    var ey = -r * 0.22;
    var eyeR = type === 'blue' ? r * 0.3 : r * 0.25;
    var eyes = [
      { x: r * 0.02, y: ey },
      { x: r * 0.46, y: ey - r * 0.03 }
    ];
    ctx.fillStyle = '#ffffff';
    eyes.forEach(function (e) {
      ctx.beginPath();
      ctx.arc(e.x, e.y, eyeR, 0, TAU);
      ctx.fill();
    });
    ctx.fillStyle = '#161616';
    eyes.forEach(function (e, i) {
      var look = type === 'black' ? 0.05 : 0.08;
      ctx.beginPath();
      ctx.arc(e.x + r * look, e.y + r * 0.02, eyeR * 0.42, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(e.x + r * (look - 0.035), e.y - r * 0.04, eyeR * 0.14, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#161616';
    });

    // angry eyebrows
    ctx.strokeStyle = pal.brow;
    ctx.lineWidth = Math.max(2.5, r * 0.15);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-r * 0.28, ey - eyeR * 1.42);
    ctx.lineTo(r * 0.14, ey - eyeR * 0.86);
    ctx.moveTo(r * 0.68, ey - eyeR * 1.36);
    ctx.lineTo(r * 0.36, ey - eyeR * 0.86);
    ctx.stroke();

    // beak
    ctx.fillStyle = pal.beak;
    ctx.beginPath();
    ctx.moveTo(r * 0.54, -r * 0.06);
    ctx.lineTo(r * 1.34, r * 0.08);
    ctx.lineTo(r * 0.56, r * 0.2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = pal.beakDark;
    ctx.beginPath();
    ctx.moveTo(r * 0.56, r * 0.2);
    ctx.lineTo(r * 1.34, r * 0.08);
    ctx.lineTo(r * 0.64, r * 0.38);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(90, 45, 0, 0.5)';
    ctx.lineWidth = Math.max(1, r * 0.05);
    ctx.beginPath();
    ctx.moveTo(r * 0.54, -r * 0.06);
    ctx.lineTo(r * 1.34, r * 0.08);
    ctx.lineTo(r * 0.56, r * 0.2);
    ctx.stroke();
  }

  function drawBird(ctx, body, time) {
    var g = body.game;
    ctx.save();
    ctx.translate(body.position.x, body.position.y);
    ctx.rotate(body.angle);
    drawBirdShape(ctx, g.type, g.radius, time, g);
    ctx.restore();
  }

  /* ------------------------------------------------------------------ */
  /* Pigs                                                                */
  /* ------------------------------------------------------------------ */

  function drawPig(ctx, body, time) {
    var g = body.game;
    var r = g.radius;
    var ratio = FB.clamp(g.hp / g.maxHp, 0, 1);
    ctx.save();
    ctx.translate(body.position.x, body.position.y);
    ctx.rotate(body.angle);

    // ears
    var earY = -r * 0.74;
    [-1, 1].forEach(function (s) {
      ctx.fillStyle = '#4a9c30';
      ctx.beginPath();
      ctx.arc(s * r * 0.55, earY, r * 0.3, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#a6e37a';
      ctx.beginPath();
      ctx.arc(s * r * 0.55, earY + r * 0.02, r * 0.16, 0, TAU);
      ctx.fill();
    });

    // body
    var grad = ctx.createRadialGradient(-r * 0.3, -r * 0.34, r * 0.1, 0, 0, r * 1.2);
    grad.addColorStop(0, '#c8f59b');
    grad.addColorStop(0.5, '#86db5b');
    grad.addColorStop(1, '#4a9c30');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(30, 80, 20, 0.35)';
    ctx.lineWidth = Math.max(1.5, r * 0.08);
    ctx.stroke();

    // bruise / band-aid when hurt
    if (ratio < 0.7) {
      ctx.fillStyle = 'rgba(120, 70, 170, 0.25)';
      ctx.beginPath();
      ctx.ellipse(r * 0.45, -r * 0.5, r * 0.26, r * 0.18, 0.5, 0, TAU);
      ctx.fill();
    }
    if (ratio < 0.4) {
      ctx.save();
      ctx.translate(-r * 0.55, r * 0.28);
      ctx.rotate(-0.45);
      ctx.fillStyle = '#f6d6a8';
      roundRect(ctx, -r * 0.3, -r * 0.11, r * 0.6, r * 0.22, r * 0.1);
      ctx.fill();
      ctx.fillStyle = 'rgba(170, 110, 60, 0.6)';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.08, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    // eyes
    var eyeR = r * 0.19;
    var ey = -r * 0.16;
    var blinking = ratio < 0.33 && Math.floor(time / 900 + g.seed * 10) % 2 === 0;
    [-1, 1].forEach(function (s) {
      var ex = s * r * 0.3;
      if (ratio < 0.28) {
        // dizzy X eyes
        ctx.strokeStyle = '#27421a';
        ctx.lineWidth = eyeR * 0.55;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(ex - eyeR * 0.6, ey - eyeR * 0.6);
        ctx.lineTo(ex + eyeR * 0.6, ey + eyeR * 0.6);
        ctx.moveTo(ex + eyeR * 0.6, ey - eyeR * 0.6);
        ctx.lineTo(ex - eyeR * 0.6, ey + eyeR * 0.6);
        ctx.stroke();
        return;
      }
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex, ey, eyeR, 0, TAU);
      ctx.fill();
      if (blinking) {
        ctx.strokeStyle = '#27421a';
        ctx.lineWidth = eyeR * 0.4;
        ctx.beginPath();
        ctx.moveTo(ex - eyeR * 0.7, ey);
        ctx.lineTo(ex + eyeR * 0.7, ey);
        ctx.stroke();
      } else {
        ctx.fillStyle = '#1c2a14';
        ctx.beginPath();
        ctx.arc(ex + r * 0.04, ey + r * 0.02, eyeR * 0.45, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ex, ey - eyeR * 0.25, eyeR * 0.16, 0, TAU);
        ctx.fill();
      }
    });
    // eyebrows (worried when hurt, cheeky otherwise)
    ctx.strokeStyle = '#2d571d';
    ctx.lineWidth = Math.max(2, r * 0.11);
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (ratio < 0.6) {
      ctx.moveTo(-r * 0.52, ey - eyeR * 1.7);
      ctx.lineTo(-r * 0.16, ey - eyeR * 1.25);
      ctx.moveTo(r * 0.52, ey - eyeR * 1.7);
      ctx.lineTo(r * 0.16, ey - eyeR * 1.25);
    } else {
      ctx.moveTo(-r * 0.52, ey - eyeR * 1.15);
      ctx.lineTo(-r * 0.16, ey - eyeR * 1.55);
      ctx.moveTo(r * 0.52, ey - eyeR * 1.15);
      ctx.lineTo(r * 0.16, ey - eyeR * 1.55);
    }
    ctx.stroke();

    // snout
    ctx.fillStyle = '#a5e77a';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.2, r * 0.42, r * 0.3, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(40, 95, 25, 0.4)';
    ctx.lineWidth = Math.max(1, r * 0.05);
    ctx.stroke();
    ctx.fillStyle = '#3b6b28';
    ctx.beginPath();
    ctx.ellipse(-r * 0.15, r * 0.2, r * 0.075, r * 0.11, 0, 0, TAU);
    ctx.ellipse(r * 0.15, r * 0.2, r * 0.075, r * 0.11, 0, 0, TAU);
    ctx.fill();

    // mouth
    ctx.strokeStyle = '#2d571d';
    ctx.lineWidth = Math.max(1.5, r * 0.07);
    ctx.beginPath();
    if (ratio < 0.5) {
      ctx.arc(0, r * 0.62, r * 0.16, Math.PI * 1.1, Math.PI * 1.9);
    } else {
      ctx.arc(0, r * 0.48, r * 0.2, Math.PI * 0.15, Math.PI * 0.85);
    }
    ctx.stroke();

    // crown for the big pig
    if (g.type === 'large') {
      ctx.fillStyle = '#ffd23f';
      ctx.strokeStyle = '#b26a00';
      ctx.lineWidth = Math.max(1.2, r * 0.05);
      ctx.beginPath();
      ctx.moveTo(-r * 0.42, -r * 0.86);
      ctx.lineTo(-r * 0.5, -r * 1.26);
      ctx.lineTo(-r * 0.24, -r * 1.06);
      ctx.lineTo(0, -r * 1.36);
      ctx.lineTo(r * 0.24, -r * 1.06);
      ctx.lineTo(r * 0.5, -r * 1.26);
      ctx.lineTo(r * 0.42, -r * 0.86);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#e63946';
      ctx.beginPath();
      ctx.arc(0, -r * 1.0, r * 0.08, 0, TAU);
      ctx.fill();
    }

    // hit flash
    if (g.hitFlash > 0) {
      ctx.globalAlpha = Math.min(0.75, g.hitFlash);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  /* ------------------------------------------------------------------ */
  /* Blocks                                                              */
  /* ------------------------------------------------------------------ */

  function ensureCracks(g) {
    if (g.cracks) return;
    g.cracks = [];
    var hw = g.shape === 'tri' ? g.r * 0.62 : g.w / 2;
    var hh = g.shape === 'tri' ? g.r * 0.72 : g.h / 2;
    var count = 5 + Math.floor(FB.rand(g.seed, 99) * 3);
    for (var i = 0; i < count; i++) {
      var x = (FB.rand(g.seed, i * 7 + 1) * 2 - 1) * hw * 0.55;
      var y = (FB.rand(g.seed, i * 7 + 2) * 2 - 1) * hh * 0.55;
      var ang = FB.rand(g.seed, i * 7 + 3) * TAU;
      var len = Math.min(hw, hh) * 0.45 + 6;
      var pts = [[x, y]];
      for (var k = 0; k < 3; k++) {
        ang += (FB.rand(g.seed, i * 7 + 4 + k) - 0.5) * 1.6;
        var step = len * (0.45 + FB.rand(g.seed, i * 7 + 7 + k) * 0.5);
        x = FB.clamp(x + Math.cos(ang) * step, -hw + 2, hw - 2);
        y = FB.clamp(y + Math.sin(ang) * step, -hh + 2, hh - 2);
        pts.push([x, y]);
      }
      g.cracks.push(pts);
    }
  }

  function drawCracks(ctx, g) {
    var ratio = 1 - FB.clamp(g.hp / g.maxHp, 0, 1);
    if (ratio < 0.08) return;
    ensureCracks(g);
    var n = Math.ceil(g.cracks.length * Math.min(1, ratio * 1.25));
    ctx.strokeStyle = 'rgba(25, 16, 10, 0.5)';
    ctx.lineWidth = 1.8;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (var i = 0; i < n; i++) {
      var pts = g.cracks[i];
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (var k = 1; k < pts.length; k++) ctx.lineTo(pts[k][0], pts[k][1]);
      ctx.stroke();
    }
  }

  function materialFill(ctx, type, x, y, w, h) {
    var grd;
    if (type === 'wood') {
      grd = ctx.createLinearGradient(x, y, x + w, y + h);
      grd.addColorStop(0, '#e2b074');
      grd.addColorStop(0.45, '#c58a4e');
      grd.addColorStop(1, '#93602f');
    } else if (type === 'stone') {
      grd = ctx.createLinearGradient(x, y, x + w, y + h);
      grd.addColorStop(0, '#d5dae0');
      grd.addColorStop(0.5, '#a5acb6');
      grd.addColorStop(1, '#7b828d');
    } else if (type === 'ice') {
      grd = ctx.createLinearGradient(x, y, x + w, y + h);
      grd.addColorStop(0, 'rgba(226, 248, 255, 0.92)');
      grd.addColorStop(0.45, 'rgba(150, 222, 250, 0.86)');
      grd.addColorStop(1, 'rgba(96, 186, 228, 0.86)');
    } else {
      grd = ctx.createLinearGradient(x, y, x + w, y + h);
      grd.addColorStop(0, '#f0524a');
      grd.addColorStop(0.5, '#cf322d');
      grd.addColorStop(1, '#8f1717');
    }
    return grd;
  }

  function materialStroke(type) {
    return type === 'wood' ? '#5b3415'
      : type === 'stone' ? '#4b525c'
      : type === 'ice' ? 'rgba(255, 255, 255, 0.85)'
      : '#5c0f0f';
  }

  function drawRectBlock(ctx, g, time) {
    var w = g.w, h = g.h;
    var type = g.type;
    var hw = w / 2, hh = h / 2;
    roundRect(ctx, -hw, -hh, w, h, Math.min(5, Math.min(w, h) * 0.22));
    ctx.fillStyle = materialFill(ctx, type, -hw, -hh, w, h);
    ctx.fill();
    ctx.strokeStyle = materialStroke(type);
    ctx.lineWidth = type === 'ice' ? 2.2 : 2.4;
    ctx.stroke();

    if (type === 'wood') {
      // wood grain along the long axis
      ctx.strokeStyle = 'rgba(85, 45, 15, 0.28)';
      ctx.lineWidth = 1.5;
      if (w >= h) {
        for (var gi = 0; gi < 2; gi++) {
          var gy = (-0.22 + gi * 0.42) * h;
          ctx.beginPath();
          ctx.moveTo(-hw + 6, gy);
          ctx.bezierCurveTo(-hw * 0.3, gy + (gi ? -3 : 3), hw * 0.3, gy + (gi ? 3 : -3), hw - 6, gy);
          ctx.stroke();
        }
      } else {
        for (var gj = 0; gj < 2; gj++) {
          var gx = (-0.22 + gj * 0.42) * w;
          ctx.beginPath();
          ctx.moveTo(gx, -hh + 6);
          ctx.bezierCurveTo(gx + (gj ? 3 : -3), -hh * 0.3, gx + (gj ? -3 : 3), hh * 0.3, gx, hh - 6);
          ctx.stroke();
        }
      }
      // nail heads
      ctx.fillStyle = 'rgba(70, 40, 20, 0.55)';
      var nx = w >= h ? hw - 9 : 0;
      var ny = w >= h ? 0 : hh - 9;
      if (w >= h) {
        ctx.beginPath(); ctx.arc(-nx, -4, 2.2, 0, TAU); ctx.arc(nx, 4, 2.2, 0, TAU); ctx.fill();
      } else {
        ctx.beginPath(); ctx.arc(-4, -ny, 2.2, 0, TAU); ctx.arc(4, ny, 2.2, 0, TAU); ctx.fill();
      }
    } else if (type === 'stone') {
      // speckles
      for (var si = 0; si < 6; si++) {
        var sx = (FB.rand(g.seed, si * 3 + 31) - 0.5) * w * 0.8;
        var sy = (FB.rand(g.seed, si * 3 + 32) - 0.5) * h * 0.8;
        ctx.fillStyle = si % 2 ? 'rgba(255, 255, 255, 0.22)' : 'rgba(40, 45, 55, 0.18)';
        ctx.beginPath();
        ctx.arc(sx, sy, 1.5 + FB.rand(g.seed, si + 50) * 2.2, 0, TAU);
        ctx.fill();
      }
    } else if (type === 'ice') {
      ctx.save();
      roundRect(ctx, -hw, -hh, w, h, 4);
      ctx.clip();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-hw + w * 0.15, hh);
      ctx.lineTo(-hw + w * 0.55, -hh);
      ctx.moveTo(-hw + w * 0.55, hh);
      ctx.lineTo(-hw + w * 0.82, -hh);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.beginPath();
      ctx.ellipse(-hw + w * 0.26, -hh + h * 0.24, Math.min(w, h) * 0.14, Math.min(w, h) * 0.07, -0.6, 0, TAU);
      ctx.fill();
      ctx.restore();
    } else if (type === 'tnt') {
      // hazard bands
      ctx.save();
      roundRect(ctx, -hw, -hh, w, h, 4);
      ctx.clip();
      ctx.fillStyle = 'rgba(40, 10, 10, 0.45)';
      ctx.fillRect(-hw, -hh, w, h * 0.17);
      ctx.fillRect(-hw, hh - h * 0.17, w, h * 0.17);
      // diagonal hazard accents
      ctx.strokeStyle = 'rgba(255, 210, 63, 0.85)';
      ctx.lineWidth = Math.max(2, h * 0.06);
      for (var hx = -hw - h; hx < hw + h; hx += Math.max(10, w * 0.28)) {
        ctx.beginPath();
        ctx.moveTo(hx, -hh + h * 0.17);
        ctx.lineTo(hx + h * 0.12, -hh);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(hx, hh - h * 0.17);
        ctx.lineTo(hx + h * 0.12, hh);
        ctx.stroke();
      }
      ctx.restore();
      // TNT label
      var fs = Math.min(h * 0.44, w * 0.36, 22);
      ctx.font = '900 ' + fs + 'px "Arial Black", Impact, "Noto Sans KR", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = Math.max(2.5, fs * 0.16);
      ctx.strokeStyle = 'rgba(70, 10, 10, 0.9)';
      ctx.strokeText('TNT', 0, 1);
      ctx.fillStyle = '#ffe066';
      ctx.fillText('TNT', 0, 1);
      // warning glow when damaged
      if (g.hp < g.maxHp) {
        var pulse = 0.35 + 0.35 * Math.sin(time * 0.012 + g.seed);
        roundRect(ctx, -hw, -hh, w, h, 4);
        ctx.strokeStyle = 'rgba(255, 240, 120, ' + pulse.toFixed(3) + ')';
        ctx.lineWidth = 4;
        ctx.stroke();
      }
    }

    // top-left sheen
    if (type !== 'tnt') {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-hw + 5, -hh + 3.5);
      ctx.lineTo(hw - 6, -hh + 3.5);
      ctx.stroke();
    }

    drawCracks(ctx, g);
  }

  function drawTriBlock(ctx, g) {
    var r = g.r;
    var w = r * 1.732;
    var h = r * 1.5;
    // Local-space Matter triangle (apex left); the body's initial angle of 90°
    // rotates it upright in the world.
    ctx.beginPath();
    ctx.moveTo(-r, 0);
    ctx.lineTo(r * 0.5, -r * 0.866);
    ctx.lineTo(r * 0.5, r * 0.866);
    ctx.closePath();
    ctx.fillStyle = materialFill(ctx, g.type, -w / 2, -h / 2, w, h);
    ctx.fill();
    ctx.strokeStyle = materialStroke(g.type);
    ctx.lineWidth = g.type === 'ice' ? 2.2 : 2.4;
    ctx.lineJoin = 'round';
    ctx.stroke();
    if (g.type === 'wood') {
      ctx.strokeStyle = 'rgba(85, 45, 15, 0.3)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-r * 0.65, -r * 0.12);
      ctx.lineTo(r * 0.32, -r * 0.38);
      ctx.moveTo(-r * 0.72, r * 0.14);
      ctx.lineTo(r * 0.28, r * 0.34);
      ctx.stroke();
    } else if (g.type === 'ice') {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-r * 0.55, r * 0.12);
      ctx.lineTo(r * 0.08, -r * 0.45);
      ctx.stroke();
    }
    drawCracks(ctx, g);
  }

  function drawBlock(ctx, body, time) {
    var g = body.game;
    ctx.save();
    ctx.translate(body.position.x, body.position.y);
    ctx.rotate(body.angle);
    if (g.shape === 'tri') drawTriBlock(ctx, g);
    else drawRectBlock(ctx, g, time);
    if (g.hitFlash > 0) {
      ctx.globalAlpha = Math.min(0.6, g.hitFlash);
      ctx.fillStyle = '#ffffff';
      if (g.shape === 'tri') {
        ctx.beginPath();
        ctx.moveTo(-g.r, 0);
        ctx.lineTo(g.r * 0.5, -g.r * 0.866);
        ctx.lineTo(g.r * 0.5, g.r * 0.866);
        ctx.closePath();
        ctx.fill();
      } else {
        roundRect(ctx, -g.w / 2, -g.h / 2, g.w, g.h, 4);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  /* ------------------------------------------------------------------ */
  /* Eggs, trajectories, effects                                         */
  /* ------------------------------------------------------------------ */

  function drawEgg(ctx, body, time) {
    var g = body.game;
    ctx.save();
    ctx.translate(body.position.x, body.position.y);
    ctx.rotate(body.angle);
    var r = g.radius || 10;
    ctx.fillStyle = '#fff8e6';
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.86, r * 1.08, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#c9b78a';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.fillStyle = 'rgba(200, 170, 110, 0.55)';
    ctx.beginPath();
    ctx.arc(-r * 0.3, -r * 0.25, r * 0.16, 0, TAU);
    ctx.arc(r * 0.32, r * 0.2, r * 0.13, 0, TAU);
    ctx.arc(-r * 0.1, r * 0.5, r * 0.11, 0, TAU);
    ctx.fill();
    // blinking fuse
    var blink = 0.6 + 0.4 * Math.sin(time * 0.04);
    ctx.fillStyle = 'rgba(255, 70, 50, ' + blink.toFixed(3) + ')';
    ctx.beginPath();
    ctx.arc(0, -r * 1.15, r * 0.24, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  function drawDot(ctx, x, y, r, alpha, stroke) {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = 'rgba(20, 40, 70, 0.35)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function drawTrajectories(ctx, game) {
    // faint dots from the previous shot
    var prev = game.prevTrail;
    if (prev && prev.length) {
      for (var i = 0; i < prev.length; i += 2) {
        var p = prev[i];
        if (p.x < game.camera.x - 50 || p.x > game.camera.x + FB.VIEW.w + 50) continue;
        drawDot(ctx, p.x, p.y, 2.6, 0.45, false);
      }
    }
    // predicted arc while aiming
    if (game.phase === 'dragging' && game.currentBird && !game.currentBird.game.dead) {
      var b = game.currentBird;
      var S = FB.SLING;
      var vx = (S.x - b.position.x) * S.speed;
      var vy = (S.y - b.position.y) * S.speed;
      var g = FB.GRAVITY_PER_TICK;
      var x0 = b.position.x;
      var y0 = b.position.y;
      for (var t = 4; t <= 130; t += 4) {
        var x = x0 + vx * t;
        var y = y0 + vy * t + 0.5 * g * t * t;
        if (y > FB.GROUND_Y - 4 || x > game.worldWidth + 260) break;
        var fade = 0.85 - (t / 130) * 0.45;
        drawDot(ctx, x, y, 3.4 - (t / 130) * 1.0, fade, true);
      }
    }
  }

  function drawAbilityBubble(ctx, game, time) {
    // "tap!" bubble floating above the bird while its ability is available
    if (game.phase !== 'flying' || !game.currentBird) return;
    var b = game.currentBird;
    var g = b.game;
    if (g.dead || !g.def.ability || g.abilityUsed) return;
    var x = b.position.x;
    var y = b.position.y - g.radius - 34;
    var pulse = 1 + 0.06 * Math.sin(time * 0.012);
    var label = 'TAP!';
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(pulse, pulse);
    // bubble
    ctx.fillStyle = 'rgba(8, 22, 42, 0.82)';
    roundRect(ctx, -36, -19, 72, 34, 12);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-8, 15);
    ctx.lineTo(0, 27);
    ctx.lineTo(8, 15);
    ctx.closePath();
    ctx.fillStyle = 'rgba(8, 22, 42, 0.82)';
    ctx.fill();
    ctx.fillStyle = '#ffe066';
    ctx.font = '900 17px "Arial Black", Impact, "Noto Sans KR", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 0, -1);
    ctx.restore();
  }

  function drawEffects(ctx, game) {
    var fx = game.effects;
    var i, p;

    // rings (shockwaves)
    for (i = 0; i < fx.rings.length; i++) {
      var ring = fx.rings[i];
      var a = Math.max(0, ring.life / ring.maxLife);
      ctx.globalAlpha = a * 0.9;
      ctx.strokeStyle = ring.color;
      ctx.lineWidth = Math.max(1, ring.width * a);
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, ring.r, 0, TAU);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // particles
    for (i = 0; i < fx.particles.length; i++) {
      p = fx.particles[i];
      var alpha = p.fade === false ? 1 : Math.min(1, (p.life / p.maxLife) * 1.6);
      ctx.save();
      ctx.globalAlpha = alpha * (p.alpha == null ? 1 : p.alpha);
      if (p.shape === 'rect') {
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      } else if (p.shape === 'spark') {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, TAU);
        ctx.fill();
      } else if (p.shape === 'puff') {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, TAU);
        ctx.fill();
      } else if (p.shape === 'feather') {
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size * 1.5, p.size * 0.55, 0, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.25)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(-p.size * 1.3, 0);
        ctx.lineTo(p.size * 1.3, 0);
        ctx.stroke();
      } else if (p.shape === 'star') {
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        starPath(ctx, p.size, p.size * 0.45, 5);
        ctx.fill();
      }
      ctx.restore();
    }

    // floating score texts
    for (i = 0; i < fx.texts.length; i++) {
      var t = fx.texts[i];
      var k = t.life / t.maxLife;
      var pop = t.life > t.maxLife - 0.16 ? 1 + (t.maxLife - t.life) * 1.8 : 1.14 - 0.14 * (1 - k);
      ctx.save();
      ctx.globalAlpha = Math.min(1, k * 2.2);
      ctx.translate(t.x, t.y);
      ctx.scale(pop, pop);
      ctx.font = '900 ' + t.size + 'px "Arial Black", Impact, "Noto Sans KR", "Malgun Gothic", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 6;
      ctx.strokeStyle = 'rgba(10, 20, 35, 0.75)';
      ctx.strokeText(t.str, 0, 0);
      ctx.fillStyle = t.color;
      ctx.fillText(t.str, 0, 0);
      ctx.restore();
    }
  }

  /* ------------------------------------------------------------------ */
  /* Main draw                                                           */
  /* ------------------------------------------------------------------ */

  function draw(ctx, game, time) {
    var V = FB.VIEW;
    var dpr = game.dpr || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, V.w, V.h);

    var level = game.level;
    var theme = FB.THEMES[level ? level.theme : 'day'] || FB.THEMES.day;
    var camX = game.camera.x;

    drawSky(ctx, theme, time, camX, game.worldWidth || 1500);

    // world space
    var shake = game.effects.shake;
    var shx = shake > 0 ? (Math.random() - 0.5) * shake : 0;
    var shy = shake > 0 ? (Math.random() - 0.5) * shake : 0;

    ctx.save();
    ctx.translate(-camX + shx, shy);

    drawScenery(ctx, game, theme);
    drawSlingshot(ctx);
    drawBands(ctx, game, false); // back rubber band behind the bird

    // pigs first, then blocks, then birds/eggs so active projectiles stay visible
    var i;
    for (i = 0; i < game.pigs.length; i++) {
      if (!game.pigs[i].game.dead) drawPig(ctx, game.pigs[i], time);
    }
    for (i = 0; i < game.blocks.length; i++) {
      if (!game.blocks[i].game.dead) drawBlock(ctx, game.blocks[i], time);
    }
    for (i = 0; i < game.eggs.length; i++) {
      if (!game.eggs[i].game.dead) drawEgg(ctx, game.eggs[i], time);
    }
    for (i = 0; i < game.birds.length; i++) {
      if (!game.birds[i].game.dead) drawBird(ctx, game.birds[i], time);
    }

    drawBands(ctx, game, true); // front band in front of the bird
    drawGround(ctx, game, theme);
    drawTrajectories(ctx, game);
    drawAbilityBubble(ctx, game, time);
    drawEffects(ctx, game);

    ctx.restore();

    // screen-space explosion flash
    if (game.effects.flash > 0) {
      ctx.fillStyle = 'rgba(' + game.effects.flashColor + ', ' + (game.effects.flash * 0.55).toFixed(3) + ')';
      ctx.fillRect(0, 0, V.w, V.h);
    }

    // soft vignette
    var vig = ctx.createRadialGradient(V.w / 2, V.h / 2, V.h * 0.45, V.w / 2, V.h / 2, V.w * 0.72);
    vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vig.addColorStop(1, 'rgba(5, 12, 25, 0.22)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, V.w, V.h);
  }

  FB.Render = {
    draw: draw,
    drawBirdShape: drawBirdShape,
    roundRect: roundRect,
    starPath: starPath
  };
})(window);

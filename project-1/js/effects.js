/* Fury Birds — particles, floating score text, shockwave rings, screen shake */
(function (global) {
  'use strict';

  var FB = (global.FB = global.FB || {});

  function rnd(a, b) { return a + Math.random() * (b - a); }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

  function Effects() {
    this.particles = [];
    this.texts = [];
    this.rings = [];
    this.shake = 0;
    this.flash = 0;
    this.flashColor = '255,255,255';
  }

  Effects.prototype.reset = function () {
    this.particles.length = 0;
    this.texts.length = 0;
    this.rings.length = 0;
    this.shake = 0;
    this.flash = 0;
  };

  Effects.prototype.clearTransient = function () {
    // Keeps score popups and confetti when transitioning between turns.
  };

  Effects.prototype.addParticle = function (p) {
    if (this.particles.length > 650) this.particles.shift();
    p.life = p.life == null ? 1 : p.life;
    p.maxLife = p.life;
    p.rot = p.rot || 0;
    p.vrot = p.vrot || 0;
    this.particles.push(p);
  };

  Effects.prototype.shards = function (x, y, colors, count, speed, floor) {
    for (var i = 0; i < count; i++) {
      var a = rnd(0, Math.PI * 2);
      var sp = rnd(speed * 0.25, speed);
      var size = rnd(4, 11);
      this.addParticle({
        shape: 'rect',
        x: x + rnd(-10, 10),
        y: y + rnd(-10, 10),
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - rnd(40, 160),
        gravity: 1250,
        drag: 0.35,
        floor: floor !== false,
        size: size,
        w: size * rnd(0.7, 1.7),
        h: size * rnd(0.5, 1.1),
        color: pick(colors),
        rot: rnd(0, Math.PI * 2),
        vrot: rnd(-9, 9),
        life: rnd(0.55, 1.15)
      });
    }
  };

  Effects.prototype.puffs = function (x, y, count, color, opts) {
    opts = opts || {};
    for (var i = 0; i < count; i++) {
      var a = rnd(0, Math.PI * 2);
      var sp = rnd(opts.minSpeed || 20, opts.maxSpeed || 130);
      this.addParticle({
        shape: 'puff',
        x: x + rnd(-12, 12),
        y: y + rnd(-10, 10),
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - (opts.rise || 20),
        gravity: opts.gravity || -20,
        drag: 1.6,
        size: rnd(opts.minSize || 8, opts.maxSize || 24),
        grow: opts.grow || 28,
        color: color,
        life: rnd(0.45, opts.life || 0.95),
        alpha: opts.alpha == null ? 0.75 : opts.alpha
      });
    }
  };

  Effects.prototype.sparks = function (x, y, count, colors, speed) {
    for (var i = 0; i < count; i++) {
      var a = rnd(0, Math.PI * 2);
      var sp = rnd((speed || 420) * 0.25, speed || 420);
      this.addParticle({
        shape: 'spark',
        x: x,
        y: y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        gravity: 380,
        drag: 2.2,
        size: rnd(2, 5.5),
        color: pick(colors || ['#fff3b0', '#ffd23f', '#ff9a3c', '#ffffff']),
        life: rnd(0.3, 0.75)
      });
    }
  };

  Effects.prototype.feathers = function (x, y, color, count) {
    for (var i = 0; i < (count || 6); i++) {
      var a = rnd(0, Math.PI * 2);
      var sp = rnd(40, 180);
      this.addParticle({
        shape: 'feather',
        x: x + rnd(-10, 10),
        y: y + rnd(-10, 10),
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 60,
        gravity: 260,
        drag: 1.4,
        size: rnd(5, 9),
        color: color || '#ffffff',
        rot: rnd(0, 6.28),
        vrot: rnd(-4, 4),
        life: rnd(0.9, 1.8),
        floor: false
      });
    }
  };

  Effects.prototype.stars = function (x, y, count, colors) {
    for (var i = 0; i < count; i++) {
      var a = rnd(0, Math.PI * 2);
      var sp = rnd(130, 360);
      this.addParticle({
        shape: 'star',
        x: x + rnd(-8, 8),
        y: y + rnd(-8, 8),
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 120,
        gravity: 760,
        drag: 0.6,
        size: rnd(7, 13),
        color: pick(colors || ['#ffe066', '#ffd23f', '#fff3b0', '#ffffff']),
        rot: rnd(0, 6.28),
        vrot: rnd(-8, 8),
        life: rnd(0.5, 0.95),
        floor: false
      });
    }
  };

  Effects.prototype.confetti = function (x0, x1, count) {
    var colors = ['#ff6b6b', '#ffd23f', '#6ee7b7', '#60a5fa', '#f472b6', '#ffffff', '#ffa94d'];
    for (var i = 0; i < count; i++) {
      this.addParticle({
        shape: 'rect',
        x: rnd(x0, x1),
        y: rnd(-80, 120),
        vx: rnd(-90, 90),
        vy: rnd(80, 240),
        gravity: 360,
        drag: 0.6,
        size: rnd(6, 12),
        w: rnd(5, 11),
        h: rnd(8, 15),
        color: pick(colors),
        rot: rnd(0, 6.28),
        vrot: rnd(-7, 7),
        life: rnd(1.8, 3.0),
        floor: false,
        fade: false
      });
    }
  };

  Effects.prototype.text = function (x, y, str, opts) {
    opts = opts || {};
    this.texts.push({
      x: x,
      y: y,
      str: String(str),
      color: opts.color || '#ffffff',
      size: opts.size || 26,
      life: opts.life || 1.15,
      maxLife: opts.life || 1.15,
      vy: opts.vy || -58
    });
    if (this.texts.length > 40) this.texts.shift();
  };

  Effects.prototype.ring = function (x, y, maxR, color, opts) {
    opts = opts || {};
    this.rings.push({
      x: x,
      y: y,
      r: opts.startR || 8,
      maxR: maxR,
      life: opts.life || 0.5,
      maxLife: opts.life || 0.5,
      color: color || 'rgba(255,255,255,0.9)',
      width: opts.width || 8
    });
  };

  Effects.prototype.explosion = function (x, y, radius, kind) {
    kind = kind || 'tnt';
    var hot = ['#fff3b0', '#ffd23f', '#ff9a3c', '#ff5a36', '#ffffff'];
    var smoke = kind === 'ice' ? '220, 245, 255' : '92, 86, 82';
    this.ring(x, y, radius * 1.05, 'rgba(255, 230, 150, 0.9)', { life: 0.42, width: 12 });
    this.ring(x, y, radius * 0.7, 'rgba(255, 255, 255, 0.75)', { life: 0.3, width: 7, startR: 30 });
    this.sparks(x, y, Math.round(22 + radius * 0.08), hot, 560);
    this.puffs(x, y, 14, 'rgba(' + smoke + ', 0.55)', {
      minSpeed: 40, maxSpeed: 240, minSize: 18, maxSize: 46, grow: 70, life: 1.25, gravity: -40
    });
    this.shards(x, y, kind === 'ice' ? ['#d8f5ff', '#9fe3fb'] : ['#3b1c1c', '#7b2d26', '#ffd23f'], 8, 430, true);
    this.flash = Math.min(0.55, this.flash + 0.3);
    this.flashColor = '255, 220, 150';
    this.shake = Math.min(26, this.shake + radius * 0.085);
  };

  Effects.prototype.update = function (dt) {
    var i, p;
    // particles
    for (i = this.particles.length - 1; i >= 0; i--) {
      p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy += (p.gravity || 0) * dt;
      var drag = p.drag || 0;
      if (drag) {
        var f = Math.max(0, 1 - drag * dt);
        p.vx *= f;
        p.vy *= f;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += (p.vrot || 0) * dt;
      if (p.shape === 'puff') p.size += (p.grow || 0) * dt;
      if (p.floor && p.y > FB.GROUND_Y - 3) {
        p.y = FB.GROUND_Y - 3;
        if (Math.abs(p.vy) > 70) {
          p.vy *= -0.32;
        } else {
          p.vy = 0;
        }
        p.vx *= 0.7;
        p.vrot *= 0.6;
      }
    }
    // texts
    for (i = this.texts.length - 1; i >= 0; i--) {
      var t = this.texts[i];
      t.life -= dt;
      if (t.life <= 0) {
        this.texts.splice(i, 1);
        continue;
      }
      t.y += t.vy * dt;
    }
    // rings
    for (i = this.rings.length - 1; i >= 0; i--) {
      var r = this.rings[i];
      r.life -= dt;
      if (r.life <= 0) {
        this.rings.splice(i, 1);
        continue;
      }
      var k = 1 - r.life / r.maxLife;
      r.r = r.maxR * (1 - Math.pow(1 - k, 2)) * 0.94 + 8;
    }
    // screen shake decays quickly
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 46);
    if (this.flash > 0) this.flash = Math.max(0, this.flash - dt * 2.2);
  };

  FB.Effects = Effects;
})(window);

/* Fury Birds — game rules, physics integration, turns and scoring.
   Rendering lives in render.js; DOM wiring lives in ui.js. */
(function (global) {
  'use strict';

  var FB = (global.FB = global.FB || {});
  var G = FB.GROUND_Y;
  var S = FB.SLING;
  var T = FB.TUNING;

  function removeFromArray(arr, item) {
    var i = arr.indexOf(item);
    if (i >= 0) arr.splice(i, 1);
  }

  function reducedMass(a, b) {
    var ma = a.isStatic ? 0 : a.mass;
    var mb = b.isStatic ? 0 : b.mass;
    if (!ma && !mb) return 0;
    if (!ma) return mb;
    if (!mb) return ma;
    return (ma * mb) / (ma + mb);
  }

  function Game(canvas, callbacks) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.callbacks = callbacks || {};
    this.Matter = global.Matter;
    this.dpr = 1;

    this.engine = this.Matter.Engine.create({
      positionIterations: 12,
      velocityIterations: 8,
      constraintIterations: 2
    });
    this.engine.gravity.x = 0;
    this.engine.gravity.y = FB.GRAVITY_Y;
    this.engine.gravity.scale = FB.GRAVITY_SCALE;
    this.engine.enableSleeping = false;
    this.world = this.engine.world;

    this.effects = new FB.Effects();
    this.camera = { x: 0 };

    this.phase = 'menu';
    this.paused = false;
    this.levelIndex = 0;
    this.level = FB.LEVELS[0];
    this.worldWidth = this.level.worldWidth;
    this.birdQueue = [];
    this.score = 0;

    this.blocks = [];
    this.pigs = [];
    this.birds = [];
    this.eggs = [];
    this.grounds = [];
    this.activeBirds = [];
    this.currentBird = null;
    this.currentBirdIndex = -1;
    this.pigsAlive = 0;

    this.tick = 0;
    this.turnTicks = 0;
    this.slowTicks = 0;
    this.winTick = -1;
    this.pendingExplosions = [];
    this.accumulator = 0;
    this.seedCounter = 0;
    this.currentTrail = [];
    this.prevTrail = [];
    this.soundThrottle = {};
    this.drag = { active: false, pointerX: 0, pointerY: 0 };
    this.stats = { shots: 0, blocksDestroyed: 0, pigsDefeated: 0 };

    this.onCollisionStart = this.onCollisionStart.bind(this);
    this.Matter.Events.on(this.engine, 'collisionStart', this.onCollisionStart);
  }

  /* ================================================================== */
  /* World construction                                                  */
  /* ================================================================== */

  Game.prototype.buildWorld = function (index) {
    index = FB.clamp(index, 0, FB.MAX_LEVELS - 1);
    this.levelIndex = index;
    this.level = FB.LEVELS[index];
    this.worldWidth = this.level.worldWidth;

    this.Matter.Composite.clear(this.world, false);

    this.blocks.length = 0;
    this.pigs.length = 0;
    this.birds.length = 0;
    this.eggs.length = 0;
    this.grounds.length = 0;
    this.activeBirds.length = 0;
    this.pendingExplosions.length = 0;
    this.currentBird = null;
    this.currentBirdIndex = -1;
    this.pigsAlive = 0;
    this.score = 0;
    this.tick = 0;
    this.turnTicks = 0;
    this.slowTicks = 0;
    this.winTick = -1;
    this.seedCounter = 0;
    this.accumulator = 0;
    this.paused = false;
    this.effects.reset();
    this.prevTrail = [];
    this.currentTrail = [];
    this.drag.active = false;
    this.camera.x = 0;
    this.soundThrottle = {};
    this.stats = { shots: 0, blocksDestroyed: 0, pigsDefeated: 0 };
    this.phase = 'aiming';

    // Ground: top surface exactly at GROUND_Y, extending well past the level.
    var ground = this.Matter.Bodies.rectangle(
      this.worldWidth / 2 + 600, G + 100, this.worldWidth + 5600, 200,
      { isStatic: true, friction: 0.92, frictionStatic: 1, restitution: 0.05, label: 'ground' }
    );
    ground.game = { kind: 'ground', dead: false };
    this.Matter.Composite.add(this.world, ground);
    this.grounds.push(ground);

    var i;
    for (i = 0; i < this.level.blocks.length; i++) {
      this.makeBlock(this.level.blocks[i]);
    }
    for (i = 0; i < this.level.pigs.length; i++) {
      this.makePig(this.level.pigs[i]);
    }

    this.birdQueue = this.level.birds.slice();
    return this.level;
  };

  Game.prototype.makeBlock = function (spec) {
    var mat = FB.MATERIALS[spec.type];
    if (!mat) return null;
    var M = this.Matter;
    var shape = spec.shape || 'rect';
    var opts = {
      density: mat.density,
      friction: mat.friction,
      frictionStatic: mat.frictionStatic,
      restitution: mat.restitution,
      frictionAir: mat.frictionAir,
      label: 'block'
    };
    var body;
    var area;
    if (shape === 'tri') {
      // Matter's triangle starts with a vertex pointing left; rotate it 90°
      // so the apex points up and the base sits flat on its supporting beam.
      opts.angle = Math.PI / 2;
      body = M.Bodies.polygon(spec.x, spec.y, 3, spec.r, opts);
      area = 1.299 * spec.r * spec.r;
    } else {
      body = M.Bodies.rectangle(spec.x, spec.y, spec.w, spec.h, opts);
      area = spec.w * spec.h;
    }
    this.seedCounter++;
    var seed = this.seedCounter * 0.731 + 0.17;
    var sizeFactor = 0.55 + 0.45 * Math.sqrt(Math.max(0.15, area / 3500));
    var hp = mat.hp * sizeFactor;
    if (spec.type === 'tnt') hp *= 0.9;

    body.game = {
      kind: 'block',
      type: spec.type,
      mat: mat,
      shape: shape,
      w: spec.w || 0,
      h: spec.h || 0,
      r: spec.r || 0,
      hp: hp,
      maxHp: hp,
      seed: seed,
      hitFlash: 0,
      dead: false,
      killPending: false,
      cracks: null
    };
    M.Composite.add(this.world, body);
    this.blocks.push(body);
    return body;
  };

  Game.prototype.makePig = function (spec) {
    var M = this.Matter;
    var key = spec.key || 'small';
    var pt = FB.PIG_TYPES[key] || FB.PIG_TYPES.small;
    var r = spec.r || pt.r;
    var body = M.Bodies.circle(spec.x, spec.y, r, {
      density: 0.0012,
      friction: 0.55,
      frictionStatic: 0.7,
      restitution: 0.22,
      frictionAir: 0.006,
      label: 'pig'
    });
    this.seedCounter++;
    var hp = pt.hp * (r / pt.r);
    body.game = {
      kind: 'pig',
      type: key,
      r: r,
      radius: r,
      hp: hp,
      maxHp: hp,
      score: pt.score,
      hitFlash: 0,
      dead: false,
      killPending: false,
      seed: this.seedCounter * 0.57 + 0.11
    };
    M.Composite.add(this.world, body);
    this.pigs.push(body);
    this.pigsAlive++;
    return body;
  };

  Game.prototype.spawnBird = function (silent) {
    this.currentBirdIndex++;
    if (this.currentBirdIndex >= this.birdQueue.length) return false;
    var M = this.Matter;
    var type = this.birdQueue[this.currentBirdIndex];
    var def = FB.BIRDS[type];
    // Create dynamic first, then freeze: Matter's setStatic(true) then remembers
    // the original mass/inertia so setStatic(false) at launch restores them.
    var bird = M.Bodies.circle(S.x, S.y, def.radius, {
      density: def.density,
      friction: 0.45,
      frictionStatic: 0.6,
      restitution: 0.32,
      frictionAir: 0,
      label: 'bird'
    });
    bird.game = {
      kind: 'bird',
      type: type,
      def: def,
      radius: def.radius,
      abilityUsed: false,
      extra: false,
      dead: false,
      fuse: null,
      launchTick: null,
      launched: false
    };
    M.Body.setStatic(bird, true);
    M.Body.setPosition(bird, { x: S.x, y: S.y });
    M.Body.setAngle(bird, 0);
    M.Composite.add(this.world, bird);
    this.birds.push(bird);
    this.currentBird = bird;
    this.activeBirds = [];
    this.currentTrail = [];
    this.turnTicks = 0;
    this.slowTicks = 0;
    this.winTick = -1;
    this.drag.active = false;
    if (this.phase !== 'menu') this.phase = 'aiming';

    if (!silent && this.callbacks.onBirdReady) {
      this.callbacks.onBirdReady(type, def, this.currentBirdIndex, this.currentBirdIndex + 1 >= this.birdQueue.length);
    }
    return true;
  };

  Game.prototype.startLevel = function (index) {
    this.buildWorld(index);
    this.phase = 'aiming';
    this.spawnBird(true);
    FB.Storage.markPlayed(this.levelIndex);
    if (this.callbacks.onLevelStart) {
      this.callbacks.onLevelStart(this.level, this.levelIndex, this.birdQueue);
    }
    if (this.callbacks.onScore) this.callbacks.onScore(this.score);
    if (this.callbacks.onBirdReady) {
      var b = this.currentBird;
      if (b) this.callbacks.onBirdReady(b.game.type, b.game.def, this.currentBirdIndex, this.currentBirdIndex + 1 >= this.birdQueue.length);
    }
  };

  Game.prototype.showMenu = function () {
    this.buildWorld(0);
    this.phase = 'menu';
    this.spawnBird(true);
    this.pigsAlive = this.pigs.length;
  };

  /* ================================================================== */
  /* Input entry points                                                  */
  /* ================================================================== */

  Game.prototype.pointerDown = function (vx, vy) {
    if (this.paused) return;
    if (this.phase === 'aiming') {
      var b = this.currentBird;
      if (!b || b.game.dead) return;
      var wx = vx + this.camera.x;
      var wy = vy;
      var d = Math.hypot(wx - b.position.x, wy - b.position.y);
      var nearSling = wx >= S.x - 120 && wx <= S.x + 120 && wy >= S.y - 150 && wy <= S.y + 160;
      if (d <= b.game.radius + 80 || nearSling) {
        this.drag.active = true;
        this.phase = 'dragging';
        this.drag.pointerX = wx;
        this.drag.pointerY = wy;
        this.updateDrag();
      }
    } else if (this.phase === 'flying') {
      this.triggerAbility();
    }
  };

  Game.prototype.pointerMove = function (vx, vy) {
    if (this.phase !== 'dragging' || !this.currentBird) return;
    this.drag.pointerX = vx + this.camera.x;
    this.drag.pointerY = vy;
    this.updateDrag();
  };

  Game.prototype.pointerUp = function (vx, vy) {
    if (this.phase !== 'dragging') return;
    var b = this.currentBird;
    if (!b || b.game.dead) {
      this.phase = 'aiming';
      this.drag.active = false;
      return;
    }
    if (vx != null && vy != null) {
      this.drag.pointerX = vx + this.camera.x;
      this.drag.pointerY = vy;
      this.updateDrag();
    }
    var dx = S.x - b.position.x;
    var dy = S.y - b.position.y;
    var pull = Math.hypot(dx, dy);
    this.drag.active = false;

    if (pull >= S.minPull) {
      this.launchBird(dx * S.speed, dy * S.speed);
    } else {
      this.Matter.Body.setPosition(b, { x: S.x, y: S.y });
      this.Matter.Body.setAngle(b, 0);
      this.phase = 'aiming';
    }
  };

  Game.prototype.updateDrag = function () {
    var b = this.currentBird;
    if (!b) return;
    var dx = this.drag.pointerX - S.x;
    var dy = this.drag.pointerY - S.y;
    var len = Math.hypot(dx, dy);
    if (len > S.maxPull) {
      dx = (dx / len) * S.maxPull;
      dy = (dy / len) * S.maxPull;
    }
    var px = S.x + dx;
    var py = S.y + dy;
    // Keep the bird above the ground and inside the left edge of the world.
    var minPy = S.y - S.maxPull;
    var maxPy = Math.max(S.y, G - b.game.radius - 6);
    py = FB.clamp(py, minPy, maxPy);
    px = Math.max(px, 28);
    this.Matter.Body.setPosition(b, { x: px, y: py });
    this.Matter.Body.setAngle(b, 0);
  };

  Game.prototype.launchBird = function (vx, vy) {
    var b = this.currentBird;
    if (!b) return;
    var M = this.Matter;
    M.Body.setStatic(b, false);
    M.Body.setVelocity(b, { x: vx, y: vy });
    M.Body.setAngularVelocity(b, 0.12);
    b.game.launchTick = this.tick;
    b.game.launched = true;
    this.phase = 'flying';
    this.activeBirds = [b];
    this.turnTicks = 0;
    this.slowTicks = 0;
    this.winTick = -1;
    this.currentTrail = [];
    this.prevTrail = [];
    this.stats.shots++;
    this.playSound('launch');
    this.effects.puffs(S.x, S.y, 4, 'rgba(255, 255, 255, 0.5)', {
      minSpeed: 20, maxSpeed: 90, minSize: 5, maxSize: 12, life: 0.4
    });
    if (this.callbacks.onLaunch) this.callbacks.onLaunch(b.game.type, b.game.def);
  };

  Game.prototype.triggerAbility = function () {
    var b = this.currentBird;
    if (!b || this.phase !== 'flying' || b.game.dead) return false;
    var g = b.game;
    var def = g.def;
    if (!def.ability || g.abilityUsed) return false;
    g.abilityUsed = true;

    var M = this.Matter;
    var x = b.position.x;
    var y = b.position.y;

    if (def.ability === 'boost') {
      var v = b.velocity;
      var sp = Math.hypot(v.x, v.y);
      var ux = sp > 0.01 ? v.x / sp : 1;
      var uy = sp > 0.01 ? v.y / sp : 0;
      var target = Math.min(sp * 1.85 + 5, 36);
      M.Body.setVelocity(b, { x: ux * target, y: uy * target });
      this.effects.ring(x, y, 70, 'rgba(255, 220, 80, 0.85)', { life: 0.35, width: 7 });
      this.effects.sparks(x, y, 14, ['#fff3b0', '#ffd23f', '#ffffff'], 300);
      this.playSound('boost');
    } else if (def.ability === 'split') {
      var sv = b.velocity;
      var ang = Math.atan2(sv.y, sv.x);
      var ssp = Math.hypot(sv.x, sv.y) || 1;
      var angles = [-0.27, 0.27];
      for (var i = 0; i < angles.length; i++) {
        var a = ang + angles[i];
        var ndef = FB.BIRDS.blue;
        var nb = M.Bodies.circle(
          x + Math.cos(a) * 14, y + Math.sin(a) * 14, ndef.radius,
          { density: ndef.density, friction: 0.45, frictionStatic: 0.6, restitution: 0.32, frictionAir: 0, label: 'bird' }
        );
        nb.game = {
          kind: 'bird',
          type: 'blue',
          def: ndef,
          radius: ndef.radius,
          abilityUsed: true,
          extra: true,
          dead: false,
          fuse: null,
          launchTick: this.tick,
          launched: true
        };
        M.Composite.add(this.world, nb);
        this.birds.push(nb);
        this.activeBirds.push(nb);
        M.Body.setVelocity(nb, { x: Math.cos(a) * ssp, y: Math.sin(a) * ssp });
      }
      this.effects.ring(x, y, 60, 'rgba(150, 215, 255, 0.85)', { life: 0.32, width: 6 });
      this.effects.feathers(x, y, '#4aa8ff', 8);
      this.playSound('split');
    } else if (def.ability === 'boom') {
      this.detonateBird(b);
    } else if (def.ability === 'egg') {
      var egg = M.Bodies.circle(x, y + g.radius + 22, 10, {
        density: 0.003,
        friction: 0.4,
        frictionAir: 0.002,
        restitution: 0.1,
        label: 'egg'
      });
      egg.game = {
        kind: 'egg',
        radius: 10,
        dead: false,
        queued: false,
        fuse: 3200,
        spawnedTick: this.tick
      };
      M.Composite.add(this.world, egg);
      this.eggs.push(egg);
      M.Body.setVelocity(egg, { x: b.velocity.x * 0.15, y: 4 });
      M.Body.setVelocity(b, { x: b.velocity.x * 0.8, y: -9 });
      this.effects.feathers(x, y, '#ffffff', 5);
      this.playSound('eggDrop');
    }

    if (this.callbacks.onAbility) this.callbacks.onAbility(def.ability);
    return true;
  };

  /* ================================================================== */
  /* Collisions and damage                                               */
  /* ================================================================== */

  Game.prototype.onCollisionStart = function (event) {
    var pairs = event.pairs;
    for (var i = 0; i < pairs.length; i++) {
      var a = pairs[i].bodyA;
      var b = pairs[i].bodyB;
      this.handleImpact(a, b);
    }
  };

  Game.prototype.sourceFactor = function (src, targetKind, targetMat) {
    var sg = src.game;
    if (!sg) {
      if (src.isStatic) {
        return targetKind === 'pig' ? T.materialFactor.groundVsPig : T.materialFactor.groundVsBlock;
      }
      return 0;
    }
    if (sg.kind === 'ground') {
      return targetKind === 'pig' ? T.materialFactor.groundVsPig : T.materialFactor.groundVsBlock;
    }
    if (sg.kind === 'bird') {
      if (!sg.launched || sg.launchTick === null) return 0;
      if (targetKind === 'pig') return T.materialFactor.birdVsPig * (sg.def.power || 1);
      var vs = sg.def.vs || {};
      return (vs[targetMat] != null ? vs[targetMat] : 1) * (sg.def.power || 1);
    }
    if (sg.kind === 'egg') return 1.4;
    if (sg.kind === 'block') {
      return targetKind === 'pig' ? T.materialFactor.blockVsPig : T.materialFactor.blockVsBlock;
    }
    if (sg.kind === 'pig') {
      return targetKind === 'pig' ? 0.8 : 0.42;
    }
    return 0;
  };

  Game.prototype.applyImpact = function (target, source, base, relSpeed) {
    var tg = target.game;
    if (!tg || tg.dead || tg.killPending) return;
    if (tg.kind === 'block') {
      var f = this.sourceFactor(source, 'block', tg.type);
      if (!f) return;
      this.damageBlock(target, base * f, { defer: true, source: source });
    } else if (tg.kind === 'pig') {
      var f2 = this.sourceFactor(source, 'pig', null);
      if (!f2) return;
      // gentle nudge contacts shouldn't hurt; real impacts do
      var scale = relSpeed >= 2.6 ? 1 : 0.35;
      this.damagePig(target, base * f2 * scale, source, { defer: true });
    }
  };

  Game.prototype.handleImpact = function (a, b) {
    var ga = a.game || null;
    var gb = b.game || null;

    // Eggs explode on their first contact with anything.
    if (ga && ga.kind === 'egg' && !ga.dead && !ga.queued) this.queueEggExplosion(a);
    if (gb && gb.kind === 'egg' && !gb.dead && !gb.queued) this.queueEggExplosion(b);

    var dvx = a.velocity.x - b.velocity.x;
    var dvy = a.velocity.y - b.velocity.y;
    var relSpeed = Math.hypot(dvx, dvy);
    if (relSpeed < 0.7) return;

    var rm = reducedMass(a, b);
    if (rm <= 0) return;
    var base = 0.5 * rm * relSpeed * relSpeed * T.damageScale;
    if (base < 2.5) return;

    this.applyImpact(a, b, base, relSpeed);
    this.applyImpact(b, a, base, relSpeed);

    // Impact sound (throttled by material so big collapses don't spam audio)
    var bird = (ga && ga.kind === 'bird' && ga.launched) ? a : (gb && gb.kind === 'bird' && gb.launched) ? b : null;
    var block = (ga && ga.kind === 'block') ? a : (gb && gb.kind === 'block') ? b : null;
    var pig = (ga && ga.kind === 'pig') ? a : (gb && gb.kind === 'pig') ? b : null;
    if (bird && relSpeed > 2.2 && base > 3) {
      if (pig) this.playSoundThrottled('hitPig', 50);
      else if (block) this.playSoundThrottled(block.game.mat.hitSound, 55);
      else this.playSoundThrottled('hitWood', 80);
    } else if (pig && relSpeed > 3 && base > 6) {
      this.playSoundThrottled('hitPig', 60);
    } else if (block && relSpeed > 3.5 && base > 8) {
      this.playSoundThrottled(block.game.mat.hitSound, 70);
    }

    // Black bird lights its fuse on first contact after launch
    if (bird) {
      var other = bird === a ? b : a;
      var bg = ga && ga.kind === 'bird' && ga.launched ? ga : gb;
      if (bg && bg.kind === 'bird' && bg.type === 'black' && bg.fuse === null) {
        var og = other.game;
        if (!og || (og.kind !== 'bird' && og.kind !== 'egg')) {
          if (relSpeed > 1.2) bg.fuse = T.birdFuseSeconds * 1000;
        }
      }
    }
  };

  Game.prototype.damageBlock = function (body, dmg, opts) {
    var g = body.game;
    if (!g || g.dead || g.killPending) return;
    g.hp -= dmg;
    g.hitFlash = 0.16;
    if (g.hp <= 0) {
      if (opts && opts.defer) {
        g.killPending = true;
      } else {
        this.destroyBlock(body, opts);
      }
    }
  };

  Game.prototype.damagePig = function (body, dmg, source, opts) {
    var g = body.game;
    if (!g || g.dead || g.killPending) return;
    g.hp -= dmg;
    g.hitFlash = 0.2;
    if (g.hp <= 0) {
      if (opts && opts.defer) {
        g.killPending = true;
      } else {
        this.popPig(body);
      }
    }
  };

  Game.prototype.processDeaths = function () {
    var i, body;
    var blocksCopy = this.blocks.slice();
    for (i = 0; i < blocksCopy.length; i++) {
      body = blocksCopy[i];
      if (!body.game.dead && body.game.killPending) this.destroyBlock(body, { deferred: true });
    }
    var pigsCopy = this.pigs.slice();
    for (i = 0; i < pigsCopy.length; i++) {
      body = pigsCopy[i];
      if (!body.game.dead && body.game.killPending) this.popPig(body);
    }
  };

  Game.prototype.destroyBlock = function (body, opts) {
    var g = body.game;
    if (!g || g.dead) return;
    g.dead = true;
    g.killPending = false;
    var M = this.Matter;
    M.Composite.remove(this.world, body);
    removeFromArray(this.blocks, body);

    var x = body.position.x;
    var y = body.position.y;
    var mat = g.mat;
    this.effects.shards(x, y, mat.shard, g.type === 'tnt' ? 14 : 10, 320, true);
    this.effects.puffs(x, y, 3, mat.dust + '0.5)', { minSize: 6, maxSize: 16, life: 0.6 });
    this.addScore(mat.score, x, y - 12, '+' + mat.score, '#ffffff');
    this.playSoundThrottled(mat.breakSound, 45);
    this.stats.blocksDestroyed++;

    if (g.type === 'tnt') {
      this.pendingExplosions.push({
        kind: 'tnt',
        x: x,
        y: y,
        timer: T.explosion.tntChainDelay
      });
    }
  };

  Game.prototype.popPig = function (body) {
    var g = body.game;
    if (!g || g.dead) return;
    g.dead = true;
    g.killPending = false;
    var M = this.Matter;
    M.Composite.remove(this.world, body);
    removeFromArray(this.pigs, body);
    this.pigsAlive = Math.max(0, this.pigsAlive - 1);

    var x = body.position.x;
    var y = body.position.y;
    this.effects.stars(x, y, 9);
    this.effects.puffs(x, y, 7, 'rgba(140, 220, 90, 0.55)', { minSpeed: 40, maxSpeed: 190 });
    if (g.type === 'large') {
      this.effects.shards(x, y, ['#ffd23f', '#ffe066', '#e6a800'], 9, 330, true);
      this.effects.text(x, y - 52, '대왕 돼지 격파!', { color: '#ffe066', size: 21, life: 1.3 });
    } else {
      this.effects.feathers(x, y, '#8ee05a', 3);
    }
    this.addScore(g.score, x, y - 18, '+' + g.score, '#ffe066');
    this.playSound('pigPop');
    this.effects.shake = Math.min(18, this.effects.shake + 3);
    this.stats.pigsDefeated++;
  };

  Game.prototype.addScore = function (points, x, y, label, color) {
    this.score += points;
    if (x != null && y != null) {
      this.effects.text(x, y, label || ('+' + points), {
        color: color || '#ffffff',
        size: points >= 3000 ? 30 : 22
      });
    }
    if (this.callbacks.onScore) this.callbacks.onScore(this.score);
  };

  Game.prototype.queueEggExplosion = function (egg) {
    var g = egg.game;
    if (!g || g.dead || g.queued) return;
    g.queued = true;
    this.pendingExplosions.push({
      kind: 'egg',
      body: egg,
      x: egg.position.x,
      y: egg.position.y,
      timer: 0
    });
  };

  Game.prototype.detonateBird = function (bird) {
    var g = bird.game;
    if (!g || g.dead) return;
    var x = bird.position.x;
    var y = bird.position.y;
    g.dead = true;
    this.Matter.Composite.remove(this.world, bird);
    removeFromArray(this.birds, bird);
    this.effects.feathers(x, y, '#23262d', 6);
    this.explodeAt(x, y, 'bird');
  };

  Game.prototype.explodeAt = function (x, y, kind) {
    var cfg;
    if (kind === 'tnt') {
      cfg = { radius: T.explosion.tntRadius, damage: T.explosion.tntDamage, impulse: T.explosion.tntImpulse, maxDv: T.explosion.tntMaxDv };
    } else if (kind === 'egg') {
      cfg = { radius: T.explosion.eggRadius, damage: T.explosion.eggDamage, impulse: T.explosion.eggImpulse, maxDv: T.explosion.eggMaxDv };
    } else {
      cfg = { radius: T.explosion.birdRadius, damage: T.explosion.birdDamage, impulse: T.explosion.birdImpulse, maxDv: T.explosion.birdMaxDv };
    }
    var radius = cfg.radius;
    this.effects.explosion(x, y, radius, kind === 'egg' ? 'ice' : 'tnt');
    this.playSoundThrottled('explosion', 70);
    this.effects.shake = Math.min(30, this.effects.shake + (kind === 'tnt' ? 10 : 6));

    var targets = this.blocks.concat(this.pigs, this.birds, this.eggs);
    for (var i = 0; i < targets.length; i++) {
      var target = targets[i];
      var tg = target.game;
      if (!tg || tg.dead) continue;
      var dx = target.position.x - x;
      var dy = target.position.y - y;
      var d = Math.hypot(dx, dy);
      if (d > radius) continue;
      var falloff = 1 - d / radius;
      if (falloff < 0.06) continue;
      var nx = d > 1 ? dx / d : 0;
      var ny = d > 1 ? dy / d : -1;

      if (!target.isStatic) {
        var dv = Math.min(cfg.impulse * falloff / target.mass, cfg.maxDv);
        this.Matter.Body.setVelocity(target, {
          x: target.velocity.x + nx * dv,
          y: target.velocity.y + ny * dv
        });
        this.Matter.Body.setAngularVelocity(target, target.angularVelocity + (nx >= 0 ? 1 : -1) * dv * 0.03);
      }

      if (tg.kind === 'block') {
        var mult = kind === 'tnt' ? 1.0 : kind === 'bird' ? 0.92 : 0.85;
        if (tg.type === 'ice') mult *= 1.15;
        if (tg.type === 'stone' && kind === 'egg') mult *= 0.7;
        this.damageBlock(target, cfg.damage * falloff * mult, { explosion: true });
      } else if (tg.kind === 'pig') {
        this.damagePig(target, cfg.damage * falloff * 2.2, null, {});
      } else if (tg.kind === 'egg') {
        if (!tg.queued) {
          tg.queued = true;
          this.pendingExplosions.push({ kind: 'egg', body: target, x: target.position.x, y: target.position.y, timer: 1 });
        }
      }
    }
  };

  Game.prototype.updatePendingExplosions = function () {
    var list = this.pendingExplosions;
    for (var i = list.length - 1; i >= 0; i--) {
      var ex = list[i];
      ex.timer--;
      if (ex.timer > 0) continue;
      list.splice(i, 1);
      if (ex.kind === 'egg') {
        var egg = ex.body;
        if (!egg || egg.game.dead) continue;
        egg.game.dead = true;
        this.Matter.Composite.remove(this.world, egg);
        removeFromArray(this.eggs, egg);
        this.explodeAt(ex.x, ex.y, 'egg');
      } else {
        this.explodeAt(ex.x, ex.y, 'tnt');
      }
    }
  };

  Game.prototype.cleanupOffscreen = function () {
    var i, body;
    var off = function (b) {
      return b.position.y > 940 || b.position.x < -420 || b.position.x > this.worldWidth + 700;
    }.bind(this);

    var blocksCopy = this.blocks.slice();
    for (i = 0; i < blocksCopy.length; i++) {
      body = blocksCopy[i];
      if (off(body)) {
        body.game.dead = true;
        this.Matter.Composite.remove(this.world, body);
        removeFromArray(this.blocks, body);
      }
    }
    var pigsCopy = this.pigs.slice();
    for (i = 0; i < pigsCopy.length; i++) {
      body = pigsCopy[i];
      if (off(body)) {
        // clamp the popup so its score text stays visible
        body.position.x = FB.clamp(body.position.x, 40, this.worldWidth - 40);
        body.position.y = Math.min(body.position.y, 760);
        this.popPig(body);
      }
    }
    var birdsCopy = this.activeBirds.slice();
    for (i = 0; i < birdsCopy.length; i++) {
      body = birdsCopy[i];
      if (!body.game.dead && off(body)) {
        body.game.dead = true;
        this.Matter.Composite.remove(this.world, body);
        removeFromArray(this.birds, body);
      }
    }
    var eggsCopy = this.eggs.slice();
    for (i = 0; i < eggsCopy.length; i++) {
      body = eggsCopy[i];
      if (!body.game.dead && off(body) && !body.game.queued) {
        body.game.dead = true;
        this.Matter.Composite.remove(this.world, body);
        removeFromArray(this.eggs, body);
      }
    }
  };

  /* ================================================================== */
  /* Turn flow                                                           */
  /* ================================================================== */

  Game.prototype.endTurn = function () {
    if (this.pigsAlive <= 0) return;
    this.prevTrail = this.currentTrail.slice();
    this.currentTrail = [];

    var i, b;
    for (i = 0; i < this.activeBirds.length; i++) {
      b = this.activeBirds[i];
      if (!b.game.dead) {
        b.game.dead = true;
        this.Matter.Composite.remove(this.world, b);
        removeFromArray(this.birds, b);
        this.effects.feathers(b.position.x, b.position.y, b.game.def.color || '#ffffff', 3);
      }
    }
    this.activeBirds = [];

    var eggsCopy = this.eggs.slice();
    for (i = 0; i < eggsCopy.length; i++) {
      b = eggsCopy[i];
      if (!b.game.dead) {
        b.game.dead = true;
        this.Matter.Composite.remove(this.world, b);
        removeFromArray(this.eggs, b);
      }
    }
    this.currentBird = null;

    if (this.currentBirdIndex + 1 >= this.birdQueue.length) {
      this.phase = 'lost';
      this.playSound('lose');
      if (this.callbacks.onLose) this.callbacks.onLose();
    } else {
      this.spawnBird();
    }
  };

  Game.prototype.finishWin = function () {
    if (this.phase === 'won') return;
    var currentBirdWasLaunched = this.phase === 'flying';
    this.phase = 'won';
    var unused = Math.max(0, this.birdQueue.length - this.currentBirdIndex - (currentBirdWasLaunched ? 1 : 0));
    var bonus = unused * 10000;
    if (bonus > 0) {
      this.score += bonus;
      this.effects.text(S.x + 190, S.y - 110, '남은 새 보너스 +' + bonus, {
        color: '#ffe066',
        size: 30,
        life: 1.6
      });
      if (this.callbacks.onScore) this.callbacks.onScore(this.score);
    }

    var level = this.level;
    var stars = this.score >= level.starScores[1] ? 3 : this.score >= level.starScores[0] ? 2 : 1;
    var record = FB.Storage.recordWin(level.id, this.score, stars);
    FB.Storage.markPlayed(this.levelIndex);
    this.stats.shots = this.currentBirdIndex + 1;

    this.playSound('win');
    this.effects.confetti(this.camera.x - 20, this.camera.x + FB.VIEW.w + 20, 120);

    if (this.callbacks.onWin) {
      this.callbacks.onWin({
        levelIndex: this.levelIndex,
        level: level,
        score: this.score,
        bonus: bonus,
        unused: unused,
        stars: stars,
        isNewBest: record.isNewBest,
        best: record.best,
        prevStars: record.prevStars,
        hasNext: this.levelIndex + 1 < FB.MAX_LEVELS,
        nextUnlocked: this.levelIndex + 1 < FB.MAX_LEVELS
      });
    }
  };

  Game.prototype.updateTurn = function () {
    if (this.phase !== 'flying' && this.phase !== 'aiming' && this.phase !== 'dragging') return;

    if (this.pigsAlive <= 0) {
      if (this.winTick < 0) this.winTick = this.tick;
      if (this.tick - this.winTick >= 58) {
        this.finishWin();
      }
      return;
    } else {
      this.winTick = -1;
    }

    if (this.phase !== 'flying') return;
    this.turnTicks++;

    // previous-shot trajectory dots
    var main = this.currentBird;
    if (main && !main.game.dead && this.tick % 3 === 0) {
      this.currentTrail.push({ x: main.position.x, y: main.position.y });
      if (this.currentTrail.length > 260) this.currentTrail.shift();
    }

    var moving = false;
    var i, b, sp;
    for (i = 0; i < this.activeBirds.length; i++) {
      b = this.activeBirds[i];
      if (b.game.dead) continue;
      sp = Math.hypot(b.velocity.x, b.velocity.y);
      if (sp > 0.55) moving = true;
      // a bird hovering in mid-air counts as moving even when its velocity is small at apex
      if (b.position.y < G - 3 && sp > 0.2) moving = true;
    }
    for (i = 0; i < this.eggs.length; i++) {
      var eg = this.eggs[i];
      if (!eg.game.dead && !eg.game.queued && Math.hypot(eg.velocity.x, eg.velocity.y) > 0.6) moving = true;
    }

    if (moving) this.slowTicks = 0;
    else this.slowTicks++;

    if (this.slowTicks >= 34 || this.turnTicks > FB.MAX_LEVEL_TICKS) {
      this.endTurn();
    }
  };

  /* ================================================================== */
  /* Simulation step + frame update                                      */
  /* ================================================================== */

  Game.prototype.step = function () {
    if (this.phase === 'won' || this.phase === 'lost' || this.phase === 'menu') return;
    this.tick++;
    this.Matter.Engine.update(this.engine, FB.FIXED_DT);
    this.applyRollingResistance();
    this.processDeaths();
    this.updatePendingExplosions();
    this.cleanupOffscreen();
    this.updateTurn();
  };

  /* Birds that reached the ground shouldn't roll forever (Matter's ideal
     circles have no rolling resistance). Add a little damping while grounded
     so a turn wraps up promptly once the action has settled. */
  Game.prototype.applyRollingResistance = function () {
    if (this.phase !== 'flying') return;
    var M = this.Matter;
    for (var i = 0; i < this.activeBirds.length; i++) {
      var b = this.activeBirds[i];
      var g = b.game;
      if (g.dead || !g.launched) continue;
      var nearGround = b.position.y >= G - g.radius - 1.5;
      if (!nearGround) continue;
      var vx = b.velocity.x;
      var vy = b.velocity.y;
      var speed = Math.hypot(vx, vy);
      if (speed < 0.08 && Math.abs(b.angularVelocity) < 0.05) continue;
      var damp = speed > 4 ? 0.965 : 0.94;
      M.Body.setVelocity(b, { x: vx * damp, y: vy > 0.5 ? vy * 0.9 : vy * damp });
      M.Body.setAngularVelocity(b, b.angularVelocity * 0.92);
    }
  };

  Game.prototype.update = function (dt) {
    if (dt > 0) {
      var i;
      for (i = 0; i < this.blocks.length; i++) {
        var bg = this.blocks[i].game;
        if (bg.hitFlash > 0) bg.hitFlash = Math.max(0, bg.hitFlash - dt * 5);
      }
      for (i = 0; i < this.pigs.length; i++) {
        var pg = this.pigs[i].game;
        if (pg.hitFlash > 0) pg.hitFlash = Math.max(0, pg.hitFlash - dt * 5);
      }
      // black bird fuses
      if (this.phase === 'flying') {
        for (i = 0; i < this.activeBirds.length; i++) {
          var bird = this.activeBirds[i];
          var g = bird.game;
          if (!g.dead && g.fuse !== null) {
            g.fuse -= dt * 1000;
            if (g.fuse <= 0) this.detonateBird(bird);
          }
        }
      }
      // egg safety fuses
      var eggsCopy = this.eggs.slice();
      for (i = 0; i < eggsCopy.length; i++) {
        var egg = eggsCopy[i];
        if (!egg.game.dead && !egg.game.queued) {
          egg.game.fuse -= dt * 1000;
          if (egg.game.fuse <= 0) this.queueEggExplosion(egg);
        }
      }

      // camera
      if (this.phase === 'flying') {
        var cb = this.currentBird;
        if (cb && cb.position) {
          var maxCam = Math.max(0, this.worldWidth - FB.VIEW.w) + 130;
          var target = FB.clamp(cb.position.x - FB.VIEW.w * 0.54, 0, maxCam);
          this.camera.x += (target - this.camera.x) * Math.min(1, dt * 4.2);
        }
      } else if (this.phase === 'aiming' || this.phase === 'dragging') {
        this.camera.x += (0 - this.camera.x) * Math.min(1, dt * 4.2);
        if (this.camera.x < 0.5) this.camera.x = 0;
      }
    }
    this.effects.update(dt);
  };

  Game.prototype.playSound = function (name) {
    if (FB.Audio) FB.Audio.play(name);
  };

  Game.prototype.playSoundThrottled = function (name, ms) {
    var now = (global.performance && global.performance.now) ? global.performance.now() : Date.now();
    if (this.soundThrottle[name] && now - this.soundThrottle[name] < ms) return;
    this.soundThrottle[name] = now;
    this.playSound(name);
  };

  Game.prototype.isSimulating = function () {
    return !this.paused && this.phase !== 'menu' && this.phase !== 'won' && this.phase !== 'lost';
  };

  /* ================================================================== */
  /* Debug / test helpers (used by the automated verification harness)   */
  /* ================================================================== */

  Game.prototype.debugLaunch = function (angleDeg, power) {
    if (this.phase !== 'aiming' || !this.currentBird) return false;
    var p = FB.clamp(power, 0.05, 1);
    var speed = S.maxPull * S.speed * p;
    var rad = angleDeg * Math.PI / 180;
    var vx = Math.cos(rad) * speed;
    var vy = -Math.sin(rad) * speed;
    this.Matter.Body.setPosition(this.currentBird, { x: S.x - vx / S.speed, y: S.y - vy / S.speed });
    this.Matter.Body.setAngle(this.currentBird, 0);
    this.phase = 'dragging';
    this.drag.active = false;
    this.launchBird(vx, vy);
    return true;
  };

  Game.prototype.debugStep = function (n) {
    for (var i = 0; i < n; i++) {
      if (this.phase === 'won' || this.phase === 'lost' || this.phase === 'menu') break;
      this.step();
      this.update(FB.FIXED_DT / 1000);
    }
  };

  /* Runs one complete shot synchronously and returns the resulting state.
     Used by the automated solver; option.abilityAt is a tick offset. */
  Game.prototype.debugPlayShot = function (angleDeg, power, abilityAt) {
    if (this.phase !== 'aiming') return this.debugState();
    this.debugLaunch(angleDeg, power);
    var abilityDone = abilityAt == null;
    var ticks = 0;
    while (this.phase === 'flying' && ticks < 900) {
      this.step();
      this.update(FB.FIXED_DT / 1000);
      ticks++;
      if (!abilityDone && ticks === abilityAt) {
        this.triggerAbility();
        abilityDone = true;
      }
    }
    // let structures settle briefly before reporting
    for (var k = 0; k < 8 && this.phase === 'aiming'; k++) {
      this.step();
      this.update(FB.FIXED_DT / 1000);
    }
    return this.debugState();
  };

  Game.prototype.debugState = function () {
    var pigHp = 0, pigMax = 0, blockHp = 0, blockMax = 0;
    var i;
    for (i = 0; i < this.pigs.length; i++) {
      var pg = this.pigs[i].game;
      if (pg.dead) continue;
      pigHp += Math.max(0, pg.hp);
      pigMax += pg.maxHp;
    }
    for (i = 0; i < this.blocks.length; i++) {
      var bg = this.blocks[i].game;
      if (bg.dead) continue;
      blockHp += Math.max(0, bg.hp);
      blockMax += bg.maxHp;
    }
    return {
      phase: this.phase,
      levelIndex: this.levelIndex,
      score: this.score,
      pigsAlive: this.pigsAlive,
      pigsDefeated: this.stats.pigsDefeated,
      pigsHpFrac: pigMax > 0 ? pigHp / pigMax : 0,
      blocksHpFrac: blockMax > 0 ? blockHp / blockMax : 0,
      currentBirdIndex: this.currentBirdIndex,
      birdQueueLength: this.birdQueue.length,
      queue: this.birdQueue.slice(),
      blocks: this.blocks.length,
      tick: this.tick
    };
  };

  FB.Game = Game;
})(window);

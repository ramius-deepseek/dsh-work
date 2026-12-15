/* Fury Birds — bootstrap: canvas sizing and the fixed-timestep game loop */
(function (global) {
  'use strict';

  var FB = global.FB;
  var doc = global.document;

  function boot() {
    var canvas = doc.getElementById('game');
    if (!canvas || !global.Matter) return;

    var game = new FB.Game(canvas, {});
    game.ctx = canvas.getContext('2d');

    function applySize() {
      var dpr = Math.min(global.devicePixelRatio || 1, 2);
      game.dpr = dpr;
      canvas.width = Math.round(FB.VIEW.w * dpr);
      canvas.height = Math.round(FB.VIEW.h * dpr);
    }
    applySize();

    var ui = new FB.UI(game);

    global.addEventListener('resize', applySize);

    // Debug/verification handles (also handy for tinkering in the console).
    global.__furyGame = game;
    global.__furyUI = ui;

    var last = global.performance ? global.performance.now() : Date.now();
    var running = true;

    function frame(now) {
      if (!running) return;
      var dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;

      if (game.isSimulating()) {
        game.accumulator += dt * 1000;
        var steps = 0;
        while (game.accumulator >= FB.FIXED_DT && steps < 4) {
          game.step();
          game.accumulator -= FB.FIXED_DT;
          steps++;
        }
        if (steps === 4) game.accumulator = 0; // avoid spiral of death after a stall
      } else {
        game.accumulator = 0;
      }

      game.update(game.paused ? 0 : dt);
      FB.Render.draw(game.ctx, game, now);
      global.requestAnimationFrame(frame);
    }

    global.requestAnimationFrame(frame);

    // React to DPR changes (e.g. moving the window to another display).
    if (global.matchMedia) {
      var mq = global.matchMedia('(resolution: ' + (global.devicePixelRatio || 1) + 'dppx)');
      var onChange = function () {
        applySize();
        if (mq.removeEventListener) mq.removeEventListener('change', onChange);
        else if (mq.removeListener) mq.removeListener(onChange);
        mq = global.matchMedia('(resolution: ' + (global.devicePixelRatio || 1) + 'dppx)');
        if (mq.addEventListener) mq.addEventListener('change', onChange);
        else if (mq.addListener) mq.addListener(onChange);
      };
      if (mq.addEventListener) mq.addEventListener('change', onChange);
      else if (mq.addListener) mq.addListener(onChange);
    }
  }

  if (doc.readyState === 'loading') {
    doc.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(window);

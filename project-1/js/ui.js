/* Fury Birds — DOM UI: title, level select, how-to, HUD, pause and results */
(function (global) {
  'use strict';

  var FB = (global.FB = global.FB || {});
  var doc = global.document;

  function $(id) { return doc.getElementById(id); }

  function fmt(n) {
    return Math.round(n).toLocaleString('en-US');
  }

  var BIRD_ICON = {
    red: { base: '#e63946', dark: '#9e1b2a', belly: '#ffd9d2' },
    yellow: { base: '#ffd23f', dark: '#c99400', belly: '#fff6c9' },
    blue: { base: '#4aa8ff', dark: '#2465ad', belly: '#e2f4ff' },
    black: { base: '#23262d', dark: '#0a0c10', belly: '#4a4f59' },
    white: { base: '#f3f2e8', dark: '#b8b6a6', belly: '#ffffff' }
  };

  function birdIcon(type, cls) {
    var p = BIRD_ICON[type] || BIRD_ICON.red;
    var tuft = '';
    if (type === 'black') {
      tuft = '<path d="M25 9 q3 -5 8 -6" stroke="#b9834f" stroke-width="2.5" fill="none" stroke-linecap="round"/>' +
        '<circle cx="34" cy="2.8" r="3" fill="#ffd23f"/>';
    } else if (type === 'yellow') {
      tuft = '<path d="M21 10 L25 3 L28 9 L32 4 L34 11 Z" fill="' + p.dark + '"/>';
    } else if (type === 'red') {
      tuft = '<path d="M20 10 q-2 -6 3 -8 q1 3 4 4 q2 -3 5 -2 q0 3 -3 5 z" fill="' + p.dark + '"/>';
    } else if (type === 'blue') {
      tuft = '<path d="M23 10 q1 -5 5 -7 q0 4 -2 8 z" fill="' + p.dark + '"/>';
    } else {
      tuft = '<path d="M23 10 q1 -5 4 -7 q0 4 -1 8 z" fill="' + p.dark + '"/>';
    }
    return '<svg class="' + (cls || '') + '" viewBox="0 0 48 48" aria-hidden="true" focusable="false">' +
      '<ellipse cx="9" cy="26" rx="7" ry="3.6" fill="' + p.dark + '" transform="rotate(-12 9 26)"/>' +
      tuft +
      '<circle cx="24" cy="25" r="17" fill="' + p.base + '" stroke="' + p.dark + '" stroke-width="2"/>' +
      '<ellipse cx="26" cy="33" rx="10" ry="6.5" fill="' + p.belly + '" opacity="0.55"/>' +
      '<circle cx="19" cy="21" r="5.2" fill="#fff"/><circle cx="30" cy="21" r="5.2" fill="#fff"/>' +
      '<circle cx="20.6" cy="22.2" r="2.4" fill="#111"/><circle cx="31.6" cy="22.2" r="2.4" fill="#111"/>' +
      '<circle cx="19.8" cy="20.8" r="0.9" fill="#fff"/><circle cx="30.8" cy="20.8" r="0.9" fill="#fff"/>' +
      '<path d="M13 14 L21 18 M36 14 L29 18" stroke="' + p.dark + '" stroke-width="3.2" stroke-linecap="round"/>' +
      '<path d="M32 23 L45 26 L33 31 Z" fill="#ffb703" stroke="#d97b00" stroke-width="1.2" stroke-linejoin="round"/>' +
      '</svg>';
  }

  var ICONS = {
    soundOn: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor" stroke="none"/><path d="M16 8.5a5 5 0 0 1 0 7"/><path d="M18.5 6a8.5 8.5 0 0 1 0 12"/></svg>',
    soundOff: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor" stroke="none"/><path d="M16.5 9.5l5 5M21.5 9.5l-5 5"/></svg>',
    restart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.34-5.66"/><path d="M20 4v5h-5"/></svg>',
    pause: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1.2"/><rect x="14" y="5" width="4" height="14" rx="1.2"/></svg>',
    lock: '<svg class="level-lock" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>'
  };

  function UI(game) {
    this.game = game;
    this.screen = 'title';
    this.resultInfo = null;
    this.resultTimer = null;
    this.hintTimer = null;
    this.pointerId = null;

    this.el = {
      canvas: $('game'),
      hud: $('hud'),
      hudLevelNum: $('hud-level-num'),
      hudLevelName: $('hud-level-name'),
      hudScore: $('hud-score'),
      hudBirds: $('hud-birds'),
      hint: $('hint-toast'),
      screens: {
        title: $('screen-title'),
        levels: $('screen-levels'),
        howto: $('screen-howto'),
        pause: $('screen-pause'),
        result: $('screen-result')
      },
      titleStars: $('title-stars'),
      levelGrid: $('level-grid'),
      levelsTotal: $('levels-total'),
      birdGuide: $('bird-guide'),
      resultEyebrow: $('result-eyebrow'),
      resultTitle: $('result-title'),
      resultStars: $('result-stars'),
      resultScore: $('result-score'),
      resultBest: $('result-best'),
      resultNote: $('result-note'),
      btnResultPrimary: $('btn-result-primary'),
      btnResultRetry: $('btn-result-retry'),
      btnResultLevels: $('btn-result-levels'),
      btnTitleSound: $('btn-title-sound'),
      btnPauseSound: $('btn-pause-sound'),
      btnHudSound: $('btn-hud-sound'),
      btnHudPause: $('btn-hud-pause'),
      btnHudRestart: $('btn-hud-restart')
    };

    this.buildGuide();
    this.bindStatic();
    this.bindCanvas();
    this.bindKeyboard();

    game.callbacks = {
      onLevelStart: this.onLevelStart.bind(this),
      onScore: this.onScore.bind(this),
      onBirdReady: this.onBirdReady.bind(this),
      onLaunch: this.onLaunch.bind(this),
      onAbility: this.onAbility.bind(this),
      onWin: this.onWin.bind(this),
      onLose: this.onLose.bind(this)
    };

    this.el.btnHudRestart.innerHTML = ICONS.restart;
    this.el.btnHudPause.innerHTML = ICONS.pause;
    this.updateSoundUI();
    this.showTitle();
    game.showMenu();
    this.refreshTitle();
  }

  /* ------------------------------------------------------------------ */
  /* Setup                                                               */
  /* ------------------------------------------------------------------ */

  UI.prototype.buildGuide = function () {
    var html = '';
    Object.keys(FB.BIRDS).forEach(function (key) {
      var def = FB.BIRDS[key];
      html += '<div class="bird-card">' + birdIcon(key) +
        '<strong>' + def.name + '</strong>' +
        '<span class="bird-ability">' + def.abilityName + '</span>' +
        '<p>' + def.desc + '</p></div>';
    });
    this.el.birdGuide.innerHTML = html;
  };

  UI.prototype.on = function (id, handler) {
    var el = $(id);
    if (!el) return;
    var self = this;
    el.addEventListener('click', function (e) {
      FB.Audio.unlock();
      FB.Audio.play('click');
      handler.call(self, e);
    });
  };

  UI.prototype.bindStatic = function () {
    this.on('btn-play', function () { this.startLevel(FB.Storage.nextLevelToPlay()); });
    this.on('btn-levels', function () { this.showLevels(); });
    this.on('btn-howto', function () { this.showHowto(); });
    this.on('btn-title-sound', function () { this.toggleSound(); });
    this.on('btn-levels-back', function () { this.showTitle(); });
    this.on('btn-howto-back', function () {
      if (this.screen === 'howto') this.showTitle();
    });
    this.on('btn-hud-sound', function () { this.toggleSound(); });
    this.on('btn-hud-restart', function () { this.restartLevel(); });
    this.on('btn-hud-pause', function () { this.openPause(); });
    this.on('btn-pause-sound', function () { this.toggleSound(); });
    this.on('btn-resume', function () { this.resume(); });
    this.on('btn-pause-restart', function () {
      this.game.paused = false;
      FB.Audio.duckMusic(false);
      this.startLevel(this.game.levelIndex);
    });
    this.on('btn-pause-levels', function () {
      this.game.paused = false;
      FB.Audio.duckMusic(false);
      this.showLevels();
    });
    this.on('btn-result-retry', function () {
      if (this.resultInfo) this.startLevel(this.resultInfo.levelIndex);
    });
    this.on('btn-result-levels', function () { this.showLevels(); });
    this.on('btn-result-primary', function () {
      var r = this.resultInfo;
      if (!r) return;
      if (!r.won) {
        this.startLevel(r.levelIndex);
      } else if (r.hasNext) {
        this.startLevel(r.levelIndex + 1);
      } else {
        this.showLevels();
      }
    });
  };

  UI.prototype.bindCanvas = function () {
    var canvas = this.el.canvas;
    var self = this;
    var game = this.game;

    function toView(e) {
      var rect = canvas.getBoundingClientRect();
      return {
        x: ((e.clientX - rect.left) / rect.width) * FB.VIEW.w,
        y: ((e.clientY - rect.top) / rect.height) * FB.VIEW.h
      };
    }

    canvas.addEventListener('pointerdown', function (e) {
      if (e.button != null && e.button !== 0) return;
      FB.Audio.unlock();
      if (game.paused || self.screen !== null) return;
      var p = toView(e);
      game.pointerDown(p.x, p.y);
      if (game.phase === 'dragging' || game.phase === 'flying') {
        self.pointerId = e.pointerId;
        try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      }
      if (game.phase === 'dragging') canvas.classList.add('dragging');
      e.preventDefault();
    });

    canvas.addEventListener('pointermove', function (e) {
      if (game.phase !== 'dragging' || e.pointerId !== self.pointerId) return;
      var p = toView(e);
      game.pointerMove(p.x, p.y);
      e.preventDefault();
    });

    function finish(e) {
      if (e.pointerId !== self.pointerId) return;
      self.pointerId = null;
      canvas.classList.remove('dragging');
      try { canvas.releasePointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      if (game.phase === 'dragging') {
        var p = toView(e);
        game.pointerUp(p.x, p.y);
      }
      e.preventDefault();
    }

    canvas.addEventListener('pointerup', finish);
    canvas.addEventListener('pointercancel', function (e) {
      if (e.pointerId !== self.pointerId) return;
      self.pointerId = null;
      canvas.classList.remove('dragging');
      if (game.phase === 'dragging') game.pointerUp(null, null);
    });
    canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  };

  UI.prototype.bindKeyboard = function () {
    var self = this;
    doc.addEventListener('keydown', function (e) {
      if (e.repeat) return;
      var game = self.game;
      var playing = self.screen === null && !game.paused;

      if (e.code === 'KeyM') {
        self.toggleSound();
        return;
      }
      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (self.screen === 'pause') {
          self.resume();
          e.preventDefault();
        } else if (self.screen === 'result') {
          self.showLevels();
          e.preventDefault();
        } else if (playing && (game.phase === 'aiming' || game.phase === 'dragging' || game.phase === 'flying')) {
          self.openPause();
          e.preventDefault();
        }
        return;
      }
      if (e.code === 'KeyR') {
        if (playing && (game.phase === 'aiming' || game.phase === 'dragging' || game.phase === 'flying')) {
          self.restartLevel();
          e.preventDefault();
        }
        return;
      }
      if (e.code === 'Space' || e.code === 'Enter') {
        if (playing && game.phase === 'flying') {
          game.triggerAbility();
          e.preventDefault();
        }
      }
    });

    doc.addEventListener('visibilitychange', function () {
      if (doc.hidden && self.screen === null && !self.game.paused &&
        (self.game.phase === 'aiming' || self.game.phase === 'dragging' || self.game.phase === 'flying')) {
        self.openPause();
      }
    });
  };

  /* ------------------------------------------------------------------ */
  /* Screens                                                             */
  /* ------------------------------------------------------------------ */

  UI.prototype.showScreen = function (name) {
    var screens = this.el.screens;
    Object.keys(screens).forEach(function (key) {
      if (!screens[key]) return;
      screens[key].classList.toggle('hidden', key !== name);
    });
    this.screen = name;
    if (name !== null) this.hideHint();
  };

  UI.prototype.refreshTitle = function () {
    var total = FB.Storage.totalStars();
    var max = FB.MAX_LEVELS * 3;
    if (this.el.titleStars) this.el.titleStars.textContent = total + ' / ' + max;
    if (this.el.levelsTotal) this.el.levelsTotal.textContent = '★ ' + total + ' / ' + max;
  };

  UI.prototype.showTitle = function () {
    this.clearResultTimer();
    this.game.paused = false;
    FB.Audio.duckMusic(false);
    if (this.game.phase !== 'menu') this.game.showMenu();
    this.el.hud.classList.add('hidden');
    this.refreshTitle();
    this.showScreen('title');
  };

  UI.prototype.showHowto = function () {
    this.showScreen('howto');
  };

  UI.prototype.showLevels = function () {
    this.clearResultTimer();
    this.game.paused = false;
    FB.Audio.duckMusic(false);
    if (this.game.phase !== 'menu') this.game.showMenu();
    this.el.hud.classList.add('hidden');
    this.rebuildLevelGrid();
    this.refreshTitle();
    this.showScreen('levels');
  };

  UI.prototype.rebuildLevelGrid = function () {
    var html = '';
    for (var i = 0; i < FB.MAX_LEVELS; i++) {
      var level = FB.LEVELS[i];
      var unlocked = FB.Storage.isUnlocked(i);
      var saved = FB.Storage.getLevel(level.id);
      var theme = FB.THEMES[level.theme] || FB.THEMES.day;
      var stars = '';
      for (var s = 0; s < 3; s++) {
        stars += '<span class="' + (s < saved.stars ? 'on' : '') + '">★</span>';
      }
      html += '<button type="button" class="level-card' + (unlocked ? '' : ' locked') + '" data-level="' + i + '"' +
        (unlocked ? '' : ' aria-disabled="true"') + ' aria-label="레벨 ' + level.id + ' ' + level.name +
        (unlocked ? ', 별 ' + saved.stars + '개' : ', 잠김') + '">' +
        '<span class="level-badge">' + level.id + '</span>' +
        '<span class="level-theme-chip">' + theme.label + '</span>' +
        '<span class="level-name">' + level.name + '</span>' +
        '<span class="level-stars" aria-hidden="true">' + stars + '</span>' +
        '<span class="level-meta">' + (unlocked ? (saved.best > 0 ? '최고 ' + fmt(saved.best) : '도전해 보세요') : '이전 레벨 클리어 필요') + '</span>' +
        (unlocked ? '' : ICONS.lock) +
        '</button>';
    }
    var grid = this.el.levelGrid;
    grid.innerHTML = html;
    var self = this;
    Array.prototype.forEach.call(grid.querySelectorAll('.level-card'), function (card) {
      card.addEventListener('click', function () {
        FB.Audio.unlock();
        FB.Audio.play('click');
        var idx = parseInt(card.getAttribute('data-level'), 10);
        if (!FB.Storage.isUnlocked(idx)) {
          card.animate(
            [{ transform: 'translateX(0)' }, { transform: 'translateX(-5px)' }, { transform: 'translateX(5px)' }, { transform: 'translateX(0)' }],
            { duration: 180 }
          );
          return;
        }
        self.startLevel(idx);
      });
    });
  };

  UI.prototype.startLevel = function (index) {
    this.clearResultTimer();
    FB.Audio.unlock();
    FB.Audio.duckMusic(false);
    this.game.paused = false;
    this.resultInfo = null;
    this.game.startLevel(index);
  };

  UI.prototype.restartLevel = function () {
    if (this.screen !== null) return;
    this.clearResultTimer();
    this.startLevel(this.game.levelIndex);
  };

  UI.prototype.openPause = function () {
    if (this.screen !== null) return;
    if (!this.game.isSimulating()) return;
    this.game.paused = true;
    FB.Audio.duckMusic(true);
    this.showScreen('pause');
  };

  UI.prototype.resume = function () {
    if (this.screen !== 'pause') return;
    this.game.paused = false;
    FB.Audio.duckMusic(false);
    this.showScreen(null);
  };

  /* ------------------------------------------------------------------ */
  /* HUD & hints                                                         */
  /* ------------------------------------------------------------------ */

  UI.prototype.updateBirdChips = function () {
    var game = this.game;
    var html = '';
    var spentCount = 0;
    for (var i = 0; i < game.birdQueue.length; i++) {
      var type = game.birdQueue[i];
      var spent = i < game.currentBirdIndex ||
        (i === game.currentBirdIndex && (game.phase === 'flying' || game.phase === 'won' || game.phase === 'lost'));
      var current = i === game.currentBirdIndex && !spent;
      if (spent) spentCount++;
      var cls = (spent ? 'spent ' : '') + (current ? 'current' : '');
      html += birdIcon(type, cls.trim());
      if (i < game.birdQueue.length - 1) html += ' ';
    }
    this.el.hudBirds.innerHTML = html;
    this.el.hudBirds.setAttribute('aria-label', '남은 새 ' + Math.max(0, game.birdQueue.length - spentCount) + '마리');
  };

  UI.prototype.showHint = function (html, duration) {
    var el = this.el.hint;
    el.innerHTML = html;
    el.classList.remove('hidden');
    if (this.hintTimer) global.clearTimeout(this.hintTimer);
    this.hintTimer = global.setTimeout(function () {
      el.classList.add('hidden');
    }, duration || 3400);
  };

  UI.prototype.hideHint = function () {
    if (this.hintTimer) {
      global.clearTimeout(this.hintTimer);
      this.hintTimer = null;
    }
    if (this.el.hint) this.el.hint.classList.add('hidden');
  };

  UI.prototype.onLevelStart = function (level, index, queue) {
    this.clearResultTimer();
    this.resultInfo = null;
    this.el.hud.classList.remove('hidden');
    this.el.hudLevelNum.textContent = '레벨 ' + level.id;
    this.el.hudLevelName.textContent = level.name;
    this.el.hudScore.textContent = '0';
    this.updateBirdChips();
    this.showScreen(null);
  };

  UI.prototype.onScore = function (score) {
    this.el.hudScore.textContent = fmt(score);
  };

  UI.prototype.onBirdReady = function (type, def, index, isLast) {
    this.updateBirdChips();
    if (def.ability) {
      this.showHint('<b>' + def.name + '</b> — 비행 중 탭 또는 <kbd>Space</kbd>: ' + def.abilityName, 3600);
    } else {
      this.showHint('새를 잡고 뒤로 당긴 뒤 놓아 발사하세요!', 2800);
    }
  };

  UI.prototype.onLaunch = function () {
    this.updateBirdChips();
    this.hideHint();
  };

  UI.prototype.onAbility = function () {
    /* abilities are communicated by the canvas bubble / sound */
  };

  /* ------------------------------------------------------------------ */
  /* Results                                                             */
  /* ------------------------------------------------------------------ */

  UI.prototype.onWin = function (result) {
    this.updateBirdChips();
    this.resultInfo = {
      won: true,
      levelIndex: result.levelIndex,
      hasNext: result.hasNext,
      level: result.level
    };
    var self = this;
    this.clearResultTimer();
    this.resultTimer = global.setTimeout(function () {
      self.showResult(result, true);
    }, 1050);
  };

  UI.prototype.onLose = function () {
    var game = this.game;
    var level = game.level;
    var levelIndex = game.levelIndex;
    var saved = FB.Storage.getLevel(level.id);
    var result = {
      won: false,
      levelIndex: levelIndex,
      level: level,
      score: game.score,
      best: saved.best,
      isNewBest: false,
      stars: 0,
      bonus: 0,
      hasNext: false
    };
    this.resultInfo = {
      won: false,
      levelIndex: levelIndex,
      hasNext: false,
      level: level
    };
    var self = this;
    this.clearResultTimer();
    this.resultTimer = global.setTimeout(function () {
      self.showResult(result, false);
    }, 800);
  };

  UI.prototype.showResult = function (result, won) {
    var el = this.el;
    var level = result.level;
    el.resultEyebrow.textContent = 'LEVEL ' + level.id + ' · ' + level.name;
    el.resultTitle.textContent = won ? '레벨 클리어!' : '아쉬워요!';

    if (won) {
      el.resultStars.classList.remove('hidden');
      var html = '';
      for (var i = 0; i < 3; i++) {
        var earned = i < result.stars;
        var cls = 'rstar' + (earned ? ' earned' : '') + (i === 1 && earned ? ' mid' : '') + (i === 2 && earned ? ' last' : '');
        html += '<span class="' + cls + '">★</span>';
      }
      el.resultStars.innerHTML = html;
      el.resultStars.setAttribute('aria-label', '별 ' + result.stars + '개');
      if (result.stars >= 1) {
        global.setTimeout(function () {
          if (FB.Audio) FB.Audio.play('star');
        }, 260);
      }
    } else {
      el.resultStars.classList.add('hidden');
      el.resultStars.innerHTML = '';
    }

    el.resultScore.textContent = fmt(result.score);
    var bestText = '최고 점수 ' + fmt(result.best || 0);
    if (result.isNewBest) bestText += ' <span class="new-record">신기록!</span>';
    el.resultBest.innerHTML = bestText;

    var note = '';
    if (won) {
      if (result.bonus > 0) note = '남은 새 보너스 +' + fmt(result.bonus) + '점!';
      else if (!result.hasNext) note = '모든 레벨을 클리어했어요! 최고의 새 사령관!';
      else if (result.stars < 3) note = '더 적은 새로 도전하면 별을 더 받을 수 있어요.';
      else note = '완벽해요! 별 세 개를 모두 모았어요.';
    } else {
      note = '돼지를 모두 처치하지 못했어요. 다시 도전해 보세요!';
    }
    el.resultNote.textContent = note;

    // primary button
    if (!won) {
      el.btnResultPrimary.textContent = '다시 도전';
      el.btnResultRetry.parentElement.classList.add('hidden');
    } else {
      el.btnResultRetry.parentElement.classList.remove('hidden');
      el.btnResultPrimary.textContent = result.hasNext ? '다음 레벨' : '레벨 목록';
    }

    this.refreshTitle();
    this.showScreen('result');
  };

  UI.prototype.clearResultTimer = function () {
    if (this.resultTimer) {
      global.clearTimeout(this.resultTimer);
      this.resultTimer = null;
    }
  };

  /* ------------------------------------------------------------------ */
  /* Sound                                                               */
  /* ------------------------------------------------------------------ */

  UI.prototype.toggleSound = function () {
    var next = !FB.Audio.isEnabled();
    FB.Audio.unlock();
    FB.Audio.setEnabled(next);
    FB.Storage.setSound(next);
    this.updateSoundUI();
    if (next) FB.Audio.play('click');
  };

  UI.prototype.updateSoundUI = function () {
    var on = FB.Audio ? FB.Audio.isEnabled() : true;
    var label = '소리: ' + (on ? '켜짐' : '꺼짐');
    if (this.el.btnTitleSound) {
      this.el.btnTitleSound.textContent = label;
      this.el.btnTitleSound.setAttribute('aria-pressed', String(on));
    }
    if (this.el.btnPauseSound) {
      this.el.btnPauseSound.textContent = label;
      this.el.btnPauseSound.setAttribute('aria-pressed', String(on));
    }
    if (this.el.btnHudSound) {
      this.el.btnHudSound.innerHTML = on ? ICONS.soundOn : ICONS.soundOff;
      this.el.btnHudSound.setAttribute('aria-label', on ? '소리 끄기' : '소리 켜기');
      this.el.btnHudSound.classList.toggle('muted', !on);
    }
  };

  FB.UI = UI;
  FB.Icons = { bird: birdIcon, icons: ICONS };
})(window);

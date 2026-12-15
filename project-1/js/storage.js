/* Fury Birds — progress persistence (localStorage with graceful fallback) */
(function (global) {
  'use strict';

  var FB = (global.FB = global.FB || {});
  var KEY = 'fury-birds-save-v1';

  function fresh() {
    return { version: 1, levels: {}, sound: true, lastLevel: 0 };
  }

  function sanitize(raw) {
    var data = fresh();
    if (!raw || typeof raw !== 'object') return data;
    data.sound = raw.sound !== false;
    data.lastLevel = typeof raw.lastLevel === 'number' ? raw.lastLevel : 0;
    if (raw.levels && typeof raw.levels === 'object') {
      Object.keys(raw.levels).forEach(function (k) {
        var entry = raw.levels[k];
        if (!entry || typeof entry !== 'object') return;
        data.levels[k] = {
          best: Math.max(0, Number(entry.best) || 0),
          stars: FB.clamp(Number(entry.stars) || 0, 0, 3)
        };
      });
    }
    return data;
  }

  var data = fresh();
  try {
    var rawText = global.localStorage.getItem(KEY);
    if (rawText) data = sanitize(JSON.parse(rawText));
  } catch (err) {
    data = fresh();
  }

  function persist() {
    try {
      global.localStorage.setItem(KEY, JSON.stringify(data));
    } catch (err) {
      /* storage may be unavailable (private mode, file:// restrictions) */
    }
  }

  FB.Storage = {
    KEY: KEY,

    get data() { return data; },

    getLevel: function (levelId) {
      var entry = data.levels[String(levelId)];
      return entry ? { best: entry.best, stars: entry.stars } : { best: 0, stars: 0 };
    },

    isUnlocked: function (index) {
      if (index <= 0) return true;
      var prev = FB.LEVELS[index - 1];
      return prev ? this.getLevel(prev.id).stars >= 1 : false;
    },

    recordWin: function (levelId, score, stars) {
      var key = String(levelId);
      var prev = data.levels[key] || { best: 0, stars: 0 };
      var prevBest = prev.best;
      var best = Math.max(prevBest, score);
      var bestStars = Math.max(prev.stars, stars);
      data.levels[key] = { best: best, stars: bestStars };
      persist();
      return {
        isNewBest: score > prevBest,
        prevBest: prevBest,
        best: best,
        stars: bestStars,
        prevStars: prev.stars
      };
    },

    markPlayed: function (index) {
      data.lastLevel = FB.clamp(index, 0, FB.MAX_LEVELS - 1);
      persist();
    },

    totalStars: function () {
      var total = 0;
      for (var i = 0; i < FB.MAX_LEVELS; i++) {
        total += this.getLevel(FB.LEVELS[i].id).stars;
      }
      return total;
    },

    nextLevelToPlay: function () {
      for (var i = 0; i < FB.MAX_LEVELS; i++) {
        if (this.isUnlocked(i) && this.getLevel(FB.LEVELS[i].id).stars === 0) return i;
      }
      // All cleared (or the first unlocked is the only option): replay last played.
      var last = FB.clamp(data.lastLevel || 0, 0, FB.MAX_LEVELS - 1);
      return this.isUnlocked(last) ? last : 0;
    },

    getSound: function () {
      return data.sound !== false;
    },

    setSound: function (on) {
      data.sound = !!on;
      persist();
    },

    reset: function () {
      data = fresh();
      persist();
    }
  };
})(window);

/* Fury Birds — shared configuration and tuning tables */
(function (global) {
  'use strict';

  var FB = (global.FB = global.FB || {});

  FB.VERSION = '1.0.0';

  /* Logical resolution of the canvas. Everything in game logic uses these
     units; CSS scales the canvas to the available 16:9 frame. */
  FB.VIEW = { w: 1440, h: 810 };

  /* y coordinate of the top of the ground. */
  FB.GROUND_Y = 702;

  FB.FIXED_DT = 1000 / 60;

  /* Matter.js gravity: 1 unit at scale 0.001 yields 0.2778 px/tick² with a
     60 Hz fixed step, which the trajectory preview mirrors exactly. */
  FB.GRAVITY_Y = 1.0;
  FB.GRAVITY_SCALE = 0.001;
  FB.GRAVITY_PER_TICK = (function () {
    var dt = 1000 / 60;
    return FB.GRAVITY_Y * FB.GRAVITY_SCALE * dt * dt;
  })();

  FB.SLING = {
    x: 200,
    y: 515,
    forkLeft: { x: 178, y: 486 },
    forkRight: { x: 222, y: 486 },
    postTop: 520,
    maxPull: 128,
    minPull: 14,
    speed: 0.16
  };

  FB.MAX_LEVEL_TICKS = 60 * 6;

  /* ------------------------------------------------------------------ */
  /* Blocks                                                              */
  /* ------------------------------------------------------------------ */

  FB.MATERIALS = {
    wood: {
      key: 'wood',
      label: '나무',
      hp: 84,
      density: 0.0012,
      friction: 0.62,
      frictionStatic: 0.9,
      restitution: 0.12,
      frictionAir: 0.008,
      score: 500,
      hitSound: 'hitWood',
      breakSound: 'breakWood',
      shard: ['#d79a58', '#b97a3c', '#8f5a2c', '#e4b57d'],
      dust: 'rgba(190, 140, 85, '
    },
    ice: {
      key: 'ice',
      label: '얼음',
      hp: 46,
      density: 0.0008,
      friction: 0.25,
      frictionStatic: 0.5,
      restitution: 0.17,
      frictionAir: 0.008,
      score: 400,
      hitSound: 'hitIce',
      breakSound: 'breakIce',
      shard: ['#d8f5ff', '#9fe3fb', '#6fc9ee', '#ffffff'],
      dust: 'rgba(190, 235, 255, '
    },
    stone: {
      key: 'stone',
      label: '돌',
      hp: 168,
      density: 0.0024,
      friction: 0.74,
      frictionStatic: 1.0,
      restitution: 0.07,
      frictionAir: 0.008,
      score: 700,
      hitSound: 'hitStone',
      breakSound: 'breakStone',
      shard: ['#c4c9d0', '#9aa1ab', '#777f8a', '#e0e4e8'],
      dust: 'rgba(190, 195, 200, '
    },
    tnt: {
      key: 'tnt',
      label: 'TNT',
      hp: 34,
      density: 0.0012,
      friction: 0.62,
      frictionStatic: 0.9,
      restitution: 0.1,
      frictionAir: 0.008,
      score: 1000,
      hitSound: 'hitWood',
      breakSound: 'explosion',
      shard: ['#ff6b5e', '#b71c1c', '#ffd23f', '#3b1c1c'],
      dust: 'rgba(120, 110, 110, '
    }
  };

  /* ------------------------------------------------------------------ */
  /* Birds                                                               */
  /* ------------------------------------------------------------------ */

  FB.BIRDS = {
    red: {
      key: 'red',
      name: '루비',
      radius: 22,
      density: 0.0044,
      power: 1.15,
      vs: { wood: 1.0, ice: 1.0, stone: 0.8 },
      ability: null,
      abilityName: '기본 공격',
      desc: '특수 능력은 없지만 모든 재질에 두루 강한 기본형 새예요.'
    },
    yellow: {
      key: 'yellow',
      name: '썬더',
      radius: 19,
      density: 0.0044,
      power: 1.0,
      vs: { wood: 2.15, ice: 1.1, stone: 0.7 },
      ability: 'boost',
      abilityName: '번개 가속',
      desc: '비행 중 탭하면 번개처럼 가속! 나무를 단번에 부숴요.'
    },
    blue: {
      key: 'blue',
      name: '트리플',
      radius: 15,
      density: 0.0036,
      power: 0.95,
      vs: { wood: 0.75, ice: 2.7, stone: 0.4 },
      ability: 'split',
      abilityName: '삼둥이 분열',
      desc: '비행 중 탭하면 셋으로 분열해 얼음을 산산조각 내요.'
    },
    black: {
      key: 'black',
      name: '밤',
      radius: 24,
      density: 0.0052,
      power: 1.0,
      vs: { wood: 1.0, ice: 1.0, stone: 1.35 },
      ability: 'boom',
      abilityName: '대폭발',
      desc: '날아가다 탭하거나 충돌하면 대폭발! 돌도 못 버텨요.'
    },
    white: {
      key: 'white',
      name: '에그',
      radius: 22,
      density: 0.004,
      power: 1.0,
      vs: { wood: 1.0, ice: 1.0, stone: 1.0 },
      ability: 'egg',
      abilityName: '에그 폭탄',
      desc: '비행 중 탭하면 폭탄 알을 떨어뜨리고 위로 솟아올라요.'
    }
  };

  FB.PIG_TYPES = {
    small: { key: 'small', r: 24, hp: 26, score: 3000 },
    medium: { key: 'medium', r: 29, hp: 42, score: 4000 },
    large: { key: 'large', r: 34, hp: 62, score: 5000 }
  };

  /* ------------------------------------------------------------------ */
  /* Physics tuning                                                      */
  /* ------------------------------------------------------------------ */

  FB.TUNING = {
    damageScale: 0.3,        // energy -> base damage
    birdFuseSeconds: 0.35,   // black bird auto-detonation delay after first hit
    explosion: {
      birdRadius: 190,
      birdDamage: 175,
      birdImpulse: 48,
      birdMaxDv: 22,
      tntRadius: 225,
      tntDamage: 260,
      tntImpulse: 62,
      tntMaxDv: 25,
      eggRadius: 135,
      eggDamage: 150,
      eggImpulse: 38,
      eggMaxDv: 18,
      tntChainDelay: 5        // ticks between TNT taking fatal damage and exploding
    },
    materialFactor: {
      birdVsPig: 2.0,
      blockVsPig: 1.7,
      blockVsBlock: 0.55,
      birdPowerDefault: 1,
      groundVsBlock: 0.45,
      groundVsPig: 1.1
    }
  };

  /* ------------------------------------------------------------------ */
  /* Themes                                                              */
  /* ------------------------------------------------------------------ */

  FB.THEMES = {
    day: {
      label: '맑은 낮',
      skyTop: '#3fa9e8',
      skyMid: '#7ecdf2',
      skyBottom: '#d9f4ff',
      sun: { x: 1150, y: 132, r: 58, color: '#fff6b8', glow: 'rgba(255, 246, 184, 0.5)' },
      hillsFar: '#a8dfc1',
      hillsNear: '#6fc48c',
      groundTop: '#6cc24a',
      groundEdge: '#4ea63c',
      grass: '#8fd96a',
      soil: '#9a6537',
      soilDark: '#7b4d28',
      soilLine: 'rgba(70, 40, 15, 0.25)',
      cloud: '#ffffff',
      cloudShade: 'rgba(150, 195, 230, 0.35)',
      tree: '#3f9a55',
      treeDark: '#2d7a42',
      bush: '#4fae5d',
      haze: 'rgba(255, 255, 255, 0.16)',
      stars: false
    },
    sunset: {
      label: '노을',
      skyTop: '#e9694b',
      skyMid: '#f79a62',
      skyBottom: '#ffe3ae',
      sun: { x: 1090, y: 330, r: 82, color: '#ffd166', glow: 'rgba(255, 190, 90, 0.55)' },
      hillsFar: '#e2a27a',
      hillsNear: '#b86b5b',
      groundTop: '#c98f45',
      groundEdge: '#a8702f',
      grass: '#dba55a',
      soil: '#8a5a35',
      soilDark: '#6b421f',
      soilLine: 'rgba(60, 30, 10, 0.25)',
      cloud: '#ffe9cf',
      cloudShade: 'rgba(180, 100, 80, 0.28)',
      tree: '#8a6a3a',
      treeDark: '#6b4e28',
      bush: '#a98648',
      haze: 'rgba(255, 170, 90, 0.16)',
      stars: false
    },
    snow: {
      label: '설원',
      skyTop: '#6fb3e0',
      skyMid: '#a9d8f2',
      skyBottom: '#eef9ff',
      sun: { x: 1160, y: 112, r: 46, color: '#ffffff', glow: 'rgba(255, 255, 255, 0.55)' },
      hillsFar: '#cfe6f3',
      hillsNear: '#a9d0e6',
      groundTop: '#f7fbff',
      groundEdge: '#d3e8f5',
      grass: '#ffffff',
      soil: '#c2d6e4',
      soilDark: '#a3bccf',
      soilLine: 'rgba(90, 120, 150, 0.2)',
      cloud: '#ffffff',
      cloudShade: 'rgba(150, 180, 205, 0.32)',
      tree: '#4b7f6b',
      treeDark: '#356354',
      bush: '#7aa896',
      haze: 'rgba(220, 240, 255, 0.22)',
      stars: false
    },
    night: {
      label: '밤',
      skyTop: '#07142c',
      skyMid: '#12294a',
      skyBottom: '#27476f',
      sun: { x: 1150, y: 128, r: 40, color: '#f6f2d4', glow: 'rgba(246, 242, 212, 0.32)' },
      hillsFar: '#16304f',
      hillsNear: '#0f243d',
      groundTop: '#2f6b46',
      groundEdge: '#245638',
      grass: '#3d7d54',
      soil: '#3b3440',
      soilDark: '#2b2530',
      soilLine: 'rgba(0, 0, 0, 0.32)',
      cloud: 'rgba(120, 140, 175, 0.4)',
      cloudShade: 'rgba(60, 80, 110, 0.3)',
      tree: '#1b4038',
      treeDark: '#12302a',
      bush: '#1f4a3d',
      haze: 'rgba(80, 120, 200, 0.12)',
      stars: true
    },
    desert: {
      label: '사막',
      skyTop: '#4fa9e0',
      skyMid: '#93cdeb',
      skyBottom: '#f7e6bd',
      sun: { x: 1100, y: 142, r: 64, color: '#fff1b0', glow: 'rgba(255, 236, 170, 0.5)' },
      hillsFar: '#e9c98f',
      hillsNear: '#d8ab63',
      groundTop: '#e8c579',
      groundEdge: '#cfa55a',
      grass: '#f0d08c',
      soil: '#c59a55',
      soilDark: '#a67c3f',
      soilLine: 'rgba(110, 75, 25, 0.22)',
      cloud: '#fff7e6',
      cloudShade: 'rgba(200, 170, 120, 0.3)',
      tree: '#7fa055',
      treeDark: '#5c7c3c',
      bush: '#a3aa56',
      haze: 'rgba(255, 220, 150, 0.18)',
      stars: false
    }
  };

  /* Deterministic pseudo-random helper used by the renderer so decorative
     scenery and cracks are stable across frames. */
  FB.hash = function (seed) {
    var x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  };

  FB.rand = function (seed, i) {
    return FB.hash(seed * 931.7 + i * 57.31 + 0.123);
  };

  FB.clamp = function (v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  };

  FB.lerp = function (a, b, t) {
    return a + (b - a) * t;
  };

  FB.shade = function (hex, amount) {
    // amount -1..1: darken or lighten a #rrggbb color
    var h = hex.replace('#', '');
    if (h.length === 3) {
      h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    }
    var num = parseInt(h, 16);
    var r = (num >> 16) & 255;
    var g = (num >> 8) & 255;
    var b = num & 255;
    var f = function (c) {
      var out = amount >= 0 ? c + (255 - c) * amount : c * (1 + amount);
      return Math.round(FB.clamp(out, 0, 255));
    };
    return 'rgb(' + f(r) + ', ' + f(g) + ', ' + f(b) + ')';
  };
})(window);

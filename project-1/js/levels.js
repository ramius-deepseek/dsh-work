/* Fury Birds — level definitions.
   Coordinates use center x and "bottom" y (the surface a piece stands on),
   which makes it easy to design stacked structures without arithmetic slips. */
(function (global) {
  'use strict';

  var FB = (global.FB = global.FB || {});
  var G = FB.GROUND_Y;

  /* A rectangular block whose bottom edge rests on `bottom`. */
  function box(type, cx, bottom, w, h) {
    return { type: type, x: cx, y: bottom - h / 2, w: w, h: h };
  }

  /* A wooden/stone/ice equilateral roof triangle. `r` is the circumradius:
     base width = 1.732r, height = 1.5r. */
  function tri(type, cx, bottom, r) {
    return { type: type, shape: 'tri', x: cx, y: bottom - r / 2, r: r };
  }

  /* A pig whose bottom rests on `bottom`. */
  function pig(cx, bottom, key) {
    var t = FB.PIG_TYPES[key || 'small'];
    return { x: cx, y: bottom - t.r, r: t.r, key: key || 'small' };
  }

  /* Column helpers keep the level layouts readable. */
  function woodCol(cx, bottom, h, w) { return box('wood', cx, bottom, w || 22, h); }
  function stoneCol(cx, bottom, h, w) { return box('stone', cx, bottom, w || 28, h); }
  function iceCol(cx, bottom, h, w) { return box('ice', cx, bottom, w || 22, h); }
  function tntBox(cx, bottom, size) { size = size || 42; return box('tnt', cx, bottom, size, size); }

  var levels = [
    /* ------------------------------------------------------------------ */
    /* 1 — warm-up: one wooden hut and one open crate stack               */
    /* ------------------------------------------------------------------ */
    {
      id: 1,
      name: '첫 번째 둥지',
      blurb: '나무 오두막에 숨은 돼지들을 무너뜨려라!',
      theme: 'day',
      worldWidth: 1500,
      birds: ['red', 'yellow', 'yellow'],
      starScores: [9000, 17000],
      blocks: [
        woodCol(960, G, 130, 24), woodCol(1080, G, 130, 24),
        box('wood', 1020, G - 130, 160, 22),
        tri('wood', 1020, G - 152, 54),
        woodCol(1180, G, 90, 22), woodCol(1260, G, 90, 22),
        box('wood', 1220, G - 90, 130, 20)
      ],
      pigs: [
        pig(1020, G, 'small'),
        pig(1220, G, 'small')
      ]
    },

    /* ------------------------------------------------------------------ */
    /* 2 — tall wooden tower plus a loose ice stack                       */
    /* ------------------------------------------------------------------ */
    {
      id: 2,
      name: '나무 탑',
      blurb: '썬더의 번개 가속으로 높은 나무 탑을 무너뜨려라!',
      theme: 'sunset',
      worldWidth: 1500,
      birds: ['yellow', 'red', 'yellow', 'red'],
      starScores: [24000, 33000],
      blocks: [
        // story 1
        woodCol(1000, G, 150, 26), woodCol(1100, G, 150, 26),
        box('wood', 1050, G - 150, 170, 22),
        // story 2
        woodCol(1012, G - 172, 105, 22), woodCol(1088, G - 172, 105, 22),
        box('wood', 1050, G - 277, 150, 20),
        box('ice', 990, G - 297, 28, 28), box('ice', 1110, G - 297, 28, 28),
        // ice stack to the left
        box('ice', 860, G, 46, 46),
        box('ice', 860, G - 46, 46, 46),
        box('ice', 860, G - 92, 46, 46)
      ],
      pigs: [
        pig(1050, G, 'small'),
        pig(1050, G - 172, 'small'),
        pig(1050, G - 297, 'medium'),
        pig(860, G - 138, 'small')
      ]
    },

    /* ------------------------------------------------------------------ */
    /* 3 — ice palace: blue birds split and shatter everything            */
    /* ------------------------------------------------------------------ */
    {
      id: 3,
      name: '얼음 궁전',
      blurb: '트리플을 분열시켜 얼음 궁전을 산산조각 내라!',
      theme: 'snow',
      worldWidth: 1500,
      birds: ['blue', 'blue', 'blue', 'red'],
      starScores: [22000, 34000],
      blocks: [
        // left hall
        iceCol(940, G, 120, 22), iceCol(1040, G, 120, 22),
        box('ice', 990, G - 120, 150, 20),
        tri('ice', 990, G - 140, 40),
        // right tower, two stories
        iceCol(1210, G, 90, 22), iceCol(1280, G, 90, 22),
        box('ice', 1245, G - 90, 116, 20),
        iceCol(1218, G - 110, 70, 20), iceCol(1272, G - 110, 70, 20),
        box('ice', 1245, G - 180, 100, 18)
      ],
      pigs: [
        pig(990, G, 'small'),
        pig(1245, G, 'small'),
        pig(1245, G - 198, 'small'),
        pig(1110, G, 'large')
      ]
    },

    /* ------------------------------------------------------------------ */
    /* 4 — stone keep with TNT under the floor                            */
    /* ------------------------------------------------------------------ */
    {
      id: 4,
      name: '돌 요새',
      blurb: '단단한 돌 요새! 밤의 대폭발과 TNT를 노려라.',
      theme: 'night',
      worldWidth: 1550,
      birds: ['black', 'red', 'yellow', 'black'],
      starScores: [24000, 35000],
      blocks: [
        // main keep
        stoneCol(930, G, 160, 30), stoneCol(1090, G, 160, 30),
        box('stone', 1010, G - 160, 210, 26),
        tntBox(1010, G, 44),
        // second story
        stoneCol(950, G - 186, 88, 24), stoneCol(1070, G - 186, 88, 24),
        box('stone', 1010, G - 274, 160, 22),
        // right outpost
        woodCol(1240, G, 96, 22), woodCol(1330, G, 96, 22),
        box('stone', 1285, G - 96, 120, 22),
        tntBox(1285, G - 118, 40),
        // front barrier
        stoneCol(860, G, 84, 28)
      ],
      pigs: [
        pig(1010, G - 44, 'medium'),
        pig(1010, G - 296, 'small'),
        pig(1285, G, 'small')
      ]
    },

    /* ------------------------------------------------------------------ */
    /* 5 — TNT warehouse: chain reactions everywhere                      */
    /* ------------------------------------------------------------------ */
    {
      id: 5,
      name: 'TNT 창고',
      blurb: 'TNT 상자를 연쇄 폭발시켜 창고를 통째로 날려라!',
      theme: 'desert',
      worldWidth: 1550,
      birds: ['black', 'blue', 'yellow', 'red', 'black'],
      starScores: [30000, 48000],
      blocks: [
        // left hut
        woodCol(920, G, 120, 24), woodCol(1010, G, 120, 24),
        box('wood', 965, G - 120, 130, 20),
        tntBox(965, G, 42),
        // center tower
        woodCol(1130, G, 150, 24), woodCol(1220, G, 150, 24),
        box('wood', 1175, G - 150, 140, 22),
        tntBox(1175, G, 42),
        tntBox(1175, G - 172, 40),
        // right tower
        woodCol(1300, G, 90, 22), woodCol(1380, G, 90, 22),
        box('wood', 1340, G - 90, 120, 20),
        tntBox(1340, G - 110, 40)
      ],
      pigs: [
        pig(965, G - 42, 'small'),
        pig(1175, G - 42, 'medium'),
        pig(1340, G, 'small'),
        pig(1340, G - 150, 'small')
      ]
    },

    /* ------------------------------------------------------------------ */
    /* 6 — high-rise with mixed materials                                 */
    /* ------------------------------------------------------------------ */
    {
      id: 6,
      name: '높은 탑',
      blurb: '얼음·나무·돌이 뒤섞인 고층 탑을 정확히 무너뜨려라!',
      theme: 'sunset',
      worldWidth: 1550,
      birds: ['blue', 'yellow', 'black', 'red', 'yellow'],
      starScores: [22000, 34000],
      blocks: [
        // story 1: ice columns, stone beam
        iceCol(985, G, 128, 24), iceCol(1115, G, 128, 24),
        box('stone', 1050, G - 128, 190, 24),
        // story 2: wood columns and beam
        woodCol(1008, G - 152, 100, 22), woodCol(1092, G - 152, 100, 22),
        box('wood', 1050, G - 252, 140, 20),
        // story 3: small ice columns and ice beam
        iceCol(1018, G - 272, 68, 22), iceCol(1082, G - 272, 68, 22),
        box('ice', 1050, G - 340, 112, 18),
        // side tower
        stoneCol(1210, G, 112, 24), stoneCol(1290, G, 112, 24),
        box('wood', 1250, G - 112, 140, 20),
        tntBox(1250, G, 40)
      ],
      pigs: [
        pig(1050, G, 'medium'),
        pig(1050, G - 152, 'small'),
        pig(1050, G - 358, 'small'),
        pig(1250, G - 132, 'small')
      ]
    },

    /* ------------------------------------------------------------------ */
    /* 7 — the fortress: many defenders, six birds                        */
    /* ------------------------------------------------------------------ */
    {
      id: 7,
      name: '요새',
      blurb: '여섯 마리 새로 다섯 돼지가 지키는 요새를 함락시켜라!',
      theme: 'day',
      worldWidth: 1600,
      birds: ['red', 'yellow', 'blue', 'black', 'yellow', 'red'],
      starScores: [30000, 50000],
      blocks: [
        // walls
        stoneCol(880, G, 140, 28),
        // hut A
        woodCol(980, G, 110, 22), woodCol(1060, G, 110, 22),
        box('wood', 1020, G - 110, 120, 20),
        box('ice', 1000, G - 130, 36, 36), box('ice', 1040, G - 130, 36, 36),
        // center wall
        stoneCol(1130, G, 130, 26),
        // hut B
        woodCol(1230, G, 110, 22), woodCol(1320, G, 110, 22),
        box('wood', 1275, G - 110, 130, 20),
        tntBox(1275, G - 130, 38),
        // right wall
        stoneCol(1400, G, 150, 28)
      ],
      pigs: [
        pig(1020, G, 'small'),          // hut A floor
        pig(1020, G - 166, 'small'),    // on the ice cubes
        pig(1275, G, 'medium'),         // hut B floor
        pig(1275, G - 168, 'small'),    // on top of the TNT
        pig(1181, G, 'large')           // between the center wall and hut B
      ]
    },

    /* ------------------------------------------------------------------ */
    /* 8 — final showdown                                                 */
    /* ------------------------------------------------------------------ */
    {
      id: 8,
      name: '최종 결전',
      blurb: '최후의 돼지 요새! 모든 새의 능력을 총동원하라.',
      theme: 'night',
      worldWidth: 1600,
      birds: ['blue', 'yellow', 'black', 'black', 'red', 'yellow', 'red'],
      starScores: [35000, 62000],
      blocks: [
        // front ice barrier
        box('ice', 720, G, 44, 44), box('ice', 720, G - 44, 44, 44),
        // left hut
        woodCol(800, G, 100, 22), woodCol(860, G, 100, 22),
        box('wood', 830, G - 100, 100, 20),
        // castle columns and roof beam
        stoneCol(920, G, 150, 30), stoneCol(1130, G, 150, 30), stoneCol(1340, G, 150, 30),
        box('stone', 1130, G - 150, 470, 26),
        // inside the left compartment
        box('ice', 1060, G, 40, 40),
        // inside the right compartment
        tntBox(1173, G, 36),
        woodCol(1295, G, 36, 36),
        // TNT and crates on the roof
        tntBox(1130, G - 176, 42)
      ],
      pigs: [
        pig(830, G, 'small'),            // left hut
        pig(1000, G, 'small'),           // left compartment
        pig(1235, G, 'large'),           // right compartment
        pig(1005, G - 176, 'medium'),    // roof left
        pig(1260, G - 176, 'medium'),    // roof right
        pig(1130, G - 218, 'small')      // on the roof TNT
      ]
    }
  ];

  FB.LEVELS = levels;
  FB.MAX_LEVELS = levels.length;
})(window);

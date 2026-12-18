/* Глава 4 «Дорога героя» (v8 · LD1 Map & Full Frame Animations Edition)
   Боевой модуль для движка «Князь Медведев: Слово Рода» 0.44.31+
   Воплощает все уроки Глав 1–3:
   - Многослойная чанковая земля 384×384 (поляны Безье, мягкие 4-слойные тропы к целям, тени корней, мозаичные ковры Двора, кострища станов);
   - Предметные края мира, уникальные ориентиры каждые 5–7 с пути, качающиеся на ветру кроны, падающие листья, пар котлов;
   - 3 Тайника Рода со Стражами («Сначала победи Стража!»), 26 разрушаемых объектов с щепками и лутом, 6 предметных улик, указатель цели;
   - Настоящие покадровые анимации всех врагов, союзников и 3 боссов: шаг строго по пройденной дистанции (без скольжения),
     анти-дребезг разворота, явный замах -> удар/бросок, кадр отдачи hit, вход arrival и 3-фазная гибель ничком (0,85 с) с частицами материала. */
(function () {
  'use strict';

  const CH_ID = 'moscow-4';
  const W_WIDTH = 3600;
  const W_HEIGHT = 6400;
  const MARGIN = 44;
  const CHUNK = 384;

  // 1. ПОЛНЫЙ РЕЕСТР 111 НАРИСОВАННЫХ И СТАБИЛИЗИРОВАННЫХ 2D-АССЕТОВ ГЛАВЫ 4
  const GROUND_NAMES = [
    'ground_forest', 'ground_forest_dark', 'ground_trail',
    'ground_marble', 'ground_marble_dark',
    'ground_sand', 'ground_camp_earth', 'ground_sea'
  ];

  const SPRITE_NAMES = [
    // Базовый декор и интерактив 3 земель
    'prop_tree', 'prop_deadwood', 'prop_fallen_log', 'prop_column', 'prop_column_broken',
    'prop_statue_sleep', 'prop_arch', 'prop_cauldron_boil', 'prop_cauldron_tipped', 'prop_tent', 'prop_reef', 'prop_spring',
    // Новые ориентиры левел-дизайна, Тайник Рода и разрушаемые объекты
    'lm_monolith', 'lm_bridge', 'lm_fountain', 'lm_winged', 'lm_orc_boat', 'lm_orc_rack',
    'poi_cache', 'brk_cart', 'brk_bench_urn',
    // Снаряды
    'proj_seed', 'proj_feather', 'proj_boulder',
    // Союзники (бег + прыжок-укус)
    'ally_wolf', 'ally_hound', 'anim_wolf_bite', 'anim_hound_bite',
    // Земля 1: Коряжник (4 кадра шага + замах + удар + урон + гибель), Плевун, Старый Пень
    'foe_snag_a', 'foe_snag_b', 'anim_snag_w1', 'anim_snag_w2', 'anim_snag_wu', 'anim_snag_st', 'anim_snag_hit', 'anim_snag_dead',
    'foe_spitter', 'anim_spit_w1', 'anim_spit_w2', 'anim_spit_wu', 'anim_spit_st', 'anim_spit_hit', 'anim_spit_dead',
    'foe_elite_stump', 'anim_stump_w1', 'anim_stump_w2', 'anim_stump_wu', 'anim_stump_st',
    // Земля 2: Истукан, Горгулёнок (крылья вверх/вниз), Каменный Гость
    'foe_idol', 'anim_idol_w1', 'anim_idol_w2', 'anim_idol_wu', 'anim_idol_st', 'anim_idol_hit', 'anim_idol_dead',
    'foe_gargoyle_chick', 'anim_chick_up', 'anim_chick_dn',
    'foe_elite_guest', 'anim_guest_w1', 'anim_guest_w2', 'anim_guest_wu', 'anim_guest_st', 'anim_guest_hit', 'anim_guest_dead',
    // Земля 3: Орк-дубинщик (4 шага + замах + удар + урон + гибель + еда), Орк-метатель, Орк-здоровяк
    'foe_orc_a', 'foe_orc_b', 'anim_orc_w1', 'anim_orc_w2', 'anim_orc_wu', 'anim_orc_st', 'anim_orc_hit', 'anim_orc_dead', 'anim_orc_eat',
    'foe_thrower', 'anim_thr_w1', 'anim_thr_w2', 'anim_thr_wu', 'anim_thr_st', 'anim_thr_dead',
    'foe_elite_glutton', 'anim_glut_w1', 'anim_glut_w2', 'anim_glut_wu', 'anim_glut_st',
    // Три Босса (все боевые фазы, оглушение на полу, одышка на колене, питьё из котла, поверженный пень)
    'boss_forest_idle', 'boss_forest_breath', 'anim_b1_sway', 'anim_b1_windup', 'anim_b1_slam', 'anim_b1_dead',
    'boss_gargoyle_hover', 'boss_gargoyle_dive', 'anim_b2_flap', 'anim_b2_coil', 'anim_b2_lunge', 'anim_b2_stun',
    'boss_fat_stride', 'boss_fat_jump', 'anim_b3_step2', 'anim_b3_windup', 'anim_b3_rest', 'anim_b3_drink'
  ];

  const imgs = {};
  const whiteMasks = {};
  const eliteMasks = {};
  const groundChunks = new Map();
  let loadedGroundCount = 0;

  const ASSET_BASE = (typeof window === 'object' && window.CH4_ASSET_BASE) ? window.CH4_ASSET_BASE : 'assets/ch4/';
  for (const name of GROUND_NAMES.concat(SPRITE_NAMES)) {
    const im = new Image();
    im.decoding = 'async';
    const isGround = GROUND_NAMES.includes(name);
    im.onload = () => {
      im._ready = true;
      if (isGround) {
        loadedGroundCount++;
        groundChunks.clear(); // Пересобираем чанки с настоящими бесшовными покрытиями
      }
    };
    im.src = ASSET_BASE + name + '.png';
    imgs[name] = im;
  }

  function getTintMask(name, color, cacheObj) {
    const im = imgs[name];
    if (!im || !im._ready) return null;
    if (cacheObj[name]) return cacheObj[name];
    const c = document.createElement('canvas');
    c.width = im.naturalWidth || im.width;
    c.height = im.naturalHeight || im.height;
    const cx = c.getContext('2d');
    cx.drawImage(im, 0, 0);
    cx.globalCompositeOperation = 'source-in';
    cx.fillStyle = color;
    cx.fillRect(0, 0, c.width, c.height);
    cacheObj[name] = c;
    return c;
  }

  // Детерминированный хэш шума (как X(t,e) в world-v013.js)
  function hash2d(a, b) {
    let n = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
  }

  // 2. СЛОВАРЬ И ТЕКСТЫ ГЛАВЫ 4
  const I18N_OVERRIDES = {
    'common.chapter.moscow-4.title': 'Дорога героя',
    'common.chapter.moscow-4.area': 'Дорога героя',
    'common.chapter.moscow-4.routeLabel': 'Дорога героя',
    'common.chapter.moscow-4.intro': 'Признание в Башне я не подписал — и шагнул в арку Дороги героя.',
    'common.chapter.moscow-4.goal': 'Пройти Багровый лес, Стеклянный двор и Берег орков',
    'common.chapter.moscow-4.finalName': 'Толстый',
    'common.chapter.moscow-4.victory': 'Толстый повержен! Белая арка у моря открыла путь дальше.',
    'story.speaker.lamsdorf': 'Слово',
    'story.ch4.1': 'Белая арка сомкнулась за спиной. Впереди три земли Дороги героя — Багровый лес, Стеклянный двор и Берег орков.',
    'story.ch4.2': 'Прорвёмся. Тропы выведут к тайникам и аркам, стволы и колонны прикроют в бою, а у орков опрокинем котлы.'
  };

  function installI18nOverrides() {
    const i18n = window.MedvedevI18n;
    if (!i18n || i18n._ch4Patched) return;
    const origT = i18n.t.bind(i18n);
    i18n.t = function (key, params) {
      if (Object.prototype.hasOwnProperty.call(I18N_OVERRIDES, key)) return I18N_OVERRIDES[key];
      return origT(key, params);
    };
    i18n._ch4Patched = true;
  }

  // 3. ЛЕВЕЛ-ДИЗАЙН ТРЁХ ЗЕМЕЛЬ: ПОЛЯНЫ, ДОРОЖНАЯ СЕТЬ, ОРИЕНТИРЫ, ТАЙНИКИ РОДА, УЛИКИ И РАЗРУШАЕМЫЕ ОБЪЕКТЫ
  // Органические поляны и площадки (кривые Безье)
  const CLEARINGS = [
    // Багровый лес: светлые боевые поляны среди тёмной багровой чащи
    { x: 1800, y: 6080, rx: 330, ry: 230, mat: 'ground_forest' },
    { x: 1800, y: 5610, rx: 370, ry: 260, mat: 'ground_forest' },
    { x: 800,  y: 5440, rx: 310, ry: 250, mat: 'ground_forest' },
    { x: 2680, y: 5220, rx: 320, ry: 260, mat: 'ground_forest' },
    { x: 1800, y: 4920, rx: 390, ry: 280, mat: 'ground_forest' },
    { x: 660,  y: 5860, rx: 250, ry: 210, mat: 'ground_forest' },
    { x: 2980, y: 5850, rx: 250, ry: 210, mat: 'ground_forest' },
    { x: 740,  y: 4860, rx: 260, ry: 220, mat: 'ground_forest' },
    { x: 2880, y: 4860, rx: 260, ry: 220, mat: 'ground_forest' },
    { x: 1800, y: 4520, rx: 310, ry: 150, mat: 'ground_forest' },
    // Берег орков: вытоптанные площадки с пеплом вокруг 6 орочьих станов и Тайника
    { x: 700,  y: 1840, rx: 270, ry: 210, mat: 'ground_camp_earth' },
    { x: 1800, y: 1840, rx: 290, ry: 220, mat: 'ground_camp_earth' },
    { x: 2900, y: 1840, rx: 270, ry: 210, mat: 'ground_camp_earth' },
    { x: 700,  y: 1170, rx: 270, ry: 210, mat: 'ground_camp_earth' },
    { x: 1800, y: 1170, rx: 310, ry: 230, mat: 'ground_camp_earth' },
    { x: 2900, y: 1170, rx: 270, ry: 210, mat: 'ground_camp_earth' },
    { x: 2960, y: 1490, rx: 175, ry: 145, mat: 'ground_camp_earth' }
  ];

  // Сеть осмысленных дорог и троп (КАЖДАЯ ведёт к ориентиру, тайнику, роднику или арке — Урок LD1!)
  const ROADS = [
    // Лес: главная Дорога от Южной арки входа к Стеклянному мосту
    { id: 'f-main', w: 86, mat: 'ground_trail', tufts: '#4a3236', p: [[1800, 6290], [1800, 6040], [1750, 5820], [1800, 5620], [1850, 5340], [1800, 4960], [1800, 4410]] },
    // Лес: западная петля к Древнему Монолиту, Лесному Тайнику Рода и Западному Роднику
    { id: 'f-west', w: 62, mat: 'ground_trail', tufts: '#4a3236', p: [[1770, 5890], [1360, 5780], [920, 5620], [760, 5340], [980, 5020], [1380, 4860], [1790, 4760]] },
    // Лес: восточная петля через Деревянный Мостик к Восточной поляне и Роднику
    { id: 'f-east', w: 62, mat: 'ground_trail', tufts: '#4a3236', p: [[1820, 5610], [2220, 5510], [2540, 5380], [2820, 5140], [2560, 4880], [2180, 4680], [1810, 4560]] },
    // Берег орков: центральный спуск от Парадной лестницы через стан Толстого к центральной лодке высадки
    { id: 's-main', w: 92, mat: 'ground_trail', tufts: '#8e7d62', p: [[1800, 2395], [1800, 2080], [1800, 1840], [1760, 1520], [1800, 1180], [1800, 610]] },
    // Берег орков: западная тропа станов и западных лодок
    { id: 's-west', w: 64, mat: 'ground_trail', tufts: '#8e7d62', p: [[1790, 2190], [1240, 2040], [700, 1850], [660, 1480], [700, 1180], [620, 620]] },
    // Берег орков: восточная тропа к Трофейному Тайнику Орды, восточным станам и лодкам
    { id: 's-east', w: 64, mat: 'ground_trail', tufts: '#8e7d62', p: [[1810, 2190], [2360, 2040], [2900, 1850], [2960, 1490], [2900, 1180], [2980, 620]] },
    // Берег орков: поперечная береговая тропа вдоль станов
    { id: 's-cross', w: 56, mat: 'ground_trail', tufts: '#8e7d62', p: [[700, 1520], [1260, 1500], [1800, 1520], [2380, 1500], [2960, 1490]] }
  ];

  // Предвычисленные точки сегментов дорог с нормалями (как rn в world-v013.js)
  const ROAD_RIBBONS = ROADS.map((rd, idx) => {
    const pts = [];
    let acc = 0;
    for (let i = 1; i < rd.p.length; i++) {
      const [x1, y1] = rd.p[i - 1], [x2, y2] = rd.p[i];
      const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1;
      const steps = Math.ceil(len / 20);
      for (let s = 0; s < steps; s++) {
        const t = s / steps;
        pts.push({ x: x1 + dx * t, y: y1 + dy * t, nx: -dy / len, ny: dx / len, d: acc + len * t });
      }
      acc += len;
    }
    const last = rd.p[rd.p.length - 1];
    const prev = pts[pts.length - 1] || { nx: 0, ny: 1 };
    pts.push({ x: last[0], y: last[1], nx: prev.nx, ny: prev.ny, d: acc });
    return { road: rd, index: idx, points: pts };
  });

  function distToAnyRoad(x, y) {
    let best = Infinity;
    for (const rd of ROADS) {
      for (let i = 1; i < rd.p.length; i++) {
        const [x1, y1] = rd.p[i - 1], [x2, y2] = rd.p[i];
        best = Math.min(best, distSeg(x, y, x1, y1, x2, y2) - rd.w * 0.5);
      }
    }
    return best;
  }

  let road = null;

  function createWorldState() {
    groundChunks.clear();
    const st = {
      clock: 0,
      clockPaused: false,
      stage: 0, // 0: Багровый лес (0-360), 1: Стеклянный двор (360-720), 2: Берег орков (720-1080)
      spawnAcc: 0,
      overtimeAcc: 0,
      overtimeMult: 1,
      trunks: [],
      borderTrees: [],
      giants: [],
      deadwoods: [],
      rotundas: [],
      columns: [],
      borderParapets: [],
      statues: [],
      camps: [],
      cauldrons: [],
      reefs: [],
      springs: [],
      landmarks: [],
      caches: [],
      breakables: [],
      stories: [],
      gates: [
        { id: 1, y: 4400, x1: 1480, x2: 2120, enterY: 4000, sealY: 3700, state: 'closed' },
        { id: 2, y: 2500, x1: 1380, x2: 2220, enterY: 2380, sealY: 2080, state: 'closed' }
      ],
      dogEvent: { x: 1800, y: 5620, progress: 0, rescued: false, active: false },
      allies: [],
      hazards: [],
      airDrops: [],
      corpses: [],
      particles: [],
      pen: null,
      actBoss: null,
      elitesDone: {},
      eventsDone: {},
      gifts: {},
      armorUntil: 0,
      revive2Granted: false,
      lastCheerAt: -30
    };

    // --- ЗЕМЛЯ 1: БАГРОВЫЙ ЛЕС (Y: 4400..6400) ---
    // 7 древних великанов + по 4 ствола свиты (коллизия только у корней r=16, укрытие для плевка r=24!)
    const gCoords = [
      [660, 5860], [2980, 5850], [1800, 5480],
      [740, 4860], [2880, 4860], [1800, 4880], [1280, 5140]
    ];
    const retOff = [[-145, -210], [160, -195], [-155, 205], [140, 225]];
    gCoords.forEach((c, idx) => {
      const gObj = { id: idx, x: c[0], y: c[1], r: 34, sightR: 42, awake: false, defeated: false, retinue: [] };
      retOff.forEach(o => {
        const tr = { x: c[0] + o[0], y: c[1] + o[1], r: 16, sightR: 24, h: 168, isRetinue: true };
        gObj.retinue.push(tr);
        st.trunks.push(tr);
      });
      st.giants.push(gObj);
    });

    // Живой лес вокруг полян и троп (не ставим на тропы и не закрываем ориентиры — как в world-v013.js!)
    for (let gy = 4520; gy <= 6240; gy += 195) {
      for (let gx = 240; gx <= 3360; gx += 215) {
        const tx = Math.round(gx + (hash2d(gx, gy) - 0.5) * 125);
        const ty = Math.round(gy + (hash2d(gy, gx) - 0.5) * 115);
        if (hash2d(gx + 17, gy) < 0.36) continue;
        if (distToAnyRoad(tx, ty) < 68) continue;
        if (Math.hypot(tx - 1800, ty - 6060) < 210) continue; // старт
        if (Math.hypot(tx - 1800, ty - 5620) < 190) continue; // поляна пса
        if (Math.hypot(tx - 820, ty - 5540) < 185) continue;  // монолит
        if (Math.hypot(tx - 760, ty - 5320) < 165) continue;  // тайник 1
        if (Math.hypot(tx - 2540, ty - 5380) < 175) continue; // мостик
        if (st.trunks.some(t => Math.hypot(tx - t.x, ty - t.y) < 125)) continue;
        if (st.giants.some(g0 => Math.hypot(tx - g0.x, ty - g0.y) < 175)) continue;
        const hScale = 148 + Math.round(hash2d(tx, ty + 3) * 42);
        st.trunks.push({ x: tx, y: ty, r: 15, sightR: 23, h: hScale, isRetinue: false });
      }
    }

    // Густая предметная опушка по краям Багрового леса (обозначает границу мира!)
    for (let y = 4460; y <= 6360; y += 118) {
      st.borderTrees.push({ x: 56 + (hash2d(y, 1) * 44), y, h: 176 + (y % 3) * 14 });
      st.borderTrees.push({ x: W_WIDTH - 56 - (hash2d(y, 2) * 44), y, h: 176 + (y % 3) * 14 });
    }
    for (let x = 120; x <= W_WIDTH - 120; x += 124) {
      if (Math.abs(x - 1800) < 185) continue; // Створ Южной Белой арки входа!
      st.borderTrees.push({ x, y: 6364 - (hash2d(x, 7) * 26), h: 182 });
    }

    // 14 интерактивных сухостоев вдоль троп и полян
    [
      [1635, 5910], [1970, 5860], [1340, 5710], [2260, 5580], [960, 5460], [2740, 5280],
      [1580, 5230], [2040, 5210], [1140, 5040], [2440, 4980], [920, 4740], [2680, 4740],
      [1640, 4660], [1960, 4660]
    ].forEach(c => st.deadwoods.push({ x: c[0], y: c[1], r: 16, push: 0, fallen: false, fallAngle: 0, autoAt: 0 }));

    // Ориентиры Леса + Южная Белая арка входа
    st.landmarks.push(
      { kind: 'prop_arch', x: 1800, y: 6340, h: 172, r: 0, alpha: 0.92 }, // Сомкнутая арка позади старта
      { kind: 'lm_monolith', x: 820, y: 5560, h: 168, r: 28 },            // Древний монолит в багровых корнях
      { kind: 'lm_bridge', x: 2540, y: 5380, h: 122, r: 0, flat: false }  // Деревянный мостик через лесной ручей
    );

    // --- ЗЕМЛЯ 2: СТЕКЛЯННЫЙ ДВОР (Y: 2500..4000) ---
    // 6 четырёхколонных ротонд на мозаичных подиумах
    const rCoords = [
      [760, 3600], [1800, 3640], [2840, 3600],
      [760, 2900], [1800, 2860], [2840, 2900]
    ];
    const cOff = [[-128, -142], [128, -142], [-128, 142], [128, 142]];
    rCoords.forEach((rc, idx) => {
      const rot = { id: idx, x: rc[0], y: rc[1], broken: false, cols: [] };
      cOff.forEach(co => {
        const col = { x: rc[0] + co[0], y: rc[1] + co[1], r: 19, sightR: 23, broken: false, rotId: idx };
        rot.cols.push(col);
        st.columns.push(col);
      });
      st.rotundas.push(rot);
    });

    // Центральный ориентир Двора — Восьмигранный Мраморный Сухой Фонтан + 6 Крылатых Мраморных Ник на пилонах моста, галереи и лестницы!
    st.landmarks.push(
      { kind: 'lm_fountain', x: 1800, y: 3260, h: 146, r: 54 }, // Главная площадь Двора
      { kind: 'lm_winged', x: 1515, y: 4385, h: 132, r: 18 },   // Южные пилоны Стеклянного моста
      { kind: 'lm_winged', x: 2085, y: 4385, h: 132, r: 18, flipX: true },
      { kind: 'lm_winged', x: 1515, y: 4015, h: 132, r: 18 },   // Северные пилоны Стеклянного моста
      { kind: 'lm_winged', x: 2085, y: 4015, h: 132, r: 18, flipX: true },
      { kind: 'lm_winged', x: 2920, y: 3110, h: 144, r: 20, flipX: true }, // Галерея у Тайника Двора
      { kind: 'lm_winged', x: 1405, y: 2515, h: 134, r: 18 },   // Тумбы Парадной Лестницы
      { kind: 'lm_winged', x: 2195, y: 2515, h: 134, r: 18, flipX: true }
    );

    // Предметные края Стеклянного двора: мраморная балюстрада с обломками колонн вдоль западного и восточного обрывов
    for (let y = 2580; y <= 3940; y += 170) {
      st.borderParapets.push({ x: 82, y, flip: (y % 340 === 0) });
      st.borderParapets.push({ x: W_WIDTH - 82, y, flip: (y % 340 !== 0) });
    }

    // 20 спящих статуй Истуканов вдоль Парадных Аллей и Галерей (поставленные архитектурно, а не скучной таблицей!)
    [
      [1625, 3860], [1975, 3860], [1625, 3440], [1975, 3440], [1625, 3080], [1975, 3080], [1625, 2660], [1975, 2660],
      [1180, 3365], [1420, 3365], [2180, 3365], [2420, 3365],
      [1180, 3155], [1420, 3155], [2180, 3155], [2420, 3155],
      [480,  3260], [1080, 3780], [2520, 3780], [3120, 3440]
    ].forEach(c => st.statues.push({ x: c[0], y: c[1], r: 17, state: 'sleep', wakeT: 0 }));

    // --- ЗЕМЛЯ 3: БЕРЕГ ОРКОВ (Y: 420..2380) ---
    // 6 орочьих станов (кожаный шатёр + 2 чугунных котла + оружейная стойка с дубинами и копьями!)
    const campCoords = [
      [700, 1850], [1800, 1850], [2900, 1850],
      [700, 1180], [1800, 1180], [2900, 1180]
    ];
    campCoords.forEach((cc, idx) => {
      const c1 = { x: cc[0] - 135, y: cc[1] + 72, r: 20, boiling: true, cd: 0, push: 0, puddleT: 0 };
      const c2 = { x: cc[0] + 135, y: cc[1] + 72, r: 20, boiling: (idx % 2 === 0), cd: (idx % 2 === 0 ? 0 : 26), push: 0, puddleT: 0 };
      st.cauldrons.push(c1, c2);
      st.camps.push({ id: idx, x: cc[0], y: cc[1], tent: { x: cc[0], y: cc[1] - 108, r: 34 }, cauldrons: [c1, c2] });
      const rackSide = (idx % 2 === 0) ? 165 : -165;
      st.landmarks.push({ kind: 'lm_orc_rack', x: cc[0] + rackSide, y: cc[1] - 78, h: 108, r: 20, flipX: rackSide < 0 });
    });

    // Береговая зона высадки у моря (5 боевых лодок орков на прибое + деревянные сходни!)
    [580, 1180, 1800, 2420, 3020].forEach((bx, idx) => {
      st.landmarks.push({ kind: 'lm_orc_boat', x: bx, y: 505 + (idx % 2) * 22, h: 142, r: 34, flipX: (idx % 2 === 1) });
      if (idx % 2 === 0) {
        st.landmarks.push({ kind: 'lm_bridge', x: bx + 88, y: 575, h: 92, r: 0 });
      }
    });

    // Сланцевые рифы на песке (блокируют шаг, но НЕ блокируют выстрел/навес!) + скальный уступ террасы и края Берега
    [
      [1250, 2120], [2350, 2120], [450, 1520], [1280, 1540],
      [2320, 1540], [3150, 1520], [1300, 880], [2300, 880]
    ].forEach(rc => st.reefs.push({ x: rc[0], y: rc[1], r: 26 }));

    // Предметный скальный откос вдоль террасы Y=2435 (слева и справа от Парадной лестницы) и утёсы по краям Берега
    for (let x = 110; x <= 1310; x += 150) st.landmarks.push({ kind: 'prop_reef', x, y: 2445, h: 104, r: 0 });
    for (let x = 2290; x <= 3490; x += 150) st.landmarks.push({ kind: 'prop_reef', x, y: 2445, h: 104, r: 0, flipX: true });
    for (let y = 560; y <= 2320; y += 210) {
      st.landmarks.push({ kind: 'prop_reef', x: 58, y, h: 108, r: 0 });
      st.landmarks.push({ kind: 'prop_reef', x: W_WIDTH - 58, y, h: 108, r: 0, flipX: true });
    }

    // --- 5 ПРОЦЕНТНЫХ РОДНИКОВ (+25% Max HP) ---
    [
      [1060, 4960], [2520, 4880], [1480, 3260], [440, 2960], [1800, 1520]
    ].forEach(sc => st.springs.push({ x: sc[0], y: sc[1], cd: 0 }));

    // --- 3 ТАЙНИКА РОДА СО СТРАЖАМИ («Сначала победи Стража!» — стандарт Глав 1–3!) ---
    st.caches.push(
      { id: 'forest-cache', land: 0, x: 760,  y: 5320, guardKind: 'elite_stump',   guardTitle: 'Стража Монолита', state: 'idle', guard: null },
      { id: 'court-cache',  land: 1, x: 2920, y: 3260, guardKind: 'elite_guest',   guardTitle: 'Стража Галереи',  state: 'idle', guard: null },
      { id: 'shore-cache',  land: 2, x: 2960, y: 1480, guardKind: 'elite_glutton', guardTitle: 'Казначея Орды',   state: 'idle', guard: null }
    );

    // --- 26 РАЗРУШАЕМЫХ ОБЪЕКТОВ С ЩЕПКАМИ/ОСКОЛКАМИ И ЛУТОМ (урок автора 23.11!) ---
    // Походные тележки с бочками в Лесу и на Берегу
    [
      [1520, 6080], [2070, 5740], [1020, 5580], [2380, 5440], [1540, 4840], [2140, 4760],
      [1540, 2240], [2060, 2220], [960, 1920], [2640, 1920], [1480, 1540], [2120, 1540],
      [980, 1140], [2620, 1140], [1440, 620], [2160, 620]
    ].forEach((c, idx) => st.breakables.push({
      id: 'cart-' + idx, kind: 'brk_cart', mat: 'wood', x: c[0], y: c[1], r: 22, h: 92, hp: 2, hitT: 0, broken: false, flipX: (idx % 2 === 1)
    }));
    // Мраморные парковые скамьи с вазонами во Дворе
    [
      [1590, 3720], [2010, 3720], [1590, 3000], [2010, 3000],
      [1320, 3380], [2280, 3380], [1320, 3140], [2280, 3140],
      [980, 3260],  [2640, 3260]
    ].forEach((c, idx) => st.breakables.push({
      id: 'bench-' + idx, kind: 'brk_bench_urn', mat: 'stone', x: c[0], y: c[1], r: 22, h: 94, hp: 2, hitT: 0, broken: false, flipX: (c[0] > 1800)
    }));

    // --- 6 ПРЕДМЕТНЫХ УЛИК (stories — короткие сухие наблюдения Миши при подходе) ---
    st.stories.push(
      { id: 'st-monolith', x: 820,  y: 5560, r: 95, seen: false, text: 'Миша: Межевой камень Дороги весь в багровых корнях. За ним — старый тайник.' },
      { id: 'st-bridge',   x: 2540, y: 5380, r: 95, seen: false, text: 'Миша: Доски мостика ещё крепкие, но из оврага тянет едкой смолой Плевунов.' },
      { id: 'st-fountain', x: 1800, y: 3260, r: 110, seen: false, text: 'Миша: Высохший фонтан Стеклянного двора. За колоннами ротонд удобно встречать горгулий.' },
      { id: 'st-winged',   x: 2920, y: 3180, r: 110, seen: false, text: 'Миша: Крылатая статуя у восточного обрыва указывает на запертый ларец.' },
      { id: 'st-camp',     x: 1800, y: 1850, r: 120, seen: false, text: 'Миша: В котлах булькает орочье варево. Толкну плечом — вся свора сбежится хлебать.' },
      { id: 'st-boats',    x: 1800, y: 560,  r: 130, seen: false, text: 'Миша: Вытащенные носом на песок лодки десанта. Отсюда пришёл вожак Толстый.' }
    );

    return st;
  }

  // 4. ДВУХСЛОЙНАЯ ФИЗИКА (walkClear по основанию объектов vs sightClear по высоким стволам/колоннам)
  function walkClear(x, y, r = 12) {
    if (!Number.isFinite(x + y)) return false;
    if (x < 96 + r || x > W_WIDTH - 96 - r) return false;
    if (y < 430 + r || y > W_HEIGHT - 88 - r) return false;

    // Пропасть по бокам Стеклянного моста (Y: 4000..4400, мост X: 1480..2120)
    if (y < 4400 + r && y > 4000 - r && (x < 1480 + r || x > 2120 - r)) return false;
    // Откос террасы по бокам Парадной лестницы (Y: 2380..2500, лестница X: 1380..2220)
    if (y < 2500 + r && y > 2380 - r && (x < 1380 + r || x > 2220 - r)) return false;

    if (!road) return true;

    for (const gt of road.gates) {
      if (gt.state !== 'open' && Math.abs(y - gt.y) < r + 15 && x >= gt.x1 - 50 && x <= gt.x2 + 50) return false;
    }
    if (road.pen) {
      const half = road.pen.size * 0.5 - r;
      if (x < road.pen.x - half || x > road.pen.x + half || y < road.pen.y - half || y > road.pen.y + half) return false;
    }
    for (const t of road.trunks) if (Math.hypot(x - t.x, y - t.y) < r + t.r) return false;
    for (const gObj of road.giants) if (!gObj.awake && !gObj.defeated && Math.hypot(x - gObj.x, y - gObj.y) < r + gObj.r) return false;
    for (const d of road.deadwoods) if (!d.fallen && Math.hypot(x - d.x, y - d.y) < r + d.r) return false;
    for (const c of road.columns) if (!c.broken && Math.hypot(x - c.x, y - c.y) < r + c.r) return false;
    for (const s of road.statues) if (s.state !== 'awake' && Math.hypot(x - s.x, y - s.y) < r + s.r) return false;
    for (const c of road.cauldrons) if (Math.hypot(x - c.x, y - c.y) < r + c.r) return false;
    for (const cp of road.camps) if (Math.hypot(x - cp.tent.x, y - cp.tent.y) < r + cp.tent.r) return false;
    for (const rf of road.reefs) if (Math.hypot(x - rf.x, y - rf.y) < r + rf.r) return false;
    for (const lm of road.landmarks) if (lm.r > 0 && Math.hypot(x - lm.x, y - lm.y) < r + lm.r) return false;
    for (const br of road.breakables) if (!br.broken && Math.hypot(x - br.x, y - br.y) < r + br.r * 0.75) return false;
    return true;
  }

  function highCoverAt(x, y, r = 4) {
    if (!road) return null;
    for (const t of road.trunks) if (Math.hypot(x - t.x, y - t.y) < r + (t.sightR || 23)) return { kind: 'trunk', obj: t };
    for (const gObj of road.giants) if (!gObj.awake && !gObj.defeated && Math.hypot(x - gObj.x, y - gObj.y) < r + (gObj.sightR || 40)) return { kind: 'giant', obj: gObj };
    for (const c of road.columns) if (!c.broken && Math.hypot(x - c.x, y - c.y) < r + (c.sightR || 22)) return { kind: 'column', obj: c };
    for (const gt of road.gates) {
      if (gt.state !== 'open' && Math.abs(y - gt.y) < r + 14 && x >= gt.x1 && x <= gt.x2) return { kind: 'gate', obj: gt };
    }
    return null;
  }

  function sightClear(a, b, pad = 2) {
    if (!a || !b) return true;
    const dx = b.x - a.x, dy = b.y - a.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 8) return true;
    const steps = Math.ceil(dist / 14);
    for (let i = 1; i < steps; i++) {
      if (highCoverAt(a.x + (dx * i) / steps, a.y + (dy * i) / steps, pad)) return false;
    }
    return true;
  }

  function raycastCover(x1, y1, ux, uy, maxLen) {
    for (let d = 26; d <= maxLen; d += 12) {
      const hit = highCoverAt(x1 + ux * d, y1 + uy * d, 4);
      if (hit) return { len: d, hit };
    }
    return { len: maxLen, hit: null };
  }

  function slideMove(entity, dx, dy, r = 12) {
    const MR = window.MedvedevMapRuntime;
    if (MR?.slide) return MR.slide(walkClear, entity, dx, dy, r, 4);
    let moved = false;
    if (walkClear(entity.x + dx, entity.y, r)) { entity.x += dx; moved = true; }
    if (walkClear(entity.x, entity.y + dy, r)) { entity.y += dy; moved = true; }
    return moved;
  }

  function settleEntity(entity, r = 12) {
    if (walkClear(entity.x, entity.y, r)) return true;
    for (let rad = 10; rad <= 340; rad += 12) {
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * Math.PI * 2;
        const tx = entity.x + Math.cos(a) * rad, ty = entity.y + Math.sin(a) * rad;
        if (walkClear(tx, ty, r)) { entity.x = tx; entity.y = ty; return true; }
      }
    }
    return false;
  }

  function distSeg(px, py, x1, y1, x2, y2) {
    const l2 = (x2 - x1) ** 2 + (y2 - y1) ** 2;
    if (l2 === 0) return Math.hypot(px - x1, py - y1);
    const t = Math.max(0, Math.min(1, ((px - x1) * (x2 - x1) + (py - y1) * (y2 - y1)) / l2));
    return Math.hypot(px - (x1 + t * (x2 - x1)), py - (y1 + t * (y2 - y1)));
  }

  // 5. МНОГОСЛОЙНЫЙ ЧАНКОВЫЙ РЕНДЕР ЗЕМЛИ 384×384 (ПО ТЕХНОЛОГИИ world-v013.js: ПОЛЯНЫ, ДОРОГИ, БОРДЮРЫ, ТЕНИ)
  function traceOrganicBlob(ctx, cx, cy, rx, ry, pad = 0) {
    const N = 48;
    const pts = [];
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      const jitter = (hash2d(i, Math.round(cx + cy)) - 0.5) * 28;
      pts.push({
        x: cx + Math.cos(a) * (rx + pad + jitter),
        y: cy + Math.sin(a) * (ry + pad + jitter * 0.85)
      });
    }
    ctx.beginPath();
    ctx.moveTo((pts[N - 1].x + pts[0].x) * 0.5, (pts[N - 1].y + pts[0].y) * 0.5);
    for (let i = 0; i < N; i++) {
      const p = pts[i], q = pts[(i + 1) % N];
      ctx.quadraticCurveTo(p.x, p.y, (p.x + q.x) * 0.5, (p.y + q.y) * 0.5);
    }
    ctx.closePath();
  }

  function traceRoadRibbon(ctx, rib, expand = 0) {
    const { road: rd, index: idx, points: pts } = rib;
    const hull = [];
    for (const side of [1, -1]) {
      for (let i = 0; i < pts.length; i++) {
        const k = side === 1 ? i : (pts.length - 1 - i);
        const pt = pts[k];
        const wob = (hash2d(Math.floor(pt.d / 20), idx * 7 + (side === 1 ? 1 : 2)) - 0.5) * 18;
        const off = side * (rd.w * 0.5 + expand + wob);
        hull.push({ x: pt.x + pt.nx * off, y: pt.y + pt.ny * off });
      }
    }
    ctx.beginPath();
    const last = hull[hull.length - 1], first = hull[0];
    ctx.moveTo((last.x + first.x) * 0.5, (last.y + first.y) * 0.5);
    for (let i = 0; i < hull.length; i++) {
      const p = hull[i], q = hull[(i + 1) % hull.length];
      ctx.quadraticCurveTo(p.x, p.y, (p.x + q.x) * 0.5, (p.y + q.y) * 0.5);
    }
    ctx.closePath();
  }

  function buildGroundChunk(cx, cy) {
    const key = cx + ',' + cy;
    if (groundChunks.has(key)) {
      const hit = groundChunks.get(key);
      groundChunks.delete(key);
      groundChunks.set(key, hit);
      return hit;
    }

    const pad = 16;
    const cnv = document.createElement('canvas');
    cnv.width = CHUNK + pad * 2;
    cnv.height = CHUNK + pad * 2;
    const c = cnv.getContext('2d');
    const wx = cx * CHUNK, wy = cy * CHUNK;
    c.setTransform(1, 0, 0, 1, pad - wx, pad - wy);

    const pat = (name, fb) => {
      const im = imgs[name];
      return (im && im._ready) ? (c.createPattern(im, 'repeat') || fb) : fb;
    };

    const rx0 = wx - pad, ry0 = wy - pad, rw = CHUNK + pad * 2, rh = CHUNK + pad * 2;
    const fillZone = (yTop, yBot, pStyle) => {
      const a = Math.max(ry0, yTop), b = Math.min(ry0 + rh, yBot);
      if (b <= a) return;
      c.fillStyle = pStyle;
      c.fillRect(rx0, a, rw, b - a);
    };

    // 1. Базовые грунты биомов (в Лесу база — густая тёмная подстилка ground_forest_dark, а боевые поляны — светлая!)
    fillZone(0, 425, pat('ground_sea', '#546b66'));
    fillZone(420, 2385, pat('ground_sand', '#dfd1b4'));
    fillZone(2500, 4005, pat('ground_marble', '#ece2de'));
    fillZone(4400, 6432, pat('ground_forest_dark', '#6f5558'));

    // 2. Органические поляны Леса и вытоптанные станы Берега (с мягким двуслойным переходом!)
    for (const cl of CLEARINGS) {
      if (cl.x + cl.rx + 40 < rx0 || cl.x - cl.rx - 40 > rx0 + rw || cl.y + cl.ry + 40 < ry0 || cl.y - cl.ry - 40 > ry0 + rh) continue;
      const pMat = pat(cl.mat, cl.mat === 'ground_forest' ? '#d8c7c4' : '#b39c7e');
      c.save();
      c.fillStyle = pMat;
      c.globalAlpha = 0.38;
      traceOrganicBlob(c, cl.x, cl.y, cl.rx, cl.ry, 16);
      c.fill();
      c.globalAlpha = 0.72;
      traceOrganicBlob(c, cl.x, cl.y, cl.rx, cl.ry, 7);
      c.fill();
      c.globalAlpha = 1.0;
      traceOrganicBlob(c, cl.x, cl.y, cl.rx, cl.ry, 0);
      c.fill();
      c.restore();
    }

    // Извилистая лесная канава-ручей под Деревянным Мостиком (2540, 5380)
    if (ry0 < 5560 && ry0 + rh > 5200 && rx0 < 2760 && rx0 + rw > 2320) {
      c.save();
      c.lineCap = 'round';
      c.strokeStyle = 'rgba(38, 26, 30, 0.55)'; c.lineWidth = 46;
      c.beginPath(); c.moveTo(2390, 5260); c.quadraticCurveTo(2540, 5380, 2710, 5500); c.stroke();
      c.strokeStyle = 'rgba(72, 102, 98, 0.62)'; c.lineWidth = 22;
      c.beginPath(); c.moveTo(2390, 5260); c.quadraticCurveTo(2540, 5380, 2710, 5500); c.stroke();
      c.restore();
    }

    // 3. Четырёхслойные мягкие тропы Дороги с колеёй и пучками травы по кромке (как sn() в world-v013.js!)
    const pTrail = pat('ground_trail', '#a79b8e');
    for (const rib of ROAD_RIBBONS) {
      const pts = rib.points;
      let hit = false;
      for (let i = 0; i < pts.length; i += 3) {
        if (pts[i].x > rx0 - 90 && pts[i].x < rx0 + rw + 90 && pts[i].y > ry0 - 90 && pts[i].y < ry0 + rh + 90) { hit = true; break; }
      }
      if (!hit) continue;

      c.save();
      c.fillStyle = pTrail;
      for (const [exp, al] of [[12, 0.18], [7, 0.34], [3, 0.56], [0, 0.96]]) {
        traceRoadRibbon(c, rib, exp);
        c.globalAlpha = al;
        c.fill();
      }
      // Тонкие следы-колеи вдоль тропы
      traceRoadRibbon(c, rib, 0);
      c.clip();
      c.globalAlpha = 1.0;
      for (const side of [-1, 1]) {
        c.strokeStyle = 'rgba(42, 32, 28, 0.13)';
        c.lineWidth = rib.road.w * 0.16;
        c.beginPath();
        pts.forEach((pt, idx) => {
          const px = pt.x + pt.nx * rib.road.w * 0.21 * side;
          const py = pt.y + pt.ny * rib.road.w * 0.21 * side;
          if (idx === 0) c.moveTo(px, py); else c.lineTo(px, py);
        });
        c.stroke();
      }
      c.restore();

      // Редкие пучки травы по обочинам тропы
      c.fillStyle = rib.road.tufts;
      for (let i = 1; i < pts.length; i += 3) {
        const pt = pts[i];
        if (pt.x < rx0 - 20 || pt.x > rx0 + rw + 20 || pt.y < ry0 - 20 || pt.y > ry0 + rh + 20) continue;
        for (const side of [-1, 1]) {
          const ox = pt.x + pt.nx * (rib.road.w * 0.5 + 3) * side;
          const oy = pt.y + pt.ny * (rib.road.w * 0.5 + 3) * side;
          c.beginPath();
          c.moveTo(ox - 3, oy + 3);
          c.lineTo(ox, oy - 5 - hash2d(i, rib.index) * 5);
          c.lineTo(ox + 3, oy + 3);
          c.fill();
        }
      }
    }

    // 4. Архитектурные мозаичные ковры, аллеи, бордюры и косые тени Стеклянного двора (Y: 2500..4000)
    if (ry0 < 4010 && ry0 + rh > 2495) {
      const pDarkMarble = pat('ground_marble_dark', '#a99a9e');
      const drawMarbleCarpet = (x, y, w, h) => {
        if (x + w < rx0 - 12 || x > rx0 + rw + 12 || y + h < ry0 - 12 || y > ry0 + rh + 12) return;
        c.fillStyle = '#7e7074';
        c.fillRect(x - 4, y - 4, w + 8, h + 8);
        c.fillStyle = pDarkMarble;
        c.fillRect(x, y, w, h);
        c.strokeStyle = 'rgba(255, 248, 245, 0.38)';
        c.lineWidth = 2;
        c.strokeRect(x + 4, y + 4, w - 8, h - 8);
      };

      // Центральный Парадный Проспект и Поперечная Галерея
      drawMarbleCarpet(1675, 2508, 250, 1484);
      drawMarbleCarpet(440, 3175, 2720, 170);

      // Круглая площадь вокруг Сухого Фонтана (1800, 3260)
      if (rx0 < 2060 && rx0 + rw > 1540 && ry0 < 3520 && ry0 + rh > 3000) {
        c.save();
        c.fillStyle = '#7e7074';
        c.beginPath(); c.arc(1800, 3260, 224, 0, Math.PI * 2); c.fill();
        c.fillStyle = pDarkMarble;
        c.beginPath(); c.arc(1800, 3260, 218, 0, Math.PI * 2); c.fill();
        c.strokeStyle = 'rgba(255, 248, 245, 0.45)'; c.lineWidth = 2.5;
        c.beginPath(); c.arc(1800, 3260, 206, 0, Math.PI * 2); c.stroke();
        c.restore();
      }

      // Мозаичные подиумы под 6 ротондами
      if (road) {
        for (const rt of road.rotundas) {
          drawMarbleCarpet(rt.x - 172, rt.y - 184, 344, 368);
        }
      }
    }

    // 5. Мягкие радиальные тени у корней деревьев в Лесу и пятна золы у котлов на Берегу (впечённые в чанк!)
    if (road) {
      if (ry0 + rh > 4380) {
        for (const tr of road.trunks) {
          if (Math.abs(tr.x - (wx + CHUNK * 0.5)) > CHUNK * 0.5 + 80 || Math.abs(tr.y - (wy + CHUNK * 0.5)) > CHUNK * 0.5 + 80) continue;
          const gSh = c.createRadialGradient(tr.x, tr.y, 4, tr.x, tr.y, 64);
          gSh.addColorStop(0, 'rgba(22, 12, 16, 0.24)');
          gSh.addColorStop(1, 'rgba(22, 12, 16, 0)');
          c.fillStyle = gSh;
          c.fillRect(tr.x - 64, tr.y - 64, 128, 128);
        }
      }
      if (ry0 < 2380 && ry0 + rh > 420) {
        for (const ca of road.cauldrons) {
          if (Math.abs(ca.x - (wx + CHUNK * 0.5)) > CHUNK * 0.5 + 60 || Math.abs(ca.y - (wy + CHUNK * 0.5)) > CHUNK * 0.5 + 60) continue;
          const gAsh = c.createRadialGradient(ca.x, ca.y + 4, 4, ca.x, ca.y + 4, 44);
          gAsh.addColorStop(0, 'rgba(34, 24, 18, 0.34)');
          gAsh.addColorStop(1, 'rgba(34, 24, 18, 0)');
          c.fillStyle = gAsh;
          c.fillRect(ca.x - 44, ca.y - 40, 88, 88);
        }
      }
    }

    if (groundChunks.size >= 30) {
      groundChunks.delete(groundChunks.keys().next().value);
    }
    groundChunks.set(key, cnv);
    return cnv;
  }

  function drawGround(ctx, cam, w, h, animT) {
    const pad = 16;
    const cx0 = Math.max(0, Math.floor(cam.x / CHUNK));
    const cx1 = Math.min(Math.ceil(W_WIDTH / CHUNK) - 1, Math.floor((cam.x + w) / CHUNK));
    const cy0 = Math.max(0, Math.floor(cam.y / CHUNK));
    const cy1 = Math.min(Math.ceil(W_HEIGHT / CHUNK) - 1, Math.floor((cam.y + h) / CHUNK));

    for (let cy = cy0; cy <= cy1; cy++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        const chunk = buildGroundChunk(cx, cy);
        ctx.drawImage(chunk, pad, pad, CHUNK, CHUNK, cx * CHUNK, cy * CHUNK, CHUNK, CHUNK);
      }
    }

    const x0 = Math.max(0, Math.floor(cam.x - 40));
    const x1 = Math.min(W_WIDTH, Math.ceil(cam.x + w + 40));
    const y0 = Math.max(0, Math.floor(cam.y - 40));
    const y1 = Math.min(W_HEIGHT, Math.ceil(cam.y + h + 40));

    // Живой морской прибой с мокрым песком и двумя волнами пены (Y: 410..690)
    if (y0 < 700 && y1 > 395) {
      const gWet = ctx.createLinearGradient(0, 420, 0, 690);
      gWet.addColorStop(0, 'rgba(62, 88, 84, 0.56)');
      gWet.addColorStop(0.55, 'rgba(112, 102, 84, 0.24)');
      gWet.addColorStop(1, 'rgba(165, 148, 118, 0.0)');
      ctx.fillStyle = gWet;
      ctx.fillRect(x0, 420, x1 - x0, 270);

      const t = animT || (performance.now() * 0.001);
      ctx.save();
      ctx.strokeStyle = 'rgba(242, 250, 248, 0.76)';
      ctx.lineWidth = 6;
      ctx.beginPath();
      for (let wx = x0; wx <= x1; wx += 36) {
        const wy = 422 + Math.sin(t * 2.1 + wx * 0.012) * 7 + Math.cos(t * 1.3 - wx * 0.025) * 3;
        if (wx === x0) ctx.moveTo(wx, wy); else ctx.lineTo(wx, wy);
      }
      ctx.stroke();
      ctx.strokeStyle = 'rgba(242, 250, 248, 0.34)';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      for (let wx = x0; wx <= x1; wx += 36) {
        const wy = 444 - Math.sin(t * 1.8 + wx * 0.015) * 5;
        if (wx === x0) ctx.moveTo(wx, wy); else ctx.lineTo(wx, wy);
      }
      ctx.stroke();
      ctx.restore();
    }

    // Архитектурная Парадная Мраморная Лестница на Берег (Y: 2380..2500, X: 1380..2220)
    if (y0 < 2525 && y1 > 2365) {
      const gCliff = ctx.createLinearGradient(0, 2380, 0, 2500);
      gCliff.addColorStop(0, '#5f5654');
      gCliff.addColorStop(1, '#9c8f7d');
      ctx.fillStyle = gCliff;
      ctx.fillRect(x0, 2380, x1 - x0, 120);

      // Широкие мраморные марши со светотенью ступеней и центральной ковровой дорожкой
      ctx.fillStyle = '#efe7e2';
      ctx.fillRect(1380, 2380, 840, 120);
      ctx.fillStyle = '#b9a6aa';
      ctx.fillRect(1675, 2380, 250, 120);
      for (let sy = 2392; sy < 2500; sy += 13) {
        ctx.fillStyle = 'rgba(84, 72, 74, 0.42)';
        ctx.fillRect(1380, sy, 840, 2.5);
        ctx.fillStyle = 'rgba(255, 252, 250, 0.65)';
        ctx.fillRect(1380, sy + 2.5, 840, 1.5);
      }
      // Массивные каменные тетивы-парапеты лестницы
      ctx.fillStyle = '#f8f3ef';
      ctx.fillRect(1366, 2376, 22, 128);
      ctx.fillRect(2212, 2376, 22, 128);
      ctx.strokeStyle = '#383033'; ctx.lineWidth = 2.5;
      ctx.strokeRect(1366, 2376, 22, 128);
      ctx.strokeRect(2212, 2376, 22, 128);
    }

    // Облачный туман обрыва по краям Стеклянного двора
    if (y0 < 4000 && y1 > 2500) {
      const gLeft = ctx.createLinearGradient(0, 0, 145, 0);
      gLeft.addColorStop(0, 'rgba(214, 184, 192, 0.94)');
      gLeft.addColorStop(0.55, 'rgba(238, 224, 228, 0.55)');
      gLeft.addColorStop(1, 'rgba(238, 224, 228, 0)');
      ctx.fillStyle = gLeft; ctx.fillRect(0, 2500, 145, 1500);

      const gRight = ctx.createLinearGradient(W_WIDTH, 0, W_WIDTH - 145, 0);
      gRight.addColorStop(0, 'rgba(214, 184, 192, 0.94)');
      gRight.addColorStop(0.55, 'rgba(238, 224, 228, 0.55)');
      gRight.addColorStop(1, 'rgba(238, 224, 228, 0)');
      ctx.fillStyle = gRight; ctx.fillRect(W_WIDTH - 145, 2500, 145, 1500);
    }

    // Пропасть с многослойными закатными облаками и архитектурный Стеклянный мост (Y: 4000..4400, X: 1480..2120)
    if (y0 < 4425 && y1 > 3975) {
      const gAbyss = ctx.createLinearGradient(0, 4000, 0, 4400);
      gAbyss.addColorStop(0, '#7e6680');
      gAbyss.addColorStop(0.5, '#b88894');
      gAbyss.addColorStop(1, '#d6a89e');
      ctx.fillStyle = gAbyss;
      ctx.fillRect(x0, 4000, x1 - x0, 400);

      const t = animT || (performance.now() * 0.001);
      const drift1 = (t * 11) % 460;
      const drift2 = (t * 19) % 380;
      ctx.fillStyle = 'rgba(242, 206, 198, 0.30)';
      for (let k = -1; k < 10; k++) {
        const cx = k * 460 + drift1, cy = 4095 + (k % 3) * 105;
        ctx.beginPath(); ctx.ellipse(cx, cy, 185, 56, 0, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = 'rgba(255, 232, 224, 0.34)';
      for (let k = -1; k < 11; k++) {
        const cx = k * 380 + drift2, cy = 4155 + ((k + 1) % 3) * 85;
        ctx.beginPath(); ctx.ellipse(cx, cy, 140, 42, 0, 0, Math.PI * 2); ctx.fill();
      }

      // Каменные быки-опоры под Стеклянным мостом
      ctx.fillStyle = '#5c4e56';
      ctx.fillRect(1495, 4000, 42, 400);
      ctx.fillRect(2063, 4000, 42, 400);

      // Полупрозрачное стеклянно-мраморное полотно моста с диагональными бликами и швами плит
      const gGlass = ctx.createLinearGradient(1480, 4000, 2120, 4400);
      gGlass.addColorStop(0, 'rgba(240, 232, 238, 0.84)');
      gGlass.addColorStop(0.5, 'rgba(222, 234, 240, 0.74)');
      gGlass.addColorStop(1, 'rgba(242, 230, 234, 0.86)');
      ctx.fillStyle = gGlass;
      ctx.fillRect(1480, 4000, 640, 400);

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.58)';
      ctx.lineWidth = 2;
      for (let by = 4040; by < 4400; by += 45) {
        ctx.beginPath(); ctx.moveTo(1496, by); ctx.lineTo(2104, by); ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(130, 118, 126, 0.35)';
      ctx.beginPath(); ctx.moveTo(1690, 4000); ctx.lineTo(1690, 4400); ctx.moveTo(1910, 4000); ctx.lineTo(1910, 4400); ctx.stroke();

      // Резные каменные парапеты моста с ритмичными тумбами (без шаров и крестов!)
      ctx.fillStyle = '#f6f0ec';
      ctx.fillRect(1468, 3996, 20, 408);
      ctx.fillRect(2112, 3996, 20, 408);
      ctx.strokeStyle = '#362e32'; ctx.lineWidth = 2.5;
      ctx.strokeRect(1468, 3996, 20, 408);
      ctx.strokeRect(2112, 3996, 20, 408);
      for (let py = 4008; py <= 4376; py += 92) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(1464, py, 28, 22);
        ctx.fillRect(2108, py, 28, 22);
        ctx.strokeRect(1464, py, 28, 22);
        ctx.strokeRect(2108, py, 28, 22);
      }
    }
  }

  // 6. АТМОСФЕРА БИОМОВ, ХУДОЖЕСТВЕННЫЕ ТЕЛЕГРАФЫ И МАТЕРИАЛЬНЫЕ ЧАСТИЦЫ ГИБЕЛИ (БЕЗ КРУГОВ И КРЕСТОВ!)
  function drawAmbient(ctx, cam, w, h, animT) {
    if (!road) return;
    const t = animT || (performance.now() * 0.001);

    // Атмосферная жизнь 3 биомов (как падающие листья oo() в world-v013.js!):
    // - в Лесу падают редкие багровые листья;
    // - во Дворе парят светлые пылинки над мрамором;
    // - на Берегу над кипящими котлами поднимаются клубы пара и золотистые искры костров!
    ctx.save();
    for (let i = 0; i < 14; i++) {
      const seed = i * 97 + 13;
      const cycle = (t * 0.28 + hash2d(seed, 1) * 10) % 1;
      const px = cam.x + ((hash2d(seed, 2) * 1.4 * w + Math.sin(t * 1.3 + i) * 26) % Math.max(1, w));
      const py = cam.y + ((hash2d(seed, 3) * h + cycle * 140) % Math.max(1, h));
      if (py > 4400) {
        ctx.globalAlpha = 0.48 * Math.sin(cycle * Math.PI);
        ctx.fillStyle = (i % 2 === 0) ? '#8f2f3c' : '#63242d';
        ctx.beginPath(); ctx.ellipse(px, py, 3.5, 2, t + i, 0, Math.PI * 2); ctx.fill();
      } else if (py > 2500 && py < 4000) {
        ctx.globalAlpha = 0.36 * Math.sin(cycle * Math.PI);
        ctx.fillStyle = '#fff5ee';
        ctx.fillRect(px, py - cycle * 35, 2.2, 2.2);
      }
    }
    for (const ca of road.cauldrons) {
      if (!ca.boiling || ca.x < cam.x - 60 || ca.x > cam.x + w + 60 || ca.y < cam.y - 80 || ca.y > cam.y + h + 60) continue;
      for (let k = 0; k < 3; k++) {
        const ph = (t * 0.85 + k * 0.33 + (ca.x % 7) * 0.1) % 1;
        ctx.globalAlpha = 0.34 * (1 - ph);
        ctx.fillStyle = '#f5efe6';
        ctx.beginPath();
        ctx.arc(ca.x + Math.sin(t * 3 + k * 2) * 8, ca.y - 38 - ph * 34, 6 + ph * 9, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    // Светлое мшистое пятно спасения Чёрного пса (1:30)
    const de = road.dogEvent;
    if (!de.rescued && road.stage === 0) {
      ctx.save();
      const gSpot = ctx.createRadialGradient(de.x, de.y, 12, de.x, de.y, 95);
      gSpot.addColorStop(0, 'rgba(255, 246, 218, 0.48)');
      gSpot.addColorStop(0.8, 'rgba(140, 218, 226, 0.24)');
      gSpot.addColorStop(1, 'rgba(140, 218, 226, 0)');
      ctx.fillStyle = gSpot;
      ctx.beginPath(); ctx.arc(de.x, de.y, 95, 0, Math.PI * 2); ctx.fill();
      if (de.progress > 0) {
        ctx.strokeStyle = '#8cdae2'; ctx.lineWidth = 5; ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(de.x, de.y, 88, -Math.PI / 2, -Math.PI / 2 + (de.progress / 5.0) * Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Разлитые лужи похлёбки у опрокинутых котлов
    for (const c of road.cauldrons) {
      if (c.puddleT > 0) {
        ctx.fillStyle = 'rgba(182, 118, 44, 0.58)';
        ctx.beginPath(); ctx.ellipse(c.x + 14, c.y + 20, 64, 42, 0.2, 0, Math.PI * 2); ctx.fill();
      }
    }

    // ВЫДОХ ХОЗЯИНА ЛЕСА: фронт багровой пыльцы и 4 спасительные светлые тени за стволами свиты
    const b = road.actBoss;
    if (b && b.road4ActBoss === 1 && b.breathWindup > 0 && road.pen) {
      const p = 1.0 - (b.breathWindup / b.breathMax);
      const half = road.pen.size * 0.5;
      ctx.save();
      const gPollen = ctx.createRadialGradient(b.x, b.y, 30, b.x, b.y, half * (0.4 + p * 0.85));
      gPollen.addColorStop(0, `rgba(175, 32, 50, ${0.22 + p * 0.30})`);
      gPollen.addColorStop(1, `rgba(120, 24, 38, ${0.10 + p * 0.18})`);
      ctx.fillStyle = gPollen;
      ctx.fillRect(road.pen.x - half, road.pen.y - half, road.pen.size, road.pen.size);

      for (const tr of b.giant.retinue) {
        const vx = tr.x - b.x, vy = tr.y - b.y;
        const len = Math.hypot(vx, vy) || 1;
        const ux = vx / len, uy = vy / len;
        const px = -uy, py = ux;
        ctx.fillStyle = 'rgba(238, 248, 235, 0.80)';
        ctx.beginPath();
        ctx.moveTo(tr.x + px * 25, tr.y + py * 25);
        ctx.lineTo(tr.x + ux * 165 + px * 54, tr.y + uy * 165 + py * 54);
        ctx.lineTo(tr.x + ux * 165 - px * 54, tr.y + uy * 165 - py * 54);
        ctx.lineTo(tr.x - px * 25, tr.y - py * 25);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // ПОЛОСА ПИКЕ ГОРГУЛЬИ (220 px шириной с шевронами направления «>>», как obsdash2!)
    if (b && b.road4ActBoss === 2 && b.diveState === 'aim') {
      const locked = b.diveTimer <= 0.7;
      const p = 1.0 - (b.diveTimer / 1.5);
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(Math.atan2(b.uy, b.ux));
      const gLane = ctx.createLinearGradient(0, -110, 0, 110);
      gLane.addColorStop(0, 'rgba(26, 16, 19, 0.0)');
      gLane.addColorStop(0.15, locked ? 'rgba(195, 42, 54, 0.44)' : 'rgba(140, 52, 66, 0.28)');
      gLane.addColorStop(0.5, locked ? 'rgba(225, 64, 72, 0.54)' : 'rgba(165, 63, 78, 0.36)');
      gLane.addColorStop(0.85, locked ? 'rgba(195, 42, 54, 0.44)' : 'rgba(140, 52, 66, 0.28)');
      gLane.addColorStop(1, 'rgba(26, 16, 19, 0.0)');
      ctx.fillStyle = gLane;
      ctx.fillRect(0, -110, 760 * Math.min(1, 0.35 + p * 0.9), 220);

      ctx.strokeStyle = locked ? 'rgba(255, 220, 204, 0.78)' : 'rgba(255, 160, 140, 0.44)';
      ctx.lineWidth = 4; ctx.lineCap = 'round';
      for (let d = 90; d < 700; d += 130) {
        ctx.beginPath();
        ctx.moveTo(d - 28, -52); ctx.lineTo(d + 16, 0); ctx.lineTo(d - 28, 52);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Телеграфы и зоны (мазки Плевунов, лужи, трещины, тени падения сухостоя, полосы стай Горгулят)
    for (const hz of road.hazards) {
      if (hz.kind === 'puddle') {
        const gPud = ctx.createRadialGradient(hz.x, hz.y, 6, hz.x, hz.y, hz.r);
        gPud.addColorStop(0, 'rgba(68, 108, 46, 0.68)');
        gPud.addColorStop(0.75, 'rgba(52, 82, 38, 0.48)');
        gPud.addColorStop(1, 'rgba(40, 62, 30, 0)');
        ctx.fillStyle = gPud;
        ctx.beginPath(); ctx.arc(hz.x, hz.y, hz.r, 0, Math.PI * 2); ctx.fill();
      } else if (hz.kind === 'smear') {
        const x2 = hz.x1 + hz.ux * hz.len, y2 = hz.y1 + hz.uy * hz.len;
        const p = 1.0 - (hz.windup / hz.maxW);
        ctx.save();
        ctx.lineCap = 'round';
        ctx.strokeStyle = 'rgba(24, 14, 18, 0.78)'; ctx.lineWidth = 24;
        ctx.beginPath(); ctx.moveTo(hz.x1, hz.y1); ctx.lineTo(x2, y2); ctx.stroke();
        ctx.strokeStyle = 'rgba(214, 48, 60, 0.86)'; ctx.lineWidth = 14;
        ctx.beginPath(); ctx.moveTo(hz.x1, hz.y1); ctx.lineTo(hz.x1 + hz.ux * hz.len * Math.min(1, 0.25 + p * 0.85), hz.y1 + hz.uy * hz.len * Math.min(1, 0.25 + p * 0.85)); ctx.stroke();
        ctx.strokeStyle = 'rgba(255, 222, 206, 0.92)'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(hz.x1, hz.y1); ctx.lineTo(x2, y2); ctx.stroke();
        ctx.restore();
      } else if (hz.kind === 'crack' || hz.kind === 'roots') {
        const x2 = hz.x2 !== undefined ? hz.x2 : (hz.x1 + hz.ux * hz.len);
        const y2 = hz.y2 !== undefined ? hz.y2 : (hz.y1 + hz.uy * hz.len);
        ctx.save();
        ctx.lineCap = 'round';
        ctx.strokeStyle = 'rgba(24, 14, 18, 0.72)'; ctx.lineWidth = hz.w + 6;
        ctx.beginPath(); ctx.moveTo(hz.x1, hz.y1); ctx.lineTo(x2, y2); ctx.stroke();
        ctx.strokeStyle = hz.active ? '#582530' : 'rgba(196, 56, 68, 0.74)'; ctx.lineWidth = hz.w - 2;
        ctx.beginPath(); ctx.moveTo(hz.x1, hz.y1); ctx.lineTo(x2, y2); ctx.stroke();
        ctx.restore();
      } else if (hz.kind === 'fall_shadow') {
        ctx.save();
        ctx.lineCap = 'round';
        ctx.strokeStyle = 'rgba(32, 22, 24, 0.44)'; ctx.lineWidth = hz.w;
        ctx.beginPath(); ctx.moveTo(hz.x1, hz.y1); ctx.lineTo(hz.x2, hz.y2); ctx.stroke();
        ctx.restore();
      } else if (hz.kind === 'flock') {
        const x2 = hz.x1 + hz.ux * hz.len, y2 = hz.y1 + hz.uy * hz.len;
        ctx.save();
        ctx.lineCap = 'butt';
        ctx.strokeStyle = 'rgba(150, 56, 70, 0.34)'; ctx.lineWidth = hz.w;
        ctx.beginPath(); ctx.moveTo(hz.x1, hz.y1); ctx.lineTo(x2, y2); ctx.stroke();
        ctx.restore();
      } else if (hz.kind === 'pollen_wave') {
        ctx.fillStyle = `rgba(210, 52, 63, ${hz.t * 0.75})`;
        ctx.beginPath(); ctx.arc(hz.x, hz.y, 440 * (1 - hz.t * 1.4), 0, Math.PI * 2); ctx.fill();
      }
    }

    // Мягкие тени навесных снарядов и прыжка Толстого (без колец!)
    for (const ad of road.airDrops) {
      const p = 1.0 - Math.max(0, ad.t / ad.maxT);
      const gSh = ctx.createRadialGradient(ad.tx, ad.ty, 4, ad.tx, ad.ty, ad.r);
      gSh.addColorStop(0, `rgba(28, 18, 15, ${0.28 + p * 0.48})`);
      gSh.addColorStop(0.75, `rgba(38, 24, 20, ${0.16 + p * 0.28})`);
      gSh.addColorStop(1, 'rgba(38, 24, 20, 0)');
      ctx.fillStyle = gSh;
      ctx.beginPath(); ctx.ellipse(ad.tx, ad.ty, ad.r, ad.r * 0.76, 0, 0, Math.PI * 2); ctx.fill();
    }
  }

  // 7. ОТРИСОВКА СПРАЙТОВ С ТЕНЬЮ, КАЧАНИЕМ КРОН НА ВЕТРУ, ОБВОДОМ ЭЛИТ И ВСПЫШКОЙ ПОПАДАНИЯ
  function drawSpriteCentered(ctx, name, x, y, drawH, opts) {
    const im = imgs[name];
    if (!im || !im._ready) return false;
    const nw = im.naturalWidth || im.width, nh = im.naturalHeight || im.height;
    const drawW = drawH * (nw / nh);
    const anchorY = opts?.anchorY ?? 0.88;
    ctx.save();
    if (opts?.alpha !== undefined && opts.alpha < 0.999) ctx.globalAlpha = opts.alpha;
    if (opts?.shadow !== false) {
      ctx.fillStyle = 'rgba(16, 22, 26, 0.34)';
      ctx.beginPath();
      ctx.ellipse(x + 2, y + 1, drawW * (opts?.shadowRx ?? 0.26), Math.max(5, drawW * (opts?.shadowRy ?? 0.10)), 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.translate(x, y);
    if (opts?.flipX) ctx.scale(-1, 1);
    if (opts?.rot) ctx.rotate(opts.rot);
    if (opts?.sx || opts?.sy) ctx.scale(opts.sx || 1, opts.sy || 1);

    // Светло-бордовый обвод элитных врагов (правило ART-BIBLE §3.1 и §3.4: элита — обвод и размер, без полосок и аур!)
    if (opts?.eliteOutline) {
      const em = getTintMask(name, '#c94b5a', eliteMasks);
      if (em) {
        for (const [ox, oy] of [[-2, 0], [2, 0], [0, -2], [0, 2]]) {
          ctx.drawImage(em, -drawW * 0.5 + ox, -drawH * anchorY + oy, drawW, drawH);
        }
      }
    }

    // Покачивание верхней части кроны дерева на ветру (как Ln/Qn в world-v013.js!)
    if (opts?.windSway) {
      const split = 0.34;
      const topSrcH = nh * split, botSrcH = nh * (1 - split);
      const topDstH = drawH * split, botDstH = drawH * (1 - split);
      const yTop = -drawH * anchorY;
      const yMid = yTop + topDstH;
      ctx.drawImage(im, 0, topSrcH, nw, botSrcH, -drawW * 0.5, yMid, drawW, botDstH);
      ctx.save();
      const d = opts.windSway;
      ctx.transform(1, 0, -d / topDstH, 1, (d * yMid) / topDstH, 0);
      ctx.drawImage(im, 0, 0, nw, topSrcH, -drawW * 0.5, yTop, drawW, topDstH);
      ctx.restore();
    } else {
      ctx.drawImage(im, -drawW * 0.5, -drawH * anchorY, drawW, drawH);
    }

    if (opts?.whiteFlash > 0) {
      const wm = getTintMask(name, '#ffffff', whiteMasks);
      if (wm) {
        ctx.globalAlpha = Math.min(0.68, opts.whiteFlash);
        ctx.drawImage(wm, -drawW * 0.5, -drawH * anchorY, drawW, drawH);
      }
    }
    ctx.restore();
    return true;
  }

  function drawPushArc(ctx, x, y, r, ratio) {
    if (ratio <= 0.01) return;
    ctx.save();
    ctx.strokeStyle = '#fff3ce'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.min(1, ratio) * Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function drawWorldBadge(ctx, x, y, text, borderCol = '#d5ad5a', textCol = '#fff6df') {
    ctx.save();
    ctx.font = '700 11px Rubik, Arial, sans-serif';
    ctx.textAlign = 'center';
    const w = Math.ceil(ctx.measureText(text).width) + 16;
    const bx = x - w * 0.5, by = y - 22;
    ctx.fillStyle = 'rgba(18, 28, 32, 0.90)';
    ctx.strokeStyle = borderCol;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(bx, by, w, 20, 6);
    else ctx.rect(bx, by, w, 20);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = textCol;
    ctx.fillText(text, x, by + 14);
    ctx.restore();
  }

  // 8. ПОЛНАЯ Y-СОРТИРОВКА СЦЕНЫ (ДЕКОР, ОРИЕНТИРЫ, КРАЯ МИРА, ТАЙНИКИ, РАЗРУШАЕМОЕ, ТРУПЫ, ЧАСТИЦЫ, СОЮЗНИКИ, ВРАГИ, БОССЫ)
  function drawScene(ctx, cam, w, h, heroInfo, actors) {
    const list = actors ? actors.slice() : [];
    if (!road) {
      list.sort((a, b) => a.depth - b.depth);
      for (const a of list) a.draw();
      return;
    }

    const vx0 = cam.x - 210, vx1 = cam.x + w + 210;
    const vy0 = cam.y - 240, vy1 = cam.y + h + 240;
    const inView = (x, y) => x >= vx0 && x <= vx1 && y >= vy0 && y <= vy1;
    const hx = heroInfo?.x ?? 1800, hy = heroInfo?.y ?? 6050;
    const nowS = performance.now() * 0.001;

    // 1. Трупы врагов (3-фазная гибель 0,85 с: лежат на земле под живыми бойцами!)
    for (const cp of road.corpses) {
      if (!inView(cp.x, cp.y)) continue;
      list.push({
        depth: cp.y - 14,
        draw: () => {
          const age = cp.age;
          const spr = age < 0.16 ? cp.hitSprite : cp.deadSprite;
          const sy = age < 0.16 ? 0.94 : (age < 0.30 ? 0.76 : 1.0);
          const fade = age > 0.60 ? Math.max(0, 1 - (age - 0.60) / 0.28) : 1.0;
          const flash = age < 0.10 ? 0.45 : 0;
          drawSpriteCentered(ctx, spr, cp.x, cp.y + 4, cp.drawH, {
            flipX: cp.flipX, sy, alpha: fade, whiteFlash: flash,
            anchorY: age < 0.16 ? 0.88 : 0.78, shadowRx: 0.32, shadowRy: 0.09
          });
        }
      });
    }

    // 2. Вековые стволы и деревья опушки с живым качанием крон на ветру и полупрозрачностью, когда Миша за стволом!
    for (const tr of road.trunks) {
      if (!inView(tr.x, tr.y)) continue;
      const heroBehind = hy < tr.y + 8 && hy > tr.y - 140 && Math.abs(hx - tr.x) < 74;
      const sway = Math.sin(nowS * 1.7 + tr.x * 0.019 + tr.y * 0.013) * 4.2;
      list.push({
        depth: tr.y,
        draw: () => drawSpriteCentered(ctx, 'prop_tree', tr.x, tr.y + 8, tr.h || 165, {
          alpha: heroBehind ? 0.44 : 1.0, anchorY: 0.90, windSway: sway
        })
      });
    }
    for (const bt of road.borderTrees) {
      if (!inView(bt.x, bt.y)) continue;
      const sway = Math.sin(nowS * 1.5 + bt.y * 0.02) * 3.5;
      list.push({
        depth: bt.y,
        draw: () => drawSpriteCentered(ctx, 'prop_tree', bt.x, bt.y + 8, bt.h, { anchorY: 0.90, windSway: sway })
      });
    }

    // 3. Великаны Леса (спящие и расколотый поверженный пень после победы!)
    for (const gObj of road.giants) {
      if (gObj.awake || !inView(gObj.x, gObj.y)) continue;
      if (gObj.defeated) {
        list.push({
          depth: gObj.y - 4,
          draw: () => drawSpriteCentered(ctx, 'anim_b1_dead', gObj.x, gObj.y + 12, 165, { anchorY: 0.86 })
        });
      } else {
        const heroBehind = hy < gObj.y + 12 && hy > gObj.y - 185 && Math.abs(hx - gObj.x) < 98;
        const sway = Math.sin(nowS * 1.3 + gObj.x) * 4.5;
        list.push({
          depth: gObj.y,
          draw: () => drawSpriteCentered(ctx, 'prop_tree', gObj.x, gObj.y + 14, 232, {
            alpha: heroBehind ? 0.46 : 1.0, anchorY: 0.90, windSway: sway
          })
        });
      }
    }

    // 4. Интерактивные сухостои и поваленные брёвна
    for (const dw of road.deadwoods) {
      if (!inView(dw.x, dw.y)) continue;
      if (!dw.fallen) {
        list.push({
          depth: dw.y,
          draw: () => {
            drawSpriteCentered(ctx, 'prop_deadwood', dw.x, dw.y + 8, 126, { anchorY: 0.90 });
            if (dw.push > 0) drawPushArc(ctx, dw.x, dw.y, 28, dw.push / 0.35);
          }
        });
      } else {
        list.push({
          depth: dw.y - 6,
          draw: () => drawSpriteCentered(ctx, 'prop_fallen_log', dw.x + Math.cos(dw.fallAngle) * 75, dw.y + Math.sin(dw.fallAngle) * 75, 106, { rot: dw.fallAngle * 0.35, anchorY: 0.65 })
        });
      }
    }

    // 5. Крупные уникальные ориентиры всех 3 земель (монолит, мостики, сухой фонтан, крылатые статуи, лодки орков, стойки оружия)
    for (const lm of road.landmarks) {
      if (!inView(lm.x, lm.y)) continue;
      list.push({
        depth: lm.kind === 'lm_bridge' ? (lm.y - 26) : lm.y,
        draw: () => drawSpriteCentered(ctx, lm.kind, lm.x, lm.y + 8, lm.h, {
          flipX: !!lm.flipX, alpha: lm.alpha ?? 1.0,
          shadow: lm.kind !== 'lm_bridge',
          anchorY: lm.kind === 'lm_bridge' ? 0.60 : 0.88
        })
      });
    }

    // Мраморная балюстрада вдоль обрывов Стеклянного двора
    for (const bp of road.borderParapets) {
      if (!inView(bp.x, bp.y)) continue;
      list.push({
        depth: bp.y,
        draw: () => drawSpriteCentered(ctx, 'prop_column_broken', bp.x, bp.y + 8, 86, { flipX: bp.flip, anchorY: 0.85 })
      });
    }

    // 6. Три Тайника Рода со всплывающей подсказкой «Сначала победи Стража!» (урок автора 23.11 / 01.12!)
    for (const ca of road.caches) {
      if (ca.state === 'opened' || !inView(ca.x, ca.y)) continue;
      const distHero = Math.hypot(hx - ca.x, hy - ca.y);
      list.push({
        depth: ca.y,
        draw: () => {
          const ready = ca.state === 'unlocked';
          const pulse = ready ? (1 + Math.sin(nowS * 5) * 0.04) : 1.0;
          if (ready) {
            ctx.save();
            const gGlow = ctx.createRadialGradient(ca.x, ca.y - 8, 6, ca.x, ca.y - 8, 52);
            gGlow.addColorStop(0, 'rgba(140, 218, 226, 0.50)');
            gGlow.addColorStop(1, 'rgba(140, 218, 226, 0)');
            ctx.fillStyle = gGlow;
            ctx.beginPath(); ctx.arc(ca.x, ca.y - 8, 52, 0, Math.PI * 2); ctx.fill();
            ctx.restore();
          }
          drawSpriteCentered(ctx, 'poi_cache', ca.x, ca.y + 8, 86 * pulse, { anchorY: 0.86 });
          if (distHero < 290) {
            if (ca.state === 'guarded') {
              drawWorldBadge(ctx, ca.x, ca.y - 66, 'Сначала победи ' + ca.guardTitle + '!', '#c94b5a', '#ffd9c8');
            } else if (ca.state === 'unlocked') {
              drawWorldBadge(ctx, ca.x, ca.y - 66, 'Тайник Рода открыт · Подойди!', '#8cdae2', '#e9fcff');
            } else {
              drawWorldBadge(ctx, ca.x, ca.y - 66, 'Тайник Рода', '#d5ad5a', '#fff3ce');
            }
          }
        }
      });
    }

    // 7. Разрушаемые объекты (тележки с бочками и мраморные скамьи с вазонами)
    for (const br of road.breakables) {
      if (br.broken || !inView(br.x, br.y)) continue;
      list.push({
        depth: br.y,
        draw: () => {
          const shake = br.hitT > 0 ? (Math.sin(nowS * 60) * 3) : 0;
          drawSpriteCentered(ctx, br.kind, br.x + shake, br.y + 8, br.h, {
            flipX: br.flipX, whiteFlash: br.hitT > 0 ? 0.65 : 0, anchorY: 0.86
          });
        }
      });
    }

    // 8. Каменные чаши родников (+25% Max HP)
    for (const sp of road.springs) {
      if (!inView(sp.x, sp.y)) continue;
      const sleeping = road.pen && Math.abs(sp.x - road.pen.x) < road.pen.size * 0.5 && Math.abs(sp.y - road.pen.y) < road.pen.size * 0.5;
      const ready = sp.cd <= 0 && !sleeping;
      list.push({
        depth: sp.y - 12,
        draw: () => {
          const pulse = ready ? (1 + Math.sin(nowS * 3.6) * 0.03) : 0.94;
          drawSpriteCentered(ctx, 'prop_spring', sp.x, sp.y + 8, 64 * pulse, {
            alpha: ready ? 1.0 : 0.52, shadow: false, anchorY: 0.68
          });
        }
      });
    }

    // 9. Событие спасения Чёрного пса и живые союзники (с покадровым бегом по дистанции и прыжком-укусом!)
    const de = road.dogEvent;
    if (!de.rescued && road.stage === 0 && inView(de.x, de.y)) {
      list.push({
        depth: de.y,
        draw: () => {
          drawSpriteCentered(ctx, 'ally_hound', de.x + 8, de.y + 10, 62, { anchorY: 0.80 });
          drawSpriteCentered(ctx, 'prop_fallen_log', de.x, de.y + 4, 105, { anchorY: 0.68, shadow: false });
          const bob = Math.sin(nowS * 5) * 3;
          drawSpriteCentered(ctx, 'ally_wolf', de.x - 58, de.y + 18 + bob, 72, { anchorY: 0.85 });
        }
      });
    }
    for (const al of road.allies) {
      if (!inView(al.x, al.y)) continue;
      list.push({
        depth: al.y,
        draw: () => {
          const biting = al.biteT > 0;
          const spr = biting
            ? (al.isWolf ? 'anim_wolf_bite' : 'anim_hound_bite')
            : (al.isWolf ? 'ally_wolf' : 'ally_hound');
          const stridePhase = Math.floor((al.dist || 0) / 16) % 2;
          const leap = biting ? 7 : (al.moving ? stridePhase * 4 : 0);
          drawSpriteCentered(ctx, spr, al.x, al.y - leap, biting ? 78 : 72, {
            flipX: al.flipX, sx: biting ? 1.06 : 1.0, anchorY: 0.86
          });
        }
      });
    }

    // 10. Белые арки рубежей и финальная арка у моря
    for (const gt of road.gates) {
      if (gt.y >= vy0 && gt.y <= vy1) {
        list.push({ depth: gt.y, draw: () => drawGateBarrier(ctx, gt) });
      }
    }
    if (inView(1800, 480)) {
      list.push({ depth: 480, draw: () => drawSpriteCentered(ctx, 'prop_arch', 1800, 488, 175, { anchorY: 0.90 }) });
    }

    // 11. Колонны ротонд, спящие статуи и летящие стаи каменных Горгулят (с покадровым взмахом крыльев anim_chick_up / anim_chick_dn!)
    for (const col of road.columns) {
      if (!inView(col.x, col.y)) continue;
      list.push({
        depth: col.y,
        draw: () => col.broken
          ? drawSpriteCentered(ctx, 'prop_column_broken', col.x, col.y + 8, 84, { anchorY: 0.84 })
          : drawSpriteCentered(ctx, 'prop_column', col.x, col.y + 10, 152, { anchorY: 0.92 })
      });
    }
    for (const st of road.statues) {
      if (st.state === 'awake' || !inView(st.x, st.y)) continue;
      list.push({
        depth: st.y,
        draw: () => {
          const shake = st.state === 'waking' ? Math.sin(nowS * 38) * 3 : 0;
          drawSpriteCentered(ctx, 'prop_statue_sleep', st.x + shake, st.y + 8, 112, {
            anchorY: 0.90, whiteFlash: st.state === 'waking' ? 0.35 : 0
          });
        }
      });
    }
    for (const hz of road.hazards) {
      if (hz.kind === 'flock' && hz.active) {
        const fx = hz.x1 + hz.ux * hz.dist, fy = hz.y1 + hz.uy * hz.dist;
        if (inView(fx, fy)) {
          list.push({
            depth: fy + 20,
            draw: () => {
              const px = -hz.uy, py = hz.ux;
              for (let k = -2; k <= 2; k++) {
                const bx = fx - hz.ux * Math.abs(k) * 16 + px * k * 15;
                const by = fy - hz.uy * Math.abs(k) * 16 + py * k * 15;
                const wingFrame = Math.floor(nowS * 11 + Math.abs(k) * 0.7) % 2;
                const spr = wingFrame === 0 ? 'anim_chick_up' : 'anim_chick_dn';
                drawSpriteCentered(ctx, spr, bx, by - 8, 60, { flipX: hz.ux < 0, anchorY: 0.78 });
              }
            }
          });
        }
      }
    }

    // 12. Орочьи шатры, кипящие/опрокинутые котлы и сланцевые рифы Берега
    for (const cp of road.camps) {
      if (inView(cp.tent.x, cp.tent.y)) {
        list.push({
          depth: cp.tent.y,
          draw: () => drawSpriteCentered(ctx, 'prop_tent', cp.tent.x, cp.tent.y + 16, 158, { anchorY: 0.88 })
        });
      }
    }
    for (const c of road.cauldrons) {
      if (!inView(c.x, c.y)) continue;
      list.push({
        depth: c.y,
        draw: () => {
          if (c.boiling) {
            const boilS = 1 + Math.sin(nowS * 9 + c.x) * 0.025;
            drawSpriteCentered(ctx, 'prop_cauldron_boil', c.x, c.y + 8, 92, { sx: boilS, anchorY: 0.86 });
            if (c.push > 0) drawPushArc(ctx, c.x, c.y, 32, c.push / 0.35);
          } else {
            drawSpriteCentered(ctx, 'prop_cauldron_tipped', c.x + 6, c.y + 10, 84, { anchorY: 0.82 });
          }
        }
      });
    }
    for (const rf of road.reefs) {
      if (!inView(rf.x, rf.y)) continue;
      list.push({
        depth: rf.y,
        draw: () => drawSpriteCentered(ctx, 'prop_reef', rf.x, rf.y + 10, 102, { anchorY: 0.82 })
      });
    }

    // 13. Навесные вращающиеся снаряды и веерные каменные перья Горгульи
    for (const ad of road.airDrops) {
      const p = 1.0 - Math.max(0, ad.t / ad.maxT);
      const ax = ad.sx + (ad.tx - ad.sx) * p;
      const ay = ad.sy + (ad.ty - ad.sy) * p - Math.sin(p * Math.PI) * ad.arcH;
      if (inView(ax, ad.ty)) {
        list.push({
          depth: ad.ty + 25,
          draw: () => drawSpriteCentered(ctx, ad.sprite, ax, ay, ad.drawH, { rot: p * ad.spin, shadow: false, anchorY: 0.5 })
        });
      }
    }
    for (const hz of road.hazards) {
      if (hz.kind === 'feather_shot' && inView(hz.x, hz.y)) {
        const ang = Math.atan2(hz.vy, hz.vx);
        list.push({
          depth: hz.y + 18,
          draw: () => drawSpriteCentered(ctx, 'proj_feather', hz.x, hz.y - 10, 34, { rot: ang + Math.PI * 0.25, shadow: false, anchorY: 0.5 })
        });
      }
    }

    // 14. Все особые враги, Стражи Тайников, 3 Элиты и 3 Босса (ownsEnemy -> road4Custom === true)
    if (typeof g === 'object' && g && Array.isArray(g.enemies)) {
      for (const foe of g.enemies) {
        if (foe && foe.hp > 0 && foe.road4Custom && inView(foe.x, foe.y)) {
          list.push({
            depth: foe.y,
            draw: () => drawRoad4Enemy(foe)
          });
        }
      }
    }

    // 15. Материальные частицы гибели врагов и разрушения тележек/скамей (кора, мраморная крошка, кожа, железо)
    for (const pt of road.particles) {
      if (!inView(pt.x, pt.y)) continue;
      list.push({
        depth: pt.y + 6,
        draw: () => {
          ctx.save();
          ctx.globalAlpha = Math.min(1, pt.life * 3.2);
          ctx.translate(pt.x, pt.y - pt.z);
          ctx.rotate(pt.rot);
          ctx.fillStyle = '#17120e';
          ctx.fillRect(-pt.w * 0.5 - 0.8, -pt.h * 0.5 - 0.8, pt.w + 1.6, pt.h + 1.6);
          ctx.fillStyle = pt.color;
          ctx.fillRect(-pt.w * 0.5, -pt.h * 0.5, pt.w, pt.h);
          ctx.restore();
        }
      });
    }

    // 16. Ограда активного биомного загона босса
    if (road.pen) {
      addPenActors(ctx, road.pen, list, vx0, vx1, vy0, vy1);
    }

    list.sort((a, b) => a.depth - b.depth);
    for (let i = 0; i < list.length; i++) list[i].draw();

    // 17. Экранный указатель направления к активной цели (в координатах экрана поверх мира!)
    drawGoalArrowOverlay(ctx, cam, w, h, hx, hy);
  }

  function drawGateBarrier(ctx, gt) {
    const cx = (gt.x1 + gt.x2) * 0.5;
    drawSpriteCentered(ctx, 'prop_arch', cx, gt.y + 12, 174, { anchorY: 0.90 });
    if (gt.state !== 'open') {
      ctx.save();
      const grad = ctx.createLinearGradient(0, gt.y - 26, 0, gt.y + 10);
      grad.addColorStop(0, 'rgba(255, 250, 232, 0.15)');
      grad.addColorStop(0.6, 'rgba(255, 244, 214, 0.88)');
      grad.addColorStop(1, 'rgba(237, 199, 136, 0.95)');
      ctx.fillStyle = grad;
      ctx.fillRect(gt.x1, gt.y - 22, gt.x2 - gt.x1, 28);
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(gt.x1, gt.y + 4); ctx.lineTo(gt.x2, gt.y + 4); ctx.stroke();
      ctx.restore();
    }
  }

  function addPenActors(ctx, pen, list, vx0, vx1, vy0, vy1) {
    const half = pen.size * 0.5;
    const xL = pen.x - half, xR = pen.x + half, yT = pen.y - half, yB = pen.y + half;
    const step = 84;
    let idx = 0;
    const drawPost = (px, py, horizontal) => {
      idx++;
      if (px < vx0 || px > vx1 || py < vy0 || py > vy1) return;
      const flip = (idx % 2 === 0);
      list.push({
        depth: py,
        draw: () => {
          if (pen.style === 'thorn') {
            const spr = (idx % 3 === 0) ? 'prop_deadwood' : 'prop_fallen_log';
            drawSpriteCentered(ctx, spr, px, py + 6, spr === 'prop_deadwood' ? 104 : 88, {
              flipX: flip, rot: horizontal ? 0 : (flip ? 0.35 : -0.35), anchorY: 0.78
            });
          } else if (pen.style === 'marble') {
            drawSpriteCentered(ctx, 'prop_column_broken', px, py + 8, 82, { flipX: flip, anchorY: 0.84 });
          } else {
            const spr = (idx % 4 === 0) ? 'prop_cauldron_tipped' : 'prop_reef';
            drawSpriteCentered(ctx, spr, px, py + 8, spr === 'prop_reef' ? 86 : 74, { flipX: flip, anchorY: 0.82 });
          }
        }
      });
    };
    for (let x = xL; x <= xR; x += step) { drawPost(x, yT, true); drawPost(x, yB, true); }
    for (let y = yT + step; y < yB; y += step) { drawPost(xL, y, false); drawPost(xR, y, false); }
  }

  // Экранный указатель активной цели Дороги (спасение пса / открытая Белая арка / Тайник Рода / котёл Обеда Толстого!)
  function drawGoalArrowOverlay(ctx, cam, w, h, hx, hy) {
    if (!road || !g || state !== 'play') return;
    let target = null;

    if (road.actBoss && road.actBoss.road4ActBoss === 3 && road.actBoss.eatingTarget && road.actBoss.eatingTarget.boiling) {
      target = { x: road.actBoss.eatingTarget.x, y: road.actBoss.eatingTarget.y, label: 'Опрокинь котёл!', col: '#ff8566' };
    } else if (!road.actBoss) {
      if (road.gates[0].state === 'open') {
        target = { x: 1800, y: 3940, label: 'В Стеклянный двор', col: '#ffe7a8' };
      } else if (road.gates[1].state === 'open') {
        target = { x: 1800, y: 2340, label: 'На Берег орков', col: '#ffe7a8' };
      } else if (!road.dogEvent.rescued && road.stage === 0 && road.clock >= 85) {
        target = { x: road.dogEvent.x, y: road.dogEvent.y, label: 'Спаси пса', col: '#8cdae2' };
      } else {
        for (const ca of road.caches) {
          if (ca.land === road.stage && ca.state !== 'opened') {
            const d = Math.hypot(ca.x - hx, ca.y - hy);
            if (d > 190 && d < 880) {
              target = { x: ca.x, y: ca.y, label: ca.state === 'unlocked' ? 'Открытый Тайник!' : 'Тайник Рода', col: '#8cdae2' };
              break;
            }
          }
        }
      }
    }
    if (!target) return;

    const sx = target.x - cam.x, sy = target.y - cam.y;
    const distM = Math.max(1, Math.round(Math.hypot(target.x - hx, target.y - hy) / 28));
    if (sx > 46 && sx < w - 46 && sy > 90 && sy < h - 75) return; // Уже в кадре!

    const cx = Math.max(44, Math.min(w - 44, sx));
    const cy = Math.max(92, Math.min(h - 72, sy));
    const ang = Math.atan2(target.y - hy, target.x - hx);

    ctx.save();
    ctx.translate(cam.x + cx, cam.y + cy);
    ctx.fillStyle = 'rgba(20, 34, 39, 0.92)';
    ctx.strokeStyle = target.col;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 0, 17, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    ctx.save();
    ctx.rotate(ang);
    ctx.fillStyle = target.col;
    ctx.beginPath();
    ctx.moveTo(9, 0); ctx.lineTo(-6, -6.5); ctx.lineTo(-3, 0); ctx.lineTo(-6, 6.5);
    ctx.closePath(); ctx.fill();
    ctx.restore();

    ctx.font = '700 10px Rubik, Arial, sans-serif';
    ctx.textAlign = cx > w - 110 ? 'right' : (cx < 110 ? 'left' : 'center');
    const tx = cx > w - 110 ? -22 : (cx < 110 ? 22 : 0);
    const ty = (tx === 0) ? 29 : 4;
    ctx.strokeStyle = '#132328'; ctx.lineWidth = 3;
    const caption = `${target.label} · ${distM} м`;
    ctx.strokeText(caption, tx, ty);
    ctx.fillStyle = target.col;
    ctx.fillText(caption, tx, ty);
    ctx.restore();
  }

  // 9. АНИМАЦИОННОЕ ЯДРО ВРАГОВ И БОССОВ (ШАГ ПО ДИСТАНЦИИ, АНТИ-ДРЕБЕЗГ РАЗВОРОТА, ЗАМАХ -> УДАР, HIT, ARRIVAL, 3-ФАЗНАЯ СМЕРТЬ)
  const FOE_MATERIALS = {
    wood:  ['#6b4838', '#9b6a4c', '#3d241d', '#8e2f3c'],
    stone: ['#8a8688', '#cfc6c2', '#524d50', '#a99ba0'],
    orc:   ['#5e4833', '#8a6d4b', '#383d35', '#7e858a']
  };

  const FOE_ANIM_SPECS = {
    snag: {
      drawH: 56, stride: 12, mat: 'wood',
      walk: ['foe_snag_a', 'anim_snag_w1', 'foe_snag_b', 'anim_snag_w2'],
      windup: 'anim_snag_wu', strike: 'anim_snag_st', hit: 'anim_snag_hit', dead: 'anim_snag_dead'
    },
    spitter: {
      drawH: 70, stride: 11, mat: 'wood',
      walk: ['anim_spit_w1', 'foe_spitter', 'anim_spit_w2', 'foe_spitter'],
      windup: 'anim_spit_wu', strike: 'anim_spit_st', hit: 'anim_spit_hit', dead: 'anim_spit_dead'
    },
    elite_stump: {
      drawH: 118, stride: 17, mat: 'wood', elite: true,
      walk: ['anim_stump_w1', 'foe_elite_stump', 'anim_stump_w2', 'foe_elite_stump'],
      windup: 'anim_stump_wu', strike: 'anim_stump_st', hit: 'anim_stump_wu', dead: 'anim_b1_dead'
    },
    idol: {
      drawH: 68, stride: 13, mat: 'stone',
      walk: ['foe_idol', 'anim_idol_w1', 'foe_idol', 'anim_idol_w2'],
      windup: 'anim_idol_wu', strike: 'anim_idol_st', hit: 'anim_idol_hit', dead: 'anim_idol_dead'
    },
    elite_guest: {
      drawH: 122, stride: 17, mat: 'stone', elite: true,
      walk: ['anim_guest_w1', 'foe_elite_guest', 'anim_guest_w2', 'foe_elite_guest'],
      windup: 'anim_guest_wu', strike: 'anim_guest_st', hit: 'anim_guest_hit', dead: 'anim_guest_dead'
    },
    orc: {
      drawH: 68, stride: 13, mat: 'orc',
      walk: ['foe_orc_a', 'anim_orc_w1', 'foe_orc_b', 'anim_orc_w2'],
      windup: 'anim_orc_wu', strike: 'anim_orc_st', hit: 'anim_orc_hit', dead: 'anim_orc_dead', eat: 'anim_orc_eat'
    },
    thrower: {
      drawH: 66, stride: 13, mat: 'orc',
      walk: ['anim_thr_w1', 'foe_thrower', 'anim_thr_w2', 'foe_thrower'],
      windup: 'anim_thr_wu', strike: 'anim_thr_st', hit: 'anim_orc_hit', dead: 'anim_thr_dead', eat: 'anim_orc_eat'
    },
    elite_glutton: {
      drawH: 126, stride: 18, mat: 'orc', elite: true,
      walk: ['anim_glut_w1', 'foe_elite_glutton', 'anim_glut_w2', 'foe_elite_glutton'],
      windup: 'anim_glut_wu', strike: 'anim_glut_st', hit: 'anim_glut_wu', dead: 'anim_orc_dead'
    }
  };

  function ensureAnimTracker(e, nowS, heroX) {
    let a = e._r4Anim;
    if (!a) {
      a = {
        px: e.x, py: e.y, dist: Math.random() * 20, moveAt: -10,
        flip: heroX < e.x, turnedAt: -10,
        hitUntil: 0, windupUntil: 0, strikeUntil: 0, meleeCd: Math.random() * 0.6,
        bornAt: nowS
      };
      e._r4Anim = a;
      return a;
    }
    const dx = e.x - a.px, dy = e.y - a.py;
    const ds = Math.hypot(dx, dy);
    if (ds > 0.06 && !(e.stun > 0)) {
      a.dist += ds;
      a.moveAt = nowS;
    }
    // Анти-дребезг разворота (Урок 4 face2: смотрим по ходу движения или на героя при замахе, кулдаун 0,32 с!)
    const aiming = a.windupUntil > nowS || a.strikeUntil > nowS;
    const wantFlip = aiming
      ? (heroX < e.x)
      : (Math.abs(dx) > 0.22 ? (dx < 0) : (Math.abs(heroX - e.x) >= 15 ? (heroX < e.x) : a.flip));
    if (wantFlip !== a.flip && (aiming || nowS - a.turnedAt >= 0.32)) {
      a.flip = wantFlip;
      a.turnedAt = nowS;
    }
    a.px = e.x; a.py = e.y;
    return a;
  }

  function spawnMaterialParticles(x, y, matName, count = 7) {
    if (!road) return;
    const pal = FOE_MATERIALS[matName] || FOE_MATERIALS.wood;
    for (let i = 0; i < count; i++) {
      if (road.particles.length >= 115) road.particles.shift();
      const ang = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.8;
      const spd = 48 + Math.random() * 88;
      road.particles.push({
        x: x + (Math.random() - 0.5) * 12,
        y: y + (Math.random() - 0.5) * 8,
        z: 8 + Math.random() * 14,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd * 0.65,
        vz: 65 + Math.random() * 75,
        w: 3.5 + Math.random() * 3.5,
        h: 2.2 + Math.random() * 2.5,
        rot: Math.random() * 6.28,
        vrot: (Math.random() - 0.5) * 12,
        color: pal[i % pal.length],
        life: 0.42 + Math.random() * 0.16
      });
    }
  }

  function onRoad4EnemyHurt(e) {
    if (!e || !e.road4Kind) return;
    const nowS = performance.now() * 0.001;
    const a = ensureAnimTracker(e, nowS, g ? g.x : 1800);
    a.hitUntil = nowS + 0.14;
  }

  function onRoad4EnemyDeath(e) {
    if (!road || !e || !e.road4Kind) return false;
    const spec = FOE_ANIM_SPECS[e.road4Kind];
    const nowS = performance.now() * 0.001;
    const a = ensureAnimTracker(e, nowS, g ? g.x : 1800);

    if (spec) {
      if (road.corpses.length >= 45) road.corpses.shift();
      const pushAng = g ? Math.atan2(e.y - g.y, e.x - g.x) : (a.flip ? 0 : Math.PI);
      road.corpses.push({
        x: e.x, y: e.y,
        vx: Math.cos(pushAng) * 58,
        vy: Math.sin(pushAng) * 42,
        drawH: spec.drawH * (e.fedScale || 1.0) * (e.cacheGuard ? 1.12 : 1.0),
        hitSprite: spec.hit,
        deadSprite: spec.dead,
        flipX: a.flip,
        age: 0
      });
      spawnMaterialParticles(e.x, e.y - 12, spec.mat, e.elite ? 10 : 7);
    }

    // Если убит элитный монстр — короткая сухая похвала (не чаще раза в 24 с — решение автора 01.12!)
    if (e.elite && g && (g.t - road.lastCheerAt >= 24)) {
      road.lastCheerAt = g.t;
      const cheers = ['Раскатал!', 'Готов здоровяк!', 'Чисто сработано!', 'Минус старший!'];
      if (typeof announce === 'function') {
        announce('Миша: ' + cheers[Math.floor(Math.random() * cheers.length)], { seconds: 2.4 });
      }
    }
    return true;
  }

  function drawRoad4Enemy(e) {
    if (!e || !e.road4Kind) return false;
    const nowS = performance.now() * 0.001;
    const heroX = (typeof g === 'object' && g) ? g.x : 1800;
    const heroY = (typeof g === 'object' && g) ? g.y : 6050;
    const a = ensureAnimTracker(e, nowS, heroX);
    const flash = e.hit > 0 ? Math.min(0.65, e.hit * 5.5) : 0;

    // 1. ТРИ БОССА ГЛАВЫ 4 (с полным набором боевых фаз!)
    if (e.road4Kind === 'boss_forest') {
      const breathPhase = Math.floor(nowS * 2.2) % 2;
      let spr = breathPhase ? 'anim_b1_sway' : 'boss_forest_idle';
      if (e.slamUntil > nowS) spr = 'anim_b1_slam';
      else if (e.breathWindup > 0) spr = e.breathWindup < 1.1 ? 'boss_forest_breath' : 'anim_b1_windup';
      const pulse = e.breathWindup > 0 ? (1 + Math.sin(nowS * 14) * 0.03) : 1.0;
      return drawSpriteCentered(ctx, spr, e.x, e.y + 18, 208, {
        flipX: heroX < e.x, sx: pulse, sy: 2 - pulse, whiteFlash: flash, anchorY: 0.88
      });
    }
    if (e.road4Kind === 'boss_gargoyle') {
      if (e.stunT > 0) {
        // Оглушённая Горгулья распласталась на мраморном полу после удара о колонну!
        const wob = Math.sin(nowS * 20) * 2.5;
        return drawSpriteCentered(ctx, 'anim_b2_stun', e.x + wob, e.y + 8, 162, {
          flipX: a.flip, whiteFlash: Math.max(flash, 0.18), anchorY: 0.82
        });
      }
      if (e.diveState === 'aim') {
        return drawSpriteCentered(ctx, 'anim_b2_coil', e.x, e.y - 14, 174, {
          flipX: e.ux < 0, whiteFlash: flash, anchorY: 0.80
        });
      }
      if (e.diveState === 'dive') {
        const spr = (Math.floor(a.dist / 36) % 2 === 0) ? 'anim_b2_lunge' : 'boss_gargoyle_dive';
        return drawSpriteCentered(ctx, spr, e.x, e.y - 14, 178, {
          flipX: e.ux < 0, whiteFlash: flash, anchorY: 0.76
        });
      }
      const flap = Math.floor(nowS * 5.2) % 2;
      const hoverY = Math.sin(nowS * 4.5) * 8;
      return drawSpriteCentered(ctx, flap ? 'anim_b2_flap' : 'boss_gargoyle_hover', e.x, e.y - 16 + hoverY, 176, {
        flipX: heroX < e.x, whiteFlash: flash, anchorY: 0.80
      });
    }
    if (e.road4Kind === 'boss_fat') {
      if (e.jumpingHidden) return true; // В полёте рисуется через airDrops
      const rageScale = e.hungryT > 0 ? 1.09 : 1.0;
      if (e.restT > 0) {
        // Одышка на одном колене после «Плюха пузом» — явное 2-секундное окно!
        return drawSpriteCentered(ctx, 'anim_b3_rest', e.x, e.y + 10, 170 * rageScale, {
          flipX: a.flip, whiteFlash: flash, anchorY: 0.88
        });
      }
      if (e.drinkingNow) {
        return drawSpriteCentered(ctx, 'anim_b3_drink', e.x, e.y + 10, 174 * rageScale, {
          flipX: a.flip, whiteFlash: flash, anchorY: 0.88
        });
      }
      if (e.windupUntil > nowS) {
        return drawSpriteCentered(ctx, 'anim_b3_windup', e.x, e.y + 10, 182 * rageScale, {
          flipX: heroX < e.x, whiteFlash: flash, anchorY: 0.88
        });
      }
      const stepFrame = (nowS - a.moveAt < 0.14) ? (Math.floor(a.dist / 22) % 2) : 0;
      const spr = stepFrame ? 'anim_b3_step2' : 'boss_fat_stride';
      return drawSpriteCentered(ctx, spr, e.x, e.y + 10, 174 * rageScale, {
        flipX: a.flip, whiteFlash: flash, anchorY: 0.88
      });
    }

    // 2. ВСЕ РЯДОВЫЕ, ОСОБЫЕ, ЭЛИТНЫЕ ПОРОДЫ И СТРАЖИ ТАЙНИКОВ
    const spec = FOE_ANIM_SPECS[e.road4Kind];
    if (!spec) return false;

    // Ближний замах -> удар для контактных пород (Коряжник, Истукан, Орк-дубинщик), чтобы вблизи был виден замах и удар!
    if (!e.road4Custom && !(e.stun > 0)) {
      a.meleeCd -= 1 / 60;
      const dHero = Math.hypot(heroX - e.x, heroY - e.y);
      if (dHero < 48 && a.meleeCd <= 0 && a.windupUntil <= nowS && a.strikeUntil <= nowS) {
        a.windupUntil = nowS + 0.24;
        a.strikeUntil = nowS + 0.42;
        a.meleeCd = 1.05;
      }
    }

    let spr = spec.walk[0];
    let lungeX = 0, sx = 1.0, sy = 1.0;

    if (e.feedT > 0 && spec.eat) {
      spr = spec.eat;
      sy = 1 + Math.sin(nowS * 14) * 0.04;
    } else if (a.hitUntil > nowS) {
      spr = spec.hit;
      sx = 1.08; sy = 0.92;
    } else if (a.windupUntil > nowS) {
      spr = spec.windup;
      sy = 1.04;
    } else if (a.strikeUntil > nowS) {
      spr = spec.strike;
      lungeX = a.flip ? -5 : 5;
      sx = 1.05;
    } else if (nowS - a.moveAt < 0.14 && !(e.stun > 0)) {
      // СТРОГО ПО ПРОЙДЕННОМУ РАССТОЯНИЮ (Урок 1: никакого скольжения ног!)
      const idx = Math.floor(a.dist / spec.stride) % spec.walk.length;
      spr = spec.walk[idx];
    } else {
      // Стоит на месте — лёгкое дыхание покоя без перебора ногами
      sy = 1 + Math.sin(nowS * 3.4 + (e.x * 0.05)) * 0.018;
    }

    // Плавный вход arrival (0,26 с роста из тени опушки — Урок 5: не появляться из воздуха!)
    const age = nowS - a.bornAt;
    let alpha = 1.0;
    if (age < 0.26) {
      const p = age / 0.26;
      alpha = p;
      const grow = 0.72 + 0.28 * p;
      sx *= grow; sy *= grow;
    }

    const scaleMult = (e.fedScale || 1.0) * (e.cacheGuard ? 1.12 : 1.0);
    return drawSpriteCentered(ctx, spr, e.x + lungeX, e.y + 6, spec.drawH * scaleMult, {
      flipX: a.flip,
      sx, sy, alpha,
      whiteFlash: flash,
      eliteOutline: !!(spec.elite || e.elite || e.cacheGuard),
      anchorY: 0.88
    });
  }

  // 10. БОЕВАЯ СИМУЛЯЦИЯ, ТАЙНИКИ РОДА, РАЗРУШАЕМЫЕ ОБЪЕКТЫ, ВОЛНЫ С 2–3 СТОРОН И ТРИ БОССА
  function heroDamage(pct, sourceEnemy) {
    if (typeof receiveHit !== 'function' || !g || g.ended) return;
    const mult = road?.armorUntil > g.t ? 0.65 : 1.0;
    const base = typeof contactBase === 'function' ? contactBase() : 220;
    receiveHit(Math.max(8, Math.round(base * pct * mult)), false, null, sourceEnemy || null, false, false, true);
  }

  function spawnRoadFoe(kind, pos, customHp, extraOpts) {
    if (typeof spawn !== 'function' || !g) return null;
    const typeCode = (kind.startsWith('elite_') || kind.startsWith('boss_')) ? 5 : 0;
    const foe = spawn(false, false, typeCode, pos ? { position: pos, important: true, avoidHero: false } : { avoidHero: true });
    if (!foe) return null;

    const specs = {
      snag:          { hp: 130,    speed: 88,  r: 10, custom: false },
      spitter:       { hp: 210,    speed: 64,  r: 11, custom: true, cd: 1.4 + Math.random() * 0.8 },
      elite_stump:   { hp: 18500,  speed: 74,  r: 18, custom: true, elite: true, cd: 2.0 },
      idol:          { hp: 380,    speed: 96,  r: 10, custom: false },
      elite_guest:   { hp: 42000,  speed: 78,  r: 18, custom: true, elite: true, cd: 1.9 },
      orc:           { hp: 860,    speed: 100, r: 11, custom: false },
      thrower:       { hp: 680,    speed: 76,  r: 11, custom: true, cd: 1.3 + Math.random() * 0.8 },
      elite_glutton: { hp: 88000,  speed: 92,  r: 20, custom: true, elite: true, cd: 2.2 },
      boss_forest:   { hp: 70000,  speed: 0,   r: 38, custom: true, actBoss: 1 },
      boss_gargoyle: { hp: 165000, speed: 0,   r: 26, custom: true, actBoss: 2 },
      boss_fat:      { hp: 240000, speed: 88,  r: 26, custom: true, actBoss: 3 }
    };
    const sp = specs[kind] || specs.snag;
    const hp = customHp || sp.hp;
    Object.assign(foe, {
      road4Kind: kind,
      road4Custom: !!sp.custom,
      road4ActBoss: sp.actBoss || 0,
      chapterFinal: false,
      elite: !!sp.elite,
      trophies: sp.elite ? 2 : 0,
      hp: hp,
      max: hp,
      speed: sp.speed,
      r: sp.r,
      r4Cd: sp.cd || 2.0,
      road4VulnMult: 1.0
    }, extraOpts || {});
    if (pos) { foe.x = pos.x; foe.y = pos.y; delete foe.rankArrivalPending; }
    return foe;
  }

  function setCameraZoom(target) {
    if (!g) return;
    const cur = typeof battleViewZoom === 'function' ? battleViewZoom() : 1.0;
    g.viewZoom = { step: 2, at: g.t, from: cur, to: target };
  }

  // Реальный залповый выход плотной волны с 2–3 сторон при «Враги идут!» (урок автора 01.12 А-7 и 03.12!)
  function spawnMultiSideWaveBurst(land, count) {
    if (!road || !g) return;
    const sides = [0, 1, 2].map(k => (k * 2.1 + Math.random() * 0.5));
    for (let i = 0; i < count && g.enemies.length < 190; i++) {
      const baseAng = sides[i % sides.length] + (Math.random() - 0.5) * 0.55;
      const rad = 285 + (i % 4) * 26;
      const px = Math.max(115, Math.min(W_WIDTH - 115, g.x + Math.cos(baseAng) * rad));
      const py = Math.max(460, Math.min(W_HEIGHT - 110, g.y + Math.sin(baseAng) * rad));
      if (!walkClear(px, py, 14)) continue;
      if (land === 'forest') spawnRoadFoe((i % 5 === 0) ? 'spitter' : 'snag', { x: px, y: py });
      else if (land === 'court') spawnRoadFoe('idol', { x: px, y: py });
      else spawnRoadFoe((i % 4 === 0) ? 'thrower' : 'orc', { x: px, y: py });
    }
  }

  function launchActBoss(num) {
    if (!road || !g) return;
    road.clockPaused = true;
    setCameraZoom(1.18);
    if (typeof sfx === 'function') sfx('waveBig');

    if (num === 1) {
      let best = road.giants[0], bd = 1e9;
      for (const gi of road.giants) {
        const d = Math.hypot(g.x - gi.x, g.y - gi.y);
        if (d < bd) { bd = d; best = gi; }
      }
      best.awake = true;
      road.pen = { x: best.x, y: best.y, size: 840, style: 'thorn' };
      g.x = best.x - 165; g.y = best.y + 45;
      settleEntity(g, 12);

      const boss = spawnRoadFoe('boss_forest', { x: best.x, y: best.y + 15 });
      if (boss) {
        Object.assign(boss, {
          name: 'Хозяин леса', giant: best,
          breathCd: 1.0, rootsCd: 2.0, seedCd: 4.5,
          breathWindup: 0, breathMax: 2.8, slamUntil: 0
        });
        road.actBoss = boss;
      }
      if (typeof announce === 'function') announce('Хозяин леса пробудился! На Выдохе — в светлую тень за стволом!', { seconds: 4.5, priority: 10 });
    } else if (num === 2) {
      let best = road.rotundas.find(r => !r.broken) || road.rotundas[1], bd = 1e9;
      for (const rt of road.rotundas) {
        if (rt.broken) continue;
        const d = Math.hypot(g.x - rt.x, g.y - rt.y);
        if (d < bd) { bd = d; best = rt; }
      }
      road.pen = { x: best.x, y: best.y, size: 900, style: 'marble' };
      g.x = best.x - 165; g.y = best.y + 35;
      settleEntity(g, 12);

      const boss = spawnRoadFoe('boss_gargoyle', { x: best.x + 25, y: best.y + 10 });
      if (boss) {
        Object.assign(boss, {
          name: 'Горгулья', rotunda: best,
          diveState: 'hover', diveTimer: 0.9, ux: -1, uy: 0.2, diveDist: 0,
          stunT: 0, volleyCd: 1.9
        });
        road.actBoss = boss;
      }
      if (typeof announce === 'function') announce('Горгулья! Подставь колонну под полосу Пике (×2 урон)!', { seconds: 4.5, priority: 10 });
    } else if (num === 3) {
      let best = road.camps[0], bd = 1e9;
      for (const cp of road.camps) {
        const d = Math.hypot(g.x - cp.x, g.y - cp.y);
        if (d < bd) { bd = d; best = cp; }
      }
      best.cauldrons.forEach(c => { c.boiling = true; c.cd = 0; c.push = 0; });
      road.pen = { x: best.x, y: best.y, size: 900, style: 'orc' };
      g.x = best.x - 155; g.y = best.y + 115;
      settleEntity(g, 12);

      const boss = spawnRoadFoe('boss_fat', { x: best.x + 35, y: best.y + 85 });
      if (boss) {
        Object.assign(boss, {
          name: 'Толстый', camp: best,
          meal66: false, meal33: false, eatingTarget: null, eatT: 0, drinkingNow: false,
          hungryT: 0, restT: 0, jumpingHidden: false, windupUntil: 0,
          bellyCd: 3.2, throwCd: 2.0, barrageCd: 5.2
        });
        road.actBoss = boss;
      }
      if (typeof announce === 'function') announce('Вожак Толстый! Опрокинь котёл до его Обеда!', { seconds: 4.5, priority: 10 });
    }
    if (typeof follow === 'function') follow();
  }

  function showRoadGiftModal(actNum) {
    let box = document.getElementById('ch4GiftOverlay');
    if (!box) {
      box = document.createElement('div');
      box.id = 'ch4GiftOverlay';
      box.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(14,22,25,0.78);display:flex;align-items:center;justify-content:center;padding:16px;font-family:Rubik,system-ui,sans-serif;';
      document.body.appendChild(box);
    }
    road.giftModalOpen = true;

    const options = actNum === 1 ? [
      { id: 'splinter', title: 'Щепа великана', tag: 'Урон +25%', desc: 'Выстрелы Слова и атаки раскалываются об укрытия и крупных врагов острыми щепками (+25% ко всему урону героя).' },
      { id: 'wolves', title: 'Волчья верность', tag: 'Спутники', desc: 'Белая волчица и Чёрный пёс идут с Мишей через мост во Двор и на Берег до конца главы (+35% к скорости укусов).' },
      { id: 'rootStep', title: 'Корневой шаг', tag: 'Скорость', desc: 'Замедление ядовитых луж, корней и морского мелководья снижено вдвое, +15% к скорости бега.' }
    ] : [
      { id: 'stoneSkin', title: 'Каменная выдержка', tag: 'Защита -35%', desc: 'Опрокидывание котла орков или глоток из родника даёт каменный панцирь (-35% входящего урона на 6 с).' },
      { id: 'shards', title: 'Осколочный шторм', tag: 'АоЕ взрыв', desc: 'Каждые 12 убитых врагов выпускают вокруг Миши круговой залп каменных осколков по толпе.' },
      { id: 'giantBane', title: 'Гроза великанов', tag: 'Боссы +30%', desc: '+30% урона по элитным Оркам-здоровякам и финальному вожаку Толстому.' }
    ];

    box.innerHTML = `
      <div style="width:100%;max-width:360px;background:#f5eee2;color:#182529;border:2.5px solid #d5ad5a;border-radius:16px;padding:16px;box-shadow:0 18px 44px rgba(0,0,0,0.65);">
        <div style="text-align:center;font-size:12px;font-weight:700;color:#8f392c;letter-spacing:0.6px;text-transform:uppercase;">Сундук рубежа · ${actNum === 1 ? '6:00' : '12:00'}</div>
        <h3 style="margin:4px 0 6px;text-align:center;font-size:19px;color:#172721;">${actNum === 1 ? 'Дар Багрового леса' : 'Дар Стеклянного двора'}</h3>
        <div style="text-align:center;font-size:12px;color:#4f5f65;margin-bottom:12px;">Выбери одно усиление Дороги до конца боя</div>
        <div id="ch4GiftList" style="display:flex;flex-direction:column;gap:9px;"></div>
      </div>
    `;
    const listEl = box.querySelector('#ch4GiftList');
    options.forEach(opt => {
      const btn = document.createElement('button');
      btn.style.cssText = 'background:#fffbf2;border:1.5px solid #cbb793;border-radius:12px;padding:10px 12px;text-align:left;cursor:pointer;color:#182529;font-family:inherit;';
      btn.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;font-weight:700;font-size:14px;">
          <span>${opt.title}</span>
          <span style="background:#8f392c;color:#fff;font-size:10px;padding:2px 7px;border-radius:5px;">${opt.tag}</span>
        </div>
        <div style="font-size:12px;color:#415258;margin-top:4px;line-height:1.35;">${opt.desc}</div>
      `;
      btn.onclick = () => {
        road.gifts[opt.id] = true;
        if (opt.id === 'splinter' && g) g.powerLevel = (g.powerLevel || 0) + 2;
        if (opt.id === 'wolves') ensureWolfAllies();
        road.giftModalOpen = false;
        box.style.display = 'none';
        if (typeof sfx === 'function') sfx('level');
        if (typeof announce === 'function') announce('Дар получен: ' + opt.title + ' · Следуй по стрелке в Белую арку!', { seconds: 4 });
      };
      listEl.appendChild(btn);
    });
    box.style.display = 'flex';
  }

  function ensureWolfAllies() {
    if (!road || !g) return;
    road.dogEvent.rescued = true;
    if (road.allies.length === 0) {
      road.allies.push(
        { isWolf: true,  x: g.x - 44, y: g.y + 16, cd: 0.1, dist: 0, moving: false, biteT: 0, flipX: false },
        { isWolf: false, x: g.x + 44, y: g.y + 16, cd: 0.35, dist: 8, moving: false, biteT: 0, flipX: false }
      );
    }
  }

  function onIntermediateBossKilled(boss) {
    if (!road || !g) return;
    const num = boss.road4ActBoss;
    road.actBoss = null;
    road.pen = null;
    setCameraZoom(1.0);
    if (typeof sfx === 'function') sfx('arenaWall');

    if (num === 1) {
      if (boss.giant) { boss.giant.awake = false; boss.giant.defeated = true; }
      spawnMaterialParticles(boss.x, boss.y - 20, 'wood', 14);
      road.gates[0].state = 'open';
      road.stage = 1;
      g.coins = (g.coins || 0) + 120;
      showRoadGiftModal(1);
    } else if (num === 2) {
      spawnMaterialParticles(boss.x, boss.y - 20, 'stone', 14);
      road.gates[1].state = 'open';
      road.stage = 2;
      g.coins = (g.coins || 0) + 180;
      if (!road.revive2Granted) {
        road.revive2Granted = true;
        g.revivesLeft = Math.max(1, (g.revivesLeft || 0) + 1);
      }
      showRoadGiftModal(2);
    }
  }

  // ГЛАВНЫЙ ШАГ СИМУЛЯЦИИ ГЛАВЫ 4
  function stepRoad4(dt) {
    if (!g || g.chapterId !== CH_ID || g.ended) return false;
    if (!road || road._run !== g) {
      road = createWorldState();
      road._run = g;
    }
    if (road.giftModalOpen) return true;

    // 1. Часы Дороги
    if (!road.clockPaused) {
      road.clock += dt;
      if (road.stage === 0 && road.clock >= 360) { road.clock = 360; launchActBoss(1); }
      else if (road.stage === 1 && road.clock >= 720) { road.clock = 720; launchActBoss(2); }
      else if (road.stage === 2 && road.clock >= 1080) { road.clock = 1080; launchActBoss(3); }
    } else if (!road.actBoss) {
      road.overtimeAcc += dt;
      if (road.overtimeAcc >= 20) { road.overtimeAcc = 0; road.overtimeMult = Math.min(1.8, road.overtimeMult + 0.1); }
      if (road.stage === 1 && g.y < 4000) {
        road.clockPaused = false;
        if (typeof announce === 'function') announce('Стеклянный двор · В центре Фонтан, на востоке Тайник Галереи!', { seconds: 3.8 });
      } else if (road.stage === 2 && g.y < 2380) {
        road.clockPaused = false;
        if (typeof announce === 'function') announce('Берег орков · Укрытий нет! Опрокидывай кипящие котлы!', { seconds: 3.8 });
      }
    }

    // 2. Световой рубеж на +300 px в новой земле + автомагнит опыта
    for (const gt of road.gates) {
      if (gt.state === 'open' && g.y <= gt.sealY) {
        gt.state = 'sealed';
        if (typeof sfx === 'function') sfx('wardReady');
        for (let i = g.enemies.length - 1; i >= 0; i--) {
          const foe = g.enemies[i];
          if (!foe.road4ActBoss && foe.y > gt.y - 10) g.enemies.splice(i, 1);
        }
        if (Array.isArray(g.gems)) {
          for (const gem of g.gems) {
            if (gem.y > gt.y - 100) { gem.x = g.x + (Math.random() - 0.5) * 28; gem.y = g.y + (Math.random() - 0.5) * 28; }
          }
        }
        if (gt.id === 1 && road.allies.length > 0 && !road.gifts.wolves) {
          road.allies.length = 0;
          if (typeof announce === 'function') announce('Арка закрылась за спиной! Волки остались на страже моста, весь опыт притянут!', { seconds: 3.6 });
        } else if (typeof announce === 'function') {
          announce('Световой рубеж: арка закрылась за спиной, опыт притянут к Мише!', { seconds: 3.2 });
        }
      }
    }

    // 3. Поверхности (мелководье Y<680, лужи Плевунов, корни)
    let slow = false;
    if (g.y < 680) slow = true;
    for (const hz of road.hazards) {
      if (hz.kind === 'puddle' && Math.hypot(g.x - hz.x, g.y - hz.y) < hz.r) slow = true;
      if (hz.kind === 'roots' && hz.active && distSeg(g.x, g.y, hz.x1, hz.y1, hz.x2, hz.y2) < hz.w * 0.5) slow = true;
    }
    if (slow && road._prevHeroPos) {
      const factor = road.gifts.rootStep ? 0.16 : 0.33;
      g.x -= (g.x - road._prevHeroPos.x) * factor;
      g.y -= (g.y - road._prevHeroPos.y) * factor;
    }
    const heroMoveDx = road._prevHeroPos ? (g.x - road._prevHeroPos.x) : 0;
    const heroMoveDy = road._prevHeroPos ? (g.y - road._prevHeroPos.y) : 0;
    const heroMoveLen = Math.hypot(heroMoveDx, heroMoveDy);
    road._prevHeroPos = { x: g.x, y: g.y };

    // 4. Родники, Предметные улики (stories), 3 Тайника Рода со Стражами и 26 Разрушаемых объектов!
    for (const sp of road.springs) {
      if (sp.cd > 0) sp.cd -= dt;
      const inPen = road.pen && Math.abs(sp.x - road.pen.x) < road.pen.size * 0.5 && Math.abs(sp.y - road.pen.y) < road.pen.size * 0.5;
      if (!inPen && sp.cd <= 0 && g.hp < g.maxhp - 4 && Math.hypot(g.x - sp.x, g.y - sp.y) < 38) {
        const amount = Math.round(g.maxhp * 0.25);
        if (typeof heal === 'function') heal(amount, false, 'spring');
        else g.hp = Math.min(g.maxhp, g.hp + amount);
        if (typeof sfx === 'function') sfx('heal');
        if (road.gifts.stoneSkin) road.armorUntil = g.t + 6.0;
        sp.cd = 45;
      }
    }

    if (!road.actBoss) {
      for (const stStory of road.stories) {
        if (!stStory.seen && Math.hypot(g.x - stStory.x, g.y - stStory.y) < stStory.r) {
          stStory.seen = true;
          if (typeof announce === 'function') announce(stStory.text, { seconds: 4.0 });
        }
      }
    }

    stepCachesAndBreakables(dt, heroMoveLen);

    // 5. События земель и большие волны с реальным притоком врагов с 2–3 сторон (урок автора 01.12 А-7!)
    const c = road.clock;
    if (!road.eventsDone.dog && c >= 90 && road.stage === 0) {
      road.eventsDone.dog = true;
      road.dogEvent.active = true;
      if (typeof announce === 'function') announce('Слово: Чёрный пёс придавлен стволом! Удержи светлое пятно 5 с!', { seconds: 4.0 });
    }
    if (!road.dogEvent.rescued && road.stage === 0 && c >= 75) {
      if (Math.hypot(g.x - road.dogEvent.x, g.y - road.dogEvent.y) <= 95) {
        road.dogEvent.progress += dt;
        if (road.dogEvent.progress >= 5.0) {
          ensureWolfAllies();
          if (typeof sfx === 'function') sfx('wardReady');
          if (typeof announce === 'function') announce('Ствол сдвинут! Белая волчица и Чёрный пёс вступили в бой!', { seconds: 3.8 });
        }
      } else if (road.dogEvent.progress > 0) {
        road.dogEvent.progress = Math.max(0, road.dogEvent.progress - dt * 0.5);
      }
    }

    if (!road.eventsDone.bigForest && c >= 225 && road.stage === 0 && !road.actBoss) {
      road.eventsDone.bigForest = true;
      setCameraZoom(1.26);
      spawnMultiSideWaveBurst('forest', 28);
      if (typeof sfx === 'function') sfx('waveBig');
      if (typeof announce === 'function') announce('Враги идут! Большая волна Багрового леса с трёх сторон!', { seconds: 3.4 });
    }
    if (!road.eventsDone.windfall && c >= 270 && road.stage === 0) {
      road.eventsDone.windfall = true;
      let delay = 0.3;
      for (const dw of road.deadwoods) {
        if (!dw.fallen) { dw.autoAt = c + delay; delay += 0.65; }
      }
      if (typeof announce === 'function') announce('БУРЕЛОМ! Сухостои падают сами — уходи из-под теней!', { seconds: 3.8 });
    }
    if (!road.eventsDone.ball && c >= 520 && road.stage === 1) {
      road.eventsDone.ball = true;
      setCameraZoom(1.26);
      spawnMultiSideWaveBurst('court', 26);
      if (typeof sfx === 'function') sfx('waveBig');
      if (typeof announce === 'function') announce('МРАМОРНЫЙ БАЛ! Спящие Истуканы сходят с постаментов!', { seconds: 3.8 });
      road.statues.forEach((st, idx) => {
        if (st.state === 'sleep' && Math.hypot(st.x - g.x, st.y - g.y) > 220) {
          st.state = 'waking'; st.wakeT = 0.8 + (idx % 6) * 0.4;
        }
      });
    }
    if (!road.eventsDone.collapse && c >= 630 && road.stage === 1 && !road.actBoss) {
      road.eventsDone.collapse = true;
      const rot = road.rotundas[0];
      rot.broken = true;
      rot.cols.forEach(col => { col.broken = true; spawnMaterialParticles(col.x, col.y, 'stone', 8); });
      if (typeof sfx === 'function') sfx('ukhnebBoom');
      if (typeof announce === 'function') announce('Обвал западной ротонды! Встречай 12:00 у целых колонн!', { seconds: 3.8 });
    }
    if (!road.eventsDone.landing && c >= 930 && road.stage === 2) {
      road.eventsDone.landing = true;
      const gl = spawnRoadFoe('elite_glutton', { x: Math.max(580, Math.min(3020, g.x)), y: 610 }, 105000);
      if (gl && typeof sfx === 'function') sfx('elite');
      if (typeof announce === 'function') announce('Десант с лодок! Здоровяк ломится к кипящему котлу!', { seconds: 3.8 });
    }
    if (!road.eventsDone.greatHorde && c >= 980 && road.stage === 2 && !road.actBoss) {
      road.eventsDone.greatHorde = true;
      setCameraZoom(1.26);
      spawnMultiSideWaveBurst('shore', 34);
      if (typeof sfx === 'function') sfx('waveBig');
      if (typeof announce === 'function') announce('ВЕЛИКАЯ ОРДА БЕРЕГА! Стягивай орков к котлам!', { seconds: 4.0 });
    }

    // 6. Толчок на ходу 0,35 с: Сухостои и Кипящие котлы
    for (const dw of road.deadwoods) {
      if (dw.fallen) continue;
      if (dw.autoAt > 0 && c >= dw.autoAt) {
        fallDeadwood(dw, Math.atan2(g.y - dw.y, g.x - dw.x), true);
        continue;
      }
      const d = Math.hypot(dw.x - g.x, dw.y - g.y);
      if (d < 54 && heroMoveLen > 0.25) {
        const dot = ((dw.x - g.x) * heroMoveDx + (dw.y - g.y) * heroMoveDy) / ((d || 1) * heroMoveLen);
        if (dot > 0.14) {
          dw.push += dt;
          if (dw.push >= 0.35) fallDeadwood(dw, Math.atan2(dw.y - g.y, dw.x - g.x), false);
        } else dw.push = Math.max(0, dw.push - dt * 2);
      } else dw.push = Math.max(0, dw.push - dt * 2);
    }

    for (const ca of road.cauldrons) {
      if (ca.puddleT > 0) ca.puddleT -= dt;
      if (!ca.boiling) {
        ca.cd -= dt;
        if (ca.cd <= 0) ca.boiling = true;
        continue;
      }
      const d = Math.hypot(ca.x - g.x, ca.y - g.y);
      if (d < 56 && heroMoveLen > 0.25) {
        const dot = ((ca.x - g.x) * heroMoveDx + (ca.y - g.y) * heroMoveDy) / ((d || 1) * heroMoveLen);
        if (dot > 0.12) {
          ca.push += dt;
          if (ca.push >= 0.35) tipOverCauldron(ca);
        } else ca.push = Math.max(0, ca.push - dt * 2);
      } else ca.push = Math.max(0, ca.push - dt * 2);
    }

    for (const st of road.statues) {
      if (st.state === 'waking') {
        st.wakeT -= dt;
        if (st.wakeT <= 0) {
          st.state = 'awake';
          spawnMaterialParticles(st.x, st.y - 20, 'stone', 6);
          spawnRoadFoe('idol', { x: st.x, y: st.y }, 460);
        }
      }
    }

    // 7. Спавн орды, союзники, ИИ врагов/боссов, телеграфы и физика трупов/частиц
    stepSpawning(dt);
    stepAllies(dt);
    stepCustomEnemiesAndBoss(dt);
    stepHazardsAndAirDrops(dt);
    stepCorpsesAndParticles(dt);

    if (road.gifts.shards) {
      const kNow = g.kills || 0;
      if (road._lastKills === undefined) road._lastKills = kNow;
      if (kNow - road._lastKills >= 12) {
        road._lastKills = kNow;
        spawnMaterialParticles(g.x, g.y - 10, 'stone', 8);
        for (const foe of g.enemies) {
          if (foe.hp > 0 && Math.hypot(foe.x - g.x, foe.y - g.y) < 185) {
            if (typeof hurt === 'function') hurt(foe, 95, 'bolt');
          }
        }
      }
    }

    g.road4Clock = road.clock;
    g.progressTime = road.clock;
    updateRoadHud();
    return true;
  }

  function stepCachesAndBreakables(dt, heroMoveLen) {
    // 1. Тайники Рода со Стражами
    for (const ca of road.caches) {
      if (ca.state === 'opened') continue;
      const d = Math.hypot(g.x - ca.x, g.y - ca.y);
      if (ca.state === 'idle' && d < 320 && !road.actBoss) {
        ca.state = 'guarded';
        const guardHp = ca.land === 0 ? 11500 : (ca.land === 1 ? 26000 : 54000);
        ca.guard = spawnRoadFoe(ca.guardKind, { x: ca.x + 68, y: ca.y + 42 }, guardHp, { cacheGuard: true });
        if (typeof sfx === 'function') sfx('elite');
        if (typeof announce === 'function') announce('Тайник Рода закрыт! Сначала победи ' + ca.guardTitle + '!', { seconds: 3.4 });
      } else if (ca.state === 'guarded') {
        if (!ca.guard || ca.guard.hp <= 0 || !g.enemies.includes(ca.guard)) {
          ca.state = 'unlocked';
          if (typeof sfx === 'function') sfx('wardReady');
          if (typeof announce === 'function') announce('Страж повержен! Тайник Рода открыт — забери награду!', { seconds: 3.4 });
        }
      } else if (ca.state === 'unlocked' && d < 54) {
        ca.state = 'opened';
        spawnMaterialParticles(ca.x, ca.y - 12, 'wood', 8);
        g.coins = (g.coins || 0) + 95;
        if (Array.isArray(g.gems)) {
          g.gems.push({ x: g.x, y: g.y, v: Math.max(90, g.need || 120), largeXp: true });
        }
        if (typeof sfx === 'function') sfx('level');
        if (typeof announce === 'function') announce('Тайник Рода открыт: новое умение и +95 золота!', { seconds: 3.4 });
      }
    }

    // 2. Разрушаемые объекты (тележки с бочками и мраморные скамьи с вазонами)
    const bullets = Array.isArray(g.bullets) ? g.bullets : [];
    const clawActive = (g.claw > 0) && ((g.t * 1.4) % 1 < 0.16);

    for (const br of road.breakables) {
      if (br.broken) continue;
      if (br.hitT > 0) br.hitT -= dt;

      let struck = false;
      for (let i = bullets.length - 1; i >= 0; i--) {
        const b = bullets[i];
        if (b && Math.hypot(b.x - br.x, b.y - br.y) < br.r + 10) {
          struck = true;
          bullets.splice(i, 1);
          break;
        }
      }
      if (!struck && clawActive && Math.hypot(g.x - br.x, g.y - br.y) < 92) struck = true;
      if (!struck && heroMoveLen > 1.8 && Math.hypot(g.x - br.x, g.y - br.y) < br.r + 14) struck = true;

      if (struck && br.hitT <= 0) {
        br.hp -= 1;
        br.hitT = 0.16;
        spawnMaterialParticles(br.x, br.y - 14, br.mat, br.hp <= 0 ? 11 : 4);
        if (br.hp <= 0) {
          br.broken = true;
          if (typeof sfx === 'function') sfx('hit');
          const roll = Math.random();
          if (roll < 0.16) {
            const amt = Math.round(g.maxhp * 0.12);
            if (typeof heal === 'function') heal(amt, false, 'breakable');
            else g.hp = Math.min(g.maxhp, g.hp + amt);
          } else if (roll < 0.42) {
            g.coins = (g.coins || 0) + 25;
            if (Array.isArray(g.gems)) g.gems.push({ x: br.x, y: br.y, v: 12, largeXp: true });
          } else if (Array.isArray(g.gems)) {
            g.gems.push({ x: br.x, y: br.y, v: 4 });
          }
        }
      }
    }
  }

  function stepCorpsesAndParticles(dt) {
    for (let i = road.corpses.length - 1; i >= 0; i--) {
      const cp = road.corpses[i];
      cp.age += dt;
      if (cp.age < 0.18) {
        cp.x += cp.vx * dt;
        cp.y += cp.vy * dt;
        cp.vx *= 0.85;
        cp.vy *= 0.85;
      }
      if (cp.age >= 0.88) road.corpses.splice(i, 1);
    }
    for (let i = road.particles.length - 1; i >= 0; i--) {
      const pt = road.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) { road.particles.splice(i, 1); continue; }
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.z += pt.vz * dt;
      pt.vz -= 290 * dt;
      if (pt.z < 0) { pt.z = 0; pt.vz = Math.abs(pt.vz) * 0.35; pt.vx *= 0.65; pt.vy *= 0.65; }
      pt.rot += pt.vrot * dt;
    }
  }

  function fallDeadwood(dw, angle, hurtsHero) {
    dw.fallen = true;
    dw.fallAngle = angle;
    spawnMaterialParticles(dw.x, dw.y - 16, 'wood', 8);
    const x2 = dw.x + Math.cos(angle) * 235, y2 = dw.y + Math.sin(angle) * 235;
    road.hazards.push({
      kind: 'fall_shadow', x1: dw.x, y1: dw.y, x2, y2, w: 68,
      windup: hurtsHero ? 1.0 : 0.25, hurtsHero
    });
  }

  function tipOverCauldron(ca) {
    ca.boiling = false; ca.cd = 75; ca.push = 0; ca.puddleT = 4.2;
    spawnMaterialParticles(ca.x, ca.y - 10, 'orc', 9);
    if (typeof sfx === 'function') sfx('ukhnebBoom');
    if (road.gifts.stoneSkin && g) road.armorUntil = g.t + 6.0;

    for (const foe of g.enemies) {
      if (foe.hp <= 0 || foe.road4ActBoss) continue;
      const d = Math.hypot(foe.x - ca.x, foe.y - ca.y);
      if (d < 140 && typeof hurt === 'function') hurt(foe, 140, 'bolt');
      if ((foe.road4Kind === 'orc' || foe.road4Kind === 'thrower') && d < 295) {
        foe.road4Custom = true;
        foe.feedT = 4.0;
        foe.feedX = ca.x + 14 + (Math.random() - 0.5) * 48;
        foe.feedY = ca.y + 20 + (Math.random() - 0.5) * 34;
      }
      if (foe.road4Kind === 'elite_glutton' && d < 260) {
        foe.stun = 2.5;
        foe.road4VulnMult = 1.3;
      }
    }
  }

  function stepSpawning(dt) {
    const c = road.clock;
    const capBase = road.actBoss ? 26
      : (c < 45 ? 36 : c < 225 ? 64 : c < 360 ? 105 : c < 520 ? 74 : c < 720 ? 115 : c < 980 ? 105 : 160);
    const cap = Math.min(195, Math.round(capBase * road.overtimeMult));

    // Выход плановых элит
    if (c >= 150 && !road.elitesDone.stump && road.stage === 0) {
      road.elitesDone.stump = true;
      spawnRoadFoe('elite_stump', { x: Math.max(220, Math.min(3380, g.x + 210)), y: Math.max(4500, g.y - 250) });
      if (typeof sfx === 'function') sfx('elite');
      if (typeof announce === 'function') announce('Элита: Старый Пень · Стволы режут его корни!', { seconds: 3.5 });
    }
    if (c >= 460 && !road.elitesDone.guest && road.stage === 1) {
      road.elitesDone.guest = true;
      spawnRoadFoe('elite_guest', { x: Math.max(220, Math.min(3380, g.x - 210)), y: Math.max(2600, g.y - 250) });
      if (typeof sfx === 'function') sfx('elite');
      if (typeof announce === 'function') announce('Элита: Каменный Гость · Уходи с линии его трости!', { seconds: 3.5 });
    }
    if (c >= 810 && !road.elitesDone.glutton && road.stage === 2) {
      road.elitesDone.glutton = true;
      spawnRoadFoe('elite_glutton', { x: Math.max(240, Math.min(3360, g.x + 200)), y: Math.max(700, g.y - 260) });
      if (typeof sfx === 'function') sfx('elite');
      if (typeof announce === 'function') announce('Элита: Орк-здоровяк ищет кипящий котёл!', { seconds: 3.5 });
    }

    if (g.enemies.length >= cap) return;
    road.spawnAcc -= dt;
    if (road.spawnAcc > 0) return;
    road.spawnAcc = road.actBoss ? 0.45 : (c >= 980 ? 0.11 : 0.18);

    const land = g.y > 4200 ? 'forest' : (g.y > 2450 ? 'court' : 'shore');
    const batch = g.enemies.length < 20 ? 5 : (c >= 980 ? 4 : 3);

    // Спавним за границей обзора с 2–3 разных сторон (не стеной с одной и не в центре экрана!)
    for (let i = 0; i < batch && g.enemies.length < cap; i++) {
      const ang = ((i * 2.09) + Math.random() * 1.1 + c * 0.17) % (Math.PI * 2);
      const rad = road.pen ? (road.pen.size * 0.43) : (295 + Math.random() * 115);
      const cx = road.pen ? road.pen.x : g.x;
      const cy = road.pen ? road.pen.y : g.y;
      const px = Math.max(115, Math.min(W_WIDTH - 115, cx + Math.cos(ang) * rad));
      const py = Math.max(460, Math.min(W_HEIGHT - 110, cy + Math.sin(ang) * rad));
      if (!walkClear(px, py, 14)) continue;

      if (land === 'forest') {
        const spitter = (!road.actBoss && c >= 40 && Math.random() < 0.23);
        const scale = 1 + Math.min(1.0, c / 360) * 0.85;
        spawnRoadFoe(spitter ? 'spitter' : 'snag', { x: px, y: py }, Math.round((spitter ? 190 : 115) * scale));
      } else if (land === 'court') {
        if (!road.actBoss && c >= 395 && Math.random() < 0.17) {
          spawnFlockHazard(px, py);
        } else {
          const scale = 1 + Math.min(1.0, Math.max(0, c - 360) / 360) * 0.8;
          spawnRoadFoe('idol', { x: px, y: py }, Math.round(330 * scale));
        }
      } else {
        const thrower = (!road.actBoss && Math.random() < 0.25);
        const scale = 1 + Math.min(1.0, Math.max(0, c - 720) / 360) * 0.85;
        spawnRoadFoe(thrower ? 'thrower' : 'orc', { x: px, y: py }, Math.round((thrower ? 600 : 780) * scale));
      }
    }
  }

  function spawnFlockHazard(sx, sy) {
    const dx = g.x - sx, dy = g.y - sy;
    const d = Math.hypot(dx, dy) || 1;
    const ux = dx / d, uy = dy / d;
    const ray = raycastCover(sx, sy, ux, uy, 640);
    road.hazards.push({
      kind: 'flock', x1: sx, y1: sy, ux, uy, len: ray.len, hitObj: ray.hit,
      w: 68, windup: 0.85, active: false, dist: 0
    });
  }

  function stepAllies(dt) {
    if (!road.allies.length) return;
    const rate = road.gifts.wolves ? 1.35 : 1.0;
    road.allies.forEach((al, idx) => {
      if (al.biteT > 0) al.biteT -= dt;
      let best = null, bd = 245;
      for (const foe of g.enemies) {
        if (foe.hp <= 0) continue;
        const d = Math.hypot(foe.x - g.x, foe.y - g.y);
        if (d < bd) { bd = d; best = foe; }
      }
      const gx = best ? best.x : (g.x + (idx === 0 ? -46 : 46));
      const gy = best ? best.y : (g.y + 24);
      const dx = gx - al.x, dy = gy - al.y;
      const d = Math.hypot(dx, dy) || 1;
      if (Math.abs(dx) > 4) al.flipX = dx < 0;
      if (d > 18) {
        const step = Math.min(d - 14, 265 * dt);
        al.x += (dx / d) * step;
        al.y += (dy / d) * step;
        al.dist = (al.dist || 0) + step;
        al.moving = true;
      } else {
        al.moving = false;
      }
      al.cd -= dt * rate;
      if (best && d < 42 && al.cd <= 0) {
        al.cd = 0.52;
        al.biteT = 0.22;
        if (typeof hurt === 'function') hurt(best, 55, 'claw');
      }
    });
  }

  function stepCustomEnemiesAndBoss(dt) {
    const nowS = performance.now() * 0.001;

    for (const foe of g.enemies) {
      if (foe && !foe.road4Kind) {
        foe.road4Kind = g.y > 4200 ? 'snag' : (g.y > 2450 ? 'idol' : 'orc');
      }
    }

    if (road.actBoss && road.actBoss.hp <= 0) {
      if (road.actBoss.road4ActBoss < 3) {
        onIntermediateBossKilled(road.actBoss);
      } else {
        const finalB = road.actBoss;
        road.actBoss = null;
        road.pen = null;
        finalB.chapterFinal = true;
        spawnMaterialParticles(finalB.x, finalB.y - 20, 'orc', 16);
        if (typeof finishBoss === 'function') finishBoss(finalB);
        else if (typeof finish === 'function') finish(true);
        return;
      }
    }

    for (let i = 0; i < g.enemies.length; i++) {
      const e = g.enemies[i];
      if (e.hp <= 0 || !e.road4Custom) continue;

      const anim = ensureAnimTracker(e, nowS, g.x);

      if (e.road4VulnMult > 1 && (!e.stun || e.stun <= 0) && (!e.stunT || e.stunT <= 0) && (!e.hungryT || e.hungryT <= 0)) {
        e.road4VulnMult = 1.0;
      }
      if (road.gifts.giantBane && (e.elite || e.road4ActBoss === 3)) {
        e.road4VulnMult = Math.max(e.road4VulnMult || 1, 1.30);
      }

      if (e.feedT > 0) {
        e.feedT -= dt;
        const dx = e.feedX - e.x, dy = e.feedY - e.y;
        const d = Math.hypot(dx, dy) || 1;
        if (d > 8) slideMove(e, (dx / d) * e.speed * 1.2 * dt, (dy / d) * e.speed * 1.2 * dt, e.r);
        if (e.feedT <= 0 && e.road4Kind === 'orc') e.road4Custom = false;
        continue;
      }

      if (e.stun > 0) { e.stun -= dt; continue; }

      const dx = g.x - e.x, dy = g.y - e.y;
      const dist = Math.hypot(dx, dy) || 1;
      const ux = dx / dist, uy = dy / dist;

      // Плевун (с явным кадром раздутого мешка windup -> выплеск strike, стреляет и по стоящему игроку!)
      if (e.road4Kind === 'spitter') {
        if (anim.windupUntil <= nowS && dist > 275) slideMove(e, ux * e.speed * dt, uy * e.speed * dt, e.r);
        e.r4Cd -= dt;
        if (e.r4Cd <= 0 && dist < 375) {
          e.r4Cd = 3.0;
          anim.windupUntil = nowS + 0.65;
          anim.strikeUntil = nowS + 0.92;
          const ray = raycastCover(e.x, e.y, ux, uy, 355);
          road.hazards.push({ kind: 'smear', x1: e.x, y1: e.y, ux, uy, len: ray.len, windup: 0.72, maxW: 0.72, foe: e });
        }
      }
      // Орк-метатель (с явным замахом камнем над головой windup 0,48 с -> бросок булыжника strike!)
      else if (e.road4Kind === 'thrower') {
        if (e.pendingThrow) {
          e.pendingThrow.t -= dt;
          if (e.pendingThrow.t <= 0) {
            const pt = e.pendingThrow;
            e.pendingThrow = null;
            anim.strikeUntil = nowS + 0.24;
            road.airDrops.push({
              sprite: 'proj_boulder', drawH: 34, spin: 5.5, arcH: 115,
              sx: e.x, sy: e.y - 22, tx: pt.tx, ty: pt.ty, r: 42, t: 0.90, maxT: 0.90, pct: 0.10, foe: e
            });
          }
          continue;
        }
        if (dist > 295) slideMove(e, ux * e.speed * dt, uy * e.speed * dt, e.r);
        e.r4Cd -= dt;
        if (e.r4Cd <= 0 && dist < 385) {
          e.r4Cd = 2.9;
          anim.windupUntil = nowS + 0.48;
          e.pendingThrow = { t: 0.46, tx: g.x, ty: g.y };
        }
      }
      // Элиты Леса и Двора (двуручный замах кулаками/тростью -> удар трещиной!)
      else if (e.road4Kind === 'elite_stump' || e.road4Kind === 'elite_guest') {
        if (anim.windupUntil <= nowS) slideMove(e, ux * e.speed * dt, uy * e.speed * dt, e.r);
        if (dist < e.r + 14) heroDamage(0.11, e);
        e.r4Cd -= dt;
        const maxRange = e.road4Kind === 'elite_guest' ? 430 : 320;
        if (e.r4Cd <= 0 && dist < maxRange) {
          e.r4Cd = 3.8;
          anim.windupUntil = nowS + 0.72;
          anim.strikeUntil = nowS + 0.98;
          const ray = raycastCover(e.x, e.y, ux, uy, maxRange);
          road.hazards.push({ kind: 'crack', x1: e.x, y1: e.y, ux, uy, len: ray.len, w: 46, windup: 0.82, foe: e });
        }
      }
      // Элита Берега: Орк-здоровяк с чугунным черпаком
      else if (e.road4Kind === 'elite_glutton') {
        let targetBoil = null, bd = 680;
        if (!e.cacheGuard) {
          for (const ca of road.cauldrons) {
            if (!ca.boiling) continue;
            const d = Math.hypot(ca.x - e.x, ca.y - e.y);
            if (d < bd) { bd = d; targetBoil = ca; }
          }
        }
        if (targetBoil) {
          const bx = targetBoil.x - e.x, by = targetBoil.y - e.y;
          const d = Math.hypot(bx, by) || 1;
          slideMove(e, (bx / d) * 106 * dt, (by / d) * 106 * dt, e.r);
          if (d < 42) {
            targetBoil.boiling = false; targetBoil.cd = 75;
            e.hp = Math.min(e.max * 1.25, e.hp + e.max * 0.25);
            e.fedScale = 1.16;
            if (typeof announce === 'function') announce('Здоровяк выпил кипящий котёл (+25% HP)! Опрокидывай котлы первым!', { seconds: 3.0 });
          }
        } else {
          if (anim.windupUntil <= nowS) slideMove(e, ux * e.speed * dt, uy * e.speed * dt, e.r);
          if (dist < e.r + 14) heroDamage(0.12, e);
          e.r4Cd -= dt;
          if (e.r4Cd <= 0 && dist < 345) {
            e.r4Cd = 3.5;
            anim.windupUntil = nowS + 0.55;
            anim.strikeUntil = nowS + 0.82;
            road.airDrops.push({
              sprite: 'proj_boulder', drawH: 46, spin: 4.0, arcH: 130,
              sx: e.x, sy: e.y - 24, tx: g.x, ty: g.y, r: 58, t: 0.95, maxT: 0.95, pct: 0.13, foe: e
            });
          }
        }
      } else if (e.road4ActBoss === 1) {
        stepBossForest(e, dt, nowS);
      } else if (e.road4ActBoss === 2) {
        stepBossGargoyle(e, dt);
      } else if (e.road4ActBoss === 3) {
        stepBossFat(e, dt, nowS);
      }
    }
  }

  function stepBossForest(b, dt, nowS) {
    const phase2 = b.hp <= b.max * 0.5;
    if (Math.hypot(g.x - b.x, g.y - b.y) < b.r + 14) heroDamage(0.14, b);

    if (b.breathWindup > 0) {
      b.breathWindup -= dt;
      if (b.breathWindup <= 0) {
        let safe = false;
        for (const tr of b.giant.retinue) {
          const vx = tr.x - b.x, vy = tr.y - b.y;
          const len = Math.hypot(vx, vy) || 1;
          const ux = vx / len, uy = vy / len;
          const hx = g.x - tr.x, hy = g.y - tr.y;
          const along = hx * ux + hy * uy;
          const perp = Math.abs(hx * (-uy) + hy * ux);
          if (along >= -8 && along <= 165 && perp <= 52) { safe = true; break; }
        }
        b.slamUntil = nowS + 0.36;
        road.hazards.push({ kind: 'pollen_wave', x: b.x, y: b.y, t: 0.45 });
        if (typeof sfx === 'function') sfx('bossVolley');
        if (!safe) heroDamage(0.38, b);
      }
    } else {
      b.breathCd -= dt;
      if (b.breathCd <= 0) {
        b.breathMax = phase2 ? 2.4 : 2.8;
        b.breathWindup = b.breathMax;
        b.breathCd = phase2 ? 8.5 : 10.5;
      }
    }

    b.rootsCd -= dt;
    if (b.rootsCd <= 0) {
      b.rootsCd = 6.5;
      b.slamUntil = nowS + 0.40;
      const baseA = Math.random() * Math.PI * 2;
      [0, 1.88, 4.12].forEach(off => {
        const a = baseA + off;
        road.hazards.push({
          kind: 'roots', x1: b.x, y1: b.y,
          x2: b.x + Math.cos(a) * 400, y2: b.y + Math.sin(a) * 400,
          w: 36, windup: 0.9, active: false, t: 4.0, foe: b
        });
      });
    }

    b.seedCd -= dt;
    if (b.seedCd <= 0) {
      b.seedCd = 8.8;
      const cnt = phase2 ? 8 : 5;
      for (let k = 0; k < cnt; k++) {
        road.airDrops.push({
          sprite: 'proj_seed', drawH: 38, spin: 6.0, arcH: 140,
          sx: b.x, sy: b.y - 40,
          tx: b.x + (Math.random() - 0.5) * 620,
          ty: b.y + (Math.random() - 0.5) * 620,
          r: 38, t: 1.05, maxT: 1.05, pct: 0.11, spawnKind: 'snag', foe: b
        });
      }
    }
  }

  function stepBossGargoyle(b, dt) {
    const phase2 = b.hp <= b.max * 0.5;
    if (b.stunT > 0) {
      b.stunT -= dt;
      b.road4VulnMult = 2.0;
      if (b.stunT <= 0) b.road4VulnMult = 1.0;
      return;
    }

    if (b.diveState === 'hover') {
      b.diveTimer -= dt;
      b.volleyCd -= dt;
      if (b.volleyCd <= 0) {
        b.volleyCd = phase2 ? 2.3 : 3.1;
        if (typeof sfx === 'function') sfx('bossVolley');
        const base = Math.atan2(g.y - b.y, g.x - b.x);
        for (let k = -2; k <= 2; k++) {
          const a = base + k * 0.23;
          road.hazards.push({
            kind: 'feather_shot', x: b.x, y: b.y, vx: Math.cos(a) * 270, vy: Math.sin(a) * 270, t: 2.5, foe: b
          });
        }
      }
      if (b.diveTimer <= 0 && road.pen) {
        const leftSide = g.x > road.pen.x;
        b.x = road.pen.x + (leftSide ? -195 : 195);
        b.y = Math.max(road.pen.y - 140, Math.min(road.pen.y + 140, g.y + (Math.random() - 0.5) * 90));
        b.diveState = 'aim';
        b.diveTimer = 1.5;
      }
    } else if (b.diveState === 'aim') {
      b.diveTimer -= dt;
      if (b.diveTimer > 0.7) {
        const dx = g.x - b.x, dy = g.y - b.y;
        const d = Math.hypot(dx, dy) || 1;
        b.ux = dx / d; b.uy = dy / d;
      }
      if (b.diveTimer <= 0) {
        b.diveState = 'dive';
        b.diveDist = 0;
      }
    } else if (b.diveState === 'dive') {
      const step = 760 * dt;
      b.x += b.ux * step;
      b.y += b.uy * step;
      b.diveDist += step;

      for (const col of b.rotunda.cols) {
        if (!col.broken && Math.hypot(b.x - col.x, b.y - col.y) < b.r + col.r + 18) {
          col.broken = true;
          spawnMaterialParticles(col.x, col.y - 20, 'stone', 12);
          b.stunT = 3.2;
          b.road4VulnMult = 2.0;
          b.diveState = 'hover';
          b.diveTimer = 2.2;
          if (typeof sfx === 'function') sfx('ukhnebBoom');
          if (typeof announce === 'function') announce('Колонна разбита! Горгулья сбита на пол (3,2 с) — УРОН ×2!', { seconds: 3.2 });
          return;
        }
      }
      if (Math.hypot(b.x - g.x, b.y - g.y) < 105) heroDamage(0.28, b);

      const half = (road.pen?.size || 900) * 0.45;
      if (b.diveDist > 760 || Math.abs(b.x - road.pen.x) > half || Math.abs(b.y - road.pen.y) > half) {
        b.diveState = 'hover';
        b.diveTimer = phase2 ? 1.6 : 2.4;
      }
    }
  }

  function stepBossFat(b, dt, nowS) {
    if (b.jumpingHidden) return;
    if (b.restT > 0) { b.restT -= dt; return; }
    if (b.hungryT > 0) {
      b.hungryT -= dt;
      b.road4VulnMult = Math.max(road.gifts.giantBane ? 1.30 : 1.0, 1.15);
    }

    const phase2 = b.hp <= b.max * 0.5;
    const pace = b.hungryT > 0 ? 1.28 : 1.0;

    if (!b.meal66 && b.hp <= b.max * 0.66) { b.meal66 = true; beginFatMeal(b); }
    else if (!b.meal33 && b.hp <= b.max * 0.33) { b.meal33 = true; beginFatMeal(b); }

    if (b.eatingTarget) {
      const ca = b.eatingTarget;
      if (!ca.boiling) {
        b.eatingTarget = null;
        b.drinkingNow = false;
        b.hungryT = 10.0;
        if (typeof announce === 'function') announce('Котёл опрокинут! Толстый остался без Обеда — ярость «Голодный» (10 с)!', { seconds: 3.8 });
      } else {
        const dx = ca.x - b.x, dy = ca.y - b.y;
        const d = Math.hypot(dx, dy) || 1;
        if (d > 34) {
          b.drinkingNow = false;
          slideMove(b, (dx / d) * 125 * dt, (dy / d) * 125 * dt, b.r);
        } else {
          b.drinkingNow = true;
          b.eatT -= dt;
          if (b.eatT <= 0) {
            ca.boiling = false; ca.cd = 75;
            b.eatingTarget = null;
            b.drinkingNow = false;
            b.hp = Math.min(b.max, b.hp + Math.round(b.max * 0.12));
            if (typeof sfx === 'function') sfx('heal');
            if (typeof announce === 'function') announce('Толстый выпил котёл (+12% HP)! Сбивай котлы до Обеда!', { seconds: 3.5 });
          }
        }
        return;
      }
    }

    const dx = g.x - b.x, dy = g.y - b.y;
    const dist = Math.hypot(dx, dy) || 1;
    if (b.windupUntil <= nowS) {
      slideMove(b, (dx / dist) * b.speed * pace * dt, (dy / dist) * b.speed * pace * dt, b.r);
    }
    if (dist < b.r + 14) heroDamage(0.15, b);

    // Плюх пузом -> одышка на колене anim_b3_rest на 2,0 с!
    b.bellyCd -= dt * pace;
    if (b.bellyCd <= 0) {
      b.bellyCd = 8.2;
      const tx = g.x, ty = g.y;
      b.jumpingHidden = true;
      road.airDrops.push({
        sprite: 'boss_fat_jump', drawH: 182, spin: 0, arcH: 165,
        sx: b.x, sy: b.y, tx, ty, r: 138, t: 1.15, maxT: 1.15, pct: 0.26, foe: b,
        onLand: () => {
          b.x = tx; b.y = ty; b.jumpingHidden = false; b.restT = 2.0;
          spawnMaterialParticles(tx, ty, 'orc', 10);
          if (typeof sfx === 'function') sfx('ukhnebBoom');
        }
      });
      return;
    }

    // Замах топором anim_b3_windup и бросок орка навесом
    b.throwCd -= dt * pace;
    if (b.throwCd <= 0) {
      b.throwCd = 5.2;
      b.windupUntil = nowS + 0.42;
      road.airDrops.push({
        sprite: 'foe_orc_b', drawH: 70, spin: 5.0, arcH: 135,
        sx: b.x, sy: b.y - 24, tx: g.x, ty: g.y, r: 68, t: 0.95, maxT: 0.95, pct: 0.16, spawnKind: 'orc', foe: b
      });
    }

    // «Толстый, бей!» — залп булыжников с десантных лодок
    b.barrageCd -= dt * pace;
    if (b.barrageCd <= 0) {
      b.barrageCd = phase2 ? 6.8 : 8.8;
      b.windupUntil = nowS + 0.36;
      const cnt = phase2 ? 8 : 6;
      for (let k = 0; k < cnt; k++) {
        road.airDrops.push({
          sprite: 'proj_boulder', drawH: 38, spin: 5.2, arcH: 150,
          sx: g.x + (Math.random() - 0.5) * 300, sy: Math.max(440, g.y - 420),
          tx: g.x + (Math.random() - 0.5) * 360, ty: g.y + (Math.random() - 0.5) * 360,
          r: 44, t: 0.95 + k * 0.14, maxT: 1.2, pct: 0.11, foe: b
        });
      }
    }
  }

  function beginFatMeal(b) {
    const boil = b.camp.cauldrons.find(c => c.boiling);
    if (boil) {
      b.eatingTarget = boil; b.eatT = 2.4;
      if (typeof announce === 'function') announce('Толстый бежит к котлу на Обед! Опрокинь котёл первым!', { seconds: 3.2 });
    } else {
      b.hungryT = 10.0;
      if (typeof announce === 'function') announce('Котлы пусты! Толстый без Обеда — ярость «Голодный» (10 с)!', { seconds: 3.6 });
    }
  }

  function stepHazardsAndAirDrops(dt) {
    for (let i = road.hazards.length - 1; i >= 0; i--) {
      const hz = road.hazards[i];
      if (hz.kind === 'smear') {
        hz.windup -= dt;
        if (hz.windup <= 0) {
          if (distSeg(g.x, g.y, hz.x1, hz.y1, hz.x1 + hz.ux * hz.len, hz.y1 + hz.uy * hz.len) < 22) {
            heroDamage(0.09, hz.foe);
          }
          road.hazards.push({ kind: 'puddle', x: hz.x1 + hz.ux * hz.len, y: hz.y1 + hz.uy * hz.len, r: 44, t: 4.0, tick: 0.5 });
          road.hazards.splice(i, 1);
        }
      } else if (hz.kind === 'puddle') {
        hz.t -= dt; hz.tick -= dt;
        if (hz.tick <= 0) {
          hz.tick = 0.65;
          if (Math.hypot(g.x - hz.x, g.y - hz.y) < hz.r) heroDamage(0.035, null);
        }
        if (hz.t <= 0) road.hazards.splice(i, 1);
      } else if (hz.kind === 'crack') {
        hz.windup -= dt;
        if (hz.windup <= 0) {
          if (distSeg(g.x, g.y, hz.x1, hz.y1, hz.x1 + hz.ux * hz.len, hz.y1 + hz.uy * hz.len) < hz.w * 0.5 + 10) {
            heroDamage(0.12, hz.foe);
          }
          road.hazards.splice(i, 1);
        }
      } else if (hz.kind === 'roots') {
        if (!hz.active) {
          hz.windup -= dt;
          if (hz.windup <= 0) hz.active = true;
        } else {
          hz.t -= dt;
          if (distSeg(g.x, g.y, hz.x1, hz.y1, hz.x2, hz.y2) < hz.w * 0.5 + 8) heroDamage(0.08, hz.foe);
          if (hz.t <= 0) road.hazards.splice(i, 1);
        }
      } else if (hz.kind === 'fall_shadow') {
        hz.windup -= dt;
        if (hz.windup <= 0) {
          for (const foe of g.enemies) {
            if (foe.hp > 0 && !foe.road4ActBoss && distSeg(foe.x, foe.y, hz.x1, hz.y1, hz.x2, hz.y2) < hz.w * 0.5 + foe.r) {
              if (typeof hurt === 'function') hurt(foe, 260, 'bolt');
              foe.stun = 1.5;
            }
          }
          if (hz.hurtsHero && distSeg(g.x, g.y, hz.x1, hz.y1, hz.x2, hz.y2) < hz.w * 0.5 + 10) heroDamage(0.13, null);
          if (typeof sfx === 'function') sfx('ukhnebBoom');
          road.hazards.splice(i, 1);
        }
      } else if (hz.kind === 'flock') {
        if (!hz.active) {
          hz.windup -= dt;
          if (hz.windup <= 0) hz.active = true;
        } else {
          hz.dist += 350 * dt;
          const fx = hz.x1 + hz.ux * hz.dist, fy = hz.y1 + hz.uy * hz.dist;
          if (Math.hypot(fx - g.x, fy - g.y) < 38) heroDamage(0.09, null);
          if (hz.dist >= hz.len) {
            if (hz.hitObj && hz.hitObj.kind === 'column') {
              spawnMaterialParticles(fx, fy - 12, 'stone', 9);
              if (Array.isArray(g.gems)) g.gems.push({ x: fx, y: fy, v: 18, largeXp: true });
            }
            road.hazards.splice(i, 1);
          }
        }
      } else if (hz.kind === 'feather_shot') {
        hz.x += hz.vx * dt; hz.y += hz.vy * dt; hz.t -= dt;
        if (hz.t <= 0 || highCoverAt(hz.x, hz.y, 5)) {
          road.hazards.splice(i, 1); continue;
        }
        if (Math.hypot(hz.x - g.x, hz.y - g.y) < 18) {
          heroDamage(0.11, hz.foe);
          road.hazards.splice(i, 1);
        }
      } else {
        hz.t -= dt;
        if (hz.t <= 0) road.hazards.splice(i, 1);
      }
    }

    for (let i = road.airDrops.length - 1; i >= 0; i--) {
      const ad = road.airDrops[i];
      ad.t -= dt;
      if (ad.t <= 0) {
        if (Math.hypot(g.x - ad.tx, g.y - ad.ty) < ad.r + 8) heroDamage(ad.pct || 0.11, ad.foe);
        if (ad.spawnKind && g.enemies.length < 185 && walkClear(ad.tx, ad.ty, 12)) {
          spawnRoadFoe(ad.spawnKind, { x: ad.tx, y: ad.ty });
        }
        if (ad.onLand) ad.onLand();
        road.airDrops.splice(i, 1);
      }
    }
  }

  // 11. ЧИСТЫЙ БОЕВОЙ HUD И МЕНЮ СЦЕН ДЛЯ АВТОРА
  function ensureCleanCh4Css() {
    if (document.getElementById('ch4CleanHudStyle')) return;
    const st = document.createElement('style');
    st.id = 'ch4CleanHudStyle';
    st.textContent = `
      body[data-ch4="1"] #chapterObjective,
      body[data-ch4="1"] #encounter,
      body[data-ch4="1"] #heirloomHUD,
      body[data-ch4="1"] #hud2GoalCue,
      body[data-ch4="1"] #hud2BossWarning {
        display: none !important;
      }
      body[data-ch4="1"] #pchudWord {
        margin-top: 26px !important;
      }
      #chapterChest[data-chapter="moscow-4"] {
        gap: 4px !important;
        padding-inline: 5px !important;
      }
      #chapterChest[data-chapter="moscow-4"] > .chest-art {
        width: 34px !important;
        height: 32px !important;
      }
      #chapterChest[data-chapter="moscow-4"] .chest-marks {
        gap: 2px !important;
      }
      #chapterChest[data-chapter="moscow-4"] .chest-marks > i {
        padding: 1px 3px !important;
        font-size: 10px !important;
      }
    `;
    document.head.appendChild(st);
  }

  function updateRoadHud() {
    ensureCleanCh4Css();
    if (!road || !g || g.chapterId !== CH_ID || state !== 'play') {
      hideRoadHud();
      return;
    }
    document.body.dataset.ch4 = '1';
    g.road4Clock = road.clock;

    const sec = Math.floor(road.clock);
    const mm = Math.floor(sec / 60), ss = (sec % 60).toString().padStart(2, '0');
    const timeEl = document.getElementById('timer') || document.getElementById('time') || document.querySelector('.hud-time');
    if (timeEl) {
      timeEl.textContent = `${mm}:${ss}`;
      timeEl.style.color = road.clockPaused ? '#f6cb71' : '';
    }

    let bar = document.getElementById('ch4BossHud');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'ch4BossHud';
      bar.style.cssText = 'position:fixed;top:47px;left:50%;transform:translateX(-50%);width:min(300px,50vw);z-index:40;pointer-events:none;font-family:Rubik,system-ui,sans-serif;';
      document.body.appendChild(bar);
    }
    const b = road.actBoss;
    if (b && b.hp > 0) {
      const pct = Math.max(0, Math.min(100, (b.hp / b.max) * 100));
      const statusTag = (b.road4ActBoss === 2 && b.stunT > 0) ? ' · СБИТА (УРОН ×2!)'
        : (b.road4ActBoss === 3 && b.restT > 0) ? ' · ОДЫШКА!'
        : (b.road4ActBoss === 3 && b.hungryT > 0) ? ' · ЯРОСТЬ «ГОЛОДНЫЙ»!' : '';
      bar.style.display = 'block';
      bar.innerHTML = `
        <div style="background:rgba(20,12,15,0.88);border:1.5px solid #d5ad5a;border-radius:9px;padding:4px 9px;box-shadow:0 4px 14px rgba(0,0,0,0.5);">
          <div style="display:flex;justify-content:space-between;font-size:11px;font-weight:700;color:#fff3ce;margin-bottom:3px;">
            <span>${b.name}${statusTag}</span>
            <span>${Math.ceil(b.hp).toLocaleString('ru-RU')} HP</span>
          </div>
          <div style="height:7px;background:#2a151a;border-radius:4px;overflow:hidden;">
            <div style="height:100%;width:${pct}%;background:linear-gradient(90deg,#b84c3b,#ff8566);"></div>
          </div>
        </div>
      `;
    } else {
      bar.style.display = 'none';
    }

    ensureQuickNavWidget();
  }

  function hideRoadHud() {
    if (document.body && document.body.dataset.ch4 === '1') document.body.dataset.ch4 = '0';
    const bar = document.getElementById('ch4BossHud');
    if (bar) bar.style.display = 'none';
    const nav = document.getElementById('ch4QuickNav');
    if (nav) nav.style.display = 'none';
  }

  function ensureQuickNavWidget() {
    let nav = document.getElementById('ch4QuickNav');
    if (!nav) {
      nav = document.createElement('div');
      nav.id = 'ch4QuickNav';
      nav.style.cssText = 'position:fixed;right:10px;bottom:14px;z-index:55;font-family:Rubik,system-ui,sans-serif;';
      nav.innerHTML = `
        <div id="ch4NavMenu" style="display:none;position:absolute;right:0;bottom:38px;max-height:78vh;overflow-y:auto;background:rgba(19,30,35,0.96);border:1.5px solid #d5ad5a;border-radius:12px;padding:8px;width:232px;box-shadow:0 10px 28px rgba(0,0,0,0.65);">
          <div style="font-size:10px;color:#8cdae2;font-weight:700;text-transform:uppercase;margin-bottom:6px;">Сцены и ориентиры Дороги</div>
          <div style="display:flex;flex-direction:column;gap:4px;">
            <button data-jump="start" style="background:#253942;color:#f3ece0;border:1px solid #45626e;border-radius:6px;padding:5px 8px;font-size:11px;text-align:left;cursor:pointer;">1. Лес 0:00 (Южная арка и тропа)</button>
            <button data-jump="monolith" style="background:#253942;color:#f3ece0;border:1px solid #45626e;border-radius:6px;padding:5px 8px;font-size:11px;text-align:left;cursor:pointer;">2. Монолит и Тайник Леса со Стражем</button>
            <button data-jump="dog" style="background:#253942;color:#f3ece0;border:1px solid #45626e;border-radius:6px;padding:5px 8px;font-size:11px;text-align:left;cursor:pointer;">3. Поляна Волчицы + Мостик (1:30)</button>
            <button data-jump="boss1" style="background:#462028;color:#ffd9c8;border:1px solid #b84c3b;border-radius:6px;padding:5px 8px;font-size:11px;text-align:left;cursor:pointer;font-weight:700;">⚔ Босс 1: Хозяин леса (6:00)</button>
            <button data-jump="bridge" style="background:#253942;color:#f3ece0;border:1px solid #45626e;border-radius:6px;padding:5px 8px;font-size:11px;text-align:left;cursor:pointer;">4. Стеклянный мост и Крылатые Ники</button>
            <button data-jump="fountain" style="background:#253942;color:#f3ece0;border:1px solid #45626e;border-radius:6px;padding:5px 8px;font-size:11px;text-align:left;cursor:pointer;">5. Площадь Фонтана и Тайник Двора</button>
            <button data-jump="boss2" style="background:#462028;color:#ffd9c8;border:1px solid #b84c3b;border-radius:6px;padding:5px 8px;font-size:11px;text-align:left;cursor:pointer;font-weight:700;">⚔ Босс 2: Горгулья (12:00)</button>
            <button data-jump="boats" style="background:#253942;color:#f3ece0;border:1px solid #45626e;border-radius:6px;padding:5px 8px;font-size:11px;text-align:left;cursor:pointer;">6. Морской прибой, Лодки и Котлы</button>
            <button data-jump="boss3" style="background:#462028;color:#ffd9c8;border:1px solid #b84c3b;border-radius:6px;padding:5px 8px;font-size:11px;text-align:left;cursor:pointer;font-weight:700;">⚔ Босс 3: Толстый (18:00)</button>
            <button data-jump="lvlup" style="background:#2a453b;color:#ffe7a8;border:1px solid #d5ad5a;border-radius:6px;padding:5px 8px;font-size:11px;text-align:center;cursor:pointer;font-weight:700;">+ Взять уровень умения / Полное HP</button>
          </div>
        </div>
        <button id="ch4NavToggle" style="background:rgba(23,39,44,0.92);color:#ffe7a8;border:1.5px solid #d5ad5a;border-radius:20px;padding:6px 12px;font-size:12px;font-weight:700;cursor:pointer;box-shadow:0 4px 12px rgba(0,0,0,0.45);">🧭 Сцены Гл. 4</button>
      `;
      document.body.appendChild(nav);
      const menu = nav.querySelector('#ch4NavMenu');
      nav.querySelector('#ch4NavToggle').onclick = (ev) => {
        ev.stopPropagation();
        menu.style.display = menu.style.display === 'none' ? 'block' : 'none';
      };
      nav.querySelectorAll('[data-jump]').forEach(btn => {
        btn.onclick = (ev) => {
          ev.stopPropagation();
          jumpRoad4(btn.getAttribute('data-jump'));
          menu.style.display = 'none';
        };
      });
    }
    nav.style.display = (g && g.chapterId === CH_ID && state === 'play') ? 'block' : 'none';
  }

  function jumpRoad4(tag) {
    if (!road || !g) return;
    if (tag === 'lvlup') {
      g.hp = g.maxhp;
      if (Array.isArray(g.gems)) g.gems.push({ x: g.x, y: g.y, v: 650, largeXp: true });
      return;
    }

    road.actBoss = null;
    road.pen = null;
    road.clockPaused = false;
    road.hazards.length = 0;
    road.airDrops.length = 0;
    road.corpses.length = 0;
    g.enemies.length = 0;
    g.boss = false;
    setCameraZoom(1.0);

    if (tag === 'start') {
      road.stage = 0; road.clock = 4; g.x = 1800; g.y = 6120;
      road.gates[0].state = 'closed'; road.gates[1].state = 'closed';
      if (typeof announce === 'function') announce('Багровый лес · Иди по тропе от Южной арки к полянам и тайнику!', { seconds: 3.5, priority: 10 });
    } else if (tag === 'monolith') {
      road.stage = 0; road.clock = 55; g.x = 840; g.y = 5430;
      if (typeof announce === 'function') announce('Древний монолит в корнях и Тайник Леса со Стражем!', { seconds: 3.5, priority: 10 });
    } else if (tag === 'dog') {
      road.stage = 0; road.clock = 90; g.x = 1800; g.y = 5665;
      road.dogEvent.rescued = false; road.dogEvent.progress = 0;
      if (typeof announce === 'function') announce('Поляна Волчицы · Удержи пятно 5 с! На востоке — Мостик через ручей.', { seconds: 3.5, priority: 10 });
    } else if (tag === 'boss1') {
      road.stage = 0; road.clock = 360; g.x = 1800; g.y = 4920;
      launchActBoss(1);
    } else if (tag === 'bridge') {
      road.stage = 1; road.clock = 362; road.clockPaused = true;
      road.gates[0].state = 'open'; road.gates[1].state = 'closed';
      g.x = 1800; g.y = 4340;
      ensureWolfAllies();
      if (typeof announce === 'function') announce('Стеклянный мост с Крылатыми Никами · Беги на север во Двор!', { seconds: 3.5, priority: 10 });
    } else if (tag === 'fountain') {
      road.stage = 1; road.clock = 520; road.gates[0].state = 'sealed';
      road.eventsDone.ball = false;
      g.x = 1800; g.y = 3350;
      if (typeof announce === 'function') announce('Площадь Сухого Фонтана · На востоке Галерея с Тайником Двора!', { seconds: 3.5, priority: 10 });
    } else if (tag === 'boss2') {
      road.stage = 1; road.clock = 720; road.gates[0].state = 'sealed';
      g.x = 1800; g.y = 2900;
      launchActBoss(2);
    } else if (tag === 'boats') {
      road.stage = 2; road.clock = 940;
      road.gates[0].state = 'sealed'; road.gates[1].state = 'sealed';
      g.x = 1800; g.y = 660;
      spawnMultiSideWaveBurst('shore', 18);
      if (typeof announce === 'function') announce('Зона высадки орков: десантные лодки у прибоя, тропы к станам и котлам!', { seconds: 3.5, priority: 10 });
    } else if (tag === 'boss3') {
      road.stage = 2; road.clock = 1080;
      road.gates[0].state = 'sealed'; road.gates[1].state = 'sealed';
      g.x = 1800; g.y = 1300;
      launchActBoss(3);
    }
    g.road4Clock = road.clock;
    road._prevHeroPos = { x: g.x, y: g.y };
    if (typeof follow === 'function') follow();
  }

  // 12. АДАПТЕР КАРТЫ ДЛЯ MedvedevMapRuntime И ИНТЕГРАЦИЯ
  const geometry = {
    width: W_WIDTH,
    height: W_HEIGHT,
    layout: { width: W_WIDTH, height: W_HEIGHT, cell: 40, spawn: { x: 1800, y: 6120 } },
    sites: [
      { name: 'Багровый лес (0:00–6:00)', x: 1800, y: 5550, text: 'Поляны, тропы к Монолиту и Тайнику, вековые стволы и сухостои.' },
      { name: 'Стеклянный двор (6:00–12:00)', x: 1800, y: 3260, text: 'Площадь Сухого Фонтана, 6 ротонд, Крылатые Ники и Тайник Галереи.' },
      { name: 'Берег орков (12:00–18:00)', x: 1800, y: 1350, text: 'Десантные лодки у прибоя, тропы станов, кипящие котлы и вожак Толстый.' }
    ],
    clear: (x, y, r) => walkClear(x, y, r),
    heroClear: (x, y, r) => walkClear(x, y, r),
    trophyLandingClear: (x, y, r) => walkClear(x, y, r),
    moveHero: (ent, dx, dy, r) => slideMove(ent, dx, dy, r || 12),
    move: (ent, dx, dy, r) => slideMove(ent, dx, dy, r || 12),
    settle: (ent, r) => settleEntity(ent, r || 12),
    sight: (a, b, pad) => sightClear(a, b, pad || 2),
    reachable: (x, y) => walkClear(x, y, 12),
    chase: (ent, target, stepLen) => {
      const dx = target.x - ent.x, dy = target.y - ent.y;
      const d = Math.hypot(dx, dy) || 1;
      return slideMove(ent, (dx / d) * Math.min(stepLen, d), (dy / d) * Math.min(stepLen, d), ent.r || 12);
    },
    zone: (x, y) => y > 4400 ? 'Багровый лес' : (y > 4000 ? 'Стеклянный мост' : (y > 2500 ? 'Стеклянный двор' : (y > 2380 ? 'Парадная лестница' : 'Берег орков'))),
    ground: drawGround,
    ambient: drawAmbient,
    scene: drawScene,
    groundDepth: (obj) => obj?.y || 0,
    updateField: () => {},
    overview: (c, x, y, w, h) => {
      c.save();
      c.translate(x, y);
      c.fillStyle = '#546b66'; c.fillRect(0, 0, w, h * 0.07);
      c.fillStyle = '#dfd1b4'; c.fillRect(0, h * 0.07, w, h * 0.30);
      c.fillStyle = '#ece2de'; c.fillRect(0, h * 0.37, w, h * 0.25);
      c.fillStyle = '#b592a0'; c.fillRect(0, h * 0.62, w, h * 0.06);
      c.fillStyle = '#f5f0ed'; c.fillRect(w * 0.4, h * 0.62, w * 0.2, h * 0.06);
      c.fillStyle = '#75585b'; c.fillRect(0, h * 0.68, w, h * 0.32);
      // Рисуем нити троп Дороги на обзорной карте в паузе!
      c.strokeStyle = '#c8baa8'; c.lineWidth = 2.5;
      for (const rd of ROADS) {
        c.beginPath();
        rd.p.forEach((pt, i) => {
          const px = (pt[0] / W_WIDTH) * w, py = (pt[1] / W_HEIGHT) * h;
          if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
        });
        c.stroke();
      }
      if (typeof g === 'object' && g) {
        c.fillStyle = '#1f5fd6';
        c.beginPath(); c.arc((g.x / W_WIDTH) * w, (g.y / W_HEIGHT) * h, 5, 0, Math.PI * 2); c.fill();
      }
      c.restore();
    },
    ready: true
  };

  const adapter = {
    id: 'road4',
    matches: (run) => !!run && run.chapterId === CH_ID,
    geometry: geometry,
    world: geometry,
    managesEncounters: true,
    blocksShots: true,
    get intro() { return I18N_OVERRIDES['common.chapter.moscow-4.intro']; },
    valid: () => true,
    start: (run) => {
      road = createWorldState();
      road._run = run;
      run.x = 1800; run.y = 6120;
      road._prevHeroPos = { x: 1800, y: 6120 };
    },
    restore: (run) => {
      road = createWorldState();
      road._run = run;
      road._prevHeroPos = { x: run.x, y: run.y };
    },
    capture: () => {},
    detach: () => { hideRoadHud(); },
    ownsEnemy: (e) => !!(e && e.road4Custom),
    controlImmune: (e) => !!(e && e.road4ActBoss),
    frozen: () => !!(road && road.giftModalOpen),
    step: stepRoad4,
    hud: updateRoadHud,
    afterHud: updateRoadHud
  };

  window.MedvedevRoad4Adapter = adapter;
  window.MedvedevFoes4 = {
    drawBody: drawRoad4Enemy,
    onHurt: onRoad4EnemyHurt,
    onDeath: onRoad4EnemyDeath
  };

  function bootstrapIntegration() {
    installI18nOverrides();

    if (window.MedvedevCampaign) {
      const C = window.MedvedevCampaign;
      C.release = Math.max(C.release || 3, 4);
      C.releaseLast = Math.max(C.releaseLast || 3, 4);
      const ch4 = C.chapter(CH_ID);
      if (ch4) {
        Object.assign(ch4, {
          mapId: 'road4',
          assetBundle: 'estate',
          area: 'Дорога героя',
          routeLabel: 'Дорога героя',
          title: 'Дорога героя',
          available: true,
          requires: 'estate-3',
          intro: I18N_OVERRIDES['common.chapter.moscow-4.intro'],
          goal: I18N_OVERRIDES['common.chapter.moscow-4.goal'],
          finalAt: 1080,
          spawn: { x: 1800, y: 6120 },
          final: { type: 3, ai: 'brute', sprite: 'heavy', scale: 1.5, name: 'Толстый', hp: 240000, speed: 88, x: 1800, y: 1180 },
          reward: 600,
          firstReward: 500,
          fragmentBudget: 7,
          maxTrophies: 100,
          chest: [
            { at: 360, gold: 350, crystals: 2 },
            { at: 720, gold: 500, crystals: 3 },
            { at: 960, gold: 650, crystals: 4 }
          ],
          victory: I18N_OVERRIDES['common.chapter.moscow-4.victory']
        });
      }
    }

    if (window.MedvedevFoes3 && !window.MedvedevFoes3._ch4Patched) {
      const origDraw = window.MedvedevFoes3.drawBody.bind(window.MedvedevFoes3);
      window.MedvedevFoes3.drawBody = function (e) {
        if (e && e.road4Kind) { drawRoad4Enemy(e); return true; }
        return origDraw(e);
      };
      window.MedvedevFoes3._ch4Patched = true;
    }

    if (window.MedvedevTowerCampaign) {
      window.MedvedevTowerCampaign.matches = () => false;
    }

    ensureChapter4ReadyProfile();
  }

  function ensureChapter4ReadyProfile() {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('medvedev-save-epoch', '2026-12-17-1353');
      }
      const C = window.MedvedevCampaign;
      if (!C || typeof C.createStore !== 'function' || typeof localStorage === 'undefined') return;
      const store = C.createStore({
        keys: () => Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)),
        getItem: k => localStorage.getItem(k),
        setItem: (k, v) => localStorage.setItem(k, v),
        removeItem: k => localStorage.removeItem(k)
      });
      const p = store.profile;
      if (p && Array.isArray(p.campaign?.cleared) && p.campaign.cleared.includes('estate-3')) {
        if (window.CH4_PREVIEW_PAGE && p.energy && typeof p.energy === 'object' && (p.energy.value || 0) < 30) {
          p.energy.value = 90;
          p.energy.at = Date.now();
          store.commit(p);
        }
        return;
      }

      p.campaign = p.campaign || { unlocked: [], cleared: [], records: {} };
      if (p.energy && typeof p.energy === 'object') {
        p.energy.value = Math.max(p.energy.value || 0, 90);
        p.energy.at = Date.now();
      }
      p.campaign.unlocked = ['estate-1', 'estate-2', 'estate-3', 'moscow-4'];
      p.campaign.cleared = ['estate-1', 'estate-2', 'estate-3'];
      p.campaign.records = Object.assign({ 'estate-1': 362, 'estate-2': 385, 'estate-3': 410 }, p.campaign.records || {});
      p.runs = Math.max(p.runs || 0, 5);
      p.wins = Math.max(p.wins || 0, 3);
      p.best = Math.max(p.best || 0, 410);
      p.gold = Math.max(p.gold || 0, 950);
      p.freeRevive = false;
      p.legacyScheme = 2;
      p.legacy = Object.assign({}, p.legacy || {}, {
        health: 3, might: 3, recovery: 2, stride: 1, reach: 1
      });
      p.relics = Object.assign({}, p.relics || {}, {
        kuzya_brew: { level: 1 },
        castle_map: { level: 1 },
        anomaly_gun: { level: 1 }
      });
      p.loadout = Object.assign({}, p.loadout || {}, {
        spec: 'bolt',
        relics: ['kuzya_brew', 'castle_map', 'anomaly_gun']
      });
      p.soul = Array.isArray(p.soul) && p.soul.includes('chandi') ? p.soul : ['chandi'];
      p.levelHints = { battle: true, clan: true };
      p.awards = Object.assign({}, p.awards || {}, {
        'story:prologue': { entryVersion: 1 },
        'story:ch2': { seen: true },
        'story:ch3': { seen: true },
        'chapter-first:estate-1': { runId: 'seed-e1' },
        'chapter-first:estate-2': { runId: 'seed-e2' },
        'chapter-first:estate-3': { runId: 'seed-e3' }
      });
      store.commit(p);
      localStorage.removeItem('medvedev-run-v1');
      localStorage.removeItem('medvedev-result-v1');
    } catch (err) {
      console.warn('Chapter 4 profile seed warning:', err);
    }
  }

  bootstrapIntegration();
  window.addEventListener('DOMContentLoaded', () => {
    ensureCleanCh4Css();
    bootstrapIntegration();
    window.addEventListener('hashchange', updateRoadHud);
    setInterval(() => {
      if (typeof state !== 'undefined' && state !== 'play') hideRoadHud();
    }, 300);
  });
})();

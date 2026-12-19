/* Глава 4 «Дорога героя» (v19 · Hardcore, Glass House, Wolf Pack AI, 120 Destructibles, Monetization & 16-Role Producer Edition)
   Боевой модуль для движка «Князь Медведев: Слово Рода» 0.44.31+
   Воплощает все эталоны Глав 1–3, хардкорный баланс с прогрессией после поражений, «Стеклянный дом», 5-режимный ИИ волчьей стаи, 120 тактических разрушаемых объектов и монетизацию:
   - Честный хардкор 1-й попытки + постоянная «Закалка Дороги» (Ступени 0..8) в связке с «Наследием Рода», реликвиями и «Комплектом Главы 4» (449 ₽);
   - Аристократический «Стеклянный дом» (хрустально-бронзовые павильоны, восьмигранный мозаичный атриум, солнечные лучи сводов, хрустальный фонтан и бритвенные витрины);
   - 5-режимный ИИ Белой волчицы и Чёрного пса (уклонение от телеграфов боссов, «Вьюжный Заслон», синхронные «Клещи Стаи», следы лап, ленты вьюги и углей);
   - 120 разрушаемых объектов с цепной детонацией (янтарные коконы Леса, хрустальные витрины и амфоры Дома, пороховые бочки и кованые лари Берега);
   - 3 многофазных хардкорных босса (Узлы Панциря Хозяина леса, Каменная Чешуя и Двойное Пике Горгульи, Сытая Броня и Двойной Прыжок Толстого). */
(function () {
  'use strict';

  const CH_ID = 'moscow-4';
  const W_WIDTH = 3600;
  const W_HEIGHT = 6400;
  const CHUNK = 384;
  const ATLAS_CELL = 256;
  const ATLAS_COLS = 4;

  // 1. РЕЕСТР ГРУНТОВ, ОБЪЕКТОВ МИРА И 14 ВЫДЕЛЕННЫХ 16-КАДРОВЫХ АТЛАСОВ (4×4 = 224 КАДРА)
  const GROUND_NAMES = [
    'ground_forest', 'ground_forest_dark', 'ground_trail',
    'ground_marble', 'ground_marble_dark', 'ground_glass_mosaic',
    'ground_sand', 'ground_camp_earth', 'ground_sea'
  ];

  const SPRITE_NAMES = [
    'prop_tree', 'prop_deadwood', 'prop_fallen_log', 'prop_column', 'prop_column_broken',
    'prop_statue_sleep', 'prop_arch', 'prop_cauldron_boil', 'prop_cauldron_tipped', 'prop_tent', 'prop_reef', 'prop_spring',
    'lm_monolith', 'lm_bridge', 'lm_fountain', 'lm_crystal_fountain', 'lm_glass_pavilion', 'lm_winged', 'lm_orc_boat', 'lm_orc_rack',
    'poi_cache', 'brk_cart', 'brk_bench_urn', 'brk_resin_pod', 'brk_crystal_vitrine', 'brk_marble_amphora', 'brk_orc_keg', 'brk_orc_crate',
    'proj_seed', 'proj_feather', 'proj_boulder',
    'anim_b1_dead'
  ];

  const ATLAS_NAMES = [
    'atlas_snag', 'atlas_scorpion', 'atlas_stump', 'atlas_boss_forest',
    'atlas_wolf', 'atlas_hound',
    'atlas_statue', 'atlas_chick', 'atlas_guest', 'atlas_boss_gargoyle',
    'atlas_orc', 'atlas_thrower', 'atlas_glutton', 'atlas_boss_fat'
  ];

  const imgs = {};
  const whiteMasks = {};
  const eliteMasks = {};
  const atlasWhiteMasks = {};
  const atlasEliteMasks = {};
  const atlasStoneRimMasks = {};
  const groundChunks = new Map();

  const ASSET_BASE = (typeof window === 'object' && window.CH4_ASSET_BASE) ? window.CH4_ASSET_BASE : 'assets/ch4/';
  for (const name of GROUND_NAMES.concat(SPRITE_NAMES, ATLAS_NAMES)) {
    const im = new Image();
    im.decoding = 'async';
    const isGround = GROUND_NAMES.includes(name);
    im.onload = () => {
      im._ready = true;
      if (isGround) groundChunks.clear();
    };
    im.onerror = () => {
      if (!im._retried) {
        im._retried = true;
        im.src = ASSET_BASE + name + '.png?retry=1';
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

  function hash2d(a, b) {
    let n = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
  }

  // 2. СЛОВАРЬ ГЛАВЫ 4 И ТРЁХ НОВЫХ УМЕНИЙ (С ПОДДЕРЖКОЙ ПОДСТАНОВКИ {value}, {seconds})
  const I18N_OVERRIDES = {
    'common.chapter.moscow-4.title': 'Дорога героя',
    'common.chapter.moscow-4.area': 'Дорога героя',
    'common.chapter.moscow-4.routeLabel': 'Дорога героя',
    'common.chapter.moscow-4.intro': 'Признание в Башне я не подписал — и шагнул в арку Дороги героя.',
    'common.chapter.moscow-4.goal': 'Пройти Багровый лес, Стеклянный дом и Берег орков',
    'common.chapter.moscow-4.finalName': 'Толстый',
    'common.chapter.moscow-4.victory': 'Толстый повержен! Белая арка у моря открыла путь дальше.',
    'story.speaker.lamsdorf': 'Слово',
    'story.ch4.1': 'Белая арка сомкнулась за спиной. Впереди три земли Дороги героя — Багровый лес, Стеклянный дом и Берег орков.',
    'story.ch4.2': 'С первого наскока тут не пройти. Прорвёмся с волками, разобьём хрусталь Стеклянного дома, а у орков опрокинем котлы.',
    'estate.effect.recoveryStory': '+{amount}/с в сюжете гл. 1–4',
    'estate.effect.recoveryStoryGain': '+{amount}/с в сюжете гл. 1–4',
    'result.cause.foe.r4_snag': 'Коряжник',
    'result.cause.foe.r4_spitter': 'Багровый Жалоплюй',
    'result.cause.foe.r4_elite_stump': 'Старый Пень',
    'result.cause.foe.r4_idol': 'Мраморный Истукан',
    'result.cause.foe.r4_chick': 'Каменный Горгулёнок',
    'result.cause.foe.r4_elite_guest': 'Каменный Гость',
    'result.cause.foe.r4_mirror_phantom': 'Зеркальный Двойник',
    'result.cause.foe.r4_orc': 'Орк-дубинщик',
    'result.cause.foe.r4_thrower': 'Орк-камнемёт',
    'result.cause.foe.r4_elite_glutton': 'Орк-здоровяк',
    'result.cause.foe.r4_boss_root_node': 'Узел Янтарного Сердца',
    'result.cause.foe.r4_boss_forest': 'Хозяин леса',
    'result.cause.foe.r4_boss_gargoyle': 'Каменная Горгулья',
    'result.cause.foe.r4_boss_fat': 'Вожак Толстый',
    'result.cause.enemy.r4_snag': 'Коряжник',
    'result.cause.enemy.r4_spitter': 'Багровый Жалоплюй',
    'result.cause.enemy.r4_elite_stump': 'Старый Пень',
    'result.cause.enemy.r4_idol': 'Мраморный Истукан',
    'result.cause.enemy.r4_chick': 'Каменный Горгулёнок',
    'result.cause.enemy.r4_elite_guest': 'Каменный Гость',
    'result.cause.enemy.r4_mirror_phantom': 'Зеркальный Двойник',
    'result.cause.enemy.r4_orc': 'Орк-дубинщик',
    'result.cause.enemy.r4_thrower': 'Орк-камнемёт',
    'result.cause.enemy.r4_elite_glutton': 'Орк-здоровяк',
    'result.cause.enemy.r4_boss_root_node': 'Узел Янтарного Сердца',
    'result.cause.enemy.r4_boss_forest': 'Хозяин леса',
    'result.cause.enemy.r4_boss_gargoyle': 'Каменная Горгулья',
    'result.cause.enemy.r4_boss_fat': 'Вожак Толстый',
    'result.cause.enemy.heavy': 'Вожак Толстый',

    // Умение 1: Клинок Дороги (greatsword)
    'pause.skill.greatsword.name': 'Клинок Дороги',
    'pause.weapon.greatsword': 'Клинок Дороги',
    'upgrade.card.greatsword': 'Клинок Дороги',
    'upgrade.method.greatsword': 'Серп по скоплению',
    'upgrade.tag.greatsword': 'Широкий серп',
    'upgrade.gain.greatsword': 'Урон серпа: {value}',
    'upgrade.power.greatsword.1': 'Шире дуга · урон 52 → 80',
    'upgrade.power.greatsword.2': 'Срубает снаряды врагов · урон 108',
    'upgrade.power.greatsword.3': 'Сквозной серп · урон 136',
    'upgrade.power.greatsword.4': 'Двойной перекрёстный серп · 164 + 115',
    'pause.skill.greatsword.detail.0': 'Миша рассекает воздух двуручным серпом стали и Слова в сторону плотной группы врагов. Базовый урон волны — 52.',
    'pause.skill.greatsword.detail.1': 'Серп становится шире и летит дальше, рассекая строй врагов. Базовый урон — 80.',
    'pause.skill.greatsword.detail.2': 'Волна Клинка Дороги срубает летящие шипы Жалоплюев и каменные перья врагов. Базовый урон — 108.',
    'pause.skill.greatsword.detail.3': 'Тяжёлый серп прошивает любую толпу насквозь, оставляя режущий след Слова. Базовый урон — 136.',
    'pause.skill.greatsword.detail.4': 'Двойной крест Дороги: за первым серпом (164 урона) мгновенно вылетает второй перекрёстный серп (115 урона).',
    'pause.skill.greatsword.power.1': 'Серп становится шире и летит дальше. Базовый урон — 80.',
    'pause.skill.greatsword.power.2': 'Волна Клинка срубает вражеские снаряды на лету. Базовый урон — 108.',
    'pause.skill.greatsword.power.3': 'Сквозной серп прошивает всю толпу и режет бронёй. Базовый урон — 136.',
    'pause.skill.greatsword.power.4': 'Двойной перекрёстный удар серпами стали и Слова (164 + 115 урона).',

    // Умение 2: Отпор Слова (mirrorblast)
    'pause.skill.mirrorblast.name': 'Отпор Слова',
    'pause.weapon.mirrorblast': 'Отпор Слова',
    'upgrade.card.mirrorblast': 'Отпор Слова',
    'upgrade.method.mirrorblast': 'Залп по опасным',
    'upgrade.tag.mirrorblast': 'Охота на стрелков',
    'upgrade.gain.mirrorblast': 'Осколок Слова: {value}',
    'upgrade.power.mirrorblast.1': '4 осколка Слова по 60 урона',
    'upgrade.power.mirrorblast.2': '5 осколков по 78 + оглушение стрелков',
    'upgrade.power.mirrorblast.3': '6 осколков по 96 + веер щепок',
    'upgrade.power.mirrorblast.4': '8 осколков по 114 + каскад Слова',
    'pause.skill.mirrorblast.detail.0': 'Чип «Слово» выпускает по крутым дугам 3 гранёных бирюзово-золотых осколка в самых опасных стрелков и элит (по 42 урона).',
    'pause.skill.mirrorblast.detail.1': 'Залп усиливается до 4 дуговых осколков Слова по 60 базового урона каждый.',
    'pause.skill.mirrorblast.detail.2': '5 осколков по 78 урона; попадание сбивает замах стрелков и оглушает их на 0,55 с.',
    'pause.skill.mirrorblast.detail.3': '6 осколков по 96 урона; каждый при ударе раскалывается веером острых бирюзовых щепок по соседям.',
    'pause.skill.mirrorblast.detail.4': 'Полный каскад Слова: 8 дуговых осколков по 114 урона с резонансными взрывами по скоплениям врагов.',
    'pause.skill.mirrorblast.power.1': '4 дуговых осколка Слова по 60 урона.',
    'pause.skill.mirrorblast.power.2': '5 осколков по 78 урона с оглушением стрелков на 0,55 с.',
    'pause.skill.mirrorblast.power.3': '6 осколков по 96 урона с осколочным взрывом по соседям.',
    'pause.skill.mirrorblast.power.4': '8 осколков по 114 урона с каскадной детонацией Слова.',

    // Умение 3: Боевой транс (trance — пассивное усиление + Скользящий шаг)
    'pause.skill.trance.name': 'Боевой транс',
    'upgrade.card.trance': 'Боевой транс',
    'upgrade.tag.trance': 'Крит и рывок',
    'upgrade.stat.trance': 'Шанс крита: +{value}%',
    'upgrade.gain.trance': 'Крит +{value}% и Скользящий шаг',
    'battle.roulette.gain.trance': 'Крит: +{value}%',
    'pause.skill.trance.detail.0': 'Хрустальная техника Дороги: +7% к шансу крита, +6% ко всему урону, +4% к скорости бега и периодический рывок «Скользящий шаг».',
    'pause.skill.trance.detail.1': 'Шанс крита +14%, общий урон +12%, скорость +8%; «Скользящий шаг» режет ближайших врагов ветром Слова.',
    'pause.skill.trance.detail.2': 'Шанс крита +21%, общий урон +18%, скорость +12%; рывок срабатывает чаще.',
    'pause.skill.trance.detail.3': 'Шанс крита +28%, общий урон +24%, скорость +16%; след транса ранит преследователей.',
    'pause.skill.trance.detail.4': 'Вершина Боевого транса: шанс крита +35%, общий урон +30%, скорость +20% и стремительный «Скользящий шаг» каждые 3,5 с бега.'
  };

  function formatOverride(str, params) {
    if (!params || typeof str !== 'string') return str;
    return str.replace(/\{(\w+)\}/g, (m, k) => (params[k] !== undefined ? String(params[k]) : m));
  }

  function installI18nOverrides() {
    const i18n = window.MedvedevI18n;
    if (!i18n || i18n._ch4Patched) return;
    const origT = i18n.t.bind(i18n);
    i18n.t = function (key, params) {
      if (Object.prototype.hasOwnProperty.call(I18N_OVERRIDES, key)) {
        return formatOverride(I18N_OVERRIDES[key], params);
      }
      const res = origT(key, params);
      if (typeof res === 'string' && /гл\.[\s\u00a0]*1[–-]3/.test(res)) {
        return res.replace(/гл\.[\s\u00a0]*1[–-]3/g, 'гл. 1–4');
      }
      return res;
    };
    i18n._ch4Patched = true;
  }

  // 2Б. МЕТА-ПРОГРЕССИЯ ГЛАВЫ 4 ПОСЛЕ ПОРАЖЕНИЙ — «ЗАКАЛКА ДОРОГИ» (КАЖДОЕ ПОРАЖЕНИЕ ДАЁТ НОВУЮ СТУПЕНЬ УСИЛЕНИЯ!)
  const TEMPER_KEY = 'medvedev-ch4-temper-v1';
  const TEMPER_THRESHOLDS = [0, 40, 95, 165, 250, 355, 480, 625, 790];

  function readRoadTemper() {
    try {
      if (typeof localStorage === 'undefined') return { xp: 0, runs: 0, boss1: 0, boss2: 0 };
      const raw = localStorage.getItem(TEMPER_KEY);
      if (!raw) return { xp: 0, runs: 0, boss1: 0, boss2: 0 };
      const obj = JSON.parse(raw);
      return {
        xp: Math.max(0, Math.min(99999, Number(obj?.xp) || 0)),
        runs: Math.max(0, Number(obj?.runs) || 0),
        boss1: Math.max(0, Number(obj?.boss1) || 0),
        boss2: Math.max(0, Number(obj?.boss2) || 0)
      };
    } catch {
      return { xp: 0, runs: 0, boss1: 0, boss2: 0 };
    }
  }

  function writeRoadTemper(data) {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(TEMPER_KEY, JSON.stringify(data));
      }
    } catch {}
  }

  function temperRankOf(xp) {
    let rank = 0;
    for (let i = 1; i < TEMPER_THRESHOLDS.length; i++) {
      if (xp >= TEMPER_THRESHOLDS[i]) rank = i;
    }
    return rank;
  }

  function addRoadTemperXp(amount, reasonText) {
    if (!amount || amount <= 0) return;
    const cur = readRoadTemper();
    const prevRank = temperRankOf(cur.xp);
    cur.xp = Math.round(cur.xp + amount);
    writeRoadTemper(cur);
    const nextRank = temperRankOf(cur.xp);
    if (road) road.temperRank = nextRank;
    if (nextRank > prevRank && typeof announce === 'function') {
      announce(`Закалка Дороги: Ступень ${nextRank}! (+${nextRank * 11}% к урону и +${nextRank * 48} HP на Дороге героя)`, { seconds: 4.0, priority: 9 });
    } else if (reasonText && typeof announce === 'function') {
      announce(reasonText, { seconds: 3.4 });
    }
  }

  function applyTemperToRun(run) {
    if (!run || run.chapterId !== CH_ID) return;
    const cur = readRoadTemper();
    const rank = temperRankOf(cur.xp);
    if (road) road.temperRank = rank;
    if (rank <= 0) return;
    if (!run._temperAppliedRank || run._temperAppliedRank < rank) {
      const addRanks = rank - (run._temperAppliedRank || 0);
      run._temperAppliedRank = rank;
      const hpBonus = addRanks * 48;
      run.maxhp = (run.maxhp || 550) + hpBonus;
      run.hp = Math.min(run.maxhp, (run.hp || run.maxhp) + hpBonus);
      if (rank >= 2 && !run._temperRerollGranted) {
        run._temperRerollGranted = true;
        run.rerolls = (run.rerolls || 0) + 1;
      }
    }
    // Поддерживаем постоянный бафф урона Закалки Дороги через штатную систему buffs движка
    if (Array.isArray(run.buffs)) {
      const mult = Number((1 + rank * 0.11).toFixed(2));
      const existing = run.buffs.find(b => b && b.key === 'ch4-temper');
      if (existing) {
        existing.until = (run.t || 0) + 30;
        existing.mul.damage = mult;
      } else if (run.buffs.length < 7) {
        run.buffs.push({ key: 'ch4-temper', until: (run.t || 0) + 30, mul: { damage: mult }, add: {} });
      }
      run.modsCache = null;
    }
  }

  // 3. БОЕВАЯ СИСТЕМА ТРЁХ НОВЫХ УМЕНИЙ ГЛАВЫ 4 (MedvedevCh4Skills)
  const ch4SkillState = {
    run: null,
    waves: [],       // Серпы «Клинка Дороги»
    pendingWave: null,
    shards: [],      // Дуговые осколки «Отпора Слова»
    bursts: [],      // Вспышки рассечений, расколов и дуг воя
    afterimages: [], // Силуэты «Боевого транса» / «Скользящего шага»
    windStreaks: [], // Следы ветра у сапог
    tranceCharge: 0,
    slipUntil: 0,
    lastHx: 1800,
    lastHy: 6120,
    faceAng: -Math.PI * 0.5
  };

  function resetCh4SkillState(run) {
    ch4SkillState.run = run;
    ch4SkillState.waves.length = 0;
    ch4SkillState.pendingWave = null;
    ch4SkillState.shards.length = 0;
    ch4SkillState.bursts.length = 0;
    ch4SkillState.afterimages.length = 0;
    ch4SkillState.windStreaks.length = 0;
    ch4SkillState.tranceCharge = 0;
    ch4SkillState.slipUntil = 0;
    ch4SkillState.lastHx = run ? run.x : 1800;
    ch4SkillState.lastHy = run ? run.y : 6120;
    ch4SkillState.faceAng = -Math.PI * 0.5;
  }

  function addSlashBurst(x, y, ang, radius, kind, dur = 0.24) {
    if (ch4SkillState.bursts.length >= 48) ch4SkillState.bursts.shift();
    ch4SkillState.bursts.push({ x, y, ang, radius, kind, t: dur, maxT: dur });
  }

  function pickDenseClusterAngle(run, maxR) {
    let bestFoe = null, bestScore = -1;
    const foes = Array.isArray(run.enemies) ? run.enemies : [];
    for (let i = 0; i < foes.length; i++) {
      const e = foes[i];
      if (!e || e.hp <= 0) continue;
      const d = Math.hypot(e.x - run.x, e.y - run.y);
      if (d > maxR) continue;
      let score = (maxR - d) * 0.4 + (e.road4ActBoss ? 220 : e.elite ? 120 : 25);
      // Бонус за плотную группу рядом
      for (let j = 0; j < foes.length; j += 2) {
        const o = foes[j];
        if (o && o !== e && o.hp > 0 && Math.hypot(o.x - e.x, o.y - e.y) < 95) score += 22;
      }
      if (score > bestScore) { bestScore = score; bestFoe = e; }
    }
    if (bestFoe) return Math.atan2(bestFoe.y - run.y, bestFoe.x - run.x);
    return ch4SkillState.faceAng;
  }

  function trackCh4(step, extra) {
    try {
      window.MedvedevPlatform?.trackEvent?.('ch4_milestone', Object.assign({
        step,
        clock: Math.round(road?.clock || 0),
        temperRank: road?.temperRank || 0
      }, extra || {}));
    } catch {}
  }

  function spawnGreatswordWave(run, lv, ang, isCrossSecond) {
    // 1-в-1 со skillMainValue('greatsword', lv) = 24 + 28*lv (52, 80, 108, 136, 164; перекрёстный 115)
    const baseVal = 24 + 28 * lv;
    const dmgMult = isCrossSecond ? 0.70 : 1.0;
    const dmg = Math.max(12, Math.round(baseVal * dmgMult));
    const speed = 510 + lv * 24;
    const maxDist = (235 + lv * 26) * (run.range || 1);
    const halfW = (56 + lv * 10) * (run.range || 1);
    ch4SkillState.waves.push({
      x: run.x + Math.cos(ang) * 20,
      y: run.y - 10 + Math.sin(ang) * 20,
      ux: Math.cos(ang),
      uy: Math.sin(ang),
      ang,
      tilt: isCrossSecond ? -0.34 : 0.28,
      speed,
      dist: 0,
      maxDist,
      halfW,
      dmg,
      lv,
      cutsProj: lv >= 3,
      pierceAll: lv >= 2,
      hitSet: new Set(),
      history: []
    });
    addSlashBurst(run.x + Math.cos(ang) * 26, run.y - 12 + Math.sin(ang) * 26, ang, halfW * 0.72, 'word_steel', 0.20);
    if (typeof sfx === 'function') sfx('claw');
  }

  function spawnMirrorblastVolley(run, lv) {
    const counts = [0, 3, 4, 5, 6, 8];
    const count = counts[Math.min(5, lv)] || 3;
    const baseVal = 24 + 18 * lv; // 42, 60, 78, 96, 114 — 1-в-1 со skillMainValue('mirrorblast', lv)
    const dmg = Math.max(10, Math.round(baseVal));
    const maxR = 430 * (run.range || 1);
    const foes = (Array.isArray(run.enemies) ? run.enemies : []).filter(e => e && e.hp > 0 && Math.hypot(e.x - run.x, e.y - run.y) <= maxR);
    if (!foes.length) return false;

    // Приоритет: стрелки (Жалоплюй, Камнемёт, Горгулёнок) -> Элиты/Боссы -> Ближайшие
    foes.sort((a, b) => {
      const pa = (a.road4Kind === 'spitter' || a.road4Kind === 'thrower' || a.road4Kind === 'chick') ? 300 : (a.road4ActBoss ? 240 : a.elite ? 180 : 0);
      const pb = (b.road4Kind === 'spitter' || b.road4Kind === 'thrower' || b.road4Kind === 'chick') ? 300 : (b.road4ActBoss ? 240 : b.elite ? 180 : 0);
      const da = Math.hypot(a.x - run.x, a.y - run.y) - pa;
      const db = Math.hypot(b.x - run.x, b.y - run.y) - pb;
      return da - db;
    });

    addSlashBurst(run.x, run.y - 18, ch4SkillState.faceAng, 34, 'prism_cast', 0.22);
    for (let k = 0; k < count; k++) {
      const target = foes[k % foes.length];
      const sx = run.x, sy = run.y - 18;
      const tx = target.x, ty = target.y - 10;
      const dx = tx - sx, dy = ty - sy;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len, ny = dx / len;
      const side = (k % 2 === 0 ? 1 : -1) * (58 + (k >> 1) * 26);
      const dur = Math.max(0.24, Math.min(0.52, len / 720)) + k * 0.025;
      ch4SkillState.shards.push({
        sx, sy,
        cx: sx + dx * 0.42 + nx * side,
        cy: sy + dy * 0.42 + ny * side - 24,
        tx, ty,
        target,
        t: 0,
        dur,
        dmg,
        lv,
        trail: []
      });
    }
    if (typeof sfx === 'function') sfx('bolt');
    return true;
  }

  function stepCh4Skills(dt, run, hurtFn) {
    if (!run || run.ended) return;
    if (ch4SkillState.run !== run) resetCh4SkillState(run);

    const hdx = run.x - ch4SkillState.lastHx;
    const hdy = run.y - ch4SkillState.lastHy;
    const hMove = Math.hypot(hdx, hdy);
    if (hMove > 0.35) {
      ch4SkillState.faceAng = Math.atan2(hdy, hdx);
    }
    ch4SkillState.lastHx = run.x;
    ch4SkillState.lastHy = run.y;

    // 1. Клинок Дороги (greatsword)
    if (run.greatsword > 0) {
      run.greatswordFire = (run.greatswordFire || 0) - dt;
      if (run.greatswordFire <= 0) {
        const period = 1.45 * (run.rate || 1);
        const ang = pickDenseClusterAngle(run, 320 * (run.range || 1));
        spawnGreatswordWave(run, run.greatsword, ang, false);
        if (run.greatsword >= 5) {
          ch4SkillState.pendingWave = { t: 0.16, lv: run.greatsword, ang };
        }
        run.greatswordFire = period;
      }
    }
    if (ch4SkillState.pendingWave) {
      ch4SkillState.pendingWave.t -= dt;
      if (ch4SkillState.pendingWave.t <= 0) {
        const pw = ch4SkillState.pendingWave;
        ch4SkillState.pendingWave = null;
        spawnGreatswordWave(run, pw.lv, pw.ang, true);
      }
    }

    // Движение и попадания серпов «Клинка Дороги»
    for (let i = ch4SkillState.waves.length - 1; i >= 0; i--) {
      const wv = ch4SkillState.waves[i];
      wv.history.unshift({ x: wv.x, y: wv.y });
      if (wv.history.length > 5) wv.history.pop();

      const step = wv.speed * dt;
      wv.x += wv.ux * step;
      wv.y += wv.uy * step;
      wv.dist += step;

      // ТРИЗ #22 («Обратить вред в пользу»): на Ур.3+ серп не просто гасит вражеские шипы и перья, а отражает их обратно в стрелка бирюзово-золотым «Отражением Слова»! На Ур.4+ воспламеняет вражеские лужи смолы в «Багровый пал»!
      if (road && Array.isArray(road.hazards)) {
        for (let h = road.hazards.length - 1; h >= 0; h--) {
          const hz = road.hazards[h];
          if (wv.cutsProj && (hz.kind === 'scorpion_bolt' || hz.kind === 'feather_shot') && Math.hypot(hz.x - wv.x, hz.y - wv.y) < wv.halfW * 0.88) {
            spawnMaterialParticles(hz.x, hz.y, 'word', 6);
            addSlashBurst(hz.x, hz.y, wv.ang, 26, 'prism_cast', 0.18);
            let backTarget = (hz.foe && hz.foe.hp > 0) ? hz.foe : null;
            if (!backTarget && Array.isArray(run.enemies)) {
              let bd = 540;
              for (const cand of run.enemies) {
                if (cand && cand.hp > 0) {
                  const cd = Math.hypot(cand.x - hz.x, cand.y - hz.y);
                  if (cd < bd) { bd = cd; backTarget = cand; }
                }
              }
            }
            const rAng = backTarget ? Math.atan2((backTarget.y - 12) - hz.y, backTarget.x - hz.x) : wv.ang;
            const px0 = hz.x, py0 = hz.y;
            road.hazards.splice(h, 1);
            road.hazards.push({
              kind: 'reflected_bolt',
              x: px0,
              y: py0,
              vx: Math.cos(rAng) * 640,
              vy: Math.sin(rAng) * 640,
              dmg: Math.max(48, Math.round(wv.dmg * 2.8)),
              target: backTarget,
              trail: [],
              t: 1.35
            });
            if (typeof sfx === 'function') sfx('bolt');
          } else if (wv.lv >= 4 && hz.kind === 'puddle' && !hz.ignited && Math.hypot(hz.x - wv.x, hz.y - wv.y) < wv.halfW * 0.78 + hz.r * 0.6) {
            hz.ignited = true;
            hz.t = Math.max(hz.t, 3.2);
            hz.tick = 0.08;
            spawnMaterialParticles(hz.x, hz.y - 4, 'word', 5, { speed: 46, life: 0.25 });
            spawnMaterialParticles(hz.x, hz.y - 4, 'resin', 5, { round: true, speed: 44, vz: 76, life: 0.30 });
          }
        }
      }

      const px = -wv.uy, py = wv.ux;
      const foes = Array.isArray(run.enemies) ? run.enemies : [];
      for (let f = 0; f < foes.length; f++) {
        const foe = foes[f];
        if (!foe || foe.hp <= 0 || wv.hitSet.has(foe)) continue;
        const rx = foe.x - wv.x, ry = (foe.y - 8) - wv.y;
        const along = Math.abs(rx * wv.ux + ry * wv.uy);
        const lat = Math.abs(rx * px + ry * py);
        if (along < 30 + (foe.r || 12) && lat < wv.halfW * 0.78 + (foe.r || 12)) {
          wv.hitSet.add(foe);
          const mult = foe.road4VulnMult || 1.0;
          if (typeof hurtFn === 'function') hurtFn(foe, Math.round(wv.dmg * mult), 'greatsword');
          if (!foe.road4ActBoss) {
            const pushLen = foe.elite ? 6 : 14;
            slideMove(foe, wv.ux * pushLen, wv.uy * pushLen, foe.r || 11);
          }
          addSlashBurst(foe.x, foe.y - 14, wv.ang + wv.tilt, 28, 'word_hit', 0.20);
          spawnMaterialParticles(foe.x, foe.y - 14, 'word', 3, { speed: 52, life: 0.22, size: 2.6 });
          if (!wv.pierceAll && wv.hitSet.size >= 5) { wv.dist = wv.maxDist; break; }
        }
      }

      if (Math.random() < 0.55) {
        ch4SkillState.windStreaks.push({
          x: wv.x + (Math.random() - 0.5) * 34,
          y: wv.y + (Math.random() - 0.5) * 24,
          ux: wv.ux, uy: wv.uy, len: 22, col: '#8cdae2', t: 0.22, maxT: 0.22
        });
      }

      if (wv.dist >= wv.maxDist) ch4SkillState.waves.splice(i, 1);
    }

    // 2. Отпор Слова (mirrorblast)
    if (run.mirrorblast > 0) {
      run.mirrorblastFire = (run.mirrorblastFire || 0) - dt;
      if (run.mirrorblastFire <= 0) {
        const fired = spawnMirrorblastVolley(run, run.mirrorblast);
        run.mirrorblastFire = fired ? (1.85 * (run.rate || 1)) : 0.22;
      }
    }

    for (let i = ch4SkillState.shards.length - 1; i >= 0; i--) {
      const sh = ch4SkillState.shards[i];
      if (sh.target && sh.target.hp > 0) {
        sh.tx = sh.target.x;
        sh.ty = sh.target.y - 12;
      }
      sh.t += dt;
      const u = Math.min(1, sh.t / sh.dur);
      const inv = 1 - u;
      const x = inv * inv * sh.sx + 2 * inv * u * sh.cx + u * u * sh.tx;
      const y = inv * inv * sh.sy + 2 * inv * u * sh.cy + u * u * sh.ty;
      sh.x = x; sh.y = y;
      sh.trail.unshift({ x, y });
      if (sh.trail.length > 8) sh.trail.pop();

      if (u >= 1) {
        // Удар осколка Слова!
        const foes = Array.isArray(run.enemies) ? run.enemies : [];
        let primary = (sh.target && sh.target.hp > 0 && Math.hypot(sh.target.x - x, sh.target.y - 12 - y) < 54) ? sh.target : null;
        if (!primary) {
          let bd = 48;
          for (const foe of foes) {
            if (foe && foe.hp > 0) {
              const d = Math.hypot(foe.x - x, foe.y - 12 - y);
              if (d < bd) { bd = d; primary = foe; }
            }
          }
        }
        if (primary && typeof hurtFn === 'function') {
          const mult = primary.road4VulnMult || 1.0;
          hurtFn(primary, Math.round(sh.dmg * mult), 'mirrorblast');
          // ТРИЗ #5 Синергия «Охотничья Метка Слова»: помечаем опасную цель для Волчьей стаи на 4,2 с!
          primary._wordMarkUntil = run.t + 4.2;
          if (sh.lv >= 3 && !primary.road4ActBoss) {
            primary.stun = Math.max(primary.stun || 0, 0.55);
            if (primary._r4Anim) primary._r4Anim.windupUntil = 0;
          }
        }
        // На Ур.4–5 осколочный веер по соседям!
        if (sh.lv >= 4 && typeof hurtFn === 'function') {
          const splashR = sh.lv >= 5 ? 92 : 64;
          const splashDmg = Math.round(sh.dmg * (sh.lv >= 5 ? 0.62 : 0.45));
          for (const foe of foes) {
            if (foe && foe !== primary && foe.hp > 0 && Math.hypot(foe.x - x, foe.y - 12 - y) < splashR) {
              hurtFn(foe, Math.round(splashDmg * (foe.road4VulnMult || 1.0)), 'mirrorblast');
              if (sh.lv >= 5) foe._wordMarkUntil = run.t + 3.4;
            }
          }
        }
        addSlashBurst(x, y, Math.random() * 6.28, sh.lv >= 4 ? 36 : 24, 'prism_hit', 0.22);
        spawnMaterialParticles(x, y + 6, 'word', sh.lv >= 4 ? 7 : 4);
        ch4SkillState.shards.splice(i, 1);
      }
    }

    // 3. Боевой транс + «Скользящий шаг» (tranceLevel)
    const tLv = run.tranceLevel || 0;
    if (tLv > 0) {
      if (hMove > 0.6) {
        ch4SkillState.tranceCharge += dt;
        const need = Math.max(3.5, 5.8 - tLv * 0.45);
        if (ch4SkillState.tranceCharge >= need) {
          ch4SkillState.tranceCharge = 0;
          ch4SkillState.slipUntil = run.t + 0.72;
          // Мягкий прирост шага во время «Скользящего шага» и ветер Слова вокруг Миши
          addSlashBurst(run.x, run.y - 14, ch4SkillState.faceAng, 44, 'word_steel', 0.26);
          const foes = Array.isArray(run.enemies) ? run.enemies : [];
          const cutDmg = Math.round(24 + 16 * tLv);
          for (const foe of foes) {
            if (foe && foe.hp > 0 && Math.hypot(foe.x - run.x, foe.y - run.y) < 105) {
              if (typeof hurtFn === 'function') hurtFn(foe, cutDmg, 'greatsword');
            }
          }
          // ТРИЗ #5 Синергия «Хрустальный Вихрь» (Клинок Дороги 3+ и Боевой транс 2+): каждый «Скользящий шаг» выпускает тройной веер серпов!
          if ((run.greatsword || 0) >= 3 && tLv >= 2) {
            const baseA = pickDenseClusterAngle(run, 340 * (run.range || 1));
            for (const fanOff of [-0.42, 0, 0.42]) {
              spawnGreatswordWave(run, run.greatsword, baseA + fanOff, fanOff !== 0);
            }
          }
        }
      }
      const inSlip = run.t < ch4SkillState.slipUntil;
      if (inSlip && hMove > 0.3 && walkClear(run.x + hdx * 0.28, run.y + hdy * 0.28, 12)) {
        run.x += hdx * 0.28;
        run.y += hdy * 0.28;
      }
      if (hMove > 0.8 && (inSlip || Math.random() < 0.38)) {
        if (ch4SkillState.afterimages.length < 10) {
          ch4SkillState.afterimages.push({
            x: run.x - Math.cos(ch4SkillState.faceAng) * 6,
            y: run.y - Math.sin(ch4SkillState.faceAng) * 6,
            flip: Math.cos(ch4SkillState.faceAng) < 0,
            strong: inSlip,
            t: inSlip ? 0.26 : 0.17,
            maxT: inSlip ? 0.26 : 0.17
          });
        }
        if (ch4SkillState.windStreaks.length < 36) {
          ch4SkillState.windStreaks.push({
            x: run.x + (Math.random() - 0.5) * 18,
            y: run.y + (Math.random() - 0.5) * 8,
            ux: Math.cos(ch4SkillState.faceAng),
            uy: Math.sin(ch4SkillState.faceAng),
            len: inSlip ? 30 : 18,
            col: inSlip ? '#8cdae2' : '#cae0ef',
            t: 0.22,
            maxT: 0.22
          });
        }
      }
    }

    // Таймеры вспышек, силуэтов и ветровых штрихов
    for (let i = ch4SkillState.bursts.length - 1; i >= 0; i--) {
      ch4SkillState.bursts[i].t -= dt;
      if (ch4SkillState.bursts[i].t <= 0) ch4SkillState.bursts.splice(i, 1);
    }
    for (let i = ch4SkillState.afterimages.length - 1; i >= 0; i--) {
      ch4SkillState.afterimages[i].t -= dt;
      if (ch4SkillState.afterimages[i].t <= 0) ch4SkillState.afterimages.splice(i, 1);
    }
    for (let i = ch4SkillState.windStreaks.length - 1; i >= 0; i--) {
      ch4SkillState.windStreaks[i].t -= dt;
      if (ch4SkillState.windStreaks[i].t <= 0) ch4SkillState.windStreaks.splice(i, 1);
    }
  }

  // Изящный бритвенный серп-полумесяц с острыми рогами и градиентом энергии (FX-Designer Pass: никаких плоских D-долек!)
  function traceTaperedMoonPath(ctx, r, bellyFrac) {
    const aSpan = 1.24;
    const tipX = Math.cos(aSpan) * r;
    const tipY = Math.sin(aSpan) * r;
    const innerApex = Math.max(r * 0.34, r * (1 - bellyFrac));
    // Для квадратичной кривой Безье с концами (tipX, ±tipY) вершина при t=0.5 равна 0.5*tipX + 0.5*cpX = innerApex => cpX = 2*innerApex - tipX!
    const cpX = 2 * innerApex - tipX;
    ctx.beginPath();
    ctx.arc(0, 0, r, -aSpan, aSpan, false);
    ctx.quadraticCurveTo(cpX, 0, tipX, -tipY);
    ctx.closePath();
  }

  function drawCrescentSlash(ctx, x, y, ang, radius, thickness, colOuter, colMid, colCore, alpha) {
    const r = Math.max(12, radius);
    const belly = Math.min(0.42, Math.max(0.18, (thickness / r) * 0.82));
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    ctx.rotate(ang);

    // 1. Тёмно-стальной контрастный контур-шлейф
    ctx.fillStyle = colOuter;
    traceTaperedMoonPath(ctx, r + 2.5, Math.min(0.48, belly + 0.07));
    ctx.fill();

    // 2. Градиентное энергетическое тело полумесяца с острыми рогами
    const grad = ctx.createLinearGradient(r * 0.25, 0, r, 0);
    grad.addColorStop(0, 'rgba(26, 62, 76, 0.35)');
    grad.addColorStop(0.52, colMid);
    grad.addColorStop(1, colCore);
    ctx.fillStyle = grad;
    traceTaperedMoonPath(ctx, r, belly);
    ctx.fill();

    // 3. Раскалённая бритвенная передняя кромка + срывающиеся с рогов искры-перья
    ctx.strokeStyle = colCore;
    ctx.lineWidth = Math.max(1.8, thickness * 0.16);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, r - 1.2, -1.02, 1.02, false);
    ctx.stroke();

    ctx.strokeStyle = colMid;
    ctx.lineWidth = 1.6;
    for (const sgn of [-1, 1]) {
      const tx = Math.cos(1.22) * r, ty = sgn * Math.sin(1.22) * r;
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(tx - r * 0.26, ty + sgn * r * 0.08);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawCh4SkillsGround(ctx) {
    // Ветровые штрихи у ног Миши, волков и серпов
    for (const ws of ch4SkillState.windStreaks) {
      const p = ws.t / ws.maxT;
      ctx.save();
      ctx.globalAlpha = p * 0.58;
      ctx.strokeStyle = ws.col;
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ws.x, ws.y);
      ctx.lineTo(ws.x - ws.ux * ws.len * p, ws.y - ws.uy * ws.len * p);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawCh4SkillsOver(ctx, list, inView) {
    // 1. Бирюзово-серебряные силуэты «Боевого транса» позади Миши
    for (const ai of ch4SkillState.afterimages) {
      if (!inView(ai.x, ai.y)) continue;
      list.push({
        depth: ai.y - 3,
        draw: () => {
          const p = ai.t / ai.maxT;
          ctx.save();
          ctx.globalAlpha = p * (ai.strong ? 0.46 : 0.28);
          ctx.translate(ai.x, ai.y);
          if (ai.flip) ctx.scale(-1, 1);
          const grad = ctx.createLinearGradient(0, -56, 0, 2);
          grad.addColorStop(0, '#8cdae2');
          grad.addColorStop(0.6, '#cae0ef');
          grad.addColorStop(1, 'rgba(140, 218, 226, 0)');
          ctx.fillStyle = grad;
          // Чёткий силуэт фигуры в плаще в движении (без кругов и звёзд!)
          ctx.beginPath();
          ctx.arc(2, -46, 8, 0, Math.PI * 2);
          ctx.moveTo(-9, -36);
          ctx.lineTo(11, -36);
          ctx.lineTo(15, -6);
          ctx.lineTo(-14, -4);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      });
    }

    // 2. Летящие серпы «Клинка Дороги» с эхо-шлейфом
    for (const wv of ch4SkillState.waves) {
      if (!inView(wv.x, wv.y)) continue;
      list.push({
        depth: wv.y + 16,
        draw: () => {
          const lifeFade = 1 - Math.max(0, (wv.dist - wv.maxDist * 0.72) / (wv.maxDist * 0.28));
          for (let h = wv.history.length - 1; h >= 0; h--) {
            const hp = wv.history[h];
            const a = (1 - (h + 1) / (wv.history.length + 1)) * 0.28 * lifeFade;
            drawCrescentSlash(ctx, hp.x, hp.y, wv.ang, wv.halfW * 0.82, 18, 'rgba(18,36,44,0.2)', '#8cdae2', '#e8fcff', a);
          }
          drawCrescentSlash(ctx, wv.x, wv.y, wv.ang, wv.halfW * 0.86, 26, 'rgba(16,32,38,0.68)', '#8cdae2', '#ffffff', 0.94 * lifeFade);
        }
      });
    }

    // 3. Дуговые гранёные осколки «Отпора Слова» с ленточным двухцветным шлейфом
    for (const sh of ch4SkillState.shards) {
      if (sh.x === undefined || !inView(sh.x, sh.y)) continue;
      list.push({
        depth: sh.y + 22,
        draw: () => {
          if (sh.trail.length > 1) {
            for (let k = 0; k < sh.trail.length - 1; k++) {
              const a = sh.trail[k], b = sh.trail[k + 1];
              const ratio = 1 - k / sh.trail.length;
              ctx.save();
              ctx.lineCap = 'round';
              ctx.strokeStyle = k < 2 ? `rgba(233, 201, 131, ${0.72 * ratio})` : `rgba(140, 218, 226, ${0.65 * ratio})`;
              ctx.lineWidth = Math.max(1.5, 7.5 * ratio);
              ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
              ctx.restore();
            }
          }
          const prev = sh.trail[1] || { x: sh.sx, y: sh.sy };
          const ang = Math.atan2(sh.y - prev.y, sh.x - prev.x);
          ctx.save();
          ctx.translate(sh.x, sh.y);
          ctx.rotate(ang);
          // Гранёный вытянутый кристалл Слова (ромб-клинок, не звезда!)
          ctx.fillStyle = '#132830';
          ctx.beginPath();
          ctx.moveTo(14, 0); ctx.lineTo(-2, -6.5); ctx.lineTo(-11, 0); ctx.lineTo(-2, 6.5); ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#8cdae2';
          ctx.beginPath();
          ctx.moveTo(12, 0); ctx.lineTo(-1, -4.8); ctx.lineTo(-8.5, 0); ctx.lineTo(-1, 4.8); ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#fff7dc';
          ctx.beginPath();
          ctx.moveTo(10, 0); ctx.lineTo(0, -2.2); ctx.lineTo(-4, 0); ctx.lineTo(0, 2.2); ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      });
    }

    // 4. Боевые росчерки ударов (Клинок Дороги, расколы Слова, когти волков, удары врагов и боссов!)
    for (const br of ch4SkillState.bursts) {
      if (!inView(br.x, br.y)) continue;
      list.push({
        depth: br.y + 24,
        draw: () => {
          const p = br.t / br.maxT;
          const grow = 1 + (1 - p) * 0.28;
          if (br.kind === 'word_steel') {
            drawCrescentSlash(ctx, br.x, br.y, br.ang, br.radius * grow, 18, 'rgba(16,32,38,0.5)', '#8cdae2', '#ffffff', p * 0.85);
          } else if (br.kind === 'wolf_frost') {
            drawCrescentSlash(ctx, br.x, br.y, br.ang - 0.18, br.radius * grow, 15, 'rgba(18,34,44,0.55)', '#9ee7f0', '#ffffff', p * 0.92);
            drawCrescentSlash(ctx, br.x + 4, br.y + 5, br.ang + 0.18, br.radius * 0.82 * grow, 12, 'rgba(18,34,44,0.45)', '#cae0ef', '#ffffff', p * 0.82);
          } else if (br.kind === 'hound_ember') {
            drawCrescentSlash(ctx, br.x, br.y, br.ang + 0.35, br.radius * grow, 16, 'rgba(24,12,16,0.72)', '#ff8a3d', '#ffd9c8', p * 0.92);
            drawCrescentSlash(ctx, br.x, br.y, br.ang - 0.35, br.radius * 0.9 * grow, 14, 'rgba(24,12,16,0.65)', '#d2343f', '#ffe8d6', p * 0.86);
          } else if (br.kind === 'howl_wave') {
            // Серповидные звуковые дуги воя стаи (не замкнутые кольца!)
            for (let w = 0; w < 2; w++) {
              const r = (br.radius * (0.55 + (1 - p) * 0.85)) + w * 14;
              drawCrescentSlash(ctx, br.x, br.y, br.ang, r, 8, 'rgba(18,32,38,0.28)', w === 0 ? '#8cdae2' : '#e9c983', '#ffffff', p * 0.72);
            }
          } else if (br.kind === 'foe_bark') {
            drawCrescentSlash(ctx, br.x, br.y, br.ang, br.radius * grow, 14, 'rgba(20,12,16,0.68)', '#b83746', '#ffd9c8', p * 0.86);
          } else if (br.kind === 'foe_stone') {
            drawCrescentSlash(ctx, br.x, br.y, br.ang, br.radius * grow, 16, 'rgba(26,24,28,0.62)', '#cfc6c2', '#ffffff', p * 0.84);
          } else if (br.kind === 'foe_orc' || br.kind === 'boss_maul') {
            drawCrescentSlash(ctx, br.x, br.y, br.ang, br.radius * grow, br.kind === 'boss_maul' ? 30 : 18, 'rgba(20,12,14,0.75)', '#e04f38', '#ffe3c2', p * 0.92);
          } else {
            // Косой росчерк попадания / осколочный веер из 3 острых клиньев (без звёзд!)
            ctx.save();
            ctx.globalAlpha = p * 0.92;
            ctx.translate(br.x, br.y);
            ctx.rotate(br.ang);
            for (const off of [-0.45, 0, 0.45]) {
              ctx.save();
              ctx.rotate(off);
              ctx.fillStyle = off === 0 ? '#ffffff' : (br.kind === 'prism_hit' ? '#e9c983' : '#8cdae2');
              ctx.beginPath();
              ctx.moveTo(br.radius * grow, 0);
              ctx.lineTo(-br.radius * 0.45, -3.6);
              ctx.lineTo(-br.radius * 0.65, 0);
              ctx.lineTo(-br.radius * 0.45, 3.6);
              ctx.closePath();
              ctx.fill();
              ctx.restore();
            }
            ctx.restore();
          }
        }
      });
    }
  }

  window.MedvedevCh4Skills = {
    step: stepCh4Skills,
    reset: resetCh4SkillState
  };

  // 4. ЛЕВЕЛ-ДИЗАЙН ТРЁХ ЗЕМЕЛЬ: ПОЛЯНЫ, 6-СЛОЙНЫЕ ДОРОГИ С БОРДЮРНЫМ КАМНЕМ, ОРИЕНТИРЫ, ТАЙНИКИ, УЛИКИ И РАЗРУШАЕМОЕ
  const CLEARINGS = [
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
    { x: 700,  y: 1840, rx: 270, ry: 210, mat: 'ground_camp_earth' },
    { x: 1800, y: 1840, rx: 290, ry: 220, mat: 'ground_camp_earth' },
    { x: 2900, y: 1840, rx: 270, ry: 210, mat: 'ground_camp_earth' },
    { x: 700,  y: 1170, rx: 270, ry: 210, mat: 'ground_camp_earth' },
    { x: 1800, y: 1170, rx: 310, ry: 230, mat: 'ground_camp_earth' },
    { x: 2900, y: 1170, rx: 270, ry: 210, mat: 'ground_camp_earth' },
    { x: 2960, y: 1490, rx: 175, ry: 145, mat: 'ground_camp_earth' }
  ];

  const ROADS = [
    { id: 'f-main', w: 90, biome: 'forest', paved: true,  tufts: '#4a3236', p: [[1800, 6290], [1800, 6040], [1750, 5820], [1800, 5620], [1850, 5340], [1800, 4960], [1800, 4410]] },
    { id: 'f-west', w: 64, biome: 'forest', paved: false, tufts: '#4a3236', p: [[1770, 5890], [1360, 5780], [920, 5620], [760, 5340], [980, 5020], [1380, 4860], [1790, 4760]] },
    { id: 'f-east', w: 64, biome: 'forest', paved: false, tufts: '#4a3236', p: [[1820, 5610], [2220, 5510], [2540, 5380], [2820, 5140], [2560, 4880], [2180, 4680], [1810, 4560]] },
    { id: 's-main', w: 94, biome: 'shore',  paved: true,  tufts: '#8e7d62', p: [[1800, 2395], [1800, 2080], [1800, 1840], [1760, 1520], [1800, 1180], [1800, 610]] },
    { id: 's-west', w: 66, biome: 'shore',  paved: false, tufts: '#8e7d62', p: [[1790, 2190], [1240, 2040], [700, 1850], [660, 1480], [700, 1180], [620, 620]] },
    { id: 's-east', w: 66, biome: 'shore',  paved: false, tufts: '#8e7d62', p: [[1810, 2190], [2360, 2040], [2900, 1850], [2960, 1490], [2900, 1180], [2980, 620]] },
    { id: 's-cross', w: 58, biome: 'shore', paved: false, tufts: '#8e7d62', p: [[700, 1520], [1260, 1500], [1800, 1520], [2380, 1500], [2960, 1490]] }
  ];

  const ROAD_RIBBONS = ROADS.map((rd, idx) => {
    const pts = [];
    let acc = 0;
    for (let i = 1; i < rd.p.length; i++) {
      const [x1, y1] = rd.p[i - 1], [x2, y2] = rd.p[i];
      const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1;
      const steps = Math.ceil(len / 20);
      for (let s = 0; s < steps; s++) {
        const t = s / steps;
        pts.push({ x: x1 + dx * t, y: y1 + dy * t, tx: dx / len, ty: dy / len, nx: -dy / len, ny: dx / len, d: acc + len * t });
      }
      acc += len;
    }
    const last = rd.p[rd.p.length - 1];
    const prev = pts[pts.length - 1] || { tx: 0, ty: -1, nx: 1, ny: 0 };
    pts.push({ x: last[0], y: last[1], tx: prev.tx, ty: prev.ty, nx: prev.nx, ny: prev.ny, d: acc });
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
      stage: 0,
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
      bossSeals: [
        { stage: 0, actNum: 1, targetClock: 180, x: 1800, y: 4530, r: 68, hold: 0, used: false, title: 'Вызвать Хозяина леса' },
        { stage: 1, actNum: 2, targetClock: 360, x: 1800, y: 2630, r: 68, hold: 0, used: false, title: 'Вызвать Каменную Горгулью' },
        { stage: 2, actNum: 3, targetClock: 540, x: 1800, y: 980,  r: 68, hold: 0, used: false, title: 'Вызвать вожака Толстого' }
      ],
      wolfTracks: [],
      bossNodes: [],
      supplyDrop: null,
      fieldOffersDone: {},
      temperKillAcc: 0,
      temperRank: temperRankOf(readRoadTemper().xp),
      dogEvent: {
        x: 1800, y: 5620, progress: 0, rescued: false, active: false,
        wolfX: 1742, wolfY: 5636, wolfDist: 0, wolfFlip: false,
        wolfHowlT: 0, wolfHowlCd: 2.2, wolfBiteT: 0, wolfBiteCd: 0, patrolT: 0,
        rescueAnimT: 0
      },
      allies: [],
      packHowlCd: 6.5,
      packPincerCd: 3.6,
      packGuardCd: 0,
      hazards: [],
      airDrops: [],
      corpses: [],
      particles: [],
      pen: null,
      actBoss: null,
      shakeT: 0,
      shakeMag: 0,
      elitesDone: {},
      eventsDone: {},
      gifts: {},
      armorUntil: 0,
      revive2Granted: false,
      lastCheerAt: -30
    };

    // --- ЗЕМЛЯ 1: БАГРОВЫЙ ЛЕС ---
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

    for (let gy = 4520; gy <= 6240; gy += 195) {
      for (let gx = 240; gx <= 3360; gx += 215) {
        const tx = Math.round(gx + (hash2d(gx, gy) - 0.5) * 125);
        const ty = Math.round(gy + (hash2d(gy, gx) - 0.5) * 115);
        if (hash2d(gx + 17, gy) < 0.36) continue;
        if (distToAnyRoad(tx, ty) < 70) continue;
        if (Math.hypot(tx - 1800, ty - 6060) < 210) continue;
        if (Math.hypot(tx - 1800, ty - 5620) < 195) continue;
        if (Math.hypot(tx - 820, ty - 5540) < 185) continue;
        if (Math.hypot(tx - 760, ty - 5320) < 165) continue;
        if (Math.hypot(tx - 2540, ty - 5380) < 175) continue;
        if (st.trunks.some(t => Math.hypot(tx - t.x, ty - t.y) < 125)) continue;
        if (st.giants.some(g0 => Math.hypot(tx - g0.x, ty - g0.y) < 175)) continue;
        const hScale = 148 + Math.round(hash2d(tx, ty + 3) * 42);
        st.trunks.push({ x: tx, y: ty, r: 15, sightR: 23, h: hScale, isRetinue: false });
      }
    }

    for (let y = 4460; y <= 6360; y += 118) {
      st.borderTrees.push({ x: 56 + (hash2d(y, 1) * 44), y, h: 176 + (y % 3) * 14 });
      st.borderTrees.push({ x: W_WIDTH - 56 - (hash2d(y, 2) * 44), y, h: 176 + (y % 3) * 14 });
    }
    for (let x = 120; x <= W_WIDTH - 120; x += 124) {
      if (Math.abs(x - 1800) < 185) continue;
      st.borderTrees.push({ x, y: 6364 - (hash2d(x, 7) * 26), h: 182 });
    }

    [
      [1635, 5910], [1970, 5860], [1340, 5710], [2260, 5580], [960, 5460], [2740, 5280],
      [1580, 5230], [2040, 5210], [1140, 5040], [2440, 4980], [920, 4740], [2680, 4740],
      [1640, 4660], [1960, 4660]
    ].forEach(c => st.deadwoods.push({ x: c[0], y: c[1], r: 16, push: 0, fallen: false, fallAngle: 0, autoAt: 0 }));

    st.landmarks.push(
      { kind: 'prop_arch', x: 1800, y: 6340, h: 172, r: 0, alpha: 0.92 },
      { kind: 'lm_monolith', x: 820, y: 5560, h: 168, r: 28 },
      { kind: 'lm_bridge', x: 2540, y: 5380, h: 122, r: 0 }
    );

    // --- ЗЕМЛЯ 2: СТЕКЛЯННЫЙ ДВОР ---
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

    st.landmarks.push(
      { kind: 'lm_crystal_fountain', x: 1800, y: 3260, h: 198, r: 58 },
      // Сводчатые стеклянные галереи-оранжереи «Стеклянного дома» по флангам и у северного портика
      { kind: 'lm_glass_pavilion', x: 310,  y: 3740, h: 218, r: 52 },
      { kind: 'lm_glass_pavilion', x: 3290, y: 3740, h: 218, r: 52, flipX: true },
      { kind: 'lm_glass_pavilion', x: 310,  y: 3260, h: 224, r: 52 },
      { kind: 'lm_glass_pavilion', x: 3290, y: 3260, h: 224, r: 52, flipX: true },
      { kind: 'lm_glass_pavilion', x: 310,  y: 2780, h: 218, r: 52 },
      { kind: 'lm_glass_pavilion', x: 3290, y: 2780, h: 218, r: 52, flipX: true },
      { kind: 'lm_glass_pavilion', x: 1120, y: 2605, h: 198, r: 46 },
      { kind: 'lm_glass_pavilion', x: 2480, y: 2605, h: 198, r: 46, flipX: true },
      { kind: 'lm_winged', x: 1515, y: 4385, h: 132, r: 18 },
      { kind: 'lm_winged', x: 2085, y: 4385, h: 132, r: 18, flipX: true },
      { kind: 'lm_winged', x: 1515, y: 4015, h: 132, r: 18 },
      { kind: 'lm_winged', x: 2085, y: 4015, h: 132, r: 18, flipX: true },
      { kind: 'lm_winged', x: 2920, y: 3110, h: 144, r: 20, flipX: true },
      { kind: 'lm_winged', x: 1405, y: 2515, h: 134, r: 18 },
      { kind: 'lm_winged', x: 2195, y: 2515, h: 134, r: 18, flipX: true }
    );

    for (let y = 2580; y <= 3940; y += 170) {
      st.borderParapets.push({ x: 82, y, flip: (y % 340 === 0) });
      st.borderParapets.push({ x: W_WIDTH - 82, y, flip: (y % 340 !== 0) });
    }

    [
      [1625, 3860], [1975, 3860], [1625, 3440], [1975, 3440], [1625, 3080], [1975, 3080], [1625, 2660], [1975, 2660],
      [1180, 3365], [1420, 3365], [2180, 3365], [2420, 3365],
      [1180, 3155], [1420, 3155], [2180, 3155], [2420, 3155],
      [480,  3260], [1080, 3780], [2520, 3780], [3120, 3440]
    ].forEach(c => st.statues.push({ x: c[0], y: c[1], r: 17, state: 'sleep', wakeT: 0 }));

    // --- ЗЕМЛЯ 3: БЕРЕГ ОРКОВ ---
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

    [580, 1180, 1800, 2420, 3020].forEach((bx, idx) => {
      st.landmarks.push({ kind: 'lm_orc_boat', x: bx, y: 505 + (idx % 2) * 22, h: 142, r: 34, flipX: (idx % 2 === 1) });
      if (idx % 2 === 0) {
        st.landmarks.push({ kind: 'lm_bridge', x: bx + 88, y: 575, h: 92, r: 0 });
      }
    });

    [
      [1250, 2120], [2350, 2120], [450, 1520], [1280, 1540],
      [2320, 1540], [3150, 1520], [1300, 880], [2300, 880]
    ].forEach(rc => st.reefs.push({ x: rc[0], y: rc[1], r: 26 }));

    for (let x = 110; x <= 1310; x += 150) st.landmarks.push({ kind: 'prop_reef', x, y: 2445, h: 104, r: 0 });
    for (let x = 2290; x <= 3490; x += 150) st.landmarks.push({ kind: 'prop_reef', x, y: 2445, h: 104, r: 0, flipX: true });
    for (let y = 560; y <= 2320; y += 210) {
      st.landmarks.push({ kind: 'prop_reef', x: 58, y, h: 108, r: 0 });
      st.landmarks.push({ kind: 'prop_reef', x: W_WIDTH - 58, y, h: 108, r: 0, flipX: true });
    }

    [
      [1060, 4960], [2520, 4880], [1480, 3260], [440, 2960], [1800, 1520]
    ].forEach(sc => st.springs.push({ x: sc[0], y: sc[1], cd: 0 }));

    st.caches.push(
      { id: 'forest-cache', land: 0, x: 760,  y: 5320, guardKind: 'elite_stump',   guardTitle: 'Стража Монолита', state: 'idle', guard: null },
      { id: 'court-cache',  land: 1, x: 2920, y: 3260, guardKind: 'elite_guest',   guardTitle: 'Стража Галереи',  state: 'idle', guard: null },
      { id: 'shore-cache',  land: 2, x: 2960, y: 1480, guardKind: 'elite_glutton', guardTitle: 'Казначея Орды',   state: 'idle', guard: null }
    );

    // --- 120 ТАКТИЧЕСКИХ РАЗРУШАЕМЫХ ОБЪЕКТОВ ПО ВСЕМ ТРЁМ ЗЕМЛЯМ ---
    // 1. Багровый лес: 16 обозных телег + 22 взрывоопасных янтарных кокона смолы (38 объектов)
    [
      [1520, 6080], [2060, 6040], [1640, 5790], [2070, 5740], [1020, 5580], [2380, 5440],
      [1310, 5360], [2240, 5260], [640,  5420], [2860, 5060], [1540, 4840], [2140, 4760],
      [1180, 4780], [2440, 4720], [1590, 4560], [2010, 4560]
    ].forEach((c, idx) => st.breakables.push({
      id: 'fcart-' + idx, kind: 'brk_cart', mat: 'wood', x: c[0], y: c[1], r: 22, h: 92, hp: 2, maxHp: 2, hitT: 0, broken: false, flipX: (idx % 2 === 1)
    }));

    [
      [1685, 6160], [1935, 6130], [1450, 5940], [2140, 5910], [1220, 5790], [2340, 5680],
      [880,  5690], [2680, 5540], [720,  5160], [2940, 5240], [1530, 5490], [2060, 5470],
      [1670, 5140], [1940, 5120], [1060, 5180], [2540, 5040], [1370, 4940], [2250, 4920],
      [840,  4960], [2760, 4940], [1460, 4670], [2140, 4670]
    ].forEach((c, idx) => st.breakables.push({
      id: 'pod-' + idx, kind: 'brk_resin_pod', mat: 'resin', effect: 'resin_burst', x: c[0], y: c[1], r: 20, h: 82, hp: 2, maxHp: 2, hitT: 0, broken: false, flipX: (idx % 2 === 0)
    }));

    // 2. Стеклянный дом: 18 зеркальных хрустальных витрин (раскалываются осколками по врагам!) + 14 парных амфор + 10 скамей (42 объекта)
    [
      [1545, 3910], [2055, 3910], [1545, 3550], [2055, 3550], [1545, 2990], [2055, 2990],
      [1545, 2690], [2055, 2690], [1040, 3600], [2560, 3600], [1040, 2900], [2560, 2900],
      [610,  3430], [3010, 3430], [610,  3090], [3010, 3090], [1360, 3260], [2240, 3260]
    ].forEach((c, idx) => st.breakables.push({
      id: 'vitrine-' + idx, kind: 'brk_crystal_vitrine', mat: 'word', effect: 'glass_shatter', x: c[0], y: c[1], r: 21, h: 112, hp: 2, maxHp: 2, hitT: 0, broken: false, flipX: (c[0] > 1800)
    }));

    [
      [1680, 3810], [1920, 3810], [1650, 3360], [1950, 3360], [1650, 3160], [1950, 3160],
      [1680, 2760], [1920, 2760], [890,  3730], [2710, 3730], [890,  2770], [2710, 2770],
      [520,  3600], [3080, 2900]
    ].forEach((c, idx) => st.breakables.push({
      id: 'amphora-' + idx, kind: 'brk_marble_amphora', mat: 'stone', x: c[0], y: c[1], r: 19, h: 88, hp: 2, maxHp: 2, hitT: 0, broken: false, flipX: (idx % 2 === 1)
    }));

    [
      [1590, 3720], [2010, 3720], [1590, 3000], [2010, 3000],
      [1320, 3380], [2280, 3380], [1320, 3140], [2280, 3140],
      [980,  3260], [2640, 3260]
    ].forEach((c, idx) => st.breakables.push({
      id: 'bench-' + idx, kind: 'brk_bench_urn', mat: 'stone', x: c[0], y: c[1], r: 22, h: 94, hp: 2, maxHp: 2, hitT: 0, broken: false, flipX: (c[0] > 1800)
    }));

    // 3. Берег орков: 18 пороховых смоляных бочек (взрывают толпу орков!) + 14 кованых ларей орды + 8 телег (40 объектов)
    [
      [1650, 2140], [1950, 2140], [1520, 1890], [2080, 1890], [880,  1910], [2720, 1910],
      [540,  1760], [3060, 1760], [1610, 1610], [1990, 1610], [1080, 1500], [2520, 1500],
      [1520, 1240], [2080, 1240], [880,  1240], [2720, 1240], [1610, 820],  [1990, 820]
    ].forEach((c, idx) => st.breakables.push({
      id: 'keg-' + idx, kind: 'brk_orc_keg', mat: 'resin', effect: 'keg_boom', x: c[0], y: c[1], r: 19, h: 78, hp: 1, maxHp: 1, hitT: 0, broken: false, flipX: (idx % 2 === 1)
    }));

    [
      [1460, 2040], [2140, 2040], [700,  2010], [2900, 2010], [1160, 1760], [2440, 1760],
      [620,  1360], [2980, 1360], [1390, 1390], [2210, 1390], [700,  990],  [2900, 990],
      [1320, 680],  [2280, 680]
    ].forEach((c, idx) => st.breakables.push({
      id: 'ocrate-' + idx, kind: 'brk_orc_crate', mat: 'orc', richLoot: true, x: c[0], y: c[1], r: 22, h: 88, hp: 3, maxHp: 3, hitT: 0, broken: false, flipX: (idx % 2 === 0)
    }));

    [
      [1540, 2240], [2060, 2220], [960,  1680], [2640, 1680],
      [980,  1100], [2620, 1100], [1440, 620],  [2160, 620]
    ].forEach((c, idx) => st.breakables.push({
      id: 'scart-' + idx, kind: 'brk_cart', mat: 'wood', x: c[0], y: c[1], r: 22, h: 92, hp: 2, maxHp: 2, hitT: 0, broken: false, flipX: (idx % 2 === 1)
    }));

    st.stories.push(
      { id: 'st-monolith', x: 820,  y: 5560, r: 95, seen: false, text: 'Миша: Межевой камень Дороги весь в багровых корнях. За ним — старый тайник.' },
      { id: 'st-bridge',   x: 2540, y: 5380, r: 95, seen: false, text: 'Миша: Доски мостика крепкие, а янтарные коконы у тропы лопаются прямо во врагов.' },
      { id: 'st-fountain', x: 1800, y: 3260, r: 120, seen: false, text: 'Миша: Хрустальный атриум Стеклянного дома. Разобью витрины — осколки посекут статуй.' },
      { id: 'st-winged',   x: 2920, y: 3180, r: 110, seen: false, text: 'Миша: Крылатая статуя у стеклянной галереи указывает на запертый ларец.' },
      { id: 'st-camp',     x: 1800, y: 1850, r: 120, seen: false, text: 'Миша: В котлах булькает варево, а рядом пороховые бочки. Один выстрел — и полстана взлетит.' },
      { id: 'st-boats',    x: 1800, y: 560,  r: 130, seen: false, text: 'Миша: Вытащенные носом на песок лодки десанта. Отсюда пришёл вожак Толстый.' }
    );

    return st;
  }

  // ТРИЗ #15/#23 «Импульс Дороги»: мягкое сглаживание пауз без преждевременного ускорения Босса на 1-й попытке
  function advanceRoadMomentum(sec) {
    if (!road || road.clockPaused || road.actBoss || sec <= 0) return;
    const bossAt = road.stage === 0 ? 180 : (road.stage === 1 ? 360 : 540);
    const cap = bossAt - 4.0;
    if (road.clock < cap) {
      road.clock = Math.min(cap, road.clock + sec * 0.12);
    }
  }

  function isInsideBossPen(pen, x, y, pad = 0) {
    if (!pen) return true;
    const rx = Math.max(110, (pen.rx || pen.size * 0.5) - pad);
    const ry = Math.max(110, (pen.ry || pen.size * 0.46) - pad);
    const ndx = (x - pen.x) / rx;
    const ndy = (y - pen.y) / ry;
    return (ndx * ndx + ndy * ndy) <= 1.0;
  }

  // 5. ДВУХСЛОЙНАЯ ФИЗИКА И КАСАНИЕ ОБЪЕКТОВ
  function walkClear(x, y, r = 12) {
    if (!Number.isFinite(x + y)) return false;
    if (x < 96 + r || x > W_WIDTH - 96 - r) return false;
    if (y < 430 + r || y > W_HEIGHT - 88 - r) return false;
    if (y < 4400 + r && y > 4000 - r && (x < 1480 + r || x > 2120 - r)) return false;
    if (y < 2500 + r && y > 2380 - r && (x < 1380 + r || x > 2220 - r)) return false;
    if (!road) return true;

    for (const gt of road.gates) {
      if (gt.state !== 'open' && Math.abs(y - gt.y) < r + 15 && x >= gt.x1 - 50 && x <= gt.x2 + 50) return false;
    }
    if (road.pen && !isInsideBossPen(road.pen, x, y, r)) {
      return false;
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

  // Строго разрешённая микро-тряска <=2px, <=140ms ТОЛЬКО на выход и гибель босса (05-звук-FX-перф.md §4.3)
  function triggerBossMicroShake() {
    if (!road) return;
    road.shakeT = 0.14;
    road.shakeMag = 1.9;
  }

  // 6. ШЕСТИСЛОЙНЫЕ ДОРОГИ И ЧАНКОВЫЙ РЕНДЕР ЗЕМЛИ 384×384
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
        const wob = (hash2d(Math.floor(pt.d / 20), idx * 7 + (side === 1 ? 1 : 2)) - 0.5) * 16;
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

    const pad = 18;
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

    fillZone(0, 425, pat('ground_sea', '#546b66'));
    fillZone(420, 2385, pat('ground_sand', '#dfd1b4'));
    fillZone(2380, 2505, '#2b353c');
    fillZone(2500, 4005, pat('ground_marble', '#ece2de'));
    fillZone(4000, 4405, '#1d252e');
    fillZone(4400, 6432, pat('ground_forest_dark', '#6f5558'));

    // Парадная мраморная лестница из Стеклянного дома на Берег орков (y = 2380..2502, x = 1380..2220)
    if (ry0 < 2508 && ry0 + rh > 2376 && rx0 < 2245 && rx0 + rw > 1355) {
      c.save();
      c.fillStyle = 'rgba(134, 114, 84, 0.75)';
      c.fillRect(1366, 2380, 868, 122);
      c.fillStyle = pat('ground_marble', '#e8e0dc');
      c.fillRect(1380, 2380, 840, 122);
      for (let sy = 2392; sy <= 2492; sy += 20) {
        c.fillStyle = 'rgba(255, 252, 244, 0.55)';
        c.fillRect(1384, sy, 832, 3);
        c.fillStyle = 'rgba(54, 46, 52, 0.28)';
        c.fillRect(1384, sy + 3, 832, 4);
      }
      c.restore();
    }

    // Хрустальный Стеклянный мост над ущельем между Багровым лесом и Стеклянным домом (y = 4000..4402, x = 1480..2120)
    if (ry0 < 4408 && ry0 + rh > 3996 && rx0 < 2145 && rx0 + rw > 1455) {
      c.save();
      c.fillStyle = 'rgba(146, 120, 82, 0.82)';
      c.fillRect(1466, 4000, 668, 402);
      c.fillStyle = pat('ground_glass_mosaic', '#cfdce2');
      c.fillRect(1480, 4000, 640, 402);
      c.strokeStyle = 'rgba(214, 246, 252, 0.62)';
      c.lineWidth = 3;
      c.strokeRect(1490, 4004, 620, 394);
      c.restore();
    }

    for (const cl of CLEARINGS) {
      if (cl.x + cl.rx + 40 < rx0 || cl.x - cl.rx - 40 > rx0 + rw || cl.y + cl.ry + 40 < ry0 || cl.y - cl.ry - 40 > ry0 + rh) continue;
      const pMat = pat(cl.mat, cl.mat === 'ground_forest' ? '#d8c7c4' : '#b39c7e');
      c.save();
      c.fillStyle = pMat;
      c.globalAlpha = 0.38; traceOrganicBlob(c, cl.x, cl.y, cl.rx, cl.ry, 16); c.fill();
      c.globalAlpha = 0.72; traceOrganicBlob(c, cl.x, cl.y, cl.rx, cl.ry, 7);  c.fill();
      c.globalAlpha = 1.00; traceOrganicBlob(c, cl.x, cl.y, cl.rx, cl.ry, 0);  c.fill();
      c.restore();
    }

    if (ry0 < 5560 && ry0 + rh > 5200 && rx0 < 2760 && rx0 + rw > 2320) {
      c.save();
      c.lineCap = 'round';
      c.strokeStyle = 'rgba(38, 26, 30, 0.58)'; c.lineWidth = 48;
      c.beginPath(); c.moveTo(2390, 5260); c.quadraticCurveTo(2540, 5380, 2710, 5500); c.stroke();
      c.strokeStyle = 'rgba(72, 106, 104, 0.68)'; c.lineWidth = 24;
      c.beginPath(); c.moveTo(2390, 5260); c.quadraticCurveTo(2540, 5380, 2710, 5500); c.stroke();
      c.restore();
    }

    // ОРГАНИЧЕСКИЕ РУКОТВОРНЫЕ ДОРОГИ И ТРОПЫ ГЛАВЫ 4 (Producer Pass: без равномерных точек/шипов по линейке!)
    const pTrail = pat('ground_trail', '#a79b8e');
    for (const rib of ROAD_RIBBONS) {
      const pts = rib.points;
      let hit = false;
      for (let i = 0; i < pts.length; i += 3) {
        if (pts[i].x > rx0 - 105 && pts[i].x < rx0 + rw + 105 && pts[i].y > ry0 - 105 && pts[i].y < ry0 + rh + 105) { hit = true; break; }
      }
      if (!hit) continue;

      c.save();
      // Слой 1: Мягкая тёмная грунтовая растушёвка обочины
      c.fillStyle = rib.road.biome === 'forest' ? 'rgba(36, 22, 26, 0.26)' : 'rgba(68, 54, 38, 0.20)';
      traceRoadRibbon(c, rib, 14);
      c.fill();

      // Слой 2: Пятиступенчатый мягкий переход грунтового полотна (как эталон world-v013.js!)
      c.fillStyle = pTrail;
      for (const [exp, al] of [[11, 0.16], [7, 0.32], [3.5, 0.58], [0, 0.96]]) {
        traceRoadRibbon(c, rib, exp);
        c.globalAlpha = al;
        c.fill();
      }

      // Слой 3 и 4: Живые накатные колеи и редкие группы обветренных каменных плит у развилок и арок
      traceRoadRibbon(c, rib, 0);
      c.clip();
      c.globalAlpha = 1.0;

      c.strokeStyle = 'rgba(248, 240, 228, 0.11)';
      c.lineWidth = rib.road.w * 0.26;
      c.beginPath();
      pts.forEach((pt, idx) => { if (idx === 0) c.moveTo(pt.x, pt.y); else c.lineTo(pt.x, pt.y); });
      c.stroke();

      for (const side of [-1, 1]) {
        c.strokeStyle = 'rgba(42, 30, 25, 0.15)';
        c.lineWidth = rib.road.w * 0.14;
        c.beginPath();
        pts.forEach((pt, idx) => {
          const wob = (hash2d(idx, rib.index + (side > 0 ? 3 : 7)) - 0.5) * 3.5;
          const px = pt.x + pt.nx * (rib.road.w * 0.22 * side + wob);
          const py = pt.y + pt.ny * (rib.road.w * 0.22 * side + wob);
          if (idx === 0) c.moveTo(px, py); else c.lineTo(px, py);
        });
        c.stroke();
      }

      // Нерегулярные вросшие в землю каменные плиты старого тракта (естественными островками, без «разметки шоссе»!)
      if (rib.road.paved) {
        for (let i = 2; i < pts.length - 2; i += 3) {
          const cluster = Math.sin(i * 0.37 + rib.index * 1.9);
          if (cluster < 0.15) continue;
          const pt = pts[i];
          if (pt.x < rx0 - 40 || pt.x > rx0 + rw + 40 || pt.y < ry0 - 40 || pt.y > ry0 + rh + 40) continue;
          const ang = Math.atan2(pt.ty, pt.tx) + (hash2d(i, 41) - 0.5) * 0.18;
          const lat = (hash2d(i, 19) - 0.5) * rib.road.w * 0.44;
          const sw = 15 + hash2d(i, 23) * 12, sh = 10 + hash2d(i, 29) * 7;
          c.save();
          c.translate(pt.x + pt.nx * lat, pt.y + pt.ny * lat);
          c.rotate(ang);
          c.fillStyle = 'rgba(218, 210, 200, 0.22)';
          c.strokeStyle = 'rgba(58, 46, 42, 0.16)';
          c.lineWidth = 1;
          c.beginPath();
          if (c.roundRect) c.roundRect(-sw * 0.5, -sh * 0.5, sw, sh, 4);
          else c.rect(-sw * 0.5, -sh * 0.5, sw, sh);
          c.fill();
          c.stroke();
          c.restore();
        }
      }
      c.restore();

      // Слой 5: Редкие природные кустики травы и опавшие багровые листья / береговая галька (нерегулярно!)
      for (let i = 2; i < pts.length - 1; i++) {
        const pt = pts[i];
        if (pt.x < rx0 - 28 || pt.x > rx0 + rw + 28 || pt.y < ry0 - 28 || pt.y > ry0 + rh + 28) continue;
        for (const side of [-1, 1]) {
          const hVal = hash2d(i * 11 + (side > 0 ? 3 : 9), rib.index * 17 + 5);
          if (hVal < 0.74) continue;
          const edgeOff = (rib.road.w * 0.5 + 2 + (hVal - 0.74) * 28) * side;
          const ox = pt.x + pt.nx * edgeOff;
          const oy = pt.y + pt.ny * edgeOff;

          if (rib.road.biome === 'forest') {
            c.fillStyle = hVal > 0.88 ? 'rgba(150, 42, 54, 0.58)' : 'rgba(92, 30, 38, 0.50)';
            c.beginPath(); c.ellipse(ox, oy, 3.8, 2.0, hVal * 9, 0, Math.PI * 2); c.fill();
          } else {
            c.fillStyle = 'rgba(138, 126, 104, 0.42)';
            c.beginPath(); c.ellipse(ox, oy, 3.4, 2.2, hVal * 5, 0, Math.PI * 2); c.fill();
          }
        }
      }
    }

    // Хрустально-мраморные галереи и восьмигранный атриум «Стеклянного дома» (без серых полос-мишеней!)
    if (ry0 < 4010 && ry0 + rh > 2495) {
      const pGlassMosaic = pat('ground_glass_mosaic', '#cfd8dc');
      const drawCrystalGallery = (x, y, w, h) => {
        if (x + w < rx0 - 16 || x > rx0 + rw + 16 || y + h < ry0 - 16 || y > ry0 + rh + 16) return;
        c.save();
        // Латунно-бронзовый дворцовый бордюр с мягкой фаской
        c.fillStyle = 'rgba(134, 114, 84, 0.52)';
        c.fillRect(x - 6, y - 6, w + 12, h + 12);
        c.fillStyle = pGlassMosaic;
        c.fillRect(x, y, w, h);
        c.strokeStyle = 'rgba(255, 250, 236, 0.72)';
        c.lineWidth = 2;
        c.strokeRect(x + 4, y + 4, w - 8, h - 8);
        c.restore();
      };

      // Центральный Хрустальный Неф и поперечная Зеркальная Галерея
      drawCrystalGallery(1520, 2510, 560, 1480);
      drawCrystalGallery(390, 3110, 2820, 300);

      // Восьмигранный Хрустальный Атриум вокруг центрального фонтана (без серых кругов!)
      if (rx0 < 2140 && rx0 + rw > 1460 && ry0 < 3600 && ry0 + rh > 2920) {
        const traceOctagon = (rad) => {
          c.beginPath();
          for (let k = 0; k < 8; k++) {
            const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
            const px = 1800 + Math.cos(a) * rad;
            const py = 3260 + Math.sin(a) * rad * 0.90;
            if (k === 0) c.moveTo(px, py); else c.lineTo(px, py);
          }
          c.closePath();
        };
        c.save();
        c.fillStyle = 'rgba(134, 114, 84, 0.58)';
        traceOctagon(272); c.fill();
        c.fillStyle = pGlassMosaic;
        traceOctagon(264); c.fill();
        c.strokeStyle = 'rgba(196, 236, 244, 0.65)';
        c.lineWidth = 3;
        traceOctagon(250); c.stroke();
        c.restore();
      }

      if (road) {
        for (const rt of road.rotundas) {
          if (rt.x + 200 < rx0 || rt.x - 200 > rx0 + rw || rt.y + 210 < ry0 || rt.y - 210 > ry0 + rh) continue;
          c.save();
          c.fillStyle = 'rgba(134, 114, 84, 0.48)';
          c.beginPath();
          for (let k = 0; k < 8; k++) {
            const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
            const px = rt.x + Math.cos(a) * 184, py = rt.y + Math.sin(a) * 194;
            if (k === 0) c.moveTo(px, py); else c.lineTo(px, py);
          }
          c.closePath(); c.fill();
          c.fillStyle = pGlassMosaic;
          c.beginPath();
          for (let k = 0; k < 8; k++) {
            const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
            const px = rt.x + Math.cos(a) * 176, py = rt.y + Math.sin(a) * 186;
            if (k === 0) c.moveTo(px, py); else c.lineTo(px, py);
          }
          c.closePath(); c.fill();
          c.restore();
        }
      }
    }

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
    const pad = 18;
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

    if (y0 < 700 && y1 > 395) {
      const gWet = ctx.createLinearGradient(0, 420, 0, 690);
      gWet.addColorStop(0, 'rgba(62, 88, 84, 0.56)');
      gWet.addColorStop(0.55, 'rgba(112, 102, 84, 0.24)');
      gWet.addColorStop(1, 'rgba(165, 148, 118, 0.0)');
      ctx.fillStyle = gWet;
      ctx.fillRect(x0, 420, x1 - x0, 270);

      const t = animT || (performance.now() * 0.001);
      ctx.save();
      ctx.strokeStyle = 'rgba(242, 250, 248, 0.78)';
      ctx.lineWidth = 6;
      ctx.beginPath();
      for (let wx = x0; wx <= x1; wx += 36) {
        const wy = 422 + Math.sin(t * 2.1 + wx * 0.012) * 7 + Math.cos(t * 1.3 - wx * 0.025) * 3;
        if (wx === x0) ctx.moveTo(wx, wy); else ctx.lineTo(wx, wy);
      }
      ctx.stroke();
      ctx.strokeStyle = 'rgba(242, 250, 248, 0.36)';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      for (let wx = x0; wx <= x1; wx += 36) {
        const wy = 444 - Math.sin(t * 1.8 + wx * 0.015) * 5;
        if (wx === x0) ctx.moveTo(wx, wy); else ctx.lineTo(wx, wy);
      }
      ctx.stroke();
      ctx.restore();
    }

    if (y0 < 2525 && y1 > 2365) {
      const gCliff = ctx.createLinearGradient(0, 2380, 0, 2500);
      gCliff.addColorStop(0, '#5f5654');
      gCliff.addColorStop(1, '#9c8f7d');
      ctx.fillStyle = gCliff;
      ctx.fillRect(x0, 2380, x1 - x0, 120);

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
      ctx.fillStyle = '#f8f3ef';
      ctx.fillRect(1366, 2376, 22, 128);
      ctx.fillRect(2212, 2376, 22, 128);
      ctx.strokeStyle = '#383033'; ctx.lineWidth = 2.5;
      ctx.strokeRect(1366, 2376, 22, 128);
      ctx.strokeRect(2212, 2376, 22, 128);
    }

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

      ctx.fillStyle = '#5c4e56';
      ctx.fillRect(1495, 4000, 42, 400);
      ctx.fillRect(2063, 4000, 42, 400);

      const gGlass = ctx.createLinearGradient(1480, 4000, 2120, 4400);
      gGlass.addColorStop(0, 'rgba(240, 232, 238, 0.86)');
      gGlass.addColorStop(0.5, 'rgba(222, 234, 240, 0.76)');
      gGlass.addColorStop(1, 'rgba(242, 230, 234, 0.88)');
      ctx.fillStyle = gGlass;
      ctx.fillRect(1480, 4000, 640, 400);

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.58)';
      ctx.lineWidth = 2;
      for (let by = 4040; by < 4400; by += 45) {
        ctx.beginPath(); ctx.moveTo(1496, by); ctx.lineTo(2104, by); ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(130, 118, 126, 0.35)';
      ctx.beginPath(); ctx.moveTo(1690, 4000); ctx.lineTo(1690, 4400); ctx.moveTo(1910, 4000); ctx.lineTo(1910, 4400); ctx.stroke();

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

  // 7. КАНОНИЧЕСКИЕ ДОРОЖКИ ТЕЛЕГРАФОВ И БОЕВЫЕ ЗОНЫ (05-звук-FX-перф.md §4.1–4.2: БЕЗ «ПЕЙНТА», БЕЗ КРУГОВ И БЕЗ ЗВЁЗД!)
  function drawJaggedScarTrack(ctx, x1, y1, ux, uy, len, width, progress, animT, opts) {
    if (len < 12) return;
    const hw = width * 0.5;
    const ang = Math.atan2(uy, ux);
    const segs = Math.max(5, Math.min(18, Math.floor(len / 30)));
    const seed = Math.round((x1 + y1) * 0.1);

    ctx.save();
    ctx.translate(x1, y1);
    ctx.rotate(ang);

    const traceJaggedHull = (reachLen, halfW) => {
      ctx.beginPath();
      ctx.moveTo(0, -halfW * 0.42);
      for (let s = 1; s <= segs; s++) {
        const px = (reachLen * s) / segs;
        const taper = s === segs ? 0.30 : (0.80 + hash2d(s, seed) * 0.32);
        ctx.lineTo(px, -halfW * taper);
      }
      ctx.lineTo(reachLen + 6, 0);
      for (let s = segs; s >= 1; s--) {
        const px = (reachLen * s) / segs;
        const taper = s === segs ? 0.30 : (0.80 + hash2d(s + 31, seed) * 0.32);
        ctx.lineTo(px, halfW * taper);
      }
      ctx.lineTo(0, halfW * 0.42);
      ctx.closePath();
    };

    // 1. Тёмный обугленный шрам на земле (#140c10, alpha <= 0.38)
    ctx.fillStyle = 'rgba(20, 12, 16, 0.36)';
    traceJaggedHull(len, hw);
    ctx.fill();

    // 2. Растущая волна багрового накала (#963f4e -> #d2343f -> #ff7a5c)
    const fillLen = Math.max(18, len * Math.min(1, 0.22 + progress * 0.82));
    const grad = ctx.createLinearGradient(0, 0, fillLen, 0);
    grad.addColorStop(0, 'rgba(150, 63, 78, 0.42)');
    grad.addColorStop(0.65, `rgba(210, 52, 63, ${0.38 + progress * 0.34})`);
    grad.addColorStop(1, `rgba(255, 122, 92, ${0.52 + progress * 0.36})`);
    ctx.fillStyle = grad;
    traceJaggedHull(fillLen, hw * 0.68);
    ctx.fill();

    // 3. Органический разлом земли с короткими боковыми ответвлениями (без механической «пилы»!)
    ctx.strokeStyle = progress > 0.70 ? 'rgba(255, 220, 200, 0.82)' : 'rgba(255, 142, 116, 0.52)';
    ctx.lineWidth = Math.max(1.8, Math.min(3.4, width * 0.055));
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(4, 0);
    for (let s = 1; s <= segs; s++) {
      const px = (fillLen * s) / segs;
      const drift = (s === segs) ? 0 : ((hash2d(s * 7, seed + 3) - 0.5) * Math.min(12, hw * 0.42));
      ctx.lineTo(px, drift);
    }
    ctx.stroke();

    // 4. Объёмные заполненные боевые шевроны направления «>>>»
    const chevSpacing = Math.max(48, Math.min(98, width * 1.2));
    const scroll = (animT * 135) % chevSpacing;
    const chevH = Math.min(32, hw * 0.50);
    const chevThick = Math.max(7, Math.min(15, chevH * 0.48));
    ctx.fillStyle = progress > 0.68 ? 'rgba(255, 224, 204, 0.74)' : 'rgba(255, 152, 132, 0.44)';
    for (let d = 24 + scroll; d < len - 18; d += chevSpacing) {
      ctx.beginPath();
      ctx.moveTo(d + chevH * 0.55, 0);
      ctx.lineTo(d - chevH * 0.55, -chevH);
      ctx.lineTo(d - chevH * 0.55 + chevThick, -chevH);
      ctx.lineTo(d + chevH * 0.55 + chevThick, 0);
      ctx.lineTo(d - chevH * 0.55 + chevThick, chevH);
      ctx.lineTo(d - chevH * 0.55, chevH);
      ctx.closePath();
      ctx.fill();
    }

    if (opts?.tipFlare && progress > 0.45) {
      ctx.fillStyle = `rgba(255, 217, 200, ${0.42 + progress * 0.45})`;
      ctx.beginPath();
      ctx.moveTo(15, 0); ctx.lineTo(-2, -6); ctx.lineTo(-2, 6); ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // АРТ-ДИРЕКТОР (AIM3 КАНОН): тонка прицельная янтарная нить жала скорпиона с приоритетом толпы и обрезкой вокруг фигуры Миши!
  function getScorpionStingerOrigin(e) {
    const flip = e._r4Anim ? !!e._r4Anim.flip : (typeof g === 'object' && g ? g.x < e.x : false);
    return {
      x: e.x + (flip ? -3 : 3),
      y: e.y - 44
    };
  }

  function drawScorpionAimFilaments(ctx, animT) {
    if (!g || !Array.isArray(g.enemies)) return;
    const shooters = [];
    for (const e of g.enemies) {
      if (!e || e.hp <= 0 || e.road4Kind !== 'spitter' || !e.pendingSpit || (e.stun > 0)) continue;
      const ps = e.pendingSpit;
      const dHero = Math.hypot(e.x - g.x, e.y - g.y);
      if (dHero > 780) continue;
      shooters.push({ e, ps, score: ps.t * 240 + dHero * 0.34 });
    }
    if (!shooters.length) return;
    // Приоритет читаемости в толпе: яркими рисуем только 2 самых близких к выстрелу угрозы, остальные мягко приглушаем и укорачиваем!
    shooters.sort((a, b) => a.score - b.score);

    const hx = g.x, hy = g.y;
    for (let rank = 0; rank < shooters.length; rank++) {
      const { e, ps } = shooters[rank];
      const maxT = ps.maxT || 0.52;
      const prog = Math.max(0, Math.min(1, 1 - ps.t / maxT));
      const isLockNow = ps.t <= 0.14;
      const st = getScorpionStingerOrigin(e);

      // Спокойная первая половина прицела (×0.62) и бюджет толпы при 5–12 скорпионах одновременно
      const crowdAlpha = rank < 2 ? 1.0 : (rank < 4 ? 0.54 : 0.36);
      const phaseAlpha = isLockNow ? 1.0 : (0.52 + 0.48 * Math.min(1, prog / 0.78));
      const alpha = crowdAlpha * phaseAlpha;
      const widthScale = rank < 2 ? 1.0 : (rank < 4 ? 0.82 : 0.68);
      const angles = ps.twin ? [ps.baseA - 0.115, ps.baseA + 0.115] : [ps.baseA];

      ctx.save();
      // Обрезка по рамке корпуса Миши (AIM3 aimHeroBox: ни один пиксель прицельной нити не ложится поверх героя!)
      ctx.beginPath();
      ctx.rect(hx - 4000, hy - 4000, 8000, 8000);
      ctx.rect(hx - 14, hy - 34, 28, 50);
      ctx.clip('evenodd');

      for (const ang of angles) {
        const reach = rank >= 4 ? Math.min(118, ps.len * 0.42) : ps.len;
        if (reach < 18) continue;
        ctx.save();
        ctx.translate(st.x, st.y);
        ctx.rotate(ang);
        ctx.lineCap = 'round';

        const fadeStart = Math.max(0.15, Math.min(0.86, (reach - 18) / reach));
        const underGrad = ctx.createLinearGradient(6, 0, reach, 0);
        underGrad.addColorStop(0, `rgba(24, 9, 13, ${(0.56 * alpha).toFixed(3)})`);
        underGrad.addColorStop(fadeStart, `rgba(24, 9, 13, ${(0.46 * alpha).toFixed(3)})`);
        underGrad.addColorStop(1, 'rgba(24, 9, 13, 0)');
        ctx.strokeStyle = underGrad;
        ctx.lineWidth = (isLockNow ? 4.6 : 3.6) * widthScale;
        ctx.beginPath();
        ctx.moveTo(6, 0);
        ctx.lineTo(reach, 0);
        ctx.stroke();

        const coreGrad = ctx.createLinearGradient(6, 0, reach, 0);
        if (isLockNow) {
          coreGrad.addColorStop(0, `rgba(255, 246, 214, ${(0.96 * alpha).toFixed(3)})`);
          coreGrad.addColorStop(fadeStart, `rgba(255, 196, 118, ${(0.88 * alpha).toFixed(3)})`);
          coreGrad.addColorStop(1, 'rgba(255, 152, 82, 0)');
        } else {
          coreGrad.addColorStop(0, `rgba(255, 174, 92, ${(0.88 * alpha).toFixed(3)})`);
          coreGrad.addColorStop(fadeStart, `rgba(228, 76, 62, ${(0.72 * alpha).toFixed(3)})`);
          coreGrad.addColorStop(1, 'rgba(210, 52, 58, 0)');
        }
        ctx.strokeStyle = coreGrad;
        ctx.lineWidth = (isLockNow ? 2.6 : (1.65 + 0.55 * prog)) * widthScale;
        ctx.beginPath();
        ctx.moveTo(6, 0);
        ctx.lineTo(reach, 0);
        ctx.stroke();

        // Тонкая янтарная капля-импульс у самого кончика жала (без тяжёлых дорожных шевронов!)
        if (rank < 4) {
          const pulseX = 10 + ((animT * 96 + e.x * 0.13) % 34);
          ctx.fillStyle = isLockNow ? `rgba(255, 250, 224, ${0.95 * alpha})` : `rgba(255, 198, 118, ${0.78 * alpha})`;
          ctx.beginPath();
          ctx.moveTo(pulseX + 5, 0);
          ctx.lineTo(pulseX - 2, -1.9 * widthScale);
          ctx.lineTo(pulseX - 2, 1.9 * widthScale);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }
      ctx.restore();
    }
  }

  function drawImpactFissureShadow(ctx, tx, ty, r, progress, withRockTeeth) {
    ctx.save();
    const gSh = ctx.createRadialGradient(tx, ty, 3, tx, ty, r);
    gSh.addColorStop(0, `rgba(20, 12, 16, ${0.28 + progress * 0.34})`);
    gSh.addColorStop(0.68, `rgba(150, 63, 78, ${0.14 + progress * 0.26})`);
    gSh.addColorStop(1, 'rgba(20, 12, 16, 0)');
    ctx.fillStyle = gSh;
    ctx.beginPath();
    ctx.ellipse(tx, ty, r, r * 0.74, 0, 0, Math.PI * 2);
    ctx.fill();

    const prongs = r > 70 ? 10 : 6;
    const seed = Math.round(tx * 0.13 + ty * 0.07);
    ctx.strokeStyle = progress > 0.70 ? 'rgba(255, 168, 132, 0.86)' : 'rgba(210, 52, 63, 0.56)';
    ctx.lineWidth = r > 70 ? 3.2 : 2.2;
    ctx.lineCap = 'round';
    for (let k = 0; k < prongs; k++) {
      const a = (k / prongs) * Math.PI * 2 + hash2d(k, seed) * 0.42;
      const reach = r * (0.32 + progress * 0.68);
      const midR = reach * 0.55;
      const jag = (k % 2 === 0 ? 1 : -1) * 0.18;
      ctx.beginPath();
      ctx.moveTo(tx + Math.cos(a) * 5, ty + Math.sin(a) * 3.8);
      ctx.lineTo(tx + Math.cos(a + jag) * midR, ty + Math.sin(a + jag) * midR * 0.74);
      ctx.lineTo(tx + Math.cos(a) * reach, ty + Math.sin(a) * reach * 0.74);
      ctx.stroke();

      // Вздыбленные каменные зубья кратера от удара Босса!
      if (withRockTeeth) {
        const px = tx + Math.cos(a) * (r * 0.72);
        const py = ty + Math.sin(a) * (r * 0.54);
        const th = (14 + (k % 3) * 6) * progress;
        ctx.fillStyle = '#261a18';
        ctx.beginPath();
        ctx.moveTo(px - 7, py + 2); ctx.lineTo(px + Math.cos(a) * 6, py - th - 2); ctx.lineTo(px + 7, py + 2); ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#9c8e82';
        ctx.beginPath();
        ctx.moveTo(px - 5, py + 1); ctx.lineTo(px + Math.cos(a) * 5, py - th); ctx.lineTo(px + 5, py + 1); ctx.closePath();
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawAmbient(ctx, cam, w, h, animT) {
    if (!road) return;
    const t = animT || (performance.now() * 0.001);

    // Атмосферная жизнь 3 биомов + косые солнечные лучи сводов «Стеклянного дома»
    if (cam.y < 4020 && cam.y + h > 2490) {
      ctx.save();
      const beamTop = Math.max(2505, cam.y - 40);
      const beamBot = Math.min(3995, cam.y + h + 40);
      if (beamBot > beamTop) {
        for (let bIdx = 0; bIdx < 5; bIdx++) {
          const bx = 540 + bIdx * 620 + Math.sin(t * 0.45 + bIdx) * 28;
          if (bx + 260 < cam.x || bx - 140 > cam.x + w) continue;
          const gBeam = ctx.createLinearGradient(bx - 60, beamTop, bx + 180, beamBot);
          gBeam.addColorStop(0, 'rgba(214, 246, 255, 0.14)');
          gBeam.addColorStop(0.5, 'rgba(255, 247, 222, 0.09)');
          gBeam.addColorStop(1, 'rgba(214, 246, 255, 0.02)');
          ctx.fillStyle = gBeam;
          ctx.beginPath();
          ctx.moveTo(bx - 45, beamTop);
          ctx.lineTo(bx + 85, beamTop);
          ctx.lineTo(bx + 235, beamBot);
          ctx.lineTo(bx + 95, beamBot);
          ctx.closePath();
          ctx.fill();
        }
      }
      ctx.restore();
    }

    ctx.save();
    for (let i = 0; i < 16; i++) {
      const seed = i * 97 + 13;
      const cycle = (t * 0.28 + hash2d(seed, 1) * 10) % 1;
      const px = cam.x + ((hash2d(seed, 2) * 1.4 * w + Math.sin(t * 1.3 + i) * 26) % Math.max(1, w));
      const py = cam.y + ((hash2d(seed, 3) * h + cycle * 140) % Math.max(1, h));
      if (py > 4400) {
        ctx.globalAlpha = 0.50 * Math.sin(cycle * Math.PI);
        ctx.fillStyle = (i % 2 === 0) ? '#9e2f3e' : '#68242e';
        ctx.beginPath(); ctx.ellipse(px, py, 3.8, 2.1, t + i, 0, Math.PI * 2); ctx.fill();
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
        ctx.globalAlpha = 0.36 * (1 - ph);
        ctx.fillStyle = '#f5efe6';
        ctx.beginPath();
        ctx.arc(ca.x + Math.sin(t * 3 + k * 2) * 8, ca.y - 38 - ph * 34, 6 + ph * 9, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    // Камни Вызова Рубежа (ТРИЗ #15/#23: игрок у арки может вызвать Босса земли сразу за 2,0 с удержания, не ожидая таймер!)
    if (!road.actBoss && !road.clockPaused && Array.isArray(road.bossSeals)) {
      for (const sl of road.bossSeals) {
        if (sl.used || sl.stage !== road.stage) continue;
        ctx.save();
        const pulse = 1 + Math.sin(t * 3.4) * 0.035;
        // Мягкое свечение швов Слова вокруг восьмигранной дорожной плиты (строго архитектурная каменная плита со стрелами >>>, без рун и оккультизма!)
        const gPlinth = ctx.createRadialGradient(sl.x, sl.y, 10, sl.x, sl.y, sl.r * 1.28 * pulse);
        gPlinth.addColorStop(0, 'rgba(140, 218, 226, 0.34)');
        gPlinth.addColorStop(0.65, 'rgba(213, 173, 90, 0.18)');
        gPlinth.addColorStop(1, 'rgba(213, 173, 90, 0)');
        ctx.fillStyle = gPlinth;
        ctx.beginPath(); ctx.ellipse(sl.x, sl.y, sl.r * 1.28 * pulse, sl.r * 0.96 * pulse, 0, 0, Math.PI * 2); ctx.fill();

        // Тёсаная каменная межевая плита Дороги с фаской и тенью (органично вписана в брусчатку тропы!)
        ctx.translate(sl.x, sl.y);
        ctx.fillStyle = 'rgba(14, 16, 20, 0.34)';
        ctx.beginPath();
        ctx.ellipse(2, 4, sl.r * 0.70, sl.r * 0.50, 0, 0, Math.PI * 2);
        ctx.fill();

        const gStone = ctx.createLinearGradient(0, -sl.r * 0.48, 0, sl.r * 0.48);
        gStone.addColorStop(0, 'rgba(76, 74, 80, 0.94)');
        gStone.addColorStop(0.55, 'rgba(48, 49, 56, 0.95)');
        gStone.addColorStop(1, 'rgba(32, 34, 40, 0.96)');
        ctx.fillStyle = gStone;
        ctx.strokeStyle = '#1b1d22';
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
          const px = Math.cos(a) * sl.r * 0.66;
          const py = Math.sin(a) * sl.r * 0.47;
          if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Инкрустированный бронзово-бирюзовый кант и два шеврона рубежа (>>> вверх к арке)
        ctx.strokeStyle = sl.hold > 0 ? '#8cdae2' : 'rgba(218, 180, 102, 0.85)';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
          const px = Math.cos(a) * sl.r * 0.54;
          const py = Math.sin(a) * sl.r * 0.38;
          if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.stroke();

        for (let cIdx = 0; cIdx < 2; cIdx++) {
          const cyOff = 7 - cIdx * 10 - ((t * 12) % 6) * 0.3;
          ctx.strokeStyle = cIdx === 0 ? '#8cdae2' : '#ffe6a3';
          ctx.lineWidth = 2.6;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.beginPath();
          ctx.moveTo(-12, cyOff + 5);
          ctx.lineTo(0, cyOff - 4);
          ctx.lineTo(12, cyOff + 5);
          ctx.stroke();
        }
        ctx.restore();

        if (sl.hold > 0) {
          drawPushArc(ctx, sl.x, sl.y, 38, sl.hold / 2.0);
        }
      }
    }

    // ТРИЗ #3/#30 Живое природное кольцо арены активного Босса (вместо квадратного забора из 44 копий!)
    if (road.pen) {
      const pen = road.pen;
      const rx = pen.rx || pen.size * 0.5;
      const ry = pen.ry || pen.size * 0.46;
      ctx.save();
      if (pen.style === 'thorn') {
        // Сплетённый вал живых багровых корней с пульсирующими прожилками древесного сока
        for (let ring = 0; ring < 2; ring++) {
          ctx.strokeStyle = ring === 0 ? 'rgba(34, 14, 20, 0.86)' : 'rgba(124, 38, 52, 0.72)';
          ctx.lineWidth = ring === 0 ? 18 : 7;
          ctx.beginPath();
          for (let s = 0; s <= 64; s++) {
            const a = (s / 64) * Math.PI * 2;
            const wob = Math.sin(a * 9 + ring * 1.7) * 8 + Math.cos(a * 5 - t * 1.6) * 3;
            const px = pen.x + Math.cos(a) * (rx + wob);
            const py = pen.y + Math.sin(a) * (ry + wob * 0.8);
            if (s === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.stroke();
        }
        // Светящиеся янтарно-алые капли сока вдоль корневого вала
        for (let k = 0; k < 20; k++) {
          const a = (k / 20) * Math.PI * 2 + Math.sin(t + k) * 0.02;
          const px = pen.x + Math.cos(a) * rx;
          const py = pen.y + Math.sin(a) * ry;
          ctx.fillStyle = (k % 2 === 0) ? 'rgba(255, 174, 96, 0.65)' : 'rgba(224, 68, 84, 0.62)';
          ctx.beginPath(); ctx.ellipse(px, py, 6, 2.5, a + Math.PI * 0.5, 0, Math.PI * 2); ctx.fill();
        }
      } else if (pen.style === 'marble') {
        // Изящный бордюр ротонды из тёмного порфира и бегущие по дуге серебристые ленты рассечения ветра Горгульи
        ctx.strokeStyle = 'rgba(58, 48, 58, 0.72)';
        ctx.lineWidth = 14;
        ctx.beginPath(); ctx.ellipse(pen.x, pen.y, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = 'rgba(244, 236, 238, 0.75)';
        ctx.lineWidth = 3.5;
        ctx.beginPath(); ctx.ellipse(pen.x, pen.y, rx - 3, ry - 3, 0, 0, Math.PI * 2); ctx.stroke();
        for (let wIdx = 0; wIdx < 6; wIdx++) {
          const a0 = t * 1.35 + (wIdx / 6) * Math.PI * 2;
          ctx.strokeStyle = (wIdx % 2 === 0) ? 'rgba(224, 79, 95, 0.55)' : 'rgba(255, 255, 255, 0.65)';
          ctx.lineWidth = 3.0;
          ctx.beginPath();
          ctx.ellipse(pen.x, pen.y, rx + 5, ry + 5, 0, a0, a0 + 0.42);
          ctx.stroke();
        }
      } else {
        // Орочий боевой круг: мягкая вытоптанная песчаная бровка + одиночные тугие канаты с тенью между валунами и жаровнями
        ctx.strokeStyle = 'rgba(72, 52, 34, 0.22)';
        ctx.lineWidth = 26;
        ctx.beginPath(); ctx.ellipse(pen.x, pen.y, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
        const posts = 12;
        for (let k = 0; k < posts; k++) {
          const a1 = (k / posts) * Math.PI * 2;
          const a2 = ((k + 1) / posts) * Math.PI * 2;
          const x1 = pen.x + Math.cos(a1) * rx, y1 = pen.y + Math.sin(a1) * ry - 12;
          const x2 = pen.x + Math.cos(a2) * rx, y2 = pen.y + Math.sin(a2) * ry - 12;
          const mx = (x1 + x2) * 0.5, my = (y1 + y2) * 0.5 + 10;
          // Мягкая тень каната на песке
          ctx.strokeStyle = 'rgba(28, 20, 14, 0.24)';
          ctx.lineWidth = 4.5;
          ctx.beginPath(); ctx.moveTo(x1, y1 + 12); ctx.quadraticCurveTo(mx, my + 12, x2, y2 + 12); ctx.stroke();
          // Просмолённый канат
          ctx.strokeStyle = '#5c422a';
          ctx.lineWidth = 4.2;
          ctx.beginPath(); ctx.moveTo(x1, y1); ctx.quadraticCurveTo(mx, my, x2, y2); ctx.stroke();
          ctx.strokeStyle = '#8e6b48';
          ctx.lineWidth = 1.4;
          ctx.beginPath(); ctx.moveTo(x1, y1 - 1); ctx.quadraticCurveTo(mx, my - 1, x2, y2 - 1); ctx.stroke();
        }
      }
      ctx.restore();
    }

    // Следы лап Волчьей стаи (морозные серебристые отпечатки Волчицы и тлеющие угольные следы Чёрного пса)
    if (road.wolfTracks && road.wolfTracks.length) {
      for (const trk of road.wolfTracks) {
        const a = Math.max(0, Math.min(1, trk.t / trk.maxT));
        ctx.save();
        ctx.globalAlpha = a * 0.62;
        ctx.translate(trk.x, trk.y);
        ctx.rotate(trk.ang);
        ctx.fillStyle = trk.frost ? '#9ee7f0' : '#ff8a3d';
        for (const sgn of [-1, 1]) {
          ctx.beginPath();
          ctx.ellipse(sgn * 3, sgn * 3.8, 3.4, 2.1, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    // Живые корни-сосуды от «Узлов Янтарного Сердца» к Хозяину леса (показывают источник его Древесного Панциря!)
    if (road.actBoss && road.actBoss.road4ActBoss === 1 && Array.isArray(g?.enemies)) {
      const b0 = road.actBoss;
      const nodes = g.enemies.filter(n => n && n.hp > 0 && n.road4Kind === 'boss_root_node');
      if (nodes.length > 0) {
        ctx.save();
        for (const nd of nodes) {
          const pulse = 0.55 + Math.sin(t * 7 + nd.x) * 0.25;
          ctx.strokeStyle = `rgba(92, 24, 34, 0.78)`;
          ctx.lineWidth = 9;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(nd.x, nd.y);
          ctx.quadraticCurveTo((nd.x + b0.x) * 0.5, (nd.y + b0.y) * 0.5 + 24, b0.x, b0.y);
          ctx.stroke();
          ctx.strokeStyle = `rgba(255, 176, 84, ${pulse})`;
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.moveTo(nd.x, nd.y);
          ctx.quadraticCurveTo((nd.x + b0.x) * 0.5, (nd.y + b0.y) * 0.5 + 24, b0.x, b0.y);
          ctx.stroke();
        }
        // Защитное янтарное кольцо Древесного Панциря под Хозяином леса
        ctx.strokeStyle = 'rgba(255, 186, 92, 0.72)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.ellipse(b0.x, b0.y + 4, 62, 42, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Светлое мшистое пятно спасения Чёрного пса (активно сразу при подходе на Поляну Волчицы!)
    const de = road.dogEvent;
    if (!de.rescued && road.stage === 0) {
      ctx.save();
      const pulse = 1 + Math.sin(t * 3.2) * 0.04;
      const gSpot = ctx.createRadialGradient(de.x, de.y, 12, de.x, de.y, 96 * pulse);
      gSpot.addColorStop(0, 'rgba(255, 246, 218, 0.50)');
      gSpot.addColorStop(0.75, 'rgba(140, 218, 226, 0.25)');
      gSpot.addColorStop(1, 'rgba(140, 218, 226, 0)');
      ctx.fillStyle = gSpot;
      ctx.beginPath(); ctx.ellipse(de.x, de.y + 4, 96 * pulse, 72 * pulse, 0, 0, Math.PI * 2); ctx.fill();
      if (de.progress > 0) {
        drawPushArc(ctx, de.x, de.y - 36, 30, de.progress / 3.8);
      }
      ctx.restore();
    }

    // Бурлящие и парящие лужи кипящей похлёбки у опрокинутых котлов
    for (const c of road.cauldrons) {
      if (c.puddleT > 0) {
        const fade = Math.min(1, c.puddleT * 0.5);
        ctx.save();
        ctx.globalAlpha = fade;
        const gStew = ctx.createRadialGradient(c.x + 14, c.y + 20, 8, c.x + 14, c.y + 20, 68);
        gStew.addColorStop(0, 'rgba(218, 128, 38, 0.78)');
        gStew.addColorStop(0.7, 'rgba(156, 86, 28, 0.56)');
        gStew.addColorStop(1, 'rgba(110, 58, 20, 0)');
        ctx.fillStyle = gStew;
        ctx.beginPath(); ctx.ellipse(c.x + 14, c.y + 20, 68, 45, 0.18, 0, Math.PI * 2); ctx.fill();
        // Пузыри и пар над разлитым варевом
        for (let bIdx = 0; bIdx < 4; bIdx++) {
          const ph = (t * 1.9 + bIdx * 0.25) % 1;
          const bx = c.x + 14 + Math.cos(bIdx * 2.1 + c.x) * 32;
          const by = c.y + 20 + Math.sin(bIdx * 1.7) * 18;
          ctx.fillStyle = `rgba(255, 224, 150, ${(1 - ph) * 0.65})`;
          ctx.beginPath(); ctx.arc(bx, by, 2.5 + ph * 4, 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();
      }
    }

    // КАТАСТРОФИЧЕСКИЙ ВЫДОХ ХОЗЯИНА ЛЕСА: вихрь багровой листвы и спор + 4 прохладные спасительные тени за стволами!
    const b = road.actBoss;
    if (b && b.road4ActBoss === 1 && b.breathWindup > 0 && road.pen) {
      const p = 1.0 - (b.breathWindup / b.breathMax);
      const half = road.pen.size * 0.5;
      ctx.save();
      const gPollen = ctx.createRadialGradient(b.x, b.y, 24, b.x, b.y, half * (0.38 + p * 0.88));
      gPollen.addColorStop(0, `rgba(196, 36, 54, ${0.26 + p * 0.34})`);
      gPollen.addColorStop(0.65, `rgba(148, 28, 44, ${0.18 + p * 0.24})`);
      gPollen.addColorStop(1, 'rgba(90, 16, 28, 0.04)');
      ctx.fillStyle = gPollen;
      ctx.fillRect(road.pen.x - half, road.pen.y - half, road.pen.size, road.pen.size);

      // Закрученный ураган багровых листьев и раскалённых спор вокруг Хозяина леса
      for (let k = 0; k < 34; k++) {
        const spiralR = 36 + ((k * 19 + t * (140 + p * 180)) % (half * 0.92));
        const spiralA = k * 1.17 + t * (2.4 + p * 2.6) - spiralR * 0.006;
        const lx = b.x + Math.cos(spiralA) * spiralR;
        const ly = b.y + Math.sin(spiralA) * spiralR * 0.82;
        ctx.fillStyle = (k % 3 === 0) ? 'rgba(255, 196, 152, 0.82)' : 'rgba(220, 52, 68, 0.72)';
        ctx.beginPath();
        ctx.ellipse(lx, ly, 5.5, 2.6, spiralA + 1.2, 0, Math.PI * 2);
        ctx.fill();
      }

      // 4 чётких укрытия-тени за стволами свиты с обтекающими линиями ветра
      for (const tr of b.giant.retinue) {
        const vx = tr.x - b.x, vy = tr.y - b.y;
        const len = Math.hypot(vx, vy) || 1;
        const ux = vx / len, uy = vy / len;
        const px = -uy, py = ux;
        const gSafe = ctx.createLinearGradient(tr.x, tr.y, tr.x + ux * 168, tr.y + uy * 168);
        gSafe.addColorStop(0, 'rgba(224, 252, 244, 0.86)');
        gSafe.addColorStop(1, 'rgba(140, 218, 226, 0.28)');
        ctx.fillStyle = gSafe;
        ctx.beginPath();
        ctx.moveTo(tr.x + px * 24, tr.y + py * 24);
        ctx.lineTo(tr.x + ux * 168 + px * 54, tr.y + uy * 168 + py * 54);
        ctx.lineTo(tr.x + ux * 168 - px * 54, tr.y + uy * 168 - py * 54);
        ctx.lineTo(tr.x - px * 24, tr.y - py * 24);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.68)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(tr.x + px * 25, tr.y + py * 25);
        ctx.lineTo(tr.x + ux * 165 + px * 54, tr.y + uy * 165 + py * 54);
        ctx.moveTo(tr.x - px * 25, tr.y - py * 25);
        ctx.lineTo(tr.x + ux * 165 - px * 54, tr.y + uy * 165 - py * 54);
        ctx.stroke();
      }
      ctx.restore();
    }

    // ЗЕРКАЛЬНЫЙ ЗАЛ — БОСС 2 КАМЕННАЯ ГОРГУЛЬЯ: живое зеркальное отражение в хрустальном полу + телеграфы всех 5 действий и Зеркальных Двойников!
    if (b && b.road4ActBoss === 2 && b.hp > 0) {
      // 1. Зеркальное отражение Горгульи в полированном мозаичном полу Зеркального зала!
      const reflZ = b._curZ ?? 34;
      const reflFrame = b._curFrame ?? 2;
      const reflFlip = b._curFlip ?? false;
      const reflAlpha = b.stunT > 0 ? 0.10 : Math.max(0.10, 0.22 - reflZ * 0.0012);
      ctx.save();
      const gRefl = ctx.createRadialGradient(b.x, b.y + 18, 8, b.x, b.y + 18, 74);
      gRefl.addColorStop(0, 'rgba(140, 218, 226, 0.18)');
      gRefl.addColorStop(1, 'rgba(140, 218, 226, 0)');
      ctx.fillStyle = gRefl;
      ctx.beginPath(); ctx.ellipse(b.x, b.y + 18, 72, 34, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      drawAtlasFrame(ctx, 'atlas_boss_gargoyle', reflFrame, b.x, b.y + 20 + reflZ * 0.36, 224, {
        flipX: reflFlip, sx: 0.94, sy: -0.46, shadow: false, alpha: reflAlpha, tintColor: '#8cdae2', tintAlpha: 0.38
      });

      // 2. Полоса Соколиного Пике
      if (b.diveState === 'aim') {
        const aimMax = b.aimMaxT || 1.38;
        const p = Math.max(0, Math.min(1, 1.0 - (b.diveTimer / aimMax)));
        drawJaggedScarTrack(ctx, b.x, b.y, b.ux, b.uy, 740, 184, p, t, { tipFlare: true });
      }
      // 3. Зона приземления «Каменный Прыжок» (растущий мраморный разлом + сходящаяся тень сверху)
      else if (b.diveState === 'pounce_leap' && b.slamTx !== undefined) {
        const p = Math.max(0, Math.min(1, 1.0 - (b.diveTimer / (b.pounceMaxT || 0.90))));
        drawImpactFissureShadow(ctx, b.slamTx, b.slamTy, 114, p, true);
        ctx.save();
        ctx.strokeStyle = `rgba(140, 218, 226, ${0.28 + p * 0.45})`;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.ellipse(b.slamTx, b.slamTy, 112 * (0.35 + 0.65 * p), 82 * (0.35 + 0.65 * p), 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      // 4. «Хрустальный Резонанс Зала» (Фаза II: 3 призматических луча преломления, блокируемые целыми мраморными колоннами!)
      else if (b.diveState === 'resonance_charge' || b.diveState === 'resonance_sweep') {
        const isLive = b.diveState === 'resonance_sweep';
        const baseA = b.resAngle || 0;
        const chargeP = isLive ? 1.0 : Math.max(0, Math.min(1, 1 - (b.diveTimer / 1.10)));
        for (let k = 0; k < 3; k++) {
          const ba = baseA + (k * Math.PI * 2) / 3;
          const bux = Math.cos(ba), buy = Math.sin(ba);
          let beamLen = 470;
          let hitCol = null;
          if (b.rotunda && Array.isArray(b.rotunda.cols)) {
            for (const col of b.rotunda.cols) {
              if (col.broken) continue;
              const rx = col.x - b.x, ry = col.y - b.y;
              const along = rx * bux + ry * buy;
              const perp = Math.abs(rx * (-buy) + ry * bux);
              if (along > 24 && along < beamLen && perp < col.r + 14) {
                beamLen = along;
                hitCol = col;
              }
            }
          }
          ctx.save();
          ctx.translate(b.x, b.y - 12);
          ctx.rotate(ba);
          ctx.lineCap = 'round';
          if (!isLive) {
            ctx.strokeStyle = `rgba(24, 18, 28, ${0.32 + chargeP * 0.25})`;
            ctx.lineWidth = 10;
            ctx.beginPath(); ctx.moveTo(22, 0); ctx.lineTo(beamLen, 0); ctx.stroke();
            ctx.strokeStyle = chargeP > 0.75 ? 'rgba(255, 240, 206, 0.88)' : `rgba(140, 218, 226, ${0.35 + chargeP * 0.45})`;
            ctx.lineWidth = 2.4 + chargeP * 2.2;
            ctx.beginPath(); ctx.moveTo(22, 0); ctx.lineTo(beamLen, 0); ctx.stroke();
          } else {
            const bGrad = ctx.createLinearGradient(18, 0, beamLen, 0);
            bGrad.addColorStop(0, 'rgba(255, 244, 216, 0.95)');
            bGrad.addColorStop(0.35, 'rgba(140, 218, 226, 0.88)');
            bGrad.addColorStop(0.85, 'rgba(224, 86, 104, 0.80)');
            bGrad.addColorStop(1, 'rgba(224, 86, 104, 0.15)');
            ctx.strokeStyle = 'rgba(24, 14, 24, 0.48)';
            ctx.lineWidth = 22;
            ctx.beginPath(); ctx.moveTo(18, 0); ctx.lineTo(beamLen, 0); ctx.stroke();
            ctx.strokeStyle = bGrad;
            ctx.lineWidth = 13;
            ctx.beginPath(); ctx.moveTo(18, 0); ctx.lineTo(beamLen, 0); ctx.stroke();
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 4.2;
            ctx.beginPath(); ctx.moveTo(18, 0); ctx.lineTo(beamLen - 6, 0); ctx.stroke();
          }
          ctx.restore();
          if (isLive && hitCol) {
            addSlashBurst(hitCol.x - bux * 12, hitCol.y - 14 - buy * 12, ba + Math.PI * 0.5, 26, 'prism_hit', 0.10);
          }
        }
      }
    }

    // Призматические дорожки «Зеркальных Двойников» Горгульи (узкие бирюзово-алые лучи — сразу отличаются от настоящего Пике!)
    if (Array.isArray(g?.enemies)) {
      for (const ph of g.enemies) {
        if (!ph || ph.hp <= 0 || ph.road4Kind !== 'mirror_phantom' || ph.phState !== 'charge') continue;
        const p = Math.max(0, Math.min(1, 1 - ph.phTimer / (ph.phMaxT || 1.32)));
        ctx.save();
        ctx.translate(ph.x, ph.y);
        ctx.rotate(Math.atan2(ph.uy, ph.ux));
        const reach = ph.phLen || 580;
        ctx.fillStyle = `rgba(18, 28, 36, ${0.22 + p * 0.16})`;
        ctx.fillRect(10, -17, reach, 34);
        const pg = ctx.createLinearGradient(10, 0, reach * (0.28 + 0.72 * p), 0);
        pg.addColorStop(0, `rgba(140, 218, 226, ${0.42 + p * 0.36})`);
        pg.addColorStop(0.7, `rgba(224, 92, 112, ${0.34 + p * 0.36})`);
        pg.addColorStop(1, 'rgba(224, 92, 112, 0)');
        ctx.fillStyle = pg;
        ctx.fillRect(10, -11, reach * (0.28 + 0.72 * p), 22);
        ctx.strokeStyle = p > 0.76 ? 'rgba(255, 248, 224, 0.90)' : 'rgba(176, 242, 248, 0.68)';
        ctx.lineWidth = 2.0;
        ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(reach * (0.35 + 0.65 * p), 0); ctx.stroke();
        ctx.restore();
      }
    }

    // Дорожки телеграфов стрелков, элит, корней, бурелома и стай горгулят
    for (const hz of road.hazards) {
      if (hz.kind === 'puddle') {
        if (hz.ignited) {
          // ТРИЗ #22 «Багровый пал»: воспламенённая смола больше не вредит Мише, а выжигает врагов золотисто-бирюзовым жаром!
          const gFire = ctx.createRadialGradient(hz.x, hz.y, 4, hz.x, hz.y, hz.r * 1.08);
          gFire.addColorStop(0, 'rgba(255, 240, 168, 0.84)');
          gFire.addColorStop(0.52, 'rgba(255, 134, 56, 0.66)');
          gFire.addColorStop(0.84, 'rgba(140, 218, 226, 0.34)');
          gFire.addColorStop(1, 'rgba(140, 218, 226, 0)');
          ctx.fillStyle = gFire;
          ctx.beginPath(); ctx.ellipse(hz.x, hz.y, hz.r * 1.06, hz.r * 0.78, 0, 0, Math.PI * 2); ctx.fill();
          for (let fIdx = 0; fIdx < 5; fIdx++) {
            const ph = (t * 3.4 + fIdx * 0.21 + hz.x * 0.01) % 1;
            const fx = hz.x + Math.cos(fIdx * 1.3 + t * 2) * hz.r * 0.48;
            const fy = hz.y + Math.sin(fIdx * 1.7) * hz.r * 0.28 - ph * 18;
            ctx.fillStyle = (fIdx % 2 === 0) ? `rgba(255, 226, 132, ${(1 - ph) * 0.88})` : `rgba(140, 218, 226, ${(1 - ph) * 0.78})`;
            ctx.beginPath();
            ctx.moveTo(fx - 4, fy + 6);
            ctx.lineTo(fx, fy - 7 - ph * 6);
            ctx.lineTo(fx + 4, fy + 6);
            ctx.closePath();
            ctx.fill();
          }
        } else {
          // Компактное полупрозрачное пятно янтарной смолы (без гигантских красных клякс на пол-экрана!)
          const fade = Math.min(1, hz.t * 0.75);
          ctx.save();
          ctx.globalAlpha = fade;
          const gPud = ctx.createRadialGradient(hz.x, hz.y, 3, hz.x, hz.y, hz.r);
          gPud.addColorStop(0, 'rgba(218, 98, 44, 0.56)');
          gPud.addColorStop(0.58, 'rgba(154, 44, 48, 0.38)');
          gPud.addColorStop(1, 'rgba(72, 20, 26, 0)');
          ctx.fillStyle = gPud;
          ctx.beginPath(); ctx.ellipse(hz.x, hz.y, hz.r, hz.r * 0.72, 0, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = 'rgba(255, 186, 106, 0.34)';
          ctx.lineWidth = 1.2;
          ctx.beginPath(); ctx.ellipse(hz.x, hz.y, hz.r * 0.76, hz.r * 0.54, 0, 0, Math.PI * 2); ctx.stroke();
          for (let bIdx = 0; bIdx < 2; bIdx++) {
            const ph = (t * 2.0 + bIdx * 0.48 + hz.x * 0.01) % 1;
            ctx.fillStyle = `rgba(255, 212, 134, ${(1 - ph) * 0.58})`;
            ctx.beginPath();
            ctx.arc(hz.x + Math.cos(bIdx * 2.9) * hz.r * 0.36, hz.y + Math.sin(bIdx * 2.9) * hz.r * 0.24 - ph * 4, 1.6 + ph * 2.0, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }
      } else if (hz.kind === 'crack') {
        const p = 1.0 - (hz.windup / (hz.maxW || 0.82));
        drawJaggedScarTrack(ctx, hz.x1, hz.y1, hz.ux, hz.uy, hz.len, hz.w, p, t, { tipFlare: true });
      } else if (hz.kind === 'roots') {
        const dx = hz.x2 - hz.x1, dy = hz.y2 - hz.y1;
        const len = Math.hypot(dx, dy) || 1;
        if (!hz.active) {
          const p = 1.0 - (hz.windup / 0.9);
          drawJaggedScarTrack(ctx, hz.x1, hz.y1, dx / len, dy / len, len, hz.w, p, t);
        } else {
          drawJaggedScarTrack(ctx, hz.x1, hz.y1, dx / len, dy / len, len, hz.w * 0.85, 1.0, t);
        }
      } else if (hz.kind === 'fall_shadow') {
        const dx = hz.x2 - hz.x1, dy = hz.y2 - hz.y1;
        const len = Math.hypot(dx, dy) || 1;
        const p = 1.0 - Math.min(1, hz.windup);
        drawJaggedScarTrack(ctx, hz.x1, hz.y1, dx / len, dy / len, len, hz.w, p, t);
      } else if (hz.kind === 'flock') {
        const p = hz.active ? 1.0 : (1.0 - hz.windup / 0.85);
        drawJaggedScarTrack(ctx, hz.x1, hz.y1, hz.ux, hz.uy, hz.len, hz.w, p, t);
      } else if (hz.kind === 'pollen_wave') {
        // Рваный веер шквала спор без плоского круга
        const prog = 1 - hz.t / 0.48;
        ctx.save();
        for (let k = 0; k < 18; k++) {
          const a = (k / 18) * Math.PI * 2 + prog * 0.5;
          const r = 60 + prog * 370;
          drawCrescentSlash(ctx, hz.x + Math.cos(a) * r, hz.y + Math.sin(a) * r * 0.82, a, 38, 14, 'rgba(30,10,16,0.25)', '#d2343f', '#ffd9c8', hz.t * 1.4);
        }
        ctx.restore();
      } else if (hz.kind === 'crater_scar') {
        drawImpactFissureShadow(ctx, hz.x, hz.y, hz.r, Math.min(1, hz.t * 0.8), hz.r >= 80);
      }
    }

    // Зубчатые трещины приземления навесных булыжников, семян и прыжка Толстого
    for (const ad of road.airDrops) {
      const p = 1.0 - Math.max(0, ad.t / ad.maxT);
      drawImpactFissureShadow(ctx, ad.tx, ad.ty, ad.r, p);
    }

    // Прицельные янтарные нити скорпионов (с приоритетом толпы и обрезкой вокруг Миши)
    drawScorpionAimFilaments(ctx, t);

    drawCh4SkillsGround(ctx);
  }

  // 8. ОТРИСОВКА ОБЪЕКТОВ И 16-КАДРОВЫХ (4×4) ПЕРСОНАЖЕЙ С ТЕНЬЮ, ВЫСОТОЙ Z, ВСПЫШКОЙ И ОБВОДОМ ЭЛИТ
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

    if (opts?.eliteOutline) {
      const em = getTintMask(name, '#c94b5a', eliteMasks);
      if (em) {
        for (const [ox, oy] of [[-2, 0], [2, 0], [0, -2], [0, 2]]) {
          ctx.drawImage(em, -drawW * 0.5 + ox, -drawH * anchorY + oy, drawW, drawH);
        }
      }
    }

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

    if (opts?.tintColor) {
      const tm = getTintMask(atlasName, opts.tintColor, atlasEliteMasks);
      if (tm) {
        ctx.save();
        ctx.globalAlpha *= (opts.tintAlpha ?? 0.35);
        ctx.drawImage(tm, sxCell, syCell, ATLAS_CELL, ATLAS_CELL, dx, dy, cellDrawSize, cellDrawSize);
        ctx.restore();
      }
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

  // Рендерер 16-кадрового атласа 4×4 (256×256 на ячейку, опора стоп y=230/256 = 0.8984!)
  function drawAtlasFrame(ctx, atlasName, frameIdx, x, y, cellDrawSize, opts) {
    const im = imgs[atlasName];
    if (!im || !im._ready) return false;
    const f = Math.max(0, Math.min(15, frameIdx | 0));
    const sxCell = (f % ATLAS_COLS) * ATLAS_CELL;
    const syCell = ((f / ATLAS_COLS) | 0) * ATLAS_CELL;
    const anchorY = opts?.anchorY ?? (230 / 256);
    const z = opts?.z || 0;

    ctx.save();
    if (opts?.alpha !== undefined && opts.alpha < 0.999) ctx.globalAlpha = opts.alpha;

    // Контактная тень на земле (сжимается при прыжке/полёте на высоте z; усилена для белых мраморных врагов на светлом полу!)
    if (opts?.shadow !== false) {
      const shScale = Math.max(0.45, 1 - z / 160);
      const baseAlpha = opts?.stoneRim ? 0.50 : 0.38;
      ctx.fillStyle = `rgba(14, 18, 24, ${baseAlpha * shScale})`;
      ctx.beginPath();
      ctx.ellipse(
        x + 1,
        y + 2,
        cellDrawSize * (opts?.shadowRx ?? 0.22) * shScale,
        Math.max(4.5, cellDrawSize * (opts?.shadowRy ?? 0.085) * shScale),
        0, 0, Math.PI * 2
      );
      ctx.fill();
    }

    ctx.translate(x, y - z);
    if (opts?.flipX) ctx.scale(-1, 1);
    if (opts?.rot) ctx.rotate(opts.rot);
    if (opts?.sx || opts?.sy) ctx.scale(opts.sx || 1, opts.sy || 1);

    const dx = -cellDrawSize * 0.5;
    const dy = -cellDrawSize * anchorY;

    if (opts?.eliteOutline) {
      const em = getTintMask(atlasName, opts.outlineColor || '#c94b5a', atlasEliteMasks);
      if (em) {
        for (const [ox, oy] of [[-2, 0], [2, 0], [0, -2], [0, 2]]) {
          ctx.drawImage(em, sxCell, syCell, ATLAS_CELL, ATLAS_CELL, dx + ox, dy + oy, cellDrawSize, cellDrawSize);
        }
      }
    } else if (opts?.stoneRim) {
      // ТРИЗ #32 Оптический контраст: тонкий порфирово-графитовый силуэтный кант отделяет белые мраморные статуи от светлого пола Стеклянного двора!
      const sm = getTintMask(atlasName, '#2b2433', atlasStoneRimMasks);
      if (sm) {
        ctx.save();
        ctx.globalAlpha *= 0.62;
        for (const [ox, oy] of [[-1.6, 0], [1.6, 0], [0, -1.6], [0, 1.6]]) {
          ctx.drawImage(sm, sxCell, syCell, ATLAS_CELL, ATLAS_CELL, dx + ox, dy + oy, cellDrawSize, cellDrawSize);
        }
        ctx.restore();
      }
    }

    ctx.drawImage(im, sxCell, syCell, ATLAS_CELL, ATLAS_CELL, dx, dy, cellDrawSize, cellDrawSize);

    if (opts?.tintColor) {
      const tm = getTintMask(atlasName, opts.tintColor, atlasEliteMasks);
      if (tm) {
        ctx.save();
        ctx.globalAlpha *= (opts.tintAlpha ?? 0.35);
        ctx.drawImage(tm, sxCell, syCell, ATLAS_CELL, ATLAS_CELL, dx, dy, cellDrawSize, cellDrawSize);
        ctx.restore();
      }
    }

    if (opts?.whiteFlash > 0) {
      const wm = getTintMask(atlasName, '#ffffff', atlasWhiteMasks);
      if (wm) {
        ctx.globalAlpha = Math.min(0.72, opts.whiteFlash);
        ctx.drawImage(wm, sxCell, syCell, ATLAS_CELL, ATLAS_CELL, dx, dy, cellDrawSize, cellDrawSize);
      }
    }

    ctx.restore();
    return true;
  }

  function drawPushArc(ctx, x, y, r, ratio) {
    if (ratio <= 0.01) return;
    ctx.save();
    ctx.strokeStyle = 'rgba(18, 28, 32, 0.72)'; ctx.lineWidth = 6.5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.min(1, ratio) * Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#8cdae2'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.min(1, ratio) * Math.PI * 2); ctx.stroke();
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

  // 9. ПОЛНАЯ Y-СОРТИРОВКА СЦЕНЫ СО ВСЕМИ 16-КАДРОВЫМИ АНИМАЦИЯМИ И FX
  function drawScene(ctx, cam, w, h, heroInfo, actors) {
    const list = actors ? actors.slice() : [];
    if (!road) {
      list.sort((a, b) => a.depth - b.depth);
      for (const a of list) a.draw();
      return;
    }

    const shakeActive = road.shakeT > 0;
    if (shakeActive) {
      ctx.save();
      const s = road.shakeMag * (road.shakeT / 0.14);
      ctx.translate((Math.random() - 0.5) * 2 * s, (Math.random() - 0.5) * 2 * s);
    }

    const vx0 = cam.x - 230, vx1 = cam.x + w + 230;
    const vy0 = cam.y - 260, vy1 = cam.y + h + 260;
    const inView = (x, y) => x >= vx0 && x <= vx1 && y >= vy0 && y <= vy1;
    const hx = heroInfo?.x ?? 1800, hy = heroInfo?.y ?? 6050;
    const nowS = performance.now() * 0.001;

    // 1. 3-кадровая последовательная гибель врагов (кадры 13 -> 14 -> 15 из их 16-кадрового атласа!)
    for (const cp of road.corpses) {
      if (!inView(cp.x, cp.y)) continue;
      list.push({
        depth: cp.y - 14,
        draw: () => {
          const age = cp.age;
          const frame = age < 0.15 ? 13 : (age < 0.34 ? 14 : 15);
          const fade = age > 0.64 ? Math.max(0, 1 - (age - 0.64) / 0.31) : 1.0;
          const flash = age < 0.09 ? 0.52 : 0;
          drawAtlasFrame(ctx, cp.atlas, frame, cp.x, cp.y + 4, cp.size, {
            flipX: cp.flipX, alpha: fade, whiteFlash: flash,
            shadowRx: 0.28, shadowRy: 0.08
          });
        }
      });
    }

    // 2. Вековые стволы и опушка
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

    // 3. Великаны Леса
    for (const gObj of road.giants) {
      if (gObj.awake || !inView(gObj.x, gObj.y)) continue;
      if (gObj.defeated) {
        list.push({
          depth: gObj.y - 4,
          draw: () => drawAtlasFrame(ctx, 'atlas_boss_forest', 15, gObj.x, gObj.y + 12, 236)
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

    // 4. Интерактивные сухостои и вырывающиеся из земли шипы корней Хозяина леса!
    for (const dw of road.deadwoods) {
      if (!inView(dw.x, dw.y)) continue;
      if (!dw.fallen) {
        list.push({
          depth: dw.y,
          draw: () => {
            drawSpriteCentered(ctx, 'prop_deadwood', dw.x, dw.y + 8, 126, { anchorY: 0.90 });
            if (dw.push > 0) drawPushArc(ctx, dw.x, dw.y, 28, dw.push / 0.18);
          }
        });
      } else {
        list.push({
          depth: dw.y - 6,
          draw: () => drawSpriteCentered(ctx, 'prop_fallen_log', dw.x + Math.cos(dw.fallAngle) * 75, dw.y + Math.sin(dw.fallAngle) * 75, 106, { rot: dw.fallAngle * 0.35, anchorY: 0.65 })
        });
      }
    }

    for (const hz of road.hazards) {
      if (hz.kind === 'roots' && hz.active) {
        const dx = hz.x2 - hz.x1, dy = hz.y2 - hz.y1;
        const len = Math.hypot(dx, dy) || 1;
        const steps = Math.floor(len / 36);
        for (let s = 1; s <= steps; s++) {
          const rx = hz.x1 + (dx * s) / steps;
          const ry = hz.y1 + (dy * s) / steps;
          if (!inView(rx, ry)) continue;
          const sprout = Math.min(1, Math.max(0, (hz.age * 4.5) - s * 0.16));
          if (sprout <= 0.02) continue;
          const fade = Math.min(1, hz.t * 1.6);
          list.push({
            depth: ry + 2,
            draw: () => {
              const hSpire = (28 + (s % 3) * 8) * sprout * fade;
              const lean = ((s % 2 === 0 ? 1 : -1) * 7) * sprout;
              ctx.save();
              ctx.translate(rx, ry);
              ctx.fillStyle = '#241217';
              ctx.beginPath();
              ctx.moveTo(-9, 2); ctx.lineTo(lean, -hSpire - 3); ctx.lineTo(9, 2); ctx.closePath();
              ctx.fill();
              ctx.fillStyle = '#75313c';
              ctx.beginPath();
              ctx.moveTo(-6.5, 1); ctx.lineTo(lean, -hSpire); ctx.lineTo(6.5, 1); ctx.closePath();
              ctx.fill();
              ctx.fillStyle = '#e04f5f';
              ctx.beginPath();
              ctx.moveTo(-2.5, -hSpire * 0.35); ctx.lineTo(lean, -hSpire); ctx.lineTo(2.5, -hSpire * 0.35); ctx.closePath();
              ctx.fill();
              ctx.restore();
            }
          });
        }
      }
    }

    // 5. Ориентиры, балюстрада, Тайники Рода, разрушаемое и родники
    for (const lm of road.landmarks) {
      if (!inView(lm.x, lm.y)) continue;
      const behindArcade = lm.kind === 'lm_glass_pavilion' && hy < lm.y + 8 && hy > lm.y - 170 && Math.abs(hx - lm.x) < 120;
      list.push({
        depth: lm.kind === 'lm_bridge' ? (lm.y - 26) : lm.y,
        draw: () => drawSpriteCentered(ctx, lm.kind, lm.x, lm.y + 8, lm.h, {
          flipX: !!lm.flipX, alpha: behindArcade ? 0.52 : (lm.alpha ?? 1.0),
          shadow: lm.kind !== 'lm_bridge',
          anchorY: lm.kind === 'lm_bridge' ? 0.60 : 0.88
        })
      });
    }
    for (const bp of road.borderParapets) {
      if (!inView(bp.x, bp.y)) continue;
      list.push({
        depth: bp.y,
        draw: () => drawSpriteCentered(ctx, 'prop_column_broken', bp.x, bp.y + 8, 86, { flipX: bp.flip, anchorY: 0.85 })
      });
    }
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
            if (ca.state === 'guarded') drawWorldBadge(ctx, ca.x, ca.y - 66, 'Сначала победи ' + ca.guardTitle + '!', '#c94b5a', '#ffd9c8');
            else if (ca.state === 'unlocked') drawWorldBadge(ctx, ca.x, ca.y - 66, 'Тайник Рода открыт · Подойди!', '#8cdae2', '#e9fcff');
            else drawWorldBadge(ctx, ca.x, ca.y - 66, 'Тайник Рода', '#d5ad5a', '#fff3ce');
          }
        }
      });
    }
    for (const br of road.breakables) {
      if (br.broken || !inView(br.x, br.y)) continue;
      list.push({
        depth: br.y,
        draw: () => {
          const shake = br.hitT > 0 ? (Math.sin(nowS * 60) * 3) : 0;
          const idlePulse = br.effect === 'resin_burst' ? (1 + Math.sin(nowS * 4.4 + br.x) * 0.035) : 1.0;
          drawSpriteCentered(ctx, br.kind, br.x + shake, br.y + 8, br.h * idlePulse, {
            flipX: br.flipX, whiteFlash: br.hitT > 0 ? 0.65 : 0, anchorY: 0.86
          });
          // Живые микро-эффекты тактических разрушаемых объектов (Аниматор и FX Pass!)
          if (br.effect === 'resin_burst') {
            ctx.save();
            ctx.fillStyle = `rgba(255, 194, 92, ${0.22 + Math.sin(nowS * 5 + br.y) * 0.10})`;
            ctx.beginPath(); ctx.arc(br.x, br.y - 22, 18, 0, Math.PI * 2); ctx.fill();
            ctx.restore();
          } else if (br.effect === 'glass_shatter') {
            const glint = Math.max(0, Math.sin(nowS * 3.2 + br.x * 0.07));
            if (glint > 0.65) {
              const ga = (glint - 0.65) / 0.35;
              ctx.save();
              ctx.strokeStyle = `rgba(232, 252, 255, ${0.82 * ga})`;
              ctx.lineWidth = 1.8;
              const gx0 = br.x + (br.flipX ? -6 : 6), gy0 = br.y - 44;
              ctx.beginPath();
              ctx.moveTo(gx0 - 7, gy0); ctx.lineTo(gx0 + 7, gy0);
              ctx.moveTo(gx0, gy0 - 7); ctx.lineTo(gx0, gy0 + 7);
              ctx.stroke();
              ctx.restore();
            }
          } else if (br.effect === 'keg_boom') {
            const fx = br.x + (br.flipX ? -7 : 7), fy = br.y - 52 + Math.sin(nowS * 24 + br.x) * 1.6;
            ctx.save();
            ctx.fillStyle = (Math.floor(nowS * 18) % 2 === 0) ? '#ffe38c' : '#ff7338';
            ctx.beginPath(); ctx.arc(fx, fy, 3.4, 0, Math.PI * 2); ctx.fill();
            ctx.restore();
          }
        }
      });
    }
    if (road.supplyDrop && !road.supplyDrop.opened && inView(road.supplyDrop.x, road.supplyDrop.y)) {
      const sd = road.supplyDrop;
      list.push({
        depth: sd.y + 2,
        draw: () => {
          const pulse = 1 + Math.sin(nowS * 5.2) * 0.045;
          ctx.save();
          const gBeam = ctx.createLinearGradient(sd.x, sd.y - 120, sd.x, sd.y + 8);
          gBeam.addColorStop(0, 'rgba(255, 224, 138, 0)');
          gBeam.addColorStop(0.65, 'rgba(255, 214, 118, 0.24)');
          gBeam.addColorStop(1, 'rgba(255, 232, 162, 0.52)');
          ctx.fillStyle = gBeam;
          ctx.beginPath();
          ctx.moveTo(sd.x - 24, sd.y - 120);
          ctx.lineTo(sd.x + 24, sd.y - 120);
          ctx.lineTo(sd.x + 36, sd.y + 6);
          ctx.lineTo(sd.x - 36, sd.y + 6);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = 'rgba(255, 226, 146, 0.78)';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.ellipse(sd.x, sd.y + 4, 42 * pulse, 21 * pulse, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
          drawSpriteCentered(ctx, 'poi_cache', sd.x, sd.y + 8, 92 * pulse, { anchorY: 0.86, eliteOutline: true, outlineColor: '#f6cb71' });
          drawWorldBadge(ctx, sd.x, sd.y - 68, 'Полевой Схрон Рода · Коснись!', '#ecc477', '#fff8de');
        }
      });
    }
    for (const sp of road.springs) {
      if (!inView(sp.x, sp.y)) continue;
      const sleeping = road.pen && isInsideBossPen(road.pen, sp.x, sp.y, 0);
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

    // Подпись над Камнем Вызова Рубежа при приближении к арке
    if (!road.actBoss && !road.clockPaused && Array.isArray(road.bossSeals)) {
      for (const sl of road.bossSeals) {
        if (sl.used || sl.stage !== road.stage || !inView(sl.x, sl.y)) continue;
        if (Math.hypot(hx - sl.x, hy - sl.y) < 300) {
          list.push({
            depth: sl.y + 2,
            draw: () => {
              const txt = sl.hold > 0.05
                ? (`${sl.title}... ${Math.min(100, Math.round((sl.hold / 2.0) * 100))}%`)
                : (`Камень Рубежа · Удержи 2 с — ${sl.title}!`);
              drawWorldBadge(ctx, sl.x, sl.y - 44, txt, '#8cdae2', '#e9fcff');
            }
          });
        }
      }
    }

    // 6. ЖИВАЯ КНИЖНАЯ СЦЕНА СПАСЕНИЯ ЧЁРНОГО ПСА И БЕЛОЙ ВОЛЧИЦЫ (Чёрный пёс чётко виден под стволом, Волчица обходит по дуге спереди!)
    const de = road.dogEvent;
    if (!de.rescued && road.stage === 0) {
      if (inView(de.x, de.y)) {
        list.push({
          depth: de.y,
          draw: () => {
            const struggleFrame = (Math.floor(nowS * 5.6) % 2 === 0) ? 12 : 13;
            const strainX = Math.sin(nowS * 20) * (de.progress > 0 ? 2.8 : 1.3);
            const logShake = de.progress > 0 ? Math.sin(nowS * 38) * 2.4 : 0;
            // Сначала рисуем наклонный ствол чуть левее-выше, затем переднюю часть бьющегося под ним Чёрного пса справа-снизу — оба видны на 100%!
            drawSpriteCentered(ctx, 'prop_fallen_log', de.x - 10 + logShake, de.y + 2, 108, { anchorY: 0.68, shadow: false });
            drawAtlasFrame(ctx, 'atlas_hound', struggleFrame, de.x + 30 + strainX, de.y + 14, 82, { flipX: false });
            if (Math.hypot(hx - de.x, hy - de.y) < 280) {
              const label = de.progress > 0
                ? ('Сдвигаем ствол... ' + Math.min(100, Math.round((de.progress / 3.2) * 100)) + '%')
                : 'Подойди, чтобы освободить Чёрного пса!';
              drawWorldBadge(ctx, de.x, de.y - 66, label, '#8cdae2', '#e9fcff');
            }
          }
        });
      }
      if (inView(de.wolfX, de.wolfY)) {
        list.push({
          depth: de.wolfY,
          draw: () => {
            let wFrame = 2 + (Math.floor(de.wolfDist / 11) % 6);
            let zLeap = 0, rot = 0, sx = 1, sy = 1;
            if (de.wolfBiteT > 0) {
              const p = 1 - de.wolfBiteT / 0.26;
              wFrame = p < 0.5 ? 9 : 10;
              zLeap = Math.sin(p * Math.PI) * 18;
              rot = (de.wolfFlip ? 1 : -1) * Math.cos(p * Math.PI) * 0.20;
              sx = 1.12; sy = 0.91;
            } else if (de.wolfHowlT > 0) {
              wFrame = de.wolfHowlT > 0.45 ? 12 : 13;
            }
            ctx.save();
            const gHalo = ctx.createRadialGradient(de.wolfX, de.wolfY, 4, de.wolfX, de.wolfY, 34);
            gHalo.addColorStop(0, 'rgba(158, 231, 240, 0.26)');
            gHalo.addColorStop(1, 'rgba(158, 231, 240, 0)');
            ctx.fillStyle = gHalo;
            ctx.beginPath(); ctx.ellipse(de.wolfX, de.wolfY, 34, 18, 0, 0, Math.PI * 2); ctx.fill();
            ctx.restore();
            drawAtlasFrame(ctx, 'atlas_wolf', wFrame, de.wolfX, de.wolfY, 84, {
              flipX: de.wolfFlip, z: zLeap, rot, sx, sy
            });
          }
        });
      }
    }

    // 7. СПАСЁННАЯ ВОЛЧЬЯ СТАЯ В БОЮ: естественный хищный масштаб (82–88 px), шлейфы вьюги и углей, пружина прыжка, без грубой пиксельной обводки!
    for (const al of road.allies) {
      if (!inView(al.x, al.y)) continue;
      list.push({
        depth: al.y,
        draw: () => {
          const atlas = al.isWolf ? 'atlas_wolf' : 'atlas_hound';
          let frame = (Math.floor(nowS * 2.8 + (al.isWolf ? 0 : 1)) % 2);
          let z = 0, rot = 0, sx = 1.0, sy = 1.0;

          if (al.howlT > 0) {
            frame = al.isWolf ? (al.howlT > 0.28 ? 12 : 13) : (al.howlT > 0.30 ? 14 : 15);
            sy = 1.05; sx = 0.96;
          } else if (al.coilT > 0) {
            frame = 8;
            sx = 1.14; sy = 0.84;
          } else if (al.pounceT > 0) {
            const dur = al.pounceDur || 0.34;
            const p = 1 - Math.max(0, al.pounceT / dur);
            frame = p < 0.25 ? 8 : (p < 0.55 ? 9 : (p < 0.82 ? 10 : 11));
            z = Math.sin(p * Math.PI) * (al.isPincer ? 28 : 22);
            rot = Math.cos(p * Math.PI) * -0.24;
            sx = 1.14 - p * 0.10;
            sy = 0.88 + p * 0.10;
          } else if (al.landT > 0) {
            frame = 11;
            sx = 1.08; sy = 0.92;
          } else if (al.moving) {
            const ph = (al.dist || 0) / 11;
            frame = 2 + (Math.floor(ph) % 6);
            z = Math.abs(Math.sin(ph * 0.8)) * 3.2;
            sx = 1.03; sy = 0.98;
          }

          const packLeader = !!road.gifts.wolves;
          const haloR = packLeader ? 42 : 34;
          ctx.save();
          const gAura = ctx.createRadialGradient(al.x, al.y, 4, al.x, al.y, haloR);
          if (al.isWolf) {
            gAura.addColorStop(0, packLeader ? 'rgba(158, 236, 248, 0.36)' : 'rgba(158, 231, 240, 0.24)');
            gAura.addColorStop(1, 'rgba(158, 231, 240, 0)');
          } else {
            gAura.addColorStop(0, packLeader ? 'rgba(255, 138, 61, 0.34)' : 'rgba(255, 122, 52, 0.22)');
            gAura.addColorStop(1, 'rgba(255, 122, 52, 0)');
          }
          ctx.fillStyle = gAura;
          ctx.beginPath(); ctx.ellipse(al.x, al.y, haloR, haloR * 0.52, 0, 0, Math.PI * 2); ctx.fill();

          if (Array.isArray(al.trail) && al.trail.length > 1) {
            for (let k = 0; k < al.trail.length - 1; k++) {
              const p0 = al.trail[k], p1 = al.trail[k + 1];
              const ratio = 1 - k / al.trail.length;
              ctx.lineCap = 'round';
              ctx.strokeStyle = al.isWolf
                ? `rgba(176, 238, 248, ${(al.pounceT > 0 ? 0.62 : 0.32) * ratio})`
                : `rgba(255, 146, 68, ${(al.pounceT > 0 ? 0.58 : 0.28) * ratio})`;
              ctx.lineWidth = Math.max(1.5, (al.pounceT > 0 ? 11 : 6.5) * ratio);
              ctx.beginPath();
              ctx.moveTo(p0.x, p0.y - 16 - (p0.z || 0));
              ctx.lineTo(p1.x, p1.y - 16 - (p1.z || 0));
              ctx.stroke();
            }
          }
          ctx.restore();

          drawAtlasFrame(ctx, atlas, frame, al.x, al.y, packLeader ? 88 : 82, {
            flipX: al.flipX,
            z,
            rot,
            sx,
            sy,
            whiteFlash: al.coilT > 0 ? 0.28 : 0
          });
        }
      });
    }

    // 8. Белые арки рубежей, колонны ротонд и спящие статуи
    for (const gt of road.gates) {
      if (gt.y >= vy0 && gt.y <= vy1) list.push({ depth: gt.y, draw: () => drawGateBarrier(ctx, gt) });
    }
    if (inView(1800, 480)) {
      list.push({ depth: 480, draw: () => drawSpriteCentered(ctx, 'prop_arch', 1800, 488, 175, { anchorY: 0.90 }) });
    }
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
          const waking = st.state === 'waking';
          const shake = waking ? Math.sin(nowS * 44) * 3.5 : 0;
          drawSpriteCentered(ctx, 'prop_statue_sleep', st.x + shake, st.y + 8, 112, {
            anchorY: 0.90, whiteFlash: waking ? (0.25 + Math.sin(nowS * 22) * 0.2) : 0
          });
        }
      });
    }

    // Летящие V-клином стаи Горгулят (6 кадров взмахов крыльев из 16-кадрового atlas_chick + высота z!)
    for (const hz of road.hazards) {
      if (hz.kind === 'flock' && hz.active) {
        const fx = hz.x1 + hz.ux * hz.dist, fy = hz.y1 + hz.uy * hz.dist;
        if (inView(fx, fy)) {
          list.push({
            depth: fy + 22,
            draw: () => {
              const px = -hz.uy, py = hz.ux;
              for (let k = -2; k <= 2; k++) {
                const bx = fx - hz.ux * Math.abs(k) * 18 + px * k * 17;
                const by = fy - hz.uy * Math.abs(k) * 18 + py * k * 17;
                const wingFrame = 2 + (Math.floor(nowS * 14 + Math.abs(k) * 1.3) % 6);
                drawAtlasFrame(ctx, 'atlas_chick', wingFrame, bx, by, 78, {
                  flipX: hz.ux < 0, z: 22 + Math.sin(nowS * 10 + k) * 4
                });
              }
            }
          });
        }
      }
    }

    // 9. Шатры, котлы и рифы Берега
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
            if (c.push > 0) drawPushArc(ctx, c.x, c.y, 32, c.push / 0.18);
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

    // 10. Навесные снаряды, прыжок Толстого, шипы Багрового Жалоплюя и бритвенные перья Горгульи!
    for (const ad of road.airDrops) {
      const p = 1.0 - Math.max(0, ad.t / ad.maxT);
      const ax = ad.sx + (ad.tx - ad.sx) * p;
      const zArc = Math.sin(p * Math.PI) * ad.arcH;
      const ayGround = ad.sy + (ad.ty - ad.sy) * p;
      if (inView(ax, ad.ty)) {
        list.push({
          depth: ad.ty + 28,
          draw: () => {
            if (ad.atlas) {
              const fIdx = ad.atlas === 'atlas_boss_fat' ? (p < 0.55 ? 9 : 10) : (2 + (Math.floor(p * 12) % 6));
              drawAtlasFrame(ctx, ad.atlas, fIdx, ax, ayGround, ad.drawH, {
                flipX: ad.tx < ad.sx, z: zArc, shadow: false, rot: ad.spin ? (p * ad.spin) : 0
              });
            } else {
              // Дымный/пылевой хвост за параболическим булыжником или шипастым семенем
              for (let tr = 1; tr <= 3; tr++) {
                const tp = Math.max(0, p - tr * 0.045);
                const tx0 = ad.sx + (ad.tx - ad.sx) * tp;
                const ty0 = ad.sy + (ad.ty - ad.sy) * tp - Math.sin(tp * Math.PI) * ad.arcH;
                ctx.save();
                ctx.globalAlpha = (4 - tr) * 0.12;
                ctx.fillStyle = ad.flaming ? '#ff7a45' : (ad.sprite === 'proj_seed' ? '#b83746' : '#8e8274');
                ctx.beginPath(); ctx.arc(tx0, ty0, ad.drawH * (0.28 - tr * 0.05), 0, Math.PI * 2); ctx.fill();
                ctx.restore();
              }
              drawSpriteCentered(ctx, ad.sprite, ax, ayGround - zArc, ad.drawH, { rot: p * ad.spin, shadow: false, anchorY: 0.5 });
            }
          }
        });
      }
    }

    for (const hz of road.hazards) {
      if (hz.kind === 'scorpion_bolt' && inView(hz.x, hz.y)) {
        list.push({
          depth: hz.y + 32,
          draw: () => {
            const ang = Math.atan2(hz.vy, hz.vx);
            // Мягкая воздушная тень на земле ниже летящего жала (даёт ощущение высоты полёта z)
            ctx.save();
            ctx.fillStyle = 'rgba(20, 12, 15, 0.26)';
            ctx.beginPath();
            ctx.ellipse(hz.x, hz.y + 22, 7.5, 2.4, ang, 0, Math.PI * 2);
            ctx.fill();

            ctx.translate(hz.x, hz.y);
            ctx.rotate(ang);

            // Единый гладкий шёлковый янтарный росчерк-шлейф (без рваных «колбасок» из кружков!)
            const wakeLen = Math.max(14, Math.min(54, hz.dist || 34));
            const wGrad = ctx.createLinearGradient(3, 0, -wakeLen, 0);
            wGrad.addColorStop(0, 'rgba(255, 228, 146, 0.90)');
            wGrad.addColorStop(0.48, 'rgba(238, 108, 56, 0.50)');
            wGrad.addColorStop(1, 'rgba(186, 40, 48, 0)');
            ctx.fillStyle = wGrad;
            ctx.beginPath();
            ctx.moveTo(3, -3.1);
            ctx.quadraticCurveTo(-wakeLen * 0.42, -1.7, -wakeLen, 0);
            ctx.quadraticCurveTo(-wakeLen * 0.42, 1.7, 3, 3.1);
            ctx.closePath();
            ctx.fill();

            // Изящное изогнутое хитиново-янтарное жало с обратными зубцами и горячим золотым остриём
            ctx.fillStyle = '#230c10';
            ctx.beginPath();
            ctx.moveTo(15.5, 0);
            ctx.lineTo(3, -3.4);
            ctx.lineTo(-6.5, -5.2);
            ctx.lineTo(-4.2, -1.6);
            ctx.lineTo(-10.5, 0);
            ctx.lineTo(-4.2, 1.6);
            ctx.lineTo(-6.5, 5.2);
            ctx.lineTo(3, 3.4);
            ctx.closePath();
            ctx.fill();

            const bGrad = ctx.createLinearGradient(-8, 0, 14, 0);
            bGrad.addColorStop(0, '#c8343c');
            bGrad.addColorStop(0.52, '#ff8838');
            bGrad.addColorStop(1, '#fff6d4');
            ctx.fillStyle = bGrad;
            ctx.beginPath();
            ctx.moveTo(14, 0);
            ctx.lineTo(2.5, -2.2);
            ctx.lineTo(-4.8, -3.5);
            ctx.lineTo(-2.6, -1.0);
            ctx.lineTo(-7.8, 0);
            ctx.lineTo(-2.6, 1.0);
            ctx.lineTo(-4.8, 3.5);
            ctx.lineTo(2.5, 2.2);
            ctx.closePath();
            ctx.fill();

            // Белый блик на раскалённом янтарном кончике жала
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.moveTo(13.2, 0);
            ctx.lineTo(4.2, -1.0);
            ctx.lineTo(1.5, 0);
            ctx.lineTo(4.2, 1.0);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
          }
        });
      } else if (hz.kind === 'feather_shot' && inView(hz.x, hz.y)) {
        const ang = Math.atan2(hz.vy, hz.vx);
        list.push({
          depth: hz.y + 20,
          draw: () => {
            // Воздушный серебристо-алый след и режущая дуга вокруг каменного пера Горгульи
            drawCrescentSlash(ctx, hz.x + Math.cos(ang) * 6, hz.y - 14 + Math.sin(ang) * 6, ang, 22, 8, 'rgba(28,16,22,0.45)', '#e04f5f', '#ffffff', 0.85);
            ctx.save();
            ctx.strokeStyle = 'rgba(245, 232, 236, 0.72)';
            ctx.lineWidth = 5;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(hz.x, hz.y - 14);
            ctx.lineTo(hz.x - Math.cos(ang) * 38, hz.y - 14 - Math.sin(ang) * 38);
            ctx.stroke();
            ctx.restore();
            drawSpriteCentered(ctx, 'proj_feather', hz.x, hz.y - 14, 42, { rot: ang + Math.PI * 0.25, shadow: false, anchorY: 0.5 });
          }
        });
      } else if (hz.kind === 'reflected_bolt' && inView(hz.x, hz.y)) {
        const ang = Math.atan2(hz.vy, hz.vx);
        list.push({
          depth: hz.y + 22,
          draw: () => {
            if (hz.trail && hz.trail.length > 1) {
              for (let k = 0; k < hz.trail.length - 1; k++) {
                const p0 = hz.trail[k], p1 = hz.trail[k + 1];
                const r = 1 - k / hz.trail.length;
                ctx.save();
                ctx.lineCap = 'round';
                ctx.strokeStyle = k < 2 ? `rgba(255, 232, 152, ${0.90 * r})` : `rgba(140, 218, 226, ${0.80 * r})`;
                ctx.lineWidth = Math.max(2, 9.5 * r);
                ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
                ctx.restore();
              }
            }
            ctx.save();
            ctx.translate(hz.x, hz.y);
            ctx.rotate(ang);
            ctx.fillStyle = '#12262e';
            ctx.beginPath();
            ctx.moveTo(20, 0); ctx.lineTo(-4, -7); ctx.lineTo(-14, 0); ctx.lineTo(-4, 7); ctx.closePath();
            ctx.fill();
            ctx.fillStyle = '#8cdae2';
            ctx.beginPath();
            ctx.moveTo(18, 0); ctx.lineTo(-2, -4.8); ctx.lineTo(-10, 0); ctx.lineTo(-2, 4.8); ctx.closePath();
            ctx.fill();
            ctx.fillStyle = '#fff9de';
            ctx.beginPath();
            ctx.moveTo(15, 0); ctx.lineTo(1, -2.2); ctx.lineTo(-4, 0); ctx.lineTo(1, 2.2); ctx.closePath();
            ctx.fill();
            ctx.restore();
          }
        });
      }
    }

    // 11. Все кастомные враги, стрелки, Горгулята, Элиты и 3 Босса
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

    // 12. Эффекты трёх новых умений и все боевые росчерки когтей/дубин/молота!
    drawCh4SkillsOver(ctx, list, inView);

    // 13. Материальные частицы (кора, мрамор, орочья броня, бирюза Слова, смола, пар)
    for (const pt of road.particles) {
      if (!inView(pt.x, pt.y)) continue;
      list.push({
        depth: pt.y + 8,
        draw: () => {
          ctx.save();
          ctx.globalAlpha = Math.min(1, pt.life * 3.0);
          ctx.translate(pt.x, pt.y - pt.z);
          ctx.rotate(pt.rot);
          if (pt.round) {
            ctx.fillStyle = pt.color;
            ctx.beginPath(); ctx.arc(0, 0, pt.w * 0.5, 0, Math.PI * 2); ctx.fill();
          } else {
            ctx.fillStyle = '#17120e';
            ctx.fillRect(-pt.w * 0.5 - 0.8, -pt.h * 0.5 - 0.8, pt.w + 1.6, pt.h + 1.6);
            ctx.fillStyle = pt.color;
            ctx.fillRect(-pt.w * 0.5, -pt.h * 0.5, pt.w, pt.h);
          }
          ctx.restore();
        }
      });
    }

    // 14. Загон активного босса
    if (road.pen) {
      addPenActors(ctx, road.pen, list, vx0, vx1, vy0, vy1);
    }

    list.sort((a, b) => a.depth - b.depth);
    for (let i = 0; i < list.length; i++) list[i].draw();

    if (shakeActive) {
      ctx.restore();
    }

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
    // ТРИЗ #3/#30: 12 живых природных опор по эллиптической дуге арены вместо квадратного забора из 44 штампованных спрайтов!
    const rx = pen.rx || pen.size * 0.5;
    const ry = pen.ry || pen.size * 0.46;
    const nowS = performance.now() * 0.001;
    const posts = 12;
    for (let k = 0; k < posts; k++) {
      const a = (k / posts) * Math.PI * 2;
      const px = pen.x + Math.cos(a) * rx;
      const py = pen.y + Math.sin(a) * ry;
      if (px < vx0 || px > vx1 || py < vy0 || py > vy1) continue;
      const flip = (k % 2 === 0);
      const upperHalf = Math.sin(a) < 0.15;
      list.push({
        depth: py,
        draw: () => {
          if (pen.style === 'thorn') {
            if (upperHalf && k % 2 === 0) {
              const sway = Math.sin(nowS * 1.9 + k) * 4;
              drawSpriteCentered(ctx, 'prop_tree', px, py + 8, 154, { flipX: flip, anchorY: 0.90, windSway: sway });
            } else {
              const spr = (k % 2 === 0) ? 'prop_deadwood' : 'prop_fallen_log';
              drawSpriteCentered(ctx, spr, px, py + 6, spr === 'prop_deadwood' ? 108 : 92, {
                flipX: flip, rot: Math.cos(a) * 0.18, anchorY: 0.80
              });
            }
          } else if (pen.style === 'marble') {
            const tall = upperHalf && (k % 3 === 0);
            drawSpriteCentered(ctx, tall ? 'prop_column' : 'prop_column_broken', px, py + 8, tall ? 138 : 84 + (k % 2) * 10, {
              flipX: flip, anchorY: tall ? 0.91 : 0.84
            });
          } else {
            if (k % 2 === 1) {
              // Пылающая железная жаровня орочьего круга боя с живым языком огня!
              ctx.save();
              ctx.translate(px, py);
              ctx.fillStyle = 'rgba(14, 16, 20, 0.36)';
              ctx.beginPath(); ctx.ellipse(0, 4, 20, 8, 0, 0, Math.PI * 2); ctx.fill();
              // Тренога и кованая чаша жаровни
              ctx.strokeStyle = '#1d1917'; ctx.lineWidth = 4;
              ctx.beginPath();
              ctx.moveTo(-12, 4); ctx.lineTo(-7, -14);
              ctx.moveTo(12, 4); ctx.lineTo(7, -14);
              ctx.moveTo(0, 5); ctx.lineTo(0, -14);
              ctx.stroke();
              ctx.fillStyle = '#2d2522';
              ctx.strokeStyle = '#161210';
              ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.moveTo(-17, -22); ctx.lineTo(17, -22); ctx.lineTo(11, -11); ctx.lineTo(-11, -11); ctx.closePath();
              ctx.fill(); ctx.stroke();
              // Живое пламя в чаше жаровни
              const flick = Math.sin(nowS * 14 + k * 2.1) * 4;
              const gBraz = ctx.createRadialGradient(0, -26, 3, 0, -28, 34);
              gBraz.addColorStop(0, 'rgba(255, 240, 170, 0.95)');
              gBraz.addColorStop(0.5, 'rgba(255, 118, 44, 0.65)');
              gBraz.addColorStop(1, 'rgba(255, 90, 30, 0)');
              ctx.fillStyle = gBraz;
              ctx.beginPath(); ctx.arc(0, -28, 34, 0, Math.PI * 2); ctx.fill();
              ctx.fillStyle = '#ff7d36';
              ctx.beginPath();
              ctx.moveTo(-11, -21); ctx.quadraticCurveTo(-8, -38, flick * 0.6, -46 - Math.abs(flick));
              ctx.quadraticCurveTo(9, -36, 11, -21); ctx.closePath();
              ctx.fill();
              ctx.fillStyle = '#fff0aa';
              ctx.beginPath();
              ctx.moveTo(-6, -21); ctx.quadraticCurveTo(-3, -32, flick * 0.4, -36);
              ctx.quadraticCurveTo(5, -31, 6, -21); ctx.closePath();
              ctx.fill();
              ctx.restore();
            } else {
              drawSpriteCentered(ctx, 'prop_reef', px, py + 8, 92, { flipX: flip, anchorY: 0.82 });
            }
          }
        }
      });
    }
  }

  function drawGoalArrowOverlay(ctx, cam, w, h, hx, hy) {
    if (!road || !g || state !== 'play') return;
    let target = null;

    if (road.actBoss && road.actBoss.road4ActBoss === 3 && road.actBoss.eatingTarget && road.actBoss.eatingTarget.boiling) {
      target = { x: road.actBoss.eatingTarget.x, y: road.actBoss.eatingTarget.y, label: 'Опрокинь котёл!', col: '#ff8566' };
    } else if (road.actBoss && road.actBoss.road4ActBoss === 1 && Array.isArray(g?.enemies)) {
      const node = g.enemies.find(n => n && n.hp > 0 && n.road4Kind === 'boss_root_node');
      if (node) target = { x: node.x, y: node.y, label: 'Разбей Узел Панциря!', col: '#ffbe66' };
    } else if (!road.actBoss) {
      if (road.gates[0].state === 'open') {
        target = { x: 1800, y: 3940, label: 'В Стеклянный дом', col: '#ffe7a8' };
      } else if (road.gates[1].state === 'open') {
        target = { x: 1800, y: 2340, label: 'На Берег орков', col: '#ffe7a8' };
      } else if (road.supplyDrop && !road.supplyDrop.opened) {
        target = { x: road.supplyDrop.x, y: road.supplyDrop.y, label: 'Схрон Рода!', col: '#ecc477' };
      } else if (!road.dogEvent.rescued && road.stage === 0 && (road.clock >= 20 || Math.hypot(hx - road.dogEvent.x, hy - road.dogEvent.y) < 650)) {
        target = { x: road.dogEvent.x, y: road.dogEvent.y, label: 'Спаси Чёрного пса', col: '#8cdae2' };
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
        if (!target && !road.clockPaused && Array.isArray(road.bossSeals)) {
          const sl = road.bossSeals.find(s => !s.used && s.stage === road.stage);
          const actElapsed = road.clock - road.stage * 180;
          if (sl && (Math.hypot(sl.x - hx, sl.y - hy) < 760 || actElapsed >= 95)) {
            target = { x: sl.x, y: sl.y, label: sl.title, col: '#ffe7a8' };
          }
        }
      }
    }
    if (!target) return;

    const sx = target.x - cam.x, sy = target.y - cam.y;
    const distM = Math.max(1, Math.round(Math.hypot(target.x - hx, target.y - hy) / 28));
    if (sx > 46 && sx < w - 46 && sy > 90 && sy < h - 75) return;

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

  // 10. 16-КАДРОВОЕ АНИМАЦИОННОЕ ЯДРО ВРАГОВ И ТРЁХ БОССОВ (ЭТАЛОН ГЛАВЫ 1: 6 КАДРОВ ШАГА, 2 ФАЗЫ ЗАМАХА, УДАР + FX, ОТКАТ, УРОН, 3 КАДРА СМЕРТИ)
  const FOE_MATERIALS = {
    wood:  ['#6b4838', '#9b6a4c', '#3d241d', '#b83746'],
    resin: ['#e2464f', '#ff9e52', '#7a202c', '#ffd9a0'],
    stone: ['#918c8e', '#e2dad6', '#565054', '#b8aab0'],
    orc:   ['#5e4833', '#8f704c', '#383d35', '#c85a38'],
    word:  ['#8cdae2', '#ffffff', '#e9c983', '#cae0ef'],
    steam: ['#f5efe6', '#e2dcd4', '#ffffff', '#d8cfc4']
  };

  const FOE_ANIM_SPECS = {
    snag:          { atlas: 'atlas_snag',          size: 84,  stride: 10, mat: 'wood',  slashKind: 'foe_bark',  slashR: 26 },
    spitter:       { atlas: 'atlas_scorpion',      size: 96,  stride: 9,  mat: 'resin', slashKind: 'foe_bark',  slashR: 28 },
    elite_stump:   { atlas: 'atlas_stump',         size: 158, stride: 15, mat: 'wood',  slashKind: 'foe_bark',  slashR: 44, elite: true },
    idol:          { atlas: 'atlas_statue',        size: 98,  stride: 11, mat: 'stone', slashKind: 'foe_stone', slashR: 30, stoneRim: true },
    chick:         { atlas: 'atlas_chick',         size: 86,  stride: 12, mat: 'stone', slashKind: 'foe_stone', slashR: 24, flier: true, stoneRim: true },
    elite_guest:   { atlas: 'atlas_guest',         size: 164, stride: 15, mat: 'stone', slashKind: 'foe_stone', slashR: 48, elite: true },
    orc:           { atlas: 'atlas_orc',           size: 102, stride: 11, mat: 'orc',   slashKind: 'foe_orc',   slashR: 34 },
    thrower:       { atlas: 'atlas_thrower',       size: 98,  stride: 11, mat: 'orc',   slashKind: 'foe_orc',   slashR: 28 },
    elite_glutton: { atlas: 'atlas_glutton',       size: 170, stride: 16, mat: 'orc',   slashKind: 'boss_maul', slashR: 50, elite: true },
    boss_forest:   { atlas: 'atlas_boss_forest',   size: 258, stride: 18, mat: 'wood',  slashKind: 'foe_bark',  slashR: 72 },
    boss_gargoyle: { atlas: 'atlas_boss_gargoyle', size: 236, stride: 18, mat: 'stone', slashKind: 'foe_stone', slashR: 64, flier: true, stoneRim: true },
    boss_fat:      { atlas: 'atlas_boss_fat',      size: 242, stride: 18, mat: 'orc',   slashKind: 'boss_maul', slashR: 76 }
  };

  function ensureAnimTracker(e, nowS, heroX) {
    let a = e._r4Anim;
    if (!a) {
      a = {
        px: e.x, py: e.y, dist: Math.random() * 40, moveAt: -10,
        flip: heroX < e.x, turnedAt: -10,
        hitUntil: 0, windupStart: 0, windupUntil: 0, strikeUntil: 0, recoverUntil: 0,
        slashedForStrike: 0,
        meleeCd: Math.random() * 0.5,
        stepDustAcc: 0,
        bornAt: nowS
      };
      e._r4Anim = a;
      return a;
    }
    const dx = e.x - a.px, dy = e.y - a.py;
    const ds = Math.hypot(dx, dy);
    if (ds > 0.05 && !(e.stun > 0)) {
      a.dist += ds;
      a.stepDustAcc += ds;
      a.moveAt = nowS;
    }
    const aiming = a.windupUntil > nowS || a.strikeUntil > nowS;
    const wantFlip = aiming
      ? (heroX < e.x)
      : (Math.abs(dx) > 0.20 ? (dx < 0) : (Math.abs(heroX - e.x) >= 14 ? (heroX < e.x) : a.flip));
    if (wantFlip !== a.flip && (aiming || nowS - a.turnedAt >= 0.28)) {
      a.flip = wantFlip;
      a.turnedAt = nowS;
    }
    a.px = e.x; a.py = e.y;
    return a;
  }

  function startEnemyAttackAnim(a, nowS, windupDur, strikeDur = 0.20, recoverDur = 0.16) {
    a.windupStart = nowS;
    a.windupUntil = nowS + windupDur;
    a.strikeUntil = a.windupUntil + strikeDur;
    a.recoverUntil = a.strikeUntil + recoverDur;
  }

  function spawnMaterialParticles(x, y, matName, count = 7, opts) {
    if (!road) return;
    const pal = FOE_MATERIALS[matName] || FOE_MATERIALS.wood;
    const round = !!(opts?.round || matName === 'steam');
    const spdBase = opts?.speed || 54;
    for (let i = 0; i < count; i++) {
      if (road.particles.length >= 116) road.particles.shift();
      const ang = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.85;
      const spd = spdBase + Math.random() * (spdBase * 1.4);
      road.particles.push({
        x: x + (Math.random() - 0.5) * 14,
        y: y + (Math.random() - 0.5) * 10,
        z: (opts?.z ?? 8) + Math.random() * 14,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd * 0.65,
        vz: (opts?.vz ?? 72) + Math.random() * 82,
        w: (opts?.size ?? 4.0) + Math.random() * 3.8,
        h: (opts?.size ?? 2.6) + Math.random() * 2.8,
        rot: Math.random() * 6.28,
        vrot: (Math.random() - 0.5) * 13,
        color: pal[i % pal.length],
        round,
        life: (opts?.life ?? 0.44) + Math.random() * 0.18
      });
    }
  }

  function onRoad4EnemyHurt(e) {
    if (!e || !e.road4Kind) return;
    const nowS = performance.now() * 0.001;
    const a = ensureAnimTracker(e, nowS, g ? g.x : 1800);
    a.hitUntil = nowS + 0.13;
    // Физическая микро-отдача от попадания (Super-Animator Pass: ощущение реального веса удара!)
    if (!e.road4ActBoss && e.road4Kind !== 'boss_root_node' && g) {
      const dx = e.x - g.x, dy = e.y - g.y;
      const d = Math.hypot(dx, dy) || 1;
      const recoil = e.elite ? 2.2 : 4.8;
      slideMove(e, (dx / d) * recoil, (dy / d) * recoil, e.r || 11);
    }
    const spec = FOE_ANIM_SPECS[e.road4Kind];
    if (spec && Math.random() < 0.58) {
      spawnMaterialParticles(e.x, e.y - 14, spec.mat, e.road4ActBoss ? 4 : 2, { speed: 42, life: 0.26, size: 2.8 });
    }
  }

  function onRoad4EnemyDeath(e) {
    if (!road || !e || !e.road4Kind) return false;
    if (e.road4Kind === 'mirror_phantom') {
      spawnMaterialParticles(e.x, e.y - 22, 'word', e.phantomExpired ? 7 : 15, { speed: 102 });
      addSlashBurst(e.x, e.y - 22, 0, 52, 'prism_hit', 0.24);
      addSlashBurst(e.x, e.y - 22, Math.PI * 0.5, 48, 'prism_cast', 0.22);
      if (!e.phantomExpired) {
        if (typeof sfx === 'function') sfx('arenaWall');
        const realBoss = (road.actBoss && road.actBoss.road4ActBoss === 2 && road.actBoss.hp > 0) ? road.actBoss : null;
        if (realBoss) {
          const ra = Math.atan2((realBoss.y - 16) - (e.y - 18), realBoss.x - e.x);
          road.hazards.push({
            kind: 'reflected_bolt',
            x: e.x,
            y: e.y - 18,
            vx: Math.cos(ra) * 720,
            vy: Math.sin(ra) * 720,
            dmg: 140,
            trueDmg: 2400,
            onlyTarget: true,
            target: realBoss,
            trail: [],
            t: 1.6
          });
          if (typeof announce === 'function') {
            announce('Зеркальный двойник вдребезги! Осколки летят в Горгулью (-2400 HP)!', { seconds: 2.5 });
          }
        }
      }
      return true;
    }
    if (e.road4Kind === 'boss_root_node') {
      spawnMaterialParticles(e.x, e.y - 16, 'resin', 16, { speed: 92 });
      addSlashBurst(e.x, e.y - 18, 0, 56, 'word_steel', 0.26);
      if (typeof sfx === 'function') sfx('ukhnebBoom');
      const leftNodes = Array.isArray(g?.enemies)
        ? g.enemies.filter(n => n && n !== e && n.hp > 0 && n.road4Kind === 'boss_root_node').length
        : 0;
      if (leftNodes === 0 && g) {
        g.coins = (g.coins || 0) + 35;
        const hAmt = Math.round(g.maxhp * 0.10);
        if (typeof heal === 'function') heal(hAmt, false, 'breakable');
        else g.hp = Math.min(g.maxhp, g.hp + hAmt);
        if (Array.isArray(g.gems)) g.gems.push({ x: e.x, y: e.y, v: 32, largeXp: true });
        trackCh4('boss1_armor_broken');
      }
      if (typeof announce === 'function') {
        announce(leftNodes > 0
          ? (`Узел Панциря разбит! Осталось узлов: ${leftNodes}!`)
          : 'Все Узлы разбиты! Древесный Панцирь Хозяина леса РАСКОЛОТ (+35% урона по боссу)!',
          { seconds: 3.2, priority: 9, now: true });
      }
      return true;
    }
    const spec = FOE_ANIM_SPECS[e.road4Kind];
    const nowS = performance.now() * 0.001;
    const a = ensureAnimTracker(e, nowS, g ? g.x : 1800);

    if (spec) {
      if (road.corpses.length >= 48) road.corpses.shift();
      const pushAng = g ? Math.atan2(e.y - g.y, e.x - g.x) : (a.flip ? 0 : Math.PI);
      road.corpses.push({
        x: e.x, y: e.y,
        vx: Math.cos(pushAng) * 66,
        vy: Math.sin(pushAng) * 46,
        atlas: spec.atlas,
        size: spec.size * (e.fedScale || 1.0) * (e.cacheGuard ? 1.10 : 1.0),
        flipX: a.flip,
        age: 0
      });
      spawnMaterialParticles(e.x, e.y - 14, spec.mat, e.road4ActBoss ? 18 : (e.elite ? 12 : 8));
    }

    if (!e.road4ActBoss) {
      advanceRoadMomentum(e.elite ? 22 : 0.28);
    }

    // Закалка Дороги растёт прямо в бою за каждую восьмёрку врагов, элиту и босса!
    if (e.road4ActBoss) {
      addRoadTemperXp(38);
    } else if (e.elite) {
      addRoadTemperXp(18);
    } else {
      road.temperKillAcc = (road.temperKillAcc || 0) + 1;
      if (road.temperKillAcc >= 8) {
        road.temperKillAcc = 0;
        addRoadTemperXp(3);
      }
    }

    if (e.elite && g && (g.t - road.lastCheerAt >= 24)) {
      road.lastCheerAt = g.t;
      const cheers = ['Раскатал!', 'Готов здоровяк!', 'Чисто сработано!', 'Минус старший!'];
      if (typeof announce === 'function') {
        announce('Миша: ' + cheers[Math.floor(Math.random() * cheers.length)], { seconds: 2.4 });
      }
    }
    return true;
  }

  function compute16FramePose(a, nowS, stride, isStunned) {
    if (a.hitUntil > nowS && a.windupUntil <= nowS && a.strikeUntil <= nowS) {
      return { frame: 12, sx: 1.09, sy: 0.91, lunge: -3, bob: 0, tilt: 0.05 };
    }
    if (a.windupUntil > nowS) {
      const total = Math.max(0.05, a.windupUntil - a.windupStart);
      const prog = 1 - (a.windupUntil - nowS) / total;
      // Живая пружина замаха (anticipation coil)
      return { frame: prog < 0.5 ? 8 : 9, sx: 1.03 - prog * 0.08, sy: 0.97 + prog * 0.09, lunge: -3 * prog, bob: 0, tilt: 0.04 * prog, windupProg: prog };
    }
    if (a.strikeUntil > nowS) {
      return { frame: 10, sx: 1.09, sy: 0.93, lunge: 9, bob: 1.5, tilt: -0.06, isStrike: true };
    }
    if (a.recoverUntil > nowS) {
      return { frame: 11, sx: 1.02, sy: 0.98, lunge: 3, bob: 0, tilt: -0.02 };
    }
    if (nowS - a.moveAt < 0.14 && !isStunned) {
      const phase = a.dist / stride;
      const runIdx = 2 + (Math.floor(phase) % 6);
      const bob = Math.abs(Math.sin(phase * Math.PI * 0.5)) * 2.2;
      return { frame: runIdx, sx: 1.0, sy: 1.0, lunge: 0, bob, tilt: -0.028 };
    }
    const idleBreath = Math.sin(nowS * 3.1 + a.px * 0.03) * 0.016;
    const idleIdx = Math.floor(nowS * 2.4 + a.px * 0.03) % 2;
    return { frame: idleIdx, sx: 1 - idleBreath * 0.5, sy: 1 + idleBreath, lunge: 0, bob: 0, tilt: 0 };
  }

  function drawRoad4Enemy(e) {
    if (!e || !e.road4Kind) return false;
    const nowS = performance.now() * 0.001;
    const heroX = (typeof g === 'object' && g) ? g.x : 1800;
    const heroY = (typeof g === 'object' && g) ? g.y : 6050;
    const a = ensureAnimTracker(e, nowS, heroX);
    const flash = e.hit > 0 ? Math.min(0.68, e.hit * 5.5) : 0;

    // --- УЗЕЛ ЯНТАРНОГО СЕРДЦА (питает Древесный Панцирь Хозяина леса в Фазе II!) ---
    if (e.road4Kind === 'boss_root_node') {
      const pulse = 1 + Math.sin(nowS * 7.5 + e.x) * 0.06;
      ctx.save();
      const gGlow = ctx.createRadialGradient(e.x, e.y - 12, 4, e.x, e.y - 12, 44);
      gGlow.addColorStop(0, 'rgba(255, 196, 98, 0.55)');
      gGlow.addColorStop(1, 'rgba(210, 52, 63, 0)');
      ctx.fillStyle = gGlow;
      ctx.beginPath(); ctx.arc(e.x, e.y - 12, 44, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      drawSpriteCentered(ctx, 'brk_resin_pod', e.x, e.y + 8, 96 * pulse, {
        anchorY: 0.86, whiteFlash: flash, eliteOutline: true
      });
      drawWorldBadge(ctx, e.x, e.y - 68, 'Узел Панциря', '#ffb35c', '#fff4d4');
      return true;
    }

    // --- БОСС 1: ХОЗЯИН ЛЕСА (16 кадров + постоянный вихрь багровой листвы и раскалённых спор!) ---
    if (e.road4Kind === 'boss_forest') {
      let frame = Math.floor(nowS * 2.2) % 2;
      let sx = 1.0, sy = 1.0;
      if (e.slamUntil > nowS) {
        frame = (e.slamUntil - nowS > 0.16) ? 10 : 11;
        sx = 1.07; sy = 0.94;
      } else if (e.breathWindup > 0) {
        const p = 1 - (e.breathWindup / e.breathMax);
        frame = p < 0.45 ? 8 : (p < 0.88 ? 9 : 10);
        const pulse = 1 + Math.sin(nowS * 16) * 0.04;
        sx = pulse; sy = 2 - pulse;
      } else if (a.windupUntil > nowS) {
        frame = (a.windupUntil - nowS > 0.22) ? 8 : 9;
      } else if (nowS - a.moveAt < 0.16) {
        frame = 2 + (Math.floor(a.dist / 16) % 6);
      } else if (a.hitUntil > nowS) {
        frame = 12;
      }

      // Постоянная живая аура Хозяина леса: вихрь багровых листьев и янтарных спор вокруг кроны и корней!
      ctx.save();
      const gSap = ctx.createRadialGradient(e.x, e.y - 42, 12, e.x, e.y - 42, 112);
      gSap.addColorStop(0, `rgba(235, 68, 74, ${e.hp <= e.max * 0.5 ? 0.28 : 0.16})`);
      gSap.addColorStop(1, 'rgba(235, 68, 74, 0)');
      ctx.fillStyle = gSap;
      ctx.beginPath(); ctx.arc(e.x, e.y - 42, 112, 0, Math.PI * 2); ctx.fill();
      for (let k = 0; k < 18; k++) {
        const ang = nowS * 2.1 + k * 0.92;
        const rad = 52 + (k % 5) * 18 + Math.sin(nowS * 3 + k) * 10;
        const lx = e.x + Math.cos(ang) * rad;
        const ly = (e.y - 38) + Math.sin(ang) * rad * 0.56;
        ctx.fillStyle = (k % 3 === 0) ? 'rgba(255, 198, 130, 0.85)' : 'rgba(214, 48, 64, 0.78)';
        ctx.beginPath(); ctx.ellipse(lx, ly, 4.6, 2.2, ang + 0.9, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();

      return drawAtlasFrame(ctx, 'atlas_boss_forest', frame, e.x, e.y + 16, 264, {
        flipX: heroX < e.x, sx, sy, whiteFlash: flash, shadowRx: 0.27
      });
    }

    // --- ЗЕРКАЛЬНЫЙ ДВОЙНИК ГОРГУЛЬИ (полупрозрачная хрустальная иллюзия без тёмной тени на полу + орбита осколков!) ---
    if (e.road4Kind === 'mirror_phantom') {
      const phFlip = e.ux !== undefined ? (e.ux < 0) : (heroX < e.x);
      const isDash = e.phState === 'dash';
      const phP = Math.max(0, Math.min(1, 1 - (e.phTimer || 0) / (e.phMaxT || 1.32)));
      const phFrame = isDash ? 10 : (phP < 0.52 ? 8 : 9);
      const phZ = isDash ? 20 : (36 + Math.sin(nowS * 8 + e.x) * 6 + phP * 8);
      ctx.save();
      const gPh = ctx.createRadialGradient(e.x, e.y + 4, 4, e.x, e.y + 4, 38);
      gPh.addColorStop(0, 'rgba(156, 236, 248, 0.42)');
      gPh.addColorStop(1, 'rgba(156, 236, 248, 0)');
      ctx.fillStyle = gPh;
      ctx.beginPath(); ctx.ellipse(e.x, e.y + 4, 38, 17, 0, 0, Math.PI * 2); ctx.fill();
      for (let k = 0; k < 4; k++) {
        const oa = nowS * 4.6 + k * 1.57;
        const ox = e.x + Math.cos(oa) * 34;
        const oy = (e.y - phZ - 16) + Math.sin(oa) * 20;
        ctx.fillStyle = (k % 2 === 0) ? 'rgba(255, 250, 224, 0.85)' : 'rgba(140, 218, 226, 0.82)';
        ctx.beginPath();
        ctx.moveTo(ox, oy - 5); ctx.lineTo(ox + 3.5, oy); ctx.lineTo(ox, oy + 5); ctx.lineTo(ox - 3.5, oy);
        ctx.closePath(); ctx.fill();
      }
      ctx.restore();
      if (isDash) {
        const ang = Math.atan2(e.uy, e.ux);
        drawCrescentSlash(ctx, e.x + e.ux * 22, e.y - 18 + e.uy * 22, ang, 58, 16, 'rgba(18,34,42,0.34)', '#8cdae2', '#ffffff', 0.88);
      }
      return drawAtlasFrame(ctx, 'atlas_boss_gargoyle', phFrame, e.x, e.y + 10, 198, {
        flipX: phFlip, z: phZ, shadow: false, alpha: 0.66,
        tintColor: '#9cecf8', tintAlpha: 0.44,
        eliteOutline: true, outlineColor: '#8cdae2',
        whiteFlash: Math.max(flash, isDash ? 0.22 : 0.10)
      });
    }

    // --- БОСС 2: КАМЕННАЯ ГОРГУЛЬЯ ЗЕРКАЛЬНОГО ЗАЛА (все 16 кадров + физика взмахов и крена + 5 зрелищных действий и FX!) ---
    if (e.road4Kind === 'boss_gargoyle') {
      const phase2 = e.hp <= e.max * 0.58;

      if (e.stunT > 0) {
        const wob = Math.sin(nowS * 22) * 2.5;
        const stunFrame = e.stunT > 2.4 ? 14 : 13;
        e._curFrame = stunFrame; e._curZ = 0; e._curFlip = a.flip;
        if (Math.random() < 0.36) {
          spawnMaterialParticles(e.x + (Math.random() - 0.5) * 34, e.y - 18, 'word', 1, { speed: 38, vz: 62, life: 0.28, size: 3.0 });
        }
        ctx.save();
        const gCrack = ctx.createRadialGradient(e.x, e.y - 12, 6, e.x, e.y - 12, 68);
        gCrack.addColorStop(0, 'rgba(140, 218, 226, 0.46)');
        gCrack.addColorStop(0.6, 'rgba(255, 224, 142, 0.22)');
        gCrack.addColorStop(1, 'rgba(140, 218, 226, 0)');
        ctx.fillStyle = gCrack;
        ctx.beginPath(); ctx.ellipse(e.x, e.y - 8, 66, 36, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
        return drawAtlasFrame(ctx, 'atlas_boss_gargoyle', stunFrame, e.x + wob, e.y + 10, 226, {
          flipX: a.flip, z: 0, whiteFlash: Math.max(flash, 0.18), eliteOutline: true, outlineColor: '#8cdae2'
        });
      }

      ctx.save();
      const ringCount = phase2 ? 14 : 10;
      for (let k = 0; k < ringCount; k++) {
        const ga = -nowS * (phase2 ? 4.4 : 3.4) + k * ((Math.PI * 2) / ringCount);
        const gr = 36 + (k % 3) * 19;
        ctx.fillStyle = (phase2 && k % 3 === 0)
          ? 'rgba(140, 218, 226, 0.68)'
          : ((k % 2 === 0) ? 'rgba(245, 238, 240, 0.56)' : 'rgba(158, 146, 152, 0.46)');
        ctx.beginPath();
        ctx.ellipse(e.x + Math.cos(ga) * gr, e.y + 4 + Math.sin(ga) * gr * 0.42, 6.2, 2.3, ga, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      const drawPhase2WingCrystals = (curZ) => {
        if (!phase2) return;
        ctx.save();
        for (let cIdx = 0; cIdx < 5; cIdx++) {
          const ca = nowS * 3.8 + cIdx * 1.256;
          const cx = e.x + Math.cos(ca) * 68;
          const cy = (e.y - curZ - 26) + Math.sin(ca) * 28;
          ctx.fillStyle = (cIdx % 2 === 0) ? 'rgba(156, 238, 248, 0.85)' : 'rgba(255, 226, 156, 0.82)';
          ctx.beginPath();
          ctx.moveTo(cx, cy - 6); ctx.lineTo(cx + 4, cy); ctx.lineTo(cx, cy + 6); ctx.lineTo(cx - 4, cy);
          ctx.closePath(); ctx.fill();
        }
        ctx.restore();
      };

      if (e.diveState === 'aim') {
        const p = Math.max(0, Math.min(1, 1 - (e.diveTimer / (e.aimMaxT || 1.38))));
        const coilFrame = p < 0.52 ? 8 : 9;
        const curZ = 42 + p * 16;
        const flip = e.ux < 0;
        e._curFrame = coilFrame; e._curZ = curZ; e._curFlip = flip;
        ctx.save();
        ctx.strokeStyle = `rgba(235, 244, 248, ${0.28 + p * 0.42})`;
        ctx.lineWidth = 2;
        for (let sIdx = 0; sIdx < 5; sIdx++) {
          const sa = nowS * 5 + sIdx * 1.25;
          const rOut = 74 * (1 - ((nowS * 2.2 + sIdx * 0.2) % 1) * 0.65);
          ctx.beginPath();
          ctx.moveTo(e.x + Math.cos(sa) * rOut, (e.y - curZ - 20) + Math.sin(sa) * rOut * 0.6);
          ctx.lineTo(e.x + Math.cos(sa) * (rOut * 0.45), (e.y - curZ - 20) + Math.sin(sa) * (rOut * 0.28));
          ctx.stroke();
        }
        ctx.restore();
        drawPhase2WingCrystals(curZ);
        return drawAtlasFrame(ctx, 'atlas_boss_gargoyle', coilFrame, e.x, e.y + 10, 240, {
          flipX: flip, z: curZ, whiteFlash: flash, stoneRim: true,
          eliteOutline: p > 0.78, outlineColor: '#ff8268'
        });
      }

      if (e.diveState === 'dive') {
        const ang = Math.atan2(e.uy, e.ux);
        const flip = e.ux < 0;
        const curZ = 18;
        e._curFrame = 10; e._curZ = curZ; e._curFlip = flip;
        const px = -e.uy, py = e.ux;
        ctx.save();
        ctx.lineCap = 'round';
        for (const sgn of [-1, 1]) {
          const wx = e.x + px * sgn * 44, wy = (e.y - curZ - 24) + py * sgn * 32;
          const wGrad = ctx.createLinearGradient(wx, wy, wx - e.ux * 95, wy - e.uy * 95);
          wGrad.addColorStop(0, 'rgba(255, 255, 255, 0.82)');
          wGrad.addColorStop(0.5, 'rgba(140, 218, 226, 0.48)');
          wGrad.addColorStop(1, 'rgba(140, 218, 226, 0)');
          ctx.strokeStyle = wGrad;
          ctx.lineWidth = 5.5;
          ctx.beginPath(); ctx.moveTo(wx, wy); ctx.lineTo(wx - e.ux * 95, wy - e.uy * 95); ctx.stroke();
        }
        ctx.restore();
        drawCrescentSlash(ctx, e.x + e.ux * 32, e.y - 20 + e.uy * 32, ang, 84, 22, 'rgba(24,18,22,0.44)', '#8cdae2', '#ffffff', 0.90);
        return drawAtlasFrame(ctx, 'atlas_boss_gargoyle', 10, e.x, e.y + 10, 248, {
          flipX: flip, z: curZ, whiteFlash: flash, stoneRim: true
        });
      }

      if (e.diveState === 'flare') {
        const flip = heroX < e.x;
        const curZ = 24;
        e._curFrame = 11; e._curZ = curZ; e._curFlip = flip;
        drawPhase2WingCrystals(curZ);
        return drawAtlasFrame(ctx, 'atlas_boss_gargoyle', 11, e.x, e.y + 10, 244, {
          flipX: flip, z: curZ, sx: 1.05, sy: 0.96, whiteFlash: flash, stoneRim: true
        });
      }

      if (e.diveState === 'pounce_leap') {
        const p = Math.max(0, Math.min(1, 1 - (e.diveTimer / (e.pounceMaxT || 0.90))));
        const arcZ = 34 + Math.sin(p * Math.PI) * 78;
        const lFrame = p < 0.38 ? 1 : (p < 0.82 ? 10 : 11);
        const flip = (e.slamTx ?? heroX) < e.x;
        e._curFrame = lFrame; e._curZ = arcZ; e._curFlip = flip;
        drawPhase2WingCrystals(arcZ);
        return drawAtlasFrame(ctx, 'atlas_boss_gargoyle', lFrame, e.x, e.y + 10, 242, {
          flipX: flip, z: arcZ, whiteFlash: flash, stoneRim: true
        });
      }
      if (e.diveState === 'pounce_perch') {
        const flip = heroX < e.x;
        e._curFrame = 13; e._curZ = 2; e._curFlip = flip;
        return drawAtlasFrame(ctx, 'atlas_boss_gargoyle', 13, e.x, e.y + 10, 232, {
          flipX: flip, z: 2, sx: 1.04, sy: 0.96, whiteFlash: flash,
          eliteOutline: true, outlineColor: '#ffd98e'
        });
      }

      if (e.diveState === 'mirror_cast' || e.diveState === 'resonance_charge' || e.diveState === 'resonance_sweep') {
        const flip = heroX < e.x;
        const curZ = 46 + Math.sin(nowS * 9) * 4;
        const rFrame = (e.diveState === 'resonance_sweep' && Math.floor(nowS * 10) % 2 === 0) ? 9 : 12;
        e._curFrame = rFrame; e._curZ = curZ; e._curFlip = flip;
        ctx.save();
        const gRes = ctx.createRadialGradient(e.x, e.y - curZ - 24, 8, e.x, e.y - curZ - 24, 88);
        gRes.addColorStop(0, 'rgba(156, 238, 248, 0.45)');
        gRes.addColorStop(0.6, 'rgba(224, 96, 118, 0.22)');
        gRes.addColorStop(1, 'rgba(156, 238, 248, 0)');
        ctx.fillStyle = gRes;
        ctx.beginPath(); ctx.arc(e.x, e.y - curZ - 24, 88, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
        drawPhase2WingCrystals(curZ);
        return drawAtlasFrame(ctx, 'atlas_boss_gargoyle', rFrame, e.x, e.y + 10, 244, {
          flipX: flip, z: curZ, whiteFlash: Math.max(flash, 0.12),
          eliteOutline: true, outlineColor: '#8cdae2'
        });
      }

      const cycle8 = Math.floor(nowS * (e.diveState === 'swoop' ? 15 : 11.5)) % 8;
      const flapFrame = (a.windupUntil > nowS) ? 8 : (a.strikeUntil > nowS ? 11 : cycle8);
      const wingLiftTable = [-3, 10, 7, 3, -2, 6, 3, 0];
      const hoverZ = (e.diveState === 'swoop' ? 40 : 34) + (wingLiftTable[cycle8] || 0);
      const bankRot = Math.max(-0.15, Math.min(0.15, (e._vx || 0) * 0.0008));
      const flip = e.diveState === 'swoop' ? ((e._vx || 0) < 0) : (heroX < e.x);
      e._curFrame = flapFrame; e._curZ = hoverZ; e._curFlip = flip;

      if (cycle8 === 1 && e._lastGustCycle !== Math.floor(nowS * 11.5)) {
        e._lastGustCycle = Math.floor(nowS * 11.5);
        addSlashBurst(e.x - 36, e.y - hoverZ - 8, Math.PI * 0.75, 30, 'foe_stone', 0.16);
        addSlashBurst(e.x + 36, e.y - hoverZ - 8, Math.PI * 0.25, 30, 'foe_stone', 0.16);
      }
      drawPhase2WingCrystals(hoverZ);
      return drawAtlasFrame(ctx, 'atlas_boss_gargoyle', flapFrame, e.x, e.y + 10, 238, {
        flipX: flip, z: hoverZ, rot: flip ? -bankRot : bankRot, whiteFlash: flash, stoneRim: true
      });
    }

    // --- БОСС 3: ВОЖАК ТОЛСТЫЙ (16 кадров + раскалённые искры молота + пар одышки + ярость «ГОЛОДНЫЙ»!) ---
    if (e.road4Kind === 'boss_fat') {
      if (e.jumpingHidden) return true;
      const enraged = e.hungryT > 0;
      const rageScale = enraged ? 1.08 : 1.0;

      // Искры и жар от тяжёлого боевого молота Толстого
      if (Math.random() < (enraged ? 0.65 : 0.32)) {
        spawnMaterialParticles(e.x + (a.flip ? -48 : 48), e.y - 64, 'resin', 1, { round: true, speed: 34, vz: 75, life: 0.28, size: 4.5 });
      }
      if (e.restT > 0) {
        if (Math.random() < 0.42) {
          spawnMaterialParticles(e.x + (a.flip ? -16 : 16), e.y - 54, 'steam', 1, { round: true, speed: 20, vz: 68, life: 0.40, size: 7 });
        }
        return drawAtlasFrame(ctx, 'atlas_boss_fat', 13, e.x, e.y + 12, 236 * rageScale, {
          flipX: a.flip, whiteFlash: flash, eliteOutline: true, outlineColor: '#8cdae2'
        });
      }
      if (e.drinkingNow) {
        const gulp = 1 + Math.sin(nowS * 15) * 0.035;
        return drawAtlasFrame(ctx, 'atlas_boss_fat', 8, e.x, e.y + 12, 238 * rageScale, {
          flipX: a.flip, sx: gulp, sy: 2 - gulp, whiteFlash: flash
        });
      }

      const pose = compute16FramePose(a, nowS, 17, false);
      if (a.stepDustAcc > 32) {
        a.stepDustAcc = 0;
        spawnMaterialParticles(e.x, e.y, 'orc', 2, { speed: 28, vz: 38, life: 0.24, size: 3.2 });
      }
      return drawAtlasFrame(ctx, 'atlas_boss_fat', pose.frame, e.x + (a.flip ? -pose.lunge : pose.lunge), e.y + 12, 244 * rageScale, {
        flipX: a.flip, sx: pose.sx, sy: pose.sy, z: pose.bob, rot: pose.tilt, whiteFlash: flash,
        eliteOutline: true, outlineColor: enraged ? '#ff7a5c' : '#562924'
      });
    }

    // --- ВСЕ РЯДОВЫЕ, СТРЕЛКИ, ЛЕТУНЫ И ЭЛИТНЫЕ ПОРОДЫ (16 КАДРОВ + ПРУЖИНА ШАГА И FX УДАРОВ!) ---
    const spec = FOE_ANIM_SPECS[e.road4Kind];
    if (!spec) return false;

    const pose = compute16FramePose(a, nowS, spec.stride, e.stun > 0);
    let frame = pose.frame;
    let sx = pose.sx, sy = pose.sy;
    let z = spec.flier ? (18 + Math.sin(nowS * 9 + e.x * 0.05) * 5) : (pose.bob || 0);

    if (spec.flier && frame < 2) {
      frame = 2 + (Math.floor(nowS * 13 + e.x) % 6);
    }
    if (e.feedT > 0) {
      frame = (Math.floor(nowS * 8) % 2 === 0) ? 8 : 11;
      sy = 1 + Math.sin(nowS * 16) * 0.04;
    }

    if (pose.isStrike && a.slashedForStrike !== a.strikeUntil) {
      a.slashedForStrike = a.strikeUntil;
      const hitAng = Math.atan2(heroY - e.y, heroX - e.x);
      if (e.road4Kind !== 'spitter' && e.road4Kind !== 'thrower') {
        addSlashBurst(
          e.x + Math.cos(hitAng) * (spec.size * 0.24),
          e.y - 16 + Math.sin(hitAng) * (spec.size * 0.18),
          hitAng,
          spec.slashR,
          spec.slashKind,
          0.22
        );
        if (spec.elite || e.road4Kind === 'orc' || e.road4Kind === 'idol' || e.road4Kind === 'snag') {
          spawnMaterialParticles(e.x + Math.cos(hitAng) * 20, e.y - 6, spec.mat, spec.elite ? 5 : 2, { speed: 44, life: 0.25, size: 2.8 });
        }
      }
    }

    const age = nowS - a.bornAt;
    let alpha = 1.0;
    if (age < 0.24) {
      const p = age / 0.24;
      alpha = p;
      const grow = 0.74 + 0.26 * p;
      sx *= grow; sy *= grow;
    }

    const scaleMult = (e.fedScale || 1.0) * (e.cacheGuard ? 1.10 : 1.0);
    const drawX = e.x + (a.flip ? -pose.lunge : pose.lunge);
    const ok = drawAtlasFrame(ctx, spec.atlas, frame, drawX, e.y + 6, spec.size * scaleMult, {
      flipX: a.flip, sx, sy, z, rot: pose.tilt, alpha,
      whiteFlash: flash,
      eliteOutline: !!(spec.elite || e.elite || e.cacheGuard),
      stoneRim: !!spec.stoneRim
    });

    // Визуальная индикация изморози Волчицы и угольного ожога Чёрного пса на врагах
    if (typeof g === 'object' && g) {
      if (e._chillUntil && g.t < e._chillUntil) {
        ctx.save();
        ctx.fillStyle = 'rgba(158, 236, 248, 0.78)';
        for (let ic = -1; ic <= 1; ic++) {
          const ix = drawX + ic * 9;
          const iy = e.y - 4 - Math.abs(ic) * 2;
          ctx.beginPath();
          ctx.moveTo(ix - 3, iy + 3); ctx.lineTo(ix, iy - 7); ctx.lineTo(ix + 3, iy + 3);
          ctx.closePath(); ctx.fill();
        }
        ctx.restore();
      }
      if (e._burnUntil && g.t < e._burnUntil) {
        ctx.save();
        const bGlow = ctx.createRadialGradient(drawX, e.y - 18, 2, drawX, e.y - 18, 20);
        bGlow.addColorStop(0, 'rgba(255, 148, 62, 0.44)');
        bGlow.addColorStop(1, 'rgba(255, 90, 36, 0)');
        ctx.fillStyle = bGlow;
        ctx.beginPath(); ctx.arc(drawX, e.y - 18, 20, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
    }

    // ТРИЗ #5 «Охотничья Метка Слова» (строгие угловые скобки < > бирюзы и золота — прицел для рывка Волчьей стаи, без звёзд и кругов!)
    if (e._wordMarkUntil && typeof g === 'object' && g && g.t < e._wordMarkUntil) {
      const mPulse = Math.sin(nowS * 10) * 2.5;
      const hw = (spec.elite ? 24 : 16) + mPulse;
      const cyM = e.y - (spec.elite ? 42 : 28) - z;
      ctx.save();
      ctx.strokeStyle = '#8cdae2';
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(drawX - hw + 5, cyM - 7); ctx.lineTo(drawX - hw, cyM); ctx.lineTo(drawX - hw + 5, cyM + 7);
      ctx.moveTo(drawX + hw - 5, cyM - 7); ctx.lineTo(drawX + hw, cyM); ctx.lineTo(drawX + hw - 5, cyM + 7);
      ctx.stroke();
      ctx.strokeStyle = '#ffe59c';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(drawX, cyM - 10); ctx.lineTo(drawX, cyM - 5);
      ctx.moveTo(drawX, cyM + 5);  ctx.lineTo(drawX, cyM + 10);
      ctx.stroke();
      ctx.restore();
    }

    // Заряд янтарного жала у «Багрового Жалоплюя» точно на луковице хвоста (AIM3: в последние 0,14 с вспыхивает белым ядром и каплей по направлению выстрела!)
    if (e.road4Kind === 'spitter' && (a.windupUntil > nowS || e.pendingSpit)) {
      const ps = e.pendingSpit;
      const wp = ps ? Math.max(0, Math.min(1, 1 - ps.t / (ps.maxT || 0.52))) : (pose.windupProg || 0.5);
      const isNow = ps ? ps.t <= 0.14 : wp > 0.74;
      const tailX = drawX + (a.flip ? -3 : 3);
      const tailY = e.y - 44;
      const orbR = isNow ? 13.5 : (7.5 + wp * 3.5);
      ctx.save();
      const gOrb = ctx.createRadialGradient(tailX, tailY, 1.5, tailX, tailY, orbR);
      gOrb.addColorStop(0, isNow ? '#ffffff' : '#fff0be');
      gOrb.addColorStop(0.42, isNow ? '#ffd37a' : '#ff8a3d');
      gOrb.addColorStop(1, 'rgba(210, 52, 63, 0)');
      ctx.fillStyle = gOrb;
      ctx.beginPath(); ctx.arc(tailX, tailY, orbR, 0, Math.PI * 2); ctx.fill();
      if (isNow) {
        const aimA = ps ? ps.baseA : Math.atan2((heroY - 12) - tailY, heroX - tailX);
        ctx.translate(tailX, tailY);
        ctx.rotate(aimA);
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(0, 0, 3.1, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffd580';
        ctx.beginPath();
        ctx.moveTo(10.5, 0); ctx.lineTo(3.5, -2.6); ctx.lineTo(3.5, 2.6);
        ctx.closePath(); ctx.fill();
      }
      ctx.restore();
    }

    return ok;
  }

  // 11. БОЕВАЯ СИМУЛЯЦИЯ, ХАРДКОРНЫЙ УРОН, УМНЫЙ ИИ СТАИ, МОНЕТИЗАЦИЯ И ТРИ БОССА
  function heroFlatDamage(rawDmg, sourceEnemy) {
    if (typeof receiveHit !== 'function' || !g || g.ended) return;
    const armorMult = (road?.armorUntil > g.t) ? 0.65 : 1.0;
    const temperMult = Math.max(0.68, 1 - (road?.temperRank || 0) * 0.04);
    const finalDmg = Math.max(12, Math.round(rawDmg * armorMult * temperMult));
    receiveHit(finalDmg, false, null, sourceEnemy || null, false, false, true);
  }

  function heroDamage(pctOrFlat, sourceEnemy) {
    const raw = pctOrFlat <= 1.5 ? Math.round(pctOrFlat * 760) : pctOrFlat;
    heroFlatDamage(raw, sourceEnemy);
  }

  const FOE_NAMES_RU = {
    snag: 'Коряжник',
    spitter: 'Багровый Жалоплюй',
    elite_stump: 'Старый Пень',
    idol: 'Мраморный Истукан',
    chick: 'Каменный Горгулёнок',
    elite_guest: 'Каменный Гость',
    mirror_phantom: 'Зеркальный Двойник',
    orc: 'Орк-дубинщик',
    thrower: 'Орк-камнемёт',
    elite_glutton: 'Орк-здоровяк',
    boss_root_node: 'Узел Янтарного Сердца',
    boss_forest: 'Хозяин леса',
    boss_gargoyle: 'Каменная Горгулья',
    boss_fat: 'Толстый'
  };

  function spawnRoadFoe(kind, pos, customHp, extraOpts) {
    if (typeof spawn !== 'function' || !g) return null;
    const typeCode = (kind === 'boss_root_node' || kind.startsWith('elite_') || kind.startsWith('boss_')) ? 5 : 0;
    const foe = spawn(false, false, typeCode, pos ? { position: pos, important: true, avoidHero: false } : { avoidHero: true });
    if (!foe) return null;

    const specs = {
      snag:           { hp: 160,    speed: 98,  r: 11, custom: true, cd: 0.86 },
      spitter:        { hp: 270,    speed: 76,  r: 12, custom: true, cd: 1.0 + Math.random() * 0.5 },
      elite_stump:    { hp: 7600,   speed: 80,  r: 18, custom: true, elite: true, cd: 1.45 },
      idol:           { hp: 465,    speed: 104, r: 11, custom: true, cd: 0.90 },
      chick:          { hp: 345,    speed: 144, r: 10, custom: true, cd: 1.2 },
      elite_guest:    { hp: 22500,  speed: 84,  r: 18, custom: true, elite: true, cd: 1.4 },
      mirror_phantom: { hp: 920,    speed: 0,   r: 18, custom: true, cd: 99 },
      orc:            { hp: 910,    speed: 106, r: 12, custom: true, cd: 0.88 },
      thrower:        { hp: 720,    speed: 82,  r: 11, custom: true, cd: 1.05 + Math.random() * 0.45 },
      elite_glutton:  { hp: 46000,  speed: 98,  r: 20, custom: true, elite: true, cd: 1.65 },
      boss_root_node: { hp: 4200,   speed: 0,   r: 20, custom: true, cd: 99 },
      boss_forest:    { hp: 68000,  speed: 42,  r: 38, custom: true, actBoss: 1 },
      boss_gargoyle:  { hp: 136000, speed: 0,   r: 26, custom: true, actBoss: 2 },
      boss_fat:       { hp: 230000, speed: 96,  r: 26, custom: true, actBoss: 3 }
    };
    const sp = specs[kind] || specs.snag;
    const hp = customHp || sp.hp;
    Object.assign(foe, {
      name: FOE_NAMES_RU[kind] || 'Враг Дороги',
      causeName: 'r4_' + kind,
      towerRole: 'r4_' + kind,
      finalSpec: { sprite: 'r4_' + kind },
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
      road4VulnMult: kind === 'boss_gargoyle' ? 0.50 : 1.0
    }, extraOpts || {});
    if (pos) { foe.x = pos.x; foe.y = pos.y; delete foe.rankArrivalPending; }
    return foe;
  }

  function setCameraZoom(target) {
    if (!g) return;
    const cur = typeof battleViewZoom === 'function' ? battleViewZoom() : 1.0;
    g.viewZoom = { step: 2, at: g.t, from: cur, to: target };
  }

  function spawnMultiSideWaveBurst(land, count, closeRing) {
    if (!road || !g) return;
    const sides = [0, 1, 2].map(k => (k * 2.1 + Math.random() * 0.5));
    for (let i = 0; i < count && g.enemies.length < 190; i++) {
      const baseAng = sides[i % sides.length] + (Math.random() - 0.5) * 0.65;
      const rad = (closeRing ? 205 : 255) + (i % 4) * 24;
      const px = Math.max(115, Math.min(W_WIDTH - 115, g.x + Math.cos(baseAng) * rad));
      const py = Math.max(460, Math.min(W_HEIGHT - 110, g.y + Math.sin(baseAng) * rad));
      if (!walkClear(px, py, 14)) continue;
      if (land === 'forest') spawnRoadFoe((i % 3 === 0) ? 'spitter' : 'snag', { x: px, y: py });
      else if (land === 'court') spawnRoadFoe((i % 3 === 0) ? 'chick' : 'idol', { x: px, y: py });
      else spawnRoadFoe((i % 3 === 0) ? 'thrower' : 'orc', { x: px, y: py });
    }
  }

  function launchActBoss(num) {
    if (!road || !g) return;
    road.clockPaused = true;
    if (Array.isArray(road.bossSeals)) {
      const sl = road.bossSeals.find(s => s.actNum === num);
      if (sl) { sl.used = true; sl.hold = 0; }
    }
    setCameraZoom(1.18);
    triggerBossMicroShake();
    if (typeof sfx === 'function') sfx('waveBig');

    if (num === 1) {
      let best = road.giants[0], bd = 1e9;
      for (const gi of road.giants) {
        const d = Math.hypot(g.x - gi.x, g.y - gi.y);
        if (d < bd) { bd = d; best = gi; }
      }
      best.awake = true;
      road.pen = { x: best.x, y: best.y, rx: 435, ry: 400, size: 870, style: 'thorn' };
      g.x = best.x - 175; g.y = best.y + 45;
      settleEntity(g, 12);

      const boss = spawnRoadFoe('boss_forest', { x: best.x, y: best.y + 15 });
      if (boss) {
        Object.assign(boss, {
          name: 'Хозяин леса', giant: best,
          breathCd: 1.9, rootsCd: 0.48, seedCd: 3.1,
          breathWindup: 0, breathMax: 2.6, slamUntil: 0, phase2Awoken: false
        });
        road.actBoss = boss;
        spawnMaterialParticles(best.x, best.y - 24, 'wood', 16);
      }
      if (typeof announce === 'function') announce('Хозяин леса пробудился! На Выдохе — в светлую тень за стволом!', { seconds: 4.0, priority: 10, now: true });
    } else if (num === 2) {
      let best = road.rotundas.find(r => !r.broken) || road.rotundas[1], bd = 1e9;
      for (const rt of road.rotundas) {
        if (rt.broken) continue;
        const d = Math.hypot(g.x - rt.x, g.y - rt.y);
        if (d < bd) { bd = d; best = rt; }
      }
      road.pen = { x: best.x, y: best.y, rx: 460, ry: 425, size: 920, style: 'marble' };
      g.x = best.x - 165; g.y = best.y + 35;
      settleEntity(g, 12);

      best.cols.forEach(c => { c.broken = false; });
      const arenaVitrineSpots = [
        [best.x - 275, best.y - 210], [best.x + 275, best.y - 210],
        [best.x - 275, best.y + 210], [best.x + 275, best.y + 210]
      ];
      arenaVitrineSpots.forEach((spot, vIdx) => {
        const existing = road.breakables.find(br => br.kind === 'brk_crystal_vitrine' && Math.hypot(br.x - spot[0], br.y - spot[1]) < 140);
        if (existing) {
          existing.broken = false; existing.hp = 2; existing.maxHp = 2;
        } else {
          road.breakables.push({
            id: 'arena-vitrine-' + vIdx, kind: 'brk_crystal_vitrine', mat: 'word', effect: 'glass_shatter',
            x: spot[0], y: spot[1], r: 21, h: 112, hp: 2, maxHp: 2, hitT: 0, broken: false, flipX: spot[0] > best.x
          });
        }
      });

      const boss = spawnRoadFoe('boss_gargoyle', { x: best.x + 55, y: best.y - 10 });
      if (boss) {
        Object.assign(boss, {
          name: 'Каменная Горгулья', rotunda: best,
          diveState: 'hover', diveTimer: 0.90, ux: -1, uy: 0.2, diveDist: 0,
          stunT: 0, volleyCd: 0.45, gustAcc: 0, hoverCount: 0, actionSeq: 1, chainDivesLeft: 0,
          orbitAng: -0.4, orbitDir: 1, _vx: 0, _vy: 0, secondFanT: 0,
          phase2Awoken: false, road4VulnMult: 0.50
        });
        road.actBoss = boss;
        spawnMaterialParticles(best.x + 55, best.y - 24, 'stone', 18);
        addSlashBurst(best.x + 55, best.y - 28, 0, 74, 'prism_cast', 0.28);
      }
      if (typeof announce === 'function') announce('Каменная Горгулья Зеркального зала! Разбивай её Зеркальных Двойников и лови Пике на колонны (УРОН ×2,4)!', { seconds: 4.4, priority: 10, now: true });
    } else if (num === 3) {
      let best = road.camps[0], bd = 1e9;
      for (const cp of road.camps) {
        const d = Math.hypot(g.x - cp.x, g.y - cp.y);
        if (d < bd) { bd = d; best = cp; }
      }
      best.cauldrons.forEach(c => { c.boiling = true; c.cd = 0; c.push = 0; });
      road.pen = { x: best.x, y: best.y, rx: 460, ry: 425, size: 920, style: 'orc' };
      g.x = best.x - 165; g.y = best.y + 115;
      settleEntity(g, 12);

      const boss = spawnRoadFoe('boss_fat', { x: best.x + 35, y: best.y + 85 });
      if (boss) {
        Object.assign(boss, {
          name: 'Толстый', camp: best,
          meal66: false, meal33: false, eatingTarget: null, eatT: 0, drinkingNow: false,
          hungryT: 0, fedArmorT: 0, restT: 0, jumpingHidden: false, phase2Awoken: false,
          chainJumpsLeft: 0, pendingCleaveT: 0, pendingCleaveAng: 0,
          bellyCd: 2.0, cleaveCd: 0.55, throwCd: 3.1, barrageCd: 4.0
        });
        road.actBoss = boss;
        spawnMaterialParticles(best.x + 35, best.y + 45, 'orc', 16);
      }
      if (typeof announce === 'function') announce('Вожак Толстый! Опрокидывай котлы до Обеда, иначе получит +14% HP и Сытую Броню!', { seconds: 4.2, priority: 10, now: true });
    }
    // Если волки уже спасены — сразу ставим их на левый и правый фланги Миши внутри арены Босса!
    if (road.allies.length >= 2) {
      road.allies[0].x = g.x - 62; road.allies[0].y = g.y + 16;
      road.allies[1].x = g.x + 62; road.allies[1].y = g.y + 20;
    }
    if (typeof follow === 'function') follow();
  }

  function isAdFreeVip() {
    try {
      if (typeof save === 'object' && save?.shop?.adFree) return true;
      if (window.MedvedevPlatform?.hasEntitlement?.('ad_free')) return true;
      const raw = typeof localStorage !== 'undefined' ? localStorage.getItem('medvedev-v06') : null;
      if (raw && JSON.parse(raw)?.shop?.adFree) return true;
    } catch {}
    return false;
  }

  async function runCh4RewardedAd(placement) {
    if (isAdFreeVip()) return true;
    try {
      const P = window.MedvedevPlatform;
      if (P && typeof P.showRewarded === 'function') {
        const res = await Promise.resolve(P.showRewarded(placement));
        if (res && (res.completed === true || res.status === 'rewarded')) return true;
        if (res && (res.status === 'closed' || res.status === 'skipped')) return false;
      }
    } catch {}
    return true;
  }

  function applyRoadGiftOption(opt) {
    if (!road || !opt) return;
    road.gifts[opt.id] = true;
    if (opt.id === 'splinter' && g) g.powerLevel = (g.powerLevel || 0) + 2;
    if (opt.id === 'wolves') ensureWolfAllies(true);
  }

  function showRoadGiftModal(actNum) {
    let box = document.getElementById('ch4GiftOverlay');
    if (!box) {
      box = document.createElement('div');
      box.id = 'ch4GiftOverlay';
      box.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(14,22,25,0.82);display:flex;align-items:center;justify-content:center;padding:14px;font-family:Rubik,system-ui,sans-serif;';
      document.body.appendChild(box);
    }
    road.giftModalOpen = true;
    const vip = isAdFreeVip();

    const options = actNum === 1 ? [
      { id: 'splinter', title: 'Щепа великана', tag: 'Урон +25%', desc: 'Выстрелы Слова и серпы Клинка раскалываются об укрытия и крупных врагов острыми щепками (+25% ко всему урону).' },
      { id: 'wolves', title: 'Вожаки волчьей стаи', tag: 'Стая +45%', desc: 'Призывает и усиливает Белую волчицу и Чёрного пса до конца главы: +45% к урону когтей, Клещи Стаи быстрее на 30%.' },
      { id: 'rootStep', title: 'Корневой шаг', tag: 'Скорость', desc: 'Замедление смолы Жалоплюев, корней и морского мелководья снижено вдвое, +15% к скорости бега.' }
    ] : [
      { id: 'stoneSkin', title: 'Каменная выдержка', tag: 'Защита -35%', desc: 'Опрокидывание котла орков или глоток из родника даёт каменный панцирь (-35% входящего урона на 8 с).' },
      { id: 'shards', title: 'Осколочный шторм', tag: 'АоЕ взрыв', desc: 'Каждые 10 убитых врагов выпускают вокруг Миши круговой залп хрустальных клиньев по толпе.' },
      { id: 'giantBane', title: 'Гроза великанов', tag: 'Боссы +30%', desc: '+30% урона по элитным Оркам-здоровякам и финальному вожаку Толстому.' }
    ];

    let picksAllowed = 1;
    const pickedIds = new Set();

    const closeGiftModal = (msg) => {
      road.giftModalOpen = false;
      box.style.display = 'none';
      if (typeof sfx === 'function') sfx('level');
      if (typeof announce === 'function') announce(msg, { seconds: 4.0, priority: 9, now: true });
    };

    box.innerHTML = `
      <div style="width:100%;max-width:372px;background:#f5eee2;color:#182529;border:2.5px solid #d5ad5a;border-radius:16px;padding:15px;box-shadow:0 18px 44px rgba(0,0,0,0.68);">
        <div style="text-align:center;font-size:11px;font-weight:700;color:#8f392c;letter-spacing:0.6px;text-transform:uppercase;">Сундук рубежа · ${actNum === 1 ? '3:00' : '6:00'}</div>
        <h3 style="margin:3px 0 5px;text-align:center;font-size:18px;color:#172721;">${actNum === 1 ? 'Дар Багрового леса' : 'Дар Стеклянного дома'}</h3>
        <div id="ch4GiftSub" style="text-align:center;font-size:12px;color:#4f5f65;margin-bottom:10px;">Выбери 1 усиление бесплатно — или открой сразу 2 Дара + 100% HP!</div>
        <div id="ch4GiftList" style="display:flex;flex-direction:column;gap:8px;"></div>
        <button id="ch4DoubleGiftAd" type="button" style="margin-top:10px;width:100%;background:linear-gradient(180deg,#ffe08a,#e7a83c);border:2px solid #6e4515;border-radius:12px;padding:10px 12px;font-family:inherit;font-size:13px;font-weight:800;color:#172721;cursor:pointer;box-shadow:0 3px 0 #7b531c;">
          ${vip ? '👑 VIP «Без рекламы»: Забрать СРАЗУ 2 Дара + 100% HP!' : '🎬 За рекламу: Забрать СРАЗУ 2 Дара + 100% HP и +150 золота!'}
        </button>
        <div style="text-align:center;font-size:10.5px;color:#665c4e;margin-top:7px;line-height:1.3;">
          ${vip ? 'Статус «Без рекламы» активен — все двойные Дары мгновенны.' : 'Совет: статус «Без рекламы» (499 ₽ в Лавке) даёт все двойные Дары мгновенно без видео.'}
        </div>
      </div>
    `;
    const listEl = box.querySelector('#ch4GiftList');
    const subEl = box.querySelector('#ch4GiftSub');
    const adBtn = box.querySelector('#ch4DoubleGiftAd');

    options.forEach(opt => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.style.cssText = 'background:#fffbf2;border:1.5px solid #cbb793;border-radius:12px;padding:9px 11px;text-align:left;cursor:pointer;color:#182529;font-family:inherit;transition:transform 0.1s;';
      btn.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;font-weight:700;font-size:14px;">
          <span>${opt.title}</span>
          <span style="background:#8f392c;color:#fff;font-size:10px;padding:2px 7px;border-radius:5px;">${opt.tag}</span>
        </div>
        <div style="font-size:11.5px;color:#415258;margin-top:3px;line-height:1.32;">${opt.desc}</div>
      `;
      btn.onclick = () => {
        if (pickedIds.has(opt.id)) return;
        pickedIds.add(opt.id);
        applyRoadGiftOption(opt);
        btn.style.background = '#e4f4e8';
        btn.style.borderColor = '#3f8a58';
        btn.disabled = true;
        if (pickedIds.size >= picksAllowed) {
          const names = options.filter(o => pickedIds.has(o.id)).map(o => o.title).join(' + ');
          closeGiftModal(`Дар получен: ${names} · Следуй по стрелке в Белую арку!`);
        } else {
          subEl.textContent = 'Отлично! Теперь выбери ВТОРОЙ Дар Дороги:';
          subEl.style.color = '#246b3d';
          subEl.style.fontWeight = '700';
          if (typeof sfx === 'function') sfx('heal');
        }
      };
      listEl.appendChild(btn);
    });

    adBtn.onclick = async () => {
      adBtn.disabled = true;
      adBtn.textContent = 'Открываем Двойной Дар Рода…';
      const ok = await runCh4RewardedAd('ch4_double_gift_' + actNum);
      if (!ok) {
        adBtn.disabled = false;
        adBtn.textContent = '🎬 За рекламу: Забрать СРАЗУ 2 Дара + 100% HP и +150 золота!';
        return;
      }
      picksAllowed = 2;
      if (g) {
        g.hp = g.maxhp;
        g.inv = Math.max(g.inv || 0, 3.0);
        g.coins = (g.coins || 0) + 150;
      }
      adBtn.style.display = 'none';
      subEl.textContent = `Полное HP и +150 золота получены! Выбери ${2 - pickedIds.size} любых Дара:`;
      subEl.style.color = '#246b3d';
      subEl.style.fontWeight = '700';
      if (typeof sfx === 'function') sfx('heal');
    };
    box.style.display = 'flex';
  }

  function showFieldSupplyModal() {
    if (!road || !g || road.giftModalOpen) return;
    let box = document.getElementById('ch4SupplyOverlay');
    if (!box) {
      box = document.createElement('div');
      box.id = 'ch4SupplyOverlay';
      box.style.cssText = 'position:fixed;inset:0;z-index:9998;background:rgba(14,22,25,0.80);display:flex;align-items:center;justify-content:center;padding:14px;font-family:Rubik,system-ui,sans-serif;';
      document.body.appendChild(box);
    }
    road.giftModalOpen = true;
    const vip = isAdFreeVip();

    const finishSupply = (msg) => {
      if (road.supplyDrop) road.supplyDrop.opened = true;
      road.giftModalOpen = false;
      box.style.display = 'none';
      if (typeof announce === 'function') announce(msg, { seconds: 3.8, priority: 9, now: true });
    };

    box.innerHTML = `
      <div style="width:100%;max-width:362px;background:#f5eee2;color:#182529;border:2.5px solid #d5ad5a;border-radius:16px;padding:15px;box-shadow:0 18px 44px rgba(0,0,0,0.68);">
        <div style="text-align:center;font-size:11px;font-weight:700;color:#8f392c;letter-spacing:0.6px;text-transform:uppercase;">Поддержка на маршруте</div>
        <h3 style="margin:3px 0 6px;text-align:center;font-size:18px;color:#172721;">Полевой Схрон Рода</h3>
        <div style="text-align:center;font-size:12px;color:#4f5f65;margin-bottom:12px;line-height:1.35;">Впереди тяжёлый рубеж. Возьми походную перевязку или открой полный арсенал Схрона:</div>
        <button id="ch4SupplyAd" type="button" style="width:100%;background:linear-gradient(180deg,#ffe08a,#e7a83c);border:2px solid #6e4515;border-radius:12px;padding:11px 12px;text-align:left;font-family:inherit;cursor:pointer;color:#172721;box-shadow:0 3px 0 #7b531c;margin-bottom:9px;">
          <div style="font-weight:800;font-size:13.5px;">${vip ? '👑 VIP: Боевой Перелом Рода (Мгновенно)' : '🎬 За рекламу: Боевой Перелом Рода'}</div>
          <div style="font-size:11.5px;color:#3d2a10;margin-top:3px;line-height:1.3;">100% Исцеление + Мгновенный Уровень Умения + Панцирь Рода (-35% урона на 14 с) + 120 золота</div>
        </button>
        <button id="ch4SupplyFree" type="button" style="width:100%;background:#fffbf2;border:1.5px solid #cbb793;border-radius:11px;padding:9px 12px;text-align:center;font-family:inherit;font-size:12.5px;font-weight:700;color:#2b3c42;cursor:pointer;">
          Бесплатно: Походная перевязка (+25% HP и +45 золота)
        </button>
      </div>
    `;

    box.querySelector('#ch4SupplyFree').onclick = () => {
      const amt = Math.round(g.maxhp * 0.25);
      if (typeof heal === 'function') heal(amt, false, 'spring');
      else g.hp = Math.min(g.maxhp, g.hp + amt);
      g.coins = (g.coins || 0) + 45;
      if (typeof sfx === 'function') sfx('heal');
      finishSupply('Походная перевязка: +25% HP и +45 золота!');
    };

    const adBtn = box.querySelector('#ch4SupplyAd');
    adBtn.onclick = async () => {
      adBtn.disabled = true;
      const ok = await runCh4RewardedAd('ch4_field_supply');
      if (!ok) { adBtn.disabled = false; return; }
      g.hp = g.maxhp;
      g.inv = Math.max(g.inv || 0, 2.5);
      road.armorUntil = g.t + 14.0;
      g.coins = (g.coins || 0) + 120;
      if (Array.isArray(g.gems)) {
        g.gems.push({ x: g.x, y: g.y, v: Math.max(110, g.need || 140), largeXp: true });
      }
      if (typeof sfx === 'function') sfx('level');
      finishSupply('Боевой Перелом Рода: 100% HP, новое Умение, Панцирь -35% и +120 золота!');
    };
    box.style.display = 'flex';
  }

  function ensureWolfAllies(playHowl, forceNearHero) {
    if (!road || !g) return;
    road.dogEvent.rescued = true;
    if (road.allies.length === 0) {
      const nearDog = !forceNearHero && Math.hypot(g.x - road.dogEvent.x, g.y - road.dogEvent.y) < 180;
      const wx = nearDog ? (road.dogEvent.wolfX || (g.x - 62)) : (g.x - 62);
      const wy = nearDog ? (road.dogEvent.wolfY || (g.y + 16)) : (g.y + 16);
      const hx0 = nearDog ? (road.dogEvent.x + 34) : (g.x + 62);
      const hy0 = nearDog ? (road.dogEvent.y + 16) : (g.y + 20);
      road.allies.push(
        { isWolf: true,  x: wx,  y: wy,  cd: 0.10, dist: 0, trackAcc: 0, moving: false, coilT: 0, pounceT: 0, pounceDur: 0.32, landT: 0, isPincer: false, howlT: playHowl ? 0.65 : 0, flipX: false, dustAcc: 0, target: null, trail: [] },
        { isWolf: false, x: hx0, y: hy0, cd: 0.25, dist: 8, trackAcc: 16, moving: false, coilT: 0, pounceT: 0, pounceDur: 0.32, landT: 0, isPincer: false, howlT: playHowl ? 0.72 : 0, flipX: false, dustAcc: 0, target: null, trail: [] }
      );
    } else {
      if (forceNearHero || Math.hypot(road.allies[0].x - g.x, road.allies[0].y - g.y) > 280) {
        road.allies[0].x = g.x - 62; road.allies[0].y = g.y + 16;
      }
      if (forceNearHero || Math.hypot(road.allies[1].x - g.x, road.allies[1].y - g.y) > 280) {
        road.allies[1].x = g.x + 62; road.allies[1].y = g.y + 20;
      }
      if (playHowl) road.allies.forEach(a => { a.howlT = 0.65; });
    }
    if (playHowl) {
      addSlashBurst(road.allies[0].x, road.allies[0].y - 34, -Math.PI * 0.5, 42, 'howl_wave', 0.42);
      addSlashBurst(road.allies[1].x, road.allies[1].y - 34, -Math.PI * 0.5, 42, 'howl_wave', 0.42);
    }
  }

  function onIntermediateBossKilled(boss) {
    if (!road || !g) return;
    const num = boss.road4ActBoss;
    road.actBoss = null;
    road.pen = null;
    setCameraZoom(1.0);
    triggerBossMicroShake();
    if (typeof sfx === 'function') sfx('arenaWall');

    if (num === 1) {
      if (boss.giant) { boss.giant.awake = false; boss.giant.defeated = true; }
      // Убираем оставшиеся Узлы Панциря при гибели Хозяина леса
      if (Array.isArray(g.enemies)) {
        for (let i = g.enemies.length - 1; i >= 0; i--) {
          if (g.enemies[i]?.road4Kind === 'boss_root_node') g.enemies.splice(i, 1);
        }
      }
      spawnMaterialParticles(boss.x, boss.y - 24, 'wood', 18);
      road.gates[0].state = 'open';
      road.stage = 1;
      g.coins = (g.coins || 0) + 140;
      const curT = readRoadTemper(); curT.boss1 = (curT.boss1 || 0) + 1; writeRoadTemper(curT);
      showRoadGiftModal(1);
    } else if (num === 2) {
      spawnMaterialParticles(boss.x, boss.y - 24, 'stone', 18);
      road.gates[1].state = 'open';
      road.stage = 2;
      g.coins = (g.coins || 0) + 210;
      const curT = readRoadTemper(); curT.boss2 = (curT.boss2 || 0) + 1; writeRoadTemper(curT);
      if (!road.revive2Granted) {
        road.revive2Granted = true;
        g.revivesLeft = Math.max(1, (g.revivesLeft || 0) + 1);
      }
      showRoadGiftModal(2);
    }
  }

  function stepRoad4(dt) {
    if (!g || g.chapterId !== CH_ID || g.ended) return false;
    if (!road || road._run !== g) {
      road = createWorldState();
      road._run = g;
    }
    applyTemperToRun(g);
    if (Array.isArray(g.pois) && g.pois.length) g.pois.length = 0;
    if (road.giftModalOpen) return true;
    if (road.shakeT > 0) road.shakeT = Math.max(0, road.shakeT - dt);

    // 1. Часы Дороги (3:00 Лес · 6:00 Стеклянный дом · 9:00 Берег орков)
    if (!road.clockPaused) {
      road.clock += dt;
      if (road.stage === 0 && road.clock >= 180) { road.clock = 180; launchActBoss(1); }
      else if (road.stage === 1 && road.clock >= 360) { road.clock = 360; launchActBoss(2); }
      else if (road.stage === 2 && road.clock >= 540) { road.clock = 540; launchActBoss(3); }
    } else if (!road.actBoss) {
      road.overtimeAcc += dt;
      if (road.overtimeAcc >= 16) { road.overtimeAcc = 0; road.overtimeMult = Math.min(1.9, road.overtimeMult + 0.12); }
      if (road.stage === 1 && g.y < 4000) {
        road.clockPaused = false;
        if (typeof announce === 'function') announce('Стеклянный дом · В центре Хрустальный Фонтан, бей витрины осколками во врагов!', { seconds: 3.8 });
      } else if (road.stage === 2 && g.y < 2380) {
        road.clockPaused = false;
        if (typeof announce === 'function') announce('Берег орков · Опрокидывай кипящие котлы и взрывай пороховые бочки!', { seconds: 3.8 });
      }
    }

    // 2. Световой рубеж (спасённая стая остаётся с Мишей до конца главы!)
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
        // Переносим спасённых волков через рубеж рядом с Мишей на свои фланги
        if (road.allies.length >= 2) {
          road.allies[0].x = g.x - 56; road.allies[0].y = g.y + 18;
          road.allies[1].x = g.x + 56; road.allies[1].y = g.y + 18;
        }
        if (typeof announce === 'function') {
          announce('Световой рубеж: арка закрылась за спиной, весь опыт притянут к Мише!', { seconds: 3.2 });
        }
      }
    }

    // 3. Поверхности (воспламенённые лужи «Багрового пала» больше НЕ замедляют Мишу, а Дракоша поджигает близкие лужи смолы!)
    let slow = false;
    if (g.y < 680) slow = true;
    const hasDragon = (g.dragon || 0) > 0;
    for (const hz of road.hazards) {
      if (hz.kind === 'puddle') {
        if (!hz.ignited && hasDragon && Math.hypot(g.x - hz.x, g.y - hz.y) < 135) {
          hz.ignited = true;
          hz.t = Math.max(hz.t, 3.2);
          hz.tick = 0.08;
          spawnMaterialParticles(hz.x, hz.y - 4, 'resin', 5, { round: true, speed: 42, vz: 72, life: 0.28 });
        }
        if (!hz.ignited && Math.hypot(g.x - hz.x, g.y - hz.y) < hz.r) slow = true;
      }
      if (hz.kind === 'roots' && hz.active && distSeg(g.x, g.y, hz.x1, hz.y1, hz.x2, hz.y2) < hz.w * 0.5) slow = true;
    }
    if (slow && road._prevHeroPos) {
      const factor = road.gifts.rootStep ? 0.16 : 0.32;
      g.x -= (g.x - road._prevHeroPos.x) * factor;
      g.y -= (g.y - road._prevHeroPos.y) * factor;
    }
    const heroMoveDx = road._prevHeroPos ? (g.x - road._prevHeroPos.x) : 0;
    const heroMoveDy = road._prevHeroPos ? (g.y - road._prevHeroPos.y) : 0;
    const heroMoveLen = Math.hypot(heroMoveDx, heroMoveDy);
    road._prevHeroPos = { x: g.x, y: g.y };

    // Камни Вызова Рубежа: 2,0 с удержания на восьмигранной плите вызывают Босса текущей земли по желанию игрока!
    if (!road.actBoss && !road.clockPaused && Array.isArray(road.bossSeals)) {
      for (const sl of road.bossSeals) {
        if (sl.used || sl.stage !== road.stage) continue;
        if (Math.hypot(g.x - sl.x, g.y - sl.y) <= sl.r + 10) {
          sl.hold += dt;
          if (Math.random() < 0.32) spawnMaterialParticles(sl.x, sl.y - 4, 'word', 1, { speed: 34, life: 0.22 });
          if (sl.hold >= 2.0) {
            sl.used = true;
            sl.hold = 0;
            road.clock = Math.max(road.clock, sl.targetClock);
            launchActBoss(sl.actNum);
            break;
          }
        } else if (sl.hold > 0) {
          sl.hold = Math.max(0, sl.hold - dt * 1.4);
        }
      }
    }

    // 4. Родники, улики, Тайники и разрушаемые объекты
    for (const sp of road.springs) {
      if (sp.cd > 0) sp.cd -= dt;
      const inPen = road.pen && isInsideBossPen(road.pen, sp.x, sp.y, 0);
      if (!inPen && sp.cd <= 0 && g.hp < g.maxhp - 4 && Math.hypot(g.x - sp.x, g.y - sp.y) < 38) {
        const amount = Math.round(g.maxhp * 0.25);
        if (typeof heal === 'function') heal(amount, false, 'spring');
        else g.hp = Math.min(g.maxhp, g.hp + amount);
        if (typeof sfx === 'function') sfx('heal');
        spawnMaterialParticles(sp.x, sp.y - 8, 'word', 8);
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

    // 5. ЖИВАЯ СЦЕНА ПОЛЯНЫ ВОЛЧИЦЫ ДО СПАСЕНИЯ И САМО СПАСЕНИЕ (доступно сразу с 0:00 при подходе + сигнал Слова в 1:05!)
    stepWolfRescueScene(dt);

    // Большие волны, Полевые Схроны Рода и события трёх земель (шкала 0..540 с)
    const c = road.clock;
    if (!road.actBoss && (!road.supplyDrop || road.supplyDrop.opened)) {
      if (!road.fieldOffersDone.forest && road.stage === 0 && c >= 68) {
        road.fieldOffersDone.forest = true;
        const sx = Math.max(260, Math.min(W_WIDTH - 260, g.x + (g.x > 1800 ? -86 : 86)));
        const sy = Math.max(4560, Math.min(6180, g.y - 98));
        const pos = { x: sx, y: sy };
        settleEntity(pos, 18);
        road.supplyDrop = { x: pos.x, y: pos.y, opened: false };
        if (typeof sfx === 'function') sfx('wardReady');
        if (typeof announce === 'function') announce('Полевой Схрон Рода обнаружен у тропы! Подойди за усилением к бою с Хозяином леса!', { seconds: 3.8 });
      } else if (!road.fieldOffersDone.shore && road.stage === 2 && c >= 405) {
        road.fieldOffersDone.shore = true;
        const sx = Math.max(260, Math.min(W_WIDTH - 260, g.x + (g.x > 1800 ? -86 : 86)));
        const sy = Math.max(660, Math.min(2280, g.y - 98));
        const pos = { x: sx, y: sy };
        settleEntity(pos, 18);
        road.supplyDrop = { x: pos.x, y: pos.y, opened: false };
        if (typeof sfx === 'function') sfx('wardReady');
        if (typeof announce === 'function') announce('Полевой Схрон Рода на Берегу! Подготовься к вожаку Толстому!', { seconds: 3.8 });
      }
    }
    if (!road.eventsDone.bigForest && c >= 108 && road.stage === 0 && !road.actBoss) {
      road.eventsDone.bigForest = true;
      setCameraZoom(1.26);
      spawnMultiSideWaveBurst('forest', 30);
      if (typeof sfx === 'function') sfx('waveBig');
      if (typeof announce === 'function') announce('Враги идут! Большая волна Багрового леса с трёх сторон!', { seconds: 3.4 });
    }
    if (!road.eventsDone.windfall && c >= 138 && road.stage === 0) {
      road.eventsDone.windfall = true;
      let delay = 0.3;
      for (const dw of road.deadwoods) {
        if (!dw.fallen) { dw.autoAt = c + delay; delay += 0.65; }
      }
      if (typeof announce === 'function') announce('БУРЕЛОМ! Сухостои падают сами — уходи с дорожек падения!', { seconds: 3.8 });
    }
    if (!road.eventsDone.ball && c >= 255 && road.stage === 1) {
      road.eventsDone.ball = true;
      setCameraZoom(1.26);
      spawnMultiSideWaveBurst('court', 28);
      if (typeof sfx === 'function') sfx('waveBig');
      if (typeof announce === 'function') announce('ХРУСТАЛЬНЫЙ БАЛ! Спящие Истуканы сходят с постаментов Стеклянного дома!', { seconds: 3.8 });
      road.statues.forEach((st, idx) => {
        if (st.state === 'sleep' && Math.hypot(st.x - g.x, st.y - g.y) > 210) {
          st.state = 'waking'; st.wakeT = 0.8 + (idx % 6) * 0.36;
        }
      });
    }
    if (!road.eventsDone.collapse && c >= 312 && road.stage === 1 && !road.actBoss) {
      road.eventsDone.collapse = true;
      const rot = road.rotundas[0];
      rot.broken = true;
      rot.cols.forEach(col => { col.broken = true; spawnMaterialParticles(col.x, col.y, 'stone', 10); });
      if (typeof sfx === 'function') sfx('ukhnebBoom');
      if (typeof announce === 'function') announce('Обвал западной ротонды! Встречай Горгулью (6:00) у целых колонн и витрин!', { seconds: 3.8 });
    }
    if (!road.eventsDone.landing && c >= 455 && road.stage === 2 && !road.actBoss) {
      road.eventsDone.landing = true;
      const gl = spawnRoadFoe('elite_glutton', { x: Math.max(580, Math.min(3020, g.x)), y: 610 }, 54000);
      if (gl && typeof sfx === 'function') sfx('elite');
      if (typeof announce === 'function') announce('Десант с лодок! Здоровяк ломится к кипящему котлу!', { seconds: 3.8 });
    }
    if (!road.eventsDone.greatHorde && c >= 488 && road.stage === 2 && !road.actBoss) {
      road.eventsDone.greatHorde = true;
      setCameraZoom(1.26);
      spawnMultiSideWaveBurst('shore', 36);
      if (typeof sfx === 'function') sfx('waveBig');
      if (typeof announce === 'function') announce('ВЕЛИКАЯ ОРДА БЕРЕГА! Взрывай бочки и стягивай орков к котлам!', { seconds: 4.0 });
    }

    // 6. Интерактивные сухостои и котлы (Player Pass: отзывчивый толчок плечом 0,18 с!)
    for (const dw of road.deadwoods) {
      if (dw.fallen) continue;
      if (dw.autoAt > 0 && c >= dw.autoAt) {
        fallDeadwood(dw, Math.atan2(g.y - dw.y, g.x - dw.x), true);
        continue;
      }
      const d = Math.hypot(dw.x - g.x, dw.y - g.y);
      if (d < 56 && heroMoveLen > 0.22) {
        const dot = ((dw.x - g.x) * heroMoveDx + (dw.y - g.y) * heroMoveDy) / ((d || 1) * heroMoveLen);
        if (dot > 0.10) {
          dw.push += dt;
          if (dw.push >= 0.18) fallDeadwood(dw, Math.atan2(dw.y - g.y, dw.x - g.x), false);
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
      if (d < 58 && heroMoveLen > 0.22) {
        const dot = ((ca.x - g.x) * heroMoveDx + (ca.y - g.y) * heroMoveDy) / ((d || 1) * heroMoveLen);
        if (dot > 0.10) {
          ca.push += dt;
          if (ca.push >= 0.18) tipOverCauldron(ca);
        } else ca.push = Math.max(0, ca.push - dt * 2);
      } else ca.push = Math.max(0, ca.push - dt * 2);
    }

    for (const st of road.statues) {
      if (st.state === 'waking') {
        st.wakeT -= dt;
        if (Math.random() < 0.3) spawnMaterialParticles(st.x, st.y - 34, 'stone', 1, { speed: 28, life: 0.26 });
        if (st.wakeT <= 0) {
          st.state = 'awake';
          spawnMaterialParticles(st.x, st.y - 24, 'stone', 10);
          const awoken = spawnRoadFoe('idol', { x: st.x, y: st.y }, 460);
          if (awoken && awoken._r4Anim) startEnemyAttackAnim(awoken._r4Anim, performance.now() * 0.001, 0.22, 0.18, 0.12);
        }
      }
    }

    // 7. Спавн, волки-спутники, ИИ врагов/боссов, снаряды и частицы
    stepSpawning(dt);
    stepAllies(dt);
    stepCustomEnemiesAndBoss(dt);
    stepHazardsAndAirDrops(dt);
    stepCorpsesAndParticles(dt);

    if (road.gifts.shards) {
      const kNow = g.kills || 0;
      if (road._lastKills === undefined) road._lastKills = kNow;
      if (kNow - road._lastKills >= 10) {
        road._lastKills = kNow;
        spawnMaterialParticles(g.x, g.y - 12, 'stone', 10);
        addSlashBurst(g.x, g.y - 14, 0, 72, 'prism_hit', 0.24);
        addSlashBurst(g.x, g.y - 14, Math.PI, 72, 'prism_hit', 0.24);
        for (const foe of g.enemies) {
          if (foe.hp > 0 && Math.hypot(foe.x - g.x, foe.y - g.y) < 190) {
            if (typeof hurt === 'function') hurt(foe, Math.round(115 * (foe.road4VulnMult || 1.0)), 'bolt');
          }
        }
      }
    }

    g.road4Clock = road.clock;
    g.progressTime = Math.min(540, Math.max(0, road.clock));
    updateRoadHud();
    return true;
  }

  function stepWolfRescueScene(dt) {
    const de = road.dogEvent;
    if (de.rescued || road.stage !== 0) return;

    if (!road.eventsDone.dog && (road.clock >= 26 || Math.hypot(g.x - de.x, g.y - de.y) < 360)) {
      road.eventsDone.dog = true;
      de.active = true;
      if (typeof announce === 'function') {
        announce('Белая волчица зовёт на помощь — Чёрный пёс придавлен стволом! Удержи пятно 3,8 с!', { seconds: 4.2 });
      }
    }

    // Белая волчица активно патрулирует восьмёркой вокруг придавленного Чёрного пса, воет и отгоняет Коряжников!
    if (de.wolfBiteT > 0) de.wolfBiteT -= dt;
    if (de.wolfBiteCd > 0) de.wolfBiteCd -= dt;
    if (de.wolfHowlT > 0) de.wolfHowlT -= dt;
    de.wolfHowlCd -= dt;

    // Если враг подошёл близко к придавленному псу — волчица бросается и рвёт его серебряными когтями!
    let threat = null, td = 148;
    for (const foe of g.enemies) {
      if (!foe || foe.hp <= 0 || foe.road4ActBoss) continue;
      const d = Math.hypot(foe.x - de.x, foe.y - de.y);
      if (d < td) { td = d; threat = foe; }
    }

    if (threat && de.wolfHowlT <= 0) {
      const dx = threat.x - de.wolfX, dy = threat.y - de.wolfY;
      const d = Math.hypot(dx, dy) || 1;
      de.wolfFlip = dx < 0;
      if (d > 24) {
        const step = Math.min(d - 18, 225 * dt);
        de.wolfX += (dx / d) * step;
        de.wolfY += (dy / d) * step;
        de.wolfDist += step;
      }
      if (d < 44 && de.wolfBiteCd <= 0) {
        de.wolfBiteCd = 0.68;
        de.wolfBiteT = 0.26;
        const ang = Math.atan2(dy, dx);
        addSlashBurst(threat.x, threat.y - 12, ang, 28, 'wolf_frost', 0.22);
        spawnMaterialParticles(threat.x, threat.y - 12, 'word', 4, { speed: 40, life: 0.24 });
        if (typeof hurt === 'function') hurt(threat, 48, 'claw');
      }
    } else if (de.wolfHowlT <= 0) {
      if (de.wolfHowlCd <= 0 && Math.hypot(g.x - de.x, g.y - de.y) < 560) {
        de.wolfHowlCd = 4.2;
        de.wolfHowlT = 0.85;
        de.wolfFlip = g.x < de.wolfX;
        const howlAng = Math.atan2(g.y - (de.wolfY - 26), g.x - de.wolfX);
        addSlashBurst(de.wolfX, de.wolfY - 30, howlAng, 40, 'howl_wave', 0.48);
      } else {
        // Патрулирование по открытой передней полудуге перед стволом (y >= de.y + 32..68), чтобы НЕ перекрывать придавленного Чёрного пса!
        de.patrolT += dt * 1.45;
        const swing = Math.sin(de.patrolT);
        const tx = de.x - 12 + swing * 84;
        const ty = de.y + 44 + Math.cos(de.patrolT * 2) * 14;
        const dx = tx - de.wolfX, dy = ty - de.wolfY;
        const d = Math.hypot(dx, dy) || 1;
        if (Math.abs(dx) > 1.5) de.wolfFlip = dx < 0;
        const step = Math.min(d, 138 * dt);
        de.wolfX += (dx / d) * step;
        de.wolfY += (dy / d) * step;
        de.wolfDist += step;
      }
    }

    // Спасение Чёрного пса: 3,8 с удержания светлого пятна (работает в любой момент, без искусственной блокировки по таймеру!)
    if (Math.hypot(g.x - de.x, g.y - de.y) <= 98) {
      de.progress += dt;
      if (Math.random() < 0.35) spawnMaterialParticles(de.x, de.y - 8, 'wood', 1, { speed: 32, life: 0.24 });
      if (de.progress >= 3.8) {
        spawnMaterialParticles(de.x, de.y - 12, 'wood', 16, { speed: 82 });
        ensureWolfAllies(true);
        advanceRoadMomentum(35);
        // Волна освобождения отбрасывает ближайших врагов!
        for (const foe of g.enemies) {
          if (foe && foe.hp > 0 && !foe.road4ActBoss) {
            const d = Math.hypot(foe.x - de.x, foe.y - de.y);
            if (d < 165) {
              const a = Math.atan2(foe.y - de.y, foe.x - de.x);
              slideMove(foe, Math.cos(a) * 48, Math.sin(a) * 48, foe.r || 11);
              foe.stun = 0.7;
            }
          }
        }
        if (typeof sfx === 'function') sfx('wardReady');
        if (typeof announce === 'function') {
          announce('Ствол расколот! Белая волчица и Чёрный пёс встали на фланги Миши!', { seconds: 3.8 });
        }
      }
    } else if (de.progress > 0) {
      de.progress = Math.max(0, de.progress - dt * 0.45);
    }
  }

  function triggerBreakableExplosion(br) {
    if (!br || !road || !g) return;
    if (br.effect === 'resin_burst') {
      // Янтарный кокон Багрового леса: взрывается липкой смолой во врагов (150 px), замедляя их!
      spawnMaterialParticles(br.x, br.y - 14, 'resin', 16, { speed: 96 });
      addSlashBurst(br.x, br.y - 14, 0, 68, 'hound_ember', 0.28);
      addSlashBurst(br.x, br.y - 14, 1.57, 68, 'hound_ember', 0.28);
      if (typeof sfx === 'function') sfx('ukhnebBoom');
      for (const foe of g.enemies) {
        if (!foe || foe.hp <= 0) continue;
        const fd = Math.hypot(foe.x - br.x, foe.y - br.y);
        if (fd < 152) {
          if (typeof hurt === 'function') hurt(foe, Math.round(165 * (foe.road4VulnMult || 1.0)), 'dragon');
          if (!foe.road4ActBoss) foe._chillUntil = g.t + 2.8;
        }
      }
    } else if (br.effect === 'glass_shatter') {
      // Хрустальная витрина Стеклянного дома: веер бритвенных осколков (175 px) + сбивает чешую Горгульи рядом!
      spawnMaterialParticles(br.x, br.y - 16, 'word', 14, { speed: 108 });
      spawnMaterialParticles(br.x, br.y - 16, 'stone', 10, { speed: 88 });
      for (let k = 0; k < 3; k++) addSlashBurst(br.x, br.y - 16, k * 2.09, 76, 'prism_hit', 0.28);
      if (typeof sfx === 'function') sfx('arenaWall');
      for (const foe of g.enemies) {
        if (!foe || foe.hp <= 0) continue;
        const fd = Math.hypot(foe.x - br.x, foe.y - br.y);
        if (fd < 178) {
          if (foe.road4ActBoss === 2 && (!foe.stunT || foe.stunT <= 0)) {
            foe.stunT = 2.0;
            foe.road4VulnMult = 2.1;
            foe.diveState = 'hover';
            foe.diveTimer = 1.8;
            if (typeof announce === 'function') announce('Витрина вдребезги! Осколки пробили чешую Горгульи (2 с, УРОН ×2,1)!', { seconds: 3.0 });
          }
          if (typeof hurt === 'function') hurt(foe, Math.round(230 * (foe.road4VulnMult || 1.0)), 'mirrorblast');
          if (!foe.road4ActBoss) foe.stun = Math.max(foe.stun || 0, 1.0);
        }
      }
    } else if (br.effect === 'keg_boom') {
      // Пороховая смоляная бочка Берега орков: мощный огненный взрыв (185 px), отбрасывает орков и оставляет кратер!
      spawnMaterialParticles(br.x, br.y - 14, 'resin', 18, { round: true, speed: 118, vz: 105 });
      spawnMaterialParticles(br.x, br.y - 14, 'orc', 12, { speed: 102 });
      addSlashBurst(br.x, br.y - 16, 0, 92, 'boss_maul', 0.30);
      addSlashBurst(br.x, br.y - 16, Math.PI, 92, 'boss_maul', 0.30);
      road.hazards.push({ kind: 'crater_scar', x: br.x, y: br.y, r: 96, t: 1.5 });
      if (typeof sfx === 'function') sfx('ukhnebBoom');
      for (const foe of g.enemies) {
        if (!foe || foe.hp <= 0) continue;
        const fd = Math.hypot(foe.x - br.x, foe.y - br.y);
        if (fd < 185) {
          if (typeof hurt === 'function') hurt(foe, Math.round(330 * (foe.road4VulnMult || 1.0)), 'ukhneb');
          foe._burnUntil = g.t + 3.4;
          if (!foe.road4ActBoss) {
            foe.stun = Math.max(foe.stun || 0, 1.15);
            const ka = Math.atan2(foe.y - br.y, foe.x - br.x);
            slideMove(foe, Math.cos(ka) * 34, Math.sin(ka) * 34, foe.r || 12);
          }
        }
      }
    }
    // Цепная детонация соседних пороховых бочек и янтарных коконов (Survivor.io Benchmark Pass!)
    if ((br.effect === 'keg_boom' || br.effect === 'resin_burst') && !br._chainDepth) {
      for (const other of road.breakables) {
        if (!other.broken && other !== br && (other.effect === 'keg_boom' || other.effect === 'resin_burst')) {
          if (Math.hypot(other.x - br.x, other.y - br.y) < 162) {
            other.broken = true;
            other._chainDepth = 1;
            triggerBreakableExplosion(other);
          }
        }
      }
    }
  }

  function stepCachesAndBreakables(dt, heroMoveLen) {
    if (road.supplyDrop && !road.supplyDrop.opened && !road.giftModalOpen) {
      if (Math.hypot(g.x - road.supplyDrop.x, g.y - road.supplyDrop.y) < 56) {
        showFieldSupplyModal();
        return;
      }
    }

    for (const ca of road.caches) {
      if (ca.state === 'opened') continue;
      const d = Math.hypot(g.x - ca.x, g.y - ca.y);
      if (ca.state === 'idle' && d < 320 && !road.actBoss) {
        ca.state = 'guarded';
        const guardHp = ca.land === 0 ? 5800 : (ca.land === 1 ? 17500 : 36000);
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
        advanceRoadMomentum(24);
        spawnMaterialParticles(ca.x, ca.y - 12, 'word', 10);
        g.coins = (g.coins || 0) + 105;
        if (Array.isArray(g.gems)) {
          g.gems.push({ x: g.x, y: g.y, v: Math.max(95, g.need || 125), largeXp: true });
        }
        if (typeof sfx === 'function') sfx('level');
        if (typeof announce === 'function') announce('Тайник Рода открыт: новое умение и +105 золота!', { seconds: 3.4 });
      }
    }

    // ВАЖНО: движок хранит выстрелы Слова в g.shots (а также проверяем серпы Клинка, осколки Отпора, Коготь, Потапыча, Дракошу, стаю волков и шаг Миши!)
    const shots = Array.isArray(g.shots) ? g.shots : (Array.isArray(g.bullets) ? g.bullets : []);
    const clawActive = (g.claw > 0) && ((g.t * 1.4) % 1 < 0.18);
    const dragonActive = (g.dragon > 0) && ((g.t * 1.1) % 1 < 0.14);
    const waveActive = ch4SkillState.waves.length > 0;
    const shardActive = ch4SkillState.shards.length > 0;

    for (const br of road.breakables) {
      if (br.broken) continue;
      if (br.hitT > 0) br.hitT -= dt;
      if (Math.abs(br.x - g.x) > 680 || Math.abs(br.y - g.y) > 540) continue;

      let struck = false;
      for (let i = shots.length - 1; i >= 0; i--) {
        const b = shots[i];
        if (b && Math.hypot(b.x - br.x, b.y - br.y) < br.r + 17) {
          struck = true;
          if (!b.pierce || b.pierce <= 0) shots.splice(i, 1);
          else b.pierce -= 1;
          break;
        }
      }
      if (!struck && clawActive && Math.hypot(g.x - br.x, g.y - br.y) < 104) struck = true;
      if (!struck && dragonActive && Math.hypot(g.x - br.x, g.y - br.y) < 126) struck = true;
      if (!struck && waveActive && ch4SkillState.waves.some(w => Math.hypot(w.x - br.x, w.y - br.y) < w.halfW + 12)) struck = true;
      if (!struck && shardActive && ch4SkillState.shards.some(sh => Math.hypot((sh.x || sh.tx) - br.x, (sh.y || sh.ty) - br.y) < br.r + 18)) struck = true;
      if (!struck && road.allies.some(al => (al.pounceT > 0 || al.moving) && Math.hypot(al.x - br.x, al.y - br.y) < br.r + 22)) struck = true;
      if (!struck && heroMoveLen > 0.22 && Math.hypot(g.x - br.x, g.y - br.y) < br.r + 20) struck = true;

      if (struck && br.hitT <= 0) {
        br.hp -= 1;
        br.hitT = 0.14;
        spawnMaterialParticles(br.x, br.y - 14, br.mat, br.hp <= 0 ? 13 : 5);
        if (br.hp <= 0) {
          br.broken = true;
          advanceRoadMomentum(1.4);
          if (br.effect) triggerBreakableExplosion(br);
          else if (typeof sfx === 'function') sfx('hit');

          const roll = Math.random();
          if (br.richLoot) {
            g.coins = (g.coins || 0) + 38;
            const amt = Math.round(g.maxhp * 0.10);
            if (typeof heal === 'function') heal(amt, false, 'breakable');
            else g.hp = Math.min(g.maxhp, g.hp + amt);
            if (Array.isArray(g.gems)) g.gems.push({ x: br.x, y: br.y, v: 18, largeXp: true });
          } else if (roll < 0.18) {
            const amt = Math.round(g.maxhp * 0.11);
            if (typeof heal === 'function') heal(amt, false, 'breakable');
            else g.hp = Math.min(g.maxhp, g.hp + amt);
            if (Array.isArray(g.gems)) g.gems.push({ x: br.x, y: br.y, v: 8 });
          } else if (roll < 0.48) {
            g.coins = (g.coins || 0) + 22;
            if (Array.isArray(g.gems)) g.gems.push({ x: br.x, y: br.y, v: 14, largeXp: true });
          } else if (Array.isArray(g.gems)) {
            g.gems.push({ x: br.x, y: br.y, v: 7 });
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
        cp.vx *= 0.84;
        cp.vy *= 0.84;
      }
      if (cp.age >= 0.95) road.corpses.splice(i, 1);
    }
    for (let i = road.particles.length - 1; i >= 0; i--) {
      const pt = road.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) { road.particles.splice(i, 1); continue; }
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.z += pt.vz * dt;
      if (!pt.round) pt.vz -= 295 * dt;
      if (pt.z < 0) { pt.z = 0; pt.vz = Math.abs(pt.vz) * 0.34; pt.vx *= 0.64; pt.vy *= 0.64; }
      pt.rot += pt.vrot * dt;
    }
  }

  function fallDeadwood(dw, angle, hurtsHero) {
    dw.fallen = true;
    dw.fallAngle = angle;
    if (!hurtsHero) advanceRoadMomentum(6);
    spawnMaterialParticles(dw.x, dw.y - 16, 'wood', 9);
    const x2 = dw.x + Math.cos(angle) * 235, y2 = dw.y + Math.sin(angle) * 235;
    road.hazards.push({
      kind: 'fall_shadow', x1: dw.x, y1: dw.y, x2, y2, w: 68,
      windup: hurtsHero ? 1.0 : 0.25, hurtsHero
    });
  }

  function tipOverCauldron(ca) {
    ca.boiling = false; ca.cd = 75; ca.push = 0; ca.puddleT = 4.6;
    advanceRoadMomentum(6);
    spawnMaterialParticles(ca.x, ca.y - 10, 'resin', 12);
    spawnMaterialParticles(ca.x, ca.y - 18, 'steam', 6, { round: true, vz: 75, life: 0.45, size: 6 });
    if (typeof sfx === 'function') sfx('ukhnebBoom');
    if (road.gifts.stoneSkin && g) road.armorUntil = g.t + 6.0;

    for (const foe of g.enemies) {
      if (foe.hp <= 0 || foe.road4ActBoss) continue;
      const d = Math.hypot(foe.x - ca.x, foe.y - ca.y);
      if (d < 145 && typeof hurt === 'function') hurt(foe, 165, 'bolt');
      if ((foe.road4Kind === 'orc' || foe.road4Kind === 'thrower') && d < 305) {
        foe.road4Custom = true;
        foe.feedT = 4.2;
        foe.feedX = ca.x + 14 + (Math.random() - 0.5) * 52;
        foe.feedY = ca.y + 20 + (Math.random() - 0.5) * 36;
      }
      if (foe.road4Kind === 'elite_glutton' && d < 265) {
        foe.stun = 2.6;
        foe.road4VulnMult = 1.35;
      }
    }
  }

  function stepSpawning(dt) {
    const c = road.clock;
    const capBase = road.actBoss ? 28
      : (c < 25 ? 48 : c < 108 ? 78 : c < 180 ? 118 : c < 255 ? 88 : c < 360 ? 128 : c < 488 ? 118 : 168);
    const cap = Math.min(195, Math.round(capBase * road.overtimeMult));

    // Мгновенный плотный авангард на 0:01 — бой начинается с первой же секунды!
    if (!road.eventsDone.vanguard && c >= 0.4 && road.stage === 0 && g.enemies.length < 8) {
      road.eventsDone.vanguard = true;
      spawnMultiSideWaveBurst('forest', 13, true);
      trackCh4('run_vanguard');
    }
    if (!road.eventsDone.introHint && c >= 3.2 && road.stage === 0 && !road.actBoss) {
      road.eventsDone.introHint = true;
      if (typeof announce === 'function') {
        announce('Иди на север по Дороге: взрывай янтарные коконы во врагов и спаси волчью стаю!', { seconds: 3.8 });
      }
    }

    if (c >= 56 && !road.elitesDone.stump && road.stage === 0) {
      road.elitesDone.stump = true;
      spawnRoadFoe('elite_stump', { x: Math.max(220, Math.min(3380, g.x + 205)), y: Math.max(4500, g.y - 240) });
      if (typeof sfx === 'function') sfx('elite');
      if (typeof announce === 'function') announce('Элита: Старый Пень · Стволы режут его корни!', { seconds: 3.2, now: true });
    }
    if (c >= 232 && !road.elitesDone.guest && road.stage === 1) {
      road.elitesDone.guest = true;
      spawnRoadFoe('elite_guest', { x: Math.max(220, Math.min(3380, g.x - 205)), y: Math.max(2600, g.y - 240) });
      if (typeof sfx === 'function') sfx('elite');
      if (typeof announce === 'function') announce('Элита: Каменный Гость · Уходи с дорожки его трости!', { seconds: 3.2, now: true });
    }
    if (c >= 412 && !road.elitesDone.glutton && road.stage === 2) {
      road.elitesDone.glutton = true;
      spawnRoadFoe('elite_glutton', { x: Math.max(240, Math.min(3360, g.x + 200)), y: Math.max(700, g.y - 250) });
      if (typeof sfx === 'function') sfx('elite');
      if (typeof announce === 'function') announce('Элита: Орк-здоровяк ищет кипящий котёл!', { seconds: 3.2, now: true });
    }

    if (g.enemies.length >= cap) return;
    road.spawnAcc -= dt;
    if (road.spawnAcc > 0) return;
    road.spawnAcc = road.actBoss ? 0.42 : (c >= 488 ? 0.095 : 0.125);

    const land = g.y > 4200 ? 'forest' : (g.y > 2450 ? 'court' : 'shore');
    const batch = g.enemies.length < 26 ? 5 : (c >= 488 ? 4 : 3);

    for (let i = 0; i < batch && g.enemies.length < cap; i++) {
      const ang = ((i * 2.09) + Math.random() * 1.1 + c * 0.17) % (Math.PI * 2);
      const radX = road.pen ? ((road.pen.rx || road.pen.size * 0.5) * 0.82) : (230 + Math.random() * 92);
      const radY = road.pen ? ((road.pen.ry || road.pen.size * 0.46) * 0.82) : radX;
      const cx = road.pen ? road.pen.x : g.x;
      const cy = road.pen ? road.pen.y : g.y;
      const px = Math.max(115, Math.min(W_WIDTH - 115, cx + Math.cos(ang) * radX));
      const py = Math.max(460, Math.min(W_HEIGHT - 110, cy + Math.sin(ang) * radY));
      if (!walkClear(px, py, 14)) continue;

      if (land === 'forest') {
        const spitter = (!road.actBoss && c >= 7 && Math.random() < 0.30);
        const scale = 1 + Math.min(1.0, c / 180) * 1.05;
        spawnRoadFoe(spitter ? 'spitter' : 'snag', { x: px, y: py }, Math.round((spitter ? 265 : 155) * scale));
      } else if (land === 'court') {
        if (!road.actBoss && c >= 190 && Math.random() < 0.15) {
          spawnFlockHazard(px, py);
        } else {
          const isChick = (!road.actBoss && Math.random() < 0.28);
          const scale = 1 + Math.min(1.0, Math.max(0, c - 180) / 180) * 0.95;
          spawnRoadFoe(isChick ? 'chick' : 'idol', { x: px, y: py }, Math.round((isChick ? 335 : 455) * scale));
        }
      } else {
        const thrower = (!road.actBoss && Math.random() < 0.30);
        const scale = 1 + Math.min(1.0, Math.max(0, c - 360) / 180) * 0.95;
        spawnRoadFoe(thrower ? 'thrower' : 'orc', { x: px, y: py }, Math.round((thrower ? 710 : 895) * scale));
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
      w: 70, windup: 0.85, active: false, dist: 0
    });
  }

  // 5-РЕЖИМНЫЙ ИИ ВОЛЧЬЕЙ СТАИ: УКЛОНЕНИЕ ОТ ТЕЛЕГРАФОВ БОССОВ, «ВЬЮЖНЫЙ ЗАСЛОН», СИНХРОННЫЕ «КЛЕЩИ СТАИ», ФЛАНГОВАЯ ОХОТА, СЛЕДЫ ЛАП И ЛЕНТЫ АУРЫ!
  function stepAllies(dt) {
    for (let i = road.wolfTracks.length - 1; i >= 0; i--) {
      road.wolfTracks[i].t -= dt;
      if (road.wolfTracks[i].t <= 0) road.wolfTracks.splice(i, 1);
    }
    if (!road.allies.length) return;

    const upgraded = !!road.gifts.wolves;
    const bossExposed = !!(road.actBoss && (
      (road.actBoss.road4ActBoss === 2 && road.actBoss.stunT > 0) ||
      (road.actBoss.road4ActBoss === 3 && (road.actBoss.restT > 0 || road.actBoss.hungryT > 0)) ||
      (road.actBoss.road4ActBoss === 1 && road.actBoss.phase2Awoken && !g.enemies.some(n => n?.hp > 0 && n.road4Kind === 'boss_root_node'))
    ));
    const rate = (upgraded ? 1.42 : 1.0) * (bossExposed ? 1.45 : 1.0);
    // ВАЖНО: базовый урон на шкале skillMainValue (hurt() сам умножает на мощь Рода и Силу!)
    const baseDmg = Math.round((upgraded ? 58 : 40) * (1 + ((road.temperRank || 0) >= 3 ? 0.20 : 0)));

    // Режим 2 — Экстренный телохранитель «Вьюжный Заслон Волчицы» при HP Миши < 50%!
    road.packGuardCd = Math.max(0, (road.packGuardCd || 0) - dt);
    if (road.packGuardCd <= 0 && g.hp > 0 && g.hp < g.maxhp * 0.50) {
      const closeDanger = g.enemies.some(e => e && e.hp > 0 && Math.hypot(e.x - g.x, e.y - g.y) < 138)
        || road.hazards.some(hz => (hz.kind === 'scorpion_bolt' || hz.kind === 'feather_shot') && Math.hypot(hz.x - g.x, hz.y - g.y) < 145);
      if (closeDanger) {
        road.packGuardCd = upgraded ? 8.0 : 10.5;
        const w0 = road.allies[0];
        w0.x = g.x - 42; w0.y = g.y + 12;
        w0.howlT = 0.56;
        road.armorUntil = Math.max(road.armorUntil || 0, g.t + 3.0);
        addSlashBurst(g.x, g.y - 20, -Math.PI * 0.5, 68, 'howl_wave', 0.44);
        addSlashBurst(g.x, g.y - 16, 0, 62, 'wolf_frost', 0.30);
        addSlashBurst(g.x, g.y - 16, Math.PI, 62, 'wolf_frost', 0.30);
        spawnMaterialParticles(g.x, g.y - 16, 'word', 10, { speed: 78, life: 0.30 });
        for (let hi = road.hazards.length - 1; hi >= 0; hi--) {
          const hz = road.hazards[hi];
          if ((hz.kind === 'scorpion_bolt' || hz.kind === 'feather_shot') && Math.hypot(hz.x - g.x, hz.y - g.y) < 155) {
            spawnMaterialParticles(hz.x, hz.y - 6, 'word', 4);
            road.hazards.splice(hi, 1);
          }
        }
        for (const foe of g.enemies) {
          if (!foe || foe.hp <= 0 || foe.road4ActBoss) continue;
          const fd = Math.hypot(foe.x - g.x, foe.y - g.y);
          if (fd < 150) {
            const ka = Math.atan2(foe.y - g.y, foe.x - g.x);
            slideMove(foe, Math.cos(ka) * 52, Math.sin(ka) * 52, foe.r || 11);
            foe._chillUntil = g.t + 2.8;
            foe.stun = Math.max(foe.stun || 0, 0.55);
          }
        }
      }
    }

    // Периодический «Зов стаи»
    road.packHowlCd -= dt;
    if (road.packHowlCd <= 0 && g.enemies.length > 0) {
      road.packHowlCd = upgraded ? 8.2 : 10.5;
      for (const al of road.allies) {
        al.howlT = 0.48;
        addSlashBurst(al.x, al.y - 32, al.flipX ? Math.PI : 0, 34, 'howl_wave', 0.34);
      }
    }

    // Режим 3 — Синхронный перекрёстный удар «Клещи Стаи» (X-Pincer раз в 5,6 с / 4,2 с!)
    road.packPincerCd = (road.packPincerCd === undefined ? 3.5 : road.packPincerCd) - dt;
    if (road.packPincerCd <= 0 && road.allies.length >= 2 && !(road.actBoss?.road4ActBoss === 1 && road.actBoss.breathWindup > 0.3)) {
      let prio = null, prioScore = -1e9;
      for (const foe of g.enemies) {
        if (!foe || foe.hp <= 0) continue;
        const dh = Math.hypot(foe.x - g.x, foe.y - g.y);
        if (dh > 285) continue;
        let sc = (foe.road4Kind === 'boss_root_node' ? 520 : foe.road4Kind === 'mirror_phantom' ? 500 : foe.road4ActBoss ? 420 : foe.elite ? 340 : 120) - dh * 0.4;
        if (foe._wordMarkUntil && g.t < foe._wordMarkUntil) sc += 140;
        if (foe.road4Kind === 'spitter' || foe.road4Kind === 'thrower') sc += 75;
        if (sc > prioScore) { prioScore = sc; prio = foe; }
      }
      if (prio && road.allies.every(a => Math.hypot(a.x - prio.x, a.y - prio.y) < 235)) {
        road.packPincerCd = upgraded ? 4.2 : 5.6;
        road.allies.forEach((al, idx) => {
          const sign = idx === 0 ? -1 : 1;
          al.pincerFlankX = prio.x + sign * 68;
          al.pincerFlankY = prio.y + (idx === 0 ? -22 : 22);
          al.flipX = sign > 0;
          al.coilT = 0.18;
          al.pincerTarget = prio;
        });
      } else {
        road.packPincerCd = 0.9;
      }
    }

    // Режим 1 — Проверка опасных телеграфов босса (Выдох Хозяина леса / Пике Горгульи)
    let forestSafeSpot = null;
    if (road.actBoss && road.actBoss.road4ActBoss === 1 && road.actBoss.breathWindup > 0.12 && road.actBoss.giant?.retinue?.length) {
      const b = road.actBoss;
      let bestTr = null, btd = 1e9;
      for (const tr of b.giant.retinue) {
        if (tr.broken) continue;
        const d = Math.hypot(tr.x - g.x, tr.y - g.y);
        if (d < btd) { btd = d; bestTr = tr; }
      }
      if (bestTr) {
        const vx = bestTr.x - b.x, vy = bestTr.y - b.y;
        const vl = Math.hypot(vx, vy) || 1;
        forestSafeSpot = { x: bestTr.x + (vx / vl) * 58, y: bestTr.y + (vy / vl) * 58, nx: -vy / vl, ny: vx / vl };
      }
    }

    let wolfTarget = null;

    road.allies.forEach((al, idx) => {
      if (!Array.isArray(al.trail)) al.trail = [];
      if (al.landT > 0) al.landT = Math.max(0, al.landT - dt);
      if (al.howlT > 0) al.howlT -= dt;

      // Плавный сближающий заход на фланг во время coilT -> молниеносный X-рывок «Клещи Стаи» сквозь цель без телепортации!
      if (al.coilT > 0) {
        al.coilT -= dt;
        if (al.pincerFlankX !== undefined) {
          const fdx = al.pincerFlankX - al.x, fdy = al.pincerFlankY - al.y;
          const fd = Math.hypot(fdx, fdy) || 1;
          if (fd > 4) {
            const fStep = Math.min(fd, 560 * dt);
            al.x += (fdx / fd) * fStep;
            al.y += (fdy / fd) * fStep;
          }
        }
        if (al.coilT <= 0 && al.pincerTarget && al.pincerTarget.hp > 0) {
          const pt = al.pincerTarget;
          al.pincerTarget = null;
          const pAng = Math.atan2(pt.y - al.y, pt.x - al.x);
          al.flipX = Math.cos(pAng) < 0;
          al.x = pt.x + Math.cos(pAng) * 36;
          al.y = pt.y + Math.sin(pAng) * 28;
          al.pounceDur = 0.34;
          al.pounceT = 0.34;
          al.isPincer = true;
          al.cd = 0.48;
          addSlashBurst(pt.x, pt.y - 16, pAng, 56, al.isWolf ? 'wolf_frost' : 'hound_ember', 0.30);
          addSlashBurst(pt.x, pt.y - 16, pAng + Math.PI * 0.5, 42, al.isWolf ? 'prism_hit' : 'word_steel', 0.24);
          spawnMaterialParticles(pt.x, pt.y - 16, al.isWolf ? 'word' : 'resin', 7, { speed: 78, life: 0.28 });
          if (al.isWolf && !pt.road4ActBoss) pt._chillUntil = g.t + 2.6;
          if (!al.isWolf) pt._burnUntil = g.t + 3.4;
          if (typeof hurt === 'function') {
            hurt(pt, Math.round(baseDmg * 1.95 * (pt.road4VulnMult || 1.0)), 'claw');
          }
        }
        return;
      }

      if (al.pounceT > 0) {
        al.pounceT -= dt;
        if (al.pounceT <= 0) {
          al.isPincer = false;
          al.landT = 0.11;
        }
      }

      const flankSign = idx === 0 ? -1 : 1;

      // Если идёт Багровый Выдох Хозяина леса — стая умно прячется в светлую тень за стволом вместе с Мишей!
      if (forestSafeSpot) {
        const tx = forestSafeSpot.x + forestSafeSpot.nx * (flankSign * 26);
        const ty = forestSafeSpot.y + forestSafeSpot.ny * (flankSign * 26);
        const dx = tx - al.x, dy = ty - al.y;
        const d = Math.hypot(dx, dy) || 1;
        if (d > 10) {
          const step = Math.min(d, 410 * dt);
          al.x += (dx / d) * step;
          al.y += (dy / d) * step;
          al.flipX = dx < 0;
          al.moving = true;
          al.dist = (al.dist || 0) + step;
        } else {
          al.moving = false;
        }
      } else {
        // Выбор цели по роли: Волчица — левый фланг, стрелки и летуны; Чёрный пёс — правый фланг, Узлы Панциря, элиты и боссы!
        let best = null, bestScore = -1e9;
        for (const foe of g.enemies) {
          if (!foe || foe.hp <= 0) continue;
          const dHero = Math.hypot(foe.x - g.x, foe.y - g.y);
          if (dHero > 310 && foe.road4Kind !== 'boss_root_node' && foe.road4Kind !== 'mirror_phantom') continue;
          const dSelf = Math.hypot(foe.x - al.x, foe.y - al.y);
          let score = 310 - dSelf * 0.68 - dHero * 0.32;
          score += ((foe.x - g.x) * flankSign > 0) ? 55 : -22;
          if (foe.road4Kind === 'boss_root_node') score += 230;
          if (foe.road4Kind === 'mirror_phantom') score += (idx === 0 ? 280 : 190);
          if (foe._wordMarkUntil && g.t < foe._wordMarkUntil) score += 95;
          if (idx === 0 && (foe.road4Kind === 'spitter' || foe.road4Kind === 'thrower' || foe.road4Kind === 'chick')) score += 110;
          if (idx === 1 && (foe.elite || foe.road4ActBoss)) score += 105;
          if (idx === 1 && !foe.road4ActBoss && foe._chillUntil && g.t < foe._chillUntil) score += 65;
          if (idx === 1 && wolfTarget && foe === wolfTarget && !foe.road4ActBoss && foe.road4Kind !== 'boss_root_node') score -= 190;
          if (score > bestScore) { bestScore = score; best = foe; }
        }
        if (idx === 0) wolfTarget = best;
        al.target = best;

        const guardX = g.x + flankSign * 64;
        const guardY = g.y + (idx === 0 ? 14 : 22);
        const distToHero = Math.hypot(al.x - g.x, al.y - g.y);
        if (distToHero > 395) {
          al.x = guardX;
          al.y = guardY;
          al.trail.length = 0;
          addSlashBurst(al.x, al.y - 16, 0, 22, al.isWolf ? 'wolf_frost' : 'hound_ember', 0.18);
        }
        const leashBack = distToHero > 255;
        let gx = (!leashBack && best) ? (best.x + flankSign * (best.road4ActBoss ? 52 : 26)) : guardX;
        let gy = (!leashBack && best) ? (best.y + (idx === 0 ? -10 : 12)) : guardY;

        // Уклонение от полосы Пике, Каменного Прыжка и лучей Резонанса Горгульи!
        if (road.actBoss && road.actBoss.road4ActBoss === 2) {
          const b = road.actBoss;
          if (b.diveState === 'aim') {
            const perp = (al.x - b.x) * (-b.uy) + (al.y - b.y) * b.ux;
            if (Math.abs(perp) < 68) {
              const side = perp >= 0 ? 1 : -1;
              gx = al.x + (-b.uy) * side * 95;
              gy = al.y + b.ux * side * 95;
            }
          } else if (b.diveState === 'pounce_leap' && b.slamTx !== undefined) {
            const sd = Math.hypot(al.x - b.slamTx, al.y - b.slamTy);
            if (sd < 126) {
              const sa = Math.atan2(al.y - b.slamTy, al.x - b.slamTx);
              gx = b.slamTx + Math.cos(sa) * 145;
              gy = b.slamTy + Math.sin(sa) * 145;
            }
          }
        }

        const dx = gx - al.x, dy = gy - al.y;
        const d = Math.hypot(dx, dy) || 1;
        if (Math.abs(dx) > 3.5) al.flipX = dx < 0;

        if (d > 14 && al.howlT <= 0) {
          const spd = leashBack ? 430 : (al.pounceT > 0 ? 385 : (upgraded ? 325 : 294));
          const step = Math.min(d - 10, spd * dt);
          al.x += (dx / d) * step;
          al.y += (dy / d) * step;
          al.dist = (al.dist || 0) + step;
          al.dustAcc = (al.dustAcc || 0) + step;
          al.trackAcc = (al.trackAcc || 0) + step;
          al.moving = true;

          // Светящиеся следы волчьих лап на земле каждые 34 px шага!
          if (al.trackAcc >= 34) {
            al.trackAcc = 0;
            al.trackSide = (al.trackSide || 1) * -1;
            if (road.wolfTracks.length >= 36) road.wolfTracks.shift();
            const moveAng = Math.atan2(dy, dx);
            road.wolfTracks.push({
              x: al.x + (-dy / d) * al.trackSide * 5,
              y: al.y + (dx / d) * al.trackSide * 5,
              ang: moveAng,
              isWolf: al.isWolf,
              t: 1.45,
              maxT: 1.45
            });
          }

          if (al.dustAcc > 42) {
            al.dustAcc = 0;
            ch4SkillState.windStreaks.push({
              x: al.x, y: al.y + 2,
              ux: dx / d, uy: dy / d, len: 16,
              col: al.isWolf ? '#9ee7f0' : '#ff9448', t: 0.20, maxT: 0.20
            });
          }
        } else {
          al.moving = false;
        }

        al.cd -= dt * rate;
        if (best && !leashBack && al.cd <= 0) {
          const distFoe = Math.hypot(best.x - al.x, best.y - al.y);
          if (distFoe < 98) {
            al.cd = 0.52;
            al.pounceDur = 0.30;
            al.pounceT = 0.30;
            const pAng = Math.atan2(best.y - al.y, best.x - al.x);
            al.flipX = Math.cos(pAng) < 0;
            if (distFoe > 32) {
              al.x += Math.cos(pAng) * Math.min(36, distFoe - 22);
              al.y += Math.sin(pAng) * Math.min(36, distFoe - 22);
            }

            let biteMult = 1.0;
            if (best._wordMarkUntil && g.t < best._wordMarkUntil) {
              best._wordMarkUntil = 0;
              biteMult *= 1.65;
              addSlashBurst(best.x, best.y - 14, pAng + 0.55, 44, 'wolf_frost', 0.26);
              addSlashBurst(best.x, best.y - 14, pAng - 0.55, 44, 'hound_ember', 0.26);
              spawnMaterialParticles(best.x, best.y - 14, 'word', 5, { speed: 62, life: 0.26 });
            }

            if (al.isWolf) {
              addSlashBurst(best.x, best.y - 14, pAng, 36, 'wolf_frost', 0.24);
              spawnMaterialParticles(best.x, best.y - 14, 'word', 4, { speed: 46, life: 0.24 });
              if (!best.road4ActBoss) {
                best._chillUntil = g.t + 2.4;
                if (best.road4Kind === 'spitter' || best.road4Kind === 'thrower') {
                  best.stun = Math.max(best.stun || 0, 0.35);
                }
              }
            } else {
              addSlashBurst(best.x, best.y - 14, pAng + 0.18, 38, 'hound_ember', 0.24);
              addSlashBurst(best.x, best.y - 14, pAng - 0.22, 30, 'hound_ember', 0.20);
              spawnMaterialParticles(best.x, best.y - 14, 'resin', 4, { speed: 50, life: 0.24 });
              best._burnUntil = g.t + 3.0;
              if (!best.road4ActBoss) best.road4VulnMult = Math.max(best.road4VulnMult || 1.0, 1.15);
              if (best._chillUntil && g.t < best._chillUntil) {
                biteMult *= 1.65;
                if (!best.road4ActBoss) best.stun = Math.max(best.stun || 0, 0.45);
                spawnMaterialParticles(best.x, best.y - 16, 'word', 5, { speed: 68, life: 0.28 });
                spawnMaterialParticles(best.x, best.y - 16, 'resin', 5, { round: true, speed: 64, vz: 84, life: 0.28 });
              }
              for (const hz of road.hazards) {
                if (hz.kind === 'puddle' && !hz.ignited && Math.hypot(hz.x - best.x, hz.y - best.y) < hz.r + 44) {
                  hz.ignited = true;
                  hz.t = Math.max(hz.t, 3.4);
                  hz.tick = 0.08;
                }
              }
            }
            if (typeof hurt === 'function') hurt(best, Math.round(baseDmg * biteMult * (best.road4VulnMult || 1.0)), 'claw');
          }
        }
      }

      // Обновляем шлейф ленты вьюги / углей за волком
      const zNow = al.pounceT > 0 ? Math.sin((1 - al.pounceT / (al.pounceDur || 0.32)) * Math.PI) * (al.isPincer ? 28 : 22) : 0;
      const head = al.trail[0];
      if (!head || Math.hypot(al.x - head.x, al.y - head.y) >= 6) {
        al.trail.unshift({ x: al.x, y: al.y, z: zNow });
        if (al.trail.length > 7) al.trail.pop();
      } else if (al.trail.length > 0 && !al.moving && al.pounceT <= 0) {
        al.trail.pop();
      }
    });

    // ЖЁСТКАЯ ПОКАДРОВАЯ СЕПАРАЦИЯ ВОЛКОВ (minSep = 78 px — НИКОГДА не слипаются!)
    if (road.allies.length >= 2) {
      const a0 = road.allies[0], a1 = road.allies[1];
      let sx = a1.x - a0.x, sy = a1.y - a0.y;
      let sd = Math.hypot(sx, sy);
      const minSep = 78;
      if (sd < minSep) {
        if (sd < 0.5) { sx = 1; sy = 0.25; sd = Math.hypot(sx, sy); }
        const push = (minSep - sd) * 0.5;
        const ux = sx / sd, uy = sy / sd;
        a0.x -= ux * push; a0.y -= uy * push;
        a1.x += ux * push; a1.y += uy * push;
      }
    }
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
        triggerBossMicroShake();
        finalB.chapterFinal = true;
        spawnMaterialParticles(finalB.x, finalB.y - 24, 'orc', 22);
        if (typeof finishBoss === 'function') finishBoss(finalB);
        else if (typeof finish === 'function') finish(true);
        return;
      }
    }

    for (let i = 0; i < g.enemies.length; i++) {
      const e = g.enemies[i];
      if (e.hp <= 0 || !e.road4Custom) continue;

      const anim = ensureAnimTracker(e, nowS, g.x);
      const chillMult = (e._chillUntil && g.t < e._chillUntil) ? 0.62 : 1.0;

      // Огненный ожог Чёрного пса / пороховых бочек тикает каждые 0,5 с!
      if (e._burnUntil && g.t < e._burnUntil) {
        e._burnTick = (e._burnTick || 0) - dt;
        if (e._burnTick <= 0) {
          e._burnTick = 0.50;
          if (typeof hurt === 'function') hurt(e, Math.round(34 * (e.road4VulnMult || 1.0)), 'dragon');
        }
      }

      if (e.road4Kind === 'boss_root_node') {
        continue;
      }

      if (e.road4ActBoss !== 1 && e.road4ActBoss !== 2 && e.road4ActBoss !== 3) {
        if (e.road4VulnMult > 1 && (!e.stun || e.stun <= 0) && (!e.stunT || e.stunT <= 0) && (!e.hungryT || e.hungryT <= 0)) {
          e.road4VulnMult = 1.0;
        }
      }
      if (road.gifts.giantBane && e.elite) {
        e.road4VulnMult = Math.max(e.road4VulnMult || 1, 1.30);
      }

      if (e.feedT > 0) {
        e.feedT -= dt;
        const dx = e.feedX - e.x, dy = e.feedY - e.y;
        const d = Math.hypot(dx, dy) || 1;
        if (d > 8) slideMove(e, (dx / d) * e.speed * 1.2 * dt, (dy / d) * e.speed * 1.2 * dt, e.r);
        continue;
      }

      if (e.stun > 0) {
        e.stun -= dt;
        if (e.pendingSpit) { e.pendingSpit = null; e.r4Cd = Math.max(e.r4Cd || 0, 1.1); }
        continue;
      }

      const dx = g.x - e.x, dy = g.y - e.y;
      const dist = Math.hypot(dx, dy) || 1;
      const ux = dx / dist, uy = dy / dist;

      // Мягкая сепарация пехоты, чтобы враги шли живым строем, а не слипались в одну точку
      if (!e.road4ActBoss && (i & 1) === (Math.floor(nowS * 30) & 1)) {
        for (let j = Math.max(0, i - 6); j < Math.min(g.enemies.length, i + 7); j++) {
          if (j === i) continue;
          const o = g.enemies[j];
          if (!o || o.hp <= 0 || o.road4ActBoss) continue;
          const sx = e.x - o.x, sy = e.y - o.y;
          const sd = Math.hypot(sx, sy);
          const minD = (e.r || 11) + (o.r || 11) + 4;
          if (sd > 0.1 && sd < minD) {
            slideMove(e, (sx / sd) * (minD - sd) * 0.32, (sy / sd) * (minD - sd) * 0.32, e.r || 11);
          }
        }
      }

      // 0. БАЗОВАЯ ПЕХОТА 3 ЗЕМЕЛЬ (Коряжник, Мраморный Истукан, Орк-дубинщик — жёсткий реальный урон!)
      if (e.road4Kind === 'snag' || e.road4Kind === 'idol' || e.road4Kind === 'orc') {
        if (anim.windupUntil <= nowS && dist > e.r + 12) {
          slideMove(e, ux * e.speed * chillMult * dt, uy * e.speed * chillMult * dt, e.r);
        }
        e.r4Cd -= dt;
        if (dist < 54 && e.r4Cd <= 0 && anim.windupUntil <= nowS) {
          e.r4Cd = 0.96;
          startEnemyAttackAnim(anim, nowS, 0.22, 0.20, 0.14);
          if (dist < e.r + 24) {
            heroFlatDamage(e.road4Kind === 'orc' ? 98 : (e.road4Kind === 'idol' ? 82 : 56), e);
          }
        }
      }
      // 1. БАГРОВЫЙ ЖАЛОПЛЮЙ (лесной скорпион: чистая прицельная янтарная нить от кончика хвоста и хитиново-янтарные жала без визуального мусора!)
      else if (e.road4Kind === 'spitter') {
        if (e.pendingSpit) {
          e.pendingSpit.t -= dt;
          if (e.pendingSpit.t <= 0) {
            const ps = e.pendingSpit;
            e.pendingSpit = null;
            const st = getScorpionStingerOrigin(e);
            const baseA = ps.baseA;
            const angles = ps.twin ? [baseA - 0.115, baseA + 0.115] : [baseA];
            spawnMaterialParticles(st.x + Math.cos(baseA) * 8, st.y + Math.sin(baseA) * 8, 'resin', 3, { round: true, speed: 62, vz: 32, life: 0.18, size: 2.3 });
            road._spitterShotSeq = (road._spitterShotSeq || 0) + 1;
            const leavesSap = !ps.twin && (road._spitterShotSeq % 3 === 0);
            for (let ai = 0; ai < angles.length; ai++) {
              const sa = angles[ai];
              road.hazards.push({
                kind: 'scorpion_bolt',
                x: st.x + Math.cos(sa) * 10,
                y: st.y + Math.sin(sa) * 10,
                vx: Math.cos(sa) * 430,
                vy: Math.sin(sa) * 430,
                dist: 0,
                maxDist: ps.len,
                leavesSap: leavesSap && ai === 0,
                foe: e
              });
            }
          }
          continue;
        }
        if (anim.windupUntil <= nowS && dist > 250) {
          slideMove(e, ux * e.speed * chillMult * dt, uy * e.speed * chillMult * dt, e.r);
        } else if (anim.windupUntil <= nowS && dist < 130) {
          slideMove(e, -ux * e.speed * 0.55 * chillMult * dt, -uy * e.speed * 0.55 * chillMult * dt, e.r);
        }
        e.r4Cd -= dt;
        if (e.r4Cd <= 0 && dist < 395) {
          e.r4Cd = 2.60;
          const twin = road.clock >= 90 && Math.random() < 0.38;
          startEnemyAttackAnim(anim, nowS, 0.54, 0.20, 0.16);
          const st = getScorpionStingerOrigin(e);
          const aimDx = g.x - st.x, aimDy = (g.y - 12) - st.y;
          const aimD = Math.hypot(aimDx, aimDy) || 1;
          const sux = aimDx / aimD, suy = aimDy / aimD;
          const ray = raycastCover(e.x, e.y, ux, uy, 385);
          const flightLen = Math.min(395, Math.max(ray.len + 24, aimD + 36));
          e.pendingSpit = { t: 0.54, maxT: 0.54, ux: sux, uy: suy, baseA: Math.atan2(suy, sux), len: flightLen, twin };
        }
      }
      // 2. КАМЕННЫЙ ГОРГУЛЁНОК (стремительный крылатый перехватчик Стеклянного дома!)
      else if (e.road4Kind === 'chick') {
        const dashMult = anim.strikeUntil > nowS ? 1.92 : 1.0;
        if (anim.windupUntil <= nowS) {
          slideMove(e, ux * e.speed * dashMult * chillMult * dt, uy * e.speed * dashMult * chillMult * dt, e.r);
        }
        if (dist < e.r + 15) heroFlatDamage(76, e);
        e.r4Cd -= dt;
        if (e.r4Cd <= 0 && dist < 165) {
          e.r4Cd = 2.15;
          startEnemyAttackAnim(anim, nowS, 0.30, 0.32, 0.14);
        }
      }
      // 3. ОРК-КАМНЕМЁТ (бросок тяжёлого булыжника с упреждением на ход Миши!)
      else if (e.road4Kind === 'thrower') {
        if (e.pendingThrow) {
          e.pendingThrow.t -= dt;
          if (e.pendingThrow.t <= 0) {
            const pt = e.pendingThrow;
            e.pendingThrow = null;
            addSlashBurst(e.x + ux * 16, e.y - 24, Math.atan2(pt.ty - e.y, pt.tx - e.x), 24, 'foe_orc', 0.16);
            road.airDrops.push({
              sprite: 'proj_boulder', drawH: 38, spin: 5.8, arcH: 122,
              sx: e.x, sy: e.y - 24, tx: pt.tx, ty: pt.ty, r: 46, t: 0.84, maxT: 0.84, flatDmg: 106, shatterMat: 'stone', foe: e
            });
          }
          continue;
        }
        if (dist > 280) slideMove(e, ux * e.speed * chillMult * dt, uy * e.speed * chillMult * dt, e.r);
        e.r4Cd -= dt;
        if (e.r4Cd <= 0 && dist < 405) {
          e.r4Cd = 2.55;
          startEnemyAttackAnim(anim, nowS, 0.44, 0.22, 0.16);
          const leadX = Math.max(130, Math.min(W_WIDTH - 130, g.x + (Math.cos(ch4SkillState.faceAng) * 34)));
          const leadY = Math.max(460, Math.min(W_HEIGHT - 120, g.y + (Math.sin(ch4SkillState.faceAng) * 34)));
          e.pendingThrow = { t: 0.44, tx: leadX, ty: leadY };
        }
      }
      // 4. ЭЛИТЫ ЛЕСА И СТЕКЛЯННОГО ДОМА (Старый Пень и Каменный Гость)
      else if (e.road4Kind === 'elite_stump' || e.road4Kind === 'elite_guest') {
        if (anim.windupUntil <= nowS) slideMove(e, ux * e.speed * chillMult * dt, uy * e.speed * chillMult * dt, e.r);
        if (dist < e.r + 15) heroFlatDamage(e.road4Kind === 'elite_guest' ? 92 : 78, e);
        e.r4Cd -= dt;
        const maxRange = e.road4Kind === 'elite_guest' ? 435 : 335;
        if (e.r4Cd <= 0 && dist < maxRange) {
          e.r4Cd = 3.2;
          startEnemyAttackAnim(anim, nowS, 0.68, 0.24, 0.18);
          const ray = raycastCover(e.x, e.y, ux, uy, maxRange);
          road.hazards.push({
            kind: 'crack', x1: e.x, y1: e.y, ux, uy, len: ray.len, w: 50,
            windup: 0.70, maxW: 0.70, flatDmg: e.road4Kind === 'elite_guest' ? 132 : 116,
            mat: e.road4Kind === 'elite_guest' ? 'stone' : 'wood', foe: e
          });
          // Каменный Гость своим ударом трости будит ближайшую спящую статую Стеклянного дома!
          if (e.road4Kind === 'elite_guest') {
            const sleeper = road.statues.find(st => st.state === 'sleep' && Math.hypot(st.x - e.x, st.y - e.y) < 340);
            if (sleeper) { sleeper.state = 'waking'; sleeper.wakeT = 0.75; }
          }
        }
      }
      // 5. ЭЛИТА БЕРЕГА: ОРК-ЗДОРОВЯК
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
          slideMove(e, (bx / d) * 110 * chillMult * dt, (by / d) * 110 * chillMult * dt, e.r);
          if (d < 42) {
            targetBoil.boiling = false; targetBoil.cd = 75;
            e.hp = Math.min(e.max * 1.25, e.hp + e.max * 0.25);
            e.fedScale = 1.15;
            spawnMaterialParticles(e.x, e.y - 36, 'steam', 8, { round: true, vz: 85, size: 6 });
            if (typeof announce === 'function') announce('Здоровяк выпил кипящий котёл (+25% HP)! Опрокидывай котлы первым!', { seconds: 3.0 });
          }
        } else {
          if (anim.windupUntil <= nowS) slideMove(e, ux * e.speed * chillMult * dt, uy * e.speed * chillMult * dt, e.r);
          if (dist < e.r + 15) heroFlatDamage(108, e);
          e.r4Cd -= dt;
          if (e.r4Cd <= 0 && dist < 365) {
            e.r4Cd = 3.0;
            startEnemyAttackAnim(anim, nowS, 0.48, 0.24, 0.18);
            road.airDrops.push({
              sprite: 'proj_boulder', drawH: 48, spin: 4.5, arcH: 132, flaming: true,
              sx: e.x, sy: e.y - 26, tx: g.x, ty: g.y, r: 60, t: 0.88, maxT: 0.88, flatDmg: 136, shatterMat: 'orc', foe: e
            });
          }
        }
      } else if (e.road4Kind === 'mirror_phantom') {
        stepMirrorPhantom(e, dt);
      } else if (e.road4ActBoss === 1) {
        stepBossForest(e, dt, nowS, anim);
      } else if (e.road4ActBoss === 2) {
        stepBossGargoyle(e, dt, nowS, anim);
      } else if (e.road4ActBoss === 3) {
        stepBossFat(e, dt, nowS, anim);
      }
    }
  }

  function triggerBossPhase2Awakening(b, mat, text, slashKind) {
    b.phase2Awoken = true;
    triggerBossMicroShake();
    spawnMaterialParticles(b.x, b.y - 28, mat, 18, { speed: 108 });
    addSlashBurst(b.x, b.y - 24, 0, 96, slashKind, 0.32);
    addSlashBurst(b.x, b.y - 24, Math.PI, 96, slashKind, 0.32);
    if (typeof sfx === 'function') sfx('waveBig');
    if (typeof announce === 'function') announce(text, { seconds: 3.6, priority: 9, now: true });
  }

  function stepBossForest(b, dt, nowS, anim) {
    const phase2 = b.hp <= b.max * 0.58;
    if (phase2 && !b.phase2Awoken) {
      triggerBossPhase2Awakening(b, 'resin', 'Хозяин леса покрылся Древесным Панцирем (-55% урона)! Разбей 3 Узла Панциря!', 'foe_bark');
      for (let k = 0; k < 3; k++) {
        const ang = -Math.PI * 0.5 + (k * Math.PI * 2) / 3;
        const nPos = { x: b.x + Math.cos(ang) * 195, y: b.y + Math.sin(ang) * 175 };
        settleEntity(nPos, 22);
        spawnRoadFoe('boss_root_node', nPos, 4500);
        spawnMaterialParticles(nPos.x, nPos.y - 12, 'resin', 12, { speed: 78 });
      }
    }

    const aliveNodes = b.phase2Awoken && Array.isArray(g?.enemies)
      ? g.enemies.filter(n => n && n.hp > 0 && n.road4Kind === 'boss_root_node').length
      : 0;
    if (aliveNodes > 0) {
      b.road4VulnMult = 0.45;
      b.hp = Math.min(b.max, b.hp + aliveNodes * 42 * dt);
    } else if (b.phase2Awoken) {
      b.road4VulnMult = 1.35;
    } else {
      b.road4VulnMult = 1.0;
    }

    const dx = g.x - b.x, dy = g.y - b.y;
    const dist = Math.hypot(dx, dy) || 1;
    if (dist < b.r + 18) heroFlatDamage(92, b);

    if (b.breathWindup <= 0 && b.slamUntil <= nowS && anim.windupUntil <= nowS && dist > 105) {
      slideMove(b, (dx / dist) * b.speed * dt, (dy / dist) * b.speed * dt, b.r);
    }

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
          if (along >= -8 && along <= 168 && perp <= 54) { safe = true; break; }
        }
        b.slamUntil = nowS + 0.38;
        road.hazards.push({ kind: 'pollen_wave', x: b.x, y: b.y, t: 0.48 });
        spawnMaterialParticles(b.x, b.y - 36, 'resin', 18, { speed: 125 });
        if (typeof sfx === 'function') sfx('bossVolley');
        if (!safe) {
          heroFlatDamage(255, b);
        } else {
          addSlashBurst(g.x, g.y - 18, -Math.PI * 0.5, 42, 'word_steel', 0.26);
          if (!b._dodgedOnce && typeof announce === 'function') {
            b._dodgedOnce = true;
            announce('Укрытие за стволом спасло от Багрового Выдоха!', { seconds: 2.6 });
          }
        }

        // В Фазе II каждый Багровый Выдох раскалывает 1 дальнее дерево свиты (до минимума 2 живых укрытий)!
        if (phase2 && b.giant.retinue.length > 2) {
          let farIdx = -1, farD = -1;
          b.giant.retinue.forEach((tr, idx) => {
            const dH = Math.hypot(tr.x - g.x, tr.y - g.y);
            if (dH > farD) { farD = dH; farIdx = idx; }
          });
          if (farIdx >= 0) {
            const brokenTr = b.giant.retinue.splice(farIdx, 1)[0];
            const tIdx = road.trunks.indexOf(brokenTr);
            if (tIdx >= 0) road.trunks.splice(tIdx, 1);
            spawnMaterialParticles(brokenTr.x, brokenTr.y - 24, 'wood', 18, { speed: 95 });
            road.hazards.push({ kind: 'crater_scar', x: brokenTr.x, y: brokenTr.y, r: 68, t: 1.4 });
          }
        }
      }
    } else {
      b.breathCd -= dt;
      if (b.breathCd <= 0) {
        b.breathMax = phase2 ? 2.35 : 2.7;
        b.breathWindup = b.breathMax;
        b.breathCd = phase2 ? 8.2 : 10.0;
        if (!b._warnedBreath && typeof announce === 'function') {
          b._warnedBreath = true;
          announce('Багровый Выдох! Срочно встань в светлую полосу тени ЗА стволом дерева!', { seconds: 2.8, priority: 9, now: true });
        }
      }
    }

    b.rootsCd -= dt;
    if (b.rootsCd <= 0) {
      b.rootsCd = phase2 ? 4.8 : 5.8;
      startEnemyAttackAnim(anim, nowS, 0.42, 0.24, 0.16);
      b.slamUntil = nowS + 0.42;
      spawnMaterialParticles(b.x, b.y - 10, 'wood', 10, { speed: 75 });
      const aimA = Math.atan2(dy, dx);
      const offsets = phase2 ? [0, 1.05, 2.09, 3.14, 4.19, 5.23] : [0, 1.57, 3.14, 4.71];
      offsets.forEach(off => {
        const a = aimA + off;
        road.hazards.push({
          kind: 'roots', x1: b.x, y1: b.y,
          x2: b.x + Math.cos(a) * 425, y2: b.y + Math.sin(a) * 425,
          w: 40, windup: 0.85, active: false, age: 0, t: 4.0, foe: b
        });
      });
    }

    b.seedCd -= dt;
    if (b.seedCd <= 0) {
      b.seedCd = phase2 ? 7.4 : 8.4;
      startEnemyAttackAnim(anim, nowS, 0.36, 0.22, 0.14);
      const cnt = phase2 ? 8 : 6;
      for (let k = 0; k < cnt; k++) {
        road.airDrops.push({
          sprite: 'proj_seed', drawH: 40, spin: 6.2, arcH: 145,
          sx: b.x, sy: b.y - 46,
          tx: b.x + (Math.random() - 0.5) * 620,
          ty: b.y + (Math.random() - 0.5) * 620,
          r: 42, t: 1.02, maxT: 1.02, flatDmg: 82, spawnKind: (k % 3 === 0) ? 'spitter' : 'snag', shatterMat: 'wood', foe: b
        });
      }
    }
  }

  // ЗЕРКАЛЬНЫЕ ДВОЙНИКИ ГОРГУЛЬИ: заряжаются 1,32 с (можно разбить, отразив 2400 урона в босса!) или прорезают зал!
  function stepMirrorPhantom(ph, dt) {
    if (!road || !g || ph.hp <= 0) return;
    if (ph.phState === 'charge') {
      ph.phTimer -= dt;
      if (ph.phTimer > 0.45) {
        const dx = g.x - ph.x, dy = g.y - ph.y;
        const d = Math.hypot(dx, dy) || 1;
        ph.ux = dx / d; ph.uy = dy / d;
      }
      if (ph.phTimer <= 0) {
        ph.phState = 'dash';
        ph.dashDist = 0;
        if (typeof sfx === 'function') sfx('claw');
      }
    } else if (ph.phState === 'dash') {
      const step = 710 * dt;
      ph.x += ph.ux * step;
      ph.y += ph.uy * step;
      ph.dashDist = (ph.dashDist || 0) + step;
      if (Math.random() < 0.7) {
        ch4SkillState.windStreaks.push({
          x: ph.x + (Math.random() - 0.5) * 28,
          y: ph.y - 14 + (Math.random() - 0.5) * 22,
          ux: ph.ux, uy: ph.uy, len: 30, col: '#8cdae2', t: 0.20, maxT: 0.20
        });
      }
      if (!ph.hitHero && Math.hypot(ph.x - g.x, ph.y - g.y) < 42) {
        ph.hitHero = true;
        heroFlatDamage(124, ph);
      }
      if (ph.dashDist >= (ph.phLen || 580) || (road.pen && !isInsideBossPen(road.pen, ph.x, ph.y, 14))) {
        ph.phantomExpired = true;
        ph.hp = 0;
        onRoad4EnemyDeath(ph);
        const idx = g.enemies.indexOf(ph);
        if (idx >= 0) g.enemies.splice(idx, 1);
      }
    }
  }

  function stepBossGargoyle(b, dt, nowS, anim) {
    const phase2 = b.hp <= b.max * 0.58;
    if (phase2 && !b.phase2Awoken) {
      triggerBossPhase2Awakening(b, 'word', 'Горгулья расколола зеркала — Фаза II! Хрустальный Резонанс, 3 Двойника и Двойное Пике!', 'prism_hit');
      const intact = b.rotunda.cols.filter(c => !c.broken).length;
      if (intact < 2) {
        b.rotunda.cols.slice(0, 3).forEach(col => {
          col.broken = false;
          spawnMaterialParticles(col.x, col.y - 18, 'word', 12);
        });
      }
    }
    if (b.stunT > 0) {
      b.stunT -= dt;
      b._vx = 0; b._vy = 0;
      b.secondFanT = 0;
      b.road4VulnMult = Math.max(b.road4VulnMult || 2.1, 2.1);
      if (b.stunT <= 0) b.road4VulnMult = 0.50;
      return;
    }

    b.road4VulnMult = (b.diveState === 'pounce_perch') ? 1.25 : 0.50;

    if (!b.rotunda.cols.some(c => !c.broken)) {
      b._pillarRegen = (b._pillarRegen || 0) + dt;
      if (b._pillarRegen >= 11.0) {
        b._pillarRegen = 0;
        b.rotunda.cols.slice(0, 2).forEach(col => {
          col.broken = false;
          spawnMaterialParticles(col.x, col.y - 16, 'word', 12);
        });
      }
    }

    if (b.secondFanT > 0) {
      b.secondFanT -= dt;
      if (b.secondFanT <= 0) {
        startEnemyAttackAnim(anim, nowS, 0.10, 0.20, 0.10);
        addSlashBurst(b.x, b.y - 28, Math.atan2(g.y - b.y, g.x - b.x), 54, 'prism_cast', 0.20);
        const base2 = Math.atan2(g.y - b.y, g.x - b.x);
        for (const off of [-0.33, -0.19, -0.06, 0.06, 0.19, 0.33]) {
          const a2 = base2 + off;
          road.hazards.push({
            kind: 'feather_shot', x: b.x, y: b.y, vx: Math.cos(a2) * 285, vy: Math.sin(a2) * 285, t: 2.6, foe: b
          });
        }
      }
    }

    if (b.diveState === 'hover') {
      b.diveTimer -= dt;
      b.volleyCd -= dt;
      b.orbitAng = (b.orbitAng || 0) + (b.orbitDir || 1) * (phase2 ? 1.18 : 0.92) * dt;
      if (road.pen) {
        const desiredX = Math.max(road.pen.x - 310, Math.min(road.pen.x + 310, g.x + Math.cos(b.orbitAng) * 228));
        const desiredY = Math.max(road.pen.y - 265, Math.min(road.pen.y + 265, g.y + Math.sin(b.orbitAng * 1.5) * 168));
        const odx = desiredX - b.x, ody = desiredY - b.y;
        const od = Math.hypot(odx, ody) || 1;
        const flySpd = Math.min(od * 3.2, phase2 ? 196 : 162);
        b._vx = (odx / od) * flySpd;
        b._vy = (ody / od) * flySpd;
        b.x += b._vx * dt;
        b.y += b._vy * dt;
      }

      b.gustAcc = (b.gustAcc || 0) + dt;
      if (b.gustAcc >= 0.36) {
        b.gustAcc = 0;
        spawnMaterialParticles(b.x, b.y + 4, 'stone', 2, { speed: 46, vz: 25, life: 0.28, size: 3 });
      }

      if (b.volleyCd <= 0) {
        b.volleyCd = phase2 ? 2.05 : 2.45;
        b.orbitDir = (b.orbitDir || 1) * -1;
        startEnemyAttackAnim(anim, nowS, 0.22, 0.22, 0.12);
        if (typeof sfx === 'function') sfx('bossVolley');
        const base = Math.atan2(g.y - b.y, g.x - b.x);
        addSlashBurst(b.x + Math.cos(base) * 22, b.y - 26 + Math.sin(base) * 18, base, 52, 'foe_stone', 0.20);
        const count = 2;
        for (let k = -count; k <= count; k++) {
          const a = base + k * 0.19;
          road.hazards.push({
            kind: 'feather_shot', x: b.x, y: b.y, vx: Math.cos(a) * 310, vy: Math.sin(a) * 310, t: 2.5, foe: b
          });
        }
        if (phase2) b.secondFanT = 0.26;
      }

      if (b.diveTimer <= 0 && road.pen) {
        b.actionSeq = (b.actionSeq || 0) + 1;
        const mod = phase2 ? (b.actionSeq % 4) : (b.actionSeq % 3);

        if (mod === 1) {
          const leftSide = g.x > road.pen.x;
          b.swoopTx = road.pen.x + (leftSide ? -225 : 225);
          b.swoopTy = Math.max(road.pen.y - 165, Math.min(road.pen.y + 165, g.y + (Math.random() - 0.5) * 80));
          b.afterSwoop = 'aim';
          b.diveState = 'swoop';
          b.diveTimer = 0.38;
          b.chainDivesLeft = phase2 ? 1 : 0;
        } else if (mod === 2) {
          b.swoopTx = road.pen.x;
          b.swoopTy = road.pen.y - 150;
          b.afterSwoop = 'mirror_cast';
          b.diveState = 'swoop';
          b.diveTimer = 0.36;
        } else if (mod === 0) {
          b.slamTx = Math.max(road.pen.x - 290, Math.min(road.pen.x + 290, g.x + Math.cos(ch4SkillState.faceAng || 0) * 32));
          b.slamTy = Math.max(road.pen.y - 250, Math.min(road.pen.y + 250, g.y + Math.sin(ch4SkillState.faceAng || 0) * 32));
          b.pounceStartX = b.x; b.pounceStartY = b.y;
          b.pounceMaxT = phase2 ? 0.82 : 0.92;
          b.diveTimer = b.pounceMaxT;
          b.diveState = 'pounce_leap';
          if (typeof sfx === 'function') sfx('waveIncoming');
        } else {
          b.swoopTx = road.pen.x;
          b.swoopTy = road.pen.y - 10;
          b.afterSwoop = 'resonance_charge';
          b.diveState = 'swoop';
          b.diveTimer = 0.40;
        }
      }
    } else if (b.diveState === 'swoop') {
      b.diveTimer -= dt;
      const dx = (b.swoopTx ?? b.x) - b.x, dy = (b.swoopTy ?? b.y) - b.y;
      const d = Math.hypot(dx, dy) || 1;
      const spd = Math.max(460, d / Math.max(0.06, b.diveTimer));
      const step = Math.min(d, spd * dt);
      b._vx = (dx / d) * spd; b._vy = (dy / d) * spd;
      b.x += (dx / d) * step; b.y += (dy / d) * step;
      if (Math.random() < 0.65) {
        ch4SkillState.windStreaks.push({
          x: b.x + (Math.random() - 0.5) * 36, y: b.y - 24 + (Math.random() - 0.5) * 24,
          ux: dx / d, uy: dy / d, len: 30, col: '#cfe8ee', t: 0.20, maxT: 0.20
        });
      }
      if (b.diveTimer <= 0 || d < 10) {
        b._vx = 0; b._vy = 0;
        if (b.afterSwoop === 'aim') {
          b.diveState = 'aim';
          b.aimMaxT = phase2 ? 1.24 : 1.40;
          b.diveTimer = b.aimMaxT;
          const adx = g.x - b.x, ady = g.y - b.y, ad = Math.hypot(adx, ady) || 1;
          b.ux = adx / ad; b.uy = ady / ad;
        } else if (b.afterSwoop === 'mirror_cast') {
          b.diveState = 'mirror_cast';
          b.diveTimer = 0.62;
          b.mirrorsSpawned = false;
        } else if (b.afterSwoop === 'resonance_charge') {
          b.diveState = 'resonance_charge';
          b.diveTimer = 1.10;
          b.resAngle = Math.atan2(g.y - b.y, g.x - b.x) + 0.42;
          let woken = 0;
          for (const st of road.statues) {
            if (woken >= 2) break;
            if (st.state === 'sleep' && Math.hypot(st.x - b.x, st.y - b.y) < 520) {
              st.state = 'waking'; st.wakeT = 0.65;
              spawnMaterialParticles(st.x, st.y - 20, 'word', 8);
              woken++;
            }
          }
          if (typeof sfx === 'function') sfx('waveIncoming');
          if (typeof announce === 'function') announce('Хрустальный Резонанс! Уходи из секторов или прячься за целой колонной!', { seconds: 2.8 });
        }
      }
    } else if (b.diveState === 'aim') {
      b.diveTimer -= dt;
      if (b.diveTimer > 0.56) {
        const dx = g.x - b.x, dy = g.y - b.y;
        const d = Math.hypot(dx, dy) || 1;
        b.ux = dx / d; b.uy = dy / d;
      }
      if (b.diveTimer <= 0) {
        b.diveState = 'dive';
        b.diveDist = 0;
        b.diveHitHero = false;
        if (typeof sfx === 'function') sfx('claw');
      }
    } else if (b.diveState === 'dive') {
      const step = 805 * dt;
      b._vx = b.ux * 805; b._vy = b.uy * 805;
      b.x += b.ux * step;
      b.y += b.uy * step;
      b.diveDist += step;

      if (Math.random() < 0.78) {
        ch4SkillState.windStreaks.push({
          x: b.x + (Math.random() - 0.5) * 44,
          y: b.y + (Math.random() - 0.5) * 34,
          ux: b.ux, uy: b.uy, len: 40, col: '#e8dfe2', t: 0.24, maxT: 0.24
        });
      }

      for (const col of b.rotunda.cols) {
        if (!col.broken && Math.hypot(b.x - col.x, b.y - col.y) < b.r + col.r + 18) {
          col.broken = true;
          spawnMaterialParticles(col.x, col.y - 22, 'stone', 22, { speed: 105 });
          spawnMaterialParticles(col.x, col.y - 22, 'word', 10, { speed: 95 });
          road.hazards.push({ kind: 'crater_scar', x: col.x, y: col.y, r: 88, t: 1.4 });
          addSlashBurst(col.x, col.y - 18, 0, 76, 'prism_hit', 0.28);
          addSlashBurst(col.x, col.y - 18, Math.PI, 76, 'prism_hit', 0.28);
          b.stunT = 3.5;
          b.road4VulnMult = 2.4;
          b.chainDivesLeft = 0;
          b.diveState = 'hover';
          b.diveTimer = 2.1;
          g.coins = (g.coins || 0) + 35;
          const hAmt = Math.round(g.maxhp * 0.10);
          if (typeof heal === 'function') heal(hAmt, false, 'breakable');
          else g.hp = Math.min(g.maxhp, g.hp + hAmt);
          if (Array.isArray(g.gems)) g.gems.push({ x: col.x, y: col.y, v: 28, largeXp: true });
          if (typeof sfx === 'function') sfx('ukhnebBoom');
          if (typeof announce === 'function') announce('Колонна вдребезги! Чешуя Горгульи расколота (3,5 с, УРОН ×2,4) + трофеи!', { seconds: 3.4 });
          return;
        }
      }
      if (!b.diveHitHero && Math.hypot(b.x - g.x, b.y - g.y) < 92) {
        b.diveHitHero = true;
        heroFlatDamage(188, b);
      }

      if (b.diveDist > 740 || (road.pen && !isInsideBossPen(road.pen, b.x, b.y, 34))) {
        if (b.chainDivesLeft > 0 && road.pen) {
          b.chainDivesLeft -= 1;
          b.x = Math.max(road.pen.x - 245, Math.min(road.pen.x + 245, b.x));
          b.y = Math.max(road.pen.y - 185, Math.min(road.pen.y + 185, b.y));
          const adx = g.x - b.x, ady = g.y - b.y, ad = Math.hypot(adx, ady) || 1;
          b.ux = adx / ad; b.uy = ady / ad;
          b.diveState = 'aim';
          b.aimMaxT = 1.02;
          b.diveTimer = 1.02;
        } else {
          b.diveState = 'flare';
          b.diveTimer = 0.28;
          const fa = Math.atan2(g.y - b.y, g.x - b.x);
          addSlashBurst(b.x, b.y - 24, fa, 68, 'prism_cast', 0.26);
          for (const off of [-0.24, 0, 0.24]) {
            road.hazards.push({
              kind: 'feather_shot', x: b.x, y: b.y, vx: Math.cos(fa + off) * 290, vy: Math.sin(fa + off) * 290, t: 2.3, foe: b
            });
          }
        }
      }
    } else if (b.diveState === 'flare') {
      b.diveTimer -= dt;
      if (b.diveTimer <= 0) {
        b.diveState = 'hover';
        b.diveTimer = phase2 ? 1.05 : 1.30;
      }
    } else if (b.diveState === 'mirror_cast') {
      b.diveTimer -= dt;
      if (!b.mirrorsSpawned && b.diveTimer <= 0.34 && road.pen) {
        b.mirrorsSpawned = true;
        const count = phase2 ? 3 : 2;
        const spots = [
          { x: road.pen.x - 245, y: road.pen.y - 115 },
          { x: road.pen.x + 245, y: road.pen.y + 115 },
          { x: road.pen.x + 235, y: road.pen.y - 135 }
        ];
        for (let k = 0; k < count; k++) {
          const sp = spots[k];
          const ph = spawnRoadFoe('mirror_phantom', sp, phase2 ? 1050 : 880);
          if (ph) {
            const dx = g.x - sp.x, dy = g.y - sp.y, d = Math.hypot(dx, dy) || 1;
            Object.assign(ph, {
              phState: 'charge', phMaxT: 1.35, phTimer: 1.35, phLen: 590,
              ux: dx / d, uy: dy / d, hitHero: false
            });
            spawnMaterialParticles(sp.x, sp.y - 20, 'word', 10, { speed: 78 });
            addSlashBurst(sp.x, sp.y - 22, Math.atan2(dy, dx), 48, 'prism_cast', 0.24);
          }
        }
        if (typeof sfx === 'function') sfx('arenaWall');
        if (typeof announce === 'function') announce('Зеркальные двойники! Разбей иллюзию до рывка — её осколки ранят Горгулью!', { seconds: 3.0 });
      }
      if (b.diveTimer <= 0) {
        b.diveState = 'hover';
        b.diveTimer = phase2 ? 1.15 : 1.40;
      }
    } else if (b.diveState === 'pounce_leap') {
      b.diveTimer -= dt;
      const p = Math.max(0, Math.min(1, 1 - (b.diveTimer / (b.pounceMaxT || 0.90))));
      b.x = b.pounceStartX + (b.slamTx - b.pounceStartX) * p;
      b.y = b.pounceStartY + (b.slamTy - b.pounceStartY) * p;
      if (b.diveTimer <= 0) {
        b.x = b.slamTx; b.y = b.slamTy;
        spawnMaterialParticles(b.x, b.y - 12, 'stone', 20, { speed: 112 });
        spawnMaterialParticles(b.x, b.y - 12, 'word', 8, { speed: 92 });
        road.hazards.push({ kind: 'crater_scar', x: b.x, y: b.y, r: 112, t: 1.5 });
        addSlashBurst(b.x, b.y - 14, 0, 88, 'foe_stone', 0.28);
        addSlashBurst(b.x, b.y - 14, Math.PI * 0.5, 88, 'prism_hit', 0.28);
        if (typeof sfx === 'function') sfx('ukhnebBoom');
        if (Math.hypot(g.x - b.x, g.y - b.y) < 114) heroFlatDamage(164, b);
        const shards = phase2 ? 10 : 8;
        for (let k = 0; k < shards; k++) {
          const sa = (k / shards) * Math.PI * 2 + 0.2;
          road.hazards.push({
            kind: 'feather_shot', x: b.x, y: b.y, vx: Math.cos(sa) * 240, vy: Math.sin(sa) * 240, t: 2.3, foe: b
          });
        }
        b.diveState = 'pounce_perch';
        b.diveTimer = 0.95;
      }
    } else if (b.diveState === 'pounce_perch') {
      b.diveTimer -= dt;
      if (b.diveTimer <= 0) {
        addSlashBurst(b.x, b.y - 24, -Math.PI * 0.5, 72, 'foe_stone', 0.24);
        spawnMaterialParticles(b.x, b.y - 8, 'stone', 8, { speed: 75 });
        if (g.enemies.length < 28 && road.pen) {
          spawnRoadFoe('chick', { x: road.pen.x - 215, y: road.pen.y - 120 });
          spawnRoadFoe('chick', { x: road.pen.x + 215, y: road.pen.y + 120 });
        }
        b.diveState = 'hover';
        b.diveTimer = phase2 ? 1.05 : 1.30;
      }
    } else if (b.diveState === 'resonance_charge') {
      b.diveTimer -= dt;
      if (b.diveTimer <= 0) {
        b.diveState = 'resonance_sweep';
        b.diveTimer = 1.18;
        b.resHitCd = 0;
        if (typeof sfx === 'function') sfx('bossVolley');
      }
    } else if (b.diveState === 'resonance_sweep') {
      b.diveTimer -= dt;
      b.resAngle = (b.resAngle || 0) + 0.78 * dt;
      b.resHitCd = Math.max(0, (b.resHitCd || 0) - dt);
      if (b.resHitCd <= 0) {
        for (let k = 0; k < 3; k++) {
          const ba = b.resAngle + (k * Math.PI * 2) / 3;
          const bux = Math.cos(ba), buy = Math.sin(ba);
          let beamLen = 470;
          if (b.rotunda && Array.isArray(b.rotunda.cols)) {
            for (const col of b.rotunda.cols) {
              if (col.broken) continue;
              const rx = col.x - b.x, ry = col.y - b.y;
              const along = rx * bux + ry * buy;
              const perp = Math.abs(rx * (-buy) + ry * bux);
              if (along > 24 && along < beamLen && perp < col.r + 14) beamLen = along;
            }
          }
          const x2 = b.x + bux * beamLen, y2 = (b.y - 12) + buy * beamLen;
          if (distSeg(g.x, g.y - 10, b.x, b.y - 12, x2, y2) < 18) {
            b.resHitCd = 0.42;
            heroFlatDamage(138, b);
            spawnMaterialParticles(g.x, g.y - 14, 'word', 6);
            break;
          }
        }
      }
      if (b.diveTimer <= 0) {
        b.diveState = 'hover';
        b.diveTimer = 1.55;
      }
    }
  }

  function launchFatBellyJump(b, isSecondJump) {
    const tx = g.x, ty = g.y;
    const flightT = isSecondJump ? 0.88 : 1.12;
    b.jumpingHidden = true;
    road.airDrops.push({
      atlas: 'atlas_boss_fat', drawH: 242, spin: 0, arcH: isSecondJump ? 148 : 178,
      sx: b.x, sy: b.y, tx, ty, r: 138, t: flightT, maxT: flightT, flatDmg: 205, shatterMat: 'orc', foe: b,
      onLand: () => {
        b.x = tx; b.y = ty;
        spawnMaterialParticles(tx, ty - 12, 'orc', 18, { speed: 115 });
        road.hazards.push({ kind: 'crater_scar', x: tx, y: ty, r: 138, t: 1.6 });
        addSlashBurst(tx, ty - 12, 0, 108, 'boss_maul', 0.28);
        addSlashBurst(tx, ty - 12, Math.PI, 108, 'boss_maul', 0.28);
        if (typeof sfx === 'function') sfx('ukhnebBoom');
        if (b.chainJumpsLeft > 0 && g && !g.ended && b.hp > 0) {
          b.chainJumpsLeft -= 1;
          launchFatBellyJump(b, true);
        } else {
          b.jumpingHidden = false;
          b.restT = 2.0;
        }
      }
    });
  }

  function stepBossFat(b, dt, nowS, anim) {
    if (b.jumpingHidden) return;
    const phase2 = b.hp <= b.max * 0.55;
    if (phase2 && !b.phase2Awoken) {
      triggerBossPhase2Awakening(b, 'resin', 'Толстый раскалил молот — Фаза II! Двойной прыжок и шквал с лодок!', 'boss_maul');
    }

    if (b.fedArmorT > 0) b.fedArmorT = Math.max(0, b.fedArmorT - dt);
    if (b.hungryT > 0) b.hungryT = Math.max(0, b.hungryT - dt);

    const baneMult = road.gifts.giantBane ? 1.30 : 1.0;
    if (b.restT > 0) {
      b.restT -= dt;
      b.road4VulnMult = 1.45 * baneMult;
      return;
    }
    if (b.fedArmorT > 0) {
      b.road4VulnMult = 0.65 * baneMult;
    } else if (b.hungryT > 0) {
      b.road4VulnMult = 1.30 * baneMult;
    } else {
      b.road4VulnMult = 1.0 * baneMult;
    }

    // Детерминированный таймер кругового удара молотом (без setTimeout — безопасно на паузе и модалках!)
    if (b.pendingCleaveT > 0) {
      b.pendingCleaveT -= dt;
      if (b.pendingCleaveT <= 0) {
        const cAng = b.pendingCleaveAng || 0;
        for (const off of [-0.55, 0, 0.55]) {
          addSlashBurst(b.x + Math.cos(cAng + off) * 36, b.y - 18 + Math.sin(cAng + off) * 36, cAng + off, 102, 'boss_maul', 0.28);
        }
        spawnMaterialParticles(b.x + Math.cos(cAng) * 44, b.y - 10 + Math.sin(cAng) * 44, 'resin', 12, { speed: 94 });
        if (Math.hypot(g.x - b.x, g.y - b.y) < 148) heroFlatDamage(152, b);
      }
    }

    const pace = b.hungryT > 0 ? 1.28 : 1.0;

    if (!b.meal66 && b.hp <= b.max * 0.70) { b.meal66 = true; beginFatMeal(b); }
    else if (!b.meal33 && b.hp <= b.max * 0.35) { b.meal33 = true; beginFatMeal(b); }

    if (b.eatingTarget) {
      const ca = b.eatingTarget;
      if (!ca.boiling) {
        b.eatingTarget = null;
        b.drinkingNow = false;
        b.hungryT = 10.0;
        b.fedArmorT = 0;
        spawnMaterialParticles(b.x, b.y - 52, 'resin', 14, { speed: 85 });
        if (typeof announce === 'function') announce('Котёл опрокинут! Толстый без Обеда — ярость «ГОЛОДНЫЙ» (+30% урона по боссу)!', { seconds: 3.8 });
      } else {
        const dx = ca.x - b.x, dy = ca.y - b.y;
        const d = Math.hypot(dx, dy) || 1;
        if (d > 34) {
          b.drinkingNow = false;
          slideMove(b, (dx / d) * 134 * dt, (dy / d) * 134 * dt, b.r);
        } else {
          b.drinkingNow = true;
          b.eatT -= dt;
          if (b.eatT <= 0) {
            ca.boiling = false; ca.cd = 65;
            b.eatingTarget = null;
            b.drinkingNow = false;
            b.hp = Math.min(b.max, b.hp + Math.round(b.max * 0.14));
            b.fedArmorT = 12.0;
            spawnMaterialParticles(b.x, b.y - 42, 'steam', 10, { round: true, vz: 85, size: 7 });
            if (typeof sfx === 'function') sfx('heal');
            if (typeof announce === 'function') announce('Толстый выпил котёл (+14% HP и Сытая Броня -35% на 12 с)! Сбивай котлы до Обеда!', { seconds: 3.8 });
          }
        }
        return;
      }
    }

    const dx = g.x - b.x, dy = g.y - b.y;
    const dist = Math.hypot(dx, dy) || 1;
    if (anim.windupUntil <= nowS) {
      slideMove(b, (dx / dist) * b.speed * pace * dt, (dy / dist) * b.speed * pace * dt, b.r);
    }
    if (dist < b.r + 15) heroFlatDamage(112, b);

    // 1. Круговой удар боевым молотом «Вихрь раскалённого молота»
    b.cleaveCd = (b.cleaveCd || 1.6) - dt * pace;
    if (b.cleaveCd <= 0 && dist < 245 && anim.windupUntil <= nowS) {
      b.cleaveCd = 2.8;
      startEnemyAttackAnim(anim, nowS, 0.35, 0.26, 0.18);
      b.pendingCleaveT = 0.35;
      b.pendingCleaveAng = Math.atan2(dy, dx);
    }

    // 2. Параболический прыжок «Плюх пузом и молотом» (в Фазе II — Двойной Прыжок подряд!)
    b.bellyCd -= dt * pace;
    if (b.bellyCd <= 0) {
      b.bellyCd = phase2 ? 7.6 : 8.2;
      b.chainJumpsLeft = phase2 ? 1 : 0;
      launchFatBellyJump(b, false);
      return;
    }

    // 3. Бросок орка-десантника навесом
    b.throwCd -= dt * pace;
    if (b.throwCd <= 0) {
      b.throwCd = 5.2;
      startEnemyAttackAnim(anim, nowS, 0.40, 0.22, 0.14);
      const count = phase2 ? 2 : 1;
      for (let k = 0; k < count; k++) {
        const kind = (k === 1) ? 'thrower' : 'orc';
        road.airDrops.push({
          atlas: kind === 'thrower' ? 'atlas_thrower' : 'atlas_orc', drawH: 98, spin: 4.8, arcH: 135,
          sx: b.x, sy: b.y - 24,
          tx: g.x + (k === 1 ? (Math.random() - 0.5) * 140 : 0),
          ty: g.y + (k === 1 ? (Math.random() - 0.5) * 140 : 0),
          r: 68, t: 0.92 + k * 0.16, maxT: 0.92 + k * 0.16, flatDmg: 124, spawnKind: kind, shatterMat: 'orc', foe: b
        });
      }
    }

    // 4. «Толстый, бей!» — залп огненных смоляных булыжников с десантных лодок
    b.barrageCd -= dt * pace;
    if (b.barrageCd <= 0) {
      b.barrageCd = phase2 ? 6.4 : 8.2;
      startEnemyAttackAnim(anim, nowS, 0.34, 0.20, 0.12);
      const cnt = phase2 ? 11 : 7;
      for (let k = 0; k < cnt; k++) {
        road.airDrops.push({
          sprite: 'proj_boulder', drawH: 42, spin: 5.4, arcH: 152, flaming: true,
          sx: g.x + (Math.random() - 0.5) * 340, sy: Math.max(440, g.y - 420),
          tx: g.x + (Math.random() - 0.5) * 370, ty: g.y + (Math.random() - 0.5) * 370,
          r: 48, t: 0.92 + k * 0.12, maxT: 1.2, flatDmg: 108, shatterMat: 'stone', foe: b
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
      if (typeof announce === 'function') announce('Котлы пусты! Толстый без Обеда — ярость «ГОЛОДНЫЙ» (10 с)!', { seconds: 3.6 });
    }
  }

  function stepHazardsAndAirDrops(dt) {
    for (let i = road.hazards.length - 1; i >= 0; i--) {
      const hz = road.hazards[i];
      if (hz.kind === 'smear') {
        hz.windup -= dt;
        if (hz.windup <= 0) {
          road.hazards.splice(i, 1);
        }
      } else if (hz.kind === 'scorpion_bolt') {
        const stepX = hz.vx * dt, stepY = hz.vy * dt;
        hz.x += stepX; hz.y += stepY;
        hz.dist += Math.hypot(stepX, stepY);

        const maybeDropSapPool = (px, py) => {
          if (!hz.leavesSap) return;
          let pudCount = 0, tooClose = false;
          for (const other of road.hazards) {
            if (other.kind === 'puddle') {
              pudCount++;
              if (Math.hypot(other.x - px, other.y - py) < 92) tooClose = true;
            }
          }
          if (pudCount < 3 && !tooClose) {
            road.hazards.push({ kind: 'puddle', x: px, y: py, r: 26, t: 2.5, tick: 0.60, foe: hz.foe });
          }
        };

        const hitCov = highCoverAt(hz.x, hz.y + 18, 5);
        if (hitCov) {
          spawnMaterialParticles(hz.x, hz.y + 14, 'resin', 4, { round: true, speed: 46, life: 0.22, size: 2.4 });
          road.hazards.splice(i, 1);
          continue;
        }
        if (Math.hypot(hz.x - g.x, hz.y - (g.y - 12)) < 19) {
          heroFlatDamage(74, hz.foe);
          spawnMaterialParticles(hz.x, hz.y + 12, 'resin', 4, { round: true, speed: 52, life: 0.24, size: 2.5 });
          maybeDropSapPool(g.x, g.y);
          road.hazards.splice(i, 1);
          continue;
        }
        if (hz.dist >= hz.maxDist) {
          spawnMaterialParticles(hz.x, hz.y + 18, 'resin', 4, { round: true, speed: 42, life: 0.22, size: 2.3 });
          maybeDropSapPool(hz.x, hz.y + 20);
          road.hazards.splice(i, 1);
        }
      } else if (hz.kind === 'puddle') {
        hz.t -= dt; hz.tick -= dt;
        if (hz.tick <= 0) {
          if (hz.ignited) {
            // ТРИЗ #22 «Багровый пал»: выжигает врагов внутри воспламенённой лужи каждые 0,42 с (на шкале skillMainValue)!
            hz.tick = 0.42;
            const burnDmg = 56;
            for (const foe of g.enemies) {
              if (foe && foe.hp > 0 && Math.hypot(foe.x - hz.x, foe.y - hz.y) < hz.r + (foe.r || 12)) {
                if (typeof hurt === 'function') hurt(foe, Math.round(burnDmg * (foe.road4VulnMult || 1.0)), 'dragon');
              }
            }
          } else {
            hz.tick = 0.65;
            if (Math.hypot(g.x - hz.x, g.y - hz.y) < hz.r) heroFlatDamage(28, hz.foe || null);
          }
        }
        if (hz.t <= 0) road.hazards.splice(i, 1);
      } else if (hz.kind === 'reflected_bolt') {
        hz.trail.unshift({ x: hz.x, y: hz.y });
        if (hz.trail.length > 8) hz.trail.pop();
        if (hz.target && hz.target.hp > 0) {
          const ta = Math.atan2((hz.target.y - 12) - hz.y, hz.target.x - hz.x);
          const spd = Math.hypot(hz.vx, hz.vy) || 640;
          hz.vx = hz.vx * 0.78 + Math.cos(ta) * spd * 0.22;
          hz.vy = hz.vy * 0.78 + Math.sin(ta) * spd * 0.22;
        }
        hz.x += hz.vx * dt;
        hz.y += hz.vy * dt;
        hz.t -= dt;
        let hitFoe = null;
        if (hz.onlyTarget) {
          if (hz.target && hz.target.hp > 0 && Math.hypot(hz.target.x - hz.x, (hz.target.y - 14) - hz.y) < (hz.target.r || 24) + 28) {
            hitFoe = hz.target;
          }
        } else {
          for (const foe of g.enemies) {
            if (foe && foe.hp > 0 && Math.hypot(foe.x - hz.x, (foe.y - 10) - hz.y) < (foe.r || 12) + 20) {
              hitFoe = foe;
              break;
            }
          }
        }
        if (hitFoe) {
          if (typeof hurt === 'function') {
            if (hz.trueDmg > 0) hurt(hitFoe, hz.trueDmg, 'mirrorblast', { raw: true });
            else hurt(hitFoe, Math.round(hz.dmg * (hitFoe.road4VulnMult || 1.0)), 'greatsword');
          }
          if (!hitFoe.road4ActBoss) hitFoe.stun = Math.max(hitFoe.stun || 0, 0.85);
          addSlashBurst(hz.x, hz.y, Math.atan2(hz.vy, hz.vx), hz.trueDmg > 0 ? 58 : 34, 'prism_hit', 0.26);
          spawnMaterialParticles(hz.x, hz.y, 'word', hz.trueDmg > 0 ? 12 : 7);
          road.hazards.splice(i, 1);
          continue;
        }
        if (hz.t <= 0 || highCoverAt(hz.x, hz.y, 4)) {
          road.hazards.splice(i, 1);
        }
      } else if (hz.kind === 'crack') {
        hz.windup -= dt;
        if (hz.windup <= 0) {
          const x2 = hz.x1 + hz.ux * hz.len, y2 = hz.y1 + hz.uy * hz.len;
          if (distSeg(g.x, g.y, hz.x1, hz.y1, x2, y2) < hz.w * 0.5 + 10) {
            heroFlatDamage(hz.flatDmg || 118, hz.foe);
          }
          for (let d = 40; d <= hz.len; d += 72) {
            spawnMaterialParticles(hz.x1 + hz.ux * d, hz.y1 + hz.uy * d, hz.mat || 'stone', 3, { speed: 55, life: 0.32 });
          }
          road.hazards.splice(i, 1);
        }
      } else if (hz.kind === 'roots') {
        if (!hz.active) {
          hz.windup -= dt;
          if (hz.windup <= 0) {
            hz.active = true;
            hz.age = 0;
            const dx = hz.x2 - hz.x1, dy = hz.y2 - hz.y1;
            for (let s = 1; s <= 5; s++) {
              spawnMaterialParticles(hz.x1 + dx * (s / 5), hz.y1 + dy * (s / 5), 'wood', 3, { speed: 52 });
            }
          }
        } else {
          hz.age = (hz.age || 0) + dt;
          hz.t -= dt;
          if (distSeg(g.x, g.y, hz.x1, hz.y1, hz.x2, hz.y2) < hz.w * 0.5 + 8) heroFlatDamage(94, hz.foe);
          if (hz.t <= 0) road.hazards.splice(i, 1);
        }
      } else if (hz.kind === 'fall_shadow') {
        hz.windup -= dt;
        if (hz.windup <= 0) {
          for (const foe of g.enemies) {
            if (foe.hp > 0 && !foe.road4ActBoss && distSeg(foe.x, foe.y, hz.x1, hz.y1, hz.x2, hz.y2) < hz.w * 0.5 + foe.r) {
              if (typeof hurt === 'function') hurt(foe, 280, 'bolt');
              foe.stun = 1.5;
            }
          }
          if (hz.hurtsHero && distSeg(g.x, g.y, hz.x1, hz.y1, hz.x2, hz.y2) < hz.w * 0.5 + 10) heroFlatDamage(105, null);
          spawnMaterialParticles((hz.x1 + hz.x2) * 0.5, (hz.y1 + hz.y2) * 0.5, 'wood', 10);
          if (typeof sfx === 'function') sfx('ukhnebBoom');
          road.hazards.splice(i, 1);
        }
      } else if (hz.kind === 'flock') {
        if (!hz.active) {
          hz.windup -= dt;
          if (hz.windup <= 0) hz.active = true;
        } else {
          hz.dist += 375 * dt;
          const fx = hz.x1 + hz.ux * hz.dist, fy = hz.y1 + hz.uy * hz.dist;
          if (Math.hypot(fx - g.x, fy - g.y) < 38) heroFlatDamage(88, null);
          if (hz.dist >= hz.len) {
            if (hz.hitObj && hz.hitObj.kind === 'column') {
              spawnMaterialParticles(fx, fy - 12, 'stone', 12);
              if (Array.isArray(g.gems)) g.gems.push({ x: fx, y: fy, v: 18, largeXp: true });
            }
            road.hazards.splice(i, 1);
          }
        }
      } else if (hz.kind === 'feather_shot') {
        hz.x += hz.vx * dt; hz.y += hz.vy * dt; hz.t -= dt;
        if (hz.t <= 0 || highCoverAt(hz.x, hz.y, 5)) {
          if (hz.t > 0) spawnMaterialParticles(hz.x, hz.y - 10, 'stone', 4, { speed: 45, life: 0.24 });
          road.hazards.splice(i, 1); continue;
        }
        if (Math.hypot(hz.x - g.x, hz.y - g.y) < 18) {
          heroFlatDamage(90, hz.foe);
          spawnMaterialParticles(hz.x, hz.y - 10, 'stone', 4);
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
        if (Math.hypot(g.x - ad.tx, g.y - ad.ty) < ad.r + 8) {
          heroFlatDamage(ad.flatDmg || Math.round((ad.pct || 0.12) * 760), ad.foe);
        }
        // ТРИЗ #22 («Обратить вред в пользу»): падающие булыжники Камнемётов и Здоровяков давят и оглушают вражескую толпу в радиусе удара!
        if (ad.sprite === 'proj_boulder') {
          for (const foe of g.enemies) {
            if (!foe || foe.hp <= 0 || foe.road4ActBoss || foe === ad.foe) continue;
            const fd = Math.hypot(foe.x - ad.tx, foe.y - ad.ty);
            if (fd < ad.r + (foe.r || 11)) {
              if (typeof hurt === 'function') hurt(foe, 195, 'bolt');
              foe.stun = Math.max(foe.stun || 0, 0.75);
              const ka = Math.atan2(foe.y - ad.ty, foe.x - ad.tx);
              slideMove(foe, Math.cos(ka) * 20, Math.sin(ka) * 20, foe.r || 11);
            }
          }
        }
        if (ad.shatterMat) {
          spawnMaterialParticles(ad.tx, ad.ty - 6, ad.shatterMat, ad.r > 80 ? 14 : 8, { speed: 78 });
          road.hazards.push({ kind: 'crater_scar', x: ad.tx, y: ad.ty, r: ad.r * 0.9, t: 0.85 });
        }
        if (ad.spawnKind && g.enemies.length < 185 && walkClear(ad.tx, ad.ty, 12)) {
          spawnRoadFoe(ad.spawnKind, { x: ad.tx, y: ad.ty });
        }
        if (ad.onLand) ad.onLand();
        road.airDrops.splice(i, 1);
      }
    }
  }

  // 12. ЧИСТЫЙ БОЕВОЙ HUD И МЕНЮ СЦЕН
  function ensureCleanCh4Css() {
    if (document.getElementById('ch4CleanHudStyle')) return;
    const st = document.createElement('style');
    st.id = 'ch4CleanHudStyle';
    st.textContent = `
      body[data-ch4="1"] #chapterObjective,
      body[data-ch4="1"] #encounter,
      body[data-ch4="1"] #heirloomHUD,
      body[data-ch4="1"] #battlePulse,
      body[data-ch4="1"] #dungeonQuest,
      body[data-ch4="1"] #navigationQuest,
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
      #shopList > p,
      #shopList .shop-bought,
      #shopList .shop4-bought {
        color: #24332c !important;
        font-weight: 700;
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
      bar.style.cssText = 'position:fixed;top:47px;left:50%;transform:translateX(-50%);width:min(338px,62vw);z-index:40;pointer-events:none;font-family:Rubik,system-ui,sans-serif;';
      document.body.appendChild(bar);
    }
    const narrowHud = (typeof window === 'object' && window.innerWidth < 720);
    bar.style.top = narrowHud ? '86px' : '47px';
    bar.style.width = narrowHud ? 'min(346px, 91vw)' : 'min(348px, 56vw)';
    const b = road.actBoss;
    if (b && b.hp > 0) {
      const pct = Math.max(0, Math.min(100, (b.hp / b.max) * 100));
      const aliveNodes = (b.road4ActBoss === 1 && b.phase2Awoken && Array.isArray(g?.enemies))
        ? g.enemies.filter(n => n && n.hp > 0 && n.road4Kind === 'boss_root_node').length
        : 0;
      const alivePhantoms = (b.road4ActBoss === 2 && Array.isArray(g?.enemies))
        ? g.enemies.filter(n => n && n.hp > 0 && n.road4Kind === 'mirror_phantom').length
        : 0;
      const statusTag = (b.road4ActBoss === 1 && aliveNodes > 0) ? ` · ПАНЦИРЬ -55% (УЗЛЫ: ${aliveNodes})`
        : (b.road4ActBoss === 1 && b.phase2Awoken) ? ' · ПАНЦИРЬ РАСКОЛОТ (+35%!)'
        : (b.road4ActBoss === 2 && b.stunT > 0) ? ' · СБИТА (УРОН ×2,4!)'
        : (b.road4ActBoss === 2 && b.diveState === 'pounce_perch') ? ' · НА ПОЛУ (ОКНО ×1,25!)'
        : (b.road4ActBoss === 2 && alivePhantoms > 0) ? ` · ДВОЙНИКИ: ${alivePhantoms}`
        : (b.road4ActBoss === 2 && (b.diveState === 'resonance_charge' || b.diveState === 'resonance_sweep')) ? ' · ХРУСТАЛЬНЫЙ РЕЗОНАНС'
        : (b.road4ActBoss === 2) ? ' · КАМЕННАЯ ЧЕШУЯ -50%'
        : (b.road4ActBoss === 3 && b.restT > 0) ? ' · ОДЫШКА (+45%!)'
        : (b.road4ActBoss === 3 && b.fedArmorT > 0) ? ' · СЫТАЯ БРОНЯ -35%'
        : (b.road4ActBoss === 3 && b.hungryT > 0) ? ' · ГОЛОДНЫЙ (+30%!)'
        : (b.phase2Awoken) ? ' · ФАЗА II' : '';
      const shielded = (b.road4ActBoss === 1 && aliveNodes > 0) || (b.road4ActBoss === 2 && !(b.stunT > 0) && b.diveState !== 'pounce_perch') || (b.road4ActBoss === 3 && b.fedArmorT > 0);
      const barGrad = shielded
        ? 'linear-gradient(90deg,#647b86,#b8d2dc)'
        : (b.phase2Awoken ? 'linear-gradient(90deg,#c93442,#ffb35c)' : 'linear-gradient(90deg,#b84c3b,#ff8566)');
      const tacticHint = (b.road4ActBoss === 1 && aliveNodes > 0) ? 'Разбей 3 светящихся Узла Панциря вокруг босса!'
        : (b.road4ActBoss === 1 && b.breathWindup > 0) ? 'Багровый Выдох — прячься в светлую тень за стволом!'
        : (b.road4ActBoss === 2 && (b.diveState === 'resonance_charge' || b.diveState === 'resonance_sweep')) ? 'Призматические лучи — уходи по кругу или встань за целую колонну!'
        : (b.road4ActBoss === 2 && alivePhantoms > 0) ? 'Разбей Зеркального Двойника до рывка — осколки пробьют Горгулью!'
        : (b.road4ActBoss === 2 && !(b.stunT > 0) && b.diveState !== 'pounce_perch') ? 'Лови Пике Горгульи на колонну или взрывай рядом витрину!'
        : (b.road4ActBoss === 3 && b.eatingTarget) ? 'Толкни плечом кипящий котёл раньше Толстого!'
        : '';
      bar.style.display = 'block';
      bar.innerHTML = `
        <div style="background:rgba(20,12,15,0.90);border:1.5px solid ${shielded ? '#9cc4d0' : (b.phase2Awoken ? '#ffb866' : '#d5ad5a')};border-radius:9px;padding:4px 9px;box-shadow:0 4px 14px rgba(0,0,0,0.5);">
          <div style="display:flex;justify-content:space-between;gap:6px;font-size:10.5px;font-weight:700;color:#fff3ce;margin-bottom:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
            <span style="overflow:hidden;text-overflow:ellipsis;">${b.name}${statusTag}</span>
            <span>${Math.ceil(b.hp).toLocaleString('ru-RU')} HP</span>
          </div>
          <div style="height:7px;background:#2a151a;border-radius:4px;overflow:hidden;">
            <div style="height:100%;width:${pct}%;background:${barGrad};"></div>
          </div>
          ${tacticHint ? `<div style="font-size:9.5px;color:#ffe08a;margin-top:3px;text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${tacticHint}</div>` : ''}
        </div>
      `;
    } else {
      bar.style.display = 'none';
    }

    // Плашка «Закалки Дороги» всегда привязана СТРОГО ниже полоски иконок умений (#buffs), чтобы ни на ПК, ни на телефоне не касаться таймера «Бой 0:00»!
    let tBadge = document.getElementById('ch4TemperBadge');
    if (!tBadge) {
      tBadge = document.createElement('div');
      tBadge.id = 'ch4TemperBadge';
      tBadge.style.cssText = 'position:fixed;left:10px;top:164px;z-index:35;pointer-events:none;font-family:Rubik,system-ui,sans-serif;';
      document.body.appendChild(tBadge);
    }
    const buffsEl = document.getElementById('buffs');
    const bRect = buffsEl ? buffsEl.getBoundingClientRect() : null;
    const minTop = (narrowHud && b && b.hp > 0) ? 152 : 162;
    const dynTop = (bRect && bRect.bottom > 40) ? Math.max(minTop, Math.round(bRect.bottom + 6)) : minTop;
    const dynLeft = (bRect && bRect.left > 0) ? Math.round(bRect.left) : 10;
    tBadge.style.top = dynTop + 'px';
    tBadge.style.left = dynLeft + 'px';
    const tRank = road.temperRank || 0;
    if (tRank > 0) {
      tBadge.style.display = 'block';
      tBadge.innerHTML = `<span style="display:inline-block;background:rgba(20,32,37,0.88);border:1px solid #d5ad5a;color:#ffe7a8;font-size:10px;font-weight:700;padding:2px 7px;border-radius:8px;box-shadow:0 2px 6px rgba(0,0,0,0.4);">🔥 Закалка ${tRank} · +${tRank * 11}% урон · +${tRank * 48} HP</span>`;
    } else {
      tBadge.style.display = 'none';
    }

    // ТРИЗ Свёртывание — невесомая вертикальная «Нить Дороги» (8 px у правого края: Лес -> Дом -> Берег + точка Миши)
    let thread = document.getElementById('ch4RoadThread');
    if (!thread) {
      thread = document.createElement('div');
      thread.id = 'ch4RoadThread';
      thread.style.cssText = 'position:fixed;right:8px;top:50%;transform:translateY(-50%);z-index:38;pointer-events:none;display:flex;flex-direction:column;align-items:center;gap:3px;font-family:Rubik,system-ui,sans-serif;';
      thread.innerHTML = `
        <span style="font-size:9px;font-weight:700;color:#ffe7a8;text-shadow:0 1px 3px #000;">▲</span>
        <div style="position:relative;width:8px;height:132px;border-radius:6px;border:1.5px solid rgba(213,173,90,0.82);overflow:visible;background:linear-gradient(180deg,#597571 0%,#dfd1b4 10%,#dfd1b4 34%,#d8e6ec 35%,#d8e6ec 66%,#844650 67%,#5f3940 100%);box-shadow:0 2px 8px rgba(0,0,0,0.55);">
          <i style="position:absolute;left:-2px;right:-2px;top:34%;height:2px;background:#fff4d2;"></i>
          <i style="position:absolute;left:-2px;right:-2px;top:66%;height:2px;background:#fff4d2;"></i>
          <i id="ch4ThreadHero" style="position:absolute;left:50%;top:92%;width:12px;height:12px;margin:-6px 0 0 -6px;border-radius:50%;background:#8cdae2;border:2px solid #102229;box-shadow:0 0 6px #8cdae2;"></i>
        </div>
        <span id="ch4ThreadLand" style="font-size:9px;font-weight:700;color:#e8f6f8;background:rgba(16,28,33,0.82);padding:1px 4px;border-radius:4px;text-shadow:0 1px 2px #000;">ЛЕС</span>
      `;
      document.body.appendChild(thread);
    }
    thread.style.display = 'flex';
    const heroPct = Math.max(2, Math.min(98, ((g.y - 470) / (6220 - 470)) * 100));
    const dotEl = document.getElementById('ch4ThreadHero');
    if (dotEl) dotEl.style.top = heroPct.toFixed(1) + '%';
    const landEl = document.getElementById('ch4ThreadLand');
    if (landEl) landEl.textContent = g.y > 4100 ? 'ЛЕС' : (g.y > 2420 ? 'ДОМ' : 'БЕРЕГ');

    ensureQuickNavWidget();
  }

  function closeAllCh4Modals() {
    if (road) road.giftModalOpen = false;
    const gBox = document.getElementById('ch4GiftOverlay');
    if (gBox) gBox.style.display = 'none';
    const sBox = document.getElementById('ch4SupplyOverlay');
    if (sBox) sBox.style.display = 'none';
  }

  function hideRoadHud() {
    if (document.body && document.body.dataset.ch4 === '1') document.body.dataset.ch4 = '0';
    closeAllCh4Modals();
    const bar = document.getElementById('ch4BossHud');
    if (bar) bar.style.display = 'none';
    const tBadge = document.getElementById('ch4TemperBadge');
    if (tBadge) tBadge.style.display = 'none';
    const thread = document.getElementById('ch4RoadThread');
    if (thread) thread.style.display = 'none';
    const nav = document.getElementById('ch4QuickNav');
    if (nav) nav.style.display = 'none';
  }

  function ensureQuickNavWidget() {
    let nav = document.getElementById('ch4QuickNav');
    if (!nav) {
      nav = document.createElement('div');
      nav.id = 'ch4QuickNav';
      // Слева внизу, чтобы правый нижний угол был полностью открыт для кнопки экстренного исцеления за рекламу (#battleOffers / #hudHeal)!
      nav.style.cssText = 'position:fixed;left:10px;bottom:14px;z-index:55;font-family:Rubik,system-ui,sans-serif;';
      nav.innerHTML = `
        <div id="ch4NavMenu" style="display:none;position:absolute;left:0;bottom:38px;max-height:80vh;overflow-y:auto;background:rgba(19,30,35,0.96);border:1.5px solid #d5ad5a;border-radius:12px;padding:8px;width:248px;box-shadow:0 10px 28px rgba(0,0,0,0.65);">
          <div style="font-size:10px;color:#8cdae2;font-weight:700;text-transform:uppercase;margin-bottom:6px;">Сцены и ориентиры Дороги</div>
          <div style="display:flex;flex-direction:column;gap:4px;">
            <button data-jump="hardcore1" style="background:#3f1b20;color:#ffe0c2;border:1px solid #d96b52;border-radius:6px;padding:5px 8px;font-size:11px;text-align:left;cursor:pointer;font-weight:700;">🔥 Честный старт 1-й попытки (0:00)</button>
            <button data-jump="start" style="background:#253942;color:#f3ece0;border:1px solid #45626e;border-radius:6px;padding:5px 8px;font-size:11px;text-align:left;cursor:pointer;">1. Лес 0:15 (Коряжники и Коконы)</button>
            <button data-jump="scorpions8" style="background:#253942;color:#ffd8a8;border:1px solid #c97a40;border-radius:6px;padding:5px 8px;font-size:11px;text-align:left;cursor:pointer;">1б. Залп 8 Жалоплюев (стресс-тест)</button>
            <button data-jump="monolith" style="background:#253942;color:#f3ece0;border:1px solid #45626e;border-radius:6px;padding:5px 8px;font-size:11px;text-align:left;cursor:pointer;">2. Монолит и Тайник Леса со Стражем</button>
            <button data-jump="dog" style="background:#253942;color:#f3ece0;border:1px solid #45626e;border-radius:6px;padding:5px 8px;font-size:11px;text-align:left;cursor:pointer;">3. Поляна Волчицы (спасение пса)</button>
            <button data-jump="seal1" style="background:#253942;color:#9ef2fa;border:1px solid #578d99;border-radius:6px;padding:5px 8px;font-size:11px;text-align:left;cursor:pointer;">3б. Камень Рубежа у Арки (вызов за 2 с)</button>
            <button data-jump="boss1" style="background:#462028;color:#ffd9c8;border:1px solid #b84c3b;border-radius:6px;padding:5px 8px;font-size:11px;text-align:left;cursor:pointer;font-weight:700;">⚔ Босс 1: Хозяин леса (3:00)</button>
            <button data-jump="bridge" style="background:#253942;color:#f3ece0;border:1px solid #45626e;border-radius:6px;padding:5px 8px;font-size:11px;text-align:left;cursor:pointer;">4. Стеклянный мост и Волчья стая</button>
            <button data-jump="fountain" style="background:#253942;color:#f3ece0;border:1px solid #45626e;border-radius:6px;padding:5px 8px;font-size:11px;text-align:left;cursor:pointer;">5. Стеклянный дом (Атриум и Витрины)</button>
            <button data-jump="boss2" style="background:#462028;color:#ffd9c8;border:1px solid #b84c3b;border-radius:6px;padding:5px 8px;font-size:11px;text-align:left;cursor:pointer;font-weight:700;">⚔ Босс 2: Горгулья (6:00)</button>
            <button data-jump="boss2p2" style="background:#462028;color:#9ef2fa;border:1px solid #8cdae2;border-radius:6px;padding:5px 8px;font-size:11px;text-align:left;cursor:pointer;font-weight:700;">⚔ Босс 2: Горгулья Фаза II (Резонанс + Двойники)</button>
            <button data-jump="boats" style="background:#253942;color:#f3ece0;border:1px solid #45626e;border-radius:6px;padding:5px 8px;font-size:11px;text-align:left;cursor:pointer;">6. Берег орков (Бочки и Котлы)</button>
            <button data-jump="boss3" style="background:#462028;color:#ffd9c8;border:1px solid #b84c3b;border-radius:6px;padding:5px 8px;font-size:11px;text-align:left;cursor:pointer;font-weight:700;">⚔ Босс 3: Толстый (9:00)</button>
            <button data-jump="supply" style="background:#463519;color:#ffe7a8;border:1px solid #d5ad5a;border-radius:6px;padding:5px 8px;font-size:11px;text-align:center;cursor:pointer;font-weight:700;">🎁 Полевой Схрон Рода (тест рекламы)</button>
            <button data-jump="combo" style="background:#1c3d46;color:#9ef2fa;border:1px solid #8cdae2;border-radius:6px;padding:5px 8px;font-size:11px;text-align:center;cursor:pointer;font-weight:700;">⚡ Комбо-билд Гл. 4 (Клинок+Отпор+Транс+Стая)</button>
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
    closeAllCh4Modals();
    if (tag === 'hardcore1') {
      writeRoadTemper({ xp: 0, runs: 0, boss1: 0, boss2: 0 });
      road = createWorldState();
      road._run = g;
      g._temperAppliedRank = 0;
      g.greatsword = 0; g.mirrorblast = 0; g.tranceLevel = 0;
      g.claw = 0; g.bear = 0; g.dragon = 0; g.ward = 0; g.ukhneb = 0;
      g.powerLevel = 0; g.tough = 0;
      if (Array.isArray(g.buffs)) {
        g.buffs = g.buffs.filter(b => b && b.key !== 'ch4-temper');
      }
      g.modsCache = null;
      g.maxhp = 595; g.hp = 595;
      g.x = 1800; g.y = 6120;
      g.enemies.length = 0;
      spawnMultiSideWaveBurst('forest', 13, true);
      if (typeof follow === 'function') follow();
      if (typeof announce === 'function') {
        announce('Чистая 1-я попытка (Закалка 0, Слово I, 595 HP) — проверь хардкор Багрового леса!', { seconds: 4.0, priority: 10, now: true });
      }
      return;
    }
    if (tag === 'lvlup') {
      g.hp = g.maxhp;
      if (Array.isArray(g.gems)) g.gems.push({ x: g.x, y: g.y, v: 650, largeXp: true });
      return;
    }
    if (tag === 'supply') {
      const pos = { x: g.x + 58, y: g.y - 44 };
      settleEntity(pos, 18);
      road.supplyDrop = { x: pos.x, y: pos.y, opened: false };
      showFieldSupplyModal();
      return;
    }
    if (tag === 'combo') {
      g.greatsword = Math.max(g.greatsword || 0, 4);
      g.mirrorblast = Math.max(g.mirrorblast || 0, 4);
      g.tranceLevel = Math.max(g.tranceLevel || 0, 3);
      g.greatswordFire = 0.05;
      g.mirrorblastFire = 0.10;
      ch4SkillState.tranceCharge = 9.0;
      ensureWolfAllies(true, true);
      road.gifts.wolves = true;
      road.packPincerCd = 0.25;
      g.hp = g.maxhp;
      const landNow = g.y > 4100 ? 'forest' : (g.y > 2420 ? 'court' : 'shore');
      if (!road.actBoss && g.enemies.length < 10) spawnMultiSideWaveBurst(landNow, 14, true);
      if (typeof sfx === 'function') sfx('level');
      if (typeof announce === 'function') {
        announce('Арсенал Гл. 4 активен: Клинок Дороги IV + Отпор Слова IV + Боевой транс III + Клещи Стаи!', { seconds: 4.0, priority: 10, now: true });
      }
      return;
    }

    road.actBoss = null;
    road.pen = null;
    road.clockPaused = false;
    if (Array.isArray(road.bossSeals)) {
      road.bossSeals.forEach(s => { s.hold = 0; s.used = false; });
    }
    road.hazards.length = 0;
    road.airDrops.length = 0;
    road.corpses.length = 0;
    g.enemies.length = 0;
    g.boss = false;
    setCameraZoom(1.0);

    if (tag === 'start') {
      road.stage = 0; road.clock = 15; g.x = 1800; g.y = 6060;
      road.gates[0].state = 'closed'; road.gates[1].state = 'closed';
      spawnMultiSideWaveBurst('forest', 14, true);
      if (typeof announce === 'function') announce('Багровый лес · Коряжники, Жалоплюи и взрывные янтарные коконы!', { seconds: 3.2, priority: 10, now: true });
    } else if (tag === 'scorpions8') {
      road.stage = 0; road.clock = 105; g.x = 1800; g.y = 5880;
      road.eventsDone.dog = true;
      road.gates[0].state = 'closed'; road.gates[1].state = 'closed';
      g.hp = g.maxhp;
      for (let k = 0; k < 8; k++) {
        const ang = (k / 8) * Math.PI * 2 + 0.18;
        const rad = 215 + (k % 2) * 35;
        const sp = spawnRoadFoe('spitter', { x: g.x + Math.cos(ang) * rad, y: g.y + Math.sin(ang) * rad });
        if (sp) sp.r4Cd = 0.08 + (k % 4) * 0.14;
      }
      if (typeof announce === 'function') announce('Стресс-тест Арт-директора · 8 Жалоплюев одновременно: приоритет нитей прицела и янтарные жала!', { seconds: 3.6, priority: 10, now: true });
    } else if (tag === 'monolith') {
      road.stage = 0; road.clock = 35; g.x = 840; g.y = 5430;
      spawnMultiSideWaveBurst('forest', 10, true);
      if (typeof announce === 'function') announce('Древний монолит в корнях и Тайник Леса со Стражем!', { seconds: 3.2, priority: 10, now: true });
    } else if (tag === 'dog') {
      road.stage = 0; road.clock = 42; g.x = 1800; g.y = 5765;
      road.dogEvent.rescued = false; road.dogEvent.progress = 0;
      road.dogEvent.wolfX = 1732; road.dogEvent.wolfY = 5668; road.dogEvent.wolfHowlCd = 0.20;
      road.allies.length = 0;
      if (typeof announce === 'function') announce('Поляна Волчицы · Белая волчица охраняет Чёрного пса и зовёт на помощь!', { seconds: 3.2, priority: 10, now: true });
    } else if (tag === 'seal1') {
      road.stage = 0; road.clock = 120; g.x = 1800; g.y = 4635;
      road.gates[0].state = 'closed'; road.gates[1].state = 'closed';
      ensureWolfAllies(false, true);
      if (typeof announce === 'function') announce('Камень Рубежа перед Белой аркой · Встань на плиту на 2 с, чтобы вызвать Хозяина леса!', { seconds: 3.6, priority: 10, now: true });
    } else if (tag === 'boss1') {
      road.stage = 0; road.clock = 180; g.x = 1800; g.y = 4920;
      ensureWolfAllies(false, true);
      launchActBoss(1);
    } else if (tag === 'bridge') {
      road.stage = 1; road.clock = 182; road.clockPaused = true;
      road.gates[0].state = 'open'; road.gates[1].state = 'closed';
      g.x = 1800; g.y = 4340;
      ensureWolfAllies(true, true);
      if (typeof announce === 'function') announce('Стеклянный мост · Волчья стая бежит по флангам в Стеклянный дом!', { seconds: 3.2, priority: 10, now: true });
    } else if (tag === 'fountain') {
      road.stage = 1; road.clock = 248; road.gates[0].state = 'sealed';
      road.eventsDone.ball = false;
      g.x = 1800; g.y = 3340;
      ensureWolfAllies(false, true);
      spawnMultiSideWaveBurst('court', 12, true);
      if (typeof announce === 'function') announce('Хрустальный атриум Стеклянного дома · Витрины, Истуканы и Горгулята!', { seconds: 3.2, priority: 10, now: true });
    } else if (tag === 'boss2') {
      road.stage = 1; road.clock = 360; road.gates[0].state = 'sealed';
      road.eventsDone.ball = true; road.eventsDone.collapse = true;
      g.x = 1800; g.y = 2900;
      ensureWolfAllies(false, true);
      launchActBoss(2);
    } else if (tag === 'boss2p2') {
      road.stage = 1; road.clock = 360; road.gates[0].state = 'sealed';
      road.eventsDone.ball = true; road.eventsDone.collapse = true;
      g.x = 1800; g.y = 2900;
      ensureWolfAllies(true, true);
      launchActBoss(2);
      if (road.actBoss) {
        road.actBoss.hp = Math.round(road.actBoss.max * 0.50);
        road.actBoss.actionSeq = 1;
        road.actBoss.diveTimer = 0.20;
      }
    } else if (tag === 'boats') {
      road.stage = 2; road.clock = 445;
      road.gates[0].state = 'sealed'; road.gates[1].state = 'sealed';
      g.x = 1800; g.y = 1260;
      ensureWolfAllies(false, true);
      spawnMultiSideWaveBurst('shore', 18, true);
      if (typeof announce === 'function') announce('Берег орков · Дубинщики, Камнемёты, пороховые бочки и кипящие котлы!', { seconds: 3.2, priority: 10, now: true });
    } else if (tag === 'boss3') {
      road.stage = 2; road.clock = 540;
      road.gates[0].state = 'sealed'; road.gates[1].state = 'sealed';
      road.eventsDone.landing = true; road.eventsDone.greatHorde = true;
      g.x = 1800; g.y = 1300;
      ensureWolfAllies(false, true);
      launchActBoss(3);
    }
    g.road4Clock = road.clock;
    road._prevHeroPos = { x: g.x, y: g.y };
    if (typeof follow === 'function') follow();
  }

  // Начисление «Закалки Дороги» после завершения забега и наглядная карточка прогрессии на экране Поражения / Итогов!
  let lastSettledTemperBanner = null;

  function settleRoadTemperOnRunEnd(run) {
    if (!run || (run.chapterId && run.chapterId !== CH_ID) || run._temperSettled) return;
    run._temperSettled = true;
    const cur = readRoadTemper();
    const prevRank = temperRankOf(cur.xp);
    const survivedSec = Math.round(road?.clock || run.t || 0);
    const kills = run.kills || 0;
    const gainXp = 44 + Math.min(56, Math.round(survivedSec * 0.18) + Math.round(kills * 0.12));
    cur.xp = Math.round(cur.xp + gainXp);
    cur.runs = (cur.runs || 0) + 1;
    writeRoadTemper(cur);
    const nextRank = temperRankOf(cur.xp);
    run._temperBannerInfo = { prevRank, nextRank, gainXp, totalXp: cur.xp };
    lastSettledTemperBanner = run._temperBannerInfo;
  }

  function injectResultTemperBanner() {
    const summaryEl = document.querySelector('.defeat-summary, .victory-summary');
    const scrollEl = document.querySelector('.result-scroll');
    if (!summaryEl && !scrollEl) return;
    if (document.getElementById('ch4ResultTemperBanner')) return;

    const activeRun = road?._run;
    if (activeRun && activeRun.chapterId && activeRun.chapterId !== CH_ID) return;
    if (activeRun && !activeRun._temperSettled) {
      settleRoadTemperOnRunEnd(activeRun);
    }
    const info = activeRun?._temperBannerInfo || lastSettledTemperBanner || null;
    const cur = readRoadTemper();
    const rank = info ? info.nextRank : temperRankOf(cur.xp);
    if (rank <= 0 && !info) return;

    const nextThr = TEMPER_THRESHOLDS[Math.min(TEMPER_THRESHOLDS.length - 1, rank + 1)] || cur.xp;
    const rankedUp = info && info.nextRank > info.prevRank;
    const div = document.createElement('div');
    div.id = 'ch4ResultTemperBanner';
    div.style.cssText = 'margin:4px 0 12px;padding:6px 10px;border-radius:10px;background:linear-gradient(180deg,#253835,#182624);border:1.5px solid #d5ad5a;color:#fff3ce;font-family:Rubik,system-ui,sans-serif;text-align:left;box-shadow:0 3px 8px rgba(0,0,0,0.24);';
    div.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;font-size:12px;font-weight:800;color:#ffe08a;">
        <span>🔥 Закалка Дороги: ${rankedUp ? `Ступень ${info.prevRank} → ${rank}!` : `Ступень ${rank}`}</span>
        <span style="font-size:10px;color:#8cdae2;">${info ? `+${info.gainXp} опыта (${cur.xp}/${nextThr})` : `${cur.xp}/${nextThr}`}</span>
      </div>
      <div style="font-size:11px;color:#eef6f4;margin-top:2px;line-height:1.28;">
        Следующий бой: <b>+${rank * 11}% урон</b> · <b>+${rank * 48} HP</b> · <b>-${rank * 4}% урон врагов</b>${rank >= 2 ? ' · <b>+1 переброс</b>' : ''}.
      </div>
    `;
    if (scrollEl) {
      scrollEl.style.paddingBottom = '82px';
      scrollEl.appendChild(div);
    } else if (summaryEl) {
      summaryEl.after(div);
    }
  }

  // 13. АДАПТЕР КАРТЫ ДЛЯ MedvedevMapRuntime И ИНТЕГРАЦИЯ
  const geometry = {
    width: W_WIDTH,
    height: W_HEIGHT,
    layout: { width: W_WIDTH, height: W_HEIGHT, cell: 40, spawn: { x: 1800, y: 6120 } },
    sites: [
      { name: 'Багровый лес (0:00–3:00)', x: 1800, y: 5550, text: 'Коряжники, Багровые Жалоплюи, янтарные коконы, спасение Чёрного пса и Хозяин леса.' },
      { name: 'Стеклянный дом (3:00–6:00)', x: 1800, y: 3260, text: 'Хрустальный атриум, зеркальные витрины, Мраморные Истуканы, Горгулята, Каменный Гость и Горгулья.' },
      { name: 'Берег орков (6:00–9:00)', x: 1800, y: 1350, text: 'Орки-дубинщики, Камнемёты, пороховые бочки, кипящие котлы, Здоровяк и вожак Толстый.' }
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
      const chill = (ent._chillUntil && typeof g === 'object' && g && g.t < ent._chillUntil) ? 0.65 : 1.0;
      return slideMove(ent, (dx / d) * Math.min(stepLen * chill, d), (dy / d) * Math.min(stepLen * chill, d), ent.r || 12);
    },
    zone: (x, y) => y > 4400 ? 'Багровый лес' : (y > 4000 ? 'Стеклянный мост' : (y > 2500 ? 'Стеклянный дом' : (y > 2380 ? 'Парадная лестница' : 'Берег орков'))),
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
      lastSettledTemperBanner = null;
      road = createWorldState();
      road._run = run;
      run.x = 1800; run.y = 6120;
      road._prevHeroPos = { x: 1800, y: 6120 };
      resetCh4SkillState(run);
      applyTemperToRun(run);
    },
    restore: (run) => {
      lastSettledTemperBanner = null;
      road = createWorldState();
      road._run = run;
      road._prevHeroPos = { x: run.x, y: run.y };
      resetCh4SkillState(run);
      applyTemperToRun(run);
    },
    capture: () => {},
    detach: () => {
      const targetRun = road?._run || (typeof g === 'object' && g ? g : null);
      if (targetRun && (!targetRun.chapterId || targetRun.chapterId === CH_ID)) {
        settleRoadTemperOnRunEnd(targetRun);
      }
      hideRoadHud();
    },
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
          finalAt: 540,
          spawn: { x: 1800, y: 6120 },
          final: { type: 3, ai: 'brute', sprite: 'heavy', scale: 1.5, name: 'Толстый', hp: 230000, speed: 96, x: 1800, y: 1180 },
          reward: 640,
          firstReward: 500,
          fragmentBudget: 7,
          maxTrophies: 100,
          chest: [
            { at: 180, gold: 350, crystals: 2 },
            { at: 360, gold: 500, crystals: 3 },
            { at: 480, gold: 650, crystals: 4 }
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
      if (typeof window.MedvedevFoes3.kind === 'function') {
        const origKind = window.MedvedevFoes3.kind.bind(window.MedvedevFoes3);
        window.MedvedevFoes3.kind = function (e) {
          if (e && e.road4Kind) return 'r4_' + e.road4Kind;
          return origKind(e);
        };
      }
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
      const migratedV19 = localStorage.getItem('medvedev-ch4-hardcore-v19d') === '1';

      if (migratedV19 && p && Array.isArray(p.campaign?.cleared) && p.campaign.cleared.includes('estate-3')) {
        let dirty = false;
        if (Array.isArray(p.loadout?.relics) && p.loadout.relics.includes('castle_map')) {
          p.loadout.relics = p.loadout.relics.filter(r => r !== 'castle_map');
          dirty = true;
        }
        if (dirty) store.commit(p);
        return;
      }

      // Честный стартовый профиль после прохождения Глав 1–3 (сохраняем все ключи схемы v6 в legacy/loadout/shop, чтобы валидатор M(t) принял профиль без ошибок!)
      p.onboardingDone = true;
      p.campaign = Object.assign({}, p.campaign || {}, {
        unlocked: ['estate-1', 'estate-2', 'estate-3', 'moscow-4'],
        cleared: ['estate-1', 'estate-2', 'estate-3'],
        records: Object.assign({ 'estate-1': 300, 'estate-2': 300, 'estate-3': 300 }, p.campaign?.records || {})
      });
      if (p.energy && typeof p.energy === 'object') {
        p.energy.value = 30;
        p.energy.at = Date.now();
      }
      p.runs = Math.max(p.runs || 0, 5);
      p.wins = Math.max(p.wins || 0, 3);
      p.best = Math.max(p.best || 0, 300);
      p.gold = 180;
      p.freeRevive = false;
      p.legacyScheme = 2;
      p.legacy = Object.assign({}, p.legacy || {}, {
        health: 1, might: 1, stride: 1, reach: 1, recovery: 0, guard: 0
      });
      p.relics = Object.assign({}, p.relics || {}, {
        kuzya_brew: { level: 1 },
        anomaly_gun: { level: 1 }
      });
      p.loadout = Object.assign({}, p.loadout || {}, {
        spec: 'bolt',
        relics: ['kuzya_brew', 'anomaly_gun']
      });
      if (p.shop && typeof p.shop === 'object') {
        p.shop.piggy = Object.assign({}, p.shop.piggy || {}, { gold: 1250, opened: false });
      }
      p.soul = [];
      p.levelHints = { battle: true, clan: true };
      p.awards = Object.assign({}, p.awards || {}, {
        'story:prologue': { entryVersion: 1 },
        'story:ch2': { seen: true },
        'story:ch3': { seen: true },
        'chapter-first:estate-1': { migrated: true },
        'chapter-first:estate-2': { migrated: true },
        'chapter-first:estate-3': { migrated: true }
      });
      // Выставляем честный Уровень Рода 4 после прохождения Глав 1–3 и разблокируем все 5 нижних вкладок (включая «Род» / «Наследие Рода»!):
      const clanXp = 240;
      const clanLv = (typeof window.MedvedevClan?.levelAt === 'function') ? window.MedvedevClan.levelAt(clanXp) : 4;
      p.clan = { version: 1, xp: clanXp, level: Math.max(3, clanLv), pending: [] };
      delete p.featureUnlocks;
      const ok = store.commit(p);
      if (ok) {
        localStorage.setItem('medvedev-ch4-hardcore-v19d', '1');
        localStorage.removeItem('medvedev-run-v1');
        localStorage.removeItem('medvedev-result-v1');
      } else {
        console.warn('Chapter 4 profile commit returned false:', store.error);
      }
    } catch (err) {
      console.warn('Chapter 4 profile seed warning:', err);
    }
  }

  function startCh4Watchers() {
    if (window.__ch4WatchersStarted) return;
    window.__ch4WatchersStarted = true;
    ensureCleanCh4Css();
    bootstrapIntegration();
    window.addEventListener('hashchange', updateRoadHud);
    setInterval(() => {
      const summaryEl = document.querySelector('.defeat-summary, .victory-summary');
      if (summaryEl) {
        if (road?._run && (!road._run.chapterId || road._run.chapterId === CH_ID) && !road._run._temperSettled) {
          settleRoadTemperOnRunEnd(road._run);
        }
        hideRoadHud();
        injectResultTemperBanner();
      } else if (!document.querySelector('canvas#canvas') || document.querySelector('#game.title-mode')) {
        hideRoadHud();
      }
    }, 220);
  }

  bootstrapIntegration();
  if (document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', startCh4Watchers);
  } else {
    startCh4Watchers();
  }
})();

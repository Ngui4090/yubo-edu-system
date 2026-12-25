/**
 * 《墨刃切字道场》金币与商城系统
 * - 12 种刀光特效（含特色粒子与光带样式）
 * - 9 个道场道具（每个最高升至 Lv.3）
 * - 17 张道场背景（含 1 张默认 + 16 张即梦高清手绘解锁背景）
 */
(function () {
  function getSaveKey() {
    return window.yuboCloud && typeof window.yuboCloud.getStorageKey === 'function'
      ? window.yuboCloud.getStorageKey('hsd_shop_v2')
      : 'hsd_shop_v1';
  }

  const BLADES = [
    { id: 'ink', name: '墨韵初刃', price: 0, outer: '#2b1b12', inner: '#fffdf5', spark: '#473328', style: 'ink' },
    { id: 'bamboo', name: '青竹剑气', price: 25, outer: '#1d8a52', inner: '#d9ffe8', spark: '#4ade80', style: 'leaf' },
    { id: 'sakura', name: '绯樱落雪', price: 35, outer: '#ec4899', inner: '#ffe4f1', spark: '#f9a8d4', style: 'petal' },
    { id: 'flame', name: '烈焰赤龙', price: 45, outer: '#ea580c', inner: '#fef08a', spark: '#fb923c', style: 'fire' },
    { id: 'frost', name: '寒霜冰魄', price: 55, outer: '#0284c7', inner: '#e0f7ff', spark: '#7dd3fc', style: 'snow' },
    { id: 'thunder', name: '紫电雷霆', price: 65, outer: '#7c3aed', inner: '#f5d0fe', spark: '#c084fc', style: 'bolt' },
    { id: 'starlight', name: '流金星河', price: 75, outer: '#d97706', inner: '#fef9c3', spark: '#facc15', style: 'star' },
    { id: 'ocean', name: '碧海波涛', price: 85, outer: '#0e7490', inner: '#cffafe', spark: '#22d3ee', style: 'bubble' },
    { id: 'rainbow', name: '霓虹彩虹', price: 95, outer: 'rainbow', inner: '#ffffff', spark: '#f472b6', style: 'rainbow' },
    { id: 'jade', name: '翡翠玉龙', price: 110, outer: '#059669', inner: '#ecfdf5', spark: '#34d399', style: 'star' },
    { id: 'phoenix', name: '丹凤朝阳', price: 125, outer: '#dc2626', inner: '#fde047', spark: '#f87171', style: 'fire' },
    { id: 'taiji', name: '太极星穹', price: 150, outer: '#1e1b4b', inner: '#fde68a', spark: '#a5b4fc', style: 'taiji' }
  ];

  // 9 个道具，最高等级 Lv.3（单局最多10枚金币节奏）
  const PROPS = [
    {
      id: 'fever', name: '黄金瑞桃', sprite: 'fever', defaultLevel: 1,
      costs: [0, 35, 70],
      effectByLv: ['双倍得分 6.5秒', '双倍得分 8.5秒', '双倍得分 11秒 + 连斩暴增']
    },
    {
      id: 'frost', name: '寒冰折扇', sprite: 'frost', defaultLevel: 1,
      costs: [0, 35, 70],
      effectByLv: ['慢动作 5秒', '慢动作 7秒', '慢动作 9秒 + 顺滑斩击']
    },
    {
      id: 'shield', name: '八卦护盾', sprite: 'shield', defaultLevel: 0,
      costs: [30, 55, 90],
      effectByLv: ['获得 1 层护盾', '获得 2 层护盾', '2 层护盾 + 破盾反赚 30分']
    },
    {
      id: 'magnet', name: '吸金磁珠', sprite: 'magnet', defaultLevel: 0,
      costs: [35, 65, 100],
      effectByLv: ['8秒刀锋增宽 · 金币加速', '10秒刀锋增宽 · 金币+1', '12秒刀锋大增宽 · 金币+2']
    },
    {
      id: 'elixir', name: '回春仙露', sprite: 'elixir', defaultLevel: 0,
      costs: [35, 65, 100],
      effectByLv: ['恢复 1 颗红心', '恢复 1 颗红心 + 25分', '回满红心 + 45分']
    },
    {
      id: 'hourglass', name: '时光沙漏', sprite: 'hourglass', defaultLevel: 0,
      costs: [40, 75, 115],
      effectByLv: ['倒计时 +5秒', '倒计时 +8秒', '倒计时 +12秒']
    },
    {
      id: 'thunder', name: '雷霆清屏符', sprite: 'thunder', defaultLevel: 0,
      costs: [45, 80, 125],
      effectByLv: ['闪电秒斩全屏目标', '闪电秒斩 · 1.5倍得分', '闪电秒斩 · 2倍分并毁炸弹']
    },
    {
      id: 'koi', name: '招财锦鲤', sprite: 'koi', defaultLevel: 0,
      costs: [40, 75, 115],
      effectByLv: ['切中 +2 金币（单局上限10）', '切中 +3 金币（单局上限10）', '切中 +4 金币（单局上限10）']
    },
    {
      id: 'twin', name: '双刃分身卷', sprite: 'twin', defaultLevel: 0,
      costs: [50, 90, 140],
      effectByLv: ['镜像双刃 9秒', '镜像双刃 13秒', '镜像双刃 17秒 + 暴击加分']
    }
  ];

  // 17 个道场背景（1 默认 + 16 张即梦高清解锁背景）
  const BACKGROUNDS = [
    { id: 'bg_dojo', name: '阳光竹林道场', src: 'assets/bg_dojo.jpg', price: 0 },
    { id: 'bg_01', name: '春樱粉院', src: 'assets/bgs/bg_01.jpg', price: 25 },
    { id: 'bg_02', name: '夏荷碧池', src: 'assets/bgs/bg_02.jpg', price: 30 },
    { id: 'bg_03', name: '秋枫红林', src: 'assets/bgs/bg_03.jpg', price: 35 },
    { id: 'bg_04', name: '冬雪梅庭', src: 'assets/bgs/bg_04.jpg', price: 40 },
    { id: 'bg_05', name: '江南水乡', src: 'assets/bgs/bg_05.jpg', price: 45 },
    { id: 'bg_06', name: '桂林烟雨', src: 'assets/bgs/bg_06.jpg', price: 50 },
    { id: 'bg_07', name: '敦煌月牙泉', src: 'assets/bgs/bg_07.jpg', price: 55 },
    { id: 'bg_08', name: '黄山云海', src: 'assets/bgs/bg_08.jpg', price: 60 },
    { id: 'bg_09', name: '星空萤火庭', src: 'assets/bgs/bg_09.jpg', price: 65 },
    { id: 'bg_10', name: '海底水晶宫', src: 'assets/bgs/bg_10.jpg', price: 70 },
    { id: 'bg_11', name: '云端天宫阁', src: 'assets/bgs/bg_11.jpg', price: 75 },
    { id: 'bg_12', name: '中秋赏月台', src: 'assets/bgs/bg_12.jpg', price: 80 },
    { id: 'bg_13', name: '元宵花灯市', src: 'assets/bgs/bg_13.jpg', price: 85 },
    { id: 'bg_14', name: '熊猫竹海居', src: 'assets/bgs/bg_14.jpg', price: 95 },
    { id: 'bg_15', name: '古风藏经阁', src: 'assets/bgs/bg_15.jpg', price: 110 },
    { id: 'bg_16', name: '祥云金龙馆', src: 'assets/bgs/bg_16.jpg', price: 130 }
  ];

  class DojoShop {
    constructor() {
      this.data = this._load();
    }

    _defaultData() {
      const propLevels = {};
      PROPS.forEach((p) => { propLevels[p.id] = p.defaultLevel; });
      return {
        coins: 60, // 新手见面礼 60 金币，方便体验商城
        unlockedBlades: ['ink'],
        equippedBlade: 'ink',
        propLevels,
        unlockedBgs: ['bg_dojo'],
        equippedBg: 'bg_dojo'
      };
    }

    _load() {
      const def = this._defaultData();
      try {
        const raw = localStorage.getItem(getSaveKey());
        if (!raw) return def;
        const parsed = JSON.parse(raw);
        return {
          ...def,
          ...parsed,
          propLevels: { ...def.propLevels, ...(parsed.propLevels || {}) }
        };
      } catch (e) {
        return def;
      }
    }

    _save(skipCloud = false) {
      try { localStorage.setItem(getSaveKey(), JSON.stringify(this.data)); } catch (_) {}
      if (!skipCloud && window.yuboCloud) {
        window.yuboCloud.notifyChange('shop', true);
      }
    }

    hydrateFromCloud(cloud) {
      if (!cloud || typeof cloud !== 'object') return;
      const def = this._defaultData();
      const validBladeIds = new Set(BLADES.map((b) => b.id));
      const validBgIds = new Set(BACKGROUNDS.map((b) => b.id));

      if (typeof cloud.coins === 'number' && Number.isFinite(cloud.coins)) {
        this.data.coins = Math.max(0, Math.floor(cloud.coins));
      }
      if (Array.isArray(cloud.unlockedBlades)) {
        const cleaned = cloud.unlockedBlades.filter((id) => validBladeIds.has(id));
        if (!cleaned.includes('ink')) cleaned.unshift('ink');
        this.data.unlockedBlades = Array.from(new Set(cleaned));
      }
      if (typeof cloud.equippedBlade === 'string' && this.data.unlockedBlades.includes(cloud.equippedBlade)) {
        this.data.equippedBlade = cloud.equippedBlade;
      }
      if (cloud.propLevels && typeof cloud.propLevels === 'object') {
        const merged = { ...def.propLevels };
        PROPS.forEach((p) => {
          const lv = Number(cloud.propLevels[p.id]);
          if (Number.isFinite(lv)) {
            merged[p.id] = Math.max(p.defaultLevel, Math.min(3, Math.floor(lv)));
          }
        });
        this.data.propLevels = merged;
      }
      if (Array.isArray(cloud.unlockedBgs)) {
        const cleaned = cloud.unlockedBgs.filter((id) => validBgIds.has(id));
        if (!cleaned.includes('bg_dojo')) cleaned.unshift('bg_dojo');
        this.data.unlockedBgs = Array.from(new Set(cleaned));
      }
      if (typeof cloud.equippedBg === 'string' && this.data.unlockedBgs.includes(cloud.equippedBg)) {
        this.data.equippedBg = cloud.equippedBg;
      }
      this._save(true);
    }

    getCoins() { return this.data.coins; }

    addCoins(amount) {
      if (amount <= 0) return;
      this.data.coins += Math.floor(amount);
      this._save();
    }

    getEquippedBlade() {
      return BLADES.find((b) => b.id === this.data.equippedBlade) || BLADES[0];
    }

    getEquippedBg() {
      return BACKGROUNDS.find((b) => b.id === this.data.equippedBg) || BACKGROUNDS[0];
    }

    getPropLevel(id) {
      return this.data.propLevels[id] || 0;
    }

    getUnlockedProps() {
      return PROPS.filter((p) => (this.data.propLevels[p.id] || 0) > 0);
    }

    buyOrEquipBlade(id) {
      const b = BLADES.find((x) => x.id === id);
      if (!b) return { ok: false };
      if (this.data.unlockedBlades.includes(id)) {
        this.data.equippedBlade = id;
        this._save();
        return { ok: true, action: 'equip' };
      }
      if (this.data.coins < b.price) return { ok: false, reason: 'coins' };
      this.data.coins -= b.price;
      this.data.unlockedBlades.push(id);
      this.data.equippedBlade = id;
      this._save();
      return { ok: true, action: 'buy' };
    }

    upgradeProp(id) {
      const p = PROPS.find((x) => x.id === id);
      if (!p) return { ok: false };
      const cur = this.data.propLevels[id] || 0;
      if (cur >= 3) return { ok: false, reason: 'max' };
      const cost = p.costs[cur];
      if (this.data.coins < cost) return { ok: false, reason: 'coins' };
      this.data.coins -= cost;
      this.data.propLevels[id] = cur + 1;
      this._save();
      return { ok: true, newLevel: cur + 1 };
    }

    buyOrEquipBg(id) {
      const bg = BACKGROUNDS.find((x) => x.id === id);
      if (!bg) return { ok: false };
      if (this.data.unlockedBgs.includes(id)) {
        this.data.equippedBg = id;
        this._save();
        return { ok: true, action: 'equip', bg };
      }
      if (this.data.coins < bg.price) return { ok: false, reason: 'coins' };
      this.data.coins -= bg.price;
      this.data.unlockedBgs.push(id);
      this.data.equippedBg = id;
      this._save();
      return { ok: true, action: 'buy', bg };
    }
  }

  window.DOJO_CATALOG = { BLADES, PROPS, BACKGROUNDS };
  window.dojoShop = new DojoShop();
})();

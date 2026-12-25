/**
 * 《墨刃切字道场》美术资源加载器
 * 加载基础精灵、商城道具、9 张即梦刀光专属手绘粒子贴图与 17 张道场背景
 */
(function () {
  const MANIFEST = {
    bg: 'assets/bg_dojo.jpg',
    peach: 'assets/sprites/peach.png',
    melon: 'assets/sprites/melon.png',
    lantern: 'assets/sprites/lantern.png',
    bomb: 'assets/sprites/bomb.png',
    fever: 'assets/sprites/fever.png',
    frost: 'assets/sprites/frost.png',
    panda: 'assets/sprites/panda.png',
    heart: 'assets/sprites/heart.png',
    trophy: 'assets/sprites/trophy.png',
    shield: 'assets/sprites/shield.png',
    magnet: 'assets/sprites/magnet.png',
    elixir: 'assets/sprites/elixir.png',
    hourglass: 'assets/sprites/hourglass.png',
    thunder: 'assets/sprites/thunder.png',
    koi: 'assets/sprites/koi.png',
    twin: 'assets/sprites/twin.png',
    coin: 'assets/sprites/coin.png',
    journal: 'assets/sprites/journal.png',
    // 9 张即梦手绘刀光粒子贴图
    fx_ink: 'assets/fx/fx_ink.png',
    fx_leaf: 'assets/fx/fx_leaf.png',
    fx_petal: 'assets/fx/fx_petal.png',
    fx_flame: 'assets/fx/fx_flame.png',
    fx_snow: 'assets/fx/fx_snow.png',
    fx_thunder: 'assets/fx/fx_thunder.png',
    fx_star: 'assets/fx/fx_star.png',
    fx_bubble: 'assets/fx/fx_bubble.png',
    fx_taiji: 'assets/fx/fx_taiji.png'
  };

  class AssetManager {
    constructor() {
      this.images = {};
      this.ready = {};
      this.bgCache = {};
      this.currentBgSrc = 'assets/bg_dojo.jpg';
      this.loadedCount = 0;
      this.totalCount = Object.keys(MANIFEST).length;
    }

    loadAll() {
      const promises = Object.entries(MANIFEST).map(([key, src]) => {
        return new Promise((resolve) => {
          const img = new Image();
          img.onload = () => {
            this.images[key] = img;
            this.ready[key] = true;
            if (key === 'bg') this.bgCache[src] = img;
            this.loadedCount++;
            resolve(true);
          };
          img.onerror = () => {
            this.ready[key] = false;
            resolve(false);
          };
          img.src = src;
        });
      });
      return Promise.all(promises);
    }

    setBackground(src) {
      if (!src) return;
      this.currentBgSrc = src;
      if (this.bgCache[src]) {
        this.images.bg = this.bgCache[src];
        this.ready.bg = true;
        return;
      }
      const img = new Image();
      img.onload = () => {
        this.bgCache[src] = img;
        if (this.currentBgSrc === src) {
          this.images.bg = img;
          this.ready.bg = true;
        }
      };
      img.src = src;
    }

    get(key) {
      return this.ready[key] ? this.images[key] : null;
    }
  }

  window.dojoAssets = new AssetManager();
})();

// systems.js — Economy, Upgrades, Forging & Quests for Crop & Clash

export class GameSystems {
  constructor(physics, world, adventures) {
    this.physics = physics;
    this.world = world;
    this.adventures = adventures;

    this.state = {
      hp: 100,
      maxHp: 100,
      gold: 50,
      food: 2,
      atk: 3,
      forgeLevel: 1,
      houseLevel: 1,
      workers: 0,
      animals: 0,
      questsCompleted: 0,
      workerTimer: 0,
      animalTimer: 0
    };
  }

  exportSave() {
    return {
      ...this.state,
      regionId: this.world.currentRegionId,
      discovered: [...this.world.discovered]
    };
  }

  importSave(data) {
    if (!data || typeof data !== 'object') return;
    const s = this.state;
    s.maxHp = Math.max(100, Number(data.maxHp) || 100);
    s.hp = Math.min(s.maxHp, Math.max(0, Number(data.hp) ?? s.maxHp));
    s.gold = Math.max(0, Number(data.gold) ?? 50);
    s.food = Math.max(0, Number(data.food) ?? 2);
    s.atk = Math.max(1, Number(data.atk) ?? 3);
    s.forgeLevel = Math.max(1, Number(data.forgeLevel) || 1);
    s.houseLevel = Math.max(1, Number(data.houseLevel) || 1);
    s.workers = Math.max(0, Number(data.workers) || 0);
    s.animals = Math.max(0, Number(data.animals) || 0);
    s.questsCompleted = Math.max(0, Number(data.questsCompleted) || 0);
  }

  updatePassiveIncome(dt, onGain) {
    const s = this.state;
    if (s.workers > 0) {
      s.workerTimer += dt;
      if (s.workerTimer >= 12) {
        s.workerTimer -= 12;
        const payout = s.workers * 8;
        s.gold += payout;
        if (onGain) onGain(`+${payout}g Workers`, '#fde047');
      }
    }
    if (s.animals > 0) {
      s.animalTimer += dt;
      if (s.animalTimer >= 15) {
        s.animalTimer -= 15;
        const rations = s.animals;
        s.food += rations;
        if (onGain) onGain(`+${rations} Ration`, '#4ade80');
      }
    }
  }

  healWithFood(addPopup, playerX, playerZ) {
    const s = this.state;
    if (s.food <= 0 || s.hp >= s.maxHp) return false;
    s.food -= 1;
    const amount = 30 + (s.houseLevel - 1) * 5;
    s.hp = Math.min(s.maxHp, s.hp + amount);
    addPopup(playerX, 2.0, playerZ, `+${amount} HP`, '#4ade80');
    this.physics.spawnBurst(this.world.scene, playerX, 1.0, playerZ, 0x4ade80, 8, 4.5);
    return true;
  }

  forgeUpgrade(addPopup, playerX, playerZ) {
    const s = this.state;
    const cost = 45 * s.forgeLevel;
    if (s.gold < cost) {
      addPopup(playerX, 2.0, playerZ, `Need ${cost}g to Forge`, '#f87171');
      return false;
    }
    s.gold -= cost;
    s.forgeLevel += 1;
    s.atk += 2;
    addPopup(playerX, 2.2, playerZ, `Forged Lv.${s.forgeLevel} (+2 ATK)!`, '#38bdf8');
    this.physics.spawnBurst(this.world.scene, playerX, 1.2, playerZ, 0x38bdf8, 12, 6);
    return true;
  }

  upgradeHomestead(addPopup, playerX, playerZ) {
    const s = this.state;
    const cost = 60 * s.houseLevel;
    if (s.gold < cost) {
      addPopup(playerX, 2.0, playerZ, `Need ${cost}g for House`, '#f87171');
      return false;
    }
    s.gold -= cost;
    s.houseLevel += 1;
    s.maxHp += 20;
    s.hp = s.maxHp;
    addPopup(playerX, 2.2, playerZ, `House Lv.${s.houseLevel} (+20 Max HP)!`, '#fbbf24');
    this.physics.spawnBurst(this.world.scene, playerX, 1.2, playerZ, 0xfbbf24, 12, 6);
    return true;
  }

  hireWorker(addPopup, playerX, playerZ) {
    const s = this.state;
    const cost = 40 + s.workers * 20;
    if (s.gold < cost || s.workers >= 4) {
      addPopup(playerX, 2.0, playerZ, s.workers >= 4 ? 'Max Workers (4)' : `Need ${cost}g`, '#f87171');
      return false;
    }
    s.gold -= cost;
    s.workers += 1;
    addPopup(playerX, 2.1, playerZ, `Hired Worker (${s.workers}/4)!`, '#fde047');
    return true;
  }

  buyAnimal(addPopup, playerX, playerZ) {
    const s = this.state;
    const cost = 35 + s.animals * 15;
    if (s.gold < cost || s.animals >= 4) {
      addPopup(playerX, 2.0, playerZ, s.animals >= 4 ? 'Max Animals (4)' : `Need ${cost}g`, '#f87171');
      return false;
    }
    s.gold -= cost;
    s.animals += 1;
    addPopup(playerX, 2.1, playerZ, `Adopted Animal (${s.animals}/4)!`, '#86efac');
    return true;
  }

  handleInteraction(target, player, addPopup) {
    const s = this.state;
    if (!target) return { changedRegion: null, dirty: false };

    if (target.type === 'portal') {
      return {
        changedRegion: { id: target.targetRegion, spawn: target.targetSpawn },
        dirty: true
      };
    }

    if (target.type === 'plant_plot') {
      target.plot.stage = 1;
      target.plot.growth = 0;
      addPopup(target.plot.x, 1.4, target.plot.z, 'Planted!', '#a3e635');
      this.physics.spawnBurst(this.world.scene, target.plot.x, 0.4, target.plot.z, 0xa3e635, 6, 3.5);
      return { changedRegion: null, dirty: false };
    }

    if (target.type === 'harvest_plot') {
      target.plot.stage = 0;
      target.plot.growth = 0;
      target.plot.sprout.visible = false;
      const yieldGold = 24 + (s.houseLevel - 1) * 4;
      s.gold += yieldGold;
      this.adventures.addLootValue(yieldGold);
      addPopup(target.plot.x, 1.5, target.plot.z, `+${yieldGold}g Harvest!`, '#facc15');
      this.physics.spawnBurst(this.world.scene, target.plot.x, 0.7, target.plot.z, 0xfacc15, 10, 5);
      return { changedRegion: null, dirty: true };
    }

    if (target.type === 'campfire') {
      const healAmt = 25 + (s.houseLevel - 1) * 5;
      s.hp = Math.min(s.maxHp, s.hp + healAmt);
      this.adventures.extractLoot((total, bonus) => {
        s.gold += bonus;
        addPopup(player.x, 2.5, player.z, `Extracted Loot! +${bonus}g Bonus`, '#38bdf8');
      });
      addPopup(target.x, 1.7, target.z, `+${healAmt} HP Warmth`, '#fb923c');
      return { changedRegion: null, dirty: true };
    }

    if (target.type === 'well') {
      s.gold += 15;
      addPopup(target.x, 1.8, target.z, '+15g Well Spring', '#38bdf8');
      return { changedRegion: null, dirty: true };
    }

    if (target.type === 'village_fountain') {
      s.hp = Math.min(s.maxHp, s.hp + 15);
      s.gold += 5;
      s.questsCompleted += 1;
      addPopup(target.x, 1.8, target.z, '+15 HP & +5g Fountain', '#38bdf8');
      this.physics.spawnBurst(this.world.scene, target.x, 1.1, target.z, 0x38bdf8, 8, 4.5);
      return { changedRegion: null, dirty: true };
    }

    if (target.type === 'village_flower') {
      target.cooldown = 18;
      if (target.mesh) target.mesh.visible = false;
      s.gold += 12;
      this.adventures.addLootValue(12);
      addPopup(target.x, 1.5, target.z, '+12g Wildflowers', '#f472b6');
      this.physics.spawnBurst(this.world.scene, target.x, 0.5, target.z, 0xf472b6, 8, 4);
      return { changedRegion: null, dirty: true };
    }

    if (target.type === 'bulletin_board') {
      this.adventures.cycleExpedition();
      const exp = this.adventures.activeExpedition;
      addPopup(target.x, 2.2, target.z, exp ? exp.title : 'No Quests', '#93c5fd');
      return { changedRegion: null, dirty: false };
    }

    if (target.type === 'village_stall') {
      s.gold += 20;
      s.food += 1;
      addPopup(target.x, 2.2, target.z, '+20g & +1 Ration', '#facc15');
      return { changedRegion: null, dirty: true };
    }

    if (target.type === 'obelisk' && !target.used) {
      target.used = true;
      s.atk += 2;
      s.questsCompleted += 1;
      addPopup(target.x, 2.6, target.z, '+2 ATK Attuned!', '#38bdf8');
      this.physics.spawnBurst(this.world.scene, target.x, 1.6, target.z, 0x38bdf8, 14, 6.5);
      this.adventures.checkExpeditionProgress(this.world.currentRegionId, this.world, (title, reward) => {
        s.gold += reward;
        addPopup(player.x, 3.0, player.z, `${title}: +${reward}g!`, '#facc15');
      });
      return { changedRegion: null, dirty: true };
    }

    if (target.type === 'forage_cache' && !target.used) {
      target.used = true;
      s.gold += 35;
      s.food += 1;
      this.adventures.addLootValue(35);
      addPopup(target.x, 2.0, target.z, '+35g & +1 Ration', '#facc15');
      this.physics.spawnBurst(this.world.scene, target.x, 0.9, target.z, 0xfacc15, 12, 5.5);
      return { changedRegion: null, dirty: true };
    }

    return { changedRegion: null, dirty: false };
  }
}

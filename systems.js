// systems.js — Part 1: Crops, Upgrades, Workers/Animals, Rations & Save/Load

export const CROP_CATALOG = {
  turnip: {
    id: 'turnip',
    name: 'Sun Turnip',
    seedCost: 6,
    sellValue: 18,
    growRate: 1.0,
    color: 0xa855f7,
    matureColor: 0xd8b4fe
  },
  wheat: {
    id: 'wheat',
    name: 'Golden Wheat',
    seedCost: 12,
    sellValue: 32,
    growRate: 0.78,
    color: 0xeab308,
    matureColor: 0xfef08a
  },
  pumpkin: {
    id: 'pumpkin',
    name: 'Barn Pumpkin',
    seedCost: 22,
    sellValue: 58,
    growRate: 0.56,
    color: 0xea580c,
    matureColor: 0xfb923c
  }
};

export const WORKER_ROLES = [
  { role: 'Field Hand', pay: 15, bonusText: 'Tends crops & brings farm produce' },
  { role: 'Barn Keeper', pay: 20, bonusText: 'Keeps barn & livestock tidy' },
  { role: 'Scout', pay: 25, bonusText: 'Brings back trail supplies' }
];

export const ANIMAL_TYPES = [
  { species: 'Clover Sheep', cost: 35, rationBonus: 1, tag: 'wool' },
  { species: 'Meadow Pig', cost: 50, rationBonus: 1, tag: 'truffle' },
  { species: 'Sun Rooster', cost: 40, rationBonus: 1, tag: 'dawn' }
];

export const SAVE_STORAGE_KEY = 'crop_and_clash_save_v2';

export function createInitialGameState() {
  return {
    version: 2,
    hp: 100,
    maxHp: 100,
    gold: 50,
    pendingLoot: 0,
    rations: 2,
    baseAtk: 3,
    forgeLevel: 1,
    houseLevel: 1,
    maxWorkers: 4,
    maxAnimals: 4,
    selectedCropId: 'turnip',
    workers: [],
    animals: [],
    cropsHarvested: 0,
    oresMined: 0,
    attunedObelisk: false,
    dayCount: 1
  };
}

export class GameSystems {
  constructor(initialState = null) {
    this.state = {
      ...createInitialGameState(),
      ...(initialState || {})
    };
    this.state.workers = Array.isArray(this.state.workers) ? this.state.workers : [];
    this.state.animals = Array.isArray(this.state.animals) ? this.state.animals : [];
  }

  get totalAtk() {
    const s = this.state;
    return (s.baseAtk || 3) + Math.max(0, (s.forgeLevel || 1) - 1) * 2;
  }

  get selectedCrop() {
    return CROP_CATALOG[this.state.selectedCropId] || CROP_CATALOG.turnip;
  }

  cycleSelectedCrop() {
    const ids = Object.keys(CROP_CATALOG);
    const idx = ids.indexOf(this.state.selectedCropId);
    const nextId = ids[(idx + 1) % ids.length];
    this.state.selectedCropId = nextId;
    return CROP_CATALOG[nextId];
  }

  getForgeUpgradeCost() {
    return 35 + (this.state.forgeLevel - 1) * 30;
  }

  upgradeForge(onNotify = null) {
    const s = this.state;
    const cost = this.getForgeUpgradeCost();
    if (s.gold < cost) {
      if (onNotify) onNotify(`Need ${cost}g to upgrade Forge.`);
      return false;
    }
    s.gold -= cost;
    s.forgeLevel += 1;
    if (onNotify) {
      onNotify(`Forge upgraded to Lv.${s.forgeLevel}! ATK is now ${this.totalAtk}.`);
    }
    return true;
  }

  getHouseUpgradeCost() {
    return 40 + (this.state.houseLevel - 1) * 35;
  }

  upgradeHouse(onNotify = null) {
    const s = this.state;
    const cost = this.getHouseUpgradeCost();
    if (s.gold < cost) {
      if (onNotify) onNotify(`Need ${cost}g to upgrade House.`);
      return false;
    }
    s.gold -= cost;
    s.houseLevel += 1;
    s.maxHp += 20;
    s.hp = Math.min(s.maxHp, s.hp + 25);
    if (onNotify) {
      onNotify(`House upgraded to Lv.${s.houseLevel}! Max HP is now ${s.maxHp}.`);
    }
    return true;
  }

  getWorkerHireCost() {
    return 25 + this.state.workers.length * 15;
  }

  hireWorker(onNotify = null) {
    const s = this.state;
    if (s.workers.length >= s.maxWorkers) {
      if (onNotify) onNotify(`Worker roster full (${s.maxWorkers}/${s.maxWorkers}).`);
      return false;
    }
    const cost = this.getWorkerHireCost();
    if (s.gold < cost) {
      if (onNotify) onNotify(`Need ${cost}g to hire a worker.`);
      return false;
    }
    const spec = WORKER_ROLES[s.workers.length % WORKER_ROLES.length];
    s.gold -= cost;
    const worker = {
      id: `w_${Date.now()}_${s.workers.length}`,
      role: spec.role,
      pay: spec.pay
    };
    s.workers.push(worker);
    if (onNotify) {
      onNotify(`Hired ${worker.role} (${s.workers.length}/${s.maxWorkers}).`);
    }
    return true;
  }

  getAnimalAdoptCost() {
    const baseSpec = ANIMAL_TYPES[this.state.animals.length % ANIMAL_TYPES.length];
    return baseSpec.cost + this.state.animals.length * 10;
  }

  adoptAnimal(onNotify = null) {
    const s = this.state;
    if (s.animals.length >= s.maxAnimals) {
      if (onNotify) onNotify(`Animal pen full (${s.maxAnimals}/${s.maxAnimals}).`);
      return false;
    }
    const spec = ANIMAL_TYPES[s.animals.length % ANIMAL_TYPES.length];
    const cost = this.getAnimalAdoptCost();
    if (s.gold < cost) {
      if (onNotify) onNotify(`Need ${cost}g to adopt ${spec.species}.`);
      return false;
    }
    s.gold -= cost;
    const animal = {
      id: `a_${Date.now()}_${s.animals.length}`,
      species: spec.species,
      rationBonus: spec.rationBonus
    };
    s.animals.push(animal);
    if (onNotify) {
      onNotify(`Adopted ${animal.species} (${s.animals.length}/${s.maxAnimals}).`);
    }
    return true;
  }

  eatRation(onNotify = null) {
    const s = this.state;
    if (s.rations <= 0) {
      if (onNotify) onNotify('No rations left.');
      return false;
    }
    if (s.hp >= s.maxHp) {
      if (onNotify) onNotify('HP is already full.');
      return false;
    }
    s.rations -= 1;
    const heal = 35;
    s.hp = Math.min(s.maxHp, s.hp + heal);
    if (onNotify) {
      onNotify(`Ate ration (+${heal} HP). HP: ${s.hp}/${s.maxHp}`);
    }
    return true;
  }

  healPlayer(amount, onNotify = null) {
    const s = this.state;
    const before = s.hp;
    s.hp = Math.max(0, Math.min(s.maxHp, s.hp + amount));
    const actual = s.hp - before;
    if (actual > 0 && onNotify) {
      onNotify(`Recovered +${actual} HP.`);
    }
    return actual;
  }

  damagePlayer(amount, onRespawn = null, onNotify = null) {
    const s = this.state;
    const dmg = Math.max(1, Math.round(amount));
    s.hp = Math.max(0, s.hp - dmg);
    if (s.hp <= 0) {
      const lostLoot = s.pendingLoot || 0;
      s.pendingLoot = 0;
      s.hp = Math.max(30, Math.floor(s.maxHp * 0.65));
      if (onNotify) {
        onNotify(
          lostLoot > 0
            ? `Knocked out! Lost ${lostLoot}g unextracted loot.`
            : 'Knocked out! Recovered at camp.'
        );
      }
      if (typeof onRespawn === 'function') {
        onRespawn();
      }
      return true;
    }
    return false;
  }

  plantPlot(plot, onNotify = null) {
    const s = this.state;
    const crop = this.selectedCrop;
    if (s.gold < crop.seedCost) {
      if (onNotify) onNotify(`Need ${crop.seedCost}g for ${crop.name} seed.`);
      return false;
    }
    s.gold -= crop.seedCost;
    plot.stage = 1;
    plot.growth = 0;
    plot.cropId = crop.id;
    plot.growRate = crop.growRate;
    plot.sellValue = crop.sellValue;
    if (plot.sprout && plot.sprout.material) {
      plot.sprout.material.color.setHex(crop.color);
      plot.sprout.visible = true;
      plot.sprout.scale.setScalar(0.35);
    }
    if (onNotify) {
      onNotify(`Planted ${crop.name} (-${crop.seedCost}g).`);
    }
    return true;
  }

  harvestPlot(plot, onNotify = null) {
    const s = this.state;
    const reward = plot.sellValue || 18;
    s.gold += reward;
    s.cropsHarvested += 1;
    if (s.cropsHarvested % 3 === 0) {
      s.rations += 1;
    }
    plot.stage = 0;
    plot.growth = 0;
    plot.cropId = null;
    if (plot.sprout) {
      plot.sprout.visible = false;
      plot.sprout.scale.setScalar(1);
    }
    if (onNotify) {
      onNotify(`Harvested crop (+${reward}g)!`);
    }
    return reward;
  }

  hitOre(ore, atkPower, onNotify = null) {
    if (!ore || ore.broken) return false;
    const dmg = Math.max(1, Math.floor((atkPower + 1) * 0.5));
    ore.hp -= dmg;
    if (ore.hp <= 0) {
      ore.broken = true;
      this.state.oresMined += 1;
      this.state.pendingLoot = (this.state.pendingLoot || 0) + ore.gold;
      if (ore.mesh) {
        ore.mesh.visible = false;
      }
      if (onNotify) {
        onNotify(`Shattered ore vein! (+${ore.gold}g loot)`);
      }
      return true;
    }
    if (onNotify) {
      onNotify(`Struck ore (${Math.max(0, ore.hp)} HP left).`);
    }
    return false;
  }

  runDailyFarmTick(onNotify = null) {
    const s = this.state;
    s.dayCount += 1;

    let netGold = 0;
    for (let i = 0; i < s.workers.length; i++) {
      const w = s.workers[i];
      netGold += 12 - (w.pay || 15);
    }
    s.gold = Math.max(0, s.gold + netGold);

    let bonusRations = 0;
    for (let i = 0; i < s.animals.length; i++) {
      bonusRations += s.animals[i].rationBonus || 1;
    }
    if (bonusRations > 0) {
      s.rations += bonusRations;
    }

    if (onNotify && (s.workers.length > 0 || s.animals.length > 0)) {
      const sign = netGold >= 0 ? `+${netGold}g` : `${netGold}g`;
      onNotify(`Day ${s.dayCount}: Farm ${sign}, +${bonusRations} ration(s).`);
    }
  }

  saveToStorage() {
    try {
      if (typeof localStorage === 'undefined') return false;
      localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(this.state));
      return true;
    } catch (_err) {
      return false;
    }
  }

  loadFromStorage() {
    try {
      if (typeof localStorage === 'undefined') return false;
      const raw = localStorage.getItem(SAVE_STORAGE_KEY);
      if (!raw) return false;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return false;
      this.state = {
        ...createInitialGameState(),
        ...parsed,
        version: 2
      };
      this.state.workers = Array.isArray(this.state.workers) ? this.state.workers : [];
      this.state.animals = Array.isArray(this.state.animals) ? this.state.animals : [];
      return true;
    } catch (_err) {
      return false;
    }
  }

  resetSave() {
    this.state = createInitialGameState();
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem(SAVE_STORAGE_KEY);
      }
    } catch (_err) {
      // ignore storage errors
    }
  }
}
// systems.js — Part 2: Interaction Dispatch, Crop Ticks, Day Cycle & HUD Helpers

  tickWorldSystems(dt, world, adventures, onNotify = null) {
    const s = this.state;

    // Advance crop growth using selected/planted crop rates and rain/worker speedups
    const rainBoost = world && world.weather === 'Rain' ? 1.45 : 1.0;
    const workerBoost = 1.0 + Math.min(0.6, s.workers.length * 0.15);

    if (world && Array.isArray(world.plots)) {
      for (let i = 0; i < world.plots.length; i++) {
        const p = world.plots[i];
        if (p.stage === 1) {
          const rate = (p.growRate || 1.0) * 0.14 * rainBoost * workerBoost;
          p.growth += dt * rate;
          if (p.sprout) {
            p.sprout.visible = true;
            p.sprout.scale.setScalar(0.35 + Math.min(1, p.growth) * 0.75);
          }
          if (p.growth >= 1) {
            p.stage = 2;
            if (p.sprout) {
              p.sprout.scale.setScalar(1.22);
              if (p.cropId && CROP_CATALOG[p.cropId] && p.sprout.material) {
                p.sprout.material.color.setHex(CROP_CATALOG[p.cropId].matureColor);
              }
            }
          }
        }
      }
    }

    // Track day progression from world timeOfDay wraparound
    if (world && typeof world.timeOfDay === 'number') {
      if (this._lastTimeOfDay !== undefined && world.timeOfDay < this._lastTimeOfDay - 0.5) {
        this.runDailyFarmTick(onNotify);
        if (adventures && typeof adventures.evaluateExpeditions === 'function') {
          adventures.evaluateExpeditions(world.currentRegionId, s, (exp) => {
            if (onNotify) {
              onNotify(`Expedition Complete: ${exp.title}! (+${exp.rewardGold}g)`);
            }
          });
        }
      }
      this._lastTimeOfDay = world.timeOfDay;
    }
  }

  handleInteract(target, world, adventures, onTravel = null, onNotify = null) {
    if (!target) return false;
    const s = this.state;

    if (target.type === 'portal') {
      this.saveToStorage();
      if (typeof onTravel === 'function') {
        onTravel(target.targetRegion, target.targetSpawn);
      }
      return true;
    }

    if (target.type === 'plant_plot' && target.plot) {
      return this.plantPlot(target.plot, onNotify);
    }

    if (target.type === 'harvest_plot' && target.plot) {
      const earned = this.harvestPlot(target.plot, onNotify);
      if (earned > 0 && adventures && world) {
        adventures.evaluateExpeditions(world.currentRegionId, s, (exp) => {
          if (onNotify) onNotify(`Expedition Complete: ${exp.title}! (+${exp.rewardGold}g)`);
        });
      }
      return earned > 0;
    }

    if (target.type === 'growing_plot') {
      if (onNotify) onNotify('That crop is still growing.');
      return false;
    }

    if (target.type === 'campfire') {
      const healed = this.healPlayer(25);
      let extracted = 0;
      if (adventures && typeof adventures.extractLoot === 'function') {
        extracted = adventures.extractLoot(s);
      }
      if (onNotify) {
        if (extracted > 0) {
          onNotify(`Rested (+${healed} HP) & extracted ${extracted}g loot!`);
        } else {
          onNotify(`Rested by campfire (+${healed} HP).`);
        }
      }
      return true;
    }

    if (target.type === 'well') {
      s.gold += 15;
      if (onNotify) onNotify('Drew fresh water from the well (+15g).');
      return true;
    }

    if (target.type === 'village_fountain') {
      const healed = this.healPlayer(15);
      s.gold += 5;
      if (onNotify) onNotify(`Fountain blessing (+${healed} HP & +5g).`);
      return true;
    }

    if (target.type === 'village_stall') {
      s.gold += 20;
      s.rations += 1;
      if (onNotify) onNotify('Traded at market stall (+20g & +1 Ration).');
      return true;
    }

    if (target.type === 'bulletin_board') {
      if (adventures && typeof adventures.cycleExpedition === 'function') {
        const nextExp = adventures.cycleExpedition();
        if (onNotify) onNotify(`Expedition set: ${nextExp.title}`);
        return true;
      }
      return false;
    }

    if (target.type === 'village_flower') {
      s.gold += 12;
      target.cooldown = 20;
      if (target.mesh) target.mesh.visible = false;
      if (onNotify) onNotify('Gathered wildflowers (+12g).');
      return true;
    }

    if (target.type === 'obelisk') {
      if (target.used) return false;
      target.used = true;
      s.baseAtk += 2;
      s.attunedObelisk = true;
      if (onNotify) onNotify(`Attuned Ancient Obelisk! ATK increased to ${this.totalAtk}.`);
      if (adventures && world) {
        adventures.evaluateExpeditions(world.currentRegionId, s, (exp) => {
          if (onNotify) onNotify(`Expedition Complete: ${exp.title}! (+${exp.rewardGold}g)`);
        });
      }
      return true;
    }

    if (target.type === 'forage_cache') {
      if (target.used) return false;
      target.used = true;
      s.gold += 35;
      s.rations += 1;
      if (onNotify) onNotify('Opened hidden supply cache (+35g & +1 Ration)!');
      return true;
    }

    return false;
  }

  handlePlayerAttackHitWorld(player, world, adventures, onNotify = null) {
    const atk = this.totalAtk;
    let hits = 0;

    if (adventures && typeof adventures.dealPlayerAttack === 'function') {
      hits += adventures.dealPlayerAttack(player, atk, 2.65, 0.15, onNotify);
    }

    if (world && Array.isArray(world.ores)) {
      for (let i = 0; i < world.ores.length; i++) {
        const ore = world.ores[i];
        if (!ore || ore.broken) continue;
        const dist = Math.hypot(player.x - ore.x, player.z - ore.z);
        if (dist <= 2.55) {
          hits += 1;
          const broke = this.hitOre(ore, atk, onNotify);
          if (world.physics && world.physics.spawnBurst) {
            world.physics.spawnBurst(world.scene, ore.x, 0.8, ore.z, ore.color || 0xfacc15, 6, 4.8, 0.22);
          }
          if (broke && adventures) {
            adventures.evaluateExpeditions(world.currentRegionId, this.state, (exp) => {
              if (onNotify) onNotify(`Expedition Complete: ${exp.title}! (+${exp.rewardGold}g)`);
            });
          }
        }
      }
    }

    return hits;
  }

  formatHudSummary(world, adventures) {
    const s = this.state;
    const regionLabel = world && world.region ? world.region.label : 'Homestead Farm';
    const timeLabel = world && typeof world.getTimeLabel === 'function' ? world.getTimeLabel() : 'Day';
    const cropName = this.selectedCrop ? this.selectedCrop.name : 'Turnip';
    const expText =
      adventures && typeof adventures.getExpeditionStatusText === 'function'
        ? adventures.getExpeditionStatusText()
        : '';

    const line1 =
      `${regionLabel} • ${timeLabel} • Day ${s.dayCount} | ` +
      `HP ${s.hp}/${s.maxHp} | Gold ${s.gold}g | Rations ${s.rations} | ` +
      `ATK ${this.totalAtk} (Forge Lv.${s.forgeLevel}) | House Lv.${s.houseLevel} | ` +
      `Workers ${s.workers.length}/${s.maxWorkers} | Animals ${s.animals.length}/${s.maxAnimals} | ` +
      `Loot ${s.pendingLoot || 0}g | Seed: ${cropName}`;

    return {
      statusLine: line1,
      expeditionLine: expText,
      forgeCost: this.getForgeUpgradeCost(),
      houseCost: this.getHouseUpgradeCost(),
      workerCost: this.getWorkerHireCost(),
      animalCost: this.getAnimalAdoptCost()
    };
  }

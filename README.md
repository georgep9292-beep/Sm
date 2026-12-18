<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
  <title>Crop & Clash (iPad Edition)</title>
  <style>
    * {
      box-sizing: border-box;
      -webkit-user-select: none;
      user-select: none;
      -webkit-touch-callout: none;
    }
    body {
      background: #1e272e;
      color: #f5f6fa;
      font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      min-height: 100vh;
      margin: 0;
      padding: 10px;
      overflow: hidden;
      touch-action: none;
    }
    .hud {
      width: 100%;
      max-width: 640px;
      display: flex;
      justify-content: space-between;
      margin-bottom: 8px;
      font-size: 18px;
      font-weight: bold;
    }
    canvas {
      width: 100%;
      max-width: 640px;
      height: auto;
      border: 4px solid #485460;
      border-radius: 8px;
      background: #55a630;
      box-shadow: 0 10px 25px rgba(0,0,0,0.4);
      touch-action: none;
    }
    .touch-controls {
      width: 100%;
      max-width: 640px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-top: 14px;
      padding: 0 6px;
    }
    /* D-Pad */
    .dpad {
      display: grid;
      grid-template-columns: 56px 56px 56px;
      grid-template-rows: 56px 56px 56px;
      gap: 6px;
    }
    .dpad button, .action-buttons button {
      background: rgba(255, 255, 255, 0.16);
      color: #ffffff;
      border: 2px solid rgba(255, 255, 255, 0.35);
      border-radius: 14px;
      font-size: 20px;
      font-weight: bold;
      touch-action: none;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .dpad button:active, .action-buttons button:active {
      background: rgba(255, 255, 255, 0.35);
      transform: scale(0.95);
    }
    .up { grid-column: 2; grid-row: 1; }
    .left { grid-column: 1; grid-row: 2; }
    .right { grid-column: 3; grid-row: 2; }
    .down { grid-column: 2; grid-row: 3; }

    /* Action Buttons */
    .action-buttons {
      display: flex;
      flex-direction: column;
      gap: 12px;
      align-items: flex-end;
    }
    .btn-farm {
      width: 130px;
      height: 58px;
      background: rgba(244, 211, 94, 0.35) !important;
      border-color: #f4d35e !important;
      font-size: 16px !important;
    }
    .btn-sword {
      width: 130px;
      height: 70px;
      background: rgba(255, 77, 109, 0.4) !important;
      border-color: #ff4d6d !important;
      font-size: 18px !important;
    }
    #restartBtn {
      display: none;
      margin-top: 10px;
      padding: 12px 28px;
      font-size: 18px;
      font-weight: bold;
      background: #3a86ff;
      color: #fff;
      border: none;
      border-radius: 10px;
    }
  </style>
</head>
<body>

  <div class="hud">
    <div>HP: <span id="hp">100</span></div>
    <div>Gold: <span id="gold">0</span></div>
    <div>Slimes Slain: <span id="kills">0</span></div>
  </div>

  <canvas id="game" width="640" height="480"></canvas>

  <button id="restartBtn">Tap to Restart</button>

  <div class="touch-controls">
    <div class="dpad">
      <button class="up" data-dir="up">▲</button>
      <button class="left" data-dir="left">◀</button>
      <button class="right" data-dir="right">▶</button>
      <button class="down" data-dir="down">▼</button>
    </div>

    <div class="action-buttons">
      <button class="btn-farm" id="farmBtn">Plant / Harvest</button>
      <button class="btn-sword" id="swordBtn">Sword</button>
    </div>
  </div>

<script>
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const restartBtn = document.getElementById('restartBtn');

  // Game State
  let gold = 0;
  let kills = 0;
  let gameOver = false;

  const player = {
    x: 300, y: 220, size: 28, speed: 3.8,
    hp: 100, dirX: 1, dirY: 0,
    attacking: false, attackTimer: 0,
    invincible: 0
  };

  // Farm Plots (4x2 grid in the center)
  const plots = [];
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 4; col++) {
      plots.push({
        x: 200 + col * 64,
        y: 170 + row * 64,
        size: 52,
        stage: 0, // 0 = empty, 1 = growing, 2 = ripe
        growth: 0
      });
    }
  }

  let enemies = [];
  let spawnTimer = 0;

  // Input State (Keyboard + Touch)
  const keys = {};
  const touchDir = { up: false, down: false, left: false, right: false };

  function triggerAttack() {
    if (!player.attacking && !gameOver) {
      player.attacking = true;
      player.attackTimer = 14;
      checkSwordHits();
    }
  }

  // Keyboard Events
  window.addEventListener('keydown', e => {
    keys[e.code] = true;
    if (e.code === 'Space') {
      e.preventDefault();
      triggerAttack();
    }
    if (e.code === 'KeyE' && !gameOver) interactWithPlot();
    if (e.code === 'KeyR' && gameOver) resetGame();
  });
  window.addEventListener('keyup', e => keys[e.code] = false);

  // Touch D-Pad Events
  document.querySelectorAll('.dpad button').forEach(btn => {
    const dir = btn.dataset.dir;
    const start = e => { e.preventDefault(); touchDir[dir] = true; };
    const end = e => { e.preventDefault(); touchDir[dir] = false; };
    btn.addEventListener('touchstart', start, { passive: false });
    btn.addEventListener('touchend', end, { passive: false });
    btn.addEventListener('touchcancel', end, { passive: false });
    btn.addEventListener('mousedown', start);
    btn.addEventListener('mouseup', end);
    btn.addEventListener('mouseleave', end);
  });

  // Touch Action Buttons
  const farmBtn = document.getElementById('farmBtn');
  const swordBtn = document.getElementById('swordBtn');

  farmBtn.addEventListener('touchstart', e => { e.preventDefault(); if (!gameOver) interactWithPlot(); }, { passive: false });
  farmBtn.addEventListener('mousedown', e => { e.preventDefault(); if (!gameOver) interactWithPlot(); });

  swordBtn.addEventListener('touchstart', e => { e.preventDefault(); triggerAttack(); }, { passive: false });
  swordBtn.addEventListener('mousedown', e => { e.preventDefault(); triggerAttack(); });

  restartBtn.addEventListener('click', resetGame);
  restartBtn.addEventListener('touchstart', e => { e.preventDefault(); resetGame(); }, { passive: false });

  function interactWithPlot() {
    for (let p of plots) {
      const dist = Math.hypot((player.x + player.size/2) - (p.x + p.size/2), (player.y + player.size/2) - (p.y + p.size/2));
      if (dist < 64) {
        if (p.stage === 0) {
          p.stage = 1;
          p.growth = 0;
        } else if (p.stage === 2) {
          p.stage = 0;
          gold += 15;
          document.getElementById('gold').textContent = gold;
        }
        break;
      }
    }
  }

  function checkSwordHits() {
    const reach = 52;
    const hitX = player.x + player.size/2 + player.dirX * 30;
    const hitY = player.y + player.size/2 + player.dirY * 30;

    for (let i = enemies.length - 1; i >= 0; i--) {
      const en = enemies[i];
      const dist = Math.hypot(hitX - (en.x + en.size/2), hitY - (en.y + en.size/2));
      if (dist < reach) {
        en.hp -= 1;
        en.x += player.dirX * 22;
        en.y += player.dirY * 22;
        if (en.hp <= 0) {
          enemies.splice(i, 1);
          kills++;
          gold += 5;
          document.getElementById('kills').textContent = kills;
          document.getElementById('gold').textContent = gold;
        }
      }
    }
  }

  function spawnEnemy() {
    const side = Math.floor(Math.random() * 4);
    let x, y;
    if (side === 0) { x = Math.random() * canvas.width; y = -20; }
    else if (side === 1) { x = canvas.width + 20; y = Math.random() * canvas.height; }
    else if (side === 2) { x = Math.random() * canvas.width; y = canvas.height + 20; }
    else { x = -20; y = Math.random() * canvas.height; }

    enemies.push({ x, y, size: 24, speed: 1.0 + Math.random() * 0.5, hp: 2 });
  }

  function resetGame() {
    player.x = 300; player.y = 220; player.hp = 100;
    gold = 0; kills = 0; gameOver = false;
    enemies = [];
    plots.forEach(p => { p.stage = 0; p.growth = 0; });
    document.getElementById('hp').textContent = 100;
    document.getElementById('gold').textContent = 0;
    document.getElementById('kills').textContent = 0;
    restartBtn.style.display = 'none';
  }

  function update() {
    if (gameOver) return;

    let mx = 0, my = 0;
    if (keys['KeyW'] || keys['ArrowUp'] || touchDir.up) my -= 1;
    if (keys['KeyS'] || keys['ArrowDown'] || touchDir.down) my += 1;
    if (keys['KeyA'] || keys['ArrowLeft'] || touchDir.left) mx -= 1;
    if (keys['KeyD'] || keys['ArrowRight'] || touchDir.right) mx += 1;

    if (mx !== 0 || my !== 0) {
      player.dirX = mx;
      player.dirY = my;
      const len = Math.hypot(mx, my);
      player.x += (mx / len) * player.speed;
      player.y += (my / len) * player.speed;
    }

    player.x = Math.max(0, Math.min(canvas.width - player.size, player.x));
    player.y = Math.max(0, Math.min(canvas.height - player.size, player.y));

    if (player.attackTimer > 0) {
      player.attackTimer--;
      if (player.attackTimer === 0) player.attacking = false;
    }
    if (player.invincible > 0) player.invincible--;

    for (let p of plots) {
      if (p.stage === 1) {
        p.growth += 0.004;
        if (p.growth >= 1) p.stage = 2;
      }
    }

    spawnTimer++;
    if (spawnTimer > 150) {
      spawnEnemy();
      spawnTimer = 0;
    }

    for (let en of enemies) {
      const dx = player.x - en.x;
      const dy = player.y - en.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 0) {
        en.x += (dx / dist) * en.speed;
        en.y += (dy / dist) * en.speed;
      }

      if (dist < 24 && player.invincible === 0) {
        player.hp -= 15;
        player.invincible = 45;
        document.getElementById('hp').textContent = Math.max(0, player.hp);
        if (player.hp <= 0) {
          gameOver = true;
          restartBtn.style.display = 'block';
        }
      }
    }
  }

  function draw() {
    ctx.fillStyle = '#55a630';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    for (let p of plots) {
      ctx.fillStyle = '#6f4e37';
      ctx.fillRect(p.x, p.y, p.size, p.size);
      ctx.strokeStyle = '#4a3222';
      ctx.lineWidth = 3;
      ctx.strokeRect(p.x, p.y, p.size, p.size);

      if (p.stage === 1) {
        ctx.fillStyle = '#aacc00';
        ctx.beginPath();
        ctx.arc(p.x + p.size/2, p.y + p.size/2, 6 + p.growth * 8, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.stage === 2) {
        ctx.fillStyle = '#ffd60a';
        ctx.beginPath();
        ctx.arc(p.x + p.size/2, p.y + p.size/2, 16, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    for (let en of enemies) {
      ctx.fillStyle = '#ff4d6d';
      ctx.beginPath();
      ctx.roundRect(en.x, en.y, en.size, en.size, 8);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.fillRect(en.x + 5, en.y + 7, 4, 4);
      ctx.fillRect(en.x + 15, en.y + 7, 4, 4);
    }

    ctx.fillStyle = player.invincible % 10 > 5 ? '#ffffff' : '#3a86ff';
    ctx.fillRect(player.x, player.y, player.size, player.size);
    ctx.fillStyle = '#f4d35e';
    ctx.fillRect(player.x - 4, player.y - 6, player.size + 8, 10);

    if (player.attacking) {
      const sx = player.x + player.size/2 + player.dirX * 26;
      const sy = player.y + player.size/2 + player.dirY * 26;
      ctx.fillStyle = '#e0fbfc';
      ctx.beginPath();
      ctx.arc(sx, sy, 22, 0, Math.PI * 2);
      ctx.fill();
    }

    if (gameOver) {
      ctx.fillStyle = 'rgba(0,0,0,0.65)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 40px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('GAME OVER', canvas.width/2, canvas.height/2);
    }
  }

  function loop() {
    update();
    draw();
    requestAnimationFrame(loop);
  }
  loop();
</script>
</body>
</html>

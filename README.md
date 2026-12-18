<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Crop & Clash</title>
  <style>
    body {
      background: #1e272e;
      color: #f5f6fa;
      font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      height: 100vh;
      margin: 0;
    }
    canvas {
      border: 4px solid #485460;
      border-radius: 8px;
      background: #55a630;
      box-shadow: 0 10px 25px rgba(0,0,0,0.4);
    }
    .hud {
      width: 640px;
      display: flex;
      justify-content: space-between;
      margin-bottom: 10px;
      font-size: 18px;
      font-weight: bold;
    }
    .controls {
      margin-top: 10px;
      font-size: 14px;
      color: #d2dae2;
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

  <div class="controls">
    <b>WASD / Arrows:</b> Move &nbsp;|&nbsp; <b>E:</b> Plant / Harvest on brown plots &nbsp;|&nbsp; <b>Space:</b> Sword Attack
  </div>

<script>
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');

  // Game State
  let gold = 0;
  let kills = 0;
  let gameOver = false;

  const player = {
    x: 300, y: 220, size: 28, speed: 3.5,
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

  // Enemies
  let enemies = [];
  let spawnTimer = 0;

  // Input Handling
  const keys = {};
  window.addEventListener('keydown', e => {
    keys[e.code] = true;
    if (e.code === 'Space' && !player.attacking && !gameOver) {
      player.attacking = true;
      player.attackTimer = 14;
      checkSwordHits();
    }
    if (e.code === 'KeyE' && !gameOver) {
      interactWithPlot();
    }
    if (e.code === 'KeyR' && gameOver) {
      resetGame();
    }
  });
  window.addEventListener('keyup', e => keys[e.code] = false);

  function interactWithPlot() {
    for (let p of plots) {
      const dist = Math.hypot((player.x + player.size/2) - (p.x + p.size/2), (player.y + player.size/2) - (p.y + p.size/2));
      if (dist < 60) {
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
    const reach = 48;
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

    enemies.push({ x, y, size: 24, speed: 1.1 + Math.random() * 0.5, hp: 2 });
  }

  function resetGame() {
    player.x = 300; player.y = 220; player.hp = 100;
    gold = 0; kills = 0; gameOver = false;
    enemies = [];
    plots.forEach(p => { p.stage = 0; p.growth = 0; });
    document.getElementById('hp').textContent = 100;
    document.getElementById('gold').textContent = 0;
    document.getElementById('kills').textContent = 0;
  }

  function update() {
    if (gameOver) return;

    // Move Player
    let mx = 0, my = 0;
    if (keys['KeyW'] || keys['ArrowUp']) my -= 1;
    if (keys['KeyS'] || keys['ArrowDown']) my += 1;
    if (keys['KeyA'] || keys['ArrowLeft']) mx -= 1;
    if (keys['KeyD'] || keys['ArrowRight']) mx += 1;

    if (mx !== 0 || my !== 0) {
      player.dirX = mx;
      player.dirY = my;
      const len = Math.hypot(mx, my);
      player.x += (mx / len) * player.speed;
      player.y += (my / len) * player.speed;
    }

    // Keep player inside canvas
    player.x = Math.max(0, Math.min(canvas.width - player.size, player.x));
    player.y = Math.max(0, Math.min(canvas.height - player.size, player.y));

    if (player.attackTimer > 0) {
      player.attackTimer--;
      if (player.attackTimer === 0) player.attacking = false;
    }
    if (player.invincible > 0) player.invincible--;

    // Grow Crops
    for (let p of plots) {
      if (p.stage === 1) {
        p.growth += 0.004; // Takes a few seconds to grow
        if (p.growth >= 1) p.stage = 2;
      }
    }

    // Spawn & Move Enemies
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

      // Check Player Damage
      if (dist < 24 && player.invincible === 0) {
        player.hp -= 15;
        player.invincible = 45;
        document.getElementById('hp').textContent = Math.max(0, player.hp);
        if (player.hp <= 0) gameOver = true;
      }
    }
  }

  function draw() {
    // Grass background
    ctx.fillStyle = '#55a630';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Draw Farm Plots
    for (let p of plots) {
      ctx.fillStyle = '#6f4e37';
      ctx.fillRect(p.x, p.y, p.size, p.size);
      ctx.strokeStyle = '#4a3222';
      ctx.lineWidth = 3;
      ctx.strokeRect(p.x, p.y, p.size, p.size);

      if (p.stage === 1) {
        // Sprout
        ctx.fillStyle = '#aacc00';
        ctx.beginPath();
        ctx.arc(p.x + p.size/2, p.y + p.size/2, 6 + p.growth * 8, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.stage === 2) {
        // Golden Ripe Crop
        ctx.fillStyle = '#ffd60a';
        ctx.beginPath();
        ctx.arc(p.x + p.size/2, p.y + p.size/2, 16, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Draw Enemies (Slimes)
    for (let en of enemies) {
      ctx.fillStyle = '#ff4d6d';
      ctx.beginPath();
      ctx.roundRect(en.x, en.y, en.size, en.size, 8);
      ctx.fill();
      // Eyes
      ctx.fillStyle = '#fff';
      ctx.fillRect(en.x + 5, en.y + 7, 4, 4);
      ctx.fillRect(en.x + 15, en.y + 7, 4, 4);
    }

    // Draw Player (Farmer)
    ctx.fillStyle = player.invincible % 10 > 5 ? '#ffffff' : '#3a86ff';
    ctx.fillRect(player.x, player.y, player.size, player.size);
    // Straw Hat
    ctx.fillStyle = '#f4d35e';
    ctx.fillRect(player.x - 4, player.y - 6, player.size + 8, 10);

    // Draw Sword Swing
    if (player.attacking) {
      const sx = player.x + player.size/2 + player.dirX * 26;
      const sy = player.y + player.size/2 + player.dirY * 26;
      ctx.fillStyle = '#e0fbfc';
      ctx.beginPath();
      ctx.arc(sx, sy, 22, 0, Math.PI * 2);
      ctx.fill();
    }

    // Game Over Screen
    if (gameOver) {
      ctx.fillStyle = 'rgba(0,0,0,0.65)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 40px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('GAME OVER', canvas.width/2, canvas.height/2 - 15);
      ctx.font = '20px sans-serif';
      ctx.fillText('Press R to Restart', canvas.width/2, canvas.height/2 + 25);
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

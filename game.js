const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const W = canvas.width;
const H = canvas.height;

// ===== Game State =====
let gameRunning = false;
let scores = [0, 0];
let particles = [];
let bullets = [];
let pickups = [];
let shakeTimer = 0;
let shakeIntensity = 0;

// ===== Platforms =====
const platforms = [
    { x: 0, y: H - 20, w: W, h: 20 },           // ground
    { x: 120, y: 390, w: 180, h: 14 },
    { x: 600, y: 390, w: 180, h: 14 },
    { x: 340, y: 300, w: 220, h: 14 },
    { x: 50, y: 220, w: 150, h: 14 },
    { x: 700, y: 220, w: 150, h: 14 },
    { x: 350, y: 150, w: 200, h: 14 },
    { x: 150, y: 80, w: 120, h: 14 },
    { x: 630, y: 80, w: 120, h: 14 },
];

// ===== Input =====
const keys = {};
const gameKeys = new Set([
    'KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space',
    'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter'
]);
document.addEventListener('keydown', e => {
    keys[e.code] = true;
    if (gameKeys.has(e.code)) e.preventDefault();
});
document.addEventListener('keyup', e => {
    keys[e.code] = false;
});

// ===== Player Class =====
class Player {
    constructor(x, y, color, colorLight, colorDark, faceDir, controls) {
        this.spawnX = x;
        this.spawnY = y;
        this.x = x;
        this.y = y;
        this.w = 28;
        this.h = 36;
        this.vx = 0;
        this.vy = 0;
        this.color = color;
        this.colorLight = colorLight;
        this.colorDark = colorDark;
        this.faceDir = faceDir;
        this.controls = controls;
        this.hp = 100;
        this.maxHp = 100;
        this.onGround = false;
        this.shootCooldown = 0;
        this.invincible = 0;
        this.walkFrame = 0;
        this.walkTimer = 0;
        this.jumpSquash = 0;
        this.hitFlash = 0;
        this.eyeBlink = 0;
        this.blinkTimer = 0;
    }

    reset() {
        this.x = this.spawnX;
        this.y = this.spawnY;
        this.vx = 0;
        this.vy = 0;
        this.hp = this.maxHp;
        this.invincible = 0;
        this.shootCooldown = 0;
        this.hitFlash = 0;
    }

    update(dt) {
        const c = this.controls;
        const speed = 220;
        const jumpForce = -420;
        const gravity = 1100;

        // Horizontal movement
        let moving = false;
        if (keys[c.left])  { this.vx = -speed; this.faceDir = -1; moving = true; }
        else if (keys[c.right]) { this.vx = speed; this.faceDir = 1; moving = true; }
        else { this.vx *= 0.8; if (Math.abs(this.vx) < 5) this.vx = 0; }

        // Walk animation
        if (moving && this.onGround) {
            this.walkTimer += dt * 10;
            this.walkFrame = Math.floor(this.walkTimer) % 4;
        } else {
            this.walkTimer = 0;
            this.walkFrame = 0;
        }

        // Jump
        if (keys[c.up] && this.onGround) {
            this.vy = jumpForce;
            this.onGround = false;
            this.jumpSquash = 1;
            spawnParticles(this.x + this.w / 2, this.y + this.h, '#aaa', 5, 1.5);
        }

        // Gravity
        this.vy += gravity * dt;
        if (this.vy > 600) this.vy = 600;

        // Move X
        this.x += this.vx * dt;
        this.resolveCollisionsX();

        // Move Y
        this.y += this.vy * dt;
        this.onGround = false;
        this.resolveCollisionsY();

        // World bounds
        if (this.x < 0) this.x = 0;
        if (this.x + this.w > W) this.x = W - this.w;
        if (this.y + this.h > H) { this.y = H - this.h; this.onGround = true; this.vy = 0; }

        // Shoot
        this.shootCooldown -= dt;
        if (keys[c.shoot] && this.shootCooldown <= 0) {
            this.shoot();
            this.shootCooldown = 0.25;
        }

        // Timers
        if (this.invincible > 0) this.invincible -= dt;
        if (this.hitFlash > 0) this.hitFlash -= dt;
        if (this.jumpSquash > 0) this.jumpSquash -= dt * 5;

        // Blink
        this.blinkTimer -= dt;
        if (this.blinkTimer <= 0) {
            this.eyeBlink = Math.random() < 0.3 ? 0.15 : 0;
            this.blinkTimer = 2 + Math.random() * 3;
        }
        if (this.eyeBlink > 0) this.eyeBlink -= dt;
    }

    resolveCollisionsX() {
        for (const p of platforms) {
            if (this.x < p.x + p.w && this.x + this.w > p.x &&
                this.y < p.y + p.h && this.y + this.h > p.y) {
                if (this.vx > 0) this.x = p.x - this.w;
                else if (this.vx < 0) this.x = p.x + p.w;
                this.vx = 0;
            }
        }
    }

    resolveCollisionsY() {
        for (const p of platforms) {
            if (this.x < p.x + p.w && this.x + this.w > p.x &&
                this.y < p.y + p.h && this.y + this.h > p.y) {
                if (this.vy > 0) {
                    this.y = p.y - this.h;
                    this.onGround = true;
                } else if (this.vy < 0) {
                    this.y = p.y + p.h;
                }
                this.vy = 0;
            }
        }
    }

    shoot() {
        const bx = this.faceDir === 1 ? this.x + this.w + 2 : this.x - 8;
        const by = this.y + 14;
        bullets.push({
            x: bx, y: by,
            vx: this.faceDir * 500,
            vy: 0,
            owner: this,
            life: 1.5,
            color: this.color,
            trail: []
        });
        // Muzzle flash particles
        spawnParticles(bx, by, this.colorLight, 4, 1);
    }

    takeDamage(amount) {
        if (this.invincible > 0) return;
        this.hp -= amount;
        this.hitFlash = 0.15;
        this.invincible = 0.3;
        shakeTimer = 0.15;
        shakeIntensity = 4;
        spawnParticles(this.x + this.w / 2, this.y + this.h / 2, this.color, 10, 2);

        if (this.hp <= 0) {
            this.hp = 0;
            return true; // dead
        }
        return false;
    }

    draw() {
        ctx.save();
        const cx = this.x + this.w / 2;

        // Invincibility flicker
        if (this.invincible > 0 && Math.floor(this.invincible * 20) % 2 === 0) {
            ctx.globalAlpha = 0.4;
        }

        // Hit flash
        const flashWhite = this.hitFlash > 0;

        // Jump squash & stretch
        let sx = 1, sy = 1;
        if (this.jumpSquash > 0) {
            sx = 1 + this.jumpSquash * 0.2;
            sy = 1 - this.jumpSquash * 0.15;
        }

        ctx.translate(cx, this.y + this.h);
        ctx.scale(this.faceDir * sx, sy);

        // === POOP SHAPE ===
        const baseColor = flashWhite ? '#fff' : this.color;
        const darkColor = flashWhite ? '#eee' : this.colorDark;
        const lightColor = flashWhite ? '#fff' : this.colorLight;

        // Bottom blob (widest)
        ctx.fillStyle = darkColor;
        ctx.beginPath();
        ctx.ellipse(0, -8, 16, 10, 0, 0, Math.PI * 2);
        ctx.fill();

        // Middle blob
        ctx.fillStyle = baseColor;
        ctx.beginPath();
        ctx.ellipse(-1, -20, 13, 9, -0.1, 0, Math.PI * 2);
        ctx.fill();

        // Top blob (smallest)
        ctx.fillStyle = lightColor;
        ctx.beginPath();
        ctx.ellipse(1, -32, 10, 8, 0.1, 0, Math.PI * 2);
        ctx.fill();

        // Tip (swirl top)
        ctx.fillStyle = lightColor;
        ctx.beginPath();
        ctx.ellipse(3, -42, 6, 5, 0.3, 0, Math.PI * 2);
        ctx.fill();

        // Pointy tip
        ctx.beginPath();
        ctx.moveTo(5, -47);
        ctx.quadraticCurveTo(8, -54, 4, -52);
        ctx.quadraticCurveTo(0, -50, 2, -46);
        ctx.fillStyle = baseColor;
        ctx.fill();

        // Eyes
        if (!flashWhite) {
            const eyeH = this.eyeBlink > 0 ? 1.5 : 5;
            const eyeY = -34 + (this.eyeBlink > 0 ? 1.5 : 0);
            ctx.fillStyle = '#fff';
            ctx.beginPath();
            ctx.ellipse(-5, eyeY, 3.5, eyeH / 2, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.beginPath();
            ctx.ellipse(5, eyeY, 3.5, eyeH / 2, 0, 0, Math.PI * 2);
            ctx.fill();

            // Pupils
            if (this.eyeBlink <= 0) {
                ctx.fillStyle = '#222';
                ctx.beginPath();
                ctx.arc(-4, -33, 1.8, 0, Math.PI * 2);
                ctx.fill();
                ctx.beginPath();
                ctx.arc(6, -33, 1.8, 0, Math.PI * 2);
                ctx.fill();
            }

            // Cheeky smile
            ctx.strokeStyle = '#fff';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(0, -28, 6, 0.2, Math.PI - 0.2);
            ctx.stroke();
        }

        // Gun arm
        ctx.fillStyle = flashWhite ? '#fff' : '#555';
        const gunY = -22;
        ctx.fillRect(12, gunY, 10, 4);
        // Gun barrel
        ctx.fillStyle = flashWhite ? '#eee' : '#333';
        ctx.fillRect(20, gunY - 1, 8, 6);

        ctx.restore();
    }
}

// ===== Helpers =====
function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.fill();
}

function spawnParticles(x, y, color, count, speed) {
    for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const sp = (0.5 + Math.random()) * speed * 80;
        particles.push({
            x, y,
            vx: Math.cos(angle) * sp,
            vy: Math.sin(angle) * sp - 50,
            life: 0.3 + Math.random() * 0.5,
            maxLife: 0.3 + Math.random() * 0.5,
            color,
            size: 2 + Math.random() * 3
        });
    }
}

// ===== Pickup System =====
let pickupTimer = 0;
function spawnPickup() {
    const plat = platforms[1 + Math.floor(Math.random() * (platforms.length - 1))];
    pickups.push({
        x: plat.x + plat.w / 2 - 8,
        y: plat.y - 20,
        w: 16, h: 16,
        type: Math.random() < 0.5 ? 'health' : 'rapid',
        life: 10,
        bobTimer: Math.random() * Math.PI * 2
    });
}

// ===== Players =====
const player1 = new Player(100, 400, '#8B5E3C', '#A0724F', '#5C3A1E', 1, {
    left: 'KeyA', right: 'KeyD', up: 'KeyW', down: 'KeyS', shoot: 'Space'
});

const player2 = new Player(750, 400, '#6B4226', '#8B6B4A', '#3E2010', -1, {
    left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown', shoot: 'Enter'
});

// ===== HUD Update =====
function updateHUD() {
    document.getElementById('hp1').style.width = player1.hp + '%';
    document.getElementById('hp2').style.width = player2.hp + '%';
    document.getElementById('score1').textContent = scores[0];
    document.getElementById('score2').textContent = scores[1];
}

// ===== Round End =====
function endRound(loser) {
    if (loser === player1) {
        scores[1]++;
        showOverlay('Caca 2 gagne !', 'Score : ' + scores[0] + ' - ' + scores[1], 'Revanche');
    } else {
        scores[0]++;
        showOverlay('Caca 1 gagne !', 'Score : ' + scores[0] + ' - ' + scores[1], 'Revanche');
    }
    // Big explosion
    spawnParticles(loser.x + loser.w / 2, loser.y + loser.h / 2, loser.color, 30, 4);
    spawnParticles(loser.x + loser.w / 2, loser.y + loser.h / 2, '#fff', 15, 3);
    shakeTimer = 0.5;
    shakeIntensity = 10;
    gameRunning = false;
}

// ===== Overlay =====
function showOverlay(title, text, btnText) {
    document.getElementById('overlayTitle').textContent = title;
    document.getElementById('overlayText').textContent = text;
    document.getElementById('overlayBtn').textContent = btnText;
    document.getElementById('overlay').classList.remove('hidden');
}

function startGame() {
    document.getElementById('overlay').classList.add('hidden');
    player1.reset();
    player2.reset();
    bullets = [];
    pickups = [];
    pickupTimer = 0;
    gameRunning = true;
    updateHUD();
}

// ===== Background Stars =====
const stars = [];
for (let i = 0; i < 80; i++) {
    stars.push({
        x: Math.random() * W,
        y: Math.random() * H,
        size: 0.5 + Math.random() * 1.5,
        twinkle: Math.random() * Math.PI * 2
    });
}

// ===== Main Loop =====
let lastTime = 0;

function gameLoop(timestamp) {
    const dt = Math.min((timestamp - lastTime) / 1000, 0.05);
    lastTime = timestamp;

    // Clear
    ctx.save();

    // Screen shake
    if (shakeTimer > 0) {
        shakeTimer -= dt;
        const sx = (Math.random() - 0.5) * shakeIntensity * 2;
        const sy = (Math.random() - 0.5) * shakeIntensity * 2;
        ctx.translate(sx, sy);
        shakeIntensity *= 0.95;
    }

    // Background - jaune pipi
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#F5E06B');
    grad.addColorStop(0.5, '#E8D44D');
    grad.addColorStop(1, '#D4B832');
    ctx.fillStyle = grad;
    ctx.fillRect(-10, -10, W + 20, H + 20);

    // Bubbles (instead of stars)
    for (const s of stars) {
        s.twinkle += dt * 2;
        const alpha = 0.15 + Math.sin(s.twinkle) * 0.1;
        ctx.strokeStyle = `rgba(180, 150, 20, ${alpha})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.size * 3, 0, Math.PI * 2);
        ctx.stroke();
    }

    // Platforms - toilet paper / brown theme
    for (const p of platforms) {
        if (p.y >= H - 20) {
            // Ground
            ctx.fillStyle = '#7A6033';
            ctx.fillRect(p.x, p.y, p.w, p.h);
            ctx.fillStyle = '#9B7D40';
            ctx.fillRect(p.x, p.y, p.w, 3);
        } else {
            // Floating platforms - toilet paper rolls
            ctx.fillStyle = '#F5F0E0';
            roundRectPath(p.x, p.y, p.w, p.h, 7);
            ctx.fill();
            // Top highlight
            ctx.fillStyle = '#FFF8EC';
            roundRectPath(p.x + 2, p.y, p.w - 4, 4, 4);
            ctx.fill();
            // Shadow under platform
            ctx.fillStyle = 'rgba(120, 90, 30, 0.08)';
            ctx.fillRect(p.x + 10, p.y + p.h, p.w - 20, 30);
        }
    }

    if (gameRunning) {
        // Update players
        player1.update(dt);
        player2.update(dt);

        // Update bullets
        for (let i = bullets.length - 1; i >= 0; i--) {
            const b = bullets[i];
            b.trail.push({ x: b.x, y: b.y });
            if (b.trail.length > 6) b.trail.shift();

            b.x += b.vx * dt;
            b.y += b.vy * dt;
            b.life -= dt;

            // Platform collision
            let hitPlatform = false;
            for (const p of platforms) {
                if (b.x > p.x && b.x < p.x + p.w && b.y > p.y && b.y < p.y + p.h) {
                    hitPlatform = true;
                    spawnParticles(b.x, b.y, '#aaa', 3, 1);
                    break;
                }
            }

            // Hit player
            const target = b.owner === player1 ? player2 : player1;
            if (b.x > target.x && b.x < target.x + target.w &&
                b.y > target.y && b.y < target.y + target.h) {
                const dead = target.takeDamage(12);
                if (dead) endRound(target);
                bullets.splice(i, 1);
                updateHUD();
                continue;
            }

            if (b.life <= 0 || b.x < -20 || b.x > W + 20 || b.y < -20 || b.y > H + 20 || hitPlatform) {
                bullets.splice(i, 1);
            }
        }

        // Pickups
        pickupTimer -= dt;
        if (pickupTimer <= 0 && pickups.length < 3) {
            spawnPickup();
            pickupTimer = 4 + Math.random() * 4;
        }

        for (let i = pickups.length - 1; i >= 0; i--) {
            const pk = pickups[i];
            pk.life -= dt;
            pk.bobTimer += dt * 3;

            // Check player collision
            for (const p of [player1, player2]) {
                if (p.x < pk.x + pk.w && p.x + p.w > pk.x &&
                    p.y < pk.y + pk.h && p.y + p.h > pk.y) {
                    if (pk.type === 'health') {
                        p.hp = Math.min(p.maxHp, p.hp + 25);
                        spawnParticles(pk.x + 8, pk.y + 8, '#4caf50', 8, 2);
                    } else {
                        p.shootCooldown = -1; // instant next shot
                        spawnParticles(pk.x + 8, pk.y + 8, '#ffeb3b', 8, 2);
                    }
                    pickups.splice(i, 1);
                    updateHUD();
                    break;
                }
            }

            if (pk.life <= 0) {
                pickups.splice(i, 1);
            }
        }
    }

    // Draw bullets
    for (const b of bullets) {
        // Trail
        for (let t = 0; t < b.trail.length; t++) {
            const alpha = (t / b.trail.length) * 0.4;
            const size = 2 + (t / b.trail.length) * 2;
            ctx.fillStyle = b.color;
            ctx.globalAlpha = alpha;
            ctx.beginPath();
            ctx.arc(b.trail[t].x, b.trail[t].y, size, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.globalAlpha = 1;

        // Bullet glow
        ctx.shadowColor = b.color;
        ctx.shadowBlur = 10;
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(b.x, b.y, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = b.color;
        ctx.beginPath();
        ctx.arc(b.x, b.y, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
    }

    // Draw pickups
    for (const pk of pickups) {
        const bob = Math.sin(pk.bobTimer) * 4;
        const py = pk.y + bob;
        const flicker = pk.life < 2 && Math.floor(pk.life * 8) % 2 === 0;
        if (!flicker) {
            ctx.save();
            ctx.translate(pk.x + pk.w / 2, py + pk.h / 2);

            if (pk.type === 'health') {
                // Green cross
                ctx.shadowColor = '#4caf50';
                ctx.shadowBlur = 12;
                ctx.fillStyle = '#4caf50';
                ctx.fillRect(-3, -8, 6, 16);
                ctx.fillRect(-8, -3, 16, 6);
            } else {
                // Yellow lightning
                ctx.shadowColor = '#ffeb3b';
                ctx.shadowBlur = 12;
                ctx.fillStyle = '#ffeb3b';
                ctx.beginPath();
                ctx.moveTo(2, -8);
                ctx.lineTo(-4, 1);
                ctx.lineTo(0, 1);
                ctx.lineTo(-2, 8);
                ctx.lineTo(4, -1);
                ctx.lineTo(0, -1);
                ctx.closePath();
                ctx.fill();
            }
            ctx.shadowBlur = 0;
            ctx.restore();
        }
    }

    // Draw players
    player1.draw();
    player2.draw();

    // Particles
    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 300 * dt;
        p.life -= dt;

        const alpha = p.life / p.maxLife;
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * alpha, 0, Math.PI * 2);
        ctx.fill();

        if (p.life <= 0) particles.splice(i, 1);
    }
    ctx.globalAlpha = 1;

    ctx.restore();
    requestAnimationFrame(gameLoop);
}

function roundRectPath(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
}

requestAnimationFrame(gameLoop);

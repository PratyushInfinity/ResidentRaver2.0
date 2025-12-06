const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

// --- CONFIG ---
const GRAVITY = 0.6;
const FLOOR_Y = 270;
const VIEWPORT_W = 640;
const VIEWPORT_H = 360;

// --- ASSETS ---
const COLORS = {
    wall: '#888', wallDark: '#777', carpet: '#b00',
    door: '#6f4e37', doorFrame: '#503525',
    playerHat: '#fdb', playerHatBrim: '#fb0', playerShirt: '#c33', playerPants: '#333', skin: '#fcc',
    survivorShirt: '#f88', survivorHair: '#ff0',
    zombieSkin: '#6b8',
    backpack: '#e67e22',
    furniture: '#421',
    platform: '#5a3a28', // New platform colors
    platformHighlight: '#7c533a'
};

// --- GAME STATE ---
let keys = {};
let frame = 0;
let score = 0;
let hp = 100;
let cameraX = 0;
let currentWeaponName = "PISTOL";

// WEAPONS: 0=Pistol, 1=MachineGun, 2=Shotgun
let player = { x: 200, y: 200, w: 24, h: 40, vx: 0, vy: 0, dir: 1, weapon: 0, shootTimer: 0 };
let bullets = [];
let entities = []; 
let furniture = []; 
let particles = [];
let platforms = []; // New Platforms Array

// Init Map
for(let i=0; i<15; i++) {
    // Generate Furniture
    furniture.push({x: 150 + i * 300, type: 'table'});
    furniture.push({x: 50 + i * 300, type: 'chair'});

    // Generate Platforms (staggered placement)
    if(i % 2 !== 0) {
        platforms.push({ x: 100 + i * 300, y: 190, w: 120, h: 10 });
    }
}
// Starter platform
platforms.push({ x: 300, y: 200, w: 100, h: 10 });

// --- INPUT ---
window.addEventListener('keydown', e => keys[e.code] = true);
window.addEventListener('keyup', e => keys[e.code] = false);

// --- LOGIC ---

function update() {
    frame++;

    // 1. PLAYER MOVEMENT
    if (keys['ArrowLeft']) { player.vx = -4; player.dir = -1; }
    else if (keys['ArrowRight']) { player.vx = 4; player.dir = 1; }
    else { player.vx *= 0.8; }

    // Physics Application
    player.vy += GRAVITY;
    player.x += player.vx;
    player.y += player.vy;

    // --- COLLISION CHECKS (Floor + Platforms) ---
    let onGround = false;

    // A. Floor
    if (player.y + player.h > FLOOR_Y) {
        player.y = FLOOR_Y - player.h;
        player.vy = 0;
        onGround = true;
    }

    // B. Platforms
    platforms.forEach(p => {
        // Horizontal Intersection
        if (player.x + player.w > p.x && player.x < p.x + p.w) {
            // Vertical Landing (Feet near top, falling down)
            if (player.y + player.h >= p.y && player.y + player.h <= p.y + p.h + 15 && player.vy >= 0) {
                player.y = p.y - player.h;
                player.vy = 0;
                onGround = true;
            }
        }
    });

    // Jump (Modified to check onGround)
    if (keys['ArrowUp'] && onGround) {
        player.vy = -10;
    }

    // 2. SHOOTING LOGIC (Weapon Dependent)
    if (player.shootTimer > 0) player.shootTimer--;

    if (keys['KeyZ'] && player.shootTimer <= 0) {
        let bx = player.x + (player.dir > 0 ? player.w : 0);
        let by = player.y + 20;
        let bSpeed = player.dir * 12;

        if(player.weapon === 0) { // PISTOL
            bullets.push({ x: bx, y: by, vx: bSpeed, vy: 0, life: 60 });
            player.shootTimer = 20; 
        } 
        else if(player.weapon === 1) { // MACHINE GUN
            bullets.push({ x: bx, y: by + (Math.random()*6-3), vx: bSpeed, vy: (Math.random()-0.5), life: 50 });
            player.shootTimer = 5; // Very fast
        } 
        else if(player.weapon === 2) { // SHOTGUN
            for(let k=0; k<3; k++) {
                bullets.push({ x: bx, y: by, vx: bSpeed, vy: (Math.random()*4 - 2), life: 40 });
            }
            player.shootTimer = 45; // Slow
        }
    }

    // Camera
    cameraX = player.x - VIEWPORT_W / 2;
    if(cameraX < 0) cameraX = 0;

    // 3. BULLETS
    bullets.forEach((b, i) => {
        b.x += b.vx;
        b.y += b.vy;
        b.life--;
        if(b.life <= 0) bullets.splice(i, 1);
    });

    // 4. SPAWNING
    if(frame % 120 === 0) { // Spawn Zombie
        let zX = cameraX + VIEWPORT_W + 50;
        entities.push({ type: 'zombie', x: zX, y: 0, w: 24, h: 40, vx: -1 + Math.random() * -2, vy: 0, hp: 3 });
    }
    if(frame % 400 === 0) { // Spawn Survivor
        let sX = cameraX + VIEWPORT_W + 100;
        entities.push({ type: 'survivor', x: sX, y: 0, w: 20, h: 38, vx: 0, vy: 0, rescued: false });
    }

    // 5. ENTITY LOOP
    entities.forEach((e, i) => {
        e.vy += GRAVITY;
        e.x += e.vx;
        e.y += e.vy;

        // Floor Collision
        if (e.y + e.h > FLOOR_Y) {
            e.y = FLOOR_Y - e.h;
            e.vy = -e.vy * 0.3; // Slight bounce
            if(Math.abs(e.vy) < 1) e.vy = 0;
            
            // Friction for backpacks
            if(e.type === 'backpack') e.vx *= 0.9;
        }

        // --- ZOMBIE LOGIC ---
        if(e.type === 'zombie') {
            if(player.x > e.x) e.vx = 1.5; else e.vx = -1.5;
            
            // Hit by bullet
            bullets.forEach((b, bi) => {
                if(rectIntersect(b.x, b.y, 4, 4, e.x, e.y, e.w, e.h)) {
                    e.hp--;
                    bullets.splice(bi, 1);
                    spawnParticles(e.x, e.y, '#c00', 3);
                    if(e.hp <= 0) {
                        spawnParticles(e.x, e.y, '#6b8', 10);
                        entities.splice(i, 1);
                    }
                }
            });
        }

        // --- SURVIVOR LOGIC ---
        if(e.type === 'survivor' && !e.rescued) {
            // Idle movement
            if(Math.random() < 0.05) e.vx = (Math.random() - 0.5) * 2;
            
            // Player Interaction
            if(rectIntersect(player.x, player.y, player.w, player.h, e.x, e.y, e.w, e.h)) {
                e.rescued = true;
                e.vx = 0; // Stop moving
                
                // SPAWN BACKPACK
                entities.push({
                    type: 'backpack',
                    x: e.x,
                    y: e.y - 10,
                    w: 16, h: 16,
                    vx: (Math.random() > 0.5 ? 4 : -4), // Throw left or right
                    vy: -10, // Throw UP
                    weaponID: Math.floor(Math.random() * 2) + 1 // 1=MG, 2=SG
                });
            }
        }

        // --- BACKPACK LOGIC ---
        if(e.type === 'backpack') {
            if(rectIntersect(player.x, player.y, player.w, player.h, e.x, e.y, e.w, e.h)) {
                // EQUIP WEAPON
                player.weapon = e.weaponID;
                currentWeaponName = (player.weapon === 1) ? "MACHINE GUN" : "SHOTGUN";
                score++;
                spawnParticles(e.x, e.y, '#fb0', 10); // Sparkles
                entities.splice(i, 1); // Remove backpack
            }
        }
    });

    // 6. PARTICLES
    particles.forEach((p, i) => {
        p.x += p.vx; p.y += p.vy; p.life--;
        if(p.life<=0) particles.splice(i, 1);
    });
}

function spawnParticles(x, y, color, count) {
    for(let i=0; i<count; i++) {
        particles.push({
            x: x, y: y,
            vx: (Math.random()-0.5)*5,
            vy: (Math.random()-0.5)*5,
            color: color,
            life: 20
        });
    }
}

function rectIntersect(x1, y1, w1, h1, x2, y2, w2, h2) {
    return x2 < x1 + w1 && x2 + w2 > x1 && y2 < y1 + h1 && y2 + h2 > y1;
}

// --- DRAW ---
function draw() {
    ctx.fillStyle = '#111';
    ctx.fillRect(0, 0, VIEWPORT_W, VIEWPORT_H);
    ctx.save();
    ctx.translate(-cameraX, 0);

    // Background
    ctx.fillStyle = COLORS.wall;
    ctx.fillRect(cameraX, 0, VIEWPORT_W, FLOOR_Y);
    ctx.fillStyle = COLORS.wallDark;
    for(let y=0; y<FLOOR_Y; y+=20) ctx.fillRect(cameraX, y, VIEWPORT_W, 2);

    // Doors
    let startDoor = Math.floor(cameraX / 200) * 200;
    for(let x = startDoor; x < cameraX + VIEWPORT_W; x += 200) {
        ctx.fillStyle = COLORS.doorFrame; ctx.fillRect(x + 50, 110, 80, 160);
        ctx.fillStyle = COLORS.door; ctx.fillRect(x + 55, 115, 70, 155);
        ctx.fillStyle = '#ccc'; ctx.fillRect(x + 115, 190, 6, 6);
    }

    // Furniture
    furniture.forEach(f => {
        ctx.fillStyle = COLORS.furniture;
        if(f.type === 'table') {
            ctx.fillRect(f.x, FLOOR_Y-30, 60, 5);
            ctx.fillRect(f.x+5, FLOOR_Y-30, 5, 30);
            ctx.fillRect(f.x+50, FLOOR_Y-30, 5, 30);
        } else {
            ctx.fillRect(f.x, FLOOR_Y-20, 20, 5);
            ctx.fillRect(f.x, FLOOR_Y-40, 5, 40);
            ctx.fillRect(f.x+15, FLOOR_Y-20, 5, 20);
        }
    });

    // Platforms (New Drawing Logic)
    platforms.forEach(p => {
        ctx.fillStyle = COLORS.platform;
        ctx.fillRect(p.x, p.y, p.w, p.h);
        ctx.fillStyle = COLORS.platformHighlight;
        ctx.fillRect(p.x, p.y, p.w, 3);
        // Shadow/Side
        ctx.fillStyle = '#3a2518';
        ctx.fillRect(p.x + 2, p.y + p.h, p.w - 4, 3);
    });

    // Floor
    ctx.fillStyle = COLORS.carpet; ctx.fillRect(cameraX, FLOOR_Y, VIEWPORT_W, 20);
    ctx.fillStyle = '#444'; ctx.fillRect(cameraX, FLOOR_Y+20, VIEWPORT_W, VIEWPORT_H-(FLOOR_Y+20));

    // Entities
    entities.forEach(e => {
        if(e.type === 'survivor') {
            ctx.fillStyle = e.rescued ? '#555' : COLORS.skin; // Turn gray if rescued
            if(!e.rescued) {
                ctx.fillRect(e.x+4, e.y+20, 4, 18); ctx.fillRect(e.x+12, e.y+20, 4, 18);
                ctx.fillStyle = COLORS.survivorShirt; ctx.fillRect(e.x, e.y+10, e.w, 15);
                ctx.fillStyle = COLORS.survivorHair; ctx.fillRect(e.x-2, e.y, e.w+4, 12);
            } else {
                // Dimmed 'Rescued' look
                ctx.fillStyle = '#555'; ctx.fillRect(e.x, e.y+10, e.w, 30);
            }
        } 
        else if (e.type === 'zombie') {
            ctx.fillStyle = COLORS.zombieSkin; ctx.fillRect(e.x, e.y, e.w, e.h);
            ctx.fillStyle = 'red'; ctx.fillRect(e.x+(e.vx>0?14:2), e.y+10, 4, 4);
        }
        else if (e.type === 'backpack') {
            ctx.fillStyle = COLORS.backpack;
            ctx.fillRect(e.x, e.y, e.w, e.h);
            // Straps
            ctx.fillStyle = '#fa0';
            ctx.fillRect(e.x+4, e.y+4, 8, 8);
        }
    });

    // Player
    ctx.fillStyle = COLORS.playerPants; ctx.fillRect(player.x+4, player.y+25, 6, 15); ctx.fillRect(player.x+14, player.y+25, 6, 15);
    ctx.fillStyle = COLORS.playerShirt; ctx.fillRect(player.x, player.y+10, player.w, 18);
    ctx.fillStyle = COLORS.skin; ctx.fillRect(player.x+4, player.y+2, 16, 14);
    ctx.fillStyle = COLORS.playerHatBrim; ctx.fillRect(player.x-2, player.y, player.w+4, 6);
    
    // Gun
    ctx.fillStyle = '#444';
    if(player.weapon === 1) ctx.fillStyle = '#aaa'; // Silver for MG
    if(player.weapon === 2) ctx.fillStyle = '#555'; // Dark for Shotgun
    if(player.dir === 1) ctx.fillRect(player.x+10, player.y+18, 25, 6);
    else ctx.fillRect(player.x-12, player.y+18, 25, 6);

    // Particles
    particles.forEach(p => {
        ctx.fillStyle = p.color; ctx.fillRect(p.x, p.y, 3, 3);
    });

    // Bullets
    ctx.fillStyle = '#fff';
    bullets.forEach(b => ctx.fillRect(b.x, b.y, 6, 4));

    ctx.restore();

    // UI
    ctx.fillStyle = '#d00'; ctx.beginPath(); ctx.arc(30, 30, 10, 0, Math.PI*2); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = "bold 16px Courier New"; ctx.fillText("♥", 23, 35);
    ctx.fillStyle = '#400'; ctx.fillRect(50, 20, 150, 20);
    ctx.fillStyle = '#e22'; ctx.fillRect(50, 20, 150 * (hp/100), 20);
    
    ctx.fillStyle = '#fff'; ctx.font = "bold 20px Courier New";
    ctx.fillText("SAVES: " + score.toString().padStart(3, '0'), 20, 70);
    
    // Weapon UI
    ctx.textAlign = "right";
    ctx.fillText(currentWeaponName, 620, 30);
    ctx.textAlign = "left";

    requestAnimationFrame(update);
    requestAnimationFrame(draw);
}

update();
draw();
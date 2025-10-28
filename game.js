const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const scoreElement = document.getElementById('score');
const highScoreElement = document.getElementById('highScore');
const finalScoreElement = document.getElementById('finalScore');
const gameOverScreen = document.getElementById('gameOver');
const restartBtn = document.getElementById('restartBtn');

canvas.width = 500;
canvas.height = 600;

const COLORS = ['#FF6B6B', '#4ECDC4', '#45B7D1', '#FFA07A', '#98D8C8', '#F7DC6F'];
const BLOCK_SIZE = 40;
const PLATFORM_HEIGHT = 60;
const PLATFORM_SPEED = 2;
const INITIAL_FALL_SPEED = 2;
const GAME_TOP_LIMIT = 100;

let gameState = {
    score: 0,
    highScore: localStorage.getItem('highScore') || 0,
    isGameOver: false,
    platformBlocks: [],
    fallingBlock: null,
    stackedBlocks: [],
    platformOffset: 0,
    fallSpeed: INITIAL_FALL_SPEED,
    gameStarted: true,
    particles: [],
    combo: 0,
    comboTimer: 0,
    shake: 0,
    flashEffect: 0
};

class Particle {
    constructor(x, y, color) {
        this.x = x;
        this.y = y;
        this.vx = (Math.random() - 0.5) * 6;
        this.vy = (Math.random() - 0.5) * 6 - 2;
        this.color = color;
        this.life = 1;
        this.size = Math.random() * 6 + 3;
    }
    
    update() {
        this.x += this.vx;
        this.y += this.vy;
        this.vy += 0.2;
        this.life -= 0.02;
        return this.life > 0;
    }
    
    draw() {
        ctx.save();
        ctx.globalAlpha = this.life;
        ctx.fillStyle = this.color;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }
}

class Block {
    constructor(x, y, color, width = BLOCK_SIZE, height = BLOCK_SIZE) {
        this.x = x;
        this.y = y;
        this.color = color;
        this.width = width;
        this.height = height;
        this.wobble = 0;
        this.wobbleSpeed = 0;
        this.scale = 1;
        this.rotation = 0;
    }
    
    draw() {
        ctx.save();
        
        const centerX = this.x + this.width / 2;
        const centerY = this.y + this.height / 2;
        
        ctx.translate(centerX, centerY);
        ctx.rotate(this.rotation);
        ctx.scale(this.scale, this.scale);
        
        const gradient = ctx.createLinearGradient(-this.width/2, -this.height/2, this.width/2, this.height/2);
        gradient.addColorStop(0, this.color);
        gradient.addColorStop(1, shadeColor(this.color, -20));
        ctx.fillStyle = gradient;
        
        ctx.fillRect(-this.width/2, -this.height/2 + this.wobble, this.width, this.height);
        
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.3)';
        ctx.lineWidth = 2;
        ctx.strokeRect(-this.width/2, -this.height/2 + this.wobble, this.width, this.height);
        
        ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
        ctx.fillRect(-this.width/2 + 5, -this.height/2 + 5 + this.wobble, this.width - 10, this.height / 3);
        
        ctx.restore();
        
        if (this.wobble !== 0) {
            this.wobble *= 0.8;
            if (Math.abs(this.wobble) < 0.1) this.wobble = 0;
        }
    }
}

function shadeColor(color, percent) {
    const num = parseInt(color.replace("#",""), 16);
    const amt = Math.round(2.55 * percent);
    const R = (num >> 16) + amt;
    const G = (num >> 8 & 0x00FF) + amt;
    const B = (num & 0x0000FF) + amt;
    return "#" + (0x1000000 + (R<255?R<1?0:R:255)*0x10000 +
        (G<255?G<1?0:G:255)*0x100 + (B<255?B<1?0:B:255))
        .toString(16).slice(1);
}

function initializePlatform() {
    gameState.platformBlocks = [];
    const numBlocks = Math.floor(canvas.width / BLOCK_SIZE) + 2;
    for (let i = 0; i < numBlocks; i++) {
        const color = COLORS[Math.floor(Math.random() * COLORS.length)];
        const block = new Block(i * BLOCK_SIZE, canvas.height - PLATFORM_HEIGHT, color, BLOCK_SIZE, PLATFORM_HEIGHT);
        gameState.platformBlocks.push(block);
    }
}

function createFallingBlock() {
    const color = COLORS[Math.floor(Math.random() * COLORS.length)];
    const x = Math.random() * (canvas.width - BLOCK_SIZE);
    gameState.fallingBlock = new Block(x, 0, color);
    gameState.fallingBlock.scale = 0.8;
}

function createParticles(x, y, color, count = 15) {
    for (let i = 0; i < count; i++) {
        gameState.particles.push(new Particle(x, y, color));
    }
}

function updatePlatform() {
    gameState.platformOffset += PLATFORM_SPEED;
    
    gameState.platformBlocks.forEach(block => {
        block.x -= PLATFORM_SPEED;
    });
    
    if (gameState.platformBlocks[0].x + BLOCK_SIZE < 0) {
        gameState.platformBlocks.shift();
        const lastBlock = gameState.platformBlocks[gameState.platformBlocks.length - 1];
        const color = COLORS[Math.floor(Math.random() * COLORS.length)];
        const newBlock = new Block(
            lastBlock.x + BLOCK_SIZE,
            canvas.height - PLATFORM_HEIGHT,
            color,
            BLOCK_SIZE,
            PLATFORM_HEIGHT
        );
        gameState.platformBlocks.push(newBlock);
    }
}

function updateFallingBlock() {
    if (gameState.fallingBlock) {
        gameState.fallingBlock.y += gameState.fallSpeed;
        
        if (gameState.fallingBlock.scale < 1) {
            gameState.fallingBlock.scale += 0.02;
        }
        
        if (gameState.fallingBlock.y + BLOCK_SIZE >= canvas.height - PLATFORM_HEIGHT) {
            landBlock();
        }
    }
}

function landBlock() {
    const fallingBlock = gameState.fallingBlock;
    const landingX = fallingBlock.x + BLOCK_SIZE / 2;
    
    let highestStackY = canvas.height - PLATFORM_HEIGHT;
    for (let block of gameState.stackedBlocks) {
        if (landingX >= block.x && landingX < block.x + BLOCK_SIZE) {
            if (block.y < highestStackY) {
                highestStackY = block.y;
            }
        }
    }
    
    fallingBlock.y = highestStackY - BLOCK_SIZE;
    fallingBlock.scale = 1;
    
    let matchedPlatformBlock = null;
    for (let block of gameState.platformBlocks) {
        if (landingX >= block.x && landingX < block.x + BLOCK_SIZE) {
            if (block.color === fallingBlock.color) {
                matchedPlatformBlock = block;
            }
            break;
        }
    }
    
    let matchedStackBlock = null;
    for (let block of gameState.stackedBlocks) {
        if (landingX >= block.x && landingX < block.x + BLOCK_SIZE && block.y === highestStackY) {
            if (block.color === fallingBlock.color) {
                matchedStackBlock = block;
            }
            break;
        }
    }
    
    if (matchedStackBlock) {
        gameState.combo++;
        gameState.comboTimer = 120;
        playMatchSound(gameState.combo);
        
        createParticles(
            matchedStackBlock.x + BLOCK_SIZE / 2,
            matchedStackBlock.y + BLOCK_SIZE / 2,
            fallingBlock.color,
            20
        );
        
        gameState.stackedBlocks = gameState.stackedBlocks.filter(b => b !== matchedStackBlock);
        const points = 10 * gameState.combo;
        gameState.score += points;
        showFloatingText(matchedStackBlock.x + BLOCK_SIZE / 2, matchedStackBlock.y, `+${points}`, fallingBlock.color);
        updateScore();
        gameState.flashEffect = 0.3;
    } else if (matchedPlatformBlock) {
        gameState.combo++;
        gameState.comboTimer = 120;
        playMatchSound(gameState.combo);
        
        createParticles(
            matchedPlatformBlock.x + BLOCK_SIZE / 2,
            canvas.height - PLATFORM_HEIGHT / 2,
            fallingBlock.color,
            20
        );
        
        const newColor = COLORS[Math.floor(Math.random() * COLORS.length)];
        matchedPlatformBlock.color = newColor;
        matchedPlatformBlock.wobble = -5;
        
        const points = 10 * gameState.combo;
        gameState.score += points;
        showFloatingText(fallingBlock.x + BLOCK_SIZE / 2, fallingBlock.y, `+${points}`, fallingBlock.color);
        updateScore();
        gameState.flashEffect = 0.3;
    } else {
        playMismatchSound();
        fallingBlock.wobble = 5;
        gameState.stackedBlocks.push(fallingBlock);
        gameState.combo = 0;
        gameState.shake = 5;
        
        if (fallingBlock.y <= GAME_TOP_LIMIT) {
            endGame();
            return;
        }
    }
    
    gameState.fallSpeed = INITIAL_FALL_SPEED + (gameState.score / 100);
    
    createFallingBlock();
}

let floatingTexts = [];

function showFloatingText(x, y, text, color) {
    floatingTexts.push({
        x: x,
        y: y,
        text: text,
        color: color,
        life: 1,
        vy: -2
    });
}

function updateFloatingTexts() {
    floatingTexts = floatingTexts.filter(ft => {
        ft.y += ft.vy;
        ft.life -= 0.02;
        return ft.life > 0;
    });
}

function drawFloatingTexts() {
    floatingTexts.forEach(ft => {
        ctx.save();
        ctx.globalAlpha = ft.life;
        ctx.fillStyle = ft.color;
        ctx.font = 'bold 20px Arial';
        ctx.textAlign = 'center';
        ctx.strokeStyle = 'white';
        ctx.lineWidth = 3;
        ctx.strokeText(ft.text, ft.x, ft.y);
        ctx.fillText(ft.text, ft.x, ft.y);
        ctx.restore();
    });
}

function updateScore() {
    scoreElement.textContent = gameState.score;
    
    if (gameState.score > gameState.highScore) {
        gameState.highScore = gameState.score;
        localStorage.setItem('highScore', gameState.highScore);
        highScoreElement.textContent = gameState.highScore;
    }
}

function endGame() {
    gameState.isGameOver = true;
    playGameOverSound();
    finalScoreElement.textContent = gameState.score;
    gameOverScreen.classList.remove('hidden');
}

function drawGame() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    ctx.save();
    if (gameState.shake > 0) {
        const shakeX = (Math.random() - 0.5) * gameState.shake;
        const shakeY = (Math.random() - 0.5) * gameState.shake;
        ctx.translate(shakeX, shakeY);
        gameState.shake *= 0.9;
        if (gameState.shake < 0.1) gameState.shake = 0;
    }
    
    const gradient = ctx.createLinearGradient(0, 0, 0, canvas.height);
    gradient.addColorStop(0, '#667eea');
    gradient.addColorStop(0.5, '#a8b5ff');
    gradient.addColorStop(1, '#e0e7ff');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    if (gameState.flashEffect > 0) {
        ctx.fillStyle = `rgba(255, 255, 255, ${gameState.flashEffect})`;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        gameState.flashEffect -= 0.05;
    }
    
    const highestStack = Math.min(...gameState.stackedBlocks.map(b => b.y), canvas.height);
    const dangerLevel = (canvas.height - highestStack) / (canvas.height - GAME_TOP_LIMIT);
    
    if (dangerLevel > 0.6) {
        ctx.fillStyle = `rgba(255, 107, 107, ${(dangerLevel - 0.6) * 0.3})`;
        ctx.fillRect(0, 0, canvas.width, GAME_TOP_LIMIT + 50);
    }
    
    ctx.strokeStyle = dangerLevel > 0.7 ? '#ff3333' : '#ff6b6b';
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 5]);
    ctx.shadowColor = dangerLevel > 0.7 ? '#ff3333' : 'rgba(0,0,0,0)';
    ctx.shadowBlur = dangerLevel > 0.7 ? 10 : 0;
    ctx.beginPath();
    ctx.moveTo(0, GAME_TOP_LIMIT);
    ctx.lineTo(canvas.width, GAME_TOP_LIMIT);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.shadowBlur = 0;
    
    gameState.platformBlocks.forEach(block => block.draw());
    
    gameState.stackedBlocks.forEach(block => {
        block.x -= PLATFORM_SPEED;
        block.draw();
    });
    
    gameState.stackedBlocks = gameState.stackedBlocks.filter(block => block.x + BLOCK_SIZE > 0);
    
    if (gameState.fallingBlock) {
        gameState.fallingBlock.draw();
        
        ctx.save();
        ctx.globalAlpha = 0.3;
        ctx.fillStyle = gameState.fallingBlock.color;
        ctx.fillRect(
            gameState.fallingBlock.x,
            canvas.height - PLATFORM_HEIGHT,
            BLOCK_SIZE,
            PLATFORM_HEIGHT
        );
        ctx.restore();
    }
    
    gameState.particles = gameState.particles.filter(p => {
        p.update();
        p.draw();
        return p.life > 0;
    });
    
    drawFloatingTexts();
    updateFloatingTexts();
    
    if (gameState.combo > 1 && gameState.comboTimer > 0) {
        gameState.comboTimer--;
        if (gameState.comboTimer === 0) {
            gameState.combo = 0;
        }
        
        const comboY = 50;
        const comboScale = 1 + Math.sin(Date.now() / 100) * 0.1;
        
        ctx.save();
        ctx.translate(canvas.width / 2, comboY);
        ctx.scale(comboScale, comboScale);
        
        ctx.font = 'bold 30px Arial';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#FFD700';
        ctx.strokeStyle = '#FF6B00';
        ctx.lineWidth = 4;
        ctx.strokeText(`${gameState.combo}x COMBO!`, 0, 0);
        ctx.fillText(`${gameState.combo}x COMBO!`, 0, 0);
        
        ctx.restore();
    }
    
    ctx.restore();
}

function gameLoop() {
    if (!gameState.isGameOver) {
        updatePlatform();
        updateFallingBlock();
        drawGame();
        requestAnimationFrame(gameLoop);
    }
}

function dropBlock() {
    if (!gameState.isGameOver && gameState.fallingBlock && gameState.fallingBlock.y < canvas.height - PLATFORM_HEIGHT - BLOCK_SIZE) {
        gameState.fallingBlock.y = canvas.height - PLATFORM_HEIGHT - BLOCK_SIZE;
        landBlock();
    }
}

canvas.addEventListener('click', dropBlock);
canvas.addEventListener('touchstart', (e) => {
    e.preventDefault();
    dropBlock();
});

restartBtn.addEventListener('click', () => {
    gameOverScreen.classList.add('hidden');
    resetGame();
});

function resetGame() {
    gameState = {
        score: 0,
        highScore: localStorage.getItem('highScore') || 0,
        isGameOver: false,
        platformBlocks: [],
        fallingBlock: null,
        stackedBlocks: [],
        platformOffset: 0,
        fallSpeed: INITIAL_FALL_SPEED,
        gameStarted: true,
        particles: [],
        combo: 0,
        comboTimer: 0,
        shake: 0,
        flashEffect: 0
    };
    
    floatingTexts = [];
    scoreElement.textContent = '0';
    highScoreElement.textContent = gameState.highScore;
    
    initializePlatform();
    createFallingBlock();
    gameLoop();
}

const audioContext = new (window.AudioContext || window.webkitAudioContext)();

function playMatchSound(combo = 1) {
    const oscillator = audioContext.createOscillator();
    const gainNode = audioContext.createGain();
    
    oscillator.connect(gainNode);
    gainNode.connect(audioContext.destination);
    
    const baseFreq = 523.25;
    oscillator.frequency.value = baseFreq * (1 + combo * 0.1);
    oscillator.type = 'sine';
    
    gainNode.gain.setValueAtTime(0.3, audioContext.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.2);
    
    oscillator.start(audioContext.currentTime);
    oscillator.stop(audioContext.currentTime + 0.2);
    
    if (combo > 1) {
        const osc2 = audioContext.createOscillator();
        const gain2 = audioContext.createGain();
        osc2.connect(gain2);
        gain2.connect(audioContext.destination);
        osc2.frequency.value = baseFreq * 2;
        osc2.type = 'sine';
        gain2.gain.setValueAtTime(0.15, audioContext.currentTime);
        gain2.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.15);
        osc2.start(audioContext.currentTime);
        osc2.stop(audioContext.currentTime + 0.15);
    }
}

function playMismatchSound() {
    const oscillator = audioContext.createOscillator();
    const gainNode = audioContext.createGain();
    
    oscillator.connect(gainNode);
    gainNode.connect(audioContext.destination);
    
    oscillator.frequency.value = 200;
    oscillator.type = 'sawtooth';
    
    gainNode.gain.setValueAtTime(0.2, audioContext.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.15);
    
    oscillator.start(audioContext.currentTime);
    oscillator.stop(audioContext.currentTime + 0.15);
}

function playGameOverSound() {
    const oscillator = audioContext.createOscillator();
    const gainNode = audioContext.createGain();
    
    oscillator.connect(gainNode);
    gainNode.connect(audioContext.destination);
    
    oscillator.type = 'triangle';
    
    oscillator.frequency.setValueAtTime(400, audioContext.currentTime);
    oscillator.frequency.exponentialRampToValueAtTime(100, audioContext.currentTime + 0.5);
    
    gainNode.gain.setValueAtTime(0.3, audioContext.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.5);
    
    oscillator.start(audioContext.currentTime);
    oscillator.stop(audioContext.currentTime + 0.5);
}

highScoreElement.textContent = gameState.highScore;
initializePlatform();
createFallingBlock();
gameLoop();

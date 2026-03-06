/* ============================================
   FAMILY FEUD - PRESENTATION LOGIC
   With LED background animation
   ============================================ */

const game = new FamilyFeudGame();
const sound = new SoundManager();

// DOM Elements
const titleScreen = document.getElementById('title-screen');
const gameScreen = document.getElementById('game-screen');
const scoresScreen = document.getElementById('scores-screen');

const questionDisplay = document.getElementById('question-display');
const answerBoard = document.getElementById('answer-board');
const strikesContainer = document.getElementById('strikes-container');
const roundPointsValue = document.getElementById('round-points-value');
const team1Name = document.getElementById('team1-name');
const team2Name = document.getElementById('team2-name');
const team1Score = document.getElementById('team1-score');
const team2Score = document.getElementById('team2-score');
const goldenArch = document.getElementById('golden-arch');

// Score Screen Elements
const displayScoreTeam1Name = document.getElementById('display-score-team1-name');
const displayScoreTeam1Value = document.getElementById('display-score-team1-value');
const displayScoreTeam2Name = document.getElementById('display-score-team2-name');
const displayScoreTeam2Value = document.getElementById('display-score-team2-value');

let previousState = null;
let strikeTimeout = null;

// ============================================
// LED BACKGROUND ANIMATION
// ============================================

function initLEDBackground() {
    const canvas = document.getElementById('led-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    function resize() {
        canvas.width = window.innerWidth;
        canvas.height = window.innerHeight;
    }
    resize();
    window.addEventListener('resize', resize);

    const dotSpacing = 20;
    const dotRadius = 2.5;
    let time = 0;

    function drawLEDs() {
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        // Dark background
        ctx.fillStyle = '#050510';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        const cols = Math.ceil(canvas.width / dotSpacing) + 1;
        const rows = Math.ceil(canvas.height / dotSpacing) + 1;
        const cx = canvas.width / 2;
        const cy = canvas.height / 2;
        const maxDist = Math.sqrt(cx * cx + cy * cy);

        for (let row = 0; row < rows; row++) {
            for (let col = 0; col < cols; col++) {
                const x = col * dotSpacing;
                const y = row * dotSpacing;

                // Distance from center
                const dx = x - cx;
                const dy = y - cy;
                const dist = Math.sqrt(dx * dx + dy * dy);
                const normDist = dist / maxDist;

                // Animated wave
                const wave = Math.sin(dist * 0.02 - time * 0.8) * 0.5 + 0.5;
                const wave2 = Math.sin(dist * 0.015 + time * 0.5 + Math.atan2(dy, dx) * 2) * 0.5 + 0.5;

                // Color mixing: red/magenta near edges, blue/purple in middle sections
                const edgeFactor = Math.pow(normDist, 0.8);

                let r, g, b, alpha;

                if (edgeFactor > 0.4) {
                    // Red/magenta outer area
                    r = Math.floor(120 + 100 * wave * edgeFactor);
                    g = Math.floor(10 + 20 * wave2);
                    b = Math.floor(40 + 60 * wave);
                    alpha = 0.25 + 0.45 * wave * edgeFactor;
                } else {
                    // Blue/purple inner area  
                    r = Math.floor(20 + 40 * wave2);
                    g = Math.floor(30 + 50 * wave);
                    b = Math.floor(120 + 100 * wave);
                    alpha = 0.15 + 0.3 * wave * (1 - edgeFactor);
                }

                // Random twinkle
                const twinkle = Math.sin(time * 3 + col * 7.3 + row * 11.7) > 0.92 ? 1.5 : 1;
                alpha *= twinkle;

                ctx.beginPath();
                ctx.arc(x, y, dotRadius * (0.8 + 0.4 * wave), 0, Math.PI * 2);
                ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha})`;
                ctx.fill();

                // Glow effect for brighter dots
                if (alpha > 0.4) {
                    ctx.beginPath();
                    ctx.arc(x, y, dotRadius * 2.5, 0, Math.PI * 2);
                    ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha * 0.15})`;
                    ctx.fill();
                }
            }
        }

        time += 0.016;
        requestAnimationFrame(drawLEDs);
    }

    drawLEDs();
}

initLEDBackground();

// ============================================
// RENDER GAME STATE
// ============================================

function render() {
    const state = game.state;

    // Screen switching
    if (state.screen === 'title') {
        titleScreen.style.display = 'flex';
        gameScreen.style.display = 'none';
        scoresScreen.style.display = 'none';
        goldenArch.style.display = 'none';
    } else if (state.screen === 'scores') {
        titleScreen.style.display = 'none';
        gameScreen.style.display = 'none';
        scoresScreen.style.display = 'flex';
        goldenArch.style.display = 'none';
    } else {
        titleScreen.style.display = 'none';
        gameScreen.style.display = 'flex';
        scoresScreen.style.display = 'none';
        goldenArch.style.display = 'block';
    }

    // Current round
    const round = game.getCurrentRound();
    if (!round) return;

    // Question
    questionDisplay.textContent = round.question || '...';

    // Build answer panels
    const answersCount = round.answersCount || 8;
    const displayAnswers = round.answers.slice(0, answersCount);

    answerBoard.innerHTML = '';

    for (let i = 0; i < answersCount; i++) {
        const answer = displayAnswers[i] || { text: '', points: 0, revealed: false };
        const panel = document.createElement('div');
        panel.className = `answer-panel ${answer.revealed ? 'revealed' : 'hidden'}`;

        const displayNum = i + 1;

        if (answer.revealed) {
            panel.innerHTML = `
        <span class="answer-number">${displayNum}</span>
        <span class="answer-text">${answer.text || '...'}</span>
        <span class="answer-points">${answer.points || 0}</span>
      `;
        } else {
            panel.innerHTML = `
        <span class="answer-number">${displayNum}</span>
      `;
        }

        answerBoard.appendChild(panel);
    }

    // Detect newly revealed answers for sound
    if (previousState) {
        const prevRound = previousState.rounds[previousState.currentRound];
        if (prevRound) {
            for (let i = 0; i < answersCount; i++) {
                const prev = prevRound.answers[i];
                const curr = displayAnswers[i];
                if (prev && curr && !prev.revealed && curr.revealed) {
                    sound.playCorrect();
                    break;
                }
            }
        }
    }

    // Strikes
    if (state.showStrikes && state.strikes > 0) {
        const prevStrikes = previousState ? previousState.strikes : 0;
        const prevShowStrikes = previousState ? previousState.showStrikes : false;
        if (state.strikes !== prevStrikes || state.showStrikes !== prevShowStrikes) {
            sound.playWrong();
        }

        strikesContainer.classList.add('visible');
        const xs = strikesContainer.querySelectorAll('.strike-x');
        xs.forEach((x, i) => {
            x.style.display = i < state.strikes ? 'block' : 'none';
        });

        clearTimeout(strikeTimeout);
        strikeTimeout = setTimeout(() => {
            strikesContainer.classList.remove('visible');
        }, 2000);
    } else {
        strikesContainer.classList.remove('visible');
    }

    // Round points (displayed on top of board)
    const roundPoints = game.getRoundPoints(state.currentRound);
    roundPointsValue.textContent = roundPoints;

    // Team scores
    team1Name.textContent = state.teams[0].name;
    team2Name.textContent = state.teams[1].name;
    team1Score.textContent = state.teams[0].score;
    team2Score.textContent = state.teams[1].score;

    // Big score screen updates
    if (displayScoreTeam1Name) {
        displayScoreTeam1Name.textContent = state.teams[0].name;
        displayScoreTeam1Value.textContent = state.teams[0].score;
        displayScoreTeam2Name.textContent = state.teams[1].name;
        displayScoreTeam2Value.textContent = state.teams[1].score;
    }

    // Save previous state for delta detection
    previousState = JSON.parse(JSON.stringify(state));
}

// Listen for updates
game.on('UPDATE', () => render());

// Initial render
render();

// Request state sync on load
game.broadcast('REQUEST_SYNC', {});

// Fullscreen on double click (double click to avoid accidental)
document.addEventListener('dblclick', () => {
    if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch(() => { });
    }
});

// Keyboard shortcuts
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && document.fullscreenElement) {
        document.exitFullscreen();
    }
    // F key for fullscreen
    if (e.key === 'f' || e.key === 'F') {
        if (!document.fullscreenElement) {
            document.documentElement.requestFullscreen().catch(() => { });
        } else {
            document.exitFullscreen();
        }
    }
});

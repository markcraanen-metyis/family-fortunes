/* ============================================
   FAMILY FEUD - CONTROL PANEL LOGIC
   ============================================ */

const game = new FamilyFeudGame();
const sound = new SoundManager();

// DOM references
const roundList = document.getElementById('round-list');
const scoreControls = document.getElementById('score-controls');
const questionInput = document.getElementById('question-input');
const answerGrid = document.getElementById('answer-grid');
const answersCountBtns = document.getElementById('answers-count-btns');
const multiplierBtns = document.getElementById('multiplier-btns');

// ============================================
// RENDER FUNCTIONS
// ============================================

function renderRoundList() {
    const state = game.state;
    roundList.innerHTML = '';

    state.rounds.forEach((round, i) => {
        const item = document.createElement('div');
        item.className = `round-item ${i === state.currentRound ? 'active' : ''}`;
        item.innerHTML = `
      <span class="round-item-number">${i + 1}</span>
      <span class="round-item-question">${round.question || 'Nieuwe ronde...'}</span>
    `;
        item.addEventListener('click', () => {
            game.setRound(i);
            render();
        });
        roundList.appendChild(item);
    });
}

function renderScoreControls() {
    const state = game.state;
    scoreControls.innerHTML = '';

    state.teams.forEach((team, i) => {
        const div = document.createElement('div');
        div.className = 'score-team';
        div.innerHTML = `
      <div class="score-team-header">
        <input type="text" class="score-team-name-input" value="${team.name}" data-team="${i}" placeholder="Team naam" />
      </div>
      <div class="score-team-value" id="score-display-${i}">${team.score}</div>
      <div class="score-btn-row">
        <button class="score-btn" data-team="${i}" data-delta="-50">-50</button>
        <button class="score-btn" data-team="${i}" data-delta="-10">-10</button>
        <button class="score-btn" data-team="${i}" data-delta="10">+10</button>
        <button class="score-btn" data-team="${i}" data-delta="50">+50</button>
      </div>
    `;
        scoreControls.appendChild(div);
    });

    // Score button events
    scoreControls.querySelectorAll('.score-btn[data-delta]').forEach(btn => {
        btn.addEventListener('click', () => {
            const teamIdx = parseInt(btn.dataset.team);
            const delta = parseInt(btn.dataset.delta);
            const newScore = Math.max(0, game.state.teams[teamIdx].score + delta);
            game.updateScore(teamIdx, newScore);
            renderScoreControls();
        });
    });

    // Team name events
    scoreControls.querySelectorAll('.score-team-name-input').forEach(input => {
        input.addEventListener('change', () => {
            const teamIdx = parseInt(input.dataset.team);
            game.updateTeamName(teamIdx, input.value);
        });
    });
}

function renderAnswersCountButtons() {
    const round = game.getCurrentRound();
    if (!round) return;

    answersCountBtns.innerHTML = '';
    for (let i = 3; i <= 10; i++) {
        const btn = document.createElement('button');
        btn.className = `answers-count-btn ${round.answersCount === i ? 'active' : ''}`;
        btn.textContent = i;
        btn.addEventListener('click', () => {
            game.setAnswersCount(game.state.currentRound, i);
            render();
        });
        answersCountBtns.appendChild(btn);
    }
}

function renderMultiplierButtons() {
    multiplierBtns.querySelectorAll('.multiplier-btn').forEach(btn => {
        const mult = parseInt(btn.dataset.mult);
        btn.classList.toggle('active', game.state.multiplier === mult);
    });
}

function renderAnswerGrid() {
    const round = game.getCurrentRound();
    if (!round) return;

    const answersCount = round.answersCount || 8;
    answerGrid.innerHTML = '';

    for (let i = 0; i < answersCount; i++) {
        const answer = round.answers[i] || { text: '', points: 0, revealed: false };

        const row = document.createElement('div');
        row.className = 'control-answer-row';
        row.innerHTML = `
      <span class="control-answer-num">${i + 1}</span>
      <input type="text" class="control-answer-input" value="${answer.text}" data-idx="${i}" data-field="text" placeholder="Antwoord ${i + 1}..." />
      <input type="number" class="control-answer-input points" value="${answer.points}" data-idx="${i}" data-field="points" placeholder="Punten" />
      <button class="btn-reveal ${answer.revealed ? 'revealed' : ''}" data-idx="${i}">
        ${answer.revealed ? '✓ Zichtbaar' : 'Onthul'}
      </button>
    `;
        answerGrid.appendChild(row);
    }

    // Answer input events
    answerGrid.querySelectorAll('.control-answer-input').forEach(input => {
        input.addEventListener('change', () => {
            const idx = parseInt(input.dataset.idx);
            const field = input.dataset.field;
            const value = field === 'points' ? parseInt(input.value) || 0 : input.value;
            game.updateAnswer(game.state.currentRound, idx, { [field]: value });
        });
    });

    // Reveal button events
    answerGrid.querySelectorAll('.btn-reveal').forEach(btn => {
        btn.addEventListener('click', () => {
            const idx = parseInt(btn.dataset.idx);
            const round = game.getCurrentRound();
            if (round.answers[idx].revealed) {
                game.hideAnswer(game.state.currentRound, idx);
            } else {
                game.revealAnswer(game.state.currentRound, idx);
            }
            renderAnswerGrid();
        });
    });
}

function render() {
    renderRoundList();
    renderScoreControls();
    renderAnswersCountButtons();
    renderMultiplierButtons();
    renderAnswerGrid();

    // Update question input
    const round = game.getCurrentRound();
    if (round) {
        questionInput.value = round.question || '';
    }

    // Update award buttons with team names
    const btn1 = document.getElementById('btn-award-team1');
    const btn2 = document.getElementById('btn-award-team2');
    if (btn1) btn1.innerHTML = `<i class="ph-duotone ph-trophy" style="color: var(--ff-yellow); margin-right: 6px;"></i>Punten → ${game.state.teams[0].name}`;
    if (btn2) btn2.innerHTML = `<i class="ph-duotone ph-trophy" style="color: var(--ff-yellow); margin-right: 6px;"></i>Punten → ${game.state.teams[1].name}`;
}

// ============================================
// EVENT LISTENERS
// ============================================

// Question input
questionInput.addEventListener('input', () => {
    game.updateQuestion(game.state.currentRound, questionInput.value);
});

// Screen buttons
document.getElementById('btn-show-title').addEventListener('click', () => {
    game.setScreen('title');
});

document.getElementById('btn-show-game').addEventListener('click', () => {
    game.setScreen('game');
});

document.getElementById('btn-show-scores').addEventListener('click', () => {
    game.setScreen('scores');
});

// Strike button
let currentStrikes = 0;
document.getElementById('btn-strike').addEventListener('click', () => {
    currentStrikes = Math.min(3, currentStrikes + 1);
    game.showStrikes(currentStrikes);
    sound.playWrong();
});

document.getElementById('btn-clear-strikes').addEventListener('click', () => {
    currentStrikes = 0;
    game.clearStrikes();
});

// Reveal all
document.getElementById('btn-reveal-all').addEventListener('click', () => {
    game.revealAll(game.state.currentRound);
    renderAnswerGrid();
});

// Add round
document.getElementById('btn-add-round').addEventListener('click', () => {
    const newIndex = game.addRound();
    game.setRound(newIndex);
    render();
});

// Delete round
document.getElementById('btn-delete-round').addEventListener('click', () => {
    if (game.state.rounds.length <= 1) {
        alert('Je moet minimaal 1 ronde hebben!');
        return;
    }
    if (confirm('Weet je zeker dat je deze ronde wilt verwijderen?')) {
        game.deleteRound(game.state.currentRound);
        render();
    }
});

// Multiplier buttons
multiplierBtns.querySelectorAll('.multiplier-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        const mult = parseInt(btn.dataset.mult);
        game.setMultiplier(mult);
        renderMultiplierButtons();
    });
});

// Award round points to team
document.getElementById('btn-award-team1').addEventListener('click', () => {
    const roundPoints = game.getRoundPoints(game.state.currentRound);
    const newScore = game.state.teams[0].score + roundPoints;
    game.updateScore(0, newScore);
    renderScoreControls();
    sound.playCorrect();
});

document.getElementById('btn-award-team2').addEventListener('click', () => {
    const roundPoints = game.getRoundPoints(game.state.currentRound);
    const newScore = game.state.teams[1].score + roundPoints;
    game.updateScore(1, newScore);
    renderScoreControls();
    sound.playCorrect();
});

// Sound toggle
document.getElementById('btn-sound').addEventListener('click', (e) => {
    const enabled = sound.toggle();
    e.currentTarget.classList.toggle('active', enabled);
    e.currentTarget.innerHTML = enabled
        ? '<i class="ph-duotone ph-speaker-high" style="margin-right: 6px; font-size: 1.2rem;"></i>Geluid'
        : '<i class="ph-duotone ph-speaker-slash" style="margin-right: 6px; font-size: 1.2rem;"></i>Geluid';
});

// Reset game
document.getElementById('btn-reset-game').addEventListener('click', () => {
    if (confirm('Weet je zeker dat je het hele spel wilt resetten? Alle rondes, scores en antwoorden worden gewist!')) {
        game.resetGame();
        currentStrikes = 0;
        render();
    }
});

// Listen for updates from presentation
game.on('UPDATE', () => {
    render();
});

// Handle sync requests from presentation
game.on('REQUEST_SYNC', () => {
    game.syncState();
});

// ============================================
// INITIAL RENDER
// ============================================

render();

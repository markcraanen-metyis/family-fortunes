/* ============================================
   FAMILY FEUD - SHARED GAME STATE
   Uses BroadcastChannel API for real-time
   communication between tabs/windows
   ============================================ */

const CHANNEL_NAME = 'family-feud-channel';
const STORAGE_KEY = 'family-feud-state';

class FamilyFeudGame {
  constructor() {
    this.listeners = new Map();
    this.isSubscribed = false;
    this.messageQueue = [];

    // Default state
    this.state = this.loadState() || this.getDefaultState();

    // Check if Supabase config is filled out
    if (window.supabase && typeof CONFIG !== 'undefined' && CONFIG.SUPABASE_URL.startsWith('http')) {
      console.log('🔗 Connecting to Supabase Realtime...');
      const supabase = window.supabase.createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY);
      this.channel = supabase.channel(CHANNEL_NAME);

      this.channel
        .on('broadcast', { event: 'game-event' }, (message) => {
          const { type, payload } = message.payload;
          this.handleMessage(type, payload);
        })
        .subscribe((status) => {
          console.log('Supabase status:', status);
          if (status === 'SUBSCRIBED') {
            this.isSubscribed = true;
            this.flushQueue();
          }
        });

      this.mode = 'SUPABASE';
    } else {
      console.log('📡 Using local BroadcastChannel (Same Device Only). Fill config.js for internet mode.');
      this.channel = new BroadcastChannel(CHANNEL_NAME);
      this.channel.onmessage = (event) => {
        const { type, payload } = event.data;
        this.handleMessage(type, payload);
      };
      this.isSubscribed = true;
      this.mode = 'LOCAL';
    }
  }

  getDefaultState() {
    return {
      screen: 'title', // 'title', 'game'
      currentRound: 0,
      rounds: [
        {
          question: 'Noem iets dat je meeneemt naar het strand',
          answersCount: 8,
          answers: [
            { text: 'Handdoek', points: 32, revealed: false },
            { text: 'Zonnebrand', points: 25, revealed: false },
            { text: 'Koelbox', points: 15, revealed: false },
            { text: 'Parasol', points: 12, revealed: false },
            { text: 'Zwembroek', points: 8, revealed: false },
            { text: 'Bal', points: 5, revealed: false },
            { text: 'Boek', points: 2, revealed: false },
            { text: 'Zonnebril', points: 1, revealed: false },
          ]
        }
      ],
      teams: [
        { name: 'Team 1', score: 0 },
        { name: 'Team 2', score: 0 }
      ],
      strikes: 0,
      showStrikes: false,
      multiplier: 1
    };
  }

  // Persistence
  saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch (e) {
      console.warn('Could not save state:', e);
    }
  }

  loadState() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        // Ensure backwards compatibility
        if (parsed.rounds && parsed.teams) {
          return parsed;
        }
      }
    } catch (e) {
      console.warn('Could not load state:', e);
    }
    return null;
  }

  // Messaging
  broadcast(type, payload = {}) {
    if (this.mode === 'SUPABASE') {
      const msg = { type, payload };
      if (this.isSubscribed) {
        this.channel.send({
          type: 'broadcast',
          event: 'game-event',
          payload: msg
        });
      } else {
        this.messageQueue.push(msg); // Queue if not connected yet
      }
    } else {
      this.channel.postMessage({ type, payload });
    }
  }

  flushQueue() {
    while (this.messageQueue.length > 0) {
      const msg = this.messageQueue.shift();
      this.channel.send({
        type: 'broadcast',
        event: 'game-event',
        payload: msg
      });
    }
  }

  handleMessage(type, payload) {
    if (type === 'REQUEST_SYNC') {
      // Just notify local listeners, no state saving yet
      const callbacks = this.listeners.get(type) || [];
      callbacks.forEach(cb => cb(payload));
      return;
    }

    // Update local state based on message
    switch (type) {
      case 'STATE_SYNC':
        this.state = payload;
        break;
      case 'REVEAL_ANSWER':
        this.state.rounds[payload.roundIndex].answers[payload.answerIndex].revealed = true;
        break;
      case 'HIDE_ANSWER':
        this.state.rounds[payload.roundIndex].answers[payload.answerIndex].revealed = false;
        break;
      case 'SET_SCREEN':
        this.state.screen = payload.screen;
        break;
      case 'SET_ROUND':
        this.state.currentRound = payload.roundIndex;
        this.state.strikes = 0;
        this.state.showStrikes = false;
        break;
      case 'SHOW_STRIKES':
        this.state.strikes = payload.count;
        this.state.showStrikes = true;
        break;
      case 'CLEAR_STRIKES':
        this.state.strikes = 0;
        this.state.showStrikes = false;
        break;
      case 'UPDATE_SCORE':
        this.state.teams[payload.teamIndex].score = payload.score;
        break;
      case 'UPDATE_TEAM_NAME':
        this.state.teams[payload.teamIndex].name = payload.name;
        break;
      case 'UPDATE_QUESTION':
        this.state.rounds[payload.roundIndex].question = payload.question;
        break;
      case 'UPDATE_ANSWER':
        this.state.rounds[payload.roundIndex].answers[payload.answerIndex] = {
          ...this.state.rounds[payload.roundIndex].answers[payload.answerIndex],
          ...payload.data
        };
        break;
      case 'SET_MULTIPLIER':
        this.state.multiplier = payload.multiplier;
        break;
      case 'ADD_ROUND':
        this.state.rounds.push(payload.round);
        break;
      case 'DELETE_ROUND':
        this.state.rounds.splice(payload.roundIndex, 1);
        if (this.state.currentRound >= this.state.rounds.length) {
          this.state.currentRound = Math.max(0, this.state.rounds.length - 1);
        }
        break;
      case 'SET_ANSWERS_COUNT':
        this.state.rounds[payload.roundIndex].answersCount = payload.count;
        // Resize answers array
        const round = this.state.rounds[payload.roundIndex];
        while (round.answers.length < payload.count) {
          round.answers.push({ text: '', points: 0, revealed: false });
        }
        break;
      case 'REVEAL_ALL':
        this.state.rounds[payload.roundIndex].answers.forEach(a => a.revealed = true);
        break;
    }

    this.saveState();

    // Notify local listeners
    const callbacks = this.listeners.get(type) || [];
    callbacks.forEach(cb => cb(payload));

    // Always trigger a general update
    const updateCallbacks = this.listeners.get('UPDATE') || [];
    updateCallbacks.forEach(cb => cb(this.state));
  }

  on(type, callback) {
    if (!this.listeners.has(type)) {
      this.listeners.set(type, []);
    }
    this.listeners.get(type).push(callback);
  }

  // Actions - these both update local state AND broadcast
  syncState() {
    this.saveState();
    this.broadcast('STATE_SYNC', this.state);
    // Trigger local update too
    const updateCallbacks = this.listeners.get('UPDATE') || [];
    updateCallbacks.forEach(cb => cb(this.state));
  }

  revealAnswer(roundIndex, answerIndex) {
    this.state.rounds[roundIndex].answers[answerIndex].revealed = true;
    this.saveState();
    this.broadcast('REVEAL_ANSWER', { roundIndex, answerIndex });
    const updateCallbacks = this.listeners.get('UPDATE') || [];
    updateCallbacks.forEach(cb => cb(this.state));
  }

  hideAnswer(roundIndex, answerIndex) {
    this.state.rounds[roundIndex].answers[answerIndex].revealed = false;
    this.saveState();
    this.broadcast('HIDE_ANSWER', { roundIndex, answerIndex });
    const updateCallbacks = this.listeners.get('UPDATE') || [];
    updateCallbacks.forEach(cb => cb(this.state));
  }

  setScreen(screen) {
    this.state.screen = screen;
    this.saveState();
    this.broadcast('SET_SCREEN', { screen });
    const updateCallbacks = this.listeners.get('UPDATE') || [];
    updateCallbacks.forEach(cb => cb(this.state));
  }

  setRound(roundIndex) {
    this.state.currentRound = roundIndex;
    this.state.strikes = 0;
    this.state.showStrikes = false;
    this.saveState();
    this.broadcast('SET_ROUND', { roundIndex });
    const updateCallbacks = this.listeners.get('UPDATE') || [];
    updateCallbacks.forEach(cb => cb(this.state));
  }

  showStrikes(count) {
    this.state.strikes = count;
    this.state.showStrikes = true;
    this.saveState();
    this.broadcast('SHOW_STRIKES', { count });
    const updateCallbacks = this.listeners.get('UPDATE') || [];
    updateCallbacks.forEach(cb => cb(this.state));
  }

  clearStrikes() {
    this.state.strikes = 0;
    this.state.showStrikes = false;
    this.saveState();
    this.broadcast('CLEAR_STRIKES', {});
    const updateCallbacks = this.listeners.get('UPDATE') || [];
    updateCallbacks.forEach(cb => cb(this.state));
  }

  updateScore(teamIndex, score) {
    this.state.teams[teamIndex].score = score;
    this.saveState();
    this.broadcast('UPDATE_SCORE', { teamIndex, score });
    const updateCallbacks = this.listeners.get('UPDATE') || [];
    updateCallbacks.forEach(cb => cb(this.state));
  }

  updateTeamName(teamIndex, name) {
    this.state.teams[teamIndex].name = name;
    this.saveState();
    this.broadcast('UPDATE_TEAM_NAME', { teamIndex, name });
    const updateCallbacks = this.listeners.get('UPDATE') || [];
    updateCallbacks.forEach(cb => cb(this.state));
  }

  updateQuestion(roundIndex, question) {
    this.state.rounds[roundIndex].question = question;
    this.saveState();
    this.broadcast('UPDATE_QUESTION', { roundIndex, question });
    const updateCallbacks = this.listeners.get('UPDATE') || [];
    updateCallbacks.forEach(cb => cb(this.state));
  }

  updateAnswer(roundIndex, answerIndex, data) {
    this.state.rounds[roundIndex].answers[answerIndex] = {
      ...this.state.rounds[roundIndex].answers[answerIndex],
      ...data
    };
    this.saveState();
    this.broadcast('UPDATE_ANSWER', { roundIndex, answerIndex, data });
    const updateCallbacks = this.listeners.get('UPDATE') || [];
    updateCallbacks.forEach(cb => cb(this.state));
  }

  setMultiplier(multiplier) {
    this.state.multiplier = multiplier;
    this.saveState();
    this.broadcast('SET_MULTIPLIER', { multiplier });
    const updateCallbacks = this.listeners.get('UPDATE') || [];
    updateCallbacks.forEach(cb => cb(this.state));
  }

  addRound() {
    const newRound = {
      question: '',
      answersCount: 8,
      answers: Array.from({ length: 8 }, () => ({ text: '', points: 0, revealed: false }))
    };
    this.state.rounds.push(newRound);
    this.saveState();
    this.broadcast('ADD_ROUND', { round: newRound });
    const updateCallbacks = this.listeners.get('UPDATE') || [];
    updateCallbacks.forEach(cb => cb(this.state));
    return this.state.rounds.length - 1;
  }

  deleteRound(roundIndex) {
    if (this.state.rounds.length <= 1) return;
    this.state.rounds.splice(roundIndex, 1);
    if (this.state.currentRound >= this.state.rounds.length) {
      this.state.currentRound = Math.max(0, this.state.rounds.length - 1);
    }
    this.saveState();
    this.broadcast('DELETE_ROUND', { roundIndex });
    const updateCallbacks = this.listeners.get('UPDATE') || [];
    updateCallbacks.forEach(cb => cb(this.state));
  }

  setAnswersCount(roundIndex, count) {
    this.state.rounds[roundIndex].answersCount = count;
    while (this.state.rounds[roundIndex].answers.length < count) {
      this.state.rounds[roundIndex].answers.push({ text: '', points: 0, revealed: false });
    }
    this.saveState();
    this.broadcast('SET_ANSWERS_COUNT', { roundIndex, count });
    const updateCallbacks = this.listeners.get('UPDATE') || [];
    updateCallbacks.forEach(cb => cb(this.state));
  }

  revealAll(roundIndex) {
    this.state.rounds[roundIndex].answers.forEach(a => a.revealed = true);
    this.saveState();
    this.broadcast('REVEAL_ALL', { roundIndex });
    const updateCallbacks = this.listeners.get('UPDATE') || [];
    updateCallbacks.forEach(cb => cb(this.state));
  }

  getCurrentRound() {
    return this.state.rounds[this.state.currentRound] || null;
  }

  getRoundPoints(roundIndex) {
    const round = this.state.rounds[roundIndex];
    if (!round) return 0;
    return round.answers
      .filter(a => a.revealed)
      .reduce((sum, a) => sum + (parseInt(a.points) || 0), 0) * (this.state.multiplier || 1);
  }

  resetGame() {
    this.state = this.getDefaultState();
    this.syncState();
  }
}

// Sound effects manager
class SoundManager {
  constructor() {
    this.enabled = true;
    this.audioContext = null;
  }

  ensureContext() {
    if (!this.audioContext) {
      this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
    }
    return this.audioContext;
  }

  playCorrect() {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    const now = ctx.currentTime;

    // Ding sound - ascending
    [523.25, 659.25, 783.99].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0, now + i * 0.08);
      gain.gain.linearRampToValueAtTime(0.3, now + i * 0.08 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.08 + 0.4);
      osc.start(now + i * 0.08);
      osc.stop(now + i * 0.08 + 0.4);
    });
  }

  playWrong() {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    const now = ctx.currentTime;

    // Buzzer sound
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.type = 'sawtooth';
    osc.frequency.value = 100;
    gain.gain.setValueAtTime(0.3, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.8);
    osc.start(now);
    osc.stop(now + 0.8);

    // Second slightly higher buzz
    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.connect(gain2);
    gain2.connect(ctx.destination);
    osc2.type = 'sawtooth';
    osc2.frequency.value = 120;
    gain2.gain.setValueAtTime(0.2, now);
    gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.8);
    osc2.start(now);
    osc2.stop(now + 0.8);
  }

  playFlip() {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.type = 'sine';
    osc.frequency.setValueAtTime(800, now);
    osc.frequency.linearRampToValueAtTime(1200, now + 0.05);
    gain.gain.setValueAtTime(0.15, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  toggle() {
    this.enabled = !this.enabled;
    return this.enabled;
  }
}

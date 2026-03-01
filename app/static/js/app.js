/**
 * Reaction Time Tester — Frontend Core
 *
 * DATA INTEGRITY:
 *  - Nothing is written to the database until all 9 trials are complete.
 *  - Participant + all trials are saved in a single batch on completion.
 *  - Abandoned tests (form or trials) are discarded entirely.
 *  - "Start Over" re-randomizes trials but keeps demographics in memory.
 *  - "Exit Test" dumps everything and returns to idle.
 *
 * ABANDONMENT DETECTION:
 *  - Demographics form: 60 seconds of no interaction → auto-reset to idle.
 *  - Trial screen: 30 seconds with no button press → auto-reset to idle.
 *  - Any interaction (keypress, click, mouse move) resets the timer.
 */

// ── State ──────────────────────────────────────────────
const appState = {
    mode: 'data_collection',
    phase: 'idle',
    // Demographics (held in memory until test completes)
    demographics: null,
    // Trial state
    currentTrial: 0,
    totalTrials: 9,
    trialSequence: [],
    signalTimestamp: null,
    signalTimeout: null,
    // Buffered results (NOT written to DB until complete)
    results: [],
    // Timers
    returnTimeout: null,
    abandonTimeout: null,
    abandonInterval: null,
    abandonSeconds: 0,
};

// ── Constants ──────────────────────────────────────────
const ABANDON_FORM_SECONDS = 60;     // seconds before form is abandoned
const ABANDON_TRIAL_SECONDS = 30;    // seconds before trial is abandoned
const RESULTS_DISPLAY_SECONDS = 8;   // seconds results show before auto-return

// ── Screen Management ──────────────────────────────────
function showScreen(screenId) {
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    const screen = document.getElementById(`screen-${screenId}`);
    if (screen) screen.classList.add('active');
}

// ── Audio (Web Audio API) ──────────────────────────────
let audioCtx = null;

function initAudio() {
    if (!audioCtx) {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (audioCtx.state === 'suspended') audioCtx.resume();
}

function playBeep(frequency = 800, duration = 0.15) {
    initAudio();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.frequency.value = frequency;
    osc.type = 'square';
    gain.gain.value = 0.3;
    osc.start();
    osc.stop(audioCtx.currentTime + duration);
}

function playSuccessChime() {
    initAudio();
    [523, 659, 784].forEach((freq, i) => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.frequency.value = freq;
        osc.type = 'sine';
        gain.gain.value = 0.15;
        osc.start(audioCtx.currentTime + i * 0.12);
        osc.stop(audioCtx.currentTime + i * 0.12 + 0.15);
    });
}

function playErrorBuzz() {
    initAudio();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.frequency.value = 150;
    osc.type = 'sawtooth';
    gain.gain.value = 0.2;
    osc.start();
    osc.stop(audioCtx.currentTime + 0.3);
}

// ── Trial Sequence Generation ──────────────────────────
function generateTrialSequence() {
    const types = [
        'visual', 'visual', 'visual',
        'audible', 'audible', 'audible',
        'combined', 'combined', 'combined'
    ];
    for (let i = types.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [types[i], types[j]] = [types[j], types[i]];
    }
    return types;
}

// ── Signal Delivery ────────────────────────────────────
function deliverSignal(type) {
    const signalArea = document.getElementById('signal-area');
    const signalText = document.getElementById('signal-text');
    appState.signalTimestamp = performance.now();
    appState.phase = 'signal';

    switch (type) {
        case 'visual':
            signalArea.className = 'flash-visual';
            signalText.textContent = '⚡ PRESS NOW!';
            break;
        case 'audible':
            signalArea.className = 'flash-audible';
            signalText.textContent = '🔊 PRESS NOW!';
            playBeep(800, 0.15);
            break;
        case 'combined':
            signalArea.className = 'flash-combined';
            signalText.textContent = '⚡🔊 PRESS NOW!';
            playBeep(800, 0.15);
            break;
    }
}

function clearSignal() {
    const signalArea = document.getElementById('signal-area');
    const signalText = document.getElementById('signal-text');
    signalArea.className = '';
    signalText.textContent = '';
}

// ══════════════════════════════════════════════════════════
// ABANDONMENT DETECTION
// ══════════════════════════════════════════════════════════

function startAbandonTimer(seconds, timerElementId) {
    clearAbandonTimer();
    appState.abandonSeconds = seconds;

    const timerEl = document.getElementById(timerElementId);
    if (timerEl) {
        timerEl.textContent = '';
        timerEl.style.display = 'none';
    }

    appState.abandonInterval = setInterval(() => {
        appState.abandonSeconds--;

        // Show countdown in last 10 seconds
        if (timerEl && appState.abandonSeconds <= 10 && appState.abandonSeconds > 0) {
            timerEl.style.display = 'block';
            timerEl.textContent = `⏱️ Resetting in ${appState.abandonSeconds}s — press any key to continue`;
        }

        if (appState.abandonSeconds <= 0) {
            // Abandoned — dump everything and reset
            clearAbandonTimer();
            showToast('⏱️ Test timed out — starting fresh');
            resetToIdle();
        }
    }, 1000);
}

function resetAbandonTimer(seconds, timerElementId) {
    // Called on any user interaction to restart the countdown
    if (appState.abandonInterval) {
        const timerEl = document.getElementById(timerElementId);
        if (timerEl) {
            timerEl.textContent = '';
            timerEl.style.display = 'none';
        }
        appState.abandonSeconds = seconds;
    }
}

function clearAbandonTimer() {
    if (appState.abandonInterval) {
        clearInterval(appState.abandonInterval);
        appState.abandonInterval = null;
    }
    // Hide all timer displays
    document.querySelectorAll('.abandon-timer').forEach(el => {
        el.textContent = '';
        el.style.display = 'none';
    });
}

// ── Activity listeners for abandonment reset ───────────
function onFormActivity() {
    if (appState.phase === 'demographics') {
        resetAbandonTimer(ABANDON_FORM_SECONDS, 'form-abandon-timer');
    }
}

function onTrialActivity() {
    if (['waiting', 'signal', 'result', 'false_start'].includes(appState.phase)) {
        resetAbandonTimer(ABANDON_TRIAL_SECONDS, 'trial-abandon-timer');
    }
}

// ══════════════════════════════════════════════════════════
// DEMOGRAPHICS FORM
// ══════════════════════════════════════════════════════════

function submitDemographics() {
    const age = document.getElementById('input-age').value;
    const gender = document.querySelector('input[name="gender"]:checked');
    const handedness = document.querySelector('input[name="handedness"]:checked');
    const glasses = document.querySelector('input[name="glasses"]:checked');
    const eyeColor = document.querySelector('input[name="eye_color"]:checked');
    const errorEl = document.getElementById('form-error');

    if (!age || age < 4 || age > 120) { errorEl.textContent = '🎂 Please enter a valid age (4–120)'; return; }
    if (!gender) { errorEl.textContent = '🙋 Please select boy, girl, or other'; return; }
    if (!handedness) { errorEl.textContent = '✍️ Please select which hand you write with'; return; }
    if (!glasses) { errorEl.textContent = '👓 Please select whether you wear glasses'; return; }
    if (!eyeColor) { errorEl.textContent = '👁️ Please select your eye color'; return; }

    errorEl.textContent = '';
    clearAbandonTimer();

    // Store demographics in memory — NOT in the database yet
    appState.demographics = {
        age: parseInt(age),
        gender: gender.value,
        handedness: handedness.value,
        glasses: glasses.value,
        eye_color: eyeColor.value
    };

    // Initialize trials
    appState.trialSequence = generateTrialSequence();
    appState.currentTrial = 0;
    appState.results = [];

    startCountdown();
}

// ══════════════════════════════════════════════════════════
// COUNTDOWN
// ══════════════════════════════════════════════════════════

function startCountdown() {
    appState.phase = 'countdown';
    showScreen('countdown');

    const countdownEl = document.getElementById('countdown-number');
    const instructionEl = document.getElementById('countdown-instruction');
    instructionEl.textContent = 'When you see the flash or hear the beep, press the button as fast as you can!';

    let count = 3;
    countdownEl.textContent = count;

    const interval = setInterval(() => {
        count--;
        if (count > 0) {
            countdownEl.textContent = count;
        } else {
            clearInterval(interval);
            countdownEl.textContent = '🚀 GO!';
            setTimeout(() => {
                showScreen('trial');
                startTrial();
            }, 500);
        }
    }, 1000);
}

// ══════════════════════════════════════════════════════════
// TRIAL FLOW
// ══════════════════════════════════════════════════════════

function startTrial() {
    const signalType = appState.trialSequence[appState.currentTrial];
    const trialNum = appState.currentTrial + 1;

    document.getElementById('trial-counter').textContent = `Trial ${trialNum} of ${appState.totalTrials}`;
    const badge = document.getElementById('trial-type-badge');
    badge.textContent = signalType === 'visual' ? '👁️ Visual' :
                        signalType === 'audible' ? '🔊 Audible' : '🧠 Both';
    badge.className = `badge badge-${signalType}`;

    clearSignal();
    document.getElementById('trial-feedback').textContent = '';

    const signalText = document.getElementById('signal-text');
    signalText.textContent = '🎯 Wait for it...';
    appState.phase = 'waiting';

    // Start abandonment timer for this trial
    startAbandonTimer(ABANDON_TRIAL_SECONDS, 'trial-abandon-timer');

    const delay = 2000 + Math.random() * 3000;
    appState.signalTimeout = setTimeout(() => {
        if (appState.phase === 'waiting') {
            deliverSignal(signalType);
        }
    }, delay);
}

function handleTrialResponse(reactionMs) {
    clearSignal();
    clearSignalTimeout();

    const trialData = {
        signal_type: appState.trialSequence[appState.currentTrial],
        reaction_time_ms: Math.round(reactionMs * 10) / 10,
        trial_order: appState.currentTrial + 1,
        is_false_start: 0
    };

    // Buffer in memory — NOT written to DB
    appState.results.push(trialData);

    const feedback = document.getElementById('trial-feedback');
    const signalText = document.getElementById('signal-text');
    signalText.textContent = `⚡ ${trialData.reaction_time_ms} ms`;

    if (reactionMs < 150) {
        feedback.textContent = '🏆 SUPERHUMAN! Incredible!';
        playSuccessChime();
    } else if (reactionMs < 200) {
        feedback.textContent = '⚡ Lightning fast!';
        playSuccessChime();
    } else if (reactionMs < 300) {
        feedback.textContent = '🔥 Great reflexes!';
    } else if (reactionMs < 400) {
        feedback.textContent = '👍 Nice one!';
    } else {
        feedback.textContent = '💪 Keep going!';
    }

    appState.currentTrial++;

    if (appState.currentTrial < appState.totalTrials) {
        appState.phase = 'result';
        // Reset abandon timer since they just responded
        resetAbandonTimer(ABANDON_TRIAL_SECONDS, 'trial-abandon-timer');
        setTimeout(() => startTrial(), 1500);
    } else {
        appState.phase = 'complete';
        clearAbandonTimer();
        setTimeout(() => commitAndShowResults(), 1500);
    }
}

function handleFalseStart() {
    clearSignalTimeout();

    appState.phase = 'false_start';
    const signalArea = document.getElementById('signal-area');
    const signalText = document.getElementById('signal-text');

    signalArea.className = 'false-start';
    signalText.textContent = '🚫 TOO EARLY! Wait for the signal...';
    playErrorBuzz();

    // Reset abandon timer — they're still here
    resetAbandonTimer(ABANDON_TRIAL_SECONDS, 'trial-abandon-timer');

    setTimeout(() => {
        clearSignal();
        startTrial();
    }, 2000);
}

// ══════════════════════════════════════════════════════════
// START OVER & EXIT TEST
// ══════════════════════════════════════════════════════════

function startOverTrials() {
    // Keep demographics, re-randomize and restart trials
    clearSignalTimeout();
    clearAbandonTimer();
    clearSignal();

    appState.trialSequence = generateTrialSequence();
    appState.currentTrial = 0;
    appState.results = [];

    showToast('🔄 Starting trials over — same participant');
    startCountdown();
}

function exitTest() {
    // Dump everything — demographics and trials — return to idle
    clearSignalTimeout();
    clearAbandonTimer();
    clearSignal();

    showToast('✖ Test cancelled — no data saved');
    resetToIdle();
}

// ══════════════════════════════════════════════════════════
// DATABASE: COMMIT ONLY ON COMPLETION
// ══════════════════════════════════════════════════════════

async function commitAndShowResults() {
    // This is the ONLY place we write to the database.
    // Participant + all 9 valid trials in one batch.

    try {
        // 1. Create participant
        const pResp = await fetch('/api/participant', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(appState.demographics)
        });

        if (!pResp.ok) throw new Error('Failed to create participant');
        const pData = await pResp.json();
        const participantId = pData.id;

        // 2. Save all 9 trials (only valid ones, no false starts)
        const validTrials = appState.results.filter(t => !t.is_false_start);
        const savePromises = validTrials.map(trial =>
            fetch('/api/trial', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    participant_id: participantId,
                    ...trial
                })
            })
        );

        await Promise.all(savePromises);
        console.log(`✓ Committed participant #${participantId} with ${validTrials.length} trials`);

    } catch (err) {
        console.error('❌ Error saving to database:', err);
        showToast('⚠️ Error saving data — results shown but may not be saved');
    }

    showResults();
}

// ── Results Screen ─────────────────────────────────────
function showResults() {
    showScreen('results');

    const avgByType = {};
    for (const type of ['visual', 'audible', 'combined']) {
        const trials = appState.results.filter(r => r.signal_type === type && !r.is_false_start);
        if (trials.length > 0) {
            const avg = trials.reduce((sum, t) => sum + t.reaction_time_ms, 0) / trials.length;
            avgByType[type] = Math.round(avg * 10) / 10;
        } else {
            avgByType[type] = '--';
        }
    }

    document.getElementById('result-visual-ms').textContent = avgByType.visual;
    document.getElementById('result-audible-ms').textContent = avgByType.audible;
    document.getElementById('result-combined-ms').textContent = avgByType.combined;

    const bestEl = document.getElementById('results-best');
    const validTypes = Object.entries(avgByType).filter(([k, v]) => v !== '--');
    if (validTypes.length > 0) {
        const fastest = validTypes.reduce((a, b) => a[1] < b[1] ? a : b);
        const labels = { visual: '👁️ Visual', audible: '🔊 Audible', combined: '🧠 Both' };
        bestEl.textContent = `🏆 Your fastest: ${labels[fastest[0]]} at ${fastest[1]} ms!`;
        document.getElementById(`result-${fastest[0]}`).classList.add('result-winner');
    }

    playSuccessChime();

    appState.returnTimeout = setTimeout(() => resetToIdle(), RESULTS_DISPLAY_SECONDS * 1000);
}

// ══════════════════════════════════════════════════════════
// RESET
// ══════════════════════════════════════════════════════════

function resetToIdle() {
    // Clear all timers
    if (appState.returnTimeout) { clearTimeout(appState.returnTimeout); appState.returnTimeout = null; }
    clearSignalTimeout();
    clearAbandonTimer();

    // Reset all state
    appState.phase = 'idle';
    appState.demographics = null;
    appState.currentTrial = 0;
    appState.trialSequence = [];
    appState.results = [];
    appState.signalTimestamp = null;

    // Reset form
    document.getElementById('input-age').value = '';
    document.querySelectorAll('input[type="radio"]').forEach(r => r.checked = false);
    document.getElementById('form-error').textContent = '';

    // Reset results cards
    document.querySelectorAll('.result-card').forEach(c => c.classList.remove('result-winner'));

    clearSignal();
    updateParticipantCount();
    showScreen('idle');
}

function clearSignalTimeout() {
    if (appState.signalTimeout) {
        clearTimeout(appState.signalTimeout);
        appState.signalTimeout = null;
    }
}

// ══════════════════════════════════════════════════════════
// INPUT HANDLING
// ══════════════════════════════════════════════════════════

document.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;

    // Age field — submit form on Enter
    if (document.activeElement && document.activeElement.id === 'input-age') {
        if (appState.phase === 'demographics') {
            e.preventDefault();
            submitDemographics();
        }
        return;
    }

    e.preventDefault();
    initAudio();

    const now = performance.now();

    switch (appState.phase) {
        case 'idle':
            appState.phase = 'demographics';
            showScreen('demographics');
            startAbandonTimer(ABANDON_FORM_SECONDS, 'form-abandon-timer');
            setTimeout(() => document.getElementById('input-age').focus(), 100);
            break;

        case 'demographics':
            onFormActivity();
            submitDemographics();
            break;

        case 'waiting':
            handleFalseStart();
            break;

        case 'signal':
            const reactionMs = now - appState.signalTimestamp;
            appState.phase = 'result';
            handleTrialResponse(reactionMs);
            break;

        case 'complete':
        case 'false_start':
        case 'countdown':
        case 'result':
            break;
    }
});

// ── Activity tracking for abandonment ──────────────────
document.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') return; // handled above
    onFormActivity();
    onTrialActivity();
});

document.addEventListener('click', () => {
    onFormActivity();
    onTrialActivity();
});

document.addEventListener('mousemove', (() => {
    let lastMove = 0;
    return () => {
        const now = Date.now();
        if (now - lastMove < 2000) return; // throttle
        lastMove = now;
        onFormActivity();
        onTrialActivity();
    };
})());

// ── Keyboard Shortcuts ─────────────────────────────────
document.addEventListener('keydown', (e) => {
    if (e.ctrlKey && e.shiftKey && e.key === 'M') {
        e.preventDefault();
        appState.mode = appState.mode === 'data_collection' ? 'fair_day' : 'data_collection';
        showToast(`🔄 Switched to ${appState.mode === 'fair_day' ? 'Fair Day' : 'Data Collection'} Mode`);
    }
    if (e.ctrlKey && e.shiftKey && e.key === 'A') {
        e.preventDefault();
        window.location.href = '/admin';
    }
});

// ── API ────────────────────────────────────────────────
async function updateParticipantCount() {
    try {
        const resp = await fetch('/api/participant_count');
        const data = await resp.json();
        const el = document.getElementById('participant-count');
        if (el) el.textContent = `🧪 ${data.count} participant${data.count !== 1 ? 's' : ''} tested`;
    } catch (err) {
        console.error('Error fetching count:', err);
    }
}

// ── Toast ──────────────────────────────────────────────
function showToast(message) {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.textContent = message;
    container.appendChild(toast);
    requestAnimationFrame(() => toast.classList.add('show'));
    setTimeout(() => {
        toast.classList.remove('show');
        setTimeout(() => toast.remove(), 300);
    }, 2500);
}

// ── Init ───────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
    updateParticipantCount();
    showScreen('idle');
});
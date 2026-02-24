/**
 * Jeu du demi-cercle - Application principale
 */

const socket = io();

// État local
let state = {
  roomCode: null,
  playerIndex: -1,
  gameState: null,
  players: [],
  currentGaugePosition: 0.5,
  currentGuessPosition: null,
  isDraggingGauge: false,
  isDraggingGuess: false,
};

// Éléments DOM
const screens = {
  lobby: document.getElementById('lobby'),
  waiting: document.getElementById('waiting'),
  game: document.getElementById('game'),
};

const lobby = {
  pseudoInput: document.getElementById('pseudo-input'),
  roomCodeInput: document.getElementById('room-code-input'),
  btnCreate: document.getElementById('btn-create'),
  btnJoin: document.getElementById('btn-join'),
  error: document.getElementById('lobby-error'),
};

const waiting = {
  roomCodeDisplay: document.getElementById('room-code-display'),
  player1: document.getElementById('player1-waiting'),
  player2: document.getElementById('player2-waiting'),
};

const game = {
  score1: document.getElementById('score1'),
  score2: document.getElementById('score2'),
  themeText: document.getElementById('theme-text'),
  subjectText: document.getElementById('subject-text'),
  themeInput: document.getElementById('theme-input'),
  subjectInput: document.getElementById('subject-input'),
  btnTheme: document.getElementById('btn-theme'),
  btnSubject: document.getElementById('btn-subject'),
  btnSkipTheme: document.getElementById('btn-skip-theme'),
  btnSkipSubject: document.getElementById('btn-skip-subject'),
  btnConfirmGauge: document.getElementById('btn-confirm-gauge'),
  btnConfirmGuess: document.getElementById('btn-confirm-guess'),
  btnNewRound: document.getElementById('btn-new-round'),
  btnNewRound2: document.getElementById('btn-new-round-2'),
  revealScoreText: document.getElementById('reveal-score-text'),
  chatMessages: document.getElementById('chat-messages'),
  chatInput: document.getElementById('chat-input'),
  btnChat: document.getElementById('btn-chat'),
};

const phasePanels = {
  theme: document.getElementById('phase-theme'),
  subject: document.getElementById('phase-subject'),
  gauge: document.getElementById('phase-gauge'),
  guessing: document.getElementById('phase-guessing'),
  reveal: document.getElementById('phase-reveal'),
  roundEnd: document.getElementById('phase-roundEnd'),
  waiting: document.getElementById('phase-waiting'),
};

// Utilitaires SVG - conversion position 0-1 en angle (radians)
// 0 = gauche (meilleure), 1 = droite (pire)
const CENTER = 200;
const RADIUS = 175;

function positionToAngle(pos) {
  return Math.PI * (1 - pos); // 0 -> π, 1 -> 0
}

function angleToPosition(angle) {
  return 1 - angle / Math.PI;
}

function positionToCoords(pos) {
  const angle = positionToAngle(pos);
  return {
    x: CENTER + RADIUS * Math.cos(angle),
    y: CENTER - RADIUS * Math.sin(angle),
  };
}

function coordsToPosition(x, y) {
  const dx = x - CENTER;
  const dy = -(y - CENTER);
  let angle = Math.atan2(dy, dx);
  if (angle < 0) angle += 2 * Math.PI;
  return angleToPosition(angle);
}

// Génération des étoiles
function initStars() {
  const layer = document.getElementById('stars-layer');
  if (!layer) return;
  layer.innerHTML = '';
  for (let i = 0; i < 80; i++) {
    const angle = Math.random() * Math.PI + Math.PI / 2;
    const r = 50 + Math.random() * 120;
    const x = CENTER + r * Math.cos(angle);
    const y = CENTER - r * Math.sin(angle);
    const size = 0.5 + Math.random() * 1.5;
    const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    circle.setAttribute('cx', x);
    circle.setAttribute('cy', y);
    circle.setAttribute('r', size);
    circle.setAttribute('fill', 'white');
    circle.setAttribute('opacity', 0.4 + Math.random() * 0.5);
    layer.appendChild(circle);
  }
}

// Mise à jour de la jauge SVG
function updateGauge(position, visible = true) {
  const gaugeFan = document.getElementById('gauge-fan');
  const gaugeLine = document.getElementById('gauge-line');
  const gaugeGroup = document.getElementById('gauge-group');

  if (!gaugeFan || !gaugeLine || !gaugeGroup) return;

  gaugeGroup.style.opacity = visible ? '1' : '0';

  const end = positionToCoords(position);
  const startAngle = positionToAngle(position);
  const sweepAngle = 0.02;

  const fanStart = positionToCoords(Math.max(0, position - 0.08));
  const fanEnd = positionToCoords(Math.min(1, position + 0.08));

  const pathData = `M ${CENTER} ${CENTER} L ${fanStart.x} ${fanStart.y} A ${RADIUS} ${RADIUS} 0 0 1 ${fanEnd.x} ${fanEnd.y} Z`;
  gaugeFan.setAttribute('d', pathData);
  gaugeLine.setAttribute('x2', end.x);
  gaugeLine.setAttribute('y2', end.y);
}

// Mécanique drag : click/drag puis release = position verrouillée
// Mapping correct viewport -> viewBox (gère le letterboxing SVG)
function getPosFromEvent(e, svg) {
  const rect = svg.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return 0.5;
  const vbW = 400, vbH = 400;
  const scale = Math.min(rect.width / vbW, rect.height / vbH) || 1;
  const offsetX = (rect.width - vbW * scale) / 2;
  const offsetY = (rect.height - vbH * scale) / 2;
  const clientX = e.touches ? e.touches[0].clientX : e.clientX;
  const clientY = e.touches ? e.touches[0].clientY : e.clientY;
  const x = (clientX - rect.left - offsetX) / scale;
  const y = (clientY - rect.top - offsetY) / scale;
  return Math.max(0, Math.min(1, coordsToPosition(x, y)));
}

function setupGaugeAndGuessInteraction() {
  const svg = document.getElementById('circle-svg');
  const zone = document.getElementById('guess-zone');
  if (!svg || !zone) return;

  function onPointerDown(e) {
    e.preventDefault();
    const pos = getPosFromEvent(e, svg);
    const isHintGiver = state.gameState?.hintGiverIndex === state.playerIndex;

    if (state.gameState?.phase === 'gauge' && isHintGiver) {
      state.isDraggingGauge = true;
      state.currentGaugePosition = pos;
      updateGauge(pos, true);
    } else if (state.gameState?.phase === 'guessing' && !isHintGiver) {
      state.isDraggingGuess = true;
      state.currentGuessPosition = pos;
      updateGuessLine(pos, true);
  if (game.btnConfirmGuess) {
    game.btnConfirmGuess.disabled = false;
  }
    }
  }

  function onPointerMove(e) {
    const pos = getPosFromEvent(e, svg);
    if (state.isDraggingGauge) {
      state.currentGaugePosition = pos;
      updateGauge(pos, true);
    } else if (state.isDraggingGuess) {
      state.currentGuessPosition = pos;
      updateGuessLine(pos, true);
    }
  }

  function onPointerUp(e) {
    e.preventDefault();
    let pos;
    if (e.changedTouches?.[0]) {
      const t = e.changedTouches[0];
      pos = getPosFromEvent({ clientX: t.clientX, clientY: t.clientY }, svg);
    } else if (!e.touches?.length && (state.isDraggingGauge || state.isDraggingGuess)) {
      pos = state.isDraggingGauge ? state.currentGaugePosition : state.currentGuessPosition;
    } else {
      pos = getPosFromEvent(e, svg);
    }
    if (state.isDraggingGauge) {
      state.isDraggingGauge = false;
      state.currentGaugePosition = pos ?? state.currentGaugePosition;
      updateGauge(state.currentGaugePosition, true);
    } else if (state.isDraggingGuess) {
      state.isDraggingGuess = false;
      state.currentGuessPosition = pos ?? state.currentGuessPosition;
      updateGuessLine(state.currentGuessPosition, true);
    }
  }

  function docMouseUp() {
    if (state.isDraggingGauge || state.isDraggingGuess) {
      state.isDraggingGauge = false;
      state.isDraggingGuess = false;
    }
  }

  zone.addEventListener('mousedown', onPointerDown);
  zone.addEventListener('mousemove', onPointerMove);
  zone.addEventListener('mouseup', onPointerUp);
  zone.addEventListener('mouseleave', onPointerUp);
  document.addEventListener('mousemove', (e) => {
    if (state.isDraggingGauge || state.isDraggingGuess) onPointerMove(e);
  });
  document.addEventListener('mouseup', docMouseUp);
  zone.addEventListener('touchstart', (e) => onPointerDown(e), { passive: false });
  zone.addEventListener('touchmove', (e) => onPointerMove(e), { passive: false });
  zone.addEventListener('touchend', (e) => onPointerUp(e), { passive: false });
}

function updateGuessLine(position, visible) {
  const guessLine = document.getElementById('guess-line');
  if (!guessLine) return;
  const coords = positionToCoords(position);
  guessLine.setAttribute('x2', coords.x);
  guessLine.setAttribute('y2', coords.y);
  guessLine.setAttribute('opacity', visible ? '1' : '0');
}

// Affichage des phases (selon le rôle du joueur)
function showPhase(phase) {
  Object.values(phasePanels).forEach((p) => p?.classList.add('hidden'));
  const isHintGiver = state.gameState?.hintGiverIndex === state.playerIndex;

  let panel = null;
  if (phase === 'theme' || phase === 'subject' || phase === 'gauge') {
    panel = isHintGiver ? phasePanels[phase] : phasePanels.waiting;
  } else if (phase === 'guessing') {
    panel = !isHintGiver ? phasePanels.guessing : phasePanels.waiting;
  } else if (phase === 'reveal' || phase === 'roundEnd') {
    panel = phasePanels.reveal;
  }

  if (panel) panel.classList.remove('hidden');
}

// Mise à jour de l'UI selon l'état du jeu
function renderGameState(gs, players) {
  state.gameState = gs;
  state.players = players || state.players;

  game.score1.textContent = `${players?.[0]?.pseudo || 'Joueur 1'}: ${players?.[0]?.score ?? 0} pts`;
  game.score2.textContent = `${players?.[1]?.pseudo || 'Joueur 2'}: ${players?.[1]?.score ?? 0} pts`;

  game.themeText.textContent = gs.theme || '—';
  game.subjectText.textContent = gs.subject || '—';

  const isHintGiver = gs.hintGiverIndex === state.playerIndex;

  showPhase(gs.phase);

  switch (gs.phase) {
    case 'theme':
      game.themeInput.value = gs.theme || '';
      game.themeInput.focus();
      break;
    case 'subject':
      game.subjectInput.value = gs.subject || '';
      game.subjectInput.focus();
      break;
    case 'gauge':
      state.currentGaugePosition = 0.5;
      state.isDraggingGauge = false;
      updateGauge(0.5, isHintGiver);
      game.btnConfirmGauge.disabled = false;
      updateGuessLine(0.5, false);
      document.getElementById('score-zones-layer')?.setAttribute('opacity', '0');
      break;
    case 'guessing':
      state.currentGuessPosition = null;
      state.isDraggingGuess = false;
      updateGauge(gs.gaugePosition ?? 0.5, false);
      updateGuessLine(0.5, false);
      if (game.btnConfirmGuess) game.btnConfirmGuess.disabled = true;
      document.getElementById('score-zones-layer')?.setAttribute('opacity', '0');
      break;
    case 'reveal':
    case 'roundEnd':
      updateGauge(gs.gaugePosition ?? 0.5, true);
      drawScoreZones(gs.gaugePosition ?? 0.5);
      const guessLine = document.getElementById('guess-line');
      if (guessLine && gs.guessPosition != null) {
        const guessCoords = positionToCoords(gs.guessPosition);
        guessLine.setAttribute('x2', guessCoords.x);
        guessLine.setAttribute('y2', guessCoords.y);
        guessLine.setAttribute('opacity', '1');
      } else if (guessLine) {
        guessLine.setAttribute('opacity', '0');
      }
      const pts = gs.lastScore ?? 0;
      game.revealScoreText.textContent = pts > 0
        ? `+${pts} point${pts > 1 ? 's' : ''} ! Passe à la manche suivante.`
        : '0 point. Passe à la manche suivante.';
      break;
    default:
      updateGauge(0.5, false);
  }
}

// Événements
lobby.btnCreate.addEventListener('click', () => {
  lobby.error.classList.add('hidden');
  const pseudo = lobby.pseudoInput.value.trim() || 'Joueur 1';
  socket.emit('create-room', { pseudo });
});

lobby.btnJoin.addEventListener('click', () => {
  lobby.error.classList.add('hidden');
  const code = lobby.roomCodeInput.value.trim().toUpperCase();
  const pseudo = lobby.pseudoInput.value.trim() || 'Joueur';
  if (!code) {
    lobby.error.textContent = 'Entre le code du salon';
    lobby.error.classList.remove('hidden');
    return;
  }
  socket.emit('join-room', { code, pseudo });
});

lobby.roomCodeInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') lobby.btnJoin.click();
});

game.btnTheme?.addEventListener('click', () => {
  socket.emit('set-theme', { theme: game.themeInput.value.trim() });
});

game.themeInput?.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') game.btnTheme?.click();
});

game.btnSkipTheme?.addEventListener('click', () => {
  socket.emit('set-theme', { theme: '' });
});

game.btnSubject?.addEventListener('click', () => {
  socket.emit('set-subject', { subject: game.subjectInput.value.trim() });
});

game.subjectInput?.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') game.btnSubject?.click();
});

game.btnSkipSubject?.addEventListener('click', () => {
  socket.emit('set-subject', { subject: '' });
});

game.btnConfirmGauge?.addEventListener('click', () => {
  const pos = Number(state.currentGaugePosition);
  if (Number.isNaN(pos)) return;
  socket.emit('confirm-gauge', { position: pos });
});

game.btnConfirmGuess?.addEventListener('click', () => {
  if (state.currentGuessPosition == null) return;
  const pos = Number(state.currentGuessPosition);
  if (Number.isNaN(pos)) return;
  socket.emit('submit-guess', { position: pos });
});

game.btnNewRound.addEventListener('click', () => socket.emit('new-round'));
game.btnNewRound2.addEventListener('click', () => socket.emit('new-round'));

game.btnChat.addEventListener('click', sendChat);
game.chatInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') sendChat();
});

function sendChat() {
  const msg = game.chatInput.value.trim();
  if (!msg) return;
  socket.emit('chat-message', { message: msg });
  game.chatInput.value = '';
}

// Socket events
socket.on('room-created', ({ code, playerIndex, players }) => {
  state.roomCode = code;
  state.playerIndex = playerIndex ?? 0;
  state.players = players || [];
  screens.lobby.classList.remove('active');
  screens.waiting.classList.add('active');
  waiting.roomCodeDisplay.textContent = code;
  waiting.player1.textContent = state.players[0]?.pseudo || lobby.pseudoInput.value.trim() || 'Joueur 1';
  waiting.player2.textContent = state.players[1]?.pseudo || 'En attente...';
});

socket.on('join-error', ({ message }) => {
  lobby.error.textContent = message;
  lobby.error.classList.remove('hidden');
});

socket.on('room-joined', ({ code, playerIndex, gameState, players }) => {
  state.roomCode = code;
  state.playerIndex = playerIndex;
  state.players = players;
  screens.lobby.classList.remove('active');
  screens.waiting.classList.add('active');
  waiting.roomCodeDisplay.textContent = code;
  waiting.player1.textContent = players[0]?.pseudo || '—';
  waiting.player2.textContent = players[1]?.pseudo || 'En attente...';
});

socket.on('player-joined', ({ players }) => {
  state.players = players;
  waiting.player1.textContent = players[0]?.pseudo || '—';
  waiting.player2.textContent = players[1]?.pseudo || 'En attente...';
});

socket.on('game-ready', () => {
  const hint = document.getElementById('waiting-hint');
  const btnStart = document.getElementById('btn-start-game');
  if (state.playerIndex === 0) {
    hint.textContent = 'Tout le monde est là !';
    btnStart?.classList.remove('hidden');
  } else {
    hint.textContent = 'En attente du créateur pour démarrer...';
  }
});

document.getElementById('btn-start-game')?.addEventListener('click', () => {
  socket.emit('start-game');
});

document.getElementById('btn-copy-code')?.addEventListener('click', async () => {
  const code = waiting.roomCodeDisplay?.textContent;
  if (!code) return;
  try {
    await navigator.clipboard.writeText(code);
    const btn = document.getElementById('btn-copy-code');
    const icon = btn?.querySelector('.clipboard-icon');
    if (icon) {
      icon.textContent = '✓';
      setTimeout(() => { icon.textContent = '📋'; }, 1500);
    }
  } catch {
    // Fallback pour navigateurs anciens
    const textarea = document.createElement('textarea');
    textarea.value = code;
    document.body.appendChild(textarea);
    textarea.select();
    document.execCommand('copy');
    document.body.removeChild(textarea);
  }
});

socket.on('game-state', ({ gameState, players }) => {
  screens.waiting.classList.remove('active');
  screens.game.classList.add('active');
  renderGameState(gameState, players);
});

socket.on('gauge-preview', () => {
  // Le devineur ne doit jamais voir la jauge avant la révélation
});

socket.on('chat-message', ({ pseudo, message }) => {
  const div = document.createElement('div');
  div.className = 'chat-msg';
  div.innerHTML = `<span class="author">${escapeHtml(pseudo)}:</span>${escapeHtml(message)}`;
  game.chatMessages.appendChild(div);
  game.chatMessages.scrollTop = game.chatMessages.scrollHeight;
});

socket.on('player-left', ({ players }) => {
  state.players = players;
  if (players.length < 2) {
    screens.game.classList.remove('active');
    screens.waiting.classList.add('active');
    waiting.player2.textContent = 'En attente...';
  }
});

function escapeHtml(s) {
  const div = document.createElement('div');
  div.textContent = s;
  return div.innerHTML;
}

// Dessine l'éventail des zones au reveal - comme la jauge (wedges depuis le centre)
// Mêmes seuils que le serveur : 0.08, 0.16, 0.24, 0.32
// ClipPath semicircle garantit que rien ne dépasse
function drawScoreZones(gaugePosition) {
  const layer = document.getElementById('score-zones-layer');
  if (!layer) return;
  layer.innerHTML = '';

  const ZONES = [
    { r: 0.50, fill: 'rgba(74, 222, 128, 0.15)', label: '+1' },
    { r: 0.38, fill: 'rgba(74, 222, 128, 0.28)', label: '+2' },
    { r: 0.25, fill: 'rgba(74, 222, 128, 0.42)', label: '+3' },
    { r: 0.12, fill: 'rgba(74, 222, 128, 0.6)', label: '+4' },
  ];
  for (let i = 0; i < ZONES.length; i++) {
    const { r, fill, label } = ZONES[i];
    const startPos = Math.max(0, gaugePosition - r);
    const endPos = Math.min(1, gaugePosition + r);
    const p1 = positionToCoords(startPos);
    const p2 = positionToCoords(endPos);
    const largeArc = (endPos - startPos) > 0.5 ? 1 : 0;
    const path = `M ${CENTER} ${CENTER} L ${p1.x} ${p1.y} A ${RADIUS} ${RADIUS} 0 ${largeArc} 1 ${p2.x} ${p2.y} Z`;

    const pathEl = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    pathEl.setAttribute('d', path);
    pathEl.setAttribute('fill', fill);
    pathEl.setAttribute('stroke', 'rgba(255,255,255,0.3)');
    pathEl.setAttribute('stroke-width', '1');
    layer.appendChild(pathEl);

    const midPos = gaugePosition - r * 0.6;
    const labelPos = positionToCoords(Math.max(0.05, Math.min(0.95, midPos)));
    const labelEl = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    labelEl.setAttribute('x', labelPos.x);
    labelEl.setAttribute('y', labelPos.y);
    labelEl.setAttribute('text-anchor', 'middle');
    labelEl.setAttribute('fill', 'white');
    labelEl.setAttribute('font-size', '10');
    labelEl.setAttribute('font-weight', 'bold');
    labelEl.setAttribute('stroke', 'rgba(0,0,0,0.4)');
    labelEl.setAttribute('stroke-width', '1');
    labelEl.textContent = label;
    layer.appendChild(labelEl);
  }

  layer.setAttribute('opacity', '1');
}

// Chat repliable sur mobile
function setupChatToggle() {
  const panel = document.getElementById('chat-panel');
  const header = document.getElementById('chat-header');
  if (!panel || !header) return;

  const isMobile = () => window.matchMedia('(max-width: 768px)').matches;

  header.addEventListener('click', () => {
    if (!isMobile()) return;
    panel.classList.toggle('chat-collapsed');
    panel.classList.toggle('chat-expanded');
    const expanded = panel.classList.contains('chat-expanded');
    header.setAttribute('aria-expanded', expanded);
    header.setAttribute('aria-label', expanded ? 'Fermer le chat' : 'Ouvrir le chat');
  });

  header.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      header.click();
    }
  });

  if (isMobile()) {
    panel.classList.add('chat-collapsed');
    panel.classList.remove('chat-expanded');
  } else {
    panel.classList.remove('chat-collapsed');
    panel.classList.add('chat-expanded');
  }
}

// Init
initStars();
setupGaugeAndGuessInteraction();
setupChatToggle();

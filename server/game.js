/**
 * Logique métier du jeu du demi-cercle
 */

import { rooms, getInitialGameState, calculateScore } from './rooms.js';

/**
 * Passe à la phase suivante
 * @param {string} roomCode
 */
export function advancePhase(roomCode) {
  const room = rooms.get(roomCode);
  if (!room) return null;

  const { gameState } = room;
  const phases = ['lobby', 'theme', 'subject', 'gauge', 'guessing', 'reveal', 'roundEnd'];

  const currentIndex = phases.indexOf(gameState.phase);
  if (currentIndex === -1) return room;

  const nextPhase = phases[(currentIndex + 1) % phases.length];
  gameState.phase = nextPhase;

  return room;
}

/**
 * Démarre une nouvelle manche
 * @param {string} roomCode
 */
export function startNewRound(roomCode) {
  const room = rooms.get(roomCode);
  if (!room || room.players.length !== 2) return null;

  const { gameState } = room;
  gameState.round += 1;
  gameState.themeRound = (gameState.themeRound + 1) % 2;

  // Nouveau thème tous les 2 tours
  if (gameState.themeRound === 0) {
    gameState.theme = '';
    gameState.phase = 'theme';
  } else {
    gameState.phase = 'subject';
  }

  gameState.subject = '';
  gameState.gaugePosition = null;
  gameState.guessPosition = null;

  // Alternance des rôles
  gameState.hintGiverIndex = (gameState.hintGiverIndex + 1) % 2;

  return room;
}

/**
 * Démarre la première manche
 * @param {string} roomCode
 */
export function startFirstRound(roomCode) {
  const room = rooms.get(roomCode);
  if (!room || room.players.length !== 2) return null;

  const { gameState } = room;
  gameState.round = 1;
  gameState.themeRound = 0;
  gameState.phase = 'theme';
  gameState.hintGiverIndex = 0;

  return room;
}

/**
 * Met à jour le thème
 * @param {string} roomCode
 * @param {string} theme
 */
export function setTheme(roomCode, theme) {
  const room = rooms.get(roomCode);
  if (!room) return null;

  room.gameState.theme = (theme || '').trim().slice(0, 100);
  room.gameState.phase = 'subject';
  return room;
}

/**
 * Met à jour le sujet
 * @param {string} roomCode
 * @param {string} subject
 */
export function setSubject(roomCode, subject) {
  const room = rooms.get(roomCode);
  if (!room) return null;

  room.gameState.subject = (subject || '').trim().slice(0, 200);
  room.gameState.phase = 'gauge';
  return room;
}

/**
 * Confirme la position de la jauge
 * @param {string} roomCode
 * @param {number} position - 0 à 1
 */
export function confirmGauge(roomCode, position) {
  const room = rooms.get(String(roomCode || '').toUpperCase());
  if (!room) return null;

  const pos = Math.max(0, Math.min(1, Number(position)));
  if (Number.isNaN(pos)) return room;
  room.gameState.gaugePosition = pos;
  room.gameState.phase = 'guessing';
  return room;
}

/**
 * Enregistre la tentative du devineur
 * @param {string} roomCode
 * @param {number} position - 0 à 1
 */
export function submitGuess(roomCode, position) {
  const room = rooms.get(String(roomCode || '').toUpperCase());
  if (!room) return null;

  const pos = Math.max(0, Math.min(1, Number(position)));
  if (Number.isNaN(pos)) return room;

  const actual = Number(room.gameState.gaugePosition);
  if (Number.isNaN(actual)) return room;

  room.gameState.guessPosition = pos;
  room.gameState.phase = 'reveal';

  const { points, zone } = calculateScore(actual, pos);
  room.gameState.lastScore = points;
  room.gameState.lastScoreZone = zone;

  const guesserIndex = (room.gameState.hintGiverIndex + 1) % 2;
  room.players[guesserIndex].score += points;

  return room;
}

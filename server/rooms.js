/**
 * Gestion des salons de jeu
 * Scalable: peut être remplacé par Redis pour multi-instance
 */

import { customAlphabet } from 'nanoid';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 6;
const generateCode = customAlphabet(ALPHABET, CODE_LENGTH);

/** @type {Map<string, Room>} */
export const rooms = new Map();

/**
 * @typedef {Object} Player
 * @property {string} id - socket id
 * @property {string} pseudo
 * @property {number} score
 */

/**
 * @typedef {Object} Room
 * @property {string} code
 * @property {Player[]} players
 * @property {Object} gameState
 * @property {number} createdAt
 */

/**
 * Crée un nouveau salon
 * @returns {Room}
 */
export function createRoom() {
  let code;
  do {
    code = generateCode();
  } while (rooms.has(code));

  const room = {
    code,
    players: [],
    gameState: getInitialGameState(),
    createdAt: Date.now(),
  };
  rooms.set(code, room);
  return room;
}

/**
 * Rejoint un salon existant
 * @param {string} code
 * @returns {Room|null}
 */
export function joinRoom(code) {
  const room = rooms.get(code?.toUpperCase());
  if (!room || room.players.length >= 2) return null;
  return room;
}

/**
 * État initial du jeu
 */
export function getInitialGameState() {
  return {
    phase: 'lobby', // lobby | theme | subject | gauge | guessing | reveal | roundEnd
    round: 0,
    themeRound: 0, // 0 ou 1 dans un cycle de 2
    theme: '',
    subject: '',
    gaugePosition: null, // 0-1 (0=meilleure, 1=pire)
    guessPosition: null,
    lastScore: null,
    lastScoreZone: null,
    hintGiverIndex: 0,
    scores: [0, 0],
  };
}

/**
 * Zones de score : centre +4, puis +3, +2, +1, au-delà 0
 * Seuils (écart max) : très généreux pour debug
 */
const SCORE_ZONES = [
  { maxDiff: 0.12, points: 3 },
  { maxDiff: 0.25, points: 2 },
  { maxDiff: 0.38, points: 1 },
  { maxDiff: 0.50, points: 0 },
];

/**
 * Calcule le score basé sur la précision du devineur
 * @param {number} actual - position réelle (0-1)
 * @param {number} guess - position devinée (0-1)
 * @returns {{ points: number, zone: number }}
 */
export function calculateScore(actual, guess) {
  const diff = Math.abs(actual - guess);
  for (const z of SCORE_ZONES) {
    if (diff <= z.maxDiff) {
      return { points: z.points, zone: z.points };
    }
  }
  return { points: 0, zone: 0 };
}

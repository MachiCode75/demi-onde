/**
 * Serveur du Jeu du demi-cercle
 * Prêt pour déploiement (Railway, Render, Heroku, etc.)
 */

import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { createRoom, joinRoom, rooms } from './rooms.js';
import {
  startFirstRound,
  startNewRound,
  setTheme,
  setSubject,
  confirmGauge,
  submitGuess,
} from './game.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 3000;
const isProd = process.env.NODE_ENV === 'production';

const app = express();
const httpServer = createServer(app);

const io = new Server(httpServer, {
  cors: isProd ? false : { origin: '*' },
  pingTimeout: 60000,
  pingInterval: 25000,
});

// Servir les fichiers statiques
app.use(express.static(join(__dirname, '..', 'public')));

// Route principale
app.get('/', (req, res) => {
  res.sendFile(join(__dirname, '..', 'public', 'index.html'));
});

// API légère pour vérifier le statut (health check)
app.get('/health', (req, res) => {
  res.json({ ok: true, rooms: rooms.size });
});

// Gestion des connexions Socket.io
io.on('connection', (socket) => {
  let currentRoomCode = null;
  let playerIndex = -1;

  socket.on('create-room', ({ pseudo }) => {
    const room = createRoom();
    currentRoomCode = room.code;
    playerIndex = 0;

    room.players.push({
      id: socket.id,
      pseudo: (pseudo || 'Joueur 1').trim().slice(0, 20),
      score: 0,
    });

    socket.join(currentRoomCode);
    socket.emit('room-created', {
      code: room.code,
      playerIndex: 0,
      players: room.players.map((p) => ({ pseudo: p.pseudo, score: p.score })),
    });
  });

  socket.on('join-room', ({ code, pseudo }) => {
    const room = joinRoom(code);
    if (!room) {
      socket.emit('join-error', { message: 'Salon introuvable ou complet' });
      return;
    }

    currentRoomCode = room.code.toUpperCase();
    playerIndex = room.players.length;

    room.players.push({
      id: socket.id,
      pseudo: (pseudo || `Joueur ${playerIndex + 1}`).trim().slice(0, 20),
      score: 0,
    });

    socket.join(currentRoomCode);
    socket.emit('room-joined', {
      code: currentRoomCode,
      playerIndex,
      gameState: room.gameState,
      players: room.players.map((p) => ({ pseudo: p.pseudo, score: p.score })),
    });

    io.to(currentRoomCode).emit('player-joined', {
      players: room.players.map((p) => ({ pseudo: p.pseudo, score: p.score })),
    });

    if (room.players.length === 2) {
      io.to(currentRoomCode).emit('game-ready');
    }
  });

  socket.on('set-pseudo', ({ pseudo }) => {
    if (!currentRoomCode || playerIndex < 0) return;
    const room = rooms.get(currentRoomCode);
    if (!room || !room.players[playerIndex]) return;

    room.players[playerIndex].pseudo = (pseudo || '').trim().slice(0, 20);
    io.to(currentRoomCode).emit('player-joined', {
      players: room.players.map((p) => ({ pseudo: p.pseudo, score: p.score })),
    });
  });

  socket.on('start-game', () => {
    if (!currentRoomCode) return;
    const room = rooms.get(currentRoomCode);
    if (!room || room.players.length !== 2) return;

    startFirstRound(currentRoomCode);
    io.to(currentRoomCode).emit('game-state', {
      gameState: room.gameState,
      players: room.players.map((p) => ({ pseudo: p.pseudo, score: p.score })),
    });
  });

  socket.on('set-theme', ({ theme }) => {
    if (!currentRoomCode) return;
    const room = rooms.get(currentRoomCode);
    if (!room) return;
    if (room.gameState.hintGiverIndex !== playerIndex) return;

    setTheme(currentRoomCode, theme);
    io.to(currentRoomCode).emit('game-state', {
      gameState: room.gameState,
      players: room.players.map((p) => ({ pseudo: p.pseudo, score: p.score })),
    });
  });

  socket.on('set-subject', ({ subject }) => {
    if (!currentRoomCode) return;
    const room = rooms.get(currentRoomCode);
    if (!room) return;
    if (room.gameState.hintGiverIndex !== playerIndex) return;

    setSubject(currentRoomCode, subject);
    io.to(currentRoomCode).emit('game-state', {
      gameState: room.gameState,
      players: room.players.map((p) => ({ pseudo: p.pseudo, score: p.score })),
    });
  });

  socket.on('gauge-move', ({ position }) => {
    if (!currentRoomCode) return;
    const room = rooms.get(currentRoomCode);
    if (!room) return;
    if (room.gameState.hintGiverIndex !== playerIndex) return;
    if (room.gameState.phase !== 'gauge') return;

    socket.to(currentRoomCode).emit('gauge-preview', { position });
  });

  socket.on('confirm-gauge', ({ position }) => {
    if (!currentRoomCode) return;
    const room = rooms.get(currentRoomCode.toUpperCase());
    if (!room) return;
    if (room.gameState.hintGiverIndex !== playerIndex) return;

    confirmGauge(currentRoomCode?.toUpperCase(), Number(position));
    io.to(currentRoomCode).emit('game-state', {
      gameState: room.gameState,
      players: room.players.map((p) => ({ pseudo: p.pseudo, score: p.score })),
    });
  });

  socket.on('submit-guess', ({ position }) => {
    if (!currentRoomCode) return;
    const room = rooms.get(currentRoomCode.toUpperCase());
    if (!room) return;
    if (room.gameState.hintGiverIndex === playerIndex) return;

    submitGuess(currentRoomCode?.toUpperCase(), Number(position));
    io.to(currentRoomCode).emit('game-state', {
      gameState: room.gameState,
      players: room.players.map((p) => ({ pseudo: p.pseudo, score: p.score })),
    });
  });

  socket.on('new-round', () => {
    if (!currentRoomCode) return;
    const room = rooms.get(currentRoomCode);
    if (!room) return;

    startNewRound(currentRoomCode);
    io.to(currentRoomCode).emit('game-state', {
      gameState: room.gameState,
      players: room.players.map((p) => ({ pseudo: p.pseudo, score: p.score })),
    });
  });

  socket.on('chat-message', ({ message }) => {
    if (!currentRoomCode) return;
    const room = rooms.get(currentRoomCode);
    if (!room || !room.players[playerIndex]) return;

    const pseudo = room.players[playerIndex].pseudo;
    io.to(currentRoomCode).emit('chat-message', {
      pseudo,
      message: (message || '').trim().slice(0, 500),
      timestamp: Date.now(),
    });
  });

  socket.on('disconnect', () => {
    if (!currentRoomCode) return;
    const room = rooms.get(currentRoomCode);
    if (!room) return;

    room.players = room.players.filter((p) => p.id !== socket.id);
    if (room.players.length === 0) {
      rooms.delete(currentRoomCode);
    } else {
      io.to(currentRoomCode).emit('player-left', {
        players: room.players.map((p) => ({ pseudo: p.pseudo, score: p.score })),
      });
    }
  });
});

httpServer.listen(PORT, () => {
  console.log(`Jeu du demi-cercle - Serveur sur le port ${PORT}`);
});

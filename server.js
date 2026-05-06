const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const fs = require('fs');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

// 當使用 pkg 打包時，__dirname 指向虛擬檔案系統，我們需要指向執行檔所在的目錄
const rootDir = process.pkg ? path.dirname(process.execPath) : __dirname;

app.use(express.static(path.join(rootDir, 'public')));

const DATA_DIR = path.join(rootDir, 'data');
const DATA_FILE = path.join(DATA_DIR, 'records.json');

function loadRecords() {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    if (!fs.existsSync(DATA_FILE)) fs.writeFileSync(DATA_FILE, '{}');
    return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  } catch (e) { return {}; }
}

function saveRecords(records) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(records, null, 2));
}

function getPlayerName(grade, cls, seat) {
  return `${grade}年${cls}班${seat}號`;
}

// rooms: { roomId: { id, players:[{socketId,key,name,index,alive}], admin, status } }
const rooms = {};
const playerRoom = {}; // socketId -> roomId
let waitingRoomId = null;

function genRoomId() {
  return Math.random().toString(36).substr(2, 6).toUpperCase();
}

function broadcastRoomInfo(room) {
  io.to(room.id).emit('roomUpdate', {
    roomId: room.id,
    players: room.players.map(p => ({ name: p.name, key: p.key, index: p.index })),
    admin: room.admin,
    status: room.status,
  });
}

function broadcastRoomList() {
  const list = Object.values(rooms)
    .filter(r => r.status === 'waiting')
    .map(r => ({ id: r.id, count: r.players.length, status: r.status }));
  io.emit('roomList', list);
}

function checkGameEnd(room) {
  if (room.status !== 'playing') return;
  const alive = room.players.filter(p => p.alive);
  if (alive.length > 1) return;

  room.status = 'ended';
  const winner = alive[0] || null;

  const records = loadRecords();
  room.players.forEach(p => {
    if (!records[p.key]) records[p.key] = { name: p.name, wins: 0, losses: 0 };
    records[p.key].name = p.name;
    if (winner && p.key === winner.key) records[p.key].wins++;
    else records[p.key].losses++;
  });
  saveRecords(records);

  io.to(room.id).emit('gameOver', {
    winner: winner ? { name: winner.name, index: winner.index } : null,
  });

  setTimeout(() => {
    if (rooms[room.id]) {
      room.players.forEach(p => delete playerRoom[p.socketId]);
      delete rooms[room.id];
    }
  }, 30000);
}

io.on('connection', socket => {
  console.log('[連線]', socket.id);

  socket.on('login', ({ grade, cls, seat }) => {
    const key = `${grade}-${cls}-${seat}`;
    const name = getPlayerName(grade, cls, seat);
    socket.playerKey = key;
    socket.playerName = name;
    socket.emit('loginOk', { key, name });
  });

  socket.on('getRooms', () => {
    const list = Object.values(rooms)
      .filter(r => r.status === 'waiting')
      .map(r => ({ id: r.id, count: r.players.length, status: r.status }));
    socket.emit('roomList', list);
  });

  socket.on('createRoom', () => {
    if (!socket.playerKey) return;
    if (playerRoom[socket.id]) return;

    const roomId = genRoomId();
    rooms[roomId] = { id: roomId, players: [], admin: null, status: 'waiting' };
    joinSpecificRoom(socket, roomId);
    broadcastRoomList();
  });

  socket.on('joinRoom', (roomId) => {
    if (!socket.playerKey) return;
    if (playerRoom[socket.id]) return;
    joinSpecificRoom(socket, roomId);
  });

  function joinSpecificRoom(socket, roomId) {
    const room = rooms[roomId];
    if (!room || room.status !== 'waiting' || room.players.length >= 3) {
      socket.emit('joinError', '房間不存在、已滿或已開始遊戲');
      return;
    }

    const idx = room.players.length;
    room.players.push({ socketId: socket.id, key: socket.playerKey, name: socket.playerName, index: idx, alive: true });
    if (!room.admin) room.admin = socket.id;
    playerRoom[socket.id] = roomId;
    socket.join(roomId);

    socket.emit('joinedRoom', {
      roomId, myIndex: idx, isAdmin: socket.id === room.admin,
      players: room.players.map(p => ({ name: p.name, key: p.key, index: p.index })),
      admin: room.admin,
    });
    broadcastRoomInfo(room);
    broadcastRoomList();
  }

  socket.on('leaveRoom', () => {
    handleLeave(socket);
  });

  function handleLeave(socket) {
    const roomId = playerRoom[socket.id];
    if (!roomId) return;
    const room = rooms[roomId];
    if (!room) { delete playerRoom[socket.id]; return; }

    const pi = room.players.findIndex(p => p.socketId === socket.id);
    if (pi === -1) { delete playerRoom[socket.id]; return; }
    const player = room.players[pi];

    if (room.status === 'waiting') {
      room.players.splice(pi, 1);
      room.players.forEach((p, i) => p.index = i);
      delete playerRoom[socket.id];
      socket.leave(roomId);
      
      if (room.players.length === 0) {
        delete rooms[roomId];
      } else {
        if (room.admin === socket.id) {
          room.admin = room.players[0].socketId;
        }
        broadcastRoomInfo(room);
      }
      broadcastRoomList();
    } else if (room.status === 'playing') {
      player.alive = false;
      delete playerRoom[socket.id];
      socket.leave(roomId);
      io.to(roomId).emit('playerEliminated', { index: player.index, name: player.name, disconnected: true });
      checkGameEnd(room);
    }
  }

  socket.on('startGame', () => {
    const roomId = playerRoom[socket.id];
    if (!roomId) return;
    const room = rooms[roomId];
    if (!room || room.status !== 'waiting' || socket.id !== room.admin) return;
    if (room.players.length < 2) return;

    room.status = 'playing';
    broadcastRoomList();

    io.to(roomId).emit('gameStart', {
      players: room.players.map(p => ({ name: p.name, key: p.key, index: p.index })),
    });
  });

  socket.on('boardUpdate', data => {
    const roomId = playerRoom[socket.id];
    if (roomId) socket.to(roomId).emit('boardUpdate', data);
  });

  socket.on('sendGarbage', ({ lines }) => {
    const roomId = playerRoom[socket.id];
    if (!roomId) return;
    const room = rooms[roomId];
    if (!room || room.status !== 'playing') return;
    const me = room.players.find(p => p.socketId === socket.id);
    room.players.filter(p => p.socketId !== socket.id && p.alive)
      .forEach(t => io.to(t.socketId).emit('receiveGarbage', { lines, fromName: me?.name }));
  });

  socket.on('playerDead', () => {
    const roomId = playerRoom[socket.id];
    if (!roomId) return;
    const room = rooms[roomId];
    if (!room || room.status !== 'playing') return;
    const player = room.players.find(p => p.socketId === socket.id);
    if (player && player.alive) {
      player.alive = false;
      io.to(roomId).emit('playerEliminated', { index: player.index, name: player.name });
      checkGameEnd(room);
    }
  });

  socket.on('getLeaderboard', () => {
    const records = loadRecords();
    const board = Object.entries(records).map(([key, d]) => ({
      key, name: d.name, wins: d.wins || 0, losses: d.losses || 0,
    })).sort((a, b) => b.wins !== a.wins ? b.wins - a.wins : a.losses - b.losses);
    socket.emit('leaderboard', board);
  });

  socket.on('disconnect', () => {
    console.log('[離線]', socket.id);
    handleLeave(socket);
  });
});

const PORT = process.env.PORT || 8009;
server.listen(PORT, () => console.log(`🎮 俄羅斯方塊伺服器啟動: http://localhost:${PORT}`));

const Pusher = require('pusher');

const pusher = new Pusher({
  appId: process.env.PUSHER_APP_ID,
  key: process.env.PUSHER_KEY,
  secret: process.env.PUSHER_SECRET,
  cluster: process.env.PUSHER_CLUSTER,
  useTLS: true
});

// Import rooms from create-room (in production, use shared database)
const rooms = require('/create-room').rooms || new Map();

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { roomCode, playerName } = req.body;

    if (!roomCode || !playerName) {
      return res.status(400).json({ error: 'Room code and player name are required' });
    }

    const room = rooms.get(roomCode.toUpperCase());
    
    if (!room) {
      return res.status(404).json({ error: 'Room not found' });
    }

    if (room.gameState === 'playing') {
      return res.status(400).json({ error: 'Game is already in progress' });
    }

    if (room.players.length >= 4) {
      return res.status(400).json({ error: 'Room is full' });
    }

    const playerId = `player_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    
    const newPlayer = {
      id: playerId,
      name: playerName.trim(),
      score: 0,
      isHost: false,
      isReady: false
    };

    room.players.push(newPlayer);

    // Notify all players in the room about the new player
    await pusher.trigger(`room-${roomCode}`, 'player-joined', {
      player: newPlayer,
      players: room.players,
      roomCode: roomCode
    });

    res.status(200).json({
      success: true,
      playerId,
      room: {
        code: roomCode,
        players: room.players,
        gameState: room.gameState
      }
    });
  } catch (error) {
    console.error('Join room error:', error);
    res.status(500).json({ error: 'Failed to join room' });
  }
}
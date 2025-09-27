const Pusher = require('pusher');

const pusher = new Pusher({
  appId: process.env.PUSHER_APP_ID,
  key: process.env.PUSHER_KEY,
  secret: process.env.PUSHER_SECRET,
  cluster: process.env.PUSHER_CLUSTER,
  useTLS: true
});

// Simple in-memory storage (use Redis in production)
const rooms = new Map();

function generateRoomCode() {
  return Math.random().toString(36).substring(2, 8).toUpperCase();
}

export default async function handler(req, res) {
  // Handle CORS
  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { playerName } = req.body;

    if (!playerName || playerName.trim().length === 0) {
      return res.status(400).json({ error: 'Player name is required' });
    }

    const roomCode = generateRoomCode();
    const playerId = `player_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    
    const room = {
      code: roomCode,
      host: playerId,
      players: [{
        id: playerId,
        name: playerName.trim(),
        score: 0,
        isHost: true,
        isReady: false
      }],
      gameState: 'waiting', // waiting, playing, finished
      createdAt: Date.now()
    };

    rooms.set(roomCode, room);

    // Set cleanup timer (remove room after 1 hour if empty)
    setTimeout(() => {
      if (rooms.has(roomCode) && rooms.get(roomCode).players.length === 0) {
        rooms.delete(roomCode);
      }
    }, 60 * 60 * 1000);

    res.status(200).json({
      success: true,
      roomCode,
      playerId,
      room: {
        code: roomCode,
        players: room.players,
        gameState: room.gameState
      }
    });
  } catch (error) {
    console.error('Create room error:', error);
    res.status(500).json({ error: 'Failed to create room' });
  }
}
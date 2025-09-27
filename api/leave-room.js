const Pusher = require('pusher');

const pusher = new Pusher({
  appId: process.env.PUSHER_APP_ID,
  key: process.env.PUSHER_KEY,
  secret: process.env.PUSHER_SECRET,
  cluster: process.env.PUSHER_CLUSTER,
  useTLS: true
});

const rooms = require('.create-room').rooms || new Map();

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { roomCode, playerId } = req.body;

    const room = rooms.get(roomCode.toUpperCase());
    
    if (!room) {
      return res.status(404).json({ error: 'Room not found' });
    }

    const playerIndex = room.players.findIndex(p => p.id === playerId);
    
    if (playerIndex === -1) {
      return res.status(404).json({ error: 'Player not found' });
    }

    const leavingPlayer = room.players[playerIndex];
    room.players.splice(playerIndex, 1);

    // If host left, assign new host
    if (leavingPlayer.isHost && room.players.length > 0) {
      room.players[0].isHost = true;
      room.host = room.players[0].id;
    }

    // Notify remaining players
    await pusher.trigger(`room-${roomCode}`, 'player-left', {
      playerId: playerId,
      playerName: leavingPlayer.name,
      players: room.players,
      newHost: room.players.length > 0 ? room.players.find(p => p.isHost) : null
    });

    // Delete room if empty
    if (room.players.length === 0) {
      rooms.delete(roomCode);
    }

    res.status(200).json({
      success: true,
      message: 'Left room successfully'
    });
  } catch (error) {
    console.error('Leave room error:', error);
    res.status(500).json({ error: 'Failed to leave room' });
  }
}
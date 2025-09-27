const Pusher = require('pusher');

const pusher = new Pusher({
  appId: process.env.PUSHER_APP_ID,
  key: process.env.PUSHER_KEY,
  secret: process.env.PUSHER_SECRET,
  cluster: process.env.PUSHER_CLUSTER,
  useTLS: true
});

const rooms = require('/create-room').rooms || new Map();

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { roomCode, playerId, score, wordsDestroyed, lives, level } = req.body;

    const room = rooms.get(roomCode.toUpperCase());
    
    if (!room) {
      return res.status(404).json({ error: 'Room not found' });
    }

    const player = room.players.find(p => p.id === playerId);
    
    if (!player) {
      return res.status(404).json({ error: 'Player not found' });
    }

    // Update player stats
    player.score = score;
    player.wordsDestroyed = wordsDestroyed;
    player.lives = lives;
    player.level = level;

    // Broadcast score update to all players in the room
    await pusher.trigger(`room-${roomCode}`, 'score-updated', {
      playerId: playerId,
      playerName: player.name,
      score: score,
      wordsDestroyed: wordsDestroyed,
      lives: lives,
      level: level,
      players: room.players.map(p => ({
        id: p.id,
        name: p.name,
        score: p.score,
        lives: p.lives,
        level: p.level
      }))
    });

    // Check if player is eliminated
    if (lives <= 0) {
      await pusher.trigger(`room-${roomCode}`, 'player-eliminated', {
        playerId: playerId,
        playerName: player.name,
        finalScore: score
      });

      // Check if game should end (only one player left)
      const alivePlayers = room.players.filter(p => p.lives > 0);
      if (alivePlayers.length <= 1) {
        room.gameState = 'finished';
        
        await pusher.trigger(`room-${roomCode}`, 'game-ended', {
          winner: alivePlayers[0] || null,
          finalScores: room.players.map(p => ({
            name: p.name,
            score: p.score,
            wordsDestroyed: p.wordsDestroyed
          })).sort((a, b) => b.score - a.score)
        });
      }
    }

    res.status(200).json({
      success: true,
      message: 'Score updated successfully'
    });
  } catch (error) {
    console.error('Update score error:', error);
    res.status(500).json({ error: 'Failed to update score' });
  }
}

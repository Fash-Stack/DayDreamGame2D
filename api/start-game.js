const Pusher = require('pusher');

const pusher = new Pusher({
  appId: process.env.PUSHER_APP_ID,
  key: process.env.PUSHER_KEY,
  secret: process.env.PUSHER_SECRET,
  cluster: process.env.PUSHER_CLUSTER,
  useTLS: true
});

const rooms = require('./create-room').rooms || new Map();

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

    const player = room.players.find(p => p.id === playerId);
    
    if (!player || !player.isHost) {
      return res.status(403).json({ error: 'Only the host can start the game' });
    }

    if (room.players.length < 2) {
      return res.status(400).json({ error: 'Need at least 2 players to start' });
    }

    room.gameState = 'playing';

    // Generate synchronized word list for all players
    const gameWords = generateGameWords(50); // Generate 50 words for the game

    // Notify all players to start the game
    await pusher.trigger(`room-${roomCode}`, 'game-started', {
      gameWords: gameWords,
      players: room.players,
      startTime: Date.now()
    });

    res.status(200).json({
      success: true,
      message: 'Game started successfully'
    });
  } catch (error) {
    console.error('Start game error:', error);
    res.status(500).json({ error: 'Failed to start game' });
  }
}

function generateGameWords(count) {
  const wordLists = [
    ['ninja', 'sword', 'fast', 'type', 'code', 'react', 'game', 'fun', 'word', 'key'],
    ['javascript', 'typescript', 'component', 'function', 'variable', 'element', 'method'],
    ['programming', 'development', 'algorithm', 'interface', 'optimization', 'framework'],
    ['challenging', 'professional', 'sophisticated', 'implementation', 'architecture', 'asynchronous']
  ];
  
  const allWords = wordLists.flat();
  const gameWords = [];
  
  for (let i = 0; i < count; i++) {
    gameWords.push({
      id: i,
      text: allWords[Math.floor(Math.random() * allWords.length)],
      spawnTime: i * 2000, // Spawn every 2 seconds
      x: Math.random() * 80 + 10
    });
  }
  
  return gameWords;
}

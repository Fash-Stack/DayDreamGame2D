// Add this to your HTML head section (replace the existing multiplayer JavaScript)

// Environment configuration
const CONFIG = {
    // Replace these with your actual values
    PUSHER_KEY: 'your_pusher_key',
    PUSHER_CLUSTER: 'your_pusher_cluster',
    API_BASE_URL: 'https://your-app-name.vercel.app/api' // Your Vercel deployment URL
};

// Initialize Pusher (add this script tag to your HTML head)
// <script src="https://js.pusher.com/8.2.0/pusher.min.js"></script>

// Enhanced multiplayer state
let multiplayerState = {
    isConnected: false,
    isHost: false,
    roomCode: null,
    playerName: '',
    playerId: null,
    players: [],
    pusher: null,
    channel: null,
    gameWords: [],
    gameStartTime: null
};

// Initialize Pusher connection
function initializePusher() {
    if (typeof Pusher === 'undefined') {
        console.error('Pusher library not loaded');
        return;
    }

    multiplayerState.pusher = new Pusher(CONFIG.PUSHER_KEY, {
        cluster: CONFIG.PUSHER_CLUSTER,
        encrypted: true
    });

    multiplayerState.pusher.connection.bind('connected', () => {
        console.log('Connected to Pusher');
        multiplayerState.isConnected = true;
        updateMultiplayerUI();
    });

    multiplayerState.pusher.connection.bind('disconnected', () => {
        console.log('Disconnected from Pusher');
        multiplayerState.isConnected = false;
        updateMultiplayerUI();
    });
}

// API helper function
async function apiCall(endpoint, data = {}) {
    try {
        const response = await fetch(`${CONFIG.API_BASE_URL}/${endpoint}`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(data)
        });

        const result = await response.json();
        
        if (!response.ok) {
            throw new Error(result.error || 'API call failed');
        }
        
        return result;
    } catch (error) {
        console.error(`API call failed (${endpoint}):`, error);
        throw error;
    }
}

// Create room function (updated)
async function createRoom() {
    const playerName = document.getElementById('playerName').value.trim();
    if (!playerName) {
        alert('Please enter your ninja name!');
        return;
    }

    if (!multiplayerState.isConnected) {
        alert('Not connected to game servers. Please refresh and try again.');
        return;
    }

    try {
        document.getElementById('connectionStatus').textContent = '🟡 Creating room...';
        
        const result = await apiCall('create-room', { playerName });
        
        multiplayerState.roomCode = result.roomCode;
        multiplayerState.playerName = playerName;
        multiplayerState.playerId = result.playerId;
        multiplayerState.isHost = true;
        multiplayerState.players = result.room.players;

        // Subscribe to room channel
        subscribeToRoom(result.roomCode);
        
        updateMultiplayerUI();
        showRoomInfo();
        
        console.log('Room created successfully:', result.roomCode);
    } catch (error) {
        alert('Failed to create room: ' + error.message);
        document.getElementById('connectionStatus').textContent = '🔴 Failed to create room';
    }
}

// Join room function (updated)
async function joinRoom() {
    const playerName = document.getElementById('playerName').value.trim();
    const roomCode = document.getElementById('roomCode').value.trim();
    
    if (!playerName) {
        alert('Please enter your ninja name!');
        return;
    }
    
    if (!roomCode) {
        alert('Please enter a room code!');
        return;
    }

    if (!multiplayerState.isConnected) {
        alert('Not connected to game servers. Please refresh and try again.');
        return;
    }

    try {
        document.getElementById('connectionStatus').textContent = '🟡 Joining room...';
        
        const result = await apiCall('join-room', { roomCode, playerName });
        
        multiplayerState.roomCode = result.room.code;
        multiplayerState.playerName = playerName;
        multiplayerState.playerId = result.playerId;
        multiplayerState.isHost = false;
        multiplayerState.players = result.room.players;

        // Subscribe to room channel
        subscribeToRoom(result.room.code);
        
        updateMultiplayerUI();
        showRoomInfo();
        
        console.log('Joined room successfully:', result.room.code);
    } catch (error) {
        alert('Failed to join room: ' + error.message);
        document.getElementById('connectionStatus').textContent = '🔴 Failed to join room';
    }
}

// Subscribe to room events
function subscribeToRoom(roomCode) {
    if (multiplayerState.channel) {
        multiplayerState.channel.unbind_all();
        multiplayerState.pusher.unsubscribe(multiplayerState.channel.name);
    }

    multiplayerState.channel = multiplayerState.pusher.subscribe(`room-${roomCode}`);
    
    multiplayerState.channel.bind('player-joined', (data) => {
        multiplayerState.players = data.players;
        showRoomInfo();
        console.log('Player joined:', data.player.name);
    });

    multiplayerState.channel.bind('player-left', (data) => {
        multiplayerState.players = data.players;
        showRoomInfo();
        
        // Check if we became the new host
        if (data.newHost && data.newHost.id === multiplayerState.playerId) {
            multiplayerState.isHost = true;
            showRoomInfo();
        }
        
        console.log('Player left:', data.playerName);
    });

    multiplayerState.channel.bind('game-started', (data) => {
        multiplayerState.gameWords = data.gameWords;
        multiplayerState.gameStartTime = data.startTime;
        multiplayerState.players = data.players;
        
        console.log('Game starting with', data.gameWords.length, 'words');
        startMultiplayerGame();
    });

    multiplayerState.channel.bind('score-updated', (data) => {
        // Update other players' scores in UI
        updateMultiplayerScores(data.players);
    });

    multiplayerState.channel.bind('player-eliminated', (data) => {
        console.log('Player eliminated:', data.playerName, 'Final score:', data.finalScore);
        showPlayerEliminated(data.playerName, data.finalScore);
    });

    multiplayerState.channel.bind('game-ended', (data) => {
        console.log('Game ended. Winner:', data.winner?.name || 'No winner');
        endMultiplayerGame(data.winner, data.finalScores);
    });
}

// Start multiplayer game
async function startMultiplayerGame() {
    if (!multiplayerState.isHost) {
        alert('Only the host can start the game!');
        return;
    }

    try {
        await apiCall('start-game', {
            roomCode: multiplayerState.roomCode,
            playerId: multiplayerState.playerId
        });
        
        console.log('Game start command sent successfully');
    } catch (error) {
        alert('Failed to start game: ' + error.message);
    }
}

// Enhanced game start for multiplayer
function startGame() {
    // Reset game state
    gameState = {
        words: [],
        score: 0,
        lives: INITIAL_LIVES,
        level: 1,
        isPlaying: true,
        isGameOver: false,
        combo: 0,
        currentInput: '',
        wordsDestroyed: 0,
        wordsSpawned: 0,
        gameMode: gameState.gameMode,
        lastWordSpawn: 0,
        lastUpdate: performance.now(),
        wordQueue: gameState.gameMode === 'multiplayer' ? [...multiplayerState.gameWords] : []
    };

    // Hide all screens, show game UI
    hideAllScreens();
    gameHUD.style.display = 'flex';
    gameInputContainer.style.display = 'block';
    
    // Clear words container
    wordsContainer.innerHTML = '';
    
    // Focus input
    gameInput.focus();
    gameInput.value = '';
    
    updateUI();
    
    // Start game loop
    lastTime = performance.now();
    gameLoop = requestAnimationFrame(updateGame);

    console.log(`Started ${gameState.gameMode} game`);
}

// Enhanced spawn word for multiplayer
function spawnWord() {
    if (!gameState.isPlaying) return;
    
    let word;
    
    if (gameState.gameMode === 'multiplayer' && gameState.wordQueue.length > 0) {
        // Use synchronized words for multiplayer
        const currentTime = Date.now() - multiplayerState.gameStartTime;
        const nextWord = gameState.wordQueue.find(w => w.spawnTime <= currentTime && !w.spawned);
        
        if (nextWord) {
            nextWord.spawned = true;
            word = {
                id: nextWord.id,
                text: nextWord.text,
                x: nextWord.x,
                y: -50,
                speed: WORD_SPEED_BASE + (gameState.level - 1) * 20,
                isDestroyed: false,
                element: null
            };
        } else {
            return; // No words ready to spawn yet
        }
    } else {
        // Generate random word for single player
        word = generateWord();
    }
    
    if (word) {
        gameState.words.push(word);
        gameState.wordsSpawned++;
        createWordElement(word);
    }
}

// Enhanced destroy word with multiplayer score updates
function destroyWord(word) {
    const baseScore = word.text.length * 10;
    const comboMultiplier = Math.min(gameState.combo + 1, 10);
    const levelMultiplier = gameState.level;
    const totalScore = baseScore * comboMultiplier * levelMultiplier;

    gameState.score += totalScore;
    gameState.combo = comboMultiplier;
    gameState.wordsDestroyed++;
    gameState.currentInput = '';
    
    // Check for level up
    const newLevel = Math.floor(gameState.score / LEVEL_UP_SCORE) + 1;
    if (newLevel > gameState.level) {
        gameState.level = newLevel;
    }

    // Mark word as destroyed
    word.isDestroyed = true;
    if (word.element) {
        word.element.className = 'falling-word destroyed';
        
        // Show score popup
        const scorePopup = document.createElement('div');
        scorePopup.style.position = 'absolute';
        scorePopup.style.left = word.x + '%';
        scorePopup.style.top = word.y + 'px';
        scorePopup.style.color = '#f59e0b';
        scorePopup.style.fontWeight = 'bold';
        scorePopup.style.fontSize = '20px';
        scorePopup.style.pointerEvents = 'none';
        scorePopup.style.transform = 'translateX(-50%)';
        scorePopup.style.zIndex = '15';
        scorePopup.style.animation = 'slideUp 1s ease-out forwards';
        scorePopup.textContent = '+' + totalScore;
        wordsContainer.appendChild(scorePopup);

        setTimeout(() => {
            if (scorePopup.parentNode) {
                scorePopup.parentNode.removeChild(scorePopup);
            }
        }, 1000);

        // Remove word element after animation
        setTimeout(() => {
            if (word.element && word.element.parentNode) {
                word.element.parentNode.removeChild(word.element);
            }
        }, 500);
    }

    // Remove word from array
    gameState.words = gameState.words.filter(w => w.id !== word.id);
    
    // Update multiplayer scores
    if (gameState.gameMode === 'multiplayer') {
        updateMultiplayerScore();
    }
    
    updateUI();
}

// Send score updates to other players
async function updateMultiplayerScore() {
    if (gameState.gameMode !== 'multiplayer') return;
    
    try {
        await apiCall('update-score', {
            roomCode: multiplayerState.roomCode,
            playerId: multiplayerState.playerId,
            score: gameState.score,
            wordsDestroyed: gameState.wordsDestroyed,
            lives: gameState.lives,
            level: gameState.level
        });
    } catch (error) {
        console.error('Failed to update multiplayer score:', error);
    }
}

// Enhanced end game with multiplayer support
function endGame() {
    gameState.isPlaying = false;
    gameState.isGameOver = true;
    
    // Cancel game loop
    if (gameLoop) {
        cancelAnimationFrame(gameLoop);
        gameLoop = null;
    }
    
    // Send final score update for multiplayer
    if (gameState.gameMode === 'multiplayer') {
        updateMultiplayerScore();
    }
    
    // Hide game UI
    gameHUD.style.display = 'none';
    gameInputContainer.style.display = 'none';
    
    // Clear remaining words
    gameState.words.forEach(word => {
        if (word.element && word.element.parentNode) {
            word.element.parentNode.removeChild(word.element);
        }
    });
    gameState.words = [];
    
    // Show game over screen with stats
    document.getElementById('finalScore').textContent = gameState.score.toLocaleString();
    document.getElementById('finalLevel').textContent = gameState.level;
    document.getElementById('wordsDestroyed').textContent = gameState.wordsDestroyed;
    
    const accuracy = gameState.wordsSpawned > 0 ? 
        Math.round((gameState.wordsDestroyed / gameState.wordsSpawned) * 100) : 100;
    document.getElementById('accuracy').textContent = accuracy;
    
    gameOverScreen.classList.remove('hidden');
}

// Update multiplayer UI
function updateMultiplayerUI() {
    const statusElement = document.getElementById('connectionStatus');
    
    if (multiplayerState.isConnected) {
        statusElement.className = 'connection-status connected';
        statusElement.textContent = '🟢 Connected to Game Servers';
    } else {
        statusElement.className = 'connection-status disconnected';
        statusElement.textContent = '🔴 Connecting to Game Servers...';
    }
}

// Show room information
function showRoomInfo() {
    const roomInfo = document.getElementById('roomInfo');
    const currentRoom = document.getElementById('currentRoom');
    const playerList = document.getElementById('playerList');
    const startGameBtn = document.getElementById('startGameBtn');

    currentRoom.textContent = multiplayerState.roomCode;
    
    // Update player list
    playerList.innerHTML = '';
    multiplayerState.players.forEach(player => {
        const playerDiv = document.createElement('div');
        playerDiv.className = 'player';
        playerDiv.innerHTML = `
            <span class="player-name">
                ${player.name} 
                ${player.isHost ? '👑' : ''}
                ${player.id === multiplayerState.playerId ? '(You)' : ''}
            </span>
            <span class="player-score">${player.score || 0}</span>
        `;
        playerList.appendChild(playerDiv);
    });

    // Show start button only for host with enough players
    if (multiplayerState.isHost && multiplayerState.players.length >= 2) {
        startGameBtn.style.display = 'block';
        startGameBtn.disabled = false;
        startGameBtn.textContent = '🚀 START GAME';
    } else if (multiplayerState.isHost && multiplayerState.players.length < 2) {
        startGameBtn.style.display = 'block';
        startGameBtn.disabled = true;
        startGameBtn.textContent = 'Need 2+ Players';
    } else {
        startGameBtn.style.display = 'none';
    }

    roomInfo.style.display = 'block';
}

// Update multiplayer scores during game
function updateMultiplayerScores(players) {
    // Update the HUD to show other players' scores
    let multiplayerHUD = document.getElementById('multiplayerHUD');
    
    if (!multiplayerHUD) {
        multiplayerHUD = document.createElement('div');
        multiplayerHUD.id = 'multiplayerHUD';
        multiplayerHUD.style.cssText = `
            position: absolute;
            top: 80px;
            right: 20px;
            background: rgba(255, 255, 255, 0.1);
            backdrop-filter: blur(10px);
            border-radius: 12px;
            padding: 16px;
            border: 1px solid rgba(34, 197, 94, 0.3);
            min-width: 200px;
            z-index: 10;
        `;
        document.getElementById('gameContainer').appendChild(multiplayerHUD);
    }

    let html = '<div style="font-size: 12px; color: #94a3b8; margin-bottom: 8px;">PLAYERS</div>';
    
    players.forEach(player => {
        const isCurrentPlayer = player.id === multiplayerState.playerId;
        const livesDisplay = '❤️'.repeat(Math.max(0, player.lives || 0));
        
        html += `
            <div style="display: flex; justify-content: space-between; align-items: center; padding: 4px 0; ${isCurrentPlayer ? 'color: #22c55e; font-weight: bold;' : ''}">
                <div>
                    <div style="font-size: 14px;">${player.name}${isCurrentPlayer ? ' (You)' : ''}</div>
                    <div style="font-size: 10px; color: #94a3b8;">${livesDisplay} LVL ${player.level || 1}</div>
                </div>
                <div style="text-align: right;">
                    <div style="font-size: 16px; font-weight: bold; color: #3b82f6;">${(player.score || 0).toLocaleString()}</div>
                </div>
            </div>
        `;
    });
    
    multiplayerHUD.innerHTML = html;
}

// Show player elimination notification
function showPlayerEliminated(playerName, finalScore) {
    const notification = document.createElement('div');
    notification.style.cssText = `
        position: absolute;
        top: 50%;
        left: 50%;
        transform: translate(-50%, -50%);
        background: rgba(239, 68, 68, 0.9);
        color: white;
        padding: 20px 40px;
        border-radius: 12px;
        font-size: 18px;
        font-weight: bold;
        z-index: 100;
        animation: slideUp 0.5s ease-out;
    `;
    notification.innerHTML = `
        💀 ${playerName} ELIMINATED!<br>
        <span style="font-size: 14px;">Final Score: ${finalScore.toLocaleString()}</span>
    `;
    
    document.getElementById('gameContainer').appendChild(notification);
    
    setTimeout(() => {
        if (notification.parentNode) {
            notification.parentNode.removeChild(notification);
        }
    }, 3000);
}

// End multiplayer game
function endMultiplayerGame(winner, finalScores) {
    gameState.isPlaying = false;
    gameState.isGameOver = true;
    
    // Cancel game loop
    if (gameLoop) {
        cancelAnimationFrame(gameLoop);
        gameLoop = null;
    }
    
    // Hide game UI
    gameHUD.style.display = 'none';
    gameInputContainer.style.display = 'none';
    
    // Remove multiplayer HUD
    const multiplayerHUD = document.getElementById('multiplayerHUD');
    if (multiplayerHUD) {
        multiplayerHUD.remove();
    }
    
    // Show custom multiplayer results
    showMultiplayerResults(winner, finalScores);
}

// Show multiplayer results
function showMultiplayerResults(winner, finalScores) {
    const resultsScreen = document.createElement('div');
    resultsScreen.className = 'screen';
    resultsScreen.style.zIndex = '25';
    
    let html = `
        <h1 class="title" style="font-size: 48px;">BATTLE COMPLETE!</h1>
        <p class="subtitle">The typing ninjas have fought valiantly!</p>
    `;
    
    if (winner) {
        const isWinner = winner.id === multiplayerState.playerId;
        html += `
            <div style="background: rgba(34, 197, 94, 0.2); border: 1px solid rgba(34, 197, 94, 0.3); border-radius: 16px; padding: 24px; margin: 24px 0; text-align: center;">
                <div style="font-size: 36px; margin-bottom: 12px;">👑</div>
                <div style="font-size: 24px; font-weight: bold; color: #22c55e;">
                    ${winner.name} WINS!
                </div>
                <div style="font-size: 16px; color: #94a3b8; margin-top: 8px;">
                    Final Score: ${(winner.score || 0).toLocaleString()}
                </div>
                ${isWinner ? '<div style="color: #f59e0b; font-weight: bold; margin-top: 8px;">🎉 Congratulations! 🎉</div>' : ''}
            </div>
        `;
    } else {
        html += `
            <div style="background: rgba(107, 114, 128, 0.2); border: 1px solid rgba(107, 114, 128, 0.3); border-radius: 16px; padding: 24px; margin: 24px 0; text-align: center;">
                <div style="font-size: 36px; margin-bottom: 12px;">⚔️</div>
                <div style="font-size: 24px; font-weight: bold; color: #6b7280;">
                    No Winner - All Ninjas Fell!
                </div>
            </div>
        `;
    }
    
    html += `
        <div style="background: rgba(255, 255, 255, 0.1); backdrop-filter: blur(10px); border-radius: 16px; padding: 32px; border: 1px solid rgba(34, 197, 94, 0.2); margin-bottom: 32px; max-width: 500px;">
            <h3 style="color: #22c55e; margin-bottom: 16px; text-align: center;">📊 FINAL LEADERBOARD</h3>
    `;
    
    finalScores.forEach((player, index) => {
        const isCurrentPlayer = player.name === multiplayerState.playerName;
        const medal = index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : '🏅';
        
        html += `
            <div style="display: flex; justify-content: space-between; align-items: center; padding: 12px 0; border-bottom: 1px solid rgba(255, 255, 255, 0.1); ${isCurrentPlayer ? 'background: rgba(34, 197, 94, 0.1); border-radius: 8px; padding-left: 12px; padding-right: 12px;' : ''}">
                <div style="display: flex; align-items: center; gap: 12px;">
                    <span style="font-size: 20px;">${medal}</span>
                    <div>
                        <div style="font-weight: bold; color: ${isCurrentPlayer ? '#22c55e' : '#ffffff'};">
                            ${player.name}${isCurrentPlayer ? ' (You)' : ''}
                        </div>
                        <div style="font-size: 12px; color: #94a3b8;">
                            Words: ${player.wordsDestroyed || 0}
                        </div>
                    </div>
                </div>
                <div style="text-align: right;">
                    <div style="font-size: 18px; font-weight: bold; color: #3b82f6;">
                        ${(player.score || 0).toLocaleString()}
                    </div>
                </div>
            </div>
        `;
    });
    
    html += `
        </div>
        <div>
            <button class="btn" onclick="returnToMultiplayerLobby()">🏠 BACK TO LOBBY</button>
            <button class="btn btn-secondary" onclick="showMainMenu()">🏠 MAIN MENU</button>
        </div>
    `;
    
    resultsScreen.innerHTML = html;
    document.getElementById('gameContainer').appendChild(resultsScreen);
}

// Return to multiplayer lobby
function returnToMultiplayerLobby() {
    // Remove results screen
    const existingResults = document.querySelector('.screen[style*="z-index: 25"]');
    if (existingResults) {
        existingResults.remove();
    }
    
    // Reset game mode
    gameState.gameMode = 'multiplayer';
    
    // Show multiplayer screen
    hideAllScreens();
    multiplayerScreen.classList.remove('hidden');
    
    // If still in room, show room info
    if (multiplayerState.roomCode && multiplayerState.players.length > 0) {
        showRoomInfo();
    }
}

// Leave room
async function leaveRoom() {
    if (!multiplayerState.roomCode || !multiplayerState.playerId) {
        return;
    }
    
    try {
        await apiCall('leave-room', {
            roomCode: multiplayerState.roomCode,
            playerId: multiplayerState.playerId
        });
        
        console.log('Left room successfully');
    } catch (error) {
        console.error('Failed to leave room:', error);
    }
    
    // Clean up local state
    if (multiplayerState.channel) {
        multiplayerState.channel.unbind_all();
        multiplayerState.pusher.unsubscribe(multiplayerState.channel.name);
        multiplayerState.channel = null;
    }
    
    multiplayerState.roomCode = null;
    multiplayerState.playerId = null;
    multiplayerState.players = [];
    multiplayerState.isHost = false;
    
    document.getElementById('roomInfo').style.display = 'none';
}

// Enhanced navigation with cleanup
function showMainMenu() {
    leaveRoom(); // Clean up any active room
    hideAllScreens();
    startScreen.classList.remove('hidden');
}

// Initialize multiplayer when page loads
document.addEventListener('DOMContentLoaded', () => {
    initializePusher();
});

// Clean up on page unload
window.addEventListener('beforeunload', () => {
    leaveRoom();
});

console.log('🥷 Multiplayer Typing Ninja - Ready for Battle!');
console.log('💡 Setup Instructions:');
console.log('   1. Update CONFIG object with your Pusher credentials');
console.log('   2. Update API_BASE_URL with your Vercel deployment URL');
console.log('   3. Deploy to Vercel with the provided API functions');
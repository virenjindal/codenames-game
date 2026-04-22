const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
    cors: {
        origin: "*",
        methods: ["GET", "POST"]
    }
});

app.use(express.static(__dirname));
app.use(express.json());

// Game state
let gameState = {
    phase: 'setup', // setup, teamAssignment, playerSelection, playing
    players: [],
    teams: { 0: [], 1: [] },
    spymasters: { 0: null, 1: null },
    words: [],
    assignments: [],
    revealed: [],
    redScore: 0,
    blueScore: 0,
    currentTeam: 0,
    gameOver: false,
    winner: null,
    currentHint: null,
    currentHintNumber: null,
    timeRemaining: 0,
    connections: {} // Map of socketId to username
};

// Helper functions
function shuffleArray(arr) {
    const shuffled = [...arr];
    for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled;
}

function shuffleTeamAssignments() {
    const assignments = [
        ...Array(9).fill(0),
        ...Array(8).fill(1),
        ...Array(7).fill(2),
        ...Array(1).fill(3)
    ];
    return shuffleArray(assignments);
}

function assignTeams() {
    const shuffled = shuffleArray([...gameState.players]);
    const mid = Math.ceil(shuffled.length / 2);
    const redTeam = shuffled.slice(0, mid);
    const blueTeam = shuffled.slice(mid);

    gameState.teams[0] = redTeam.map(p => p.name);
    gameState.teams[1] = blueTeam.map(p => p.name);

    gameState.spymasters[0] = redTeam[Math.floor(Math.random() * redTeam.length)].name;
    gameState.spymasters[1] = blueTeam[Math.floor(Math.random() * blueTeam.length)].name;
}

function getPlayerView(username) {
    const player = gameState.players.find(p => p.name === username);
    if (!player) return null;

    const team = gameState.teams[0].includes(username) ? 0 : 1;
    const isSpymaster = gameState.spymasters[team] === username;

    return {
        username,
        team,
        isSpymaster,
        phase: gameState.phase,
        words: gameState.words,
        revealed: gameState.revealed,
        assignments: isSpymaster ? gameState.assignments : null, // Only show to spymaster
        redScore: gameState.redScore,
        blueScore: gameState.blueScore,
        currentTeam: gameState.currentTeam,
        gameOver: gameState.gameOver,
        winner: gameState.winner,
        currentHint: gameState.currentHint,
        currentHintNumber: gameState.currentHintNumber,
        timeRemaining: gameState.timeRemaining,
        teams: gameState.teams,
        spymasters: gameState.spymasters,
        allPlayers: gameState.players.map(p => p.name)
    };
}

// Socket.io events
io.on('connection', (socket) => {
    console.log('New client connected:', socket.id);

    socket.on('getInitialState', (callback) => {
        callback({
            phase: gameState.phase,
            players: gameState.players,
            teams: gameState.teams,
            spymasters: gameState.spymasters
        });
    });

    socket.on('addPlayer', (name, callback) => {
        if (!gameState.players.find(p => p.name === name)) {
            gameState.players.push({ name });
            io.emit('playerAdded', gameState.players);
            callback({ success: true });
        } else {
            callback({ success: false, error: 'Player already exists' });
        }
    });

    socket.on('removePlayer', (name, callback) => {
        gameState.players = gameState.players.filter(p => p.name !== name);
        io.emit('playersUpdated', gameState.players);
        callback({ success: true });
    });

    socket.on('startGame', (words, callback) => {
        if (words.length !== 25) {
            callback({ success: false, error: 'Need exactly 25 words' });
            return;
        }

        if (gameState.players.length < 4) {
            callback({ success: false, error: 'Need at least 4 players' });
            return;
        }

        gameState.words = shuffleArray(words);
        gameState.assignments = shuffleTeamAssignments();
        gameState.revealed = Array(25).fill(false);
        gameState.redScore = 0;
        gameState.blueScore = 0;
        gameState.currentTeam = 0;
        gameState.gameOver = false;
        gameState.winner = null;
        gameState.currentHint = null;
        gameState.currentHintNumber = null;
        gameState.timeRemaining = 0;

        assignTeams();
        gameState.phase = 'teamAssignment';

        io.emit('gameStarted', {
            phase: gameState.phase,
            teams: gameState.teams,
            spymasters: gameState.spymasters
        });

        callback({ success: true });
    });

    socket.on('playerSelected', (username) => {
        gameState.connections[socket.id] = username;
        const playerView = getPlayerView(username);
        socket.emit('playerView', playerView);
    });

    socket.on('submitHint', (data) => {
        const { hint, number, username } = data;
        const team = gameState.teams[0].includes(username) ? 0 : 1;

        if (gameState.spymasters[team] !== username) {
            return; // Not authorized
        }

        gameState.currentHint = hint.toUpperCase();
        gameState.currentHintNumber = number;
        gameState.timeRemaining = 90;

        io.emit('hintSubmitted', {
            hint: gameState.currentHint,
            number: gameState.currentHintNumber
        });

        // Start timer on server
        if (gameState.timerInterval) clearInterval(gameState.timerInterval);
        gameState.timerInterval = setInterval(() => {
            gameState.timeRemaining--;
            io.emit('timerUpdate', gameState.timeRemaining);

            if (gameState.timeRemaining <= 0) {
                clearInterval(gameState.timerInterval);
                io.emit('timerEnded');
                endTurn();
            }
        }, 1000);
    });

    socket.on('guessCard', (data) => {
        const { cardIdx, username } = data;
        const team = gameState.teams[0].includes(username) ? 0 : 1;

        if (gameState.revealed[cardIdx] || gameState.gameOver || !gameState.currentHint) {
            return;
        }

        gameState.revealed[cardIdx] = true;
        const type = gameState.assignments[cardIdx];

        let result = 'revealed';

        if (type === 3) {
            gameState.gameOver = true;
            gameState.winner = gameState.currentTeam === 0 ? 1 : 0;
            result = 'assassin';
        } else if (type === gameState.currentTeam) {
            if (type === 0) gameState.redScore++;
            else gameState.blueScore++;
            result = 'correct';

            if (gameState.redScore === 9 || gameState.blueScore === 8) {
                gameState.gameOver = true;
                gameState.winner = gameState.redScore === 9 ? 0 : 1;
            }
        } else {
            result = 'wrong';
            endTurn();
        }

        io.emit('cardRevealed', {
            cardIdx,
            type,
            result,
            redScore: gameState.redScore,
            blueScore: gameState.blueScore,
            gameOver: gameState.gameOver,
            winner: gameState.winner,
            currentTeam: gameState.currentTeam
        });
    });

    socket.on('endTurn', () => {
        endTurn();
    });

    socket.on('restartGame', () => {
        gameState = {
            phase: 'setup',
            players: [],
            teams: { 0: [], 1: [] },
            spymasters: { 0: null, 1: null },
            words: [],
            assignments: [],
            revealed: [],
            redScore: 0,
            blueScore: 0,
            currentTeam: 0,
            gameOver: false,
            winner: null,
            currentHint: null,
            currentHintNumber: null,
            timeRemaining: 0,
            connections: {}
        };
        io.emit('gameRestarted');
    });

    socket.on('disconnect', () => {
        delete gameState.connections[socket.id];
        console.log('Client disconnected:', socket.id);
    });
});

function endTurn() {
    if (gameState.timerInterval) clearInterval(gameState.timerInterval);
    gameState.timeRemaining = 0;
    gameState.currentHint = null;
    gameState.currentHintNumber = null;
    gameState.currentTeam = gameState.currentTeam === 0 ? 1 : 0;

    io.emit('turnEnded', {
        currentTeam: gameState.currentTeam,
        gameOver: gameState.gameOver,
        winner: gameState.winner
    });
}

const PORT = process.env.PORT || 3000;
server.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on port ${PORT}`);
});

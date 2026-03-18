const express = require('express');
const cors = require('cors');

const app = express();
app.use(express.static('public'));
app.use(express.json());
app.use(cors());

// Global state
let eventIdCounter = 1;
const eventHistory = []; // { id, game_id, data }
const MAX_HISTORY = 10000;
let totalDroppedEvents = 0;
const activeClients = new Set();
let eventsGeneratedCount = 0;

// Represents the "last known" state of each game
const gamesState = {
    // We can pre-seed initial states or rely on POST /score
    'g1': { game_id: 'g1', home_team: 'Eagles', away_team: 'Falcons', home_score: 0, away_score: 0, game_clock: '15:00', event_type: 'initial_state' },
    'g2': { game_id: 'g2', home_team: 'Patriots', away_team: 'Dolphins', home_score: 0, away_score: 0, game_clock: '15:00', event_type: 'initial_state' }
};
const gameLastUpdate = {
    'g1': new Date().toISOString(),
    'g2': new Date().toISOString()
};

app.post('/score', (req, res) => {
    const data = req.body;
    
    // Minimal validation of data schema
    if (!data.game_id || !data.home_team || !data.away_team || data.home_score === undefined || data.away_score === undefined) {
        return res.status(400).json({ error: 'Missing required fields per schema' });
    }

    const { game_id } = data;
    data.event_type = 'score_update'; // normalize

    // Update internal state
    gamesState[game_id] = { ...data };
    gameLastUpdate[game_id] = new Date().toISOString();

    const id = (eventIdCounter++).toString();
    const eventObj = { id, game_id, data: { ...data } };

    // Record Event History
    eventHistory.push(eventObj);
    if (eventHistory.length > MAX_HISTORY) {
        eventHistory.shift();
    }
    eventsGeneratedCount++;

    // Prepare SSE Event Payload
    const sseFormatted = `id: ${id}\nevent: score_update\ndata: ${JSON.stringify(eventObj.data)}\n\n`;

    // Distribute to subscribed active clients
    for (const client of activeClients) {
        if (client.gamesFilter && !client.gamesFilter.has(game_id)) {
            continue;
        }

        const canWrite = client.res.write(sseFormatted);
        if (!canWrite) {
            totalDroppedEvents++; // Backpressure spec handle
        }
    }

    return res.status(201).json({ message: 'Score successfully streamed to clients', event_id: id });
});

// Heartbeat interval (15 seconds)
setInterval(() => {
    for (const client of activeClients) {
        client.res.write(`: ping\n\n`);
    }
}, 15000);

// Metrics calculation
let eventsPerSecond = 0;
setInterval(() => {
    eventsPerSecond = eventsGeneratedCount;
    eventsGeneratedCount = 0;
}, 1000);

app.get('/events', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    let gamesFilter = null;
    if (req.query.games) {
        gamesFilter = new Set(req.query.games.split(',').map(g => g.trim()));
    }

    const client = { res, gamesFilter };
    activeClients.add(client);

    const lastEventIdStr = req.headers['last-event-id'];
    let lastEventIdNum = parseInt(lastEventIdStr, 10);
    
    if (!isNaN(lastEventIdNum)) {
        const index = eventHistory.findIndex(e => e.id === lastEventIdStr);
        let startIdx = index !== -1 ? index + 1 : 0;
        
        for (let i = startIdx; i < eventHistory.length; i++) {
            const histEv = eventHistory[i];
            if (!gamesFilter || gamesFilter.has(histEv.game_id)) {
                res.write(`id: ${histEv.id}\nevent: score_update\ndata: ${JSON.stringify(histEv.data)}\n\n`);
            }
        }
    } else {
        // Publish immediate initial_states to newly connected clients
        for (const [gameId, state] of Object.entries(gamesState)) {
            if (!gamesFilter || gamesFilter.has(gameId)) {
                res.write(`event: initial_state\ndata: ${JSON.stringify(state)}\n\n`);
            }
        }
    }

    req.on('close', () => {
        activeClients.delete(client);
        res.end();
    });
});

app.get('/stats', (req, res) => {
    const active_games = Object.keys(gamesState).map(gameId => ({
        game_id: gameId,
        last_update: gameLastUpdate[gameId]
    }));

    res.json({
        connected_clients: activeClients.size,
        events_per_second: eventsPerSecond,
        total_dropped_events: totalDroppedEvents,
        active_games
    });
});

module.exports = app;

const http = require('http');

const games = [
  { game_id: 'g1', home_team: 'Eagles', away_team: 'Falcons', home_score: 0, away_score: 0 },
  { game_id: 'g2', home_team: 'Patriots', away_team: 'Dolphins', home_score: 0, away_score: 0 }
];

setInterval(() => {
    // Pick random
    const idx = Math.floor(Math.random() * games.length);
    const game = games[idx];
    
    // Increment score randomly
    if (Math.random() > 0.5) game.home_score++;
    else game.away_score++;

    const payload = JSON.stringify({
        ...game,
        game_clock: '12:00',
        event_type: 'score_update'
    });

    const options = {
        hostname: 'localhost',
        port: 3000,
        path: '/score',
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Content-Length': payload.length
        }
    };

    const req = http.request(options, (res) => {
        // console.log(`STATUS: ${res.statusCode}`);
    });
    
    req.on('error', (e) => {
        // Server might not be ready yet
    });

    req.write(payload);
    req.end();
}, 800);

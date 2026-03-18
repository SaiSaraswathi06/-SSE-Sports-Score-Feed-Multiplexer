const request = require('supertest');
const app = require('../index');

describe('SSE Sports Score Feed Multiplexer V2', () => {

    it('should return 200 OK on GET /stats and match schema', async () => {
        const response = await request(app).get('/stats');
        expect(response.status).toBe(200);
        expect(response.body).toHaveProperty('connected_clients');
        expect(response.body).toHaveProperty('events_per_second');
        expect(response.body).toHaveProperty('total_dropped_events');
        expect(response.body).toHaveProperty('active_games');
        expect(Array.isArray(response.body.active_games)).toBe(true);
    });

    it('should establish SSE connection on GET /events', async () => {
        const response = await request(app).get('/events');
        // Because of flushHeaders(), supertest resolves immediately or we check headers
        expect(response.headers['content-type']).toBe('text/event-stream');
        expect(response.headers['cache-control']).toBe('no-cache');
    });
});

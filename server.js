const app = require('./index');

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
    console.log(`SSE Feed Multiplexer listening on port ${PORT}`);
});

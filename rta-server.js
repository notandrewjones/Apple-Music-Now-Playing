// rta-server.js (TEST VERSION)
// Simple WebSocket server that sends fake RTA bands

const WebSocket = require("ws");

const WSS_PORT = 8081;
const wss = new WebSocket.Server({ port: WSS_PORT }, () => {
  console.log(`Test RTA WebSocket server at ws://localhost:${WSS_PORT}`);
});

function broadcastBands() {
  const NUM_BARS = 32;
  const bands = [];

  // Generate some fake wavy data
  const t = Date.now() / 300;
  for (let i = 0; i < NUM_BARS; i++) {
    const v = (Math.sin(t + i * 0.4) + 1) / 2; // 0–1
    bands.push(v);
  }

  const payload = JSON.stringify({ bands });
  wss.clients.forEach((client) => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(payload);
    }
  });
}

setInterval(broadcastBands, 50); // ~20fps

console.log("Sending fake RTA data…");

// Keeps the live connection's heartbeat going while the dashboard tab is in the background, where browsers
// slow down the page's own timers. Started by the Supabase realtime client (see src/lib/supabase-browser.ts).
addEventListener('message', (event) => {
  if (event.data.event === 'start') {
    setInterval(() => postMessage({ event: 'keepAlive' }), event.data.interval);
  }
});

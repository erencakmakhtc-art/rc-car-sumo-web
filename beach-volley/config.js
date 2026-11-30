// Çevrim içi sunucu (Cloudflare Worker). Yerelde: wrangler dev -> ws://127.0.0.1:8787
window.BV_CONFIG = {
  server: (location.hostname === 'localhost' || location.hostname === '127.0.0.1')
    ? 'ws://127.0.0.1:8787'
    : 'wss://beach-volley-duo.REPLACE.workers.dev',
  matchWait: 8,          // takım arkadaşı aranırken bekleme (sn); bulunamazsa bot
  winScore: 11
};

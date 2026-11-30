// çevrim içi bağlantı: eşleştirme (lobby) ve oda (2 kişi, mesaj aktarma)
(function () {
  const NET = window.NET = { ws: null, role: null, room: null, peerName: null, connected: false, handlers: {} };
  function base() { return (window.BV_CONFIG && BV_CONFIG.server) || ''; }
  NET.on = (t, f) => { NET.handlers[t] = f; };
  function emit(t, d) { const f = NET.handlers[t]; if (f) f(d); }
  NET.send = (o) => { if (NET.ws && NET.ws.readyState === 1) NET.ws.send(JSON.stringify(o)); };
  NET.close = () => { if (NET.ws) { try { NET.ws.onclose = null; NET.ws.close(); } catch (e) {} } NET.ws = null; NET.connected = false; NET.role = null; };

  function open(url, onmsg, onfail) {
    let ws;
    try { ws = new WebSocket(url); } catch (e) { onfail && onfail(); return null; }
    ws.onmessage = (e) => { let m; try { m = JSON.parse(e.data); } catch (_) { return; } onmsg(m); };
    ws.onerror = () => {};
    ws.onclose = () => { if (NET.ws === ws) { NET.connected = false; emit('closed'); } };
    return ws;
  }

  // rastgele eşleşme: lobby iki kişiyi bir odaya yollar
  NET.matchmake = (name) => {
    NET.close();
    const ws = open(base() + '/ws?room=auto&name=' + encodeURIComponent(name), (m) => {
      if (m.t === 'match') { NET.close(); NET.joinRoom(m.room, name); }
      else if (m.t === 'queue') emit('queue', m);
    }, () => emit('fail'));
    if (!ws) { emit('fail'); return; }
    NET.ws = ws; ws.onopen = () => emit('searching');
    ws.onerror = () => emit('fail');
  };

  // belirli oda (arkadaş linki ya da eşleşme sonucu)
  NET.joinRoom = (room, name) => {
    NET.close(); NET.room = room;
    const ws = open(base() + '/ws?room=' + encodeURIComponent(room) + '&name=' + encodeURIComponent(name), (m) => {
      if (m.t === 'role') { NET.role = m.role; NET.connected = true; emit('role', m); }
      else if (m.t === 'peer') { NET.peerName = m.name; emit('peer', m); }
      else if (m.t === 'left') { NET.peerName = null; emit('left', m); }
      else if (m.t === 'full') emit('full', m);
      else emit('msg', m);
    }, () => emit('fail'));
    if (!ws) { emit('fail'); return; }
    NET.ws = ws; ws.onerror = () => emit('fail');
  };
})();

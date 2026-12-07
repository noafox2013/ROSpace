const roomPattern = /^[a-f0-9]{24}$/;

function newRoomCode() {
  return Array.from(crypto.getRandomValues(new Uint8Array(12)), byte => byte.toString(16).padStart(2, '0')).join('');
}

function roomCode(value) {
  const code = value.trim().split('#room=').at(-1).toLowerCase();
  return roomPattern.test(code) ? code : '';
}

const localized = (en, de) => document.documentElement.lang === 'en' ? en : de;

export function setupOnlinePlay({ version, getPose, getName, start }) {
  const dialog = document.querySelector('#online-menu');
  const name = document.querySelector('#online-name');
  const invite = document.querySelector('#online-invite');
  const create = document.querySelector('#online-create');
  const join = document.querySelector('#online-join');
  const enter = document.querySelector('#online-enter');
  const copy = document.querySelector('#online-copy');
  const pauseCopy = document.querySelector('#online-pause-copy');
  const status = document.querySelector('#online-message');
  const hud = document.querySelector('#online-status');
  let attempt;
  let session;
  let peer;
  let connection;
  let playing = false;
  let host = false;
  let link = '';
  let playerName = '';

  function refresh() {
    let message;
    if (connection === 'reconnecting') message = localized('Reconnecting…', 'Verbindung wird wiederhergestellt …');
    else if (connection === 'lost') message = localized('Connection lost. Leave and rejoin the room.', 'Verbindung unterbrochen. Verlasse den Raum und tritt erneut bei.');
    else if (peer) message = peer.pose.playing
      ? localized(`${peer.name} is in the world`, `${peer.name} ist in der Spielwelt`)
      : localized(`${peer.name} is in the lobby`, `${peer.name} ist in der Lobby`);
    else message = localized('Waiting for another player…', 'Warte auf einen weiteren Spieler …');
    if (status.textContent !== message) status.textContent = message;
    if (hud.textContent !== message) hud.textContent = message;
  }

  function leave() {
    const previous = attempt;
    attempt = undefined;
    previous?.abort();
    session?.close();
    session = undefined;
    peer = undefined;
    connection = undefined;
    playing = false;
    link = '';
    hud.hidden = pauseCopy.hidden = true;
  }

  function open(inviteCode = '') {
    if (dialog.open) return;
    name.value = getName().slice(0, 24);
    invite.value = inviteCode;
    invite.readOnly = name.readOnly = false;
    status.textContent = '';
    create.hidden = join.hidden = false;
    create.disabled = join.disabled = false;
    copy.hidden = enter.hidden = true;
    dialog.showModal();
  }

  async function connect(asHost) {
    if (attempt || session) return;
    const code = asHost ? newRoomCode() : roomCode(invite.value);
    if (!code) {
      status.textContent = localized('Enter a room link or code.', 'Gib einen Raumlink oder Raumcode ein.');
      invite.focus();
      return;
    }
    host = asHost;
    playerName = name.value.trim().slice(0, 24) || localized('Explorer', 'Spieler');
    const controller = new AbortController();
    attempt = controller;
    const timeout = setTimeout(() => controller.abort(new Error(
      localized('Connection timed out. Try again.', 'Zeitüberschreitung. Versuche es erneut.'))), 15000);
    create.disabled = join.disabled = true;
    status.textContent = localized('Connecting…', 'Verbindung wird hergestellt …');
    try {
      const { connectOnlineRoom } = await import('./online-room.js');
      const result = await connectOnlineRoom({
        code, host, version, name: playerName, initialPose: getPose(false), signal: controller.signal,
        onPeer(player) {
          if (attempt !== controller) return;
          peer = player;
          refresh();
        },
        onConnection(state) {
          if (attempt !== controller) return;
          connection = state;
          if (state !== 'connected') peer = undefined;
          refresh();
        },
      });
      if (attempt !== controller) {
        result.close();
        return;
      }
      session = result;
      const url = new URL(window.location.href);
      url.hash = `room=${code}`;
      link = invite.value = url.href;
      name.readOnly = invite.readOnly = true;
      create.hidden = join.hidden = true;
      copy.hidden = enter.hidden = false;
      enter.focus();
      refresh();
    } catch (error) {
      if (attempt !== controller) return;
      attempt = undefined;
      status.textContent = error.code?.startsWith('auth/')
        ? localized('Guest sign-in is unavailable. Try again later.', 'Die Gastanmeldung ist nicht verfügbar. Versuche es später erneut.')
        : error.message || localized('Could not join the room.', 'Der Raum konnte nicht betreten werden.');
      create.disabled = join.disabled = false;
    } finally {
      clearTimeout(timeout);
    }
  }

  async function copyInvite() {
    try {
      await navigator.clipboard.writeText(link);
      const element = playing ? hud : status;
      element.textContent = localized('Invite link copied.', 'Einladungslink kopiert.');
      setTimeout(() => { if (session) refresh(); }, 2500);
    } catch {
      if (dialog.open) invite.select();
      else hud.textContent = link;
    }
  }

  document.querySelector('#online-play').addEventListener('click', () => open(roomCode(location.hash)));
  document.querySelector('#online-form').addEventListener('submit', event => {
    event.preventDefault();
    void connect(false);
  });
  create.addEventListener('click', () => void connect(true));
  document.querySelector('#online-cancel').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => { if (!playing) leave(); });
  enter.addEventListener('click', () => {
    if (!session || connection !== 'connected') return;
    playing = true;
    hud.hidden = pauseCopy.hidden = false;
    dialog.close();
    start(host, playerName);
  });
  copy.addEventListener('click', copyInvite);
  pauseCopy.addEventListener('click', copyInvite);
  const initialCode = roomCode(location.hash);
  if (initialCode) open(initialCode);

  return {
    get active() { return playing; },
    get remote() { return playing && connection === 'connected' && peer?.pose.playing ? peer : null; },
    send(now) { if (playing) session?.publish(getPose(true), now); },
    leave,
  };
}

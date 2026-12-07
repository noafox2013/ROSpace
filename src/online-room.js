import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, initializeAuth, inMemoryPersistence, signInAnonymously } from 'firebase/auth';
import { connectDatabaseEmulator, getDatabase, get, onDisconnect, onValue, ref, remove, set, update } from 'firebase/database';

const useEmulators = import.meta.env.DEV && import.meta.env.VITE_FIREBASE_EMULATORS === '1';

const app = initializeApp({
  apiKey: 'AIzaSyArbvCEK-PMya_aoMlGUbbzf3CU3HVtrAU',
  appId: '1:835841389558:web:0a315b79ebb729397a0dd7',
  projectId: useEmulators ? 'demo-rospace' : 'rust-mesa',
  authDomain: 'rust-mesa.firebaseapp.com',
  databaseURL: useEmulators ? 'https://demo-rospace-default-rtdb.firebaseio.com'
    : 'https://rust-mesa-default-rtdb.europe-west1.firebasedatabase.app',
});
const auth = initializeAuth(app, { persistence: inMemoryPersistence });
const database = getDatabase(app);
if (useEmulators) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectDatabaseEmulator(database, '127.0.0.1', 9000);
}

let signIn;

function anonymousPlayer() {
  return auth.currentUser ?? (signIn ??= signInAnonymously(auth)
    .then(({ user }) => user)
    .finally(() => { signIn = undefined; }));
}

export async function connectOnlineRoom({ code, host, version, name, initialPose, signal, onPeer, onConnection }) {
  const user = await anonymousPlayer();
  signal.throwIfAborted();
  const room = `explorationRooms/${code}`;
  if (!host) {
    const owner = (await get(ref(database, `${room}/host`))).val();
    signal.throwIfAborted();
    if (!owner) throw new Error('This room is closed. Ask the host for a new link.');
    if (owner.version !== version) throw new Error('This room uses a different world version. Reload the game and try again.');
  }
  const slot = host ? 'host' : 'guest';
  const local = ref(database, `${room}/${slot}`);
  const peer = ref(database, `${room}/${host ? 'guest' : 'host'}`);
  const disconnect = onDisconnect(local);
  let pose = initialPose;
  let ready = false;
  let closed = false;
  let connected = false;
  let generation = 0;
  let sending = false;
  let lastSent = -Infinity;
  let lastPose;
  let stopConnection;
  let stopPeer;

  function close() {
    if (closed) return;
    closed = true;
    stopConnection?.();
    stopPeer?.();
    signal.removeEventListener('abort', close);
    onPeer(null);
    if (connected) {
      // Leave the disconnect handler in place if the network drops during removal.
      void remove(local).catch(() => {});
    }
  }

  const session = {
    close,
    publish(nextPose, now) {
      pose = nextPose;
      if (!connected || sending || now - lastSent < 100) return;
      lastSent = now;
      const key = JSON.stringify(pose);
      if (key === lastPose) return;
      lastPose = key;
      sending = true;
      void update(local, { pose }).catch(error => {
        if (connected && !closed) {
          onConnection('lost');
          console.warn('Could not update online player', error);
        }
      }).finally(() => { sending = false; });
    },
  };

  try {
    await new Promise((resolve, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason), { once: true });
      signal.addEventListener('abort', close, { once: true });
      stopConnection = onValue(ref(database, '.info/connected'), async snapshot => {
        const current = ++generation;
        connected = false;
        stopPeer?.();
        stopPeer = undefined;
        if (closed) return;
        if (!snapshot.val()) {
          onPeer(null);
          if (ready) onConnection('reconnecting');
          return;
        }
        try {
          await disconnect.remove();
          if (closed || current !== generation) return;
          await set(local, { uid: user.uid, name, version, pose });
          if (closed) {
            await remove(local);
            return;
          }
          if (current !== generation) return;
          connected = true;
          lastPose = undefined;
          stopPeer = onValue(peer, state => {
            if (closed || current !== generation) return;
            const player = state.val();
            onPeer(player?.version === version ? player : null);
          });
          if (!ready) {
            ready = true;
            resolve();
          }
          onConnection('connected');
        } catch (error) {
          if (closed || current !== generation) return;
          if (!ready) reject(error);
          else onConnection('lost');
        }
      }, reject);
    });
    return session;
  } catch (error) {
    close();
    if (error.code === 'PERMISSION_DENIED' && !host) {
      throw new Error('This room is full or the host has left.');
    }
    throw error;
  }
}

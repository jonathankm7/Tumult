// Tumult online layer: talks to Firebase (anonymous sign-in + Firestore + optional push).
// Data:
//   games/{id}      lobby record: name, size, n, seats[{uid,name,ai}], uids[], host, status, cur, curUid, turn, mv, winner, updated
//   gstate/{id}     packed game state: { s, mv, news }   (mv = number of turns sent so far)
//   seatkeys/{id_i} private key for seat i: { g, i, uid, k }  (only the seat's current owner can read it)
//   users/{uid}     push tokens for turn alerts: { tokens[] }
const V = '10.12.2';
const B = `https://www.gstatic.com/firebasejs/${V}/`;
const { initializeApp } = await import(B + 'firebase-app.js');
const { getAuth, signInAnonymously } = await import(B + 'firebase-auth.js');
const {
  getFirestore, doc, collection, query, where, onSnapshot, runTransaction,
  writeBatch, getDoc, setDoc, updateDoc, arrayUnion
} = await import(B + 'firebase-firestore.js');

let app, auth, db, uid;

export async function init(cfg) {
  app = initializeApp(cfg);
  auth = getAuth(app);
  db = getFirestore(app);
  await auth.authStateReady();
  if (!auth.currentUser) await signInAnonymously(auth);
  uid = auth.currentUser.uid;
  return uid;
}

// Games I sit in, plus every open game, merged into one Map(id -> data).
export function watchGames(cb, err) {
  const mine = new Map(), open = new Map();
  const emit = () => cb(new Map([...open, ...mine]));
  const u1 = onSnapshot(query(collection(db, 'games'), where('uids', 'array-contains', uid)),
    s => { mine.clear(); s.forEach(d => mine.set(d.id, d.data())); emit(); }, err);
  const u2 = onSnapshot(query(collection(db, 'games'), where('status', '==', 'open')),
    s => { open.clear(); s.forEach(d => open.set(d.id, d.data())); emit(); }, err);
  return () => { u1(); u2(); };
}

export function watchGame(id, cb, err) {
  return onSnapshot(doc(db, 'games', id), s => cb(s.exists() ? s.data() : null), err);
}

export async function getGame(id) {
  const s = await getDoc(doc(db, 'games', id));
  return s.exists() ? s.data() : null;
}

export function watchState(id, cb, err) {
  return onSnapshot(doc(db, 'gstate', id), s => cb(s.exists() ? s.data() : null, s.metadata), err);
}

export async function createGame(meta, packed, key) {
  const ref = doc(collection(db, 'games'));
  const b = writeBatch(db);
  b.set(ref, meta);
  b.set(doc(db, 'gstate', ref.id), { s: packed, mv: 0, news: '' });
  b.set(doc(db, 'seatkeys', ref.id + '_0'), { g: ref.id, i: 0, uid, k: key });
  await b.commit();
  return ref.id;
}

export async function joinGame(id, name, key) {
  return runTransaction(db, async tx => {
    const ref = doc(db, 'games', id);
    const s = await tx.get(ref);
    if (!s.exists()) throw new Error('gone');
    const g = s.data();
    if ((g.uids || []).includes(uid)) return { seat: g.seats.findIndex(x => x.uid === uid), already: true };
    if (g.status !== 'open') throw new Error('closed');
    const seats = g.seats.map(x => ({ ...x }));
    const i = seats.findIndex(x => !x.ai && !x.uid);
    if (i < 0) throw new Error('full');
    seats[i].uid = uid;
    seats[i].name = name;
    const full = !seats.some(x => !x.ai && !x.uid);
    tx.update(ref, {
      seats, uids: [...(g.uids || []), uid], status: full ? 'active' : 'open',
      curUid: seats[g.cur]?.uid || null, updated: Date.now()
    });
    tx.set(doc(db, 'seatkeys', id + '_' + i), { g: id, i, uid, k: key });
    return { seat: i, full };
  });
}

// Move seat i to this device. Works only with the seat's private key (checked by the security rules).
export async function claimSeat(id, i, key) {
  await updateDoc(doc(db, 'seatkeys', id + '_' + i), { uid, k: key });
  await runTransaction(db, async tx => {
    const ref = doc(db, 'games', id);
    const s = await tx.get(ref);
    if (!s.exists()) throw new Error('gone');
    const g = s.data();
    const seats = g.seats.map(x => ({ ...x }));
    const old = seats[i].uid;
    seats[i].uid = uid;
    const uids = (g.uids || []).filter(u => u !== old).concat(uid);
    tx.update(ref, {
      seats, uids, claim: i,
      host: g.host === old ? uid : g.host,
      curUid: g.curUid === old ? uid : g.curUid,
      updated: Date.now()
    });
  });
}

export async function seatKey(id, i) {
  const s = await getDoc(doc(db, 'seatkeys', id + '_' + i));
  return s.exists() ? s.data().k : null;
}

// Send a finished turn. Fails with 'stale' if someone else already moved the game on.
// seen: how many out-of-turn surrenders this turn already accounts for.
export async function sendTurn(id, mvOld, packed, news, upd, seen = 0) {
  return runTransaction(db, async tx => {
    const ref = doc(db, 'games', id);
    const s = await tx.get(ref);
    const g = s.exists() ? s.data() : null;
    if (!g || g.mv !== mvOld || g.curUid !== uid || (g.resigned || []).length !== seen) throw new Error('stale');
    const mv = mvOld + 1;
    const nextUid = upd.winner < 0 ? (g.seats[upd.cur]?.uid || null) : null;
    tx.set(doc(db, 'gstate', id), { s: packed, mv, news });
    tx.update(ref, {
      cur: upd.cur, turn: upd.turn, winner: upd.winner, curUid: nextUid, mv,
      status: upd.winner >= 0 ? 'over' : 'active', updated: Date.now()
    });
    return { mv, next: g.seats[upd.cur] || null };
  });
}

// Surrender while it is someone else's turn. winner >= 0 when that leaves only one realm standing.
export async function resign(id, seat, winner) {
  return runTransaction(db, async tx => {
    const ref = doc(db, 'games', id);
    const s = await tx.get(ref);
    if (!s.exists()) throw new Error('gone');
    const g = s.data();
    if (g.seats[seat]?.uid !== uid || g.status !== 'active') throw new Error('not-yours');
    const resigned = [...new Set([...(g.resigned || []), seat])];
    const upd = { resigned, updated: Date.now() };
    if (winner >= 0) Object.assign(upd, { status: 'over', winner, curUid: null });
    tx.update(ref, upd);
  });
}

export async function deleteGame(id) {
  const b = writeBatch(db);
  b.delete(doc(db, 'gstate', id));
  b.delete(doc(db, 'games', id));
  await b.commit();
}

// Register this device for turn alerts that arrive even when Tumult is closed.
export async function enablePush(vapidKey, reg) {
  const { getMessaging, getToken, isSupported } = await import(B + 'firebase-messaging.js');
  if (!(await isSupported())) return 'unsupported';
  const token = await getToken(getMessaging(app), { vapidKey, serviceWorkerRegistration: reg });
  if (!token) return 'denied';
  await setDoc(doc(db, 'users', uid), { tokens: arrayUnion(token) }, { merge: true });
  return 'on';
}

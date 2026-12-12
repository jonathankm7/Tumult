// Optional: sends a "your turn" alert to a player's devices when a game passes to them,
// even when Hexhold is closed. Needs the Firebase Blaze plan (SETUP.md, step 7).
const { onDocumentUpdated } = require('firebase-functions/v2/firestore');
const { initializeApp } = require('firebase-admin/app');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');
const { getMessaging } = require('firebase-admin/messaging');
initializeApp();

exports.turnAlert = onDocumentUpdated('games/{id}', async ev => {
  const before = ev.data.before.data(), after = ev.data.after.data();
  const uid = after.curUid;
  if (!uid || after.status !== 'active') return;
  if (before.curUid === uid && before.status === 'active') return;   // not a new turn for them
  const user = await getFirestore().doc('users/' + uid).get();
  const tokens = (user.exists && user.data().tokens) || [];
  if (!tokens.length) return;
  const res = await getMessaging().sendEachForMulticast({
    tokens,
    data: {
      title: 'Your turn in Hexhold',
      body: `${after.name || 'Untitled island'} · turn ${after.turn}`,
      tag: 'turn-' + ev.params.id,
      url: '?g=' + ev.params.id
    },
    webpush: { headers: { Urgency: 'high' } }
  });
  // Forget devices that no longer accept alerts.
  const dead = tokens.filter((t, i) => !res.responses[i].success &&
    /registration-token-not-registered|invalid-argument/.test(res.responses[i].error?.code || ''));
  if (dead.length) await user.ref.update({ tokens: FieldValue.arrayRemove(...dead) });
});

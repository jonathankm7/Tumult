# Hexhold

A turn-based hex island strategy game. Grow your realm, feed your army, take the island.

Play against the computer, pass a device around, or take turns online with friends. Players don't need an account: they open an invite link, pick a name and play.

**To put it online, follow [SETUP.md](SETUP.md).**

## Files

| File | What it is |
|---|---|
| `index.html` | The whole game: rules, map, AI, screens and the online lobby |
| `js/firebase-config.js` | Your Firebase settings (fill this in) |
| `js/net.js` | Talks to Firebase: sign-in, games, turns and seat links |
| `sw.js` | Lets the game open offline, and shows turn alerts |
| `manifest.webmanifest`, `icons/` | Let players install Hexhold on their home screen |
| `firestore.rules` | Database security rules (paste into Firebase) |
| `functions/` | Optional server code that sends turn alerts while Hexhold is closed |

## How online games work

- **Players:** each browser signs in to Firebase anonymously, which gives it an ID.
- **Invites:** an invite link (`?g=<game>`) gives the next open seat to whoever opens it.
- **Seat links:** each seat has a private key. A player's seat link (`?g=<game>&s=<seat>&k=<key>`) moves their seat to any device, for example after clearing browser data or switching phones.
- **Turns:** a turn is played on the player's device and only saved when they press End turn. Computer realms then move on that same device. The database accepts a turn only from the player whose turn it is, and only one turn at a time.
- **Cheating:** rules are enforced in the browser, not on a server. Someone determined could alter their own turn. That's fine for games among friends.

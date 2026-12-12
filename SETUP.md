# Putting Tumult online

This takes about 15 minutes. You need a Google account (for Firebase) and a GitHub account (for the website). Your players need nothing.

Steps 1–6 give you a working site with online games. Step 7 is optional: it adds "your turn" alerts that arrive even when Tumult is closed.

## 1. Create a Firebase project

1. Go to https://console.firebase.google.com and sign in with your Google account.
2. Click **Create a project** (or **Add project**), name it, for example `tumult`, and continue.
3. Turn Google Analytics off. It isn't needed. Click **Create project**.

## 2. Register the website with Firebase

1. On the project's home page, click the **Web** icon (`</>`).
2. Give it a nickname, such as `Tumult web`. Leave "Firebase Hosting" unticked. Click **Register app**.
3. Firebase shows a block of code containing `const firebaseConfig = { ... }`.
4. Open `js/firebase-config.js` in this folder. Copy each value from Firebase into the matching line: `apiKey`, `authDomain`, `projectId`, `storageBucket`, `messagingSenderId` and `appId`. Save the file.

These values aren't secret. Every Firebase website sends them to the browser. Your games are protected by the security rules in step 4.

## 3. Turn on anonymous sign-in

This gives each player's browser an ID without anyone making an account.

1. Open **Authentication** and click **Get started**. In the left menu it is under **Security** (older layouts: **Build**); you can also type "Authentication" in the search box at the top of the console.
2. On the **Sign-in method** tab, click **Anonymous**, switch it on, and click **Save**.

## 4. Create the database and add the security rules

1. Open **Firestore Database** and click **Create database**. In the left menu it is under **Databases & Storage** (older layouts: **Build**), or search for "Firestore".
2. Pick a location near your players. You can't change it later. Choose **Start in production mode**, then **Create**.
3. Open the **Rules** tab. Delete everything in the editor, paste in the whole of `firestore.rules` from this folder, and click **Publish**.

## 5. Put the site on GitHub Pages

1. Go to https://github.com/new and create a repository, for example `tumult`. Make it **Public**, because GitHub Pages is free for public repositories.
2. On the new repository's page, click **uploading an existing file**. Drag in **everything** in this folder, including the `js`, `icons` and `functions` folders. Click **Commit changes**.
   - The hidden file `.nojekyll` may not show in your file browser. That's fine; it's only a precaution.
3. Open the repository's **Settings → Pages**. Under "Build and deployment", set **Source** to *Deploy from a branch*, the branch to `main`, and the folder to `/ (root)`. Click **Save**.
4. After a minute or two, the page shows your site's address, for example `https://your-name.github.io/tumult/`.

## 6. Allow your site's address in Firebase

1. In Firebase, open **Authentication → Settings → Authorized domains**.
2. Click **Add domain** and enter `your-name.github.io`, using your own GitHub user name.

Open your site and click **Online games**. Within a few seconds, the lobby should show "No games are waiting for you." Create a game, send yourself the invite link, and open it in a private browser window to play both sides.

## 7. Optional: turn alerts when Tumult is closed

Without this step, players who switch on **Turn alerts** are told when it's their turn as long as Tumult is open in a browser tab, even a background one.

For alerts that arrive when Tumult is closed:

1. **Get a push key.** In Firebase, open **Project settings** (the gear icon) → **Cloud Messaging**. Under "Web Push certificates", click **Generate key pair**. Copy the key into the `vapidKey` line of `js/firebase-config.js`, then upload that file to GitHub again.
2. **Upgrade to the Blaze plan.** Click **Upgrade** at the bottom of the left menu. Blaze needs a payment card. Its free allowance covers far more than a game among friends will use, and you can set a budget alert of, say, $1.
3. **Send the alert code to Firebase.** Install Node.js from https://nodejs.org. Then open a terminal in this folder and run these commands one at a time:
   ```
   npm install -g firebase-tools
   firebase login
   firebase use --add
   cd functions && npm install && cd ..
   firebase deploy --only functions
   ```
   When `firebase use --add` asks, pick your project.

**iPhone and iPad:** Safari only allows alerts for websites added to the home screen. Open the site, tap **Share → Add to Home Screen**, open Tumult from the new icon, then switch on **Turn alerts**.

## Updating the game later

Upload the changed files to the GitHub repository again. Players get the new version the next time they open the site.

If `firestore.rules` changed too, paste the whole file into **Firestore Database → Rules** again and click **Publish**, as in step 4.

## Trying it on your own computer

Opening `index.html` straight from a folder works for games against the computer. Online games need a web address, so test them on your GitHub Pages site, or run `npx serve` in this folder and open the address it prints.

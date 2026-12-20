# Notebook

The sign-in and account creation forms use Firebase Authentication with the
Email/Password provider. The Firebase web app configuration is in `script.js`.
Enable Email/Password in Firebase Console under **Authentication → Sign-in
method**, and add the site domain under **Authentication → Settings → Authorized
domains** before deploying.

Run the app from a local web server (not `file://`) so the Firebase modules can
load. The Firebase web API key is a public project identifier; protect your
Firebase resources with appropriate security rules and API key restrictions.

## Dashboard customization

Use the dashboard layout presets or add widgets for charts, KPIs, tasks, goals,
credits, recent transactions, quick notes, and quick actions. **Edit layout**
lets you reorder, resize, or remove widgets. Layouts and quick notes are saved
in this browser per signed-in account. Charts use the app's built-in cash-flow
and spending styles.

## Push notification device registration

The app can register the current browser for Firebase Cloud Messaging after a
signed-in user explicitly enables push notifications in **Settings**. It stores
the FCM registration token at `users/{uid}/devices/{deviceId}` in Cloud
Firestore. Finance records remain in browser storage; this step does not sync
transactions, budgets, goals, or tasks.

Before testing:

1. In Firebase Console, confirm Cloud Firestore is enabled and configure the
   project's Web Push certificate with the public VAPID key used by the app.
2. Add a user-scoped rule to the existing Firestore rules (do not replace other
   application rules):

   ```text
   match /users/{userId}/devices/{deviceId} {
     allow read, delete: if request.auth != null
       && request.auth.uid == userId;
     allow create, update: if request.auth != null
       && request.auth.uid == userId
       && request.resource.data.keys().hasOnly(["token", "updatedAt"])
       && request.resource.data.token is string
       && request.resource.data.updatedAt == request.time;
   }
   ```

3. Serve the app from HTTPS (localhost is also a secure context), sign in, open
   **Settings**, choose **Enable this device**, and grant browser notification
   permission.
4. Confirm a device document appears under the signed-in user's `devices`
   collection. In Firebase Console Messaging, send a test message to that
   document's token. A foreground message appears in the app; a background
   message is displayed by the service worker.

The app reuses an existing registration for `firebase-messaging-sw.js`. If a
different service worker already owns the app's scope, registration stops with
an error rather than replacing that worker. Integrate FCM into the existing
worker before retrying. Do not copy registration tokens or private server
credentials into source control.
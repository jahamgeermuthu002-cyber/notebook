# Notebook

The sign-in and account creation forms use Firebase Authentication with the
Email/Password provider. The Firebase web app configuration is in `script.js`.
Enable Email/Password in Firebase Console under **Authentication → Sign-in
method**, and add the site domain under **Authentication → Settings → Authorized
domains** before deploying.

Run the app from a local web server (not `file://`) so the Firebase modules can
load. The Firebase web API key is a public project identifier; protect your
Firebase resources with appropriate security rules and API key restrictions.
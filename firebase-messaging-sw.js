importScripts(
  "https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js",
  "https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js"
);

firebase.initializeApp({
  apiKey: "AIzaSyA9x_hw9Hr3ZTC0hXUn5W3mgHib04AzECE",
  authDomain: "notebook-fd106.firebaseapp.com",
  projectId: "notebook-fd106",
  storageBucket: "notebook-fd106.firebasestorage.app",
  messagingSenderId: "795172424956",
  appId: "1:795172424956:web:a84e2f2121262e051bdb79",
  measurementId: "G-YF5CR6GGCN"
});

const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  const notification = payload.notification || payload.data || {};
  const title = notification.title || "NOTEBOOK";
  const target = new URL(notification.click_action || self.registration.scope, self.registration.scope);
  const url = target.origin === self.location.origin ? target.href : self.registration.scope;
  const options = {
    body: notification.body || "You have a new update.",
    data: { url }
  };
  if (notification.icon) options.icon = notification.icon;
  return self.registration.showNotification(title, options);
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const destination = event.notification.data?.url || self.registration.scope;
  event.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(async (clients) => {
    const appClient = clients.find((client) => new URL(client.url).origin === self.location.origin);
    if (appClient) {
      await appClient.focus();
      if (appClient.url !== destination) await appClient.navigate(destination);
      return;
    }
    await self.clients.openWindow(destination);
  }));
});

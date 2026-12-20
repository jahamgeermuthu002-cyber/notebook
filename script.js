import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  createUserWithEmailAndPassword,
  getAuth,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updateProfile
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getMessaging,
  getToken,
  isSupported,
  onMessage
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging.js";
import {
  doc,
  getFirestore,
  serverTimestamp,
  setDoc
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const firebaseApp = initializeApp({
  apiKey: "AIzaSyA9x_hw9Hr3ZTC0hXUn5W3mgHib04AzECE",
  authDomain: "notebook-fd106.firebaseapp.com",
  projectId: "notebook-fd106",
  storageBucket: "notebook-fd106.firebasestorage.app",
  messagingSenderId: "795172424956",
  appId: "1:795172424956:web:a84e2f2121262e051bdb79",
  measurementId: "G-YF5CR6GGCN"
});
const auth = getAuth(firebaseApp);
const firestore = getFirestore(firebaseApp);
const firebaseVapidKey = "BDhdFMGZrAYB7MUgZHRmNMR35yaSqHcAPEfPP_6RaOIRC06KsIhAp1sAApIchMMzFT6L_LKTnQpMyANlgol1ss8";
let currentUser = null;
let messagingInstance = null;
let foregroundMessageListenerAttached = false;
window.addEventListener("notebook-dashboard-ready", () => {
  if (currentUser) window.NotebookDashboard?.init(currentUser.uid);
});
localStorage.removeItem("notebook-account");

const authApp = document.querySelector("#auth-app");
const dashboardApp = document.querySelector("#dashboard-app");
const authForm = document.querySelector("#auth-form");
const nameField = document.querySelector("#name-field");
const fullName = document.querySelector("#full-name");
const username = document.querySelector("#username");
const password = document.querySelector("#password");
const pushNotificationStatus = document.querySelector("#push-notification-status");
const enablePushNotificationsButton = document.querySelector("#enable-push-notifications");
let signUpMode = false;
let currency = localStorage.getItem("notebook-currency") || "AED";
let transactionFilter = "all";
let transactionSearch = "";
let transactionSort = "newest";
let activeDashboardPeriod = "daily";
let activeCustomRange = null;
const defaultDashboardCharts = {
  cashflow: { enabled: true, type: "area" },
  spending: { enabled: true, type: "doughnut" },
  instances: []
};
const dashboardChartDefinitions = {
  cashflow: { label: "Cash flow", types: [["area", "Area"], ["line", "Line"], ["bar", "Bar"]] },
  spending: { label: "Spending by category", types: [["doughnut", "Doughnut"], ["pie", "Pie"], ["bar", "Bar"]] }
};
let dashboardCharts = structuredClone(defaultDashboardCharts);
let dashboardWidgetHeights = {};
let dashboardWidgetWidths = {};
let dashboardWidgetOrder = [];
let budgets = [];
let editingBudgetIndex = null;
let completingTaskIndex = null;

const defaultTransactionCategories = ["Housing", "Food", "Transport", "Income", "Health", "Shopping", "Other"];
let transactionCategories = [...defaultTransactionCategories];
let credits = [];
let editingCreditIndex = null;
let returningCreditIndex = null;
let stickyNotes = [];
let editingStickyNoteIndex = null;

const defaultGoals = [
  { name: "Emergency fund", current: 4200, target: 6000, color: "#7167df" },
  { name: "New laptop", current: 1100, target: 1800, color: "#f1a3aa" },
  { name: "Summer trip", current: 2300, target: 4000, color: "#72b69a" }
];
let goals = [];

const defaultTasks = [
  { name: "Review monthly expenses", done: false },
  { name: "Pay electricity bill", done: true },
  { name: "Move savings to goal", done: false },
  { name: "Update project deadline", done: false }
];
let tasks = [];
let taskFilter = "all";
let plannerMode = "task";
let plannerEditIndex = null;

const defaultTransactions = [
  { name: "Salary", category: "Income", date: "Dec 02", type: "Income", amount: 4200 },
  { name: "Apartment rent", category: "Housing", date: "Dec 01", type: "Expense", amount: -1600 },
  { name: "Grocery market", category: "Food", date: "Nov 30", type: "Expense", amount: -186 },
  { name: "Freelance project", category: "Income", date: "Nov 28", type: "Income", amount: 850 },
  { name: "Train pass", category: "Transport", date: "Nov 27", type: "Expense", amount: -95 }
];
let transactions = [];
let toastTimer = 0;

function applyTheme(theme = localStorage.getItem("notebook-theme") || "light") {
  document.documentElement.dataset.theme = theme;
  const toggle = document.querySelector("#theme-toggle");
  if (toggle) toggle.checked = theme === "dark";
}

applyTheme();

document.querySelector("#password-toggle").addEventListener("click", (event) => {
  const showPassword = password.type === "password";
  password.type = showPassword ? "text" : "password";
  event.currentTarget.setAttribute("aria-pressed", String(showPassword));
  event.currentTarget.setAttribute("aria-label", showPassword ? "Hide password" : "Show password");
});

document.querySelector("#auth-switch").addEventListener("click", () => {
  signUpMode = !signUpMode;
  nameField.hidden = !signUpMode;
  document.querySelector("#auth-eyebrow").textContent = signUpMode ? "Get started" : "Welcome back";
  document.querySelector("#auth-title").textContent = signUpMode ? "Create your account" : "Sign in to your account";
  document.querySelector("#auth-submit-label").textContent = signUpMode ? "Create account" : "Sign in";
  document.querySelector("#auth-switch-copy").textContent = signUpMode ? "Already have an account?" : "Don't have an account?";
  document.querySelector("#auth-switch").textContent = signUpMode ? "Sign in" : "Create account";
});

authForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  let valid = true;
  document.querySelectorAll(".error").forEach((element) => element.textContent = "");
  username.classList.remove("invalid");
  password.classList.remove("invalid");
  setAuthFeedback("");
  if (signUpMode && !fullName.value.trim()) {
    document.querySelector("#name-error").textContent = "Please enter your name.";
    valid = false;
  }
  if (!username.validity.valid || !username.value.trim()) {
    document.querySelector("#username-error").textContent = "Enter a valid email address.";
    username.classList.add("invalid");
    valid = false;
  }
  if (!password.value) {
    document.querySelector("#password-error").textContent = "Please enter your password.";
    password.classList.add("invalid");
    valid = false;
  }
  if (!valid) return;

  const submitButton = authForm.querySelector('button[type="submit"]');
  submitButton.disabled = true;
  document.querySelector("#auth-submit-label").textContent = signUpMode ? "Creating account..." : "Signing in...";
  try {
    if (signUpMode) {
      const credential = await createUserWithEmailAndPassword(auth, username.value.trim(), password.value);
      await updateProfile(credential.user, { displayName: fullName.value.trim() });
      currentUser = credential.user;
      enterDashboard(fullName.value.trim());
    } else {
      await signInWithEmailAndPassword(auth, username.value.trim(), password.value);
    }
  } catch (error) {
    setAuthFeedback(authErrorMessage(error.code));
  } finally {
    submitButton.disabled = false;
    document.querySelector("#auth-submit-label").textContent = signUpMode ? "Create account" : "Sign in";
  }
});

document.querySelector("#forgot-password").addEventListener("click", () => document.querySelector("#reset-dialog").showModal());
document.querySelector("#send-reset").addEventListener("click", async () => {
  const email = document.querySelector("#reset-email");
  if (!email.checkValidity()) return email.reportValidity();
  const button = document.querySelector("#send-reset");
  button.disabled = true;
  try {
    await sendPasswordResetEmail(auth, email.value.trim());
    button.textContent = "Reset email sent";
    window.setTimeout(() => {
      document.querySelector("#reset-dialog").close();
      button.textContent = "Send reset link";
    }, 900);
  } catch (error) {
    setAuthFeedback(authErrorMessage(error.code));
    document.querySelector("#reset-dialog").close();
  } finally {
    button.disabled = false;
  }
});

function setAuthFeedback(message) {
  document.querySelector("#auth-feedback").textContent = message;
}

function pushDeviceStorageKey(uid) {
  return `notebook-push-device-${uid}`;
}

function setPushNotificationStatus(message, isError = false) {
  pushNotificationStatus.textContent = message;
  pushNotificationStatus.dataset.error = String(isError);
}

function updatePushNotificationStatus() {
  if (!("Notification" in window) || !("serviceWorker" in navigator)) {
    setPushNotificationStatus("This browser does not support web push notifications.");
    return;
  }
  if (Notification.permission === "denied") {
    setPushNotificationStatus("Notifications are blocked in this browser's site settings.");
    return;
  }
  const registeredDeviceId = currentUser
    ? localStorage.getItem(pushDeviceStorageKey(currentUser.uid))
    : null;
  enablePushNotificationsButton.textContent = registeredDeviceId ? "Refresh registration" : "Enable this device";
  setPushNotificationStatus(
    registeredDeviceId
      ? "This browser is registered to receive push notifications."
      : "Enable notifications on this device to receive a test push."
  );
}

async function getMessagingServiceWorkerRegistration() {
  const workerUrl = new URL("./firebase-messaging-sw.js", import.meta.url);
  const appScope = new URL("./", import.meta.url).href;
  const registrations = await navigator.serviceWorker.getRegistrations();
  const existingMessagingRegistration = registrations.find((registration) =>
    [registration.active, registration.waiting, registration.installing]
      .some((worker) => worker?.scriptURL === workerUrl.href)
  );
  if (existingMessagingRegistration) return existingMessagingRegistration;

  if (registrations.some((registration) => registration.scope === appScope)) {
    throw new Error("An existing service worker uses this site scope. Integrate FCM into it before registering another worker.");
  }
  return navigator.serviceWorker.register(workerUrl.href, { scope: appScope });
}

function createPushDeviceId() {
  const randomBytes = new Uint8Array(16);
  crypto.getRandomValues(randomBytes);
  return Array.from(randomBytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function enablePushNotifications() {
  if (!currentUser) {
    setPushNotificationStatus("Sign in before registering this device.", true);
    return;
  }
  if (!window.isSecureContext || !("Notification" in window) || !("serviceWorker" in navigator)) {
    setPushNotificationStatus("Push notifications require a supported browser and a secure HTTPS connection.", true);
    return;
  }

  const user = currentUser;
  const button = enablePushNotificationsButton;
  button.disabled = true;
  button.textContent = "Enabling...";
  setPushNotificationStatus("Waiting for notification permission...");
  try {
    const permission = await Notification.requestPermission();
    if (permission !== "granted") {
      throw new Error(permission === "denied"
        ? "Notification permission is blocked in this browser's site settings."
        : "Notification permission was not granted.");
    }
    if (!(await isSupported())) {
      throw new Error("Firebase Cloud Messaging is not supported by this browser.");
    }

    const serviceWorkerRegistration = await getMessagingServiceWorkerRegistration();
    messagingInstance ||= getMessaging(firebaseApp);
    const token = await getToken(messagingInstance, {
      vapidKey: firebaseVapidKey,
      serviceWorkerRegistration
    });
    if (!token) throw new Error("Firebase did not return a registration token.");
    if (!currentUser || currentUser.uid !== user.uid) {
      throw new Error("Your signed-in account changed before registration finished. Please try again.");
    }

    const storageKey = pushDeviceStorageKey(user.uid);
    const deviceId = localStorage.getItem(storageKey) || createPushDeviceId();
    await setDoc(doc(firestore, "users", user.uid, "devices", deviceId), {
      token,
      updatedAt: serverTimestamp()
    }, { merge: true });
    localStorage.setItem(storageKey, deviceId);
    button.textContent = "Refresh registration";
    setPushNotificationStatus("This browser is registered. Send a test message from Firebase Console to verify delivery.");

    if (!foregroundMessageListenerAttached) {
      onMessage(messagingInstance, (payload) => {
        const notification = payload.notification || payload.data || {};
        const message = [notification.title, notification.body].filter(Boolean).join(" — ");
        showToast(message || "Test push notification received.");
      });
      foregroundMessageListenerAttached = true;
    }
  } catch (error) {
    const message = error.code === "permission-denied"
      ? "Firestore denied device registration. Add a user-only rule for this user's devices."
      : error.message || "Unknown error.";
    setPushNotificationStatus(`Could not register this device: ${message}`, true);
    button.textContent = "Enable this device";
  } finally {
    button.disabled = false;
  }
}

enablePushNotificationsButton.addEventListener("click", enablePushNotifications);

function authErrorMessage(code) {
  const messages = {
    "auth/email-already-in-use": "An account already exists for this email. Sign in instead.",
    "auth/invalid-email": "Enter a valid email address.",
    "auth/weak-password": "Choose a password with at least 6 characters.",
    "auth/operation-not-allowed": "Email and password sign-in is disabled in Firebase Authentication settings.",
    "auth/invalid-credential": "Email or password is incorrect.",
    "auth/user-not-found": "Email or password is incorrect.",
    "auth/wrong-password": "Email or password is incorrect.",
    "auth/user-disabled": "This account has been disabled. Contact support.",
    "auth/network-request-failed": "Could not connect to Firebase. Check your internet connection."
  };
  return messages[code] || "Authentication failed. Please try again.";
}

onAuthStateChanged(auth, (user) => {
  currentUser = user;
  if (user) {
    enterDashboard(user.displayName || user.email?.split("@")[0] || "Notebook user");
  } else {
    authApp.hidden = false;
    dashboardApp.hidden = true;
  }
}, (error) => {
  setAuthFeedback(authErrorMessage(error.code));
});

document.querySelectorAll("[data-sign-out]").forEach((button) => button.addEventListener("click", async () => {
  try {
    await signOut(auth);
  } catch (error) {
    window.alert(authErrorMessage(error.code));
  }
}));

function enterDashboard(name) {
  authApp.hidden = true;
  dashboardApp.hidden = false;
  const transactionStorageKey = `notebook-transactions-${currentUser.uid}`;
  transactions = JSON.parse(localStorage.getItem(transactionStorageKey) || "null") || structuredClone(defaultTransactions);
  const categoryStorageKey = `notebook-categories-${currentUser.uid}`;
  transactionCategories = JSON.parse(localStorage.getItem(categoryStorageKey) || "null") || [...defaultTransactionCategories];
  goals = JSON.parse(localStorage.getItem(`notebook-goals-${currentUser.uid}`) || "null") || structuredClone(defaultGoals);
  tasks = JSON.parse(localStorage.getItem(`notebook-tasks-${currentUser.uid}`) || "null") || structuredClone(defaultTasks);
  credits = JSON.parse(localStorage.getItem(`notebook-credits-${currentUser.uid}`) || "null") || [];
  stickyNotes = JSON.parse(localStorage.getItem(`notebook-notes-${currentUser.uid}`) || "null") || [];
  budgets = JSON.parse(localStorage.getItem(`notebook-budgets-${currentUser.uid}`) || "null") || [];
  ensureCurrentRecurringTransactions();
  const savedDashboardCharts = JSON.parse(localStorage.getItem(`notebook-dashboard-charts-${currentUser.uid}`) || "null");
  dashboardCharts = normalizeDashboardCharts(savedDashboardCharts);
  renderDashboardChartInstances();
  dashboardWidgetHeights = JSON.parse(localStorage.getItem(`notebook-dashboard-heights-${currentUser.uid}`) || "null") || {};
  dashboardWidgetWidths = JSON.parse(localStorage.getItem(`notebook-dashboard-widths-${currentUser.uid}`) || "null") || {};
  dashboardWidgetOrder = JSON.parse(localStorage.getItem(`notebook-dashboard-order-${currentUser.uid}`) || "null") || [];
  applyDashboardWidgetOrder();
  localStorage.setItem(`notebook-dashboard-order-${currentUser.uid}`, JSON.stringify(dashboardWidgetOrder));
  applyDashboardCharts();
  applyDashboardWidgetHeights();
  ensureCurrentMonthlyPayments();
  taskFilter = "all";
  document.querySelectorAll("[data-task-filter]").forEach((button) => button.classList.toggle("active", button.dataset.taskFilter === taskFilter));
  document.querySelector("#currency-select").value = currency;
  document.querySelector("#profile-name").textContent = name;
  document.querySelector("#profile-avatar").textContent = name.charAt(0).toUpperCase();
  document.querySelector("#settings-name").value = name;
  document.querySelector("#total-balance-currency").textContent = currency;
  document.querySelector("#topbar-date").textContent = new Intl.DateTimeFormat("en", { weekday:"long", month:"long", day:"numeric" }).format(new Date());
  activeCustomRange = null;
  renderDashboard("daily");
  renderTasks();
  renderGoals();
  renderTransactions();
  renderCredits();
  renderStickyNotes();
  renderDashboardChartSettings();
  renderSettingsCategories();
  renderBudgets();
  updatePushNotificationStatus();
  window.NotebookDashboard?.init(currentUser.uid);
}

document.querySelectorAll(".nav-item[data-view]").forEach((button) => {
  button.addEventListener("click", () => switchView(button.dataset.view, button.dataset.transactionFilter));
});
document.querySelectorAll("[data-view-target]").forEach((button) => button.addEventListener("click", () => switchView(button.dataset.viewTarget)));
document.querySelectorAll("[data-mobile-view]").forEach((button) => button.addEventListener("click", () => {
  const view = button.dataset.mobileView;
  switchView(view, view === "money" ? "all" : null);
}));
document.querySelector("#bottom-nav-more").addEventListener("click", () => mobileMenuToggle.click());
document.querySelectorAll("[data-add-goal]").forEach((button) => button.addEventListener("click", () => openPlannerDialog("goal")));

const mobileNavigation = document.querySelector("#mobile-navigation");
const mobileMenuToggle = document.querySelector("#mobile-menu-toggle");
const mobileNavBackdrop = document.querySelector("#mobile-nav-backdrop");
const mobileNavigationMediaQuery = window.matchMedia("(max-width: 620px)");

mobileNavigation.inert = mobileNavigationMediaQuery.matches;
mobileNavigation.setAttribute("aria-hidden", String(mobileNavigationMediaQuery.matches));

mobileMenuToggle.addEventListener("click", () => {
  const isOpen = mobileNavigation.classList.toggle("mobile-open");
  mobileNavBackdrop.hidden = !isOpen;
  document.body.classList.toggle("mobile-menu-open", isOpen);
  mobileNavigation.inert = !isOpen;
  mobileNavigation.setAttribute("aria-hidden", String(!isOpen));
  mobileMenuToggle.setAttribute("aria-expanded", String(isOpen));
  mobileMenuToggle.setAttribute("aria-label", isOpen ? "Close navigation" : "Open navigation");
  document.querySelector("#bottom-nav-more").setAttribute("aria-expanded", String(isOpen));
  if (isOpen) mobileNavigation.querySelector(".nav-item.active")?.focus();
});

mobileNavBackdrop.addEventListener("click", () => closeMobileNavigation());
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") closeMobileNavigation();
});
window.addEventListener("resize", () => {
  if (!mobileNavigationMediaQuery.matches) {
    closeMobileNavigation(false);
  } else if (!mobileNavigation.classList.contains("mobile-open")) {
    mobileNavigation.inert = true;
    mobileNavigation.setAttribute("aria-hidden", "true");
  }
});

function closeMobileNavigation(restoreFocus = true) {
  const wasOpen = mobileNavigation.classList.contains("mobile-open");
  mobileNavigation.classList.remove("mobile-open");
  mobileNavBackdrop.hidden = true;
  document.body.classList.remove("mobile-menu-open");
  mobileNavigation.inert = mobileNavigationMediaQuery.matches;
  mobileNavigation.setAttribute("aria-hidden", String(mobileNavigationMediaQuery.matches));
  mobileMenuToggle.setAttribute("aria-expanded", "false");
  mobileMenuToggle.setAttribute("aria-label", "Open navigation");
  document.querySelector("#bottom-nav-more").setAttribute("aria-expanded", "false");
  if (wasOpen && restoreFocus && mobileNavigationMediaQuery.matches) {
    mobileMenuToggle.focus();
  }
}

function switchView(view, filter = null) {
  closeMobileNavigation();
  if (view === "money" && filter) {
    transactionFilter = filter;
    document.querySelector("#transaction-filter").value = filter;
    renderTransactions();
  }
  document.querySelectorAll(".nav-item").forEach((item) => {
    const active = item.dataset.view === view
      && (view !== "money" || (item.dataset.transactionFilter || "all") === transactionFilter);
    item.classList.toggle("active", active);
  });
  document.querySelectorAll("[data-mobile-view]").forEach((item) => item.classList.toggle("active", item.dataset.mobileView === (view === "budgets" || view === "savings" ? "tasks" : view === "reports" || view === "credits" || view === "settings" ? "" : view)));
  document.querySelector("#bottom-nav-more").classList.toggle("active", ["budgets", "savings", "reports", "credits", "settings"].includes(view));
  document.querySelectorAll(".view").forEach((panel) => panel.classList.remove("active"));
  document.querySelector(`#view-${view}`).classList.add("active");
  const pageTitles = {
    dashboard: "Dashboard",
    money: transactionFilter === "all" ? "Transactions" : transactionFilter === "Expense" ? "Expenses" : transactionFilter === "Income" ? "Income" : "Transactions",
    tasks: "Tasks & Payments",
    savings: "Savings Goals",
    budgets: "Budgets",
    reports: "Reports",
    credits: "Credits",
    settings: "Settings"
  };
  document.querySelector("#page-title").textContent = pageTitles[view];
  document.querySelector("#quick-add").hidden = view === "money" || view === "budgets" || view === "reports" || view === "savings";
  if (view === "dashboard") renderDashboard(activeDashboardPeriod, activeCustomRange);
  if (view === "reports") renderReports();
  if (view === "budgets") renderBudgets();
  if (view === "savings") renderGoals();
}

document.querySelectorAll("#period-tabs button").forEach((button) => button.addEventListener("click", () => {
  document.querySelectorAll("#period-tabs button").forEach((item) => item.classList.remove("active"));
  button.classList.add("active");
  document.querySelector("#custom-dates").hidden = true;
  document.querySelector("#month-select").hidden = button.dataset.period !== "monthly";
  activeDashboardPeriod = button.dataset.period;
  activeCustomRange = null;
  renderDashboard(button.dataset.period);
}));

document.querySelector("#month-select").addEventListener("change", (event) => {
  if (!event.target.value) return;
  activeDashboardPeriod = "monthly";
  activeCustomRange = null;
  renderDashboard("monthly");
});

document.querySelector("#custom-date-button").addEventListener("click", () => {
  document.querySelector("#custom-dates").hidden = false;
});
document.querySelector("#apply-dates").addEventListener("click", () => {
  const from = document.querySelector("#date-from").value;
  const to = document.querySelector("#date-to").value;
  if (!from || !to) {
    document.querySelector("#date-from").reportValidity();
    document.querySelector("#date-to").reportValidity();
    return;
  }
  if (from > to) {
    window.alert("The start date must be on or before the end date.");
    return;
  }
  activeDashboardPeriod = "custom";
  activeCustomRange = { from, to };
  renderDashboard("custom", activeCustomRange);
});

function formatMoney(value, currencyCode = currency) {
  return new Intl.NumberFormat(currencyCode === "INR" ? "en-IN" : "en-AE", {
    style:"currency",
    currency: currencyCode,
    maximumFractionDigits:0
  }).format(value);
}

function toLocalDate(value) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function transactionDate(transaction) {
  if (transaction.dateISO) return toLocalDate(transaction.dateISO);
  const parsed = new Date(`${transaction.date || ""} ${new Date().getFullYear()}`);
  return Number.isNaN(parsed.getTime()) ? null : new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
}

function dashboardRange(period, customRange) {
  const today = new Date();
  const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const tomorrow = new Date(todayStart);
  tomorrow.setDate(tomorrow.getDate() + 1);
  if (period === "daily") return { start: todayStart, end: tomorrow, unit: "day" };
  if (period === "week") {
    const start = new Date(todayStart);
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
    return { start, end: tomorrow, unit: "day" };
  }
  if (period === "month") return { start: new Date(today.getFullYear(), today.getMonth(), 1), end: tomorrow, unit: "week" };
  if (period === "lastMonth") return {
    start: new Date(today.getFullYear(), today.getMonth() - 1, 1),
    end: new Date(today.getFullYear(), today.getMonth(), 1),
    unit: "week"
  };
  if (period === "6months") {
    const start = new Date(today.getFullYear(), today.getMonth() - 5, 1);
    return { start, end: tomorrow, unit: "month" };
  }
  if (period === "year") return { start: new Date(today.getFullYear(), 0, 1), end: tomorrow, unit: "month" };
  if (period === "custom" && customRange) {
    const start = toLocalDate(customRange.from);
    const end = toLocalDate(customRange.to);
    end.setDate(end.getDate() + 1);
    const days = Math.ceil((end - start) / 86400000);
    return { start, end, unit: days <= 14 ? "day" : days <= 90 ? "week" : "month" };
  }
  const selectedMonth = document.querySelector("#month-select").value;
  const monthIndex = selectedMonth
    ? new Date(`${selectedMonth} 1, ${today.getFullYear()}`).getMonth()
    : today.getMonth();
  return {
    start: new Date(today.getFullYear(), monthIndex, 1),
    end: new Date(today.getFullYear(), monthIndex + 1, 1),
    unit: "week"
  };
}

function createCashflowBuckets(range) {
  const buckets = [];
  let cursor = new Date(range.start);
  while (cursor < range.end) {
    const next = new Date(cursor);
    if (range.unit === "day") next.setDate(next.getDate() + 1);
    else if (range.unit === "week") next.setDate(next.getDate() + 7);
    else next.setMonth(next.getMonth() + 1, 1);
    const bucketEnd = next < range.end ? next : new Date(range.end);
    let label;
    if (range.unit === "day") {
      label = new Intl.DateTimeFormat("en", { month:"short", day:"numeric" }).format(cursor);
    } else if (range.unit === "week") {
      label = new Intl.DateTimeFormat("en", { month:"short", day:"numeric" }).format(cursor);
    } else {
      label = new Intl.DateTimeFormat("en", { month:"short" }).format(cursor);
    }
    buckets.push({ start: new Date(cursor), end: bucketEnd, label, income: 0, expense: 0 });
    cursor = bucketEnd;
  }

  transactions.forEach((transaction) => {
    if ((transaction.currency || "AED") !== currency) return;
    const date = transactionDate(transaction);
    if (!date || date < range.start || date >= range.end) return;
    const bucket = buckets.find((item) => date >= item.start && date < item.end);
    if (!bucket) return;
    if (transaction.type === "Income") bucket.income += Math.abs(Number(transaction.amount) || 0);
    else if (transaction.type === "Expense") bucket.expense += Math.abs(Number(transaction.amount) || 0);
  });
  return buckets;
}

function renderDashboard(period, customRange) {
  activeDashboardPeriod = period;
  if (period === "custom" && customRange) activeCustomRange = customRange;
  const range = dashboardRange(period, period === "custom" ? customRange || activeCustomRange : null);
  const buckets = createCashflowBuckets(range);
  const income = buckets.reduce((total, bucket) => total + bucket.income, 0);
  const expense = buckets.reduce((total, bucket) => total + bucket.expense, 0);
  const totalBalance = transactions.reduce((total, transaction) => {
    if ((transaction.currency || "AED") !== currency || transaction.type === "Transfer") return total;
    return total + (Number(transaction.amount) || 0);
  }, 0);
  const savings = goals.reduce((total, goal) => total + ((goal.currency || "AED") === currency ? Number(goal.current) || 0 : 0), 0)
    + transactions.reduce((total, transaction) => total + (
      transaction.type === "Savings" && (transaction.currency || "AED") === currency
        ? Math.abs(Number(transaction.amount) || 0)
        : 0
    ), 0);
  const chartData = {
    labels: buckets.map((bucket) => bucket.label),
    income: buckets.map((bucket) => bucket.income),
    expense: buckets.map((bucket) => bucket.expense)
  };
  document.querySelector("#income-total").textContent = formatMoney(income);
  document.querySelector("#expense-total").textContent = formatMoney(expense);
  document.querySelector("#balance-total").textContent = formatMoney(income - expense);
  document.querySelector("#total-balance").textContent = formatMoney(totalBalance);
  document.querySelector("#total-balance-currency").textContent = currency;
  document.querySelector("#savings-total").textContent = formatMoney(savings);
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  document.querySelector("#dashboard-greeting").textContent = `${greeting}, ${document.querySelector("#profile-name").textContent}`;
  document.querySelector("#spending-total").textContent = formatCompactMoney(expense);
  if (!document.querySelector('[data-dashboard-widget="cashflow"]').hidden) drawCashflowChart(chartData);
  if (!document.querySelector('[data-dashboard-widget="spending"]').hidden) drawSpendingChart();
  document.querySelectorAll(".dashboard-chart-instance").forEach((widget) => {
    const instance = dashboardCharts.instances.find((chart) => chart.id === widget.dataset.chartInstanceId);
    if (!instance) return;
    if (instance.chart === "cashflow") {
      drawCashflowChart(chartData, instance.type, widget.querySelector("[data-chart-instance-canvas]"));
    } else {
      widget.querySelector("[data-spending-total]").textContent = formatCompactMoney(expense);
      drawSpendingChart(
        widget.querySelector("[data-chart-instance-canvas]"),
        instance.type,
        widget.querySelector("[data-spending-category-list]")
      );
    }
  });
  if (document.querySelector("#view-reports").classList.contains("active")) renderReports();
  if (document.querySelector("#view-budgets").classList.contains("active")) renderBudgets();
  window.NotebookDashboard?.render({
    metrics: {
      balance: { label: "Net balance", value: formatMoney(income - expense) },
      income: { label: "Income", value: formatMoney(income) },
      expenses: { label: "Expenses", value: formatMoney(expense) },
      savings: { label: "Savings", value: formatMoney(savings) },
      pendingTasks: { label: "Pending tasks", value: String(tasks.filter((task) => !task.done).length) },
      activeGoals: { label: "Active goals", value: String(goals.filter((goal) => goal.current < goal.target).length) }
    },
    enabledWidgets: {
      cashflow: dashboardCharts.cashflow.enabled,
      spending: dashboardCharts.spending.enabled
    },
    tasks,
    goals,
    credits,
    transactions,
    formatMoney,
    formatDate: formatDateLabel,
    drawCashflow: (canvas, type) => drawCashflowChart(chartData, type, canvas),
    drawSpending: (canvas, type, categoryList) => drawSpendingChart(canvas, type, categoryList),
    redrawCashflow: () => drawCashflowChart(chartData),
    redrawSpending: () => drawSpendingChart(),
    onCompleteTask: openTaskCompleteDialog,
    actions: {
      transaction: () => openAddDialog("transaction"),
      task: () => openPlannerDialog("task"),
      goal: () => openPlannerDialog("goal"),
      credit: () => openCreditDialog(),
      note: () => openStickyNoteDialog()
    }
  });
}

function renderReports() {
  const range = dashboardRange("6months", null);
  const buckets = createCashflowBuckets(range);
  drawCashflowChart({
    labels: buckets.map((bucket) => bucket.label),
    income: buckets.map((bucket) => bucket.income),
    expense: buckets.map((bucket) => bucket.expense)
  }, "area", document.querySelector("#report-cashflow-chart"));
  const totals = document.querySelector("#report-monthly-totals");
  let startingSavings = goals.reduce((sum, goal) => {
    if ((goal.currency || "AED") !== currency) return sum;
    const contributions = (goal.contributions || []).reduce((value, item) => value + (Number(item.amount) || 0), 0);
    return sum + Math.max(0, (Number(goal.current) || 0) - contributions);
  }, 0);
  const savingsTransactions = transactions.filter((transaction) =>
    transaction.type === "Savings" && (transaction.currency || "AED") === currency
  );
  goals.forEach((goal) => {
    if ((goal.currency || "AED") !== currency) return;
    (goal.contributions || []).forEach((contribution) => {
      const date = contribution.date ? toLocalDate(contribution.date) : null;
      if (date && date < range.start) startingSavings += Number(contribution.amount) || 0;
    });
  });
  savingsTransactions.forEach((transaction) => {
    const date = transactionDate(transaction);
    if (date && date < range.start) startingSavings += Math.abs(Number(transaction.amount) || 0);
  });
  let runningSavings = startingSavings;
  const savingsGrowth = buckets.map((bucket) => {
    goals.forEach((goal) => {
      if ((goal.currency || "AED") !== currency) return;
      (goal.contributions || []).forEach((contribution) => {
        const date = contribution.date ? toLocalDate(contribution.date) : null;
        if (date && date >= bucket.start && date < bucket.end) runningSavings += Number(contribution.amount) || 0;
      });
    });
    savingsTransactions.forEach((transaction) => {
      const date = transactionDate(transaction);
      if (date && date >= bucket.start && date < bucket.end) runningSavings += Math.abs(Number(transaction.amount) || 0);
    });
    return runningSavings;
  });
  drawCashflowChart({
    labels: buckets.map((bucket) => bucket.label),
    income: savingsGrowth,
    expense: buckets.map(() => 0)
  }, "line", document.querySelector("#report-savings-chart"));
  totals.innerHTML = buckets.map((bucket) => {
    const net = bucket.income - bucket.expense;
    return `<div class="report-month-row"><span>${escapeHtml(bucket.label)}</span><span class="amount-income">${formatMoney(bucket.income)}</span><span class="amount-expense">${formatMoney(bucket.expense)}</span><strong class="${net >= 0 ? "amount-income" : "amount-expense"}">${formatMoney(net)}</strong></div>`;
  }).join("") || "<p>No activity in this period.</p>";
}

function normalizeDashboardCharts(saved) {
  const charts = structuredClone(defaultDashboardCharts);
  for (const [name, definition] of Object.entries(dashboardChartDefinitions)) {
    const stored = saved?.[name];
    if (!stored) continue;
    charts[name].enabled = Boolean(stored.enabled);
    if (definition.types.some(([type]) => type === stored.type)) charts[name].type = stored.type;
  }
  const instanceIds = new Set();
  charts.instances = (Array.isArray(saved?.instances) ? saved.instances : [])
    .filter((instance) => instance && dashboardChartDefinitions[instance.chart]?.types.some(([type]) => type === instance.type))
    .map((instance) => {
      let id = typeof instance.id === "string" && /^[a-z0-9-]+$/i.test(instance.id)
        ? instance.id
        : createDashboardChartInstanceId();
      while (instanceIds.has(id)) id = createDashboardChartInstanceId();
      instanceIds.add(id);
      return { id, chart: instance.chart, type: instance.type };
    });
  return charts;
}

function createDashboardChartInstanceId() {
  return `chart-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function renderDashboardChartInstances() {
  const dashboardGrid = document.querySelector(".dashboard-grid");
  dashboardGrid.querySelectorAll(".dashboard-chart-instance").forEach((widget) => widget.remove());
  dashboardCharts.instances.forEach((instance) => {
    const label = dashboardChartDefinitions[instance.chart].label;
    const widget = document.createElement("article");
    widget.className = `chart-card ${instance.chart}-card dashboard-widget dashboard-chart-instance`;
    widget.dataset.dashboardWidget = `chart-${instance.id}`;
    widget.dataset.chartKind = instance.chart;
    widget.dataset.chartInstanceId = instance.id;
    widget.innerHTML = instance.chart === "cashflow"
      ? `<div class="card-heading"><div><p>${label}</p><h2>Income vs. expenses</h2></div><div class="chart-legend"><span><i class="income-dot"></i>Income</span><span><i class="expense-dot"></i>Expense</span></div></div><button class="widget-move-handle" type="button" data-widget-move aria-label="Move ${label} widget; press and hold for 3 seconds"><span class="widget-move-grip" aria-hidden="true"></span></button><canvas data-chart-instance-canvas height="260"></canvas><button class="widget-resize-handle" type="button" data-widget-resize aria-label="Resize ${label} chart widget"></button>`
      : `<div class="card-heading"><div><p>${label}</p><h2>By category</h2></div></div><button class="widget-move-handle" type="button" data-widget-move aria-label="Move ${label} widget; press and hold for 3 seconds"><span class="widget-move-grip" aria-hidden="true"></span></button><div class="donut-wrap"><canvas data-chart-instance-canvas width="190" height="190"></canvas><div class="donut-center"><strong data-spending-total></strong><span>Total</span></div></div><div class="category-list" data-spending-category-list></div><button class="widget-resize-handle" type="button" data-widget-resize aria-label="Resize ${label} chart widget"></button>`;
    dashboardGrid.insertBefore(widget, dashboardGrid.querySelector(".goals-card"));
  });
}

function applyDashboardWidgetOrder() {
  const dashboardGrid = document.querySelector(".dashboard-grid");
  const widgets = [...dashboardGrid.children];
  const orderedWidgets = dashboardWidgetOrder
    .map((name) => widgets.find((widget) => widget.dataset.dashboardWidget === name))
    .filter(Boolean);
  const orderedNames = new Set(orderedWidgets.map((widget) => widget.dataset.dashboardWidget));
  const remainingWidgets = widgets.filter((widget) => !orderedNames.has(widget.dataset.dashboardWidget));
  [...orderedWidgets, ...remainingWidgets].forEach((widget) => dashboardGrid.append(widget));
  dashboardWidgetOrder = [...dashboardGrid.children].map((widget) => widget.dataset.dashboardWidget);
}

function applyDashboardCharts() {
  document.querySelectorAll("[data-dashboard-widget]").forEach((widget) => {
    const chart = dashboardCharts[widget.dataset.dashboardWidget];
    if (chart) widget.hidden = !chart.enabled;
  });
}

function saveDashboardCharts() {
  localStorage.setItem(`notebook-dashboard-charts-${currentUser.uid}`, JSON.stringify(dashboardCharts));
  applyDashboardCharts();
  renderDashboardChartInstances();
  applyDashboardWidgetOrder();
  localStorage.setItem(`notebook-dashboard-order-${currentUser.uid}`, JSON.stringify(dashboardWidgetOrder));
  applyDashboardWidgetHeights();
  renderDashboardChartSettings();
  if (document.querySelector("#view-dashboard").classList.contains("active")) {
    renderDashboard(activeDashboardPeriod, activeCustomRange);
  }
}

function renderDashboardChartSettings() {
  const settings = document.querySelector("#dashboard-chart-settings");
  if (!settings) return;
  const chartControls = Object.entries(dashboardChartDefinitions)
    .filter(([name]) => dashboardCharts[name].enabled)
    .map(([name, definition]) => ({
      id: null,
      chart: name,
      label: definition.label,
      type: dashboardCharts[name].type
    }));
  const instanceCounts = Object.fromEntries(Object.keys(dashboardChartDefinitions)
    .map((name) => [name, dashboardCharts[name].enabled ? 1 : 0]));
  dashboardCharts.instances.forEach((instance) => {
    instanceCounts[instance.chart] += 1;
    chartControls.push({
      id: instance.id,
      chart: instance.chart,
      label: `${dashboardChartDefinitions[instance.chart].label} ${instanceCounts[instance.chart]}`,
      type: instance.type
    });
  });
  settings.innerHTML = chartControls.map((chart) => {
    const definition = dashboardChartDefinitions[chart.chart];
    const selectorAttribute = chart.id
      ? `data-chart-instance-type="${escapeHtml(chart.id)}"`
      : `data-chart-type="${chart.chart}"`;
    const removeAttribute = chart.id
      ? `data-remove-chart-instance="${escapeHtml(chart.id)}"`
      : `data-remove-dashboard-chart="${chart.chart}"`;
    return `<div class="dashboard-chart-setting"><div><strong>${chart.label}</strong><span>Choose how this chart appears</span></div><select ${selectorAttribute} aria-label="${chart.label} chart style">${definition.types.map(([value, label]) => `<option value="${value}" ${chart.type === value ? "selected" : ""}>${label}</option>`).join("")}</select><button class="table-action delete-action" type="button" ${removeAttribute}>Remove</button></div>`;
  }).join("") || '<p class="empty-chart-settings">No charts on the dashboard. Add one above.</p>';

  const addSelect = document.querySelector("#add-dashboard-chart");
  const addButton = document.querySelector("#add-chart-to-dashboard");
  addSelect.value ||= Object.keys(dashboardChartDefinitions)[0];
  addSelect.disabled = false;
  addButton.disabled = false;
  addButton.textContent = "Add chart";
}

document.querySelector("#dashboard-chart-settings").addEventListener("change", (event) => {
  const select = event.target.closest("[data-chart-type]");
  const instanceSelect = event.target.closest("[data-chart-instance-type]");
  if (select) {
    dashboardCharts[select.dataset.chartType].type = select.value;
  } else if (instanceSelect) {
    const instance = dashboardCharts.instances.find((chart) => chart.id === instanceSelect.dataset.chartInstanceType);
    if (!instance) return;
    instance.type = instanceSelect.value;
  } else {
    return;
  }
  saveDashboardCharts();
});

document.querySelector("#dashboard-chart-settings").addEventListener("click", (event) => {
  const button = event.target.closest("[data-remove-dashboard-chart]");
  const instanceButton = event.target.closest("[data-remove-chart-instance]");
  if (button) {
    dashboardCharts[button.dataset.removeDashboardChart].enabled = false;
  } else if (instanceButton) {
    dashboardCharts.instances = dashboardCharts.instances.filter((instance) => instance.id !== instanceButton.dataset.removeChartInstance);
  } else {
    return;
  }
  saveDashboardCharts();
});

document.querySelector("#add-chart-to-dashboard").addEventListener("click", () => {
  const name = document.querySelector("#add-dashboard-chart").value;
  if (!dashboardChartDefinitions[name]) return;
  let id = createDashboardChartInstanceId();
  while (dashboardCharts.instances.some((instance) => instance.id === id)) id = createDashboardChartInstanceId();
  dashboardCharts.instances.push({
    id,
    chart: name,
    type: dashboardCharts[name].type
  });
  saveDashboardCharts();
});

function applyDashboardWidgetHeights() {
  document.querySelectorAll(".dashboard-widget").forEach((widget) => {
    const name = widget.dataset.dashboardWidget;
    const chartKind = widget.dataset.chartKind || name;
    if (!window.matchMedia("(max-width: 620px)").matches) {
      widget.style.height = "";
      widget.style.width = "";
      if (chartKind === "spending") {
        widget.querySelector(".donut-wrap").style.width = "";
        widget.querySelector(".donut-wrap").style.height = "";
      }
      return;
    }
    const height = Number(dashboardWidgetHeights[name]);
    const minimumHeight = chartKind === "cashflow" ? 245 : chartKind === "spending" ? 260 : 170;
    const hasSavedHeight = Number.isFinite(height) && height > 0;
    if (hasSavedHeight) {
      const boundedHeight = Math.max(minimumHeight, Math.min(720, height));
      widget.style.height = `${boundedHeight}px`;
    } else {
      widget.style.height = "";
    }
    const savedWidth = Number(dashboardWidgetWidths[name]);
    const availableWidth = widget.parentElement.clientWidth;
    if (Number.isFinite(savedWidth) && savedWidth > 0 && availableWidth > 0) {
      const minimumWidth = Math.min(220, availableWidth);
      widget.style.width = `${Math.max(minimumWidth, Math.min(availableWidth, savedWidth * availableWidth))}px`;
    } else {
      widget.style.width = "";
    }
    if (chartKind === "spending" && hasSavedHeight) {
      const chartSize = Math.max(108, Math.min(190, Math.round(Math.max(minimumHeight, Math.min(720, height)) * .48)));
      const donut = widget.querySelector(".donut-wrap");
      donut.style.width = `${chartSize}px`;
      donut.style.height = `${chartSize}px`;
    }
  });
}

const dashboardGrid = document.querySelector(".dashboard-grid");

dashboardGrid.addEventListener("pointerdown", (event) => {
  const handle = event.target.closest("[data-widget-resize]");
  if (!handle || !window.matchMedia("(max-width: 620px)").matches) return;
  event.preventDefault();
  const widget = handle.closest(".dashboard-widget");
  const name = widget.dataset.dashboardWidget;
  const chartKind = widget.dataset.chartKind || name;
  const initialHeight = widget.getBoundingClientRect().height;
  const initialWidth = widget.getBoundingClientRect().width;
  const availableWidth = widget.parentElement.clientWidth;
  if (availableWidth <= 0) return;
  const startY = event.clientY;
  const startX = event.clientX;
  const minimumHeight = chartKind === "cashflow" ? 245 : chartKind === "spending" ? 260 : 170;
  const maximumHeight = 720;
  const minimumWidth = Math.min(220, availableWidth);
  handle.setPointerCapture(event.pointerId);
  const onMove = (moveEvent) => {
    const height = Math.round(Math.max(minimumHeight, Math.min(maximumHeight, initialHeight + moveEvent.clientY - startY)));
    const width = Math.round(Math.max(minimumWidth, Math.min(availableWidth, initialWidth + moveEvent.clientX - startX)));
    widget.style.height = `${height}px`;
    widget.style.width = `${width}px`;
    if (chartKind === "spending") {
      const chartSize = Math.max(108, Math.min(190, Math.round(height * .48)));
      const donut = widget.querySelector(".donut-wrap");
      donut.style.width = `${chartSize}px`;
      donut.style.height = `${chartSize}px`;
    }
  };
  const onEnd = () => {
    handle.removeEventListener("pointermove", onMove);
    handle.removeEventListener("pointerup", onEnd);
    handle.removeEventListener("pointercancel", onEnd);
    const finalHeight = Number.parseFloat(widget.style.height) || initialHeight;
    const finalWidth = Number.parseFloat(widget.style.width) || initialWidth;
    dashboardWidgetHeights[name] = Math.round(finalHeight);
    localStorage.setItem(`notebook-dashboard-heights-${currentUser.uid}`, JSON.stringify(dashboardWidgetHeights));
    dashboardWidgetWidths[name] = finalWidth / availableWidth;
    localStorage.setItem(`notebook-dashboard-widths-${currentUser.uid}`, JSON.stringify(dashboardWidgetWidths));
    widget.style.width = `${dashboardWidgetWidths[name] * 100}%`;
    if (chartKind === "cashflow" || chartKind === "spending") renderDashboard(activeDashboardPeriod, activeCustomRange);
  };
  handle.addEventListener("pointermove", onMove);
  handle.addEventListener("pointerup", onEnd);
  handle.addEventListener("pointercancel", onEnd);
});

dashboardGrid.addEventListener("pointerdown", (event) => {
  const handle = event.target.closest("[data-widget-move]");
  if (!handle || !window.matchMedia("(max-width: 620px)").matches) return;
  event.preventDefault();
  const widget = handle.closest(".dashboard-widget");
  const pointerId = event.pointerId;
  const startX = event.clientX;
  const startY = event.clientY;
  const originalLabel = handle.getAttribute("aria-label");
  const originalTransform = widget.style.transform;
  let isDragging = false;
  let isCancelled = false;
  let dropTarget = null;
  let insertBeforeTarget = false;
  let moveToBeginning = false;
  let moveToEnd = false;
  const holdTimer = window.setTimeout(() => {
    if (isCancelled) return;
    isDragging = true;
    widget.classList.add("widget-moving");
    document.body.classList.add("widget-reordering");
    handle.setAttribute("aria-label", "Moving widget. Drag to a new position, then release.");
  }, 3000);
  handle.setPointerCapture(pointerId);

  const finish = () => {
    window.clearTimeout(holdTimer);
    handle.removeEventListener("pointermove", onMove);
    handle.removeEventListener("pointerup", finish);
    handle.removeEventListener("pointercancel", finish);
    widget.classList.remove("widget-moving");
    widget.style.transform = originalTransform;
    document.body.classList.remove("widget-reordering");
    handle.setAttribute("aria-label", originalLabel);
    if (isDragging) {
      if (dropTarget?.parentElement === dashboardGrid) {
        dashboardGrid.insertBefore(widget, insertBeforeTarget ? dropTarget : dropTarget.nextElementSibling);
      } else if (moveToBeginning) {
        const firstWidget = [...dashboardGrid.children].find((item) => item !== widget);
        if (firstWidget) dashboardGrid.insertBefore(widget, firstWidget);
      } else if (moveToEnd) {
        dashboardGrid.append(widget);
      }
      dashboardWidgetOrder = [...dashboardGrid.children].map((item) => item.dataset.dashboardWidget);
      localStorage.setItem(`notebook-dashboard-order-${currentUser.uid}`, JSON.stringify(dashboardWidgetOrder));
    }
  };

  const onMove = (moveEvent) => {
    if (!isDragging) {
      if (Math.hypot(moveEvent.clientX - startX, moveEvent.clientY - startY) > 10) {
        isCancelled = true;
        window.clearTimeout(holdTimer);
      }
      return;
    }
    moveEvent.preventDefault();
    widget.style.transform = `translate(${moveEvent.clientX - startX}px, ${moveEvent.clientY - startY}px)`;
    dropTarget = null;
    moveToBeginning = false;
    moveToEnd = false;
    const target = document.elementFromPoint(moveEvent.clientX, moveEvent.clientY)?.closest(".dashboard-widget");
    if (target && target !== widget && target.parentElement === dashboardGrid) {
      const bounds = target.getBoundingClientRect();
      dropTarget = target;
      insertBeforeTarget = moveEvent.clientY < bounds.top + bounds.height / 2;
      moveToBeginning = false;
      moveToEnd = false;
      return;
    }
    const remainingWidgets = [...dashboardGrid.children].filter((item) => item !== widget);
    if (remainingWidgets.length && moveEvent.clientY < remainingWidgets[0].getBoundingClientRect().top) {
      moveToBeginning = true;
    } else if (remainingWidgets.length) {
      const lastWidget = remainingWidgets[remainingWidgets.length - 1];
      if (moveEvent.clientY > lastWidget.getBoundingClientRect().bottom) {
        moveToEnd = true;
      }
    }
  };

  handle.addEventListener("pointermove", onMove);
  handle.addEventListener("pointerup", finish);
  handle.addEventListener("pointercancel", finish);
});

function formatCompactMoney(value) {
  const symbol = currency === "INR" ? "₹" : "AED ";
  return Math.abs(value) >= 1000
    ? symbol + (value / 1000).toFixed(1) + "k"
    : formatMoney(value);
}

function drawCashflowChart(data, chartType = dashboardCharts.cashflow.type, canvas = document.querySelector("#cashflow-chart")) {
  const rect = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  const chartHeight = rect.height || 260;
  canvas.width = rect.width * dpr;
  canvas.height = chartHeight * dpr;
  const ctx = canvas.getContext("2d");
  const chartTheme = getComputedStyle(document.documentElement);
  const incomeColor = chartTheme.getPropertyValue("--chart-income").trim() || "#47a37b";
  const expenseColor = chartTheme.getPropertyValue("--chart-expense").trim() || "#d96d79";
  const incomeFill = chartTheme.getPropertyValue("--chart-income-fill").trim() || "rgba(71,163,123,.2)";
  const expenseFill = chartTheme.getPropertyValue("--chart-expense-fill").trim() || "rgba(217,109,121,.18)";
  const chartGrid = chartTheme.getPropertyValue("--chart-grid").trim() || "#edf0f4";
  const chartLabel = chartTheme.getPropertyValue("--chart-label").trim() || "#8b92a2";
  const chartSurface = chartTheme.getPropertyValue("--surface").trim() || "#fff";
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, rect.width, chartHeight);
  const compact = rect.width < 380;
  const left = compact ? 54 : 72, right = 12, top = compact ? 14 : 22, bottom = compact ? 28 : 38;
  const width = Math.max(0, rect.width - left - right);
  const height = chartHeight - top - bottom;
  const maxValue = Math.max(0, ...data.income, ...data.expense);
  const axisMax = maxValue === 0 ? 1 : maxValue * 1.15;
  ctx.font = compact ? "9px DM Sans" : "11px DM Sans";
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  ctx.fillStyle = chartLabel;
  for (let i = 0; i <= 4; i++) {
    const y = top + height * i / 4;
    ctx.beginPath();
    ctx.moveTo(left, y);
    ctx.lineTo(left + width, y);
    ctx.strokeStyle = chartGrid;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillText(formatCompactMoney(axisMax * (4 - i) / 4), left - 10, y);
  }

  const xFor = (index) => data.labels.length <= 1
    ? left + width / 2
    : left + index * width / (data.labels.length - 1);
  const yFor = (value) => top + height - value / axisMax * height;
  if (maxValue === 0) {
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = chartLabel;
    ctx.fillText("No transactions for this period", left + width / 2, top + height / 2);
    ctx.textBaseline = "top";
    data.labels.forEach((label, index) => ctx.fillText(label, xFor(index), top + height + 12));
    return;
  }
  if (chartType === "bar") {
    const groupWidth = Math.min(compact ? 30 : 48, width / Math.max(data.labels.length, 1) * .68);
    const barWidth = Math.max(2, groupWidth / 2.2);
    data.labels.forEach((_, index) => {
      const center = xFor(index);
      [[data.income[index], incomeColor, -barWidth / 2 - 1], [data.expense[index], expenseColor, barWidth / 2 + 1]].forEach(([value, color, offset]) => {
        const barHeight = Number(value) / axisMax * height;
        if (barHeight <= 0) return;
        ctx.fillStyle = color;
        ctx.fillRect(center + offset, top + height - barHeight, barWidth, barHeight);
      });
    });
  }
  const drawSeries = (values, color, fillColor) => {
    if (!values.length || chartType === "bar") return;
    if (values.length === 1) {
      ctx.beginPath();
      ctx.arc(xFor(0), yFor(values[0]), compact ? 4 : 5, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      return;
    }
    const points = values.map((value, index) => ({ x: xFor(index), y: yFor(value) }));
    if (chartType === "area") {
      ctx.beginPath();
      ctx.moveTo(points[0].x, top + height);
      ctx.lineTo(points[0].x, points[0].y);
      points.slice(1).forEach((point) => ctx.lineTo(point.x, point.y));
      ctx.lineTo(points[points.length - 1].x, top + height);
      ctx.closePath();
      const gradient = ctx.createLinearGradient(0, top, 0, top + height);
      gradient.addColorStop(0, fillColor);
      gradient.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = gradient;
      ctx.fill();
    }

    ctx.beginPath();
    points.forEach((point, index) => index ? ctx.lineTo(point.x, point.y) : ctx.moveTo(point.x, point.y));
    ctx.strokeStyle = color;
    ctx.lineWidth = compact ? 2 : 3;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.stroke();
    points.forEach((point) => {
      ctx.beginPath();
      ctx.arc(point.x, point.y, compact ? 2.5 : 3.5, 0, Math.PI * 2);
      ctx.fillStyle = chartSurface;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = color;
      ctx.stroke();
    });
  };
  if (chartType !== "bar") {
    drawSeries(data.income, incomeColor, incomeFill);
    drawSeries(data.expense, expenseColor, expenseFill);
  }

  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.fillStyle = chartLabel;
  data.labels.forEach((label, index) => {
    if (compact && data.labels.length > 8 && index % 2 !== 0) return;
    ctx.fillText(label, xFor(index), top + height + 12);
  });
}

function dashboardExpenseCategories() {
  const range = dashboardRange(activeDashboardPeriod, activeDashboardPeriod === "custom" ? activeCustomRange : null);
  const totals = new Map();
  transactions.forEach((transaction) => {
    if (transaction.type !== "Expense" || (transaction.currency || "AED") !== currency) return;
    const date = transactionDate(transaction);
    if (!date || date < range.start || date >= range.end) return;
    const category = transaction.category || "Other";
    totals.set(category, (totals.get(category) || 0) + Math.abs(Number(transaction.amount) || 0));
  });
  const palette = ["#6c63d9", "#6db69a", "#e6858f", "#85a7df", "#e4b66b", "#9d8bd8", "#80b6c1"];
  const entries = [...totals.entries()].sort((a, b) => b[1] - a[1]);
  const total = entries.reduce((sum, [, amount]) => sum + amount, 0);
  return entries.map(([name, amount], index) => ({
    name,
    amount,
    value: total ? amount / total * 100 : 0,
    color: palette[index % palette.length]
  }));
}

function drawSpendingChart(
  canvas = document.querySelector("#spending-chart"),
  chartType = dashboardCharts.spending.type,
  categoryList = document.querySelector("#category-list")
) {
  const size = canvas.getBoundingClientRect().width || 190;
  const dpr = window.devicePixelRatio || 1;
  canvas.width = size * dpr;
  canvas.height = size * dpr;
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, size, size);
  const center = size / 2;
  const outerRadius = size * .36;
  const innerRadius = size * .23;
  const categories = dashboardExpenseCategories();
  if (chartType === "bar") {
    const rowHeight = size / Math.max(categories.length, 1);
    const maxAmount = Math.max(...categories.map((category) => category.amount), 1);
    categories.forEach((category, index) => {
      const barY = index * rowHeight + rowHeight * .35;
      const barHeight = rowHeight * .3;
      const barWidth = (size - 12) * category.amount / maxAmount;
      ctx.fillStyle = "#eef0f4";
      ctx.fillRect(6, barY, size - 12, barHeight);
      ctx.fillStyle = category.color;
      ctx.fillRect(6, barY, barWidth, barHeight);
    });
  } else {
    let start = -Math.PI/2;
    categories.forEach((category) => {
      const angle = category.value/100*Math.PI*2;
      ctx.beginPath();
      if (chartType === "pie") {
        ctx.moveTo(center, center);
        ctx.arc(center,center,outerRadius,start,start+angle);
      } else {
        ctx.arc(center,center,outerRadius,start,start+angle);
        ctx.arc(center,center,innerRadius,start+angle,start,true);
      }
      ctx.closePath();ctx.fillStyle=category.color;ctx.fill();
      start += angle;
    });
    if (!categories.length) {
      ctx.beginPath();
      ctx.arc(center, center, outerRadius, 0, Math.PI * 2);
      ctx.strokeStyle = "#e5e7ee";
      ctx.lineWidth = outerRadius - innerRadius;
      ctx.stroke();
    }
  }
  categoryList.innerHTML = categories.length
    ? categories.map((item) => `<div class="category-item"><span><i style="background:${item.color}"></i>${escapeHtml(item.name)}</span><strong>${formatMoney(item.amount)}</strong></div>`).join("")
    : '<p class="empty-chart-settings">No expenses in this period.</p>';
}

function renderGoals() {
  document.querySelector("#active-goal-count").textContent = goals.filter((goal) => goal.current < goal.target).length;
  const dashboardGoals = goals.length
    ? goals.map((goal) => {
      const percent = goal.target > 0 ? Math.round(goal.current / goal.target * 100) : 0;
      const progress = Math.min(percent, 100);
      return `<div class="goal-item"><div class="goal-top"><span>${escapeHtml(goal.name)}</span><strong>${percent}%</strong></div><div class="goal-bar"><span style="width:${progress}%;background:${goal.color || "#7167df"}"></span></div><div class="goal-meta">${formatMoney(goal.current, goal.currency || "AED")} of ${formatMoney(goal.target, goal.currency || "AED")}</div></div>`;
    }).join("")
    : "<p>No goals yet. Add a goal to start tracking progress.</p>";
  document.querySelector("#goal-list").innerHTML = dashboardGoals;

  const fullGoals = goals.length
    ? goals.map((goal,index) => {
      const percent = goal.target > 0 ? Math.round(goal.current / goal.target * 100) : 0;
      const progress = Math.min(percent, 100);
      const history = (goal.contributions || []).slice(-3).reverse().map((entry) => `<div class="goal-meta">${formatMoney(entry.amount, goal.currency || "AED")} · ${escapeHtml(formatDateLabel(entry.date))}${entry.note ? ` · ${escapeHtml(entry.note)}` : ""}</div>`).join("");
      return `<div class="goal-item-full"><div class="goal-top"><strong>${escapeHtml(goal.name)}</strong><strong>${percent}%</strong></div><div class="goal-meta">${formatMoney(goal.current, goal.currency || "AED")} saved of ${formatMoney(goal.target, goal.currency || "AED")} · Target date: ${escapeHtml(formatDateLabel(goal.targetDate))}</div><div class="goal-bar"><span style="width:${progress}%;background:${goal.color || "#7167df"}"></span></div>${history ? `<div class="goal-history">${history}</div>` : ""}<div class="goal-actions"><button class="table-action" data-goal-contribute="${index}">Add money</button><button class="table-action" data-goal-edit="${index}">Edit</button><button class="table-action delete-action" data-goal-delete="${index}">Delete</button></div></div>`;
    }).join("")
    : "<p>No goals yet. Add your first savings goal.</p>";
  document.querySelector("#all-goals").innerHTML = fullGoals;
  document.querySelector("#savings-goal-list").innerHTML = fullGoals;

  document.querySelectorAll("[data-goal-contribute]").forEach((button) => button.addEventListener("click", () => openPlannerDialog("contribution", Number(button.dataset.goalContribute))));
  document.querySelectorAll("[data-goal-edit]").forEach((button) => button.addEventListener("click", () => openPlannerDialog("goal", Number(button.dataset.goalEdit))));
  document.querySelectorAll("[data-goal-delete]").forEach((button) => button.addEventListener("click", () => {
    const index = Number(button.dataset.goalDelete);
    if (!confirm(`Delete the "${goals[index].name}" goal?`)) return;
    goals.splice(index, 1);
    saveGoals();
  }));
}

function renderTasks() {
  const pendingCount = tasks.filter((task) => !task.done).length;
  document.querySelector("#pending-task-count").textContent = pendingCount;
  document.querySelector("#notification-count").textContent = pendingCount;
  document.querySelector("#notification-count").hidden = pendingCount === 0;
  document.querySelector("#notifications-button").setAttribute("aria-label", `Notifications: ${pendingCount} pending tasks and payments`);
  const taskEntries = tasks.map((task,index) => ({ task,index })).sort((a, b) => {
    if (a.task.done !== b.task.done) return a.task.done ? 1 : -1;
    return (a.task.dueDate || "").localeCompare(b.task.dueDate || "");
  });
  const filteredTasks = taskEntries.filter(({ task }) => {
    if (taskFilter === "monthly") return task.recurrence === "monthly";
    if (taskFilter === "pending") return !task.done;
    return true;
  });
  const renderTaskRows = (entries, showActions) => entries.map(({ task,index }) => {
    const completedDate = task.completedDate || task.paidDate;
    const completionVerb = task.recurrence === "monthly" ? "Paid" : "Completed";
    const dueDate = task.done
      ? `${completionVerb} ${completedDate ? formatDateLabel(completedDate) : "date not recorded"}${task.completedTime ? ` at ${formatTimeLabel(task.completedTime)}` : ""}`
      : `Due ${formatDateLabel(task.dueDate)}`;
    const recurrence = task.recurrence === "monthly" ? "Monthly payment / subscription" : "One-time task";
    const amount = task.amount ? ` · ${formatMoney(task.amount, task.currency || "AED")}` : "";
    const toggleLabel = task.recurrence === "monthly" ? (task.done ? "Mark unpaid" : "Mark paid") : (task.done ? "Mark pending" : "Complete task");
    return `<div class="task-row ${task.done ? "done" : ""}" data-task="${index}"><button class="task-check" aria-label="${toggleLabel}: ${escapeHtml(task.name)}" aria-pressed="${Boolean(task.done)}"></button><span class="task-name">${escapeHtml(task.name)}<span class="task-details">${recurrence} · ${escapeHtml(dueDate)} · ${task.done ? "Closed" : "Pending"}${amount}</span></span>${showActions ? `<span class="task-actions"><button class="table-action" data-task-edit="${index}">Edit</button><button class="table-action delete-action" data-task-delete="${index}">Delete</button></span>` : ""}</div>`;
  }).join("");
  document.querySelector("#today-tasks").innerHTML = renderTaskRows(taskEntries.slice(0,3), false) || "<p>No tasks yet.</p>";
  document.querySelector("#all-tasks").innerHTML = renderTaskRows(filteredTasks, true) || "<p>No tasks match this filter.</p>";
  document.querySelectorAll(".task-row").forEach((row) => row.querySelector(".task-check").addEventListener("click", () => {
    const task = tasks[Number(row.dataset.task)];
    const index = Number(row.dataset.task);
    if (task.done) {
      task.done = false;
      task.paidDate = "";
      task.completedDate = "";
      task.completedTime = "";
      saveTasks();
    } else {
      openTaskCompleteDialog(index);
    }
  }));
  document.querySelectorAll("[data-task-edit]").forEach((button) => button.addEventListener("click", () => openPlannerDialog("task", Number(button.dataset.taskEdit))));
  document.querySelectorAll("[data-task-delete]").forEach((button) => button.addEventListener("click", () => {
    const index = Number(button.dataset.taskDelete);
    const task = tasks[index];
    const isRecurring = task.recurrence === "monthly" && task.seriesId;
    const prompt = isRecurring
      ? `Delete the "${task.name}" monthly payment and all its occurrences?`
      : `Delete the "${task.name}" task?`;
    if (!confirm(prompt)) return;
    if (isRecurring) tasks = tasks.filter((item) => item.seriesId !== task.seriesId);
    else tasks.splice(index, 1);
    saveTasks();
  }));
}

function formatTimeLabel(value) {
  if (!value) return "";
  const [hours, minutes] = value.split(":").map(Number);
  const time = new Date();
  time.setHours(hours, minutes, 0, 0);
  return new Intl.DateTimeFormat("en", { hour: "numeric", minute: "2-digit" }).format(time);
}

function openTaskCompleteDialog(index) {
  completingTaskIndex = index;
  const now = new Date();
  document.querySelector("#task-complete-name").textContent = tasks[index]?.name || "";
  document.querySelector("#task-complete-date").value = todayISODate();
  document.querySelector("#task-complete-time").value = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  document.querySelector("#task-complete-dialog").showModal();
}

const taskCompleteDialog = document.querySelector("#task-complete-dialog");
document.querySelector("#close-task-complete-dialog").addEventListener("click", () => taskCompleteDialog.close());
document.querySelector("#task-complete-form").addEventListener("submit", (event) => {
  event.preventDefault();
  if (!event.currentTarget.reportValidity()) return;
  const task = tasks[completingTaskIndex];
  if (!task) return;
  task.done = true;
  task.completedDate = document.querySelector("#task-complete-date").value;
  task.completedTime = document.querySelector("#task-complete-time").value;
  task.paidDate = task.recurrence === "monthly" ? task.completedDate : "";
  saveTasks();
  taskCompleteDialog.close();
});

function todayISODate() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function formatDateLabel(value) {
  if (!value) return "No date set";
  return new Intl.DateTimeFormat("en", { month:"short", day:"numeric", year:"numeric" }).format(new Date(`${value}T00:00:00`));
}

function saveGoals() {
  localStorage.setItem(`notebook-goals-${currentUser.uid}`, JSON.stringify(goals));
  renderGoals();
  renderDashboard(activeDashboardPeriod, activeCustomRange);
}

function saveTasks() {
  localStorage.setItem(`notebook-tasks-${currentUser.uid}`, JSON.stringify(tasks));
  renderTasks();
  renderDashboard(activeDashboardPeriod, activeCustomRange);
}

function createLocalId() {
  return globalThis.crypto?.randomUUID?.() || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

function ensureCurrentRecurringTransactions() {
  const currentUserId = currentUser?.uid;
  if (!currentUserId) return false;
  let changed = false;
  transactions.forEach((transaction) => {
    if (transaction.recurring !== "monthly" || transaction.recurrenceId || !transaction.dateISO) return;
    transaction.recurrenceId = createLocalId();
    transaction.recurrenceDay = Number(transaction.dateISO.slice(-2));
    changed = true;
  });
  const series = new Map();
  transactions.filter((transaction) => transaction.recurring === "monthly").forEach((transaction) => {
    if (!transaction.recurrenceId) return;
    const occurrences = series.get(transaction.recurrenceId) || [];
    occurrences.push(transaction);
    series.set(transaction.recurrenceId, occurrences);
  });
  const today = new Date();
  const currentMonth = today.getFullYear() * 12 + today.getMonth();
  for (const occurrences of series.values()) {
    let latest = occurrences.reduce((previous, current) => (current.dateISO || "") > (previous.dateISO || "") ? current : previous);
    if (!latest.dateISO) continue;
    const latestDate = toLocalDate(latest.dateISO);
    let monthIndex = latestDate.getFullYear() * 12 + latestDate.getMonth();
    while (monthIndex < currentMonth) {
      monthIndex += 1;
      const year = Math.floor(monthIndex / 12);
      const month = monthIndex % 12;
      const day = Math.min(latest.recurrenceDay || latestDate.getDate(), new Date(year, month + 1, 0).getDate());
      const dateISO = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      latest = {
        ...latest,
        id: createLocalId(),
        dateISO,
        date: new Intl.DateTimeFormat("en", { month: "short", day: "2-digit" }).format(new Date(year, month, day))
      };
      transactions.push(latest);
      changed = true;
    }
  }
  if (changed) localStorage.setItem(`notebook-transactions-${currentUserId}`, JSON.stringify(transactions));
  return changed;
}

function stopRecurringTransactionSeries(transaction) {
  if (!transaction.recurrenceId) return;
  transactions.forEach((item) => {
    if (item.recurrenceId !== transaction.recurrenceId) return;
    item.recurring = "once";
    item.recurrenceId = "";
    item.recurrenceDay = 0;
  });
}

function ensureCurrentMonthlyPayments() {
  const today = new Date();
  const currentMonthStart = new Date(today.getFullYear(), today.getMonth(), 1);
  let changed = false;
  tasks.forEach((task) => {
    if (task.recurrence !== "monthly") return;
    if (!task.dueDate) {
      task.dueDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-01`;
      changed = true;
    }
    if (!task.seriesId) {
      task.seriesId = createLocalId();
      changed = true;
    }
    if (!task.dueDay) {
      task.dueDay = task.dueDate ? Number(task.dueDate.slice(-2)) : 1;
      changed = true;
    }
  });

  const series = new Map();
  tasks.filter((task) => task.recurrence === "monthly").forEach((task) => {
    const occurrences = series.get(task.seriesId) || [];
    occurrences.push(task);
    series.set(task.seriesId, occurrences);
  });

  for (const [seriesId, occurrences] of series) {
    let latest = occurrences.reduce((previous, current) => current.dueDate > previous.dueDate ? current : previous);
    let dueDate = toLocalDate(latest.dueDate);
    let year = dueDate.getFullYear();
    let month = dueDate.getMonth() + 1;
    while (year < today.getFullYear() || (year === today.getFullYear() && month <= today.getMonth())) {
      const day = Math.min(latest.dueDay || 1, new Date(year, month + 1, 0).getDate());
      dueDate = new Date(year, month, day);
      const isoDate = `${dueDate.getFullYear()}-${String(dueDate.getMonth() + 1).padStart(2, "0")}-${String(dueDate.getDate()).padStart(2, "0")}`;
      latest = { ...latest, id: createLocalId(), dueDate: isoDate, done: false, paidDate: "", completedDate: "", completedTime: "" };
      tasks.push(latest);
      changed = true;
      year = dueDate.getFullYear();
      month = dueDate.getMonth() + 1;
    }
  }
  if (changed) localStorage.setItem(`notebook-tasks-${currentUser.uid}`, JSON.stringify(tasks));
  return changed;
}

document.addEventListener("visibilitychange", () => {
  if (document.hidden || !currentUser) return;
  if (ensureCurrentMonthlyPayments()) renderTasks();
  if (ensureCurrentRecurringTransactions()) {
    renderTransactions();
    renderDashboard(activeDashboardPeriod, activeCustomRange);
  }
});
window.setInterval(() => {
  if (!currentUser) return;
  if (ensureCurrentMonthlyPayments()) renderTasks();
  if (ensureCurrentRecurringTransactions()) {
    renderTransactions();
    renderDashboard(activeDashboardPeriod, activeCustomRange);
  }
}, 60 * 60 * 1000);

document.querySelectorAll("[data-task-filter]").forEach((button) => button.addEventListener("click", () => {
  taskFilter = button.dataset.taskFilter;
  document.querySelectorAll("[data-task-filter]").forEach((filterButton) => filterButton.classList.toggle("active", filterButton === button));
  renderTasks();
}));

function renderTransactions() {
  const visibleTransactions = transactions
    .map((item, index) => ({ item, index }))
    .sort((a, b) => {
      if (transactionSort === "highest" || transactionSort === "lowest") {
        const difference = Math.abs(Number(a.item.amount) || 0) - Math.abs(Number(b.item.amount) || 0);
        return transactionSort === "highest" ? -difference : difference;
      }
      const dateA = transactionDate(a.item)?.getTime() || 0;
      const dateB = transactionDate(b.item)?.getTime() || 0;
      return transactionSort === "oldest" ? dateA - dateB : dateB - dateA;
    })
    .filter(({ item }) => transactionFilter === "all" || item.type === transactionFilter)
    .filter(({ item }) => {
      if (!transactionSearch) return true;
      const search = transactionSearch.toLocaleLowerCase();
      return [item.name, item.category, item.type, item.paymentMethod, item.notes]
        .some((value) => String(value || "").toLocaleLowerCase().includes(search));
    });
  document.querySelector("#transaction-table").innerHTML = visibleTransactions.length
    ? visibleTransactions.map(({ item, index }) => `<tr><td data-label="Date">${escapeHtml(item.date || item.dateISO)}</td><td data-label="Transaction"><strong>${escapeHtml(item.name || item.category)}</strong>${item.notes || item.paymentMethod ? `<span class="transaction-secondary">${escapeHtml([item.paymentMethod, item.notes].filter(Boolean).join(" · "))}</span>` : ""}</td><td data-label="Category">${escapeHtml(item.category)}</td><td data-label="Type"><span class="transaction-type ${item.type.toLowerCase()}">${escapeHtml(item.type)}</span>${item.recurring === "monthly" ? '<span class="recurring-badge">Monthly</span>' : ""}</td><td data-label="Amount" class="align-right"><strong class="${item.type === "Income" || item.type === "Savings" || item.type === "Transfer" ? "amount-income" : "amount-expense"}">${item.type === "Expense" ? "−" : item.type === "Income" ? "+" : ""}${formatMoney(Math.abs(item.amount),item.currency || "AED")}</strong></td><td data-label="Actions" class="align-right"><button class="table-action edit-action" data-edit="${index}" aria-label="Edit transaction">Edit</button><button class="table-action delete-action" data-delete="${index}" aria-label="Delete transaction">Delete</button></td></tr>`).join("")
    : '<tr><td colspan="6">No transactions match this filter.</td></tr>';
  document.querySelectorAll("[data-edit]").forEach((button) => button.addEventListener("click", () => openEditDialog(Number(button.dataset.edit))));
  document.querySelectorAll("[data-delete]").forEach((button) => button.addEventListener("click", () => {
    const index = Number(button.dataset.delete);
    const transaction = transactions[index];
    if (!transaction || !confirm(transaction.recurring === "monthly"
      ? "Delete this recurring transaction and stop future entries?"
      : "Delete this transaction?")) return;
    stopRecurringTransactionSeries(transaction);
    transactions.splice(index, 1);
    saveTransactions();
  }));
}

function renderBudgets() {
  const categorySelect = document.querySelector("#budget-category");
  const currentCategory = categorySelect.value;
  categorySelect.replaceChildren(...transactionCategories.map((category) => new Option(category, category)));
  if (transactionCategories.includes(currentCategory)) categorySelect.value = currentCategory;

  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  const list = document.querySelector("#budget-list");
  list.innerHTML = budgets.length
    ? budgets.map((budget, index) => {
      const spent = transactions.reduce((total, transaction) => {
        const date = transactionDate(transaction);
        if (transaction.type !== "Expense"
          || transaction.category !== budget.category
          || (transaction.currency || "AED") !== (budget.currency || "AED")
          || !date || date < monthStart || date >= nextMonth) return total;
        return total + Math.abs(Number(transaction.amount) || 0);
      }, 0);
      const percent = budget.amount > 0 ? Math.round(spent / budget.amount * 100) : 0;
      return `<article class="budget-card"><div class="budget-card-heading"><div><p>Monthly limit</p><h3>${escapeHtml(budget.category)}</h3></div><div class="budget-card-actions"><button class="table-action" type="button" data-budget-edit="${index}">Edit</button><button class="table-action delete-action" type="button" data-budget-delete="${index}">Delete</button></div></div><div class="budget-amounts"><strong>${formatMoney(spent, budget.currency || "AED")}</strong><span>of ${formatMoney(budget.amount, budget.currency || "AED")}</span></div><div class="budget-progress"><span class="${percent > 100 ? "over-budget" : ""}" style="width:${Math.min(percent, 100)}%"></span></div><p class="budget-remaining">${percent > 100 ? `${formatMoney(spent - budget.amount, budget.currency || "AED")} over budget` : `${formatMoney(budget.amount - spent, budget.currency || "AED")} remaining`}</p></article>`;
    }).join("")
    : '<div class="budget-empty"><h3>No budgets yet</h3><p>Create a category limit to start tracking your monthly spending.</p></div>';
}

document.querySelector("#budget-form").addEventListener("submit", (event) => {
  event.preventDefault();
  if (!event.currentTarget.reportValidity()) return;
  const budget = {
    category: document.querySelector("#budget-category").value,
    amount: Number(document.querySelector("#budget-amount").value),
    currency
  };
  if (editingBudgetIndex !== null) {
    budgets[editingBudgetIndex] = budget;
    editingBudgetIndex = null;
    document.querySelector("#budget-submit").textContent = "Add budget";
  } else {
    const existingIndex = budgets.findIndex((item) => item.category === budget.category && (item.currency || "AED") === budget.currency);
    if (existingIndex === -1) budgets.push(budget);
    else budgets[existingIndex] = budget;
  }
  localStorage.setItem(`notebook-budgets-${currentUser.uid}`, JSON.stringify(budgets));
  document.querySelector("#budget-amount").value = "";
  renderBudgets();
  showToast("Budget saved");
});

document.querySelector("#budget-list").addEventListener("click", (event) => {
  const editButton = event.target.closest("[data-budget-edit]");
  const deleteButton = event.target.closest("[data-budget-delete]");
  if (editButton) {
    editingBudgetIndex = Number(editButton.dataset.budgetEdit);
    const budget = budgets[editingBudgetIndex];
    if (!budget) return;
    document.querySelector("#budget-category").value = budget.category;
    document.querySelector("#budget-amount").value = budget.amount;
    document.querySelector("#budget-submit").textContent = "Save budget";
    document.querySelector("#budget-category").focus();
  } else if (deleteButton) {
    const index = Number(deleteButton.dataset.budgetDelete);
    if (!budgets[index] || !confirm(`Delete the ${budgets[index].category} budget?`)) return;
    budgets.splice(index, 1);
    localStorage.setItem(`notebook-budgets-${currentUser.uid}`, JSON.stringify(budgets));
    renderBudgets();
    showToast("Budget deleted");
  }
});

document.querySelector("#report-export").addEventListener("click", () => {
  const previousFilter = transactionFilter;
  const previousSearch = transactionSearch;
  transactionFilter = "all";
  transactionSearch = "";
  document.querySelector("#transaction-filter").value = "all";
  document.querySelector("#transaction-search").value = "";
  document.querySelector("#export-transactions").click();
  transactionFilter = previousFilter;
  transactionSearch = previousSearch;
  document.querySelector("#transaction-filter").value = previousFilter;
  document.querySelector("#transaction-search").value = previousSearch;
  renderTransactions();
});

function returnedCreditTotal(credit) {
  return roundCreditAmount((credit.returns || []).reduce((total, repayment) => total + Number(repayment.amount || 0), 0));
}

function roundCreditAmount(amount) {
  return Math.round((Number(amount) + Number.EPSILON) * 100) / 100;
}

function renderCredits() {
  const creditList = document.querySelector("#credit-list");
  creditList.innerHTML = credits.length
    ? credits.map((credit, index) => {
      const returned = returnedCreditTotal(credit);
      const balance = Math.max(0, roundCreditAmount(Number(credit.amount) - returned));
      const currencyCode = credit.currency || "AED";
      const repayments = (credit.returns || []).map((repayment) =>
        `<div class="credit-repayment">${formatMoney(repayment.amount, currencyCode)} · ${escapeHtml(formatDateLabel(repayment.date))}</div>`
      ).join("") || '<span class="credit-no-repayments">No returns yet</span>';
      return `<tr><td><span class="credit-mobile-label">Given to</span><strong>${escapeHtml(credit.name)}</strong></td><td><span class="credit-mobile-label">Date given</span>${escapeHtml(formatDateLabel(credit.date))}</td><td><span class="credit-mobile-label">Amount given</span>${formatMoney(credit.amount, currencyCode)}</td><td><span class="credit-mobile-label">Returned</span><strong>${formatMoney(returned, currencyCode)} total</strong><div class="credit-repayment-history">${repayments}</div></td><td><span class="credit-mobile-label">Balance</span><strong>${formatMoney(balance, currencyCode)}</strong></td><td class="align-right credit-actions"><span class="credit-mobile-label">Actions</span><button class="table-action" data-credit-return="${index}" ${balance <= 0 ? "disabled" : ""}>Add return</button><button class="table-action edit-action" data-credit-edit="${index}">Edit</button><button class="table-action delete-action" data-credit-delete="${index}">Delete</button></td></tr>`;
    }).join("")
    : '<tr><td colspan="6" class="credit-empty">No credits recorded. Add a credit to track repayments and balance.</td></tr>';
}

function saveCredits() {
  localStorage.setItem(`notebook-credits-${currentUser.uid}`, JSON.stringify(credits));
  renderCredits();
  renderDashboard(activeDashboardPeriod, activeCustomRange);
}

function renderStickyNotes() {
  const container = document.querySelector("#dashboard-notes");
  container.innerHTML = stickyNotes.length
    ? stickyNotes.map((note, index) => {
      const color = ["cream", "blue", "pink", "green", "lavender"].includes(note.color) ? note.color : "cream";
      return `<article class="sticky-note sticky-note-${color}"><div class="sticky-note-heading"><strong>${escapeHtml(note.title)}</strong><span><button type="button" data-note-edit="${index}">Edit</button><button type="button" data-note-delete="${index}">Delete</button></span></div><p>${escapeHtml(note.content)}</p></article>`;
    }).join("")
    : '<p class="empty-sticky-notes">No notes yet. Add a note to keep a reminder here.</p>';
}

function saveStickyNotes() {
  localStorage.setItem(`notebook-notes-${currentUser.uid}`, JSON.stringify(stickyNotes));
  renderStickyNotes();
  renderDashboard(activeDashboardPeriod, activeCustomRange);
}

const stickyNoteDialog = document.querySelector("#sticky-note-dialog");
document.querySelector("#add-note").addEventListener("click", () => openStickyNoteDialog());
document.querySelector("#close-sticky-note-dialog").addEventListener("click", () => stickyNoteDialog.close());

function openStickyNoteDialog(index = null) {
  editingStickyNoteIndex = index;
  const note = index === null ? null : stickyNotes[index];
  document.querySelector("#sticky-note-title").textContent = note ? "Edit sticky note" : "New sticky note";
  document.querySelector("#sticky-note-heading").value = note?.title || "";
  document.querySelector("#sticky-note-content").value = note?.content || "";
  document.querySelector("#sticky-note-color").value = note?.color || "cream";
  stickyNoteDialog.showModal();
}

document.querySelector("#dashboard-notes").addEventListener("click", (event) => {
  const editButton = event.target.closest("[data-note-edit]");
  if (editButton) {
    openStickyNoteDialog(Number(editButton.dataset.noteEdit));
    return;
  }
  const deleteButton = event.target.closest("[data-note-delete]");
  if (!deleteButton) return;
  const index = Number(deleteButton.dataset.noteDelete);
  if (!confirm(`Delete the "${stickyNotes[index]?.title || "this"}" note?`)) return;
  stickyNotes.splice(index, 1);
  saveStickyNotes();
});

document.querySelector("#sticky-note-form").addEventListener("submit", (event) => {
  event.preventDefault();
  if (!event.currentTarget.reportValidity()) return;
  const titleField = document.querySelector("#sticky-note-heading");
  const contentField = document.querySelector("#sticky-note-content");
  const title = titleField.value.trim();
  const content = contentField.value.trim();
  if (!title || !content) {
    const emptyField = !title ? titleField : contentField;
    emptyField.setCustomValidity("Please enter a title and note.");
    emptyField.reportValidity();
    return;
  }
  const note = {
    title,
    content,
    color: document.querySelector("#sticky-note-color").value
  };
  if (editingStickyNoteIndex === null) stickyNotes.unshift(note);
  else stickyNotes[editingStickyNoteIndex] = note;
  saveStickyNotes();
  stickyNoteDialog.close();
});

document.querySelectorAll("#sticky-note-heading, #sticky-note-content").forEach((field) => {
  field.addEventListener("input", () => field.setCustomValidity(""));
});

const creditDialog = document.querySelector("#credit-dialog");
const creditReturnDialog = document.querySelector("#credit-return-dialog");
document.querySelector("#add-credit").addEventListener("click", () => openCreditDialog());
document.querySelector("#close-credit-dialog").addEventListener("click", () => creditDialog.close());
document.querySelector("#close-credit-return-dialog").addEventListener("click", () => creditReturnDialog.close());

function openCreditDialog(index = null) {
  editingCreditIndex = index;
  const credit = index === null ? null : credits[index];
  document.querySelector("#credit-name").setCustomValidity("");
  document.querySelector("#credit-dialog-title").textContent = credit ? "Edit credit" : "Add credit";
  document.querySelector("#credit-name").value = credit?.name || "";
  document.querySelector("#credit-date").value = credit?.date || todayISODate();
  document.querySelector("#credit-amount").value = credit?.amount ?? "";
  document.querySelector("#credit-currency").value = credit?.currency || "AED";
  creditDialog.showModal();
}

function openCreditReturnDialog(index) {
  const credit = credits[index];
  if (!credit) return;
  returningCreditIndex = index;
  const balance = Math.max(0, roundCreditAmount(Number(credit.amount) - returnedCreditTotal(credit)));
  document.querySelector("#credit-return-title").textContent = `Return from ${credit.name}`;
  const amountInput = document.querySelector("#credit-return-amount");
  amountInput.value = "";
  amountInput.max = String(balance);
  document.querySelector("#credit-return-date").value = todayISODate();
  creditReturnDialog.showModal();
}

document.querySelector("#credit-list").addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (!button) return;
  const index = Number(button.dataset.creditReturn ?? button.dataset.creditEdit ?? button.dataset.creditDelete);
  if (button.hasAttribute("data-credit-return")) {
    openCreditReturnDialog(index);
  } else if (button.hasAttribute("data-credit-edit")) {
    openCreditDialog(index);
  } else if (button.hasAttribute("data-credit-delete")) {
    if (!confirm(`Delete the credit record for ${credits[index]?.name || "this person"}?`)) return;
    credits.splice(index, 1);
    saveCredits();
  }
});

document.querySelector("#credit-form").addEventListener("submit", (event) => {
  event.preventDefault();
  if (!event.currentTarget.reportValidity()) return;
  const amount = Number(document.querySelector("#credit-amount").value);
  const name = document.querySelector("#credit-name").value.trim();
  if (!name) {
    document.querySelector("#credit-name").setCustomValidity("Enter the name of the person.");
    document.querySelector("#credit-name").reportValidity();
    return;
  }
  const existing = editingCreditIndex === null ? null : credits[editingCreditIndex];
  if (existing && amount < returnedCreditTotal(existing)) {
    window.alert("The amount given cannot be less than the amount already returned.");
    return;
  }
  const credit = {
    name,
    date: document.querySelector("#credit-date").value,
    amount,
    currency: document.querySelector("#credit-currency").value,
    returns: existing?.returns || []
  };
  if (editingCreditIndex === null) credits.unshift(credit);
  else credits[editingCreditIndex] = credit;
  saveCredits();
  creditDialog.close();
});

document.querySelector("#credit-name").addEventListener("input", (event) => event.currentTarget.setCustomValidity(""));

document.querySelector("#credit-return-form").addEventListener("submit", (event) => {
  event.preventDefault();
  if (!event.currentTarget.reportValidity()) return;
  const credit = credits[returningCreditIndex];
  if (!credit) return;
  const amount = Number(document.querySelector("#credit-return-amount").value);
  const balance = Math.max(0, roundCreditAmount(Number(credit.amount) - returnedCreditTotal(credit)));
  if (amount > balance) {
    window.alert(`The return cannot be more than the remaining balance of ${formatMoney(balance, credit.currency || "AED")}.`);
    return;
  }
  credit.returns = [...(credit.returns || []), {
    amount,
    date: document.querySelector("#credit-return-date").value
  }];
  saveCredits();
  creditReturnDialog.close();
});

document.querySelector("#transaction-filter").addEventListener("change", (event) => {
  transactionFilter = event.target.value;
  renderTransactions();
});
document.querySelector("#transaction-sort").addEventListener("change", (event) => {
  transactionSort = event.target.value;
  renderTransactions();
});
document.querySelector("#transaction-search").addEventListener("input", (event) => {
  transactionSearch = event.target.value.trim();
  renderTransactions();
});

document.querySelector("#export-transactions").addEventListener("click", () => {
  const rows = [
    ["Date", "Transaction", "Category", "Type", "Amount", "Currency", "Payment method", "Notes", "Recurring"],
    ...transactions
      .filter((item) => (transactionFilter === "all" || item.type === transactionFilter)
        && (!transactionSearch || [item.name, item.category, item.type, item.paymentMethod, item.notes]
          .some((value) => String(value || "").toLocaleLowerCase().includes(transactionSearch.toLocaleLowerCase()))))
      .map((item) => [
        item.dateISO || item.date,
        item.name || item.category,
        item.category,
        item.type,
        item.amount,
        item.currency || "AED",
        item.paymentMethod || "",
        item.notes || "",
        item.recurring === "monthly" ? "Monthly" : ""
      ])
  ];
  const csv = "\uFEFF" + rows
    .map((row) => row.map((value, index) => {
      let cell = String(value ?? "");
      if (index !== 4 && /^[=+\-@]/.test(cell)) cell = `'${cell}`;
      return `"${cell.replaceAll('"', '""')}"`;
    }).join(","))
    .join("\r\n");
  const downloadUrl = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = downloadUrl;
  link.download = `notebook-transactions-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
});

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character]);
}

function showToast(message) {
  const toast = document.querySelector("#toast-message");
  toast.textContent = message;
  toast.classList.add("visible");
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.remove("visible"), 2600);
}

function renderCategoryOptions(selectedCategory = "") {
  const select = document.querySelector("#dialog-category");
  select.replaceChildren();
  const options = [...transactionCategories];
  if (selectedCategory && !options.includes(selectedCategory)) options.push(selectedCategory);
  options.forEach((category) => select.add(new Option(category, category)));
  if (selectedCategory) select.value = selectedCategory;
}

function saveCategories() {
  localStorage.setItem(`notebook-categories-${currentUser.uid}`, JSON.stringify(transactionCategories));
  renderSettingsCategories();
  renderCategoryOptions();
  renderBudgets();
}

function renderSettingsCategories() {
  const list = document.querySelector("#settings-category-list");
  list.innerHTML = transactionCategories.map((category) => {
    const removable = !defaultTransactionCategories.includes(category);
    return `<span class="category-chip">${escapeHtml(category)}${removable ? `<button type="button" data-remove-category="${escapeHtml(category)}" aria-label="Remove ${escapeHtml(category)}">×</button>` : ""}</span>`;
  }).join("");
}

document.querySelector("#create-category").addEventListener("click", () => {
  const input = document.querySelector("#new-category");
  const category = input.value.trim();
  if (!category) return input.focus();
  if (transactionCategories.some((item) => item.toLowerCase() === category.toLowerCase())) {
    window.alert("That category already exists.");
    return;
  }
  transactionCategories.push(category);
  input.value = "";
  saveCategories();
});

document.querySelector("#settings-category-list").addEventListener("click", (event) => {
  const button = event.target.closest("[data-remove-category]");
  if (!button) return;
  const category = button.dataset.removeCategory;
  transactionCategories = transactionCategories.filter((item) => item !== category);
  saveCategories();
});

document.querySelector("#settings-save").addEventListener("click", async () => {
  const name = document.querySelector("#settings-name").value.trim();
  if (!name) return;
  try {
    await updateProfile(currentUser, { displayName: name });
    document.querySelector("#profile-name").textContent = name;
    document.querySelector("#profile-avatar").textContent = name.charAt(0).toUpperCase();
    renderDashboard(activeDashboardPeriod, activeCustomRange);
  } catch (error) {
    window.alert(authErrorMessage(error.code));
  }
});

document.querySelector("#theme-toggle").addEventListener("change", (event) => {
  const theme = event.target.checked ? "dark" : "light";
  localStorage.setItem("notebook-theme", theme);
  applyTheme(theme);
  renderDashboard(activeDashboardPeriod, activeCustomRange);
});

document.querySelector("#currency-select").addEventListener("change", (event) => {
  currency = event.target.value;
  localStorage.setItem("notebook-currency", currency);
  document.querySelector("#total-balance-currency").textContent = currency;
  renderDashboard(activeDashboardPeriod, activeCustomRange);
  renderTransactions();
  renderBudgets();
});

const addDialog = document.querySelector("#add-dialog");
let dialogMode = "transaction";
let editingTransactionIndex = null;
document.querySelector("#quick-add").addEventListener("click", () => openAddDialog("transaction"));
document.querySelector("#add-transaction").addEventListener("click", () => openAddDialog("transaction"));
document.querySelector("#add-task").addEventListener("click", () => openPlannerDialog("task"));
document.querySelector("#add-goal").addEventListener("click", () => openPlannerDialog("goal"));
document.querySelector("#close-add-dialog").addEventListener("click", () => addDialog.close());
const plannerDialog = document.querySelector("#planner-dialog");
document.querySelector("#close-planner-dialog").addEventListener("click", () => plannerDialog.close());

function openAddDialog(mode) {
  dialogMode = mode;
  editingTransactionIndex = null;
  const taskMode = mode === "task";
  document.querySelector("#dialog-description").value = "";
  document.querySelector("#dialog-payment-method").value = "";
  document.querySelector("#dialog-notes").value = "";
  document.querySelector("#dialog-recurring").checked = false;
  document.querySelector("#dialog-eyebrow").textContent = mode === "task" ? "Tasks" : "Money Tracker";
  document.querySelector("#dialog-title").textContent = mode === "task" ? "New task" : "New transaction";
  document.querySelector("#dialog-name").value = "";
  document.querySelector("#dialog-value").value = "";
  document.querySelector("#amount-field").hidden = taskMode;
  document.querySelector("#transaction-name-field").hidden = taskMode;
  document.querySelector("#dialog-category").closest(".field").hidden = taskMode;
  document.querySelector("#dialog-type").closest(".field").hidden = taskMode;
  document.querySelector("#dialog-date").closest(".field").hidden = taskMode;
  document.querySelector("#dialog-payment-method").closest(".field").hidden = taskMode;
  document.querySelector("#dialog-notes").closest(".field").hidden = taskMode;
  document.querySelector("#dialog-recurring").closest(".recurring-option").hidden = taskMode;
  document.querySelector("#task-name-field").hidden = !taskMode;
  document.querySelector("#dialog-name").required = taskMode;
  document.querySelector("#dialog-value").required = !taskMode;
  document.querySelector("#dialog-category").required = !taskMode;
  document.querySelector("#dialog-date").required = !taskMode;
  document.querySelector("#dialog-currency").value = currency;
  document.querySelector("#dialog-type").value = "Expense";
  if (!taskMode) {
    renderCategoryOptions();
    document.querySelector("#dialog-date").value = new Date().toISOString().slice(0,10);
  }
  addDialog.showModal();
}

function openEditDialog(index) {
  const item = transactions[index];
  if (!item) return;
  dialogMode = "transaction";
  editingTransactionIndex = index;
  document.querySelector("#dialog-eyebrow").textContent = "Money Tracker";
  document.querySelector("#dialog-title").textContent = "Edit transaction";
  document.querySelector("#task-name-field").hidden = true;
  document.querySelector("#amount-field").hidden = false;
  document.querySelector("#transaction-name-field").hidden = false;
  document.querySelector("#dialog-payment-method").closest(".field").hidden = false;
  document.querySelector("#dialog-notes").closest(".field").hidden = false;
  document.querySelector("#dialog-recurring").closest(".recurring-option").hidden = false;
  document.querySelector("#dialog-description").value = item.name === item.category ? "" : item.name || "";
  document.querySelector("#dialog-payment-method").value = item.paymentMethod || "";
  document.querySelector("#dialog-notes").value = item.notes || "";
  document.querySelector("#dialog-recurring").checked = item.recurring === "monthly";
  renderCategoryOptions(item.category);
  document.querySelector("#dialog-type").value = item.type;
  document.querySelector("#dialog-value").value = Math.abs(item.amount);
  document.querySelector("#dialog-currency").value = item.currency || "AED";
  document.querySelector("#dialog-date").value = item.dateISO || new Date().toISOString().slice(0,10);
  document.querySelector("#dialog-category").required = true;
  document.querySelector("#dialog-date").required = true;
  document.querySelector("#dialog-value").required = true;
  document.querySelector("#dialog-name").required = false;
  document.querySelector("#dialog-category").closest(".field").hidden = false;
  document.querySelector("#dialog-type").closest(".field").hidden = false;
  document.querySelector("#dialog-date").closest(".field").hidden = false;
  addDialog.showModal();
}

function openPlannerDialog(mode, index = null) {
  plannerMode = mode;
  plannerEditIndex = index;
  const isContribution = mode === "contribution";
  const isGoal = mode === "goal";
  const existing = index === null ? null : isGoal || isContribution ? goals[index] : tasks[index];
  const goalCurrency = isContribution ? goals[index].currency || "AED" : null;
  const nameField = document.querySelector("#planner-name-field");
  const amountField = document.querySelector("#planner-amount-row");
  const currencyField = document.querySelector("#planner-currency-field");
  const dateField = document.querySelector("#planner-date-field");
  const noteField = document.querySelector("#planner-note-field");
  const repeatField = document.querySelector("#planner-repeat-field");
  const amount = document.querySelector("#planner-amount");
  const name = document.querySelector("#planner-name");
  const date = document.querySelector("#planner-date");
  const currencySelect = document.querySelector("#planner-currency");

  nameField.hidden = isContribution;
  amountField.hidden = false;
  currencyField.hidden = isContribution;
  dateField.hidden = false;
  noteField.hidden = !isContribution;
  repeatField.hidden = mode !== "task";
  name.required = !isContribution;
  amount.required = isContribution || isGoal;
  date.required = true;
  amount.value = isContribution ? "" : isGoal ? existing?.target ?? "" : existing?.amount || "";
  name.value = existing?.name || "";
  date.value = isContribution
    ? todayISODate()
    : isGoal ? existing?.targetDate || "" : existing?.dueDate || "";
  document.querySelector("#planner-note").value = "";
  currencySelect.value = isContribution ? goalCurrency : existing?.currency || "AED";
  currencySelect.disabled = isGoal && index !== null;
  document.querySelector("#planner-repeat").disabled = existing?.recurrence === "monthly";
  document.querySelector("#planner-amount-label").textContent = isContribution ? `Amount to add (${goalCurrency})` : isGoal ? "Target budget" : "Amount (optional)";
  document.querySelector("#planner-date-label").textContent = isContribution ? "Contribution date" : isGoal ? "Target date" : "Due date";
  document.querySelector("#planner-repeat").value = existing?.recurrence || "once";
  document.querySelector("#planner-eyebrow").textContent = isContribution ? "Savings goal" : isGoal ? "Goals" : "Tasks";
  document.querySelector("#planner-title").textContent = isContribution
    ? `Add money to ${goals[index].name}`
    : isGoal ? `${existing ? "Edit" : "Create"} goal` : `${existing ? "Edit" : "Add"} task`;
  plannerDialog.showModal();
}

document.querySelector("#planner-form").addEventListener("submit", (event) => {
  event.preventDefault();
  if (!event.currentTarget.reportValidity()) return;

  const amountValue = document.querySelector("#planner-amount").value;
  if (plannerMode === "contribution") {
    const goal = goals[plannerEditIndex];
    const contribution = {
      amount: Number(amountValue),
      date: document.querySelector("#planner-date").value,
      note: document.querySelector("#planner-note").value.trim()
    };
    goal.current += contribution.amount;
    goal.contributions = [...(goal.contributions || []), contribution];
    saveGoals();
  } else if (plannerMode === "goal") {
    const existing = plannerEditIndex === null ? null : goals[plannerEditIndex];
    const goal = {
      name: document.querySelector("#planner-name").value.trim(),
      current: existing?.current || 0,
      target: Number(amountValue),
      targetDate: document.querySelector("#planner-date").value,
      currency: document.querySelector("#planner-currency").value,
      color: existing?.color || ["#7167df", "#f1a3aa", "#72b69a"][goals.length % 3],
      contributions: existing?.contributions || []
    };
    if (plannerEditIndex === null) goals.unshift(goal);
    else goals[plannerEditIndex] = goal;
    saveGoals();
  } else {
    const existing = plannerEditIndex === null ? null : tasks[plannerEditIndex];
    const task = {
      name: document.querySelector("#planner-name").value.trim(),
      dueDate: document.querySelector("#planner-date").value,
      recurrence: document.querySelector("#planner-repeat").value,
      amount: Number(amountValue) || 0,
      currency: document.querySelector("#planner-currency").value,
      done: existing?.done || false,
      paidDate: existing?.paidDate || "",
      completedDate: existing?.completedDate || "",
      completedTime: existing?.completedTime || "",
      seriesId: document.querySelector("#planner-repeat").value === "monthly"
        ? existing?.seriesId || createLocalId()
        : null,
      dueDay: Number(document.querySelector("#planner-date").value.slice(-2))
    };
    if (plannerEditIndex === null) tasks.unshift(task);
    else tasks[plannerEditIndex] = task;
    saveTasks();
  }
  plannerDialog.close();
});

document.querySelector("#add-form").addEventListener("submit", (event) => {
  event.preventDefault();
  if (!event.currentTarget.reportValidity()) return;
  if (dialogMode === "task") tasks.unshift({ name: document.querySelector("#dialog-name").value.trim(), done:false });
  else {
    const amount = Number(document.querySelector("#dialog-value").value);
    const type = document.querySelector("#dialog-type").value;
    const category = document.querySelector("#dialog-category").value;
    const dateInput = document.querySelector("#dialog-date").value;
    const date = dateInput ? new Intl.DateTimeFormat("en",{month:"short",day:"2-digit"}).format(new Date(dateInput+"T00:00:00")) : "Today";
    const signedAmount = type === "Income" || type === "Transfer" ? amount : -amount;
    const recurring = document.querySelector("#dialog-recurring").checked ? "monthly" : "once";
    const previous = editingTransactionIndex === null ? null : transactions[editingTransactionIndex];
    if (previous?.recurring === "monthly" && recurring !== "monthly") stopRecurringTransactionSeries(previous);
    const transaction = {
      name: document.querySelector("#dialog-description").value.trim() || category,
      category,
      date,
      dateISO: dateInput,
      type,
      amount: signedAmount,
      currency: document.querySelector("#dialog-currency").value,
      paymentMethod: document.querySelector("#dialog-payment-method").value,
      notes: document.querySelector("#dialog-notes").value.trim(),
      recurring,
      recurrenceId: recurring === "monthly" ? previous?.recurrenceId || createLocalId() : "",
      recurrenceDay: recurring === "monthly" ? previous?.recurrenceDay || Number(dateInput.slice(-2)) : 0
    };
    if (editingTransactionIndex === null) transactions.unshift(transaction);
    else transactions[editingTransactionIndex] = transaction;
  }
  if (dialogMode === "task") renderTasks();
  else {
    saveTransactions();
    showToast(editingTransactionIndex === null ? "Transaction saved" : "Transaction updated");
  }
  addDialog.close();
});

function saveTransactions() {
  ensureCurrentRecurringTransactions();
  localStorage.setItem(`notebook-transactions-${currentUser.uid}`, JSON.stringify(transactions));
  renderTransactions();
  renderDashboard(activeDashboardPeriod, activeCustomRange);
  renderBudgets();
}

window.addEventListener("resize", () => {
  if (!dashboardApp.hidden && document.querySelector("#view-dashboard").classList.contains("active")) {
    applyDashboardWidgetHeights();
    renderDashboard(activeDashboardPeriod, activeCustomRange);
  }
});

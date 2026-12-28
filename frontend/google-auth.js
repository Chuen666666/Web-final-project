import { firebaseConfig } from "./firebase-config.js";

const errors = {
  "auth/configuration-missing": "Google 登入尚待啟用。",
  "auth/popup-blocked": "瀏覽器封鎖了登入視窗。請允許彈出視窗後重試。",
  "auth/popup-closed-by-user": "Google 登入視窗已關閉。可以再試一次。",
  "auth/cancelled-popup-request": "登入已取消。可以再試一次。",
  "auth/unauthorized-domain": "目前網址尚未加入 Firebase 的登入授權網域。",
  "auth/operation-not-allowed": "Firebase 專案尚未啟用 Google 登入。",
  "auth/network-request-failed": "登入服務暫時無法連線。請確認網路後再試。",
};

export function loginMessage(error) {
  return errors[error?.code] ?? "暫時無法連接 Google 登入服務。請稍後再試。";
}

export function googleProfile(user) {
  const profile = user.providerData?.find(({ providerId }) => providerId === "google.com") ?? user;
  let photo = "";
  try {
    const url = new URL(profile.photoURL);
    if (url.protocol === "https:" && url.hostname.endsWith(".googleusercontent.com") && !url.username && !url.password) {
      photo = url.href;
    }
  } catch {
    // The profile can have no photo.
  }
  return { name: profile.displayName || user.displayName || "Google 帳號", photo };
}

async function loadFirebase() {
  return Promise.all([
    import("https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js"),
    import("https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js"),
  ]);
}

export async function createGoogleAuth(config = firebaseConfig, load = loadFirebase) {
  if (!config?.apiKey || !config.authDomain || !config.projectId || !config.appId) {
    throw Object.assign(new Error("Missing Firebase web configuration"), { code: "auth/configuration-missing" });
  }

  const [{ initializeApp }, sdk] = await load();
  const auth = sdk.initializeAuth(initializeApp(config), {
    persistence: sdk.browserSessionPersistence,
    popupRedirectResolver: sdk.browserPopupRedirectResolver,
  });
  auth.languageCode = "zh-TW";
  const provider = new sdk.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });

  return {
    observe: (onUser, onError) => sdk.onAuthStateChanged(auth, onUser, onError),
    signIn: () => sdk.signInWithPopup(auth, provider),
    signOut: () => sdk.signOut(auth),
  };
}

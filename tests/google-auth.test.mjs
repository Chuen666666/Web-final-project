import assert from "node:assert/strict";
import test from "node:test";
import { createGoogleAuth, googleProfile, loginMessage } from "../frontend/google-auth.js";

test("missing web configuration stops before loading the provider", async () => {
  await assert.rejects(
    createGoogleAuth(null, () => assert.fail("SDK loaded without configuration")),
    {
      code: "auth/configuration-missing",
    },
  );
});

test("the navbar uses the Google provider profile and only loads Google-hosted photos", () => {
  const photoURL = "https://lh3.googleusercontent.com/a/example";
  const user = {
    displayName: "Firebase name",
    providerData: [{ providerId: "google.com", displayName: "Google name", photoURL }],
  };
  assert.deepEqual(googleProfile(user), { name: "Google name", photo: photoURL });
  for (const rejected of [
    "javascript:alert(1)",
    "http://lh3.googleusercontent.com/a",
    "https://fake.googleusercontent.com.example/a",
    null,
  ]) {
    user.providerData[0].photoURL = rejected;
    assert.deepEqual(googleProfile(user), { name: "Google name", photo: "" });
  }
});

test("sign-in, session persistence, auth events and sign-out use the Firebase SDK", async () => {
  const config = { apiKey: "test", authDomain: "test.firebaseapp.com", projectId: "test", appId: "test" };
  const persistence = Symbol("Firebase session persistence");
  const resolver = Symbol("Firebase popup resolver");
  const firebaseAuth = {};
  const member = { uid: "test-user" };
  let observe;
  class GoogleProvider {
    setCustomParameters(parameters) {
      assert.deepEqual(parameters, { prompt: "select_account" });
    }
  }

  const client = await createGoogleAuth(config, async () => [
    {
      initializeApp: (settings) => {
        assert.equal(settings, config);
        return "app";
      },
    },
    {
      browserSessionPersistence: persistence,
      browserPopupRedirectResolver: resolver,
      GoogleAuthProvider: GoogleProvider,
      initializeAuth: (app, options) => {
        assert.equal(app, "app");
        assert.deepEqual(options, { persistence, popupRedirectResolver: resolver });
        return firebaseAuth;
      },
      onAuthStateChanged: (auth, callback) => {
        assert.equal(auth, firebaseAuth);
        observe = callback;
      },
      signInWithPopup: async (auth, provider) => {
        assert.equal(auth, firebaseAuth);
        assert(provider instanceof GoogleProvider);
        observe(member);
      },
      signOut: async (auth) => {
        assert.equal(auth, firebaseAuth);
        observe(null);
      },
    },
  ]);
  const changes = [];
  client.observe((user) => changes.push(user));
  await client.signIn();
  await client.signOut();
  assert.deepEqual(changes, [member, null]);
  assert.match(loginMessage({ code: "auth/popup-blocked" }), /封鎖/);
});

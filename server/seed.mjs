import { getAuth, getFirestore } from "./admin.mjs";

const EXTRA_ADMINS = ["proaleinfan@gmail.com", "proaleinfan9710@gmail.com"];

export async function seedInitialAdmin() {
  const email = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD;
  const auth = getAuth();
  const db = getFirestore();

  if (email && password) {
    const user = await auth.getUserByEmail(email).catch(async (error) => {
      if (error && typeof error === "object" && "code" in error && error.code === "auth/user-not-found") {
        return auth.createUser({ email, password });
      }
      throw error;
    });
    if (user.uid) await auth.updateUser(user.uid, { email, password });
    await db.doc(`staff/${user.uid}`).set({ email, role: "admin", active: true });
    console.log(`Usuario inicial listo: ${email}`);
  }

  const extras = new Set([...EXTRA_ADMINS, email].filter(Boolean));
  for (const item of extras) {
    const user = await auth.getUserByEmail(item).catch(() => null);
    if (!user) continue;
    await db.doc(`staff/${user.uid}`).set({ email: item, role: "admin", active: true }, { merge: true });
    console.log(`Admin listo: ${item}`);
  }
}

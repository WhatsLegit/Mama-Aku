// Firebase Config
const firebaseConfig = {
  apiKey: "AIzaSyATkI87sxRp1pX0uS89jB1W_1XZNh-_vqE",
  authDomain: "mama-aku.firebaseapp.com",
  projectId: "mama-aku",
  storageBucket: "mama-aku.firebasestorage.app",
  messagingSenderId: "31700825134",
  appId: "1:31700825134:web:357670906a984453a6dbbf",
};

// Cloudinary Config
const CLOUDINARY_CLOUD = 'dfu4nqt7d';
const CLOUDINARY_PRESET = 'Mama-aku';

// Initialize Firebase
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.13.1/firebase-app.js';
import { getAuth, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, sendPasswordResetEmail, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.13.1/firebase-auth.js';
import { getFirestore, collection, addDoc, getDocs, doc, setDoc, updateDoc, deleteDoc, query, serverTimestamp } from 'https://www.gstatic.com/firebasejs/10.13.1/firebase-firestore.js';
import { initializeAuth, browserLocalPersistence, browserSessionPersistence } from 'https://www.gstatic.com/firebasejs/10.13.1/firebase-auth.js';

// Primary app — used by public site (users)
const app = initializeApp(firebaseConfig);
export const auth = initializeAuth(app, { persistence: browserLocalPersistence });
export const db = getFirestore(app);

// Secondary app — used ONLY by admin panel, isolated session
const adminApp = initializeApp(firebaseConfig, 'admin');
export const adminAuth = initializeAuth(adminApp, { persistence: browserSessionPersistence });
export const adminDb = getFirestore(adminApp);

// Auth Functions
export async function login(email, password) {
  try {
    const userCredential = await signInWithEmailAndPassword(auth, email, password);
    return { success: true, user: userCredential.user };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

export async function signup(email, password, phone) {
  try {
    // Check for duplicate phone number in Firestore
    const { getDocs, collection: col, query: q, where } = await import('https://www.gstatic.com/firebasejs/10.13.1/firebase-firestore.js');
    const phoneQuery = await getDocs(q(col(db, 'users'), where('phone', '==', phone)));
    if (!phoneQuery.empty) {
      return { success: false, error: 'This phone number is already registered.' };
    }
    // Firebase Auth handles duplicate email automatically (throws auth/email-already-in-use)
    const userCredential = await createUserWithEmailAndPassword(auth, email, password);
    await setDoc(doc(db, 'users', userCredential.user.uid), {
      email, phone, createdAt: serverTimestamp()
    });
    return { success: true, user: userCredential.user };
  } catch (error) {
    if (error.code === 'auth/email-already-in-use') {
      return { success: false, error: 'This email is already registered.' };
    }
    return { success: false, error: error.message };
  }
}

export async function logout() { await signOut(auth); }

export async function resetPassword(email) { await sendPasswordResetEmail(auth, email); }

export function onAuthChange(callback) { onAuthStateChanged(auth, callback); }

// Check admin role in Firestore
export async function checkAdminRole(uid) {
  try {
    const { getDoc } = await import('https://www.gstatic.com/firebasejs/10.13.1/firebase-firestore.js');
    const snap = await getDoc(doc(db, 'admins', uid));
    return snap.exists() && snap.data().role === 'admin';
  } catch (e) {
    return false;
  }
}

// Admin-specific Firestore helper — uses adminDb so adminAuth token is recognized
export async function adminGetCollection(collectionName) {
  const snapshot = await getDocs(collection(adminDb, collectionName));
  return snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
}

export async function adminUpdateDoc(collectionName, id, data) {
  await updateDoc(doc(adminDb, collectionName, id), data);
}

export async function adminDeleteDoc(collectionName, id) {
  await deleteDoc(doc(adminDb, collectionName, id));
}

export async function adminAddDoc(collectionName, data) {
  return await addDoc(collection(adminDb, collectionName), { ...data, createdAt: serverTimestamp() });
}
export async function adminLogin(email, password) {
  try {
    const credential = await signInWithEmailAndPassword(adminAuth, email, password);
    const isAdmin = await checkAdminRole(credential.user.uid);
    if (!isAdmin) {
      await signOut(adminAuth);
      return { success: false, error: 'Access denied. This account does not have admin privileges.' };
    }
    return { success: true, user: credential.user };
  } catch (err) {
    let msg = 'Login failed. Please check your credentials.';
    if (err.code === 'auth/user-not-found' || err.code === 'auth/wrong-password' || err.code === 'auth/invalid-credential') {
      msg = 'Invalid email or password.';
    } else if (err.code === 'auth/too-many-requests') {
      msg = 'Too many attempts. Please try again later.';
    }
    return { success: false, error: msg };
  }
}

export async function adminLogoutFn() { await signOut(adminAuth); }

export function onAdminAuthChange(callback) { onAuthStateChanged(adminAuth, callback); }

// Firestore Helpers
export async function getCollection(collectionName, filters = []) {
  let q = collection(db, collectionName);
  if (filters.length) q = query(q, ...filters);
  const snapshot = await getDocs(q);
  return snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
}

export async function addDocToCollection(collectionName, data) {
  return await addDoc(collection(db, collectionName), { ...data, createdAt: serverTimestamp() });
}

export async function updateDocInCollection(collectionName, id, data) {
  await updateDoc(doc(db, collectionName, id), data);
}

export async function deleteDocFromCollection(collectionName, id) {
  await deleteDoc(doc(db, collectionName, id));
}

// Cloudinary Image Upload (replaces Firebase Storage)
export async function uploadImage(file) {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('upload_preset', CLOUDINARY_PRESET);

  const res = await fetch(`https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD}/image/upload`, {
    method: 'POST',
    body: formData
  });

  if (!res.ok) throw new Error('Cloudinary upload failed');
  const data = await res.json();
  return data.secure_url; // returns the hosted image URL
}

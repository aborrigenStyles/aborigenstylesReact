import { getApp, getApps, initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

// Solo para el navegador: inicio de sesión y pedidos del cliente. El catálogo se lee en lib/products.ts.
const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "aborigen-99669";
export const STORAGE_BUCKET = `${projectId}.appspot.com`;
const app = getApps().length
  ? getApp()
  : initializeApp({
      apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
      authDomain: `${projectId}.firebaseapp.com`,
      projectId,
      storageBucket: STORAGE_BUCKET,
    });

export const auth = getAuth(app);
export const db = getFirestore(app);

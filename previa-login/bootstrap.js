import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js";
import { getAuth, setPersistence, browserLocalPersistence, signInWithCustomToken, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged, getIdTokenResult } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
import { getFirestore, doc, setDoc, getDoc, getDocs, addDoc, updateDoc, deleteDoc, onSnapshot, collection, runTransaction } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
try {
  const assetVersion = new URL(import.meta.url).searchParams.get("v");
  const assetUrl = name => {
    const url = new URL(name, import.meta.url);
    if (assetVersion) url.searchParams.set("v", assetVersion);
    return url;
  };
  const shellNames = ["shell-01.html", "shell-02.html", "shell-03.html", "shell-04.html", "shell-05.html"];
  const fragments = await Promise.all(shellNames.map(async name => {
    const response = await fetch(assetUrl(name));
    if (!response.ok) throw new Error("HTTP " + response.status + " ao carregar " + name);
    return response.text();
  }));
  document.getElementById("site-shell-anchor").insertAdjacentHTML("beforebegin", fragments.join(""));
  document.getElementById("site-shell-anchor").remove();
  Object.assign(window, { initializeApp, getAuth, setPersistence, browserLocalPersistence, signInWithCustomToken, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged, getIdTokenResult, getFirestore, doc, setDoc, getDoc, getDocs, addDoc, updateDoc, deleteDoc, onSnapshot, collection, runTransaction });
  for (const name of ["chunk-1.js", "chunk-2.js", "chunk-3.js", "chunk-3-social.js", "chunk-4.js", "chunk-5.js", "chunk-6.js", "chunk-6-news.js", "chunk-7.js"]) {
    await new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = assetUrl(name).href;
      script.onload = resolve;
      script.onerror = () => reject(new Error("Falha ao carregar " + name));
      document.head.append(script);
    });
  }
} catch (error) {
  console.error("Falha ao preparar o site:", error);
  const status = document.getElementById("site-access-status");
  if (status) status.textContent = "Não foi possível carregar os componentes do site. Tente recarregar a página.";
}

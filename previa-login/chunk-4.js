
    function authErrorMessage(err, action) {
      const messages = {
        "auth/invalid-credential": "Não foi possível confirmar as credenciais. Confira o método de acesso e tente novamente.",
        "auth/operation-not-allowed": "Este método de autenticação ainda não está habilitado no projeto Firebase.",
        "auth/unauthorized-domain": "Este domínio não está autorizado para login no Firebase Authentication. O administrador do projeto precisa autorizá-lo.",
        "auth/popup-blocked": "O navegador bloqueou a janela do Google. Abra o site no Chrome, fora de um navegador interno de outro aplicativo, e toque novamente em Entrar com Google.",
        "auth/popup-closed-by-user": "A janela de login foi fechada antes de concluir.",
        "auth/cancelled-popup-request": "A solicitação de login foi substituída por outra. Tente novamente.",
        "auth/operation-not-supported-in-this-environment": "Este navegador não conseguiu abrir a autenticação Google. Tente um navegador atualizado.",
        "auth/web-storage-unsupported": "Este navegador não permite guardar a sessão com segurança. Abra o site em um navegador atualizado e tente novamente.",
        "auth/network-request-failed": "Falha de rede ao acessar o Firebase. Verifique a conexão e tente novamente."
      };
      return messages[err?.code] || `Não foi possível ${action}. Confira a configuração e tente novamente.`;
    }

    function firestoreErrorMessage(err, action) {
      if (err?.code === "permission-denied") {
        return `O Firebase recusou a operação (${action}). Confira a conta autorizada e as regras publicadas.`;
      }
      if (err?.code === "unavailable") {
        return `O Firebase está temporariamente indisponível para ${action}. Verifique a conexão e tente novamente.`;
      }
      return `Não foi possível ${action}. Confira a conexão e as regras do Firebase.`;
    }

    function isAuthorizedGoogleAdmin(user, claims) {
      return Boolean(user && !user.isAnonymous
        && user.emailVerified === true
        && user.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase()
        && claims?.email_verified === true
        && claims?.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase()
        && claims?.firebase?.sign_in_provider === "google.com");
    }

    function googleAdminProvider() {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });
      return provider;
    }

    async function verifyAdminGoogleResult(user) {
      const tokenClaims = (await getIdTokenResult(user, true)).claims;
      if (!isAuthorizedGoogleAdmin(user, tokenClaims)) {
        await signOut(auth);
        announce("A conta escolhida não está autorizada. Use a conta Google verificada da Tecnologia Produções.", "error");
        return false;
      }
      announce("Login Google autorizado. As alterações do site continuam protegidas pelas regras do Firestore.", "success");
      return true;
    }

    async function verifyVisitorGoogleResult(user) {
      const tokenClaims = (await getIdTokenResult(user, true)).claims;
      if (!user || user.isAnonymous || tokenClaims?.firebase?.sign_in_provider !== "google.com") {
        await signOut(auth);
        throw new Error("A sessão não foi confirmada como uma conta Google.");
      }
      return true;
    }

    async function startGoogleSignIn() {
      const provider = googleAdminProvider();
      // GitHub Pages usa popup após toque explícito; nenhum popup automático ao carregar.
      announce("Selecione a conta Google autorizada da Tecnologia Produções.", "info");
      const result = await signInWithPopup(auth, provider);
      const authorized = await verifyAdminGoogleResult(result.user);
      return authorized ? "popup" : "unauthorized";
    }

    // Inicialização Firebase
    let db = null;
    let auth = null;
    let authStateResolved = false;
    let authPersistenceReady = false;

    async function initFirebase() {
      try {
        if (typeof __firebase_config === "undefined") {
          newsLoadState = "unavailable";
          renderSiteConfig();
          renderNews();
          return;
        }

        const firebaseConfig = JSON.parse(__firebase_config);
        const app = initializeApp(firebaseConfig);
        auth = getAuth(app);
        db = getFirestore(app);
        try {
          await setPersistence(auth, browserLocalPersistence);
          authPersistenceReady = true;
        } catch (persistenceError) {
          // A página pública continua aberta; o login administrativo exige persistência local.
          console.warn("Não foi possível ativar a persistência local do login:", persistenceError);
        }

        // Leituras públicas e observação da sessão não dependem de login anônimo.
        onAuthStateChanged(auth, async (user) => {
          currentUser = user;
          isGoogleAuthenticated = false;
          let tokenClaims = null;
          if (user && !user.isAnonymous) {
            try {
              tokenClaims = (await getIdTokenResult(user, true)).claims;
            } catch (err) {
              console.warn("Não foi possível conferir as declarações da sessão:", err);
            }
          }
          // Descarta resultado obsoleto se a conta mudou enquanto o token era consultado.
          if (auth.currentUser?.uid !== user?.uid) return;
          isGoogleAuthenticated = Boolean(user && !user.isAnonymous && tokenClaims?.firebase?.sign_in_provider === "google.com");
          isAdminUser = isGoogleAuthenticated && isAuthorizedGoogleAdmin(user, tokenClaims);
          userFavorites = new Set();
          updateAuthUI();
          if (interactiveLoginPending && isAdminUser) {
            interactiveLoginPending = false;
            document.getElementById("hero-titulo").focus();
            announce("Login administrativo Google confirmado.", "success");
          }
          subscribeToData(user);
        }, (err) => {
          console.error("Erro ao observar autenticação Firebase:", err);
          currentUser = null;
          isGoogleAuthenticated = false;
          isAdminUser = false;
          userFavorites = new Set();
          updateAuthUI();
          subscribeToData(null);
        });

        // Token opcional: falhar nele não deve impedir o listener nem as leituras públicas.
        if (typeof __initial_auth_token !== "undefined" && __initial_auth_token) {
          signInWithCustomToken(auth, __initial_auth_token).catch((err) => {
            console.warn("Não foi possível usar a sessão inicial:", err);
            announce(authErrorMessage(err, "restaurar a sessão inicial"), "error");
          });
        }
      } catch (err) {
        console.error("Erro ao inicializar Firebase:", err);
        newsLoadState = "unavailable";
        renderSiteConfig();
        renderNews();
      }
    }

    function openDirectSiteForLogin() {
      const opened = window.open(DIRECT_SITE_URL, "_blank");
      if (opened) opened.opener = null;
      const status = document.getElementById("site-access-status");
      status.textContent = opened
        ? "O site direto foi aberto em outra aba. Nela, toque em Entrar como administrador."
        : "O navegador bloqueou a nova aba. Use o botão Abrir este site em nova aba para entrar.";
      return Boolean(opened);
    }

    function updateAuthUI() {
      const visitorStatus = document.getElementById("visitor-auth-status");
      const visitorSection = document.getElementById("area-visitante");
      const visitorPanel = document.getElementById("visitor-favorites-panel");
      const accessSection = document.getElementById("site-access");
      const adminSection = document.getElementById("painel-admin");
      const siteHeader = document.querySelector("header");
      const siteMain = document.getElementById("conteudo-principal");
      const siteFooter = document.querySelector("footer");
      // O site público não depende de autenticação. Só os controles do proprietário dependem dela.
      const authorizedOwner = isAdminUser && isGoogleAuthenticated && Boolean(currentUser && !currentUser.isAnonymous);
      document.getElementById("btn-site-logout").hidden = !authorizedOwner;
      document.getElementById("btn-open-admin-login-desktop").hidden = authorizedOwner;
      document.getElementById("btn-open-admin-login-mobile").hidden = authorizedOwner;
      accessSection.hidden = authorizedOwner || !adminLoginOpen;
      for (const region of [siteHeader, siteMain, siteFooter]) {
        region.hidden = false;
        region.setAttribute("aria-hidden", "false");
      }
      // Accounts other than the owner are public readers only: no favorites or management panels.
      visitorSection.hidden = !authorizedOwner;
      adminSection.hidden = !authorizedOwner;
      visitorPanel.classList.toggle("hidden", !authorizedOwner);

      for (const id of ["nav-favorites-desktop", "nav-favorites-mobile"]) {
        document.getElementById(id).hidden = !authorizedOwner;
      }
      for (const id of ["nav-admin-desktop", "nav-admin-mobile"]) {
        document.getElementById(id).hidden = !authorizedOwner;
      }

      // This legacy status lives in a hidden panel; keep it blank so no visitor notice leaks.
      visitorStatus.textContent = "";
      renderNews();
    }

    let unsubConfig = null;
    let unsubNews = null;
    let unsubFavs = null;
    let dataSubscriptionGeneration = 0;

    function clearDataSubscriptions() {
      if (unsubConfig) unsubConfig();
      if (unsubNews) unsubNews();
      if (unsubFavs) unsubFavs();
      unsubConfig = null;
      unsubNews = null;
      unsubFavs = null;
      userFavorites = new Set();
    }

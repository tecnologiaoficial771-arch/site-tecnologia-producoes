
    async function toggleFavorite(newsId) {
      if (!isAdminUser || !currentUser || currentUser.isAnonymous) {
        announce("Entre com a conta Google autorizada para gerenciar favoritos.", "info");
        return;
      }
      if (!db) {
        announce("Não foi possível acessar os favoritos porque o Firebase não está conectado.", "error");
        return;
      }
      try {
        const favRef = doc(db, "artifacts", appId, "users", currentUser.uid, "favoritos", newsId);
        if (userFavorites.has(newsId)) {
          await deleteDoc(favRef);
          announce("Publicação removida dos seus favoritos.", "info");
        } else {
          await setDoc(favRef, { savedAt: Date.now() });
          announce("Publicação salva nos seus favoritos!", "success");
        }
      } catch (err) {
        console.error(err);
        announce("Erro ao atualizar favorito.", "error");
      }
    }

    // Login administrativo sob demanda; o site público não exige conta.
    const directSiteLink = document.getElementById("open-direct-site");
    function toggleAdminLogin() {
      if (isAdminUser) return;
      adminLoginOpen = !adminLoginOpen;
      document.getElementById("site-access").hidden = !adminLoginOpen;
      if (adminLoginOpen) {
        document.getElementById("site-access-status").textContent = "Entre com sua conta Google.";
        requestAnimationFrame(() => document.getElementById("btn-google-login").focus());
      }
    }
    document.getElementById("btn-open-admin-login-desktop").addEventListener("click", toggleAdminLogin);
    document.getElementById("btn-open-admin-login-mobile").addEventListener("click", toggleAdminLogin);
    if (IS_EMBEDDED) {
      document.getElementById("embedded-login-help").hidden = false;
      directSiteLink.hidden = false;
    }

    document.getElementById("site-login-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      if (IS_EMBEDDED) {
        // This user click opens a top-level page; do not start OAuth inside an iframe.
        openDirectSiteForLogin();
        return;
      }
      if (!auth) {
        const message = "O serviço de login não foi iniciado. O site público continua disponível; tente recarregar para entrar como administrador.";
        document.getElementById("site-access-status").textContent = message;
        return announce(message, "error");
      }
      if (!authPersistenceReady) {
        const message = "Este navegador não conseguiu manter a sessão administrativa. Use um navegador atualizado com armazenamento local habilitado.";
        document.getElementById("site-access-status").textContent = message;
        return announce(message, "error");
      }
      try {
        interactiveLoginPending = true;
        const signInResult = await startGoogleSignIn();
        if (signInResult !== "popup") interactiveLoginPending = false;
      } catch (err) {
        interactiveLoginPending = false;
        console.error("Falha no login Google:", err);
        const message = authErrorMessage(err, "entrar com o Google");
        document.getElementById("site-access-status").textContent = message;
        announce(message, "error");
      }
    });

    document.getElementById("btn-visitor-logout").addEventListener("click", async () => {
      if (!auth) return;
      try {
        await signOut(auth);
        announce("Você saiu da sua conta.", "info");
      } catch (err) {
        console.error("Falha ao sair da conta:", err);
        announce(authErrorMessage(err, "sair da conta"), "error");
      }
    });

    // Todo visitante autenticado pode encerrar a sessão; o logout não fica
    // restrito ao painel do proprietário, que visitantes comuns não veem.
    document.getElementById("btn-site-logout").addEventListener("click", async () => {
      if (!auth) return;
      try {
        adminLoginOpen = true;
        await signOut(auth);
        document.getElementById("site-access-status").textContent = "Você saiu do modo administrador. O site público continua disponível.";
        requestAnimationFrame(() => document.getElementById("btn-google-login").focus());
        announce("Você saiu do modo administrador. O site público continua disponível.", "success");
      } catch (err) {
        console.error("Falha ao sair da conta:", err);
        announce(authErrorMessage(err, "sair da conta"), "error");
      }
    });

    document.getElementById("btn-admin-logout").addEventListener("click", async () => {
      if (!auth) return;
      try {
        await signOut(auth);
        announce("Você saiu do modo administrador.", "info");
      } catch (err) {
        console.error("Falha ao sair do modo administrador:", err);
        announce(authErrorMessage(err, "sair do modo administrador"), "error");
      }
    });

    // Recolher o painel salvo somente após confirmação de sucesso do Firestore.
    function closeSavedAdminDetails(form) {
      const section = form.closest("details");
      if (!section) return;
      section.querySelectorAll("details").forEach(detail => { detail.open = false; });
      section.open = false;
      const summary = Array.from(section.children).find(child => child.tagName === "SUMMARY");
      if (summary) summary.focus();
    }

    // Salvar configurações do site (Admin)
    document.getElementById("admin-site-config-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const form = e.currentTarget;
      if (!isAdminUser || !db) return announce("Apenas o administrador pode salvar alterações.", "error");
      const updated = {
        titulo: document.getElementById("cfg-titulo").value.trim(),
        descricao: document.getElementById("cfg-descricao").value.trim(),
        horario: document.getElementById("cfg-horario").value.trim(),
        status: document.getElementById("cfg-status").value.trim(),
      };
      const configError = validateTextValues([
        { label: "Título Principal", value: updated.titulo, max: 120 },
        { label: "Descrição / Missão", value: updated.descricao, max: 2000 },
        { label: "Horário de Atendimento", value: updated.horario, max: 300 },
        { label: "Aviso de Status", value: updated.status, max: 200 }
      ]);
      if (configError) {
        announce(configError, "error");
        return;
      }
      try {
        await setDoc(doc(db, "artifacts", appId, "public", "data", "config", "site"), updated, { merge: true });
        announce("Informações do site atualizadas com sucesso!", "success");
        closeSavedAdminDetails(form);
      } catch (err) {
        console.error("Falha ao salvar configurações:", err);
        announce(firestoreErrorMessage(err, "salvar as informações do site"), "error");
      }
    });

    // Atualizar vários links, telefones e e-mails públicos (Admin)
    document.getElementById("admin-contacts-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const form = e.currentTarget;
      if (!isAdminUser || !db) return announce("Apenas o administrador autorizado pode salvar contatos.", "error");
      const updated = {
        ...siteConfig,
        socialLinksText: document.getElementById("cfg-social-links").value.trim(),
        phoneNumbersText: document.getElementById("cfg-phone-numbers").value.trim(),
        emailAddressesText: document.getElementById("cfg-email-addresses").value.trim(),
        managedLinksText: document.getElementById("cfg-managed-links").value.trim()
      };
      const validationError = validateSocialLinksText(updated.socialLinksText)
        || validatePhoneNumbersText(updated.phoneNumbersText)
        || validateEmailAddressesText(updated.emailAddressesText)
        || validateManagedLinksText(updated.managedLinksText);
      if (validationError) return announce(validationError, "error");
      try {
        await setDoc(doc(db, "artifacts", appId, "public", "data", "config", "site"), updated, { merge: true });
        announce("Contatos e redes sociais atualizados.", "success");
        closeSavedAdminDetails(form);
      } catch (err) {
        console.error("Falha ao salvar contatos públicos:", err);
        announce(firestoreErrorMessage(err, "salvar contatos e redes sociais"), "error");
      }
    });

    document.getElementById("admin-app-links-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const form = e.currentTarget;
      if (!isAdminUser || !db) return announce("Apenas o administrador autorizado pode publicar links de aplicativos.", "error");
      const appLinksText = document.getElementById("cfg-app-links").value.trim();
      const validationError = validateAppLinksText(appLinksText);
      if (validationError) {
        announce(validationError, "error");
        document.getElementById("cfg-app-links").focus();
        return;
      }
      try {
        await setDoc(doc(db, "artifacts", appId, "public", "data", "config", "site"), { appLinksText }, { merge: true });
        siteConfig = { ...siteConfig, appLinksText };
        renderApplicationLinks();
        announce("Links dos aplicativos atualizados.", "success");
        closeSavedAdminDetails(form);
      } catch (err) {
        console.error("Falha ao salvar links de aplicativos:", err);
        announce(firestoreErrorMessage(err, "salvar os links de aplicativos"), "error");
      }
    });


    async function toggleFavorite(newsId) {
      if (!currentUser || currentUser.isAnonymous) {
        announce("Entre na sua conta de visitante para salvar favoritos.", "info");
        document.getElementById("site-access").scrollIntoView({ behavior: "smooth" });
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

    // O login só inicia após toque explícito; a mesma entrada funciona para visitante e proprietário.
    const directSiteLink = document.getElementById("open-direct-site");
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
        const message = "O serviço de login não foi iniciado. O conteúdo permanece fechado; tente recarregar esta página.";
        document.getElementById("site-access-status").textContent = message;
        return announce(message, "error");
      }
      try {
        interactiveLoginPending = true;
        await startGoogleSignIn();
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
        await signOut(auth);
        document.getElementById("site-access-status").textContent = "Você saiu da sua conta Google. Entre novamente para ver o conteúdo.";
        requestAnimationFrame(() => document.getElementById("btn-google-login").focus());
        announce("Você saiu da sua conta Google. O conteúdo do site foi fechado.", "success");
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

    // Recolher apenas o painel que acabou de ser salvo. Fechar também os detalhes
    // internos desse formulário evita deixar campos salvos abertos ao reabrir a área.
    // A ação só é chamada depois da confirmação de sucesso do Firestore.
    function closeSavedAdminDetails(form) {
      const section = form.closest("details");
      if (!section) return;
      section.querySelectorAll("details").forEach(detail => {
        detail.open = false;
      });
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

    // Publicar / editar conteúdo próprio (Admin)
    document.getElementById("admin-news-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!isAdminUser || !db) return announce("Apenas o administrador pode publicar conteúdo.", "error");
      const editId = document.getElementById("news-edit-id").value;
      const titulo = document.getElementById("news-title-input").value.trim();
      const conteudo = document.getElementById("news-body-input").value.trim();
      const groupLinkInput = document.getElementById("news-whatsapp-group-link");
      const rawGroupLink = groupLinkInput.value.trim();
      const whatsappGroupLink = rawGroupLink ? validateWhatsAppInvite(rawGroupLink) : "";
      const youtubeInput = document.getElementById("news-youtube-video-url");
      const rawYouTubeUrl = youtubeInput.value.trim();
      const youtubeVideoUrl = rawYouTubeUrl ? validateYouTubeVideoUrl(rawYouTubeUrl) : "";
      const dataStr = new Date().toLocaleDateString("pt-BR");
      const newsError = validateTextValues([
        { label: "Título da publicação", value: titulo, max: 160 },
        ...(conteudo ? [{ label: "Conteúdo da publicação", value: conteudo, max: 10000 }] : [])
      ]);
      if (newsError) {
        announce(newsError, "error");
        (titulo ? document.getElementById("news-body-input") : document.getElementById("news-title-input")).focus();
        return;
      }
      if (rawGroupLink && !whatsappGroupLink) {
        announce("Informe um link HTTPS válido de convite em chat.whatsapp.com, sem parâmetros extras.", "error");
        groupLinkInput.focus();
        return;
      }
      if (rawYouTubeUrl && !youtubeVideoUrl) {
        announce("Informe um link HTTPS válido de vídeo do YouTube, youtu.be ou Shorts, sem parâmetros extras.", "error");
        youtubeInput.focus();
        return;
      }
      if (!conteudo && !youtubeVideoUrl) {
        announce("Informe um conteúdo ou um link válido do YouTube para a publicação.", "error");
        document.getElementById("news-body-input").focus();
        return;
      }

      try {
        if (editId) {
          const editedFields = { titulo, conteudo, whatsappGroupLink, youtubeVideoUrl };
          await updateDoc(doc(db, "artifacts", appId, "public", "data", "novidades", editId), editedFields);
          pendingNewsEdits.set(editId, editedFields);
          allNews = allNews.map(item => item.id === editId ? { ...item, ...editedFields } : item);
          renderNews();
          renderFavorites();
          announce("Publicação atualizada!", "success");
        } else {
          await addDoc(collection(db, "artifacts", appId, "public", "data", "novidades"), {
            titulo,
            conteudo,
            whatsappGroupLink,
            youtubeVideoUrl,
            data: dataStr,
            createdAt: Date.now()
          });
          announce("Publicação criada com sucesso!", "success");
        }
        resetNewsForm();
      } catch (err) {
        console.error("Falha ao salvar publicação:", err);
        announce(firestoreErrorMessage(err, "salvar a publicação"), "error");
      }
    });

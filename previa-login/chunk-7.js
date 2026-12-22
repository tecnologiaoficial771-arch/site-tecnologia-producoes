
    function startEditNews(id) {
      const item = allNews.find(n => n.id === id);
      if (!item) return;
      document.getElementById("news-edit-id").value = item.id;
      document.getElementById("news-title-input").value = item.titulo;
      document.getElementById("news-body-input").value = item.conteudo;
      const groupInfo = storedGroupLink(item);
      const videoInfo = storedVideoLink(item);
      document.getElementById("news-group-platform").value = groupInfo.platform;
      const groupValue = (Object.prototype.hasOwnProperty.call(item, "groupUrl") ? item.groupUrl : item.whatsappGroupLink) || "";
      document.getElementById("news-whatsapp-group-link").value = groupValue;
      if (groupValue) document.getElementById("news-group-platform").closest("details").open = true;
      document.getElementById("news-video-platform").value = videoInfo.platform;
      const videoValue = (Object.prototype.hasOwnProperty.call(item, "videoUrl") ? item.videoUrl : item.youtubeVideoUrl) || "";
      document.getElementById("news-video-url").value = videoValue;
      if (videoValue) document.getElementById("news-video-platform").closest("details").open = true;
      document.getElementById("news-form-heading").textContent = "Editando publicação";
      document.getElementById("btn-cancel-edit-news").classList.remove("hidden");
      const form = document.getElementById("admin-news-form");
      for (let parent = form.parentElement; parent; parent = parent.parentElement) {
        if (parent.tagName === "DETAILS") parent.open = true;
      }
      form.scrollIntoView({ behavior: "smooth" });
      document.getElementById("news-title-input").focus();
    }

    const APPROVED_VIDEO = {
      id: "approved-youtube-XDwpAQMvsEA",
      titulo: "Conheça a Time IA Store! Primeiro vídeo apresentando nossa loja e mostrando tudo para vocês!",
      youtubeVideoUrl: "https://www.youtube.com/watch?v=XDwpAQMvsEA"
    };

    function youtubeVideoIdentity(value) {
      const validatedUrl = validateYouTubeVideoUrl(value);
      if (!validatedUrl) return null;
      const url = new URL(validatedUrl);
      if (url.hostname === "youtu.be") return url.pathname.slice(1);
      return url.pathname === "/watch" ? url.searchParams.get("v") : url.pathname.split("/")[2] || null;
    }

    async function addApprovedVideoToFirestore() {
      if (!isAdminUser || !currentUser || !db) {
        announce("Não é possível publicar: entre com a conta Google autorizada e confirme a conexão com o Firebase.", "error");
        return;
      }
      const newsCol = collection(db, "artifacts", appId, "public", "data", "novidades");
      try {
        const snapshot = await getDocs(newsCol);
        const videoId = youtubeVideoIdentity(APPROVED_VIDEO.youtubeVideoUrl);
        const existing = snapshot.docs.find(item => youtubeVideoIdentity(item.data().youtubeVideoUrl) === videoId);
        if (existing) {
          // Só uma ação explícita de republicação pode liberar um ID ocultado por exclusão.
          hiddenNewsIds.delete(existing.id);
          announce("Esse vídeo já está no Firebase; nada foi duplicado. Você pode editar ou excluir a publicação existente.", "info");
          startEditNews(existing.id);
          return;
        }
        const seedRef = doc(db, "artifacts", appId, "public", "data", "novidades", APPROVED_VIDEO.id);
        const created = await runTransaction(db, async (transaction) => {
          const current = await transaction.get(seedRef);
          if (current.exists()) return false;
          transaction.set(seedRef, {
            titulo: APPROVED_VIDEO.titulo,
            conteudo: "",
            youtubeVideoUrl: APPROVED_VIDEO.youtubeVideoUrl,
            createdAt: Date.now()
          });
          return true;
        });
        if (!created) {
          const reserved = await getDoc(seedRef);
          if (reserved.exists() && youtubeVideoIdentity(reserved.data().youtubeVideoUrl) === videoId) {
            announce("Esse vídeo já está cadastrado no Firebase; nada foi substituído.", "info");
            startEditNews(APPROVED_VIDEO.id);
          } else {
            announce("Não foi possível cadastrar: o identificador reservado já pertence a outro conteúdo. Nada foi alterado.", "error");
          }
          return;
        }
        // A republicação é intencional; libera o ID reservado caso tenha sido excluído antes.
        hiddenNewsIds.delete(APPROVED_VIDEO.id);
        announce("Vídeo salvo no Firebase. Agora ele pode ser editado e excluído pelo painel.", "success");
      } catch (err) {
        console.error("Falha ao adicionar vídeo aprovado:", err);
        announce(firestoreErrorMessage(err, "adicionar o vídeo aprovado"), "error");
      }
    }

    document.getElementById("btn-add-approved-video").addEventListener("click", addApprovedVideoToFirestore);

    function resetNewsForm() {
      document.getElementById("news-edit-id").value = "";
      document.getElementById("news-title-input").value = "";
      document.getElementById("news-body-input").value = "";
      document.getElementById("news-whatsapp-group-link").value = "";
      document.getElementById("news-group-platform").value = "";
      document.getElementById("news-video-url").value = "";
      document.getElementById("news-video-platform").value = "";
      document.getElementById("news-form-heading").textContent = "Criar uma publicação";
      document.getElementById("btn-cancel-edit-news").classList.add("hidden");
    }

    document.getElementById("btn-cancel-edit-news").addEventListener("click", resetNewsForm);

    async function deleteNews(id) {
      if (!isAdminUser || !currentUser) {
        announce("Entre com a conta Google autorizada para excluir publicações.", "error");
        return;
      }
      if (!db) {
        announce("Não foi possível excluir: o Firebase não está conectado.", "error");
        return;
      }
      const item = allNews.find(news => news.id === id);
      if (!item) {
        announce("Não foi possível excluir: a publicação não está carregada do Firebase.", "error");
        return;
      }
      // Oculta antes de solicitar o delete. Mantém o tombstone mesmo após o ACK
      // para filtrar snapshots/cache atrasados nesta sessão.
      hiddenNewsIds.add(id);
      allNews = allNews.filter(news => news.id !== id);
      renderNews();
      renderFavorites();
      try {
        await deleteDoc(doc(db, "artifacts", appId, "public", "data", "novidades", id));
        pendingNewsEdits.delete(id);
        userFavorites.delete(id);
        renderNews();
        renderFavorites();
        announce("Publicação excluída no Firebase.", "success");
      } catch (err) {
        hiddenNewsIds.delete(id);
        if (!allNews.some(news => news.id === id)) allNews.push(item);
        allNews.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        renderNews();
        renderFavorites();
        console.error("Falha ao excluir publicação:", err);
        announce(firestoreErrorMessage(err, "excluir a publicação"), "error");
      }
    }

    // Inicia
    renderSiteConfig();
    renderNews();
    initFirebase();

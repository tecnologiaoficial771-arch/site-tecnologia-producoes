    // Publicar / editar conteúdo próprio (Admin)
    document.getElementById("admin-news-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const form = e.currentTarget;
      if (!isAdminUser || !db) return announce("Apenas o administrador pode publicar conteúdo.", "error");
      const editId = document.getElementById("news-edit-id").value;
      const titulo = document.getElementById("news-title-input").value.trim();
      const conteudo = document.getElementById("news-body-input").value.trim();
      const groupLinkInput = document.getElementById("news-whatsapp-group-link");
      const groupPlatformInput = document.getElementById("news-group-platform");
      const rawGroupLink = groupLinkInput.value.trim();
      const youtubeInput = document.getElementById("news-video-url");
      const videoPlatformInput = document.getElementById("news-video-platform");
      const rawVideoUrl = youtubeInput.value.trim();
      const socialLinkFields = buildSocialLinkFields(groupPlatformInput.value, rawGroupLink, videoPlatformInput.value, rawVideoUrl);
      const { groupPlatform, groupUrl, videoPlatform, videoUrl, whatsappGroupLink, youtubeVideoUrl } = socialLinkFields;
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
      if (rawGroupLink && !groupUrl) {
        announce("Escolha WhatsApp ou Telegram e informe um link HTTPS válido de grupo dessa rede.", "error");
        (groupPlatform ? groupLinkInput : groupPlatformInput).focus();
        return;
      }
      if (rawVideoUrl && !videoUrl) {
        announce("Escolha YouTube, Instagram, Facebook ou TikTok e informe um link HTTPS válido de vídeo dessa rede.", "error");
        (videoPlatform ? youtubeInput : videoPlatformInput).focus();
        return;
      }
      if (!conteudo && !videoUrl && !groupUrl) {
        announce("Informe um conteúdo próprio, um link válido de vídeo ou de grupo para a publicação.", "error");
        document.getElementById("news-body-input").focus();
        return;
      }

      try {
        if (editId) {
          const editedFields = { titulo, conteudo, groupPlatform, groupUrl, videoPlatform, videoUrl, whatsappGroupLink, youtubeVideoUrl };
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
            groupPlatform,
            groupUrl,
            videoPlatform,
            videoUrl,
            whatsappGroupLink,
            youtubeVideoUrl,
            data: dataStr,
            createdAt: Date.now()
          });
          announce("Publicação criada com sucesso!", "success");
        }
        resetNewsForm();
        closeSavedAdminDetails(form);
      } catch (err) {
        console.error("Falha ao salvar publicação:", err);
        announce(firestoreErrorMessage(err, "salvar a publicação"), "error");
      }
    });

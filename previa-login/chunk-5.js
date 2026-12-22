
    function subscribeToData(user) {
      clearDataSubscriptions();
      const generation = ++dataSubscriptionGeneration;
      // Fail closed: load nothing until Google is confirmed; clear publications again on logout.
      if (!db || !isGoogleAuthenticated) {
        allNews = [];
        newsLoadState = "loading";
        renderNews();
        renderFavorites();
        return;
      }

      // Configurações do site e publicações só são carregadas após login Google.
      const configRef = doc(db, "artifacts", appId, "public", "data", "config", "site");
      unsubConfig = onSnapshot(configRef, (snap) => {
        if (generation === dataSubscriptionGeneration && snap.exists()) {
          siteConfig = { ...siteConfig, ...snap.data() };
          renderSiteConfig();
        }
      }, (err) => {
        console.warn("Erro ao ler config:", err);
        if (generation === dataSubscriptionGeneration) announce(firestoreErrorMessage(err, "carregar as informações do site"), "error");
      });

      // Publicações: disponíveis também sem sessão.
      const newsCol = collection(db, "artifacts", appId, "public", "data", "novidades");
      unsubNews = onSnapshot(newsCol, (snap) => {
        if (generation !== dataSubscriptionGeneration) return;
        const nextNews = mergeNewsDocuments(snap.docs, snap.metadata?.fromCache === true);
        allNews = nextNews;
        allNews.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        newsLoadState = "loaded";
        renderNews();
        renderFavorites();
      }, (err) => {
        console.warn("Erro ao ler publicações:", err);
        if (generation === dataSubscriptionGeneration) {
          newsLoadState = "unavailable";
          renderNews();
          announce(firestoreErrorMessage(err, "carregar as publicações"), "error");
        }
      });

      // Favoritos privados: não consultar contas comuns; não há painel de favoritos para visitantes.
      if (user && !user.isAnonymous && isAdminUser) {
        const uid = user.uid;
        const favCol = collection(db, "artifacts", appId, "users", uid, "favoritos");
        unsubFavs = onSnapshot(favCol, (snap) => {
          if (generation !== dataSubscriptionGeneration || currentUser?.uid !== uid) return;
          userFavorites = new Set(snap.docs.map(d => d.id));
          renderNews();
          renderFavorites();
        }, (err) => {
          console.warn("Erro ao ler favoritos:", err);
          if (generation === dataSubscriptionGeneration && currentUser?.uid === uid) announce(firestoreErrorMessage(err, "carregar seus favoritos"), "error");
        });
      } else {
        renderFavorites();
      }
    }

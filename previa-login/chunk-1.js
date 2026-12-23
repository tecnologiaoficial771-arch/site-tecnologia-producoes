// Ano atual no rodapé
    document.getElementById('current-year').textContent = new Date().getFullYear();

    // Identidade do proprietário: UI e regras verificam o e-mail verificado do token Google.
    // A autorização real é imposta pelas regras do Firestore, não por UID vindo do cliente.
    const ADMIN_EMAIL = "tecnologiaoficial771@gmail.com";
    // Namespace fixo desta cópia para limitar o escopo das regras.
    const appId = "tecnologia-producoes";

    // Estado local da aplicação
    let currentUser = null;
    let isAdminUser = false;
    let visitorMode = false;
    const DIRECT_SITE_URL = "https://tecnologiaoficial771-arch.github.io/site-tecnologia-producoes/";
    const IS_EMBEDDED = window.self !== window.top;
    let isGoogleAuthenticated = false;
    let interactiveLoginPending = false;
    let adminLoginOpen = false;
    // Publicações existem somente no Firestore. IDs excluídos ficam ocultos nesta sessão
    // para que snapshots locais atrasados não as mostrem novamente após a confirmação.
    let allNews = [];
    let newsLoadState = "loading";
    const hiddenNewsIds = new Set();
    // Enquanto o listener ainda não confirmar uma edição persistida, rejeita snapshots antigos.
    const pendingNewsEdits = new Map();
    let userFavorites = new Set();
    let siteConfig = {
      titulo: "Tecnologia Produções",
      descricao: "Desenvolvemos aplicativos e criamos vídeos, tutoriais e conteúdos para internet, com foco em acessibilidade e inclusão de pessoas com deficiência visual.",
      horario: "Segunda a sábado, 24 horas por dia. Aos domingos, estamos fechados.",
      status: "Acessibilidade e Inclusão Digital em Melgaço - PA",
      socialLinksText: "YouTube | https://youtube.com/@tecnologiaproducoes\nFacebook | https://www.facebook.com/share/1E8iR1ZYpq/\nInstagram | https://www.instagram.com/tecnologiaproducoes.oficial\nTikTok | https://www.tiktok.com/@tecnologiaproducoes",
      phoneNumbersText: "WhatsApp | +55 91 9357-1065",
      emailAddressesText: "tecnologiaoficial771@gmail.com",
      managedLinksText: "",
      appLinksText: ""
    };

    // Utilitário de notificação acessível (Toast + TalkBack aria-live)
    function announce(message, type = "info") {
      const announcer = document.getElementById("aria-announcer");
      announcer.textContent = "";
      setTimeout(() => { announcer.textContent = message; }, 50);

      const container = document.getElementById("toast-container");
      const toast = document.createElement("div");
      const colorClass = type === "error"
        ? "bg-red-700 text-white border-red-400"
        : type === "success"
          ? "bg-emerald-700 text-white border-emerald-400"
          : "bg-slate-900 text-white border-cyan-400";
      toast.className = `pointer-events-auto p-4 rounded-xl border-l-4 shadow-xl text-sm font-semibold ${colorClass}`;
      toast.textContent = message;
      container.appendChild(toast);
      setTimeout(() => toast.remove(), 4500);
    }

    // Alternância de tema Claro/Escuro
    const btnTheme = document.getElementById("btn-theme-toggle");
    const themeIcon = document.getElementById("theme-icon");
    const themeLabel = document.getElementById("theme-label");
    btnTheme.addEventListener("click", () => {
      const isDark = document.documentElement.classList.toggle("dark");
      btnTheme.setAttribute("aria-pressed", String(isDark));
      themeIcon.textContent = isDark ? "☀️" : "🌙";
      themeLabel.textContent = isDark ? "Tema Claro" : "Tema Escuro";
      announce(isDark ? "Tema escuro de alto contraste ativado." : "Tema claro ativado.");
    });

    // Menu mobile acessível
    const btnMenuMobile = document.getElementById("btn-menu-mobile");
    const menuMobile = document.getElementById("menu-mobile");
    const menuIcon = document.getElementById("menu-icon");
    btnMenuMobile.addEventListener("click", () => {
      const isHidden = menuMobile.classList.toggle("hidden");
      btnMenuMobile.setAttribute("aria-expanded", String(!isHidden));
      btnMenuMobile.setAttribute("aria-label", isHidden ? "Abrir menu de navegação" : "Fechar menu de navegação");
      menuIcon.textContent = isHidden ? "☰" : "✕";
    });
    document.querySelectorAll(".mobile-nav-link").forEach(link => {
      link.addEventListener("click", () => {
        menuMobile.classList.add("hidden");
        btnMenuMobile.setAttribute("aria-expanded", "false");
        menuIcon.textContent = "☰";
      });
    });

    // Renderiza as informações principais do site
    function renderSiteConfig() {
      document.getElementById("hero-titulo").textContent = siteConfig.titulo;
      document.getElementById("hero-descricao").textContent = siteConfig.descricao;
      document.getElementById("site-horario").textContent = siteConfig.horario;
      const badge = document.getElementById("site-status-badge").querySelector("span:last-child");
      if (badge) badge.textContent = siteConfig.status;

      document.getElementById("cfg-titulo").value = siteConfig.titulo;
      document.getElementById("cfg-descricao").value = siteConfig.descricao;
      document.getElementById("cfg-horario").value = siteConfig.horario;
      document.getElementById("cfg-status").value = siteConfig.status;
      renderContactCards();
      const contactsForm = document.getElementById("admin-contacts-form");
      if (contactsForm && !contactsForm.contains(document.activeElement)) {
        document.getElementById("cfg-social-links").value = siteConfig.socialLinksText || "";
        document.getElementById("cfg-phone-numbers").value = siteConfig.phoneNumbersText || "";
        document.getElementById("cfg-email-addresses").value = siteConfig.emailAddressesText || "";
        document.getElementById("cfg-managed-links").value = siteConfig.managedLinksText || "";
      }
      const appsForm = document.getElementById("admin-app-links-form");
      if (appsForm && !appsForm.contains(document.activeElement)) {
        document.getElementById("cfg-app-links").value = siteConfig.appLinksText || "";
      }
      renderApplicationLinks();
    }

    function emptyNewsStateMarkup(state) {
      const title = state === "loading"
        ? "Carregando publicações…"
        : state === "unavailable"
          ? "Não foi possível carregar as publicações agora."
          : "Nenhuma publicação disponível no momento.";
      const detail = state === "loading"
        ? "Aguarde enquanto buscamos os conteúdos da Tecnologia Produções."
        : state === "unavailable"
          ? "O serviço de publicações está indisponível. As demais informações do site continuam acessíveis; tente novamente mais tarde."
          : "As publicações de conteúdo próprio da Tecnologia Produções aparecerão aqui.";
      return `<div id="news-empty-state" role="status" class="p-8 sm:p-12 rounded-2xl bg-white dark:bg-[#111a2e] border-2 border-dashed border-slate-300 dark:border-slate-700 text-center"><p class="text-lg font-bold text-slate-900 dark:text-white mb-2">${title}</p><p class="text-sm text-slate-600 dark:text-slate-400">${detail}</p></div>`;
    }

    // Sobrepõe temporariamente edições confirmadas se o listener entregar um cache antigo.
    function mergeNewsDocuments(documents, fromCache = false) {
      return documents
        .filter(d => !hiddenNewsIds.has(d.id))
        .map(d => {
          const persisted = d.data();
          const pendingEdit = pendingNewsEdits.get(d.id);
          if (!pendingEdit) return { id: d.id, ...persisted };
          const acknowledged = Object.entries(pendingEdit).every(([key, value]) => persisted[key] === value);
          if (acknowledged || !fromCache) pendingNewsEdits.delete(d.id);
          return { id: d.id, ...persisted, ...(fromCache && !acknowledged ? pendingEdit : {}) };
        });
    }

    // Renderiza a lista de publicações

    function renderNews() {
      const listEl = document.getElementById("news-list");
      const countBadge = document.getElementById("news-count-badge");
      countBadge.textContent = `${allNews.length} ${allNews.length === 1 ? "publicação" : "publicações"}`;

      if (allNews.length === 0) {
        listEl.innerHTML = emptyNewsStateMarkup(newsLoadState);
        return;
      }

      listEl.innerHTML = newsLoadState === "unavailable"
        ? `<div role="status" class="p-4 rounded-xl bg-amber-100 dark:bg-amber-950 text-amber-950 dark:text-amber-100">Não foi possível atualizar as publicações agora. O conteúdo exibido pode estar desatualizado; tente novamente mais tarde.</div>`
        : "";
      allNews.forEach(item => {
        const isFav = userFavorites.has(item.id);
        const article = document.createElement("article");
        article.className = "p-6 rounded-2xl bg-white dark:bg-[#111a2e] border border-slate-200 dark:border-slate-800 shadow-sm";
        article.innerHTML = `
          <div class="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div class="flex-1">
              <h3 class="text-xl font-bold text-slate-900 dark:text-white mb-2">${escapeHtml(item.titulo)}</h3>
              ${item.conteudo ? `<p class="text-slate-700 dark:text-slate-300 whitespace-pre-line leading-relaxed mb-3">${escapeHtml(item.conteudo)}</p>` : ""}
              ${item.data ? `<p class="text-xs text-slate-500 dark:text-slate-400">Publicado em: ${escapeHtml(item.data)}</p>` : ""}
            </div>
            <div class="flex flex-wrap sm:flex-col gap-2 shrink-0">
              ${isAdminUser ? `
                <button
                  type="button"
                  class="btn-toggle-fav px-4 py-2.5 rounded-xl text-sm font-bold border transition ${isFav ? "bg-amber-400 text-slate-950 border-amber-500" : "bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white border-slate-300 dark:border-slate-700"}"
                  data-id="${escapeHtml(item.id)}"
                  aria-label="${isFav ? "Remover dos favoritos" : "Salvar nos favoritos"}: ${escapeHtml(item.titulo)}"
                  aria-pressed="${isFav}"
                >
                  ${isFav ? "★ Favorito" : "☆ Favoritar"}
                </button>
              ` : ""}
              ${isAdminUser ? `
                <button type="button" class="btn-edit-news px-4 py-2 rounded-xl text-sm font-bold bg-cyan-100 dark:bg-cyan-950 text-cyan-900 dark:text-cyan-300" data-id="${escapeHtml(item.id)}">
                  Editar
                </button>
                <button type="button" class="btn-delete-news px-4 py-2 rounded-xl text-sm font-bold bg-red-100 dark:bg-red-950 text-red-900 dark:text-red-300" data-id="${escapeHtml(item.id)}">
                  Excluir
                </button>
              ` : ""}
            </div>
          </div>
        `;
        const groupInfo = storedGroupLink(item);
        const videoInfo = storedVideoLink(item);
        const contentColumn = article.querySelector(".flex-1");
        if (groupInfo.url) {
          const linkRow = document.createElement("p");
          linkRow.className = "mt-3";
          const groupLink = document.createElement("a");
          groupLink.href = groupInfo.url;
          groupLink.target = "_blank";
          groupLink.rel = "noopener noreferrer";
          groupLink.className = "inline-flex items-center rounded-xl bg-emerald-700 px-4 py-2.5 font-bold text-white hover:bg-emerald-600";
          const groupName = groupInfo.platform === "telegram" ? "Telegram" : "WhatsApp";
          groupLink.textContent = `Abrir grupo no ${groupName}`;
          groupLink.setAttribute("aria-label", `Abrir link do grupo no ${groupName} em nova aba`);
          linkRow.appendChild(groupLink);
          contentColumn.appendChild(linkRow);
        } else if (groupInfo.invalid) {
          const invalidLinkNote = document.createElement("p");
          invalidLinkNote.className = "mt-3 text-sm text-slate-600 dark:text-slate-400";
          invalidLinkNote.textContent = "O link do grupo não está disponível porque o endereço não é válido.";
          contentColumn.appendChild(invalidLinkNote);
        }
        if (videoInfo.url) {
          const videoRow = document.createElement("p");
          videoRow.className = "mt-3";
          const videoLink = document.createElement("a");
          videoLink.href = videoInfo.url;
          videoLink.target = "_blank";
          videoLink.rel = "noopener noreferrer";
          videoLink.className = "inline-flex items-center rounded-xl bg-red-700 px-4 py-2.5 font-bold text-white hover:bg-red-600";
          const videoName = { youtube: "YouTube", instagram: "Instagram", facebook: "Facebook", tiktok: "TikTok" }[videoInfo.platform];
          videoLink.textContent = `Assistir vídeo no ${videoName}`;
          videoLink.setAttribute("aria-label", `Abrir o vídeo no ${videoName}, associado à publicação: ${item.titulo}. Abre em nova aba.`);
          videoRow.appendChild(videoLink);
          contentColumn.appendChild(videoRow);
        } else if (videoInfo.invalid) {
          const invalidVideoNote = document.createElement("p");
          invalidVideoNote.className = "mt-3 text-sm text-slate-600 dark:text-slate-400";
          invalidVideoNote.textContent = "O vídeo não está disponível porque o endereço não é válido.";
          contentColumn.appendChild(invalidVideoNote);
        }
        listEl.appendChild(article);
      });

      // Eventos de favoritar / editar / excluir
      listEl.querySelectorAll(".btn-toggle-fav").forEach(btn => {
        btn.addEventListener("click", () => toggleFavorite(btn.dataset.id));
      });
      listEl.querySelectorAll(".btn-edit-news").forEach(btn => {
        btn.addEventListener("click", () => startEditNews(btn.dataset.id));
      });
      listEl.querySelectorAll(".btn-delete-news").forEach(btn => {
        btn.addEventListener("click", () => deleteNews(btn.dataset.id));
      });
    }

    function renderFavorites() {
      const container = document.getElementById("visitor-favorites-list");
      const favItems = allNews.filter(n => userFavorites.has(n.id));
      if (favItems.length === 0) {
        container.textContent = "Você ainda não favoritou nenhuma publicação.";
        return;
      }
      container.innerHTML = favItems.map(item => `
        <div class="p-3 mb-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
          <p class="font-bold text-slate-900 dark:text-white">${escapeHtml(item.titulo)}</p>
          <p class="text-xs text-slate-600 dark:text-slate-400 mt-1">${escapeHtml(item.data || "")}</p>
        </div>
      `).join("");
    }

    function escapeHtml(str) {
      return String(str || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
    }

    function contactLines(value) {
      return String(value || "").split(/\r?\n/).map(line => line.trim()).filter(Boolean);
    }

    function validateSocialLinksText(value) {
      const lines = contactLines(value);
      if (utf8ByteLength(String(value || "")) > 6000 || lines.length > 20) return "Use no máximo 20 links sociais e até 6.000 bytes.";
      for (const line of lines) {
        const divider = line.indexOf("|");
        const label = divider < 0 ? "" : line.slice(0, divider).trim();
        const rawUrl = divider < 0 ? "" : line.slice(divider + 1).trim();
        let url;
        try { url = new URL(rawUrl); } catch { return "Cada rede precisa estar no formato Nome | link HTTPS válido."; }
        if (!label || label.length > 60 || !rawUrl || rawUrl.length > 256 || /[\u0000-\u0020\\]/.test(rawUrl)
          || url.protocol !== "https:" || url.username || url.password || url.port || !url.hostname
          || rawUrl.split("/")[2]?.toLowerCase() !== url.hostname.toLowerCase()) {
          return "Cada rede precisa estar no formato Nome | link HTTPS válido.";
        }
      }
      return "";
    }

    function validatePhoneNumbersText(value) {
      const lines = contactLines(value);
      if (utf8ByteLength(String(value || "")) > 3000 || lines.length > 20) return "Use no máximo 20 números de telefone e até 3.000 bytes.";
      for (const line of lines) {
        const divider = line.indexOf("|");
        const label = divider < 0 ? "" : line.slice(0, divider).trim();
        const number = divider < 0 ? "" : line.slice(divider + 1).trim();
        const digits = number.replace(/\D/g, "");
        if (!/^[\p{L}\p{N} _.-]{1,50}$/u.test(label) || !/^\+?[0-9 ()-]{7,24}$/.test(number) || digits.length < 7 || digits.length > 15) {
          return "Cada telefone precisa estar no formato Rótulo | +DDI número, com 7 a 15 dígitos.";
        }
      }
      return "";
    }

    function validateEmailAddressesText(value) {
      const lines = contactLines(value);
      if (utf8ByteLength(String(value || "")) > 6000 || lines.length > 20) return "Use no máximo 20 endereços de e-mail e até 6.000 bytes.";
      for (const address of lines) {
        if (address.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) return "Informe um endereço de e-mail válido por linha.";
      }
      return "";
    }


    function validateManagedLink(title, rawValue) {
      const raw = String(rawValue || "").trim();
      if (!title || title.length > 80 || !raw || raw.length > 512 || /[\u0000-\u0020\\]/.test(raw)) return null;
      let url;
      try { url = new URL(raw); } catch { return null; }
      const authority = raw.split("/")[2] || "";
      const host = url.hostname.toLowerCase();
      if (url.protocol !== "https:" || url.username || url.password || url.port || !host
        || authority.toLowerCase() !== host || !url.pathname || url.pathname === "/") return null;
      const lowerTitle = title.toLocaleLowerCase("pt-BR");
      const isWhatsApp = lowerTitle.includes("whatsapp") || host === "chat.whatsapp.com" || host === "wa.me";
      const isTelegram = lowerTitle.includes("telegram") || host === "t.me" || host === "telegram.me";
      if (isWhatsApp) {
        if (host !== "chat.whatsapp.com" || url.search || url.hash || !/^\/[A-Za-z0-9_-]{1,128}\/?$/.test(url.pathname)) return null;
      } else if (isTelegram) {
        if (!['t.me', 'telegram.me'].includes(host) || url.search || url.hash
          || !/^\/(?:\+[A-Za-z0-9_-]{5,}|joinchat\/[A-Za-z0-9_-]{5,}|[A-Za-z][A-Za-z0-9_]{4,})\/?$/.test(url.pathname)) return null;
      }
      return url.href;
    }

    function validateManagedLinksText(value) {
      const lines = contactLines(value);
      if (utf8ByteLength(String(value || "")) > 6000 || lines.length > 20) return "Use no máximo 20 links e até 6.000 bytes.";
      for (const line of lines) {
        const divider = line.indexOf("|");
        const title = divider < 0 ? "" : line.slice(0, divider).trim();
        const rawUrl = divider < 0 ? "" : line.slice(divider + 1).trim();
        if (!validateManagedLink(title, rawUrl)) return "Cada item deve estar no formato título | URL HTTPS válida. Convites WhatsApp e Telegram precisam ser links de grupo válidos.";
      }
      return "";
    }

    function publicContactLabel(title) {
      return String(title || "").trim();
    }

    function makeContactCard(title, detail, href, colorClass, opensNewTab = false) {
      const link = document.createElement("a");
      link.className = `p-5 rounded-2xl ${colorClass} text-white shadow-md transition flex items-center gap-4`;
      link.href = href;
      const safeLabel = publicContactLabel(title);
      const safeDetail = String(detail || "").trim();
      link.setAttribute("aria-label", `${safeLabel}${safeDetail ? ": " + safeDetail : ""}${opensNewTab ? " (abre em nova aba)" : ""}`);
      if (opensNewTab) { link.target = "_blank"; link.rel = "noopener noreferrer"; }
      const text = document.createElement("span"); text.className = "min-w-0";
      const heading = document.createElement("span"); heading.className = "block font-extrabold text-lg"; heading.textContent = safeLabel;
      text.appendChild(heading);
      if (safeDetail) {
        const value = document.createElement("span");
        value.className = "block text-xs sm:text-sm break-all";
        value.textContent = safeDetail;
        text.appendChild(value);
      }
      link.appendChild(text); return link;
    }
    function renderContactCards() {
      const container = document.getElementById("contact-cards");
      if (!container) return;
      container.replaceChildren();
      const message = "Olá! Vim pelo site da Tecnologia Produções.";
      for (const line of contactLines(siteConfig.phoneNumbersText)) {
        const divider = line.indexOf("|");
        const label = line.slice(0, divider).trim();
        const number = line.slice(divider + 1).trim();
        const digits = number.replace(/\D/g, "");
        const isWhatsApp = label.toLocaleLowerCase("pt-BR").includes("whatsapp");
        const href = isWhatsApp ? `https://wa.me/${digits}?text=${encodeURIComponent(message)}` : `tel:+${digits}`;
        const card = makeContactCard(label, number, href, isWhatsApp ? "bg-emerald-700 hover:bg-emerald-600" : "bg-slate-700 hover:bg-slate-600", isWhatsApp);
        container.appendChild(card);
      }
      for (const address of contactLines(siteConfig.emailAddressesText)) {
        const href = `mailto:${address}?subject=${encodeURIComponent("Contato pelo site")}&body=${encodeURIComponent(message)}`;
        container.appendChild(makeContactCard("E-mail", address, href, "bg-blue-700 hover:bg-blue-600"));
      }
      for (const line of contactLines(siteConfig.socialLinksText)) {
        const divider = line.indexOf("|");
        const label = line.slice(0, divider).trim();
        const rawUrl = line.slice(divider + 1).trim();
        let url;
        try { url = new URL(rawUrl); } catch { continue; }
        if (url.protocol !== "https:" || url.username || url.password || url.port || rawUrl.split("/")[2]?.toLowerCase() !== url.hostname.toLowerCase()) continue;
        container.appendChild(makeContactCard(label, rawUrl, url.href, "bg-slate-800 hover:bg-slate-700", true));
      }
      for (const line of contactLines(siteConfig.managedLinksText)) {
        const divider = line.indexOf("|");
        const title = divider < 0 ? "" : line.slice(0, divider).trim();
        const rawUrl = divider < 0 ? "" : line.slice(divider + 1).trim();
        const safeUrl = validateManagedLink(title, rawUrl);
        if (!safeUrl) continue;
        container.appendChild(makeContactCard(title, rawUrl, safeUrl, "bg-violet-700 hover:bg-violet-600", true));
      }
    }

    // Aceita somente URLs de convite HTTPS com host exato e token simples.
    // Consultas, fragmentos, credenciais, portas e hosts parecidos são recusados.
    function validateWhatsAppInvite(value) {
      const raw = String(value ?? "");
      if (!raw || Array.from(raw).some(char => char.charCodeAt(0) <= 32 || char.charCodeAt(0) === 127) || raw.indexOf(String.fromCharCode(92)) !== -1) return null;
      let url;
      try {
        url = new URL(raw);
      } catch {
        return null;
      }
      if (url.protocol !== "https:" || url.hostname !== "chat.whatsapp.com") return null;
      const rawAuthority = raw.split("/")[2];
      if (!rawAuthority || rawAuthority.toLowerCase() !== "chat.whatsapp.com") return null;
      if (url.username || url.password || url.port || url.search || url.hash || raw.includes("?") || raw.includes("#")) return null;
      const pathParts = url.pathname.split("/");
      const hasOneInviteToken = pathParts[0] === "" && (pathParts.length === 2 || (pathParts.length === 3 && pathParts[2] === ""));
      if (!hasOneInviteToken || !/^[A-Za-z0-9_-]{1,128}$/.test(pathParts[1])) return null;
      return url.href;
    }

    // Aceita somente URLs HTTPS canônicas do YouTube para um vídeo de 11 caracteres.
    // Não aceita URLs de busca, canais, playlists, parâmetros adicionais nem hosts parecidos.
    function validateYouTubeVideoUrl(value) {
      const raw = String(value ?? "");
      if (!raw || Array.from(raw).some(char => char.charCodeAt(0) <= 32 || char.charCodeAt(0) === 127) || raw.indexOf(String.fromCharCode(92)) !== -1) return null;
      let url;
      try { url = new URL(raw); } catch { return null; }
      if (url.protocol !== "https:" || url.username || url.password || url.port || url.hash || raw.includes("#")) return null;
      const authority = raw.split("/")[2];
      if (!authority || authority.toLowerCase() !== url.hostname || !["www.youtube.com", "youtube.com", "youtu.be"].includes(url.hostname)) return null;
      if (url.hostname === "youtu.be") {
        if (url.search || !/^\/[A-Za-z0-9_-]{11}\/?$/.test(url.pathname)) return null;
        return `https://youtu.be/${url.pathname.split("/")[1]}`;
      }
      if (url.pathname === "/watch") {
        if (!/^\?v=[A-Za-z0-9_-]{11}$/.test(url.search)) return null;
        return `https://www.youtube.com/watch?v=${url.searchParams.get("v")}`;
      }
      if (/^\/shorts\/[A-Za-z0-9_-]{11}\/?$/.test(url.pathname) && !url.search) {
        return `https://www.youtube.com/shorts/${url.pathname.split("/")[2]}`;
      }
      return null;
    }

    // Confere os mesmos limites e a obrigatoriedade das regras antes de gravar.
    function utf8ByteLength(value) {
      return new TextEncoder().encode(value).length;
    }

    function validateTextValues(fields) {
      for (const field of fields) {
        if (!field.value) return `O campo ${field.label} não pode ficar vazio.`;
        if (utf8ByteLength(field.value) > field.max) {
          return `O campo ${field.label} excede o limite do Firebase (${field.max} bytes).`;
        }
      }
      return "";
    }

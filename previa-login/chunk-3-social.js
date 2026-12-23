    // Links externos permitidos por plataforma: HTTPS, hosts exatos e rotas
    // reconhecidas. Nunca aceite esquemas, hosts parecidos, credenciais ou portas.
    function strictSocialUrl(value, allowedHosts) {
      const raw = String(value ?? "");
      if (!raw || raw.length > 256 || Array.from(raw).some(char => char.charCodeAt(0) <= 32 || char.charCodeAt(0) === 127) || raw.includes("\\")) return null;
      let url;
      try { url = new URL(raw); } catch { return null; }
      const authority = raw.split("/")[2];
      if (url.protocol !== "https:" || url.username || url.password || url.port || !allowedHosts.includes(url.hostname) || !authority || authority.toLowerCase() !== url.hostname) return null;
      return url;
    }

    function validateVideoUrl(platform, value) {
      if (platform === "youtube") return validateYouTubeVideoUrl(value);
      const allowedHosts = platform === "instagram" ? ["instagram.com", "www.instagram.com"] : platform === "facebook" ? ["facebook.com", "www.facebook.com", "fb.watch"] : platform === "tiktok" ? ["tiktok.com", "www.tiktok.com", "vm.tiktok.com", "vt.tiktok.com"] : [];
      const url = strictSocialUrl(value, allowedHosts);
      if (!url || url.hash) return null;
      const path = url.pathname;
      // Ignore share/tracking query strings after validating the destination host and path.
      if (platform === "instagram" && ["instagram.com", "www.instagram.com"].includes(url.hostname) && /^\/(?:p|reel|tv)\/[A-Za-z0-9_-]+\/?$/.test(path)) return `https://www.instagram.com${path.endsWith("/") ? path : path + "/"}`;
      if (platform === "facebook" && url.hostname === "fb.watch" && /^\/[A-Za-z0-9_-]+\/?$/.test(path)) return `https://fb.watch${path}`;
      if (platform === "facebook" && ["facebook.com", "www.facebook.com"].includes(url.hostname)) {
        if (path === "/watch/" || path === "/watch") {
          if (/^\?v=[0-9A-Za-z_-]{1,32}$/.test(url.search)) return `https://www.facebook.com/watch/?v=${url.searchParams.get("v")}`;
        }
        if (/^\/(?:reel|videos)\/[A-Za-z0-9._-]+\/?$/.test(path) || /^\/[A-Za-z0-9._-]+\/videos\/[0-9]+\/?$/.test(path)) return `https://www.facebook.com${path}`;
      }
      if (platform === "tiktok") {
        if (["vm.tiktok.com", "vt.tiktok.com"].includes(url.hostname) && /^\/[A-Za-z0-9]+\/?$/.test(path)) return `https://${url.hostname}${path}`;
        if (["tiktok.com", "www.tiktok.com"].includes(url.hostname) && /^\/@[A-Za-z0-9._-]{1,24}\/video\/[0-9]{5,25}\/?$/.test(path)) return `https://www.tiktok.com${path}`;
      }
      return null;
    }

    function validateGroupUrl(platform, value) {
      if (platform === "whatsapp") return validateWhatsAppInvite(value);
      const url = strictSocialUrl(value, ["t.me"]);
      if (platform !== "telegram" || !url || url.hostname !== "t.me" || url.search || url.hash) return null;
      if (/^\/[A-Za-z0-9_]{5,32}\/?$/.test(url.pathname) || /^\/\+[A-Za-z0-9_-]{8,128}\/?$/.test(url.pathname) || /^\/joinchat\/[A-Za-z0-9_-]{8,128}\/?$/.test(url.pathname)) return url.href;
      return null;
    }

    function storedVideoLink(item) {
      const hasNewFields = Object.prototype.hasOwnProperty.call(item, "videoUrl") || Object.prototype.hasOwnProperty.call(item, "videoPlatform");
      const platform = hasNewFields ? (item.videoPlatform || "") : (item.youtubeVideoUrl ? "youtube" : "");
      const value = hasNewFields ? (item.videoUrl || "") : (item.youtubeVideoUrl || "");
      return { platform, url: value ? validateVideoUrl(platform, value) : "", invalid: Boolean(value) && !validateVideoUrl(platform, value) };
    }

    function storedGroupLink(item) {
      const hasNewFields = Object.prototype.hasOwnProperty.call(item, "groupUrl") || Object.prototype.hasOwnProperty.call(item, "groupPlatform");
      const platform = hasNewFields ? (item.groupPlatform || "") : (item.whatsappGroupLink ? "whatsapp" : "");
      const value = hasNewFields ? (item.groupUrl || "") : (item.whatsappGroupLink || "");
      return { platform, url: value ? validateGroupUrl(platform, value) : "", invalid: Boolean(value) && !validateGroupUrl(platform, value) };
    }

    // One canonical Firestore shape for new posts and edits. Explicit empty
    // legacy aliases ensure removed old links are not restored by older clients.
    function buildSocialLinkFields(groupPlatform, groupValue, videoPlatform, videoValue) {
      const rawGroup = String(groupValue ?? "").trim();
      const rawVideo = String(videoValue ?? "").trim();
      const groupUrl = rawGroup ? validateGroupUrl(groupPlatform, rawGroup) : "";
      const videoUrl = rawVideo ? validateVideoUrl(videoPlatform, rawVideo) : "";
      return {
        groupPlatform: rawGroup ? groupPlatform : "",
        groupUrl,
        videoPlatform: rawVideo ? videoPlatform : "",
        videoUrl,
        whatsappGroupLink: groupPlatform === "whatsapp" ? groupUrl : "",
        youtubeVideoUrl: videoPlatform === "youtube" ? videoUrl : ""
      };
    }

    // Links HTTPS de aplicativos: sem upload, sem esquema executável e sem HTML vindo do dado.
    function validateAppLinkUrl(value) {
      const raw = String(value ?? "").trim();
      if (!raw || raw.length > 2048 || /\s/.test(raw) || raw.includes(String.fromCharCode(92)) || raw.includes(String.fromCharCode(127))) return null;
      let url;
      try { url = new URL(raw); } catch { return null; }
      const authority = raw.split("/")[2] || "";
      if (url.protocol !== "https:" || url.username || url.password || url.port || url.hash || !url.hostname
        || authority.toLowerCase() !== url.hostname.toLowerCase()) return null;
      return url.href;
    }

    function validateAppLinksText(value) {
      const text = String(value || "");
      const lines = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
      if (utf8ByteLength(text) > 12000 || lines.length > 20) return "Use até 20 aplicativos e 12.000 bytes no total.";
      for (const line of lines) {
        const divider = line.indexOf("|");
        const name = divider < 0 ? "" : line.slice(0, divider).trim();
        const rawUrl = divider < 0 ? "" : line.slice(divider + 1).trim();
        if (!name || name.length > 100 || !validateAppLinkUrl(rawUrl)) return "Cada linha deve estar no formato nome do aplicativo | link HTTPS válido.";
      }
      return "";
    }

    function renderApplicationLinks() {
      const list = document.getElementById("app-links-list");
      if (!list) return;
      list.replaceChildren();
      const lines = String(siteConfig.appLinksText || "").split(/\r?\n/).map(line => line.trim()).filter(Boolean).slice(0, 20);
      const apps = [];
      for (const line of lines) {
        const divider = line.indexOf("|");
        const name = divider < 0 ? "" : line.slice(0, divider).trim();
        const url = validateAppLinkUrl(divider < 0 ? "" : line.slice(divider + 1).trim());
        if (name && name.length <= 100 && url) apps.push({ name, url });
      }
      if (!apps.length) {
        const empty = document.createElement("p");
        empty.className = "p-5 rounded-xl bg-white dark:bg-[#111a2e] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300";
        empty.textContent = "Nenhum aplicativo está disponível por link no momento.";
        list.appendChild(empty);
        return;
      }
      for (const app of apps) {
        const card = document.createElement("article");
        card.className = "p-5 rounded-2xl bg-white dark:bg-[#111a2e] border border-slate-200 dark:border-slate-800 shadow-sm";
        const heading = document.createElement("h3");
        heading.className = "text-lg font-bold text-slate-900 dark:text-white mb-3";
        heading.textContent = app.name;
        const link = document.createElement("a");
        link.href = app.url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.className = "inline-flex rounded-xl bg-cyan-700 hover:bg-cyan-600 text-white px-4 py-3 font-bold";
        const isApk = new URL(app.url).pathname.toLowerCase().endsWith(".apk");
        link.textContent = isApk ? "Baixar APK: " + app.name : "Abrir link do aplicativo: " + app.name;
        link.setAttribute("aria-label", (isApk ? "Baixar o APK de " : "Abrir o link do aplicativo ") + app.name + " em nova aba");
        card.append(heading, link);
        list.appendChild(card);
      }
    }


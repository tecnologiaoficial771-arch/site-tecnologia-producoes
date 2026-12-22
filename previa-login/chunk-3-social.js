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


import { defineProvider } from "@nuxt/image/runtime";
import weserv from "@nuxt/image/runtime/providers/weserv";

export default defineProvider({
  getImage(src, options, ctx) {
    const baseURL = ctx.options.runtimeConfig.public.imageBaseUrl;
    // Weserv cannot reach localhost. CMS previews already include /media/.
    if (baseURL === "/media") {
      return {
        url:
          src.startsWith("/") && !src.startsWith("/media/")
            ? baseURL + src
            : src,
      };
    }
    return weserv().getImage(src, { ...options, baseURL }, ctx);
  },
});

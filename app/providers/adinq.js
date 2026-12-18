import { defineProvider } from "@nuxt/image/runtime";
import weserv from "@nuxt/image/runtime/providers/weserv";

export default defineProvider({
  getImage(src, options, ctx) {
    // The Worker supplies its own media origin for each request.
    const baseURL = ctx.options.runtimeConfig.public.imageBaseUrl;
    return weserv().getImage(src, { ...options, baseURL }, ctx);
  },
});

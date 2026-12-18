import { defineProvider } from "@nuxt/image/runtime";
import weserv from "@nuxt/image/runtime/providers/weserv";

export default defineProvider({
  getImage(src, options, ctx) {
    // Workers can supply the R2 URL after the Nuxt build has finished.
    const baseURL = ctx.options.runtimeConfig.public.imageBaseUrl;
    return weserv().getImage(src, { ...options, baseURL }, ctx);
  },
});

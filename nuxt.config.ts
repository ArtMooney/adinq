import tailwindcss from "@tailwindcss/vite";
import { siteOrigin } from "./shared/site.js";

// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: "2025-11-24",

  devtools: { enabled: true },

  css: ["~/assets/css/main.css", "leaflet/dist/leaflet.css"],

  vite: {
    plugins: [tailwindcss()],
  },

  nitro: {
    preset: "cloudflare_module",
    handlers: [
      { middleware: true, handler: "~~/server/handlers/public-config.js" },
      { route: "/media/**", handler: "~~/server/handlers/media.js" },
    ],
    cloudflare: {
      deployConfig: true,
      nodeCompat: true,
    },
    prerender: {
      crawlLinks: false,
      ignore: [],
    },
  },

  runtimeConfig: {
    mailgunApiKey: process.env.NUXT_MAILGUN_API_KEY,
    devMailTo: "",
    cmsMailgunDomain: process.env.NUXT_CMS_MAILGUN_DOMAIN || "mg.framecore.se",
    cmsSessionPassword: "",
    pickerSecret: "",
    pickerTurnstileSecret: "",
    pickerTurnstileSite: "",
    unsubscribeTo: process.env.NUXT_UNSUBSCRIBE_TO,
    userName: process.env.NUXT_USERNAME,
    userPass: process.env.NUXT_USERPASS,

    public: {
      userName: process.env.NUXT_PUBLIC_USERNAME,
      userPass: process.env.NUXT_PUBLIC_USERPASS,
      imageBaseUrl: "/media",
      turnstileSite: "",
    },
  },

  modules: [
    "@nuxtjs/robots",
    "@nuxtjs/sitemap",
    "@nuxt/image",
    "@nuxtjs/leaflet",
    "unplugin-icons/nuxt",
    "@pinia/nuxt",
    "framecore-cms",
  ],

  image: {
    provider: "adinq",
    providers: {
      adinq: {
        provider: "~/providers/adinq.js",
        options: {
          modifiers: {
            format: "webp",
            quality: 65,
          },
        },
      },
    },

    screens: {
      xs: 320,
      sm: 640,
      md: 768,
      lg: 1024,
      xl: 1280,
      "2xl": 1536,
    },
  },

  site: {
    indexable: process.env.WORKERS_CI_BRANCH === "main",
    url: siteOrigin,
  },

  // Nuxt Site Config also reads legacy environment values at request time.
  routeRules: {
    "/**": { site: { url: siteOrigin } },
  },

  sitemap: {
    gzip: true,
  },

  app: {
    keepalive: true,
    head: {
      htmlAttrs: {
        lang: "sv-SE",
      },
      charset: "utf-8",
      viewport: "width=device-width, initial-scale=1",
      link: [
        {
          rel: "icon",
          type: "image/png",
          sizes: "16x16",
          href: "/favicon-16x16.png",
        },
        {
          rel: "icon",
          type: "image/png",
          sizes: "32x32",
          href: "/favicon-32x32.png",
        },
        { rel: "icon", type: "image/x-icon", href: "/favicon.ico" },
        { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
        { rel: "manifest", href: "/site.webmanifest" },
      ],
      // meta: [
      //   {
      //     name: "google-site-verification",
      //     content: "",
      //   },
      // ],
    },
  },
});

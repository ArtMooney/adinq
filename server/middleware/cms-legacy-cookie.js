import { defineEventHandler, deleteCookie, getCookie } from "nuxt/server";

export default defineEventHandler((event) => {
  // The previous CMS persisted administrator credentials in this cookie.
  if (getCookie(event, "loginStore") !== undefined) {
    deleteCookie(event, "loginStore", { path: "/" });
  }
});

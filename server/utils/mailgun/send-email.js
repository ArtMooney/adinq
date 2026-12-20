import { getDevMailTo } from "./email-settings.js";

export async function sendEmail(from, to, subject, message, config, replyTo) {
  const inbox = getDevMailTo(config);
  if (inbox) {
    to = inbox;
    replyTo = inbox;
  }
  const domain = config.mailgunDomain;
  const baseUrl = config.mailgunBaseUrl.replace(/\/+$/, "");
  const url = `${baseUrl}/v3/${encodeURIComponent(domain)}/messages`;

  try {
    return await $fetch(url, {
      method: "POST",
      body: new URLSearchParams({
        from: from,
        to: to,
        subject: subject,
        text: message,
        ...(replyTo ? { "h:Reply-To": replyTo } : {}),
      }),
      headers: {
        Accept: "*/*",
        Authorization: "Basic " + btoa("api:" + config.mailgunApiKey),
      },

      retry: 3,
      retryDelay: 1000,
      retryStatusCodes: [408, 429, 500, 502, 503, 504],
    });
  } catch (error) {
    throw new Error(`Network error: ${error.message}`);
  }
}

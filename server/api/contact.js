import { useDrizzle } from "~~/server/db/client.ts";
import { getEmailSettings } from "../utils/mailgun/email-settings.js";
import { sendEmail } from "../utils/mailgun/send-email.js";
import { messageEmailBody } from "../content/message-email-body.js";
import { messageContact } from "../content/message-contact.js";
import { checkLogin } from "../utils/check-login.js";

export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig();
  const headers = getHeaders(event);

  if (!(await checkLogin(headers, config.userName, config.userPass))) {
    throw createError({
      statusCode: 401,
      statusMessage: "Login failed",
    });
  }

  const formData = await readFormData(event);
  const formDataJson = Object.fromEntries(formData);

  if (Object.keys(formDataJson).length === 0) {
    throw createError({
      statusCode: 400,
      statusMessage: "No form data provided",
    });
  }

  const db = useDrizzle(event.context.cloudflare.env.DB);
  const { from, to } = await getEmailSettings(db, { requireRecipient: true });
  const toOwner = await sendEmail(
    from,
    to,
    "Kontakt via hemsidan",
    await messageEmailBody(formDataJson),
    config.mailgunApiKey,
  );

  if (!toOwner.id) {
    throw createError({
      statusCode: 500,
      statusMessage: "Failed to send email to owner",
    });
  }

  const toContact = await sendEmail(
    to,
    formDataJson.email,
    "Tack för att ni kontaktat ADinQ!",
    await messageContact(),
    config.mailgunApiKey,
  );

  if (!toContact.id) {
    throw createError({
      statusCode: 500,
      statusMessage: "Failed to send email to contact",
    });
  }

  return {
    success: true,
    data: {
      message: "Email sent successfully",
    },
  };
});

import { useDrizzle } from "~~/server/db/client.ts";
import { getEmailSettings } from "../utils/mailgun/email-settings.js";
import { sendEmail } from "../utils/mailgun/send-email.js";
import { messageEmailBody } from "../content/message-email-body.js";
import { messageContact } from "../content/message-contact.js";
import { readMailForm } from "../utils/mailgun/read-mail-form.js";

export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig(event);
  const formDataJson = await readMailForm(event, "contact");

  const db = useDrizzle(event.context.cloudflare.env.DB);
  const { from, to } = await getEmailSettings(db, { requireRecipient: true });
  const toOwner = await sendEmail(
    from,
    to,
    "Kontakt via hemsidan",
    await messageEmailBody(formDataJson),
    config,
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
    config,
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

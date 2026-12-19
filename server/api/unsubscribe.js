import { useDrizzle } from "~~/server/db/client.ts";
import { settings } from "~~/server/db/schema.ts";
import { getEmailSettings } from "../utils/mailgun/email-settings.js";
import { sendEmail } from "../utils/mailgun/send-email.js";
import { readMailForm } from "../utils/mailgun/read-mail-form.js";

export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig(event);
  const formDataJson = await readMailForm(event, "unsubscribe");

  const db = useDrizzle(event.context.cloudflare.env.DB);
  const { from, to } = await getEmailSettings(db, {
    recipient: settings.unsubscribeTo,
    requireRecipient: true,
  });
  const toOwner = await sendEmail(
    from,
    to,
    "Kan ni vara snälla och avregistrera mig från maillistan?",
    JSON.stringify(formDataJson, null, 2),
    config,
  );

  if (!toOwner.id) {
    throw createError({
      statusCode: 500,
      statusMessage: "Failed to send email to owner",
    });
  }

  return {
    success: true,
    data: {
      message: "Email sent successfully",
    },
  };
});

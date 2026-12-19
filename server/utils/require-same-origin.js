export function requireSameOrigin(event, headers = getHeaders(event)) {
  const url = event.context.cloudflare?.request?.url || getRequestURL(event);
  if (
    headers["sec-fetch-site"] === "cross-site" ||
    (headers.origin && headers.origin !== new URL(url).origin)
  ) {
    throw createError({ statusCode: 403 });
  }
}

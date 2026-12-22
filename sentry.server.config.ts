import * as Sentry from "@sentry/nextjs";

const dsn = process.env.SENTRY_DSN?.trim();

if (dsn) {
  Sentry.init({
    dsn,
    enabled: process.env.NODE_ENV === "production" || process.env.SENTRY_ENABLE_DEV === "1",
    environment: process.env.NODE_ENV,
    tracesSampleRate: 0.1,
    beforeSend(event) {
      // Never send cookies, auth headers, tokens or account emails to error tracking.
      if (event.request) {
        delete event.request.cookies;
        if (event.request.headers) {
          for (const key of Object.keys(event.request.headers)) {
            if (/cookie|authorization|apikey|token|secret/i.test(key)) delete event.request.headers[key];
          }
        }
      }
      if (event.user) delete event.user.email;
      return event;
    },
  });
}

# Middleware

Reserved for cross-cutting HTTP middleware (auth checks, error handling) as the API grows.
Today the server in `src/server/app.ts` is a plain `node:http` handler with no middleware stack.

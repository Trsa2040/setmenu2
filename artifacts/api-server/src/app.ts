import express, { type Express } from "express";
import pinoHttp from "pino-http";
import session from "express-session";
import connectPgSimple from "connect-pg-simple";
import router from "./routes";
import { logger } from "./lib/logger";
import { validateEmailVerificationConfiguration } from "./lib/ownerEmailVerification";

const app: Express = express();
app.disable("x-powered-by");
// Replit terminates HTTPS at its proxy before forwarding requests here.
// Trust only that first proxy hop so express-session can set secure cookies
// for production requests without trusting arbitrary client-supplied hops.
app.set("trust proxy", 1);

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);
// The web client calls /api on the same origin, so cross-origin browser access
// is intentionally disabled instead of reflecting arbitrary origins.
app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=(self)");
  next();
});
app.use(express.json({ limit: "256kb" }));
app.use(express.urlencoded({ extended: true, limit: "256kb" }));

const sessionSecret = process.env["SESSION_SECRET"];
if (!sessionSecret) throw new Error("SESSION_SECRET env var is required");

const databaseUrl = process.env["DATABASE_URL"];
if (!databaseUrl) throw new Error("DATABASE_URL env var is required");
// Email verification is part of the registration flow in every running app.
// Validate its sender and public URL at startup so a missing configuration
// cannot surface later as a failed "resend link" request for an owner.
if (process.env.NODE_ENV !== "test") validateEmailVerificationConfiguration();

const PgSession = connectPgSimple(session);

app.use(
  session({
    store: new PgSession({
      conString: databaseUrl,
      tableName: "session",
    }),
    // express-session has its own proxy switch. Set it explicitly so the
    // Secure-cookie check uses Replit's X-Forwarded-Proto value in production.
    proxy: true,
    secret: sessionSecret,
    resave: false,
    saveUninitialized: false,
    cookie: { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 7 * 24 * 60 * 60 * 1000 },
  })
);

app.use("/api", router);

export default app;

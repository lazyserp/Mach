import { Container, getContainer } from "@cloudflare/containers";

export interface Env {
  MACH_BACKEND: DurableObjectNamespace<MachBackendContainer>;
  ASSETS: Fetcher;
  GEMINI_API_KEY: string;
  JWT_SECRET: string;
  CLOUDFLARE_ACCOUNT_ID: string;
  CLOUDFLARE_D1_DATABASE_ID: string;
  CLOUDFLARE_API_TOKEN: string;
  CLOUDFLARE_R2_BUCKET?: string;
  CLOUDFLARE_R2_ACCESS_KEY_ID?: string;
  CLOUDFLARE_R2_SECRET_ACCESS_KEY?: string;
  GEMINI_PLANNER_MODEL?: string;
  GEMINI_LIVE_MODEL?: string;
  GEMINI_DECISION_MODEL?: string;
  GEMINI_EVIDENCE_MODEL?: string;
  RESEND_API_KEY?: string;
  EMAIL_FROM?: string;
  APP_BASE_URL?: string;
}

export class MachBackendContainer extends Container<Env> {
  defaultPort = 8000;
  sleepAfter = "10m";

  constructor(ctx: ConstructorParameters<typeof Container<Env>>[0], env: Env) {
    super(ctx, env);
    this.envVars = {
      GEMINI_API_KEY: env.GEMINI_API_KEY ?? "",
      JWT_SECRET: env.JWT_SECRET ?? "",
      CLOUDFLARE_ACCOUNT_ID: env.CLOUDFLARE_ACCOUNT_ID ?? "",
      CLOUDFLARE_D1_DATABASE_ID: env.CLOUDFLARE_D1_DATABASE_ID ?? "",
      CLOUDFLARE_API_TOKEN: env.CLOUDFLARE_API_TOKEN ?? "",
      ...(env.CLOUDFLARE_R2_BUCKET ? { CLOUDFLARE_R2_BUCKET: env.CLOUDFLARE_R2_BUCKET } : {}),
      ...(env.CLOUDFLARE_R2_ACCESS_KEY_ID
        ? { CLOUDFLARE_R2_ACCESS_KEY_ID: env.CLOUDFLARE_R2_ACCESS_KEY_ID }
        : {}),
      ...(env.CLOUDFLARE_R2_SECRET_ACCESS_KEY
        ? { CLOUDFLARE_R2_SECRET_ACCESS_KEY: env.CLOUDFLARE_R2_SECRET_ACCESS_KEY }
        : {}),
      COOKIE_SECURE: "true",
      ...(env.GEMINI_PLANNER_MODEL ? { GEMINI_PLANNER_MODEL: env.GEMINI_PLANNER_MODEL } : {}),
      ...(env.GEMINI_LIVE_MODEL ? { GEMINI_LIVE_MODEL: env.GEMINI_LIVE_MODEL } : {}),
      ...(env.GEMINI_DECISION_MODEL ? { GEMINI_DECISION_MODEL: env.GEMINI_DECISION_MODEL } : {}),
      ...(env.GEMINI_EVIDENCE_MODEL ? { GEMINI_EVIDENCE_MODEL: env.GEMINI_EVIDENCE_MODEL } : {}),
      ...(env.RESEND_API_KEY ? { RESEND_API_KEY: env.RESEND_API_KEY } : {}),
      ...(env.EMAIL_FROM ? { EMAIL_FROM: env.EMAIL_FROM } : {}),
      ...(env.APP_BASE_URL ? { APP_BASE_URL: env.APP_BASE_URL } : {}),
    };
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (
      url.pathname.startsWith("/api/") ||
      url.pathname.startsWith("/ws/") ||
      url.pathname === "/health"
    ) {
      const container = getContainer(env.MACH_BACKEND, "mach-primary");
      return container.fetch(request);
    }

    return env.ASSETS.fetch(request);
  },
};

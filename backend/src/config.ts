import { randomBytes } from 'node:crypto';

const env = process.env;

export const config = {
  port: Number(env.PORT ?? 4000),
  host: env.HOST ?? '0.0.0.0',
  /** Öffentliche Basis-URL, unter der Uploads ausgeliefert werden */
  publicUrl: (env.PUBLIC_URL ?? `http://localhost:${env.PORT ?? 4000}`).replace(/\/$/, ''),
  dbPath: env.DB_PATH ?? 'data/bringmove.db',
  uploadDir: env.UPLOAD_DIR ?? 'data/uploads',
  jwtSecret: env.JWT_SECRET ?? (env.NODE_ENV === 'production' ? '' : 'dev-secret-' + randomBytes(8).toString('hex')),
  tokenTtlDays: Number(env.TOKEN_TTL_DAYS ?? 30),
  /** Entwicklungsmodus: SMS landen im Outbox-Log, Prüfungen können automatisch bestätigt werden */
  dev: env.NODE_ENV !== 'production',
  autoApproveIdentity: env.AUTO_APPROVE_IDENTITY === 'true',
  autoApproveDrivers: env.AUTO_APPROVE_DRIVERS === 'true',
  adminKey: env.ADMIN_KEY ?? '',
  twilio: {
    sid: env.TWILIO_ACCOUNT_SID ?? '',
    token: env.TWILIO_AUTH_TOKEN ?? '',
    from: env.TWILIO_FROM ?? '',
  },
  /** Optionaler Expo-Access-Token für den Push-Versand */
  expoAccessToken: env.EXPO_ACCESS_TOKEN ?? '',
  pushEnabled: env.PUSH_ENABLED !== 'false',
  /** Optional: Ordner der gebauten Website (z. B. ../website/dist). Leer = API liefert keine Website aus. */
  websiteDir: env.WEBSITE_DIR ?? '',
};

if (!config.jwtSecret) throw new Error('JWT_SECRET muss in Produktion gesetzt sein');

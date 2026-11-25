import { createRemoteJWKSet, jwtVerify } from 'jose';

let jwksClient: ReturnType<typeof createRemoteJWKSet> | null = null;

function getJwks() {
  const jwksUrl = process.env.NEON_AUTH_JWKS_URL;
  if (!jwksUrl) {
    throw new Error('NEON_AUTH_JWKS_URL is not configured.');
  }
  if (!jwksClient) {
    jwksClient = createRemoteJWKSet(new URL(jwksUrl));
  }
  return jwksClient;
}

export interface VerifiedNeonUser {
  uid: string;
  email: string | null;
  name: string | null;
  isAdmin: boolean;
}

export async function verifyNeonAuthToken(token: string): Promise<VerifiedNeonUser> {
  const baseUrl = process.env.NEON_AUTH_BASE_URL;
  const expectedOrigin = baseUrl ? new URL(baseUrl).origin : undefined;

  const { payload } = await jwtVerify(token, getJwks(), {
    ...(expectedOrigin ? { issuer: expectedOrigin, audience: expectedOrigin } : {}),
  });

  const uid = typeof payload.sub === 'string' ? payload.sub : '';
  if (!uid) {
    throw new Error('Token missing subject claim.');
  }

  const email = typeof payload.email === 'string' ? payload.email : null;
  const name = typeof payload.name === 'string' ? payload.name : null;
  const isAdmin = typeof payload.role === 'string' && payload.role.toLowerCase() === 'admin';

  return { uid, email, name, isAdmin };
}

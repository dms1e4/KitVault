const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

export type EndpointEnv = 'development' | 'test' | 'production';

export function isLoopbackHostname(hostname: string): boolean {
  return LOOPBACK_HOSTS.has(hostname.toLowerCase());
}

/**
 * Normalizza una base URL di integrazione esterna.
 * In produzione è ammesso solo HTTPS; HTTP è consentito solo in ambiente di test
 * e solo verso loopback (mock locali), mai verso host di rete.
 */
export function normalizeExternalBaseUrl(rawUrl: string, env: EndpointEnv, name: string): string {
  const trimmed = typeof rawUrl === 'string' ? rawUrl.trim() : '';
  if (!trimmed) throw new Error(`${name} non configurato`);
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(`${name} non è un URL valido`);
  }
  if (parsed.username || parsed.password) {
    throw new Error(`${name} non deve contenere credenziali`);
  }
  if (parsed.search || parsed.hash) {
    throw new Error(`${name} non deve contenere query o frammenti`);
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error(`${name} deve usare https://`);
  }
  if (parsed.protocol === 'http:') {
    if (env !== 'test' || !isLoopbackHostname(parsed.hostname)) {
      throw new Error(`${name} deve usare https:// (http:// consentito solo nei test su loopback)`);
    }
  }
  if (!parsed.hostname) throw new Error(`${name} non contiene un host valido`);
  return parsed.href.replace(/\/+$/, '');
}

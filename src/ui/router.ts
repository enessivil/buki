import { isValidBouquetId } from '../shared/validation';

export type AppRoute =
  | { kind: 'workshop' }
  | { kind: 'bouquet-id'; id: string }
  | { kind: 'bouquet-hash'; token: string };

export function parseCurrentRoute(
  pathname = window.location.pathname,
  hash = window.location.hash,
): AppRoute {
  const hashMatch = /^#b=([A-Za-z0-9._-]+)$/.exec(hash.trim());
  if (hashMatch && hashMatch[1]) {
    return { kind: 'bouquet-hash', token: hashMatch[1] };
  }

  const pathMatch = /^\/b\/([A-Za-z0-9_-]+)\/?$/.exec(pathname.trim());
  if (pathMatch && pathMatch[1] && isValidBouquetId(pathMatch[1])) {
    return { kind: 'bouquet-id', id: pathMatch[1] };
  }

  return { kind: 'workshop' };
}

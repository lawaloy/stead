// Connection-URL helpers for tools that hand a Prisma DATABASE_URL to libpq
// clients (psql, pg_dump, pg_restore). Prisma URLs follow libpq's format but
// add Prisma-only parameters, and libpq rejects unknown URI query parameters
// ("invalid URI query parameter"). Only those parameters are removed or
// translated; every libpq option (sslmode, sslcert, sslkey, sslrootcert,
// sslcrl, sslpassword, connect_timeout, ...) is kept byte for byte, so TLS
// settings are never dropped. Parameters are edited in the raw query string,
// because re-serializing it through URLSearchParams would turn %20 into "+",
// which libpq does not decode as a space.
//
// Prisma-only parameters, from Prisma's PostgreSQL connector docs and the
// Prisma engine URL parser (quaint): schema, connection_limit, pool_timeout,
// pgbouncer, socket_timeout, statement_cache_size, sslaccept, sslidentity,
// max_connection_lifetime, max_idle_connection_lifetime.

const PRISMA_ONLY_PARAMETERS = new Set([
  'schema',
  'connection_limit',
  'pool_timeout',
  'pgbouncer',
  'socket_timeout',
  'statement_cache_size',
  'sslaccept',
  'sslidentity',
  'max_connection_lifetime',
  'max_idle_connection_lifetime',
]);

// libpq sslmode values weaker than verify-full.
const WEAKER_THAN_VERIFY_FULL = new Set([
  'allow',
  'prefer',
  'require',
  'verify-ca',
]);

const decode = (value) => {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
};

function splitUrl(raw) {
  new URL(raw); // Validate.
  // libpq connection URIs have no fragment; refuse rather than guess.
  if (raw.includes('#'))
    throw new Error('Postgres connection URLs must not contain "#".');
  const queryStart = raw.indexOf('?');
  if (queryStart === -1) return { base: raw, query: null };
  return { base: raw.slice(0, queryStart), query: raw.slice(queryStart + 1) };
}

function parseParameter(part) {
  const equals = part.indexOf('=');
  const rawName = equals === -1 ? part : part.slice(0, equals);
  return {
    part,
    name: decode(rawName),
    value: equals === -1 ? null : decode(part.slice(equals + 1)),
  };
}

const joinUrl = (base, parameters) =>
  parameters.length
    ? `${base}?${parameters.map((p) => p.part).join('&')}`
    : base;

/**
 * Splits a Prisma Postgres URL into the Prisma schema name and a URL that
 * libpq clients accept.
 */
export function libpqConnectionUrl(raw) {
  const { base, query } = splitUrl(raw);
  const parameters =
    query === null || query === '' ? [] : query.split('&').map(parseParameter);
  let schema = 'public';
  let strictCertificateCheck = false;
  const kept = [];
  for (const parameter of parameters) {
    if (parameter.name === 'schema') schema = parameter.value || 'public';
    if (parameter.name === 'sslaccept')
      // Prisma treats any value other than accept_invalid_certs as strict.
      strictCertificateCheck = parameter.value !== 'accept_invalid_certs';
    if (!PRISMA_ONLY_PARAMETERS.has(parameter.name)) kept.push(parameter);
  }

  // Prisma's sslaccept=strict verifies the server certificate, including its
  // host name. libpq only does both with sslmode=verify-full, so upgrade
  // weaker modes. An explicit sslmode=disable is left alone.
  if (strictCertificateCheck) {
    const sslmodes = kept.filter((parameter) => parameter.name === 'sslmode');
    if (sslmodes.length === 0) {
      kept.push(parseParameter('sslmode=verify-full'));
    } else if (
      sslmodes.every((parameter) =>
        WEAKER_THAN_VERIFY_FULL.has(parameter.value),
      )
    ) {
      for (const parameter of sslmodes) parameter.part = 'sslmode=verify-full';
    }
  }
  return { url: joinUrl(base, kept), schema };
}

/** The same connection URL, byte for byte, with another database name. */
export function withDatabase(raw, database) {
  const { base, query } = splitUrl(raw);
  const url = new URL(base);
  url.pathname = `/${encodeURIComponent(database)}`;
  // Serializing a URL without a query cannot change the query.
  return query === null ? url.href : `${url.href}?${query}`;
}

/** A Prisma URL for another database, with ?schema= kept or added. */
export function prismaConnectionUrl(raw, database, schema) {
  const { base, query } = splitUrl(withDatabase(raw, database));
  const parameters =
    query === null || query === '' ? [] : query.split('&').map(parseParameter);
  if (!parameters.some((parameter) => parameter.name === 'schema'))
    parameters.push(parseParameter(`schema=${encodeURIComponent(schema)}`));
  return joinUrl(base, parameters);
}

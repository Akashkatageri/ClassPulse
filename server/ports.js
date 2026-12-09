/**
 * Share the backend port policy between production and Vite.
 * The default stays predictable while an occupied local port can be overridden.
 */
export function backendPort(value = process.env.PORT ?? 3000) {
  const port = Number(value);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT must be a valid TCP port');
  return port;
}

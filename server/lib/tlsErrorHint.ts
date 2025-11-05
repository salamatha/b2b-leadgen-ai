export function tlsErrorMessage(e: any) {
  const msg = String(e?.message || e || "");
  if (/self-signed certificate/i.test(msg)) {
    return "Database TLS error. Provide PG_SSL_CA (path to your root CA PEM) or set PG_SSL_INSECURE=1 for dev.";
  }
  return msg || "Unexpected error";
}

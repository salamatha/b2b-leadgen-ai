Put your corporate or proxy root CA PEM file here (e.g., corp-root-ca.pem).

Recommended usage:
- Save the file: server/certs/corp-root-ca.pem
- Set env: PG_SSL_CA=server/certs/corp-root-ca.pem
- Keep SSL verification ON (rejectUnauthorized: true)

Dev-only escape hatch (not for production):
- Set PG_SSL_INSECURE=1 to bypass verification temporarily.

Put your corporate or proxy root CA PEM file here (e.g., corp-root-ca.pem).

Recommended usage:
- Save the file: server/certs/corp-root-ca.pem
- Set env: PG_SSL_CA=server/certs/corp-root-ca.pem
- Keep SSL verification ON (rejectUnauthorized: true)

Dev-only escape hatch (not for production):
- Set PG_SSL_INSECURE=1 to bypass verification temporarily.


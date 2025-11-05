# Environment Configuration

## Required Environment Variables

### OpenAI Configuration
```bash
OPENAI_API_KEY=your_openai_key
OPENAI_MODEL=gpt-5
```

### LinkedIn API Configuration (optional)
```bash
LINKEDIN_API_ENABLED=1
LINKEDIN_API_BASE=https://api.linkedin.com/rest
LINKEDIN_API_VERSION=202507
LINKEDIN_ACCESS_TOKEN=your_linkedin_access_token
```

### Database Configuration
```bash
DATABASE_URL=postgresql://username:password@host:port/database?sslmode=require
```

### SSL Configuration (for development)
```bash
PG_SSL_INSECURE=1
PG_SSL_CA=/path/to/your/ca-cert.pem
NODE_EXTRA_CA_CERTS=/path/to/your/ca-cert.pem
```

## Setup Instructions

1. Copy this configuration to your `server/.env` file
2. Replace placeholder values with your actual credentials
3. Set `LINKEDIN_API_ENABLED=1` only if you have LinkedIn API access
4. For development, use `PG_SSL_INSECURE=1` to bypass SSL verification

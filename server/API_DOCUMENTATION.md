# B2B Lead Generation AI - API Documentation

## Overview

This API provides dynamic facet resolution for LinkedIn searches, eliminating hardcoded values and implementing a three-tier resolution strategy: Database → Playwright Scraping → Fallback Codes.

## Base URL

```
http://localhost:4000
```

## Authentication

Currently no authentication required for development.

## Error Handling

All endpoints return consistent error responses:

```json
{
  "ok": false,
  "error": "Error message",
  "timestamp": "2024-01-01T00:00:00.000Z",
  "detail": "Additional error details (development only)",
  "code": "ERROR_CODE"
}
```

## Endpoints

### 1. Assistant Turn

**POST** `/api/assistant/turn`

Generate a LinkedIn search plan and build URL from user input.

**Request Body:**
```json
{
  "query": "Find IT companies in Dubai",
  "threadId": "optional-thread-id",
  "build": 1
}
```

**Response:**
```json
{
  "ok": true,
  "plan": {
    "text": "Plan → Companies. Find companies in IT Services & Consulting in Dubai...",
    "facets": {
      "root": "companies",
      "industryName": "IT Services & Consulting",
      "locations": ["Dubai"]
    }
  },
  "url": "https://www.linkedin.com/search/results/companies/?origin=FACETED_SEARCH&industryCompanyVertical=%5B%2296%22%5D&f_G=%5B%22104305776%22%5D",
  "message": "Built URL.",
  "facets": {
    "applied": {
      "industries": ["96"],
      "locations": ["104305776"]
    },
    "skipped": []
  },
  "suggestions": []
}
```

**GET** `/api/assistant/turn?query=Find IT companies in Dubai&build=1`

Same functionality via GET request.

### 2. Assistant Confirm

**POST** `/api/assistant/confirm`

Confirm and refine a search plan.

**Request Body:**
```json
{
  "plan": { /* plan object */ },
  "confirmations": ["Add more locations", "Include startups"]
}
```

**Response:**
```json
{
  "ok": true,
  "plan": { /* updated plan */ },
  "url": "https://www.linkedin.com/search/results/companies/...",
  "message": "Plan confirmed and URL built."
}
```

### 3. Learn from URL

**POST** `/api/learn-from-url`

Extract facet codes from a LinkedIn URL and learn them.

**Request Body:**
```json
{
  "url": "https://www.linkedin.com/search/results/companies/?industryCompanyVertical=%5B%2296%22%5D&f_G=%5B%22104305776%22%5D"
}
```

**Response:**
```json
{
  "ok": true,
  "learned": {
    "industries": [{"code": "96", "name": "IT Services & Consulting"}],
    "locations": [{"code": "104305776", "name": "Dubai"}]
  },
  "message": "Successfully learned facet codes from URL."
}
```

### 4. Health Check

**GET** `/health/db`

Check database connectivity.

**Response:**
```json
{
  "ok": true,
  "database": {
    "status": "connected",
    "responseTime": "45ms"
  },
  "timestamp": "2024-01-01T00:00:00.000Z"
}
```

### 5. Performance Metrics

**GET** `/api/performance/metrics`

Get performance metrics and statistics.

**Response:**
```json
{
  "ok": true,
  "timestamp": "2024-01-01T00:00:00.000Z",
  "metrics": {
    "resolveIndustryCodes": {
      "count": 150,
      "avg": 125.5,
      "min": 45,
      "max": 3000
    }
  },
  "summary": {
    "totalOperations": 5,
    "averageResponseTime": 200.3
  }
}
```

**POST** `/api/performance/reset`

Reset performance metrics.

**Response:**
```json
{
  "ok": true,
  "message": "Performance metrics reset successfully",
  "timestamp": "2024-01-01T00:00:00.000Z"
}
```

### 6. System Health

**GET** `/api/health/system`

Get comprehensive system health information.

**Response:**
```json
{
  "ok": true,
  "timestamp": "2024-01-01T00:00:00.000Z",
  "health": {
    "status": "healthy",
    "uptime": "3600s",
    "memory": {
      "rss": "128MB",
      "heapTotal": "64MB",
      "heapUsed": "32MB",
      "external": "8MB"
    },
    "database": {
      "status": "connected"
    },
    "responseTime": "12ms",
    "nodeVersion": "v18.17.0",
    "platform": "win32",
    "arch": "x64"
  }
}
```

### 7. Facets API

**GET** `/api/facets`

Get available facet definitions.

**Response:**
```json
{
  "ok": true,
  "facets": {
    "industries": [
      {"code": "96", "name": "IT Services & Consulting"},
      {"code": "4", "name": "Computer Software"}
    ],
    "locations": [
      {"code": "104305776", "name": "Dubai"},
      {"code": "103644278", "name": "United States"}
    ]
  }
}
```

**POST** `/api/facets`

Create or update facet definitions.

**Request Body:**
```json
{
  "category": "industry",
  "code": "97",
  "name": "New Industry",
  "aliases": ["new industry", "emerging sector"]
}
```

### 8. Debug Endpoints

**GET** `/api/debug/diag`

Get system diagnostics.

**GET** `/api/debug/openai`

Test OpenAI API connectivity.

## Dynamic Facet Resolution

The system uses a three-tier approach for resolving facet codes:

### 1. Database Lookup
- Fastest method
- Uses cached facet codes from previous scrapes
- Searches by name, aliases, and fuzzy matching

### 2. Playwright Scraping
- Automatic discovery via browser automation
- Enhanced anti-bot measures
- Caches discovered codes for future use

### 3. Fallback Codes
- Curated industry, geo, and company size codes
- Comprehensive coverage of common values
- Ensures system never fails completely

## Caching

The system implements multi-level caching:

- **In-memory cache**: Fast access for recent requests
- **Database cache**: Persistent storage of discovered codes
- **Route cache**: Cached API responses
- **Method cache**: Cached function results

## Performance Monitoring

Built-in performance monitoring tracks:

- Response times for all operations
- Cache hit/miss rates
- Memory usage
- Database connection status
- System uptime

## Error Codes

| Code | Description |
|------|-------------|
| `DATABASE_ERROR` | Database connection or query failed |
| `VALIDATION_ERROR` | Invalid request data |
| `AUTHENTICATION_ERROR` | Authentication failed |
| `AUTHORIZATION_ERROR` | Insufficient permissions |
| `NOT_FOUND_ERROR` | Resource not found |
| `RATE_LIMIT_ERROR` | Too many requests |
| `EXTERNAL_SERVICE_ERROR` | External service failure |

## Rate Limiting

Currently no rate limiting implemented for development.

## Examples

### Basic Company Search
```bash
curl -X POST http://localhost:4000/api/assistant/turn \
  -H "Content-Type: application/json" \
  -d '{"query": "Find software companies in London", "build": 1}'
```

### Learn from LinkedIn URL
```bash
curl -X POST http://localhost:4000/api/learn-from-url \
  -H "Content-Type: application/json" \
  -d '{"url": "https://www.linkedin.com/search/results/companies/?industryCompanyVertical=%5B%224%22%5D&f_G=%5B%2210165590%22%5D"}'
```

### Check System Health
```bash
curl http://localhost:4000/api/health/system
```

## Configuration

Environment variables:

- `DATABASE_URL`: PostgreSQL connection string
- `OPENAI_API_KEY`: OpenAI API key
- `OPENAI_MODEL`: OpenAI model (default: gpt-5)
- `LOG_LEVEL`: Logging level (error, warn, info, debug)
- `NODE_ENV`: Environment (development, production)

## Support

For issues or questions, check the system health endpoint and performance metrics for debugging information.

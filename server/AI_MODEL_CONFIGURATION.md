# AI Model Configuration Guide

## Overview
The system uses different AI models for different purposes to optimize performance and cost:

- **URL Generation**: Fast, cost-effective model for building LinkedIn URLs
- **Planner/Facet Extraction**: Advanced reasoning model for understanding user intent

## Environment Variables

### Required Variables
```bash
# OpenAI API Key (required for all AI functionality)
OPENAI_API_KEY=your_openai_api_key_here

# AI Model Configuration
OPENAI_MODEL_URL=gpt-4o-mini      # For URL generation (fast, cost-effective)
OPENAI_MODEL_PLANNER=gpt-5        # For planner/facet extraction (advanced reasoning)
```

### Optional Variables
```bash
# Legacy variable (used as fallback)
OPENAI_MODEL=gpt-4o-mini          # Fallback model if specific models not set
```

## Model Usage

### URL Generation (`OPENAI_MODEL_URL`)
- **Default**: `gpt-4o-mini`
- **Purpose**: Building LinkedIn search URLs
- **Files**: `server/lib/canonicalUrlRouter.ts`
- **Why**: Fast, cost-effective, reliable for URL construction

### Planner/Facet Extraction (`OPENAI_MODEL_PLANNER`)
- **Default**: `gpt-5`
- **Purpose**: Understanding user intent, extracting facets, planning searches
- **Files**: 
  - `server/chat/linkedinPlanner.ts`
  - `server/lib/aiPoweredIntelligence.ts`
  - `server/openai/facetNormalizer.ts`
  - `server/openai/chatPlanner.ts`
- **Why**: Advanced reasoning for complex user intent understanding

## Configuration Examples

### Development Setup
```bash
# Use GPT-4o-mini for both (cost-effective)
OPENAI_MODEL_URL=gpt-4o-mini
OPENAI_MODEL_PLANNER=gpt-4o-mini
```

### Production Setup
```bash
# Use GPT-5 for advanced reasoning, GPT-4o-mini for URLs
OPENAI_MODEL_URL=gpt-4o-mini
OPENAI_MODEL_PLANNER=gpt-5
```

### High-Performance Setup
```bash
# Use GPT-5 for both (maximum intelligence)
OPENAI_MODEL_URL=gpt-5
OPENAI_MODEL_PLANNER=gpt-5
```

## Model Fallbacks

If the specified model is not available, the system will:
1. Try the specified model first
2. Fall back to `OPENAI_MODEL` if available
3. Fall back to hardcoded defaults:
   - URL Generation: `gpt-4o-mini`
   - Planner/Facet Extraction: `gpt-5`

## Testing Configuration

To test your model configuration:

```bash
# Test URL generation
npx ts-node --esm test-canonical-url-router.js

# Test planner/facet extraction
npx ts-node --esm test-model-usage.js
```

## Troubleshooting

### Common Issues

1. **"Empty response from GPT-5"**
   - GPT-5 might not be available in your OpenAI account
   - Solution: Use `OPENAI_MODEL_PLANNER=gpt-4o-mini`

2. **"Model not found"**
   - Check if the model name is correct
   - Verify your OpenAI API key has access to the model

3. **High costs**
   - Use `gpt-4o-mini` for both models in development
   - Monitor usage in OpenAI dashboard

### Model Availability

- **gpt-4o-mini**: Available to most OpenAI users
- **gpt-5**: May require special access or higher tier
- **gpt-4o**: Available to most users with API access

## Best Practices

1. **Development**: Use `gpt-4o-mini` for both models
2. **Production**: Use `gpt-5` for planner, `gpt-4o-mini` for URLs
3. **Monitoring**: Track usage and costs in OpenAI dashboard
4. **Fallbacks**: Always have fallback models configured
5. **Testing**: Test with different model combinations

## File Locations

### Configuration Files
- `server/.env` - Environment variables
- `server/env.ts` - Environment loading

### Model Usage Files
- `server/lib/canonicalUrlRouter.ts` - URL generation
- `server/chat/linkedinPlanner.ts` - Main planner
- `server/lib/aiPoweredIntelligence.ts` - AI intelligence functions
- `server/openai/facetNormalizer.ts` - Facet extraction
- `server/openai/chatPlanner.ts` - Chat planning

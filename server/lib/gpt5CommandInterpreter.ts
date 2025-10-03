// GPT-5 powered command interpreter
import { OpenAI } from 'openai';

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

export interface CommandIntent {
  action: 'add' | 'remove' | 'set' | 'modify' | 'none';
  facet: 'location' | 'industry' | 'size' | 'company' | 'title' | 'keyword' | 'unknown';
  values: string[];
  confidence: number;
}

export async function interpretCommandWithGPT5(
  command: string, 
  currentFacets: any,
  conversationHistory?: string
): Promise<CommandIntent> {
  
  const contextPrompt = `
You are a LinkedIn search assistant. Analyze the user's command and determine their intent.

CURRENT SEARCH STATE:
${JSON.stringify(currentFacets, null, 2)}

CONVERSATION HISTORY:
${conversationHistory || 'No previous conversation'}

USER COMMAND: "${command}"

COMMAND ANALYSIS:
Determine the user's intent by analyzing:
1. What action do they want? (add, remove, set, modify, or none)
2. What facet are they targeting? (location, industry, size, company, title, keyword, or unknown)
3. What specific values are they mentioning?
4. How confident are you in this interpretation? (0.0 to 1.0)

EXAMPLES:
- "Add India in location" → action: add, facet: location, values: ["India"], confidence: 0.95
- "Remove Australia from locations" → action: remove, facet: location, values: ["Australia"], confidence: 0.95
- "Only IT Services industry" → action: set, facet: industry, values: ["IT Services"], confidence: 0.9
- "Change size to 100-200" → action: set, facet: size, values: ["100-200"], confidence: 0.9
- "Include Microsoft as company" → action: add, facet: company, values: ["Microsoft"], confidence: 0.95
- "Add CTO title" → action: add, facet: title, values: ["CTO"], confidence: 0.9
- "Just tell me about the search" → action: none, facet: unknown, values: [], confidence: 0.8

Return ONLY a JSON object with this exact structure:
{
  "action": "add|remove|set|modify|none",
  "facet": "location|industry|size|company|title|keyword|unknown", 
  "values": ["value1", "value2"],
  "confidence": 0.95
}`;

  try {
      const response = await openai.chat.completions.create({
        model: process.env.OPENAI_MODEL || 'gpt-5',
        messages: [
          {
            role: 'system',
            content: 'You are an expert at interpreting user commands for LinkedIn search modification. Always respond with valid JSON only.'
          },
          {
            role: 'user', 
            content: contextPrompt
          }
        ],
        max_completion_tokens: 300
      });

    const content = response.choices[0]?.message?.content?.trim();
    if (!content) {
      throw new Error('Empty response from GPT-5');
    }

    // Parse JSON response
    const intent = JSON.parse(content) as CommandIntent;
    
    console.log('🤖 GPT-5 Command Interpretation:', {
      command,
      intent,
      confidence: intent.confidence
    });

    return intent;

  } catch (error) {
    console.error('❌ GPT-5 command interpretation failed:', error);
    
    // Fallback to simple pattern matching
    return fallbackCommandInterpretation(command);
  }
}

function fallbackCommandInterpretation(command: string): CommandIntent {
  const lower = command.toLowerCase();
  
  // Simple fallback patterns
  if (lower.includes('add') && lower.includes('location')) {
    const match = command.match(/add\s+([^,]+)/i);
    return {
      action: 'add',
      facet: 'location', 
      values: match ? [match[1].trim()] : [],
      confidence: 0.7
    };
  }
  
  if (lower.includes('remove') && lower.includes('location')) {
    const match = command.match(/remove\s+([^,]+)/i);
    return {
      action: 'remove',
      facet: 'location',
      values: match ? [match[1].trim()] : [],
      confidence: 0.7
    };
  }
  
  return {
    action: 'none',
    facet: 'unknown',
    values: [],
    confidence: 0.3
  };
}

export async function applyGPT5CommandIntent(
  intent: CommandIntent, 
  currentFacets: any
): Promise<any> {
  
  console.log('🔧 Applying GPT-5 Command Intent:', {
    action: intent.action,
    facet: intent.facet,
    values: intent.values,
    confidence: intent.confidence
  });

  const updatedFacets = { ...currentFacets };

  if (intent.confidence < 0.5) {
    console.log('⚠️ Low confidence command, skipping application');
    return updatedFacets;
  }

  switch (intent.facet) {
    case 'location':
      if (intent.action === 'add') {
        const existing = updatedFacets.companyHqGeoNames || [];
        updatedFacets.companyHqGeoNames = [...new Set([...existing, ...intent.values])];
      } else if (intent.action === 'remove') {
        const existing = updatedFacets.companyHqGeoNames || [];
        updatedFacets.companyHqGeoNames = existing.filter((loc: string) => 
          !intent.values.some(val => loc.toLowerCase().includes(val.toLowerCase()))
        );
      } else if (intent.action === 'set') {
        updatedFacets.companyHqGeoNames = intent.values;
      }
      break;

    case 'industry':
      if (intent.action === 'set') {
        updatedFacets.industryName = intent.values[0];
      } else if (intent.action === 'add') {
        // For industry, we typically replace rather than add multiple
        updatedFacets.industryName = intent.values[0];
      }
      break;

    case 'size':
      if (intent.action === 'set') {
        // Convert size text to bucket (this could also use GPT-5)
        updatedFacets.companySizeBucket = await convertSizeToBucket(intent.values[0]);
      }
      break;

    case 'company':
      if (intent.action === 'add') {
        const existing = updatedFacets.companyNamesHint || [];
        updatedFacets.companyNamesHint = [...new Set([...existing, ...intent.values])];
      } else if (intent.action === 'remove') {
        const existing = updatedFacets.companyNamesHint || [];
        updatedFacets.companyNamesHint = existing.filter((comp: string) => 
          !intent.values.some(val => comp.toLowerCase().includes(val.toLowerCase()))
        );
      } else if (intent.action === 'set') {
        updatedFacets.companyNamesHint = intent.values;
      }
      break;

    case 'title':
      if (intent.action === 'add') {
        const existing = updatedFacets.peopleTitles || [];
        updatedFacets.peopleTitles = [...new Set([...existing, ...intent.values])];
      } else if (intent.action === 'remove') {
        const existing = updatedFacets.peopleTitles || [];
        updatedFacets.peopleTitles = existing.filter((title: string) => 
          !intent.values.some(val => title.toLowerCase().includes(val.toLowerCase()))
        );
      } else if (intent.action === 'set') {
        updatedFacets.peopleTitles = intent.values;
      }
      break;

    case 'keyword':
      if (intent.action === 'add') {
        const existing = updatedFacets.keywords || [];
        updatedFacets.keywords = [...new Set([...existing, ...intent.values])];
      } else if (intent.action === 'remove') {
        const existing = updatedFacets.keywords || [];
        updatedFacets.keywords = existing.filter((keyword: string) => 
          !intent.values.some(val => keyword.toLowerCase().includes(val.toLowerCase()))
        );
      } else if (intent.action === 'set') {
        updatedFacets.keywords = intent.values;
      }
      break;
  }

  console.log('🔧 Updated Facets:', {
    before: currentFacets,
    after: updatedFacets
  });

  return updatedFacets;
}

async function convertSizeToBucket(sizeText: string): Promise<string | undefined> {
  // This could also use GPT-5 for intelligent size parsing
  const lower = sizeText.toLowerCase();
  
  if (lower.includes('1-10') || lower.includes('1 to 10')) return 'A';
  if (lower.includes('11-50') || lower.includes('11 to 50')) return 'B';
  if (lower.includes('51-200') || lower.includes('51 to 200') || lower.includes('100-200')) return 'D';
  if (lower.includes('201-500') || lower.includes('201 to 500')) return 'E';
  if (lower.includes('501-1000') || lower.includes('501 to 1000')) return 'F';
  if (lower.includes('1001-5000') || lower.includes('1001 to 5000')) return 'G';
  if (lower.includes('5001+') || lower.includes('5001 and above')) return 'H';
  
  return undefined;
}

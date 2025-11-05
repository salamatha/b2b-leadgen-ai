export function sanitizePlaceholders(url: string): string {
  try {
    console.log("sanitizePlaceholders input:", url);
    const u = new URL(url);
    const params: string[] = [];
    
    for (const [k, v0] of u.searchParams.entries()) {
      let v = v0;
      console.log(`Processing param ${k}: ${v}`);
      try { v = decodeURIComponent(v); } catch {}

      // placeholders: %3CNAME%3E -> <NAME>
      v = v.replace(/%3C([A-Z0-9_]+)%3E/gi, "<$1>");
      // unwrap quoted placeholders: "<NAME>" -> <NAME> (array JSON will add quotes)
      v = v.replace(/"(<[A-Z0-9_]+>)"/g, "$1");
      // normalize arrays
      if (/^\s*\[.*\]\s*$/.test(v)) v = v.replace(/\s+/g,"");

      // origin must be scalar, not array
      if (k === "origin") {
        const m = v.match(/^\[?"?([^"\]]+)"?\]?$/);
        const val = m ? m[1] : v;
        v = (val === "GLOBAL_SEARCH_HEADER") ? "GLOBAL_SEARCH_HEADER" : "FACETED_SEARCH";
      }

      // array with naked placeholder: [<X>] -> ["<X>"]
      v = v.replace(/\[\s*<([A-Z0-9_]+)>\s*\]/g, '["<$1>"]');

      console.log(`After processing ${k}: ${v}`);
      
      // URL-encode all parameters except when they already contain placeholders
      if (k === 'keywords') {
        params.push(`${k}=${encodeURIComponent(v)}`);
      } else if (v.includes('<') && v.includes('>')) {
        // Contains placeholders - don't double-encode
        params.push(`${k}=${v}`);
      } else {
        // Safe to URL-encode (LinkedIn expects encoded arrays)
        params.push(`${k}=${encodeURIComponent(v)}`);
      }
    }
    
    const result = u.origin + u.pathname + (params.length ? '?' + params.join('&') : '');
    console.log("sanitizePlaceholders output:", result);
    return result;
  } catch { return url; }
}

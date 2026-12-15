// Use the same public streaming model catalog as the Kroko demo.
async function json(path) {
  const response=await fetch('https://license.kroko.ai/api/public/v1/'+path);
  if (!response.ok) throw new Error('Catalog unavailable');
  return response.json();
}

// Retrieve languages and models in parallel, then show unique languages with a supported streaming model.
try {
  const [languages,models]=await Promise.all([json('languages'),json('models')]);

  // Filter for streaming models, deduplicate language names and sort them alphabetically.
  const names=[...new Set(languages.filter(l=>models.some(m=>m.language_iso===l.iso&&m.streaming&&((m.type==='free'&&m.url)||m.type==='pro'))).map(l=>l.name))].sort((a,b)=>a.localeCompare(b));

  // Only replace the static fallback when the catalog contains usable languages.
  if (names.length) document.getElementById('krokoLanguages').textContent=names.join(', ')+'.';
} catch { /* Keep the static fallback if the catalog is unavailable. */ }

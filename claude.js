// Claude-Fallback: nur wenn der Regel-Parser unsicher ist und ein API-Schlüssel gesetzt ist.
// shortcut: Schlüssel liegt im Browser dieses Geräts, ok für eine private App; bei mehreren Nutzern auf eine Server-Funktion (Supabase) umziehen.
const SDK = 'https://cdn.jsdelivr.net/npm/@anthropic-ai/sdk@1.17.0/+esm';

const schema = {
  type: 'object',
  additionalProperties: false,
  required: ['title', 'type', 'date', 'time', 'rep', 'area', 'prio', 'shared'],
  properties: {
    title: { type: 'string', description: 'Kurzer Titel ohne Datum/Uhrzeit' },
    type: { type: 'string', enum: ['task', 'event', 'note'] },
    date: { type: 'string', description: 'YYYY-MM-DD oder leer' },
    time: { type: 'string', description: 'HH:MM oder leer' },
    rep: { type: 'string', enum: ['', 'täglich', 'wöchentlich', 'monatlich'] },
    area: { type: 'string', enum: ['Arbeit', 'Verein', 'Gemeinsam', 'Privat'] },
    prio: { type: 'boolean' },
    shared: { type: 'boolean', description: 'true, wenn es mit der Freundin zusammen ist' },
  },
};

const system = 'Du wandelst einen gesprochenen deutschen Satz (oft Südtiroler Umgangssprache) in einen Eintrag für eine To-do- und Kalender-App um. ' +
  'type: event bei fester Uhrzeit, note bei reinen Gedanken/Notizen, sonst task. Relative Angaben wie "nächste Woche" löst du mit dem mitgegebenen heutigen Datum auf. ' +
  'Bereiche: Arbeit (Job, Büro), Verein, Gemeinsam (mit Freundin), sonst Privat. Fehlende Angaben bleiben leer.';

export async function askClaude(text, apiKey, todayIso) {
  const { default: Anthropic } = await import(SDK);
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true });
  const res = await client.beta.messages.create({
    model: 'claude-opus-5-6',
    max_tokens: 1024,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'low', format: { type: 'json_schema', schema } },
    system,
    messages: [{ role: 'user', content: `Heute ist ${todayIso} (${new Date().toLocaleDateString('de-DE', { weekday: 'long' })}).\nSatz: ${text}` }],
  });
  if (res.stop_reason !== 'end_turn') throw new Error('Claude: ' + res.stop_reason);
  const block = res.content.find(b => b.type === 'text');
  const r = JSON.parse(block.text);
  return { ...r, date: r.date || null, time: r.time || null, rep: r.rep || null, sure: true, viaClaude: true };
}

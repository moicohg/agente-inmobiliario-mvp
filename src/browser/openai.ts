export interface OpenAIChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export async function callOpenAI(
  messages: OpenAIChatMessage[],
  apiKey: string,
  model = 'gpt-4o-mini'
): Promise<string> {
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({ model, messages, max_tokens: 600, temperature: 0.7 }),
  });

  if (!res.ok) {
    let msg = `Error OpenAI ${res.status}`;
    try {
      const e = await res.json();
      if (e?.error?.message) msg = e.error.message;
    } catch { /* ignore */ }
    throw new Error(msg);
  }

  const data = await res.json();
  return (data.choices?.[0]?.message?.content ?? '').trim();
}

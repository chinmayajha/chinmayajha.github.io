const bots: [RegExp, string][] = [
  [/linkedinbot/i, 'LinkedIn'], [/slack/i, 'Slack'], [/whatsapp/i, 'WhatsApp'], [/twitterbot/i, 'X'], [/telegrambot/i, 'Telegram'],
  [/discordbot/i, 'Discord'], [/facebookexternalhit|meta-external/i, 'Meta'], [/skypeuripreview|teams/i, 'Microsoft Teams'],
  [/googlebot|googleother|google-/i, 'Google'], [/bingbot/i, 'Bing'], [/gptbot|chatgpt|oai-search/i, 'ChatGPT'], [/claude/i, 'Claude'],
  [/perplexity/i, 'Perplexity'], [/applebot/i, 'Apple'], [/headlesschrome/i, 'Automated browser'],
  [/bot|crawl|spider|preview|curl|wget|python|axios|node|go-http|downloader|scan|compatible;|https?:/i, 'Other bot'],
];

const BROWSER = /^Mozilla\/5\.0 \(.+Gecko/;

export function botName(agent: string) {
  return bots.find(([pattern]) => pattern.test(agent))?.[1] ?? (BROWSER.test(agent) ? undefined : 'Other bot');
}

export function isMachine(agent: string, info: Record<string, unknown> = {}) {
  if (info.automated || botName(agent)) return true;
  const gpu = String(info.gpu);
  const [width, height] = String(info.screen).split('x').map(Number);
  const phone = /iphone|ipad|android/i.test(agent);
  const largerThanScreen = !phone && info.dpr === 1 && (Number(info.w) > width || Number(info.h) >= height);
  const desktopChipInPhone = phone && /intel|geforce|radeon/i.test(gpu);
  return /swiftshader/i.test(gpu) || (gpu === 'none' && info.zone === 'UTC') || largerThanScreen || desktopChipInPhone;
}

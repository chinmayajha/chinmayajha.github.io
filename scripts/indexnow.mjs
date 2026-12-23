const site = 'https://chinmayjha.com';
const key = '7fa7f01da1120175e377fac8add29c0a';
const headers = { 'user-agent': 'OpenAI File Downloader, XaiImageApiFetch/1.0' };

const sitemap = await fetch(`${site}/sitemap.xml`, { headers }).then((response) => response.text());
const urlList = [...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map(([, url]) => url);
const { status } = await fetch('https://api.indexnow.org/indexnow', {
  method: 'POST',
  headers: { ...headers, 'content-type': 'application/json; charset=utf-8' },
  body: JSON.stringify({ host: 'chinmayjha.com', key, urlList }),
});
console.log(`IndexNow: ${status} for ${urlList.length} addresses`);

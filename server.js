import http from 'node:http';
const port = process.env.PORT || 3000;
const esc = s => String(s||'').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function fetchHN(q, since){
  const u = 'https://hn.algolia.com/api/v1/search_by_date?query=' + encodeURIComponent(q) + '&tags=story&hitsPerPage=50&numericFilters=' + encodeURIComponent('created_at_i>' + since);
  const r = await fetch(u, {headers:{'user-agent':'prisma-news-briefing'}});
  if(!r.ok) throw new Error('HN ' + r.status);
  const j = await r.json();
  return j.hits || [];
}
async function briefing(){
  const since = Math.floor(Date.now()/1000) - 2*24*3600;
  const lists = await Promise.all(['AI','free','LLM','open source'].map(q => fetchHN(q, since).catch(()=>[])));
  const seen = new Map();
  for(const h of lists.flat()){ if(h && h.title && !seen.has(h.objectID)) seen.set(h.objectID, h); }
  const kw = /\b(ai|llm|gpt|claude|gemini|openai|anthropic|agent|model|free|open.?source)\b/i;
  return [...seen.values()].filter(h => kw.test(h.title)).sort((a,b)=>b.created_at_i-a.created_at_i).slice(0,40);
}
const server = http.createServer(async (req,res)=>{
  const path = new URL(req.url, 'http://x').pathname;
  if(path === '/health'){ res.writeHead(200, {'content-type':'text/plain; charset=utf-8'}); res.end('ok'); return; }
  if(path !== '/'){ res.writeHead(404, {'content-type':'text/plain'}); res.end('not found'); return; }
  let items=[], err='';
  try{ items = await briefing(); }catch(e){ err = String(e.message||e); }
  const rows = items.map(h=>{
    const link = h.url || ('https://news.ycombinator.com/item?id=' + h.objectID);
    const hn = 'https://news.ycombinator.com/item?id=' + h.objectID;
    return '<li><a href="'+esc(link)+'">'+esc(h.title)+'</a><br><small>'+esc(h.created_at)+' · '+(h.points||0)+' points · by '+esc(h.author)+' · <a href="'+hn+'">HN discussion</a></small></li>';
  }).join('');
  const html = '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>资讯简报 · AI / 免费资源</title><style>body{font-family:system-ui,sans-serif;max-width:860px;margin:40px auto;padding:0 20px;line-height:1.6}li{margin:14px 0}small{color:#666}</style></head><body><h1>资讯简报：AI / 免费资源</h1><p>来源：Hacker News（HN Algolia API），近 2 天 AI / 免费资源相关帖子，共 '+items.length+' 条。更新于 '+new Date().toISOString()+'。</p>'+(err?'<p>抓取失败：'+esc(err)+'</p>':'')+'<ol>'+rows+'</ol><p><a href="/health">/health</a></p></body></html>';
  res.writeHead(200, {'content-type':'text/html; charset=utf-8','cache-control':'no-store'});
  res.end(html);
});
server.listen(port, ()=>console.log('listening on '+port));

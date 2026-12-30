import http from 'node:http';
const port = process.env.PORT || 3000;
const SOURCE = (process.env.SOURCE || 'github').toLowerCase();
const esc = s => String(s||'').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function briefing(){
  if(SOURCE === 'github'){
    const since = new Date(Date.now() - 7*24*3600*1000).toISOString().slice(0,10);
    const q = encodeURIComponent('created:>' + since + ' stars:>50');
    const r = await fetch('https://api.github.com/search/repositories?q=' + q + '&sort=stars&order=desc&per_page=40', {headers:{'user-agent':'prisma-news-briefing','accept':'application/vnd.github+json'}});
    if(!r.ok) throw new Error('GitHub ' + r.status);
    const j = await r.json();
    return (j.items||[]).map(x => ({title:x.full_name + (x.description ? ' - ' + x.description : ''), url:x.html_url, created_at:x.created_at, points:x.stargazers_count, author:x.owner && x.owner.login, source:'GitHub'}));
  }
  const since = Math.floor(Date.now()/1000) - 2*24*3600;
  const u = 'https://hn.algolia.com/api/v1/search_by_date?tags=story&hitsPerPage=40&numericFilters=' + encodeURIComponent('created_at_i>' + since);
  const r = await fetch(u, {headers:{'user-agent':'prisma-news-briefing'}});
  if(!r.ok) throw new Error('HN ' + r.status);
  const j = await r.json();
  return (j.hits||[]).map(h => ({title:h.title, url:h.url || ('https://news.ycombinator.com/item?id=' + h.objectID), created_at:h.created_at, points:h.points, author:h.author, source:'Hacker News'}));
}
const server = http.createServer(async (req,res) => {
  const path = new URL(req.url, 'http://x').pathname;
  if(path === '/health'){ res.writeHead(200, {'content-type':'text/plain; charset=utf-8'}); res.end('ok'); return; }
  if(path !== '/' && path !== '/briefing'){ res.writeHead(404, {'content-type':'text/plain'}); res.end('not found'); return; }
  let items = [], err = '';
  try{ items = await briefing(); }catch(e){ err = String(e.message || e); }
  const updated = new Date().toISOString();
  const rows = items.map(h => '<li><a href="' + esc(h.url) + '">' + esc(h.title) + '</a><br><small>' + esc(h.source) + ' - ' + esc(h.created_at) + ' - ' + (h.points||0) + ' stars/points - by ' + esc(h.author) + '</small></li>').join('');
  const html = '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>资讯简报 - ' + esc(SOURCE) + '</title><style>body{font-family:sans-serif;max-width:860px;margin:24px auto;padding:0 16px;line-height:1.6}li{margin:12px 0}small{color:#666}</style></head><body><h1>资讯简报</h1><p>数据源：' + esc(SOURCE === 'github' ? 'GitHub' : 'Hacker News') + ' - 更新于 ' + updated + ' - 共 ' + items.length + ' 条</p>' + (err ? '<p>抓取失败：' + esc(err) + '</p>' : '') + '<ol>' + rows + '</ol></body></html>';
  res.writeHead(200, {'content-type':'text/html; charset=utf-8','cache-control':'no-store'});
  res.end(html);
});
server.listen(port, () => console.log('listening on ' + port + ' source=' + SOURCE));

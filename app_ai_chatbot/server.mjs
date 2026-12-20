import http from 'node:http';
import {createChat, ChatError} from './chat.mjs';
const chat = createChat({apiKey: process.env.GROQ_API_KEY, model:process.env.GROQ_MODEL || 'openai/gpt-oss-20b', businessUrl:process.env.BUSINESS_API_URL || 'https://smart-business-os-ivmf.onrender.com/api'});
const active = new Set();
const limits = new Map();
const server = http.createServer(async (req, res) => {
  res.setHeader('Content-Type','application/json'); res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  const send = (status, data) => { res.writeHead(status); res.end(JSON.stringify(data)); };
  if (req.method === 'GET' && req.url === '/health') return send(200,{status:'ok', configured:Boolean(process.env.GROQ_API_KEY)});
  if (req.method !== 'POST' || req.url !== '/api/chat') return send(404,{message:'Not found'});
  const token = req.headers.authorization;
  if (!token || !/^Bearer [^\s]+$/.test(token)) return send(401,{message:'Please sign in.'});
  // One concurrent question per token; bounded per-IP quota before any upstream work.
  const ip = req.socket.remoteAddress, now = Date.now();
  for (const [k,v] of limits) if (v.until < now) limits.delete(k);
  const bucket = limits.get(ip) ?? {until:now+60000, count:0};
  if (limits.size >= 10000 && !limits.has(ip)) return send(429,{message:'Please try again later.'});
  limits.set(ip,bucket);
  if (++bucket.count > 12 || active.has(token) || active.size >= 20) return send(429,{message:'Please wait before asking again.'});
  active.add(token);
  try {
    if (!(req.headers['content-type'] || '').startsWith('application/json')) throw new ChatError(415,'Send JSON.');
    const chunks = []; let bytes = 0;
    for await (const chunk of req) { bytes += chunk.length; if (bytes > 65536) throw new ChatError(413,'Question is too long.'); chunks.push(chunk); }
    const body = Buffer.concat(chunks).toString('utf8');
    let input;
    try { input = JSON.parse(body); } catch { throw new ChatError(400,'Invalid JSON.'); }
    if (!input || typeof input !== 'object') throw new ChatError(400,'Invalid request.');
    send(200, await chat(input, token));
  } catch (error) {
    send(error instanceof ChatError ? error.status : 502, {message:error instanceof ChatError ? error.message : 'Unable to reach the reporting or AI server. Please try again.'});
  } finally { active.delete(token); }
});
server.requestTimeout = 200000;
server.listen(Number(process.env.PORT || 8090), process.env.HOST || '127.0.0.1', () => console.log('Chatbot listening on port '+(process.env.PORT || 8090)));

#!/usr/bin/env node
// Tiny OpenAI-compatible stand-in for llama-server, for the NAT lab only.
//   node mock-model.mjs <port> <name>
import http from 'node:http'

const [port, name] = [Number(process.argv[2] ?? 8791), process.argv[3] ?? 'node']
http.createServer((req, res) => {
  const chunks = []
  req.on('data', (c) => chunks.push(c))
  req.on('end', () => {
    res.setHeader('content-type', 'application/json')
    if (req.method !== 'POST') return res.end(JSON.stringify({ data: [{ id: 'core' }] }))
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8'))
    const content = `answer from ${name}: ${String(body.messages.at(-1).content).slice(0, 200)}`
    setTimeout(() => res.end(JSON.stringify({ model: body.model, usage: { completion_tokens: Math.ceil(content.length / 4) }, choices: [{ message: { role: 'assistant', content } }] })), 300)
  })
}).listen(port, '127.0.0.1')

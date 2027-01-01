#!/usr/bin/env node
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {runAgent} from './agent.mjs';

function commandLine(args) {
  const read = path => new TextDecoder('utf-8', {fatal:true}).decode(readFileSync(path));
  const from = s => JSON.parse(s === '-' ? read(0) : s.startsWith('@') ? read(s.slice(1)) : s);
  const next = args[0] === '--next';
  if (next) args.shift();
  if (args.length > 1 || next && (!args[0] || args[0] === '-')) {
    throw Error('Expected JSON, @file, --describe, - (stdin), or --next JSON with prior result on stdin');
  }
  const arg = args[0] ?? '-';
  if (!next && (arg === '--describe' || arg === '--help')) return runAgent({op:'describe'});
  const request = from(arg);
  if (next) {
    const previous = from('-');
    if (!request || Array.isArray(request) || typeof request !== 'object' || 'state' in request) {
      throw Error('--next expects an edit without state');
    }
    request.state = previous?.state ?? previous;
    if (previous?.state && previous.mode !== undefined && !('mode' in request)) request.mode = previous.mode;
  }
  return runAgent(request);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const args = process.argv.slice(2);
    if (args.length === 1 && args[0] === '--mcp') await import('../mcp-server.mjs');
    else process.stdout.write(JSON.stringify(commandLine(args)) + '\n');
  } catch (error) {
    process.stdout.write(JSON.stringify({error: error.message}) + '\n');
    process.exitCode = 2;
  }
}

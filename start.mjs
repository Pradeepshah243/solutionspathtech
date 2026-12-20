import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {base,pub} from './project.mjs'
if(+process.versions.node.split('.')[0]<22)throw Error('Install Node.js 24 first.')
const {server}=await import('./server.mjs')
if(!server.listening)await once(server,'listening')
const url='http://localhost:3000/login.html'
console.log('Keep this window open. Press Ctrl+C to stop.\n'+url)
try{
 const r=await fetch(base+'/functions/v1/sp-portal/session',{headers:{apikey:pub},signal:AbortSignal.timeout(12000)})
 if(!r.ok||(await r.json()).signedIn!==false)throw Error()
 console.log('Supabase portal responded.')
}catch{console.warn('Portal connection could not be verified. Check the network and Supabase function logs.')}
if(process.platform==='win32')spawn('explorer.exe',[url],{stdio:'ignore'})

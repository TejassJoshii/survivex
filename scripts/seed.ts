import {writeFileSync} from 'node:fs'
import {seed} from '../src/seed'
writeFileSync('seed-demo.json',JSON.stringify(seed(),null,2));console.log('Fictional Pune scenario exported to seed-demo.json')
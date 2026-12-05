import { masterRender } from './master-api.ts'
const n = 48000, x = []; for (let i = 0; i < n; i++) x.push(1.3 * Math.sin(i * 0.05) + 0.2 * Math.sin(i * 1.7))
let s = 0; for (let k = 0; k < 20; k++) s += masterRender(48000, true, true, -1, x)[100]
console.log(s)

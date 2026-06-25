const data: string = require('fs').readFileSync(0,'utf8').trim();
const n: number = parseInt(data);
function dbl(x: number): number { return x*2; }
console.log(dbl(n));

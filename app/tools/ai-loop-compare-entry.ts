// 입구: 묶는 도구(rolldown)가 꼬리의 `void main()`을 지워 버리므로 main은 export하고 여기서 부른다(Windows에서도 경로 비교 없이)
import { main } from './ai-loop-compare.ts'
await main(process.argv.slice(2))

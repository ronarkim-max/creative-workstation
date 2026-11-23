import { BLENDS, BLEND_NAMES, type Blend, type PictureMix } from '../loop/picture-mix.ts'
import { PICTURE_NAMES } from './picture-names.ts'

/**
 * TD·Blender 화면이 둘 다 올 때: 하나만 앞에(그 프로그램 이름) 또는 겹치기(위·아래, 섞는 방식, 투명도).
 * 결과 화면 몰입 모드에서 다른 도구와 함께 숨었다가 나타난다.
 */
export function PictureMixControl({ mix, onChange }: { mix: PictureMix; onChange: (m: PictureMix) => void }) {
  const layered = mix.mode === 'layer'
  const bottom = mix.top === 'td' ? 'blender' : 'td'
  return <div className="picture-switch">
    <nav aria-label="앞에 보일 외부 화면">
      {(['td', 'blender'] as const).map((k) => <button key={k} aria-pressed={!layered && mix.front === k} onClick={() => onChange({ ...mix, mode: 'front', front: k })}>{PICTURE_NAMES[k]}</button>)}
      <button aria-pressed={layered} onClick={() => onChange({ ...mix, mode: 'layer' })} title="두 화면을 겹쳐 섞어 보기">겹치기</button>
    </nav>
    {layered && <div className="picture-mix" role="group" aria-label="겹치기 설정">
      <span className="picture-mix-order">위 {PICTURE_NAMES[mix.top]} · 아래 {PICTURE_NAMES[bottom]}</span>
      <button onClick={() => onChange({ ...mix, top: bottom })}>위·아래 바꾸기</button>
      <label>섞는 방식 <select aria-label="섞는 방식" value={mix.blend} onChange={(e) => onChange({ ...mix, blend: e.target.value as Blend })}>
        {BLENDS.map((b) => <option key={b} value={b}>{BLEND_NAMES[b]}</option>)}
      </select></label>
      <label>위 투명도 <input type="range" aria-label="위 화면 투명도" min={0} max={100} step={1} value={Math.round(mix.opacity * 100)} onChange={(e) => onChange({ ...mix, opacity: Number(e.target.value) / 100 })} />
        <output>{Math.round(mix.opacity * 100)}%</output></label>
    </div>}
  </div>
}

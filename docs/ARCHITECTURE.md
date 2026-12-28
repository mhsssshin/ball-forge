# Architecture — Ball Forge

## 1. 기술 스택

- **TypeScript 5 + Vite 5** (`base: './'`), **HTML5 Canvas 2D**, **Web Audio API**
- **런타임 의존성 0**
- **CrazyGames HTML5 SDK v3** 호환 래퍼(`src/platform/crazygames.ts`) + 로컬 스텁 폴백
- **테스트:** Vitest 또는 Node native test (`tests/sim/*`) + Playwright 3해상도 스모크(`390×844` / `844×390` / `1280×720`)
- **게임 ID:** `ball-forge` · **세이브 키:** `ball_forge_save_v1` · **테스트 훅:** `window.__bf`

## 2. 결정론 `sim` / `render` 분리

```
src/
  config.ts
  main.ts
  game/
    sim/
      rng.ts        # mulberry32 시드 PRNG
      data.ts       # 베이스 5종 · 무기 6종 · 벽 기믹 5종 · AI 챔피언 정의
      types.ts      # SimState, BallEntity, Projectile, Zone, SaveData
      physics.ts    # 고정 틱(60Hz) 원-원 탄성 충돌, 벽 반사, 무기/기믹 히트 판정
      match.ts      # 라운드/매치 상태 머신 (aim -> clash -> roundEnd -> matchEnd)
      meta.ts       # 코인, 파츠 상자, 강화, 오프라인 방어 계산, 스테이지 해금
    render/
      layout.ts     # 3해상도 반응형 아레나/HUD/정비소 좌표 계산
      balls.ts      # 만화풍 3단 셰이딩 베이스 공 + 회전 무기/기믹 파츠 렌더러
      arena.ts      # 다층 배경(금속/석재 아레나, 조명, 스크래치, 경계 림)
      fx.ts         # 파티클, 파편, 스파크, 충격파 링, 플로팅 데미지, 히트스톱, 화면 흔들림
      ui.ts         # HUD, 1탭 정비소 오버레이, 상자 오픈, 결과 모달
    audio/
      sfx.ts        # Web Audio 합성 (금속 충돌, 칼날 휙, 폭발, 상자 오픈, 승리 팡파르)
  platform/
    crazygames.ts   # SDK v3 래퍼 + 로컬 스텁
    storage.ts      # localStorage 저장/백업/마이그레이션
```

- `src/game/sim/*` 내부에서는 DOM, Canvas, `Date.now()`, `Math.random()` 금지.
- 모든 전투는 **시드 기반 60Hz 고정 틱**으로 실행 → 리플레이/테스트/비동기 고스트 대전 재현 가능.

## 3. 성능·번들 예산

- 초기 전송 목표 **≤ 1.0 MB gzip** (절차적 만화풍 렌더링으로 에셋 초경량)
- 콜드 스타트 4G 기준 ≤ 2.0초, 저가 모바일 60fps
- 파티클 상한 240, 탄환 풀 120

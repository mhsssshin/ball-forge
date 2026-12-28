# Architecture — Ball Forge (v0.2)

## 1. 기술 스택

- **TypeScript 5 + Vite 5** (`base: './'`), **HTML5 Canvas 2D**, **Web Audio API**
- **런타임 의존성 0**
- **CrazyGames HTML5 SDK v3** 호환 래퍼(`src/platform/crazygames.ts`) + 로컬 스텁 폴백
- **테스트:** Vitest (`tests/sim/*`) + Playwright (`e2e/smoke.mjs` 4해상도, `e2e/parts.mjs` 60파츠)
- **게임 ID:** `ball-forge` · **세이브 키:** `ball_forge_save_v1` (내용 버전 `v: 2`) · **테스트 훅:** `window.__bf`

## 2. 결정론 `sim` / `render` 분리

```
src/
  config.ts
  main.ts             # 루프, 입력(조준·목록 스크롤), 화면 전환
  game/
    sim/
      rng.ts          # mulberry32 시드 PRNG
      types.ts        # SimState, BallEntity, Projectile, Zone, SaveData
      data.ts         # 베이스 5 · 무기 20 · 몸 20 · 벽 20 · 챔피언 10
      core.ts         # 직선 속력/방향 규칙, 단일 피해 경로, 상태 효과
      weapons.ts      # 무기 2슬롯, 투사체
      auras.ts        # 시간에 따라 작동하는 몸 파츠
      walls.ts        # 벽 발동, 장판·함정
      physics.ts      # 60Hz 스텝, 벽/공 반사, 해시
      match.ts        # aim -> clash -> roundEnd -> matchEnd
      meta.ts         # 4슬롯 장착, 세이브 이전, 상자, 강화, 오프라인
    render/
      shapes.ts       # 잉크 외곽선 도형
      balls.ts        # 베이스 공
      weaponArt.ts    # 무기 20종 실루엣
      auraArt.ts      # 몸 파츠 20종 (공 뒤 / 공 위 2층)
      wallArt.ts      # 벽 파츠 20종 아이콘, 장판, 투사체
      icons.ts        # 모든 파츠 아이콘
      scene.ts · arena.ts · fx.ts · layout.ts · screens.ts · ui.ts
    audio/sfx.ts
  platform/           # crazygames.ts, storage.ts
```

- `src/game/sim/*` 내부에서는 DOM, Canvas, `Date.now()`, `Math.random()` 금지.
- 모든 전투는 **시드 기반 60Hz 고정 틱**.

## 3. 직선 이동

`speedOf(state, ball)`이 그 순간의 유일한 속력이다. 매 스텝 이동 전과 효과 적용 후 `retune()`이 속도 벡터의 **크기만** 맞춘다. 방향은 벽 반사, 공 반사, `setHeading()`(1회 꺾기)에서만 바뀐다. 테스트가 매 틱 `|v| == speedOf`와, 반사·타격이 없는 틱의 방향 불변을 확인한다.

## 4. 파츠 추가 방법

1. `types.ts`의 ID 유니온과 `data.ts`의 항목 추가 (이름·색·태그·수치).
2. 동작: 무기는 `kind`와 수치, 몸은 `auras.ts` 또는 `core.ts`, 벽은 `walls.ts`.
3. 그림: `weaponArt.ts` / `auraArt.ts` / `wallArt.ts`.
4. `tests/sim/parts.test.ts`가 자동으로 전수 검사(개수 상수만 갱신).

## 5. 세이브 이전 (v1 → v2)

`sanitizeSave()`: `weapon` → `weapon1`, `gimmick` → `wall`, `weapon2`/`aura`에는 기본 파츠(독 가시, 철벽 쉴드)를 채운다. 무기1이 이미 독 가시면 무기2는 회전 칼날. 코인·조각·레벨·보유 목록·진행은 유지. 키는 그대로다.

## 6. 성능·번들 예산

- 초기 전송 목표 **≤ 1.0 MB gzip** (v0.2 실측 약 35 KB gzip)
- 콜드 스타트 4G 기준 ≤ 2.0초, 저가 모바일 60fps
- 파티클 상한 240, 탄환 상한 120, 벽 장판은 팀·종류별 4개

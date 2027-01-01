# Architecture — Ball Forge (v0.3)

## 1. 기술 스택

- **TypeScript 5 + Vite 5** (`base: './'`), **HTML5 Canvas 2D**, **Web Audio API**
- **런타임 의존성 0**
- **CrazyGames HTML5 SDK v3** 호환 래퍼(`src/platform/crazygames.ts`) + 로컬 스텁 폴백
- **테스트:** Vitest (`tests/sim/*`, `tests/platform/*`) + Playwright (`e2e/smoke.mjs` 5해상도, `e2e/fallback.mjs` 서버 장애 4종, `e2e/parts.mjs` 60파츠)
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
      cooldown.ts     # HUD용 파츠 쿨다운 0..1 (sim 값에서 읽음). 발동은 `proc` 이벤트, 해시에 미포함
      match.ts        # aim -> clash -> roundEnd -> matchEnd, intervene() (라운드당 1회 대시)
      season.ts       # 월간 시즌, 일일 고스트 (시각은 인자로만 받음, UTC+9)
      retention.ts    # 일일 출석·연속 일수, 내일/다음 해금 예고 (시각은 인자로만 받음)
      meta.ts         # 연승 보너스, 4슬롯 장착, 세이브 이전, 상자, 강화, PvP 보상, 방어 리포트
      rank.ts         # 6티어 판정, Elo, 다음 티어 게이지
      ghost.ts        # 고스트 검증, 내장 30명, 가중 매칭
    render/
      pvpArt.ts       # 티어 배지·게이지, 미니 공, 슬롯머신 릴
      shapes.ts       # 잉크 외곽선 도형
      balls.ts        # 베이스 공
      weaponArt.ts    # 무기 20종 실루엣
      auraArt.ts      # 몸 파츠 20종 (공 뒤 / 공 위 2층)
      wallArt.ts      # 벽 파츠 20종 아이콘, 장판, 투사체
      icons.ts        # 모든 파츠 아이콘
      scene.ts · arena.ts · fx.ts · layout.ts · screens.ts · ui.ts
      strings.ts      # 캔버스에 보이는 모든 영어 문구 (파츠·챔피언 이름은 data.ts, 로딩·폼·실패 패널은 index.html)
    audio/sfx.ts
  platform/           # crazygames.ts, storage.ts, ghosts.ts
supabase/ball_forge_ghosts.sql
```

## 2.1 고스트 저장 (`platform/ghosts.ts`)

- 기본은 꺼짐(`GHOSTS_REMOTE`, `createGhostService({ remote })`): 상태가 `offline`에서 시작해 `fetch`를 한 번도 부르지 않는다. 아래는 켰을 때의 동작이다.
- PostgREST를 `fetch`로 직접 호출(SDK 없음). 헤더는 publishable key `apikey` 하나.
- `localStorage` 키 `ball_forge_ghost_v1`: `playerId`, `nickname`, 올릴 행 `snapshot`, 받아 둔 `pool`.
- `refresh()` 성공 뒤에만 upsert. 첫 실패에서 세션 전체를 `offline`으로 바꿔 콘솔에는 브라우저의 실패 줄 하나만 남는다.
- 요청은 2.5초 제한(`AbortController` + race), 부팅은 기다리지 않는다.
- 내려받은 행은 `sanitizeGhost()`로 검증하고 티어는 다시 계산한다.
- 시뮬레이션(`sim`)은 네트워크를 모른다. 풀은 인자로 받는다.

## 2.2 세이브 저장 (`platform/storage.ts`)

- 읽기: localStorage → `_bak` → CrazyGames SDK Data → 새 세이브. 쓰기: 직전 값을 `_bak`에, 새 값을 localStorage와 SDK Data에.
- SDK Data는 `platform.dataAvailable`일 때만 접근한다(CrazyGames 호스트 + 시험 쓰기·읽기 성공). 예외는 모두 무시한다.
- `createSaveStore({ local, cloud })`에 가짜 저장소를 넣어 테스트한다.
- `main.ts`는 로컬 세이브가 없으면 `platform.init()`이 끝날 때까지(최대 5초) 쓰기를 미루고 `recoverFromCloud()`로 한 번 더 찾는다.

## 2.3 세이브 추가 필드

`pvp {rating, wins, losses, tier}`, `pending`(받지 않은 방어 리포트), `season {id, peakRating, peakTier, last}`, `daily {date, cleared}`, `checkin {date, streak}`(마지막 출석), `winStreak`. 방어 계산이 끝난 뒤에만 `rollSeason()`을 부른다(떠나 있던 시간은 시작한 시즌에 정산). 내용 버전은 `v: 2` 그대로이고 없으면 기본값을 채운다. `pending`이 있는 동안 `lastSeen`은 갱신하지 않는다.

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

- 초기 전송 목표 **≤ 1.0 MB gzip** (v0.3 실측 JS 41 KB + HTML 1 KB gzip)
- 콜드 스타트 4G 기준 ≤ 2.0초, 저가 모바일 60fps
- 파티클 상한 240, 탄환 상한 120, 벽 장판은 팀·종류별 4개

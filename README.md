# ⚽ Ball Forge

> **Custom-built physics ball auto-battler for CrazyGames.**
> 베이스 공을 1탭으로 고르고, 무기·벽 기믹 파츠를 조합해 발사하면 물리 엔진으로 부딪혀 싸우는 2D 자동 전투 게임.
> (TypeScript 5 + Vite 5 + Canvas 2D · 런타임 의존성 0 · 과금 없음 · 선택형 보상형 광고 전용)

- **상점 제목(부제 없음):** `Ball Forge`
- **저장소:** `mhsssshin/ball-forge` (public)
- **게임 ID:** `ball-forge` · **세이브 키:** `ball_forge_save_v1` · **테스트 훅:** `window.__bf`

## 핵심 콘셉트

**"베이스 공은 1탭 선택식, 나머지는 파츠 조합."**

1. **초반 1분 이탈 차단:** 복잡한 스탯창 없이 첫 판은 완성 공으로 **0~15초 내 즉시 발사·전투**.
2. **깊은 빌드 조합:** **베이스 5종 + 4슬롯(벽 1 · 몸 1 · 무기 2)**, 무기 20 · 몸 20 · 벽 20의 **60파츠**를 직접 조립·실험.
3. **비동기 PvP + 오프라인 보상:** 실시간 멀티 서버 없이 Supabase에 내 공 빌드 JSON을 올려 남이 만든 공과 겨루고(선택), 오프라인 방어 아레나 보상을 적립.
4. **아트 합격선 (`Haulerang` 급):** 단순 원형/도형 금지. 굵은 만화 잉크 외곽선, 3단 셰이딩, 금속/유리/용암 질감, 무기 회전/궤적 잔상, 충돌 임팩트 버스트·히트스톱·화면 흔들림.

## 화면 문구·가독성 (v0.6)

- **UI는 영어 단일**(CrazyGames 제출용). 문구는 `src/game/render/strings.ts`, 파츠·챔피언 이름은 `src/game/sim/data.ts`, 로딩·닉네임 폼·실패 패널은 `index.html`.
- 글자 하한은 12 가상 px. 댕동 허브 데스크톱 iframe(907×510) 기준으로 정비했고, **실폰은 미확인**.
- 로딩에 실패하면 패널에 실제 오류 원문이 한 줄로 나온다.

## 규칙 (v0.5)

- **대시:** 전투 중 라운드당 1회(`DASH!` 버튼, 키 `D`/`Shift`). 상대 쪽으로 꺾어 0.8초 가속, 첫 몸통 충돌은 주는 피해 ×2 · 받는 피해 ×0.5.
- **시즌:** 한국 시간 매월 1일 0시에 레이팅 `1000 + (레이팅−1000)×0.5`, 승패 0. 지난 시즌 최고 기록은 보관. 경계를 넘긴 방어 리포트는 지난 시즌에 정산.
- **오늘의 고스트:** 날짜마다 모두 같은 상대, 1판제. 그날 첫 승리에 코인 60 + 조각 10.
- **출석·연승:** 홈에서 하루 1회 출석 보상(연속 1~7일차 25~80코인, 7일 주기). 챔피언·PvP 3연승 +20, 5연승 +40코인.

## 문서 맵

| 문서 | 내용 |
| --- | --- |
| [`docs/PRD.md`](docs/PRD.md) | 코어 루프, 3층 조합(베이스·무기·기믹), 온보딩, PvE/비동기 고스트, 리텐션, KPI(17/20 정렬) |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | 결정론 `sim`/`render` 분리, 2D 물리·충돌, 오브젝트 풀, SDK v3 래퍼, 세이브/오프라인, 번들 예산 |
| [`IMPROVEMENTS.md`](IMPROVEMENTS.md) | 구현 로드맵 (`[P0]`–`[P2]`) 및 아트 QA 게이트 |

## 상태

- PRD 패키지 완료 (2026-12-28)
- Phase 1 플레이 가능 MVP 구현 완료 (2026-12-28)
- v0.2: 4슬롯 · 60파츠 · 큰 공 · 직선 물리 (2026-12-28)
- v0.3: 고스트 PvP · 슬롯머신 매칭 · 6티어 · PvP 방어 리포트 (2026-12-28) — 남은 항목은 [`IMPROVEMENTS.md`](IMPROVEMENTS.md)
- v0.4: 플레이 피드백 — 첫 승리 전 상대 HP 70%·1판제, 모든 피해에 숫자, 파츠 발동 아이콘·쿨다운 바 (2026-12-31)
- v0.5: 플레이 피드백 — 라운드당 1회 대시, PvP 3선승, 월간 티어 시즌, 일일 고스트 도전 (2026-12-31)
- v0.6: 플레이 피드백 — 영어 UI 전면 전환, 907×510 가독성 정비, 로딩 실패 진단 한 줄 (2026-12-31)
- 유저 고스트를 켜려면 [`supabase/ball_forge_ghosts.sql`](supabase/ball_forge_ghosts.sql)을 Supabase SQL Editor에서 한 번 실행하고 `VITE_GHOSTS_REMOTE=1`로 빌드 (시험은 URL `?ghostsRemote=1`). 기본은 꺼짐: 네트워크 요청 없이 내장 고스트로 동작

## 개발

```bash
npm install
npm run dev        # 개발 서버
npm run typecheck
npm test           # 결정론 sim 단위 테스트
npm run build      # dist/
npm run test:e2e   # 빌드 후: 390×844 / 844×390 / 907×510 / 1280×720 / 370×208 스모크
node e2e/smoke.mjs 390x844 # 한 해상도만 (포트가 달라 여러 개를 동시에 실행 가능)
node e2e/smoke.mjs 390x844 daily # main | daily 중 한 단계만
node e2e/local.mjs # 빌드 후: 기본 빌드의 외부 네트워크 요청 0건 검사
node e2e/cloud.mjs # 빌드 후: 가짜 CrazyGames SDK로 세이브 복구 검사
node e2e/parts.mjs # 빌드 후: 60파츠 실행 오류 + v1 세이브 이전 검사
node e2e/fallback.mjs # 빌드 후: Supabase 404/401/차단/무응답에서 PvP 동작
node e2e/media.mjs <출력 폴더>  # 허브 썸네일 생성
```

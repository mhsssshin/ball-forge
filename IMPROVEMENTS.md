# Improvements & Backlog — Ball Forge

> ## 🧭 디자인 북극성 (North Star)
> **"이 게임은 빌드 실험을 하면서 시간을 보내게 만드는 게임이야"** — MH, 2027-01-02
>
> 모든 항목은 **「실험 → 결과 확인 → 재조립」** 루프의 마찰을 줄이는가로 판정한다.
> 파츠 교체·허수아비 측정·프리셋(BO5)·등급 매칭·방어전 등록·패배 분석·히든 조합 도감·일일 변주·주간 컵은
> 모두 이 하나의 엔진(실험을 반복하게 만드는 구조)에 정렬한다.

---

## 🔥 최우선 작업 (2027-01-02 14:05 KST MH) — 메인 화면 텍스트 다이어트 + BO5 결과 모달 간격 정리

> **디자인 풍(어두운 대장간·금속 셰이딩·베벨 HUD·파이어/스파크 FX·색감)은 100% 유지.** 레이아웃·정보 밀도만 줄인다.
> 기준: 라이브 `390×844` 홈 스크린샷(`work/bf-ai-gw2-verify/live-390x844-home.png`, 원격 `37c5934`) 검수.

### 실제 문제 (2027-01-02 14:05 검수)
- 중앙 `BALL FORGE` 박스 안에 텍스트 **11줄 이상** 밀집: `2분 플레이 · +40 코인` / `브론즈 · TurboComet15 · R 1000` / `실버: 레이팅 +100 · 3승` / `시즌 2027-01 · 30일 남음` / `시즌 최고: 브론즈 · R 1000` / `오늘의 고스트 · AzureSmith` / `플래티넘 · R 1420 · 승리: +60 코인 · +10 조각` / `1일 연속 · 출석해서 받기` + `+25 코인` / `다음: 1승이면 무료 상자` / `전투 시작!` / 개인정보 안내 3줄.
- `오늘의 고스트`가 **상단 우측 HUD 칩 + 중앙 배너**로 2번 중복.
- `⚙ 설정` 아이콘이 **중앙 박스 우상단(`gear-home`) + 하단 바(`gear`)** 로 2번 중복.
- 3줄 개인정보 안내(`TEXT.ghostNotice`: 온라인 고스트는 다른 사람이 상대할 수 있도록 무작위 ID·닉네임·조합·레이팅·전적을 업로드합니다. 공개해도 괜찮은 닉네임만 쓰세요.)가 메인 화면에 노출.
- `BO5` 결과 모달에서 `새 챔피언 해금` 줄(`TEXT.nextChallenger`, `y+170`)과 `2분 플레이` 진행 칩(`drawMilestoneChip`, `main.y-22 = y+176`)이 붙음/겹침.

### 요구사항 (잡 1 — 메인 화면 텍스트 다이어트)
- [ ] **중앙(인트로)은 핵심 3개만**: ① `BALL FORGE` 로고 ② **내 랭크 배지 1줄** — 티어 배지 + `B · R 1000`(또는 `브론즈 · R 1000`) 한 줄. 탭하면 **시즌 상세 팝업**(티어 배지·레이팅·다음 승급까지 게이지·시즌 `2027-01 · 30일 남음`·시즌 최고·지난 시즌, 연승 중이면 연승) ③ 큰 `전투 시작!` 버튼.
- [ ] **작은 아이콘 칩으로 압축·중복 제거**: `1일 연속(+25)` 출석 칩(탭 1번 출석) · `오늘의 고스트(+60)` 칩(탭 → 오늘의 고스트 대전) · `2분 플레이(+40)` 마일스톤 칩. 화면에 각 1개씩만(상단 HUD `daily` 칩과 인트로 배너 중복 금지 — 인트로 구간에서는 한 곳만). 아이콘+짧은 라벨, 12 가상 px 하한 유지.
- [ ] **3줄 개인정보 안내는 메인 화면에서 제거** → `⚙ 설정` 모달과 방어전/PvP 등록 모달(그리고 프로필 모달 기존대로) **안**으로 이동. 홈 인트로에는 표시하지 않는다. 문구(`TEXT.ghostNotice`)는 그대로.
- [ ] **`⚙ 설정` 아이콘 1개로 정리** — 홈의 `gear-home`(중앙 박스 우상단)과 하단 바 `gear` 중복 제거. **하단 바 `gear` 하나만** 남긴다(인트로에서도 하단 바 ⚙ 사용).
- [ ] **BO5 결과 모달 간격**: `새 챔피언 해금`/`챔피언 격파!`/`다른 챔피언에게 도전` 줄과 `2분 플레이` 마일스톤 진행 칩(그리고 1줄 승리 연쇄·세컨드 찬스 버튼) 사이 간격 4px 이상 확보로 붙음/겹침 해소. `roundStrip`(BO5 라운드 결과 70px) 아래 텍스트 줄 간격도 정리. 패널 높이는 내용에 맞춰 늘어나도 된다.
- [ ] **(준비) 모드 선택 슬롯 구조**: 인트로/홈 칩 줄을 **모드 슬롯 배열**(아이콘+라벨 칩, 최대 4개: 오늘의 고스트 / 출석 / 마일스톤 / 이후 `🏆 토너먼트`·`🔥 호드`)로 뽑아 두어, 잡 2(`P1-8`)·잡 3(`P1-11`)가 진입 칩만 끼워 넣으면 되도록 `layout.ts`·`screens.ts`·`main.ts`를 정리. 아직 토너먼트·호드 버튼은 표시하지 않는다(잠금/곧 공개 표시도 불필요 — 다음 잡에서 연결).
- [ ] 디자인 풍 100% 유지: 어두운 대장간·금속 셰이딩·베벨 HUD·금색 타이틀·색감·버튼 베벨 그대로. 위젯 id·i18n KO/EN 키 패리티·`TEXT.ghostNotice` 유지.

### 수락 기준 (AC)
- 390×844 홈: 중앙 박스에 로고·랭크 1줄·`전투 시작!` + 작은 칩 줄만. 밀집 텍스트 11줄 → 없음. `오늘의 고스트` 표시 1곳, `⚙` 1곳, 개인정보 안내 0곳.
- 랭크 배지 탭 → 시즌 상세 팝업(티어·레이팅·다음 승급 게이지·시즌·시즌 최고·지난 시즌) → 닫기. KO/EN 모두.
- 출석 칩 탭 → 기존 1탭 출석(코인·조각 지급, `+25` 팝), 오늘의 고스트 칩 탭 → `openDaily()`, 마일스톤 칩 → 진행률 표시.
- `⚙ 설정` 모달과 PvP/방어전 모달에 개인정보 안내 3줄 표시. 홈에는 없음.
- BO5 결과 모달: `nextChallenger` 줄과 마일스톤 칩 사이 ≥ 4px, 겹침 0 (5해상도: 390×844 · 844×390 · 907×510 · 1280×720 · 370×208).
- `e2e/smoke.mjs`: 바뀐 위젯 id 반영, 5해상도 겹침 0 · 가로 85% 압축 0 · 12 가상 px 하한 · 잘림 0. `npx vitest run` 전부 통과 · `npm run build` 성공. UI 변경이라 신규 단위 테스트는 불필요(기존 366 유지).

---

기준 빌드: **`acf1a00`** (v0.6.0 + 2027-01-01 보강, 원격 `main` HEAD) · 측정일 2027-01-02
시뮬레이터: `cg-metrics-sim` **v2.1.0** · seed `20261226` · samples `4,000` · target `17`
프로필: `work/cg-sim-2027-01-02/profiles/ball-forge-acf1a00.json` · 결과: `work/cg-sim-2027-01-02/ball-forge-acf1a00_{realistic,conservative}.{md,json}` · 민감도: `variants-*.json`, `eval-variants.mjs`, `eval-bo5.mjs`, `eval-goal-states.mjs`

---

## 0. 현재 점수 · 17점 격차 (`acf1a00`)

### 0.1 요약표

| 프로필 · 모드 | Desktop /20 | Mobile /20 | P(D≥17) | P(M≥17) | **P(D 또는 M ≥17)** | P(둘 다) | 판정 (OR / 동시) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `632d031` realistic (2027-01-01) | 8 | 10 | — | — | 0.03% | — | NO_GO |
| `632d031` conservative | 8 | 10 | — | — | 3.35% | — | NO_GO |
| **`acf1a00` realistic** | **14** | **16** | 8.1% | 39.0% | **39.4%** | 7.6% | **BORDERLINE** / NO_GO |
| **`acf1a00` conservative** | **11** | **13** | 2.4% | 16.6% | **16.7%** | 2.3% | NO_GO / NO_GO |

- `632d031 → acf1a00` realistic **D +6 / M +6** (8→14, 10→16), OR 0.03% → **39.4%**; conservative **D +3 / M +3** (8→11, 10→13), OR 3.35% → 16.7%.
- realistic 점수 P10/P25/P50/P75/P90: Desktop `9/11/13/15/16`, Mobile `11/13/16/18/19`, OR(max) `11/13/16/18/19`.
- PASS 조건(확률 ≥ 60% 또는 P50 ≥ 17)까지: OR P50 = **16** (17 이상이려면 Mobile Base 18 + D1 5점 = 17 밑으로 안 내려가는 분포가 필요 — §0.5).
- 17점 대비 **Base 격차: Desktop −3점, Mobile −1점**. 단 Desktop은 모델 상한이 14라 실질 격차는 "닫을 수 없는 −3"이다(§0.5).

### 0.2 지표별 격차 (Base · realistic)

| 플랫폼 | 지표 | Base 값 | 점수 | 다음 컷 | 다음 컷까지 | 신뢰도 |
| --- | --- | --- | --- | --- | --- | --- |
| Desktop | 평균 플레이타임 | 8m26s (506s) | 2/5 | 3점 ≥ 11m01s (661s) [measured] | **+155s (2m35s)** | MC |
| Desktop | D1 리텐션 | 10.08% | **5/5** | 최고점 | — | heuristic |
| Desktop | 1분+ 전환율 | 66.47% | 3/5 | 4점 ≥ 67.00% [estimated] | **+0.53%p** | MC |
| Desktop | CTR | 0.89% | 4/5 | 5점 ≥ 1.10% [estimated] | **+0.21%p** (모델 상한 0.96% → 도달 불가) | heuristic |
| Mobile | 평균 플레이타임 | 11m29s (689s) | 3/5 | 4점 ≥ 11m53s (713s) [measured] | **+24s** | MC |
| Mobile | D1 리텐션 | 10.39% | 4/5 | 5점 ≥ 12.08% [measured] | **+1.69%p** | heuristic |
| Mobile | 1분+ 전환율 | 46.42% | 4/5 | 5점 ≥ 48.00% [estimated] | **+1.58%p** | MC |
| Mobile | CTR | 3.04% | **5/5** | 최고점 | — | heuristic |

conservative Base(D 11 / M 13): Desktop `2/3/3/3`, Mobile `3/3/4/3`. conservative 모델 상한은 **Desktop 11 · Mobile 14**(D1·CTR 모두 3점 상한, 체크리스트 100%여도 D1 4.40/5.48%, CTR 0.74/2.34%) → conservative 기준 17은 모델 밖. 하한선 참고용으로만 쓴다.

**체크리스트 완성도**: D1 95% (미완료 `leaderboard` partial), CTR 96% (미완료 `localizedListing` partial).
- D1 100%(=leaderboard yes) 시 기대값: Desktop 11.42%(5점 유지) · Mobile **12.01%(4점, 5점 컷 12.08%에 0.07%p 부족)**.
- CTR 100%(=localizedListing yes) 시 기대값: Desktop 0.96%(4점) · Mobile 3.27%(5점) → 단독으로는 점수 변화 0.

### 0.3 `632d031 → acf1a00` 프로필에서 바뀐 입력

타이밍(`loadingSec` 0.86 · `firstActionSec` 0.9 · `firstRewardSec` 7.8 · `firstUpgradeSec` 8.5 · `loopSec` 55 · `nextGoalSec` 60 · `loopVariety` 0.60 · `retryFrictionSec` 1.0 · `hasFirstMissRescue` false · `sessionMilestonesMin` [])은 **632d031 2027-01-01 실측을 그대로 승계**했다. 632d031→acf1a00 사이 전투 sim·물리·밸런스 변경은 없다(vitest 해시 일치 테스트 유지). 체크리스트만 저장소 확인으로 갱신:

| 체크리스트 항목 | 632d031 | acf1a00 | 근거 (acf1a00 파일) |
| --- | --- | --- | --- |
| d1.dailyReward | no | **yes** | `src/game/sim/retention.ts` `claimCheckin` — 홈 카드 1탭, KST 1일 1회, 7일 주기 25~80코인(+3~7일 조각) |
| d1.nextReturnTeaser | no | **yes** | `nextReturnTeaser` — `Tomorrow: +N coins · Day K streak`, `Skip a day: back to Day 1`, `Next: <가까운 해금 1개>` |
| d1.streak | no | **yes** | 출석 연속 일수 + 챔피언·PvP 3연승 +20·5연승 +40코인(`winStreak`, `trackWinStreak`) |
| d1.saveStable | partial | **yes**(조건부) | `src/platform/storage.ts`·`crazygames.ts`: localStorage+`_bak` → SDK Data → 새 세이브, 시험 왕복 성공 시만 SDK Data 활성. 가짜 SDK 8상황 `e2e/cloud.mjs`·`tests/platform/storage.test.ts`. **실 CrazyGames SDK 환경 미검증 → 실패 시 partial로 내려가면 OR 37.7%** |
| ctr.illustratedKeyArt | no | **yes** | `store_assets/cover_landscape_1920x1080.png`·`cover_portrait_800x1200.png`·`cover_square_800x800.png` (AI 일러스트 + 제목만, `f5c16b9`) |
| ctr.readableThumbnail | no | **yes** | 120px 썸네일 판독 확인(`work/bf-store/covers/draft_thumbs_sheet.png`, 제목·주인공·상대 볼 구분) |
| ctr.videoHook3s | no | **yes** | `preview_landscape_1920x1080.mp4` 0s 커버 → 0.5s 홈(DAY 1 STREAK·FIGHT) → 약 1.7s 아레나 DASH·데미지 숫자 (첫 3초 프레임 직접 확인: `work/cg-sim-2027-01-02/bf/first3s.jpg`) |
| ctr.focalObject / highContrast | no | **yes** | 커버 주인공 쇠공 중앙 40%+, 어두운 대장간 대비 노란 제목·하늘색 상대 볼 |
| ctr.realGameplayVideo | no | **yes** | 30fps·h264 yuv420p·무음 17.97s(539f, 11.63MB) / 17.93s(538f, 13.92MB), 실플레이(`scale(1080×608)+클로즈업`) |
| ctr.descriptionHook | no | **yes** | `store_assets/listing.md` Short description 107자 + Description 첫 2줄 |
| ctr.localizedListing | no | **partial** | listing.md에 KO/JA/ES 번역 준비. 포털 미입력, 게임 UI 영어 단일(v0.6) → Haulerang 2027-01-01 프로필과 같은 기준 |
| d1.leaderboard | partial | partial | 서버 랭킹 없음(Elo·6티어·월간 시즌은 클라이언트 로컬), `ball_forge_ghosts` 테이블 미생성·`GHOSTS_REMOTE` 기본 꺼짐 |

### 0.4 1/1 보강 반영 확인 (전부 `acf1a00`에 실재)

| 1/1 항목 | 확인 | 근거 |
| --- | --- | --- |
| 커버 3종 · 프리뷰 2편 · `listing.md` | ✅ | `store_assets/` (ffprobe 실측 위 표) |
| Supabase 404 제거 | ✅ | `src/config.ts` `GHOSTS_REMOTE` 기본 false, `e2e/local.mjs` 외부 요청 0건. 기본 빌드 네트워크 요청 없음 |
| 개인정보 안내 | ✅ | `TEXT.ghostNotice` — 인트로 FIGHT 아래·PvP 모달·프로필·닉네임 폼(`index.html` 같은 문장) |
| 모바일 FORGE 겹침 제거 | ✅ | `layout.ts` 세로 `wallet` 별도 줄(`36+ph+7`) + smoke `wallet` 영역 검사 |
| D1 3종 (`dailyReward`·`nextReturnTeaser`·`streak`) | ✅ | `retention.ts`, `tests/sim/retention.test.ts` |
| CrazyGames SDK v3 Data 동기화 | ✅(코드) | `storage.ts`·`crazygames.ts`, `tests/platform/storage.test.ts`, `e2e/cloud.mjs`. 실 SDK 미검증 |
| 실폰·실 SDK·Supabase 실테이블 | ❌ 미검증 | §0.6 |

### 0.5 17점 경로 — 민감도 실행 결과 (realistic, seed 20261226, 4000 samples)

| 변경(프로필 레버) | D | M | P(OR) | 비고 |
| --- | --- | --- | --- | --- |
| base `acf1a00` | 14 | 16 | 39.4% | play 506 / 689s |
| `saveStable` partial (실 SDK 미검증) | 14 | 16 | 37.7% | D1 9.29 / 9.60% |
| `localizedListing` yes (설정 KO/EN + 포털 입력) | 14 | 16 | 41.6% | CTR 0.89→0.96 / 3.04→3.27 (점수 0) |
| `leaderboard` yes (원격 고스트·서버 랭킹) | 14 | 16 | 42.0% | D1 10.08→11.42 / 10.39→12.01 (0.07%p 부족→4점 유지) |
| `loopVariety` 0.65 | 14 | 16 | 40.0% | play 513 / 698s |
| `loopVariety` 0.70 | 14 | 16 | 40.5% | play 519 / 707s (713s에 6s 부족) |
| `loopVariety` **0.75** | 14 | **17** | 41.0% | play 526 / **716s → 4점** |
| `hasFirstMissRescue` true (실패 구제 1회) | 14 | 16 | 41.0% | conv 66.47→66.83 / 46.42→46.67%, play +21/+20s |
| `sessionMilestonesMin` **[2,5,8,10,12]** | 14 | **17** | 42.5% | play 548 / **734s** |
| BO5 `loopSec` 90 (55→90s 가정) | 14 | **17** | 41.3% | play 522 / **719s** |
| BO5 90 + `loopVariety` 0.68 | 14 | **17** | 42.4% | play 533 / 735s |
| + milestones | 14 | **17** | 45.6% | play 577 / 783s |
| + rescue | 14 | **17** | 47.5% | play 600 / 805s |
| + `leaderboard` yes + `localizedListing` yes | 14 | **18** | **54.0% (PASS, P50 17)** | D1 12.35 / 12.85% → M D1 5점 |
| 위 + `loopVariety` 0.75 | 14 | **18** | 55.1% (PASS) | |
| Desktop 극한(전 체크 yes·variety 1.0·rescue·milestones 1~20분·firstAction 0.3) | **14** | 18 | 57.3% | play 642 / 850s — Desktop 661s 19s 부족, conv 66.83% 0.17%p 부족 |
| conservative 동일 최선 조합 | **11** | **14** | 23.8% | conservative 모델 상한 = D11/M14 |

**결론 (건조하게)**
1. **17점은 Mobile 라인에서만 도달 가능**하다. 경로: `M16 → M17`(+1: 세션 마일스톤 또는 BO5 또는 loopVariety 0.75 중 **하나**) → `M18`(+1: `leaderboard` yes = 원격 고스트·서버 랭킹 + D1 5점) → **OR 게이트 PASS(P50 17, 54%)**.
2. **단일 가장 싼 +1점**(모델 기준): **세션 마일스톤 보상 [2,5,8,10,12]** (M 689→734s, M17, OR 42.5%). 다음 **BO5(loopSec 90)** (M17, OR 41.3%), **loopVariety 0.75** (M17, OR 41.0%).
3. **Desktop 14 → 17은 이 모델에서 불가능**: CTR 모델 상한 0.96%(5점 컷 1.10%), 전환 최대 3점, 플레이타임 3점 컷 661s까지 +155s(모든 레버 최대 642s). Desktop D1은 이미 5/5(10.08%). **Desktop 점수는 더 올릴 레버가 모델에 없다.**
4. 17점 조합의 마지막 한 칸은 **원격 고스트/서버 랭킹(leaderboard partial→yes)** 이다: 로컬만으로는 M17(OR 47.5%), 원격까지 가면 M18·OR 54.0% PASS.
5. `loopSec 90`(BO5)과 `loopVariety` 0.68~0.75, `sessionMilestonesMin`, `hasFirstMissRescue`는 **구현 후 헤드리스 재측정이 필요한 가정값**이다(현재 코드는 BO3 55s·variety 0.60 실측).

### 0.6 입력 근거와 한계 (과대 추정 금지)

- **승계(재측정 없음)**: 위 타이밍 전부 632d031 라이브 실측·헤드리스 계측(2027-01-01 `work/checklist-010/*`, `work/cg-sim-2027-01-01/bf-harness.ts`, 200시드). acf1a00은 전투 sim·물리·밸런스 변경 없음(해시 동일 테스트 유지), 번들 `138,300 B(135 KB, 6 files, 5fe0fe5)`로 로드 시간 재측정은 하지 않음(모델 2.0s 초과 감점 없음 → 점수 영향 0).
- **가정(측정 아님)**: `firstActionSec` 0.9 · `firstUpgradeSec` 8.5 · `nextGoalSec` 60 · `retryFrictionSec` 1.0 · `loopVariety` 0.60 · `failQuitProb` 0.01(arcade 기본) · `funnel.visitToLoadKeepPct` 58.07(Chroma 기준선, Ball Forge 자체 퍼널 없음).
- **체크리스트(D1·CTR)는 `low: heuristic/checklist`** — 값은 방향·순위용. `saveStable`은 실 SDK 검증 실패 시 partial로 내릴 것(그 경우 realistic OR 37.7%).
- **arcade 아키타입·컷라인은 사전 가정/Strategy 실측** — 절대값보다 개선 전후·병목 순위가 믿을 만하다.
- **미확인**: 실기기(Android Chrome·iOS Safari) 터치·사운드·프레임, 실 CrazyGames SDK Data 모듈, Supabase 실테이블 동작, 포털 실측(미출시: playtime·D1·전환·CTR 모두 없음).

### 0.7 점수표 갱신 방법

구현이 머지되면 `work/cg-sim-2027-01-02/profiles/ball-forge-acf1a00.json`을 복사해 `measuredAt`·`mechanics`·`checklist`·`evidence.notes`를 갱신하고:

```bash
node ../cg-metrics-sim/src/cli.js --profile profiles/ball-forge-<hash>.json --mode realistic --seed 20261226 --samples 4000 --target 17
node ../cg-metrics-sim/src/cli.js --profile profiles/ball-forge-<hash>.json --mode conservative --seed 20261226 --samples 4000 --target 17
```

- BO5·세션 보상·구제·파츠 강화 구현 후 **헤드리스 재측정 필수**: `loopSec`(BO5 실제 중앙값), `firstRewardSec`/`firstUpgradeSec`, `loopVariety`(판단 근거 1줄).
- 출시 후엔 포털 Basic Launch Results 값을 `measured`에 넣어 보정 오차를 확인한다.

---

## 1. 빌드 실험 루프 지도 (북극성 정렬)

```
[조립·실험]  FORGE 파츠 교체 → 히든 조합 도감 힌트 / 테스트 허수아비 5초 DPS 비교 / 프리셋 3~5개 저장
     │
[검증·대전]  BO5(5판 3선승) 프리셋 라인업 → PvP 등급 기반 매칭(같은 티어 우선) → 방어전 등록(닉네임·라인업)
     │        오늘의 아레나 변주(일일 룰) · 주간 챌린지 컵(32강 토너먼트) · 호드 챌린지(1 vs 1,000 무쌍) · 엔드게임(무한 스케일링)
     │
[결과 확인]  라운드별 승/패 + 어느 프리셋이 이겼나 · 패배 1줄 분석 + 카운터 힌트 · 방어전 전적 · 발견 도감
     │
[재조립]     [라인업 수정 후 리매치] · 카운터 힌트 추천 파츠 · 프리셋 코드 공유 · 히든 조합 실루엣 재도전
```

| 시스템 | 루프 단계 | 주로 움직이는 점수 레버 | 항목 |
| --- | --- | --- | --- |
| 세션 마일스톤 보상 | 대전(세션) | 플레이타임(+45s 모델) | P0-1 |
| 실패 구제 1회 | 대전 | 전환·플레이타임 | P0-2 |
| 설정(KO/EN·사운드) | 전 단계 | CTR(localizedListing) | P0-3 |
| BO5 + 프리셋 라인업 | 대전 | loopSec·loopVariety·플레이타임 | P0-4 |
| PvP 등급 기반 매칭 | 검증 | loopVariety·이탈↓ (원격 시 leaderboard→D1) | P1-1 |
| 방어전 등록(닉네임) | 결과 확인·재방문 | D1·콘텐츠 깊이(원격 시 leaderboard) | P1-2 |
| 무기·베이스 효과·체감 강화 | 조립 | loopVariety | P1-3 |
| 히든 조합 + 발견 도감 | 조립·재조립 | loopVariety·contentDepth·D1 | P1-4 |
| 테스트 허수아비(5초 샌드박스) | 조립 | 마찰 제로 → loopVariety | P1-5 |
| 패배 1줄 분석 + 카운터 힌트 + 리매치 | 결과 확인 | 재도전률 → 플레이타임 | P1-6 |
| 오늘의 아레나 변주(일일 룰) | 대전 | D1(매일 갱신)·loopVariety | P1-7 |
| 주간 챌린지 컵(32강 토너먼트·5연승 우승) | 대전·재방문 | D1/D7·플레이타임·contentDepth | P1-8 |
| 호드 챌린지(1 vs 1,000) — 프리셋 무쌍 실험실 | 대전(보조 모드) | 플레이타임·`loopVariety`·D7(프리셋별 최고 기록) · 쇼츠 소재 | P1-11 |
| 엔드게임(무한 스케일링·리포지) | 결과 확인 | contentDepth(이미 yes·모델 밖) → 실플레이타임 | P1-9 |
| 방어전 전적 알림 + 프리셋 코드 공유 | 결과 확인·재조립 | D1(복귀)·바이럴 | P1-10 |
| 원격 고스트·서버 랭킹 | 검증 | **leaderboard → D1 +1.34/+1.61%p** | P2-1 |

**17점 조합 권장 실행 순서**: P0-1 → P0-3 → P0-4 → **P1-8(32강 5연승 주간 토너먼트)** → **P1-11(호드 챌린지 1 vs 1,000)** → (헤드리스 재측정: loopSec·variety 갱신) → P1-1 → P1-2 → P1-4 → P1-3 → P1-5 → P1-6 → P1-7 → P1-9 → P1-10 → P2-1(원격).

**우선 대기열 명시(2027-01-02 08:09 MH)**: **`P0-4` BO5+프리셋 → `P1-8` 32강 5연승 주간 토너먼트 → `P1-11` 호드 챌린지(1 vs 1,000)**. 호드 챌린지는 P0-4 프리셋을 들고 들어가는 보조 모드라 P0-4·P1-8 뒤에 둔다.

---

## 2. P0 — 즉시 점수 점프

각 항목: **🤖 = Claude Code/`ai_gw`로 돌릴 요건**, **🙋 = MH가 직접 확인·결정**.

### P0-1. 세션 마일스톤 보상 (누적 플레이 2·5·8·10·12분) 🤖

- **진단**: 세션 시간 보상이 없다(`sessionMilestonesMin: []`). 현재 첫 15분 봇 자동 플레이에서 stage 9까지 가고 stage 10에서 5연패 후 남은 건 수집·레벨·PvP뿐. 모델에서 `sessionMilestonesMin [2,5,8,10,12]`만으로 **Mobile playtime 689→734s(4점), M 17, OR 42.5%** — 단일 가장 싼 +1점.
- **스펙**
  - `SaveData.session`: `{ date: KST, playSec: 누적 초, claimed: number[] }` (v2 세이브에 추가, 없으면 기본값). 전투(`clash`) 중 + 경기 결과·상자 모달을 보는 시간만 적립(대기·비활성 탭·오프라인 제외). KST 날짜가 바뀌면 0으로 리셋.
  - 마일스톤 5개: **2분 → 코인 40 · 5분 → 파츠 상자 1개(무료 `openBox(save, true)`) · 8분 → 조각 15 · 10분 → 코인 80 · 12분 → 상자 1개**. 각 1회, 홈/결과창에 "Play 5 min · +1 crate" 진행 칩(1줄)과 달성 팝(`happytime()`).
  - 보상은 `applyMatchResult`/`claimOffline`과 같은 경로로 지급(광고 2배 대상 아님). 한 번 받은 마일스톤은 `claimed`에 기록, 시계 역행 방어(기존 `checkin` 패턴).
  - 세션 카운터는 저장된 누적 시간에서 다시 계산(새로고침해도 이어짐). `retention.ts`에 `claimMilestone(save, now, playSec)` 순수 함수로 분리.
- **AC**
  - 2/5/8/10/12분 도달 시 정확히 1회 지급, 같은 날 재지급 0, 다음 날(KST) 다시 0부터.
  - 5분·12분 보상 상자가 무료 상자와 동일 스키마(`openBox` 결과)로 열리고, `boxesOpened`·시드 결정론 유지.
  - 전투 시뮬레이션 결과 해시 불변(보상은 전투 밖). `tests/sim/retention.test.ts`에 6개 케이스 추가.
  - 390×844·1280×720에서 마일스톤 칩이 기존 영역과 겹치지 않음(`e2e/smoke.mjs` 5해상도).
- **작업 단위**: ① `session` 세이브·`claimMilestone`·테스트 60분 ② 홈/결과 칩·팝·smoke 45분.
- **점수 기여**: realistic M 16→**17**, OR 39.4→**42.5%** (play 548/734s). conservative M 13→14, OR 18.6%.

### P0-2. 실패 구제 1회 (세션당 1회) 🤖

- **진단**: 패배 후 이어하기·구제가 없다(`hasFirstMissRescue: false`, IMPROVEMENTS "부활 광고 미구현"). 모델: 구제 true만으로 전환 +0.36/+0.25%p, play +21/+20s, OR 41.0%.
- **스펙**
  - **광고 아님(오프라인·PvP 무관)**: 세션(새로고침 기준) 당 1회, **캠페인 패배** 결과창에 `SECOND CHANCE` 버튼. 누르면 마지막 라운드를 같은 시드로 한 번 더(상대 HP는 패배 시점 비율 그대로, 내 HP는 100%) → 5초 자동 재발사. BO5면 라운드 스코어 유지.
  - 일일 고스트·주간 컵 토너먼트·PvP 랭크에는 적용하지 않음(랭킹 공정성). `save.rescue = { date: KST }`로 세션 1회 제한.
  - 실제 보상형 광고 부활은 별도·선택(현재 광고는 결과 코인 2배·오프라인 2배만).
- **AC**
  - 세션 첫 캠페인 패배에서만 버튼 표시, 사용 후 같은 세션 두 번째 패배에는 없음, 새로고침 후 1회 다시 가능.
  - 재도전 결과·보상·`wins/losses`·stage 진행이 정상 패배/승리와 동일하게 처리. 전투 시드 결정론(같은 시드 같은 결과).
  - PvP·daily·컵에서는 버튼 미노출. 테스트 5케이스.
- **작업 단위**: ① 세이브·result modal 버튼·재도전 sim 연결 60분 ② 테스트·smoke 30분.
- **점수 기여**: realistic 전환 66.47→66.83 / 46.42→46.67%, play 527/709s, OR 41.0%. 단독 점수 변화 0, **P0-1·P0-4와 묶을 때** M17~18 경로의 전환·시간을 받쳐준다.

### P0-3. 설정(Settings) 패널: KO/EN 즉시 전환 + 사운드 설정 + ⚙ 버튼 🤖

- **진단**: v0.6에서 영어 단일 UI로 전환(`strings.ts`·`data.ts` 하드코딩 영어). 사운드는 Web Audio 합성(`sfx.ts`) 15종, `SOUND` 버튼은 음소거 토글 1개뿐(마스터 gain 0.5 고정, 볼륨 조절 없음, BGM 없음). `localizedListing` partial(번역문은 listing.md에만).
- **스펙**
  - **⚙ 진입점 3곳(겹침 0)**: ① 전투 HUD — 기존 `sound` 사각형을 그대로 `⚙ SETTINGS` 버튼으로 교체(가로 `r(rx,H-60,side,52)`, 세로 `r(W-64,H-70,56,60)` — 새 사각형 추가 없음) ② FORGE 헤더 — 세로 `profile` 164→124 + ⚙ 36×30(`r(W-44,4,36,30)`), 가로 동일하게 `profile` 오른쪽 36 분할 ③ 홈 인트로 아레나 우상단 32×32(타이틀 영역 여백 확인).
  - **설정 모달**(`modal.kind='settings'`, 기존 `modalLayout` 376 사용): 언어 세그먼트 `[EN][KO]`, **SFX 볼륨 슬라이더 0~100%(10% 스텝)** + 눈금, `MUTE` 토글, `CLOSE`. 변경 즉시 반영(새로고침 없음).
  - **세이브**: `lang: 'en'|'ko'`(초기값: `?lang=` → `navigator.language`가 `ko`로 시작 → KO, 그 외 **EN**), `sfxVol: 0..100`(기본 60), `muted` 유지. 기존 `SAVE_KEY`·SDK Data 사본에 함께 저장(현재 `createSaveStore`가 세이브 JSON 전체를 복사하므로 자동).
  - **i18n**: `src/game/i18n/{en,ko}.ts` + `t(key, params)` — `strings.ts`·`data.ts`의 파츠 60종·챔피언 10종 이름/특성/태그, `index.html`의 닉네임 폼·실패 패널·로딩은 `data-i18n` 속성으로. 캔버스 재렌더 시 `lang` 참조. **키 패리티 테스트**(en·ko 키 집합 동일, 빈 값 0) + `strings.ts` 하드코딩 금지 린트(테스트로 검출).
  - **사운드**: `sfx.ts`에 `setVolume(v01)` 추가(마스터 gain = `muted ? 0 : v01`). BGM은 현재 없음 → **선택 서브 유닛**: Web Audio 8~16마디 루프 신스 BGM + `musicVol` 슬라이더(같은 모달 세 번째 줄). BGM 없이 출시해도 슬라이더는 SFX만 표시.
  - 포털 리스팅: `listing.md` KO/JA/ES 텍스트를 포털에 입력(🙋 MH) → `localizedListing` yes.
- **AC**
  - ⚙가 390×844 · 844×390 · 907×510 · 1280×720 · 370×208에서 어떤 영역과도 겹치지 않음(`smoke.mjs` 영역 등록).
  - EN↔KO 전환 시 새로고침 없이 홈·HUD·FORGE·모달·결과·닉네임 폼·실패 패널 문구가 즉시 바뀜(테스트: 전환 후 `fillText` 기록에 한국어 존재·영어 잔존 0). 새로고침·재접속 후 유지.
  - 볼륨 0/50/100에서 `master.gain` 실측 일치, MUTE 즉시 무음·해제 복원, 저장 후 재접속 유지. 
  - `?lang=ko`·`?lang=en` 우선, 기본 EN. i18n 키 패리티 100%, 하드코딩 사용자 문구 0.
  - 실기기 오디오 언락(AudioContext resume) 기존 동작 유지.
- **작업 단위**: ① i18n 골격·`strings/data/index.html` 키 이관(EN 동등성 테스트) 90분 ② 설정 모달·⚙ 3곳·볼륨·저장·smoke 75분 ③ (선택) BGM 루프 + musicVol 60~90분.
- **점수 기여**: CTR D 0.89→0.96%, M 3.04→3.27% (점수 변화 0), **OR 39.4→41.6%**. 단독 +0점이지만 17 조합(54.0%)에 포함되고, KO 리뷰·D1(체류)에 실익. 🙋 포털 KO/JA/ES 입력 완료 시 `localizedListing` yes 확정.

### P0-4. BO5(5판 3선승제) + 프리셋 라인업 (3~5개) 🤖

- **진단**: 현재 라운드 구조는 `createMatch(player, enemy, seed, roundsToWin)` — PvP·캠페인은 `roundsToWin=3`(BO3), 첫 판만 1라운드. **프리셋이 없다**: `SaveData`에 단일 로드아웃(`base/weapon1/weapon2/aura/wall` + `levels`)만 존재, FORGE는 그 한 세트만 편집. `roundEnd` 1.1초. 모델: BO5 `loopSec` 55→90s 가정 + `loopVariety` 0.68 → **Mobile 689→735s, M 17, OR 42.4%**.
- **스펙**
  - **매치 규칙**: PvP 랭크전·캠페인(2스테이지+)·데일리 고스트·주간 컵 모두 **BO5 (`roundsToWin=3` of 최대 5라운드)**. 온보딩 첫 판(stage 1·wins 0)만 1라운드 유지. 기존 `QUICK 1 ROUND` 토글은 설정의 "1-round test"로 이동(또는 폐기, 세이브 `quick` 필드는 호환 유지).
  - **프리셋 데이터**: `SaveData.presets: { id: string; name: string; base; weapon1; weapon2; aura; wall }[]` **최대 5개**, `activePreset: number`, `lineup: number[]`(최대 5, 기본 `[0,1,2]` 또는 보유 수만큼). 파츠 레벨은 기존 `save.levels` 전역 값을 그대로 쓴다(프리셋은 파츠 ID만 저장). 기본 마이그레이션: 기존 로드아웃을 `presets[0]` "MAIN"으로, 나머지 필드(`base` 등)는 `activePreset`의 미러로 유지(구 코드·테스트 호환).
  - **이름**: 1~12자, 기존 `cleanNickname` 방식(제어/양방향/제로폭 제거, 공백 트림) + 금칙어 목록. 중복 이름 허용(탭에 짧은 라벨 `P1`~`P5` + 이름).
  - **FORGE UI**: 헤더 아래 프리셋 칩 줄 `[P1 MAIN][P2][P3][+]` — 탭=활성 전환(편집 대상), 더블탭/연필=이름 편집, `+`=현재 로드아웃 복제 또는 새로 만들기(보유 파츠만). 5개면 `+` 숨김. 라인업 편집: 칩 순서대로 출전 순서(드래그 없이 탭-탭 교환, MVP).
  - **라운드 출전**: 라운드 `aim` 단계(3초 카운트다운)에 상단에 **프리셋 선택 스트립 `[P1][P2][P3]`**(현재 선택 강조, 오토 카운트다운 3초 안에 탭=교체, 미입력 시 라인업 순서대로 자동). 라운드 전환 `roundEnd` = **1.1s → 1.0s**(`ROUND_END_TICKS` 60) — 라운드 간 전환 ≤ 1.0초.
  - **동일 프리셋 연속 제한**: **같은 프리셋은 한 매치에서 최대 2회 출전**(BO5는 3승 필요 → 최소 2개 프리셋 필요, 3연속 불가). 단 **보유 프리셋이 1개인 세이브(신규·온보딩)는 제한 면제**(1개로 5라운드 가능 — 초반 이탈 차단). 자동 선택은 사용 2회에 도달한 프리셋을 건너뛴다.
  - **상대 라인업**: 내장 고스트 30명에 3개 프리셋 라인업을 결정론으로 부여(메인 빌드 + 같은 티어·거의 같은 레벨의 변형 2개; `SEED_GHOSTS`에 `lineup` 추가하되 기존 `build` 필드는 유지). 상대도 같은 2회 제한(자동 순환). 온라인 고스트 행 `build_json`은 `{ lineup: [preset...] }`로 확장, 구 단일 빌드 행은 1개 라인업으로 해석.
  - **결과 표시**: 결과 모달에 라운드 스트립 `R1 P1 W · R2 P2 L · R3 P1 W · R4 P2 W` + 스코어 `3–1` + **프리셋별 요약** `P1 2W0L · P2 1W1L` — "어느 프리셋이 이겼나"가 한눈에(다음 실험 유도).
  - **sim**: `createMatch(playerLoadout, enemyLoadout, seed, roundsToWin)` 유지 + 라운드별 로드아웃 교체 API(`setRoundLineup` 또는 `roundLoadouts` 인자). 라운드 시드 `(rng.s + round*7919) >>> 0` 유지 → 동일 프리셋 선택·시드면 결과 해시 동일. `MatchState`에 `roundLog: { round, presetIndex, winner }[]` 추가.
  - **세이브/호환**: `sanitizeSave`에 presets·activePreset·lineup 정리(없는 파츠·중복 id 드롭, 소유 파츠만). 구 세이브는 자동으로 1프리셋 세이브.
- **AC**
  - `wins[0] === 3 || wins[1] === 3`에서 종료, 최대 5라운드; 1프리셋 세이브는 5라운드 가능; 2프리셋 세이브는 같은 프리셋 3연속 불가(자동 선택·수동 선택 모두).
  - 라운드 전환 `roundEnd` 실측 ≤ 1.0s(60틱). 선택 스트립은 `aim` 3초 안에 표시·탭 시 즉시 반영, 미탭 시 자동 순서.
  - 결과 스트립·프리셋별 요약이 실제 라운드 로그와 일치(테스트).
  - 프리셋 5개·이름 편집·삭제 시 활성·라인업 인덱스 안전 재매핑(삭제 후 크래시 0).
  - 고스트 라인업이 있는 세이브에서 온라인/내장 모두 BO5 동작, `tests/sim/pvp.test.ts` 해시 케이스 갱신(밸런스 아님·규칙 변경).
  - `e2e/smoke.mjs` 5해상도: FORGE 프리셋 칩 줄·라운드 선택 스트립 영역 겹침 0.
- **작업 단위**: ① 데이터 모델·마이그레이션·sim 라운드 로드아웃·테스트 90분 ② FORGE 프리셋 UI(칩·이름·라인업) 75분 ③ 라운드 선택 스트립·결과 스트립·고스트 라인업·smoke 90분.
- **점수 기여**: realistic **M 16→17** (play 533/735s), OR 39.4→**42.4%**. conservative M 13→14 (OR 18.4%). 구현 후 헤드리스로 BO5 실제 `loopSec` 재측정 필요(55→90s는 BO3 55s의 1.6배 가정).
- **🙋**: 프리셋 최대 개수(5) · 동일 프리셋 2회 제한 · 첫 판 1라운드 예외 최종 승인, 프리셋 이름 금칙어 목록.

---

## 3. P1 — 플레이타임 · D1 · 엔드게임 (빌드 실험 엔진)

### P1-1. PvP 등급 기반 매칭 (같은 티어 우선 → ±1 폴백) 🤖

- **현재 코드 진단 (사실)**
  - `src/game/sim/ghost.ts` `matchWeight(g, rating, tier) = (1/(1+((g.rating−rating)/90)²)^1.5) × (g.tier===tier ? 1.5 : 1) + 0.002`, `pickGhost`는 병합 풀(온라인+내장 30명−본인)에서 이 가중 난수 추첨. **티어 필터·하드 캡·최근 상대 제외·연승/연패 보정이 없다.**
  - 내장 고스트 30명 티어 분포: Bronze 8 · Silver 5 · Gold 6 · Platinum 4 · Diamond 3 · Master 4 (레이팅 880~1850, 레벨 1~5).
  - 계산(현 가중식, 30명, 본인 제외 없음): 같은 티어 **67.5~89.6%**, ±1 **8.1~27.8%**, **±2 이상 1.7~5.9%**. 예: Bronze R1090 → Gold가 **4.9%**(PocketBoom 1.08%, QuartzFox 0.84% 등), Diamond R1600 → Gold **5.9%**, Master R1750 → Platinum 2.7%. +0.002 바닥 항 때문에 먼 티어도 배제되지 않는다.
  - 반복도: 상위 1명 상대 확률 **17.1~28.5%**, 상위 3명 **48.0~73.7%** (Master·Diamond에서 심함) → 같은 상대 연속 매칭.
  - 릴: `REEL_LENGTH=26`, 앞 25장은 풀 전체에서 균등 `Math.random` → 도는 동안 모든 티어 카드가 보인다. 타깃은 이미 결정, `SKIP`은 즉시 대전(리롤 없음).
  - 오프라인 방어 리포트(`offlineSim`)도 같은 `pickGhost(pool, rank.rating, rank.tier, r)`을 최대 48전, 레이팅 스윙 ±120.
  - 티어는 레이팅+누적승+승률 3조건(`resolveTier`) → 레이팅과 티어가 어긋난 상태(예: R1050·5승 = Bronze)가 존재.
- **스펙** (`src/game/sim/matchmaking.ts` 신규, pure)
  1. **후보군**: ① 같은 티어 → ② 같은 티어가 `MIN_POOL=3`명 미만일 때만 ±1 티어 확장 → ③ 그래도 없으면 ±1 유지, **±2 이상은 어떤 경우에도 배제**(하드 가드).
  2. **같은 티어 안 가중**: `1/(1+((Δrating)/60)²)^1.5` (σ 90→60), **최근 상대 2명 제외**(같은 티어 후보 ≥3일 때), **|Δrating| > 250 제외**(같은 티어 후보 ≥3일 때).
  3. **적응 보정(소폭)**: PvP 연승 ≥2 → 같은 티어 상위 50%(rating≥본인) 가중 ×1.5, 연패 ≥2 → 하위 50% 가중 ×1.5(단, -150 rating 밑으로는 안 내림). **±1 티어 확장은 하지 않음**(등급 유지).
  4. **릴**: 25장도 후보군(같은 티어 ±1) 안에서 뽑아 표시와 결과의 티어가 일치.
  5. **오프라인 방어**: 같은 등급 우선 매칭으로 48전(방어 리포트 횟수·스윙 ±120 유지).
  6. **세이브**: `pvp.recentFoes: string[]`(최대 2, `playerId`), `pvp.pvpStreak: { win, loss }`(PvP만; 기존 `winStreak`은 챔피언·PvP 합산이므로 분리). `sanitizeSave` 정리.
  7. **표시**: 매칭 카드에 티어 배지·레이팅·파워(아래 P1-2의 `power` 점수)와 활성 히든 조합 배지.
- **AC**
  - 7개 대표 상태(Bronze R1000/R1090 · Silver R1150 · Gold R1300 · Platinum R1450 · Diamond R1600 · Master R1750) × 10,000시드: **±2 이상 0%**, 같은 티어 후보 ≥3이면 같은 티어 ≥ 90%, ±1 ≤ 10%.
  - Bronze R1090에서 Gold 0%(현재 4.9%), Diamond R1600에서 Gold 0%(현재 5.9%).
  - 최근 2명은 다음 매칭에서 안 나옴(후보 ≥3) → 3회 연속 동일 상대 0%. 연승 2 후 상대 평균 레이팅 ↑, 연패 2 후 ↓(시드 고정 통계).
  - 풀 부족(같은 티어 2명 이하)에서만 ±1 폴백, 그 밖엔 없음.
  - 같은 (pool, pvp, recent, streak, rng) → 같은 결과(결정론). **전투 sim 결과 해시는 안 바뀜**(매칭만 변경).
  - 릴 25장 모두 타깃 티어 또는 ±1. `tests/sim/matchmaking.test.ts` 신규, `pvp.test.ts` 갱신.
- **작업 단위**: ① `matchmaking.ts`·가중·하드 가드·적응 보정·테스트 75분 ② 세이브(recentFoes·pvpStreak)·릴·오프라인 방어 연결·smoke 60분.
- **점수 기여**: 모델에 직접 레버 없음(체감 공정성 → 패배 좌절↓ → `loopVariety` 0.60→0.65~0.68 프록시, play +10~20s). **원격 고스트까지 가면 `leaderboard` partial→yes → D1 Desktop 10.08→11.42%(+1.34%p) · Mobile 10.39→12.01%(+1.61%p)** → BO5·마일스톤과 묶어 M 18·OR 54.0% PASS.

### P1-2. 내 캐릭터 PvP 방어전 등록 (Defense Loadout / Ghost Snapshot) + 닉네임 입력 🤖🙋

- **현재 코드 진단 (사실)**
  - **명시적 "방어전 등록" 버튼이 없다.** `ghosts.sync(save)`가 첫 `FIGHT` 이후 저장할 때마다 1.5초 debounce로 스냅샷(`ghostRow`: player_id·nickname·build_json·rating·wins·losses·tier)을 만들어 두지만, **`GHOSTS_REMOTE` 기본 OFF라 업로드는 일어나지 않는다**(`src/config.ts`, 테이블 `ball_forge_ghosts` 미생성 이력·404 제거를 위해 기본 꺼둠).
  - `offlineSim`의 "방어 리포트"는 **내 장착 로드아웃 1개**로 고스트 풀을 상대로 로컬 모의전(30분~8h, 10분당 1전, 최대 48전)을 돌리는 것 — 남이 내 빌드를 공격하는 구조가 아니다.
  - 닉네임: 랜덤 생성(`randomNickname`) + 프로필 `EDIT NICKNAME` → `index.html` 폼(`maxlength=16`, `cleanNickname`: 제어/양방향/제로폭 제거, 2자 이상). 금칙어·특수문자 필터 없음. 개인정보 안내 `TEXT.ghostNotice`는 이미 있음.
  - 세이브: localStorage+`_bak` → SDK Data → 새 세이브(`726f8fa`). `ball_forge_ghost_v1` 키에 playerId·nickname·snapshot·pool 저장.
- **스펙 — 로컬 우선, 네트워크는 토글 뒤**
  - **등록 모달**(프로필/PvP 패널의 `REGISTER DEFENSE` 버튼 1탭): ① **닉네임 입력**(`currentNickname` 미리 채움, 수정 가능) ② **방어 라인업**(프리셋 3~5개, 기본 3개; 미리보기 카드) ③ 등급 배지·레이팅·`power`(아래) ④ 안내 1줄: `"Don't use your real name, email or other personal info. Your nickname, tier and defense lineup are shown to other players."` ⑤ `[SAVE & REGISTER]`.
  - **닉네임 규칙**: **2~12자**(기존 16→12로 통일, `NICK_MAX`), 공백 트림·연속 공백 1칸, 허용 문자 `가-힣 A-Z a-z 0-9 _ - .` 및 단일 공백(그 외 특수문자 `< > & " ' ; / \` 제거). 제어/양방향/제로폭 제거(기존 `cleanNickname`). **금칙어 목록**(영문 소형 + 한글 소형, `src/game/sim/nameFilter.ts`, 소문자 비교·부분 일치) → 거부 시 `"Pick another nickname"`. 렌더는 캔버스 `fillText`/`textContent`/`.value`만 사용, `innerHTML` 금지(테스트로 검증). 비어 있으면 등록 불가(기본 닉네임 자동 대체 없음 — 랜덤 닉네임은 프로필의 `RANDOM NAME` 버튼으로 먼저 정한다). 이전 입력값은 `ghosts.nickname`으로 유지·수정.
  - **저장(로컬)**: `SaveData.defense = { registered: boolean; nickname: string; lineup: Preset[] (1~5); tier: TierId; rating: number; power: number; updatedAt: number; record: { wins: number; losses: number; lastAt: number } }` — `ball_forge_save_v1`(+`_bak`, SDK Data 사본 자동)에 저장. `REGISTER DEFENSE` 재탭 시 현재 값 미리 채워 **갱신**.
  - **power(파워 점수)**: 프리셋별 `Σ partPower(partId, lv)` — 파츠 종류 기본 점수(베이스 10·무기/몸/벽 6~10) + 레벨 `partMul(lv)` 가중, 3~5프리셋 합. 매칭 카드·방어 리스트의 등급/파워 배지에 그대로 표시. (매칭 자체는 §P1-1 티어 우선, 파워는 같은 티어 내 보조 가중·표시용.)
  - **오프라인 방어 리포트**: 등록돼 있으면 등록 라인업으로 라운드 순환(각 방어전은 라운드 1회)·미등록이면 현재 로드아웃 1개로 기존과 동일. 리포트에 `vs <닉네임>` + 내 등급/파워 배지 표시.
  - **원격(토글 뒤)**: `GHOSTS_REMOTE`(빌드 `VITE_GHOSTS_REMOTE=1`/URL `?ghostsRemote=1`)일 때만 등록 시·변경 시 `ball_forge_ghosts`에 upsert. `build_json` 스키마 확장 `{ lineup: [{base,weapon1,weapon2,aura,wall}], power, ... }` (구 단일 빌드 행은 `sanitizeGhost`에서 길이 1 라인업으로 해석). `supabase/ball_forge_ghosts.sql`에 `lineup_json`(또는 `build_json` jsonb 그대로)·`power int`·`updated_at` 갱신 트리거 추가 + **RLS 정책 메모**(현재 publishable key·익명, P2-1 참조). 실패·오프라인·404는 조용히 로컬 상태 유지(콘솔 오류 0: 세션 첫 실패에 네트워크 끄는 기존 로직 재사용).
  - **Poki/외부 요청 제한 빌드**: `GHOSTS_REMOTE=false` 기본 유지 → 네트워크 요청 0건(`e2e/local.mjs`). 라인업·전적·등록 상태는 전부 로컬에서 동작.
  - **개인정보 안내 일관성**: 기존 `TEXT.ghostNotice`(온라인 업로드 시 랜덤 ID·닉네임·빌드·레이팅·승패) 문장에 "defense lineup"을 추가하고, 등록 모달·닉네임 폼·인트로의 문구가 같은지 테스트(`tests/platform/english.test.ts`)로 확인. 원격 OFF 빌드에서는 등록 모달 안내를 `"Saved on this device"`로 바꿔 실제 업로드와 일치시킨다.
- **AC**
  - PvP 패널에서 **1탭**으로 등록 모달 진입, 닉네임 비움/<2/>12/금칙어/특수문자 → 인라인 오류·등록 차단. `<img src=x onerror=...>`, `'"><script>` 등 입력이 저장 거부 또는 문자 제거, DOM·캔버스에 태그 그대로 실행되지 않음(XSS 테스트 6종).
  - 이전 등록값(닉네임·라인업)이 재진입 시 미리 채워지고, 수정 후 저장하면 즉시 갱신. 재접속·새로고침 후 유지.
  - `GHOSTS_REMOTE=false`(기본): 등록·갱신·방어 리포트 전 과정에서 **외부 요청 0·콘솔 오류 0**. `e2e/local.mjs` 통과. 가짜 원격: 등록 변경 시 upsert 1회(디바운스), 실패 시 로컬 유지·상태 offline.
  - 매칭 카드·릴·방어 리포트·프로필에 **등록 닉네임 + 등급 배지 + 파워 배지**(+히든 조합 배지)가 그대로 노출.
  - 기존 세이브(`defense` 없음) 정상 로드, SDK Data 사본에 `defense` 포함·복구 순서 유지(`storage.test.ts`·`e2e/cloud.mjs` 확장).
  - 프리셋 1개만 있어도 등록 가능(라인업 1~5 허용).
- **작업 단위**: ① `defense` 데이터·`nameFilter`·등록 모달·닉네임 검증 UX·로컬 저장 90분 ② 방어 리포트 연결·매칭 카드/릴 배지·안내 문구 일관성·XSS/스토리지 테스트 60분 ③ (원격) SQL·upsert 어댑터·가짜 원격 e2e 45분.
- **점수 기여**: 로컬만 = 모델 직접 레버 없음(재방문·자기 빌드 검증 동기 → D1·`loopVariety` 프록시). **원격 활성(테이블 생성 + `GHOSTS_REMOTE=1`)이면 `leaderboard` partial→yes: D1 Desktop +1.34%p(11.42%) · Mobile +1.61%p(12.01%)** — Mobile 5점 컷 12.08%에 0.07%p 부족하지만, P0-1·P0-4로 playtime이 오르면(M 734s+) D1이 12.35%로 5점 → **M 18 → OR 54.0% PASS**.
- **🙋**: 금칙어 목록 최종 승인 · 닉네임 규칙(2~12자) 확정 · Supabase `ball_forge_ghosts` SQL 실행(테이블 생성)과 `VITE_GHOSTS_REMOTE=1` 배포 여부 · 원격 공개 시점.

### P1-3. 무기·베이스(파츠) 고유 효과·체감 강화 (밸런스 + Juice) 🤖

- **현재 코드 진단 (사실)**
  - **베이스 5종은 전부 단일 배율**이다(`data.ts`·`core.ts`): Heavy 피해 +25%(충돌만) · Glass 모든 피해 +45%(HP 70→105) · Iron 받는 충돌 피해 −25%+받은 피해의 20% 반사 · Vamp 피해의 18% 회복 · Speed 속도 ×1.35(HP 85→127.5). 고유 기믹·발동 연출 없음.
  - **레벨 스케일은 전 파츠 공통 선형** `partMul(lv)=1+0.12×(lv−1)`(Lv5=+48%), 베이스 HP만 `1+0.08×(lv−1)`(Lv5=+32%). 어떤 파츠를 강화해도 "같은 %"만 오른다.
  - **무기는 8가지 행동(orbit/swing/thrust/ring/gun/beam/pulse/bomb) + 공통 상태이상(poison 4dps·2.6s, burn 4dps·2s, slow)** 조합. 수치가 비슷한 무리: blade 5.5/0.45s(ramp +6%/stack, 최대 8) · dagger 2.8/0.2s · saw 1.8/0.22s · drill 2.4/0.14s → Lv1 접촉 DPS ≈ 8~17(dagger 14·blade 12.2·drill 17.1·saw 8.2)으로 행동 차이가 작다. axe 16/1.1s(넉백 0.6)·hammer 14/1.3s(넉백 1·slow 0.9)·scythe 10/0.9s(흡혈 40%)도 "느린 한 방" 축이 겹친다.
  - **연출·사운드 차별화 없음**: `fx.ts`가 이벤트 타입(kind)으로만 그리므로 blade와 saw가 같은 히트 이펙트; `sfx.ts` `play()` 15종 이름이 이벤트 타입으로 일대일 매핑(`collide→clang`, `hit≥4→slash` …) → **파츠별 소리·피치 없음**. 데미지 숫자 색은 진영별(내 피해 분홍·상대 노랑)만.
  - 참고: Resonance(body)만 `weapon ×1.2×(1+0.4×(lvOf−1))`로 레벨 연동이 있다.
- **스펙**
  - **베이스 정체성 패스(5종, 고유 기믹 1개씩 추가·배율 상향)**: Heavy — ram +25%→**+40%** + 첫 충돌 후 0.5s 넉백 내성? (초안: 넉백 +15% 추가, 무게 ×1.6 유지) / Glass — 모든 피해 +45%→**+55%**, 대신 shield 획득 −30%(유리 대포) / Iron — 받는 ram −25% 유지, 반사 **20%→30%** + 벽 반사 시 충전 1스택(작은 추가) / Vamp — 흡혈 **18%→25%**, HP 85% 이하일 때 +5%p(위기 데미지) / Speed — 속도 ×1.35→**×1.45**, 첫 발사 후 1.5s간 첫 충돌 뎀 +20%(기습). (수치는 밸런스 시트로 확정, 전부 `data.ts`·`core.ts` 상수)
  - **무기 고유 축 강화(예시, 20종 전수 시트 첨부)**: blade ramp 상한 8→**12**·스택당 +6%→**+8%** / axe 넉백 0.6→**1.0**(헤비 스턴 0.3s) / hammer slow 0.9→**1.4s** / saw 출혈 poison 2→**4** / dagger 3타마다 확정 크리(×1.6) / drill 관통 + 방어 20% 무시 / shuriken 3→**5-way** / boomerang·chakram 귀환 시 뎀 +50% / lance 밀치기 벽 충돌 시 추가 뎀 / laser 관통 + 첫 적중 ×1.5 / plasma 관통·폭발(작은 광역) / frostorb 빙결 정지 0.4s / fireball 폭발 광역 20 / harpoon 견인 + 내 다음 충돌 ×1.3 / bomb 2차 폭발(작은) / shock 3연쇄 번개 / turret 3연발 / scythe 흡혈 40%→45% + 처치 시 회복 / spike 독 4→6. **원칙**: 모든 무기는 "수치 축 1 + 고유 축 1"을 갖고, 고유 축은 레벨에 따라 `1+(0.15~0.2)×(lv−1)`로 성장.
  - **Juice 차별화(렌더·사운드만, sim 불변)**: 무기/베이스별 히트 색(`data.ts` color 재사용)·팝 크기(고유 발동 ×1.3)·짧은 트레일·충격파 링; `sfx.ts`에 `play(name, { pitch })` — kind·파츠별 피치(±6반음)·레이어 추가(예: saw=고음 긁힘, hammer=저음 쿵); 데미지 숫자: 무기 히트는 파츠 색·고유 발동은 굵게+외곽선; 고유 발동 순간 **30~50ms 마이크로 히트스톱**(렌더 타임 스케일만, 60Hz sim 틱·해시 불변 확인).
  - **밸런스 가드(자동 점검)**: `scripts/balance_sim.mjs` — 파츠 60종 라운드로빈 대전(고정 시드 200개, 3선승)으로 (a) 전체 승률 45~55% 밖 파츠 목록, (b) 상위 20개 조합 승률 **60% 초과 시 실패(exit 1)**, (c) 4슬롯 조합 1,000개 랜덤 샘플 승률 분포 출력. 테스트/CI에서 실행. OP 조합은 트레이드오프(느린 발사·낮은 HP·조건부)로 깎고 재실행.
- **AC**
  - 20무기·5베이스 각각: 고유 축이 시뮬에서 실제로 발동(이벤트·수치 로그 테스트), "수치만 바꾼 무기 0개".
  - `balance_sim`: 최고 조합 승률 ≤ 60%, 파츠 승률 45~55% 밴드(예외 목록은 문서화), 시드 고정 결정론.
  - 히트스톱·트레일이 sim 결과(해시·승패·틱)를 바꾸지 않음(렌더 전용 테스트).
  - 사운드: 파츠 kind별 피치 차이 실측(테스트 훅 `sfx.lastPitch`), 0 볼륨·MUTE 동작.
  - `tests/sim/parts.test.ts` 60종 전수 갱신, 5해상도 smoke.
- **작업 단위**: ① 베이스 5종 + 무기 20종 수치·고유 축 시트 구현 + 테스트 90분 ② juice(색·트레일·충격파·피치·숫자·히트스톱) 75분 ③ `balance_sim` 구축·OP 조정 라운드 60분.
- **점수 기여**: `loopVariety` 0.60→0.70~0.75(판단 — 실측 아님). 단독 **loopVariety 0.75 → play 526/716s → M 17, OR 41.0%**; 다른 항목과 묶으면 기여. (모델의 직접 레버는 `loopVariety`뿐.)

### P1-4. 히든 조합(Hidden Synergies) + 발견 도감(Codex) 🤖

- **스펙**
  - **레시피 구조**: `src/game/sim/synergy.ts` — `{ id, name, requires: { base?; weapon1?; weapon2?; aura?; wall? }, minLv?, effect }`. `Loadout`에서 요구 슬롯이 모두 일치(부분집합)하면 활성. `Loadout.effects`는 순수 함수 `synergyOf(loadout)`로 계산(sim에 플래그 주입, 결정론).
  - **MVP 6종(기존 파츠 조합만)**
    1. `MOLTEN_HEAVY` "Molten Heavy" — Heavy + fireball (+ body flamecloak 또는 wall firetrail): ram·무기 화염 피해에 burn 6dps·3s 추가, 화염 중첩 시 폭발 20.
    2. `FROST_ANVIL` "Frost Anvil" — Iron + frostorb + icemantle: 빙결 대상에게 주는 첫 ram 피해 ×1.5.
    3. `BLOOD_SAW` "Blood Saw" — Vamp + saw + vampaura: saw 독(출혈) 피해의 60%를 회복.
    4. `STORMBALL` "Stormball" — Speed + shock + (wall lightning 또는 body coil): 벽 반사마다 다음 충돌에 번개 8(3연쇄).
    5. `GLASS_LANCE` "Glass Lance" — Glass + plasma + (body mirror 또는 aura resonance 없이): plasma 관통 시 뒤 대상에게 50% 스플래시, 대신 받는 피해 +10%.
    6. `SPIKE_FORTRESS` "Spike Fortress" — Heavy + spike + (aura thorns/wall shockwave): 피격 시 가시 반사 2배·넉백 0.5.
  - **발견 도감(CODEX)**: FORGE 탭/홈 칩 → 도감(6칸). 미발견: **실루엣 + 한 줄 힌트**(`"Fire + a heavy ball?"`, `"Ice + an iron ball?"` … KO/EN 키). 발견: 이름·효과·달성 횟수. **최초 발견 축하 팝**(전용 FX·`happytime()`) + 코인 100·배지. 세이브 `discoveries: string[]`(v2 추가·sanitize: 알려진 id만). 재발견 시 카운트만 +1.
  - **노출**: 매칭 카드·방어전 리스트·프로필·결과 모달에 활성 히든 조합 배지(작은 아이콘+이름). KO/EN i18n 키. SDK Data 사본 자동(세이브 JSON).
- **AC**
  - 6종 각각: 정확한 조합에서만 활성(부분 일치 오탐 0), 시뮬 효과 수치 로그 테스트, 결정론 유지.
  - 최초 발견 1회만 보상·팝업, 재발견 카운트 증가, 세이브 왕복 유지.
  - 힌트 문구는 정답 파츠 이름을 직접 노출하지 않음, KO/EN 키 패리티.
  - `e2e/smoke.mjs` 도감 화면 5해상도 겹침 0.
- **작업 단위**: ① `synergy.ts` 6종·sim 효과·테스트 90분 ② 도감 UI·힌트·발견 팝·배지·i18n 75분.
- **점수 기여**: `loopVariety`·`contentDepth`(이미 yes, 모델 밖) → **빌드 실험 반복 → 평균 플레이타임·D1**(모델 프록시: loopVariety 0.68~0.75).

### P1-5. 테스트 허수아비 (5초 샌드박스) 🤖

- **스펙**
  - **진입**: FORGE 하단/정보 영역의 `TEST DUMMY` 버튼 1탭 → 매치 진입 없이 **5.0초(300틱) 샌드박스**.
  - **sim**: `dummyRun(loadout, seed)` — 허수아비 `iron` 베이스·HP 고정(예: hpScale로 500)·무기/몸/벽 없음·이동 정지(또는 왕복). `createSim` 재사용, 300틱 실행 후 통계 반환: 총 피해·DPS·파츠별 발동 횟수(proc)·상태이상 틱·**히든 조합 발동 횟수**. 렌더는 실제 아레나 FX 그대로.
  - **비교 UI**: 결과 시트에 `DPS 84.2 · procs 37 · combo MOLTEN HEAVY ×4`, 직전 측정과의 델타(`+18% DPS`), 파츠 교체 후 `COMPARE AGAIN` 1탭. 보상·코인·전적·세이브 진행 없음(부작용 0). `__bf` 테스트 훅 `dummy()`.
- **AC**
  - 정확히 5.0초(300틱), 같은 로드아웃·시드 → 같은 통계(결정론). 5해상도 smoke. 소요 ≤ 300ms(중급 기기 체감 기준, 로직은 동기 300틱).
  - 코인·승패·stage·랭크·세이브 변화 0(테스트).
- **작업 단위**: ① `dummyRun`·통계·테스트 60분 ② FORGE 버튼·결과 시트·비교 델타·smoke 60분.
- **점수 기여**: 모델 밖(빌드 실험 마찰 제로 → `loopVariety`·플레이타임 프록시).

### P1-6. 패배 1줄 분석 + 카운터 힌트 + `[라인업 수정 후 리매치]` 🤖

- **스펙**
  - **분석기** `src/game/sim/defeat.ts`: 매치 종료 시 sim 통계에서 **패인 1줄** 생성(규칙 기반·KO/EN). 입력: 내/상대 로드아웃·파츠, 피해 종류별 합(`collide`/`weapon`/`dot`/`explode`/`reflect`), 상태이상 업타임, 실드·회복량, 평균 접촉 거리·사거리 초과 여부, 라운드별 승패. 규칙 예: `"Their melee (Blade + Dagger) out-ranged your gun build"` · `"62% of your damage came from rams — Heavy bonus"` · `"Their shield soaked 48"` · `"You never triggered your wall"`. 최대 2문장.
  - **카운터 힌트**: 1개 추천 실험(예: `"Try: Iron base or a wall part to blunt melee"`), 해당 파츠가 보유면 FORGE 그 카드로 1탭 이동.
  - **동선**: 결과 모달에 `[EDIT LINEUP]`(프리셋 편집/라인업 수정으로 이동) · `[REMATCH]`(같은 상대·새 시드) · `[FORGE]`. BO5·캠페인 패배 모두.
- **AC**
  - 5가지 대표 패배 시나리오(근접 상대·방어 상대·원거리 상대·상태이상·라운드 시간패)에서 문장이 비지 않고 사실과 일치(피해 로그 기반 단위 테스트).
  - 생성 < 50ms, 시뮬 결과·해시 변경 0. KO/EN 키. `[EDIT LINEUP]`→편집→`[REMATCH]` 2탭 이내.
- **작업 단위**: ① `defeat.ts` 규칙·통계 수집·문장 테스트 75분 ② 결과 모달 분석 줄·버튼 동선·i18n·smoke 45분.
- **점수 기여**: 모델 밖("왜 졌는지" 마찰 제거 → 재도전률·`loopVariety` 프록시).

### P1-7. 오늘의 아레나 변주 (일일 룰 1개) 🤖

- **스펙**
  - **룰 소스** `src/game/sim/dailyRule.ts`: KST 날짜 시드(`dateKey`)로 10~14개 룰 중 1개 결정론 선택(모든 플레이어 동일, 날짜가 바뀌면 변경). 예: `RECOIL +40%`(넉백 강화) · `HEAVY META`(질량 패널티 없음/Heavy speed 보정) · `FAST WALLS`(벽 기믹 쿨다운 −30%) · `TOXIC DAY`(독 +50%) · `NO SUDDEN DEATH`(18초 폭주 없음) · `TINY SHIELD SURGE`(쉴드 +30%) · `SLOW TIME?` 등.
  - **적용 범위**: 캠페인·PvP 랭크·데일리 고스트·주간 컵 **양쪽 대칭 적용**(`createMatch` 옵션 `rule`), HUD에 `TODAY: <룰 이름>` 1줄, 결과 모달에도 1줄. 랭크 Elo는 그대로.
  - **역할 구분**: 일일 = **소규모 변주 1개**(오늘의 최적 빌드 갱신, D1). 주간 컵(P1-8) = **테마 토너먼트**(큰 이벤트·트로피)로 분리.
- **AC**
  - 같은 날짜 → 같은 룰(결정론), KST 자정 전환, 10~14개 룰 회전(연속 같은 룰 없음).
  - 룰 적용 시 양쪽 로드아웃에 동일 상수 적용·sim 해시는 룰 포함 시드로 고정. 룰 없는 날/미적용 경로 기존 해시 불변.
  - 홈 카드·HUD·결과 모달에 룰 1줄 표시, 5해상도 겹침 0.
- **작업 단위**: ① `dailyRule.ts`·sim 훅(넉백·쿨다운·속도·독 등 6~8개 룰)·테스트 75분 ② HUD/홈/결과 표시·i18n·smoke 45분.
- **점수 기여**: `dailyChallenge`는 이미 yes → 모델 직접 점수 없음. **D1(매일 다른 아레나 → 재방문 이유)·`loopVariety`** 프록시.

### P1-8. 자동 순환 주간 챌린지 컵 — 32강 토너먼트 (5연승 우승, 매 경기 BO5) 🤖🙋

- **컨셉**: 운영 부담 0% — 서버 이벤트 없이 **클라이언트 ISO 주차 시드(KST 월요일 00:00 기준)로 4~6개 테마가 자동 순환**하는 주간 토너먼트. 32명이 토너먼트 브래킷으로 붙어 **32강 → 16강 → 8강 → 4강 → 결승**, 내 경기는 **매 라운드 BO5(프리셋 라인업 출전)**, **5연승하면 우승**.
- **테마(6종 순환 예시)**: `LIGHTWEIGHT CUP`(Speed/Glass 등 경량 베이스만 출전) · `HEAVY CRUSH CUP`(Heavy/Iron·질량 우대 룰) · `HIDDEN SYNERGY CUP`(히든 조합 활성 시 보너스·조합 도감 발동 강제 아레나) · `NO-COST EXPERIMENT CUP`(모든 파츠 Lv1 고정·전 파츠 대여 해금 → 빌드 실험장) · `WALL MASTERS CUP`(벽 기믹 강화·벽 없음 출전 불가) · `ONE WEAPON CUP`(무기 1칸 고정). ISO 주차로 선택(6주 주기, 연속 중복 없음).
- **대진 생성(오프라인 완전 동작)**: 주차 시드 rng로 ① 내 시드 32명 브래킷 생성 ② 31명 상대는 내장 고스트 30명 + (등록된) 방어전 고스트 풀에서 **등급 맞춤 배치**(같은 티어 → 부족 시 ±1, 라운드가 올라갈수록 티어·파워 상향: 32강 ≈ 내 티어 −1~0, 결승 ≈ +1). ③ 각 상대는 BO5 프리셋 라인업(§P0-4) + 테마 룰. 서버 없이 같은 주차면 모든 플레이어가 같은 브래킷·같은 상대를 만난다.
- **브래킷 UI·시각 디자인** (모바일 세로 390×844 기준 먼저, 가로 1280×720 별도 레이아웃)
  - **세로 — 상단 진행 바**: `32 → 16 → 8 → 4 → FINAL` 5단계 스텝 바(현재 단계 강조색·지난 단계 체크·남은 단계 회색, 내 승수 5칸 점). 화면 최상단 1줄(높이 36~44), 그 아래 현재 라운드 헤더(`QUARTER-FINAL · BO5 · BEST OF 5`).
  - **세로 — 내 위치 중심 줌인 브래킷**: 내가 속한 서브트리만 크게 보이는 **포커스 뷰**(현재 라운드: 내 상대 카드 1장 + 다음 상대 후보 2장을 좌우 대칭 연결선으로), 오른쪽 위 `[MINIMAP]` 토글로 **전체 32강 압축 뷰**(왼쪽 16명 → 오른쪽 16명이 중앙 결승으로 모이는 5열, 각 노드 8×8 점·내 경로만 굵은 금색 선·지금까지 이긴 상대는 체크) 전환. 기본은 포커스 뷰.
  - **내 경로 하이라이트**: 32강부터 결승까지 내가 지나온 선은 굵은 금색(발광), 탈락·다른 경기는 흐린 회보라, 미래 경로는 점선. 현재 상대 노드에 `YOU` 핀.
  - **상대 카드**: 닉네임(크게) · **등급 배지**(6티어 색·아이콘) · **파워 배지** · **핵심 파츠 4~5개 아이콘 미리보기**(무기 2·몸·벽·베이스, `drawPartIcon` 재사용) · **활성 히든 조합 배지**(이름·아이콘) · 프리셋 라인업 이름 3개. 카드 안 모든 글자는 기존 12 가상 px 하한 규칙.
  - **가로 1280×720 — 좌우 대칭 풀 브래킷**: 왼쪽 절반 16명(32→16→8→4→준결), 오른쪽 절반 16명(미러), 가운데 **결승 + 트로피 실루엣**(우승 시 금색 점등). 각 노드 = 미니 카드(닉네임·티어 색 점·파워), 내 경로 금색. 모바일 세로와 같은 상태 모델(`bracketView`) 공유.
  - **연출(Juice)**: ① 매치 승리 → 결과 모달 닫힘과 동시에 **대진표 선이 내 노드에서 다음 라운드 노드로 차오르는 애니메이션**(0.6~0.9s 곡선/직선 성장, `lineTo` 진행률 + 금색 파티클), 다음 상대 카드가 살짝 튀며 등장. ② **결승 진출 시** 배경·조명 톤 전환(붉은 대장간 → 금빛 스포트라이트, 아레나 테두리 발광). ③ **5연승 우승 세레모니**: 트로피 상승 + 컨페티(금·주황 40~60개, 1.5s) + `WEEKLY CHAMPION · <테마>` 배너 + **주간 한정 배지**(`CUP_<theme>_<YYYY-Www>`) 획득 팝 + `happytime()`. ④ 탈락 시엔 톤 다운 + 패배 1줄 분석 카드.
  - **성능**: 브래킷·컨페티는 정적 레이어를 오프스크린 캔버스 1장에 캐시하고 애니메이션 중 변하는 요소(선 진행률·파티클·하이라이트)만 매 프레임 그린다. 대진표 화면은 sim을 돌리지 않는다.
- **진행·저장(D1/D7)**: `SaveData.cup = { weekId, themeId, seed, round (0~4), alive: boolean, wins: number, bracket: { round, opponents: [...] }(생성 결과 또는 seed로 재계산), checkpointRound, bestRound, badges: string[], attempts: { date, used } }` — localStorage + SDK Data 사본. **중간 저장·이어하기**: 32강만 이기고 나가도 다음 날 16강부터 이어서 결승 가능(주차가 바뀌면 새 컵, 지난 주문 기록만). 진행 중 컵은 홈에 작은 칩 `WEEKLY CUP · R16`으로만 표시(첫 화면 복잡도 최소 — 아레나 진입 후/홈 하단 칩, 초반 전환율 방해 0).
- **보상**: 라운드 돌파마다 소액 코인(예: 32강 승 40 · 16강 60 · 8강 90 · 4강 120), **우승 시 주간 트로피 + 한정 배지**(`CUP_<theme>_<YYYY-Www>`) + 코인 300·조각 30. 배지는 프로필·방어전 카드에 표시. 주 1회 우승 보상(재도전 시 배지 중복 없음).
- **중도 탈락 규칙(명시)**: 탈락 시 ① **패배 1줄 분석 + 카운터 힌트**(P1-6) 표시 ② **체크포인트 재도전**: 같은 주차에 한해 **광고 부활 1회(선택형 보상형 광고, 실패 시 무료 체험 — 기존 `rewarded` 패턴)** 또는 **체크포인트(그 라운드 시작)부터 재도전 1회/일** (일일 시도 제한: 하루 1회 체크포인트 재도전, 우승 보상은 주 1회). 처음부터 다시는 무제한(연습). ③ 광고 없는 빌드·오프라인은 무료 체크포인트 1회만.
- **향후 서버**: `cup_scores`(week_id, player_id, nickname, round, wins, time) 테이블로 주간 별도 리더보드 — 지금은 로컬 기록만, `GHOSTS_REMOTE`와 같은 토글 뒤.
- **역할 구분**: 일일 변주 = 매일의 작은 룰 1개(빌드 갱신). 주간 컵 = 32강 토너먼트 테마 이벤트(트로피·배지·브래킷).
- **AC**
  - ISO 주차(KST 월요일 00:00 경계) 계산 테스트: 일요일 23:59 vs 월요일 00:00 다른 주차. 같은 주차 → 같은 시드·브래킷·상대(결정론). 테마 6개 순환, 연속 중복 0.
  - 5경기(32→16→8→4→결승) 각 BO5, 5연승 시 우승 처리, 지면 alive=false. 상대 31명 전원 생성(중복 0, 내 티어 기준 ±1 이내, 라운드별 티어 상승).
  - **중간 저장**: 32강 승리 후 새로고침·재접속 → 16강부터 이어짐(SDK Data 복구 포함). 주차 변경 시 새 컵 자동 시작, 지난 주 배지·기록 보존.
  - 탈락 후: 광고 부활 1회(광고 가능 환경) / 체크포인트 재도전 일 1회 / 처음부터 무제한. 우승 보상·배지 주 1회.
  - **브래킷 UI 겹침·잘림 0**: 390×844 · 844×390 · 907×510 · 1280×720 · 370×208 — `e2e/smoke.mjs`에 `cup-stepbar`·`cup-bracket`·`cup-card`·`cup-minimap` 영역 등록, 영역 간 겹침 0·가로 85% 압축 0·12 가상 px 하한·노드 텍스트 잘림 0. 390×844에서 32강 압축 뷰가 스크롤 없이 한 화면에 들어옴.
  - **60fps**: 브래킷 화면·선 차오름·컨페티·톤 전환 중 프레임 간격 p95 ≤ 16.7ms(데스크톱 Chromium 1280×720·390×844 헤드리스 실측, 3회 중앙값), 장면 전환 중 sim 틱 0·긴 작업(>50ms) 0. 컨페티 입자 상한 60개.
  - 세로·가로 모두 포커스 뷰↔미니맵 토글, 내 경로 하이라이트가 실제 진행 상태(`round`·`bracket`)와 일치(테스트).
  - 오프라인·`GHOSTS_REMOTE=false`에서 외부 요청 0. `tests/sim/cup.test.ts` 신규.
- **작업 단위**: ① `cup.ts` — 주차/테마 시드·브래킷 생성·진행·보상·세이브·테스트 90분 ② 세로 포커스 뷰·상단 5단계 바·상대 카드(티어/파워/파츠·히든 조합 아이콘)·미니맵 토글 90분 ③ 가로 1280×720 좌우 대칭 풀 브래킷 + 선 차오름·결승 톤 전환·우승 트로피·컨페티 세레모니 90분 ④ 체크포인트/광고 부활·일일 시도 제한·복귀 테스트·smoke 겹침/60fps 측정 60분.
- **점수 기여**: 모델 직접 레버 없음(`dailyChallenge` yes 유지). **D1/D7(다음 날 결승 이어하기·주간 한정 배지)·평균 플레이타임(5판×5경기 + 재도전)·contentDepth(모델 밖)** — "3시간 마스터" 이후 주간 목표 제공.
- **🙋**: 테마 6종 이름·룰 · 보상 수치 · 체크포인트 재도전 횟수/광고 부활 여부 · 배지 디자인 최종 승인.

### P1-9. 엔드게임: 무한 스케일링 · 리포지(프레스티지) 🤖🙋

- **진단(플레이어 피드백 2027-01-01)**: **"너무 재밌음. 근데 3시간 정도 하니 마스터함"** — 챔피언 10스테이지·PvP Master 티어·파츠 60종을 3시간에 다 해금하면 남는 목표가 없다. 봇 첫 15분에 stage 9까지 가고 stage 10에서 5연패 후 남은 건 수집·강화뿐.
- **스펙**
  - **무한 챔피언 래더**: stage 11+ 를 `CHAMPIONS` 이후 결정론 생성(이름 풀 + 프리셋 라인업 5개 + `hpScale/dmgScale` ×1.06^초과단계 + 매 5단계 새 룰 1개). 결과 모달 `STAGE 11 … ENDLESS` 표시. 상한 없음(100단계까지 테스트).
  - **리포지(프레스티지)**: stage 10 돌파 후 FORGE에서 1택 — 캠페인 진행(stage)을 1로 되돌리고 **`forgeRank +1`**(영구: 코인 보상 +10%/랭크, 파츠 상한 Lv 5→+1/랭크, 최대 Lv 10) + 리포지 전용 배지. `save.forgeRank`, `maxLevel()` 파생.
  - **엔드게임 랭크**: PvP Master 위 "Forge Legend" 점수(승리 시 +1성) 또는 주간 컵 트로피 누적을 프로필에 표시.
  - 밸런스: 무한 단계는 `hpScale/dmgScale` 선형 증가 + 하드 상한(×4)으로 무한 발산 방지, 100단계 자동 플레이 테스트.
- **AC**
  - stage 11+ 결정론(이름·라인업·스케일), 100단계까지 예외 0, 매치 35초 상한 유지.
  - 리포지 1회당 `forgeRank` 1, 보상·상한 적용, 세이브 왕복·구 세이브 호환.
  - 캠페인 10단계 클리어 → 리포지 버튼 노출 1탭.
- **작업 단위**: ① 무한 챔피언 생성기·테스트 75분 ② 리포지·forgeRank·FORGE UI·smoke 75분.
- **점수 기여**: `contentDepth`는 이미 yes(모델 추가 점수 없음). 실플레이 평균 플레이타임·D7 목표("3시간 마스터" 이후 몇십 시간 목표).

### P1-10. 방어전 전적 알림 + 프리셋 코드 공유 🤖

- **스펙**
  - **방어전 전적 알림**: 프로필/홈에 `DEFENSE 12W 4L · last 2h ago` 배지 + 복귀 시 방어 리포트(기존 오프라인 리포트)에 **등록 라인업 프리셋별 결과**(`MAIN 5W1L · RUSH 2W2L`)와 등급 변화 표시. 로컬 시뮬 폴백(원격 OFF)에서도 동작, **원격 ON이면 실제 내 고스트를 공격한 결과**(Supabase `defense_record` 또는 고스트 행 `wins/losses` 증분)를 반영. 새 방어전이 있으면 홈에 점 1개(과하지 않게).
  - **프리셋 코드 공유**: 내 BO5 라인업(프리셋 1~5개)을 **1줄 문자열 코드**로 복사/불러오기. 형식 `BF1.<base64url>` — JSON `{ v:1, p:[{ b, w1, w2, a, wl, n? }] }`(파츠 ID만, 레벨·코인 제외). 길이 ≈ 3프리셋 90~130자, 상한 400자. UI: FORGE 프리셋 줄 `SHARE` → `COPY CODE` / `IMPORT CODE`(입력 1칸).
  - **파싱 안전 검증(필수)**: ① 접두 `BF1.` ② 길이 ≤ 400 ③ base64url 문자셋 `[A-Za-z0-9_-]`만 ④ `JSON.parse` try/catch ⑤ plain object·presets 배열 ≤5 ⑥ 모든 파츠 ID를 `BASE_IDS/WEAPON_IDS/AURA_IDS/WALL_IDS` 화이트리스트로 `pick`(미허용은 그 프리셋 거부) ⑦ 이름은 `cleanNickname`(제어·양방향·제로폭 제거, 1~12자)으로만 ⑧ 숫자·기타 필드 무시. 렌더는 캔버스/`textContent`만. 오류는 `"Invalid preset code"` 1줄.
  - 코드는 **네트워크 없이** 동작(클립보드 `navigator.clipboard` 실패 시 선택 텍스트 표시).
- **AC**
  - 방어 리포트: 등록 라인업 프리셋별 승/패가 실제 시뮬 로그와 일치, 새 방어전 없으면 알림 0, 원격 mock에서 실전적 반영.
  - 코드: 1~5프리셋 왕복 `import(export(x)) === x`(파츠 ID), 잘못된 입력 12종(빈 문자열·잘린 base64·거대 길이·비배열·미허용 ID·`<script>` 이름·`__proto__` 키 등) 예외 없이 거부 또는 무해 처리, XSS 0.
  - 미보유 파츠 코드 불러오기: "미보유 파츠 N개 — 보유분만 가져오기" 안내(또는 거부).
- **작업 단위**: ① 코드 export/import·검증·퍼즈 테스트 75분 ② 방어 전적 배지·리포트 프리셋별 줄·복귀 알림 60분.
- **점수 기여**: 모델 밖(복귀 알림 → D1, 코드 공유 → 커뮤니티·바이럴 → 신규 유입).

### P1-11. 호드 챌린지 (Horde Challenge: 1 vs 1,000) — 프리셋 무쌍 실험실 🤖🙋

- **컨셉**: `Ball of Ages` 릴스(`facebook.com/reel/3326653737534905`, "1 BALL vs 10,000 FOES")에서 **영감만 받아 볼포지식으로 재구성한 보조 모드**. 내가 저장한 **프리셋 중 아무거나 하나**를 들고, 십자(+) 아레나 4개 게이트에서 쏟아지는 적 떼를 상대로 **1 vs 1,000**(스트레치 `10,000` 엔드리스)을 버텨내는 **AoE·오비트·관통·흡혈·스핀 무쌍 빌드 실험실**이다. 북극성 **"빌드 실험을 하면서 시간을 보내게 만드는 게임"**에 정렬한다.
- **일정·우선순위 (명시)**: **`P0-4` BO5+프리셋 → `P1-8` 32강 5연승 주간 토너먼트 → `P1-11` 호드 챌린지(1 vs 1,000)**. 2027-01-01 플레이어 피드백 **"너무 재밌음. 근데 3시간 정도 하니 마스터함"**에 대한 두 번째 응답(P1-9 엔드게임 무한 스케일링과 함께 "마스터 이후에도 할 것" 축). 선행 의존: **P0-4**(`save.presets`·`activePreset`) 필수, **P1-10**(`BF1.` 공유 코드 — 공유 버튼), **P1-4**(히든 조합 — 호드에서도 활성), **P1-3**(파츠 고유 효과·Juice 수치 그대로 사용).
- **왜 볼포지인가 (1v1 PvP와 역할 분담)**: 기존 PvP·캠페인·주간 컵은 1:1 단일 타깃의 카운터·라인업 실험이다. 호드는 **다수 대상 상호작용**(광역 반경·오비트 회전수·관통 수·처치 시 회복·연쇄)을 숫자로 검증하는 실험실 — "이 프리셋, 호드에서 몇 마리 썰지?"가 프리셋마다 새 비교 축이 된다. **레퍼런스의 2버튼 랜덤 등급 뽑기가 메인 루프를 대체하지 않는다** — 메인 빌드는 내 프리셋·파츠 레벨·히든 조합이고, 버튼은 판 안 임시 강화 2칸뿐이다.
- **현재 코드 진단 (사실)**
  - 전투 sim은 1v1 전용이다: `createMatch(player, enemy, seed, roundsToWin)`가 `BallEntity` 2개(내 공·상대 공)와 투사체로만 돌고, 다중 적 엔티티·스폰 큐·처치 카운터가 없다(`src/game/sim/core.ts`·`match.ts`).
  - 아레나는 600×600 정사각 6×6 타일(`physics.ts` `ARENA=600`, `render/arena.ts`), 공 r56. 무기 20종의 행동 8종(`orbit/swing/thrust/ring/gun/beam/pulse/bomb`) — 광역·회전·관통 계열 파츠와 몸·오라·벽 20종씩은 이미 있다(`data.ts`). 다만 모든 판정은 "상대 공 1개" 기준이다.
  - P0-4 이전에는 프리셋 자체가 없다(단일 로드아웃). `fx.ts`·`sfx.ts`(15종)는 이벤트 kind 기반이라 호드용 이벤트·사운드 큐를 추가해야 한다. `window.__bf` 테스트 훅·5해상도 smoke(`e2e/smoke.mjs`)·KO/EN i18n(`TEXT`/`t()`)은 P0-3에 이미 있다.
- **스펙**
  - **진입점**: 홈 인트로에 모드 칩 1개 `HORDE CHALLENGE · 1 vs 1,000`(작은 칩, 첫 화면 복잡도 최소). 탭 → 프리셋 선택 시트(저장 프리셋 1~5개 카드, 기본 `activePreset`, 카드에 `BEST 1,204` 표시) → `[START]`. 진입 2탭 이내. 캠페인 stage·PvP 레이팅·일일 고스트·주간 컵과 독립(랭크·전적 변화 0).
  - **아레나 — 십자(+) + 4게이트**: 월드 900×900, 중앙 광장 400×400, 상·하·좌·우 복도(폭 220·길이 250), 벽·기둥은 기존 `walls.ts` 충돌 재사용. 게이트 4곳 = 복도 끝(상 (450,0) · 하 (450,900) · 좌 (0,450) · 우 (900,450)). 카메라는 중앙 광장 고정 + 게이트 방향 화살표·스폰 경고(세로 390×844는 광장 정사각 + 4방향 게이트 마커).
  - **적(호드) 모델**: `HordeFoe { id, kind, x, y, vx, vy, r, hp, maxHp, speed, dmg, state }` — 종류 4(`grunt` 약한 다수 · `runner` 빠름 · `brute` 느린 탱커 · `mini-boss` 100·250·500·1,000 처치 구간 1마리). 게이트에서 스폰해 내 공으로 직진(추격), 접촉 시 내 HP 감소. 내 공은 기존 60Hz 결정론 sim(`dt` 고정)과 같은 틱으로 갱신, **새 난수 없이 시드 rng**(`seed = hash(presetFingerprint, runIndex)`).
  - **전투 — 내 프리셋 그대로**: 베이스 5종·무기 2·몸·벽·히든 조합(P1-4) 효과를 **1v1과 동일 수치로** 사용한다. 무기 행동을 다중 적에게 적용: `orbit`/`swing`/`ring`/`pulse`/`bomb` = 반경·호 안의 모든 적, `gun`/`beam`/`thrust` = 직선상 첫 적(관통 파츠는 관통), `scythe`·`vamp` 계열 lifesteal = 피해·처치 비례 회복. 적 처치 시 **코인 1~3개 드롭 → 자동 흡수**(`magnet` 오라가 있으면 흡수 속도↑; 코인은 오브젝트 풀).
  - **웨이브·목표**: 처치 누적이 웨이브 기준(25처치마다 웨이브 +1). 웨이브마다 스폰 수·속도·HP 완만 상승(HP ×1.06^웨이브, 상한 있음). **1차 목표 `FOES DOWN 1,000` 클리어**(약 3~5분 목표) → 클리어 후 `ENDLESS · 10,000` 스트레치 토글(1,000·2,500·5,000·10,000 마일스톤). HP 0 또는 1,000 클리어 시 종료.
  - **판 내 임시 강화 버튼 2칸 (`UPGRADE` / `TECH`)**: 하단 고정 버튼 2개 + 중앙 코인 카운터(레퍼런스의 레이아웃만 참고).
    - `UPGRADE` = **무기 등급 업**: 내 무기 2개 중 강화 대상을 결정론 순환(또는 미리보기 카드) — `COMMON → RARE! → EPIC!` 배지 팝 + 즉시 수치(공격력·공격속도·반경·관통)와 **무기 FX 외형 업그레이드**(`weaponArt.ts` 색·이펙트 단계).
    - `TECH` = **보조 강화**: 몸·오라·벽 계열 임시 1회 효과 중 제시된 1개 적용(예: 회전 속도 +20% · 관통 +1 · 처치 회복 +2% · 폭발/넉백 반경 +25%).
    - 비용: 구매마다 `× 2.2` 상승(기준 40 → 90 → 200 → 440 …). 레퍼런스의 10배 폭등은 과하니 완만하게. **코인은 판 전용**(세이브 코인과 분리 — 파밍 방지). 판 종료 시 처치 수 비례 소액만 세이브 코인 지급(예: `min(150, floor(foes/10))` — 수치는 MH 결정).
    - **중요**: 임시 강화는 판 종료와 함께 사라진다. 프리셋·파츠 레벨·히든 조합·영구 빌드 루프는 건드리지 않는다.
  - **종료 — `FOES DOWN ####` 스탬프 카드**: 큰 숫자 **`FOES DOWN ####`**, 도달 웨이브·생존 시간·처치 세부(무기별/오비트/상태이상)·프리셋 이름. **프리셋별 최고 기록**(`save.horde.best[presetId]`)을 로컬 저장(+SDK Data 사본)하고 선택 카드·프리셋 칩에 `BEST 1,204` 표시. 카드 버튼 3개: **`[RETRY]`**(같은 프리셋 즉시 재시작 ≤ 1.0초) · **`[EDIT PRESET]`**(FORGE의 그 프리셋 편집으로 1탭) · **`[SHARE BUILD]`**(P1-10 `BF1.` 코드 + 이번 기록 1줄).
  - **시각·아트 제약**: **볼포지 고유의 하이크래프트 룩(어두운 대장간·금속 셰이딩·베벨 HUD·파이어/스파크 FX)을 유지**한다. `Ball of Ages`의 흰 바탕·분홍 미니멀 룩을 복제하지 않는다. 적 떼는 볼포지 팔레트의 적대색(자홍/적동)으로 실루엣이 한눈에 구분되고, `RARE!`(초록)/`EPIC!`(보라) 등급 팝과 무기 FX 업그레이드가 판 안 최대의 시각 보상이 되게 한다.
  - **성능(모바일 60fps 보장 — 필수)**
    1. **오브젝트 풀링** — 적·코인·데미지 숫자·파티클을 시작 시 최대 크기로 미리 할당(판 중 배열 재할당·GC 0).
    2. **공간 해시(그리드, 셀 ≈ 64~80px)** — 광역·오비트 판정은 이웃 셀만 순회(전수 O(n²) 금지).
    3. **동시 활성 적 하드 캡** — 화면·sim에 동시에 존재하는 적 **최대 80(모바일)~120(데스크톱)**. **스폰 큐**가 총 처치 수를 추적해 캡 여유가 생길 때만 다음 적을 투입(보이는 적이 적어도 `FOES DOWN` 누적은 정확).
    4. **틱·프레임 예산** — 60Hz sim 1틱 ≤ 4ms(헤드리스 4× CPU 스로틀, 중급 기기 기준), 프레임 p95 ≤ 16.7ms, 장기 작업(>50ms) 0.
    5. 적 렌더는 단순 도형 + 2~3 레이어(그림자·바디·HP 핍), 이펙트 파티클 상한 120.
  - **i18n·사운드**: 모든 문구 KO/EN 키(`src/game/i18n/{en,ko}.ts`, 키 패리티 테스트) — `호드 챌린지`/`Horde Challenge`, `1 vs 1,000`, `RARE!`/`EPIC!`, `FOES DOWN`, `RETRY`/`EDIT PRESET`/`SHARE BUILD`, 웨이브 마일스톤. `sfx.ts` 큐: 등급 팝(RARE=2음 상승, EPIC=아르페지오), 웨이브 마일스톤(25·50·…·1,000), 게이트 스폰 경고(웨이브 시작), 1,000 클리어 팡파레, 코인 흡수(짧게·연속 시 피치 램프·최소 40ms 간격).
  - **세이브**: `SaveData.horde = { best: { [presetId]: { foes, wave, sec, at } }, runs, cleared }` — `sanitizeSave` 정리(모르는 presetId 드롭·숫자 상한 클램프), 구 세이브 기본값. P0-4 마이그레이션 전 세이브(단일 로드아웃)는 1프리셋으로 동작.
- **AC**
  - 모드 진입 2탭 이내, 프리셋 아무거나 선택 가능. 판 중 프리셋의 베이스·무기 2·몸·벽·히든 조합 효과가 1v1과 동일 수치로 발동(로그 테스트).
  - 웨이브·`FOES DOWN` 누적이 스폰 큐와 일치: 동시 활성 적 ≤ 캡(80 모바일/120 데스크톱) 유지하며 누적 1,000 도달 시 정확히 1,000 · 1,000 클리어 → 엔드리스 전환 · HP 0 종료.
  - `UPGRADE`/`TECH`: 코인 부족 시 비활성, 구매 시 코인 차감·등급 팝(`RARE!`/`EPIC!`)·수치/FX 즉시 반영, 비용 `× 2.2` 상승, 판 종료 후 임시 효과 0(프리셋·레벨 불변).
  - 처치 코인 자동 흡수, **판 전용 코인과 세이브 코인이 섞이지 않음**(파밍 방지 테스트).
  - 결정론: 같은 (`프리셋`, 시드) → 같은 스폰·처치·종료(같은 JS 엔진). **기존 1v1 전투 sim 해시 불변**(호드 경로 분리).
  - 프리셋별 최고 기록 저장·갱신·SDK Data 복구, 종료 카드 `FOES DOWN ####` + `[RETRY]`(≤1.0초) `[EDIT PRESET]` `[SHARE BUILD]`(`BF1.`) 동작. 5해상도 smoke: 호드 HUD·버튼 2칸·게이트 마커·스탬프 카드 겹침 0.
  - 성능(헤드리스 Chromium 390×844 · 4× CPU): 활성 적 80에서 sim 틱 ≤ 4ms·프레임 p95 ≤ 16.7ms·60초 부하 테스트 중 장기 작업(>50ms) 0·GC 스파이크 0(풀 재사용 확인).
  - KO/EN 키 패리티 100%, 등급 팝·웨이브 마일스톤 사운드 큐 재생(테스트 훅), 무음·MUTE 존중. 오프라인·`GHOSTS_REMOTE=false`에서 외부 요청 0.
  - `tests/sim/horde.test.ts` 신규 — 스폰 큐·캡·웨이브·강화 비용·기록·시드 결정론·1,000 클리어·엔드리스 스케일.
- **작업 단위**: ① `horde.ts` — 적 풀·스폰 큐·웨이브·공간 해시·다중 적 무기 판정·코인·임시 강화·기록·테스트 90분 ② 십자 아레나·게이트·호드 적 아트·등급 팝·무기 FX 업그레이드·스탬프 카드·HUD·진입 칩·i18n/사운드 90분 ③ 성능(풀·그리드·캡·틱 예산)·60fps 측정·5해상도 smoke·e2e·허브 프리뷰 60분.
- **점수 기여**: 모델 직접 레버 없음(신규 모드 = `contentDepth` 이미 yes). **D7/D1(프리셋별 최고 기록 갱신 — "마스터 이후" 목표) · 평균 플레이타임(3~5분 판 + RETRY 1탭) · `loopVariety`(프리셋 비교 축 추가)** 프록시.
- **성장·마케팅 훅**: 30~40초 쇼츠/릴스 무자막 실플레이 캡처 소재로 그대로 나온다 — **`1 vs 1,000` 숫자 대비 → `RARE!/EPIC!` 등급 팝 → `FOES DOWN ####` 엔드카드**(레퍼런스 릴스가 38초로 쓰는 구조와 동일).
- **🙋**: 모드 이름(`호드 챌린지`/`Horde Challenge`), 판 전용 코인 vs 세이브 코인 보상 수치, 임시 강화 2종(`UPGRADE`/`TECH`) 정의·비용 곡선, 엔드리스 10,000 노출 방식.

---

## 4. P2 — CTR · 리텐션 다듬기 / 남은 항목

- [ ] **P2-1. 원격 고스트 + 서버 랭킹 (`leaderboard` partial → yes) [🤖🙋]** — `supabase/ball_forge_ghosts.sql` 적용 + `VITE_GHOSTS_REMOTE=1` 빌드/배포, 익명 로그인·`auth.uid()` 정책·서버 판정·닉네임 필터(P2-6). **모델: D1 Desktop 10.08→11.42% · Mobile 10.39→12.01%**, P0-1/P0-4 조합과 함께 **M 18 · OR 54.0% PASS**. 실테이블 읽기/쓰기 실측 필요. 🙋 SQL 실행·공개 결정.
- [ ] **P2-2. 포털 리스팅 업로드 [🙋]** — `store_assets/listing.md` KO/JA/ES 텍스트를 CrazyGames 포털에 입력 → `localizedListing` yes 확정. 제목·짧은 설명·설명·태그·카테고리·SDK Data 설정("Yes, using the Data module")·보상형 광고만 체크. **제출 전 MH 사전 컨펌 필수**(확립된 규칙).
- [ ] **P2-3. 저장 안정 마무리 [🤖🙋]** — 기기 간 최신 진행 비교(`updatedAt` 비교해 SDK Data가 더 새로우면 복구), 실 CrazyGames SDK Data 환경 검증(🙋 제출 후). 실패 시 `saveStable` partial로 프로필 하향 → realistic OR 37.7%.
- [ ] **P2-4. 실기기 QA [🙋]** — Android Chrome·iOS Safari 터치·사운드(언락·볼륨)·프레임·세로 390×844·가로 844×390. (v0.6부터 미확인)
- [ ] **P2-5. 커버·프리뷰 A/B [🙋출시 후]** — 출시 후 실측 CTR로 커버 2안 비교. 세로 프리뷰 FORGE 장면 오른쪽 열 잘림은 위 전체 화면에 노출됨(문서화됨).
- [ ] **P2-6. 랭크 신뢰성** — 익명 로그인 + `auth.uid() = player_id` 정책, 서버 판정, 닉네임 필터.
- [ ] **P2-7. 방어 리포트 밸런스** — 방치만으로 Silver 상승 가능, 저사양 기기 48전 계산 시간 미측정.
- [ ] **P2-8. 가장 좁은 가로 화면** — 화면비 1.4(가상 546×390) 부근 스테이지 ◀▶ 줄 겹침(v0.5 이전부터, 검사 5해상도 밖).
- [ ] **P2-9. 시즌·일일 보상 서버 검증** — 기기 시계 앞당김 방지.
- [ ] **P2-10. 밸런스 2차(실플레이 데이터)** — P1-3 `balance_sim`을 출시 후 실제 승률로 보정.
- [ ] **P2-11. 파츠 시너지 배지·7일 파츠 보급** (P2-3에서 이월).
- [ ] **P2-12. 출석 카드 홈 전용** — 받지 않고 FIGHT 시 다음 날까지 못 받음(현재 의도). 결과창에도 출석 버튼 1개 추가 검토.
- [ ] **P2-13. 짧은 세로 화면(가상 높이 745 미만) 파츠 목록 34줄 제한** — 허용.
- [ ] **P2-14. 새 효과음 다양화** — P1-3 juice의 피치 차별화로 흡수.
- [ ] **P2-15. (선택) BGM** — P0-3의 선택 서브 유닛.

---

## 5. 작업 분리 — 🤖 Claude Code/`ai_gw` 실행 vs 🙋 MH 확인·결정

### 5.1 🤖 `ai_gw` 작업 단위 (권장 순서 · 각 30~90분)

| 순서 | 항목 | 작업 단위(분) | 산출물 |
| --- | --- | --- | --- |
| 1 | P0-1 세션 마일스톤 | 세이브·claimMilestone·테스트 60 / 홈·결과 칩·smoke 45 | `retention.ts`·`session`·테스트 |
| 2 | P0-3 설정(KO/EN·사운드) | i18n 키 이관 90 / 설정 모달·⚙3곳·볼륨·저장 75 / (선택 BGM 60~90) | `src/game/i18n`·`sfx.setVolume`·모달 |
| 3 | P0-4 BO5+프리셋 | 데이터·마이그레이션·sim 90 / FORGE 프리셋 UI 75 / 라운드 스트립·결과·고스트 라인업·smoke 90 | `presets`·`lineup`·`roundLog` |
| 4 | **P1-8 주간 컵 (32강 5연승 토너먼트)** | `cup.ts`·브래킷·보상·세이브 90 / 세로 포커스·5단계 바·상대 카드·미니맵 90 / 가로 풀 브래킷·선 차오름·트로피·컨페티 90 / 체크포인트·부활·복귀·smoke·60fps 60 | 32강 토너먼트 |
| 5 | **P1-11 호드 챌린지 (1 vs 1,000)** | `horde.ts` 적 풀·스폰 큐·웨이브·공간 해시·다중 적 판정·임시 강화·기록·테스트 90 / 십자 아레나·게이트·호드 아트·등급 팝·FX 업그레이드·스탬프 카드·HUD·진입 칩·i18n/사운드 90 / 풀·그리드·캡·틱 예산·60fps 측정·5해상도 smoke·e2e·프리뷰 60 | `horde.ts`·`horde.test.ts` |
| 6 | 재측정 | 헤드리스 BO5·주간 컵·호드 후 `loopSec`·타이밍 → 프로필 갱신 | `profiles/ball-forge-<hash>.json` |
| 7 | P0-2 실패 구제 | 세이브·모달·재도전 60 / 테스트·smoke 30 | `rescue`·SECOND CHANCE |
| 8 | P1-1 등급 매칭 | `matchmaking.ts`·테스트 75 / 세이브·릴·오프라인 방어 60 | `matchmaking.test.ts` |
| 9 | P1-2 방어전 등록(로컬) | 데이터·nameFilter·모달·검증 90 / 리포트·배지·XSS·스토리지 60 | `defense`·`nameFilter.ts` |
| 10 | P1-4 히든 조합 | `synergy.ts` 6종·테스트 90 / 도감·힌트·발견 팝·배지 75 | 코드북·`discoveries` |
| 11 | P1-3 파츠 강화 | 베이스·무기 수치·고유 축·테스트 90 / juice 75 / `balance_sim`·조정 60 | `balance_sim.mjs`·시트 |
| 12 | P1-5 허수아비 | `dummyRun`·통계 60 / UI·비교 60 | `__bf.dummy()` |
| 13 | P1-6 패배 분석 | 규칙·테스트 75 / 모달·동선 45 | `defeat.ts` |
| 14 | P1-7 일일 변주 | `dailyRule.ts`·sim 훅 75 / 표시·smoke 45 | 10~14 룰 |
| 15 | P1-9 엔드게임 | 무한 챔피언 75 / 리포지·forgeRank·UI 75 | stage 11+ |
| 16 | P1-10 전적·코드 공유 | 프리셋 코드·퍼즈 75 / 방어 전적 알림 60 | `BF1.` 코드 |
| 17 | P1-2 방어전 등록(원격) | SQL·upsert·가짜 원격 e2e 45 | `ball_forge_ghosts.sql` |
| 18 | P2-1 원격 고스트·랭킹 | 테이블·`VITE_GHOSTS_REMOTE=1` 빌드 확인·e2e | 원격 ON 빌드 |
| 19 | P2-3/P2-7/P2-8/P2-12 | 저장 최신 비교·방어 리포트 최적화·좁은 화면·출석 버튼 | — |

**우선 대기열 (2027-01-02 08:09 MH)**: 순서 3(P0-4 BO5+프리셋) → **4(P1-8 32강 5연승 주간 토너먼트)** → **5(P1-11 호드 챌린지 1 vs 1,000)**. 순서 5의 `SHARE BUILD`는 P1-10 `BF1.` 코덱을 공유한다(P1-10이 아직 없으면 최소 export 코덱을 `share.ts`로 먼저 만들고 P1-10이 재사용). P1-11은 P1-4 히든 조합·P1-3 파츠 효과가 있으면 그 수치를 그대로 쓰고, 없으면 현재 `data.ts` 수치로 동작한다.

각 단위는 **작은 잡으로 나눠** `ai_gw`에 투입하고, 단위가 끝날 때마다 테스트·빌드·(필요 시) 허브 프리뷰 배포 후 보고. 4시간 넘는 잡은 쪼갠다(확립된 규칙).

### 5.2 🙋 MH가 직접 확인·결정할 항목

1. **크레이지게임즈 포털 제출·업로드 사전 컨펌** — 제출 전 MH 컨펌 필수(확립). 포털 리스팅 KO/JA/ES 입력, SDK Data 모듈 설정("Yes, using the Data module"), 보상형 광고만 체크.
2. **실기기 테스트** — Android Chrome·iOS Safari: 터치 조준·DASH·세로/가로 레이아웃·사운드 볼륨·프레임.
3. **Supabase `ball_forge_ghosts` SQL 실행 및 `VITE_GHOSTS_REMOTE=1` 공개 결정** — 원격 고스트·방어전 실전·서버 랭킹(`leaderboard` yes → OR 54% PASS 경로). 테이블·RLS·닉네임 공개 범위 최종 확인.
4. **문자·명칭 승인** — 금칙어 목록, 히든 조합 6종 이름·힌트, 일일 변주 룰 목록, 주간 컵 테마 6종·보상·재도전 횟수·광고 부활 여부, 프리셋 최대 5개·동일 프리셋 2회 제한·첫 판 1라운드 예외, 호드 챌린지 모드 이름·임시 강화 2종(`UPGRADE`/`TECH`) 정의·비용 곡선·보상 수치.
5. **설정 기본 언어·기본 볼륨** — 기본 EN(브라우저 `ko`면 KO) · 기본 SFX 60% · BGM 도입 여부.
6. **출시 후** — 실측 CTR·D1·전환·플레이타임을 포털에서 확인해 프로필 `measured` 반영, 커버 A/B 결정.

---

## 6. 완료 로그 (2026-12-28 ~ 2027-01-01)

- **기반 ~ v0.3**: TypeScript 5 + Vite 5(런타임 의존성 0, `window.__bf`) · 결정론 60Hz sim · 아레나 물리 전투(드래그 조준 3초 자동 발사·3선승/1라운드) · 4슬롯(벽1·몸1·무기2) 60파츠(무기20·몸20·벽20)+베이스 5종 · 빅볼 r56 · 직선 물리 · 정비소 5칸·탭·스크롤 그리드 · 고스트 PvP(Supabase+폴백·내장 30명) · 1칸 슬롯머신 · 6티어 · 방어 리포트(최대 48전) · v1 세이브 이전.
- **v0.4 (2026-12-31)**: 첫 승리 전 상대 HP 70%·1판제 · 첫 30초 첫 승리+상자(시드 1000개 100% 승리, 중앙 7.6s) · 모든 피해 데미지 숫자 · 파츠 발동 아이콘·쿨다운 스윕(sim `proc` 이벤트).
- **v0.5**: 전투 중 대시(라운드당 1회, ×1.45 0.8s, 첫 충돌 ×2/받는 ×0.5) · PvP 3선승 · 월간 티어 시즌(KST 월, 레이팅 소프트 리셋 ×0.5) · 일일 고스트(17명 순환, 첫 승 +60코인 +10조각).
- **v0.6**: 영어 단일 UI · 907×510 가독성(12 가상 px 하한) · 로딩 실패 진단 1줄.
- **2027-01-01 2단계 A/B + 스토어 자산 (`acf1a00`)**: `GHOSTS_REMOTE` 기본 꺼짐(외부 요청 0·콘솔 404 0) · 개인정보 안내 `TEXT.ghostNotice` 4곳 · 390×844 FORGE 지갑 분리 · D1 3종(`retention.ts`: 출석 7일 주기 25~80코인+조각, 내일 예고, 출석 연속+승리 연쇄 3연승 +20·5연승 +40) · SDK Data 사본(`storage.ts`·`crazygames.ts`, 복구 localStorage→`_bak`→SDK Data→새 세이브, 가짜 SDK 8상황) · 커버 3종(AI 일러스트 키아트, 제목만) · 30fps 실플레이 프리뷰 2편(17.97s/17.93s, 첫 프레임=커버) · `listing.md`(영문 훅·Controls·KO/JA/ES·제출 설정·업로드 실측 6 files 138,300 B) · vitest 331/331 · 빌드 135 KB · 허브 배포 `ed4ea65`.
- **기존 `[P2]` 정리**: P2-2 비동기 고스트(v0.3) ✅ · P2-4 커버·프리뷰 ✅.

---

## 7. 구현 메모 / 미확인

- Glass 특성은 **주는 피해 +45%**(위험 요소 낮은 HP 70). 속력 고정이라 돌격 공 "넉백 +35%"는 충돌 피해 +25%로 바꿈. 속력 볼은 상시 효과라 발동 팝 없음, 쿨다운 없는 파츠는 항상 '준비'.
- 5해상도(390×844 · 844×390 · 907×510 · 1280×720 · 370×208) 겹침 검사는 등록 UI 영역 기준, 캔버스 글자는 `fillText` 기록으로 한글·12px 미만·가로 85% 압축 검사. 370×208은 12px가 약 6.4 CSS px(잘림 없음만 확인).
- 고스트 대전 결과는 각 기기에서 계산(`Math.sin/cos/atan2`) — 결정론은 같은 JS 엔진 안에서만 보장.
- **미확인**: 실기기 터치·사운드·프레임 · 실 CrazyGames SDK Data 모듈 · Supabase 실테이블 읽기/쓰기 · 포털 실측(playtime·D1·전환·CTR) · BO5 `loopSec`(구현 후 재측정) · arcade 모델 상수·컷라인(사전 가정/Strategy 실측).
- 허브 `games/ball-forge.html` 소개 문구는 아직 구버전 한국어(별도 저장소, 이 문서 범위 밖).

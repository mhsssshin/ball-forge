/** Korean dictionary. The types make a missing key a compile error; tests/platform/i18n.test.ts checks the rest. */
import type { Category } from '../sim/data';
import type { TierId } from '../sim/rank';
import { DAILY_COINS, DAILY_SCRAP } from '../sim/season';
import type { PartId, SlotId } from '../sim/types';
import type * as en from './en';

const sign = (n: number): string => (n >= 0 ? `+${n}` : String(n));

export const SLOT_LABELS: Record<SlotId, string> = { base: '볼', wall: '벽', aura: '몸체', weapon1: '무기 1', weapon2: '무기 2' };
export const CATEGORY_LABELS: Record<Category, string> = { base: '볼', weapon: '무기', aura: '몸체', wall: '벽' };

export const TIER_NAMES: Record<TierId, string> = { bronze: '브론즈', silver: '실버', gold: '골드', platinum: '플래티넘', diamond: '다이아', master: '마스터' };

export const CHAMPION_NAMES: string[] = ['유리 콩알', '찌릿 꼬마', '녹슨 수문장', '터렛 박사', '볼트 탱크', '맹독 여왕', '폭파 장인', '수정 도끼', '질풍 거미', '포지 챔피언'];

export const PARTS: Record<PartId, string[]> = {
  heavy: ['헤비', '돌진 피해 +25%'], speed: ['스피드', '빠른 직선 돌격'], iron: ['아이언', '돌진 피해 -25% · 반사'], glass: ['글라스', '주는 피해 +45%'], vamp: ['뱀파이어', '피해의 18% 회복'],

  blade: ['칼날', '맞힐수록 빠르고 강하게'], axe: ['도끼', '느리지만 묵직한 일격'], spike: ['가시', '닿으면 중독'], turret: ['포탑', '조준 2연사'], shock: ['전격', '근거리 전기 파동'],
  bomb: ['폭탄', '시간·충돌 폭발'], lance: ['창', '길게 찔러 밀쳐냄'], chakram: ['차크람', '3번 튕기는 고리'], hammer: ['망치', '날려버리고 둔화'], laser: ['레이저', '충전 즉발 광선'],
  boomerang: ['부메랑', '날아갔다 돌아옴'], saw: ['톱날', '빠른 출혈 베기'], dagger: ['단검', '아주 빠른 짧은 찌르기'], frostorb: ['서리 구슬', '느린 얼음탄, 강한 냉기'], fireball: ['화염구', '맞으면 화상'],
  harpoon: ['작살', '적을 내 쪽으로 돌림'], scythe: ['낫', '휘둘러 베고 흡혈'], drill: ['드릴', '전방 고속 연타'], shuriken: ['수리검', '3갈래 투척'], plasma: ['플라스마', '거대한 관통 에너지탄'],

  shield: ['이지스', '5초마다 보호막 재충전'], thorns: ['가시갑옷', '돌진 피해 45% 반사'], vampaura: ['피의 오라', '준 피해의 15% 회복'], flamecloak: ['화염 망토', '가까운 적을 태움'], icemantle: ['얼음 망토', '가까운 적 둔화'],
  coil: ['테슬라 코일', '가까운 적을 계속 감전'], regen: ['재생', '초당 체력 회복'], magnet: ['자석', '적을 끌고 탄을 흡수'], gravity: ['중력', '범위 안 둔화·압박'], booster: ['부스터', '속도 +25%, 돌진 +15%'],
  toxic: ['독안개', '안개 속 적 중독'], mirror: ['거울', '날아오는 탄을 반사'], shadow: ['그림자', '공격 28% 회피'], stone: ['바위 피부', '피해 -22%, 속도 -10%'], gold: ['황금 도금', '코인 +50%, 피해 -8%'],
  reactive: ['반응 장갑', '큰 피해를 받으면 폭발'], chargering: ['충전 고리', '부딪칠 때까지 강화(+60%)'], resonance: ['공명', '무기 +20%, 재사용 -10%'], berserk: ['광폭', '체력 절반 이하에서 가속'], sanctuary: ['성역', '6초마다 회복·정화'],

  shards: ['파편', '벽에 닿으면 파편 3발'], venom: ['맹독', '충돌 지점에 독 웅덩이'], charge: ['충전', '벽이 다음 공격을 강화'], web: ['거미줄', '닿으면 1.5초 둔화'], split: ['분열', '작은 분신 소환'],
  firetrail: ['불길', '불타는 지면을 남김'], frostwall: ['서리벽', '얼어붙는 둔화 지대'], lightning: ['번개', '적에게 번개 연결'], turretwall: ['벽 포탑', '잠깐 버티는 포탑 설치'], bounceboost: ['부스트 패드', '튕긴 뒤 1.2초 가속'],
  healbounce: ['회복 반동', '벽에 닿으면 회복'], shieldbounce: ['방어 반동', '벽에 닿으면 보호막'], shockwave: ['충격파', '충돌 지점 충격파'], boomerangwall: ['귀환 칼날', '벽 칼날이 갔다 돌아옴'], magnetwall: ['자석벽', '적을 충돌 지점으로'],
  bombwall: ['벽 지뢰', '근접 지뢰 설치'], gravitywell: ['블랙홀', '끌어당겨 압박'], goldwall: ['금빛 불꽃', '코인과 황금 파편'], meteors: ['운석', '적에게 운석 3개'], lasersweep: ['벽 레이저', '벽에서 조준 광선'],
};

export const PAGE: typeof en.PAGE = {
  nickPlaceholder: '닉네임 (2–16자)',
  save: '저장',
  cancel: '취소',
  failTitle: '게임을 불러오지 못했습니다',
  reload: '새로고침',
  reset: '저장 초기화 후 시작',
};

export const TEXT: typeof en.TEXT = {
  title: 'BALL FORGE',
  fight: '전투 시작!',

  you: (base) => `나 · ${base}`,
  youTag: '나',
  wins: '승',
  stage: '스테이지',
  pvp: 'PvP',
  quick: '단판',
  bestOf3: '3선승',
  forge: '대장간',
  crateReady: '상자 준비!',
  sound: '소리',
  muted: '음소거',
  dash: '돌진!',
  dashLeft: (n, keys) => (keys ? `×${n} · D/Shift` : `${n}회 남음`),
  aimHint: '끌어서 조준 · 놓으면 발사',

  roundWon: '라운드 승리!',
  roundLost: '라운드 패배',
  versus: (name, note) => `VS ${name} · ${note}`,
  equipped: (part) => `${part} 장착!`,
  fx: { bigHit: '쾅!', blast: '펑!', ram: '돌진!', ko: 'K.O!', pull: '끌림!', slow: '둔화!', split: '분열!', dodge: '회피!', boost: '가속!', coin: '+1 코인', charge: (mult) => `충전 x${mult}` },

  season: (id, days) => `시즌 ${id} · ${days}일 남음`,
  seasonBest: (tier, rating) => `시즌 최고 ${tier} · R ${rating}`,
  lastSeason: (id, tier, rating) => `${id} 최고 ${tier} · R ${rating}`,
  settled: '지난 시즌에 반영됨',
  daily: '오늘의 고스트',
  dailyDone: '오늘 완료 ✓',
  dailyPrize: `승리: +${DAILY_COINS} 코인 · +${DAILY_SCRAP} 조각`,
  dailyShort: `+${DAILY_COINS}`,
  dailyTitle: '데일리',
  dailyWon: '데일리 성공!',
  dailyLost: '패배…',
  dailyPaid: (coins, scrap) => `데일리 보상: +${coins} 코인 · +${scrap} 조각`,
  dailyAlready: '오늘 보상은 이미 받았습니다',
  dailyLocked: '승리하면 보상을 받습니다',
  dailyAgain: '다시 하기',

  checkinOpen: (streak) => `${streak}일 연속 · 눌러서 받기`,
  checkinBonus: (streak) => `${streak}일 보너스 · 눌러서 받기`,
  checkinDone: (streak) => `받기 완료 · ${streak}일 연속`,
  prize: (coins, scrap) => `+${coins} 코인${scrap ? ` · +${scrap} 조각` : ''}`,
  tomorrow: (coins, scrap, streak) => `내일: +${coins} 코인${scrap ? ` (+${scrap} 조각)` : ''} · ${streak}일 연속`,
  missed: (unlock) => `하루 빠지면 1일부터 · ${unlock}`,
  next: (unlock) => `다음: ${unlock}`,
  unlockFreeCrate: '1승이면 무료 상자',
  unlockCrate: (coins) => `${coins} 코인 더 모으면 상자`,
  unlockReady: '상자 준비 완료',
  unlockIn: (what, wins) => `${wins}승이면 ${what}`,
  winStreak: (n) => `${n}연승`,
  winStreakPaid: (n, coins) => `${n}연승 · 보너스 +${coins} 코인!`,
  winStreakNext: (n, coins) => `${n}연승 · 다음 승리 +${coins} 코인`,

  milestone: (min, reward) => `${min}분 플레이 · ${reward}`,
  milestoneDone: '오늘의 플레이 보상 완료',
  milestonePop: (min) => `${min}분 보상!`,
  rewardCoins: (n) => `+${n} 코인`,
  rewardScrap: (n) => `+${n} 조각`,
  rewardCrate: '+상자 1개',

  forgeTitle: '대장간',
  wallet: (coins, scrap) => `코인 ${coins} · 조각 ${scrap}`,
  emptySlot: '비어 있음',
  tabs: (weapons, bodies, walls) => [`무기 ${weapons}`, `몸체 ${bodies}`, `벽 ${walls}`],
  equippedMark: (slots) => (slots ? `장착 ${slots}` : '장착'),
  locked: '잠김',
  level: (lv, max) => `Lv ${lv}/${max}`,
  getFromCrate: '부품 상자에서 얻습니다',
  equippedIn: (slot, removable) => (removable ? `${slot} 장착 · 눌러서 해제` : `${slot} 장착 중`),
  tapToEquip: (slot) => `카드를 눌러 ${slot}에 장착`,
  maxLevel: '최대 레벨',
  upgrade: '강화',
  scrapCost: (n) => `조각 ${n}`,
  coinCost: (n) => `코인 ${n}`,
  crate: '부품 상자',
  firstFree: '첫 상자 무료!',
  battle: '전투',

  locking: '포착!',
  searching: '상대를 찾는 중…',
  fightNow: '전투!',
  skip: '건너뛰고 바로 전투',
  cancel: '취소',
  profile: '내 프로필',
  record: (wins, losses) => `${wins}승 ${losses}패`,
  online: '온라인 고스트 연결됨',
  offline: '이 기기에 저장 · 연습 고스트',
  ghostNotice: '온라인 고스트는 다른 사람이 상대할 수 있도록 무작위 ID, 닉네임, 조합, 레이팅, 전적을 업로드합니다. 공개해도 괜찮은 닉네임만 쓰세요.',
  editName: '닉네임 변경',
  randomName: '무작위 이름',
  close: '닫기',
  userGhost: '플레이어 고스트',
  practiceGhost: '연습 고스트',

  victory: '승리!',
  defeat: '패배…',
  pvpWon: 'PvP 승리!',
  pvpLost: 'PvP 패배…',
  coins: (n, doubled) => `+${n} 코인${doubled ? ' (x2)' : ''}`,
  owned: (n) => `보유 ${n}`,
  rating: (delta, now) => `레이팅 ${sign(delta)} → ${now}`,
  promoted: (tier) => `승급! ${tier}`,
  demoted: (tier) => `강등 · ${tier}`,
  pvpAgain: 'PvP 한 번 더',
  adDouble: '광고: 코인 x2',
  champion: '챔피언전',
  nextChallenger: (stage) => `새 챔피언 해금: 스테이지 ${stage}`,
  championDown: '챔피언 격파!',
  tryAnother: '부품을 바꾸거나 강화해서 다시!',
  openFreeCrate: '무료 상자 열기',
  rescue: '재도전 기회',
  rescueSub: '그 라운드 다시 · 내 HP 100%',
  nextFight: '다음 도전자',
  retry: '다시 하기',
  fightAgain: '바로 전투',
  crateCost: (n) => `상자 ${n}`,
  freeCrate: '무료 상자',

  duplicate: '중복',
  newPart: '새 부품!',
  scrapGain: (n) => `+${n} 조각 (강화에 사용)`,
  equipAndFight: '장착하고 전투!',
  ok: '확인',

  report: '방어 보고서',
  defended: (hours, minutes) => `${hours}시간 ${minutes}분 동안 방어`,
  rivals: (names) => `vs ${names}`,
  loot: (coins, scrap, crates) => `+${coins} 코인 · +${scrap} 조각${crates ? ` · 상자 ${crates}개` : ''}`,
  defenseBonus: (tier, bonus) => `${tier} · 방어 보상 ×${bonus}`,
  claim: '받기',
  claimAd: '광고 보고 x2 받기',
  claimTrial: 'x2 받기 (체험)',

  topTier: '최고 등급 달성',
  toTier: (tier, need) => `${tier}: ${need}`,
  tierReady: (tier) => `${tier} 승급 준비 완료`,
  needRating: (n) => `레이팅 +${n}`,
  needWins: (n) => `${n}승`,
  needWinRate: (pct) => `승률 ${pct}%`,
  stageName: (n) => `스테이지 ${n}`,
  lvShort: (n) => `Lv${n}`,
  vs: (name) => `vs ${name}`,

  settings: '설정',
  language: '언어',
  sfxVolume: (pct) => `효과음 ${pct}%`,
  mute: '음소거',
  unmute: '음소거 해제',
};

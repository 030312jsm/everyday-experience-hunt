// 2026-12-12 병을 고른 이유와 마지막 문장을 짝지음
// 2026-12-14 12/7 교수 피드백("분위기는 있는데 이게 나한테 무슨 의미인지", "만지는 행동이 왜 위로가 되는지", "읽어 보고 다듬기")으로 글을 새로 쓰고 이 파일 한 곳에 모음.
// 여정(journey.js)과 촉감 화면(touch/touch.js)이 같은 글을 가져다 씀. 글을 고칠 때는 여기만 고치면 됨
//   mood 손님이 고르는 마음 / feel 그 마음에 꺼내 주는 촉감 / heard 고른 마음을 되짚는 한 줄(질문으로 골랐을 때만)
//   why 왜 이 촉감인지 두 줄 / poem 병에 손을 대면 떠오르는 글 / gift 병이 건네는 것(마지막 편지에서 한 번만 보임)
//   example 이름표 예시 / choices [떠오른 순간, 그 순간에 닿는 편지] / free 직접 적은 경우와 예전 방문 기록에 쓰는 편지
//   arrive 촉감 공간에 들어설 때 한 줄 / press 처음 손 옆 안내 / hints 만지는 동안의 세 줄
// 2026-12-16 직접 한 손동작이 보였을 때만 touched를 쓰고, 자동으로 감상하면 풍경만 말하는 done을 씀
export const memories = {
  moss: {
    short: '이끼',
    mood: '다시 일어날 힘이 필요해요',
    feel: '밟혀도 일어나는 이끼',
    heard: '다시 일어날 힘이 필요하다고 하셨죠.',
    why: ['이끼는 밟혀도 천천히 다시 일어나요.', '늦게 일어나도 괜찮다는 걸 손으로 느껴 보세요.'],
    poem: ['누가 밟고 지나간 계단에', '비가 오고, 초록이 다시 올라왔어요'],
    gift: '다시 일어날 힘',
    example: '비 온 날의 돌계단',
    choices: [
      ['넘어졌을 때 잡아 준 손', '그날 일으켜 준 손이 있어서\n오늘도 천천히 일어나 봐요.'],
      ['느린 나를 기다려 준 사람', '몇 계단 위에서 멈춰 서서\n내가 올라올 때까지 기다려 줬어요.']
    ],
    free: '눌렸던 자리가\n제일 먼저 푸르러졌어요.',
    arrive: '비가 막 그쳤어요. 계단이 아직 젖어 있어요.',
    press: '꾹 눌렀다 떼어 보세요',
    hints: ['이끼를 꾹 눌렀다가 떼어 보세요.', '천천히 다시 일어나요. 서두르지 않아도 돼요.', '눌렀던 자리마다 새순이 올라와요.'],
    touched: '눌렀던 자리에서 돋은 초록이 계단 끝까지 닿았어요.',
    done: '맨 위 계단까지 푸르러졌어요.'
  },
  wave: {
    short: '파도',
    mood: '기다리는 게 있어요',
    feel: '갔다가도 돌아오는 파도',
    heard: '기다리는 게 있다고 하셨죠.',
    why: ['파도는 모래를 지우고 가도 꼭 다시 와요.', '기다리는 동안에도 물은 오고 있어요.'],
    poem: ['발자국은 파도가 가져가고', '그해 여름 모래만 병에 남았어요'],
    gift: '기다리는 동안의 여유',
    example: '스무 살 여름의 바다',
    choices: [
      ['나란히 걸었던 여름밤', '발자국은 지워졌어도\n같이 걷던 여름밤은 남아 있어요.'],
      ['다시 만나자던 약속', '멀어지던 물이 발끝까지 왔어요.\n다시 보자던 그 말도 아직 그대로예요.']
    ],
    free: '모래에 남긴 걸 파도가 가져갔다가\n다시 데려왔어요.',
    arrive: '방금 파도가 다녀갔어요.',
    press: '누른 채로 움직여 보세요',
    hints: ['보고 싶은 이름을 모래에 적어 보세요.', '파도가 지우고 갔어요. 조금만 기다려 보세요.', '물이 다시 오고 있어요.'],
    sub: '선만 그어도 좋아요',
    touched: '모래에 그은 선을 따라 은빛이 돌아왔어요.',
    done: '물이 물러난 자리에 은빛이 차올랐어요.'
  },
  blanket: {
    short: '이불',
    mood: '곁에 누가 있었으면 해요',
    feel: '온기가 남아 있는 이불',
    heard: '곁에 누가 있었으면 한다고 하셨죠.',
    why: ['이불은 사람이 일어난 뒤에도 한동안 따뜻해요.', '손을 넣어 보면 곁에 있던 사람이 떠올라요.'],
    poem: ['병 속에 든 건 이불이 아니라', '먼저 일어난 네가 접어 두고 간 체온'],
    gift: '혼자가 아니었다는 안심',
    example: '엄마가 덮어 주던 이불',
    choices: [
      ['잠든 나를 덮어 주던 손', '잠든 사이 누군가 당겨 준 이불 끝이\n오늘도 내 어깨까지 닿아요.'],
      ['먼저 일어난 사람의 빈자리', '옆자리는 비었는데\n손을 넣어 보니 아직 따뜻해요.']
    ],
    free: '누가 남긴 온기에\n내 온기를 조금 보태고 가요.',
    arrive: '누가 자고 일어난 자리예요.',
    press: '누른 채로 움직여 보세요',
    hints: ['움푹한 자리에 손을 올려 보세요.', '아직 따뜻해요. 방금 일어났나 봐요.', '이불을 쓸어 보세요. 내 온기도 남아요.'],
    touched: '쓸어 준 결을 따라 이불 끝까지 따뜻해졌어요.',
    done: '온기가 이불 끝까지 번졌어요.'
  },
  cloud: {
    short: '구름',
    mood: '그냥 좀 쉬고 싶어요',
    feel: '힘을 빼도 받아 주는 구름',
    heard: '그냥 좀 쉬고 싶다고 하셨죠.',
    why: ['이 구름은 아무리 기대도 밀어내지 않아요.', '여기서는 버티지 않으셔도 돼요.'],
    poem: ['아무도 나를 부르지 않는 오후를', '한 병 가득 담아 두었어요'],
    gift: '버티지 않아도 되는 쉼',
    example: '기차에서 빌린 어깨',
    choices: [
      ['말없이 내어 주던 어깨', '고개가 기울 때마다\n어깨를 조금 낮춰 주던 사람이 있었어요.'],
      ['아무 일정도 없던 오후', '한참을 누워 있는 동안\n창문을 건너간 건 구름 한 조각뿐이었어요.']
    ],
    free: '오늘은 버티지 않고\n한참 기대어 있었어요.',
    arrive: '아직 아무도 밟지 않은 곳이에요.',
    press: '누른 채로 있어 보세요',
    hints: ['구름을 누르고 가만히 있어 보세요.', '밀어내지 않아요. 더 기대도 돼요.', '지금은 아무것도 안 해도 돼요.'],
    touched: '기대어 있던 자리에 새벽빛이 들었어요.',
    done: '쉬는 동안 날이 밝았어요.'
  },
  pool: {
    short: '달그늘',
    mood: '생각이 너무 많아요',
    feel: '가만두면 잔잔해지는 물',
    heard: '생각이 너무 많다고 하셨죠.',
    why: ['흔들린 물은 건드리지 않아야 잔잔해져요.', '생각도 잠시 그냥 두셔도 돼요.'],
    poem: ['달이 잠긴 물을 한 병 떠 왔어요', '흔들어도 금방 조용해져요'],
    gift: '생각이 가라앉는 고요',
    example: '둘이 앉던 연못가',
    choices: [
      ['말이 없어도 편했던 사이', '물결이 잦아든 뒤에도\n그 사람은 내 옆에 그대로 앉아 있었어요.'],
      ['물가에 오래 앉아 있던 밤', '물결이 다 지나가고\n흩어졌던 달이 다시 하나가 됐어요.']
    ],
    free: '손을 떼고 나서야\n달이 둥글게 보였어요.',
    arrive: '바람이 멎었어요. 물도 곧 조용해져요.',
    press: '한 번 눌러 보세요',
    hints: ['물을 한 번 건드려 보세요.', '이제 가만히 기다려 보세요.', '흩어진 달이 다시 모여요.'],
    touched: '가만히 두었더니 별이 보여요.',
    done: '물이 잔잔해지자 별이 보여요.'
  }
};

// 이번 방문 동안의 기억: 질문에서 고른 마음(asked), 지금 여는 병(bottle)과 고른 순간(choice), 병마다의 이름표(tags), 열어 본 병(opened, 연 순서).
// 화면을 새로 불러도 이어지게 sessionStorage에 둠(탭을 닫으면 사라짐). 저장소를 못 쓰면 지금 화면 동안만 기억
const KEY = 'mori-visit';
// 2026-12-16 남긴 이름표와 다시 쓰는 중인 이름표를 나눠, 읽고 돌려놓은 병만 가게에서 기억함.
const fresh = () => ({ asked: '', bottle: '', choice: null, selections: {}, tags: {}, opened: [], placed: {}, revisited: '', last: '', lastId: '' });
export const visit = fresh();
const isBottle = (id) => Object.hasOwn(memories, id);
const label = (text) => typeof text === 'string' ? text.slice(0, 18) : '';
try {
  const v = JSON.parse(sessionStorage.getItem(KEY) || 'null');
  if (v && Array.isArray(v.opened)) {
    visit.opened = [...new Set(v.opened.filter(isBottle))];
    for (const id of Object.keys(memories)) {
      if (v.tags?.[id]) visit.tags[id] = label(v.tags[id]);
      if (v.selections?.[id] === 0 || v.selections?.[id] === 1) visit.selections[id] = v.selections[id];
      if (visit.opened.includes(id)) visit.placed[id] = label(v.placed?.[id] ?? v.tags?.[id]);
    }
    for (const field of ['asked', 'bottle', 'lastId', 'revisited']) if (isBottle(v[field])) visit[field] = v[field];
    if (v.choice === 0 || v.choice === 1) {
      visit.choice = v.choice;
      if (visit.bottle) visit.selections[visit.bottle] = v.choice;
    }
    if (visit.lastId && typeof v.last === 'string') visit.last = v.last;
  }
} catch { /* 저장소를 못 쓰면 처음 온 것으로 */ }
const save = () => { try { sessionStorage.setItem(KEY, JSON.stringify(visit)); } catch { /* 지금 화면 동안만 기억 */ } };
export const keep = (patch) => { Object.assign(visit, patch); save(); };
// 2026-12-16 다른 병을 거쳐 다시 온 경우에도 해당 병에 고른 순간과 제목이 짝을 잃지 않게 함.
export function setTag(id, text, choice = null) {
  if (!isBottle(id)) return;
  keep({ bottle:id, choice, tags: { ...visit.tags, [id]: label(text) },
    selections: { ...visit.selections, [id]: choice } });
}
export const tagOf = (id) => visit.tags[id] || '';
export function markOpened(id) {
  if (!isBottle(id)) return;
  const again = visit.opened.includes(id);
  keep({ opened: again ? visit.opened : [...visit.opened, id], revisited: again ? id : '',
    placed: { ...visit.placed, [id]: tagOf(id) } });
}
export const placedName = (id) => visit.placed[id] || memories[id].short + ' 병';
export function leave() {
  Object.assign(visit, fresh());
  try { sessionStorage.removeItem(KEY); } catch { /* 탭에 저장하지 않은 경우 */ }
}

// 마지막 편지: 이름표에 적힌 말이 제목, 고른 순간이 있으면 그 편지, 직접 적었거나 이름이 없으면 free. name은 이름표가 없을 때 쓸 병 이름
export function letterOf(id, name) {
  const m = memories[id], i = visit.bottle === id ? visit.choice : visit.selections[id];
  // 2026-12-16 편지만 보아도 손님이 붙인 이름과 병이 건넨 것을 마주 읽을 수 있게 함. 빈 이름표에는 병 이름을 씀.
  const tag = tagOf(id);
  const choice = tag && m.choices[i]?.[0] === tag ? m.choices[i] : null;
  const origin = !tag ? '이 병에 담긴 풍경' : choice ? '고른 순간' : '직접 적은 순간';
  return { head: tag || name, origin, text: choice?.[1] || m.free, gift: m.gift };
}

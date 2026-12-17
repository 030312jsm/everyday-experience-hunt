// 2026-12-17 이름표를 제목으로 읽고, 그날의 장면과 그 장면에 어울리는 마지막 한마디를 잇는다.
// choices의 한 항목은 [이름표, 두 줄로 읽는 기억, 끝맺음]이다. 제목은 예전 방문 기록과 같게 둔다.
// 직접 쓴 제목에는 사연을 짐작하지 않고 풍경만 담은 free와 gift를 쓴다.
// touched는 직접 만졌을 때, done은 자동으로 감상했을 때 쓴다.
export const memories = {
  moss: {
    short: '이끼',
    mood: '다시 일어날 힘이 필요해요',
    feel: '눌렸다가 다시 일어서는 이끼',
    heard: '다시 일어날 힘이 필요하다고 하셨죠.',
    why: ['이끼를 눌렀다가 손을 떼어 보세요.', '작은 잎들이 저마다의 속도로 일어서요.'],
    poem: ['비가 그친 돌계단에서', '이끼가 천천히 고개를 들어요.'],
    example: '비 온 날의 돌계단',
    choices: [
      ['넘어졌을 때 잡아 준 손', '다시 두 발로 설 때까지\n내 손을 놓지 않았어요.', '그 온기가 지금도 힘이 돼요.'],
      ['느린 나를 기다려 준 사람', '몇 계단 위에서\n나를 보며 웃어 줬어요.', '덕분에 내 속도로 걸었어요.']
    ],
    free: '눌렸던 이끼가\n천천히 고개를 들어요.',
    gift: '우리도 서두르지 말아요.',
    arrive: '비가 그쳤어요. 돌계단은 아직 촉촉해요.',
    press: '꾹 눌렀다 떼어 보세요',
    hints: ['이끼를 꾹 눌렀다가 손을 떼어 보세요.', '눌렸던 잎이 천천히 일어서요.', '손이 닿은 자리에 새순이 돋아요.'],
    touched: '손끝에서 시작된 초록빛이 계단 끝까지 번졌어요.',
    done: '맨 위 계단까지 푸르러졌어요.'
  },
  wave: {
    short: '파도',
    mood: '기다리는 게 있어요',
    feel: '멀어졌다 돌아오는 파도',
    heard: '기다리는 게 있다고 하셨죠.',
    why: ['모래 위에 선을 그어 보세요.', '저 멀리 물러난 파도가 다시 발끝까지 와요.'],
    poem: ['그해 여름 모래 위엔', '발자국 두 줄이 나란했어요.'],
    example: '스무 살 여름의 바다',
    choices: [
      ['나란히 걸었던 여름밤', '파도가 우리 발자국을\n하나씩 지우며 따라왔어요.', '다음 여름에도 같이 걸어요.'],
      ['다시 만나자던 약속', '파도가 발끝에 닿을 때마다\n그날 들은 말이 떠올라요.', '“우리, 여기서 또 만나요.”']
    ],
    free: '바닷물이 발끝에 닿았다가\n천천히 물러나요.',
    gift: '다음 파도까지 한숨 돌려요.',
    arrive: '파도가 물러나고 젖은 모래가 드러났어요.',
    press: '누른 채로 선을 그어 보세요',
    hints: ['모래 위에 보고 싶은 사람의 이름을 적어 보세요.', '파도가 지나가면 모래가 다시 매끈해져요.', '저 멀리서 다음 파도가 다가와요.'],
    sub: '선 하나만 그어도 좋아요.',
    touched: '선을 그은 자리에 은빛 물결이 밀려와요.',
    done: '물이 물러난 자리에 은빛이 번져요.'
  },
  blanket: {
    short: '이불',
    mood: '곁에 누가 있었으면 해요',
    feel: '온기가 남아 있는 이불',
    heard: '곁에 누가 있었으면 한다고 하셨죠.',
    why: ['누군가 먼저 일어난 자리에 손을 얹어 보세요.', '이불 속엔 아직 온기가 남아 있어요.'],
    poem: ['네가 일어난 자리엔', '아직 온기가 남아 있어요.'],
    example: '엄마가 덮어 주던 이불',
    choices: [
      ['잠든 나를 덮어 주던 손', '잠결에 이불 끝이\n어깨에 살며시 닿았어요.', '마음 놓고 다시 잠들었어요.'],
      ['먼저 일어난 사람의 빈자리', '가만히 손을 얹어 보니\n그 자리가 아직 따뜻했어요.', '꼭 옆에 있는 것 같았어요.']
    ],
    free: '이불 한쪽에 남은 온기가\n손끝까지 전해져요.',
    gift: '오늘 밤은 편히 자요.',
    arrive: '이불 한쪽에 누군가 누웠던 자리가 남아 있어요.',
    press: '누른 채로 쓸어 보세요',
    hints: ['이불에 손을 올려 보세요.', '손바닥 아래로 이불이 폭신하게 들어가요.', '이불을 쓸면 손길을 따라 주름이 펴져요.'],
    touched: '손이 지나간 자리에 온기가 남았어요.',
    done: '온기가 이불 끝까지 번졌어요.'
  },
  cloud: {
    short: '구름',
    mood: '그냥 좀 쉬고 싶어요',
    feel: '몸을 기댈 수 있는 구름',
    heard: '그냥 좀 쉬고 싶다고 하셨죠.',
    why: ['구름 위에 가만히 손을 얹어 보세요.', '푹신한 베개처럼 손을 받쳐 줄 거예요.'],
    poem: ['아무도 나를 부르지 않던 오후를', '한 병 가득 담아 두었어요.'],
    example: '기차에서 빌린 어깨',
    choices: [
      ['말없이 내어 주던 어깨', '내 고개가 기울 때마다\n어깨를 살짝 낮춰 줬어요.', '덕분에 한숨 푹 잤어요.'],
      ['아무 일정도 없던 오후', '창밖으로 구름 한 점이\n느릿느릿 흘러갔어요.', '그날은 시계를 안 봤어요.']
    ],
    free: '구름이 푹신한 베개처럼\n몸을 가만히 받쳐 줘요.',
    gift: '어깨가 한결 가벼워져요.',
    arrive: '발아래로 푹신한 구름이 펼쳐져요.',
    press: '가만히 눌러 보세요',
    hints: ['구름을 가만히 눌러 보세요.', '손이 푹신한 구름 속으로 들어가요.', '이제 힘을 풀고 잠깐 쉬어 가요.'],
    touched: '손이 닿은 구름에 새벽빛이 내려앉았어요.',
    done: '쉬는 동안 날이 밝았어요.'
  },
  pool: {
    short: '달그늘',
    mood: '생각이 너무 많아요',
    feel: '달빛이 비치는 잔잔한 물',
    heard: '생각이 너무 많다고 하셨죠.',
    why: ['손끝으로 물을 살짝 건드려 보세요.', '물결이 잦아들면 달이 다시 또렷해져요.'],
    poem: ['물에 비친 달이 예뻐서', '달빛까지 한 병 떠 왔어요.'],
    example: '둘이 앉던 연못가',
    choices: [
      ['말이 없어도 편했던 사이', '나란히 앉아\n물에 비친 달을 바라봤어요.', '할 말을 찾지 않아도 됐어요.'],
      ['물가에 오래 앉아 있던 밤', '물결이 잦아들자\n둥근 달이 다시 보였어요.', '마음도 한결 잔잔해졌어요.']
    ],
    free: '작은 물결이 잦아들고\n물 위에 달빛이 남아요.',
    gift: '잠시 달만 바라봐도 좋아요.',
    arrive: '잔잔한 물 위에 달이 비쳐요.',
    press: '물을 살짝 건드려 보세요',
    hints: ['손끝으로 물을 살짝 건드려 보세요.', '손을 떼고 물결을 바라보세요.', '흔들리던 달이 다시 또렷해져요.'],
    touched: '손끝에서 번진 물결이 잦아들자 별이 보여요.',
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
  // 2026-12-17 같은 병도 떠올린 순간에 따라 끝맺음이 달라진다. 직접 적은 이름에는 선택지의 사연을 붙이지 않는다.
  const tag = tagOf(id);
  const choice = tag && m.choices[i]?.[0] === tag ? m.choices[i] : null;
  const origin = !tag ? '이 병에 담긴 풍경' : choice ? '떠오른 순간' : '직접 쓴 이름표';
  return { head: tag || name, origin, text: choice?.[1] ?? m.free, gift: choice?.[2] ?? m.gift };
}

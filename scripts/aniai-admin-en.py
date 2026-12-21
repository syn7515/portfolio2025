"""The press admin (admin.html) in English, for the portfolio's copy only: the tool itself is Korean-only.

Called by sync-aniai-site.sh on the copied file. Every Korean string the page has is listed here, longest first, so a
short one never cuts into a longer one; the sentences built around Korean particles (the article reader's notes) are
rewritten whole. Fails if a string is missing (the admin changed: update the list) or if any Korean is left after.

usage: python3 aniai-admin-en.py <copied admin.html>
"""
import re
import sys

# Built from Korean particles (을/를, 은/는): whole lines.
LINES = [
    ("let m = got.length ? jo(got.join('·'), '을', '를') + ' 기사에서 가져왔어요.' : (kept.length ? '' : '기사에서 제목과 날짜를 찾지 못했어요. 직접 채워 주세요.');",
     "let m = got.length ? got.join(' and ') + ' read from the article.' : (kept.length ? '' : 'Couldn’t find a headline or date in the article. Fill them in by hand.');"),
    ("if (kept.length) m += (m ? ' ' : '') + jo(kept.join('·'), '은', '는') + ' 직접 쓴 내용을 그대로 뒀어요.';",
     "if (kept.length) m += (m ? ' ' : '') + kept.join(' and ') + ' kept as you wrote it.';"),
    ("if (got.length && miss.length) m += ' ' + jo(miss.join('·'), '은', '는') + ' 찾지 못했어요.';",
     "if (got.length && miss.length) m += ' ' + miss.join(' and ') + ' not found.';"),
    ("// 을/를, 은/는 after the last field name", "// a particle after the last field name (Korean original)"),
    ("const one = (l, nm) => { const n = place(v, l); return `${nm} 화면 ${n}번째${n > 3 ? ' · ‘더 보기’ 뒤' : ''}` };",
     "const one = (l, nm) => { const n = place(v, l); return `${nm} page, no. ${n}${n > 3 ? ', after ‘More’' : ''}` };"),
    ('<html lang="ko" data-lang="ko"', '<html lang="en" data-lang="en"'),
]

STRINGS = {
    # notes in the code
    '추가하기에 비밀번호': 'a password on adding',
    '미디어 어드민 페이지에도 와인색 얹자': 'the press admin in wine too',
    '면이랑 CTA/ 컴포넌트 위주로 쓰는게 좋을듯': 'mostly on the surfaces and the CTAs / components',
    '순서/수정/삭제 등등 모두에 해당되는 버튼으로': 'on every button: order, edit, delete',
    '개별 기사도 정보 위계가 잘 안 보여': 'the rows’ hierarchy is hard to read',
    '이 두 영역 선이나 면으로 확실히 구분하는 게 좋겠어': 'the two halves set clearly apart, by a line or a surface',
    '카드로 감싸기보다는 화면 넓게\n   쓰자", "선으로 위쪽 GNB까지 연결", "면도 살짝"': 'the page kept open rather than the form\n   boxed", "a line up to the header", "a light tint too"',
    '아티클 시작선 하단 텍스트 시작선이랑 같게': 'the rows starting on the heading’s line',
    'English 3 옆에 공간 부족해 보여': 'too little room beside English 3',
    'B 좋고': 'B, good',
    '기사 아이템 스페이싱': 'the rows’ spacing',
    '드래그할 때 양쪽 동시에 드래그되는 게 아니라 필요 영역만': 'a drag selecting only where it’s needed, not both halves at once',
    '아티클이랑 에드 타이틀 라벨 위 마진값 조금 넓어 보여': 'the room above the two headings a little wide',
    'Add an article이랑 Article 아직 필요 이상으로 눈에 띄어': 'Add an article and Articles still louder than they need to be',
    '링크 붙여넣을 때\n   튀는 프레임': 'a frame that jumps\n   as a link is pasted',
    '기사 추가 채우려고 할 때만 트랜지션으로': 'a transition only while the article form is being filled',
    '기존 리스트는\n   그대로 두고': 'the list\n   left as it is',
    '이런 설명 없이도 미리보기처럼 보이게': 'reading as a preview without a caption',
    '점선으로만 처리하니까 시선이 안 가': 'dashes alone don’t draw the eye',
    '기사 제목 웨이트랑 사이즈 너무 큰 것 같아': 'the headline’s weight and size too large',
    '잠금 모달로, OTP 입력 창으로': 'the lock as a modal, a one-time-code field',
    '빡빡하고 위계가 안 들어와, 라디오 말고 다른 방법': 'cramped, no clear hierarchy: something other than radios',
    '미리보기를 폼 영역 밖에, 신박한 인터랙션': 'the preview outside the form, a fresh interaction',
    '위쪽으로 오버스크롤할 때 위쪽 영역에 그레이 배경이랑 구분선 안 비쳐\n   보이도록': 'no grey or line showing above the page\n   when it’s pulled down past its top',
    '기사 제목 일립시스 처리하자': 'the headlines cut with an ellipsis',
    '배너 레이아웃 해치지\n   않는 곳에': 'the banner somewhere it doesn’t\n   break the layout',
    '두 버튼 더 나은 자리': 'a better place for the two buttons',
    '기사간 구분선은 회색으로 되돌려줘': 'the lines between articles back to grey',
    '숫자 웨이트랑 컬러': 'the counts’ weight and colour',
    'pill 형태말고 라운딩된 버튼': 'rounded buttons rather than pills',
    '클릭하면 슬라이드': 'slide on click',
    '버튼 그룹으로 멀티셀렉': 'a button group, more than one on',
    '중앙 구분선이랑 외곽 바운더리 다른 게 싫다': 'the middle line and the outline should not differ',
    '다를 때는 안 보여도 돼': 'no line needed where the halves differ',
    '한국어 영어 묶어져 있어야': 'Korean and English joined as one',
    '카드 위에 프리뷰 라벨, 기사보다 살짝 안쪽으로': 'a preview label over the card, set in a little from the heading',
    '라벨만 얹지 말고 약간 연한 와인으로 영역': 'not a label alone: a pale wine area',
    '추가할 때는 하단 텍스트 필요 없어': 'no need for the text below while adding',
    '아래로 내려가는 모션은 별로': 'the slide down isn’t right',
    '웹에서 full width 쓰지 말자': 'not full width on the web',
    '모바일 폼에서 한 화면에 한 항목씩': 'the mobile form one field a screen',
    '평소에는 기사 리스트만 보이다가 추가 버튼 눌러서 바텀싯': 'the list alone until the add button brings up a bottom sheet',
    '모바일에 맞게 컴포넌트 다시 조정': 'the components re-tuned for mobile',
    '기사 옆 링크가 한 덩어리로 읽힌다': 'the link beside the heading reads as one with it',
    '이거 붙여줘': 'join these',
    # page
    'Aniai — 미디어 관리': 'Aniai — Press',
    'Aniai 홈': 'Aniai home',
    '미디어 관리': 'Press',
    '다시 잠그기': 'Lock',
    '회사 페이지에서 보기': 'View on company page',
    '추가될 카드': 'The new card',
    '수정 중인 카드': 'The card being edited',
    '비밀번호를 입력해 주세요': 'Enter the password',
    '기사를 추가·수정·삭제하려면 비밀번호 4자리가 필요해요.': 'Adding, editing or deleting articles takes the 4-digit password.',
    '비밀번호 4자리': 'The 4-digit password',
    '1번째 자리': 'Digit 1',
    '2번째 자리': 'Digit 2',
    '3번째 자리': 'Digit 3',
    '4번째 자리': 'Digit 4',
    '홈페이지로 돌아가기': 'Back to the website',
    '홈페이지에서 확인하기': 'See it on the website',
    '홈페이지에서 보기': 'View on the website',
    '미리보기': 'Preview',
    '닫기': 'Close',
    '이전': 'Back',
    '다음': 'Next',
    '기사 추가': 'Add an article',
    '기사 링크': 'Article link',
    '매체명': 'Outlet',
    '예: 한국경제, TechCrunch': 'e.g. TechCrunch',
    '제목': 'Headline',
    '기사 제목 그대로': 'As it appears in the article',
    '날짜': 'Date',
    '보여 줄 화면': 'Show on',
    '한국어': 'Korean',
    '영어': 'English',
    '한국어·영어 화면': 'Korean and English pages',
    '한국어 화면': 'Korean page',
    '영어 화면': 'English page',
    '추가하기': 'Add',
    '취소': 'Cancel',
    '기사': 'Articles',
    '보기': 'View',
    '전체': 'All',
    '불러오는 중…': 'Loading…',
    '되돌리기': 'Undo',
    # form messages
    '비어 있는 칸을 채워 주세요.': 'Fill in the empty fields.',
    '기사 링크는 https:// 로 시작하는 주소여야 해요.': 'The article link has to start with https://.',
    '이미 추가한 기사예요. 목록에서 수정해 주세요.': 'This article is already in the list. Edit it there.',
    # showErr() tells this one apart by how it starts: keep the two in step
    '영어 화면에는 한글이 보이면 안 돼요. 보여 줄 화면을 ‘한국어’로 바꾸거나, 영문 매체명·제목을 넣어 주세요.': 'The English page can’t show Korean. Show it on ‘Korean’, or use the English outlet and headline.',
    '기사 제목이 여기에 들어가요': 'The headline goes here',
    '링크를 넣으면 기사에서 제목과 날짜를 읽어 와요.': 'Paste a link and the headline and date are read from the article.',
    '기사에서 제목과 날짜를 읽는 중…': 'Reading the headline and date…',
    '이 주소에는 기사가 없어요. 지워졌거나 주소가 틀렸을 수 있어요.': 'There’s no article at this link. It may have been taken down, or the link is wrong.',
    '기사 사이트가 응답하지 않아요. 직접 채워 주세요.': 'The article’s site isn’t answering. Fill it in by hand.',
    '이 링크에서는 기사 정보를 읽지 못했어요. 직접 채워 주세요.': 'Couldn’t read this link. Fill it in by hand.',
    '저장 중…': 'Saving…',
    '잠금을 풀면 저장할 수 있어요': 'Unlock to save',
    '잠금을 풀면 추가할 수 있어요': 'Unlock to add',
    '저장': 'Save',
    '편집 권한이 없어서 저장하지 못했어요. 편집자만 기사를 추가하고 고칠 수 있어요.': 'Couldn’t save: only editors can add and edit articles.',
    '저장 공간이 가득 찼어요. 오래된 기사를 지운 뒤 다시 시도해 주세요.': 'Storage is full. Delete older articles and try again.',
    '저장하지 못했어요. 잠시 뒤 다시 시도해 주세요.': 'Couldn’t save. Try again in a moment.',
    '먼저 비밀번호로 잠금을 풀어 주세요.': 'Unlock with the password first.',
    '비밀번호가 맞지 않아요.': 'That isn’t the password.',
    '잠금을 풀었어요. 이 탭을 닫기 전까지 유지돼요.': 'Unlocked until you close this tab.',
    '지금은 저장할 수 없어요.': 'Can’t save right now.',
    '저장했어요': 'Saved',
    '추가했어요': 'Added',
    '기사 수정': 'Edit article',
    '삭제했어요': 'Deleted',
    # why an article isn't shown: "<reason> not on the company page."
    'https:// 링크가 없어서': 'No https:// link:',
    '비어 있는 칸이 있어서': 'Empty fields:',
    '영어 화면에 한글이 들어가서': 'Korean on the English page:',
    '홈페이지에 안 보여요.': 'not on the website.',
    '날짜 없음': 'No date',
    '매체명 없음': 'No outlet',
    '화면 없음': 'No page',
    '(새 탭에서 열림)': '(opens in a new tab)',
    '제목 없음': 'No headline',
    '수정': 'Edit',
    '삭제': 'Delete',
    '여기까지 처음에 보여요 · 아래는 ‘더 보기’를 눌러야 보여요': 'Shown first down to here · the rest under ‘More’',
    '영어 화면에 보이는 기사가 없어요.\\n영어 홈페이지에는 지금 플레이스홀더 카드가 보여요.': 'Nothing on the English page yet.\\nIt shows placeholder cards for now.',
    '한국어 화면에 보이는 기사가 없어요.\\n한국어 홈페이지에는 지금 플레이스홀더 카드가 보여요.': 'Nothing on the Korean page yet.\\nIt shows placeholder cards for now.',
    '아직 추가한 기사가 없어요.\\n홈페이지에는 지금 플레이스홀더 카드가 보여요.': 'No articles yet.\\nThe website shows placeholder cards for now.',
    '되돌렸어요': 'Undone',
    '되돌리지 못했어요': 'Couldn’t undo',
    '기사 목록을 아직 불러오지 못했어요. 인터넷 연결을 확인해 주세요.': 'Couldn’t load the articles yet. Check your connection.',
    'claude.ai에 로그인한 상태에서 아티팩트 링크로 열어야 기사를 보고 추가할 수 있어요.': 'Sign in to see and add articles.',
    '기사 목록을 열 수 없어요.': 'Can’t open the articles.',
    '로컬 미리보기예요. 여기서 추가한 기사는 이 브라우저에만 저장되고, 실제 저장은 아티팩트에서 돼요.': 'Preview: articles added here are kept in this browser only.',
    '보기 권한만 있어요. 편집자만 기사를 추가하고 고칠 수 있어요.': 'View only: only editors can add and edit articles.',
    '수정하던 기사가 다른 곳에서 삭제됐어요': 'The article you were editing was deleted elsewhere',
    '기사 목록을 불러오지 못했어요. 페이지를 새로 열어 주세요.': 'Couldn’t load the articles. Reload the page.',
    # comment quotes (2026-12-21, later in the day)
    '캘린더 아이콘 다른 거': 'a different calendar icon',
    "세그먼트 컨트롤 차라리 '기사' 라벨 아래에": "put the segmented control under the ‘Articles’ label instead",
    '미리보기 카드는 세그먼트 컨트롤 위로 올라오는 게 정보 위계상 맞지 않을까': 'shouldn’t the preview card sit above the segmented control, by hierarchy',
    '홈페이지에서 확인하기 세그먼트 컨트롤 옆으로': 'move the website link next to the segmented control',
    '아무런 기사 없을 때 이 영역이 아예 필요 없을 것 같아': 'with no articles this area isn’t needed at all',
    '기사 추가 영역을 다 확장했다가 프리뷰 생기면서 밀려서 들어오는 느낌으로': 'let the add area take the whole width, then get pushed aside as the preview comes in',
    '프리뷰는 새로운 영역 안 들어오고 와인 위에서 올라오게': 'no new area for the preview: let it rise on the wine',
    '들어오는 트랜지션 마음에 안 들어': 'I don’t like how it comes in',
    '기사 제목도 화살표 빼고 밑줄 형태로 통일': 'article titles too: drop the arrow, use the underline',
    '아이콘 마이크로 인터랙션': 'a micro-interaction on the icon',
    '스크림 줄여서 옆 텍스트랑 붙이고 클릭 영역은 더 크게': 'smaller hover plate, closer to the text, bigger hit area',
}

p = sys.argv[1]
s = open(p, encoding='utf-8').read()
for ko, en in LINES:
    if ko not in s:
        sys.exit(f'aniai-admin-en: line not found in {p}: {ko[:60]}')
    s = s.replace(ko, en)
for ko in sorted(STRINGS, key=len, reverse=True):
    if ko not in s:
        sys.exit(f'aniai-admin-en: string not found in {p}: {ko}')
    s = s.replace(ko, STRINGS[ko])
left = sorted(set(re.findall(r'[^\s\'"`<>]*[가-힣][^\s\'"`<>]*', s)))
if left:
    sys.exit(f'aniai-admin-en: Korean left in {p}: {left[:12]}')
open(p, 'w', encoding='utf-8').write(s)

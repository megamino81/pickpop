# Text Actions

어느 앱에서든 텍스트를 마우스로 드래그하면 포인터 근처에 작은 액션 바가 나타나는 GNOME Shell 확장입니다.

| 액션 | 동작 |
|---|---|
| 번역 | DeepL로 한국어(KO) 번역 후 바 안에 표시. 이미 한글인 텍스트에서는 숨김 |
| 교정 | 영어 문장의 문법과 표현을 DeepL Write로 교정. 여러 단어로 된 영어 텍스트를 선택했을 때만 표시 |
| 검색 | 기본 브라우저로 Google 검색 (URL은 설정에서 변경 가능) |
| 사전 | 단어 하나를 선택했을 때만 표시. 네이버 영어사전을 브라우저로 엶 |
| 복사 | 선택한 텍스트를 클립보드에 복사 |

## 요구 사항

- Ubuntu 24.04 / **GNOME Shell 46** (Wayland에서 개발 및 사용 확인. `metadata.json`이 `46`만 지정)
- [DeepL API](https://www.deepl.com/pro-api) 키 (번역 사용 시). Free 키(`:fx`로 끝남)와 Pro 키 모두 지원

## 설치

```sh
cd text-actions@mypop
./install.sh
```

Wayland에서는 새로 설치한 확장을 로드하려면 **로그아웃 후 재로그인**이 필요합니다. 그 뒤 활성화합니다.

```sh
gnome-extensions enable text-actions@mypop
gnome-extensions info text-actions@mypop   # State: ACTIVE 이면 정상
```

> **교정 기능 참고:** DeepL Write API는 번역 API와 별개의 엔드포인트(`/v2/write/rephrase`)입니다. 사용 중인 DeepL 플랜(특히 Free)에서 지원되지 않으면 "교정(Write) API 접근이 거부되었습니다"라고 표시됩니다. 번역은 되는데 교정만 이 오류가 나면 플랜 문제입니다.

## 설정

```sh
gnome-extensions prefs text-actions@mypop
```

| 항목 | 설명 |
|---|---|
| DeepL API 키 | Free 키는 39자이며 `:fx`로 끝납니다. `:fx`로 끝나면 `api-free.deepl.com`, 아니면 `api.deepl.com`으로 요청합니다 |
| 검색 URL | `%s`가 URL 인코딩된 검색어로 치환됩니다. 기본값 `https://www.google.com/search?q=%s` |
| 최대 선택 길이 | 이 길이를 넘는 선택은 무시합니다 (기본 3000자) |

## 사용법

1. 아무 앱에서 텍스트를 마우스로 드래그(또는 더블클릭)합니다.
2. 포인터 아래에 바가 나타납니다. 화면 아래쪽에서는 위로 뒤집혀 표시됩니다.
3. 원하는 액션을 누릅니다. 번역 결과는 바 안에 표시되고, "결과 복사"로 복사할 수 있습니다.
4. 바 위쪽의 가는 손잡이(`—`)를 끌면 바를 원하는 위치로 옮길 수 있습니다. 옮긴 뒤에는 번역 결과가 늘어나도 위치가 유지되고 아래로만 커집니다. 새로 텍스트를 선택하면 다시 포인터 근처에 뜹니다.
5. 바 바깥을 클릭하거나(우클릭 포함) `Esc`를 누르면 닫힙니다.

## 동작 방식과 한계

- 선택 감지는 **PRIMARY 선택**(X11/Wayland의 "드래그하면 자동으로 잡히는 선택")의 변경과 마우스 버튼 상태를 조합해 판단합니다. 그래서 키보드(Shift+방향키, Ctrl+A)로 만든 선택에는 바가 뜨지 않습니다.
- 선택해도 PRIMARY를 갱신하지 않는 앱(일부 Electron 앱, 캔버스 기반 앱 등)은 지원되지 않습니다.
- 바 위치는 마우스를 뗀 지점 기준입니다. 다른 앱 안의 선택 영역 좌표는 알 수 없습니다.
- 텍스트는 **번역 버튼을 눌렀을 때만** DeepL로 전송됩니다. 선택만으로는 외부로 아무것도 나가지 않습니다. DeepL 키는 GSettings에 평문으로 저장됩니다.
- 진단용 로그는 기본적으로 꺼져 있습니다. 켜는 방법은 아래 "문제 해결"을 참고하세요. 로그에는 선택 텍스트나 키가 아니라 길이와 좌표만 기록됩니다.

## 문제 해결

진단 로그를 보려면 `text-actions@mypop/log.js`에서 `DEBUG`를 `true`로 바꾸고 다시 설치한 뒤 재로그인합니다. 로그는 `[text-actions]` 접두사로 출력됩니다. (에러는 `DEBUG`와 무관하게 항상 기록됩니다.)

```sh
journalctl -f -o cat /usr/bin/gnome-shell | grep -E "text-actions|JS ERROR"
```

| 증상 | 확인할 것 |
|---|---|
| State가 `ERROR` | 위 로그의 `ImportError` 등 메시지. 새 모듈을 추가했다면 `install.sh`의 `--extra-source`에 포함했는지 확인 |
| 바가 전혀 안 뜸 | 확장이 ACTIVE인지, 재로그인 했는지, 로그에 `owner-changed PRIMARY`가 찍히는지 |
| 번역 오류 "키가 올바르지 않습니다" | 키가 정확한지(`:fx` 포함 여부). 오류 메시지에 키 길이와 사용된 서버(Free/Pro)가 표시됩니다 |
| 오류 "월 사용량 초과" | DeepL Free 플랜은 월 50만 자 제한 |

## 개발

개발 방법(재로그인 없이 테스트하는 중첩 Shell 사용법, 구조, 주의점)은 [CLAUDE.md](CLAUDE.md)를 참고하세요.

```sh
# JS 코드 변경 후: 중첩 Shell에서 테스트
./install.sh
dbus-run-session -- gnome-shell --nested --wayland
```

구조 요약: `selectionWatcher.js`(선택 감지) → `actionBar.js`(UI) → `actions/*`(액션 플러그인), `deepl.js`(번역 API), `prefs.js`(설정 창).

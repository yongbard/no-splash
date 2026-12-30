# diving_261230 — 물보라 없이 (가칭)

## JIRA
없음 (취미)

## 목적
높은 곳에서 뛰어내려 커맨드로 공중 기술을 잇는 실사풍 3D 다이빙 웹게임. 로그라이크 한 판과 패시브 트리 200칸이 목표.

## 현재 상태
2026-12-30 1단계 둘째 판 배포: https://yongbard.github.io/no-splash/
- 있는 것: 해 뜨는 바닷가 절벽 한 곳(27m, 공중 6.5초), 기술 10개, 기술 사이에 방향을 누르고 있으면 하는 자세 4개, 입수 등급 5개, 선수 남·녀, 키보드·폰 조작, 최고 기록 저장
- 없는 것: 한 판 진행(목표 점수, 카드, 심판), 패시브 트리, 다른 장소. 2단계부터 만든다.
- 다음: 사용자가 해 보고 손맛과 그림을 확인한 뒤 2단계

## 데이터
없음. 재료 출처는 docs/credits.md

## 모델(출처)
없음 (사람 몸은 Microsoft Rocketbox, MIT)

## 폴더 구조
```
diving_261230/
├── README.md, HISTORY.md, package.json, tsconfig.json, vite.config.ts
├── .github/workflows/pages.yml     main 에 push 하면 시험·빌드·배포
├── docs/
│   ├── 2026-12-30-design.md        기획서
│   ├── 2026-12-30-phase1-plan.md   1단계 계획
│   └── credits.md                  재료 출처
├── src/
│   ├── index.html, style.css       화면
│   ├── main.ts                     진행, 카메라, 입력, 저장
│   ├── sound.ts                    소리(모두 코드로 만듦)
│   ├── peek.html                   자세 보는 개발용 화면(배포 안 됨)
│   ├── core/moves.ts               기술 10개와 커맨드 맞추기
│   ├── core/dive.ts                다이빙 규칙과 점수
│   ├── core/core.test.ts           규칙 시험 12개
│   ├── game/stage.ts               절벽, 하늘, 빛, 화면 효과
│   ├── game/water.ts               바다 물결, 굴절, 반사, 물속
│   ├── game/splash.ts              물보라와 거품
│   ├── game/diver.ts               선수 몸, 자세, 살갗
│   ├── public/                     선수·절벽 모델과 그림
│   └── tools/
│       ├── swimmer.py, swimmer.sh  선수 모델 만들기 (Blender). 뒤에 m 또는 f
│       ├── thin.mjs                절벽 원본의 면 수 줄이기. cliff.sh 보다 먼저
│       ├── cliff.py, cliff.sh      절벽 쌓고 그늘 굽기 (Blender, 약 80초)
│       ├── pack.mjs                모델·그림 줄이기. 뒤에 body, cliff, sky
│       ├── play.mjs                자동 플레이 확인 (약 2분)
│       ├── shots.mjs, sheet.mjs    장면 사진과 모아 보기
│       ├── peek.mjs                자세 사진
│       └── score_check.py          커맨드 겹침, 목표 점수 계산
├── archive/pool/                  첫 판의 밤 수영장(모델, 그림, 만드는 코드)
├── data/                           원본 재료, 중간 파일, 사진 (git 에 안 넣음)
└── conversations/                  대화 기록 (git 에 안 넣음)
```

## 실행
```
npm run dev                         http://localhost:5178
npm test
npm run typecheck
npm run build
node src/tools/play.mjs             dev 를 켠 채 자동 플레이 확인
node src/tools/shots.mjs title,front,flop,perfect
```
그림이 무거우면 주소 뒤에 ?q=low, WebGL2 로 강제하려면 ?gl

숫자 점검 (conda env audio_1):
```
PYTHONUTF8=1 C:/Users/USER/anaconda3/envs/audio_1/python.exe src/tools/score_check.py
```

## 경로
- 로컬: C:\Users\USER\Desktop\yongbeom\diving_261230
- 레포: https://github.com/yongbard/no-splash
- 서버: 없음

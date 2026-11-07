# GitHub 원문 전수 출처 인벤토리 — 2026-11-07

이 문서는 작업별 필독 자료를 지정하는 MASTER_SOURCE_CROSSWALK_20261107.md와 함께 사용한다. GitHub에 남아 있는 원문이 마스터 플랜의 작은 요약으로 사라지지 않게 하는 색인이다. 인덱스 작성이 전체 원문 전문 정독 또는 실제 기능 완료를 뜻하지 않는다. 과거 승인/정정/대안 거절/AI 가설/구현 상태를 구별한다.
## 1. 원문 범위와 변경 감지

이번 조회: main 커밋 99d8e06f65e7069c313cc17f9b24c546a1fc0be9, 디자인 원본 브랜치 9368c2436f1d009031f9109b61d4f1c77131d3e9. GitHub의 archive 29개, main 기타 문서 56개, 디자인 PNG 22장, Issue 32개, PR 31개, 일반 댓글 168개를 경로·URL로 색인했다. 인라인 PR 리뷰 댓글은 별도 API 조회에서 0개였다. GitHub 외 원문/로컬 미push 파일/대화 전체가 이 목록에 모두 있다고 단정 금지. 작업 시 변경된 Issue/댓글/PR과 파일 head SHA를 재조회하고 source_register 및 crosswalk 갱신.
## 2. Archive 00–28 원문 29개

| ID | 원문(고정 SHA) | bytes |
|---|---|---:|
| 00 | [docs/archive/00_새대화_인계안내.md](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/archive/00_%EC%83%88%EB%8C%80%ED%99%94_%EC%9D%B8%EA%B3%84%EC%95%88%EB%82%B4.md) | 52154 |
| 01 | [docs/archive/01_프로젝트_연구보고서_전체맥락.md](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/archive/01_%ED%94%84%EB%A1%9C%EC%A0%9D%ED%8A%B8_%EC%97%B0%EA%B5%AC%EB%B3%B4%EA%B3%A0%EC%84%9C_%EC%A0%84%EC%B2%B4%EB%A7%A5%EB%9D%BD.md) | 93935 |
| 02 | [docs/archive/02_프로토타입_설계명세서_협의용.md](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/archive/02_%ED%94%84%EB%A1%9C%ED%86%A0%ED%83%80%EC%9E%85_%EC%84%A4%EA%B3%84%EB%AA%85%EC%84%B8%EC%84%9C_%ED%98%91%EC%9D%98%EC%9A%A9.md) | 135687 |
| 03 | [docs/archive/03_의사결정기록_연대기_채택보류폐기.md](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/archive/03_%EC%9D%98%EC%82%AC%EA%B2%B0%EC%A0%95%EA%B8%B0%EB%A1%9D_%EC%97%B0%EB%8C%80%EA%B8%B0_%EC%B1%84%ED%83%9D%EB%B3%B4%EB%A5%98%ED%8F%90%EA%B8%B0.md) | 102930 |
| 04 | [docs/archive/04_구현현황_프로토타입범위_검증계획.md](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/archive/04_%EA%B5%AC%ED%98%84%ED%98%84%ED%99%A9_%ED%94%84%EB%A1%9C%ED%86%A0%ED%83%80%EC%9E%85%EB%B2%94%EC%9C%84_%EA%B2%80%EC%A6%9D%EA%B3%84%ED%9A%8D.md) | 66020 |
| 05 | [docs/archive/05_공식매뉴얼_비교조사_레지스터.md](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/archive/05_%EA%B3%B5%EC%8B%9D%EB%A7%A4%EB%89%B4%EC%96%BC_%EB%B9%84%EA%B5%90%EC%A1%B0%EC%82%AC_%EB%A0%88%EC%A7%80%EC%8A%A4%ED%84%B0.md) | 39581 |
| 06 | [docs/archive/06_비정형_창작조작_공식선례_탐색.md](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/archive/06_%EB%B9%84%EC%A0%95%ED%98%95_%EC%B0%BD%EC%9E%91%EC%A1%B0%EC%9E%91_%EA%B3%B5%EC%8B%9D%EC%84%A0%EB%A1%80_%ED%83%90%EC%83%89.md) | 13339 |
| 07 | [docs/archive/07_세부_파라미터_컨트롤_패턴_카탈로그.md](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/archive/07_%EC%84%B8%EB%B6%80_%ED%8C%8C%EB%9D%BC%EB%AF%B8%ED%84%B0_%EC%BB%A8%ED%8A%B8%EB%A1%A4_%ED%8C%A8%ED%84%B4_%EC%B9%B4%ED%83%88%EB%A1%9C%EA%B7%B8.md) | 16126 |
| 08 | [docs/archive/08_AI_스킬_라이브러리_및_AI친화_코드_아키텍처_연구.md](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/archive/08_AI_%EC%8A%A4%ED%82%AC_%EB%9D%BC%EC%9D%B4%EB%B8%8C%EB%9F%AC%EB%A6%AC_%EB%B0%8F_AI%EC%B9%9C%ED%99%94_%EC%BD%94%EB%93%9C_%EC%95%84%ED%82%A4%ED%85%8D%EC%B2%98_%EC%97%B0%EA%B5%AC.md) | 22804 |
| 09 | [docs/archive/09_스킬_제작_테스트_관리_UX_비교연구.md](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/archive/09_%EC%8A%A4%ED%82%AC_%EC%A0%9C%EC%9E%91_%ED%85%8C%EC%8A%A4%ED%8A%B8_%EA%B4%80%EB%A6%AC_UX_%EB%B9%84%EA%B5%90%EC%97%B0%EA%B5%AC.md) | 13816 |
| 10 | [docs/archive/10_실험결과_부분채택_충돌해결_UX_연구.md](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/archive/10_%EC%8B%A4%ED%97%98%EA%B2%B0%EA%B3%BC_%EB%B6%80%EB%B6%84%EC%B1%84%ED%83%9D_%EC%B6%A9%EB%8F%8C%ED%95%B4%EA%B2%B0_UX_%EC%97%B0%EA%B5%AC.md) | 7792 |
| 11 | [docs/archive/11_호환성_자율성_보장범위_아키텍처_검증연구.md](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/archive/11_%ED%98%B8%ED%99%98%EC%84%B1_%EC%9E%90%EC%9C%A8%EC%84%B1_%EB%B3%B4%EC%9E%A5%EB%B2%94%EC%9C%84_%EC%95%84%ED%82%A4%ED%85%8D%EC%B2%98_%EA%B2%80%EC%A6%9D%EC%97%B0%EA%B5%AC.md) | 12956 |
| 12 | [docs/archive/12_외부도구_대체_AI우선_자체엔진_비상계획.md](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/archive/12_%EC%99%B8%EB%B6%80%EB%8F%84%EA%B5%AC_%EB%8C%80%EC%B2%B4_AI%EC%9A%B0%EC%84%A0_%EC%9E%90%EC%B2%B4%EC%97%94%EC%A7%84_%EB%B9%84%EC%83%81%EA%B3%84%ED%9A%8D.md) | 10360 |
| 13 | [docs/archive/13_ArtCraft식_AI기반_독립재구현_주전략.md](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/archive/13_ArtCraft%EC%8B%9D_AI%EA%B8%B0%EB%B0%98_%EB%8F%85%EB%A6%BD%EC%9E%AC%EA%B5%AC%ED%98%84_%EC%A3%BC%EC%A0%84%EB%9E%B5.md) | 10054 |
| 14 | [docs/archive/14_오디오_GPU_이벤트_통합그래프_실행모델_공식비교연구.md](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/archive/14_%EC%98%A4%EB%94%94%EC%98%A4_GPU_%EC%9D%B4%EB%B2%A4%ED%8A%B8_%ED%86%B5%ED%95%A9%EA%B7%B8%EB%9E%98%ED%94%84_%EC%8B%A4%ED%96%89%EB%AA%A8%EB%8D%B8_%EA%B3%B5%EC%8B%9D%EB%B9%84%EA%B5%90%EC%97%B0%EA%B5%AC.md) | 12753 |
| 15 | [docs/archive/15_단일작품_통합실행_저지연_아키텍처_재검토.md](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/archive/15_%EB%8B%A8%EC%9D%BC%EC%9E%91%ED%92%88_%ED%86%B5%ED%95%A9%EC%8B%A4%ED%96%89_%EC%A0%80%EC%A7%80%EC%97%B0_%EC%95%84%ED%82%A4%ED%85%8D%EC%B2%98_%EC%9E%AC%EA%B2%80%ED%86%A0.md) | 20839 |
| 16 | [docs/archive/16_스마트_매체간_연결_단위_시간_변환_UX_연구.md](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/archive/16_%EC%8A%A4%EB%A7%88%ED%8A%B8_%EB%A7%A4%EC%B2%B4%EA%B0%84_%EC%97%B0%EA%B2%B0_%EB%8B%A8%EC%9C%84_%EC%8B%9C%EA%B0%84_%EB%B3%80%ED%99%98_UX_%EC%97%B0%EA%B5%AC.md) | 9681 |
| 17 | [docs/archive/17_다중_파라미터_모듈레이션_자동화_AI수정_합성정책_연구.md](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/archive/17_%EB%8B%A4%EC%A4%91_%ED%8C%8C%EB%9D%BC%EB%AF%B8%ED%84%B0_%EB%AA%A8%EB%93%88%EB%A0%88%EC%9D%B4%EC%85%98_%EC%9E%90%EB%8F%99%ED%99%94_AI%EC%88%98%EC%A0%95_%ED%95%A9%EC%84%B1%EC%A0%95%EC%B1%85_%EC%97%B0%EA%B5%AC.md) | 9075 |
| 18 | [docs/archive/18_실시간_AI_인간_동시편집_무중단_적용_아키텍처_연구.md](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/archive/18_%EC%8B%A4%EC%8B%9C%EA%B0%84_AI_%EC%9D%B8%EA%B0%84_%EB%8F%99%EC%8B%9C%ED%8E%B8%EC%A7%91_%EB%AC%B4%EC%A4%91%EB%8B%A8_%EC%A0%81%EC%9A%A9_%EC%95%84%ED%82%A4%ED%85%8D%EC%B2%98_%EC%97%B0%EA%B5%AC.md) | 9622 |
| 19 | [docs/archive/19_변경적용시점_공통시간축_교차매체_동기화_UX_연구.md](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/archive/19_%EB%B3%80%EA%B2%BD%EC%A0%81%EC%9A%A9%EC%8B%9C%EC%A0%90_%EA%B3%B5%ED%86%B5%EC%8B%9C%EA%B0%84%EC%B6%95_%EA%B5%90%EC%B0%A8%EB%A7%A4%EC%B2%B4_%EB%8F%99%EA%B8%B0%ED%99%94_UX_%EC%97%B0%EA%B5%AC.md) | 10344 |
| 20 | [docs/archive/20_저지연_출력_실측동기화_캘리브레이션_연구.md](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/archive/20_%EC%A0%80%EC%A7%80%EC%97%B0_%EC%B6%9C%EB%A0%A5_%EC%8B%A4%EC%B8%A1%EB%8F%99%EA%B8%B0%ED%99%94_%EC%BA%98%EB%A6%AC%EB%B8%8C%EB%A0%88%EC%9D%B4%EC%85%98_%EC%97%B0%EA%B5%AC.md) | 10363 |
| 21 | [docs/archive/21_통합그래프_컴파일러_메모리_GPU_CPU_저지연_최적화_공식연구.md](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/archive/21_%ED%86%B5%ED%95%A9%EA%B7%B8%EB%9E%98%ED%94%84_%EC%BB%B4%ED%8C%8C%EC%9D%BC%EB%9F%AC_%EB%A9%94%EB%AA%A8%EB%A6%AC_GPU_CPU_%EC%A0%80%EC%A7%80%EC%97%B0_%EC%B5%9C%EC%A0%81%ED%99%94_%EA%B3%B5%EC%8B%9D%EC%97%B0%EA%B5%AC.md) | 13336 |
| 22 | [docs/archive/22_프로젝트_목적_예술적방향_개발판단기준_리마인드.md](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/archive/22_%ED%94%84%EB%A1%9C%EC%A0%9D%ED%8A%B8_%EB%AA%A9%EC%A0%81_%EC%98%88%EC%88%A0%EC%A0%81%EB%B0%A9%ED%96%A5_%EA%B0%9C%EB%B0%9C%ED%8C%90%EB%8B%A8%EA%B8%B0%EC%A4%80_%EB%A6%AC%EB%A7%88%EC%9D%B8%EB%93%9C.md) | 10152 |
| 23 | [docs/archive/23_새로운_창작방식_핵심원리와_작업경험_선언서.md](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/archive/23_%EC%83%88%EB%A1%9C%EC%9A%B4_%EC%B0%BD%EC%9E%91%EB%B0%A9%EC%8B%9D_%ED%95%B5%EC%8B%AC%EC%9B%90%EB%A6%AC%EC%99%80_%EC%9E%91%EC%97%85%EA%B2%BD%ED%97%98_%EC%84%A0%EC%96%B8%EC%84%9C.md) | 13843 |
| 24 | [docs/archive/24_현상포착_원리탐구_새표현도구화_창작UX_연구.md](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/archive/24_%ED%98%84%EC%83%81%ED%8F%AC%EC%B0%A9_%EC%9B%90%EB%A6%AC%ED%83%90%EA%B5%AC_%EC%83%88%ED%91%9C%ED%98%84%EB%8F%84%EA%B5%AC%ED%99%94_%EC%B0%BD%EC%9E%91UX_%EC%97%B0%EA%B5%AC.md) | 12036 |
| 25 | [docs/archive/25_포착부분_자유해체_변형_재조합_이식_창작시스템_연구.md](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/archive/25_%ED%8F%AC%EC%B0%A9%EB%B6%80%EB%B6%84_%EC%9E%90%EC%9C%A0%ED%95%B4%EC%B2%B4_%EB%B3%80%ED%98%95_%EC%9E%AC%EC%A1%B0%ED%95%A9_%EC%9D%B4%EC%8B%9D_%EC%B0%BD%EC%9E%91%EC%8B%9C%EC%8A%A4%ED%85%9C_%EC%97%B0%EA%B5%AC.md) | 14518 |
| 26 | [docs/archive/26_자유포착경계_선택식_의존성컷_다매체_UX_연구.md](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/archive/26_%EC%9E%90%EC%9C%A0%ED%8F%AC%EC%B0%A9%EA%B2%BD%EA%B3%84_%EC%84%A0%ED%83%9D%EC%8B%9D_%EC%9D%98%EC%A1%B4%EC%84%B1%EC%BB%B7_%EB%8B%A4%EB%A7%A4%EC%B2%B4_UX_%EC%97%B0%EA%B5%AC.md) | 15026 |
| 27 | [docs/archive/27_Laya_Jev_비LLM_전문AI_협업_창작_아키텍처_연구.md](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/archive/27_Laya_Jev_%EB%B9%84LLM_%EC%A0%84%EB%AC%B8AI_%ED%98%91%EC%97%85_%EC%B0%BD%EC%9E%91_%EC%95%84%ED%82%A4%ED%85%8D%EC%B2%98_%EC%97%B0%EA%B5%AC.md) | 8054 |
| 28 | [docs/archive/28_Laya_우선_전문AI_후보_창작모델_포트폴리오.md](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/archive/28_Laya_%EC%9A%B0%EC%84%A0_%EC%A0%84%EB%AC%B8AI_%ED%9B%84%EB%B3%B4_%EC%B0%BD%EC%9E%91%EB%AA%A8%EB%8D%B8_%ED%8F%AC%ED%8A%B8%ED%8F%B4%EB%A6%AC%EC%98%A4.md) | 6793 |

## 3. Main에 있는 Archive 이외 설계/연구/개발 Markdown 전부

| 자료 | 고정 SHA 링크 |
|---|---|
| AGENTS.md | [원문](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/AGENTS.md) |
| CLAUDE.md | [원문](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/CLAUDE.md) |
| PROTOTYPE.md | [원문](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/PROTOTYPE.md) |
| README_START_HERE.md | [원문](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/README_START_HERE.md) |
| app/README.md | [원문](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/app/README.md) |
| docs/ARCHIVE_INDEX.md | [원문](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/ARCHIVE_INDEX.md) |
| docs/guides/AI_COLLABORATION_GUIDE.md | [원문](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/guides/AI_COLLABORATION_GUIDE.md) |
| docs/guides/SETUP_WINDOWS_WSL2.md | [원문](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/guides/SETUP_WINDOWS_WSL2.md) |
| docs/research/INDEX.md | [원문](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/research/INDEX.md) |
| docs/research/R-UI001-T01-stack.md | [원문](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/research/R-UI001-T01-stack.md) |
| docs/research/R-UI001-T03-command-undo.md | [원문](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/research/R-UI001-T03-command-undo.md) |
| docs/working/ARCH_T03_MODEL_COMMAND.md | [원문](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/working/ARCH_T03_MODEL_COMMAND.md) |
| docs/working/CONNECT001.md | [원문](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/working/CONNECT001.md) |
| docs/working/CONNECTION_STATUS.md | [원문](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/working/CONNECTION_STATUS.md) |
| docs/working/CONTINUOUS_CREATIVE_DESIGN_CHARTER_20261105.md | [원문](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/working/CONTINUOUS_CREATIVE_DESIGN_CHARTER_20261105.md) |
| docs/working/CONTINUOUS_CREATIVE_DESIGN_INDEX_20261105.md | [원문](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/working/CONTINUOUS_CREATIVE_DESIGN_INDEX_20261105.md) |
| docs/working/CREATIVE_TECHNOLOGY_RESEARCH_PHILOSOPHY.md | [원문](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/working/CREATIVE_TECHNOLOGY_RESEARCH_PHILOSOPHY.md) |
| docs/working/CURRENT_STATE.md | [원문](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/working/CURRENT_STATE.md) |
| docs/working/DECISIONS_CURRENT.md | [원문](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/working/DECISIONS_CURRENT.md) |
| docs/working/DECISION_REQUESTS.md | [원문](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/working/DECISION_REQUESTS.md) |
| docs/working/DESIGN_CLAUDE_20261103.md | [원문](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/working/DESIGN_CLAUDE_20261103.md) |
| docs/working/DESKTOP001.md | [원문](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/working/DESKTOP001.md) |
| docs/working/DEV_PROCESS.md | [원문](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/working/DEV_PROCESS.md) |
| docs/working/DOMINO_001_MULTIMODAL_INTENT_GROUNDING_20261105.md | [원문](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/working/DOMINO_001_MULTIMODAL_INTENT_GROUNDING_20261105.md) |
| docs/working/DOMINO_002_DEMONSTRATION_TO_TOOL_20261105.md | [원문](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/working/DOMINO_002_DEMONSTRATION_TO_TOOL_20261105.md) |
| docs/working/DOMINO_003_CROSS_MEDIA_SEMANTIC_TRANSFER_20261105.md | [원문](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/working/DOMINO_003_CROSS_MEDIA_SEMANTIC_TRANSFER_20261105.md) |
| docs/working/GAP_UI28_20261103.md | [원문](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/working/GAP_UI28_20261103.md) |
| docs/working/INFRA_PREP_001.md | [원문](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/working/INFRA_PREP_001.md) |
| docs/working/OPEN_CREATIVE_SIMPLE_INTERACTION_PRINCIPLE.md | [원문](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/working/OPEN_CREATIVE_SIMPLE_INTERACTION_PRINCIPLE.md) |
| docs/working/OPERATING_HANDOFF.md | [원문](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/working/OPERATING_HANDOFF.md) |
| docs/working/OPUS_DEMO_HANDOFF.md | [원문](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/working/OPUS_DEMO_HANDOFF.md) |
| docs/working/PLAN_20261103.md | [원문](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/working/PLAN_20261103.md) |
| docs/working/PR8_REVIEW_FOLLOWUP.md | [원문](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/working/PR8_REVIEW_FOLLOWUP.md) |
| docs/working/PROJECT_VISION.md | [원문](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/working/PROJECT_VISION.md) |
| docs/working/PROTOTYPE_REVIEW.md | [원문](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/working/PROTOTYPE_REVIEW.md) |
| docs/working/ROADMAP_UI.md | [원문](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/working/ROADMAP_UI.md) |
| docs/working/T03_1_IMPLEMENTATION.md | [원문](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/working/T03_1_IMPLEMENTATION.md) |
| docs/working/TASKS.md | [원문](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/working/TASKS.md) |
| docs/working/UI003_CLEAN_VIEWS.md | [원문](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/working/UI003_CLEAN_VIEWS.md) |
| docs/working/UI003_CONTEXT_AI.md | [원문](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/working/UI003_CONTEXT_AI.md) |
| docs/working/UI003_DOCK_SLOTS.md | [원문](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/working/UI003_DOCK_SLOTS.md) |
| docs/working/UI003_FIT_RESIZE.md | [원문](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/working/UI003_FIT_RESIZE.md) |
| docs/working/UI003_MANUAL_VIEWS.md | [원문](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/working/UI003_MANUAL_VIEWS.md) |
| docs/working/USER_REQUIREMENTS_INTERVIEW.md | [원문](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/working/USER_REQUIREMENTS_INTERVIEW.md) |
| docs/working/UX_V0_SPEC.md | [원문](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/docs/working/UX_V0_SPEC.md) |
| integrations/README.md | [원문](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/integrations/README.md) |
| prompts/CHATGPT_DESIGN_REVIEW.md | [원문](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/prompts/CHATGPT_DESIGN_REVIEW.md) |
| prompts/CLAUDE_EVERY_SESSION.md | [원문](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/prompts/CLAUDE_EVERY_SESSION.md) |
| prompts/CLAUDE_FIRST_SESSION.md | [원문](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/prompts/CLAUDE_FIRST_SESSION.md) |
| prompts/CODEX_INDEPENDENT_REVIEW.md | [원문](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/prompts/CODEX_INDEPENDENT_REVIEW.md) |
| prompts/DESIGN_CHANGE_HANDOFF.md | [원문](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/prompts/DESIGN_CHANGE_HANDOFF.md) |
| tools/claude-runner/CHECK_STAGE.md | [원문](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/tools/claude-runner/CHECK_STAGE.md) |
| tools/claude-runner/ISOLATION.md | [원문](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/tools/claude-runner/ISOLATION.md) |
| tools/claude-runner/README.md | [원문](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/tools/claude-runner/README.md) |
| tools/claude-runner/RESTRICTED_BRIDGE.md | [원문](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/tools/claude-runner/RESTRICTED_BRIDGE.md) |
| tools/claude-runner/TASK_BRIDGE.md | [원문](https://github.com/ronarkim-max/creative-workstation/blob/99d8e06f65e7069c313cc17f9b24c546a1fc0be9/tools/claude-runner/TASK_BRIDGE.md) |

## 4. main에는 없거나 별도 PR head를 반드시 열어야 하는 원문

| PR | 브랜치 | 원문 파일 |
|---|---|---|
| PR #48 | docs/ai-pro-01-complete-record-20261104 | [docs/working/AI_PRO_01_INDEX_20261104.md](https://github.com/ronarkim-max/creative-workstation/blob/docs/ai-pro-01-complete-record-20261104/docs/working/AI_PRO_01_INDEX_20261104.md) |
|  |  | [docs/working/AI_PRO_01_ARCHITECTURE_DRAFT_20261104.md](https://github.com/ronarkim-max/creative-workstation/blob/docs/ai-pro-01-complete-record-20261104/docs/working/AI_PRO_01_ARCHITECTURE_DRAFT_20261104.md) |
|  |  | [docs/working/AI_PRO_01_DISCUSSION_HISTORY_20261104.md](https://github.com/ronarkim-max/creative-workstation/blob/docs/ai-pro-01-complete-record-20261104/docs/working/AI_PRO_01_DISCUSSION_HISTORY_20261104.md) |
|  |  | [docs/working/AI_PRO_01_EVALUATION_PROTOCOL_20261104.md](https://github.com/ronarkim-max/creative-workstation/blob/docs/ai-pro-01-complete-record-20261104/docs/working/AI_PRO_01_EVALUATION_PROTOCOL_20261104.md) |
|  |  | [docs/working/AI_PRO_01_REPO_GAP_HANDOFF_20261104.md](https://github.com/ronarkim-max/creative-workstation/blob/docs/ai-pro-01-complete-record-20261104/docs/working/AI_PRO_01_REPO_GAP_HANDOFF_20261104.md) |
|  |  | [docs/working/AI_PRO_01_TOOL_CAPABILITY_MATRIX_20261104.md](https://github.com/ronarkim-max/creative-workstation/blob/docs/ai-pro-01-complete-record-20261104/docs/working/AI_PRO_01_TOOL_CAPABILITY_MATRIX_20261104.md) |
| PR #49 | docs/technique-foundry-philosophy-20261104 | [docs/working/CREATIVE_TECHNOLOGY_RESEARCH_PHILOSOPHY.md](https://github.com/ronarkim-max/creative-workstation/blob/docs/technique-foundry-philosophy-20261104/docs/working/CREATIVE_TECHNOLOGY_RESEARCH_PHILOSOPHY.md) |
|  |  | [docs/working/OPEN_CREATIVE_SIMPLE_INTERACTION_PRINCIPLE.md](https://github.com/ronarkim-max/creative-workstation/blob/docs/technique-foundry-philosophy-20261104/docs/working/OPEN_CREATIVE_SIMPLE_INTERACTION_PRINCIPLE.md) |
| PR #50 | docs/comprehensive-audit-20261105 | [docs/working/COMPREHENSIVE_QUALITY_AND_PHILOSOPHY_AUDIT_20261105.md](https://github.com/ronarkim-max/creative-workstation/blob/docs/comprehensive-audit-20261105/docs/working/COMPREHENSIVE_QUALITY_AND_PHILOSOPHY_AUDIT_20261105.md) |
| PR #51 | docs/continuous-concept-design-20261105 | [docs/working/CONTINUOUS_CREATIVE_DESIGN_CHARTER_20261105.md](https://github.com/ronarkim-max/creative-workstation/blob/docs/continuous-concept-design-20261105/docs/working/CONTINUOUS_CREATIVE_DESIGN_CHARTER_20261105.md) |
|  |  | [docs/working/CONTINUOUS_CREATIVE_DESIGN_INDEX_20261105.md](https://github.com/ronarkim-max/creative-workstation/blob/docs/continuous-concept-design-20261105/docs/working/CONTINUOUS_CREATIVE_DESIGN_INDEX_20261105.md) |
|  |  | [docs/working/DOMINO_001_MULTIMODAL_INTENT_GROUNDING_20261105.md](https://github.com/ronarkim-max/creative-workstation/blob/docs/continuous-concept-design-20261105/docs/working/DOMINO_001_MULTIMODAL_INTENT_GROUNDING_20261105.md) |
|  |  | [docs/working/DOMINO_002_DEMONSTRATION_TO_TOOL_20261105.md](https://github.com/ronarkim-max/creative-workstation/blob/docs/continuous-concept-design-20261105/docs/working/DOMINO_002_DEMONSTRATION_TO_TOOL_20261105.md) |
|  |  | [docs/working/DOMINO_003_CROSS_MEDIA_SEMANTIC_TRANSFER_20261105.md](https://github.com/ronarkim-max/creative-workstation/blob/docs/continuous-concept-design-20261105/docs/working/DOMINO_003_CROSS_MEDIA_SEMANTIC_TRANSFER_20261105.md) |
| PR #53 | docs/decision-timing-evidence-20261106 | [docs/working/DECISION_TIMING_PLAN_20261106.md](https://github.com/ronarkim-max/creative-workstation/blob/docs/decision-timing-evidence-20261106/docs/working/DECISION_TIMING_PLAN_20261106.md) |
|  |  | [docs/working/DECISION_TIMING_SOURCE_RECORD_20261106.md](https://github.com/ronarkim-max/creative-workstation/blob/docs/decision-timing-evidence-20261106/docs/working/DECISION_TIMING_SOURCE_RECORD_20261106.md) |
|  |  | [docs/working/DECISION_TIMING_SUMMARY_20261106.md](https://github.com/ronarkim-max/creative-workstation/blob/docs/decision-timing-evidence-20261106/docs/working/DECISION_TIMING_SUMMARY_20261106.md) |
| PR #54 | docs/domino-004-005-inverse-design-20261106 | [docs/working/DOMINO_004_COUNTERFACTUAL_CREATIVE_INTERACTION_20261106.md](https://github.com/ronarkim-max/creative-workstation/blob/docs/domino-004-005-inverse-design-20261106/docs/working/DOMINO_004_COUNTERFACTUAL_CREATIVE_INTERACTION_20261106.md) |
|  |  | [docs/working/DOMINO_005_INVERSE_CREATIVE_DESIGN_20261106.md](https://github.com/ronarkim-max/creative-workstation/blob/docs/domino-004-005-inverse-design-20261106/docs/working/DOMINO_005_INVERSE_CREATIVE_DESIGN_20261106.md) |
|  |  | [docs/working/DOCUMENT_STORAGE_TYPES_20261106.md](https://github.com/ronarkim-max/creative-workstation/blob/docs/domino-004-005-inverse-design-20261106/docs/working/DOCUMENT_STORAGE_TYPES_20261106.md) |
| PR #55 | docs/domino-006-possibility-navigation-20261106 | [docs/working/DOMINO_006_GENERATIVE_POSSIBILITY_SPACE_NAVIGATION_20261106.md](https://github.com/ronarkim-max/creative-workstation/blob/docs/domino-006-possibility-navigation-20261106/docs/working/DOMINO_006_GENERATIVE_POSSIBILITY_SPACE_NAVIGATION_20261106.md) |
| PR #56 | docs/domino-007-transformations-as-instrument-20261106 | [docs/working/DOMINO_007_TRANSFORMATION_AS_INSTRUMENT_20261106.md](https://github.com/ronarkim-max/creative-workstation/blob/docs/domino-007-transformations-as-instrument-20261106/docs/working/DOMINO_007_TRANSFORMATION_AS_INSTRUMENT_20261106.md) |
| PR #57 | docs/domino-008-creative-temporal-multiplicity-20261106 | [docs/working/DOMINO_008_CREATIVE_TEMPORAL_MULTIPLICITY_20261106.md](https://github.com/ronarkim-max/creative-workstation/blob/docs/domino-008-creative-temporal-multiplicity-20261106/docs/working/DOMINO_008_CREATIVE_TEMPORAL_MULTIPLICITY_20261106.md) |
| PR #58 | docs/domino-009-temporal-branch-weaving-20261106 | [docs/working/DOMINO_009_TEMPORAL_BRANCH_WEAVING_20261106.md](https://github.com/ronarkim-max/creative-workstation/blob/docs/domino-009-temporal-branch-weaving-20261106/docs/working/DOMINO_009_TEMPORAL_BRANCH_WEAVING_20261106.md) |
|  |  | [docs/working/DOMINO_010_PHENOMENON_IDENTITY_CONTINUITY_20261106.md](https://github.com/ronarkim-max/creative-workstation/blob/docs/domino-009-temporal-branch-weaving-20261106/docs/working/DOMINO_010_PHENOMENON_IDENTITY_CONTINUITY_20261106.md) |
|  |  | [docs/working/DOMINO_CORE_PRUNING_DECISION_20261106.md](https://github.com/ronarkim-max/creative-workstation/blob/docs/domino-009-temporal-branch-weaving-20261106/docs/working/DOMINO_CORE_PRUNING_DECISION_20261106.md) |
|  |  | [docs/working/CORE_CREATIVE_EXECUTION_ARCHITECTURE_20261106.md](https://github.com/ronarkim-max/creative-workstation/blob/docs/domino-009-temporal-branch-weaving-20261106/docs/working/CORE_CREATIVE_EXECUTION_ARCHITECTURE_20261106.md) |
|  |  | [docs/working/CORE_PURPOSE_DRIFT_AUDIT_20261106.md](https://github.com/ronarkim-max/creative-workstation/blob/docs/domino-009-temporal-branch-weaving-20261106/docs/working/CORE_PURPOSE_DRIFT_AUDIT_20261106.md) |
|  |  | [docs/working/DOCUMENT_STORAGE_TYPES_20261106.md](https://github.com/ronarkim-max/creative-workstation/blob/docs/domino-009-temporal-branch-weaving-20261106/docs/working/DOCUMENT_STORAGE_TYPES_20261106.md) |
| PR #59 | docs/creative-capabilities-six-20261106 | [docs/working/OPEN_ENDED_CREATIVE_CAPABILITIES_FULL_20261106.md](https://github.com/ronarkim-max/creative-workstation/blob/docs/creative-capabilities-six-20261106/docs/working/OPEN_ENDED_CREATIVE_CAPABILITIES_FULL_20261106.md) |
|  |  | [docs/working/summaries/OPEN_ENDED_CREATIVE_CAPABILITIES_SUMMARY_20261106.md](https://github.com/ronarkim-max/creative-workstation/blob/docs/creative-capabilities-six-20261106/docs/working/summaries/OPEN_ENDED_CREATIVE_CAPABILITIES_SUMMARY_20261106.md) |
| PR #61 | docs/master-execution-plan-20261106 | [docs/working/MASTER_EXECUTION_PLAN_20261106.md](https://github.com/ronarkim-max/creative-workstation/blob/docs/master-execution-plan-20261106/docs/working/MASTER_EXECUTION_PLAN_20261106.md) |
|  |  | [docs/working/PRODUCT_COMPLETION_BLUEPRINT_20261107.md](https://github.com/ronarkim-max/creative-workstation/blob/docs/master-execution-plan-20261106/docs/working/PRODUCT_COMPLETION_BLUEPRINT_20261107.md) |

DOMINO-001~010 FULL_DESIGN은 각각 DOMINO_ 번호/이름 문서. 별도 summaries/DOMINO_001~010_SUMMARY.md는 색인용이며 전문 대체 불가. DOCUMENT_STORAGE_TYPES_20261106.md 원칙 준수. PR #58의 CORE 가지치기 결정과 사용자 최신 승인 기록을 원래 FULL_DESIGN보다 하위 권위로 보지 말 것. 가지치기는 삭제가 아니라 CORE 흡수 또는 후순위 구분.

## 5. 사용자 디자인 사진 22개 — 각 PNG 실제 열람 필수

| # | 이미지(고정 SHA) |
|---|---|
| 1 | [스크린샷 2026-11-03 174313.png](https://github.com/ronarkim-max/creative-workstation/blob/9368c2436f1d009031f9109b61d4f1c77131d3e9/docs/references/ui-detail/2026-11-03/originals/%EC%8A%A4%ED%81%AC%EB%A6%B0%EC%83%B7%202026-11-03%20174313.png) |
| 2 | [스크린샷 2026-11-03 174322.png](https://github.com/ronarkim-max/creative-workstation/blob/9368c2436f1d009031f9109b61d4f1c77131d3e9/docs/references/ui-detail/2026-11-03/originals/%EC%8A%A4%ED%81%AC%EB%A6%B0%EC%83%B7%202026-11-03%20174322.png) |
| 3 | [스크린샷 2026-11-03 174418.png](https://github.com/ronarkim-max/creative-workstation/blob/9368c2436f1d009031f9109b61d4f1c77131d3e9/docs/references/ui-detail/2026-11-03/originals/%EC%8A%A4%ED%81%AC%EB%A6%B0%EC%83%B7%202026-11-03%20174418.png) |
| 4 | [스크린샷 2026-11-03 174423.png](https://github.com/ronarkim-max/creative-workstation/blob/9368c2436f1d009031f9109b61d4f1c77131d3e9/docs/references/ui-detail/2026-11-03/originals/%EC%8A%A4%ED%81%AC%EB%A6%B0%EC%83%B7%202026-11-03%20174423.png) |
| 5 | [스크린샷 2026-11-03 174435.png](https://github.com/ronarkim-max/creative-workstation/blob/9368c2436f1d009031f9109b61d4f1c77131d3e9/docs/references/ui-detail/2026-11-03/originals/%EC%8A%A4%ED%81%AC%EB%A6%B0%EC%83%B7%202026-11-03%20174435.png) |
| 6 | [스크린샷 2026-11-03 174510.png](https://github.com/ronarkim-max/creative-workstation/blob/9368c2436f1d009031f9109b61d4f1c77131d3e9/docs/references/ui-detail/2026-11-03/originals/%EC%8A%A4%ED%81%AC%EB%A6%B0%EC%83%B7%202026-11-03%20174510.png) |
| 7 | [스크린샷 2026-11-03 174516.png](https://github.com/ronarkim-max/creative-workstation/blob/9368c2436f1d009031f9109b61d4f1c77131d3e9/docs/references/ui-detail/2026-11-03/originals/%EC%8A%A4%ED%81%AC%EB%A6%B0%EC%83%B7%202026-11-03%20174516.png) |
| 8 | [스크린샷 2026-11-03 174522.png](https://github.com/ronarkim-max/creative-workstation/blob/9368c2436f1d009031f9109b61d4f1c77131d3e9/docs/references/ui-detail/2026-11-03/originals/%EC%8A%A4%ED%81%AC%EB%A6%B0%EC%83%B7%202026-11-03%20174522.png) |
| 9 | [스크린샷 2026-11-03 174526.png](https://github.com/ronarkim-max/creative-workstation/blob/9368c2436f1d009031f9109b61d4f1c77131d3e9/docs/references/ui-detail/2026-11-03/originals/%EC%8A%A4%ED%81%AC%EB%A6%B0%EC%83%B7%202026-11-03%20174526.png) |
| 10 | [스크린샷 2026-11-03 174547.png](https://github.com/ronarkim-max/creative-workstation/blob/9368c2436f1d009031f9109b61d4f1c77131d3e9/docs/references/ui-detail/2026-11-03/originals/%EC%8A%A4%ED%81%AC%EB%A6%B0%EC%83%B7%202026-11-03%20174547.png) |
| 11 | [스크린샷 2026-11-03 174559.png](https://github.com/ronarkim-max/creative-workstation/blob/9368c2436f1d009031f9109b61d4f1c77131d3e9/docs/references/ui-detail/2026-11-03/originals/%EC%8A%A4%ED%81%AC%EB%A6%B0%EC%83%B7%202026-11-03%20174559.png) |
| 12 | [스크린샷 2026-11-03 174614.png](https://github.com/ronarkim-max/creative-workstation/blob/9368c2436f1d009031f9109b61d4f1c77131d3e9/docs/references/ui-detail/2026-11-03/originals/%EC%8A%A4%ED%81%AC%EB%A6%B0%EC%83%B7%202026-11-03%20174614.png) |
| 13 | [스크린샷 2026-11-03 174627.png](https://github.com/ronarkim-max/creative-workstation/blob/9368c2436f1d009031f9109b61d4f1c77131d3e9/docs/references/ui-detail/2026-11-03/originals/%EC%8A%A4%ED%81%AC%EB%A6%B0%EC%83%B7%202026-11-03%20174627.png) |
| 14 | [스크린샷 2026-11-03 174648.png](https://github.com/ronarkim-max/creative-workstation/blob/9368c2436f1d009031f9109b61d4f1c77131d3e9/docs/references/ui-detail/2026-11-03/originals/%EC%8A%A4%ED%81%AC%EB%A6%B0%EC%83%B7%202026-11-03%20174648.png) |
| 15 | [스크린샷 2026-11-03 174659.png](https://github.com/ronarkim-max/creative-workstation/blob/9368c2436f1d009031f9109b61d4f1c77131d3e9/docs/references/ui-detail/2026-11-03/originals/%EC%8A%A4%ED%81%AC%EB%A6%B0%EC%83%B7%202026-11-03%20174659.png) |
| 16 | [스크린샷 2026-11-03 174714.png](https://github.com/ronarkim-max/creative-workstation/blob/9368c2436f1d009031f9109b61d4f1c77131d3e9/docs/references/ui-detail/2026-11-03/originals/%EC%8A%A4%ED%81%AC%EB%A6%B0%EC%83%B7%202026-11-03%20174714.png) |
| 17 | [스크린샷 2026-11-03 174723.png](https://github.com/ronarkim-max/creative-workstation/blob/9368c2436f1d009031f9109b61d4f1c77131d3e9/docs/references/ui-detail/2026-11-03/originals/%EC%8A%A4%ED%81%AC%EB%A6%B0%EC%83%B7%202026-11-03%20174723.png) |
| 18 | [스크린샷 2026-11-03 175223.png](https://github.com/ronarkim-max/creative-workstation/blob/9368c2436f1d009031f9109b61d4f1c77131d3e9/docs/references/ui-detail/2026-11-03/originals/%EC%8A%A4%ED%81%AC%EB%A6%B0%EC%83%B7%202026-11-03%20175223.png) |
| 19 | [스크린샷 2026-11-03 175243.png](https://github.com/ronarkim-max/creative-workstation/blob/9368c2436f1d009031f9109b61d4f1c77131d3e9/docs/references/ui-detail/2026-11-03/originals/%EC%8A%A4%ED%81%AC%EB%A6%B0%EC%83%B7%202026-11-03%20175243.png) |
| 20 | [스크린샷 2026-11-03 175304.png](https://github.com/ronarkim-max/creative-workstation/blob/9368c2436f1d009031f9109b61d4f1c77131d3e9/docs/references/ui-detail/2026-11-03/originals/%EC%8A%A4%ED%81%AC%EB%A6%B0%EC%83%B7%202026-11-03%20175304.png) |
| 21 | [스크린샷 2026-11-03 175310.png](https://github.com/ronarkim-max/creative-workstation/blob/9368c2436f1d009031f9109b61d4f1c77131d3e9/docs/references/ui-detail/2026-11-03/originals/%EC%8A%A4%ED%81%AC%EB%A6%B0%EC%83%B7%202026-11-03%20175310.png) |
| 22 | [스크린샷 2026-11-03 175316.png](https://github.com/ronarkim-max/creative-workstation/blob/9368c2436f1d009031f9109b61d4f1c77131d3e9/docs/references/ui-detail/2026-11-03/originals/%EC%8A%A4%ED%81%AC%EB%A6%B0%EC%83%B7%202026-11-03%20175316.png) |

이미지 직접 관찰과 적용 검토를 하기 전에 README, MANIFEST, RECOVERY_12, REFERENCE_ATLAS_22_20261104, VISUAL_REDESIGN_MASTER_RECORD_20261104, CLAUDE_VISUAL_REDESIGN_BRIEF를 읽는다. 원본 이미지는 사용자 참고자료이며 디자인 승인이나 배포 라이선스 보증이 아니다.
- [docs/references/ui-detail/2026-11-03/CLAUDE_VISUAL_REDESIGN_BRIEF.md](https://github.com/ronarkim-max/creative-workstation/blob/9368c2436f1d009031f9109b61d4f1c77131d3e9/docs/references/ui-detail/2026-11-03/CLAUDE_VISUAL_REDESIGN_BRIEF.md)
- [docs/references/ui-detail/2026-11-03/MANIFEST.md](https://github.com/ronarkim-max/creative-workstation/blob/9368c2436f1d009031f9109b61d4f1c77131d3e9/docs/references/ui-detail/2026-11-03/MANIFEST.md)
- [docs/references/ui-detail/2026-11-03/README.md](https://github.com/ronarkim-max/creative-workstation/blob/9368c2436f1d009031f9109b61d4f1c77131d3e9/docs/references/ui-detail/2026-11-03/README.md)
- [docs/references/ui-detail/2026-11-03/RECOVERY_12.md](https://github.com/ronarkim-max/creative-workstation/blob/9368c2436f1d009031f9109b61d4f1c77131d3e9/docs/references/ui-detail/2026-11-03/RECOVERY_12.md)
- [docs/references/ui-detail/2026-11-03/REFERENCE_ATLAS_22_20261104.md](https://github.com/ronarkim-max/creative-workstation/blob/9368c2436f1d009031f9109b61d4f1c77131d3e9/docs/references/ui-detail/2026-11-03/REFERENCE_ATLAS_22_20261104.md)
- [docs/references/ui-detail/2026-11-03/VISUAL_REDESIGN_MASTER_RECORD_20261104.md](https://github.com/ronarkim-max/creative-workstation/blob/9368c2436f1d009031f9109b61d4f1c77131d3e9/docs/references/ui-detail/2026-11-03/VISUAL_REDESIGN_MASTER_RECORD_20261104.md)

## 6. GitHub Issue 전체(현재 API 기준)

| # | 내용 | 댓글 수 | 링크 |
|---|---|---:|---|
| 1 | [T03][설계 검토] 작품 상태·Feedback·Command/Undo 승인 사항과 필수 수정점 | 4 | [Issue #1](https://github.com/ronarkim-max/creative-workstation/issues/1) |
| 2 | [INFRA-AUTO-001] GitHub Issue → Claude 자동 실행·PR 파이프라인 구축 (과금·권한 승인 전 조사) | 7 | [Issue #2](https://github.com/ronarkim-max/creative-workstation/issues/2) |
| 3 | [runner-e2e-1] 시험: 문서 한 줄 추가 | 1 | [Issue #3](https://github.com/ronarkim-max/creative-workstation/issues/3) |
| 5 | [INFRA-AUTO-002] 로컬 Claude 러너 안전성 강화 — 검증 전 코드 실행 차단 | 5 | [Issue #5](https://github.com/ronarkim-max/creative-workstation/issues/5) |
| 7 | [PROJECT-CONTEXT] ChatGPT ↔ Work 장기 인계 정본 — 설계 맥락·결정·개발 기록·현재 상태 (2026-11-01) | 68 | [Issue #7](https://github.com/ronarkim-max/creative-workstation/issues/7) |
| 9 | [INFRA-PREP-001] 검사 준비 단계 취소·시간 제한 — 재현 완료 및 구현 패키지 | 2 | [Issue #9](https://github.com/ronarkim-max/creative-workstation/issues/9) |
| 10 | [DECISION/E2E] 기존 Claude Pro → 격리 check → Draft PR 제한형 1회 시험 | 1 | [Issue #10](https://github.com/ronarkim-max/creative-workstation/issues/10) |
| 11 | [TEST] 제한형 Claude Pro → 격리 check → Draft PR 1회 연결 | 1 | [Issue #11](https://github.com/ronarkim-max/creative-workstation/issues/11) |
| 13 | [APPROVAL] Work 활성 대화에서 일반 개발 연결 운영으로 전환 — 제한적 권한 패키지 | 2 | [Issue #13](https://github.com/ronarkim-max/creative-workstation/issues/13) |
| 14 | [TEST] Issue13 일반 코드 연결 실제 검증 — 미사용 순수 상수와 단위 테스트 | 1 | [Issue #14](https://github.com/ronarkim-max/creative-workstation/issues/14) |
| 17 | [UI-001-T03-1] 작품 모델·배치·작업공간 분리 및 기존 검증 이전 | 2 | [Issue #17](https://github.com/ronarkim-max/creative-workstation/issues/17) |
| 19 | [UI-001-T03-2] Opus 구현: 포트 단위 실행 가능성 분석 | 4 | [Issue #19](https://github.com/ronarkim-max/creative-workstation/issues/19) |
| 22 | [UI-001-T03-3] Opus: 원자적 Command core와 Immer 패치 | 3 | [Issue #22](https://github.com/ronarkim-max/creative-workstation/issues/22) |
| 25 | [UI-001-T03-4~6] Opus: Undo·제스처·공통 상태 구독 | 0 | [Issue #25](https://github.com/ronarkim-max/creative-workstation/issues/25) |
| 27 | [UI-001] 시연 연결: Proposal 안전 적용·JSON·실험 분기 | 2 | [Issue #27](https://github.com/ronarkim-max/creative-workstation/issues/27) |
| 28 | [UI-001] 실제 시연 화면: Result·Structure·Inspector·Mock AI 통합 | 2 | [Issue #28](https://github.com/ronarkim-max/creative-workstation/issues/28) |
| 29 | [DESKTOP-001] Windows 독립 실행 프로토타입 패키징·실제 실행 검증 | 2 | [Issue #29](https://github.com/ronarkim-max/creative-workstation/issues/29) |
| 30 | [CONNECT-001] 실제 로컬 AI 제안과 Max·TouchDesigner·Blender 연결 | 2 | [Issue #30](https://github.com/ronarkim-max/creative-workstation/issues/30) |
| 31 | [UI-001-T05] 보기 전환 단축키·작업 화면 기억 완성 | 2 | [Issue #31](https://github.com/ronarkim-max/creative-workstation/issues/31) |
| 32 | [UI-001-T07] 파라미터 숫자 미세 조정과 취소·Undo 검증 | 1 | [Issue #32](https://github.com/ronarkim-max/creative-workstation/issues/32) |
| 33 | [UI 요구] 패널 자유 크기·위치 조정과 작업 문맥별 AI 호출 | 6 | [Issue #33](https://github.com/ronarkim-max/creative-workstation/issues/33) |
| 34 | [UI-001 구조 편집] 노드 추가·복제·삭제와 저장/Undo 연결 | 1 | [Issue #34](https://github.com/ronarkim-max/creative-workstation/issues/34) |
| 35 | [UI-003] 칸별 패널 배치·크기 조절과 창 조작 아이콘 | 1 | [Issue #35](https://github.com/ronarkim-max/creative-workstation/issues/35) |
| 36 | [UI-003] 화면 내 맞물림 크기 조절·드래그 추적·사용 안내 자리 | 1 | [Issue #36](https://github.com/ronarkim-max/creative-workstation/issues/36) |
| 37 | [UI] 결과 전용 화면·구조 편집 분리와 문맥 매뉴얼 패널 | 1 | [Issue #37](https://github.com/ronarkim-max/creative-workstation/issues/37) |
| 38 | [UI] 시간 없는 결과·구조 전용 편집·50:50 나란히 최적화 | 2 | [Issue #38](https://github.com/ronarkim-max/creative-workstation/issues/38) |
| 39 | [DECISION HANDOFF] 2026-11-02 확정 아키텍처·현상 포착 계약 / Claude 설계 인계 | 1 | [Issue #39](https://github.com/ronarkim-max/creative-workstation/issues/39) |
| 40 | [DECISION HANDOFF] 2026-11-02~03 Claude 공동 설계 확정 결정 · 사용자 요구 인터뷰 · 저장소 충돌 정리 | 17 | [Issue #40](https://github.com/ronarkim-max/creative-workstation/issues/40) |
| 44 | [UI REFERENCE] 2026-11-03 디테일 UI 연구 · 사용자 원본 10개 보존 · 나머지 첨부 미확보 | 5 | [Issue #44](https://github.com/ronarkim-max/creative-workstation/issues/44) |
| 45 | 계획: 보기별 화면 위치 분리 · 구조 탭 세밀화(보관) · 상단 한 줄 + 왼쪽 브라우저 | 0 | [Issue #45](https://github.com/ronarkim-max/creative-workstation/issues/45) |
| 46 | [AI-PRO-01] 전문 프로그램 자율 창작 능력 — 공통 실행 계약·검증 설계 | 3 | [Issue #46](https://github.com/ronarkim-max/creative-workstation/issues/46) |
| 47 | [CLAUDE DESIGN] Creative Workstation 전체 시각 디자인 재설계 · 22장 원본 및 UX 가이드 기반 | 1 | [Issue #47](https://github.com/ronarkim-max/creative-workstation/issues/47) |

## 7. GitHub PR 전체(일반/Draft/병합/미병합)

| PR | 상태 | 제목 | 설계/코드 head |
|---|---|---|---|
| [#4](https://github.com/ronarkim-max/creative-workstation/pull/4) | 일반, open | [auto] #3 [runner-e2e-1] 시험: 문서 한 줄 추가 | claude/issue-3-20261031-144148 / 04b234e158ec |
| [#6](https://github.com/ronarkim-max/creative-workstation/pull/6) | Draft, closed, merged | [Draft] infra: claude-runner + 검증 전 신뢰 경계 + bwrap 격리 PoC (Refs #2, #5) | infra/claude-runner / 199befd68e38 |
| [#8](https://github.com/ronarkim-max/creative-workstation/pull/8) | Draft, open | [Draft] runner: 자격증명 없는 bwrap 검증 단계 및 중단·출력 보호 | codex/runner-check-isolation / 922442c1deee |
| [#12](https://github.com/ronarkim-max/creative-workstation/pull/12) | Draft, open | [Draft][TEST] #11 제한형 Claude Pro → 격리 check 연결 시험 | codex/one-shot-e2e-issue-11 / c738a6ec886f |
| [#15](https://github.com/ronarkim-max/creative-workstation/pull/15) | Draft, open | [Draft] Work 조율형 일반 코드 연결: Sonnet·작업 범위·격리 검사·검토 후 게시 | codex/work-active-bridge / 027aa6b079ac |
| [#16](https://github.com/ronarkim-max/creative-workstation/pull/16) | Draft, open | [Draft/Test] Sonnet 일반 코드 연결 E2E: 순수 상수와 단위 테스트 | codex/issue-14-source-smoke / 6f211935dcdf |
| [#18](https://github.com/ronarkim-max/creative-workstation/pull/18) | Draft, open | [Draft] T03-1 작품 구조·화면 배치·작업공간 분리 | codex/issue-17-t03-model / 2fc1bb01af3a |
| [#20](https://github.com/ronarkim-max/creative-workstation/pull/20) | Draft, open | [Draft] 승인된 Undo 의존성 준비와 격리 검사 캐시 수정 | codex/approved-undo-dependencies / 0bde3f1456c6 |
| [#21](https://github.com/ronarkim-max/creative-workstation/pull/21) | Draft, open | [Draft] T03-2 포트 단위 실행 분석과 명시적 Delay·결합 정책 | codex/issue-19-execution / 5d619b10d5e6 |
| [#23](https://github.com/ronarkim-max/creative-workstation/pull/23) | Draft, open | [Draft] Opus 응답 보존·시간 계측·누적 예산 개선 | codex/streamed-opus / af3be2e9bae7 |
| [#24](https://github.com/ronarkim-max/creative-workstation/pull/24) | Draft, open | [Draft] T03-3 원자적 명령 코어·Immer 패치 | codex/issue-22-command / 8abf108a02d1 |
| [#26](https://github.com/ronarkim-max/creative-workstation/pull/26) | Draft, open | [Draft] T03-4~6 Undo·제스처·공통 상태 저장소 | codex/issue-25-history / 5a63fa3281ff |
| [#41](https://github.com/ronarkim-max/creative-workstation/pull/41) | 일반, closed, merged | [Draft] docs: Issue #40 설계 결정·인터뷰·계획 정본 반영 | claude/docs-sync-issue40 / 7372e11e9667 |
| [#42](https://github.com/ronarkim-max/creative-workstation/pull/42) | 일반, closed, merged | 최신 시제품(UI28 + Connect-010)과 #40 문서를 main으로 | codex/ui28-prototype-demo / 68a4d9a6b03d |
| [#43](https://github.com/ronarkim-max/creative-workstation/pull/43) | Draft, open | 한 바퀴 1차 + 외부 프로그램 실시간 연결·실제 화면(TD/Blender/Max) | claude/loop-b / ec2e46d79ebe |
| [#48](https://github.com/ronarkim-max/creative-workstation/pull/48) | Draft, open | [Docs][AI-PRO-01] AI 전문가급 자율 창작 논의 전체 기록·아키텍처·검증 인계 | docs/ai-pro-01-complete-record-20261104 / b02001cb8a38 |
| [#49](https://github.com/ronarkim-max/creative-workstation/pull/49) | 일반, closed, merged | [Philosophy] 기존 전문 기술의 조사·차용·변형·재발명 개발 원칙 채택 | docs/technique-foundry-philosophy-20261104 / b8b4999ee0d1 |
| [#50](https://github.com/ronarkim-max/creative-workstation/pull/50) | Draft, open | [Audit] 전체 구현 품질·창작 철학 적합성 통합 감사 및 수정 패킷 (2026-11-05) | docs/comprehensive-audit-20261105 / a27bc0649460 |
| [#51](https://github.com/ronarkim-max/creative-workstation/pull/51) | 일반, closed, merged | [Design] 자율 도미노식 창작 구상 운영 헌장 + 3단계 연속 설계 | docs/continuous-concept-design-20261105 / 1aaf8d5f577c |
| [#52](https://github.com/ronarkim-max/creative-workstation/pull/52) | Draft, open | loop-c: 실제 소리 + 품질 감사(PR #50) 수정 [Draft, 병합 금지] | claude/loop-c / 3d1ccd832eb0 |
| [#53](https://github.com/ronarkim-max/creative-workstation/pull/53) | Draft, open | [Docs] 실제 사용·실측 단계에 맞춘 설계 결정 유예 + 원문 보존·요약 | docs/decision-timing-evidence-20261106 / f434c379bc54 |
| [#54](https://github.com/ronarkim-max/creative-workstation/pull/54) | Draft, open | [Design] DOMINO-004~005 반사실적 창작과 결과 기반 생성 원리 역발명 | docs/domino-004-005-inverse-design-20261106 / 05ebaeb6b736 |
| [#55](https://github.com/ronarkim-max/creative-workstation/pull/55) | Draft, open | [Design] DOMINO-006 생성 원리의 가능성 공간·구조 변형 경로 탐색 | docs/domino-006-possibility-navigation-20261106 / e2d1f39aa57b |
| [#56](https://github.com/ronarkim-max/creative-workstation/pull/56) | Draft, open | [Design] DOMINO-007 생성 구조의 변형 자체를 연주·작곡하는 악기 | docs/domino-007-transformations-as-instrument-20261106 / 2536bc8a0bbe |
| [#57](https://github.com/ronarkim-max/creative-workstation/pull/57) | Draft, open | [Design] DOMINO-008 창작 시간의 다중성 — 높은 AI 자율성·선택적 복잡성 | docs/domino-008-creative-temporal-multiplicity-20261106 / 3bd3f94428d2 |
| [#58](https://github.com/ronarkim-max/creative-workstation/pull/58) | Draft, open | [Design] DOMINO-009 과거·미래·분기의 생성 원리를 엮는 창작 + 쉬운 설명 원칙 | docs/domino-009-temporal-branch-weaving-20261106 / a056bc9c62c7 |
| [#59](https://github.com/ronarkim-max/creative-workstation/pull/59) | Draft, open | docs: 열린 창작 능력 6가지 심화 구상 — 상세본과 요약본 | docs/creative-capabilities-six-20261106 / c20c9f3b3ebc |
| [#60](https://github.com/ronarkim-max/creative-workstation/pull/60) | Draft, closed | [PACKAGE ONLY — DO NOT MERGE] Build Loop C Windows ZIP from 3d1ccd8 | packaging/loop-c-3d1ccd8 / c12c90708575 |
| [#61](https://github.com/ronarkim-max/creative-workstation/pull/61) | Draft, open | [PRODUCT FIRST] AI 작품 생성 → Result 완성품 → 실제 해체·재조립 마스터 플랜 (101 CW + 16 PD) | docs/master-execution-plan-20261106 / 9b94a2fd1d4f |
| [#62](https://github.com/ronarkim-max/creative-workstation/pull/62) | Draft, open | [Draft] 마스터 플랜 CW-007~009 · CW-200~209 (P0 나머지 · P2 데이터 신뢰) | cw/p0-p2-from-loopd-9ed4b23 / d86b19b49f79 |
| [#63](https://github.com/ronarkim-max/creative-workstation/pull/63) | Draft, open | 마스터 플랜 P3~P7 (CW-300~707) — 실제 입자 한 바퀴·시간·포착·분기·AI 바탕 | cw/p3-p7 / 23d7a6929037 |

## 8. GitHub Issue·PR 일반 댓글 168개 전체 — 정확한 댓글 URL

| Issue/PR | Comment ID / 원문 | 첫 문장(색인용, 원문 대체 금지) |
|---|---|---|
| #1 | [6544212359](https://github.com/ronarkim-max/creative-workstation/issues/1#issuecomment-6544212359) | ChatGPT 기술 검토 및 사용자 결정 권고 (2026-10-31) — **PROPOSED, NOT USER_APPROVED** |
| #1 | [6554900486](https://github.com/ronarkim-max/creative-workstation/issues/1#issuecomment-6554900486) | Work 다음 작업 권고 — 사용자 검토 대기 (PROPOSED) |
| #1 | [6554921115](https://github.com/ronarkim-max/creative-workstation/issues/1#issuecomment-6554921115) | USER_APPROVED — 앞 댓글 #6554900486과 직전 Work의 5개 권고/T03-1 제안에 대한 사용자 실제 응답: “깃허브에 그렇게 써있으면 그게 맞아 그리고 맞으면 클로드랑 작업 시작해”. |
| #1 | [6555043986](https://github.com/ronarkim-max/creative-workstation/issues/1#issuecomment-6555043986) | T03-1 구현·검증 완료 — Draft PR #18 (미병합) |
| #2 | [6544291787](https://github.com/ronarkim-max/creative-workstation/issues/2#issuecomment-6544291787) | [INFRA-AUTO-001] 실현성 조사 결과 — Claude Code 검토 (2026-10-31) |
| #2 | [6544578857](https://github.com/ronarkim-max/creative-workstation/issues/2#issuecomment-6544578857) | 사용자 비용 정책 — 2026-10-31 (USER APPROVED, 최우선 제약) |
| #2 | [6544584755](https://github.com/ronarkim-max/creative-workstation/issues/2#issuecomment-6544584755) | [INFRA-AUTO-001] 추가 검토 — "Claude Pro 구독으로 실제 작동하는 방식" 기준 (2026-10-31) |
| #2 | [6544711184](https://github.com/ronarkim-max/creative-workstation/issues/2#issuecomment-6544711184) | [INFRA-AUTO-001] 진행 보고 1 — 러너 구현·안전성 검증 완료, **실제 End-to-End는 미실행(대기)** |
| #2 | [6544756312](https://github.com/ronarkim-max/creative-workstation/issues/2#issuecomment-6544756312) | ChatGPT 원격 코드 검토 — 러너 브랜치 `infra/claude-runner` / `36a0410` (2026-10-31) |
| #2 | [6544859873](https://github.com/ronarkim-max/creative-workstation/issues/2#issuecomment-6544859873) | [INFRA-AUTO-001] 진행 보고 2 — 최초 실제 End-to-End 1회 수행 결과 (2026-10-31) |
| #2 | [6544888430](https://github.com/ronarkim-max/creative-workstation/issues/2#issuecomment-6544888430) | ChatGPT 독립 검증 및 다음 단계 권고 — 2026-10-31 |
| #3 | [6544855316](https://github.com/ronarkim-max/creative-workstation/issues/3#issuecomment-6544855316) | 🤖 PR 생성: https://github.com/ronarkim-max/creative-workstation/pull/4 |
| #5 | [6553691116](https://github.com/ronarkim-max/creative-workstation/issues/5#issuecomment-6553691116) | [INFRA-AUTO-002] 구현 보고 — 검증 이전 신뢰 경계 (커밋 `448d53d`, 브랜치 `infra/claude-runner`) |
| #5 | [6553709564](https://github.com/ronarkim-max/creative-workstation/issues/5#issuecomment-6553709564) | ChatGPT 코드 검토 — `448d53d` (2026-11-01) |
| #5 | [6553738443](https://github.com/ronarkim-max/creative-workstation/issues/5#issuecomment-6553738443) | [INFRA-AUTO-003] Draft PR #6 + bwrap 격리 PoC 결과 (커밋 `199befd`) |
| #5 | [6553772873](https://github.com/ronarkim-max/creative-workstation/issues/5#issuecomment-6553772873) | Work 인계용 맥락 체크포인트 — 2026-11-01 |
| #5 | [6553811410](https://github.com/ronarkim-max/creative-workstation/issues/5#issuecomment-6553811410) | Work/새 대화 인계 시작점 |
| #6 | [6553811772](https://github.com/ronarkim-max/creative-workstation/issues/6#issuecomment-6553811772) | Work/새 대화 인계 시작점 |
| #6 | [6554033915](https://github.com/ronarkim-max/creative-workstation/issues/6#issuecomment-6554033915) | ChatGPT 범위 검토 — Work 제안에 대한 판단 (2026-11-01) |
| #7 | [6554157739](https://github.com/ronarkim-max/creative-workstation/issues/7#issuecomment-6554157739) | 역할 분담 명확화 — 2026-11-01 (ChatGPT 대화에서 확인, 원칙 재강조) |
| #7 | [6554211259](https://github.com/ronarkim-max/creative-workstation/issues/7#issuecomment-6554211259) | Work 운영 인계 — 기존 프로젝트 파일 전체를 정본으로 사용 (2026-11-01) |
| #7 | [6554237526](https://github.com/ronarkim-max/creative-workstation/issues/7#issuecomment-6554237526) | 운영 기본 방식 적용 및 PR #8 후속 착수 — 2026-11-01 |
| #7 | [6554288967](https://github.com/ronarkim-max/creative-workstation/issues/7#issuecomment-6554288967) | 최신 인계 체크포인트 — 2026-11-01 / PR #8 `ff28565` |
| #7 | [6554321880](https://github.com/ronarkim-max/creative-workstation/issues/7#issuecomment-6554321880) | 운영 방식 교정: 승인된 범위 내 자율 연속 실행 우선 — 2026-11-01 |
| #7 | [6554387546](https://github.com/ronarkim-max/creative-workstation/issues/7#issuecomment-6554387546) | 상시 운영 지침 적용 + 다음 작업 패키지 — 2026-11-01 |
| #7 | [6554529266](https://github.com/ronarkim-max/creative-workstation/issues/7#issuecomment-6554529266) | Issue #9 승인 패키지 완료 / 다음 실제 연동 경계 — 2026-11-01 |
| #7 | [6554661943](https://github.com/ronarkim-max/creative-workstation/issues/7#issuecomment-6554661943) | 실제 GitHub↔Claude 제한형 연결 검증 및 전체 완료 경계 — 2026-11-01 |
| #7 | [6554867410](https://github.com/ronarkim-max/creative-workstation/issues/7#issuecomment-6554867410) | 최신 인계 — Issue #13 승인 및 Work 조율형 일반 개발 연결 완료 |
| #7 | [6554899854](https://github.com/ronarkim-max/creative-workstation/issues/7#issuecomment-6554899854) | 운영 정정 — Work가 다음 작업을 찾아 제안하고 사용자에게 검토받기 |
| #7 | [6555044449](https://github.com/ronarkim-max/creative-workstation/issues/7#issuecomment-6555044449) | T03-1 구현·검증 완료 — Draft PR #18 (미병합) |
| #7 | [6555074946](https://github.com/ronarkim-max/creative-workstation/issues/7#issuecomment-6555074946) | 사용자 운영 변경 — Opus / 시연 목표까지 승인 범위 자율 진행 |
| #7 | [6555109823](https://github.com/ronarkim-max/creative-workstation/issues/7#issuecomment-6555109823) | 설치 승인 수신 |
| #7 | [6555178023](https://github.com/ronarkim-max/creative-workstation/issues/7#issuecomment-6555178023) | 의존성 준비 결과: Draft PR #20, head0bde3f1456c63abfe39d7b984b5a52e3d5d4874b, basePR18. Immer/fast-check/pure-rand 승인 범위만  |
| #7 | [6555299715](https://github.com/ronarkim-max/creative-workstation/issues/7#issuecomment-6555299715) | 최신 체크포인트 — T03-2 Opus 구현 완료, T03-3 자동 진행 |
| #7 | [6555355865](https://github.com/ronarkim-max/creative-workstation/issues/7#issuecomment-6555355865) | 중단 체크포인트 — 완료/미완료 명확화 |
| #7 | [6555380807](https://github.com/ronarkim-max/creative-workstation/issues/7#issuecomment-6555380807) | 사용자 속도 문제 제기 / Work 판단 — 장시간 재호출 전 병목 개선 |
| #7 | [6555626982](https://github.com/ronarkim-max/creative-workstation/issues/7#issuecomment-6555626982) | 시연 우선 진행 현황(이전 timeout 기록 갱신): 명령 코어 #22는 Draft #24로 완료(check105+E2E1,독립150복합편집/150실패 원자성); Undo·제스처·store #25는 Dra |
| #7 | [6555742994](https://github.com/ronarkim-max/creative-workstation/issues/7#issuecomment-6555742994) | 사용자 최신 지시로 구현 일시 중지하고 맥락 정독을 우선합니다. 사용자: “아 일단 한번 정독을 해. ... 내 의도를 완벽하게 파악한 다음에 개발을 시작해.” 앞서 오늘 목표는 직접 실행해 확인하는 프로토 |
| #7 | [6555874239](https://github.com/ronarkim-max/creative-workstation/issues/7#issuecomment-6555874239) | Work 정독 완료 및 제품 의도 대조 — 2026-11-01 |
| #7 | [6555936170](https://github.com/ronarkim-max/creative-workstation/issues/7#issuecomment-6555936170) | 사용자 운영 지침 추가 — 품질/모델/레퍼런스 |
| #7 | [6556167755](https://github.com/ronarkim-max/creative-workstation/issues/7#issuecomment-6556167755) | Claude 지침 자동 적용 수정 — 사용자 요청 |
| #7 | [6556210814](https://github.com/ronarkim-max/creative-workstation/issues/7#issuecomment-6556210814) | 사용자 새 지침: 불만/재시도/개선 요청 시 Arena를 꺼내 활용하고, Taste는 디자인 작업에 사용. |
| #7 | [6556268325](https://github.com/ronarkim-max/creative-workstation/issues/7#issuecomment-6556268325) | 사용자 작업별 스킬 선택 표 반영: 중요한 아키텍처=/67 또는 Arena, 코드 오류·기술 주장 검증=/crash-out, UI/시각 디자인=/aura-farming+Taste. WSL ~/.claude/ |
| #7 | [6557089254](https://github.com/ronarkim-max/creative-workstation/issues/7#issuecomment-6557089254) | UI28 조작 시제품 및 독립 검토 체크포인트 — 2026-11-01 |
| #7 | [6557119188](https://github.com/ronarkim-max/creative-workstation/issues/7#issuecomment-6557119188) | 사용자 시연 피드백 수신 — 2026-11-01 |
| #7 | [6557132082](https://github.com/ronarkim-max/creative-workstation/issues/7#issuecomment-6557132082) | USER_REQUESTED — 매 개발 작업 시작의 철학/필수 요소 리마인드 |
| #7 | [6557191754](https://github.com/ronarkim-max/creative-workstation/issues/7#issuecomment-6557191754) | 최신 사용자 모델 결정 및 UI28 후속 보완 — 2026-11-01 |
| #7 | [6557216871](https://github.com/ronarkim-max/creative-workstation/issues/7#issuecomment-6557216871) | T05 후속 구현/검증: 사용자 재개 지시에 따라 Work가 기존 결과/구조 UI에 분할 비율25~75% 조절을 통합. 키보드 조작, View 전환 시 비율 유지, 문서 Undo 불변,390px 스택/가로  |
| #7 | [6557307528](https://github.com/ronarkim-max/creative-workstation/issues/7#issuecomment-6557307528) | DESKTOP001 IMPLEMENTED/TESTED: 사용자 프로젝트 한정 다운로드·패키징·실행 승인 후 공식 Electron45.2.1 Windows x64 ZIP SHA256(7c342aee45d5b4 |
| #7 | [6557653408](https://github.com/ronarkim-max/creative-workstation/issues/7#issuecomment-6557653408) | 최신 운영 인계(2026-11-01): 사용자는 '다 구현된 것 아님, AI/Max/TD/Blender 포함 오늘 가능한 데까지 계속'을 명시하고 '다시시작해'로 재개 지시. Issue #30 첫 실제 연결 |
| #7 | [6557756938](https://github.com/ronarkim-max/creative-workstation/issues/7#issuecomment-6557756938) | 최신 인계 — #30 실제 연결 + #31 화면 기억 (2026-11-01) |
| #7 | [6557859121](https://github.com/ronarkim-max/creative-workstation/issues/7#issuecomment-6557859121) | 최신 인계 2026-11-01: 사용자가 '다음작업도 해야지' 및 '승인할게'로 승인범위 계속 진행 요구. #32 정밀 입력 구현/독립검증, 로컬commit e05a1cd (branch codex/ui28- |
| #7 | [6558074657](https://github.com/ronarkim-max/creative-workstation/issues/7#issuecomment-6558074657) | 최신 인계 — 2026-11-01 #33 |
| #7 | [6558233241](https://github.com/ronarkim-max/creative-workstation/issues/7#issuecomment-6558233241) | #34 구현·검증 체크포인트 |
| #7 | [6558587827](https://github.com/ronarkim-max/creative-workstation/issues/7#issuecomment-6558587827) | 오늘 종료 체크포인트 — #35 |
| #7 | [6558755411](https://github.com/ronarkim-max/creative-workstation/issues/7#issuecomment-6558755411) | 최종 후속 수정 — #36 / 오늘 종료 |
| #7 | [6558960467](https://github.com/ronarkim-max/creative-workstation/issues/7#issuecomment-6558960467) | 최신 운영 인계: #37 결과/구조 분리·문맥 매뉴얼 검증 완료. 로컬 커밋 a0c022a, codex/ui28-prototype-demo. 새 Windows 실행본 Connect-009. 308unit/2 |
| #7 | [6559236336](https://github.com/ronarkim-max/creative-workstation/issues/7#issuecomment-6559236336) | 최신 인계 #38 완료: 로컬 e56b607 / codex/ui28-prototype-demo. 결과 시간UI 제거·연속흐름, 구조 파티클/오디오 프리뷰 제거(노드/AI 유지), 나란히50:50+오른쪽 큰  |
| #7 | [6565324159](https://github.com/ronarkim-max/creative-workstation/issues/7#issuecomment-6565324159) | USER_APPROVED — ENGINE-01/02 UCR 상위 아키텍처 결정 (2026-11-02) |
| #7 | [6565352059](https://github.com/ronarkim-max/creative-workstation/issues/7#issuecomment-6565352059) | USER_APPROVED — UX-BOUNDARY-02 현상 포착 → 증거 탐색 → 편집 가능한 추출 (2026-11-02) |
| #7 | [6565414635](https://github.com/ronarkim-max/creative-workstation/issues/7#issuecomment-6565414635) | 2026-11-02 Claude 구상 인계 — 통합 정본 생성 |
| #7 | [6591998005](https://github.com/ronarkim-max/creative-workstation/issues/7#issuecomment-6591998005) | 2026-11-03 Claude 공동 설계 결과 — 새 정본 #40 |
| #7 | [6599622287](https://github.com/ronarkim-max/creative-workstation/issues/7#issuecomment-6599622287) | 2026-11-03 UI 디테일 레퍼런스 보존 — #44 |
| #7 | [6605458586](https://github.com/ronarkim-max/creative-workstation/issues/7#issuecomment-6605458586) | 2026-11-03 Windows 재패키징 — claude/loop-b 7cd0253 |
| #7 | [6619892910](https://github.com/ronarkim-max/creative-workstation/issues/7#issuecomment-6619892910) | 사용자 요청에 따라 claude/loop-b 최신 f88c3dcf276c4923bb767884a8eee10f332f11ee를 기존 desktop-package.ps1로 Windows 패키징하고 ChatGPT |
| #7 | [6619977153](https://github.com/ronarkim-max/creative-workstation/issues/7#issuecomment-6619977153) | 사용자 추가 요청으로 f88c3dc Windows ZIP을 GitHub 프리릴리스에 게시했습니다: https://github.com/ronarkim-max/creative-workstation/release |
| #7 | [6620070555](https://github.com/ronarkim-max/creative-workstation/issues/7#issuecomment-6620070555) | 사용자가 현재 개발 상태를 Mac에서 살펴보기 위해 패키징·릴리스 업로드를 요청하여, 기존 f88c3dc 릴리스에 macOS arm64/Intel x64 preview ZIP을 추가했습니다. |
| #7 | [6622877711](https://github.com/ronarkim-max/creative-workstation/issues/7#issuecomment-6622877711) | macOS 미리보기 e9a1023 — 릴리스 게시 요청 (Claude → Codex) |
| #7 | [6628775106](https://github.com/ronarkim-max/creative-workstation/issues/7#issuecomment-6628775106) | 인계 체크포인트 — 2026-11-04 저녁 (Claude, `claude/loop-b`, PR #43) |
| #7 | [6629039438](https://github.com/ronarkim-max/creative-workstation/issues/7#issuecomment-6629039438) | 인계 체크포인트 추가 — 2026-11-04 20:00 (Claude, `claude/loop-b`, PR #43) · 개발 일시 멈춤 |
| #7 | [6648063194](https://github.com/ronarkim-max/creative-workstation/issues/7#issuecomment-6648063194) | 인계 — 2026-11-05 (Claude, `claude/loop-c` @ 98a0773) · 품질 감사(PR #50) 진행 상황 |
| #7 | [6649394394](https://github.com/ronarkim-max/creative-workstation/issues/7#issuecomment-6649394394) | 인계 — 품질 감사(PR #50) 수정 진행 (2026-11-05, Claude, `claude/loop-c`) |
| #7 | [6650076261](https://github.com/ronarkim-max/creative-workstation/issues/7#issuecomment-6650076261) | 인계 추가 — 품질 감사 수정 패킷 12~17 (2026-11-05, Claude, `claude/loop-c`) |
| #7 | [6652521743](https://github.com/ronarkim-max/creative-workstation/issues/7#issuecomment-6652521743) | 인계 추가 — 품질 감사 수정 패킷 18~25 + 코드 품질 (2026-11-05 오후, Claude, `claude/loop-c`) |
| #7 | [6653173476](https://github.com/ronarkim-max/creative-workstation/issues/7#issuecomment-6653173476) | 인계 추가 — 사용자 승인 3건 처리 (2026-11-05 17시대, Claude, `claude/loop-c`) |
| #7 | [6659116990](https://github.com/ronarkim-max/creative-workstation/issues/7#issuecomment-6659116990) | 인계 — 검사·문서 체계 최적화 2차 (2026-11-05, `claude/loop-c`, Draft PR #52) |
| #7 | [6660788433](https://github.com/ronarkim-max/creative-workstation/issues/7#issuecomment-6660788433) | 인계 — 개발·검증 속도 3차 (2026-11-05 밤, `claude/loop-c`, Draft PR #52) |
| #7 | [6671178488](https://github.com/ronarkim-max/creative-workstation/issues/7#issuecomment-6671178488) | main 병합 (2026-11-06 07:26 KST, 사용자 승인 "ㄱㄱ"·"허용할게") |
| #7 | [6671498128](https://github.com/ronarkim-max/creative-workstation/issues/7#issuecomment-6671498128) | 인계 — Q-10 외부 조각 Closure 보기 (2026-11-06 아침, `claude/loop-c`, EXT-CLOSURE-01) |
| #7 | [6672601934](https://github.com/ronarkim-max/creative-workstation/issues/7#issuecomment-6672601934) | 인계 — Q-08 매체 다리 계약 (MEDIA-CONTRACT-01, `claude/loop-c` 60063b9 · 34329b7) |
| #7 | [6672920991](https://github.com/ronarkim-max/creative-workstation/issues/7#issuecomment-6672920991) | 인계 — READ-STAGE-01 메인 규칙 + Q-15 잇기 지연 첫 조각 (`claude/loop-c` ae64796 · 9afeff9) |
| #7 | [6673573710](https://github.com/ronarkim-max/creative-workstation/issues/7#issuecomment-6673573710) | 인계 — Q-12 Delay 없는 고리를 정직하게 + 랜덤이 안 도는 후보도 남김 (`claude/loop-c` 2d63f85 · e0d1963) |
| #7 | [6673987494](https://github.com/ronarkim-max/creative-workstation/issues/7#issuecomment-6673987494) | 인계 — Q-20 하나씩 꺼 보기 (`claude/loop-c` a2f8b57, CAUSE-PROBE-01) |
| #7 | [6674875919](https://github.com/ronarkim-max/creative-workstation/issues/7#issuecomment-6674875919) | 인계 — Q-18 외부 식 안전 목록 (`claude/loop-c` 801402a, EXPR-SAFE-01) |
| #7 | [6675172032](https://github.com/ronarkim-max/creative-workstation/issues/7#issuecomment-6675172032) | 인계 — Q-16 진짜 Web Audio로 소리 공식 확인 (`claude/loop-c` 3d1ccd8, AUDIO-REAL-01) |
| #7 | [6691849274](https://github.com/ronarkim-max/creative-workstation/issues/7#issuecomment-6691849274) | 인계 — 2026-11-07 새벽, 사용자 PC 실제 확인 밤샘 2부 (`claude/loop-d` 59de513 이후, main 병합 안 함) |
| #7 | [6695033247](https://github.com/ronarkim-max/creative-workstation/issues/7#issuecomment-6695033247) | 인계 (2026-11-07 06:10, claude/loop-d `7b6da8c`) |
| #8 | [6554288449](https://github.com/ronarkim-max/creative-workstation/issues/8#issuecomment-6554288449) | 검토 지적 재현·수정 완료 — `ff28565` |
| #9 | [6554401302](https://github.com/ronarkim-max/creative-workstation/issues/9#issuecomment-6554401302) | 패키지 승인 및 착수 — 2026-11-01 |
| #9 | [6554517306](https://github.com/ronarkim-max/creative-workstation/issues/9#issuecomment-6554517306) | 승인 패키지 구현·검증·PR 반영 완료 |
| #10 | [6554545192](https://github.com/ronarkim-max/creative-workstation/issues/10#issuecomment-6554545192) | 제한형 1회 시험 승인·착수 — 2026-11-01 |
| #11 | [6554660858](https://github.com/ronarkim-max/creative-workstation/issues/11#issuecomment-6554660858) | Work 독립 검토 결과 — 제한형 실제 연결 PASS |
| #12 | [6554661464](https://github.com/ronarkim-max/creative-workstation/issues/12#issuecomment-6554661464) | Work 독립 검토 결과 — 제한형 실제 연결 PASS |
| #13 | [6554718498](https://github.com/ronarkim-max/creative-workstation/issues/13#issuecomment-6554718498) | APPROVED — 사용자 최신 원문: “Sonnet 기본으로 Issue #13 제한적 운영 승인”. 이 이슈의 제한적 운영 패키지 전체를 승인했으며 기본 모델은 Sonnet 5.5로 명시합니다. Work  |
| #13 | [6554819244](https://github.com/ronarkim-max/creative-workstation/issues/13#issuecomment-6554819244) | 구현 체크포인트: 기존 Pro Sonnet 5.5에 validator/tests 작성을 1회 요청했으나 승인된 300초 제한으로 PROVIDER_TIMEOUT 종료했습니다. 자동 재시도0, 해당 구현 Tas |
| #14 | [6554866808](https://github.com/ronarkim-max/creative-workstation/issues/14#issuecomment-6554866808) | VERIFIED — 승인된 실제 코드 E2E 정확히1회 완료. Sonnet5.5 기존 Pro1회/1턴→요구한 상수+테스트2개→실제 bwrap check PASSED0→Work 실제파일검토→Draft PR # |
| #16 | [6554857540](https://github.com/ronarkim-max/creative-workstation/issues/16#issuecomment-6554857540) | Work 독립 검토 PASS. 생성 후 별도 GitHub GET으로 head 6f211935dcdf37ef3c5791cf36ad032bec2d58f9, draft=true/merged=false, 정확히2파 |
| #17 | [6554981739](https://github.com/ronarkim-max/creative-workstation/issues/17#issuecomment-6554981739) | 진행 기록: 기존 Pro Sonnet5.5 첫 호출은 success/1turn이지만 apply 전 strict artifact 단계가 실패하여 worktree/소스변경0. 해당 driver는 실패 raw응답 |
| #17 | [6555043475](https://github.com/ronarkim-max/creative-workstation/issues/17#issuecomment-6555043475) | T03-1 구현·검증 완료 — Draft PR #18 (미병합) |
| #19 | [6555102760](https://github.com/ronarkim-max/creative-workstation/issues/19#issuecomment-6555102760) | 구현 착수: 기존 Pro 인증 경로를 검사한 뒤 `--model opus`로 호출. 결과의 실제 modelUsage가 claude-opus 계열인 경우만 수용하며 Sonnet fallback 없음. 모델 도 |
| #19 | [6555133196](https://github.com/ronarkim-max/creative-workstation/issues/19#issuecomment-6555133196) | BLOCKED — Opus 1회 호출 300초 제한 종료 |
| #19 | [6555154255](https://github.com/ronarkim-max/creative-workstation/issues/19#issuecomment-6555154255) | 사용자 예외 승인 원문: **“1회 최대 10분 승인”**. 질문 범위는 같은 Task 추가1회/최대600초/누적900초, Pro·도구없음·API종량제금지·미병합 유지. call1/STOP을 삭제하지 않고  |
| #19 | [6555281656](https://github.com/ronarkim-max/creative-workstation/issues/19#issuecomment-6555281656) | IMPLEMENTED / TESTED — Draft PR #21 미병합 |
| #22 | [6555355237](https://github.com/ronarkim-max/creative-workstation/issues/22#issuecomment-6555355237) | BLOCKED — Opus medium / 소스2파일도 300초 timeout |
| #22 | [6555411961](https://github.com/ronarkim-max/creative-workstation/issues/22#issuecomment-6555411961) | 실제 개발 방식 변경 적용 |
| #22 | [6555578281](https://github.com/ronarkim-max/creative-workstation/issues/22#issuecomment-6555578281) | 구현·검증 완료 → Draft PR #24 (head 8abf108a02d11af1a3cb70848edda66dc4c3dafc), 병합 안 함. Claude Opus5.5 Pro가 코드 작성, Work가 전 |
| #27 | [6555917928](https://github.com/ronarkim-max/creative-workstation/issues/27#issuecomment-6555917928) | 사용자가 Ponytail full 적용 후 즉시 작업 재개를 지시했습니다. WSL Claude Code의 기존 ponytail@ponytail 5.3.3 활성 설치를 확인했고 공식 설정 함수로 기본 모드 f |
| #27 | [6555970494](https://github.com/ronarkim-max/creative-workstation/issues/27#issuecomment-6555970494) | 재개 call-2는 PROVIDER_TIMEOUT으로 종료. 동일 작업 예약 누적900초 소진, 자동 재시도 없음. 완성 proposal/검증/적용 없음. full 규칙을 전달했으나 이번 결과로 품질/속도  |
| #28 | [6557088687](https://github.com/ronarkim-max/creative-workstation/issues/28#issuecomment-6557088687) | UI28 조작 시제품 및 독립 검토 체크포인트 — 2026-11-01 |
| #28 | [6557118540](https://github.com/ronarkim-max/creative-workstation/issues/28#issuecomment-6557118540) | 사용자 시연 피드백 수신 — 2026-11-01 |
| #29 | [6557258218](https://github.com/ronarkim-max/creative-workstation/issues/29#issuecomment-6557258218) | Opus Medium 1회 완료56.1초, actual model claude-opus-5-5/Pro/credentialCopy:false, 도구없는 코드2파일 작성. Work가 정확한 두 경로만 추출하고  |
| #29 | [6557306938](https://github.com/ronarkim-max/creative-workstation/issues/29#issuecomment-6557306938) | DESKTOP001 IMPLEMENTED/TESTED: 사용자 프로젝트 한정 다운로드·패키징·실행 승인 후 공식 Electron45.2.1 Windows x64 ZIP SHA256(7c342aee45d5b4 |
| #30 | [6557511659](https://github.com/ronarkim-max/creative-workstation/issues/30#issuecomment-6557511659) | 진행 체크포인트(전체 완료 아님): Claude Opus 5.5 Medium / 기존 Pro / 도구 비활성 코드 생성 1회 220.6초 완료(추가 설치·API 과금·인증정보 복사 없음). Work가 UI/ |
| #30 | [6557652283](https://github.com/ronarkim-max/creative-workstation/issues/30#issuecomment-6557652283) | CONNECT-001 첫 실제 연결 구현/검증 체크포인트: 로컬 커밋 2ac5249 (codex/ui28-prototype-demo), 미push·미병합. 실제 qwen3:4b-instruct AI 제안→p |
| #31 | [6557756232](https://github.com/ronarkim-max/creative-workstation/issues/31#issuecomment-6557756232) | 구현·독립 검증 체크포인트 (2026-11-01) |
| #31 | [6557767629](https://github.com/ronarkim-max/creative-workstation/issues/31#issuecomment-6557767629) | 후속 독립 시험 완료: 실제 Connect-002 EXE에서 확대 버튼 + 빈 공간 드래그로 viewport를 변경하고 결과→나란히→구조로 전환했습니다. Mapper 선택과 viewport transform |
| #32 | [6557858451](https://github.com/ronarkim-max/creative-workstation/issues/32#issuecomment-6557858451) | 구현·검증 완료 범위: 로컬 커밋 `e05a1cd` (push/merge 없음). 숫자 ↑↓ 및 Shift 미세 조정은 draft만 변경, Enter/blur 확정·Esc 취소·Undo. 슬라이더 키보드 미 |
| #33 | [6557844175](https://github.com/ronarkim-max/creative-workstation/issues/33#issuecomment-6557844175) | 기존 설계와 대조: UX_V0_SPEC의 Panel Layout(위치/폭/기본 도킹) 및 AI Panel(전역+선택 문맥), ROADMAP_UI의 UI-003(패널 레이아웃)에 직접 대응합니다. 최초 이슈  |
| #33 | [6557897267](https://github.com/ronarkim-max/creative-workstation/issues/33#issuecomment-6557897267) | 사용자 정정 — 기본 진입점은 작업 영역 단위 |
| #33 | [6557927113](https://github.com/ronarkim-max/creative-workstation/issues/33#issuecomment-6557927113) | 사용자 후속 정정 |
| #33 | [6557962311](https://github.com/ronarkim-max/creative-workstation/issues/33#issuecomment-6557962311) | 진행 검증: 기능 묶음AI 구현 후 208unit/13Playwright 통과. 실제 기존로컬qwen으로 FM carrier330/index3 제안을 대화상자 안에서 검토·적용하고 Undo1회로220/2.5 |
| #33 | [6558069319](https://github.com/ronarkim-max/creative-workstation/issues/33#issuecomment-6558069319) | 구현·검증 체크포인트 |
| #33 | [6558078776](https://github.com/ronarkim-max/creative-workstation/issues/33#issuecomment-6558078776) | 최종 로컬 커밋 `7ed3348` (codex/ui28-prototype-demo). git diff --check PASS, 미push/미병합. 최신 실행본 창 PID8216으로 실행. #7 인계도 갱신. |
| #34 | [6558232515](https://github.com/ronarkim-max/creative-workstation/issues/34#issuecomment-6558232515) | #34 구현·검증 체크포인트 |
| #35 | [6558586156](https://github.com/ronarkim-max/creative-workstation/issues/35#issuecomment-6558586156) | 오늘 종료 체크포인트 — #35 |
| #36 | [6558754491](https://github.com/ronarkim-max/creative-workstation/issues/36#issuecomment-6558754491) | 최종 후속 수정 — #36 / 오늘 종료 |
| #37 | [6558959728](https://github.com/ronarkim-max/creative-workstation/issues/37#issuecomment-6558959728) | Issue #37 구현·독립 검증 완료 (2026-11-01). |
| #38 | [6559053600](https://github.com/ronarkim-max/creative-workstation/issues/38#issuecomment-6559053600) | 추가 사용자 요청: 결과 화면 사이드에서 작품 목록/속성/외부 연결/변경 검토 등의 도구를 켜고 끄기. 구조에서 분리한 패널을 결과 위 팝업으로 사용. 구현 선택: 작은 아이콘 도구 레일+한 번에 선택한 도 |
| #38 | [6559235568](https://github.com/ronarkim-max/creative-workstation/issues/38#issuecomment-6559235568) | Issue #38 구현 및 독립 검증 완료. |
| #39 | [6591998257](https://github.com/ronarkim-max/creative-workstation/issues/39#issuecomment-6591998257) | 2026-11-03 Claude 공동 설계 결과 — 새 정본 #40 |
| #40 | [6591988840](https://github.com/ronarkim-max/creative-workstation/issues/40#issuecomment-6591988840) | Creative Workstation — 사용자 요구 인터뷰 기록 |
| #40 | [6591997750](https://github.com/ronarkim-max/creative-workstation/issues/40#issuecomment-6591997750) | 앞으로의 작업 계획 v2 — PROPOSED (Claude 권고, 2026-11-03 갱신) |
| #40 | [6598665635](https://github.com/ronarkim-max/creative-workstation/issues/40#issuecomment-6598665635) | 최신 시제품 코드 대조표 — `codex/ui28-prototype-demo` @ e56b607 (2026-11-03, Claude) |
| #40 | [6598706883](https://github.com/ronarkim-max/creative-workstation/issues/40#issuecomment-6598706883) | main 갱신 완료 (2026-11-03) |
| #40 | [6599213064](https://github.com/ronarkim-max/creative-workstation/issues/40#issuecomment-6599213064) | 트랙 B 한 바퀴 1차 구현 — Draft PR #43 (2026-11-03) |
| #40 | [6599472887](https://github.com/ronarkim-max/creative-workstation/issues/40#issuecomment-6599472887) | Windows 패키징 검증 기록 (2026-11-03, Codex) |
| #40 | [6600051884](https://github.com/ronarkim-max/creative-workstation/issues/40#issuecomment-6600051884) | CAP-01 사용자 정정(2026-11-03) 기록: 포착 기본 = 화면에서 물체 선택 → 실제 움직임 + 생성 규칙 함께 추출, 연결된 것은 보여 주고 사용자가 선택, 시간 구간 잡기는 우클릭 보조. 처음 |
| #40 | [6600093012](https://github.com/ronarkim-max/creative-workstation/issues/40#issuecomment-6600093012) | 인수인계 (2026-11-03 18:35 KST, Claude 세션 교대) |
| #40 | [6600387598](https://github.com/ronarkim-max/creative-workstation/issues/40#issuecomment-6600387598) | 개발 기록 (2026-11-03 18:5x KST) — 여러 방식 미리 보고 고르기 |
| #40 | [6605132575](https://github.com/ronarkim-max/creative-workstation/issues/40#issuecomment-6605132575) | 새 계획 추가(2026-11-03 사용자 요청): #45 — ① 결과/구조/나란히 탭마다 화면 위치·확대를 따로 기억(작품 내용은 하나로 연동) ② 구조 탭 세밀화는 아이디어 보관 후 나중에 기획 ③ 상단을 |
| #40 | [6605211703](https://github.com/ronarkim-max/creative-workstation/issues/40#issuecomment-6605211703) | 개발 기록 (2026-11-03 22:4x KST) — 외부 연결 앞당김 1단계: 꽂은 움직임 → TouchDesigner 실시간 |
| #40 | [6605838370](https://github.com/ronarkim-max/creative-workstation/issues/40#issuecomment-6605838370) | 실제 확인 (2026-11-03 23:02 KST) |
| #40 | [6606524188](https://github.com/ronarkim-max/creative-workstation/issues/40#issuecomment-6606524188) | 외부 연결 2단계 진행: TouchDesigner와 양방향으로 잇기 구현 완료(PR #43에 코멘트). 우리→TD는 기존대로, 이번엔 TD→우리 받기를 추가해 양방향이 되었습니다. 고리 방지·초당 제한 로직 |
| #40 | [6617347663](https://github.com/ronarkim-max/creative-workstation/issues/40#issuecomment-6617347663) | 사용자 승인 기록 (2026-11-04 07:4x KST) |
| #40 | [6628853925](https://github.com/ronarkim-max/creative-workstation/issues/40#issuecomment-6628853925) | 2026-11-04 추가 사용자 승인 — 기존 기술 조사·차용·변형·재발명 개발 철학 |
| #40 | [6628949718](https://github.com/ronarkim-max/creative-workstation/issues/40#issuecomment-6628949718) | 2026-11-04 사용자 추가 확정 — OPEN-CREATIVE / SIMPLE-INTERACTION |
| #40 | [6648186829](https://github.com/ronarkim-max/creative-workstation/issues/40#issuecomment-6648186829) | 2026-11-05 추가 사용자 지시 — **도미노식 연속 창작 기획**. 사용자는 “내가 다음이라고 하지 않아도 ... 멈추라 할 때까지”와 “도미노처럼 ... 본질에서 벗어나지 않게 평가하면서 ... 계 |
| #43 | [6600051506](https://github.com/ronarkim-max/creative-workstation/issues/43#issuecomment-6600051506) | 사용자 정정 반영 (커밋 1359c0d) |
| #43 | [6600387304](https://github.com/ronarkim-max/creative-workstation/issues/43#issuecomment-6600387304) | 개발 기록 (2026-11-03 18:5x KST) — 여러 방식 미리 보고 고르기 |
| #43 | [6605211354](https://github.com/ronarkim-max/creative-workstation/issues/43#issuecomment-6605211354) | 개발 기록 (2026-11-03 22:4x KST) — 외부 연결 앞당김 1단계: 꽂은 움직임 → TouchDesigner 실시간 |
| #43 | [6605838027](https://github.com/ronarkim-max/creative-workstation/issues/43#issuecomment-6605838027) | 실제 확인 (2026-11-03 23:02 KST) |
| #43 | [6606523692](https://github.com/ronarkim-max/creative-workstation/issues/43#issuecomment-6606523692) | TouchDesigner와 양방향으로 잇기 (2026-11-03) |
| #43 | [6607420685](https://github.com/ronarkim-max/creative-workstation/issues/43#issuecomment-6607420685) | 밤사이 자율 진행 1 — Blender 양방향 + VISUAL-01 1단계 (2026-11-04) |
| #43 | [6616760691](https://github.com/ronarkim-max/creative-workstation/issues/43#issuecomment-6616760691) | 밤사이 자율 진행 2 (2026-11-04) |
| #43 | [6618278251](https://github.com/ronarkim-max/creative-workstation/issues/43#issuecomment-6618278251) | 진행 (2026-11-04 오전, A안 승인 후) |
| #43 | [6628775478](https://github.com/ronarkim-max/creative-workstation/issues/43#issuecomment-6628775478) | 인계 체크포인트 — 2026-11-04 저녁 (Claude, `claude/loop-b`, PR #43) |
| #43 | [6629039954](https://github.com/ronarkim-max/creative-workstation/issues/43#issuecomment-6629039954) | 인계 체크포인트 추가 — 2026-11-04 20:00 (Claude, `claude/loop-b`, PR #43) · 개발 일시 멈춤 |
| #44 | [6599844837](https://github.com/ronarkim-max/creative-workstation/issues/44#issuecomment-6599844837) | 2026-11-03 후속 보완 — 누락 12장 원본 회수 및 원장 갱신 |
| #44 | [6600017311](https://github.com/ronarkim-max/creative-workstation/issues/44#issuecomment-6600017311) | 2026-11-03 누락 원본 12장 추가 완료 — 원격 검증 완료 |
| #44 | [6600378614](https://github.com/ronarkim-max/creative-workstation/issues/44#issuecomment-6600378614) | [USER_APPROVED · VISUAL-REDESIGN-01] UI의 **시각 디자인 전체 교체**, 레이아웃·기능 시스템 유지 (2026-11-03) |
| #44 | [6622826783](https://github.com/ronarkim-max/creative-workstation/issues/44#issuecomment-6622826783) | 후속 디자인 작업 인계: 사용자 요청에 따라 **정적 이미지 시안 반복을 중단하고 Claude Code가 실제 시제품에서 전면 비주얼 리디자인을 주도**하도록 실행 명세를 분리했습니다. [Issue #47] |
| #44 | [6623286500](https://github.com/ronarkim-max/creative-workstation/issues/44#issuecomment-6623286500) | 2026-11-04 디자인 자료 인계 정본을 추가했습니다: [마스터 결정·요구 정본](https://github.com/ronarkim-max/creative-workstation/blob/codex/ui- |
| #46 | [6623337318](https://github.com/ronarkim-max/creative-workstation/issues/46#issuecomment-6623337318) | 2026-11-04 — 전체 논의 GitHub 보존 완료 (설계 문서, 제품 구현과 별개) |
| #46 | [6628854923](https://github.com/ronarkim-max/creative-workstation/issues/46#issuecomment-6628854923) | 2026-11-04 사용자 승인 후속: AI 전문성 습득/Creative Invention System은 기존 엔지니어·연구자·아티스트의 프로그램, 알고리즘, 프로세스, 논문, 오픈소스 등을 적극 탐색하고  |
| #46 | [6648187429](https://github.com/ronarkim-max/creative-workstation/issues/46#issuecomment-6648187429) | 2026-11-05 추가 사용자 지시 — **도미노식 연속 창작 기획**. 사용자는 “내가 다음이라고 하지 않아도 ... 멈추라 할 때까지”와 “도미노처럼 ... 본질에서 벗어나지 않게 평가하면서 ... 계 |
| #47 | [6623286004](https://github.com/ronarkim-max/creative-workstation/issues/47#issuecomment-6623286004) | [2026-11-04] 누락 방지용 전면 디자인 정본 인계 완료 |
| #49 | [6628950394](https://github.com/ronarkim-max/creative-workstation/issues/49#issuecomment-6628950394) | 추가 사용자 확정: 열린 창작 가능성·단순 기본 조작 |
| #54 | [6672709109](https://github.com/ronarkim-max/creative-workstation/issues/54#issuecomment-6672709109) | 2026-11-06 사용자 요청 반영 — '상세 설계 전문'과 '요약본'을 별도 저장 |

## 9. 작업별 읽기·누락 상태 코드

FULL_READ=해당 ref/SHA에서 관련 전문 정독, REUSED_SAME_SHA=동일 내용 재활용, INDEXED_ONLY=목록만 검색, UNAVAILABLE=읽기 불가, SUPERSEDED=이후 사용자 정정으로 수정, REJECTED=과거 기각안, PROPOSED=미승인 제안, APPROVED=확정, CODE=코드만 존재, VERIFIED=실제 결과 검증. SOURCE_INDEXED를 REQUIREMENTS_ALL_MAPPED나 IMPLEMENTED로 부르지 않는다.

실제 작업은 매 PD/CW에서 이 인벤토리와 MASTER_SOURCE_CROSSWALK_20261107.md를 먼저 조회하고 관련된 Issue 본문/댓글·Draft PR FULL_DESIGN·Archive 관련 섹션·현재 코드까지 열어야 한다. 새 자료가 발견되거나 담당 작업이 없으면 REQUIREMENT-GAP으로 추가하고 본체 개발을 계속한다. 절대 사용자가 기각한 설계나 과거 초기 가정을 최신 승인으로 자동 격상하지 않는다.

## 10. Main에 없고 최신 실행·제품 브랜치에서만 발견된 25개 원문 — 반드시 병행 조사

> **추가 대조 근거:** `cw/p3-p7` @ `23d7a6929037` 및 main 경로 집합 비교. 25개가 별도 브랜치에 있고 main만 읽으면 전부 누락된다. 그중 사용자 결정/창작 UI 계약, 실제 코드 제한과 사용자의 최신 변경이 있다. 아래의 '담당'은 개발 착수 진입점이며 실제로 읽을 때 source_register에 FULL_READ/REUSED_SAME_SHA/INDEXED_ONLY을 구분한다.

| 브랜치 전용 문서의 정확한 경로 | 포함된 내용·담당 PD/CW |
|---|---|
| [`docs/working/BENCHMARK_WORKS_CW007.md`](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/BENCHMARK_WORKS_CW007.md) | PD-00/06 · CW-007/306/607: 실제 기준 작품의 MOCK vs REAL |
| [`docs/working/BORROWING_LEDGER.md`](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/BORROWING_LEDGER.md) | PD-08/11/14 · CW-307/705/903/905/1003: EDGE-VCV 및 기술 차용·라이선스 |
| [`docs/working/BUGFIX_PLAN_20261106.md`](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/BUGFIX_PLAN_20261106.md) | PD-13/14 · CW-103~109/1002: 사용자 Windows 실앱 버그·정정 |
| [`docs/working/CONCEPT_MAP.md`](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/CONCEPT_MAP.md) | PD-01/12 · CW-200/301/306/308: 개념의 단일 책임·그래프 중복 제거 |
| [`docs/working/DESIGN_SYSTEM_V1.md`](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/DESIGN_SYSTEM_V1.md) | PD-11 · CW-900~906: 사용자 E1 미학 정정 vs Claude E2/E3 제안 |
| [`docs/working/DEV_CHECKS.md`](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/DEV_CHECKS.md) | PD-14 · CW-004/005/009/1005: 검사/성능·승인 트리거 |
| [`docs/working/EVIDENCE_PACKET.md`](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/EVIDENCE_PACKET.md) | PD-14 · CW-009/1004: Claude→GPT 증거 인계 |
| [`docs/working/history/CURRENT_STATE_2026-10-31_to_2026-11-04.md`](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/history/CURRENT_STATE_2026-10-31_to_2026-11-04.md) | 전체 · 과거 Current State 아카이브(최신 상태 아님) |
| [`docs/working/history/TASKS_2026-10-31_to_2026-11-05.md`](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/history/TASKS_2026-10-31_to_2026-11-05.md) | 전체 · 과거 Task 아카이브(최신 상태 아님) |
| [`docs/working/LIBRARY_STORE_CW204.md`](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/LIBRARY_STORE_CW204.md) | PD-05/14 · CW-204/205/107: 원본 저장/이식 |
| [`docs/working/LIMITS.md`](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/LIMITS.md) | PD-07/12/14 · CW-208/309/408/800/1002: 임시 기술 상한·오류·확장 |
| [`docs/working/MORNING_20261104.md`](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/MORNING_20261104.md) | PD-13 · CW-102~106/110: 외부 실제 결과 전환 당시 이력 |
| [`docs/working/OPEN_ISSUES.md`](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/OPEN_ISSUES.md) | 전체 PD · 모든 CW 관련 승인/미해결 |
| [`docs/working/P3_UCR_SLICE_CW300.md`](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P3_UCR_SLICE_CW300.md) | PD-01/12 · CW-300~309: 실제 실행 제한 |
| [`docs/working/P4_TIME_LATENCY_CW400.md`](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P4_TIME_LATENCY_CW400.md) | PD-12 · CW-400~408: Fast/Shadow/시간·실측 제한 |
| [`docs/working/P5_CAPTURE_CLOSURE_CW500.md`](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P5_CAPTURE_CLOSURE_CW500.md) | PD-03~05 · CW-500~508: 포착/추출 진행·제약 |
| [`docs/working/P6_BRANCH_SKILL_CW600.md`](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P6_BRANCH_SKILL_CW600.md) | PD-05/09/10 · CW-600~607: 분기/스킬 제한 |
| [`docs/working/P7_AI_MAKING_CW700.md`](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P7_AI_MAKING_CW700.md) | PD-02/07 · CW-700~707: 실제 AI 미연결 제한 |
| [`docs/working/P8_OPEN_RULES_CW800.md`](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/P8_OPEN_RULES_CW800.md) | PD-07/08 · CW-800~806: 열린 생성법 검증 |
| [`docs/working/README.md`](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/README.md) | 전체 · 문서 정본/우선권 계약 |
| [`docs/working/REAL_APP_CHECKLIST.md`](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/REAL_APP_CHECKLIST.md) | PD-13/14 · CW-101~110/1002: 실제 Windows/TD/Blender/Max 증거 |
| [`docs/working/STATUS_REGISTRY.md`](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/STATUS_REGISTRY.md) | 전체 · 현재 구현 등급과 결정 이력 |
| [`docs/working/TRUST_BOUNDARY_CW207.md`](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/TRUST_BOUNDARY_CW207.md) | PD-13/14 · CW-207/1003: 외부 코드·네트워크 신뢰 |
| [`docs/working/UCR_DESIGN_01.md`](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/UCR_DESIGN_01.md) | PD-01/12 · CW-200/300~309: v3 작품 graph 계약 |
| [`docs/working/VISUAL01_A_DESIGN.md`](https://github.com/ronarkim-max/creative-workstation/blob/cw/p3-p7/docs/working/VISUAL01_A_DESIGN.md) | PD-03/13 · CW-104/110/500~507: 외부 실제 구조 기반 선택 |

**새로 발견한 최신 사용자 요구 (이전 큰 분류에 묻히면 누락될 위험):**

- **EDGE-VCV**: `BORROWING_LEDGER.md` §4b. 2026-11-07 사용자는 기존 연결선 끝을 잡아 입력 포트를 다시 꽂거나 빈 곳에 놓으면 제거하는 VCV Rack식 동작을 요청했다. 제안/이미 구현/미구현 (Ctrl-drag 복제·hover 강조·색깔) 상태를 구분하고 직접 편집·단일 Undo 계약을 보존한다.
- **E1 실사용 디자인 취향**: `DESIGN_SYSTEM_V1.md` §E1. Result는 어두운 스튜디오 장비+미니멀 중심, 깊은 편집은 실험실/해커, 매체별 의미 있는 색, Result 작품 위주, Structure 깊이 접근, 적절한 조작기 안의 실제 파형/상태. E2/E3 팔레트 값과 서체 숫자는 Claude 첫 제안이지 최종 사용자 승인 아님.
- **모든 리미트는 창작 자유의 영구적 상한이 아님**: `LIMITS.md` §원칙. API나 장치·안전 경계 때문에 생긴 임시 한도, 초과 시 정직한 경고/편집성·원본 보존/나중의 확장 재검토.
- **배포 고지의 실물 패키징**: `BORROWING_LEDGER.md` §1·3·4. LGPL/GPL/MIT 등 실제 종속 패키지 고지/Blender 브리지 법적 범위를 최종 릴리스에서 확인, 미확인 부분 완료 주장 금지.


## 11. 초기 개발/인프라 브랜치 추가 감사 — Main 밖의 기록 3개

이후 전체 브랜치 다시 대조한 결과 발견. **이 3개는 주요 작품·UI 설계 원문이 아니라 과거 자동개발·시험·속도/권한 문서**다. 구현 완료 증거가 될 수 있는 부분과 의미 없는 시험 파일을 구별한다.

| 원문과 정확한 브랜치 | 구분·담당 개발 |
|---|---|
| [`docs/research/runner-e2e-test.md`](https://github.com/ronarkim-max/creative-workstation/blob/claude/issue-3-20261031-144148/docs/research/runner-e2e-test.md) | 초기 자동개발 E2E 단일 줄 시험 기록; 창작 설계 원문 아님 — CW-009, PD-14 |
| [`docs/research/runner-check-only-e2e.md`](https://github.com/ronarkim-max/creative-workstation/blob/codex/one-shot-e2e-issue-11/docs/research/runner-check-only-e2e.md) | 제한형 runner check-only 스모크 시험 기록; 제품 동작 승인 아님 — CW-004, CW-009, PD-14 |
| [`tools/claude-runner/STREAMED_OPUS.md`](https://github.com/ronarkim-max/creative-workstation/blob/codex/streamed-opus/tools/claude-runner/STREAMED_OPUS.md) | 사용자 명시 속도·품질·구독/인증·토큰 보호, 자동 재시도/성공 보장 경계 — CW-004, CW-009, PD-14 |

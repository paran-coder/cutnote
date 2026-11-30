# 컷노트(Cutnote) · 제3자 소스와 라이선스 · v0.7.1

| 구성요소 | 포함 파일과 버전 | 라이선스와 공식 원본 |
|---|---|---|
| rea-video | 웹 배포본에는 엔진 소스를 포함하지 않습니다. PC 연결 도구가 고정 커밋 `538eb3a757db94826cb90c4297279e50c5dd0f83`의 엔진·스킬을 필요 시 다운로드·검증합니다. 원본 `LICENSE`, `NOTICE`는 공개 폴더와 연결 ZIP에 보존합니다. | Apache-2.0. [고정 원본 소스](https://github.com/JuneYaooo/rea-video/tree/538eb3a757db94826cb90c4297279e50c5dd0f83) |
| Mediabunny | `2026-11-19-mediabunny-v1.66.0.mjs`, v1.66.0 | MPL-2.0. [동봉 라이선스](2026-11-19-mediabunny-LICENSE.txt), [해당 버전의 수정 가능한 전체 소스](https://github.com/Vanilagy/mediabunny/tree/v1.66.0), [공식 배포 번들](https://cdn.jsdelivr.net/npm/mediabunny@1.66.0/dist/bundles/mediabunny.min.mjs) |
| Tesseract.js | `2026-11-19-tesseract-v6.0.1.mjs`와 `2026-11-19-tesseract-worker.js`, v6.0.1 | Apache-2.0 및 번들 의존성 고지. [동봉 라이선스](2026-11-19-ocr-assets/2026-11-19-tesseract-license.md), [공식 소스](https://github.com/naptha/tesseract.js/tree/v6.0.1), [ESM 배포본](https://cdn.jsdelivr.net/npm/tesseract.js@6.0.1/dist/tesseract.esm.min.js), [워커 배포본](https://cdn.jsdelivr.net/npm/tesseract.js@6.0.1/dist/worker.min.js) |
| Tesseract.js Core | `tesseract-core-lstm.wasm.js`와 `tesseract-core-simd-lstm.wasm.js`, v6.0.0 | Apache-2.0 및 정적 링크 의존성 라이선스. [동봉 라이선스](2026-11-19-ocr-assets/2026-11-19-tesseract-core-license.txt), [공식 소스](https://github.com/naptha/tesseract.js-core/tree/v6.0.0), [정적 링크 의존성 커밋](https://github.com/naptha/tesseract.js-core/tree/v6.0.0/third_party) |
| 한국어 OCR 모델 | `kor.traineddata.gz`, `@tesseract.js-data/kor@1.0.0`의 `4.0.0_best_int` | 학습 데이터 Apache-2.0. [학습 데이터 원본](https://github.com/naptha/tessdata/blob/gh-pages/4.0.0_best_int/kor.traineddata.gz), [공식 배포본](https://cdn.jsdelivr.net/npm/@tesseract.js-data/kor@1.0.0/4.0.0_best_int/kor.traineddata.gz) |

웹의 여섯 배포 파일은 2026-11-29에 버전이 고정된 배포본과 SHA-256이 일치했습니다. 코드와 모델의 내용은 그대로 사용하고, 호스트에서 제공할 파일 경로와 이름 일부를 지정했습니다. rea-video는 고정 원본의 107개 핀과 대조합니다. Windows CRLF 체크아웃과 GitHub LF 원본의 줄바꿈 차이는 텍스트 정규화하여 확인합니다. 원본 엔진 코드·패키지명·저작권은 컷노트 이름 변경으로 수정하지 않습니다.

Tesseract.js ESM·워커의 배포 고지는 각각 `tesseract.min.js.LICENSE.txt`와 `worker.min.js.LICENSE.txt`로 두 ZIP의 OCR 자산 폴더에 포함됩니다. 별도 파일로 번들 의존성 고지 전문과 학습 데이터 라이선스를 제공합니다. [번들 의존성 라이선스](2026-11-19-ocr-assets/2026-11-29-ocr-dependency-licenses-v0.5.0.txt)


## Cutnote UI adaptation · Unslop

Unslop by Damir Sokolovsky ([@heydamir](https://x.com/heydamir)), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Cutnote v0.7.3 adapts its spacing, typography, component and layout guidance while retaining Cutnote branding. Shared design tokens and report display styles include this attribution. Source: https://heydamir.design/unslop

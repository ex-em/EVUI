> ## Desc

- 태그는 &lt;ev-chart&gt;(이하 <차트>)으로 정의

```
<ev-chart
    v-model:selectedItem="선택된 데이터 정보"
    :data="차트데이터"
    :options="차트속성"
    :resize-timeout="debounce wait시간(단위: ms)"
/>
```

> ## Props

### 1. v-model:selectedItem

- option에서 [selectItem](#selectitem) 옵션을 사용할 경우 유효한 바인딩
- 현재 선택된 Item에 대한 정보 (seriesID, dataIndex)

#### Example

```
const selectedItem = ref({
    seriesID: 'series1', // Series ID (key)
    dataIndex: 0, // 몇번째 데이터인지
});
```

### 2. v-model:selectedLabel

- option에서 [selectLabel](#selectlabel) 옵션을 사용할 경우 유효한 바인딩
- 현재 선택된 Label의 인덱스 대한 정보 (dataIndex)
- 차트 클릭이 아니라 특정 위치의 label 을 선택하고 싶은 경우 바인딩 하고, dataIndex 배열의 값으로 차트를 컨트롤 한다.

#### Example

```
const selectedLabel = ref({
    dataIndex: [0], // option 에 설정한 limit 갯수 까지 선택 가능.
});
```

### 3. v-model:legend-data

- option에서 [legend](#legend)의 `external`이 `true`일 때 유효한 바인딩
- 차트 내부에 범례를 그리지 않고, 바인딩한 배열로 외부에서 범례를 렌더링할 때 사용
- 차트가 갱신될 때마다 `{ sId, name, color, type, show }` 형태의 범례 아이템 배열로 갱신됨
- 외부 범례에서 클릭/호버 시 ref로 노출되는 `toggleSeries(sId)`, `highlightSeries(sId)`, `unhighlightSeries()` 메서드 사용

#### Example

```
const legendItems = ref([]);
// legendItems[i]: { sId: string, name: string, color: string, type: string, show: boolean }
<ev-chart
  ref="chartRef"
  v-model:legend-data="legendItems"
  :options="{ legend: { show: true, external: true } }"
  ...
/>
```

### 4. data

| 이름   | 타입   | 디폴트 | 설명                                              | 종류 |
| ------ | ------ | ------ | ------------------------------------------------- | ---- |
| series | Object | {}     | 특정 데이터에 대한 시리즈 옵션                    |      |
| data   | Object | {}     | 차트에 표시할 시리즈 별 데이터                    |      |
| groups | Array  | []     | Stack, Overlapping 차트를 위한 시리즈 그룹을 지정 |      |
| labels | Array  | []     | 축의 각 눈금에 해당하는 명칭                      |      |

#### series

| 이름      | 타입                                  | 디폴트               | 설명                                                                                        | 종류(예시)                      |
| --------- | ------------------------------------- | -------------------- | ------------------------------------------------------------------------------------------- | ------------------------------- |
| show      | Boolean                               | true                 | 시리즈 표시 여부                                                                            | true / false                    |
| name      | String                                | series-\${index}     | 특정 데이터에 대한 시리즈 옵션                                                              |                                 |
| type      | String                                | (options.type)       | 시리즈별 차트 타입 오버라이드(콤보 차트용). 미지정 시 options.type을 따름                   | 'bar', 'line', 'scatter'        |
| color     | Hex, RGB, RGBA Code(String) or Object | COLOR[index]         | 특정 색상을 지정하지 않으면 사전에 정의된 25개 색상('#2b99f0' ~ '#df6264)을 순차적으로 적용 |                                 |
| showValue | Object                                | ([상세](#showvalue)) | 막대 위에 값 표시 여부 및 속성                                                              |                                 |
| showLegend | Boolean                              | true                 | legend 표시 여부                                                                            | true / false                    |
| xAxisIndex | Number                               | 0                    | 다중 X축 사용 시 이 시리즈가 참조할 축의 인덱스                                             |                                 |
| yAxisIndex | Number                               | 0                    | 다중 Y축 사용 시 이 시리즈가 참조할 축의 인덱스                                             |                                 |

#### color Example

```
const chartData = {
    series: {
      series1: { name: 'series#1' }, // 기본 색상으로 자동 할당
      series2: { name: 'series#2', color: '#FF00FF' }, // 특정 색상 지정 (hex)
      series3: { name: 'series#2', color: 'rgba(255, 165, 0, 1)' }, // 특정 색상 지정 (rgb)
      series4: { name: 'series#3', color: [[0, 'rgba(255, 165, 0, 0.4)'], [1, '#A6C1EE']] }, // 특정 색상으로 그라데이션
      series5: { name: 'series#3', color: [[], [1, 'rgba(255, 165, 0, 1)']] }, // 투명하게 시작하여 특정 색상으로 그라데이션
    },
    ... 생략
}
```

#### showValue

| 이름         | 타입                        | 디폴트    | 설명                                                     | 종류(예시)                      |
| ------------ | --------------------------- | --------- | -------------------------------------------------------- | ------------------------------- |
| use          | Boolean                     | false     | data label 표시 여부                                     | true /false                     |
| textColor    | Hex, RGB, RGBA Code(String) | '#000000' | 글자 색상                                                |                                 |
| fontSize     | Number                      | 12        | 글자 크기                                                |                                 |
| align        | String                      | 'end'     | 텍스트 위치 (막대 시작, 막대 중간, 막대 끝, 막대 바깥쪽) | 'start', 'center', 'end', 'out' |
| formatter    | function                    | null      | 데이터가 표시되기 전에 데이터의 형식을 지정하는 데 사용  | (value) => value + '%'          |
| decimalPoint | Number \| null              | null      | 소수점 자릿수. null이면 자릿수를 고정하지 않음           |                                 |

- Stack Bar Chart의 경우 'out' 은 지원하지 않습니다.
- 막대 영역이 좁을 경우 값이 표시되지 않을 수 있습니다.
- formatter는 `(value: string, {label, index}: {label: string; index: number}) => string; 시그니처를 갖습니다. (index는 label의 인덱스)

#### data example

```
const chartData = {
    series: {
        { name: 'series1' },
        { name: 'series2' },
        { name: 'series2' },
    },
    data: {
        'series1' : [1, 2, 3, 4],
        'series2' : [5, 2, 0, 8],
        'series3' : [{ value: 9, color: '#FF0000', textColor: '#FFFF00' }, 2, 8, 2], // 특정 값에 별도의 색상 지정 가능
    },
    labels: ['a', 'b', c', 'd'],
}
```

### 5. options

| 이름         | 타입                      | 디폴트                                    | 설명                                                                                                                                                                                   | 종류(예시)                      |
| ------------ | ------------------------- | ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| type         | String                    | ''                                        | series 별로 type값을 지정하지 않을 경우 일괄 적용될 차트의 타입                                                                                                                        | 'bar', 'pie', 'line', 'scatter' |
| width        | String / Number           | '100%'                                    | 차트의 너비                                                                                                                                                                            | '100%', '150px', 150            |
| height       | String / Number           | '100%'                                    | 차트의 높이                                                                                                                                                                            | '100%', '150px', 150            |
| thickness    | Number \| `'${number}px'` | 1                                         | 차트 막대의 너비, 최대치를 넘지 않음                                                                                                                                                   | 0.1 ~ 1 \| '10px'               |
| unSelectedOpacity | Number               | 0.3                                       | 차트 하이라이트 시 비선택 항목 opacity                           | 0 ~ 1 \|
| cPadRatio    | Number                    | 0                                         | 카테고리(각 라벨간)내부 padding 영역의 비율                                                                                                                                            | 0 ~ 0.99 (1 미만)               |
| borderRadius | Number                    | 0                                         | 막대 가장자리 부분의 border-radius 값.                                                                                                                                                 | 0 ~                             |
| horizontal   | Boolean                   | false                                     | 차트 막대의 방향 - 수평 전환 여부                                                                                                                                                      | true, false                     |
| overlapping  | Object                    | ([상세](#overlapping))                    | Overlapping Bar 차트 표시를 위한 속성<br/>data 속성의 groups 값을 같이 지정하여야 정상 표현됩니다.                                                                                     |                                 |
| axesX        | Object                    | 없음                                      | X축에 대한 속성                                                                                                                                                                        | [상세](#axesx-axesy)            |
| axesY        | Object                    | 없음                                      | Y축에 대한 속성                                                                                                                                                                        | [상세](#axesx-axesy)            |
| title        | Object                    | ([상세](#title))                          | 차트 상단에 위치할 차트 제목 표시 여부 및 속성                                                                                                                                         |                                 |
| legend       | Object                    | ([상세](#legend))                         | 차트의 범례 표시 여부 및 속성                                                                                                                                                          |                                 |
| annotations | Array | ([상세](#annotation)) | 차트 위에 표시할 어노테이션/뱃지 목록 | |
| tooltip      | Object                    | ([상세](#tooltip))                        | 차트에 마우스를 올릴 경우 툴팁 표시 여부 및 속성                                                                                                                                       |                                 |
| indicator    | Object                    | ([상세](#indicator))                      | 지표선                                                                                                                                                                                 |                                 |
| maxTip       | Object                    | ([상세](#maxtip))                         | 최대값에 tip 표시(값 표시) 여부 및 속성                                                                                                                                                |                                 |
| plot         | Object                    | ([상세](#plot))                           | plotLines/plotBands(임계선·밴드)의 표시 z-order 전역 설정                                                                                                                              |                                 |
| displayOverflow | Boolean                | false                                     | 값 축(세로 모드=Y, 가로 모드=X)의 range로 제한한 범위를 초과한 막대를 경계까지 표시할지 여부. false면 range 밖 데이터는 숨겨집니다.                                                     | true, false                     |
| selectItem   | Object                    | ([상세](#selectitem))                     | 차트 아이템 선택 기능 활성화 여부 및 속성                                                                                                                                              |                                 |
| selectLabel  | Object                    | ([상세](#selectlabel))                    | 차트 라벨 선택 기능 활성화 여부 및 속성                                                                                                                                                |                                 |
| dragSelection | Object                   | ([상세](#dragselection))                  | 드래그로 영역을 선택하는 기능 활성화 여부 및 속성. 수직 막대에서만 동작하며 `horizontal: true`면 드래그가 시작되지 않습니다.                                                            |                                 |
| padding      | Object                    | { top: 20, right: 2, left: 2, bottom: 4 } | 차트 내부 padding 값                                                                                                                                                                   |                                 |
| syncHover    | boolean                   | true                                      | options.syncHover가 true인 EvChartGroup으로 감싼경우, 해당 차트에서는 그룹으로 묶긴 차트들 사이의 syncHover선을 그리고싶지 않을 때 사용하는 속성 (time관련된 축을 가질때만 적용됩니다) |                                 |
| seriesReverse | Boolean                  | false                                     | 시리즈 그리기 순서를 반전할지 여부                                                                                                                                                     | true, false                     |
| workerRender | Boolean                    | false                                     | 웹 워커 기반 렌더링을 사용하는 성능 opt-in 옵션                                                                                                                                        | true, false                     |
| shallowDataWatch | Boolean                | false                                     | data prop의 deep watch를 끄는 성능 최적화 opt-in. true이면 data의 top-level 참조가 바뀔 때만 차트가 갱신되며(in-place 변경은 감지되지 않음), 차트 생성(mount) 시점에 1회만 평가됨      | true, false                     |
| shallowOptionsWatch | Boolean             | false                                     | options prop의 deep watch를 끄는 성능 최적화 opt-in. true이면 options의 top-level 참조가 바뀔 때만 차트가 갱신되며(in-place 변경은 감지되지 않음), 차트 생성(mount) 시점에 1회만 평가됨. shallowDataWatch와 동일한 계약 | true, false    |
| eventBehavior | Object                    | ([상세](#eventbehavior))                  | 이벤트별 동작 설정 | | 

#### axesX axesY

##### type 공통

| 이름           | 타입                                        | 디폴트                    | 설명                                                                                               | 종류(예시)                                                                               |
| -------------- | ------------------------------------------- | ------------------------- | -------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| type           | String                                      |                           | 축의 유형                                                                                          | [linear](#linear-type), [time](#time-type), [log](#logarithmic-type), [step](#step-type) |
| position       | String                                      | X: 'bottom', Y: 'left'    | 축의 표시 위치 (다중 축 사용 시 축별 지정)                                                         | X: 'bottom' / 'top', Y: 'left' / 'right'                                                 |
| showAxis       | Boolean                                     | true                      | 축 표시 여부                                                                                       | true / false                                                                             |
| startToZero    | Boolean                                     | false                     | 축의 시작을 0 부터 시작할지의 여부                                                                 | true / false                                                                             |
| autoScaleRatio | Number                                      | null                      | Axis의 Max Buffer를 위한 속성                                                                      | 0.1 ~ 0.9                                                                                |
| showGrid       | Boolean                                     | true                      | 차트 내부 그리드 표시 여부                                                                         | true / false                                                                             |
| axisLineWidth  | Number                                      | 1                         | 축의 선 굵기                                                                                       | 1 ~                                                                                      |
| axisLineColor  | String                                      | '#C9CFDC'                 | 축의 색상                                                                                          |                                                                                          |
| gridLineColor  | String                                      | '#C9CFDC'                 | 그리드의 색상                                                                                      |                                                                                          |
| min            | Number                                      | null                      | 축 최소값 고정                                                                                     |                                                                                          |
| max            | Number                                      | null                      | 축 최대값 고정                                                                                     |                                                                                          |
| range          | Array \| (minValue, maxValue) => [min, max] | null                      | 축에 표시할 값의 min, max (autoScaleRatio = null, startToZero = false 이여야 정상 표현됩니다)      | [0, 100]                                                                                 |
| interval       | String \| Number                            | null                      | 축에 표시되는 값의 간격 (축의 타입에 따라 달라짐. time 타입은 문자열 단위, linear/step 타입은 숫자 간격) |
| labelStyle     | Object                                      | ([상세](#labelstyle))      | 라벨의 폰트 스타일을 설정                                                                          |                                                                                          |
| firstLabelFontStyle | Object                                  | null                      | 첫 번째 라벨의 폰트 스타일을 설정                                                                  |                                                                                          |
| lastLabelFontStyle | Object                                   | null                      | 마지막 라벨의 폰트 스타일을 설정                                                                   |                                                                                          |
| plotLines      | Array                                       | ([상세](#plotline))        | plot line(임계선 표시 용도) 설정                                                                   |                                                                                          |
| plotBands      | Array                                       | ([상세](#plotband))        | plot band(임계영역 표시 용도) 설정                                                                 |                                                                                          |
| formatter      | function                                    | null                      | 데이터가 표시되기 전에 데이터의 형식을 지정하는 데 사용                                            | (value, { prev, isDefaultMaxSameAsMin }) => value + '%'                                  |
| title          | Object                                      | ([상세](#title))          | 라벨의 폰트 스타일을 설정                                                                          |                                                                                          |
| scrollbar      | Object                                      | ([상세](#axes-scrollbar)) | 차트 축 스크롤 설정(range 옵션 설정되어 있어야 정상 동작합니다.)                                   |                                                                                          |
| showAxisTick   | Boolean   | true    | 보조 눈금 표시 여부                                     |                                                         |
| fixedSteps  | Boolean  | false    | range와 interval로 설정한 값을 그대로 사용하여 step을 고정. 자동 스케일 조정을 비활성화하며, 원하는 간격으로 축을 표시할 때 사용  | |
| scaleChange | Boolean  | false    | scale 변경을 감지하여 emit 발생시킬때 사용, true일때 scale이 변경되면 axes-scale-change 이벤트가 발생된다. | | 
| showLastLabel | Boolean | false | 축의 마지막 라벨을 항상 표시할지 여부 | true / false |
| showIndicator | Boolean | false | 마우스 위치의 축 인디케이터 표시 여부 | true / false |

##### axesX

| 이름 | 타입    | 디폴트 | 설명                                                                                                          | 종류(예시) |
| ---- | ------- | ------ | ------------------------------------------------------------------------------------------------------------- | ---------- |
| flow | boolean | false  | 시간에 따라 x축 label이 움직일지의 여부, time type에서만 사용하길 권장.<br>categoryMode일 때는 작동하지 않음. |            |

##### linear type

- interval (Axis Label 표기를 위한 interval)
  - 미지정 시 Chart 내부에서 해당 Axis 데이터의 max/min value를 기반으로 interval을 구함
- Linear Type의 Axis Label은 각 숫자 단위에 맞춰 'K', 'M', 'G'로 숫자를 변환하여 보여줌
  - 예를 들어, Label에 필요한 값이 1,500일 경우 '1.5K'로 표기
- decimalPoint (default: 'auto')
  - Number / 'auto'
  - 소수점 자릿수 표시 (default: 0)
  - 'auto' 일 경우, 축의 min~max 값을 보고 적절한 자릿수 산출
- range
  - 축의 min 값, max 값을 array로 넘겨줌 ([0, 100])

##### time type

- interval (Axis Label 표기를 위한 interval)
  - 'millisecond', 'second', 'minute', 'hour', 'day', 'week' ,'month', 'quarter', 'year'
- timeFormat (default: 'mm:ss')
  - dayjs의 timeFormat 이용 [참고URL](https://day.js.org/docs/en/parse/string-format/)
- categoryMode
  - 축에 표시할 시간 값을 `data`옵션의 `labels`속 값들로 표시할지의 여부
- range
  - 축의 min 값, max 값을 array로 넘겨줌 ([0, 100])
- flow
  - 시간에 따라 x축 label이 움직일지의 여부
  - categoryMode일 때는 작동하지 않음.

##### Logarithmic type (Deprecated)

- logarithmic Type Axis는 Axis의 min max를 로그로 계산하여 자동으로 추가 buffer값을 제공
- Linear Type의 Axis Label은 각 숫자 단위에 맞춰 'K', 'M', 'G'로 숫자를 변환하여 보여줌
  - 예를 들어, Label에 필요한 값이 1,500일 경우 '1.5K'로 표
- range

  - 축의 min 값, max 값을 array로 넘겨줌 ([0, 100])

##### step type

- timeMode
  - Step Axis를 Time 기반으로 변경, default: false
- timeFormat
  - dayjs의 timeFormat 이용 [참고URL](https://day.js.org/docs/en/parse/string-format/)
- range
  - 축의 label의 minIndex, maxIndex 값을 array로 넘겨줌 ([0, 5])

##### overlapping

| 이름 | 타입    | 디폴트 | 설명                  | 종류(예시)   |
| ---- | ------- | ------ | --------------------- | ------------ |
| use  | Boolean | false  | overlapping 사용 여부 | true / false |

##### labelStyle

| 이름       | 타입                        | 디폴트    | 설명                                                                       | 종류(예시)                             |
| ---------- | --------------------------- | --------- | -------------------------------------------------------------------------- | -------------------------------------- |
| show       | Boolean                     | true      | label 표시 여부                                                            | true / false                           |
| fontSize   | Number                      | 12        | 글자 크기                                                                  |                                        |
| color      | Hex, RGB, RGBA Code(String) | '#25262E' | 글자 색상                                                                  |                                        |
| fontFamily | String                      | 'Roboto'  | 폰트                                                                       |                                        |
| fontWeight | Number                      | 400       | 라벨 폰트 굵기                                                             |                                        |
| alignToGridLine | Boolean                | false     | 라벨을 그리드 라인 위치에 정렬할지 여부                                    | true / false                           |
| fitWidth   | Boolean                     | false     | Label Text Ellipsis 처리                                                   |                                        |
| maxWidth   | Number                      | undefined | fitWidth이 true일 때, maxWidth까지 영역을 확장하고 그 이후로 Ellipsis 처리 |                                        |
| fitDir     | String                      | 'right'   | Ellipsis 방향                                                              | ( right => 'aaa...', left => '...aaa') |
| padding    | Number                      | 0         | (X축, linear, time타입에만 해당) label의 좌우 여백                         | 0                                      |
| fixWidth   | Number                      | undefined | 라벨 넓이를 강제로 고정합니다. (해당 사이즈보다 커질시 Ellipsis처리)               |                                             |

##### title

| 이름       | 타입                        | 디폴트    | 설명                           | 종류(예시)                |
| ---------- | --------------------------- | --------- | ------------------------------ | ------------------------- |
| use        | Boolean                     | false     | Chart 축(Axis) Title 표시 여부 | true / false              |
| text       | String                      | null      | Title 로 표시될 text           |                           |
| fontSize   | Number                      | 12        | 글자 크기                      |                           |
| fontWeight | Number                      | 400       | 글자 굵기                      | 100, 200, 300, ... 900    |
| fontFamily | String                      | 'Roboto'  | 폰트                           |                           |
| fontStyle  | String                      | 'normal'  | 폰트 스타일                    | 'normal', 'italic'        |
| textAlign  | String                      | 'right'   | 텍스트 정렬                    | 'right', 'left', 'center' |
| color      | Hex, RGB, RGBA Code(String) | '#808080' | 글자 색상                      |                           |

##### plotLine

| 이름      | 타입                               | 디폴트    | 설명                           | 종류(예시)                                                           |
| --------- | ---------------------------------- | --------- | ------------------------------ | -------------------------------------------------------------------- |
| value     | Number(value), Date, Number(Index) | null      | 선을 표시할 위치에 해당하는 값 | 3000, <br> new Date(), <br> 1 (축의 타입이 'step'인 경우 1번째 요소) |
| color     | Hex, RGB, RGBA Code(String)        | '#FF0000' | 선 색상                        |                                                                      |
| segments  | Array                              | null      | dash 간격                      | [6, 2]                                                               |
| lineWidth | Number                             | 1         | 선 굵기                        |                                                                      |
| label     | Object                             | null      | 표시할 label의 스타일을 정의   | ([상세](#plotlabel))                                                 |

> `value`가 `0`이어도 선·라벨이 표시됩니다.

##### plotBand

| 이름   | 타입                               | 디폴트    | 설명                                  | 종류(예시)                                                           |
| ------ | ---------------------------------- | --------- | ------------------------------------- | -------------------------------------------------------------------- |
| from   | Number(value), Date, Number(Index) | null      | 박스를 표시할 시작 위치에 해당하는 값 | 3000, <br> new Date(), <br> 1 (축의 타입이 'step'인 경우 1번째 요소) |
| to     | Number(value), Date, Number(Index) | null      | 박스를 표시할 종료 위치에 해당하는 값 | 3000, <br> new Date(), <br> 1 (축의 타입이 'step'인 경우 1번째 요소) |
| color  | Hex, RGB, RGBA Code(String)        | '#FAE59D' | 박스(면) 배경 색상. `rgba(...)`로 투명도 지정 |                                                              |
| border | Object \| null                     | null      | 밴드 start/end 모서리 stroke          | ([상세](#plotbandborder))                                            |
| label  | Object                             | null      | 표시할 label의 스타일을 정의          | ([상세](#plotlabel))                                                 |

> - `from`/`to`가 `0`이어도 표시됩니다.
> - `label.showValue: true`이면 `from`·`to` 양 끝에 각각 값 라벨이 자동 바깥배치로 표시됩니다.
> - 값 라벨이 plot 영역 밖으로 나가면(예: `from`이 축 최솟값과 같아 하단 라벨이 x축 라벨을 가림) 자동으로 선의 안쪽(반대편)으로 뒤집혀 표시됩니다. plotLine 라벨도 같습니다. 단, 뒤집은 라벨이 같은 축의 다른 plot 라벨(다른 plotLine·plotBand)과 겹치면 뒤집지 않습니다.
> - 밴드가 좁아 두 값 라벨을 plot 영역 안에 서로 겹치지 않게 둘 수 없으면(안쪽으로 뒤집은 라벨이 같은 밴드의 반대편 경계 라벨과 겹침. 예: 축 0~100에서 `from: 0, to: 5`), 두 라벨 대신 `"{text} {작은 값}~{큰 값}"` 라벨 하나를 큰 값 경계 자리(Y축은 위쪽 경계의 위, X축은 오른쪽 경계의 오른쪽)에 표시합니다. 그 자리가 plot 영역 밖이면 위 규칙대로 안쪽으로 뒤집히고, 그래도 밖이면 작은 값 경계 자리에 둡니다. 합친 라벨이 어디에도 들어가지 않으면(plot 이 라벨보다 좁음) 합치지 않고 두 라벨로 둡니다. 각 값에는 `valueFormatter`(없으면 축 formatter)를 따로 적용하며(포맷한 두 값이 같으면 하나만 표시), value-only 구간(`responsive.valueOnlyBelow`)에서는 `"{작은 값}~{큰 값}"`만 표시합니다. 밴드가 넓어 두 라벨이 영역 안에 따로 놓이면 두 라벨 그대로입니다.
> - `label.hideClampedValue: true`이면 `from`/`to`가 축 범위 밖이라 축 끝으로 잘린 경계의 값 라벨을 표시하지 않습니다(밴드 채우기·테두리·반대쪽 라벨은 그대로). 기본값 `false`는 잘린 값(축 끝 값)을 표시합니다. 한쪽 값 라벨이 숨겨지면 라벨이 하나뿐이므로 위의 라벨 합치기는 적용되지 않습니다.

###### plotBandBorder

| 이름     | 타입                        | 디폴트 | 설명             | 종류(예시) |
| -------- | --------------------------- | ------ | ---------------- | ---------- |
| color    | Hex, RGB, RGBA Code(String) | -      | 모서리 선 색상   |            |
| width    | Number                      | -      | 모서리 선 굵기   |            |
| segments | Array\<number>              | -      | dash 간격(점선)  | [2, 2]     |

##### plotLabel

| 이름            | 타입                        | 디폴트    | 설명                                                               | 종류(예시)                            |
| --------------- | --------------------------- | --------- | ------------------------------------------------------------------ | ------------------------------------- |
| show            | Boolean                     | false     | label 표시 여부                                                    | true / false                          |
| text            | String \| null              | null      | 라벨 텍스트(=alias). `showValue: false`면 이 값을 그대로 표시       |                                       |
| showValue       | Boolean                     | false     | `true` → `"{text} {value}"` 합성(value는 해당 축 formatter 적용)   | true / false                          |
| hideClampedValue | Boolean                     | false     | (plotBand 전용) `showValue: true`일 때 축 범위 밖이라 축 끝으로 잘린 `from`/`to` 경계의 값 라벨을 숨김 | true / false |
| fontSize        | Number                      | 12        | 폰트 크기                                                          |                                       |
| fontColor       | Hex, RGB, RGBA Code(String) | '#FF0000' | 폰트 색상                                                          |                                       |
| fillColor       | Hex, RGB, RGBA Code(String) | '#FFFFFF' | 박스 배경 색상. `rgba(...)`로 투명도 지정 가능                      |                                       |
| lineColor       | Hex, RGB, RGBA Code(String) | '#FF0000' | 박스 테두리 선 색상                                                |                                       |
| lineWidth       | Number                      | 0         | 테두리 선 굵기                                                     | 1 ~                                   |
| fontWeight      | Number                      | 400       | 폰트 굵기                                                          |                                       |
| fontFamily      | String                      | 'Roboto'  | 폰트 스타일                                                        |                                       |
| position        | String                      | 'outside' | (Y축) 가로 배치. plot 밖 우측 / 안쪽 좌·우                         | 'outside', 'innerStart', 'innerEnd'   |
| textAlign       | String                      | 'center'  | 수평 정렬                                                          | 'left', 'center', 'right'             |
| verticalAlign   | String                      | 'middle'  | 수직 정렬                                                          | 'top', 'middle', 'bottom'             |
| borderRadius    | Number                      | 0         | 라벨 박스 모서리 반경(px)                                          |                                       |
| gap             | Number \| null              | null      | 임계선/임계영역과 라벨 박스 사이 간격(px). `null`이면 자동(fontSize 기준)          |                                       |
| padding         | Number \| Object            | null      | 박스 안쪽 여백. 숫자 또는 `{ top, right, bottom, left }`. `null`이면 `fontSize/4` | 6, <br> { top: 4, bottom: 2 } |
| pointer         | Object                      | ([상세](#pointer)) | 말풍선 꼬리                                              |                                       |
| responsive      | Object                      | ([상세](#responsive)) | plot 너비 기준 단계 축약                              |                                       |
| showTextOnHover | Object                      | ([상세](#showtextonhover)) | value-only 상태에서 hover 시 text tooltip       |                                       |
| textOverflow    | String                      | 'none'    | 라벨을 넣을 수 있는 여백 혹은 maxWidth 값을 넘었을 경우의 처리방안 | 'none', 'ellipsis'                    |
| maxWidth        | Number                      | null      | 라벨의 최대 너비                                                   |                                       |

> - 배경 opacity는 별도 옵션 없이 `fillColor`에 `rgba(...)`를 주면 적용됩니다.
> - X축(세로선/세로밴드) 라벨은 `position`·`verticalAlign`을 무시하고 **항상 plot 상단(top) 고정**, `textAlign`으로만 정렬됩니다.

###### pointer

| 이름  | 타입                                | 디폴트 | 설명                                          | 종류(예시) |
| ----- | ----------------------------------- | ------ | --------------------------------------------- | ---------- |
| show  | Boolean                             | false  | 말풍선 꼬리 표시 여부(방향은 배치 기준 자동)  | true / false |
| color | Hex, RGB, RGBA Code(String) \| null | null   | 꼬리 색상. `null`이면 박스 배경색(`fillColor`) |            |

###### responsive

plot 너비(넓음→좁음) 기준 단계 축약. 둘 다 `null`이면 항상 풀(text+value) 표시.

| 이름           | 타입           | 디폴트 | 설명                                             | 종류(예시) |
| -------------- | -------------- | ------ | ------------------------------------------------ | ---------- |
| valueOnlyBelow | Number \| null | null   | plot 너비 < 이 값 → **value만** 표시             | 400        |
| hideBelow      | Number \| null | null   | plot 너비 < 이 값 → **라벨 미노출**(본체는 유지) | 200        |

| 구간                                  | 표시         |
| ------------------------------------- | ------------ |
| 너비 ≥ `valueOnlyBelow`               | text + value |
| `hideBelow` ≤ 너비 < `valueOnlyBelow` | value 만     |
| 너비 < `hideBelow`                    | 라벨 미노출  |

###### showTextOnHover

value-only 상태에서 alias(text)가 가려지므로 hover로 보완(데스크탑 전용). 좁은 plotBand에서 하나로 합쳐진 라벨은 `"{text} {작은 값}~{큰 값}"` 전체를 표시합니다.

| 이름            | 타입    | 디폴트                                 | 설명          | 종류(예시) |
| --------------- | ------- | -------------------------------------- | ------------- | ---------- |
| use             | Boolean | false                                  | 활성 여부     | true / false |
| backgroundColor | String  | '#4C4C4C'                              | 배경 색상     |            |
| fontColor       | String  | '#FFFFFF'                              | 폰트 색상     |            |
| borderColor     | String \| null | null                            | 테두리 색상. `null`이면 `backgroundColor`와 동일 → 테두리 미표시 | |
| borderRadius    | Number  | 4                                      | 모서리 반경   |            |
| fontSize        | Number  | 12                                     | 폰트 크기     |            |
| fontWeight      | Number  | 400                                    | 폰트 굵기     |            |
| fontFamily      | String  | 'Roboto'                               | 폰트 패밀리   |            |
| useShadow       | Boolean | false                                  | 그림자 사용   | true / false |
| shadowOpacity   | Number  | 0.25                                   | 그림자 투명도 |            |
| padding         | Object  | { top: 4, right: 8, bottom: 4, left: 8 } | 안쪽 여백   |            |

##### axes scrollbar

| 이름          | 타입                        | 디폴트    | 설명                        | 종류(예시)                                    |
| ------------- | --------------------------- | --------- | --------------------------- | --------------------------------------------- |
| use           | Boolean                     | false     | 스크롤 사용 여부            | true / false                                  |
| width         | Number                      | 14        | 스크롤 넓이 (y축일 때 적용) |                                               |
| height        | Number                      | 14        | 스크롤 높이 (x축일 때 적용) |                                               |
| background    | Hex, RGB, RGBA Code(String) | '#F2F2F2' | 스크롤 track 배경 색상      |                                               |
| showButton    | Boolean                     | true      | 스크롤 버튼 표시 여부       | true / false                                  |
| thumbStyle    | Object                      |           | 스크롤 thumb 스타일 설정    | { <br> background: '#929292', radius: 0 <br>} |
| resetPosition | Boolean                     | false     | 스크롤 초기화 여부          | true / false                                  |

#### title

| 이름             | 타입                        | 디폴트   | 설명               | 종류(예시)  |
| ---------------- | --------------------------- | -------- | ------------------ | ----------- |
| show             | Boolean                     | false    | 타이틀 표시 여부   | true /false |
| height           | Number                      | 40       | 타이틀 영역이 높이 |             |
| text             | String                      | ''       | 타이틀             |             |
| style            | Object                      |          | 타이틀 폰트 스타일 |             |
| style.fontSize   | Number                      | 15       | 글자 크기          |             |
| style.color      | Hex, RGB, RGBA Code(String) | '#000'   | 글자 색상          |             |
| style.fontFamily | String                      | 'Roboto' | 글자체             |             |

#### legend

| 이름          | 타입                        | 디폴트                                   | 설명                                                  | 종류(예시)                       |
| ------------- | --------------------------- | ---------------------------------------- | ----------------------------------------------------- | -------------------------------- |
| show          | Boolean                     | true                                     | Legend 표시 여부                                      | true /false                      |
| position      | String                      | 'right'                                  | Legend 위치                                           | 'top', 'right', 'bottom', 'left' |
| color         | Hex, RGB, RGBA Code(String) | '#353740'                                | 폰트 색상                                             |                                  |
| inactive      | Hex, RGB, RGBA Code(String) | '#aaa'                                   | 비활성화 상태의 폰트 색상                             |                                  |
| width         | Number                      | 140                                      | Legend의 넓이 _('left', 'right'의 경우 조절)_         |                                  |
| height        | Number                      | 24                                       | Legend의 높이 _('top', 'bottom'의 경우 조절)_         |                                  |
| padding       | Object                      | { top: 0, right: 0, left: 0, bottom: 0 } | Legend 내부 padding 값                                |                                  |
| allowResize   | Boolean                     | false                                    | Legend 영역 리사이즈 가능 여부                        |                                  |
| table         | Object                      | ([상세](#legendtable))                   | Table 타입 Legend (값 표시 포함). bar, line, pie 전용 |                                  |
| stopClickEvt  | Boolean                     | false                                    | Legend 표시 여부                                      | true /false                      |
| virtualScroll | Boolean                     | false                                    | Legend에 가상 스크롤 적용 여부                        | true /false                      |
| clickMode     | 'active' \| 'inactive'      | 'active'                                 | Legend 클릭 시 활성화 여부                            |                                  |
| external      | Boolean                     | false                                    | 범례를 차트 외부에서 렌더링할지 여부. true이면 차트 내부에 범례를 그리지 않고, `v-model:legend-data`로 전달된 배열을 외부에서 렌더링할 수 있음. ref로 `toggleSeries(sId)`, `highlightSeries(sId)`, `unhighlightSeries()` 사용 | true / false                    |

##### legendTable

| 이름          | 타입    | 디폴트                         | 설명                         | 종류(예시)                                                                        |
| ------------- | ------- | ------------------------------ | ---------------------------- | --------------------------------------------------------------------------------- |
| use           | Boolean | false                          | Table 타입 표시 여부         | true /false                                                                       |
| style         | Object  | null                           | table style                  | { row: {}, header: {} }                                                           |
| style.row     | Object  | null                           | table row의 CSS style        | { borderBottom: '1px solid #DBDBDB' }                                             |
| style.header  | Object  | null                           | table header의 CSS Style     | { fontSize: '15px' }                                                              |
| columns       | Object  | (아래 각 항목 참고)            |                              |                                                                                   |
| columns.name  | Object  | { title: 'Name' }              | Series Name 표시 관련 옵션   | { title: '시리즈명', style: {...} }                                               |
| columns.min   | Object  | { use: false, title: 'MIN' }   | Minimum Value 표시 관련 옵션 | { use: true, title: '최솟값', style: {...}, formatter: (v) => `${v.toFixed(2)}` } |
| columns.max   | Object  | { use: false, title: 'MAX' }   | Maximum Value 표시 관련 옵션 | { use: true, title: '최댓값', style: {...}, decimalPoint: 2 }                     |
| columns.avg   | Object  | { use: false, title: 'AVG' }   | Average Value 표시 관련 옵션 | { use: true, title: '평균', style: {...}, decimalPoint: 2 }                       |
| columns.total | Object  | { use: false, title: 'TOTAL' } | Total Value 표시 관련 옵션   | { use: true, title: '합계', style: {...}, decimalPoint: 2 }                       |
| columns.last  | Object  | { use: false, title: 'LAST' }  | Last Value 표시 관련 옵션    | { use: true, title: 'Current', style: {...}, decimalPoint: 2 }                    |

#### tooltip

| 이름                | 타입                                | 디폴트                                     | 설명                                                    | 종류(예시)                                                          |
| ------------------- | ----------------------------------- | ------------------------------------------ | ------------------------------------------------------- | ------------------------------------------------------------------- |
| use                 | Boolean                             | true                                       | tooltip 표시 여부                                       | true /false                                                         |
| backgroundColor     | Hex, RGB, RGBA Code(String)         | '#4C4C4C'                                  | tooltip 배경 색상                                       |                                                                     |
| borderColor         | Hex, RGB, RGBA Code(String)         | '#666666'                                  | tooltip 테두리 색상                                     |                                                                     |
| useShadow           | Boolean                             | false                                      | 그림자 사용 여부                                        |                                                                     |
| shadowOpacity       | Number                              | 0.25                                       | 그림자 투명도                                           |                                                                     |
| throttledMove       | Boolean                             | true                                       | 데이터 조회 Throttling 처리 유무                        |                                                                     |
| debouncedHide       | Boolean                             | false                                      | 좌표 이동 시 tooltip hide 여부                          |                                                                     |
| sortByValue         | Boolean                             | true                                       | 값을 기준으로 정렬할지의 여부                           |                                                                     |
| useScrollbar        | Boolean                             | false                                      | 스크롤바 사용 여부                                      |                                                                     |
| htmlScrollTarget    | String                              |                                            | `formatter.html` 커스텀 툴팁에서 휠 스크롤을 전달할 내부 요소의 CSS 셀렉터 (가상 스크롤 활성 시에는 자동 처리되어 불필요) | '.ev-chart-tooltip-custom__body' |
| maxHeight           | Number                              |                                            | 툴팁의 최대 높이                                        |                                                                     |
| maxWidth            | Number                              |                                            | 툴팁의 최대 너비                                        |                                                                     |
| textOverflow        | String                              | 'wrap'                                     | 툴팁에 표시될 텍스트가 maxWidth 값을 넘길 경우 의 처리  | 'wrap', 'ellipsis                                                   |
| fontFamily          | String                              | 'Roboto'                                   | 툴팁에 표시될 폰트                                      | 'Roboto', 'serif                                                    |
| fontColor           | Hex code (string), Object, Function | '#FFFFFF'                                  | 툴팁에 표시될 폰트 컬러                                 | '#000000', { label: '#FFFFFF', value: '#FFFFFF', 'title: #FFFFFF' } |
| fontSize            | Object                              | { title: 16, contents: 14 }                | 툴팁에 표시될 폰트 사이즈                               |                                                                     |
| colorShape          | String                              | 'rect'                                     | 툴팁에 표시될 series color의 모양                       | 'rect', 'circle'                                                    |
| rowPadding          | Object                              | { top: 0, bottom: 3, right: 20, left: 16 } | 툴팁에 표시될 series Row의 padding 값                   |                                                                     |
| showAllValueInRange | Boolean                             | false                                      | 동일한 axes값을 가진 전체 series를 Tooltip에 표시       |
| showHeader          | Boolean                             | true                                       | Tooltip의 Header 영역 표시 여부                         |
| formatter           | function / Object                   | null                                       | 데이터가 표시되기 전에 데이터의 형식을 지정하는 데 사용 | (아래 코드 참고)                                                    |
| returnValue         | function                    | null                                       | 외부 컴포넌트 커스텀 툴팁을 구현할 때 사용하는 함수                 | (아래 코드 참고)                                                    |
| virtualScroll       | Object                      | { use: 'auto', threshold: 50, estimatedRowHeight: 28, overscan: 5 } | `formatter.html` 사용 시 가상 스크롤로 보이는 행만 라이브 DOM에 부착. 시리즈당 wrapper element에 `data-evui-tooltip-row` 속성을 부여하면 안정적으로 활성화됨 | use: 'auto' \| true \| false |

```ts
const chartOptions = {
    tooltip: {
        // 이전 버전 호환용으로 valueFormatter를 이전버전과 같이 사용 가능
        // return type : string
        formatter: ({ x, y, name, seriesId }) => ... ,

        // value + title Formatter
        // return type : string
        formatter: {
            title: ({ x, y }) => ...,
            value: ({ x, y, name, seriesId }) => ...,
        }

        // custom formatter (html)
        // return type : string
        // 주의: 사용하시는 방법에 따라 차트의 성능이 저하될 수 있습니다.
        formatter: {
            html: (seiresList) =>  `<div class="customClass">${seriesList[0].name} : ${seriesList[0].data.y}</div>`
        }

        // returnValue function
        // return type : void
        // 커스텀 툴팁을 구현할 때 사용하는 함수
        returnValue: (seriesList, event) => {
            // seriesList: Array<SeriesItem>
            // event: MouseEvent
        }
    },
}
```

> **`formatter.html` 마크업 안내**
> - 반환하는 HTML의 **루트 element**가 툴팁 본문으로 부착되며, 위치/크기 계산도 이 루트를 기준으로 합니다. 루트 element는 1개여야 합니다.
> - `ev-chart-tooltip-custom`(및 `__header`, `__body`) 클래스는 **선택**입니다. 사용하면 EVUI 기본 스타일과 휠 스크롤 기본 타겟(`htmlScrollTarget: '.ev-chart-tooltip-custom__body'`)이 자동 적용됩니다.
> - 직접 마크업/클래스를 사용하는 경우, 스크롤이 필요하면 `htmlScrollTarget`을 해당 스크롤 요소의 셀렉터로 지정하세요.

> **드래그 중 구간 정보 (`dragSelection.use` + `updateHoverOnDrag`)**
> - 아래 동작은 `dragSelection.updateHoverOnDrag: true` 일 때만 적용됩니다(기본 `false`). 끄면 드래그 중에는 선택 영역만 갱신됩니다 — 하이라이트·인디케이터는 드래그를 시작할 때 지워지고, 툴팁은 라이브러리가 건드리지 않습니다.
> - 드래그하는 **동안**에는 `formatter.html` 이 2번째 인자로 `{ dragRange: { from, to } }` 을 함께 받습니다. 드래그 중이 아니면 2번째 인자는 전달되지 않으므로 기존 formatter 는 그대로 동작합니다.
> - `provisionalBand` 를 사용하면, 실제로 칠한 영역의 점인 seriesList 항목(`html`)과 `title` 인자에 `provisional: true` 가 붙습니다.
> - `from` 은 드래그를 시작한 지점, `to` 는 현재 커서 지점의 x축 값입니다. mouseup 때 `drag-select` 가 주는 `range.xMin`/`xMax` 와 **정확히 같은 값**이라(같은 계산을 재사용) 드래그 중 보이는 구간과 최종 결과가 어긋나지 않으며, 막대 간격보다 잘게 움직입니다. 시작/현재 순서를 유지하므로 역방향(오른쪽 → 왼쪽) 드래그면 `from` 이 `to` 보다 큽니다.
> - `range` 와 같은 제약을 그대로 따릅니다 — `step` 축에서는 `NaN` 이고, 범주형 x축에서는 슬롯 위치가 아니라 선형 보간이라 최대 약 1 막대 폭 오차가 있습니다. `horizontal: true`는 드래그 자체가 시작되지 않으므로 `dragRange`도 없습니다.
> - 드래그 중에는 툴팁·인디케이터·하이라이트가 커서를 따라 갱신됩니다. 단 `mouse-move` 이벤트는 드래그 중 발생하지 않습니다. 드래그가 끝나면 이 툴팁은 즉시 사라지고, 커서를 움직이면 일반 툴팁으로 돌아옵니다.
> - 커서 위치에 데이터가 없으면(막대 사이 간격, 값이 `null`인 라벨) hit이 0개라 툴팁이 통째로 사라집니다. `dragSelection.showTooltipOnEmpty: true` 를 주면 그 프레임에서도 `formatter.html` 이 빈 seriesList와 `{ dragRange }` 로 호출되어 구간 헤더만 남습니다. 드래그가 끝나면 이 툴팁은 즉시 사라집니다.

#### returnValue

| 이름 | 타입 | 설명 | 종류(예시) |
| --- | --- | --- | --- |
| seriesList | Array<SeriesItem> | 마우스 위치에 해당하는 시리즈 데이터 배열 | |
| event | MouseEvent | 마우스 이벤트 객체 | |

  - SeriesItem  
    | 이름 | 타입 | 설명 | 종류(예시) |
    | --- | --- | --- | --- |
    | sId | String | 시리즈 ID | 'series1' |
    | data | Object | 시리즈 데이터 | { x: Date, y: Number, xp: Number, yp: Number, o: Number } |
    | color | String | 시리즈 색상 | '#2b99f0' |
    | name | String | 시리즈 이름 | 'Series 1' |
    | dataId | String | 데이터 ID | 'data_1' |
    | index | Number | 데이터 인덱스 | 0 |

#### plot

plotLines/plotBands(임계선·밴드)의 표시 순서(z-order) 전역 설정. maxTip 은 항상 최상단입니다.

| 이름        | 타입    | 디폴트 | 설명                                                        | 종류(예시)   |
| ----------- | ------- | ------ | ----------------------------------------------------------- | ------------ |
| aboveSeries | Boolean | true   | 임계선/밴드를 series 위(true)에 그릴지, 아래(false)에 그릴지 | true / false |
| layer | Object | {} | 요소별 z-order. 지정한 요소만 aboveSeries 를 덮어씀 | { bandFill: 'below' } |

- `true`(기본): `maxTip > plot > series`
- `false`: `maxTip > series > plot` (임계선/밴드가 데이터 시리즈 뒤로 깔림)

##### plot.layer

plotBand 채우기·plotBand 경계선·plotLine 을 각각 series 위(`'above'`)/아래(`'below'`)에 그립니다. 키를 생략하거나 다른 값을 주면 `aboveSeries` 로 결정합니다(`true`→`'above'`, `false`→`'below'`). 모든 plotBand/plotLine 에 공통으로 적용됩니다. plotBand/plotLine 라벨은 옵션과 관계없이 항상 series·임계선/밴드 위(maxTip 아래)에 그립니다.

| 이름       | 타입   | 디폴트          | 설명                         | 종류(예시)          |
| ---------- | ------ | --------------- | ---------------------------- | ------------------- |
| bandFill   | String | aboveSeries 따름 | plotBand 채우기 영역의 위치   | 'below' / 'above'   |
| bandBorder | String | aboveSeries 따름 | plotBand 경계선(border)의 위치 | 'below' / 'above'   |
| line       | String | aboveSeries 따름 | plotLine 의 위치              | 'below' / 'above'   |

```js
// 불투명한 임계 Range 안에서도 라인이 보이게: 채우기만 series 아래로
plot: {
  layer: { bandFill: 'below' },
}
```

#### provisionalBand

호출자가 잠정 상태로 표시하려는 시간 구간에 배경과 경계선을 그립니다. `time` X축을 사용하는 세로 막대 차트에서 지원하며 시리즈와 그리드 아래에 표시합니다.

`x`를 지정하면 해당 막대 슬롯을 칠합니다. 생략하면 마지막 슬롯의 왼쪽 끝부터 플롯 오른쪽 끝까지 칠합니다. `timeMode` 막대의 슬롯은 막대 시각에서 시작합니다. 스크롤이나 줌으로 대상 막대가 표시 범위를 벗어나면 영역을 숨깁니다.

| 이름            | 타입                        | 디폴트                     | 설명                                           | 종류(예시)   |
| --------------- | --------------------------- | -------------------------- | ---------------------------------------------- | ------------ |
| use             | Boolean                     | false                      | 잠정 구간 표시 여부                            | true / false |
| x               | Number, String, Date        | null                       | 표시할 막대의 시각. 생략하면 마지막 구간을 표시 | 1795132800000 |
| color           | Hex, RGB, RGBA Code(String) | 'rgba(128, 128, 128, 0.12)' | 영역 배경색 (반투명 권장)                      | '#F6EEE1'    |
| border.color    | Hex, RGB, RGBA Code(String) | '#8A8F98'                  | 경계선 색상                                   | '#000000'    |
| border.width    | Number                      | 1                          | 경계선 두께(px). 0 이면 경계선 미표시          | 2            |
| border.segments | Array                       | null                       | 점선 패턴. null 이면 [4, 4] 점선, [] 이면 실선 | [6, 3]       |

경계선은 기본적으로 `[4, 4]` 점선입니다. `border: { segments: [] }`는 실선으로 표시하고, `border: { width: 0 }`은 배경만 표시합니다. 영역이 플롯 오른쪽 끝 전에 끝나면 오른쪽 경계선도 표시합니다.

`tooltip.formatter.html` 의 seriesList 항목, `tooltip.formatter.title` 의 인자, `click`·`dbl-click`·`mouse-move` 인자에는, 그 점이 실제로 칠한 영역의 점이면 `provisional: true` 가 붙습니다. 대상 점을 찾지 못했거나 앞뒤 점의 시각 순서가 뒤집혀(DST 종료 등) 영역을 칠하지 못한 경우에는 붙지 않으므로, 툴팁 등 차트 밖에 그리는 표시를 실제 영역과 맞출 때 씁니다.

```js
const options = {
  type: 'bar',
  axesX: [{ type: 'time', categoryMode: true }],
  provisionalBand: {
    use: true,
    x: chartData.labels[3],
    border: { width: 0 },
  },
};
```

#### indicator

| 이름     | 타입            | 디폴트    | 설명                | 종류(예시) |
| -------- | --------------- | --------- | ------------------- | ---------- |
| use      | Boolean         | true      | indicator 사용 여부 |            |
| color    | HexCode(String) | '#EE7F44' | 색상                |            |
| segments | Array           | null      | dash 간격           | [6, 2]     |

#### maxTip

| 이름           | 타입                        | 디폴트              | 설명                          | 종류(예시) |
| -------------- | --------------------------- | ------------------- | ----------------------------- | ---------- |
| use            | Boolean                     | false               | maxTip 표시 여부              |            |
| fixedPosTop    | Boolean                     | false               | maxTip 위치를 최대값으로 고정 |            |
| showIndicator  | Boolean                     | false               | indicator 표시 여부           |            |
| indicatorColor | Hex, RGB, RGBA Code(String) | '#000000'           | indicator 색상                |            |
| tipStyle       | Object                      | ([상세](#tipstyle)) | tip 스타일을 설정             |

##### etc

| 이름          | 타입                        | 디폴트    | 설명             | 종류(예시) |
| ------------- | --------------------------- | --------- | ---------------- | ---------- |
| tipBackground | Hex, RGB, RGBA Code(String) | '#000000' | maxTip 배경색상 (3.4부터 제거 예정)  |            |
| tipTextColor  | Hex, RGB, RGBA Code(String) | '#FFFFFF' | maxTip 글자 색상 (3.4부터 제거 예정) |            |

#### eventBehavior

이벤트별 동작을 설정하는 옵션 객체.

| 이름         | 타입   | 디폴트   | 설명                                                                 | 종류(예시)           |
| ----------- | ------ | -------- | -------------------------------------------------------------------- | -------------------- |
| legendClick | String | 'update' | 범례 클릭 시 동작. 'update': 차트 즉시 갱신, 'emitOnly': click-legend만 emit(이중 렌더 방지) | 'update' \| 'emitOnly' |

- 3.4 버전부터 없어지는 옵션입니다.

#### selectItem

| 이름                | 타입                        | 디폴트              | 설명                                                                       | 종류(예시)      |
| ------------------- | --------------------------- | ------------------- | -------------------------------------------------------------------------- | --------------- |
| use                 | Boolean                     | false               | 차트 아이템 선택 기능                                                      |                 |
| useClick            | Boolean                     | true                | 클릭 이벤트 사용 여부 (v-model에 바인딩한 변수로만 컨트롤 하려 할때 false) |                 |
| showTextTip         | Boolean                     | false               | 선택한 위치의 TextTip(text 포함 화살표, 흡사 말풍선) 생성 여부             |                 |
| tipText             | String                      | 'value'             | 선택한 위치에 TextTip을 생성한다면 어떤 값                                 | 'value', 'label |
| showTip             | Boolean                     | false               | 선택한 위치의 Tip(화살표) 생성 여부                                        |                 |
| showIndicator       | Boolean                     | false               | 선택한 label의 indicator 표시                                              |                 |
| fixedPosTop         | Boolean                     | false               | indicator 및 tip의 위치를 최대값으로 고정                                  |                 |
| useApproximateValue | Boolean                     | false               | 가까운 label을 선택                                                        |                 |
| indicatorColor      | Hex, RGB, RGBA Code(String) | '#000000'           | indicator 색상                                                             |                 |
| tipStyle            | Object                      | ([상세](#tipstyle)) | tip 스타일을 설정                                                          |
| useSeriesOpacity    | Boolean                     | false               | 아이템 선택 시 시리즈 opacity 변경 여부 (selectLabel과 달리 기본 false)    |                 |
| useDeselectItem     | Boolean                     | false               | 선택된 아이템을 다시 클릭했을 때 선택 해제할지 여부                        |                 |
| showBorder          | Boolean                     | false               | 선택된 아이템에 테두리를 표시할지 여부                                     |                 |
| borderStyle         | Object                      | { color: '#FFFFFF', lineWidth: 1, opacity: 1, radius: 0 } | showBorder 사용 시 테두리 스타일                     |                 |

##### etc

| 이름          | 타입                        | 디폴트    | 설명             | 종류(예시) |
| ------------- | --------------------------- | --------- | ---------------- | ---------- |
| tipBackground | Hex, RGB, RGBA Code(String) | '#000000' | maxTip 배경색상 (3.4부터 제거 예정)  |            |
| tipTextColor  | Hex, RGB, RGBA Code(String) | '#FFFFFF' | maxTip 글자 색상 (3.4부터 제거 예정) |            |

- 3.4 버전부터 없어지는 옵션입니다.

##### tipStyle

| 이름       | 타입                        | 디폴트    | 설명             | 종류(예시)             |
| ---------- | --------------------------- | --------- | ---------------- | ---------------------- |
| height     | Number                      | 20        | tip 높이         |                        |
| background | Hex, RGB, RGBA Code(String) | '#000000' | maxTip 배경색상  |                        |
| textColor  | Hex, RGB, RGBA Code(String) | '#FFFFFF' | maxTip 글자 색상 |                        |
| fontSize   | Number                      | 14        | tip 폰트 크기    |                        |
| fontFamily | String                      | 'Roboto'  | tip 폰트         |                        |
| fontWeight | Number                      | 400       | tip 폰트 굵기    | 100, 200, 300, ... 900 |

#### selectLabel

| 이름                | 타입                        | 디폴트    | 설명                                                                       | 종류(예시) |
| ------------------- | --------------------------- | --------- | -------------------------------------------------------------------------- | ---------- |
| use                 | Boolean                     | false     | 차트 라벨 선택 기능                                                        |            |
| useClick            | Boolean                     | true      | 클릭 이벤트 사용 여부 (v-model에 바인딩한 변수로만 컨트롤 하려 할때 false) |            |
| limit               | Number                      | 1         | 선택할 라벨의 최대 갯수                                                    |            |
| useDeselectOverflow | Boolean                     | false     | limit 를 넘어 클릭 했을때 자동 deselect 를 할지 여부                       |            |
| showTip             | Boolean                     | false     | 선택한 위치의 Tip(화살표) 생성 여부                                        |            |
| useSeriesOpacity    | Boolean                     | true      | 시리즈 opacity 변경 여부                                                   |            |
| useLabelOpacity     | Boolean                     | true      | Axes Label opacity 변경 여부                                               |            |
| fixedPosTop         | Boolean                     | false     | tip의 위치를 최대값으로 고정                                               |            |
| useApproximateValue | Boolean                     | false     | 가까운 label을 선택                                                        |            |
| tipBackground       | Hex, RGB, RGBA Code(String) | '#000000' | tip 배경색상                                                               |            |
| showTextTip         | Boolean                     | false     | 선택한 위치의 TextTip(text 포함 화살표, 흡사 말풍선) 생성 여부             |            |
| tipText             | String                      | 'value'   | 선택한 위치에 TextTip을 생성한다면 어떤 값                                 | 'value', 'label' |
| showIndicator       | Boolean                     | false     | 선택한 label의 indicator 표시                                              |            |
| indicatorColor      | Hex, RGB, RGBA Code(String) | '#000000' | indicator 색상                                                             |            |
| tipStyle            | Object                      | ([상세](#tipstyle)) | tip 스타일을 설정                                                |            |

#### dragSelection

수직 막대(`horizontal: false`)에서만 동작합니다. 드래그 영역은 y축 전체 높이로 고정됩니다. 누적 막대(`data.groups`)도 동일하게 동작하며, 이때 `range.yMin`/`yMax`는 스택 총합 기준입니다 — 개별 시리즈 값으로 읽으면 어긋납니다(`xMin`/`xMax`는 누적과 무관).

EvChartZoom 의 zoom 모드에서는 `drag-select` 리스너 대신 줌이 실행됩니다. 드래그 줌은 `time` 축에서만 동작하므로(차트 타입 공통 제약) `step` 축 막대는 선택 영역만 그려지고 줌은 일어나지 않습니다. 또한 걸치기만 한 막대도 포함되므로 줌 구간이 드래그 영역보다 양 끝에서 최대 1 막대 넓어질 수 있습니다.

`drag-select`의 `range.xMin`/`xMax`는 x축의 최소·최대값 사이를 선형 보간해 계산합니다. 따라서 값이 숫자인 축(`linear`, `time`)에서만 유효하며, 문자 라벨을 쓰는 `step` 축에서는 `NaN`이 됩니다(차트 타입 공통 동작). 시계열 막대에서 구간을 받으려면 `time` 축을 사용하세요.

| 이름        | 타입                        | 디폴트    | 설명                         | 종류(예시)   |
| ----------- | --------------------------- | --------- | ---------------------------- | ------------ |
| use         | Boolean                     | false     | drag-select 사용 여부        | true / false |
| keepDisplay | Boolean                     | true      | 드래그 후 선택영역 유지 여부 | true / false |
| fillColor   | Hex, RGB, RGBA Code(String) | '#38ACEC' | 선택 영역 색상               |              |
| opacity     | Number                      | 0.65      | 선택 영역 불투명도           | 0 ~ 1        |
| startArea   | String (CSS Selector)       | ''        | drag-select를 시작할 수 있는 영역의 CSS 셀렉터. 차트의 조상 요소에서 탐색하며, 미지정하거나 일치하는 조상이 없으면 캔버스 안에서만 시작할 수 있습니다. 여러 차트를 사용할 때는 차트마다 고유한 셀렉터를 지정하세요(공통 조상을 지정하면 한 번의 드래그가 모든 차트의 selection을 트리거합니다). | '.chart-wrapper' |
| updateHoverOnDrag | Boolean | false | 드래그하는 동안 커서 위치의 툴팁·하이라이트·인디케이터를 갱신하고, `tooltip.formatter.html`에 2번째 인자로 `{ dragRange }`를 넘깁니다. 이렇게 띄운 툴팁은 드래그가 끝나면 즉시 사라집니다. 끄면 드래그 중에는 선택 영역만 갱신됩니다 — 하이라이트·인디케이터는 드래그를 시작할 때 지워지고, 툴팁은 라이브러리가 건드리지 않습니다. | true / false |
| showTooltipOnEmpty | Boolean | false | 드래그 중 커서 위치에 데이터가 없어(막대 사이 간격·값이 `null`인 라벨) hit이 0개인 프레임에서도 `tooltip.formatter.html`을 빈 seriesList와 `{ dragRange }`로 호출해 구간 헤더만 남깁니다. `formatter.html` 경로 전용이며 `tooltip.returnValue`를 쓰면 동작하지 않습니다. `updateHoverOnDrag`가 꺼져 있으면 이 옵션도 동작하지 않습니다. | true / false |

### 5. resize-timeout

- Default : 0
- debounce 사용. 연속으로 이벤트가 발생한 경우, 마지막 이벤트가 끝난 시점을 기준으로 `주어진 시간 (resize-timeout)` 이후 콜백 실행

### 6. Event

| 이름       | 파라미터     | 설명                                                                                                                                                                       |
| ---------- | ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| click      | selectedItem | 클릭된 series의 label, value, seriesID 값을 반환. provisionalBand 를 칠한 점이면 `provisional: true` 가 붙는다                                                                                                                           |
| dbl-click  | selectedItem | 더블 클릭된 series의 label, value, seriesID 값을 반환. provisionalBand 를 칠한 점이면 `provisional: true` 가 붙는다                                                                                                                      |
| mouse-move |              | 커서의 현재 location 과 axes에 있을 경우 labelIdx, labelVal 과 데이터 영역에 있을 경우 dataIdx, maxDataVal 과 labelVal 또는 maxDataVal를 가공하기 전의 originVal 값을 반환. 가리킨 점이 provisionalBand 를 칠한 점이면 `provisional: true` 가 붙는다 |
| drag-select | data, range | 드래그로 영역을 선택했을 때 발생. `range`는 선택 영역의 `{ xMin, xMax, yMin, yMax }`다. `data`에는 드래그 구간에 걸친 막대가 담긴다 — 막대는 폭이 있으므로 구간에 완전히 들어가지 않고 일부만 걸쳐도 포함된다. 누적 막대는 각 포인트가 `y`(누적 합)와 `o`(자기 값)를 함께 갖는다. 값이 `null`이거나 축 범위를 넘은 포인트도 담긴다 — 수직 막대의 x 좌표는 라벨 기준이라 값과 무관하게 정해진다(line과 동일 계약). 범주형 x축에서 `range`는 막대의 슬롯 위치가 아니라 축 범위 위 선형 보간으로 계산되므로 최대 약 1 막대 폭의 오차가 있을 수 있다. `dragSelection.use`가 true이고 `horizontal`이 false일 때만 발생한다. 누적 막대에서도 동일하게 발생하며, `range`의 y 값은 스택 총합 기준이다. |
| click-legend | e, data      | 범례를 클릭했을 때 발생하는 이벤트. 클릭 후 활성화된 시리즈 ID 목록과 모두 활성 여부를 반환한다. <br><br> ex) e : 이벤트 객체 <br> ex) data : { seriesIds: ['series1', 'series2', ...], isActiveAll: false } <br><br> seriesIds는 현재 활성화(show: true)된 시리즈의 ID 배열이다. 단, 시리즈가 모두 활성화된다면 빈배열([])로 반환한다. |
| axes-scale-change | | 차트 사이즈를 변경하면 axes-scale-change 이벤트로 재계산된 minSteps, maxSteps를 정보를 반환한다. 단, axes옵션에 scaleChange가 true이고 scale 정보가 변경될때만 이벤트를 발생시킨다. ex)<br><br> {<br> x: [{ minSteps, maxSteps }], <br>   y: [{ minSteps, maxSteps }]<br>} | |
| axes-data-max-change | maxY | show 된 series 들의 **실제 데이터 y 최대값**(number)을 반환한다. axes-scale-change(라벨 스텝 개수)와 달리 데이터 값이다. 차트가 내부적으로 이미 계산한 series.minMax.maxY 를 재사용하므로 소비처가 동일 데이터를 따로 스캔해 max 를 구하지 않아도 된다. **차트 타입과 무관하게** 사용할 수 있으며, 이 이벤트를 바인딩한 경우에만 발생한다(바인딩 안 하면 집계 비용 0). 발생 시엔 렌더마다(같은 값이어도) 발생한다. 유효한(유한수) 데이터가 있는 show 된 series 가 하나도 없으면 — 보이는 series 가 없거나 모두 빈 데이터면 — null 을 emit 한다. 단, realTimeScatter 는 전 series 가 빈 데이터일 때 내부 minMax 가 0 으로 폴백되어 0 이 emit 된다. maxY 는 show 된 전 series 의 **통합 최대값(단일 y축·세로 차트 기준, 축 구분 없음)** 이라 다중 y축에서는 축별 구분이 되지 않는다. realTimeScatter autoScale 의 데이터 최대값 용도로 도입됐으나 line·bar 등 다른 차트에서도 동일하게 동작한다. |

- 단, `selectedItem` 옵션의 `use`값이 `true` 이어야 `selectedItem` 객체를 반환하며 false일 경우 빈 객체를 반환

#### annotation

차트 위에 어노테이션/뱃지를 표시합니다. `options.annotations`에 **배열**로 지정하며, 배열 순서가 그리는 순서(z-order, 뒤 항목이 위)입니다. 어노테이션은 전용 레이어에 그려져 hover 하이라이트 위에 표시됩니다.

| 이름 | 타입 | 디폴트 | 설명 | 종류(예시) |
|------|------|--------|------|-----------|
| id | String | annotation-${index} | 식별/key 용도. 중복 시 콘솔 경고 | |
| type | String | 'text' | 어노테이션 외형 종류 | 'text', 'badge', 'callout', 'circle' |
| content | String \| Function | '' | 표시 텍스트(토큰/콜백 지원). circle은 무시 | [상세](#annotation-content) |
| position | Object | ([상세](#annotation-position)) | 위치 지정 방식 | |
| connector | Object | ([상세](#annotation-connector)) | 데이터 지점과 박스를 잇는 연결선(기본 비활성). callout은 무시 | |
| style | Object | type별 기본값 | 외형/말풍선/도형 속성 | [상세](#annotation-style) |

##### type 종류
- `text` : 배경/테두리 없는 순수 텍스트(라벨)
- `badge` : 배경 박스 + 라운딩을 가진 텍스트 뱃지
- `callout` : 데이터 지점을 가리키는 꼬리가 달린 말풍선
- `circle` : 텍스트 없는 강조용 원형 도형(`style.radius` 사용)

##### annotation position

위치 기준은 상호 배타적인 3가지 `type`으로 구분합니다.

| 이름 | 적용 type | 타입 | 디폴트 | 설명 |
|------|-----------|------|--------|------|
| type | 공통 | String | 'pixel' | 'axis' \| 'pixel' \| 'series' |
| offsetX | 공통 | Number | 0 | 기준점으로부터 X 오프셋(px) |
| offsetY | 공통 | Number | 0 | 기준점으로부터 Y 오프셋(px) |
| x | pixel | Number | 0 | canvas 좌상단(0,0) 기준 절대 X 좌표 |
| y | pixel | Number | 0 | canvas 좌상단(0,0) 기준 절대 Y 좌표 |
| xAxisIndex | axis | Number | 0 | 기준 X축 인덱스 |
| yAxisIndex | axis | Number | 0 | 기준 Y축 인덱스 |
| xValue | axis | Number \| String | null | X축 값(linear=숫자, time=숫자/날짜문자열, step=라벨/인덱스) |
| yValue | axis | Number \| String | null | Y축 값 |
| seriesId | series | String | null | 추적할 시리즈 id |
| location | series | String \| Number | 'end' | 추적 위치. 'start' \| 'end' \| 데이터 인덱스('start'/'end'는 데이터 있는 non-null 첫/마지막). 파이는 무시 |

- **이 차트의 `series` 기준점**: 막대의 값이 끝나는 변의 중앙(가로/세로 자동 판별)
- **`axis` 위치**: 지원 (linear/time/step 축 값으로 지정). `xValue`와 `yValue`를 **모두** 지정해야 하며, 하나만 지정하면 표시되지 않습니다.
- 기준점이 축 범위/줌 영역 밖이거나, 추적 `series`가 숨김 상태(`show: false`, 범례 토글 포함)이면 그리지 않습니다. `pixel`은 항상 표시됩니다.

##### annotation content

- 문자열: 그대로 표시
- 토큰 치환: `{xValue}` `{yValue}` `{seriesId}` `{seriesName}` `{dataIndex}` `{percentage}` (알 수 없는 토큰은 원문 유지)
- 콜백 `(ctx) => string` : `ctx = { xValue, yValue, seriesId, seriesName, dataIndex, percentage }` (`percentage`는 파이 전용, 그 외 null)
- `\n` 으로 멀티라인 지원

##### annotation connector

데이터 지점과 어노테이션 박스의 가장 가까운 경계를 잇는 선입니다.

| 이름 | 타입 | 디폴트 | 설명 | 종류 |
|------|------|--------|------|------|
| enabled | Boolean | false | 연결선 사용 여부 | |
| type | String | 'straight' | 선 모양 | 'straight', 'elbow' |
| style.stroke | String | '#9E9E9E' | 선 색상 | |
| style.strokeWidth | Number | 1 | 선 두께 | |
| style.dashStyle | String | 'solid' | 점선 스타일 | 'solid', 'dash', 'dot' |

> `callout`은 꼬리가 connector 역할을 하므로 connector를 켜도 자동으로 비활성화됩니다.

##### annotation style

text/badge/callout 공통 텍스트 속성과 type별 전용 속성을 `style` 하나로 통합합니다.

| 이름 | 타입 | 설명 | 적용 type |
|------|------|------|-----------|
| color | String | 글자 색 | text, badge, callout |
| backgroundColor | String | 배경 색('transparent' 가능) | 전체 |
| borderColor | String | 테두리 색 | 전체 |
| borderWidth | Number | 테두리 두께 | 전체 |
| borderRadius | Number | 모서리 둥글기 | text, badge, callout |
| padding | Number \| Array | 안쪽 여백. n / [상하,좌우] / [상,우,하,좌] | text, badge, callout |
| fontSize | String | 글자 크기(예: '11px') | text, badge, callout |
| fontWeight | String | 글자 굵기 | text, badge, callout |
| fontFamily | String | 글꼴 | text, badge, callout |
| textAlign | String | 정렬 | text, badge, callout |
| textOverflow | String | 캔버스 좌우 끝을 넘는 글자 처리. 'none'은 그대로 잘리고 'ellipsis'는 보이는 폭에 맞춰 `…`로 줄임 | text, badge, callout |
| anchor | String | 꼬리 방향('auto'는 offset 방향으로 결정) | callout |
| arrowSize | Number | 꼬리 크기 | callout |
| radius | Number | 원 반지름 | circle |

**type별 style 기본값**

| 속성 | text | badge | callout | circle |
|------|------|-------|---------|--------|
| color | #212121 | #8B2323 | #212121 | - |
| backgroundColor | transparent | #FDF0F0 | #FFFFFF | rgba(178,76,76,0.15) |
| borderColor | transparent | #B24C4C | #B0B0B0 | #B24C4C |
| borderWidth | 0 | 1 | 1 | 1 |
| borderRadius | 0 | 6 | 4 | - |
| padding | [0,0] | [6,10] | [4,8] | - |
| fontSize | 11px | 11px | 11px | - |
| fontWeight | normal | normal | normal | - |
| textAlign | center | center | center | - |
| textOverflow | none | none | none | - |
| anchor | - | - | auto | - |
| arrowSize | - | - | 4 | - |
| radius | - | - | - | 10 |

> 실제 사용 예시는 상단의 **Annotations** 예제를 참고하세요.

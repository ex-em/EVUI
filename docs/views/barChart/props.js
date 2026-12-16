import { parse } from '@vue/compiler-sfc';
import mdText from './api/barChart.md?raw';
import Default from './example/Default';
import DefaultRaw from './example/Default?raw';
import Column from './example/Column';
import ColumnRaw from './example/Column?raw';
import Stack from './example/Stack';
import StackRaw from './example/Stack?raw';
import Horizontal from './example/Horizontal';
import HorizontalRaw from './example/Horizontal?raw';
import Time from './example/Time';
import TimeRaw from './example/Time?raw';
import Event from './example/Event';
import EventRaw from './example/Event?raw';
import SelectItem from './example/SelectItem';
import SelectItemRaw from './example/SelectItem?raw';
import SelectLabel from './example/SelectLabel';
import SelectLabelRaw from './example/SelectLabel?raw';
import DragSelection from './example/DragSelection';
import DragSelectionRaw from './example/DragSelection?raw';
import Gradient from './example/Gradient';
import GradientRaw from './example/Gradient?raw';
import PlotLine from './example/PlotLine';
import PlotLineRaw from './example/PlotLine?raw';
import Overlapping from './example/Overlapping';
import OverlappingRaw from './example/Overlapping?raw';
import HoverWithGroup from './example/HoverWithGroup';
import HoverWithGroupRaw from './example/HoverWithGroup?raw';
import AxisControl from './example/AxisControl';
import AxisControlRaw from './example/AxisControl?raw';
import Scrollbar from './example/Scrollbar';
import ScrollbarRaw from './example/Scrollbar?raw';
import LegendClickMode from './example/LegendClickMode';
import LegendClickModeRaw from './example/LegendClickMode?raw';
import LargeScrollbar from './example/LargeScrollbar';
import LargeScrollbarRaw from './example/LargeScrollbar?raw';
import UnSelectedOpacity from './example/UnSelectedOpacity';
import UnSelectedOpacityRaw from './example/UnSelectedOpacity?raw';
import AxesScaleChangeRaw from './example/AxesScaleChange?raw';
import AxesScaleChange from './example/AxesScaleChange';
import ShowValue from './example/ShowValue';
import ShowValueRaw from './example/ShowValue?raw';
import DisplayOverflow from './example/DisplayOverflow';
import DisplayOverflowRaw from './example/DisplayOverflow?raw';
import Annotations from './example/Annotations';
import AnnotationsRaw from './example/Annotations?raw';
import ProvisionalBand from './example/ProvisionalBand';
import ProvisionalBandRaw from './example/ProvisionalBand?raw';

export default {
  mdText,
  components: {
    Default: {
      description:
        'Bar Chart(막대그래프)는 표현 값에 비례 하여 높이와 길이를 가진 직사각형 막대로 데이터를 표현하는 차트입니다.',
      component: Default,
      parsedData: parse(DefaultRaw).descriptor,
    },
    Column: {
      description:
        '세로 형태로 사용할 수 있으며 각 Series별, data별로 색상을 직접 지정할 수 있습니다.',
      component: Column,
      parsedData: parse(ColumnRaw).descriptor,
    },
    Horizontal: {
      description:
        '가로 형태로 사용할 수 있으며 Series별로 데이터 라벨 표시 여부 및 속성을 설정 할 수 있습니다.',
      component: Horizontal,
      parsedData: parse(HorizontalRaw).descriptor,
    },
    Stack: {
      description:
        '동일한 그룹으로 묶인 series들의 데이터를 한 막대에 누적하여 표현할 수 있습니다.',
      component: Stack,
      parsedData: parse(StackRaw).descriptor,
    },
    Overlapping: {
      description: `동일한 그룹으로 묶인 series들의 데이터를 한 막대에 겹쳐서 표현할 수 있습니다.<br/>
          2개의 시리즈에 한정해 사용하는 것을 권장하며, data 속성의 groups에서 지정한 시리즈 순서대로 이전 시리즈에 포함되는 값은 항상 다음 시리즈에 속하는 값보다 작거나 같아야 합니다.<br/>
          초과의 값을 가지면 가려질 수 있습니다.`,
      component: Overlapping,
      parsedData: parse(OverlappingRaw).descriptor,
    },
    Time: {
      description:
        '실시간으로 데이터를 받아 표현할 수 있으며, 가장 큰 값에 해당하는 막대위에 Tip을 붙일 수 있습니다.',
      component: Time,
      parsedData: parse(TimeRaw).descriptor,
    },
    Event: {
      description: 'Click, Double Click 등 이벤트 등록이 가능합니다.',
      component: Event,
      parsedData: parse(EventRaw).descriptor,
    },
    'Select Item': {
      description: '차트에서 선택한 series에 대한 정보를 추출할 수 있는 기능입니다.',
      component: SelectItem,
      parsedData: parse(SelectItemRaw).descriptor,
    },
    'Select Label': {
      description: '차트 전체에서 선택한 라벨 내 모든 아이템이 하이라이트 되는 기능입니다.',
      component: SelectLabel,
      parsedData: parse(SelectLabelRaw).descriptor,
    },
    'Drag Selection': {
      description:
        '드래그한 x 구간을 drag-select 이벤트로 받는 기능입니다. 수직 막대에서만 동작하며 horizontal: true면 드래그가 시작되지 않습니다. 누적 토글로 누적 막대도 같은 조건으로 동작함을 확인할 수 있습니다. ' +
        '드래그하는 동안 툴팁이 커서를 따라 갱신되며, formatter.html 이 2번째 인자로 드래그 구간을 받습니다. ' +
        'showTooltipOnEmpty 를 켜두어 막대 사이 빈 자리를 지날 때도 구간 헤더가 남습니다.',
      component: DragSelection,
      parsedData: parse(DragSelectionRaw).descriptor,
    },
    Gradient: {
      description: '막대에 그라데이션 효과를 줄 수 있습니다.',
      component: Gradient,
      parsedData: parse(GradientRaw).descriptor,
    },
    'Plot line & Plot band': {
      description: '차트 배경에 선 및 영역을 표시할 수 있습니다.',
      component: PlotLine,
      parsedData: parse(PlotLineRaw).descriptor,
    },
    HoverWithGroup: {
      description: 'n개의 차트를 묶어 Indicator를 동기화하여 표시할 수 있습니다.',
      component: HoverWithGroup,
      parsedData: parse(HoverWithGroupRaw).descriptor,
    },
    AxisControl: {
      description: 'axis control',
      component: AxisControl,
      parsedData: parse(AxisControlRaw).descriptor,
      devOnly: true,
    },
    DevOnlyScrollbar: {
      description: '차트에 스크롤바를 추가할 수 있습니다.',
      component: Scrollbar,
      parsedData: parse(ScrollbarRaw).descriptor,
      devOnly: true,
    },
    Scrollbar: {
      description: '차트에 스크롤바를 추가할 수 있습니다.',
      component: LargeScrollbar,
      parsedData: parse(LargeScrollbarRaw).descriptor,
    },
    LegendClickMode: {
      description: 'Legend Click Mode',
      component: LegendClickMode,
      parsedData: parse(LegendClickModeRaw).descriptor,
      devOnly: true,
    },
    UnSelectedOpacity: {
      description: 'unSelectedOpacity 옵션으로 비선택 요소의 opacity를 설정할 수 있습니다',
      component: UnSelectedOpacity,
      parsedData: parse(UnSelectedOpacityRaw).descriptor,
      devOnly: true,
    },
    AxesScaleChange: {
      description:
        '차트 사이즈를 변경하면 axes-scale-change 이벤트로 재계산된 minSteps, maxSteps를 확인할 수 있습니다.',
      component: AxesScaleChange,
      parsedData: parse(AxesScaleChangeRaw).descriptor,
      devOnly: true,
    },
    ShowValue: {
      description:
        'showValue 옵션의 align(start/center/out/end)과 horizontal 조합을 인터랙티브하게 테스트할 수 있습니다.',
      component: ShowValue,
      parsedData: parse(ShowValueRaw).descriptor,
      devOnly: true,
    },
    DisplayOverflow: {
      description:
        'displayOverflow 옵션으로 값 축(세로=Y, 가로=X) range를 초과한 막대를 경계까지 기본 시리즈 색으로 표시할 수 있습니다(false 기본값이면 숨김). 가로 모드 토글로 값 축 전환 동작을 확인할 수 있습니다.',
      component: DisplayOverflow,
      parsedData: parse(DisplayOverflowRaw).descriptor,
      devOnly: true,
    },
    Annotations: {
      description:
        'annotations 옵션으로 막대 위에 어노테이션/뱃지를 표시합니다. series 위치 어노테이션은 막대의 '
        + '시각적 중심에 정렬되며, Horizontal 토글로 가로/세로 모두 중심 정렬이 유지되는지 확인할 수 있습니다. '
        + 'textOverflow 토글로 캔버스 끝을 넘는 글자를 자를지 말줄임할지 비교할 수 있습니다.',
      component: Annotations,
      parsedData: parse(AnnotationsRaw).descriptor,
    },
    ProvisionalBand: {
      description:
        '시간축의 잠정 구간을 배경과 경계선으로 표시합니다. 마지막 슬롯과 x로 지정한 슬롯을 비교할 수 있습니다.',
      component: ProvisionalBand,
      parsedData: parse(ProvisionalBandRaw).descriptor,
    },
  },
};

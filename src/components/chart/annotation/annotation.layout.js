import Util from '../helpers/helpers.util';

/**
 * style 로부터 canvas/DOM 공용 CSS font shorthand 문자열을 만든다.
 * 예: { fontWeight:'bold', fontSize:'11px', fontFamily:'Roboto' } -> "bold 11px Roboto"
 * @param {object} style 정규화된 style
 * @returns {string} CSS font shorthand
 */
export function buildFontStyle(style = {}) {
  const weight = style.fontWeight || 'normal';
  const size = typeof style.fontSize === 'number' ? `${style.fontSize}px` : style.fontSize || '11px';
  const family = style.fontFamily || 'sans-serif';
  return `${weight} ${size} ${family}`;
}

/**
 * 멀티라인 텍스트를 측정한다. measureFn 을 주입받아 캔버스 없이 테스트 가능.
 * @param {string} text       해석된 content 문자열 (\n 으로 줄 구분)
 * @param {string} fontStyle  CSS font shorthand
 * @param {(t:string, f:string)=>{width:number,height:number}} measureFn
 * @returns {{ lines: {text:string,width:number}[], width:number, height:number, lineHeight:number }}
 */
export function measureContent(text, fontStyle, measureFn = Util.calcTextSizeCanvas) {
  const raw = text == null ? '' : String(text);
  const lineStrs = raw.split('\n');
  let width = 0;
  let lineHeight = 0;
  const lines = lineStrs.map((t) => {
    const m = measureFn(t, fontStyle);
    width = Math.max(width, m.width);
    lineHeight = Math.max(lineHeight, m.height);
    return { text: t, width: m.width };
  });
  return { lines, width, height: lineHeight * lines.length, lineHeight };
}

/**
 * type 별 박스 크기(content + padding)를 계산한다. circle 은 박스 대신 shape 로 처리.
 * border 두께는 footprint 에 포함하지 않는다(draw 시 경계에 걸쳐 그림).
 * @param {object} annotation 정규화된 어노테이션
 * @param {string} contentStr 해석된 content
 * @param {Function} measureFn 측정 함수
 * @returns {{ w:number, h:number, content:object|null }}
 */
export function computeBoxSize(annotation, contentStr, measureFn = Util.calcTextSizeCanvas) {
  const { type, style } = annotation;
  if (type === 'circle') {
    const r = style.radius || 0;
    return { w: r * 2, h: r * 2, content: null };
  }
  const fontStyle = buildFontStyle(style);
  // 측정 캐시: 텍스트 크기는 (content, fontStyle)에만 의존하므로 동일하면 재측정하지 않는다.
  // 좌표(anchor/offset)는 매 프레임 다시 계산되므로 live/realtime 추적은 그대로 동작한다.
  // 캐시는 정규화된 annotation 객체에 붙으며, 옵션 배열이 교체되면 새 객체와 함께 폐기된다.
  const cacheKey = `${fontStyle}|${contentStr}`;
  let content;
  if (annotation._measure && annotation._measure.key === cacheKey) {
    content = annotation._measure.value;
  } else {
    content = measureContent(contentStr, fontStyle, measureFn);
    annotation._measure = { key: cacheKey, value: content };
  }
  const [pt, pr, pb, pl] = style.padding || [0, 0, 0, 0];
  return {
    w: content.width + pl + pr,
    h: content.height + pt + pb,
    content,
  };
}

/**
 * callout 꼬리의 방향(side)을 결정한다.
 *  - anchor !== 'auto' : 그대로 사용
 *  - anchor === 'auto' : 박스 중심에서 데이터 포인트(tip)로 향하는 방향(=offset 방향).
 *    offset 은 줌과 무관한 고정값이므로 줌 시 꼬리가 깜빡이지 않는다(결정론적).
 *    offset 이 0,0 이면 'bottom' 기본.
 * @returns {('top'|'bottom'|'left'|'right')}
 */
export function resolveCalloutSide(requestedAnchor, boxCenter, tip) {
  if (requestedAnchor && requestedAnchor !== 'auto') {
    return requestedAnchor;
  }
  const dx = tip.x - boxCenter.x;
  const dy = tip.y - boxCenter.y;
  if (dx === 0 && dy === 0) {
    return 'bottom';
  }
  if (Math.abs(dy) >= Math.abs(dx)) {
    return dy >= 0 ? 'bottom' : 'top';
  }
  return dx >= 0 ? 'right' : 'left';
}

/**
 * callout 꼬리 삼각형 기하를 계산한다.
 * tip(꼭짓점)은 데이터 포인트, base 두 점은 박스의 side 변 위에 있다.
 * @param {object} box  { x, y, w, h } 박스 top-left + 크기
 * @param {object} tip  { x, y } 데이터 포인트(=anchorX/anchorY)
 * @param {string} side 'top'|'bottom'|'left'|'right'
 * @param {number} arrowSize 꼬리 반폭
 * @returns {{ side, tipX, tipY, baseAX, baseAY, baseBX, baseBY }}
 */
export function computeTail(box, tip, side, arrowSize) {
  const a = Math.max(arrowSize, 1);
  let edgeFixed;
  let baseCenter;
  if (side === 'bottom' || side === 'top') {
    edgeFixed = side === 'bottom' ? box.y + box.h : box.y;
    // 꼬리 밑변이 박스 가로 변을 벗어나지 않도록 clamp
    baseCenter = Math.min(Math.max(tip.x, box.x + a), box.x + box.w - a);
    return {
      side,
      tipX: tip.x,
      tipY: tip.y,
      baseAX: baseCenter - a,
      baseAY: edgeFixed,
      baseBX: baseCenter + a,
      baseBY: edgeFixed,
    };
  }
  edgeFixed = side === 'right' ? box.x + box.w : box.x;
  baseCenter = Math.min(Math.max(tip.y, box.y + a), box.y + box.h - a);
  return {
    side,
    tipX: tip.x,
    tipY: tip.y,
    baseAX: edgeFixed,
    baseAY: baseCenter - a,
    baseBX: edgeFixed,
    baseBY: baseCenter + a,
  };
}

/**
 * 캔버스 좌우 끝을 넘는 박스를 보이는 폭으로 줄이고, 넘치는 줄을 말줄임한다(style.textOverflow 'ellipsis').
 * 넘치지 않은 쪽 변은 제자리에 둔다. 가운데 정렬을 다시 하면 막대 끝에 붙인 라벨이 막대 위로 밀린다.
 * @param {object} annotation 정규화된 어노테이션
 * @param {object} box { x, y, w, h } 말줄임 전 박스
 * @param {object} content measureContent 결과
 * @param {number} canvasWidth 캔버스의 CSS 폭
 * @param {Function} measureFn 측정 함수
 * @returns {{ box:object, content:object }} 넘치지 않거나 보이는 폭이 없으면 입력 그대로
 */
export function fitBoxToCanvas(annotation, box, content, canvasWidth, measureFn) {
  // 캔버스 비트맵 폭은 정수로 잘리므로 소수 폭의 끝자리는 보이지 않는다.
  const limit = Math.floor(canvasWidth);
  const right = box.x + box.w;
  if (box.x >= 0 && right <= limit) {
    return { box, content };
  }
  const [, pr, , pl] = annotation.style.padding || [0, 0, 0, 0];
  const maxWidth = Math.min(right, limit) - Math.max(box.x, 0) - pl - pr;
  if (!(maxWidth > 0)) {
    return { box, content };
  }

  const fontStyle = buildFontStyle(annotation.style);
  const text = content.lines.map(line => line.text).join('\n');
  const cacheKey = `${fontStyle}|${maxWidth}|${text}`;
  if (annotation._ellipsis?.key !== cacheKey) {
    const measureCtx = { measureText: t => measureFn(t, fontStyle) };
    const fitted = content.lines
      .map(line => Util.truncateLabelWithEllipsis(line.text, maxWidth, measureCtx))
      .join('\n');
    annotation._ellipsis = { key: cacheKey, value: measureContent(fitted, fontStyle, measureFn) };
  }
  const fittedContent = annotation._ellipsis.value;
  const w = fittedContent.width + pl + pr;
  return {
    box: { ...box, x: right > limit ? Math.max(box.x, 0) : right - w, w },
    content: fittedContent,
  };
}

/**
 * 해석된 anchor + 박스 크기로 최종 렌더 레이아웃을 만든다. 순수 함수.
 * 박스는 anchor(offset 적용 좌표)에 중심 정렬한다.
 *  - text/badge : box 만
 *  - callout    : box + tail(데이터 포인트 anchorX/anchorY 를 가리킴)
 *  - circle     : shape(cx,cy,r)
 *
 * @param {object} annotation 정규화된 어노테이션
 * @param {object} anchor resolveAnchor 결과 { x, y, anchorX, anchorY, isVisible }
 * @param {string} contentStr 해석된 content
 * @param {Function} [measureFn]
 * @param {number} [canvasWidth] 캔버스의 CSS 폭. 없으면 말줄임하지 않는다
 * @returns {object} 레이아웃 { type, box, content, shape, tail }
 */
export function computeLayout(
  annotation,
  anchor,
  contentStr,
  measureFn = Util.calcTextSizeCanvas,
  canvasWidth = undefined,
) {
  const { type, style } = annotation;
  const size = computeBoxSize(annotation, contentStr, measureFn);

  if (type === 'circle') {
    const r = style.radius || 0;
    const shape = { cx: anchor.x, cy: anchor.y, r };
    const box = { x: anchor.x - r, y: anchor.y - r, w: r * 2, h: r * 2 };
    return { type, box, shape, content: null, tail: null };
  }

  let box = {
    x: Math.round(anchor.x - size.w / 2),
    y: Math.round(anchor.y - size.h / 2),
    w: size.w,
    h: size.h,
  };
  let { content } = size;
  if (style.textOverflow === 'ellipsis' && canvasWidth > 0) {
    ({ box, content } = fitBoxToCanvas(annotation, box, content, canvasWidth, measureFn));
  }

  let tail = null;
  if (type === 'callout') {
    const boxCenter = { x: box.x + box.w / 2, y: box.y + box.h / 2 };
    const tip = { x: anchor.anchorX, y: anchor.anchorY };
    const side = resolveCalloutSide(style.anchor, boxCenter, tip);
    tail = computeTail(box, tip, side, style.arrowSize || 8);
  }

  return { type, box, content, shape: null, tail };
}

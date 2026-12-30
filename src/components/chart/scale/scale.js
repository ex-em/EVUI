import { defaultsDeep } from 'lodash-es';
import Canvas from '@/components/chart/helpers/helpers.canvas';
import { truthyNumber } from '@/common/utils';
import {
  AXIS_OPTION,
  AXIS_UNITS,
  PLOT_LINE_OPTION,
  PLOT_LINE_LABEL_OPTION,
  PLOT_BAND_OPTION,
} from '../helpers/helpers.constant';
import Util from '../helpers/helpers.util';

// plot 라벨이 영역 밖으로 나갈 때 뒤집을 반대 정렬(선 기준 반대편)
const PLOT_LABEL_FLIP = {
  verticalAlign: { top: 'bottom', bottom: 'top' },
  textAlign: { left: 'right', right: 'left' },
};
const PLOT_LABEL_BOUNDS_EPS = 1e-6;
// plotBand 두 경계 값을 한 라벨로 합칠 때 값 사이 구분자("작은 값~큰 값")
const PLOT_BAND_RANGE_SEPARATOR = '~';

/**
 * 두 라벨 박스가 겹치는지(맞닿기만 한 경우는 겹침 아님).
 * @param {object} a  { left, top, right, bottom }
 * @param {object} b  { left, top, right, bottom }
 *
 * @returns {boolean}
 */
const isLabelBoxOverlap = (a, b) =>
  a.left < b.right - PLOT_LABEL_BOUNDS_EPS &&
  b.left < a.right - PLOT_LABEL_BOUNDS_EPS &&
  a.top < b.bottom - PLOT_LABEL_BOUNDS_EPS &&
  b.top < a.bottom - PLOT_LABEL_BOUNDS_EPS;

/**
 * 같은 plotBand 의 두 경계 라벨을 plot 영역 안에 서로 겹치지 않게 둘 수 없는지.
 * 영역 보정으로 뒤집힌 라벨이 반대편 경계 라벨과 겹치는 경우다. 둘 다 원래 배치면 대상이 아니다.
 * @param {{ positions: object }|null} a  한쪽 경계 라벨
 * @param {{ positions: object }|null} b  반대쪽 경계 라벨
 *
 * @returns {boolean}
 */
const isBandLabelPairCramped = (a, b) =>
  !!a?.positions?.box &&
  !!b?.positions?.box &&
  !!(a.positions.unflipped || b.positions.unflipped) &&
  isLabelBoxOverlap(a.positions.box, b.positions.box);

/**
 * 라벨 박스가 key 방향으로 plot 영역 안에 있는지.
 * @param {object} box     { left, top, right, bottom }
 * @param {object} bounds  { minX, maxX, minY, maxY }
 * @param {string} key     'verticalAlign'(세로 판정) | 'textAlign'(가로 판정)
 *
 * @returns {boolean}
 */
const isLabelBoxInBounds = (box, bounds, key) => {
  if (key === 'textAlign') {
    return (
      box.left >= bounds.minX - PLOT_LABEL_BOUNDS_EPS &&
      box.right <= bounds.maxX + PLOT_LABEL_BOUNDS_EPS
    );
  }
  return (
    box.top >= bounds.minY - PLOT_LABEL_BOUNDS_EPS &&
    box.bottom <= bounds.maxY + PLOT_LABEL_BOUNDS_EPS
  );
};

class Scale {
  constructor(type, axisOpt, ctx, options) {
    const merged = defaultsDeep({}, axisOpt, AXIS_OPTION);
    Object.keys(merged).forEach((key) => {
      this[key] = merged[key];
    });

    this.type = type;
    this.ctx = ctx;
    this.units = AXIS_UNITS[this.type];
    this.options = options;

    if (!this.position) {
      this.position = type === 'x' ? 'bottom' : 'left';
    }
  }

  /**
   * Calculate axis's min/max label steps
   * @param {string} type           axis direction ('x', 'y')
   * @param {object} chartRect      chart size information
   * @param {object} labelOffset    chart label offset information
   * @param {number} tickSize       label's size
   *
   * @returns {object} label range
   */
  calculateLabelRange(type, chartRect, labelOffset, tickSize) {
    let chartSize;
    let axisOffset;
    let bufferedTickSize;

    if (type === 'x') {
      chartSize = chartRect.chartWidth;
      bufferedTickSize = Math.floor(tickSize * 1.2);
      axisOffset = [labelOffset.left, labelOffset.right];
    } else {
      chartSize = chartRect.chartHeight;
      axisOffset = [labelOffset.top, labelOffset.bottom];
      bufferedTickSize = tickSize + Math.floor(chartSize * 0.1);
    }

    const drawRange = chartSize - (axisOffset[0] + axisOffset[1]);
    const minSteps = 1;
    const maxSteps = Math.max(Math.floor(drawRange / bufferedTickSize), 1);

    return {
      min: minSteps,
      max: maxSteps,
    };
  }

  /**
   * Calculate min/max value, label and size information for axis
   * @param {object} minMax    min/max information
   * @param {object} scrollbarOpt scrollbar option
   *
   * @returns {object} min/max value and label
   */
  calculateScaleRange(minMax, scrollbarOpt) {
    let maxValue;
    let minValue;
    let isDefaultMaxSameAsMin = false;

    const range = scrollbarOpt?.use ? scrollbarOpt?.range : this.range;
    if (Array.isArray(range) && range?.length === 2) {
      if (this.options.type === 'heatMap') {
        maxValue = range[1] > +minMax.max ? +minMax.max : range[1];
        minValue = range[0] < +minMax.min ? +minMax.min : range[0];
      } else {
        maxValue = range[1];
        minValue = range[0];
      }
    } else if (typeof range === 'function') {
      [minValue, maxValue] = range(minMax.min, minMax.max);
    } else {
      maxValue = minMax.max;
      minValue = minMax.min;
    }

    if (this.autoScaleRatio) {
      maxValue = Math.ceil(maxValue * (this.autoScaleRatio + 1));
    }

    if (this.startToZero) {
      minValue = 0;
    }

    if (maxValue === minValue) {
      maxValue += 1;
      isDefaultMaxSameAsMin = true;
    }

    const minLabel = this.getLabelFormat(minValue);
    const maxLabel = this.getLabelFormat(maxValue, {
      isMaxValueSameAsMin: isDefaultMaxSameAsMin,
    });

    return {
      min: minValue,
      max: maxValue,
      minLabel,
      maxLabel,
      size: Util.calcTextSizeCanvas(
        maxLabel,
        Util.getLabelStyle(this.labelStyle),
        this.labelStyle?.padding,
      ),
    };
  }

  /**
   * return width what has max length
   * @param {string[]} notFormattedLabels
   * @param {object} chartRect - unused in base class, used in StepScale override
   * @param {string[]} extraFormattedLabels - 정수 라벨이 소수로 바뀔 때의 너비 팽창을 사전에 반영한다.
   * @reutrn number maxWidth
   */
  // eslint-disable-next-line no-unused-vars
  getLabelWidthHasMaxLength(notFormattedLabels, chartRect, extraFormattedLabels = []) {
    const labelStyle = Util.getLabelStyle(this.labelStyle);
    const formatted = (notFormattedLabels ?? []).map(label => this.getLabelFormat(label));
    const allLabels = [...formatted, ...extraFormattedLabels];

    return allLabels.reduce((max, formattedLabel) => {
      const width = Util.calcTextSizeCanvas(formattedLabel, labelStyle)?.width ?? 0;
      return Math.max(max, width);
    }, 0);
  }

  /**
   * With range information, calculate how many labels in axis
   * linear type은 scale.linear.js에서 처리
   * @param {object} range    min/max information
   *
   * @returns {object} steps, interval, min/max graph value
   */
  calculateSteps(range) {
    const { maxValue, minValue } = range;
    let { maxSteps } = range;

    let interval = this.getInterval(range);
    let increase = minValue;
    let numberOfSteps;

    while (increase < maxValue) {
      increase += interval;
    }

    const graphMax = increase;
    const graphMin = minValue;
    const graphRange = graphMax - graphMin;

    numberOfSteps = Math.round(graphRange / interval);

    if (maxValue === 1) {
      if (!this.decimalPoint) {
        interval = 1;
        numberOfSteps = 1;
        maxSteps = 1;
      } else if (maxSteps > 2) {
        interval = 0.2;
        numberOfSteps = 5;
        maxSteps = 5;
      } else {
        interval = 0.5;
        numberOfSteps = 2;
        maxSteps = 2;
      }
    }

    if (this.fixedSteps) {
      return {
        steps: numberOfSteps,
        interval,
        graphMin,
        graphMax,
      };
    }

    while (numberOfSteps > maxSteps) {
      interval *= 2;
      numberOfSteps = Math.round(graphRange / interval);
      interval = Math.ceil(graphRange / numberOfSteps);
    }

    if (graphMax - graphMin > numberOfSteps * interval) {
      interval = Math.ceil((graphMax - graphMin) / numberOfSteps);
    }

    return {
      steps: numberOfSteps,
      interval,
      graphMin,
      graphMax,
    };
  }

  /**
   * Draw Axis Title
   *
   * @param {object} chartRect      min/max information
   * @param {object} labelOffset    label offset information
   *
   * @returns {undefined}
   */
  drawAxisTitle(chartRect, labelOffset) {
    const titleOpt = this.title;

    if (!titleOpt?.use || isNaN(titleOpt.fontSize)) {
      return;
    }

    const ctx = this.ctx;
    ctx.save();
    ctx.font = Util.getLabelStyle(titleOpt);
    ctx.fillStyle = titleOpt.color;
    ctx.textAlign = titleOpt.textAlign;

    const axisLinePosition = {
      xLeft: chartRect.x1 + labelOffset.left,
      xRight: chartRect.x2 - labelOffset.right,
      yTop: chartRect.y1,
    };

    let titleXPos;
    let titleYPos;

    const margin = 10;
    if (this.type === 'x') {
      titleXPos = axisLinePosition.xRight;
      titleYPos = chartRect.y2 + titleOpt.fontSize + margin;
    } else {
      titleYPos = axisLinePosition.yTop - titleOpt.fontSize - margin;
      titleXPos = axisLinePosition.xLeft;
    }

    if (titleXPos > 0 && titleYPos > 0) {
      ctx.fillText(titleOpt.text, titleXPos, titleYPos);
    }

    ctx.restore();
  }

  /**
   * Draw axis
   * @param {object} chartRect      min/max information
   * @param {object} labelOffset    label offset information
   * @param {object} stepInfo       label steps information
   * @param {object} hitInfo        hit information
   * @param {object} selectLabelInfo selected label information
   * @param {object} dataLabels     data label information, x axis only
   *
   * @returns {undefined}
   */
  draw(chartRect, labelOffset, stepInfo, hitInfo, selectLabelInfo, dataLabels) {
    const ctx = this.ctx;
    const options = this.options;
    const aPos = {
      x1: chartRect.x1 + labelOffset.left,
      x2: chartRect.x2 - labelOffset.right,
      y1: chartRect.y1 + labelOffset.top,
      y2: chartRect.y2 - labelOffset.bottom,
    };

    const steps = stepInfo.steps;
    const axisMin = stepInfo.graphMin;
    const axisMax = stepInfo.graphMax;
    const stepValue = stepInfo.interval;

    const startPoint = aPos[this.units.rectStart];
    const endPoint = aPos[this.units.rectEnd];
    const offsetPoint = aPos[this.units.rectOffset(this.position)];
    const offsetCounterPoint = aPos[this.units.rectOffsetCounter(this.position)];

    const AXIS_TICK_LENGTH = 5;

    let aliasPixel;

    this.drawAxisTitle(chartRect, labelOffset);

    // label font 설정
    ctx.font = Util.getLabelStyle(this.labelStyle);
    ctx.fillStyle = this.labelStyle.color;

    if (this.type === 'x') {
      ctx.textAlign = 'center';
      ctx.textBaseline = this.position === 'top' ? 'bottom' : 'top';
    } else {
      ctx.textAlign = this.position === 'left' ? 'right' : 'left';
      ctx.textBaseline = 'middle';
    }

    if (this.showAxis) {
      ctx.lineWidth = this.axisLineWidth;
      aliasPixel = Util.aliasPixel(ctx.lineWidth);

      ctx.beginPath();
      ctx.strokeStyle = this.axisLineColor;

      if (this.type === 'x') {
        ctx.moveTo(startPoint, offsetPoint + aliasPixel);
        ctx.lineTo(endPoint, offsetPoint + aliasPixel);
      } else {
        ctx.moveTo(offsetPoint + aliasPixel, startPoint);
        ctx.lineTo(offsetPoint + aliasPixel, endPoint);
      }
      ctx.stroke();
      ctx.closePath();
    }

    if (steps === 0 || axisMin === null) {
      return;
    }

    if (this.labelStyle?.show) {
      const distance = endPoint - startPoint;
      const labelGap = axisMax === axisMin ? distance / steps : distance / (axisMax - axisMin);
      const ticks = [];
      const size = stepInfo.interval;
      let labelCenter = null;
      let linePosition = null;
      let offsetStartPoint = startPoint;
      let axisMinForLabel = axisMin;

      if (this.type === 'x' && options?.axesX[0].flow && dataLabels.length !== steps + 1) {
        const axisMinByMinutes = Math.floor(axisMin / size) * size;
        if (axisMinByMinutes !== +axisMin) {
          axisMinForLabel = axisMinByMinutes + size;
          offsetStartPoint += (distance / (axisMax - axisMin)) * (axisMinForLabel - axisMin);
        }
      }

      ctx.strokeStyle = this.gridLineColor;
      ctx.lineWidth = 1;
      aliasPixel = Util.aliasPixel(ctx.lineWidth);

      let labelText;
      for (let ix = 0; ix <= steps; ix++) {
        ticks[ix] = axisMinForLabel + ix * stepValue;
        // Place each tick at the position of its value so an axis whose span is not a
        // multiple of interval does not draw labels away from their grid lines.
        labelCenter = Math.round(
          axisMax === axisMin
            ? offsetStartPoint + labelGap * ix
            : offsetStartPoint + labelGap * (ticks[ix] - axisMin),
        );

        if (
          labelCenter <= endPoint ||
          this.type !== 'x' ||
          !options?.axesX[0].flow ||
          dataLabels.length === steps + 1
        ) {
          ctx.beginPath();

          const isZeroLine = ticks[ix] === 0;
          if (isZeroLine && this.zeroLineColor) {
            ctx.strokeStyle = this.zeroLineColor;
          } else {
            ctx.strokeStyle = this.gridLineColor;
          }

          linePosition = labelCenter + aliasPixel;
          labelText = this.getLabelFormat(Math.min(axisMax, ticks[ix]), {
            prev: ticks[ix - 1] ?? '',
          });

          const isBlurredLabel =
            this.options?.selectLabel?.use &&
            this.options?.selectLabel?.useLabelOpacity &&
            this.options.horizontal === (this.type === 'y') &&
            selectLabelInfo?.dataIndex?.length &&
            !selectLabelInfo?.label
              .map((t) =>
                this.getLabelFormat(Math.min(axisMax, t), {
                  prev: ticks[ix - 1] ?? '',
                }),
              )
              .includes(labelText);

          let labelColor;
          if (ix === steps && this.lastLabelFontStyle) {
            ctx.font = Util.getLabelStyle(this.lastLabelFontStyle);
            labelColor = this.lastLabelFontStyle.color;
          } else if (ix === 0 && this.firstLabelFontStyle) {
            ctx.font = Util.getLabelStyle(this.firstLabelFontStyle);
            labelColor = this.firstLabelFontStyle.color;
          } else {
            ctx.font = Util.getLabelStyle(this.labelStyle);
            labelColor = this.labelStyle.color;
          }

          let defaultOpacity = 1;

          if (Util.getColorStringType(labelColor) === 'RGBA') {
            defaultOpacity = Util.getOpacity(labelColor);
          }

          ctx.fillStyle = Util.colorStringToRgba(
            labelColor,
            isBlurredLabel ? this.options?.unSelectedOpacity : defaultOpacity,
          );

          let labelPoint;

          if (this.type === 'x') {
            labelPoint = this.position === 'top' ? offsetPoint - 10 : offsetPoint + 10;
            if (options?.brush?.showLabel || !options?.brush) {
              ctx.fillText(this.checkFixWidth(labelText), labelCenter, labelPoint);
            }

            if (
              !isBlurredLabel &&
              options?.selectItem?.showLabelTip &&
              hitInfo?.label &&
              !this.options?.horizontal
            ) {
              const selectedLabel = this.getLabelFormat(
                Math.min(axisMax, hitInfo.label + 0 * stepValue),
              );
              if (selectedLabel === labelText) {
                const height = Math.round(ctx.measureText(this.labelStyle?.fontSize).width);
                Util.showLabelTip({
                  ctx: this.ctx,
                  width: Math.round(ctx.measureText(selectedLabel).width) + 10,
                  height,
                  x: labelCenter,
                  y: labelPoint + (height - 2),
                  borderRadius: 2,
                  arrowSize: 3,
                  text: labelText,
                  backgroundColor: options?.selectItem?.labelTipStyle?.backgroundColor,
                  textColor: options?.selectItem?.labelTipStyle?.textColor,
                });
              }
            }

            if (this.showAxisTick) {
              ctx.beginPath();
              ctx.strokeStyle = this.axisLineColor;
              ctx.moveTo(linePosition, offsetPoint);
              ctx.lineTo(linePosition, offsetPoint + AXIS_TICK_LENGTH);
              ctx.stroke();
              ctx.closePath();
            }

            if ((ix !== 0 || options?.axesX[0].flow) && this.showGrid) {
              ctx.beginPath();
              ctx.strokeStyle = this.gridLineColor;
              ctx.moveTo(linePosition, offsetPoint);
              ctx.lineTo(linePosition, offsetCounterPoint);
              ctx.stroke();
              ctx.closePath();
            }
          } else {
            labelPoint = this.position === 'left' ? offsetPoint - 10 : offsetPoint + 10;
            if (options?.brush?.showLabel || !options?.brush) {
              ctx.fillText(this.checkFixWidth(labelText), labelPoint, labelCenter);
            }

            if (ix === steps) {
              linePosition -= 1;
            }

            if (this.showAxisTick) {
              ctx.beginPath();
              ctx.strokeStyle = this.axisLineColor;
              ctx.moveTo(offsetPoint + (this.axisLineWidth ?? 1), linePosition);
              ctx.lineTo(offsetPoint - AXIS_TICK_LENGTH, linePosition);
              ctx.stroke();
              ctx.closePath();
            }

            if (ix !== 0 && this.showGrid) {
              ctx.beginPath();
              ctx.strokeStyle = this.gridLineColor;
              ctx.moveTo(offsetPoint, linePosition);
              ctx.lineTo(offsetCounterPoint, linePosition);
              ctx.stroke();
              ctx.closePath();
            }
          }
        }
      }
    }

    // plot(line/band/label)은 drawPlots 로 분리 — 여기선 geometry 만 캐시한다.
    // (chart.core.drawPlotPass 가 below(series 아래)/above(series 위·maxTip 아래) 두 번 호출)
    if (this.plotBands?.length || this.plotLines?.length) {
      this._plotGeom = { aPos, axisMin, axisMax, aliasPixel, chartRect, labelOffset };
    }
  }

  /**
   * plotLine/plotBand/label 그리기. draw() 가 캐시한 _plotGeom 으로 그린다.
   * ctx 는 호출부(chart.core.drawPlotPass)가 axis.ctx 로 주입(main=buffer, worker=display).
   * pass 를 주면 layer 가 pass 와 같은 요소만 그리고, 라벨은 'above' pass 에서 job 으로 돌려준다.
   * @param {{pass?: 'below'|'above', layer?: object}} [opt]  미지정이면 모든 요소·라벨을 즉시 그린다
   *
   * @returns {Function[]} 호출부가 모든 축의 band/line 뒤에 실행할 라벨 그리기 job
   */
  drawPlots(opt) {
    const labelJobs = [];
    if (!(this.plotBands?.length || this.plotLines?.length) || !this._plotGeom) {
      return labelJobs;
    }

    const plan = this.getPlotDrawPlan(opt);
    // 라벨은 축 단위로 모아 겹침 판정 후 그린다(drawPlotLabelsTogether)
    const labelDraws = [];

    const { aPos, axisMin, axisMax, aliasPixel, chartRect, labelOffset } = this._plotGeom;
    const xArea = chartRect.chartWidth - (labelOffset.left + labelOffset.right);
    const yArea = chartRect.chartHeight - (labelOffset.top + labelOffset.bottom);
    const padding = aliasPixel + 1;
    const minX = aPos.x1;
    const maxX = aPos.x2 + padding;
    const minY = aPos.y1 - padding; // top
    const maxY = aPos.y2; // bottom
    const bounds = { minX, maxX, minY, maxY };
    if (plan.label !== 'skip') {
      this.plotLabelHitRegions = [];
    }

    this.plotBands?.forEach((plotBand) => {
      const mergedPlotBandOpt = defaultsDeep({}, plotBand, PLOT_BAND_OPTION);
      const {
        from: userDefinedFrom,
        to: userDefinedTo,
        label: labelOpt,
        border,
      } = mergedPlotBandOpt;
      const { from, to, clamped } = this.clampPlotBandRange(
        userDefinedFrom,
        userDefinedTo,
        axisMin,
        axisMax,
      );

      let fromPos;
      let toPos;
      if (this.type === 'x') {
        fromPos = Canvas.calculateX(from, axisMin, axisMax, xArea, minX);
        toPos = Canvas.calculateX(to, axisMin, axisMax, xArea, minX);

        if (fromPos === null || toPos === null) {
          return;
        }

        this.drawPlotBandParts(plan, mergedPlotBandOpt, () => {
          this.drawXPlotBand(fromPos, toPos, minX, maxX, minY, maxY, border, plan);
        });
      } else {
        fromPos = Canvas.calculateY(from, axisMin, axisMax, yArea, maxY);
        toPos = Canvas.calculateY(to, axisMin, axisMax, yArea, maxY);

        if (fromPos === null || toPos === null) {
          return;
        }

        this.drawPlotBandParts(plan, mergedPlotBandOpt, () => {
          this.drawYPlotBand(fromPos, toPos, minX, maxX, minY, maxY, border, plan);
        });
      }

      labelDraws.push(() => {
        this.drawPlotBandLabel(fromPos, toPos, labelOpt, bounds, chartRect, from, to, clamped);
      });
    });

    this.plotLines?.forEach((plotLine) => {
      if (!Number.isFinite(+plotLine.value)) {
        return;
      }

      const mergedPlotLineOpt = defaultsDeep({}, plotLine, PLOT_LINE_OPTION);
      const { value, label: labelOpt } = mergedPlotLineOpt;

      let dataPos;
      if (this.type === 'x') {
        dataPos = Canvas.calculateX(value, axisMin, axisMax, xArea, minX);

        if (dataPos === null) {
          return;
        }

        if (plan.line) {
          this.setPlotLineStyle(mergedPlotLineOpt);
          this.drawXPlotLine(dataPos, minX, maxX, minY, maxY);
        }
      } else {
        dataPos = Canvas.calculateY(value, axisMin, axisMax, yArea, maxY);

        if (dataPos === null) {
          return;
        }

        if (plan.line) {
          this.setPlotLineStyle(mergedPlotLineOpt);
          this.drawYPlotLine(dataPos, minX, maxX, minY, maxY);
        }
      }

      labelDraws.push(() => {
        this.drawPlotLineLabel(dataPos, labelOpt, bounds, chartRect, value);
      });
    });

    if (labelDraws.length) {
      this.runPlotLabel(plan, labelJobs, () => this.drawPlotLabelsTogether(labelDraws));
    }

    return labelJobs;
  }

  /**
   * plotBand from/to 를 축 범위로 자른다. 미지정 끝은 축 끝(axisMin/axisMax)을 쓴다.
   * clamped 는 사용자 값이 축 범위 밖이라 축 끝으로 잘린 경우만 true(값이 축 끝과 같거나 미지정이면 false).
   * @param {number} [userFrom]  사용자 from
   * @param {number} [userTo]    사용자 to
   * @param {number} axisMin     축 최솟값
   * @param {number} axisMax     축 최댓값
   *
   * @returns {{ from: number, to: number, clamped: { from: boolean, to: boolean } }}
   */
  clampPlotBandRange(userFrom, userTo, axisMin, axisMax) {
    const hasFrom = !Util.isNullOrUndefined(userFrom);
    const hasTo = !Util.isNullOrUndefined(userTo);
    return {
      from: hasFrom ? Math.max(userFrom, axisMin) : axisMin,
      to: hasTo ? Math.min(userTo, axisMax) : axisMax,
      clamped: {
        from: hasFrom && userFrom < axisMin,
        to: hasTo && userTo > axisMax,
      },
    };
  }

  /**
   * drawPlots 한 번의 호출에서 그릴 요소를 정한다.
   * pass 가 없으면 모든 요소와 라벨을 즉시 그린다(단일 패스). pass 가 있으면 layer 값이 pass 와 같은
   * 요소만 그리고, 라벨은 'above' pass 에서만 job 으로 미뤄 호출부가 맨 마지막에 그리게 한다.
   * @param {{pass?: 'below'|'above', layer?: object}} [opt]
   *
   * @returns {{bandFill: boolean, bandBorder: boolean, line: boolean, label: string}}
   *   label: 'now'(즉시) | 'defer'(job 반환) | 'skip'(그리지 않음)
   */
  getPlotDrawPlan({ pass, layer } = {}) {
    if (!pass) {
      return { bandFill: true, bandBorder: true, line: true, label: 'now' };
    }

    return {
      bandFill: layer?.bandFill === pass,
      bandBorder: layer?.bandBorder === pass,
      line: layer?.line === pass,
      label: pass === 'above' ? 'defer' : 'skip',
    };
  }

  /**
   * plotBand 의 fill/border 중 이번 pass 에 해당하는 부분이 있을 때만 스타일을 걸고 그린다.
   * @param {object} plan              getPlotDrawPlan 결과
   * @param {object} mergedPlotBandOpt plotBand 옵션(기본값 병합)
   * @param {Function} draw            drawXPlotBand/drawYPlotBand 호출
   *
   * @returns {undefined}
   */
  drawPlotBandParts(plan, mergedPlotBandOpt, draw) {
    if (!plan.bandFill && !plan.bandBorder) {
      return;
    }

    this.setPlotBandStyle(mergedPlotBandOpt);
    draw();
  }

  /**
   * plot 라벨을 plan 에 따라 즉시 그리거나 job 으로 모은다.
   * @param {object} plan          getPlotDrawPlan 결과
   * @param {Function[]} labelJobs 미룬 라벨 job 목록
   * @param {Function} draw        라벨 그리기
   *
   * @returns {undefined}
   */
  runPlotLabel(plan, labelJobs, draw) {
    if (plan.label === 'now') {
      draw();
    } else if (plan.label === 'defer') {
      labelJobs.push(draw);
    }
  }

  /**
   * Set plot line style
   * @param {object} plotLine      plotLine Options
   *
   * @returns {undefined}
   */
  setPlotLineStyle(plotLine) {
    const ctx = this.ctx;
    const { color, lineWidth } = plotLine;

    ctx.beginPath();
    ctx.save();
    ctx.lineWidth = lineWidth;
    ctx.strokeStyle = color;
    ctx.setLineDash(plotLine.segments ?? []);
  }

  /**
   * Set plot band style
   * @param {object} plotBand      plotBand Options
   *
   * @returns {undefined}
   */
  setPlotBandStyle(plotBand) {
    const ctx = this.ctx;
    const { color } = plotBand;

    ctx.beginPath();
    ctx.save();
    ctx.fillStyle = color;
  }

  /**
   * Draw X Plot band
   * @param {number} fromDataX     From data's X Position
   * @param {number} toDataX       To data's X Position
   * @param {number} minX          Min X Position
   * @param {number} maxX          Max X Position
   * @param {number} minY          Min Y Position
   * @param {number} maxY          Max Y Position
   * @param {object} [border]      band border 옵션
   * @param {object} [parts]       {bandFill, bandBorder} — false 인 부분은 그리지 않는다(미지정 시 모두)
   *
   * @returns {undefined}
   */
  drawXPlotBand(fromDataX, toDataX, minX, maxX, minY, maxY, border, parts) {
    const ctx = this.ctx;

    if (!Number.isFinite(fromDataX) || !Number.isFinite(toDataX)) {
      ctx.closePath();
      ctx.restore();
      return;
    }

    ctx.moveTo(fromDataX, minY);
    ctx.lineTo(fromDataX, maxY);
    ctx.lineTo(toDataX, maxY);
    ctx.lineTo(toDataX, minY);
    ctx.lineTo(fromDataX, minY);

    if (parts?.bandFill !== false) {
      ctx.fill();
    }

    if (parts?.bandBorder !== false) {
      this.drawPlotBandBorder(border, [
        [fromDataX, minY, fromDataX, maxY],
        [toDataX, minY, toDataX, maxY],
      ]);
    }

    ctx.restore();
    ctx.closePath();
  }

  /**
   * Draw X Plot line
   * @param {number} dataX         Data's X Position
   * @param {number} minX          Min X Position
   * @param {number} maxX          Max X Position
   * @param {number} minY          Min Y Position
   * @param {number} maxY          Max Y Position
   *
   * @returns {undefined}
   */
  drawXPlotLine(dataX, minX, maxX, minY, maxY) {
    const ctx = this.ctx;

    if (!Number.isFinite(dataX) || dataX < minX || dataX > maxX) {
      ctx.closePath();
      ctx.restore();
      return;
    }

    let dataXPos = dataX;
    dataXPos += Util.aliasPixel(ctx.lineWidth);

    ctx.moveTo(dataXPos, maxY);
    ctx.lineTo(dataXPos, minY);

    ctx.stroke();
    ctx.restore();
    ctx.closePath();
  }

  /**
   * Draw Y Plot line
   * @param {number} dataY         Data's Y Position
   * @param {number} minX          Min X Position
   * @param {number} maxX          Max X Position
   * @param {number} minY          Min Y Position
   * @param {number} maxY          Max Y Position
   *
   * @returns {undefined}
   */
  drawYPlotLine(dataY, minX, maxX, minY, maxY) {
    const ctx = this.ctx;

    if (!Number.isFinite(dataY) || dataY > maxY || dataY < minY) {
      ctx.closePath();
      ctx.restore();
      return;
    }

    let dataYPos = dataY;
    dataYPos += Util.aliasPixel(ctx.lineWidth);

    ctx.moveTo(minX, dataYPos);
    ctx.lineTo(maxX, dataYPos);

    ctx.stroke();
    ctx.restore();
    ctx.closePath();
  }

  /**
   * Draw Y Plot band
   * @param {number} fromDataY     From data's Y Position (bottom)
   * @param {number} toDataY       To data's Y Position (top)
   * @param {number} minX          Min X Position
   * @param {number} maxX          Max X Position
   * @param {number} minY          Min Y Position
   * @param {number} maxY          Max Y Position
   * @param {object} [border]      band border 옵션
   * @param {object} [parts]       {bandFill, bandBorder} — false 인 부분은 그리지 않는다(미지정 시 모두)
   *
   * @returns {undefined}
   */
  drawYPlotBand(fromDataY, toDataY, minX, maxX, minY, maxY, border, parts) {
    const ctx = this.ctx;

    if (!Number.isFinite(fromDataY) || !Number.isFinite(toDataY)) {
      ctx.closePath();
      ctx.restore();
      return;
    }

    ctx.moveTo(minX, fromDataY);
    ctx.lineTo(minX, toDataY);
    ctx.lineTo(maxX, toDataY);
    ctx.lineTo(maxX, fromDataY);
    ctx.lineTo(minX, fromDataY);

    if (parts?.bandFill !== false) {
      ctx.fill();
    }

    if (parts?.bandBorder !== false) {
      this.drawPlotBandBorder(border, [
        [minX, fromDataY, maxX, fromDataY],
        [minX, toDataY, maxX, toDataY],
      ]);
    }

    ctx.restore();
    ctx.closePath();
  }

  /**
   * Stroke plot band's start/end edges with the given border style
   * @param {object|null} border   { color, width, segments }
   * @param {Array<number[]>} edges  각 edge 의 [x1, y1, x2, y2]
   *
   * @returns {undefined}
   */
  drawPlotBandBorder(border, edges) {
    if (!border || !(border.width > 0)) {
      return;
    }

    const ctx = this.ctx;
    ctx.save();
    ctx.beginPath();
    ctx.strokeStyle = border.color ?? '#000000';
    ctx.lineWidth = border.width;
    ctx.setLineDash(border.segments ?? []);

    edges.forEach(([x1, y1, x2, y2]) => {
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
    });

    ctx.stroke();
    ctx.restore();
  }

  /**
   * plot 라벨에 표시할 값 1개를 포맷한다(라벨 valueFormatter 우선, 없으면 축 formatter).
   * valueFormatter 계약은 (value) => string. 단, return 누락 등으로 null/undefined 를 반환하면
   * 리터럴 "null"/"undefined" 가 라벨에 그려지므로 축 formatter 로 폴백한다.
   * (number 등 그 외 반환값은 String() 으로 변환해 계산 결과를 살린다 — 축 formatter 폴백 아님)
   * @param {object} labelOpt  기본값이 병합된 라벨 옵션
   * @param {number} value     표시할 값
   *
   * @returns {string} 표시할 값이 없으면 ''
   */
  formatPlotLabelValue(labelOpt, value) {
    if (Util.isNullOrUndefined(value) || !Number.isFinite(+value)) {
      return '';
    }

    if (typeof labelOpt.valueFormatter === 'function') {
      const custom = labelOpt.valueFormatter(value);
      return custom == null ? String(this.getLabelFormat(value)) : String(custom);
    }

    return String(this.getLabelFormat(value));
  }

  /**
   * get normalized options for plot label
   * @param {object} chartRect     chartRect
   * @param {object} labelOpt      plotLine label Options
   * @param {number|number[]} [value]  표시할 임계값(축 formatter 적용). null 이면 value 미표기.
   *                               [작은 값, 큰 값] 이면 plotBand 두 경계를 합친 "작은 값~큰 값"
   *
   * @returns {object}
   */
  getNormalizedLabelOptions(chartRect, labelOpt, value = null) {
    const merged = defaultsDeep({}, labelOpt, PLOT_LINE_LABEL_OPTION);

    const ctx = this.ctx;
    const { maxWidth, responsive } = merged;
    const fontSize = merged.fontSize > 20 ? 20 : merged.fontSize;

    // 반응형 3단계 판정 (plot 너비 기준)
    const plotWidth = chartRect.chartWidth;
    const valueOnlyBelow = responsive?.valueOnlyBelow;
    const hideBelow = responsive?.hideBelow;
    const hidden = !Util.isNullOrUndefined(hideBelow) && plotWidth < hideBelow;
    const valueOnly =
      !hidden && !Util.isNullOrUndefined(valueOnlyBelow) && plotWidth < valueOnlyBelow;

    // 텍스트 결정 (alias=text, value=라벨 valueFormatter 우선, 없으면 축 formatter)
    const aliasText = merged.text != null ? String(merged.text) : '';
    // 값 범위([작은 값, 큰 값])는 각 값을 따로 포맷해 구분자로 잇는다. 포맷 결과가 같으면
    // (두께 0 밴드, 반올림하는 formatter 등) 같은 값을 두 번 찍지 않고 하나만 쓴다.
    const isRange = Array.isArray(value);
    let formattedValue = '';
    if (merged.showValue) {
      formattedValue = isRange
        ? [...new Set(value.map((v) => this.formatPlotLabelValue(merged, v)).filter((t) => t))]
          .join(PLOT_BAND_RANGE_SEPARATOR)
        : this.formatPlotLabelValue(merged, value);
    }
    const fullLabel = [aliasText, formattedValue].filter((t) => t).join(' ');

    let label;
    if (merged.showValue) {
      label = valueOnly ? formattedValue : fullLabel;
    } else {
      label = aliasText;
    }

    // 정확한 폭 측정을 위해 라벨 폰트를 먼저 적용 (save/restore 로 부수효과 차단)
    ctx.save();
    ctx.font = Util.getLabelStyle({ ...merged, fontSize });
    let displayLabel = label;
    let labelWidth = maxWidth ?? ctx.measureText(displayLabel).width;

    const plotLabelAreaWidth =
      this.type === 'y' ? chartRect.width - chartRect.chartWidth : (maxWidth ?? chartRect.width);

    if (
      merged.position === 'outside' &&
      plotLabelAreaWidth < ctx.measureText(displayLabel).width &&
      merged.textOverflow === 'ellipsis'
    ) {
      displayLabel = Util.truncateLabelWithEllipsis(label, plotLabelAreaWidth, ctx);
      labelWidth = ctx.measureText(displayLabel).width;
    }
    ctx.restore();

    // padding: number(단축) 또는 { top, right, bottom, left }(차트 padding·tooltip rowPadding 과 동일 형식)
    const defaultPad = fontSize / 4;
    const padOpt = merged.padding;
    let padTop = defaultPad;
    let padRight = defaultPad;
    let padBottom = defaultPad;
    let padLeft = defaultPad;
    if (typeof padOpt === 'number') {
      padTop = padOpt;
      padRight = padOpt;
      padBottom = padOpt;
      padLeft = padOpt;
    } else if (padOpt && typeof padOpt === 'object') {
      padTop = padOpt.top ?? defaultPad;
      padRight = padOpt.right ?? defaultPad;
      padBottom = padOpt.bottom ?? defaultPad;
      padLeft = padOpt.left ?? defaultPad;
    }

    return {
      ...merged,
      label: displayLabel,
      fontSize,
      labelWidth,
      padTop,
      padRight,
      padBottom,
      padLeft,
      lineGap: merged.gap != null ? merged.gap : defaultPad + 2, // 임계선↔박스 간격(gap 옵션 우선)
      borderRadius: Math.max(0, merged.borderRadius ?? 0),
      hidden,
      valueOnly,
      // value-only hover tooltip 에 표시할 원본 텍스트. 합친 라벨은 값 범위까지 넣은 전체 텍스트
      hoverText: isRange && aliasText ? fullLabel : aliasText,
    };
  }

  /**
   * Calculate position of plot band's label
   * @param {object} fromPos       from data position
   * @param {object} toPos         to data position
   * @param {object} labelOpt      label options
   * @param {object} maxX          max x position
   * @param {object} minY          min y position
   *
   * @returns {object}
   */
  getPlotBandLabelPosition(fromPos, toPos, labelOpt, bounds) {
    const { fontSize, labelWidth, padTop, padRight, padBottom, padLeft, position } = labelOpt;
    const { maxX } = bounds;

    if (fontSize <= 0) {
      return null;
    }

    const center = (fromPos + toPos) / 2;

    // X축(세로 밴드): 단일 라벨은 항상 plot 위(top), 밴드 중앙 기준 textAlign
    if (this.type === 'x') {
      return this.computeTopLabelBox(center, labelOpt, bounds);
    }

    // Y축 plot 안 배치: 밴드 중앙을 선처럼 취급
    if (position === 'innerStart' || position === 'innerEnd') {
      return this.computeInnerLabelBox(center, labelOpt, bounds);
    }

    // Y축 기존 바깥(우측 여백): plot 우측 끝(maxX) 바로 바깥에 박스를 두고 텍스트는 박스 안 중앙 정렬.
    const boxWidth = labelWidth + padLeft + padRight;
    const boxHeight = fontSize + padTop + padBottom;
    const left = maxX + padLeft;
    const right = left + boxWidth;
    let anchorY;
    switch (labelOpt.verticalAlign) {
      case 'top':
        anchorY = toPos;
        break;
      case 'bottom':
        anchorY = fromPos;
        break;
      case 'middle':
      default:
        anchorY = (fromPos + toPos) / 2;
        break;
    }
    const top = anchorY - boxHeight / 2;
    const bottom = anchorY + boxHeight / 2;

    return {
      textX: left + padLeft + labelWidth / 2,
      textY: top + padTop + fontSize / 2,
      textAlign: 'center',
      textBaseline: 'middle',
      box: { left, top, right, bottom },
      pointerEdge: 'left',
    };
  }

  /**
   * Calculate position of plot line's label
   * @param {object} dataPos       data position
   * @param {object} labelOpt      label options
   * @param {object} maxX          max x position
   * @param {object} minY          min y position
   *
   * @returns {undefined}
   */
  getPlotLineLabelPosition(dataPos, labelOpt, bounds) {
    const { fontSize, labelWidth, padTop, padRight, padBottom, padLeft, position } = labelOpt;
    const { maxX } = bounds;

    if (fontSize <= 0) {
      return null;
    }

    // X축(세로선): 항상 plot 위(top) + textAlign(좌/센터/우). position/verticalAlign 무시
    if (this.type === 'x') {
      return this.computeTopLabelBox(dataPos, labelOpt, bounds);
    }

    // Y축 plot 안 배치
    if (position === 'innerStart' || position === 'innerEnd') {
      return this.computeInnerLabelBox(dataPos, labelOpt, bounds);
    }

    // Y축 기존 바깥(우측 여백): plot 우측 끝(maxX) 바로 바깥에 박스를 두고 텍스트는 박스 안 중앙 정렬.
    // (textAlign:'left' + textX=maxX+labelWidth 는 텍스트가 박스를 넘어 우측 여백 밖으로 나가 안 보였음)
    // 박스가 plot 위/아래 밖으로 나가면 선 반대쪽으로 뒤집는다(fitLabelInBounds).
    const boxWidth = labelWidth + padLeft + padRight;
    const boxHeight = fontSize + padTop + padBottom;
    const left = maxX + padLeft;
    const right = left + boxWidth;
    const layout = (opt) => {
      let top;
      let bottom;
      switch (opt.verticalAlign) {
        case 'top': // 선 위
          bottom = dataPos;
          top = bottom - boxHeight;
          break;
        case 'bottom': // 선 아래
          top = dataPos;
          bottom = top + boxHeight;
          break;
        case 'middle':
        default:
          top = dataPos - boxHeight / 2;
          bottom = dataPos + boxHeight / 2;
          break;
      }

      return {
        textX: left + padLeft + labelWidth / 2,
        textY: top + padTop + fontSize / 2,
        textAlign: 'center',
        textBaseline: 'middle',
        box: { left, top, right, bottom },
        pointerEdge: 'left',
      };
    };

    return this.fitLabelInBounds(layout, labelOpt, bounds, 'verticalAlign');
  }

  /**
   * 라벨 박스가 plot 영역(bounds) 밖으로 나가면 선의 반대쪽으로 뒤집은 배치를 돌려준다.
   * - 'verticalAlign'(가로선): top↔bottom, 판정은 minY/maxY.
   * - 'textAlign'(세로선): left↔right, 판정은 minX/maxX.
   * 뒤집어도 영역 밖(영역이 라벨보다 작은 등)이거나 middle/center 처럼 반대쪽이 없으면 원래 배치를 유지한다.
   * @param {Function} layout   (labelOpt) => positions
   * @param {object}   labelOpt 정규화된 라벨 옵션
   * @param {object}   bounds   { minX, maxX, minY, maxY, fitArea? } — fitArea 가 있으면 판정에 쓴다
   * @param {string}   key      'verticalAlign' | 'textAlign'
   *
   * @returns {object} positions
   */
  fitLabelInBounds(layout, labelOpt, bounds, key) {
    // 판정 영역: 그리기용 bounds 와 경계 좌표 기준이 다른 스케일(StepScale)은 fitArea 를 넘긴다
    const area = bounds.fitArea ?? bounds;
    const positions = layout(labelOpt);
    const opposite = PLOT_LABEL_FLIP[key]?.[labelOpt[key]];
    if (!opposite || isLabelBoxInBounds(positions.box, area, key)) {
      return positions;
    }

    const flipped = layout({ ...labelOpt, [key]: opposite });
    if (!isLabelBoxInBounds(flipped.box, area, key)) {
      return positions;
    }
    // 다른 plot 라벨과 겹치면 되돌릴 수 있도록 원래 배치를 함께 넘긴다(resolvePlotLabelOverlaps)
    return { ...flipped, unflipped: positions };
  }

  /**
   * X축 plot 라벨 박스 레이아웃 계산 — 항상 plot 위(top)에 배치하고 세로선(lineX) 기준
   * textAlign(좌/센터/우)으로 가로 정렬한다. 꼬리(pointer)는 아래로, 끝은 선(lineX)을 가리킨다.
   * @param {number} lineX     세로 임계선 x 좌표
   * @param {object} labelOpt  정규화된 라벨 옵션
   * @param {object} bounds    { minX, maxX, minY, maxY }
   *
   * @returns {object}
   */
  computeTopLabelBox(lineX, labelOpt, bounds) {
    // textAlign left/right 박스가 plot 좌/우 밖으로 나가면 선 반대쪽으로 뒤집는다.
    return this.fitLabelInBounds(
      (opt) => this.layoutTopLabelBox(lineX, opt, bounds),
      labelOpt,
      bounds,
      'textAlign',
    );
  }

  /**
   * computeTopLabelBox 의 배치 계산(영역 판정 없음).
   * @param {number} lineX     세로 임계선 x 좌표
   * @param {object} labelOpt  정규화된 라벨 옵션
   * @param {object} bounds    { minX, maxX, minY, maxY }
   *
   * @returns {object}
   */
  layoutTopLabelBox(lineX, labelOpt, bounds) {
    const { labelWidth, fontSize, padTop, padRight, padBottom, padLeft, textAlign } = labelOpt;
    const { minY } = bounds;
    const boxWidth = labelWidth + padLeft + padRight;
    const boxHeight = fontSize + padTop + padBottom;
    // 박스 하단을 plot 상단 위로 띄워 꼬리 공간 확보. X축 라벨은 선에 조금 더 가깝게 내림.
    // gap 옵션 지정 시 그 값을, 아니면 기본 2px.
    const topGap = labelOpt.gap != null ? labelOpt.gap : 2;
    const bottom = minY - topGap;
    const top = bottom - boxHeight;

    // 좌/우 정렬 시 박스 모서리를 세로선에 바로 붙여 꼬리가 짧고 곧게 떨어지도록 한다.
    // (gap 만큼 띄우면 꼬리 밑변이 borderRadius+halfBase 인셋까지 밀려 길고 가늘게 슬랜트됨)
    const sideGap = 0;

    let left;
    let right;
    switch (textAlign) {
      case 'left': // 선 왼쪽
        right = lineX - sideGap;
        left = right - boxWidth;
        break;
      case 'right': // 선 오른쪽
        left = lineX + sideGap;
        right = left + boxWidth;
        break;
      default: // center
        left = lineX - boxWidth / 2;
        right = lineX + boxWidth / 2;
        break;
    }

    return {
      textX: left + padLeft + labelWidth / 2,
      textY: top + padTop + fontSize / 2,
      textAlign: 'center',
      textBaseline: 'middle',
      box: { left, top, right, bottom },
      pointerEdge: 'bottom',
      pointerTipX: lineX, // 꼬리 끝이 세로선을 가리킴
    };
  }

  /**
   * plot 안(좌/우 끝) 라벨 박스 레이아웃 계산.
   * 임계선(가로 또는 세로)을 기준으로 박스를 plot 안쪽 좌/우 끝에 배치하고 텍스트를 중앙 정렬한다.
   * @param {number} linePos   임계선 위치(type y → y좌표, type x → x좌표)
   * @param {object} labelOpt  정규화된 라벨 옵션
   * @param {object} bounds    { minX, maxX, minY, maxY }
   *
   * @returns {object}
   */
  computeInnerLabelBox(linePos, labelOpt, bounds) {
    // 박스가 plot 밖으로 나가면 선 반대쪽으로 뒤집는다(가로선 verticalAlign, 세로선 textAlign).
    // 꼬리 방향(pointerEdge)도 뒤집힌 정렬 기준으로 다시 계산된다.
    return this.fitLabelInBounds(
      (opt) => this.layoutInnerLabelBox(linePos, opt, bounds),
      labelOpt,
      bounds,
      this.type === 'x' ? 'textAlign' : 'verticalAlign',
    );
  }

  /**
   * computeInnerLabelBox 의 배치 계산(영역 판정 없음).
   * @param {number} linePos   임계선 위치(type y → y좌표, type x → x좌표)
   * @param {object} labelOpt  정규화된 라벨 옵션
   * @param {object} bounds    { minX, maxX, minY, maxY }
   *
   * @returns {object}
   */
  layoutInnerLabelBox(linePos, labelOpt, bounds) {
    const {
      labelWidth,
      fontSize,
      padTop,
      padRight,
      padBottom,
      padLeft,
      lineGap: gap,
      position,
      verticalAlign,
      textAlign,
    } = labelOpt;
    const { minX, maxX, minY, maxY } = bounds;
    const boxWidth = labelWidth + padLeft + padRight;
    const boxHeight = fontSize + padTop + padBottom;

    let left;
    let top;
    let right;
    let bottom;

    if (this.type === 'x') {
      // 세로 임계선: innerStart=상단, innerEnd=하단
      if (position === 'innerEnd') {
        bottom = maxY - gap;
        top = bottom - boxHeight;
      } else {
        top = minY + gap;
        bottom = top + boxHeight;
      }

      switch (textAlign) {
        case 'left':
          left = linePos + gap;
          right = left + boxWidth;
          break;
        case 'right':
          right = linePos - gap;
          left = right - boxWidth;
          break;
        default:
          left = linePos - boxWidth / 2;
          right = linePos + boxWidth / 2;
          break;
      }
    } else {
      // 가로 임계선: innerStart=좌측, innerEnd=우측
      if (position === 'innerEnd') {
        right = maxX - gap;
        left = right - boxWidth;
      } else {
        left = minX + gap;
        right = left + boxWidth;
      }

      switch (verticalAlign) {
        case 'top':
          bottom = linePos - gap;
          top = bottom - boxHeight;
          break;
        case 'bottom':
          top = linePos + gap;
          bottom = top + boxHeight;
          break;
        default:
          top = linePos - boxHeight / 2;
          bottom = linePos + boxHeight / 2;
          break;
      }
    }

    // 말풍선 꼬리 방향(자동): 선의 반대편 박스 변에서 선을 향해
    let pointerEdge;
    if (this.type === 'x') {
      pointerEdge = position === 'innerEnd' ? 'top' : 'bottom';
    } else if (verticalAlign === 'top') {
      pointerEdge = 'bottom';
    } else if (verticalAlign === 'bottom') {
      pointerEdge = 'top';
    } else {
      pointerEdge = null; // middle: 박스가 선 위에 걸침 → 꼬리 없음
    }

    return {
      // 텍스트는 padding 을 제외한 content 영역 중앙에 정렬
      textX: left + padLeft + labelWidth / 2,
      textY: top + padTop + fontSize / 2,
      textAlign: 'center',
      textBaseline: 'middle',
      box: { left, top, right, bottom },
      pointerEdge,
    };
  }

  /**
   * Calculate Values for drawing label
   * @param {object} labelOptions  plot line Label Options
   * @param {object} positions     x, y Position
   *
   * @returns {undefined}
   */
  drawPlotLabel(labelOptions, positions) {
    if (!positions) {
      return;
    }

    const { textX, textY, textAlign = 'left', textBaseline = 'alphabetic', box } = positions;
    const {
      label,
      fontSize,
      fontColor,
      fillColor,
      lineColor,
      lineWidth,
      borderRadius = 0,
    } = labelOptions;

    if (fontSize <= 0 || !box) {
      return;
    }

    const { left, top, right, bottom } = box;
    const ctx = this.ctx;
    ctx.save();
    ctx.beginPath();
    ctx.font = Util.getLabelStyle(labelOptions);
    ctx.setLineDash([]);

    ctx.fillStyle = fillColor;
    ctx.strokeStyle = lineColor;
    ctx.lineWidth = lineWidth;

    const radius = Math.min(borderRadius, Math.abs(right - left) / 2, Math.abs(bottom - top) / 2);
    if (radius > 0) {
      ctx.moveTo(left + radius, top);
      ctx.lineTo(right - radius, top);
      ctx.arcTo(right, top, right, top + radius, radius);
      ctx.lineTo(right, bottom - radius);
      ctx.arcTo(right, bottom, right - radius, bottom, radius);
      ctx.lineTo(left + radius, bottom);
      ctx.arcTo(left, bottom, left, bottom - radius, radius);
      ctx.lineTo(left, top + radius);
      ctx.arcTo(left, top, left + radius, top, radius);
      ctx.closePath();
    } else {
      ctx.moveTo(left, bottom);
      ctx.lineTo(left, top);
      ctx.lineTo(right, top);
      ctx.lineTo(right, bottom);
      ctx.lineTo(left, bottom);
    }
    ctx.fill();

    if (lineWidth > 0) {
      ctx.stroke();
    }

    // 말풍선 꼬리(pointer): positions.pointerEdge 방향으로 박스와 이어 그린다 (색=pointer.color ?? fillColor)
    if (labelOptions.pointer?.show && positions.pointerEdge) {
      this.drawLabelPointer(
        box,
        positions.pointerEdge,
        labelOptions.pointer.color ?? fillColor,
        lineColor,
        lineWidth,
        positions.pointerTipX,
        radius,
      );
    }

    ctx.fillStyle = fontColor;
    ctx.textAlign = textAlign;
    ctx.textBaseline = textBaseline;
    ctx.fillText(label, textX, textY);
    ctx.closePath();
    ctx.restore();

    // #6 value-only 상태 + showTextOnHover.use + 원본 텍스트가 있을 때 hover hit 영역 수집
    if (labelOptions.valueOnly && labelOptions.showTextOnHover?.use && labelOptions.hoverText) {
      if (!this.plotLabelHitRegions) {
        this.plotLabelHitRegions = [];
      }
      this.plotLabelHitRegions.push({
        x: Math.min(left, right),
        y: Math.min(top, bottom),
        width: Math.abs(right - left),
        height: Math.abs(bottom - top),
        text: labelOptions.hoverText,
        style: labelOptions.showTextOnHover,
      });
    }
  }

  /**
   * 라벨 박스 말풍선 꼬리(삼각형)를 edge 방향으로 그린다. 밑변은 박스 변과 겹쳐 같은 색으로 합쳐지고,
   * 테두리(lineWidth>0)가 있으면 두 빗변만 stroke 한다. 크기는 고정.
   * @param {object} box        { left, top, right, bottom }
   * @param {string} edge       'top' | 'bottom' | 'left' | 'right'
   * @param {string} fillColor  꼬리 채움색
   * @param {string} lineColor  테두리색
   * @param {number} lineWidth  테두리 두께
   * @param {number} [aimX]     top/bottom 꼬리가 가리킬 x(선 위치). 미지정 시 박스 중앙
   *
   * @returns {undefined}
   */
  drawLabelPointer(box, edge, fillColor, lineColor, lineWidth, aimX, radius = 0) {
    const ctx = this.ctx;
    // maxTip 화살표(arrowSize=4, element.tip.js)와 동일한 크기로 맞춤
    const height = 4; // 꼬리 높이(고정, = maxTip arrowSize)
    const halfBase = 4; // 꼬리 밑변 절반(고정, = maxTip arrowSize)
    const cx = (box.left + box.right) / 2;
    const cy = (box.top + box.bottom) / 2;
    // 둥근 모서리(borderRadius)를 침범하지 않도록 밑변 중심을 radius+halfBase 만큼 모서리에서 띄운다(maxTip 방식)
    const insetX = Math.min(radius + halfBase, (box.right - box.left) / 2);
    const insetY = Math.min(radius + halfBase, (box.bottom - box.top) / 2);
    const aim = aimX != null ? aimX : cx;
    const baseCx = Math.max(box.left + insetX, Math.min(box.right - insetX, aim));
    const baseCy = Math.max(box.top + insetY, Math.min(box.bottom - insetY, cy));

    let ax;
    let ay;
    let bx;
    let by;
    let tipX;
    let tipY;
    switch (edge) {
      case 'top':
        ax = baseCx - halfBase;
        ay = box.top;
        bx = baseCx + halfBase;
        by = box.top;
        tipX = aim;
        tipY = box.top - height;
        break;
      case 'left':
        ax = box.left;
        ay = baseCy - halfBase;
        bx = box.left;
        by = baseCy + halfBase;
        tipX = box.left - height;
        tipY = baseCy;
        break;
      case 'right':
        ax = box.right;
        ay = baseCy - halfBase;
        bx = box.right;
        by = baseCy + halfBase;
        tipX = box.right + height;
        tipY = baseCy;
        break;
      case 'bottom':
      default:
        ax = baseCx - halfBase;
        ay = box.bottom;
        bx = baseCx + halfBase;
        by = box.bottom;
        tipX = aim;
        tipY = box.bottom + height;
        break;
    }

    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(tipX, tipY);
    ctx.lineTo(bx, by);
    ctx.closePath();
    ctx.fillStyle = fillColor;
    ctx.fill();

    if (lineWidth > 0) {
      // 밑변(박스와 겹침)은 제외하고 두 빗변만 stroke
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(tipX, tipY);
      ctx.lineTo(bx, by);
      ctx.strokeStyle = lineColor;
      ctx.lineWidth = lineWidth;
      ctx.stroke();
    }
  }

  /**
   * plotLine 라벨 1개 렌더 (정규화 → 위치 계산 → 그리기). 밴드 모서리에도 재사용된다.
   * @param {number} dataPos   임계선 위치(px)
   * @param {object} labelOpt  라벨 옵션
   * @param {object} bounds    { minX, maxX, minY, maxY }
   * @param {object} chartRect chartRect
   * @param {number} [value]   표시할 값(축 formatter 적용)
   *
   * @returns {undefined}
   */
  drawPlotLineLabel(dataPos, labelOpt, bounds, chartRect, value = null) {
    this.emitPlotLabel(this.preparePlotLineLabel(dataPos, labelOpt, bounds, chartRect, value));
  }

  /**
   * 계산된 라벨 1개를 내보낸다. drawPlotLabelsTogether 안이면 모아 두고(겹침 판정 후 일괄
   * 그리기), 아니면 바로 그린다.
   * @param {{ opts: object, positions: object }|null} item
   *
   * @returns {undefined}
   */
  emitPlotLabel(item) {
    if (!item) {
      return;
    }
    if (this._plotLabelCollector) {
      this._plotLabelCollector.push(item);
    } else {
      this.drawPlotLabel(item.opts, item.positions);
    }
  }

  /**
   * 한 축의 plot 라벨을 모두 계산한 뒤, 영역 보정으로 뒤집힌 라벨이 다른 라벨과 겹치면
   * 뒤집기를 취소하고(resolvePlotLabelOverlaps) 원래 순서대로 그린다.
   * `_plotLabelSink`(chart.core.drawPlotPass 가 모든 축에 같은 배열로 설정)가 있으면 그리지 않고
   * 넘겨, 여러 축의 라벨을 함께 판정하게 한다.
   * @param {Function[]} draws  drawPlotBandLabel / drawPlotLineLabel 을 부르는 함수들(그리기 순서)
   *
   * @returns {undefined}
   */
  drawPlotLabelsTogether(draws) {
    const items = [];
    this._plotLabelCollector = items;
    try {
      draws.forEach((draw) => draw());
    } finally {
      this._plotLabelCollector = null;
    }
    items.forEach((item) => {
      item.axis = this;
    });
    if (this._plotLabelSink) {
      this._plotLabelSink.push(...items);
      return;
    }
    this.resolvePlotLabelOverlaps(items);
    items.forEach((item) => this.drawPlotLabel(item.opts, item.positions));
  }

  /**
   * plotLine 라벨 1개의 정규화 옵션과 배치를 계산한다(그리지 않음).
   * @param {number} dataPos   임계선 위치(px)
   * @param {object} labelOpt  라벨 옵션
   * @param {object} bounds    { minX, maxX, minY, maxY }
   * @param {object} chartRect chartRect
   * @param {number|number[]} [value]  표시할 값(축 formatter 적용). [작은 값, 큰 값] 이면 값 범위
   *
   * @returns {{ opts: object, positions: object }|null} 그리지 않는 라벨이면 null
   */
  preparePlotLineLabel(dataPos, labelOpt, bounds, chartRect, value = null) {
    if (!labelOpt?.show) {
      return null;
    }

    const opts = this.getNormalizedLabelOptions(chartRect, labelOpt, value);
    if (opts.hidden) {
      return null;
    }

    return { opts, positions: this.getPlotLineLabelPosition(dataPos, opts, bounds) };
  }

  /**
   * plotBand 라벨 렌더. showValue 면 from·to 양 끝에 각각, 아니면 단일 라벨.
   * 양 끝 라벨을 영역 안에 서로 겹치지 않게 둘 수 없으면(isBandLabelPairCramped) 큰 값 경계
   * 자리에 "작은 값~큰 값" 라벨 하나만 그린다(우선순위: 영역 안 > 겹치지 않음 > 값을 따로 표시).
   * 합친 라벨이 영역 안 어디에도 들어가지 않으면 합치지 않는다.
   * @param {number} fromPos    from edge 위치(px)
   * @param {number} toPos      to edge 위치(px)
   * @param {object} labelOpt   라벨 옵션
   * @param {object} bounds     { minX, maxX, minY, maxY }
   * @param {object} chartRect  chartRect
   * @param {number} fromValue  from edge 값
   * @param {number} toValue    to edge 값
   * @param {object} [clamped]  { from, to } — 사용자 값이 축 범위 밖이라 축 끝으로 잘린 edge.
   *                            label.hideClampedValue 면 잘린 edge 의 값 라벨을 그리지 않는다.
   *
   * @returns {undefined}
   */
  drawPlotBandLabel(fromPos, toPos, labelOpt, bounds, chartRect, fromValue, toValue, clamped) {
    if (!labelOpt?.show) {
      return;
    }

    if (labelOpt.showValue) {
      // 밴드 두 모서리 라벨은 자동 바깥쪽 배치.
      // Y축: 작은 값=선 아래(bottom)/큰 값=선 위(top). X축: 작은 값(좌 edge)=좌/큰 값(우 edge)=우.
      const fromLower = fromValue <= toValue;
      const fromOverride =
        this.type === 'x'
          ? { textAlign: fromLower ? 'left' : 'right' }
          : { verticalAlign: fromLower ? 'bottom' : 'top' };
      const toOverride =
        this.type === 'x'
          ? { textAlign: fromLower ? 'right' : 'left' }
          : { verticalAlign: fromLower ? 'top' : 'bottom' };
      const hideClamped = !!labelOpt.hideClampedValue;
      const prepare = (pos, override, value) =>
        this.preparePlotLineLabel(pos, { ...labelOpt, ...override }, bounds, chartRect, value);
      const fromLabel =
        hideClamped && clamped?.from ? null : prepare(fromPos, fromOverride, fromValue);
      const toLabel = hideClamped && clamped?.to ? null : prepare(toPos, toOverride, toValue);

      let labels = [fromLabel, toLabel].filter(Boolean);
      if (isBandLabelPairCramped(fromLabel, toLabel)) {
        // 큰 값 경계의 바깥쪽(원래 큰 값 라벨 자리)에 두고, 영역 밖이면 같은 규칙으로 뒤집는다.
        // 합친 텍스트가 길어 그 경계 어느 쪽에도 들어가지 않으면 작은 값 경계 자리를 쓴다.
        const range = fromLower ? [fromValue, toValue] : [toValue, fromValue];
        const high = fromLower ? [toPos, toOverride] : [fromPos, fromOverride];
        const low = fromLower ? [fromPos, fromOverride] : [toPos, toOverride];
        const area = bounds.fitArea ?? bounds;
        const key = this.type === 'x' ? 'textAlign' : 'verticalAlign';
        const inArea = (item) =>
          !!item?.positions?.box && isLabelBoxInBounds(item.positions.box, area, key);
        let mergedLabel = prepare(...high, range);
        if (!inArea(mergedLabel)) {
          mergedLabel = prepare(...low, range);
        }
        // 합쳐도 영역 안에 둘 수 없으면(plot 이 합친 라벨보다 좁음) 합칠 이유가 없으므로
        // 두 라벨을 그대로 두고, 아래 겹침 판정이 뒤집기를 취소한다(합치기 이전 동작).
        if (inArea(mergedLabel)) {
          labels = [mergedLabel];
        }
      }

      if (!this._plotLabelCollector) {
        this.resolvePlotLabelOverlaps(labels);
      }
      labels.forEach((item) => this.emitPlotLabel(item));
      return;
    }

    const opts = this.getNormalizedLabelOptions(chartRect, labelOpt, null);
    if (opts.hidden) {
      return;
    }

    this.emitPlotLabel({ opts, positions: this.getPlotBandLabelPosition(fromPos, toPos, opts, bounds) });
  }

  /**
   * 영역 보정으로 뒤집힌 라벨이 다른 plot 라벨(다른 plotLine·plotBand)과 겹치면 뒤집기를 취소해
   * 원래 배치로 되돌린다. 뒤집기는 새 겹침을 만들지 않을 때만 유지한다.
   * 같은 밴드의 반대편 경계와 겹치는 경우는 여기 오기 전에 한 라벨로 합쳐진다(drawPlotBandLabel).
   * 합친 라벨도 다른 라벨과 같은 규칙으로 판정한다. 합친 라벨이 영역에 들어가지 않아 합치지
   * 못한 밴드는 두 경계 라벨이 그대로 와서, 반대편과 겹치는 뒤집기를 여기서 취소한다.
   * 되돌리면 다른 라벨의 판정이 바뀔 수 있어 더 바뀌지 않을 때까지 반복한다(되돌리기만 하므로
   * 최대 라벨 수만큼 돈다). 원래 배치끼리 겹치던 것은 기존 동작과 같아 건드리지 않는다.
   * @param {{ positions: object }[]} items  plot 라벨(opts, positions). 한 축 또는 여러 축
   *
   * @returns {undefined}
   */
  resolvePlotLabelOverlaps(items) {
    const placed = items.filter((item) => item?.positions?.box);
    const overlapsOther = (item) =>
      placed.some(
        (other) => other !== item && isLabelBoxOverlap(item.positions.box, other.positions.box),
      );
    let changed = true;
    while (changed) {
      changed = false;
      for (const item of placed) {
        if (item.positions.unflipped && overlapsOther(item)) {
          item.positions = item.positions.unflipped;
          changed = true;
        }
      }
    }
  }


  /**
   * Check if the label width is greater than the fix width
   * @param {string} value label value
   * @returns
   */
  checkFixWidth(value) {
    const { fixWidth, fitDir } = this.labelStyle;

    if (truthyNumber(fixWidth) && fixWidth > 0) {
      return Util.truncateLabelWithEllipsis(value, fixWidth, this.ctx, fitDir);
    }
    return value;
  }
}

export default Scale;

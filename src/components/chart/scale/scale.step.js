import { defaultsDeep } from 'lodash-es';
import { PLOT_BAND_OPTION, PLOT_LINE_OPTION } from '@/components/chart/helpers/helpers.constant';
import { bnMinus, bnPlus } from '@/common/utils.bignumber';
import { truthyNumber } from '@/common/utils';
import Scale from './scale';
import Util from '../helpers/helpers.util';

/**
 * scrollbar 사용 시 스크롤마다 labels 전체를 재순회하지 않도록 결과를 캐시
 */
const stringMinMaxByLabels = new WeakMap();

class StepScale extends Scale {
  constructor(type, axisOpt, ctx, labels, options) {
    super(type, axisOpt, ctx, options);
    this.labels = labels;
  }

  /**
   * Resolve maxWidth from labelStyle.
   * When not explicitly configured, keep using the per-label available width.
   * @param {object} chartRect chart size information
   * @param {number} defaultMaxWidth fallback max width
   * @returns {number} max width
   */
  getMaxWidth(chartRect, defaultMaxWidth) {
    const configuredMaxWidth = this.labelStyle?.maxWidth;

    if (configuredMaxWidth == null) {
      return defaultMaxWidth;
    }

    if (typeof configuredMaxWidth === 'string') {
      const trimmedMaxWidth = configuredMaxWidth.trim();

      if (trimmedMaxWidth.includes('%')) {
        const percent = Number.parseFloat(trimmedMaxWidth.replace('%', ''));
        return Number.isNaN(percent)
          ? defaultMaxWidth
          : chartRect.chartWidth * (percent / 100);
      }

      const parsedMaxWidth = Number.parseFloat(trimmedMaxWidth);
      return Number.isNaN(parsedMaxWidth) ? defaultMaxWidth : parsedMaxWidth;
    }

    return configuredMaxWidth;
  }

  /**
   * labels 배열의 문자열 min/max를 반환
   * - alignToGridLine: 전달받은 minMax 그대로 사용
   * - scrollbar 사용: WeakMap 캐시를 통해 O(n) → O(1)로 단축
   * - 일반: 매번 getStringMinMax 계산
   * @param {object} minMax       축 min/max 정보 (alignToGridLine 시 사용)
   * @param {object} scrollbarOpt 스크롤바 옵션
   * @returns {{ min: string, max: string }}
   */
  getStepMinMax(minMax, scrollbarOpt) {
    if (this.labelStyle.alignToGridLine) return minMax;

    if (!scrollbarOpt?.use) return Util.getStringMinMax(this.labels);

    if (!stringMinMaxByLabels.has(this.labels)) {
      stringMinMaxByLabels.set(this.labels, Util.getStringMinMax(this.labels));
    }
    return stringMinMaxByLabels.get(this.labels);
  }

  /**
   * Calculate min/max value, label and size information for step scale
   * @param {object} minMax       min/max information (unused on step scale)
   * @param {object} scrollbarOpt    scroll bar option
   * @param {object} chartRect    chart size information
   *
   * @returns {object} min/max value and label
   */
  calculateScaleRange(minMax, scrollbarOpt, chartRect) {
    const stepMinMax = this.getStepMinMax(minMax, scrollbarOpt);
    let maxValue = stepMinMax.max;
    let minValue = stepMinMax.min;

    let minIndex = 0;
    let maxIndex = this.labels.length - 1;
    let labelCount = this.labels.length;

    const range = scrollbarOpt?.use ? scrollbarOpt?.range : this.range;
    if (Array.isArray(range) && range?.length) {
      const [min, max] = range;
      if (truthyNumber(min) && truthyNumber(max)) {
        minIndex = min < minIndex ? minIndex : min;
        maxIndex = max > maxIndex ? maxIndex : max;
        maxValue = this.labels[maxIndex];
        minValue = this.labels[minIndex];
        labelCount = maxIndex - minIndex + 1;
      }
    } else if (typeof range === 'function') {
      const [min, max] = range(minValue, maxValue);
      minIndex = min < minIndex ? minIndex : min;
      maxIndex = max > maxIndex ? maxIndex : max;
      maxValue = this.labels[maxIndex];
      minValue = this.labels[minIndex];
      labelCount = maxIndex - minIndex + 1;
    }

    const maxWidth = this.getMaxWidth(chartRect, chartRect.chartWidth / (labelCount + 2));

    return {
      min: minValue,
      max: maxValue,
      minIndex,
      maxIndex,
      minLabel: this.getLabelFormat(minValue, maxWidth),
      maxLabel: this.getLabelFormat(maxValue, maxWidth),
      size: Util.calcTextSizeCanvas(
        this.getLabelFormat(maxValue, maxWidth),
        Util.getLabelStyle(this.labelStyle),
      ),
    };
  }

  getIndexInterval(range) {
    const step = range.maxSteps;

    if (this.interval) {
      return this.interval;
    }

    return Math.ceil(this.labels.length / step);
  }

  /**
   * With range information, calculate how many labels in axis
   * @param {object}  range          min/max information
   *
   * @returns {object} steps, interval, min/max graph value
   */
  calculateSteps(range) {
    const { minValue, maxValue, minIndex, maxIndex } = range;

    const oriSteps = maxIndex - minIndex + 1;
    let indexInterval = 1;

    const isNumbersArray = this.labels.every((label) => !isNaN(label));
    if (this.labelStyle.alignToGridLine && isNumbersArray) {
      indexInterval = this.getIndexInterval(range);
    }

    return {
      oriSteps,
      steps: oriSteps,
      indexInterval,
      graphMin: minValue,
      graphMax: maxValue,
      minIndex,
      maxIndex,
    };
  }

  /**
   * Draw axis
   * @param {object} chartRect  min/max information
   * @param {object} labelOffset  label offset information
   * @param {object} stepInfo  label steps information
   * @param {object} hitInfo  legend Hit Info
   * @param {object} selectedLabelInfo Selected Label Info
   *
   * @returns {undefined}
   */
  draw(chartRect, labelOffset, stepInfo, hitInfo, selectedLabelInfo) {
    const ctx = this.ctx;
    const labels = this.labels;
    const aPos = {
      x1: chartRect.x1 + labelOffset.left,
      x2: chartRect.x2 - labelOffset.right,
      y1: chartRect.y1 + labelOffset.top,
      y2: chartRect.y2 - labelOffset.bottom,
    };

    const steps = stepInfo.steps;
    const indexInterval = stepInfo.indexInterval;
    const startIndex = stepInfo.minIndex;

    const startPoint = aPos[this.units.rectStart];
    const endPoint = aPos[this.units.rectEnd];
    const offsetPoint = aPos[this.units.rectOffset(this.position)];
    const offsetCounterPoint = aPos[this.units.rectOffsetCounter(this.position)];
    const maxWidth = this.getMaxWidth(chartRect, chartRect.chartWidth / (steps + 2));

    const AXIS_TICK_LENGTH = 5;

    this.drawAxisTitle(chartRect, labelOffset);

    if (this.labelStyle?.show) {
      // label font 설정
      ctx.font = Util.getLabelStyle(this.labelStyle);

      if (this.type === 'x') {
        ctx.textAlign = 'center';
        ctx.textBaseline = this.position === 'top' ? 'bottom' : 'top';
      } else {
        ctx.textAlign = this.position === 'left' ? 'right' : 'left';
        ctx.textBaseline = 'middle';
      }

      ctx.fillStyle = this.labelStyle.color;
      ctx.lineWidth = this.axisLineWidth;
      const aliasPixel = Util.aliasPixel(ctx.lineWidth);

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

      if (steps === 0) {
        return;
      }

      const labelGap = (endPoint - startPoint) / steps;
      const alignToGridLine = this.labelStyle.alignToGridLine;
      let labelCenter = null;
      let linePosition = null;

      ctx.beginPath();
      ctx.strokeStyle = this.gridLineColor;

      let labelText;
      let labelPoint;
      let index;
      const drawnLabels = [];

      for (index = 0; index < steps; index += indexInterval) {
        const labelIndex = startIndex + index;
        const item = this.labels[labelIndex];
        labelCenter = Math.round(startPoint + labelGap * index);
        linePosition = labelCenter + aliasPixel;
        labelText = this.getLabelFormat(item, maxWidth);

        const { selectLabel: selectLabelOpt, selectItem: selectItemOpt, horizontal } = this.options;

        let targetAxis;
        if (selectedLabelInfo?.targetAxis) {
          targetAxis = selectedLabelInfo?.targetAxis === 'yAxis' ? 'y' : 'x';
        } else {
          targetAxis = horizontal ? 'y' : 'x';
        }

        const isBlurredLabel =
          selectLabelOpt?.use &&
          selectLabelOpt?.useLabelOpacity &&
          targetAxis === this.type &&
          selectedLabelInfo?.dataIndex?.length &&
          !selectedLabelInfo?.dataIndex?.includes(labelIndex);

        let labelColor;
        if (index === steps - 1 && this.lastLabelFontStyle) {
          ctx.font = Util.getLabelStyle(this.lastLabelFontStyle);
          labelColor = this.lastLabelFontStyle.color;
        } else if (index === 0 && this.firstLabelFontStyle) {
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

        if (this.type === 'x') {
          labelPoint = this.position === 'top' ? offsetPoint - 10 : offsetPoint + 10;
          const xPoint = alignToGridLine ? labelCenter : labelCenter + labelGap / 2;
          ctx.fillText(this.checkFixWidth(labelText), xPoint, labelPoint);

          if (!isBlurredLabel && selectItemOpt?.showLabelTip && hitInfo?.label && !horizontal) {
            const selectedLabel = hitInfo.label;
            if (selectedLabel === labelText) {
              const height = Math.round(ctx.measureText(this.labelStyle?.fontSize).width);
              Util.showLabelTip({
                ctx: this.ctx,
                width: Math.round(ctx.measureText(selectedLabel).width) + 10,
                height,
                x: labelCenter + labelGap / 2,
                y: labelPoint + (height - 2),
                borderRadius: 2,
                arrowSize: 3,
                text: labelText,
                backgroundColor: selectItemOpt?.labelTipStyle?.backgroundColor,
                textColor: selectItemOpt?.labelTipStyle?.textColor,
              });
            }
          }

          if (this.showAxisTick) {
            ctx.beginPath();
            ctx.strokeStyle = this.axisLineColor;
            ctx.moveTo(labelCenter + labelGap / 2, offsetPoint);
            ctx.lineTo(labelCenter + labelGap / 2, offsetPoint + AXIS_TICK_LENGTH);
            ctx.stroke();
            ctx.closePath();
          }

          if (index > 0 && this.showGrid) {
            ctx.beginPath();
            ctx.strokeStyle = this.gridLineColor;
            ctx.moveTo(linePosition, offsetPoint);
            ctx.lineTo(linePosition, offsetCounterPoint);
            ctx.stroke();
            ctx.closePath();
          }
        } else {
          labelPoint = this.position === 'left' ? offsetPoint - 10 : offsetPoint + 10;
          const yPoint = alignToGridLine ? labelCenter : labelCenter + labelGap / 2;
          ctx.fillText(this.checkFixWidth(labelText), labelPoint, yPoint);
          drawnLabels.push(labelText);

          if (this.showAxisTick) {
            ctx.beginPath();
            ctx.strokeStyle = this.axisLineColor;
            ctx.moveTo(offsetPoint + (this.axisLineWidth ?? 1), yPoint);
            ctx.lineTo(offsetPoint - AXIS_TICK_LENGTH, yPoint);
            ctx.stroke();
            ctx.closePath();
          }

          if (index > 0 && this.showGrid) {
            ctx.beginPath();
            ctx.strokeStyle = this.gridLineColor;
            ctx.moveTo(offsetPoint, linePosition);
            ctx.lineTo(offsetCounterPoint, linePosition);
            ctx.stroke();
            ctx.closePath();
          }
        }
        ctx.stroke();
      }

      if (this.showLastLabel) {
        const lastLabelIndex = startIndex + steps - 1;
        const lastDrawnIndex = startIndex + Math.floor((steps - 1) / indexInterval) * indexInterval;

        if (lastDrawnIndex !== lastLabelIndex) {
          const lastLabelCenter = Math.round(startPoint + labelGap * (steps - 1));
          const lastLabelPoint = alignToGridLine ? lastLabelCenter : lastLabelCenter + labelGap / 2;
          const lastLabelText = this.getLabelFormat(labels[lastLabelIndex], maxWidth);

          ctx.font = this.lastLabelFontStyle
            ? Util.getLabelStyle(this.lastLabelFontStyle)
            : Util.getLabelStyle(this.labelStyle);
          ctx.fillStyle = this.lastLabelFontStyle
            ? this.lastLabelFontStyle.color
            : this.labelStyle.color;

          if (this.type === 'x') {
            ctx.fillText(this.checkFixWidth(lastLabelText), lastLabelPoint, labelPoint);
          } else {
            ctx.fillText(this.checkFixWidth(lastLabelText), labelPoint, lastLabelPoint);
          }

          if (this.showAxisTick) {
            ctx.beginPath();
            ctx.strokeStyle = this.axisLineColor;
            if (this.type === 'x') {
              ctx.moveTo(lastLabelPoint, offsetPoint);
              ctx.lineTo(lastLabelPoint, offsetPoint + AXIS_TICK_LENGTH);
            } else {
              ctx.moveTo(offsetPoint + (this.axisLineWidth ?? 1), lastLabelPoint);
              ctx.lineTo(offsetPoint - AXIS_TICK_LENGTH, lastLabelPoint);
            }
            ctx.stroke();
            ctx.closePath();
          }
        }
      }

      if (alignToGridLine && !this.showLastLabel) {
        const cellInterval = bnMinus(+labels[1], +labels[0]);
        const maxValue = bnPlus(+labels[labels.length - 1], cellInterval);

        if (isNaN(maxValue)) {
          return;
        }

        labelCenter = Math.round(startPoint + labelGap * this.labels.length);
        linePosition = labelCenter + aliasPixel;

        const maxLabelText = this.getLabelFormat(`${maxValue}`, maxWidth);
        const tickPoint = labelCenter + labelGap / 2;

        ctx.font = Util.getLabelStyle(this.labelStyle);
        ctx.fillStyle = this.labelStyle.color;

        if (this.type === 'x') {
          ctx.fillText(this.checkFixWidth(maxLabelText), labelCenter, labelPoint);
        } else {
          ctx.fillText(this.checkFixWidth(maxLabelText), labelPoint, labelCenter);
        }

        if (this.showAxisTick) {
          ctx.beginPath();
          ctx.strokeStyle = this.axisLineColor;
          if (this.type === 'x') {
            ctx.moveTo(tickPoint, offsetPoint);
            ctx.lineTo(tickPoint, offsetPoint + AXIS_TICK_LENGTH);
          } else {
            ctx.moveTo(offsetPoint + (this.axisLineWidth ?? 1), linePosition);
            ctx.lineTo(offsetPoint - AXIS_TICK_LENGTH, linePosition);
          }
          ctx.stroke();
          ctx.closePath();
        }
      }

      ctx.closePath();
    }

    // plot 은 drawPlots 로 분리 — geometry 만 캐시 (chart.core.drawPlotPass 가 below/above 두 번 호출)
    if (this.plotBands?.length || this.plotLines?.length) {
      this._plotGeom = {
        aPos,
        startPoint,
        endPoint,
        chartRect,
        // labelStyle.show: false 면 ctx.lineWidth 가 설정되지 않아 aliasPixel 이 NaN 이 된다.
        aliasPixel: Util.aliasPixel(this.axisLineWidth ?? 1),
        minIndex: stepInfo.minIndex,
        maxIndex: stepInfo.maxIndex,
      };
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

    const labels = this.labels;
    const { aPos, startPoint, endPoint, chartRect, aliasPixel, minIndex, maxIndex } =
      this._plotGeom;
    const padding = aliasPixel + 1;
    const minX = aPos.x1 + padding;
    const maxX = aPos.x2;
    const minY = aPos.y1 + padding;
    const maxY = aPos.y2;
    // 막대 칸은 화면에 보이는 라벨 수(minIndex..maxIndex)로 나눈다(labelStyle.show 여부와 무관).
    const hasWindow = truthyNumber(minIndex) && truthyNumber(maxIndex);
    const startIndex = hasWindow ? minIndex : 0;
    const endIndex = hasWindow ? maxIndex : labels.length - 1;
    const visibleCount = Math.max(1, endIndex - startIndex + 1);
    const labelGap = (endPoint - startPoint) / visibleCount;
    // 경계 위치(fromPos 등)는 padding 없이 aPos 기준이고 Math.round 로 반올림하므로, 라벨 영역
    // 판정도 aPos 와 그 반올림값을 모두 포함하는 영역으로 한다.
    // (minX/minY 는 그리기용으로 padding 만큼 안쪽이라 from: 0 라벨이 뒤집어도 판정에 실패했고,
    // aPos.x2=503.5 면 끝 경계가 504 로 반올림돼 0.5px 차이로 판정에 실패했다)
    const fitArea = {
      minX: Math.min(aPos.x1, Math.round(aPos.x1)),
      maxX: Math.max(aPos.x2, Math.round(aPos.x2)),
      minY: Math.min(aPos.y1, Math.round(aPos.y1)),
      maxY: Math.max(aPos.y2, Math.round(aPos.y2)),
    };
    const bounds = { minX, maxX, minY, maxY, fitArea };
    if (plan.label !== 'skip') {
      this.plotLabelHitRegions = [];
    }

    this.plotBands?.forEach((plotBand) => {
      if (Util.isNullOrUndefined(plotBand.from) && Util.isNullOrUndefined(plotBand.to)) {
        return;
      }

      const mergedPlotBandOpt = defaultsDeep({}, plotBand, PLOT_BAND_OPTION);
      const { label: labelOpt, border } = mergedPlotBandOpt;
      const rawFrom = mergedPlotBandOpt.from ?? 0;
      const rawTo = mergedPlotBandOpt.to ?? labels.length;
      // from/to 는 라벨 인덱스다. 가시 윈도우 밖은 자르고, 완전히 밖이면 그리지 않는다.
      const from = Math.max(rawFrom, startIndex);
      const to = Math.min(rawTo, endIndex + 1);
      if (to <= from) {
        return;
      }
      const fromPos = Math.round(startPoint + labelGap * (from - startIndex));
      const toPos = Math.round(startPoint + labelGap * (to - startIndex));

      this.drawPlotBandParts(plan, mergedPlotBandOpt, () => {
        if (this.type === 'x') {
          this.drawXPlotBand(fromPos, toPos, minX, maxX, minY, maxY, border, plan);
        } else {
          this.drawYPlotBand(fromPos, toPos, minX, maxX, minY, maxY, border, plan);
        }
      });

      labelDraws.push(() => {
        this.drawPlotBandLabel(fromPos, toPos, labelOpt, bounds, chartRect, from, to);
      });
    });

    this.plotLines?.forEach((plotLine) => {
      if (Util.isNullOrUndefined(plotLine.value)) {
        return;
      }

      const mergedPlotLineOpt = defaultsDeep({}, plotLine, PLOT_LINE_OPTION);
      const { value, label: labelOpt } = mergedPlotLineOpt;
      // 화면 밖 라벨의 plotLine 은 그리지 않는다.
      if (value < startIndex || value > endIndex) {
        return;
      }
      const dataPos = Math.round(startPoint + labelGap * (value - startIndex)) + labelGap / 2;

      if (plan.line) {
        this.setPlotLineStyle(mergedPlotLineOpt);

        if (this.type === 'x') {
          this.drawXPlotLine(dataPos, minX, maxX, minY, maxY);
        } else {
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
   * Transforming label by designated format
   * @param {string} value       label value
   * @param {number} maxWidth    max width for each label
   * @param {object} data        data for formatting
   *
   * @returns {string} formatted label
   */
  getLabelFormat(value, maxWidth, data = {}) {
    if (this.formatter) {
      const formattedLabel = this.formatter(value, data);

      if (typeof formattedLabel === 'string') {
        return formattedLabel;
      }
    }

    return this.labelStyle.fitWidth ? this.fittingString(value, maxWidth) : value;
  }

  /**
   * Transforming ellipsis label by designated format and specific width
   * @param {string} value       label value
   * @param {number} maxWidth    max width for each label
   *
   * @returns {string} formatted label
   */
  fittingString(value, maxWidth) {
    const ctx = this.ctx;

    ctx.save();
    ctx.font = Util.getLabelStyle(this.labelStyle);
    const dir = this.labelStyle.fitDir;

    return Util.truncateLabelWithEllipsis(value, maxWidth, ctx, dir);
  }

  /**
   * return width what has max length
   * ellipsis가 적용된 label의 width를 계산 (fontSize 적용)
   * @param {string[]} notFormattedLabels
   * @param {object} chartRect
   * @param {string[]} extraFormattedLabels - 정수 라벨이 소수로 바뀔 때의 너비 팽창을 사전에 반영한다.
   * @returns {number} maxWidth
   */
  getLabelWidthHasMaxLength(notFormattedLabels, chartRect, extraFormattedLabels = []) {
    // fontSize를 포함한 labelStyle 가져오기
    const labelStyle = Util.getLabelStyle(this.labelStyle);
    const labelCount = notFormattedLabels?.length ?? 0;
    const maxWidth = this.getMaxWidth(chartRect, chartRect?.chartWidth / (labelCount + 2));

    const formatted = (notFormattedLabels ?? []).map(label => this.getLabelFormat(label, maxWidth));
    const allLabels = [...formatted, ...extraFormattedLabels];

    return allLabels.reduce((max, formattedLabel) => {
      const width = Util.calcTextSizeCanvas(formattedLabel, labelStyle)?.width ?? 0;
      return Math.max(max, width);
    }, 0);
  }
}

export default StepScale;
